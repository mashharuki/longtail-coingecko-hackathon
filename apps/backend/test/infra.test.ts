import { describe, expect, it, vi } from "vitest";
import { createApp } from "../src/app.ts";
import { isAllowedOrigin, parseOrigins } from "../src/cors.ts";
import { resolveSecret } from "../src/secrets.ts";

describe("isAllowedOrigin", () => {
  const patterns = ["https://*.vercel.app", "http://localhost:*", "https://oshi.example.com"];

  it("パターンに合う Origin だけ通す", () => {
    expect(isAllowedOrigin("https://oshi-scout-git-main-me.vercel.app", patterns)).toBe(true);
    expect(isAllowedOrigin("http://localhost:5173", patterns)).toBe(true);
    expect(isAllowedOrigin("https://oshi.example.com", patterns)).toBe(true);
  });

  it("似せた Origin は通さない", () => {
    for (const o of [
      "https://evil.com",
      "https://x.vercel.app.evil.com",
      "https://evil.com/.vercel.app",
      "https://a.b.vercel.app",
      "http://localhost:5173@evil.com",
      "http://oshi.example.com",
    ]) {
      expect(isAllowedOrigin(o, patterns), o).toBe(false);
    }
  });

  it("カンマ区切りを読む", () => {
    expect(parseOrigins(" https://a.test , https://b.test,, ")).toEqual([
      "https://a.test",
      "https://b.test",
    ]);
    expect(parseOrigins(undefined)).toEqual([]);
  });
});

describe("CORS in the app", () => {
  const app = createApp({ client: null, allowedOrigins: ["https://*.vercel.app"] });

  it("許可した Origin にだけヘッダーを付ける", async () => {
    const ok = await app.request("/health", { headers: { origin: "https://a.vercel.app" } });
    expect(ok.headers.get("access-control-allow-origin")).toBe("https://a.vercel.app");
    const ng = await app.request("/health", { headers: { origin: "https://evil.com" } });
    expect(ng.headers.get("access-control-allow-origin")).toBeNull();
  });

  it("プリフライトに答える", async () => {
    const res = await app.request("/sell/order", {
      method: "OPTIONS",
      headers: {
        origin: "https://a.vercel.app",
        "access-control-request-method": "POST",
        "access-control-request-headers": "content-type",
      },
    });
    expect(res.status).toBe(204);
    expect(res.headers.get("access-control-allow-methods")).toContain("POST");
  });

  it("許可リストが空なら CORS ヘッダーを付けない", async () => {
    const res = await createApp({ client: null }).request("/health", {
      headers: { origin: "https://a.vercel.app" },
    });
    expect(res.headers.get("access-control-allow-origin")).toBeNull();
  });
});

describe("resolveSecret", () => {
  it("環境変数が優先で、SSM は呼ばない", async () => {
    const getParameter = vi.fn();
    expect(await resolveSecret({ value: "k", paramName: "/p", getParameter })).toBe("k");
    expect(getParameter).not.toHaveBeenCalled();
  });

  it("環境変数がなければ SSM から読む", async () => {
    const getParameter = vi.fn(async () => "from-ssm");
    expect(await resolveSecret({ value: undefined, paramName: "/p", getParameter })).toBe(
      "from-ssm",
    );
    expect(getParameter).toHaveBeenCalledWith("/p");
  });

  it("どちらも無ければ null", async () => {
    expect(
      await resolveSecret({ value: undefined, paramName: undefined, getParameter: vi.fn() }),
    ).toBeNull();
  });
});
