import { readFileSync } from "node:fs";
import { computeMood, computePersonality, toSnapshot } from "core";
import type { Report } from "../src/lib/report.ts";

/** 値を固定した TSLAx の実データから作る、テスト共通の1回分の結果 */
const raw = JSON.parse(
  readFileSync(
    new URL("../../../packages/core/test/fixtures/frozen/tslax.json", import.meta.url),
    "utf8",
  ),
);

export const snapshot = toSnapshot(raw);
export const personality = computePersonality(snapshot);
export const report: Report = {
  snapshot,
  personality,
  mood: computeMood(personality, null, snapshot),
};

/** localStorage の代わり（getItem / setItem / removeItem だけ） */
export const memoryStorage = () => {
  const m = new Map<string, string>();
  return {
    getItem: (k: string) => m.get(k) ?? null,
    setItem: (k: string, v: string) => void m.set(k, v),
    removeItem: (k: string) => void m.delete(k),
  };
};
