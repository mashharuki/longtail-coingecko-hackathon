import { GetParameterCommand, SSMClient } from "@aws-sdk/client-ssm";
import { toSnapshot } from "core";
import { sendNotification, WebPushError } from "web-push";
import { createCoinGeckoClient } from "./coingecko-client.ts";
import { checkPushWatches } from "./push.ts";
import { createPushStore } from "./push-store.ts";

const env = process.env;
const ssm = new SSMClient({});
async function parameter(name: string | undefined) {
  if (!name) return undefined;
  return (await ssm.send(new GetParameterCommand({ Name: name, WithDecryption: true }))).Parameter
    ?.Value;
}

export async function handler() {
  const [apiKey, privateKey] = await Promise.all([
    parameter(env.COINGECKO_API_KEY_PARAM),
    parameter(env.WEB_PUSH_PRIVATE_KEY_PARAM),
  ]);
  const { PUSH_TABLE, WEB_PUSH_PUBLIC_KEY: publicKey, WEB_PUSH_SUBJECT: subject } = env;
  if (!PUSH_TABLE || !apiKey || !privateKey || !publicKey || !subject) {
    throw new Error("Push monitor is not configured");
  }
  const coinGecko = createCoinGeckoClient({ apiKey });
  await checkPushWatches(
    createPushStore(PUSH_TABLE),
    async (address) => toSnapshot(await coinGecko.fetchBundle(address)),
    async (subscription, notice) => {
      try {
        await sendNotification(subscription, JSON.stringify(notice), {
          vapidDetails: { publicKey, privateKey, subject },
          TTL: 600,
          topic: notice.id,
          timeout: 4000,
        });
        return "sent";
      } catch (error) {
        if (error instanceof WebPushError && [404, 410].includes(error.statusCode)) return "gone";
        throw error;
      }
    },
  );
}
