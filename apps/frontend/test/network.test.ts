import { describe, expect, it } from "vitest";
import { executeError } from "../src/lib/errors.ts";
import { detectNetwork, explorerTxUrl } from "../src/lib/network.ts";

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
});

describe("既存の売却のエラー", () => {
  it("mainnet 側の失敗コードの取り出しは、そのまま", () => {
    expect(executeError(502, "swap failed (code -1004)")).toEqual({
      kind: "swapFailed",
      code: "-1004",
    });
  });
});
