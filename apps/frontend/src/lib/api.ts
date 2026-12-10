import { moodSchema, personalitySchema, tokenSnapshotSchema } from "core";
import { createApiClient } from "openapi";
import type { Report } from "./report.ts";

// API Gateway の URL は末尾が / で出力される。付いていても付いていなくても動くようにする
const baseUrl = (import.meta.env.VITE_API_BASE_URL ?? "http://localhost:8787").replace(/\/+$/, "");
const client = createApiClient(baseUrl);

export type Result = { ok: true; report: Report } | { ok: false; message: string };

async function call(
  run: () => ReturnType<typeof scoutRequest | typeof checkRequest>,
): Promise<Result> {
  try {
    const { data, error, response } = await run();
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
    const detail = (error as { error?: string } | undefined)?.error;
    if (response.status === 404) return { ok: false, message: "その銘柄は見つかりませんでした" };
    return { ok: false, message: detail ?? "データを取得できませんでした" };
  } catch {
    return { ok: false, message: "サーバーに接続できません" };
  }
}

const scoutRequest = (q: string) => client.GET("/scout", { params: { query: { q } } });
const checkRequest = (baseline: Report["snapshot"]) =>
  client.POST("/health-check", { body: { address: baseline.address, previous: baseline } });

export const scout = (q: string) => call(() => scoutRequest(q));
/** 登録時の TokenSnapshot と比べて、いまの体調を取る。 */
export const healthCheck = (baseline: Report["snapshot"]) => call(() => checkRequest(baseline));

const SELL_ERRORS: Record<number, string> = {
  400: "入力が正しくありません",
  422: "この銘柄は売却できません（交換できるルートがありません）",
  429: "混み合っています。少し待ってからもう一度お試しください",
  500: "サーバーの設定が足りないため、売却できません",
};
const sellError = (status: number, fallback: string) => SELL_ERRORS[status] ?? fallback;

export async function sellOrder(input: { address: string; taker: string; usd: number }) {
  try {
    const { data, response } = await client.POST("/sell/order", { body: input });
    if (data)
      return { ok: true as const, requestId: data.requestId, transaction: data.transaction };
    return { ok: false as const, message: sellError(response.status, "取引を作れませんでした") };
  } catch {
    return { ok: false as const, message: "サーバーに接続できません" };
  }
}

export async function sellExecute(input: { signedTransaction: string; requestId: string }) {
  try {
    const { data, error, response } = await client.POST("/sell/execute", { body: input });
    if (data)
      return { ok: true as const, signature: data.signature, explorerUrl: data.explorerUrl };
    // 取引が失敗したときは、サーバーが返す「失敗コード」を添える（上流の本文は含まれない）
    const code = (error as { error?: string } | undefined)?.error;
    return {
      ok: false as const,
      message: code ?? sellError(response.status, "実行できませんでした"),
    };
  } catch {
    return { ok: false as const, message: "サーバーに接続できません" };
  }
}
