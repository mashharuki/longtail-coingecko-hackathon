import { Match, Template } from "aws-cdk-lib/assertions";
import * as lambda from "aws-cdk-lib/aws-lambda";
import * as cdk from "aws-cdk-lib/core";
import { OshiScoutStack, type OshiScoutStackProps } from "../lib/oshi-scout-stack";

const template = (props: OshiScoutStackProps = {}) =>
  Template.fromStack(
    new OshiScoutStack(new cdk.App(), "T", {
      code: lambda.Code.fromInline("exports.handler = async () => ({})"),
      ...props,
    }),
  );

describe("OshiScoutStack", () => {
  it("Node.js 22 / ARM の Lambda に、キーのパスと許可 Origin を渡す", () => {
    template().hasResourceProperties("AWS::Lambda::Function", {
      Runtime: "nodejs22.x",
      Architectures: ["arm64"],
      Handler: "index.handler",
      Environment: {
        Variables: {
          COINGECKO_API_KEY_PARAM: "/oshi-scout/coingecko-api-key",
          JUPITER_API_KEY_PARAM: "/oshi-scout/jupiter-api-key",
          ALLOWED_ORIGINS: "https://*.vercel.app",
          BEDROCK_MODEL_ID: "global.amazon.nova-2-lite-v1:0",
        },
      },
    });
  });

  it("キーそのものは Lambda の環境変数に入れない", () => {
    const json = JSON.stringify(template().toJSON());
    expect(json).not.toMatch(/"COINGECKO_API_KEY"|"JUPITER_API_KEY"/);
  });

  it("SSM は指定のパスの下だけ読める", () => {
    template().hasResourceProperties("AWS::IAM::Policy", {
      PolicyDocument: {
        Statement: Match.arrayWith([
          Match.objectLike({
            Action: "ssm:GetParameter",
            Resource: Match.objectLike({
              "Fn::Join": Match.arrayWith([Match.arrayWith([":parameter/oshi-scout/*"])]),
            }),
          }),
        ]),
      },
    });
  });

  it("Nova 2 Lite の推論プロファイルだけを使える", () => {
    const t = template({ env: { account: "111111111111", region: "ap-northeast-1" } });
    const bedrockArn = (suffix: string) => ({
      "Fn::Join": ["", ["arn:", { Ref: "AWS::Partition" }, `:bedrock:${suffix}`]],
    });
    const profile = bedrockArn(
      "ap-northeast-1:111111111111:inference-profile/global.amazon.nova-2-lite-v1:0",
    );
    t.hasResourceProperties("AWS::IAM::Policy", {
      PolicyDocument: {
        Statement: Match.arrayWith([
          Match.objectLike({
            Action: "bedrock:InvokeModel",
            Resource: profile,
            Condition: { StringEquals: { "aws:RequestedRegion": "ap-northeast-1" } },
          }),
          ...["ap-northeast-1", ""].map((region) =>
            Match.objectLike({
              Action: "bedrock:InvokeModel",
              Resource: bedrockArn(`${region}::foundation-model/amazon.nova-2-lite-v1:0`),
              Condition: {
                StringEquals: {
                  "aws:RequestedRegion": region || "unspecified",
                  "bedrock:InferenceProfileArn": profile,
                },
              },
            }),
          ),
        ]),
      },
    });
  });

  it("REST API は全パスを Lambda に渡し、絞りをかける", () => {
    const t = template();
    t.resourceCountIs("AWS::ApiGateway::RestApi", 1);
    t.hasResourceProperties("AWS::ApiGateway::Resource", { PathPart: "{proxy+}" });
    t.hasResourceProperties("AWS::ApiGateway::Stage", {
      StageName: "prod",
      MethodSettings: Match.arrayWith([
        Match.objectLike({ ThrottlingRateLimit: 5, ThrottlingBurstLimit: 10 }),
      ]),
    });
  });

  it("optionally schedules the watch monitor once a minute without exposing the private key", () => {
    const t = template({
      webPush: { publicKey: "public-key", subject: "mailto:push@example.org" },
    });
    t.hasResourceProperties("AWS::Scheduler::Schedule", {
      ScheduleExpression: "rate(1 minute)",
      FlexibleTimeWindow: { Mode: "OFF" },
    });
    t.hasResourceProperties("AWS::DynamoDB::GlobalTable", {
      KeySchema: [{ AttributeName: "id", KeyType: "HASH" }],
    });
    t.hasResourceProperties("AWS::Lambda::Function", {
      Handler: "push-monitor.handler",
      ReservedConcurrentExecutions: 1,
      Environment: {
        Variables: Match.objectLike({
          WEB_PUSH_PUBLIC_KEY: "public-key",
          WEB_PUSH_PRIVATE_KEY_PARAM: "/oshi-scout/web-push-private-key",
        }),
      },
    });
    expect(JSON.stringify(t.toJSON())).not.toContain('"WEB_PUSH_PRIVATE_KEY":');
  });

  it("ログは1日で消え、削除ポリシーはどれも DESTROY（cdk destroy で全部消える）", () => {
    const t = template();
    t.hasResourceProperties("AWS::Logs::LogGroup", { RetentionInDays: 1 });
    for (const r of Object.values(t.toJSON().Resources) as { DeletionPolicy?: string }[]) {
      expect(r.DeletionPolicy ?? "Delete").toBe("Delete");
    }
  });

  it("許可 Origin を差し替えられる", () => {
    template({ allowedOrigins: ["https://a.test", "https://b.test"] }).hasResourceProperties(
      "AWS::Lambda::Function",
      {
        Environment: {
          Variables: Match.objectLike({ ALLOWED_ORIGINS: "https://a.test,https://b.test" }),
        },
      },
    );
  });

  it("URL を出力する", () => {
    template().hasOutput("ApiUrl", {});
  });
});
