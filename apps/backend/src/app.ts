import { createRoute, OpenAPIHono } from "@hono/zod-openapi";
import { computeMood, computePersonality, type TokenSnapshot, toSnapshot } from "core";
import { z } from "zod";
import { type CoinGeckoClient, CoinGeckoError } from "./coingecko-client.ts";
import {
  ATTRIBUTION,
  type CharacterReport,
  characterReportSchema,
  errorSchema,
  healthCheckBodySchema,
  scoutQuerySchema,
} from "./schemas.ts";

export interface Deps {
  /** キーが未設定なら null。リクエスト時に 500 を返す。 */
  client: CoinGeckoClient | null;
}

const json = <T extends z.ZodType>(schema: T) => ({ "application/json": { schema } });
const errorBody = json(errorSchema);

const scoutRoute = createRoute({
  method: "get",
  path: "/scout",
  operationId: "scout",
  summary: "銘柄からキャラ（性格・機嫌・根拠の数値）を作る",
  request: { query: scoutQuerySchema },
  responses: {
    200: { description: "キャラ", content: json(characterReportSchema) },
    404: { description: "銘柄が見つからない", content: errorBody },
    500: { description: "サーバー設定の不備", content: errorBody },
    502: { description: "CoinGecko からの取得に失敗", content: errorBody },
  },
});

const healthCheckRoute = createRoute({
  method: "post",
  path: "/health-check",
  operationId: "healthCheck",
  summary: "推しの体調を、前回の TokenSnapshot と比べて判定する",
  request: { body: { required: true, content: json(healthCheckBodySchema) } },
  responses: {
    200: { description: "いまの機嫌と体調", content: json(characterReportSchema) },
    404: { description: "銘柄が見つからない", content: errorBody },
    500: { description: "サーバー設定の不備", content: errorBody },
    502: { description: "CoinGecko からの取得に失敗", content: errorBody },
  },
});

const healthRoute = createRoute({
  method: "get",
  path: "/health",
  operationId: "health",
  summary: "死活確認",
  responses: { 200: { description: "OK", content: json(z.object({ ok: z.literal(true) })) } },
});

function report(prev: TokenSnapshot | null, snapshot: TokenSnapshot): CharacterReport {
  const personality = computePersonality(snapshot);
  return {
    snapshot,
    personality,
    mood: computeMood(personality, prev, snapshot),
    attribution: ATTRIBUTION,
  };
}

export function createApp({ client }: Deps) {
  const app = new OpenAPIHono();

  app.onError((err, c) => {
    if (err instanceof CoinGeckoError) {
      if (err.status === 404) return c.json({ error: "token not found" }, 404);
      if (err.status === 400) return c.json({ error: err.message }, 400);
      return c.json({ error: "failed to fetch CoinGecko data" }, 502);
    }
    // zod が通った後の想定外（応答の形が変わった等）。詳細はログにだけ出す。
    console.error(err);
    return c.json({ error: "unexpected upstream data" }, 502);
  });

  app.openapi(healthRoute, (c) => c.json({ ok: true as const }, 200));

  app.openapi(scoutRoute, async (c) => {
    if (!client) return c.json({ error: "COINGECKO_API_KEY is not set" }, 500);
    const { q } = c.req.valid("query");
    const address = await client.resolveAddress(q);
    if (!address) return c.json({ error: "token not found" }, 404);
    const snapshot = toSnapshot(await client.fetchBundle(address));
    return c.json(report(null, snapshot), 200);
  });

  app.openapi(healthCheckRoute, async (c) => {
    if (!client) return c.json({ error: "COINGECKO_API_KEY is not set" }, 500);
    const { address, previous } = c.req.valid("json");
    const snapshot = toSnapshot(await client.fetchBundle(address));
    return c.json(report(previous, snapshot), 200);
  });

  return app;
}
