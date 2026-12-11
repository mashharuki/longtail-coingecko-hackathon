import { existsSync, readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

const read = (path: string) => readFileSync(new URL(`../${path}`, import.meta.url));
const manifest = JSON.parse(read("public/manifest.webmanifest").toString("utf8")) as {
  name: string;
  short_name: string;
  start_url: string;
  scope: string;
  display: string;
  background_color: string;
  theme_color: string;
  icons: { src: string; sizes: string; type: string; purpose: string }[];
};

/** PNG の IHDR から幅と高さを読む */
function pngSize(path: string): string {
  const b = read(path);
  return `${b.readUInt32BE(16)}x${b.readUInt32BE(20)}`;
}

describe("manifest", () => {
  it("インストールに必要な項目がそろっている", () => {
    expect(manifest.name).toContain("Oshi Scout");
    expect(manifest.short_name.length).toBeLessThanOrEqual(12);
    expect(manifest.start_url).toBe("/");
    expect(manifest.scope).toBe("/");
    expect(manifest.display).toBe("standalone");
    expect(manifest.background_color).toMatch(/^#[0-9a-f]{6}$/);
    expect(manifest.theme_color).toMatch(/^#[0-9a-f]{6}$/);
  });

  it("192 と 512 の通常アイコン、512 のマスカブルがあり、実際の画像の大きさと一致する", () => {
    const find = (purpose: string, sizes: string) =>
      manifest.icons.find((i) => i.purpose === purpose && i.sizes === sizes);
    expect(find("any", "192x192")).toBeDefined();
    expect(find("any", "512x512")).toBeDefined();
    expect(find("maskable", "512x512")).toBeDefined();
    for (const icon of manifest.icons) {
      expect(existsSync(new URL(`../public${icon.src}`, import.meta.url)), icon.src).toBe(true);
      expect(pngSize(`public${icon.src}`), icon.src).toBe(icon.sizes);
    }
  });

  it("iOS 用アイコンは 180px", () => {
    expect(pngSize("public/apple-touch-icon.png")).toBe("180x180");
  });
});

describe("index.html", () => {
  const html = read("index.html").toString("utf8");

  it("マニフェスト・アイコン・テーマ色を指している", () => {
    for (const needle of [
      'rel="manifest" href="/manifest.webmanifest"',
      'rel="apple-touch-icon" href="/apple-touch-icon.png"',
      'rel="icon" type="image/svg+xml" href="/favicon.svg"',
      `name="theme-color" content="${manifest.theme_color}"`,
    ]) {
      expect(html, needle).toContain(needle);
    }
  });
});

describe("service worker", () => {
  const sw = read("public/sw.js").toString("utf8");

  it("別オリジン（API）と GET 以外には触らない", () => {
    expect(sw).toContain('request.method !== "GET"');
    expect(sw).toContain("url.origin !== self.location.origin");
  });

  it("古い版のキャッシュを消す", () => {
    expect(sw).toContain("caches.delete(key)");
  });
});
