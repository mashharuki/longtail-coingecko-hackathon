import { parseDecimal } from "./amount.ts";
import type { Balance } from "./balance.ts";
import { MAINNET_MIN_LAMPORTS, type Readiness } from "./readiness.ts";

/**
 * 買うときに支払えるトークンと、1回の上限。上限はサーバー側にもある（BUY_PAY_ASSETS）。
 * フロントの値は、入力のときに早めに知らせるためだけのもの。
 */
export const BUY_PAY = {
  SOL: { decimals: 9, maxRaw: 500_000_000n, example: "0.05" },
  USDC: { decimals: 6, maxRaw: 25_000_000n, example: "5" },
} as const;
export type BuyPay = keyof typeof BUY_PAY;

/** この値より大きい価格への影響は、見積もりで警告する（パーセント） */
export const HIGH_IMPACT_PCT = 3;

type ParsedAmount =
  | { ok: true; text: string; raw: bigint }
  | { ok: false; reason: "empty" | "invalid" | "tooLarge" };

/** 入力欄の文字を、サーバーに渡す 10 進の文字列と最小単位の整数にする。上限も見る。 */
export function parseBuyAmount(input: string, pay: BuyPay): ParsedAmount {
  const parsed = parseDecimal(input, BUY_PAY[pay].decimals);
  if (!parsed.ok) return parsed;
  return parsed.raw > BUY_PAY[pay].maxRaw ? { ok: false, reason: "tooLarge" } : parsed;
}

/**
 * 買える状態か。SOL で払うなら、払う額に加えて手数料と口座の賃料ぶんの SOL が要る。
 * USDC の残高は、画面では見ていない（見ているのは推しのトークン）ので、SOL の手数料だけ確かめる。
 * 残高を確認できなかったときは止めない（取引の側で判定される）。
 */
export function buyReadiness(p: {
  pay: BuyPay;
  amountRaw: bigint;
  balance: Balance | null;
  loading: boolean;
}): Readiness {
  const { pay, amountRaw, balance, loading } = p;
  if (balance === null) return { kind: loading ? "loading" : "unknown" };
  const need = (pay === "SOL" ? amountRaw : 0n) + MAINNET_MIN_LAMPORTS;
  return balance.lamports >= need ? { kind: "ready" } : { kind: "solShort", need };
}

/** 価格への影響が大きいか。分からないときは false（隠さず、分からないと表示する） */
export const isHighImpact = (impactPct: number | null): boolean =>
  impactPct !== null && Math.abs(impactPct) > HIGH_IMPACT_PCT;

/** 署名に回してよい見積もりか。受取量が 0 や空、取引が空なら使えない。 */
export const isUsableBuyOrder = (o: {
  outAmount: string;
  requestId: string;
  transaction: string;
}): boolean =>
  /^\d+$/.test(o.outAmount) && BigInt(o.outAmount) > 0n && !!o.requestId && !!o.transaction;
