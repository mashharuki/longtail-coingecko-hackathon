import { readFileSync } from "node:fs";
import { describe, expect, it, vi } from "vitest";
import { createApp } from "../src/app.ts";
import type { CoinGeckoClient } from "../src/coingecko-client.ts";
import {
  createJupiterClient,
  type JupiterClient,
  JupiterError,
  USDC_MINT,
} from "../src/jupiter-client.ts";

const fixture = JSON.parse(
  readFileSync(
    new URL("../../../packages/core/test/fixtures/frozen/tslax.json", import.meta.url),
    "utf8",
  ),
);
const TOKEN = "XsDoVfqeBukxuZHWhdvWHBhgEHjGNst4MLodqsJHzoB";
const TAKER = "AHzD1qr4c1EUppf55kxLTXf5zPdRLE9RpRwYxwwQMpnU";

const cg: CoinGeckoClient = { resolveAddress: async () => TOKEN, fetchBundle: async () => fixture };
const fakeJupiter = (over: Partial<JupiterClient> = {}): JupiterClient => ({
  order: async () => ({ requestId: "req-1", transaction: "dHg=", outAmount: "2990000" }),
  execute: async () => ({ status: "Success", code: 0, signature: "sig123" }),
  ...over,
});
const post = (app: ReturnType<typeof createApp>, path: string, body: unknown) =>
  app.request(path, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify(body),
  });

describe("POST /sell/order", () => {
  it("$3 分の数量で取引を作る", async () => {
    const order = vi.fn(fakeJupiter().order);
    const app = createApp({ client: cg, jupiter: fakeJupiter({ order }) });
    const res = await post(app, "/sell/order", { address: TOKEN, taker: TAKER, usd: 3 });
    expect(res.status).toBe(200);
    const body = await res.json();
    expect(body).toMatchObject({ requestId: "req-1", transaction: "dHg=", outAmount: "2990000" });
    expect(BigInt(body.inAmount)).toBeGreaterThan(800_000n);
    expect(order).toHaveBeenCalledWith({
      inputMint: TOKEN,
      amount: BigInt(body.inAmount),
      taker: TAKER,
    });
  });

  it("上限（$10）を超える額は 400 で、Jupiter を呼ばない", async () => {
    const order = vi.fn();
    const app = createApp({ client: cg, jupiter: fakeJupiter({ order }) });
    const res = await post(app, "/sell/order", { address: TOKEN, taker: TAKER, usd: 10.01 });
    expect(res.status).toBe(400);
    expect(order).not.toHaveBeenCalled();
  });

  it("Jupiter の残高不足を経路なしと区別する", async () => {
    const jupiter = createJupiterClient({
      apiKey: "test",
      fetcher: async () => Response.json({ error: "Insufficient funds", transaction: null }),
    });
    const res = await post(createApp({ client: cg, jupiter }), "/sell/order", {
      address: TOKEN,
      taker: TAKER,
      usd: 3,
    });
    expect(res.status).toBe(422);
    expect(await res.json()).toEqual({ error: "insufficient funds" });
  });

  it("不正なアドレスは 400", async () => {
    const app = createApp({ client: cg, jupiter: fakeJupiter() });
    expect((await post(app, "/sell/order", { address: "x", taker: TAKER, usd: 1 })).status).toBe(
      400,
    );
    expect((await post(app, "/sell/order", { address: TOKEN, taker: "../x", usd: 1 })).status).toBe(
      400,
    );
  });

  it("USDC 自身は売らない", async () => {
    const app = createApp({ client: cg, jupiter: fakeJupiter() });
    const res = await post(app, "/sell/order", { address: USDC_MINT, taker: TAKER, usd: 1 });
    expect(res.status).toBe(422);
  });

  it("ルートが無ければ 422、レート制限は 429", async () => {
    const noRoute = createApp({
      client: cg,
      jupiter: fakeJupiter({
        order: async () => {
          throw new JupiterError(422, "x");
        },
      }),
    });
    expect(
      (await post(noRoute, "/sell/order", { address: TOKEN, taker: TAKER, usd: 1 })).status,
    ).toBe(422);
    const limited = createApp({
      client: cg,
      jupiter: fakeJupiter({
        order: async () => {
          throw new JupiterError(429, "x");
        },
      }),
    });
    expect(
      (await post(limited, "/sell/order", { address: TOKEN, taker: TAKER, usd: 1 })).status,
    ).toBe(429);
  });

  it("キー未設定なら 500", async () => {
    const app = createApp({ client: cg });
    expect((await post(app, "/sell/order", { address: TOKEN, taker: TAKER, usd: 1 })).status).toBe(
      500,
    );
  });
});

describe("POST /sell/execute", () => {
  const body = { signedTransaction: "c2lnbmVk", requestId: "req-1" };

  it("成功したら署名と Solscan のリンクを返す", async () => {
    const res = await post(
      createApp({ client: cg, jupiter: fakeJupiter() }),
      "/sell/execute",
      body,
    );
    expect(res.status).toBe(200);
    expect(await res.json()).toMatchObject({
      signature: "sig123",
      explorerUrl: "https://solscan.io/tx/sig123",
    });
  });

  it("失敗コードは 502 で、コードだけ伝える", async () => {
    const app = createApp({
      client: cg,
      jupiter: fakeJupiter({
        execute: async () => ({ status: "Failed", code: -1004, error: "secret upstream text" }),
      }),
    });
    const res = await post(app, "/sell/execute", body);
    expect(res.status).toBe(502);
    const text = JSON.stringify(await res.json());
    expect(text).toContain("-1004");
    expect(text).not.toContain("secret");
  });
});

describe("createJupiterClient", () => {
  it("order は USDC への取引を、キーつきで頼む", async () => {
    const fetcher = vi.fn(async () =>
      Response.json({ requestId: "r", transaction: "dHg=", outAmount: "1" }),
    );
    const client = createJupiterClient({ apiKey: "k", fetcher: fetcher as never });
    await client.order({ inputMint: TOKEN, amount: 123n, taker: TAKER });
    const [url, init] = fetcher.mock.calls[0] as unknown as [string, RequestInit];
    const u = new URL(url);
    expect(u.pathname).toBe("/swap/v2/order");
    expect(u.searchParams.get("outputMint")).toBe(USDC_MINT);
    expect(u.searchParams.get("amount")).toBe("123");
    expect((init.headers as Record<string, string>)["x-api-key"]).toBe("k");
  });

  it("transaction が null（ルート無し）なら 422", async () => {
    const client = createJupiterClient({
      apiKey: "k",
      fetcher: (async () => Response.json({ requestId: "r", transaction: null })) as never,
    });
    await expect(
      client.order({ inputMint: TOKEN, amount: 1n, taker: TAKER }),
    ).rejects.toMatchObject({
      status: 422,
    });
  });
});

describe("POST /buy/order", () => {
  const body = { address: TOKEN, taker: TAKER, payWith: "SOL", amount: "0.05" };

  it("SOL を支払う取引を作り、見積もりの項目を返す", async () => {
    const order = vi.fn(async () => ({
      requestId: "req-2",
      transaction: "dHg=",
      outAmount: "12345",
      otherAmountThreshold: "12000",
      priceImpact: -0.3,
      slippageBps: 50,
    }));
    const app = createApp({ client: cg, jupiter: fakeJupiter({ order }) });
    const res = await post(app, "/buy/order", body);
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({
      requestId: "req-2",
      transaction: "dHg=",
      inAmount: "50000000",
      outAmount: "12345",
      minOutAmount: "12000",
      priceImpactPct: -0.3,
      slippageBps: 50,
    });
    expect(order).toHaveBeenCalledWith({
      inputMint: "So11111111111111111111111111111111111111112",
      outputMint: TOKEN,
      amount: 50_000_000n,
      taker: TAKER,
    });
  });

  it("USDC は 6 桁で最小単位にする", async () => {
    const order = vi.fn(fakeJupiter().order);
    const app = createApp({ client: cg, jupiter: fakeJupiter({ order }) });
    const res = await post(app, "/buy/order", { ...body, payWith: "USDC", amount: "2.5" });
    expect(res.status).toBe(200);
    expect(order).toHaveBeenCalledWith(
      expect.objectContaining({ inputMint: USDC_MINT, amount: 2_500_000n }),
    );
  });

  it.each([
    ["SOL", "0.51"],
    ["USDC", "25.01"],
  ])("上限を超える額（%s %s）は 400 で、Jupiter を呼ばない", async (payWith, amount) => {
    const order = vi.fn();
    const app = createApp({ client: cg, jupiter: fakeJupiter({ order }) });
    const res = await post(app, "/buy/order", { ...body, payWith, amount });
    expect(res.status).toBe(400);
    expect(order).not.toHaveBeenCalled();
  });

  it.each(["0", "0.0000000001", "-1", "1e3", "abc"])(
    "不正な額 %s は Jupiter を呼ばない",
    async (amount) => {
      const order = vi.fn();
      const app = createApp({ client: cg, jupiter: fakeJupiter({ order }) });
      const res = await post(app, "/buy/order", { ...body, amount });
      expect(res.status).toBeGreaterThanOrEqual(400);
      expect(res.status).toBeLessThan(500);
      expect(order).not.toHaveBeenCalled();
    },
  );

  it("支払うトークン自身は買えない", async () => {
    const order = vi.fn();
    const app = createApp({ client: cg, jupiter: fakeJupiter({ order }) });
    const res = await post(app, "/buy/order", { ...body, payWith: "USDC", address: USDC_MINT });
    expect(res.status).toBe(422);
    expect(order).not.toHaveBeenCalled();
  });

  it("キー未設定なら 500", async () => {
    const res = await post(createApp({ client: cg }), "/buy/order", body);
    expect(res.status).toBe(500);
  });

  it("/health は売買が使えるかを返す", async () => {
    const on = await createApp({ client: cg, jupiter: fakeJupiter() }).request("/health");
    expect(await on.json()).toEqual({ ok: true, swap: true });
    const off = await createApp({ client: cg }).request("/health");
    expect(await off.json()).toEqual({ ok: true, swap: false });
  });
});

describe("POST /sell/order（数量を指定）", () => {
  it("amount で売る。CoinGecko は呼ばず、見積もりの項目を返す", async () => {
    const fetchBundle = vi.fn();
    const order = vi.fn(async () => ({
      requestId: "r",
      transaction: "dHg=",
      outAmount: "900",
      otherAmountThreshold: "890",
      priceImpact: -0.2,
      slippageBps: 100,
    }));
    const app = createApp({
      client: { resolveAddress: async () => TOKEN, fetchBundle },
      jupiter: fakeJupiter({ order }),
    });
    const res = await post(app, "/sell/order", {
      address: TOKEN,
      taker: TAKER,
      amount: "65847600",
    });
    expect(res.status).toBe(200);
    expect(await res.json()).toMatchObject({
      inAmount: "65847600",
      outAmount: "900",
      minOutAmount: "890",
      priceImpactPct: -0.2,
      slippageBps: 100,
    });
    expect(order).toHaveBeenCalledWith({ inputMint: TOKEN, amount: 65_847_600n, taker: TAKER });
    expect(fetchBundle).not.toHaveBeenCalled();
  });

  it("amount と usd の両方、どちらも無し、0 や小数は Jupiter を呼ばない", async () => {
    const order = vi.fn();
    const app = createApp({ client: cg, jupiter: fakeJupiter({ order }) });
    const base = { address: TOKEN, taker: TAKER };
    for (const body of [
      { ...base, amount: "100", usd: 1 },
      base,
      { ...base, amount: "0" },
      { ...base, amount: "1.5" },
      { ...base, amount: "-5" },
    ]) {
      expect((await post(app, "/sell/order", body)).status, JSON.stringify(body)).toBe(400);
    }
    expect(order).not.toHaveBeenCalled();
  });
});
