import { both, lines } from "../svg.ts";
import type { Expression } from "../types.ts";

export type BrowId = "n" | "w" | "c" | "t";
/** Open, half-lidded, or closed eyes. */
type EyeState = "open" | "lidded" | "closedArc";
type FaceFx = "tear" | "sweat" | "sheet" | "zzz" | "spark";

export interface Face {
  eyes: EyeState;
  mouth: string;
  mouthFill: string;
  brow: BrowId;
  blush: number;
  fx: readonly FaceFx[];
  /** Pupil offset. */
  gaze: readonly [number, number];
}

const BASE: Face = {
  eyes: "open",
  mouth: "M113 160 Q120 167 128 159",
  mouthFill: "none",
  brow: "n",
  blush: 0.58,
  fx: [],
  gaze: [0, 0],
};

// Ported from the concept sheet's expression table ("smug" is the sheet's "doya").
export const FACES: Record<Expression, Face> = {
  normal: BASE,
  smile: {
    ...BASE,
    mouth: "M109 157 Q120 160 131 156 Q129 171 120 172 Q112 171 109 157 Z",
    mouthFill: "#E7839D",
    blush: 0.92,
  },
  shy: {
    ...BASE,
    mouth: "M111 161 q2.5 -2.5 4.5 0 q2.5 2.5 4.5 0 q2.5 -2.5 4.5 0 q2.5 2.5 4.5 0",
    brow: "w",
    blush: 1,
    gaze: [5, 2],
  },
  smug: {
    ...BASE,
    eyes: "lidded",
    mouth: "M112 160 Q124 165 130 156",
    brow: "c",
    fx: ["spark"],
    gaze: [0, 2],
  },
  anxious: {
    ...BASE,
    mouth: "M114 163 Q120 159 126 163",
    brow: "w",
    blush: 0.2,
    fx: ["sweat"],
    gaze: [0, -1],
  },
  teary: {
    ...BASE,
    mouth: "M112 162 q4 -3 8 0 q4 3 8 0",
    brow: "w",
    blush: 0.6,
    fx: ["tear"],
    gaze: [0, 1],
  },
  sick: {
    ...BASE,
    eyes: "closedArc",
    mouth: "M113 162 q3.5 -3 7 0 q3.5 3 7 0",
    brow: "w",
    blush: 1,
    fx: ["sweat", "sheet"],
  },
  sleepy: {
    ...BASE,
    eyes: "lidded",
    mouth: "M117 161 a3 3 0 1 0 6 0 a3 3 0 1 0 -6 0",
    mouthFill: "#F07C93",
    blush: 0.3,
    fx: ["zzz"],
    gaze: [0, 3],
  },
};

// n, w, c come from the sheet. t (tsun, for the selfish eyes) is new.
export const BROWS: Record<BrowId, string> = {
  n: "M85 99 Q97 94 109 97 M155 99 Q143 94 131 97",
  w: "M85 96 Q97 98 109 92 M155 96 Q143 98 131 92",
  c: "M85 97 Q97 90 109 95 M155 97 Q143 90 131 95",
  t: "M86 93 Q99 92 109 99 M154 93 Q141 92 131 99",
};

export function eyeArcs(): string {
  return lines(both("M79 129 Q95 139 112 129 M80 130 Q76 130 72 127"), "#37243F", 2.7, 1);
}

export function cheeks(face: Face, key: string): string {
  const blush = [77, 163]
    .map(
      (cx) =>
        `<ellipse cx="${cx}" cy="150" rx="14" ry="8" fill="url(#${key}-blush)" opacity="${face.blush}"/>`,
    )
    .join("");
  const hatch =
    face.blush >= 0.9
      ? lines(both("M71 153 L73 149 M76 154 L78 150 M81 154 L83 150"), "#E9879C", 1.05, 0.82)
      : "";
  return blush + hatch;
}

/** Effects drawn above everything else, in the sheet's order. */
const FX_TOP: Partial<Record<FaceFx, string>> = {
  spark: `<path d="M208 84 Q208 96 220 96 Q208 96 208 108 Q208 96 196 96 Q208 96 208 84 Z" fill="#FFD66B"></path>`,
  tear: `<path d="M83 145 C79 153 79 162 84 162 C88 162 89 153 83 145 Z M157 145 C161 153 161 162 156 162 C152 162 151 153 157 145 Z" fill="#9FD8FF"></path>`,
  sweat: `<path d="M194 99 C186 110 188 120 194 120 C200 120 203 111 194 99 Z" fill="#B5E3FF" stroke="#6CB9EA" style="stroke-width: 1.5"></path>`,
  sheet: `<g><rect x="96" y="50" width="48" height="24" rx="7" fill="#EAF8FF" stroke="#8ECFF2" style="stroke-width: 2"></rect><path d="M104 62 L136 62" stroke="#BFE6FA" style="stroke-width: 2; stroke-linecap: round"></path></g>`,
  zzz: `<g fill="#9C88E8" style="font-family: 'M PLUS Rounded 1c', sans-serif; font-weight: 800"><text x="200" y="40" style="font-size: 20px">Z</text><text x="218" y="22" style="font-size: 14px">z</text></g>`,
};
const FX_TOP_ORDER: readonly FaceFx[] = ["spark", "tear", "sweat", "sheet", "zzz"];

export function faceFxTop(face: Face): string {
  return FX_TOP_ORDER.filter((fx) => face.fx.includes(fx))
    .map((fx) => FX_TOP[fx] ?? "")
    .join("");
}
