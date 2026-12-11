import { describe, expect, it, vi } from "vitest";
import { base58Encode } from "../src/lib/base58.ts";
import { DevnetSwapError, type DevnetSwapSummary } from "../src/lib/devnetSwap.ts";
import { isRejection, runTestSwap, type TestDeps, type TestStep } from "../src/lib/testTx.ts";

const SIGNATURE = Uint8Array.from({ length: 64 }, (_, i) => i + 1);
const TX = Uint8Array.from([1, ...new Array<number>(64).fill(0), 9, 9]);
const SUMMARY: DevnetSwapSummary = {
  inLamports: 10_000_000n,
  outRaw: 224_307n,
  minOutRaw: 217_578n,
  pool: "3KBZiL2g8C7tiJ32hTv5v3KM7aK9htpqTw4cTXz1HvPt",
};

const deps = (over: Partial<TestDeps> = {}): TestDeps => ({
  build: async () => ({ transaction: TX, summary: SUMMARY }),
  signAndSend: async () => SIGNATURE,
  ...over,
});

describe("runTestSwap", () => {
  it("準備 → 署名と送信の順に進み、署名を base58 で、見積もりを一緒に返す", async () => {
    const steps: TestStep[] = [];
    const signAndSend = vi.fn(async (tx: Uint8Array) => {
      expect(tx).toBe(TX); // 作った取引をそのままウォレットに渡す
      return SIGNATURE;
    });
    const res = await runTestSwap(deps({ signAndSend }), (s) => steps.push(s));
    expect(res).toEqual({ ok: true, signature: base58Encode(SIGNATURE), summary: SUMMARY });
    expect(steps).toEqual(["preparing", "signing"]);
  });

  it("取引を作れなかったら、ウォレットに署名を求めない", async () => {
    const signAndSend = vi.fn();
    const res = await runTestSwap(
      deps({
        build: async () => {
          throw new DevnetSwapError("devnetSolShort", "low");
        },
        signAndSend,
      }),
      () => {},
    );
    expect(res).toEqual({ ok: false, error: { kind: "devnetSolShort" } });
    expect(signAndSend).not.toHaveBeenCalled();
  });

  it("プールが無ければ noTestPool", async () => {
    const res = await runTestSwap(
      deps({
        build: async () => {
          throw new DevnetSwapError("noTestPool", "none");
        },
      }),
      () => {},
    );
    expect(res).toEqual({ ok: false, error: { kind: "noTestPool" } });
  });

  it("RPC の失敗（回数制限など）は network、それ以外は testTxFailed", async () => {
    const run = (error: unknown) =>
      runTestSwap(
        deps({
          build: async () => {
            throw error;
          },
        }),
        () => {},
      );
    expect(await run(new Error("HTTP error (429): Too Many Requests"))).toEqual({
      ok: false,
      error: { kind: "network" },
    });
    expect(await run(new TypeError("Failed to fetch"))).toEqual({
      ok: false,
      error: { kind: "network" },
    });
    expect(await run(new Error("quote math overflow"))).toEqual({
      ok: false,
      error: { kind: "testTxFailed" },
    });
  });

  it("ウォレットで拒否したら rejected、それ以外の失敗は testTxFailed", async () => {
    const run = (error: unknown) =>
      runTestSwap(
        deps({
          signAndSend: async () => {
            throw error;
          },
        }),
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
    expect(await run(new Error("Blockhash not found"))).toEqual({
      ok: false,
      error: { kind: "testTxFailed" },
    });
  });

  it("isRejection は、拒否の表し方の違いを吸収する", () => {
    expect(isRejection({ code: 4001 })).toBe(true);
    expect(isRejection(new Error("Transaction cancelled"))).toBe(true);
    expect(isRejection(new Error("User denied"))).toBe(true);
    expect(isRejection(new Error("Blockhash not found"))).toBe(false);
    expect(isRejection(undefined)).toBe(false);
  });
});
