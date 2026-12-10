// Writes gallery.html with sample characters side by side, for eyeball review.
// Run: pnpm --filter character gallery
import { writeFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { type CharacterInput, characterCss, renderCharacterSvg, TRAIT_IDS } from "../src/index.ts";

const low = { shy: 0.1, selfish: 0.1, moody: 0.1, newborn: 0.1, popular: 0.1 };

const samples: CharacterInput[] = [
  {
    seed: "sample-01",
    category: "meme",
    hue: 330,
    expression: "normal",
    traits: { ...low, popular: 0.9 },
  },
  {
    seed: "sample-02",
    category: "meme",
    hue: 40,
    expression: "smug",
    traits: { ...low, selfish: 0.8, moody: 0.65 },
  },
  {
    seed: "sample-03",
    category: "defi",
    hue: 200,
    expression: "smile",
    traits: { ...low, newborn: 0.7 },
  },
  {
    seed: "sample-04",
    category: "defi",
    hue: 265,
    expression: "anxious",
    traits: { ...low, moody: 0.9 },
  },
  {
    seed: "sample-05",
    category: "stable",
    hue: 150,
    expression: "normal",
    traits: { ...low, shy: 0.8 },
  },
  {
    seed: "sample-06",
    category: "stable",
    hue: 95,
    expression: "sleepy",
    traits: { ...low, newborn: 0.5 },
  },
  {
    seed: "sample-07",
    category: "tokenized_stock",
    hue: 15,
    expression: "teary",
    traits: { ...low, selfish: 0.5, shy: 0.6 },
  },
  {
    seed: "sample-08",
    category: "tokenized_stock",
    hue: 230,
    expression: "shy",
    traits: { ...low, popular: 0.7, newborn: 0.6 },
  },
  {
    seed: "sample-09",
    category: "other",
    hue: 300,
    expression: "sick",
    traits: { ...low, moody: 0.7 },
  },
  {
    seed: "sample-10",
    category: "other",
    hue: 55,
    expression: "smile",
    traits: { ...low, selfish: 0.9, popular: 0.8 },
  },
];

const cards = samples
  .map((s) => {
    const accessories = TRAIT_IDS.filter((t) => s.traits[t] >= 0.6).join(", ") || "none";
    return `<figure>${renderCharacterSvg(s)}<figcaption><b>${s.seed}</b><br>${s.category} / ${s.expression} / hue ${s.hue}<br>accessories: ${accessories}</figcaption></figure>`;
  })
  .join("\n");

const html = `<!doctype html>
<html lang="ja"><head><meta charset="utf-8"><title>character gallery</title>
<style>
body{margin:0;padding:24px;background:#FFF7FA;font-family:'M PLUS Rounded 1c',sans-serif;color:#2A2F5B}
main{display:grid;grid-template-columns:repeat(5,1fr);gap:16px}
figure{margin:0;padding:12px;border-radius:24px;background:#fff;border:2px solid #FCE0EC;text-align:center}
figure svg{width:100%;height:auto}
figcaption{font-size:12px;line-height:1.5}
${characterCss}
</style></head>
<body><main>
${cards}
</main></body></html>
`;

const out = fileURLToPath(new URL("../gallery.html", import.meta.url));
writeFileSync(out, html);
console.log(`wrote ${out}`);
