import { readFileSync } from "node:fs";
import { computeMood, computePersonality, toSnapshot } from "core";
import { describe, expect, it } from "vitest";
import { createI18n } from "../src/i18n/i18n.ts";
import { demoReports } from "../src/lib/demo.ts";
import { introLines, moodLines } from "../src/lib/dialogue.ts";
import { formatEvidence } from "../src/lib/evidence.ts";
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

const ja = createI18n("ja");
const en = createI18n("en");

describe("dialogue", () => {
  it("自己紹介は最も強い性格の根拠の数値を、言語ごとの書式で含む", () => {
    // TSLAx は保有の偏り（わがまま 1.00）が最大
    expect(introLines(report, ja)[0]).toBe("はじめまして、Tesla xStockです。");
    expect(introLines(report, ja)[1]).toContain("65.94%");
    expect(introLines(report, en)[0]).toBe("Nice to meet you, I'm Tesla xStock.");
    expect(introLines(report, en)[1]).toContain("65.94%");
    expect(introLines(report, en)[1]).toContain("top 10 wallets");
  });

  it("平常時は撤退を提案しない", () => {
    expect(moodLines(report, ja).join("")).not.toContain("手放す");
    expect(moodLines(report, en).join(" ")).not.toContain("get out");
  });
});

describe("formatEvidence", () => {
  const find = (trait: string) => {
    const e = personality.evidence.find((x) => x.trait === trait);
    if (!e) throw new Error(trait);
    return e;
  };

  it("言語ごとの書式にする", () => {
    expect(formatEvidence(find("shy"), ja)).toBe("$2,015,870");
    expect(formatEvidence(find("moody"), en)).toBe("-0.31% / -2.98%");
    expect(formatEvidence(find("newborn"), ja)).toBe("531日");
    expect(formatEvidence(find("newborn"), en)).toBe("531 days");
  });

  it("取れていなければデータなし", () => {
    const empty = { trait: "selfish", score: 0, values: [null], source: "x" } as const;
    expect(formatEvidence(empty, ja)).toBe("データなし");
    expect(formatEvidence(empty, en)).toBe("No data");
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
    expect(last && moodLines(last, ja).join("")).toContain("流動性が");
    expect(last && moodLines(last, en).join(" ")).toContain("Liquidity is down");
    expect(last && moodLines(last, en).join(" ")).toContain("62%");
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
