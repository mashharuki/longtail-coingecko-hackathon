import type { CharacterInput } from "character";
import type { Mood, Personality, TokenSnapshot } from "core";

/** 画面に出す1回分の結果。API の応答と、デモ再生の1コマが同じ形。 */
export interface Report {
  snapshot: TokenSnapshot;
  personality: Personality;
  mood: Mood;
}

export function toCharacterInput({ personality, mood }: Report): CharacterInput {
  return {
    seed: personality.address,
    category: personality.category,
    hue: personality.hue,
    traits: personality.traits,
    expression: mood.expression,
  };
}
