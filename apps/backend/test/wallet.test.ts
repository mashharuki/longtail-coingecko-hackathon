import { describe, expect, it } from "vitest";
import { createApp } from "../src/app.ts";
import { createRpcClient, type RpcClient, RpcError } from "../src/rpc-client.ts";

const OWNER = "7N9zyjgcep8J25LAQwVFifYpkZYboUPsR5pz6PdX8PNs";
const MINT = "EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v";
const ok = (result: unknown) => new Response(JSON.stringify({ jsonrpc: "2.0", id: 1, result }));
const acct = (amount: string, decimals: number) => ({
  account: { data: { parsed: { info: { tokenAmount: { amount, decimals } } } } },
});

describe("RPC クライアント", () => {
  it("SOL とトークンの残高を読む（mint 指定あり）", async () => {
    const calls: { method: string; params: unknown[] }[] = [];
    const rpc = createRpcClient({
      url: "https://rpc.test",
      fetcher: async (_u, init) => {
        const body = JSON.parse(String(init?.body));
        calls.push(body);
        return body.method === "getBalance"
          ? ok({ value: 2_500_000_000 })
          : ok({ value: [acct("3000000", 6)] });
      },
    });
    const b = await rpc.balance({ owner: OWNER, mint: MINT });
    expect(b).toEqual({ lamports: 2_500_000_000n, token: { amount: 3_000_000n, decimals: 6 } });
    expect(calls.map((c) => c.method).sort()).toEqual(["getBalance", "getTokenAccountsByOwner"]);
    expect(calls.find((c) => c.method === "getTokenAccountsByOwner")?.params[1]).toEqual({
      mint: MINT,
    });
  });

  it("mint を指定しなければ、SOL だけを問い合わせる", async () => {
    let n = 0;
    const rpc = createRpcClient({
      fetcher: async () => {
        n++;
        return ok({ value: 5 });
      },
    });
    expect(await rpc.balance({ owner: OWNER })).toEqual({ lamports: 5n, token: null });
    expect(n).toBe(1);
  });

  it("上流が失敗したら、状態を持った例外にする（本文は漏らさない）", async () => {
    const rpc = createRpcClient({
      fetcher: async () => new Response("secret body", { status: 429 }),
    });
    await expect(rpc.balance({ owner: OWNER })).rejects.toMatchObject({ status: 429 });
    await expect(rpc.balance({ owner: OWNER })).rejects.not.toThrow(/secret body/);
  });
});

const fakeRpc = (over: Partial<RpcClient> = {}): RpcClient => ({
  balance: async () => ({ lamports: 1_000_000_000n, token: { amount: 7n, decimals: 6 } }),
  ...over,
});
const get = (app: ReturnType<typeof createApp>, qs: string) => app.request(`/wallet/balance?${qs}`);

describe("GET /wallet/balance", () => {
  it("残高を文字列の整数で返す", async () => {
    const res = await get(
      createApp({ client: null, rpc: fakeRpc() }),
      `owner=${OWNER}&mint=${MINT}`,
    );
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({
      lamports: "1000000000",
      token: { amount: "7", decimals: 6 },
    });
  });

  it("mint を指定しなければ token は null", async () => {
    const rpc = fakeRpc({ balance: async () => ({ lamports: 1n, token: null }) });
    const res = await get(createApp({ client: null, rpc }), `owner=${OWNER}`);
    expect((await res.json()).token).toBeNull();
  });

  it("アドレスの形が違えば 400、RPC 未設定は 500", async () => {
    expect((await get(createApp({ client: null, rpc: fakeRpc() }), "owner=bad")).status).toBe(400);
    expect((await get(createApp({ client: null }), `owner=${OWNER}`)).status).toBe(500);
  });

  it("上流の制限は 429、その他の失敗は 502", async () => {
    const limited = fakeRpc({
      balance: async () => {
        throw new RpcError(429, "x");
      },
    });
    const down = fakeRpc({
      balance: async () => {
        throw new RpcError(500, "x");
      },
    });
    expect((await get(createApp({ client: null, rpc: limited }), `owner=${OWNER}`)).status).toBe(
      429,
    );
    expect((await get(createApp({ client: null, rpc: down }), `owner=${OWNER}`)).status).toBe(502);
  });
});
