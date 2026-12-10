import { handle } from "@hono/aws-lambda";
import { createApp } from "./app.ts";
import { createCoinGeckoClient } from "./coingecko-client.ts";

const apiKey = process.env.COINGECKO_API_KEY;
export const handler = handle(
  createApp({ client: apiKey ? createCoinGeckoClient({ apiKey }) : null }),
);
