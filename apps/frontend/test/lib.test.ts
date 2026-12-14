import { computeMood } from "core";
import { describe, expect, it } from "vitest";
import { createI18n } from "../src/i18n/i18n.ts";
import { demoReports } from "../src/lib/demo.ts";
import { introLines, moodLines } from "../src/lib/dialogue.ts";
import { formatEvidence } from "../src/lib/evidence.ts";
import { toCharacterInput } from "../src/lib/report.ts";
import { loadRoster, saveRoster } from "../src/lib/storage.ts";
import { memoryStorage, personality, report, snapshot } from "./helpers.ts";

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
  it("1人分の旧データを引き継ぎ、追加・個別解除・全解除ができる", () => {
    const s = memoryStorage();
    s.setItem("oshi-scout:v1", JSON.stringify({ baseline: snapshot }));
    expect(loadRoster(s)).toEqual([snapshot]);
    const second = { ...snapshot, address: "So11111111111111111111111111111111111111112" };
    saveRoster(s, [snapshot, second]);
    expect(loadRoster(s)).toEqual([snapshot, second]);
    saveRoster(s, [second]);
    expect(loadRoster(s)).toEqual([second]);
    saveRoster(s, []);
    expect(loadRoster(s)).toEqual([]);
  });

  it("同じアドレスの重複は最初の基準値だけを残す", () => {
    const s = memoryStorage();
    saveRoster(s, [snapshot, { ...snapshot, priceUsd: 42 }]);
    expect(loadRoster(s)).toEqual([snapshot]);
  });

  it("壊れた値は無視する", () => {
    const s = memoryStorage();
    s.setItem("oshi-scout:v1", "{not json");
    expect(loadRoster(s)).toEqual([]);
    s.setItem("oshi-scout:v1", JSON.stringify({ baseline: { address: 1 } }));
    expect(loadRoster(s)).toEqual([]);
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

describe("price_drop の台詞", () => {
  const drop = (price: number) => {
    const curr = { ...snapshot, priceUsd: price };
    return {
      snapshot: curr,
      personality,
      mood: computeMood(personality, { ...snapshot, priceUsd: 0.0000123 }, curr),
    };
  };

  it("下落率と、登録時・いまの価格が、日英で出る（小さい価格も潰れない）", () => {
    const r = drop(0.0000085);
    expect(r.mood.suggestRetreat).toBe(true);
    const en = moodLines(r, createI18n("en")).join(" ");
    expect(en).toContain(
      "The price is down 31% from the reference point ($0.0000123 → $0.0000085)",
    );
    const ja = moodLines(r, createI18n("ja")).join("");
    expect(ja).toContain("価格が基準の時点から31%下がりました（$0.0000123 → $0.0000085）");
  });
});

describe("機嫌の台詞は、実際の動きより強く言わない", () => {
  const ja = createI18n("ja");
  const en = createI18n("en");

  it("見守っていないときは、知らせるとは言わない", () => {
    expect(moodLines(report, ja).join("")).toBe("いまは元気だよ。");
    expect(moodLines(report, en).join(" ")).toBe("I'm doing fine right now.");
  });

  it("見守っているときは、確認の間隔（1 分ごと）を言う", () => {
    expect(moodLines(report, ja, true).join("")).toContain("1分ごと");
    expect(moodLines(report, en, true).join(" ")).toContain("every minute");
  });

  it("どの言い方にも、「すぐ」「right away」「immediately」「instantly」は入らない", () => {
    for (const watching of [false, true]) {
      const text = [ja, en].flatMap((i18n) => moodLines(report, i18n, watching)).join(" ");
      expect(text).not.toMatch(/すぐ|right away|immediately|instantly|real-?time/i);
    }
  });
});
