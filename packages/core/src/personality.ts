import { z } from "zod";
import { categorySchema, type TokenSnapshot } from "./snapshot.ts";

export const TRAIT_IDS = ["shy", "selfish", "moody", "newborn", "popular"] as const;
export const traitIdSchema = z.enum(TRAIT_IDS);
export type TraitId = z.infer<typeof traitIdSchema>;

/** 性格の根拠。画面のプロフィールカードにそのまま出す。 */
export const evidenceSchema = z.object({
  trait: traitIdSchema,
  /** 0..1 */
  score: z.number().min(0).max(1),
  /** 例「流動性」 */
  label: z.string(),
  /** 例「$1,901,290」。値が取れなかったときは null */
  display: z.string().nullable(),
  /** CoinGecko のどの値か */
  source: z.string(),
});
export type Evidence = z.infer<typeof evidenceSchema>;

export const personalitySchema = z.object({
  address: z.string(),
  name: z.string(),
  symbol: z.string(),
  category: categorySchema,
  /** 0-360。アドレスから決める（ロゴの色抽出は未対応） */
  hue: z.number().min(0).max(360),
  traits: z.record(traitIdSchema, z.number().min(0).max(1)),
  evidence: z.array(evidenceSchema),
});
export type Personality = z.infer<typeof personalitySchema>;

/**
 * 閾値。実データに合わせて調整する前提で、ここだけに集める（P2）。
 * log10 は USD の桁。lo 以下で 0、hi 以上で 1。
 */
export const THRESHOLDS = {
  /** 流動性が浅いほど人見知り：$10k で 1、$10M で 0 */
  liquidityLog: { lo: 4, hi: 7 },
  /** 上位10ウォレットの保有割合（%）：15% で 0、50% で 1（ロングテールは 18〜36% に集まる） */
  top10Pct: { lo: 15, hi: 50 },
  /** 1時間の値動き（%）：20% で 1 */
  move1hPct: 20,
  /** 24時間の値動き（%）。-50% から +1400% まで散るので対数：+3% で 0、+1000% で 1 */
  move24hLog: { lo: Math.log10(1 + 3), hi: Math.log10(1 + 1000) },
  /** プール作成からの日数：当日 1、30日以上 0 */
  newbornDays: 30,
  /** 24時間出来高：$100k で 0、$10M で 1 */
  volumeLog: { lo: 5, hi: 7 },
} as const;

const clamp01 = (x: number) => Math.min(1, Math.max(0, x));
const ramp = (x: number, lo: number, hi: number) => clamp01((x - lo) / (hi - lo));
const usd = (n: number) => `$${Math.round(n).toLocaleString("en-US")}`;

/** 取れない値は中立の 0（その性格は出さない）にして、根拠の表示を null にする。 */
function scoreOrZero(value: number | null, f: (v: number) => number): number {
  return value === null ? 0 : f(value);
}

/** アドレスを 0..360 の色相にする（FNV-1a）。同じアドレスなら必ず同じ。 */
export function hueFromAddress(address: string): number {
  let h = 0x811c9dc5;
  for (let i = 0; i < address.length; i++) {
    h ^= address.charCodeAt(i);
    h = Math.imul(h, 0x01000193) >>> 0;
  }
  return h % 360;
}

export function computePersonality(s: TokenSnapshot): Personality {
  const T = THRESHOLDS;

  const shy = scoreOrZero(
    s.liquidityUsd,
    (v) => 1 - ramp(Math.log10(Math.max(v, 1)), T.liquidityLog.lo, T.liquidityLog.hi),
  );
  const selfish = scoreOrZero(s.top10HolderPct, (v) => ramp(v, T.top10Pct.lo, T.top10Pct.hi));

  const m1 = s.priceChange.h1;
  const m24 = s.priceChange.h24;
  const moody =
    m1 === null && m24 === null
      ? 0
      : Math.max(
          m1 === null ? 0 : clamp01(Math.abs(m1) / T.move1hPct),
          m24 === null ? 0 : ramp(Math.log10(1 + Math.abs(m24)), T.move24hLog.lo, T.move24hLog.hi),
        );

  const ageDays = daysBetween(s.poolCreatedAt, s.fetchedAt);
  const newborn = ageDays === null ? 0 : 1 - clamp01(ageDays / T.newbornDays);

  const popular = scoreOrZero(s.volume24hUsd, (v) =>
    ramp(Math.log10(Math.max(v, 1)), T.volumeLog.lo, T.volumeLog.hi),
  );

  const traits: Record<TraitId, number> = { shy, selfish, moody, newborn, popular };
  const pct = (v: number | null) => (v === null ? null : `${v > 0 ? "+" : ""}${v}%`);

  const evidence: Evidence[] = [
    {
      trait: "shy",
      score: shy,
      label: "流動性",
      display: s.liquidityUsd === null ? null : usd(s.liquidityUsd),
      source: "token.total_reserve_in_usd",
    },
    {
      trait: "selfish",
      score: selfish,
      label: "上位10ウォレットの保有割合",
      display: s.top10HolderPct === null ? null : `${s.top10HolderPct}%`,
      source: "info.holders.distribution_percentage.top_10",
    },
    {
      trait: "moody",
      score: moody,
      label: "値動き（1時間 / 24時間）",
      display: m1 === null && m24 === null ? null : `${pct(m1) ?? "-"} / ${pct(m24) ?? "-"}`,
      source: "pool.price_change_percentage.h1, h24",
    },
    {
      trait: "newborn",
      score: newborn,
      label: "プール作成からの日数",
      display: ageDays === null ? null : `${Math.floor(ageDays)}日`,
      source: "pool.pool_created_at",
    },
    {
      trait: "popular",
      score: popular,
      label: "24時間の出来高",
      display: s.volume24hUsd === null ? null : usd(s.volume24hUsd),
      source: "token.volume_usd.h24",
    },
  ];

  return {
    address: s.address,
    name: s.name,
    symbol: s.symbol,
    category: s.category,
    hue: hueFromAddress(s.address),
    traits,
    evidence,
  };
}

function daysBetween(from: string | null, to: string): number | null {
  if (from === null) return null;
  const a = Date.parse(from);
  const b = Date.parse(to);
  if (Number.isNaN(a) || Number.isNaN(b)) return null;
  return Math.max(0, (b - a) / 86_400_000);
}
