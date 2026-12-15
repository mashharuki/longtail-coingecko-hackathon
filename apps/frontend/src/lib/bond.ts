import type { ReplayRecord } from "./demo.ts";

const stages = ["hello", "familiar", "friends", "trust", "close", "soulmates"] as const;
export const stories = ["cafe", "rain", "encore", "festival", "promise"] as const;

export function resultOf(record: ReplayRecord) {
  if (record.pnlUsd > 0) return "profit";
  if (record.scenario === "decline" && record.choice === "exit") return "protected";
  return "loss";
}

const points = { profit: 5, protected: 8, loss: -3 };
const clamp = (n: number) => Math.max(0, Math.min(100, n));

// 履歴は新しい順。結果と会話を別々に適用し、一度開いたイベントは失わない。
export function bondFrom(records: readonly ReplayRecord[]) {
  let score = 15,
    peak = score,
    total = 0,
    delta = 0,
    bonus = 0,
    change = 0,
    together = 0,
    unlocked = false;
  for (let i = records.length - 1; i >= 0; i--) {
    const r = records[i];
    if (!r) continue;
    const before = score;
    const priorPeak = peak;
    bonus = i === records.length - 1 ? 8 : 0;
    score = clamp(before + bonus + points[resultOf(r)]);
    change = score - before - bonus;
    together = r.gesture ? Math.min(3, 100 - score) : 0;
    score += together;
    delta = score - before;
    peak = Math.max(peak, score);
    unlocked = Math.floor(priorPeak / 20) < Math.floor(peak / 20);
    total += r.pnlUsd;
  }
  const level = Math.floor(score / 20);
  const opened = Math.floor(peak / 20);
  return {
    score,
    level,
    stage: stages[level] ?? "hello",
    opened,
    unlocked,
    total,
    delta,
    bonus,
    change,
    together,
    count: records.length,
  };
}
export type Bond = ReturnType<typeof bondFrom>;
