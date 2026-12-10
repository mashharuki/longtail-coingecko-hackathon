import { describe, expect, it, vi } from "vitest";
import { fromBase64, toBase64 } from "../src/lib/base64.ts";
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

  it("署名を拒否したら実行せず、何も売られていないと伝える", async () => {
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
    expect(res).toEqual({ ok: false, message: "署名されませんでした。売却は行われていません" });
    expect(execute).not.toHaveBeenCalled();
  });

  it("注文に失敗したら署名を求めない", async () => {
    const sign = vi.fn();
    const res = await runSell(
      deps({ order: async () => ({ ok: false, message: "no swap route" }), sign }),
      input,
      () => {},
    );
    expect(res).toEqual({ ok: false, message: "no swap route" });
    expect(sign).not.toHaveBeenCalled();
  });

  it("実行に失敗したらその理由を添える", async () => {
    const res = await runSell(
      deps({ execute: async () => ({ ok: false, message: "swap failed (code -1004)" }) }),
      input,
      () => {},
    );
    expect(res).toEqual({ ok: false, message: "売却に失敗しました（swap failed (code -1004)）" });
  });
});
