import type { Palette } from "../color.ts";
import { both, lines } from "../svg.ts";
import type { TraitId } from "../types.ts";
import type { BrowId, Face } from "./face.ts";

interface EyeStyle {
  lashes: string;
  highlight: "dots" | "star";
  lid: "none" | "downcast";
  neutralBrow: BrowId;
}

const EYE =
  "M76 125 C82 115 91 109 103 112 C110 113 115 119 117 125 C114 139 107 148 96 148 C85 148 79 138 76 125 Z";
const UPPER_LASH =
  "M76 125 C82 115 91 109 103 112 C110 113 115 119 117 125 M77 124 Q72 123 70 118 M81 119 Q76 116 75 112";

export const EYE_STYLES: Record<TraitId, EyeStyle> = {
  newborn: { lashes: UPPER_LASH, highlight: "dots", lid: "none", neutralBrow: "n" },
  popular: { lashes: UPPER_LASH, highlight: "star", lid: "none", neutralBrow: "n" },
  selfish: {
    lashes:
      "M76 125 C82 114 92 108 104 112 C111 115 115 121 117 125 M77 124 Q72 120 69 114 M81 118 Q77 115 76 109",
    highlight: "dots",
    lid: "none",
    neutralBrow: "t",
  },
  moody: {
    lashes:
      "M76 125 Q86 111 101 112 Q112 113 117 125 M76 125 Q72 126 69 122 M80 121 Q76 119 74 115",
    highlight: "dots",
    lid: "none",
    neutralBrow: "w",
  },
  shy: { lashes: "", highlight: "dots", lid: "downcast", neutralBrow: "n" },
};

const LIDS = {
  none: { cover: "", line: "" },
  half: {
    cover: "M73 105 L119 105 L119 126 Q98 134 73 124 Z",
    line: "M76 125 Q96 132 117 126 M77 125 Q72 124 69 120",
  },
  downcast: {
    cover: "M73 105 L119 105 L119 121 Q97 128 73 119 Z",
    line: "M76 120 Q97 127 116 121 M77 120 Q72 119 70 115",
  },
};

export function eyeClipping(key: string): string {
  return `<clipPath id="${key}-eyes"><path d="${both(EYE)}"/></clipPath>`;
}

function star(cx: number, cy: number): string {
  return `M${cx} ${cy - 7} Q${cx + 1} ${cy - 1} ${cx + 7} ${cy} Q${cx + 1} ${cy + 1} ${cx} ${cy + 7} Q${cx - 1} ${cy + 1} ${cx - 7} ${cy} Q${cx - 1} ${cy - 1} ${cx} ${cy - 7} Z`;
}

function iris(cx: number, c: Palette, highlight: EyeStyle["highlight"], key: string): string {
  const shine =
    highlight === "star"
      ? `<path d="${star(cx - 5, 121)}" fill="#FFFDFE"/>`
      : `<ellipse cx="${cx - 5}" cy="121" rx="5.3" ry="6.3" transform="rotate(19 ${cx - 5} 121)" fill="#FFFDFE"/>`;
  return `
    <ellipse cx="${cx}" cy="129" rx="14.3" ry="19" fill="url(#${key}-iris)" stroke="${c.eyeDeep}" stroke-width="1.25"/>
    <ellipse cx="${cx}" cy="128" rx="6" ry="10.5" fill="${c.eyeDeep}" opacity=".85"/>
    <path d="M${cx - 10} 137 Q${cx} 148 ${cx + 10} 135 Q${cx + 8} 145 ${cx} 146 Q${cx - 7} 146 ${cx - 10} 137 Z" fill="${c.eyeLight}" opacity=".85"/>
    ${shine}
    <circle cx="${cx + 6}" cy="138" r="2.7" fill="#FFFDFE"/>
    <circle cx="${cx + 7}" cy="117" r="1.25" fill="#FFFDFE" opacity=".82"/>`;
}

export function openEyes(
  style: EyeStyle,
  face: Face,
  gaze: readonly [number, number],
  c: Palette,
  key: string,
): string {
  const lid = LIDS[face.eyes === "lidded" ? "half" : style.lid];
  const lash = lid.cover ? lid.line : style.lashes;
  return [
    `<g clip-path="url(#${key}-eyes)">`,
    `<path d="${both(EYE)}" fill="#FFFCFE"/>`,
    `<g transform="translate(${gaze[0]} ${gaze[1]})">${iris(97, c, style.highlight, key)}${iris(143, c, style.highlight, key)}</g>`,
    `<path d="${both("M75 112 L118 108 L117 119 Q93 108 75 129 Z")}" fill="#493047" opacity=".18"/>`,
    face.fx.includes("tear") ? lines(both("M85 141 Q98 149 108 141"), "#FFFFFF", 2.1, 1) : "",
    lid.cover ? `<path d="${both(lid.cover)}" fill="#FFE6DB"/>` : "",
    `<path class="oshi-blink" d="${both(EYE)}" fill="#FFE6DB" transform="scale(1 0)"/>`,
    "</g>",
    lines(both("M82 110 Q95 101 109 107"), "#BB7B90", 1.15, 0.72),
    lines(both("M83 141 Q91 151 103 146"), "#80516D", 1.3, 0.82),
    lines(both(lash), "#37243F", 3.35, 1),
  ].join("");
}
