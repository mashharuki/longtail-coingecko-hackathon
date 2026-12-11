// アイコンと 16:9 のカバーを作る。キャラは packages/character、データは保存済みの実銘柄から。
//   pnpm --filter frontend assets
import { mkdirSync, readdirSync, readFileSync, writeFileSync } from "node:fs";
import { Resvg } from "@resvg/resvg-js";
import { renderCharacterSvg } from "character";
import { computeMood, computePersonality, type RawTokenBundle, toSnapshot } from "core";
import { toCharacterInput } from "../src/lib/report.ts";

const PUBLIC = new URL("../public/", import.meta.url);
const COVER = new URL("../../../docs/images/cover.png", import.meta.url);
const FIXTURES = new URL("../../../packages/core/test/fixtures/real/", import.meta.url);

/** src/styles.css のトークンと同じ色（hsl）を hex にしたもの */
function hsl(h: number, s: number, l: number): string {
  const a = (s / 100) * Math.min(l / 100, 1 - l / 100);
  const f = (n: number) => {
    const k = (n + h / 30) % 12;
    const c = l / 100 - a * Math.max(-1, Math.min(k - 3, 9 - k, 1));
    return Math.round(c * 255)
      .toString(16)
      .padStart(2, "0");
  };
  return `#${f(0)}${f(8)}${f(4)}`;
}
const COLOR = {
  base: hsl(335, 100, 99),
  lavender: hsl(262, 60, 90),
  brand: hsl(335, 62, 70),
  text: hsl(228, 42, 22),
  text2: hsl(228, 20, 40),
};

/** 実銘柄からキャラを作る。性格と表情は core の関数で決まる。 */
function characterOf(symbol: string): string {
  for (const file of readdirSync(FIXTURES).filter((f) => f.endsWith(".json"))) {
    const snapshot = toSnapshot(
      JSON.parse(readFileSync(new URL(file, FIXTURES), "utf8")) as RawTokenBundle,
    );
    if (snapshot.symbol !== symbol) continue;
    const personality = computePersonality(snapshot);
    const mood = computeMood(personality, null, snapshot);
    return renderCharacterSvg(toCharacterInput({ snapshot, personality, mood }), "");
  }
  throw new Error(`fixture not found: ${symbol}`);
}

/** キャラ SVG を、指定の範囲（viewBox）で切り出して、別の SVG の中に置く。 */
function place(
  svg: string,
  box: { x: number; y: number; w: number; h: number },
  crop: string,
): string {
  const inner = svg.replace(/^<svg[^>]*>/, "").replace(/<\/svg>$/, "");
  return `<svg x="${box.x}" y="${box.y}" width="${box.w}" height="${box.h}" viewBox="${crop}">${inner}</svg>`;
}

// 顔まわりを切り出す範囲（キャラの viewBox は 240x320）。髪と肩まで入れ、下は肩の途中で切る。
// 切れ目はアイコンの下端に重なるので、途中で途切れて見えない。
const FACE = "12 -8 216 216";

const defs = `<defs>
  <linearGradient id="bg" x1="0" y1="0" x2="0" y2="1">
    <stop offset="0" stop-color="${COLOR.lavender}"/>
    <stop offset="1" stop-color="${COLOR.base}"/>
  </linearGradient>
  <clipPath id="round"><rect width="512" height="512" rx="112"/></clipPath>
</defs>`;

/** どちらも同じ絵。any は角を丸く切り、maskable は端まで塗って OS に切ってもらう。 */
function iconSvg(kind: "any" | "maskable"): string {
  const art = `<rect width="512" height="512" fill="url(#bg)"/>
  ${place(characterOf("TSLAx"), { x: 0, y: 0, w: 512, h: 512 }, FACE)}`;
  const body = kind === "any" ? `<g clip-path="url(#round)">${art}</g>` : art;
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 512 512">${defs}
  ${body}
</svg>`;
}

function coverSvg(): string {
  const stage = [
    { symbol: "LDR", cx: 1090 },
    { symbol: "TSLAx", cx: 1395 },
    { symbol: "TWO", cx: 1700 },
  ];
  const W = 408;
  const H = 544;
  const baseY = 960;
  const chars = stage
    .map(({ symbol, cx }) => {
      const x = cx - W / 2;
      const y = baseY - H;
      return `${place(characterOf(symbol), { x, y, w: W, h: H }, "0 0 240 320")}
  <rect x="${cx - 78}" y="${baseY + 14}" width="156" height="46" rx="23" fill="${COLOR.brand}"/>
  <text x="${cx}" y="${baseY + 46}" text-anchor="middle" font-size="26" font-weight="700" fill="${COLOR.base}">${symbol}</text>`;
    })
    .join("\n  ");

  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1920 1080" font-family="Hiragino Maru Gothic ProN, Hiragino Sans, sans-serif">${defs}
  <rect width="1920" height="1080" fill="url(#bg)"/>
  <ellipse cx="1395" cy="${baseY + 8}" rx="640" ry="28" fill="${COLOR.lavender}" opacity="0.7"/>
  ${chars}
  <text x="120" y="400" font-size="132" font-weight="700" fill="${COLOR.text}">推しスカウト</text>
  <text x="124" y="486" font-size="64" font-weight="700" fill="${COLOR.brand}">Oshi Scout</text>
  <text x="124" y="596" font-size="38" fill="${COLOR.text}">銘柄のデータが、キャラの性格になる。</text>
  <text x="124" y="670" font-size="34" fill="${COLOR.text2}">Long-tail Solana tokens, as characters</text>
  <text x="124" y="718" font-size="34" fill="${COLOR.text2}">you can watch over.</text>
  <rect x="124" y="800" width="640" height="64" rx="32" fill="${COLOR.base}" stroke="${COLOR.text}" stroke-opacity="0.15"/>
  <text x="444" y="843" text-anchor="middle" font-size="26" fill="${COLOR.text2}">Long Tail: a CoinGecko API Hackathon on Solana</text>
</svg>`;
}

function png(svg: string, width: number): Uint8Array {
  return new Resvg(svg, {
    fitTo: { mode: "width", value: width },
    font: { loadSystemFonts: true, defaultFontFamily: "Hiragino Sans" },
  })
    .render()
    .asPng();
}

mkdirSync(new URL("icons/", PUBLIC), { recursive: true });
const any = iconSvg("any");
const maskable = iconSvg("maskable");
const out = (path: string, data: string | Uint8Array) => writeFileSync(new URL(path, PUBLIC), data);

out("favicon.svg", any);
out("favicon-32.png", png(any, 32));
out("icons/icon-192.png", png(any, 192));
out("icons/icon-512.png", png(any, 512));
out("icons/icon-maskable-512.png", png(maskable, 512));
out("apple-touch-icon.png", png(maskable, 180)); // iOS は透明を黒にするので、端まで塗った版
writeFileSync(COVER, png(coverSvg(), 1920));
console.log("wrote icons to apps/frontend/public and docs/images/cover.png");
