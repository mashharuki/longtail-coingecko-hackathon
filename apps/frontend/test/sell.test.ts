import { describe, expect, it, vi } from "vitest";
import { fromBase64, toBase64 } from "../src/lib/base64.ts";
import { executeError, orderError } from "../src/lib/errors.ts";
import { runSell, type SellDeps, type SellStep } from "../src/lib/sell.ts";

const input = { address: "TOKEN", taker: "TAKER", usd: 3 };
const tx = new Uint8Array([1, 2, 3, 250, 255]);

const deps = (over: Partial<SellDeps> = {}): SellDeps => ({
  order: async () => ({ ok: true, requestId: "r1", transaction: toBase64(tx) }),
  sign: async (t) => Uint8Array.from([...t, 9]),
  execute: async () => ({ ok: true, signature: "sig", explorerUrl: "https://solscan.io/tx/sig" }),
  ...over,
});

describe("base64", () => {
  it("往復して同じ bytes になる", () => {
    expect(fromBase64(toBase64(tx))).toEqual(tx);
  });
});

describe("runSell", () => {
  it("注文 → 署名 → 実行の順に進み、署名済みの bytes を実行に渡す", async () => {
    const steps: SellStep[] = [];
    const execute = vi.fn(deps().execute);
    const res = await runSell(deps({ execute }), input, (s) => steps.push(s));
    expect(res).toEqual({ ok: true, signature: "sig", explorerUrl: "https://solscan.io/tx/sig" });
    expect(steps).toEqual(["ordering", "signing", "executing"]);
    expect(execute).toHaveBeenCalledWith({
      signedTransaction: toBase64(Uint8Array.from([...tx, 9])),
      requestId: "r1",
    });
  });

  it("署名を拒否したら実行しない（rejected）", async () => {
    const execute = vi.fn();
    const res = await runSell(
      deps({
        sign: async () => {
          throw new Error("User rejected");
        },
        execute,
      }),
      input,
      () => {},
    );
    expect(res).toEqual({ ok: false, error: { kind: "rejected" } });
    expect(execute).not.toHaveBeenCalled();
  });

  it("注文に失敗したら署名を求めず、その種別を返す", async () => {
    const sign = vi.fn();
    const res = await runSell(
      deps({ order: async () => ({ ok: false, error: { kind: "noRoute" } }), sign }),
      input,
      () => {},
    );
    expect(res).toEqual({ ok: false, error: { kind: "noRoute" } });
    expect(sign).not.toHaveBeenCalled();
  });

  it("実行の失敗はコードつきで返す", async () => {
    const res = await runSell(
      deps({
        execute: async () => ({ ok: false, error: { kind: "swapFailed", code: "-1004" } }),
      }),
      input,
      () => {},
    );
    expect(res).toEqual({ ok: false, error: { kind: "swapFailed", code: "-1004" } });
  });
});

describe("error kinds", () => {
  it("注文の HTTP ステータスを種別にする", () => {
    expect(orderError(400).kind).toBe("badInput");
    expect(orderError(422).kind).toBe("noRoute");
    expect(orderError(429).kind).toBe("rateLimited");
    expect(orderError(500).kind).toBe("config");
    expect(orderError(502).kind).toBe("orderFailed");
  });

  it("実行の失敗コードを取り出す", () => {
    expect(executeError(502, "swap failed (code -1004)")).toEqual({
      kind: "swapFailed",
      code: "-1004",
    });
    expect(executeError(429, undefined).kind).toBe("rateLimited");
    expect(executeError(500, undefined).kind).toBe("config");
    expect(executeError(502, "failed to reach Jupiter").kind).toBe("executeFailed");
  });
});
