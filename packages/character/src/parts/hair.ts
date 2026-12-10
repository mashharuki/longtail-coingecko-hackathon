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

// Shared head cap from the sheet.
const BANGS =
  "M50 110 C44 44 100 30 120 30 C140 30 196 44 190 110 L184 92 L178 104 L170 84 L160 100 L150 80 L142 98 L134 78 L126 94 L120 74 L114 94 L104 78 L96 98 L86 82 L78 102 L70 86 L62 104 L56 94 Z";
const BANG_STRANDS =
  "M120 36 L119 70 M100 40 Q95 60 98 76 M140 40 Q145 60 142 76 M80 50 Q72 66 74 84 M160 50 Q168 66 166 84";
const SHORT_BACK =
  "M44 104 C36 34 204 34 196 104 C199 138 194 166 180 182 L60 182 C46 166 41 138 44 104 Z";

const SIDE_LOCKS = {
  long: "M52 100 C40 140 44 190 62 214 C64 190 64 160 68 124 Z",
  medium: "M52 100 C41 134 45 168 60 188 C63 168 64 146 68 124 Z",
  short: "M52 100 C44 126 46 150 58 166 C62 150 64 136 68 122 Z",
};

function front(sideLock: keyof typeof SIDE_LOCKS): Paint {
  return (c) =>
    shape(BANGS, c.hair, c.hairDark) +
    lines(BANG_STRANDS, c.hairDark) +
    `<path d="M66 64 Q120 40 174 64" fill="none" stroke="#FFFFFF" style="stroke-width: 5; stroke-linecap: round; opacity: 0.55"></path>` +
    shape(both(SIDE_LOCKS[sideLock]), c.hair, c.hairDark);
}

/** An extra hair mass (tail, bun) drawn before the back hair so the head covers its root. */
function withShortBack(extra: string, strands: string): Paint {
  return (c) =>
    shape(both(extra), c.hair, c.hairDark) +
    lines(both(strands), c.hairDark) +
    shape(SHORT_BACK, c.hair, c.hairDark);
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
      `<path d="M176 62 L160 50 Q155 62 162 73 Z M176 62 L192 48 Q199 60 190 73 Z" fill="#FF6F9C" stroke="#E04E7E" style="stroke-width: 1.4; stroke-linejoin: round"></path>` +
      `<path d="M174 64 L168 82 L173 80 M178 64 L186 80 L181 80" fill="none" stroke="#E04E7E" style="stroke-width: 2; stroke-linecap: round"></path>` +
      `<circle cx="176" cy="62" r="4.5" fill="#FF4F86"></circle>`,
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
    front: front("short"),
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
      shape(SHORT_BACK, c.hair, c.hairDark),
    front: front("medium"),
    deco: () =>
      `<ellipse cx="176" cy="58" rx="9" ry="8" fill="#FFD66B" stroke="#E2A93B" style="stroke-width: 1.6"></ellipse><path d="M170 56 Q176 52 182 56" fill="none" stroke="#E2A93B" style="stroke-width: 1.2"></path>`,
  },
};

/** The sheet's ahoge, swaying about its root at (122, 32). */
export function ahoge(c: Palette, wobbly: boolean): string {
  const cls = wobbly ? "oshi-ahoge oshi-ahoge--wobbly" : "oshi-ahoge";
  return `<path class="${cls}" d="M120 32 C114 10 136 2 144 14 C136 11 128 18 127 32 Z" fill="${c.hair}" stroke="${c.hairDark}" style="stroke-width: 2"></path>`;
}
