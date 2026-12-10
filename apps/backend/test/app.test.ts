import { readFileSync } from "node:fs";
import { describe, expect, it, vi } from "vitest";
import { createApp } from "../src/app.ts";
import {
  type CoinGeckoClient,
  CoinGeckoError,
  createCoinGeckoClient,
} from "../src/coingecko-client.ts";

const fixture = JSON.parse(
  readFileSync(
    new URL("../../../packages/core/test/fixtures/frozen/tslax.json", import.meta.url),
    "utf8",
  ),
);
const ADDRESS = "XsDoVfqeBukxuZHWhdvWHBhgEHjGNst4MLodqsJHzoB";

const fakeClient = (over: Partial<CoinGeckoClient> = {}): CoinGeckoClient => ({
  resolveAddress: async () => ADDRESS,
  fetchBundle: async () => fixture,
  ...over,
});
const post = (app: ReturnType<typeof createApp>, body: unknown) =>
  app.request("/health-check", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify(body),
  });

describe("GET /scout", () => {
  it("銘柄からキャラと根拠と帰属表示を返す", async () => {
    const res = await createApp({ client: fakeClient() }).request("/scout?q=TSLAx");
    expect(res.status).toBe(200);
    const body = await res.json();
    expect(body.snapshot.symbol).toBe("TSLAx");
    expect(body.personality.evidence).toHaveLength(5);
    expect(body.mood.suggestRetreat).toBe(false);
    expect(body.attribution.text).toContain("CoinGecko");
  });

  it("q がなければ 400", async () => {
    const res = await createApp({ client: fakeClient() }).request("/scout");
    expect(res.status).toBe(400);
  });

  it("見つからなければ 404", async () => {
    const app = createApp({ client: fakeClient({ resolveAddress: async () => null }) });
    expect((await app.request("/scout?q=nothing")).status).toBe(404);
  });

  it("上流が失敗したら 502（上流の本文は返さない）", async () => {
    const app = createApp({
      client: fakeClient({
        fetchBundle: async () => {
          throw new CoinGeckoError(429, "secret detail");
        },
      }),
    });
    const res = await app.request("/scout?q=x");
    expect(res.status).toBe(502);
    expect(JSON.stringify(await res.json())).not.toContain("secret");
  });

  it("応答の形が想定と違えば 502", async () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    const app = createApp({ client: fakeClient({ fetchBundle: async () => ({}) as never }) });
    expect((await app.request("/scout?q=x")).status).toBe(502);
  });

  it("キー未設定なら 500", async () => {
    expect((await createApp({ client: null }).request("/scout?q=x")).status).toBe(500);
  });
});

describe("POST /health-check", () => {
  it("前回より流動性が半減していたら撤退を提案する", async () => {
    const app = createApp({ client: fakeClient() });
    const first = await (await app.request("/scout?q=TSLAx")).json();
    const previous = { ...first.snapshot, liquidityUsd: first.snapshot.liquidityUsd * 3 };
    const res = await post(app, { address: ADDRESS, previous });
    expect(res.status).toBe(200);
    const body = await res.json();
    expect(body.mood.suggestRetreat).toBe(true);
    expect(body.mood.alerts[0].kind).toBe("liquidity_drain");
  });

  it("previous が null でも動く", async () => {
    const res = await post(createApp({ client: fakeClient() }), {
      address: ADDRESS,
      previous: null,
    });
    expect(res.status).toBe(200);
  });

  it("不正な body は 400", async () => {
    const res = await post(createApp({ client: fakeClient() }), { address: "x" });
    expect(res.status).toBe(400);
  });
});

describe("createCoinGeckoClient", () => {
  it("アドレスはそのまま使い、名前は検索で解決する", async () => {
    const fetcher = vi.fn(async () =>
      Response.json({
        data: [{ relationships: { base_token: { data: { id: `solana_${ADDRESS}` } } } }],
      }),
    );
    const client = createCoinGeckoClient({ apiKey: "k", fetcher: fetcher as never });
    expect(await client.resolveAddress(ADDRESS)).toBe(ADDRESS);
    expect(fetcher).not.toHaveBeenCalled();
    expect(await client.resolveAddress("tsla")).toBe(ADDRESS);
    const [url, init] = fetcher.mock.calls[0] as unknown as [string, RequestInit];
    expect(url).toContain("/search/pools?network=solana&query=tsla");
    expect((init.headers as Record<string, string>)["x-cg-pro-api-key"]).toBe("k");
  });

  it("不正なアドレスは上流を呼ばずに 400", async () => {
    const fetcher = vi.fn();
    const client = createCoinGeckoClient({ apiKey: "k", fetcher: fetcher as never });
    await expect(client.fetchBundle("../x")).rejects.toMatchObject({ status: 400 });
    expect(fetcher).not.toHaveBeenCalled();
  });

  it("上流の 404 は CoinGeckoError(404)", async () => {
    const client = createCoinGeckoClient({
      apiKey: "k",
      fetcher: (async () => new Response("no", { status: 404 })) as never,
    });
    await expect(client.fetchBundle(ADDRESS)).rejects.toMatchObject({ status: 404 });
  });
});
