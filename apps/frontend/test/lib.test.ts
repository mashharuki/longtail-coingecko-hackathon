import { readFileSync } from "node:fs";
import { computeMood, computePersonality, toSnapshot } from "core";
import { describe, expect, it } from "vitest";
import { demoReports } from "../src/lib/demo.ts";
import { introLines, moodLines } from "../src/lib/dialogue.ts";
import type { Report } from "../src/lib/report.ts";
import { toCharacterInput } from "../src/lib/report.ts";
import { clearOshi, loadOshi, saveOshi } from "../src/lib/storage.ts";

const raw = JSON.parse(
  readFileSync(
    new URL("../../../packages/core/test/fixtures/frozen/tslax.json", import.meta.url),
    "utf8",
  ),
);
const snapshot = toSnapshot(raw);
const personality = computePersonality(snapshot);
const report: Report = { snapshot, personality, mood: computeMood(personality, null, snapshot) };

const memoryStorage = () => {
  const m = new Map<string, string>();
  return {
    getItem: (k: string) => m.get(k) ?? null,
    setItem: (k: string, v: string) => void m.set(k, v),
    removeItem: (k: string) => void m.delete(k),
  };
};

describe("dialogue", () => {
  it("自己紹介は最も強い性格の根拠の数値を含む", () => {
    const lines = introLines(report);
    expect(lines[0]).toContain("Tesla xStock");
    // TSLAx は保有の偏り（わがまま 1.00）が最大
    expect(lines[1]).toContain("65.9416%");
  });

  it("平常時は撤退を提案しない", () => {
    expect(moodLines(report).join("")).not.toContain("手放す");
  });
});

describe("demoReports", () => {
  const steps = demoReports(snapshot);

  it("3コマで、最後に撤退を提案する", () => {
    expect(steps).toHaveLength(3);
    expect(steps[0]?.mood.suggestRetreat).toBe(false);
    expect(steps[2]?.mood.suggestRetreat).toBe(true);
  });

  it("途中は警告（まだ提案しない）", () => {
    expect(steps[1]?.mood.health).toBe("warning");
    expect(steps[1]?.mood.suggestRetreat).toBe(false);
  });

  it("最後の台詞に根拠の数値が出る", () => {
    const last = steps[2];
    expect(last && moodLines(last).join("")).toContain("流動性が");
  });

  it("性格は変わらず、機嫌だけ変わる", () => {
    expect(steps.every((s) => s.personality === steps[0]?.personality)).toBe(true);
  });
});

describe("storage", () => {
  it("保存して読み戻せる", () => {
    const s = memoryStorage();
    saveOshi(s, snapshot);
    expect(loadOshi(s)).toEqual(snapshot);
    clearOshi(s);
    expect(loadOshi(s)).toBeNull();
  });

  it("壊れた値は無視する", () => {
    const s = memoryStorage();
    s.setItem("oshi-scout:v1", "{not json");
    expect(loadOshi(s)).toBeNull();
    s.setItem("oshi-scout:v1", JSON.stringify({ baseline: { address: 1 } }));
    expect(loadOshi(s)).toBeNull();
  });
});

describe("toCharacterInput", () => {
  it("アドレスを seed に、機嫌を表情にする", () => {
    const input = toCharacterInput(report);
    expect(input.seed).toBe(snapshot.address);
    expect(input.expression).toBe(report.mood.expression);
    expect(input.category).toBe("tokenized_stock");
  });
});
