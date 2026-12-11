import { describe, expect, it } from "vitest";
import { createI18n, detectLang } from "../src/i18n/i18n.ts";
import { en, ja } from "../src/i18n/messages.ts";

describe("辞書", () => {
  it("英語は日本語と同じキーをすべて持ち、空の文はない", () => {
    expect(Object.keys(en).sort()).toEqual(Object.keys(ja).sort());
    for (const dict of [ja, en]) {
      for (const [key, value] of Object.entries(dict)) expect(value.trim(), key).not.toBe("");
    }
  });

  it("差し込みの名前が言語で食い違わない", () => {
    const names = (s: string) => [...s.matchAll(/\{(\w+)\}/g)].map((m) => m[1]).sort();
    for (const key of Object.keys(ja) as (keyof typeof ja)[]) {
      expect(names(en[key]), key).toEqual(names(ja[key]));
    }
  });
});

describe("detectLang", () => {
  it("保存した選択を優先する", () => {
    expect(detectLang("en", ["ja-JP"])).toBe("en");
    expect(detectLang("ja", ["en-US"])).toBe("ja");
  });

  it("保存が無ければブラウザの第一言語。日本語以外は英語", () => {
    expect(detectLang(null, ["ja-JP", "en-US"])).toBe("ja");
    expect(detectLang(null, ["ja"])).toBe("ja");
    expect(detectLang(null, ["en-US", "ja"])).toBe("en");
    expect(detectLang(null, ["fr-FR"])).toBe("en");
    expect(detectLang(null, [])).toBe("en");
  });

  it("おかしな保存値は無視する", () => {
    expect(detectLang("de", ["ja"])).toBe("ja");
  });
});

describe("createI18n", () => {
  it("差し込みと未指定の扱い", () => {
    const i18n = createI18n("en");
    expect(i18n.t("intro.hello", { name: "Tesla xStock" })).toBe(
      "Nice to meet you, I'm Tesla xStock.",
    );
    expect(i18n.t("intro.hello")).toContain("{name}");
  });

  it("数値の書式は言語で変わる", () => {
    const ja = createI18n("ja");
    const en = createI18n("en");
    expect(ja.usd(2015870.4)).toBe("$2,015,870");
    expect(en.usd(2015870.4)).toBe("$2,015,870");
    expect(ja.pct(65.9416)).toBe("65.94%");
    expect(ja.signedPct(-0.31)).toBe("-0.31%");
    expect(en.signedPct(5)).toBe("+5%");
    expect(en.signedPct(0)).toBe("0%");
    expect(ja.ratio(0.624)).toBe("62%");
  });

  it("日数は単数と複数を分ける（英語）", () => {
    expect(createI18n("en").days(1)).toBe("1 day");
    expect(createI18n("en").days(531)).toBe("531 days");
    expect(createI18n("ja").days(531)).toBe("531日");
  });
});

describe("price（ロングテールの価格）", () => {
  it("小さい価格は有効数字 3 桁で、普通の価格は読みやすく出す", () => {
    for (const lang of ["ja", "en"] as const) {
      const i18n = createI18n(lang);
      expect(i18n.price(0.0000123)).toBe("$0.0000123");
      expect(i18n.price(0.000_012_345_6)).toBe("$0.0000123");
      expect(i18n.price(348.6278)).toBe("$349");
      expect(i18n.price(1)).toBe("$1");
      expect(i18n.price(2.5)).toBe("$2.5");
    }
  });
});
