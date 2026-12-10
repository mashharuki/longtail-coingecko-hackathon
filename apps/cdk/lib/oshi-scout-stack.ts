import * as apigateway from "aws-cdk-lib/aws-apigateway";
import * as iam from "aws-cdk-lib/aws-iam";
import * as lambda from "aws-cdk-lib/aws-lambda";
import * as logs from "aws-cdk-lib/aws-logs";
import * as cdk from "aws-cdk-lib/core";
import type { Construct } from "constructs";

export interface OshiScoutStackProps extends cdk.StackProps {
  /** Lambda のコード。既定は `pnpm --filter backend build` が作る apps/backend/dist */
  code?: lambda.Code;
  /** CORS で許可する Origin。`*` は1つの英数字ラベルに一致する */
  allowedOrigins?: string[];
  /** API キーを置く SSM Parameter Store のパス（SecureString を手で作る） */
  parameterPrefix?: string;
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

    const api = new lambda.Function(this, "Api", {
      runtime: lambda.Runtime.NODEJS_22_X,
      architecture: lambda.Architecture.ARM_64,
      handler: "index.handler",
      code: props.code ?? lambda.Code.fromAsset("../backend/dist"),
      memorySize: 256,
      timeout: cdk.Duration.seconds(15),
      logGroup,
      environment: {
        COINGECKO_API_KEY_PARAM: `${prefix}/coingecko-api-key`,
        JUPITER_API_KEY_PARAM: `${prefix}/jupiter-api-key`,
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
}
