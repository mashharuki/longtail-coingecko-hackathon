import { moodSchema, personalitySchema, tokenSnapshotSchema } from "core";
import type { paths } from "openapi";
import { createApiClient } from "openapi";
import type { Balance } from "./balance.ts";
import { type AppError, executeError, orderError } from "./errors.ts";
import type { Report } from "./report.ts";

// API Gateway の URL は末尾が / で出力される。付いていても付いていなくても動くようにする
const baseUrl = (import.meta.env.VITE_API_BASE_URL ?? "http://localhost:8787").replace(/\/+$/, "");
const client = createApiClient(baseUrl);

const NETWORK: AppError = { kind: "network" };

export type Result = { ok: true; report: Report } | { ok: false; error: AppError };

async function call(
  run: () => ReturnType<typeof scoutRequest | typeof checkRequest>,
): Promise<Result> {
  try {
    const { data, response } = await run();
    if (data) {
      // OpenAPI の型は traits を部分型にしてしまうので、境界で core のスキーマに通して確定させる
      return {
        ok: true,
        report: {
          snapshot: tokenSnapshotSchema.parse(data.snapshot),
          personality: personalitySchema.parse(data.personality),
          mood: moodSchema.parse(data.mood),
        },
      };
    }
    return { ok: false, error: { kind: response.status === 404 ? "notFound" : "scoutFailed" } };
  } catch {
    return { ok: false, error: NETWORK };
  }
}

const scoutRequest = (q: string) => client.GET("/scout", { params: { query: { q } } });
const checkRequest = (baseline: Report["snapshot"]) =>
  client.POST("/health-check", { body: { address: baseline.address, previous: baseline } });

export const scout = (q: string) => call(() => scoutRequest(q));
/** 登録時の TokenSnapshot と比べて、いまの体調を取る。 */
export const healthCheck = (baseline: Report["snapshot"]) => call(() => checkRequest(baseline));

type ReplayDialogueInput =
  paths["/replay/dialogue"]["post"]["requestBody"]["content"]["application/json"];

export async function requestReplayDialogue(input: ReplayDialogueInput, signal: AbortSignal) {
  try {
    const { data } = await client.POST("/replay/dialogue", {
      body: input,
      signal: AbortSignal.any([signal, AbortSignal.timeout(8000)]),
    });
    return data?.line ?? null;
  } catch {
    return null;
  }
}

/** 注文（売り・買い）の失敗。残高不足は、ルートが無いのと分けて伝える。 */
function orderFailure(status: number, message: string | undefined) {
  if (status === 422 && message === "insufficient funds")
    return { ok: false as const, error: { kind: "funds" as const } };
  return { ok: false as const, error: orderError(status) };
}

async function placeOrder<T extends object>(
  run: () => Promise<{ data?: T; error?: { error?: string }; response: { status: number } }>,
) {
  try {
    const { data, error, response } = await run();
    if (data) return { ...data, ok: true as const };
    return orderFailure(response.status, error?.error);
  } catch {
    return { ok: false as const, error: NETWORK };
  }
}

/** amount は売る数量（最小単位の整数の文字列） */
export const sellOrder = (body: { address: string; taker: string; amount: string }) =>
  placeOrder(() => client.POST("/sell/order", { body }));

export async function sellExecute(input: { signedTransaction: string; requestId: string }) {
  try {
    const { data, error, response } = await client.POST("/sell/execute", { body: input });
    if (data)
      return { ok: true as const, signature: data.signature, explorerUrl: data.explorerUrl };
    const message = (error as { error?: string } | undefined)?.error;
    return { ok: false as const, error: executeError(response.status, message) };
  } catch {
    return { ok: false as const, error: NETWORK };
  }
}

/** mainnet の残高。公開 RPC はブラウザからの呼び出しを断るので、バックエンドが中継する。 */
export async function walletBalance(owner: string, mint: string | null) {
  try {
    const { data } = await client.GET("/wallet/balance", {
      params: { query: { owner, ...(mint ? { mint } : {}) } },
    });
    if (!data) return { ok: false as const };
    const balance: Balance = {
      lamports: BigInt(data.lamports),
      token: data.token && { amount: BigInt(data.token.amount), decimals: data.token.decimals },
    };
    return { ok: true as const, balance };
  } catch {
    return { ok: false as const };
  }
}

export async function pushPublicKey() {
  const { data } = await client.GET("/push/key");
  return data?.publicKey ?? null;
}

type PushWatchBody = paths["/push/watch"]["post"]["requestBody"]["content"]["application/json"];

export async function putPushWatch(body: PushWatchBody) {
  const { data } = await client.POST("/push/watch", { body });
  return data?.ok === true;
}

export async function deletePushWatch(owner: string, endpoint: string) {
  const { data } = await client.POST("/push/stop", { body: { owner, endpoint } });
  return data?.ok === true;
}

export const buyOrder = (body: {
  address: string;
  taker: string;
  payWith: "SOL" | "USDC";
  amount: string;
}) => placeOrder(() => client.POST("/buy/order", { body }));

/** 売買（Jupiter）が使えるか。キーが無い fixture モードのサーバーは false。確認できなければ null。 */
export async function swapAvailable() {
  try {
    const { data } = await client.GET("/health");
    return data ? data.swap : null;
  } catch {
    return null;
  }
}
