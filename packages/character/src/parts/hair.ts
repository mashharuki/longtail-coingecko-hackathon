import type { Paint, Palette } from "../color.ts";
import { both, lines, shape } from "../svg.ts";

export type HairstyleId = "long" | "twintail" | "bob" | "buns" | "ponytail";

export interface Hairstyle {
  /** Behind the body. */
  back: Paint;
  /** Bangs and side locks, over the face. */
  front: Paint;
  /** Hair ornaments, drawn after the brows. */
  deco: Paint;
}

// The fringe sweeps from an off-center part and tapers above the eyes.
const BANGS =
  "M49 121 C39 110 40 84 51 64 C62 42 91 25 116 28 C138 21 163 34 180 48 C197 62 203 91 191 111 L180 124 C183 102 177 85 166 76 C169 92 163 100 155 110 C157 97 154 88 147 81 C143 97 135 108 126 113 C130 101 127 92 123 84 C116 101 107 111 95 115 C99 104 98 95 94 88 C83 101 73 108 63 106 C66 98 68 89 66 81 C56 95 52 107 49 121 Z";
const BANG_STRANDS =
  "M119 32 C94 41 76 52 66 72 M122 34 C104 53 97 64 94 82 M128 34 C141 46 147 57 149 71 M140 38 C155 46 166 58 171 68";
const SHORT_BACK =
  "M43 104 C35 63 57 33 104 27 C150 19 187 38 196 79 C201 108 198 156 182 181 Q120 191 58 181 C43 156 41 127 43 104 Z";
const BANG_SHINE =
  "M55 76 C68 53 88 41 111 37 C90 48 74 58 64 70 Q60 73 55 76 Z M140 42 C158 45 174 57 184 73 C171 65 159 56 146 50 Z";

const SIDE_LOCKS = {
  long: "M55 85 C43 99 39 125 41 156 C42 184 50 205 66 215 C57 196 61 162 62 147 C59 122 66 106 70 94 Z",
  medium:
    "M55 86 C44 98 40 122 42 148 C44 169 51 185 64 191 C58 173 61 155 62 141 C59 118 65 103 69 94 Z",
  short:
    "M55 87 C44 100 42 123 44 145 C46 158 51 167 61 172 C56 160 61 141 62 136 C60 115 66 103 69 94 Z",
};

function front(sideLock: keyof typeof SIDE_LOCKS, mirrored = false): Paint {
  return (c) => {
    const fringe =
      shape(BANGS, c.hair, c.hairInk, 1.85) +
      lines(BANG_STRANDS, c.hairInk, 1.15, 0.5) +
      `<path d="${BANG_SHINE}" fill="#FFF8FF" opacity=".56"/>`;
    return (
      shape(both(SIDE_LOCKS[sideLock]), c.hair, c.hairInk, 1.65) +
      lines(both("M52 112 C49 130 49 142 51 151"), c.hairLight, 1.9, 0.73) +
      (mirrored ? `<g transform="translate(240 0) scale(-1 1)">${fringe}</g>` : fringe)
    );
  };
}

/** An extra hair mass (tail, bun) drawn before the back hair so the head covers its root. */
function withShortBack(extra: string, strands: string): Paint {
  return (c) =>
    shape(both(extra), c.hair, c.hairInk, 1.85) +
    lines(both(strands), c.hairDark) +
    shape(SHORT_BACK, c.hair, c.hairInk, 1.85);
}

const none: Paint = () => "";

function ties(cx: number, cy: number, r: number): string {
  return [cx, 240 - cx]
    .map(
      (x) =>
        `<circle cx="${x}" cy="${cy}" r="${r}" fill="#FF6F9C" stroke="#E04E7E" style="stroke-width: 1.4"></circle><circle cx="${x - 2}" cy="${cy - 2}" r="2" fill="#FFFFFF" opacity="0.7"></circle>`,
    )
    .join("");
}

export const HAIRSTYLES: Record<HairstyleId, Hairstyle> = {
  // The sheet's hairstyle, with its pink ribbon.
  long: {
    back: (c) =>
      shape(
        "M44 104 C36 34 204 34 196 104 C200 150 206 200 212 244 C196 258 176 254 168 236 L162 180 L78 180 L72 236 C64 254 44 258 28 244 C34 200 40 150 44 104 Z",
        c.hair,
        c.hairDark,
      ) + lines("M58 150 C56 190 54 220 46 240 M182 150 C184 190 186 220 194 240", c.hairDark),
    front: front("long"),
    deco: () =>
      [
        shape(
          "M175 61 C164 50 158 53 159 63 Q160 72 175 65 C181 73 194 73 193 65 C193 56 184 54 175 61 Z",
          "#EA7CA6",
          "#A84775",
          1.55,
        ),
        shape(
          "M174 64 Q172 73 165 82 L174 79 L178 69 M178 66 L187 82 L188 75 L182 64 Z",
          "#D75D90",
          "#A84775",
          1.15,
        ),
        lines("M162 61 Q170 60 173 63 M178 64 Q184 61 190 63", "#FFD0E0", 1.25, 0.9),
        `<circle cx="176" cy="64" r="3.75" fill="#FBBBCE" stroke="#B15279" stroke-width="1.25"/>`,
      ].join(""),
  },
  twintail: {
    back: withShortBack(
      "M54 68 C18 76 8 146 22 204 C28 228 40 244 54 250 C46 226 44 200 50 176 C56 150 60 112 64 84 Z",
      "M40 96 C28 140 30 190 44 232",
    ),
    front: front("medium"),
    deco: () => ties(50, 72, 7),
  },
  bob: {
    back: (c) =>
      shape(
        "M44 104 C36 34 204 34 196 104 C199 134 199 158 188 174 C180 186 166 184 160 174 L80 174 C74 184 60 186 52 174 C41 158 41 134 44 104 Z",
        c.hair,
        c.hairDark,
      ) + lines(both("M58 140 C58 156 56 166 52 172"), c.hairDark),
    front: front("short", true),
    deco: () =>
      `<path d="M166 72 L184 65 M168 80 L186 73" fill="none" stroke="#8ECFF2" style="stroke-width: 4; stroke-linecap: round"></path>`,
  },
  buns: {
    back: withShortBack(
      "M58 20 C72 20 80 30 80 42 C80 54 70 64 58 64 C46 64 36 54 36 42 C36 30 46 20 58 20 Z",
      "M44 38 Q56 26 70 34 M46 50 Q60 40 74 46",
    ),
    front: front("medium"),
    deco: none,
  },
  ponytail: {
    back: (c) =>
      shape(
        "M168 56 C214 44 230 108 216 168 C210 198 198 222 184 236 C190 208 194 178 190 150 C186 118 180 92 168 74 Z",
        c.hair,
        c.hairDark,
      ) +
      lines("M198 82 C210 122 208 170 196 214", c.hairDark) +
      shape(SHORT_BACK, c.hair, c.hairInk, 1.85),
    front: front("medium"),
    deco: () =>
      `<ellipse cx="176" cy="58" rx="9" ry="8" fill="#FFD66B" stroke="#E2A93B" style="stroke-width: 1.6"></ellipse><path d="M170 56 Q176 52 182 56" fill="none" stroke="#E2A93B" style="stroke-width: 1.2"></path>`,
  },
};

/** The sheet's ahoge, swaying about its root at (122, 32). */
export function ahoge(c: Palette, wobbly: boolean): string {
  const cls = wobbly ? "oshi-ahoge oshi-ahoge--wobbly" : "oshi-ahoge";
  return `<path class="${cls}" d="M120 32 C114 14 133 4 144 13 C135 12 127 19 127 32 Z" fill="${c.hair}" stroke="${c.hairInk}" style="stroke-width: 2"></path>`;
}
