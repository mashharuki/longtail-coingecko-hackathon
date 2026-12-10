import { z } from "zod";
import { type RawTokenBundle, rawTokenBundleSchema } from "./coingecko.ts";

export const CATEGORIES = ["meme", "defi", "stable", "tokenized_stock", "other"] as const;
export const categorySchema = z.enum(CATEGORIES);
export type Category = z.infer<typeof categorySchema>;

/** CoinGecko から取った生の値を、性格・機嫌の計算に使う形にまとめたもの。欠けた値は null。 */
export const tokenSnapshotSchema = z.object({
  address: z.string(),
  name: z.string(),
  symbol: z.string(),
  /** トークンの小数桁。売却数量の計算に使う。取れなければ null */
  decimals: z.number().int().nullable(),
  imageUrl: z.string().nullable(),
  coingeckoCoinId: z.string().nullable(),
  category: categorySchema,
  /** 取得時刻（ISO 8601）。純粋関数に Date.now() を使わせないため、ここに持つ。 */
  fetchedAt: z.string(),
  priceUsd: z.number().nullable(),
  /** 全プールの流動性（USD）。 */
  liquidityUsd: z.number().nullable(),
  volume24hUsd: z.number().nullable(),
  /** 上位10ウォレットの保有割合（%）。 */
  top10HolderPct: z.number().nullable(),
  holderCount: z.number().nullable(),
  /** 流動性が最大のプールの値動き（%）。 */
  priceChange: z.object({
    h1: z.number().nullable(),
    h6: z.number().nullable(),
    h24: z.number().nullable(),
  }),
  /** 流動性が最大のプールの直近1時間の約定回数。 */
  trades1h: z.object({ buys: z.number(), sells: z.number() }).nullable(),
  /** 見つかった中で最も古いプールの作成日時（ISO 8601）。 */
  poolCreatedAt: z.string().nullable(),
});
export type TokenSnapshot = z.infer<typeof tokenSnapshotSchema>;

const MEME_IDS = new Set(["memecoin", "meme", "memes", "solana-meme", "pump-fun"]);

export function categorize(
  categories: readonly string[],
  coingeckoIds: readonly string[],
): Category {
  const names = [...categories, ...coingeckoIds].map((c) => c.toLowerCase());
  const has = (re: RegExp) => names.some((n) => re.test(n));
  if (has(/tokenized[- ]stock|xstock|tokenized[- ]equit/)) return "tokenized_stock";
  if (has(/stablecoin/)) return "stable";
  if (names.some((n) => MEME_IDS.has(n)) || has(/\bmeme/)) return "meme";
  if (has(/defi|decentralized[- ](exchange|finance)|lending|liquid[- ]staking/)) return "defi";
  return "other";
}

/** 生の応答を TokenSnapshot にする。形が想定と違えば zod がここで落とす。 */
export function toSnapshot(raw: RawTokenBundle): TokenSnapshot {
  const bundle = rawTokenBundleSchema.parse(raw);
  const t = bundle.token.data.attributes;
  const info = bundle.info.data.attributes;
  const pools = bundle.token.included;
  const main = pools.reduce<(typeof pools)[number] | null>(
    (best, p) =>
      best === null || (p.attributes.reserve_in_usd ?? 0) > (best.attributes.reserve_in_usd ?? 0)
        ? p
        : best,
    null,
  );
  const pc = main?.attributes.price_change_percentage;
  const created = pools
    .map((p) => p.attributes.pool_created_at)
    .filter((d): d is string => !!d)
    .sort()[0];

  return {
    address: t.address,
    name: t.name,
    symbol: t.symbol,
    decimals: t.decimals ?? null,
    imageUrl: t.image_url ?? null,
    coingeckoCoinId: t.coingecko_coin_id ?? null,
    category: categorize(info.categories ?? [], info.gt_category_ids ?? []),
    fetchedAt: bundle.fetchedAt,
    priceUsd: t.price_usd ?? null,
    liquidityUsd: t.total_reserve_in_usd ?? null,
    volume24hUsd: t.volume_usd?.h24 ?? null,
    top10HolderPct: info.holders?.distribution_percentage?.top_10 ?? null,
    holderCount: info.holders?.count ?? null,
    priceChange: {
      h1: pc?.h1 ?? null,
      h6: pc?.h6 ?? null,
      h24: pc?.h24 ?? null,
    },
    trades1h: main?.attributes.transactions?.h1 ?? null,
    poolCreatedAt: created ?? null,
  };
}
