import { GetParameterCommand, SSMClient } from "@aws-sdk/client-ssm";
import { handle, type LambdaContext, type LambdaEvent } from "@hono/aws-lambda";
import { toSnapshot } from "core";
import { createApp } from "./app.ts";
import { createCoinGeckoClient } from "./coingecko-client.ts";
import { parseOrigins } from "./cors.ts";
import { createJupiterClient } from "./jupiter-client.ts";
import { createPushApi } from "./push.ts";
import { createPushStore } from "./push-store.ts";
import { createReplayDialogue } from "./replay-dialogue.ts";
import { createRpcClient } from "./rpc-client.ts";
import { resolveSecret } from "./secrets.ts";

const env = process.env;
const ssm = new SSMClient({});
const getParameter = async (name: string) =>
  (await ssm.send(new GetParameterCommand({ Name: name, WithDecryption: true }))).Parameter?.Value;

async function buildApp() {
  const [coingecko, jupiter] = await Promise.all([
    resolveSecret({
      value: env.COINGECKO_API_KEY,
      paramName: env.COINGECKO_API_KEY_PARAM,
      getParameter,
    }),
    resolveSecret({
      value: env.JUPITER_API_KEY,
      paramName: env.JUPITER_API_KEY_PARAM,
      getParameter,
    }),
  ]);
  const client = coingecko ? createCoinGeckoClient({ apiKey: coingecko }) : null;
  const push =
    client && env.PUSH_TABLE && env.WEB_PUSH_PUBLIC_KEY
      ? createPushApi(
          createPushStore(env.PUSH_TABLE),
          async (address) => toSnapshot(await client.fetchBundle(address)),
          env.WEB_PUSH_PUBLIC_KEY,
        )
      : null;
  return createApp({
    client,
    push,
    jupiter: jupiter ? createJupiterClient({ apiKey: jupiter }) : null,
    replayDialogue: createReplayDialogue(env.BEDROCK_MODEL_ID, env.AWS_REGION),
    rpc: createRpcClient({ url: env.SOLANA_RPC_URL || undefined }),
    allowedOrigins: parseOrigins(env.ALLOWED_ORIGINS),
  });
}

// コールドスタートで1回だけキーを読む。失敗したら次のリクエストでやり直す。
let appPromise: ReturnType<typeof buildApp> | undefined;
function getApp() {
  appPromise ??= buildApp().catch((e) => {
    appPromise = undefined;
    throw e;
  });
  return appPromise;
}

export const handler = async (event: LambdaEvent, context: LambdaContext) =>
  handle(await getApp())(event, context);
