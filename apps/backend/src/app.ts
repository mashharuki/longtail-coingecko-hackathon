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
import { type JupiterClient, JupiterError, SOL_MINT, USDC_MINT } from "./jupiter-client.ts";
import type { PushApi } from "./push.ts";
import type { ReplayDialogue } from "./replay-dialogue.ts";
import { type RpcClient, RpcError } from "./rpc-client.ts";
import {
  ATTRIBUTION,
  BUY_PAY_ASSETS,
  buyOrderBodySchema,
  buyOrderResponseSchema,
  type CharacterReport,
  characterReportSchema,
  errorSchema,
  healthCheckBodySchema,
  pushStopSchema,
  pushWatchSchema,
  replayDialogueBodySchema,
  replayDialogueResponseSchema,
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
  replayDialogue?: ReplayDialogue | null;
  push?: PushApi | null;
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

const replayDialogueRoute = createRoute({
  method: "post",
  path: "/replay/dialogue",
  operationId: "replayDialogue",
  summary: "仮想リプレイでプレイヤーが選んだ行動に推しが返事をする",
  request: { body: { required: true, content: json(replayDialogueBodySchema) } },
  responses: {
    200: { description: "推しの返事", content: json(replayDialogueResponseSchema) },
    400: { description: "選択または性格データが不正" },
    503: { description: "返事の生成が利用できない", content: errorBody },
  },
});

const unavailable = { description: "通知が利用できない", content: errorBody };
const conflict = { description: "購読を更新できない", content: errorBody };
const ok = { description: "OK", content: json(z.object({ ok: z.literal(true) })) };

const pushKeyRoute = createRoute({
  method: "get",
  path: "/push/key",
  operationId: "pushKey",
  responses: {
    200: { description: "購読の公開鍵", content: json(z.object({ publicKey: z.string() })) },
    503: unavailable,
  },
});
const pushWatchRoute = createRoute({
  method: "post",
  path: "/push/watch",
  operationId: "pushWatch",
  request: { body: { required: true, content: json(pushWatchSchema) } },
  responses: { 200: ok, 409: conflict, 503: unavailable },
});
const pushStopRoute = createRoute({
  method: "post",
  path: "/push/stop",
  operationId: "pushStop",
  request: { body: { required: true, content: json(pushStopSchema) } },
  responses: { 200: ok, 409: conflict, 503: unavailable },
});

const healthRoute = createRoute({
  method: "get",
  path: "/health",
  operationId: "health",
  summary: "死活確認",
  responses: {
    200: {
      description: "OK",
      content: json(
        z.object({
          ok: z.literal(true),
          swap: z.boolean().openapi({
            description: "売買（Jupiter）が使えるか。キー未設定の fixture モードでは false",
          }),
        }),
      ),
    },
  },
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
    400: { description: "usd と amount の指定が正しくない", content: errorBody },
    404: { description: "銘柄が見つからない", content: errorBody },
    422: { description: "数量を計算できない、またはルートが無い", content: errorBody },
    429: { description: "呼び出しが多すぎる", content: errorBody },
    500: { description: "サーバー設定の不備", content: errorBody },
    502: { description: "上流の失敗", content: errorBody },
  },
});

const buyOrderRoute = createRoute({
  method: "post",
  path: "/buy/order",
  operationId: "buyOrder",
  summary: "SOL または USDC でトークンを買う取引を作る（署名前）。実行は /sell/execute を使う",
  request: { body: { required: true, content: json(buyOrderBodySchema) } },
  responses: {
    200: { description: "署名前の取引と見積もり", content: json(buyOrderResponseSchema) },
    400: { description: "金額が上限を超えている", content: errorBody },
    422: { description: "ルートが無い、または残高が足りない", content: errorBody },
    429: { description: "呼び出しが多すぎる", content: errorBody },
    500: { description: "サーバー設定の不備", content: errorBody },
    502: { description: "上流の失敗", content: errorBody },
  },
});

/** "0.05" → 最小単位の整数。桁が多すぎるときは null。 */
function parseRawAmount(text: string, decimals: number): bigint | null {
  const [whole = "", fraction = ""] = text.split(".");
  if (fraction.length > decimals) return null;
  return BigInt(whole) * 10n ** BigInt(decimals) + BigInt(fraction.padEnd(decimals, "0") || "0");
}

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

export function createApp({
  client,
  jupiter = null,
  rpc = null,
  replayDialogue = null,
  push = null,
  allowedOrigins = [],
}: Deps) {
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
      if (err.status === 422 && err.message === "insufficient funds")
        return c.json({ error: "insufficient funds" }, 422);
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

  app.openapi(healthRoute, (c) => c.json({ ok: true as const, swap: jupiter !== null }, 200));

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

  app.openapi(pushKeyRoute, (c) =>
    push ? c.json({ publicKey: push.publicKey }, 200) : c.json({ error: "push unavailable" }, 503),
  );
  app.openapi(pushWatchRoute, async (c) => {
    if (!push) return c.json({ error: "push unavailable" }, 503);
    return (await push.watch(c.req.valid("json")))
      ? c.json({ ok: true as const }, 200)
      : c.json({ error: "subscription conflict" }, 409);
  });
  app.openapi(pushStopRoute, async (c) => {
    if (!push) return c.json({ error: "push unavailable" }, 503);
    return (await push.stop(c.req.valid("json")))
      ? c.json({ ok: true as const }, 200)
      : c.json({ error: "subscription conflict" }, 409);
  });

  app.openapi(replayDialogueRoute, async (c) => {
    if (replayDialogue) {
      try {
        const line = await replayDialogue(c.req.valid("json"));
        if (line) return c.json({ line }, 200);
      } catch (error) {
        console.warn(
          "Bedrock replay dialogue failed",
          error instanceof Error ? error.name : "unknown",
        );
      }
    }
    return c.json({ error: "replay dialogue unavailable" }, 503);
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
    if (!jupiter) return c.json({ error: "JUPITER_API_KEY is not set" }, 500);
    const { address, taker, usd, amount: rawAmount } = c.req.valid("json");
    if (address === USDC_MINT) return c.json({ error: "USDC cannot be sold" }, 422);
    if ((usd === undefined) === (rawAmount === undefined))
      return c.json({ error: "give either usd or amount" }, 400);
    let amount: bigint | null;
    if (rawAmount !== undefined) amount = BigInt(rawAmount);
    else {
      // 額（USD）で売るときだけ、価格と小数桁を CoinGecko から取る
      if (!client || usd === undefined) return c.json({ error: "API keys are not set" }, 500);
      amount = sellAmountRaw(toSnapshot(await client.fetchBundle(address)), usd);
    }
    if (amount === null) return c.json({ error: "cannot compute the sell amount" }, 422);
    const order = await jupiter.order({ inputMint: address, amount, taker });
    return c.json(
      {
        requestId: order.requestId,
        transaction: order.transaction,
        inAmount: amount.toString(),
        outAmount: order.outAmount ?? null,
        minOutAmount: order.otherAmountThreshold ?? null,
        priceImpactPct: order.priceImpact ?? null,
        slippageBps: order.slippageBps ?? null,
      },
      200,
    );
  });

  app.openapi(buyOrderRoute, async (c) => {
    if (!jupiter) return c.json({ error: "JUPITER_API_KEY is not set" }, 500);
    const { address, taker, payWith, amount: text } = c.req.valid("json");
    const pay = BUY_PAY_ASSETS[payWith];
    const payMint = payWith === "SOL" ? SOL_MINT : USDC_MINT;
    if (address === payMint) return c.json({ error: "cannot buy the token you pay with" }, 422);
    const amount = parseRawAmount(text, pay.decimals);
    if (amount === null || amount <= 0n) return c.json({ error: "invalid amount" }, 400);
    if (amount > pay.max) return c.json({ error: "amount exceeds the limit" }, 400);
    const order = await jupiter.order({
      inputMint: payMint,
      outputMint: address,
      amount,
      taker,
    });
    if (!order.outAmount) return c.json({ error: "no swap route for this token" }, 422);
    return c.json(
      {
        requestId: order.requestId,
        transaction: order.transaction,
        inAmount: amount.toString(),
        outAmount: order.outAmount,
        minOutAmount: order.otherAmountThreshold ?? null,
        priceImpactPct: order.priceImpact ?? null,
        slippageBps: order.slippageBps ?? null,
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
