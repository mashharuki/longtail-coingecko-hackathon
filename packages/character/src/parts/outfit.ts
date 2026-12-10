import type { Paint, Palette } from "../color.ts";
import { both, lines, shape, sleeves } from "../svg.ts";

export type OutfitId = "idol" | "hoodie" | "blazer" | "cardigan" | "jacket";

export interface Outfit {
  /** Skirt, drawn behind the arms. */
  lower: Paint;
  /** Top, drawn over the neck and arms. */
  upper: Paint;
}

const TORSO = "M90 190 Q120 182 150 190 L156 246 Q120 254 84 246 Z";
const FULL_SKIRT = "M84 246 L66 282 Q120 294 174 282 L156 246 Z";
const PLEATS = "M100 250 L92 284 M120 250 L120 290 M140 250 L148 284";
const WHITE_EDGE = "#E7E2F2";

/** Blazer and jacket share a cut and differ in colors and neckwear. */
function suit(
  colors: (c: Palette) => { panel: string; lapel: string; line: string },
  neckwear: string,
  extras: string,
): Paint {
  return (c) => {
    const { panel, lapel, line } = colors(c);
    return [
      shape(TORSO, "#FFFFFF", WHITE_EDGE),
      shape(both("M90 190 Q100 187 108 187 L120 232 L120 250 Q102 250 84 246 Z"), panel, line),
      sleeves(panel, line),
      shape(both("M108 187 L118 222 L104 206 L109 200 L100 189 Z"), lapel, line, 1.6),
      neckwear,
      extras,
    ].join("");
  };
}

function buttons(points: readonly (readonly [number, number])[], fill: string, stroke: string) {
  return points
    .map(
      ([x, y]) =>
        `<circle cx="${x}" cy="${y}" r="2.4" fill="${fill}" stroke="${stroke}" style="stroke-width: 1.2"></circle>`,
    )
    .join("");
}

export const OUTFITS: Record<OutfitId, Outfit> = {
  // The sheet's idol dress.
  idol: {
    lower: (c) =>
      shape(FULL_SKIRT, c.outfitDark, c.outfitDeep) +
      lines(PLEATS, c.outfitDeep, 1.4, 0.45) +
      shape(
        "M66 280 q6 10 12 0 q6 10 12 0 q6 10 12 0 q6 10 12 0 q6 10 12 0 q6 10 12 0 q6 10 12 0 q6 10 12 0 q6 10 12 0 L174 280 Q120 292 66 280 Z",
        "#FFFFFF",
        WHITE_EDGE,
        1.4,
      ),
    upper: (c) =>
      [
        shape(TORSO, c.outfit, c.outfitDark),
        `<rect x="84" y="238" width="72" height="8" rx="3" fill="${c.outfitDeep}"></rect>`,
        sleeves(c.outfitLight, c.outfitDark),
        shape(
          "M96 188 Q102 197 108 189 Q114 198 120 189 Q126 198 132 189 Q138 197 144 188 L140 183 L100 183 Z",
          "#FFFFFF",
          WHITE_EDGE,
          1.4,
        ),
        shape(
          "M116 208 L106 230 L113 228 L119 212 Z M124 208 L134 230 L127 228 L121 212 Z",
          "#FF6F9C",
          "#E04E7E",
          1.2,
        ),
        shape(
          "M120 205 L100 194 Q95 205 100 216 Z M120 205 L140 194 Q145 205 140 216 Z",
          "#FF6F9C",
          "#E04E7E",
          1.4,
        ),
        `<circle cx="120" cy="205" r="6.5" fill="#FFD66B" stroke="#E2A93B" style="stroke-width: 1.6"></circle>`,
        `<circle cx="120" cy="205" r="3" fill="none" stroke="#E2A93B" style="stroke-width: 1.2"></circle>`,
      ].join(""),
  },
  hoodie: {
    lower: (c) =>
      shape("M86 246 L74 276 Q120 286 166 276 L154 246 Z", c.outfitDark, c.outfitDeep) +
      lines("M104 250 L98 280 M120 250 L120 284 M136 250 L142 280", c.outfitDeep, 1.4, 0.45),
    upper: (c) =>
      [
        shape("M90 190 Q120 182 150 190 L158 248 Q120 258 82 248 Z", c.outfit, c.outfitDark),
        shape(
          "M82 242 Q120 252 158 242 L158 250 Q120 260 82 250 Z",
          c.outfitDark,
          c.outfitDeep,
          1.4,
        ),
        sleeves(c.outfit, c.outfitDark),
        shape(
          "M98 224 Q120 220 142 224 L146 240 Q120 246 94 240 Z",
          c.outfitLight,
          c.outfitDark,
          1.6,
        ),
        shape(
          "M100 186 Q120 196 140 186 L145 192 Q120 204 95 192 Z",
          c.outfitDark,
          c.outfitDeep,
          1.4,
        ),
        `<path d="M112 196 L110 218 M128 196 L130 218" fill="none" stroke="#FFFFFF" style="stroke-width: 2.2; stroke-linecap: round"></path>`,
        buttons(
          [
            [110, 220],
            [130, 220],
          ],
          "#FFFFFF",
          WHITE_EDGE,
        ),
      ].join(""),
  },
  blazer: {
    lower: (c) =>
      shape(FULL_SKIRT, c.outfitDark, c.outfitDeep) +
      lines(PLEATS, c.outfitDeep, 1.4, 0.45) +
      lines("M74 266 L166 266 M70 276 L170 276", c.outfitLight, 2, 0.7),
    upper: suit(
      (c) => ({ panel: c.outfit, lapel: c.outfitLight, line: c.outfitDark }),
      shape(
        "M116 189 L124 189 L122 195 L126 218 L120 226 L114 218 L118 195 Z",
        "#FF6F9C",
        "#E04E7E",
        1.4,
      ),
      buttons(
        [
          [116, 238],
          [116, 246],
        ],
        "#FFD66B",
        "#E2A93B",
      ) +
        `<circle cx="98" cy="214" r="4" fill="#FFD66B" stroke="#E2A93B" style="stroke-width: 1.2"></circle>`,
    ),
  },
  cardigan: {
    lower: (c) =>
      shape("M84 246 L64 288 Q120 298 176 288 L156 246 Z", c.outfitLight, c.outfitDark) +
      lines("M104 252 L96 288 M136 252 L144 288", c.outfitDark, 1.4, 0.45),
    upper: (c) =>
      [
        shape(TORSO, c.outfit, c.outfitDark),
        lines("M84 240 Q120 248 156 240", c.outfitDark, 1.4, 0.8),
        sleeves(c.outfit, c.outfitDark),
        shape("M106 186 L120 220 L134 186 Q120 183 106 186 Z", "#FFFFFF", WHITE_EDGE, 1.4),
        shape(
          both("M120 191 Q108 184 100 189 Q100 200 112 199 Q118 197 120 191 Z"),
          "#FFFFFF",
          WHITE_EDGE,
          1.4,
        ),
        shape(both("M120 197 L112 193 Q110 198 112 203 Z"), "#FF6F9C", "#E04E7E", 1.2),
        buttons(
          [
            [120, 228],
            [120, 238],
          ],
          c.outfitLight,
          c.outfitDeep,
        ),
      ].join(""),
  },
  jacket: {
    lower: (c) =>
      shape("M86 246 L80 280 Q120 288 160 280 L154 246 Z", c.outfitDark, c.outfitDeep) +
      lines("M120 266 L120 284", c.outfitDeep, 1.4, 0.8),
    upper: suit(
      (c) => ({ panel: c.outfitDark, lapel: c.outfitDeep, line: c.outfitDeep }),
      shape(both("M120 195 L106 188 Q103 195 106 202 Z"), "#FFD66B", "#E2A93B", 1.4) +
        `<circle cx="120" cy="195" r="3.2" fill="#FFD66B" stroke="#E2A93B" style="stroke-width: 1.2"></circle>`,
      `<path d="M91 214 L103 214 L100 207 L97 211 L94 207 Z" fill="#FFFFFF" stroke="${WHITE_EDGE}" style="stroke-width: 1"></path>` +
        buttons(
          [
            [113, 236],
            [113, 244],
            [127, 236],
            [127, 244],
          ],
          "#FFFFFF",
          WHITE_EDGE,
        ),
    ),
  },
};
