// ローカル開発用。COINGECKO_API_KEY があれば本物の CoinGecko、なければ保存済み fixture で応答する。
//   pnpm --filter backend dev
import { readdirSync, readFileSync } from "node:fs";
import { serve } from "@hono/node-server";
import type { RawTokenBundle } from "core";
import { Hono } from "hono";
import { cors } from "hono/cors";
import { createApp } from "../src/app.ts";
import {
  type CoinGeckoClient,
  CoinGeckoError,
  createCoinGeckoClient,
} from "../src/coingecko-client.ts";

import { createJupiterClient } from "../src/jupiter-client.ts";

const PORT = Number(process.env.PORT ?? 8787);

function fixtureClient(): CoinGeckoClient {
  const dir = new URL("../../../packages/core/test/fixtures/real/", import.meta.url);
  const bundles = readdirSync(dir)
    .filter((f) => f.endsWith(".json"))
    .map((f) => JSON.parse(readFileSync(new URL(f, dir), "utf8")) as RawTokenBundle);
  const attrs = (b: RawTokenBundle) =>
    (b.token as { data: { attributes: { address: string; name: string; symbol: string } } }).data
      .attributes;
  return {
    async resolveAddress(query) {
      const q = query.trim().toLowerCase();
      const hit = bundles.find((b) => {
        const a = attrs(b);
        return [a.address, a.name, a.symbol].some((v) => v.toLowerCase() === q);
      });
      return hit ? attrs(hit).address : null;
    },
    async fetchBundle(address) {
      const hit = bundles.find((b) => attrs(b).address === address);
      if (!hit) throw new CoinGeckoError(404, "not found");
      return hit;
    },
  };
}

const apiKey = process.env.COINGECKO_API_KEY;
console.log(
  apiKey ? "CoinGecko API (live)" : "COINGECKO_API_KEY が無いので fixture モードで起動します",
);
const app = new Hono();
app.use("*", cors({ origin: (o) => (/^http:\/\/localhost:\d+$/.test(o) ? o : null) }));
const jupiterKey = process.env.JUPITER_API_KEY;
if (!jupiterKey) console.log("JUPITER_API_KEY が無いので、売却の経路は 500 を返します");
app.route(
  "/",
  createApp({
    client: apiKey ? createCoinGeckoClient({ apiKey }) : fixtureClient(),
    jupiter: jupiterKey ? createJupiterClient({ apiKey: jupiterKey }) : null,
  }),
);
serve({ fetch: app.fetch, port: PORT }, () => console.log(`http://localhost:${PORT}`));
