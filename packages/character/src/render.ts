import { type Palette, paletteFor } from "./color.ts";
import { ACCESSORIES, ACCESSORY_THRESHOLD, POSES } from "./parts/accessories.ts";
import { EYE_STYLES, eyeClipping, openEyes } from "./parts/eyes.ts";
import { BROWS, cheeks, eyeArcs, FACES, faceFxTop } from "./parts/face.ts";
import { ahoge, HAIRSTYLES, type HairstyleId } from "./parts/hair.ts";
import { OUTFITS, type OutfitId } from "./parts/outfit.ts";
import { type Category, type CharacterInput, TRAIT_IDS, type TraitId } from "./types.ts";

/** Hairstyle and outfit by token category. */
const CATEGORY_LOOK: Record<Category, { hair: HairstyleId; outfit: OutfitId }> = {
  meme: { hair: "twintail", outfit: "hoodie" },
  defi: { hair: "bob", outfit: "blazer" },
  stable: { hair: "buns", outfit: "cardigan" },
  tokenized_stock: { hair: "ponytail", outfit: "jacket" },
  other: { hair: "long", outfit: "idol" },
};

const LEGS = `
  <path d="M104 282 H117 L116 308 H103 Z M123 282 H136 L137 308 H124 Z" fill="#FFE8DE" stroke="#BB829A" stroke-width="1.4" stroke-linejoin="round"/>
  <path d="M103 296 Q109 299 117 296 L116 308 H103 Z M123 296 Q131 299 137 296 V308 H124 Z" fill="#FFF8FB" stroke="#BDA9C8" stroke-width="1.3"/>
  <path d="M103 304 C108 307 112 308 116 304 C119 307 121 313 116 316 C110 319 98 318 97 314 C96 310 99 306 103 304 Z M137 304 C132 307 128 308 124 304 C121 307 119 313 124 316 C130 319 142 318 143 314 C144 310 141 306 137 304 Z" fill="#46334F" stroke="#392840" stroke-width="1.5"/>
  <path d="M101 310 Q108 311 114 308 M139 310 Q132 311 126 308" fill="none" stroke="#DFABBC" stroke-width="1.5" stroke-linecap="round"/>`;
const NECK = `<path d="M108 166 Q120 174 132 166 L132 186 Q120 199 108 186 Z" fill="#FFE3D7" stroke="#C98C9E" stroke-width="1.6"/>`;
const HEAD =
  "M56 101 C59 75 82 62 119 63 C155 63 182 75 185 101 L183 133 C182 153 170 162 154 170 Q132 182 120 183 Q105 183 86 172 C68 163 57 152 56 133 Z";
const EARS = `<path d="M58 124 C43 116 42 138 54 145 Q57 147 61 144 M182 124 C197 116 198 138 186 145 Q183 147 179 144" fill="#FFE2D8" stroke="#C98C9E" stroke-width="1.7"/>`;
const NOSE = `<path d="M119 148 Q122 148 121 150" fill="none" stroke="#C48696" stroke-width="1.25" stroke-linecap="round"/>`;

function characterDefs(key: string, c: Palette): string {
  return `<defs>
    <linearGradient id="${key}-hair" x1="14%" y1="2%" x2="74%" y2="100%">
      <stop stop-color="${c.hairLight}"/><stop offset=".51" stop-color="${c.hair}"/><stop offset="1" stop-color="${c.hairDark}"/>
    </linearGradient>
    <linearGradient id="${key}-iris" x2="0%" y2="100%">
      <stop stop-color="${c.eyeDeep}"/><stop offset=".44" stop-color="${c.eyeDark}"/><stop offset=".81" stop-color="${c.eye}"/><stop offset="1" stop-color="${c.eyeLight}"/>
    </linearGradient>
    <linearGradient id="${key}-skin" x2="0%" y2="100%">
      <stop stop-color="#FFE0D5"/><stop offset=".52" stop-color="#FFF1E7"/><stop offset="1" stop-color="#FFE3DC"/>
    </linearGradient>
    <radialGradient id="${key}-blush">
      <stop stop-color="#FB719B" stop-opacity=".72"/><stop offset="1" stop-color="#FB719B" stop-opacity="0"/>
    </radialGradient>
    ${eyeClipping(key)}
  </defs>`;
}

function escapeAttr(text: string): string {
  return text.replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
}

function hashSeed(seed: string): number {
  let h = 0x811c9dc5;
  for (let i = 0; i < seed.length; i++) {
    h ^= seed.charCodeAt(i);
    h = Math.imul(h, 0x01000193);
  }
  return h >>> 0;
}

/** Highest score wins; ties go to the earlier trait in TRAIT_IDS. */
function dominantTrait(traits: Record<TraitId, number>): TraitId {
  return TRAIT_IDS.reduce((best, t) => (traits[t] > traits[best] ? t : best));
}

/** `label` は読み上げ用の説明。言語は呼び出し側が決める（省略時は表情の名前だけ）。 */
export function renderCharacterSvg(input: CharacterInput, label?: string): string {
  const seedHash = hashSeed(input.seed);
  const palette = paletteFor(input.hue, seedHash);
  const key = `oshi-${seedHash.toString(16)}-${palette.hair.slice(1)}`;
  const c = { ...palette, hair: `url(#${key}-hair)` };
  const look = CATEGORY_LOOK[input.category];
  const hair = HAIRSTYLES[look.hair];
  const outfit = OUTFITS[look.outfit];
  const face = FACES[input.expression];
  const eyeStyle = EYE_STYLES[dominantTrait(input.traits)];
  const accessories = TRAIT_IDS.filter((t) => input.traits[t] >= ACCESSORY_THRESHOLD).map(
    (t) => ACCESSORIES[t],
  );

  const pose = POSES[input.pose ?? accessories.find((a) => a.pose)?.pose ?? "side"];
  const eyesOpen = face.eyes === "open" || face.eyes === "lidded";
  const gaze =
    eyesOpen && face.gaze[0] === 0 && accessories.some((a) => a.gazeAway)
      ? ([-5, 3] as const)
      : face.gaze;
  const brow = face.brow === "n" ? eyeStyle.neutralBrow : face.brow;

  const body = [
    hair.back(c),
    outfit.lower(c),
    pose.back,
    NECK,
    outfit.upper(c),
    pose.front,
    EARS,
    `<path d="${HEAD}" fill="url(#${key}-skin)" stroke="#BA8097" stroke-width="1.85" stroke-linejoin="round"/>`,
    cheeks(face, key),
    eyesOpen ? openEyes(eyeStyle, face, gaze, c, key) : eyeArcs(),
    NOSE,
    `<path d="${face.mouth}" fill="${face.mouthFill}" stroke="#AB4565" style="stroke-width: 1.75; stroke-linecap: round; stroke-linejoin: round"></path>`,
    `<path d="${BROWS[brow]}" fill="none" stroke="${c.hairInk}" style="stroke-width: 2; stroke-linecap: round; opacity: 0.82"></path>`,
    hair.front(c),
    ...accessories.map((a) => a.bangs?.(c) ?? ""),
    ahoge(
      c,
      accessories.some((a) => a.wobbly),
    ),
    hair.deco(c),
    ...accessories.map((a) => a.top?.(c) ?? ""),
    faceFxTop(face),
  ].join("");

  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 240 320" class="oshi-chara" role="img" aria-label="${escapeAttr(label ?? input.expression)}">${characterDefs(key, palette)}<ellipse cx="120" cy="312" rx="43" ry="7" fill="#724D76" opacity=".12"/>${LEGS}<g class="oshi-breath">${body}</g></svg>`;
}
