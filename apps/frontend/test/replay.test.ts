import { describe, expect, it } from "vitest";
import { createI18n } from "../src/i18n/i18n.ts";
import { demoReports, replayQuote, replayRecord } from "../src/lib/demo.ts";
import { replayLines } from "../src/lib/dialogue.ts";
import { loadReplayRecords, saveReplayRecord } from "../src/lib/storage.ts";
import { memoryStorage, snapshot } from "./helpers.ts";

const finishedAt = "2026-12-11T03:00:00.000Z";

describe("market replay", () => {
  it.each([
    ["wait", 0, 1, 60, -40, 112, 12],
    ["half", 43, 0.5, 30, -27, 56, -1],
    ["exit", 86, 0, 0, -14, 0, -14],
  ] as const)(
    "settles %s at the same decision quote on either price path",
    (choice, cashUsd, remaining, declineHoldings, declinePnl, recoveryHoldings, recoveryPnl) => {
      expect(replayQuote(choice)).toEqual({ cashUsd, remaining });
      expect(replayRecord(choice, "decline", finishedAt)).toMatchObject({
        cashUsd,
        holdingsUsd: declineHoldings,
        pnlUsd: declinePnl,
      });
      expect(replayRecord(choice, "recovery", finishedAt)).toMatchObject({
        cashUsd,
        holdingsUsd: recoveryHoldings,
        pnlUsd: recoveryPnl,
      });
    },
  );

  it("uses the same warning before both outcomes, even if the token has no price or liquidity", () => {
    const base = { ...snapshot, priceUsd: null, liquidityUsd: null };
    const decline = demoReports(base, "decline");
    const recovery = demoReports(base, "recovery");
    expect(decline[1]).toEqual(recovery[1]);
    expect(decline[1].mood.health).toBe("warning");
    expect(decline[2].mood.health).toBe("critical");
    expect(recovery[2].mood.health).toBe("ok");
  });

  it("remembers a previous choice and reacts to a new choice", () => {
    const i18n = createI18n("ja");
    const steps = demoReports(snapshot, "recovery");
    const opening = { steps, scenario: "recovery", phase: "opening" } as const;
    const previous = replayRecord("exit", "decline", finishedAt);
    expect(replayLines(opening, steps[0], i18n, previous).join("")).toContain("また会いに来て");
    const reply = { ...opening, phase: "reply", choice: "half" } as const;
    expect(replayLines(reply, steps[1], i18n).join("")).toContain("半分だけ手放す");
  });

  it("keeps replay results separate by token and reports storage failures", () => {
    const storage = memoryStorage();
    const first = replayRecord("wait", "decline", finishedAt);
    const second = replayRecord("half", "recovery", "2026-12-11T04:00:00.000Z");
    expect(saveReplayRecord(storage, "tokenA", first)).toBe(true);
    expect(saveReplayRecord(storage, "tokenA", second)).toBe(true);
    expect(loadReplayRecords(storage, "tokenA")).toEqual([second, first]);
    expect(loadReplayRecords(storage, "tokenB")).toEqual([]);
    expect(
      saveReplayRecord(
        {
          ...storage,
          setItem: () => {
            throw new Error("storage unavailable");
          },
        },
        "tokenA",
        first,
      ),
    ).toBe(false);
  });
});
