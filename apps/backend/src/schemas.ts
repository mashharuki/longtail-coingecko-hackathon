import { z } from "@hono/zod-openapi";
import {
  moodSchema as coreMood,
  personalitySchema as corePersonality,
  tokenSnapshotSchema as coreSnapshot,
} from "core";

// OpenAPI の components.schemas に名前付きで出す（生成クライアントの型名になる）
const tokenSnapshotSchema = coreSnapshot.meta({ id: "TokenSnapshot" });
const personalitySchema = corePersonality.meta({ id: "Personality" });
const moodSchema = coreMood.meta({ id: "Mood" });

export const ATTRIBUTION = {
  text: "Data provided by CoinGecko",
  url: "https://www.coingecko.com/en/api",
} as const;

export const scoutQuerySchema = z.object({
  q: z.string().trim().min(1).max(64).openapi({
    description: "銘柄名・シンボル・Solana のトークンアドレス",
    example: "TSLAx",
  }),
});

export const healthCheckBodySchema = z.object({
  address: z.string().min(32).max(44),
  previous: tokenSnapshotSchema.nullable().openapi({
    description: "前回の TokenSnapshot。localStorage に保存したものを渡す。初回は null",
  }),
});

/** 画面に出す1回分の結果。数値はすべて snapshot と personality.evidence にたどれる。 */
export const characterReportSchema = z
  .object({
    snapshot: tokenSnapshotSchema,
    personality: personalitySchema,
    mood: moodSchema,
    attribution: z.object({ text: z.string(), url: z.string() }),
  })
  .meta({ id: "CharacterReport" });
export type CharacterReport = z.infer<typeof characterReportSchema>;

export const errorSchema = z.object({ error: z.string() });
