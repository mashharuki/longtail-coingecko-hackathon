import { sellAmountRaw } from "core";
import { describe, expect, it } from "vitest";
import { devnetBalance } from "../src/lib/balance.ts";
import { DEVNET_MIN_BALANCE_LAMPORTS, DEVNET_USDC_MINT } from "../src/lib/devnetSwap.ts";
import { canApprove, MAINNET_MIN_LAMPORTS, tradeReadiness } from "../src/lib/readiness.ts";
import { clearWalletName, loadWalletName, saveWalletName } from "../src/lib/storage.ts";
import { snapshot } from "./helpers.ts";

const USD = 3;
const need = sellAmountRaw(snapshot, USD) as bigint;
const bal = (lamports: bigint, token: bigint | null) => ({
  lamports,
  token: token === null ? null : { amount: token, decimals: snapshot.decimals },
});
const ready = (
  network: "mainnet" | "devnet",
  balance: ReturnType<typeof bal> | null,
  loading = false,
) => tradeReadiness({ network, balance, loading, snapshot, usd: USD });

describe("取引できる状態か（mainnet）", () => {
  it("必要な数量を持っていて、手数料用の SOL もあれば ready", () => {
    expect(ready("mainnet", bal(MAINNET_MIN_LAMPORTS, need)).kind).toBe("ready");
    expect(ready("mainnet", bal(1_000_000_000n, need * 10n)).kind).toBe("ready");
  });

  it("推しのトークンを持っていなければ noToken（口座が無い場合も 0 の場合も）", () => {
    expect(ready("mainnet", bal(1_000_000_000n, null)).kind).toBe("noToken");
    expect(ready("mainnet", bal(1_000_000_000n, 0n)).kind).toBe("noToken");
  });

  it("売る額に足りなければ tokenShort（必要な数量を返す）", () => {
    expect(ready("mainnet", bal(1_000_000_000n, need - 1n))).toEqual({
      kind: "tokenShort",
      need,
    });
  });

  it("SOL が目安に満たなければ solShort。トークンが先に判定される", () => {
    expect(ready("mainnet", bal(MAINNET_MIN_LAMPORTS - 1n, need))).toEqual({
      kind: "solShort",
      need: MAINNET_MIN_LAMPORTS,
    });
    expect(ready("mainnet", bal(0n, 0n)).kind).toBe("noToken");
  });

  it("価格が分からなくて必要量を計算できなくても、持っていて SOL があれば止めない", () => {
    const noPrice = { ...snapshot, priceUsd: null };
    expect(
      tradeReadiness({
        network: "mainnet",
        balance: bal(1_000_000_000n, 1n),
        loading: false,
        snapshot: noPrice,
        usd: USD,
      }).kind,
    ).toBe("ready");
  });
});

describe("取引できる状態か（devnet）", () => {
  it("テストスワップに使う SOL だけを見る。推しのトークンは関係しない", () => {
    expect(ready("devnet", bal(DEVNET_MIN_BALANCE_LAMPORTS, null)).kind).toBe("ready");
    expect(ready("devnet", bal(DEVNET_MIN_BALANCE_LAMPORTS - 1n, null))).toEqual({
      kind: "solShort",
      need: DEVNET_MIN_BALANCE_LAMPORTS,
    });
  });
});

describe("残高が分からないとき", () => {
  it("取得中は loading、失敗は unknown", () => {
    expect(ready("mainnet", null, true).kind).toBe("loading");
    expect(ready("mainnet", null, false).kind).toBe("unknown");
  });

  it("承認を押せるのは ready と unknown だけ（足りないとき、確認中は押せない）", () => {
    expect(canApprove({ kind: "ready" })).toBe(true);
    expect(canApprove({ kind: "unknown" })).toBe(true);
    for (const kind of ["noToken", "tokenShort", "solShort", "loading"] as const) {
      expect(canApprove({ kind })).toBe(false);
    }
  });
});

describe("devnet の残高", () => {
  const OWNER = "7N9zyjgcep8J25LAQwVFifYpkZYboUPsR5pz6PdX8PNs";
  const acct = (amount: string) => ({
    account: { data: { parsed: { info: { tokenAmount: { amount, decimals: 6 } } } } },
  });
  const rpc = (over: { sol?: unknown; tokens?: unknown; status?: number } = {}) => {
    const calls: { method: string; params: unknown[] }[] = [];
    const fetcher = (async (_url: string, init?: RequestInit) => {
      const body = JSON.parse(String(init?.body));
      calls.push(body);
      if (over.status) return new Response("x", { status: over.status });
      const result =
        body.method === "getBalance"
          ? (over.sol ?? { value: 123_000_000 })
          : (over.tokens ?? { value: [acct("2243000")] });
      return new Response(JSON.stringify({ jsonrpc: "2.0", id: 1, result }));
    }) as typeof fetch;
    return { fetcher, calls };
  };

  it("SOL と devUSDC を、公開 RPC から直接読む", async () => {
    const { fetcher, calls } = rpc();
    const res = await devnetBalance(OWNER, { url: "https://rpc.test", fetcher });
    expect(res).toEqual({
      ok: true,
      balance: { lamports: 123_000_000n, token: { amount: 2_243_000n, decimals: 6 } },
    });
    expect(calls.find((c) => c.method === "getTokenAccountsByOwner")?.params[1]).toEqual({
      mint: DEVNET_USDC_MINT,
    });
  });

  it("devUSDC の口座が無ければ 0", async () => {
    const { fetcher } = rpc({ tokens: { value: [] } });
    const res = await devnetBalance(OWNER, { fetcher });
    expect(res.ok && res.balance.token).toEqual({ amount: 0n, decimals: null });
  });

  it("RPC の失敗や、形の違う応答は、0 にせず失敗として返す", async () => {
    expect(await devnetBalance(OWNER, { fetcher: rpc({ status: 429 }).fetcher })).toEqual({
      ok: false,
    });
    expect(await devnetBalance(OWNER, { fetcher: rpc({ sol: { value: "x" } }).fetcher })).toEqual({
      ok: false,
    });
  });
});

describe("前回のウォレットの記憶", () => {
  const memory = () => {
    const m = new Map<string, string>();
    return {
      getItem: (k: string) => m.get(k) ?? null,
      setItem: (k: string, v: string) => void m.set(k, v),
      removeItem: (k: string) => void m.delete(k),
    };
  };

  it("名前だけを保存し、読み出し、消せる（アドレスは保存しない）", () => {
    const s = memory();
    expect(loadWalletName(s)).toBeNull();
    saveWalletName(s, "Phantom");
    expect(loadWalletName(s)).toBe("Phantom");
    clearWalletName(s);
    expect(loadWalletName(s)).toBeNull();
  });
});
