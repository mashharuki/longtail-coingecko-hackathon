import { describe, expect, it, vi } from "vitest";
import { base58Encode } from "../src/lib/base58.ts";
import { executeError } from "../src/lib/errors.ts";
import { detectNetwork, explorerTxUrl, testMemo } from "../src/lib/network.ts";
import { fetchLatestBlockhash } from "../src/lib/rpc.ts";
import { isRejection, runTestRetreat, type TestStep } from "../src/lib/testTx.ts";

const PAYER = "AHzD1qr4c1EUppf55kxLTXf5zPdRLE9RpRwYxwwQMpnU";
const BLOCKHASH = base58Encode(Uint8Array.from({ length: 32 }, (_, i) => i + 1));
const SIGNATURE = Uint8Array.from({ length: 64 }, (_, i) => i + 1);

describe("network", () => {
  it("保存した選択を読む。未保存や壊れた値は mainnet", () => {
    expect(detectNetwork("devnet")).toBe("devnet");
    expect(detectNetwork("mainnet")).toBe("mainnet");
    expect(detectNetwork(null)).toBe("mainnet");
    expect(detectNetwork("testnet")).toBe("mainnet");
    expect(detectNetwork("")).toBe("mainnet");
  });

  it("確認用のリンクは、ネットワークごとに違う", () => {
    expect(explorerTxUrl("SIG", "mainnet")).toBe("https://solscan.io/tx/SIG");
    expect(explorerTxUrl("SIG", "devnet")).toBe(
      "https://explorer.solana.com/tx/SIG?cluster=devnet",
    );
  });

  it("テスト取引の文字列は、銘柄名を含み、長くなりすぎない", () => {
    expect(testMemo("TSLAx")).toBe("oshi-scout:test-retreat:TSLAx");
    expect(testMemo("x".repeat(500)).length).toBe(100);
  });
});

describe("fetchLatestBlockhash", () => {
  const ok = (blockhash: string) =>
    vi.fn(async () => Response.json({ jsonrpc: "2.0", id: 1, result: { value: { blockhash } } }));

  it("getLatestBlockhash を呼んで blockhash を返す", async () => {
    const fetcher = ok(BLOCKHASH);
    expect(await fetchLatestBlockhash("https://rpc.test", fetcher as never)).toBe(BLOCKHASH);
    const [url, init] = fetcher.mock.calls[0] as unknown as [string, RequestInit];
    expect(url).toBe("https://rpc.test");
    expect(JSON.parse(String(init.body))).toMatchObject({ method: "getLatestBlockhash" });
  });

  it("HTTP エラーや、結果の無い応答は例外にする", async () => {
    await expect(
      fetchLatestBlockhash(
        "https://rpc.test",
        (async () => new Response("x", { status: 429 })) as never,
      ),
    ).rejects.toThrow("429");
    await expect(
      fetchLatestBlockhash("https://rpc.test", (async () =>
        Response.json({ error: { message: "node is behind" } })) as never),
    ).rejects.toThrow("node is behind");
  });
});

describe("runTestRetreat", () => {
  const input = { payer: PAYER, memo: "oshi-scout:test-retreat:TSLAx" };

  it("準備 → 署名と送信の順に進み、署名を base58 で返す", async () => {
    const steps: TestStep[] = [];
    const signAndSend = vi.fn(async (tx: Uint8Array) => {
      expect(tx[0]).toBe(1); // 署名 1 件ぶんの欄が、署名前の取引に入っている
      return SIGNATURE;
    });
    const res = await runTestRetreat(
      { getBlockhash: async () => BLOCKHASH, signAndSend },
      input,
      (s) => steps.push(s),
    );
    expect(res).toEqual({ ok: true, signature: base58Encode(SIGNATURE) });
    expect(steps).toEqual(["preparing", "signing"]);
  });

  it("blockhash が取れなければ、署名を求めずに network エラー", async () => {
    const signAndSend = vi.fn();
    const res = await runTestRetreat(
      {
        getBlockhash: async () => {
          throw new Error("RPC returned 429");
        },
        signAndSend,
      },
      input,
      () => {},
    );
    expect(res).toEqual({ ok: false, error: { kind: "network" } });
    expect(signAndSend).not.toHaveBeenCalled();
  });

  it("ウォレットで拒否したら rejected、それ以外の失敗は testTxFailed", async () => {
    const run = (error: unknown) =>
      runTestRetreat(
        {
          getBlockhash: async () => BLOCKHASH,
          signAndSend: async () => {
            throw error;
          },
        },
        input,
        () => {},
      );
    expect(await run({ code: 4001, message: "x" })).toEqual({
      ok: false,
      error: { kind: "rejected" },
    });
    expect(await run(new Error("User rejected the request."))).toEqual({
      ok: false,
      error: { kind: "rejected" },
    });
    expect(
      await run(new Error("Attempt to debit an account but found no record of a prior credit")),
    ).toEqual({ ok: false, error: { kind: "testTxFailed" } });
  });

  it("isRejection は、拒否の表し方の違いを吸収する", () => {
    expect(isRejection({ code: 4001 })).toBe(true);
    expect(isRejection(new Error("Transaction cancelled"))).toBe(true);
    expect(isRejection(new Error("User denied"))).toBe(true);
    expect(isRejection(new Error("Blockhash not found"))).toBe(false);
    expect(isRejection(undefined)).toBe(false);
  });
});

describe("既存の売却のエラー", () => {
  it("mainnet 側の失敗コードの取り出しは、そのまま", () => {
    expect(executeError(502, "swap failed (code -1004)")).toEqual({
      kind: "swapFailed",
      code: "-1004",
    });
  });
});
