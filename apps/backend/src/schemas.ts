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

/** 売却は少額だけ。サーバー側で必ず上限をかける（フロントの値は信用しない） */
const MAX_SELL_USD = 10;

const solanaAddress = z.string().regex(/^[1-9A-HJ-NP-Za-km-z]{32,44}$/);

export const walletBalanceQuerySchema = z.object({
  owner: solanaAddress.openapi({ description: "残高を見るウォレットのアドレス" }),
  mint: solanaAddress.optional().openapi({ description: "あわせて数量を見るトークンのアドレス" }),
});

export const walletBalanceResponseSchema = z.object({
  lamports: z.string().openapi({ description: "SOL の残高（lamports、整数の文字列）" }),
  token: z
    .object({
      amount: z.string().openapi({ description: "トークンの数量（最小単位、整数の文字列）" }),
      decimals: z.number().nullable().openapi({ description: "口座が無ければ null" }),
    })
    .nullable()
    .openapi({ description: "mint を指定しなかったときは null" }),
});

export const sellOrderBodySchema = z.object({
  address: solanaAddress.openapi({ description: "売るトークンのアドレス" }),
  taker: solanaAddress.openapi({ description: "署名するウォレットのアドレス" }),
  usd: z.number().positive().max(MAX_SELL_USD).openapi({ description: "売る額（USD 換算）" }),
});

export const sellOrderResponseSchema = z.object({
  requestId: z.string(),
  /** 署名前の取引（base64）。ウォレットで署名して /sell/execute に渡す */
  transaction: z.string(),
  inAmount: z.string().openapi({ description: "売る数量（最小単位）" }),
  outAmount: z.string().nullable().openapi({ description: "受け取る USDC（最小単位）" }),
});

export const sellExecuteBodySchema = z.object({
  signedTransaction: z.string().min(1).max(8192),
  requestId: z.string().min(1).max(128),
});

export const sellExecuteResponseSchema = z.object({
  signature: z.string(),
  explorerUrl: z.string(),
  inputAmountResult: z.string().nullable(),
  outputAmountResult: z.string().nullable(),
});
