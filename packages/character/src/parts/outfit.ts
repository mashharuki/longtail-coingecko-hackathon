import type { Paint, Palette } from "../color.ts";
import { both, lines, shape, sleeves } from "../svg.ts";

export type OutfitId = "idol" | "hoodie" | "blazer" | "cardigan" | "jacket";

export interface Outfit {
  /** Skirt, drawn behind the arms. */
  lower: Paint;
  /** Top, drawn over the neck and arms. */
  upper: Paint;
}

const TORSO = "M90 191 Q120 181 150 191 Q148 220 155 246 Q120 254 85 246 Q92 221 90 191 Z";
const FULL_SKIRT =
  "M86 244 Q79 269 65 281 Q75 288 91 285 Q104 293 120 288 Q135 293 149 285 Q164 288 175 281 Q161 268 154 244 Z";
const PLEATS = "M101 251 Q99 269 90 284 M119 251 L119 285 M138 251 Q141 272 149 284";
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
      [
        shape(FULL_SKIRT, c.outfitDark, c.outfitDeep),
        shape(
          "M101 251 Q98 274 90 284 Q102 287 110 286 L115 249 Z M132 249 Q138 271 144 285 Q150 284 155 283 L143 248 Z",
          c.outfitLight,
          "none",
        ),
        lines(PLEATS, c.outfitDeep, 1.1, 0.55),
        lines(
          "M69 275 Q78 280 91 278 Q104 286 120 282 Q136 285 149 278 Q164 280 171 275",
          "#FFF9FD",
          1.75,
          0.94,
        ),
        shape(
          "M65 280 Q70 288 83 284 Q88 291 99 287 Q109 294 120 289 Q131 294 141 287 Q152 291 157 284 Q169 288 175 280 Q169 291 157 290 Q149 297 140 293 Q129 300 120 295 Q110 300 100 293 Q90 297 83 290 Q72 291 65 280 Z",
          "#FFF8FC",
          WHITE_EDGE,
          1.15,
        ),
      ].join(""),
    upper: (c) =>
      [
        shape(TORSO, c.outfit, c.outfitDeep, 1.65),
        shape(
          "M92 236 Q120 242 148 236 L153 244 Q120 250 87 244 Z",
          c.outfitDeep,
          c.outfitDeep,
          1.4,
        ),
        lines("M92 240 Q120 245 148 240", c.outfitLight, 1.35, 0.8),
        sleeves(c.outfitLight, c.outfitDeep),
        lines(both("M74 202 Q84 209 95 205"), c.outfitDark, 1.6, 0.9),
        shape(
          both("M120 192 Q107 180 99 184 Q89 190 95 198 Q101 203 109 202 Q116 198 120 192 Z"),
          "#FFF8FC",
          "#CCA5B8",
          1.15,
        ),
        shape(
          both("M118 207 Q107 215 105 229 L112 225 L115 228 Q116 218 121 209 Z"),
          "#D75D90",
          "#A84775",
          1.15,
        ),
        shape(
          both("M121 207 C112 198 98 195 97 201 Q93 211 100 216 Q111 216 121 209 Z"),
          "#EA7CA6",
          "#A84775",
          1.55,
        ),
        lines(both("M101 204 Q111 204 117 208"), "#FFD0E0", 1.3, 0.9),
        `<circle cx="120" cy="207" r="5.7" fill="#FFE3A2" stroke="#A87354" stroke-width="1.35"/><path d="M117 206 Q120 203 123 206" fill="none" stroke="#FFFDF2" stroke-width="1.5" stroke-linecap="round"/>`,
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
