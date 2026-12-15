import { computeMood, computePersonality, type TokenSnapshot } from "core";
import { z } from "zod";
import type { Report } from "./report.ts";

export const REPLAY_CHOICES = ["wait", "half", "exit"] as const;
export type ReplayChoice = (typeof REPLAY_CHOICES)[number];

const scenarios = ["decline", "recovery"] as const;
type Scenario = (typeof scenarios)[number];

export const REPLAY_START_USD = 100;
export const REPLAY_DECISION_USD = 86;
const END_VALUE = { decline: 60, recovery: 112 };
const SOLD_SHARE = { wait: 0, half: 0.5, exit: 1 };

export const gestures = ["tea", "stars"] as const;
export type Gesture = (typeof gestures)[number];

export const replayRecordSchema = z.object({
  finishedAt: z.iso.datetime(),
  choice: z.enum(REPLAY_CHOICES),
  scenario: z.enum(scenarios),
  cashUsd: z.number().nonnegative(),
  holdingsUsd: z.number().nonnegative(),
  pnlUsd: z.number(),
  gesture: z.enum(gestures).optional(),
  line: z.string().max(400).optional(),
});

export type ReplayRecord = z.infer<typeof replayRecordSchema>;

export type Replay = {
  steps: [Report, Report, Report];
  scenario: Scenario;
} & (
  | { phase: "opening" | "decision" }
  | { phase: "reply"; choice: ReplayChoice }
  | { phase: "outcome"; choice: ReplayChoice; record: ReplayRecord; saved: boolean }
);

export function replayQuote(choice: ReplayChoice) {
  const soldShare = SOLD_SHARE[choice];
  return { cashUsd: REPLAY_DECISION_USD * soldShare, remaining: 1 - soldShare };
}

export function replayMarketMove(scenario: Scenario): number {
  return ((END_VALUE[scenario] - REPLAY_START_USD) / REPLAY_START_USD) * 100;
}

export function replayRecord(
  choice: ReplayChoice,
  scenario: Scenario,
  finishedAt: string,
): ReplayRecord {
  const { cashUsd, remaining } = replayQuote(choice);
  const holdingsUsd = END_VALUE[scenario] * remaining;
  return {
    finishedAt,
    choice,
    scenario,
    cashUsd,
    holdingsUsd,
    pnlUsd: cashUsd + holdingsUsd - REPLAY_START_USD,
  };
}

/** 練習用の値動き。プレイヤーの選択は相場に影響しない。 */
export function demoReports(base: TokenSnapshot, scenario: Scenario = "decline"): Replay["steps"] {
  const startPrice = base.priceUsd && base.priceUsd > 0 ? base.priceUsd : 1;
  const opening: TokenSnapshot = {
    ...base,
    priceUsd: startPrice,
    priceChange: { h1: 0, h6: 0, h24: 0 },
  };
  const at = (minutes: number) =>
    new Date(Date.parse(base.fetchedAt) + minutes * 60_000).toISOString();
  const price = (value: number) => startPrice * (value / REPLAY_START_USD);
  const liq = (ratio: number) => (base.liquidityUsd === null ? null : base.liquidityUsd * ratio);
  const decision: TokenSnapshot = {
    ...opening,
    fetchedAt: at(10),
    priceUsd: price(REPLAY_DECISION_USD),
    liquidityUsd: liq(0.68),
    priceChange: { h1: -14, h6: -14, h24: -14 },
    trades1h: { buys: 45, sells: 55 },
  };
  const ending: TokenSnapshot =
    scenario === "decline"
      ? {
          ...decision,
          fetchedAt: at(20),
          priceUsd: price(END_VALUE.decline),
          liquidityUsd: liq(0.38),
          priceChange: { h1: -40, h6: -40, h24: -40 },
          trades1h: { buys: 14, sells: 96 },
        }
      : {
          ...decision,
          fetchedAt: at(20),
          priceUsd: price(END_VALUE.recovery),
          liquidityUsd: liq(0.95),
          priceChange: { h1: 12, h6: 12, h24: 12 },
          trades1h: { buys: 60, sells: 30 },
        };
  const personality = computePersonality(base);
  const report = (snapshot: TokenSnapshot, previous: TokenSnapshot | null): Report => ({
    snapshot,
    personality,
    mood: computeMood(personality, previous, snapshot),
  });
  return [report(opening, null), report(decision, opening), report(ending, opening)];
}
