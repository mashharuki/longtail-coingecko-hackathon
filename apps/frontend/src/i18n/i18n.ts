import { en, ja, type MessageKey } from "./messages.ts";

export const LANGS = ["ja", "en"] as const;
export type Lang = (typeof LANGS)[number];

const isLang = (v: string | null | undefined): v is Lang => LANGS.includes(v as Lang);

/** 保存した選択を優先し、なければブラウザの第一言語。日本語以外は英語。 */
export function detectLang(stored: string | null, browserLanguages: readonly string[]): Lang {
  if (isLang(stored)) return stored;
  return browserLanguages[0]?.toLowerCase().startsWith("ja") ? "ja" : "en";
}

export interface I18n {
  lang: Lang;
  t: (key: MessageKey, params?: Record<string, string | number>) => string;
  usd: (n: number) => string;
  /** 価格。ロングテールの銘柄は桁が小さいので、整数ではなく有効数字 3 桁（例：$0.0000123、$349） */
  price: (n: number) => string;
  /** 12.3 -> "12.3%"。小数は2桁まで */
  pct: (n: number) => string;
  /** 符号つき。-0.31 -> "-0.31%"、5 -> "+5%" */
  signedPct: (n: number) => string;
  /** 数量（小数は最大 `maxFraction` 桁）。例: 0.2243 */
  amount: (n: number, maxFraction?: number) => string;
  /** 0..1 の比率を整数のパーセントに */
  ratio: (n: number) => string;
  days: (n: number) => string;
  dateTime: (iso: string) => string;
}

export function createI18n(lang: Lang): I18n {
  const dict: Record<MessageKey, string> = lang === "ja" ? ja : en;
  const locale = lang === "ja" ? "ja-JP" : "en-US";
  const t: I18n["t"] = (key, params) =>
    dict[key].replace(/\{(\w+)\}/g, (whole, name: string) =>
      params && name in params ? String(params[name]) : whole,
    );
  const percent = (n: number, signDisplay: "auto" | "exceptZero" = "auto") =>
    `${new Intl.NumberFormat(locale, { maximumFractionDigits: 2, signDisplay }).format(n)}%`;

  return {
    lang,
    t,
    usd: (n) =>
      new Intl.NumberFormat("en-US", {
        style: "currency",
        currency: "USD",
        maximumFractionDigits: 0,
      }).format(n),
    price: (n) =>
      new Intl.NumberFormat("en-US", {
        style: "currency",
        currency: "USD",
        maximumSignificantDigits: 3,
      }).format(n),
    pct: (n) => percent(n),
    signedPct: (n) => percent(n, "exceptZero"),
    amount: (n, maxFraction = 4) =>
      new Intl.NumberFormat(locale, { maximumFractionDigits: maxFraction }).format(n),
    ratio: (n) =>
      new Intl.NumberFormat(locale, { style: "percent", maximumFractionDigits: 0 }).format(n),
    days: (n) => t(n === 1 ? "value.day" : "value.days", { n }),
    dateTime: (iso) => new Date(iso).toLocaleString(locale),
  };
}
