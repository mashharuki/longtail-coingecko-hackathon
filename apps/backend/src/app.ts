import { createRoute, OpenAPIHono } from "@hono/zod-openapi";
import {
  computeMood,
  computePersonality,
  sellAmountRaw,
  type TokenSnapshot,
  toSnapshot,
} from "core";
import { cors } from "hono/cors";
import { z } from "zod";
import { type CoinGeckoClient, CoinGeckoError } from "./coingecko-client.ts";
import { isAllowedOrigin } from "./cors.ts";
import { type JupiterClient, JupiterError, USDC_MINT } from "./jupiter-client.ts";
import { type RpcClient, RpcError } from "./rpc-client.ts";
import {
  ATTRIBUTION,
  type CharacterReport,
  characterReportSchema,
  errorSchema,
  healthCheckBodySchema,
  scoutQuerySchema,
  sellExecuteBodySchema,
  sellExecuteResponseSchema,
  sellOrderBodySchema,
  sellOrderResponseSchema,
  walletBalanceQuerySchema,
  walletBalanceResponseSchema,
} from "./schemas.ts";

export interface Deps {
  /** キーが未設定なら null。リクエスト時に 500 を返す。 */
  client: CoinGeckoClient | null;
  /** キーが未設定なら null（売却の経路だけ 500 になる） */
  jupiter?: JupiterClient | null;
  /** 残高の中継（mainnet）。未設定なら null で、その経路だけ 500 になる */
  rpc?: RpcClient | null;
  /** CORS で許可する Origin のパターン。空なら CORS ヘッダーを付けない */
  allowedOrigins?: readonly string[];
}

const json = <T extends z.ZodType>(schema: T) => ({ "application/json": { schema } });
const errorBody = json(errorSchema);
const errorResponses = {
  404: { description: "銘柄が見つからない", content: errorBody },
  500: { description: "サーバー設定の不備", content: errorBody },
  502: { description: "CoinGecko からの取得に失敗", content: errorBody },
};

const scoutRoute = createRoute({
  method: "get",
  path: "/scout",
  operationId: "scout",
  summary: "銘柄からキャラ（性格・機嫌・根拠の数値）を作る",
  request: { query: scoutQuerySchema },
  responses: {
    200: { description: "キャラ", content: json(characterReportSchema) },
    ...errorResponses,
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
    ...errorResponses,
  },
});

const healthRoute = createRoute({
  method: "get",
  path: "/health",
  operationId: "health",
  summary: "死活確認",
  responses: { 200: { description: "OK", content: json(z.object({ ok: z.literal(true) })) } },
});

const balanceRoute = createRoute({
  method: "get",
  path: "/wallet/balance",
  operationId: "walletBalance",
  summary: "ウォレットの SOL とトークンの残高を見る（mainnet）",
  request: { query: walletBalanceQuerySchema },
  responses: {
    200: { description: "残高", content: json(walletBalanceResponseSchema) },
    429: { description: "呼び出しが多すぎる", content: errorBody },
    500: { description: "サーバー設定の不備", content: errorBody },
    502: { description: "上流の失敗", content: errorBody },
  },
});

const sellOrderRoute = createRoute({
  method: "post",
  path: "/sell/order",
  operationId: "sellOrder",
  summary: "トークンを USDC に替える取引を作る（署名前）",
  request: { body: { required: true, content: json(sellOrderBodySchema) } },
  responses: {
    200: { description: "署名前の取引", content: json(sellOrderResponseSchema) },
    404: { description: "銘柄が見つからない", content: errorBody },
    422: { description: "数量を計算できない、またはルートが無い", content: errorBody },
    429: { description: "呼び出しが多すぎる", content: errorBody },
    500: { description: "サーバー設定の不備", content: errorBody },
    502: { description: "上流の失敗", content: errorBody },
  },
});

const sellExecuteRoute = createRoute({
  method: "post",
  path: "/sell/execute",
  operationId: "sellExecute",
  summary: "署名済みの取引を Jupiter で実行する",
  request: { body: { required: true, content: json(sellExecuteBodySchema) } },
  responses: {
    200: { description: "売却の結果", content: json(sellExecuteResponseSchema) },
    429: { description: "呼び出しが多すぎる", content: errorBody },
    500: { description: "サーバー設定の不備", content: errorBody },
    502: { description: "取引の失敗または上流の失敗", content: errorBody },
  },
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

export function createApp({ client, jupiter = null, rpc = null, allowedOrigins = [] }: Deps) {
  const app = new OpenAPIHono();
  if (allowedOrigins.length > 0) {
    app.use(
      "*",
      cors({
        origin: (origin) => (isAllowedOrigin(origin, allowedOrigins) ? origin : null),
        allowMethods: ["GET", "POST", "OPTIONS"],
        allowHeaders: ["content-type"],
      }),
    );
  }

  app.onError((err, c) => {
    if (err instanceof CoinGeckoError) {
      if (err.status === 404) return c.json({ error: "token not found" }, 404);
      if (err.status === 400) return c.json({ error: err.message }, 400);
      return c.json({ error: "failed to fetch CoinGecko data" }, 502);
    }
    if (err instanceof JupiterError) {
      if (err.status === 429) return c.json({ error: "rate limited, try again shortly" }, 429);
      if (err.status === 422) return c.json({ error: "no swap route for this token" }, 422);
      return c.json({ error: "failed to reach Jupiter" }, 502);
    }
    if (err instanceof RpcError) {
      if (err.status === 429) return c.json({ error: "rate limited, try again shortly" }, 429);
      return c.json({ error: "failed to reach the Solana RPC" }, 502);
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

  app.openapi(balanceRoute, async (c) => {
    if (!rpc) return c.json({ error: "RPC is not configured" }, 500);
    const { owner, mint } = c.req.valid("query");
    const { lamports, token } = await rpc.balance({ owner, mint });
    return c.json(
      {
        lamports: lamports.toString(),
        token: token && { amount: token.amount.toString(), decimals: token.decimals },
      },
      200,
    );
  });

  app.openapi(sellOrderRoute, async (c) => {
    if (!client || !jupiter) return c.json({ error: "API keys are not set" }, 500);
    const { address, taker, usd } = c.req.valid("json");
    if (address === USDC_MINT) return c.json({ error: "USDC cannot be sold" }, 422);
    const snapshot = toSnapshot(await client.fetchBundle(address));
    const amount = sellAmountRaw(snapshot, usd);
    if (amount === null) return c.json({ error: "cannot compute the sell amount" }, 422);
    const order = await jupiter.order({ inputMint: address, amount, taker });
    return c.json(
      {
        requestId: order.requestId,
        transaction: order.transaction,
        inAmount: amount.toString(),
        outAmount: order.outAmount ?? null,
      },
      200,
    );
  });

  app.openapi(sellExecuteRoute, async (c) => {
    if (!jupiter) return c.json({ error: "JUPITER_API_KEY is not set" }, 500);
    const result = await jupiter.execute(c.req.valid("json"));
    if (result.status !== "Success" || !result.signature) {
      return c.json({ error: `swap failed (code ${result.code})` }, 502);
    }
    return c.json(
      {
        signature: result.signature,
        explorerUrl: `https://solscan.io/tx/${result.signature}`,
        inputAmountResult: result.inputAmountResult ?? null,
        outputAmountResult: result.outputAmountResult ?? null,
      },
      200,
    );
  });

  return app;
}
