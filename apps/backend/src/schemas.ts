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
  usd: z
    .number()
    .positive()
    .max(MAX_SELL_USD)
    .optional()
    .openapi({ description: "売る額（USD 換算、上限あり）。amount とどちらか一方" }),
  amount: z
    .string()
    .regex(/^[1-9]\d{0,29}$/)
    .optional()
    .openapi({
      description:
        "売る数量（最小単位の整数の文字列）。usd とどちらか一方。持っている数量を超えると Jupiter が残高不足で断る",
    }),
});

/** 署名前に見せる見積もりの項目（買い・売り共通） */
const quoteFields = {
  minOutAmount: z
    .string()
    .nullable()
    .openapi({ description: "スリッページを見込んだ最小の受取数量（最小単位）" }),
  priceImpactPct: z
    .number()
    .nullable()
    .openapi({ description: "価格への影響（パーセント。-0.1 は -0.1%）" }),
  slippageBps: z.number().nullable().openapi({ description: "許容スリッページ（bps）" }),
};

export const sellOrderResponseSchema = z.object({
  requestId: z.string(),
  /** 署名前の取引（base64）。ウォレットで署名して /sell/execute に渡す */
  transaction: z.string(),
  inAmount: z.string().openapi({ description: "売る数量（最小単位）" }),
  outAmount: z.string().nullable().openapi({ description: "受け取る USDC（最小単位）" }),
  ...quoteFields,
});

/** 買いも少額だけ。サーバー側で必ず上限をかける（フロントの値は信用しない） */
export const BUY_PAY_ASSETS = {
  SOL: { decimals: 9, max: 500_000_000n },
  USDC: { decimals: 6, max: 25_000_000n },
} as const;

export const buyOrderBodySchema = z.object({
  address: solanaAddress.openapi({ description: "買うトークンのアドレス" }),
  taker: solanaAddress.openapi({ description: "署名するウォレットのアドレス" }),
  payWith: z.enum(["SOL", "USDC"]).openapi({ description: "支払うトークン" }),
  amount: z
    .string()
    .regex(/^\d{1,10}(\.\d{1,9})?$/)
    .openapi({ description: "支払う数量（10 進数の文字列。例: 0.05）" }),
});

export const buyOrderResponseSchema = z.object({
  requestId: z.string(),
  /** 署名前の取引（base64）。ウォレットで署名して /sell/execute に渡す */
  transaction: z.string(),
  inAmount: z.string().openapi({ description: "支払う数量（最小単位）" }),
  outAmount: z.string().openapi({ description: "受け取る見込みの数量（最小単位）" }),
  ...quoteFields,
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

const replayChoice = z.enum(["wait", "half", "exit"]);

export const replayDialogueBodySchema = z.strictObject({
  lang: z.enum(["ja", "en"]),
  traits: corePersonality.shape.traits,
  choice: replayChoice,
  previousChoice: replayChoice.nullable(),
  relationship: z
    .strictObject({
      affection: z.number().int().min(0).max(100),
      memories: z.number().int().nonnegative(),
      lastGesture: z.enum(["tea", "stars"]).nullable(),
      lastResult: z.enum(["profit", "protected", "loss"]).nullable(),
    })
    .optional(),
});
export type ReplayDialogueBody = z.infer<typeof replayDialogueBodySchema>;

export const replayDialogueResponseSchema = z.object({
  line: z.string().trim().min(1).max(400),
});

const pushEndpoint = z
  .string()
  .max(2048)
  .refine((raw) => {
    try {
      const url = new URL(raw);
      const host = url.hostname;
      return (
        url.protocol === "https:" &&
        !url.port &&
        !url.username &&
        !url.password &&
        !url.hash &&
        (host === "fcm.googleapis.com" ||
          host === "updates.push.services.mozilla.com" ||
          host.endsWith(".push.apple.com") ||
          host.endsWith(".notify.windows.com"))
      );
    } catch {
      return false;
    }
  });

const pushOwner = z.uuidv4();
const encodedKey = (length: number) =>
  z
    .string()
    .length(length)
    .regex(/^[A-Za-z0-9_-]+$/);

export const pushWatchSchema = z.object({
  owner: pushOwner,
  subscription: z.object({
    endpoint: pushEndpoint,
    keys: z.object({ p256dh: encodedKey(87), auth: encodedKey(22) }),
  }),
  baseline: tokenSnapshotSchema.extend({ address: solanaAddress }),
  lang: z.enum(["ja", "en"]),
});
export type PushWatchInput = z.infer<typeof pushWatchSchema>;
export const pushStopSchema = z.object({ owner: pushOwner, endpoint: pushEndpoint });
export type PushStopInput = z.infer<typeof pushStopSchema>;
