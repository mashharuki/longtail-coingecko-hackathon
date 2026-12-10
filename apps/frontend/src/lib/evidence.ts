import type { Evidence } from "core";
import type { I18n } from "../i18n/i18n.ts";

/** 性格の根拠の数値を、言語ごとの書式で文字にする。取れていなければ「データなし」。 */
export function formatEvidence(e: Evidence, i18n: I18n): string {
  const [a = null, b = null] = e.values;
  const noData = i18n.t("value.noData");
  switch (e.trait) {
    case "shy":
    case "popular":
      return a === null ? noData : i18n.usd(a);
    case "selfish":
      return a === null ? noData : i18n.pct(a);
    case "newborn":
      return a === null ? noData : i18n.days(a);
    case "moody":
      if (a === null && b === null) return noData;
      return `${a === null ? "-" : i18n.signedPct(a)} / ${b === null ? "-" : i18n.signedPct(b)}`;
  }
}
