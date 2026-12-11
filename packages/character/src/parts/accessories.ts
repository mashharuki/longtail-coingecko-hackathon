import type { Paint } from "../color.ts";
import type { Pose, TraitId } from "../types.ts";

const SKIN = "#FFEDE3";
const SKIN_LINE = "#F2B8A2";

function arm(d: string): string {
  return (
    `<path d="${d}" fill="none" stroke="${SKIN_LINE}" style="stroke-width: 12; stroke-linecap: round"></path>` +
    `<path d="${d}" fill="none" stroke="${SKIN}" style="stroke-width: 9; stroke-linecap: round"></path>`
  );
}

function hands(r: number, points: readonly (readonly [number, number])[]): string {
  return points
    .map(
      ([x, y]) =>
        `<circle cx="${x}" cy="${y}" r="${r}" fill="${SKIN}" stroke="${SKIN_LINE}" style="stroke-width: 1.5"></circle>`,
    )
    .join("");
}

/** Arms behind the top (back) and in front of it (front), from the sheet. */
export const POSES: Record<Pose, { back: string; front: string }> = {
  side: {
    back: arm("M78 206 Q69 228 74 250 M162 206 Q171 228 166 250"),
    front: hands(6.5, [
      [74, 252],
      [166, 252],
    ]),
  },
  chest: {
    back: "",
    front:
      arm("M80 206 Q86 226 110 224 M160 206 Q154 226 130 224") +
      hands(7, [
        [113, 223],
        [127, 223],
      ]),
  },
  "hand-over-heart": {
    back: arm("M162 206 Q171 228 166 250"),
    front:
      arm("M80 206 Q89 230 111 214") +
      hands(6.5, [
        [113, 212],
        [166, 252],
      ]),
  },
  "reach-out": {
    back: arm("M78 206 Q69 228 74 250"),
    front:
      arm("M160 206 Q173 230 192 213") +
      hands(6.5, [
        [74, 252],
        [195, 211],
      ]),
  },
  wave: {
    back: arm("M78 206 Q69 228 74 250"),
    front:
      arm("M160 206 Q187 213 190 180") +
      hands(6.5, [[74, 252]]) +
      `<path d="M185 180 Q180 178 181 174 Q183 172 186 176 L187 166 Q190 162 192 166 L192 172 L195 166 Q198 164 199 168 L198 175 L201 172 Q204 172 203 176 Q199 184 193 186 Q188 186 185 180 Z" fill="${SKIN}" stroke="${SKIN_LINE}" stroke-width="1.5" stroke-linejoin="round"/>`,
  },
};

export interface Accessory {
  /** Drawn over the hairstyle's bangs, under the ahoge and brows. */
  bangs?: Paint;
  /** Drawn above the hair ornaments. */
  top?: Paint;
  pose?: Pose;
  /** Look away when the expression does not already move the pupils. */
  gazeAway?: boolean;
  wobbly?: boolean;
}

// The sheet has no long bangs; these follow its zigzag bang style.
const LONG_BANGS_EDGE =
  "M174 100 L166 110 L158 96 L150 112 L142 96 L132 114 L124 98 L116 114 L108 96 L98 112 L90 96 L82 110 L74 98 L66 104";

/** One accessory per trait, shown when the trait's score reaches ACCESSORY_THRESHOLD. */
export const ACCESSORIES: Record<TraitId, Accessory> = {
  shy: {
    pose: "chest",
    gazeAway: true,
    bangs: (c) =>
      `<path d="M64 72 L176 72 ${LONG_BANGS_EDGE.slice(1)} Z" fill="${c.hair}"></path>` +
      `<path d="${LONG_BANGS_EDGE}" fill="none" stroke="${c.hairDark}" style="stroke-width: 2; stroke-linejoin: round; stroke-linecap: round"></path>` +
      `<path d="M100 82 L98 104 M120 80 L120 106 M140 82 L142 104" fill="none" stroke="${c.hairDark}" style="stroke-width: 1.4; stroke-linecap: round; opacity: 0.6"></path>`,
  },
  selfish: {
    top: () =>
      `<g transform="rotate(-16 82 46)"><path d="M62 56 L65 34 L75 46 L82 28 L89 46 L99 34 L102 56 Z" fill="#FFD66B" stroke="#E2A93B" style="stroke-width: 2; stroke-linejoin: round"></path><circle cx="82" cy="49" r="3.5" fill="#FF6F9C"></circle></g>`,
  },
  moody: { wobbly: true },
  newborn: {
    top: () =>
      `<g><path d="M64 90 L64 112 L52 105 C47 97 52 90 64 90 Z" fill="#FFD84D" stroke="#E2B526" style="stroke-width: 1.5"></path><path d="M64 90 C76 90 81 97 76 105 L64 112 Z" fill="#43C38B" stroke="#2E9E6E" style="stroke-width: 1.5"></path></g>`,
  },
  popular: {
    top: () =>
      `<path d="M24 54 Q24 66 36 66 Q24 66 24 78 Q24 66 12 66 Q24 66 24 54 Z M218 120 Q218 130 228 130 Q218 130 218 140 Q218 130 208 130 Q218 130 218 120 Z M28 190 Q28 198 36 198 Q28 198 28 206 Q28 198 20 198 Q28 198 28 190 Z" fill="#FFD66B"></path>`,
  },
};

export const ACCESSORY_THRESHOLD = 0.6;
