import { TRAIT_IDS, type TraitId } from "core";
import type { Report } from "./report.ts";

/** 台詞はここで決める。性格と機嫌は core の数値で決まり、ここは言い回しだけ。 */

const FALLBACK_TRAIT: TraitId = "popular";

function dominantTrait(r: Report): TraitId {
  const traits = r.personality.traits;
  return TRAIT_IDS.reduce((best, t) => (traits[t] > traits[best] ? t : best), FALLBACK_TRAIT);
}

function display(r: Report, trait: TraitId): string {
  return r.personality.evidence.find((e) => e.trait === trait)?.display ?? "データなし";
}

export function introLines(r: Report): string[] {
  const name = r.personality.name;
  const trait = dominantTrait(r);
  const hello = `はじめまして、${name}です。`;
  const byTrait: Record<TraitId, string> = {
    shy: `流動性が ${display(r, "shy")} しかなくて、ちょっと人見知りなの…`,
    selfish: `上位10ウォレットが ${display(r, "selfish")} も持ってるの。私のことは特別扱いしてね`,
    moody: `値動きが ${display(r, "moody")} で、気持ちが落ち着かなくて…`,
    newborn: `プールができて ${display(r, "newborn")}。まだ生まれたてなの`,
    popular: `24時間で ${display(r, "popular")} も取引されてるの。みんな見てくれてるみたい`,
  };
  return [hello, byTrait[trait]];
}

export function moodLines(r: Report): string[] {
  const { mood } = r;
  const alerts = mood.alerts.map((a) => a.message);
  if (mood.suggestRetreat) {
    return [...alerts, "もう無理かも。ここで手放すのを提案するね。決めるのはあなただよ"];
  }
  if (mood.health === "warning") return [...alerts, "ちょっと調子が悪いかも。様子を見ててね"];
  return ["いまは元気だよ。変わったことがあったらすぐ知らせるね"];
}
