export interface Palette {
  hair: string;
  hairDark: string;
  hairLight: string;
  hairInk: string;
  hairDeep: string;
  eye: string;
  eyeDark: string;
  eyeDeep: string;
  eyeLight: string;
  outfit: string;
  outfitLight: string;
  outfitDark: string;
  outfitDeep: string;
}

/** Part markup as a function of the palette. */
export type Paint = (c: Palette) => string;

/** From the concept sheet: k <= 1 darkens toward black, k > 1 lightens toward white. */
function shade(hex: string, k: number): string {
  const n = Number.parseInt(hex.replace("#", "").slice(0, 6), 16) || 0;
  const ch = [(n >> 16) & 255, (n >> 8) & 255, n & 255].map((v) => {
    const out = k <= 1 ? v * k : v + (255 - v) * (k - 1);
    return Math.max(0, Math.min(255, Math.round(out)))
      .toString(16)
      .padStart(2, "0");
  });
  return `#${ch.join("")}`;
}

function hsl(h: number, s: number, l: number): string {
  const hue = ((h % 360) + 360) % 360;
  const sat = s / 100;
  const lig = l / 100;
  const a = sat * Math.min(lig, 1 - lig);
  const f = (n: number) => {
    const k = (n + hue / 30) % 12;
    const v = lig - a * Math.max(-1, Math.min(k - 3, 9 - k, 1));
    return Math.round(v * 255)
      .toString(16)
      .padStart(2, "0");
  };
  return `#${f(0)}${f(8)}${f(4)}`;
}

// Eye and outfit hues sit at a seed-chosen offset from the token hue, so two
// tokens with the same brand color still differ.
const EYE_HUE_OFFSETS = [-80, -30, 0, 30, 150];
const OUTFIT_HUE_OFFSETS = [120, 150, 180, 210, -90];

function pick(offsets: readonly number[], n: number): number {
  return offsets[n % offsets.length] ?? 0;
}

export function paletteFor(hue: number, seedHash: number): Palette {
  const hair = hsl(hue, 62, 72);
  const eye = hsl(hue + pick(EYE_HUE_OFFSETS, seedHash), 72, 59);
  const outfit = hsl(hue + pick(OUTFIT_HUE_OFFSETS, seedHash >>> 8), 62, 80);
  return {
    hair,
    hairDark: shade(hair, 0.76),
    hairLight: shade(hair, 1.58),
    hairInk: shade(hair, 0.6),
    hairDeep: shade(hair, 0.5),
    eye,
    eyeDark: shade(eye, 0.6),
    eyeDeep: shade(eye, 0.35),
    eyeLight: shade(eye, 1.5),
    outfit,
    outfitLight: shade(outfit, 1.25),
    outfitDark: shade(outfit, 0.86),
    outfitDeep: shade(outfit, 0.62),
  };
}
