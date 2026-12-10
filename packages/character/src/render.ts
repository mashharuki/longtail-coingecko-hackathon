import { paletteFor } from "./color.ts";
import { ACCESSORIES, ACCESSORY_THRESHOLD, POSES } from "./parts/accessories.ts";
import { EYE_STYLES, openEyes } from "./parts/eyes.ts";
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

const LEGS =
  `<rect x="104" y="290" width="12" height="20" rx="5" fill="#FFEDE3"></rect>` +
  `<rect x="124" y="290" width="12" height="20" rx="5" fill="#FFEDE3"></rect>` +
  `<rect x="103" y="298" width="14" height="12" rx="3" fill="#FFFFFF" stroke="#E7E2F2" style="stroke-width: 1"></rect>` +
  `<rect x="123" y="298" width="14" height="12" rx="3" fill="#FFFFFF" stroke="#E7E2F2" style="stroke-width: 1"></rect>` +
  `<ellipse cx="109" cy="313" rx="11" ry="5.5" fill="#3A2E4F"></ellipse>` +
  `<ellipse cx="131" cy="313" rx="11" ry="5.5" fill="#3A2E4F"></ellipse>`;
const NECK = `<rect x="112" y="166" width="16" height="24" fill="#FFEDE3"></rect>`;
const HEAD = `<path d="M54 108 C54 66 186 66 186 108 C186 140 168 164 140 174 Q120 182 100 174 C72 164 54 140 54 108 Z" fill="#FFEDE3" stroke="#F2B8A2" style="stroke-width: 2; stroke-linejoin: round"></path>`;
const NOSE = `<path d="M119 148 Q121.5 151 119 153" fill="none" stroke="#E2A08E" style="stroke-width: 1.4; stroke-linecap: round"></path>`;
const CHIN_SHADOW = `<path d="M104 173 Q120 183 136 173 L134 180 Q120 186 106 180 Z" fill="#F6CDBE"></path>`;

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
  const c = paletteFor(input.hue, hashSeed(input.seed));
  const look = CATEGORY_LOOK[input.category];
  const hair = HAIRSTYLES[look.hair];
  const outfit = OUTFITS[look.outfit];
  const face = FACES[input.expression];
  const eyeStyle = EYE_STYLES[dominantTrait(input.traits)];
  const accessories = TRAIT_IDS.filter((t) => input.traits[t] >= ACCESSORY_THRESHOLD).map(
    (t) => ACCESSORIES[t],
  );

  const pose = POSES[accessories.find((a) => a.pose)?.pose ?? "side"];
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
    HEAD,
    cheeks(face),
    eyesOpen ? openEyes(eyeStyle, face, gaze, c) : eyeArcs(face.eyes === "smileArc"),
    NOSE,
    `<path d="${face.mouth}" fill="${face.mouthFill}" stroke="#C2475F" style="stroke-width: 2.2; stroke-linecap: round; stroke-linejoin: round"></path>`,
    CHIN_SHADOW,
    hair.front(c),
    ...accessories.map((a) => a.bangs?.(c) ?? ""),
    ahoge(
      c,
      accessories.some((a) => a.wobbly),
    ),
    `<path d="${BROWS[brow]}" fill="none" stroke="${c.hairDeep}" style="stroke-width: 2.4; stroke-linecap: round; opacity: 0.85"></path>`,
    hair.deco(c),
    ...accessories.map((a) => a.top?.(c) ?? ""),
    faceFxTop(face),
  ].join("");

  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 240 320" class="oshi-chara" role="img" aria-label="${escapeAttr(label ?? input.expression)}">${LEGS}<g class="oshi-breath">${body}</g></svg>`;
}
