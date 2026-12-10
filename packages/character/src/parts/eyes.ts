import type { Palette } from "../color.ts";
import { both } from "../svg.ts";
import type { TraitId } from "../types.ts";
import type { BrowId, Face } from "./face.ts";

type Lid = "none" | "downcast";

export interface EyeStyle {
  /** Left-eye lash line; mirrored for the right eye. Empty when a lid covers it. */
  lashes: string;
  highlight: "dots" | "star";
  lid: Lid;
  /** Brow used when the expression asks for the neutral brow. */
  neutralBrow: BrowId;
}

const SHEET_LASHES = "M79 121 Q96 101 115 117 M79 121 L72 117 M81 116 L75 109 M85 111 L81 104";

// Eyes by dominant trait. newborn keeps the sheet's eyes as drawn.
export const EYE_STYLES: Record<TraitId, EyeStyle> = {
  newborn: { lashes: SHEET_LASHES, highlight: "dots", lid: "none", neutralBrow: "n" },
  popular: { lashes: SHEET_LASHES, highlight: "star", lid: "none", neutralBrow: "n" },
  // つり目
  selfish: {
    lashes: "M79 116 Q95 100 115 119 M79 116 L71 110 M81 111 L77 103 M86 107 L84 100",
    highlight: "dots",
    lid: "none",
    neutralBrow: "t",
  },
  // たれ目
  moody: {
    lashes: "M79 125 Q97 101 115 116 M79 125 L71 127 M80 120 L72 118 M83 114 L77 110",
    highlight: "dots",
    lid: "none",
    neutralBrow: "w",
  },
  // 伏し目がち
  shy: { lashes: "", highlight: "dots", lid: "downcast", neutralBrow: "n" },
};

const LIDS: Record<Lid | "half", { cover: string; line: string }> = {
  none: { cover: "", line: "" },
  // From the sheet (smug / sleepy).
  half: {
    cover: "M76 100 L116 100 L116 128 Q97 134 76 128 Z",
    line: "M79 128 Q97 134 115 128 M79 128 L72 124",
  },
  downcast: {
    cover: "M76 100 L116 100 L116 117 Q97 122 76 117 Z",
    line: "M79 117 Q97 122 115 117 M79 117 L72 113",
  },
};

function star(cx: number, cy: number, r: number): string {
  return `M${cx} ${cy - r} Q${cx} ${cy} ${cx + r} ${cy} Q${cx} ${cy} ${cx} ${cy + r} Q${cx} ${cy} ${cx - r} ${cy} Q${cx} ${cy} ${cx} ${cy - r} Z`;
}

function iris(cx: number, c: Palette, highlight: EyeStyle["highlight"]): string {
  const main =
    highlight === "star"
      ? `<path d="${star(cx - 6, 123, 8)}" fill="#FFFFFF"></path>`
      : `<ellipse cx="${cx - 6}" cy="122" rx="5" ry="6.5" fill="#FFFFFF"></ellipse>`;
  return [
    `<ellipse cx="${cx}" cy="130" rx="13.5" ry="18.5" fill="${c.eye}"></ellipse>`,
    `<path d="M${cx - 13.5} 130 A13.5 18.5 0 0 1 ${cx + 13.5} 130 Q${cx} 121 ${cx - 13.5} 130 Z" fill="${c.eyeDark}" opacity="0.6"></path>`,
    `<ellipse cx="${cx}" cy="133" rx="6" ry="9" fill="${c.eyeDeep}"></ellipse>`,
    `<path d="M${cx - 11} 138 Q${cx} 152 ${cx + 11} 138 Q${cx} 146 ${cx - 11} 138 Z" fill="${c.eyeLight}" opacity="0.9"></path>`,
    `<ellipse cx="${cx}" cy="130" rx="13.5" ry="18.5" fill="none" stroke="${c.eyeDeep}" style="stroke-width: 1.2"></ellipse>`,
    main,
    `<circle cx="${cx + 6}" cy="138" r="2.3" fill="#FFFFFF"></circle>`,
    `<circle cx="${cx + 5}" cy="121" r="1.4" fill="#FFFFFF"></circle>`,
  ].join("");
}

const BLINK = [81, 127]
  .map(
    (x) =>
      `<rect class="oshi-blink" x="${x}" y="106" width="32" height="44" fill="#FFEDE3" transform="scale(1 0)"></rect>`,
  )
  .join("");

/** Open (or lidded) eyes. Closed eyes are drawn by eyeArcs in face.ts. */
export function openEyes(
  style: EyeStyle,
  face: Face,
  gaze: readonly [number, number],
  c: Palette,
): string {
  const lid = LIDS[face.eyes === "lidded" ? "half" : style.lid];
  const ink = (d: string, width: number, extra = "") =>
    d === ""
      ? ""
      : `<path d="${both(d)}" fill="none" stroke="#33264A" style="stroke-width: ${width}; stroke-linecap: round; stroke-linejoin: round${extra}"></path>`;
  return [
    `<g>`,
    `<ellipse cx="97" cy="128" rx="15.5" ry="20" fill="#FFFFFF"></ellipse>`,
    `<ellipse cx="143" cy="128" rx="15.5" ry="20" fill="#FFFFFF"></ellipse>`,
    `<g transform="translate(${gaze[0]} ${gaze[1]})">${iris(97, c, style.highlight)}${iris(143, c, style.highlight)}</g>`,
    face.fx.includes("tear")
      ? `<path d="${both("M86 143 Q97 147 108 143")}" fill="none" stroke="#FFFFFF" style="stroke-width: 2.2; stroke-linecap: round"></path>`
      : "",
    BLINK,
    `<path d="${both("M82 110 Q97 98 113 108")}" fill="none" stroke="#E2A08E" style="stroke-width: 1.4; stroke-linecap: round"></path>`,
    // A lid brings its own lash line; the style's lashes would poke out around it.
    ink(lid.cover === "" ? style.lashes : "", 3.8),
    ink("M85 145 Q97 150 108 146", 1.2, "; opacity: 0.55"),
    lid.cover === "" ? "" : `<path d="${both(lid.cover)}" fill="#FFEDE3"></path>`,
    ink(lid.line, 3.6),
    `</g>`,
  ].join("");
}
