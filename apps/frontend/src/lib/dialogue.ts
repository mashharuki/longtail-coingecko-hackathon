import { type Alert, TRAIT_IDS, type TraitId } from "core";
import type { I18n } from "../i18n/i18n.ts";
import type { Replay, ReplayRecord } from "./demo.ts";
import { formatEvidence } from "./evidence.ts";
import type { Report } from "./report.ts";

/** 台詞はここで決める。性格と機嫌は core の数値で決まり、ここは言い回しの選択だけ。 */

const FALLBACK_TRAIT: TraitId = "popular";

function dominantTrait(r: Report): TraitId {
  const traits = r.personality.traits;
  return TRAIT_IDS.reduce((best, t) => (traits[t] > traits[best] ? t : best), FALLBACK_TRAIT);
}

function alertLine(a: Alert, i18n: I18n): string {
  switch (a.kind) {
    case "liquidity_drain":
      return i18n.t("alert.liquidity_drain", {
        drop: i18n.ratio(a.dropRatio),
        previous: i18n.usd(a.previousUsd),
        current: i18n.usd(a.currentUsd),
      });
    case "price_drop":
      return i18n.t("alert.price_drop", {
        drop: i18n.ratio(a.dropRatio),
        previous: i18n.price(a.previousUsd),
        current: i18n.price(a.currentUsd),
      });
    case "heavy_selling":
      return i18n.t("alert.heavy_selling", {
        share: i18n.ratio(a.sellShare),
        change: i18n.signedPct(a.priceChange1hPct),
        sells: a.sells,
        buys: a.buys,
      });
  }
}

export function introLines(r: Report, i18n: I18n): string[] {
  const trait = dominantTrait(r);
  const evidence = r.personality.evidence.find((e) => e.trait === trait);
  const value = evidence ? formatEvidence(evidence, i18n) : i18n.t("value.noData");
  return [i18n.t("intro.hello", { name: r.personality.name }), i18n.t(`intro.${trait}`, { value })];
}

/**
 * 機嫌の台詞。`watching` は、登録して実際に見守っているとき（60 秒ごとの確認が動いているとき）だけ true。
 * 見守っていないのに「知らせる」とは言わない（デモ再生や、登録していないトークン）。
 */
export function moodLines(r: Report, i18n: I18n, watching = false): string[] {
  const { mood } = r;
  const alerts = mood.alerts.map((a) => alertLine(a, i18n));
  if (mood.suggestRetreat) return [...alerts, i18n.t("mood.retreat")];
  if (mood.health === "warning") return [...alerts, i18n.t("mood.warning")];
  return [i18n.t(watching ? "mood.okWatching" : "mood.ok")];
}

export function replayLines(replay: Replay, report: Report, i18n: I18n, previous?: ReplayRecord) {
  const { t } = i18n;
  switch (replay.phase) {
    case "opening":
      return [t(previous ? `replay.memory.${previous.choice}` : "replay.line.opening")];
    case "decision":
      return [
        ...report.mood.alerts.map((alert) => alertLine(alert, i18n)),
        t("replay.line.decision"),
      ];
    case "reply":
      return [t(`replay.reply.${replay.choice}`)];
    case "outcome":
      return [t(`replay.line.${replay.scenario}.${replay.choice}`)];
  }
}
