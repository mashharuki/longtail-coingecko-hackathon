import { getBase58Decoder } from "@solana/kit";
import { describe, expect, it } from "vitest";
import { base58Encode } from "../src/lib/base58.ts";
import {
  DEVNET_MIN_BALANCE_LAMPORTS,
  DEVNET_SWAP_LAMPORTS,
  DEVNET_USDC_DECIMALS,
  DevnetSwapError,
  pickPool,
} from "../src/lib/devnetSwap.ts";

describe("pickPool", () => {
  it("作られていて流動性があるものから、流動性が最大のものを選ぶ", () => {
    const pools = [
      { address: "a", initialized: true, liquidity: 100n },
      { address: "b", initialized: true, liquidity: 900n },
      { address: "c", initialized: true, liquidity: 500n },
    ];
    expect(pickPool(pools)?.address).toBe("b");
  });

  it("まだ作られていない候補や、流動性が 0 のものは選ばない", () => {
    expect(
      pickPool([
        { address: "uninit", initialized: false },
        { address: "empty", initialized: true, liquidity: 0n },
      ]),
    ).toBeNull();
    expect(pickPool([])).toBeNull();
    expect(
      pickPool([
        { address: "uninit", initialized: false, liquidity: 10n ** 18n },
        { address: "ok", initialized: true, liquidity: 5n },
      ])?.address,
    ).toBe("ok");
  });

  it("SDK が実際に返した形（devnet の SOL/devUSDC）でも、最大のプールを選ぶ", () => {
    // 2026-12-11 に、実際の devnet で fetchWhirlpoolsByTokenPair が返した一部
    const real = [
      {
        address: "3KBZiL2g8C7tiJ32hTv5v3KM7aK9htpqTw4cTXz1HvPt",
        initialized: true,
        liquidity: 856038417426n,
      },
      {
        address: "Bz7wxD47Y1pDQNAmT6SejSETj6o8SneWMUaFXERDB1fr",
        initialized: true,
        liquidity: 78755605574n,
      },
      { address: "8eMQw1haXgYsnxENFwCizEXmAfq9sqUNh8RMwwzo2yn7", initialized: true, liquidity: 0n },
      { address: "6Y4mphYBhTGHmjcfYXzJYJy6anUWVaSuWJiyRfx8jngm", initialized: false },
    ];
    expect(pickPool(real)?.address).toBe("3KBZiL2g8C7tiJ32hTv5v3KM7aK9htpqTw4cTXz1HvPt");
  });
});

describe("devnet の定数", () => {
  it("0.01 SOL を替え、最低残高は手数料と口座の賃料の余裕を含む", () => {
    expect(DEVNET_SWAP_LAMPORTS).toBe(10_000_000n);
    expect(DEVNET_MIN_BALANCE_LAMPORTS).toBeGreaterThan(DEVNET_SWAP_LAMPORTS);
    // 口座 2 つの賃料（約 0.002 SOL ずつ）と手数料を、十分に上回る
    expect(DEVNET_MIN_BALANCE_LAMPORTS - DEVNET_SWAP_LAMPORTS).toBeGreaterThanOrEqual(5_000_000n);
    expect(DEVNET_USDC_DECIMALS).toBe(6);
  });

  it("エラーは種別を持つ", () => {
    const e = new DevnetSwapError("devnetSolShort", "low");
    expect(e.kind).toBe("devnetSolShort");
    expect(e).toBeInstanceOf(Error);
  });
});

describe("base58Encode（署名の表示）", () => {
  it("@solana/kit の変換と同じ", () => {
    const decoder = getBase58Decoder();
    const signature = Uint8Array.from({ length: 64 }, (_, i) => (i * 37 + 11) % 256);
    expect(base58Encode(signature)).toBe(decoder.decode(signature));
    expect(base58Encode(Uint8Array.from([0, 0, 1]))).toBe(
      decoder.decode(Uint8Array.from([0, 0, 1])),
    );
    expect(base58Encode(new Uint8Array(32))).toBe("11111111111111111111111111111111");
  });
});
