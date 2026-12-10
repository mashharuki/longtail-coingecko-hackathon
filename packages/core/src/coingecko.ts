import { z } from "zod";

// CoinGecko Onchain (GeckoTerminal) の応答のうち、使う部分だけを読むスキーマ。
// 数値は文字列で届くので number に直す。知らないキーは捨てる（z.object の既定）。

const num = z.union([z.string(), z.number()]).transform(Number).pipe(z.number().finite());

const pool = z.object({
  id: z.string(),
  type: z.literal("pool"),
  attributes: z.object({
    address: z.string(),
    name: z.string(),
    pool_created_at: z.string().nullish(),
    reserve_in_usd: num.nullish(),
    price_change_percentage: z
      .object({
        h1: num.nullish(),
        h6: num.nullish(),
        h24: num.nullish(),
      })
      .nullish(),
    transactions: z
      .object({
        h1: z.object({ buys: z.number(), sells: z.number() }).nullish(),
        h24: z.object({ buys: z.number(), sells: z.number() }).nullish(),
      })
      .nullish(),
    volume_usd: z.object({ h24: num.nullish() }).nullish(),
  }),
});

/** `/onchain/networks/solana/tokens/{address}?include=top_pools` */
const tokenResponseSchema = z.object({
  data: z.object({
    attributes: z.object({
      address: z.string(),
      name: z.string(),
      symbol: z.string(),
      decimals: z.number().int().min(0).max(18).nullish(),
      image_url: z.string().nullish(),
      coingecko_coin_id: z.string().nullish(),
      price_usd: num.nullish(),
      fdv_usd: num.nullish(),
      market_cap_usd: num.nullish(),
      total_reserve_in_usd: num.nullish(),
      volume_usd: z.object({ h24: num.nullish() }).nullish(),
    }),
  }),
  included: z
    .array(z.union([pool, z.object({ type: z.string() }).transform(() => null)]))
    .default([])
    .transform((items) => items.filter((item) => item !== null)),
});

/** `/onchain/networks/solana/tokens/{address}/info` */
const tokenInfoResponseSchema = z.object({
  data: z.object({
    attributes: z.object({
      categories: z.array(z.string()).nullish(),
      gt_category_ids: z.array(z.string()).nullish(),
      gt_score: num.nullish(),
      holders: z
        .object({
          count: z.number().nullish(),
          distribution_percentage: z.object({ top_10: num.nullish() }).nullish(),
        })
        .nullish(),
    }),
  }),
});

/** probe-coingecko.mjs が保存する fixture と、バックエンドが組み立てる入力の形。 */
export const rawTokenBundleSchema = z.object({
  fetchedAt: z.string(),
  token: tokenResponseSchema,
  info: tokenInfoResponseSchema,
});
export type RawTokenBundle = z.input<typeof rawTokenBundleSchema>;
