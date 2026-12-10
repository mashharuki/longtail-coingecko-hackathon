import { handle } from "@hono/aws-lambda";
import { createApp } from "./app.ts";
import { createCoinGeckoClient } from "./coingecko-client.ts";
import { createJupiterClient } from "./jupiter-client.ts";

const { COINGECKO_API_KEY, JUPITER_API_KEY } = process.env;

export const handler = handle(
  createApp({
    client: COINGECKO_API_KEY ? createCoinGeckoClient({ apiKey: COINGECKO_API_KEY }) : null,
    jupiter: JUPITER_API_KEY ? createJupiterClient({ apiKey: JUPITER_API_KEY }) : null,
  }),
);
