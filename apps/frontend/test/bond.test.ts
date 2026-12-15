import { expect, it } from "vitest";
import { bondFrom } from "../src/lib/bond.ts";
import { replayRecord } from "../src/lib/demo.ts";
import { loadReplayRecords, saveGesture, saveReplayRecord } from "../src/lib/storage.ts";
import { memoryStorage } from "./helpers.ts";

const at = "2026-12-15T00:00:00Z";
const loss = replayRecord("half", "decline", at);
const gain = replayRecord("wait", "recovery", at);
const protectedLoss = replayRecord("exit", "decline", at);
it("applies the first bonus once, scores the simulated outcome, and retains memories after a loss", () => {
  expect(bondFrom([])).toMatchObject({ score: 15, opened: 0 });
  expect(bondFrom([loss])).toMatchObject({ score: 20, delta: 5, unlocked: true, opened: 1 });
  expect(bondFrom([loss, loss])).toMatchObject({
    score: 17,
    delta: -3,
    unlocked: false,
    opened: 1,
  });
  expect(bondFrom([gain, loss])).toMatchObject({ score: 25, delta: 5, total: -15 });
  expect(bondFrom([protectedLoss, loss])).toMatchObject({ score: 28, delta: 8 });
  expect(bondFrom(Array(40).fill(gain))).toMatchObject({ score: 100, opened: 5, delta: 0 });
  expect(bondFrom(Array(40).fill(loss))).toMatchObject({ score: 0, opened: 1 });
});
it("records the actual reply and only one shared moment per replay, scoped to the mint", () => {
  const s = memoryStorage();
  saveReplayRecord(s, "a", { ...loss, line: "今日は一緒に帰ろう。" });
  expect(saveGesture(s, "b", at, "stars")).toBe(false);
  expect(saveGesture(s, "a", "stale", "stars")).toBe(false);
  expect(saveGesture(s, "a", at, "tea")).toBe(true);
  expect(saveGesture(s, "a", at, "stars")).toBe(false);
  const records = loadReplayRecords(s, "a");
  expect(records).toEqual([{ ...loss, line: "今日は一緒に帰ろう。", gesture: "tea" }]);
  expect(bondFrom(records)).toMatchObject({ score: 23, count: 1 });
});
