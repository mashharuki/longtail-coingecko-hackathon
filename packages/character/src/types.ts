// Local copy of the input shape. packages/core will own these types later.
export const TRAIT_IDS = ["shy", "selfish", "moody", "newborn", "popular"] as const;
export type TraitId = (typeof TRAIT_IDS)[number];

export const CATEGORIES = ["meme", "defi", "stable", "tokenized_stock", "other"] as const;
export type Category = (typeof CATEGORIES)[number];

export const EXPRESSIONS = [
  "normal",
  "smile",
  "shy",
  "smug",
  "anxious",
  "teary",
  "sleepy",
  "sick",
] as const;
export type Expression = (typeof EXPRESSIONS)[number];

export type Pose = "side" | "chest" | "hand-over-heart" | "reach-out" | "wave";

export interface CharacterInput {
  /** Token address. */
  seed: string;
  category: Category;
  /** 0-360. */
  hue: number;
  /** Each score is 0..1. */
  traits: Record<TraitId, number>;
  expression: Expression;
  pose?: Pose;
}
