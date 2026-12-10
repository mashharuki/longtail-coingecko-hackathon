import { moodSchema, personalitySchema, tokenSnapshotSchema } from "core";
import { createApiClient } from "openapi";
import type { Report } from "./report.ts";

const client = createApiClient(import.meta.env.VITE_API_BASE_URL ?? "http://localhost:8787");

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
