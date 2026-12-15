import { describe, expect, it } from "vitest";
import {
  BUY_PAY,
  buyReadiness,
  HIGH_IMPACT_PCT,
  isHighImpact,
  isUsableBuyOrder,
  parseBuyAmount,
} from "../src/lib/buy.ts";
import { MAINNET_MIN_LAMPORTS } from "../src/lib/readiness.ts";

describe("parseBuyAmount", () => {
  it("小数の文字列を、最小単位の整数にする（number の丸めを通さない）", () => {
    expect(parseBuyAmount("0.05", "SOL")).toEqual({ ok: true, text: "0.05", raw: 50_000_000n });
    expect(parseBuyAmount(" 2.5 ", "USDC")).toEqual({ ok: true, text: "2.5", raw: 2_500_000n });
    expect(parseBuyAmount("0.1", "SOL")).toMatchObject({ raw: 100_000_000n });
    expect(parseBuyAmount("0.000000001", "SOL")).toMatchObject({ raw: 1n });
  });

  it("空・0・数字以外・桁あふれは受け付けない", () => {
    expect(parseBuyAmount("", "SOL")).toEqual({ ok: false, reason: "empty" });
    for (const bad of ["0", "0.0", "-1", "1e3", "abc", "1,5", ".5", "1.", "0.1234567"]) {
      expect(parseBuyAmount(bad, "USDC"), bad).toEqual({ ok: false, reason: "invalid" });
    }
    expect(parseBuyAmount("0.0000000001", "SOL")).toEqual({ ok: false, reason: "invalid" });
  });

  it("上限ちょうどは通り、超えたら tooLarge", () => {
    expect(parseBuyAmount("0.5", "SOL").ok).toBe(true);
    expect(parseBuyAmount("0.500000001", "SOL")).toEqual({ ok: false, reason: "tooLarge" });
    expect(parseBuyAmount("25", "USDC").ok).toBe(true);
    expect(parseBuyAmount("25.000001", "USDC")).toEqual({ ok: false, reason: "tooLarge" });
    expect(BUY_PAY.SOL.maxRaw).toBe(500_000_000n);
    expect(BUY_PAY.USDC.maxRaw).toBe(25_000_000n);
  });
});

describe("buyReadiness", () => {
  const bal = (lamports: bigint) => ({ lamports, token: null });

  it("SOL で払うなら、払う額に手数料ぶんを足した SOL が要る", () => {
    const amountRaw = 50_000_000n;
    const need = amountRaw + MAINNET_MIN_LAMPORTS;
    const ok = buyReadiness({ pay: "SOL", amountRaw, balance: bal(need), loading: false });
    expect(ok).toEqual({ kind: "ready" });
    const short = buyReadiness({ pay: "SOL", amountRaw, balance: bal(need - 1n), loading: false });
    expect(short).toEqual({ kind: "solShort", need });
  });

  it("USDC で払うなら、手数料ぶんの SOL だけ確かめる", () => {
    const short = buyReadiness({
      pay: "USDC",
      amountRaw: 5_000_000n,
      balance: bal(MAINNET_MIN_LAMPORTS - 1n),
      loading: false,
    });
    expect(short.kind).toBe("solShort");
    const ok = buyReadiness({
      pay: "USDC",
      amountRaw: 5_000_000n,
      balance: bal(MAINNET_MIN_LAMPORTS),
      loading: false,
    });
    expect(ok.kind).toBe("ready");
  });

  it("残高が分からないときは、確認中か不明（止めない判定は canApprove 側）", () => {
    const p = { pay: "SOL", amountRaw: 1n, balance: null } as const;
    expect(buyReadiness({ ...p, loading: true }).kind).toBe("loading");
    expect(buyReadiness({ ...p, loading: false }).kind).toBe("unknown");
  });
});

describe("isHighImpact", () => {
  it("しきい値を超えたときだけ警告する。不明は警告にしない", () => {
    expect(isHighImpact(null)).toBe(false);
    expect(isHighImpact(-0.3)).toBe(false);
    expect(isHighImpact(-HIGH_IMPACT_PCT)).toBe(false);
    expect(isHighImpact(-HIGH_IMPACT_PCT - 0.01)).toBe(true);
    expect(isHighImpact(HIGH_IMPACT_PCT + 0.01)).toBe(true);
  });
});

describe("isUsableBuyOrder", () => {
  const ok = { outAmount: "12345", requestId: "r", transaction: "dHg=" };

  it("受取量が正の整数で、注文番号と取引があるときだけ使える", () => {
    expect(isUsableBuyOrder(ok)).toBe(true);
    for (const bad of [
      { ...ok, outAmount: "0" },
      { ...ok, outAmount: "" },
      { ...ok, outAmount: "1.5" },
      { ...ok, requestId: "" },
      { ...ok, transaction: "" },
    ]) {
      expect(isUsableBuyOrder(bad)).toBe(false);
    }
  });
});
