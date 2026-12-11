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

/** まだ誰もスカウトしていないときの、おだやかな背景（ブランドのピンク） */
export const IDLE_PARAMS: StageParams = {
  hue: 335 / 360,
  energy: 0.3,
  density: 0.3,
  ...HEALTH.ok,
};

export function stageParams({ personality, mood }: Report): StageParams {
  const { traits, hue } = personality;
  return {
    hue: hue / 360,
    energy: 0.25 + 0.75 * traits.moody,
    density: 0.15 + 0.85 * traits.popular,
    ...HEALTH[mood.health],
  };
}

/** 0..1 の円に収める。範囲内の値はそのまま返す（足し引きの誤差を出さない） */
const wrap01 = (x: number): number => x - Math.floor(x);

/**
 * 目標の値へ、時間をかけてなめらかに近づける。銘柄を切り替えたときや、体調が変わったときに、
 * 背景の色が急に切り替わらないようにする。色相は円なので、近い向きにまわる。
 * `rate` が大きいほど速い（1 秒あたりの近づく割合の目安）。
 */
export function approach(
  current: StageParams,
  target: StageParams,
  dtSec: number,
  rate = 2.5,
): StageParams {
  const k = 1 - Math.exp(-rate * Math.max(0, dtSec));
  const lerp = (a: number, b: number) => a + (b - a) * k;
  // 色相の差を [-0.5, 0.5] に収める（同じ値なら、きっかり 0）
  const diff = target.hue - current.hue;
  const shortest = diff - Math.round(diff);
  return {
    hue: wrap01(current.hue + shortest * k),
    energy: lerp(current.energy, target.energy),
    density: lerp(current.density, target.density),
    calm: lerp(current.calm, target.calm),
    dim: lerp(current.dim, target.dim),
    pulse: lerp(current.pulse, target.pulse),
  };
}

/** スカウトの瞬間の光の輪。1 から始まって 0 まで下がる。 */
export const BURST_MS = 1600;

export function burstProgress(nowMs: number, burstAtMs: number | null): number {
  if (burstAtMs === null) return 0;
  const t = (nowMs - burstAtMs) / BURST_MS;
  return t < 0 || t >= 1 ? 0 : 1 - t;
}
