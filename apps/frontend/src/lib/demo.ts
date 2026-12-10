import { computeMood, computePersonality, type TokenSnapshot } from "core";
import type { Report } from "./report.ts";

const MINUTE = 60_000;

/**
 * 実データは都合よく悪化しないので、いまの値から悪化していく過去データを作って再生する。
 * 画面には「デモ用の再生データ」と必ず出す。
 */
function demoSnapshots(base: TokenSnapshot): TokenSnapshot[] {
  const at = (n: number) => new Date(Date.parse(base.fetchedAt) + n * MINUTE).toISOString();
  const liq = (k: number) => (base.liquidityUsd === null ? null : base.liquidityUsd * k);
  return [
    base,
    {
      ...base,
      fetchedAt: at(10),
      liquidityUsd: liq(0.68),
      priceChange: { h1: -4, h6: -6, h24: -9 },
    },
    {
      ...base,
      fetchedAt: at(20),
      liquidityUsd: liq(0.38),
      priceChange: { h1: -14, h6: -18, h24: -22 },
      trades1h: { buys: 14, sells: 96 },
    },
  ];
}

export function demoReports(base: TokenSnapshot): Report[] {
  const personality = computePersonality(base);
  return demoSnapshots(base).map((snapshot, i, all) => ({
    snapshot,
    personality,
    mood: computeMood(personality, i === 0 ? null : (all[0] ?? null), snapshot),
  }));
}
