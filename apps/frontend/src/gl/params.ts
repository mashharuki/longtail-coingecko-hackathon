import type { Report } from "../lib/report.ts";

/** シェーダーに渡す値。すべて 0..1。どれもキャラのデータから決まる（飾りのための値ではない）。 */
export interface StageParams {
  /** 銘柄の色相（アドレスから決まる、キャラの髪色と同じ） */
  hue: number;
  /** 動きの速さ。情緒不安定なほど大きい */
  energy: number;
  /** きらめきの量。人気者なほど多い */
  density: number;
  /** 色のくすみ。不調ほど大きい */
  calm: number;
  /** 暗さ */
  dim: number;
  /** 画面の縁の鼓動。critical のときだけ */
  pulse: number;
}

const HEALTH = {
  ok: { calm: 0, dim: 0, pulse: 0 },
  warning: { calm: 0.4, dim: 0.15, pulse: 0 },
  critical: { calm: 0.75, dim: 0.4, pulse: 1 },
} as const;

export function stageParams({ personality, mood }: Report): StageParams {
  const { traits, hue } = personality;
  return {
    hue: hue / 360,
    energy: 0.25 + 0.75 * traits.moody,
    density: 0.15 + 0.85 * traits.popular,
    ...HEALTH[mood.health],
  };
}

/** スカウトの瞬間の光の輪。1 から始まって 0 まで下がる。 */
export const BURST_MS = 1600;

export function burstProgress(nowMs: number, burstAtMs: number | null): number {
  if (burstAtMs === null) return 0;
  const t = (nowMs - burstAtMs) / BURST_MS;
  return t < 0 || t >= 1 ? 0 : 1 - t;
}
