import type { Expression } from "../types.ts";

export type BrowId = "n" | "w" | "c" | "t";
/** open: plain eyes. lidded: half-closed lids. smileArc / closedArc: eyes drawn as one curve. */
export type EyeState = "open" | "lidded" | "smileArc" | "closedArc";
export type FaceFx = "tear" | "sweat" | "sheet" | "zzz" | "spark" | "lines";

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
  mouth: "M113 160 Q120 165 127 160",
  mouthFill: "none",
  brow: "n",
  blush: 0.4,
  fx: [],
  gaze: [0, 0],
};

// Ported from the concept sheet's expression table ("smug" is the sheet's "doya").
export const FACES: Record<Expression, Face> = {
  normal: BASE,
  smile: {
    ...BASE,
    eyes: "smileArc",
    mouth: "M111 157 Q120 172 129 157 Z",
    mouthFill: "#F07C93",
    blush: 0.75,
  },
  shy: {
    ...BASE,
    mouth: "M111 161 q2.5 -2.5 4.5 0 q2.5 2.5 4.5 0 q2.5 -2.5 4.5 0 q2.5 2.5 4.5 0",
    brow: "w",
    blush: 1,
    fx: ["lines"],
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

function arcFor(cx: number, cy: number, outer: number, up: boolean): string {
  return up
    ? `M${cx - 14} ${cy + 3} Q${cx} ${cy - 13} ${cx + 14} ${cy + 3} M${outer} ${cy + 3} L${outer + (outer < cx ? -6 : 6)} ${cy - 1}`
    : `M${cx - 13} ${cy - 3} Q${cx} ${cy + 7} ${cx + 13} ${cy - 3}`;
}

/** Eyes drawn as a single curve (smile / closed). */
export function eyeArcs(up: boolean): string {
  const d = `${arcFor(97, 128, 83, up)} ${arcFor(143, 128, 157, up)}`;
  return `<path d="${d}" fill="none" stroke="#33264A" style="stroke-width: 3.6; stroke-linecap: round"></path>`;
}

export function cheeks(face: Face): string {
  const blush = [82, 158]
    .map(
      (cx) =>
        `<ellipse cx="${cx}" cy="150" rx="12" ry="6" fill="#FF8FAB" opacity="${face.blush}"></ellipse>`,
    )
    .join("");
  const hatch = face.fx.includes("lines")
    ? `<path d="M74 151 l4 -7 M82 151 l4 -7 M90 151 l4 -7 M146 151 l4 -7 M154 151 l4 -7 M162 151 l4 -7" fill="none" stroke="#F07C93" style="stroke-width: 1.8; stroke-linecap: round"></path>`
    : "";
  return blush + hatch;
}

/** Effects drawn above everything else, in the sheet's order. */
const FX_TOP: Partial<Record<FaceFx, string>> = {
  spark: `<path d="M208 84 Q208 96 220 96 Q208 96 208 108 Q208 96 196 96 Q208 96 208 84 Z" fill="#FFD66B"></path>`,
  tear: `<path d="M87 146 C80 159 82 169 88 169 C94 169 95 159 87 146 Z M153 146 C146 159 148 169 154 169 C160 169 161 159 153 146 Z" fill="#9FD8FF"></path>`,
  sweat: `<path d="M196 92 C189 103 191 112 197 112 C203 112 205 103 196 92 Z" fill="#B5E3FF" stroke="#6CB9EA" style="stroke-width: 1.5"></path>`,
  sheet: `<g><rect x="96" y="50" width="48" height="24" rx="7" fill="#EAF8FF" stroke="#8ECFF2" style="stroke-width: 2"></rect><path d="M104 62 L136 62" stroke="#BFE6FA" style="stroke-width: 2; stroke-linecap: round"></path></g>`,
  zzz: `<g fill="#9C88E8" style="font-family: 'M PLUS Rounded 1c', sans-serif; font-weight: 800"><text x="200" y="40" style="font-size: 20px">Z</text><text x="218" y="22" style="font-size: 14px">z</text></g>`,
};
const FX_TOP_ORDER: readonly FaceFx[] = ["spark", "tear", "sweat", "sheet", "zzz"];

export function faceFxTop(face: Face): string {
  return FX_TOP_ORDER.filter((fx) => face.fx.includes(fx))
    .map((fx) => FX_TOP[fx] ?? "")
    .join("");
}
