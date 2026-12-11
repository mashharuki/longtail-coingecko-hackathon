import * as apigateway from "aws-cdk-lib/aws-apigateway";
import * as dynamodb from "aws-cdk-lib/aws-dynamodb";
import * as iam from "aws-cdk-lib/aws-iam";
import * as lambda from "aws-cdk-lib/aws-lambda";
import * as logs from "aws-cdk-lib/aws-logs";
import * as scheduler from "aws-cdk-lib/aws-scheduler";
import * as schedulerTargets from "aws-cdk-lib/aws-scheduler-targets";
import * as cdk from "aws-cdk-lib/core";
import type { Construct } from "constructs";

const BEDROCK_MODEL = "amazon.nova-2-lite-v1:0";
const BEDROCK_PROFILE = `global.${BEDROCK_MODEL}`;

export interface OshiScoutStackProps extends cdk.StackProps {
  /** Lambda のコード。既定は `pnpm --filter backend build` が作る apps/backend/dist */
  code?: lambda.Code;
  /** CORS で許可する Origin。`*` は1つの英数字ラベルに一致する */
  allowedOrigins?: string[];
  /** API キーを置く SSM Parameter Store のパス（SecureString を手で作る） */
  parameterPrefix?: string;
  webPush?: { publicKey: string; subject: string };
}

/**
 * ハッカソン用。`cdk destroy` 1回で全部消える（削除ポリシーは DESTROY、ログは1日）。
 * API キーはここでは作らない。デプロイ前に SSM に SecureString を置く。
 */
export class OshiScoutStack extends cdk.Stack {
  constructor(scope: Construct, id: string, props: OshiScoutStackProps = {}) {
    super(scope, id, props);
    const prefix = props.parameterPrefix ?? "/oshi-scout";
    const allowedOrigins = props.allowedOrigins ?? ["https://*.vercel.app"];

    const logGroup = new logs.LogGroup(this, "ApiLogs", {
      retention: logs.RetentionDays.ONE_DAY,
      removalPolicy: cdk.RemovalPolicy.DESTROY,
    });

    const code = props.code ?? lambda.Code.fromAsset("../backend/dist");
    const api = new lambda.Function(this, "Api", {
      runtime: lambda.Runtime.NODEJS_22_X,
      architecture: lambda.Architecture.ARM_64,
      handler: "index.handler",
      code,
      memorySize: 256,
      timeout: cdk.Duration.seconds(15),
      logGroup,
      environment: {
        COINGECKO_API_KEY_PARAM: `${prefix}/coingecko-api-key`,
        JUPITER_API_KEY_PARAM: `${prefix}/jupiter-api-key`,
        BEDROCK_MODEL_ID: BEDROCK_PROFILE,
        ALLOWED_ORIGINS: allowedOrigins.join(","),
      },
    });

    // パラメータのバージョンを固定せず、このパスの下だけ読めるようにする
    api.addToRolePolicy(
      new iam.PolicyStatement({
        actions: ["ssm:GetParameter"],
        resources: [
          cdk.Arn.format(
            { service: "ssm", resource: "parameter", resourceName: `${prefix.slice(1)}/*` },
            this,
          ),
        ],
      }),
    );

    const profileArn = this.formatArn({
      service: "bedrock",
      resource: "inference-profile",
      resourceName: BEDROCK_PROFILE,
    });
    const grantModel = (resources: string[], conditions: Record<string, string>) =>
      api.addToRolePolicy(
        new iam.PolicyStatement({
          actions: ["bedrock:InvokeModel"],
          resources,
          conditions: { StringEquals: conditions },
        }),
      );

    grantModel([profileArn], { "aws:RequestedRegion": this.region });
    for (const region of [this.region, ""]) {
      // グローバル推論では、呼び出し元とリージョンなしのモデル ARN を別々に評価する。
      const modelArn = this.formatArn({
        service: "bedrock",
        region,
        account: "",
        resource: "foundation-model",
        resourceName: BEDROCK_MODEL,
      });
      grantModel([modelArn], {
        "aws:RequestedRegion": region || "unspecified",
        "bedrock:InferenceProfileArn": profileArn,
      });
    }

    if (props.webPush) {
      this.addPushMonitor(api, code, prefix, props.webPush);
    }

    const gateway = new apigateway.LambdaRestApi(this, "Gateway", {
      restApiName: "oshi-scout",
      handler: api,
      proxy: true,
      // アカウント共通の CloudWatch ロールは作らない（cdk destroy で消えず、他のスタックにも影響する）
      cloudWatchRole: false,
      // キーの利用枠と費用を守るため、全体に絞りをかける
      deployOptions: { stageName: "prod", throttlingRateLimit: 5, throttlingBurstLimit: 10 },
    });

    new cdk.CfnOutput(this, "ApiUrl", {
      value: gateway.url,
      description: "Vercel の環境変数 VITE_API_BASE_URL に設定する",
    });
  }

  private addPushMonitor(
    api: lambda.Function,
    code: lambda.Code,
    prefix: string,
    { publicKey, subject }: NonNullable<OshiScoutStackProps["webPush"]>,
  ) {
    const coinGeckoParam = `${prefix}/coingecko-api-key`;
    const privateKeyParam = `${prefix}/web-push-private-key`;
    const table = new dynamodb.TableV2(this, "PushWatches", {
      partitionKey: { name: "id", type: dynamodb.AttributeType.STRING },
      billing: dynamodb.Billing.onDemand(),
      removalPolicy: cdk.RemovalPolicy.DESTROY,
    });
    api.addEnvironment("PUSH_TABLE", table.tableName);
    api.addEnvironment("WEB_PUSH_PUBLIC_KEY", publicKey);
    api.addToRolePolicy(
      new iam.PolicyStatement({
        actions: ["dynamodb:GetItem", "dynamodb:PutItem", "dynamodb:DeleteItem"],
        resources: [table.tableArn],
      }),
    );

    const monitor = new lambda.Function(this, "PushMonitor", {
      runtime: lambda.Runtime.NODEJS_22_X,
      architecture: lambda.Architecture.ARM_64,
      handler: "push-monitor.handler",
      code,
      memorySize: 256,
      timeout: cdk.Duration.seconds(50),
      reservedConcurrentExecutions: 1,
      retryAttempts: 0,
      logGroup: new logs.LogGroup(this, "PushMonitorLogs", {
        retention: logs.RetentionDays.ONE_DAY,
        removalPolicy: cdk.RemovalPolicy.DESTROY,
      }),
      environment: {
        PUSH_TABLE: table.tableName,
        WEB_PUSH_PUBLIC_KEY: publicKey,
        WEB_PUSH_SUBJECT: subject,
        COINGECKO_API_KEY_PARAM: coinGeckoParam,
        WEB_PUSH_PRIVATE_KEY_PARAM: privateKeyParam,
      },
    });
    monitor.addToRolePolicy(
      new iam.PolicyStatement({
        actions: ["dynamodb:Scan", "dynamodb:PutItem", "dynamodb:DeleteItem"],
        resources: [table.tableArn],
      }),
    );
    monitor.addToRolePolicy(
      new iam.PolicyStatement({
        actions: ["ssm:GetParameter"],
        resources: [coinGeckoParam, privateKeyParam].map((name) =>
          this.formatArn({ service: "ssm", resource: "parameter", resourceName: name.slice(1) }),
        ),
      }),
    );

    const schedulerRole = new iam.Role(this, "PushScheduleRole", {
      assumedBy: new iam.ServicePrincipal("scheduler.amazonaws.com", {
        conditions: { StringEquals: { "aws:SourceAccount": this.account } },
      }),
    });
    new scheduler.Schedule(this, "PushSchedule", {
      schedule: scheduler.ScheduleExpression.rate(cdk.Duration.minutes(1)),
      target: new schedulerTargets.LambdaInvoke(monitor, { role: schedulerRole, retryAttempts: 0 }),
    });
  }
}
