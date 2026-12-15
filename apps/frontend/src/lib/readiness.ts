import { sellAmountRaw, type TokenSnapshot } from "core";
import type { Balance } from "./balance.ts";
import { DEVNET_MIN_BALANCE_LAMPORTS } from "./devnetSwap.ts";

/** 手数料と、受け取りの USDC の口座を作る賃料（約 0.002 SOL）を見込んだ目安 */
export const MAINNET_MIN_LAMPORTS = 3_000_000n;

type ReadinessKind = "ready" | "noToken" | "tokenShort" | "solShort" | "loading" | "unknown";

export interface Readiness {
  kind: ReadinessKind;
  /** tokenShort のとき：必要な数量（最小単位）。solShort のとき：必要な lamports */
  need?: bigint;
}

/**
 * 取引できる状態か。取引の前に画面で伝えるための判定で、本当の失敗は取引の側で起きる。
 * - mainnet：推しのトークンを、売る額ぶん持っているか。手数料用の SOL があるか。
 * - devnet：テストスワップに使う SOL があるか（売るものは SOL なので、トークンは関係しない）。
 * 残高を確認できなかった（unknown）ときは、止めずに、確認できなかったと伝える。
 */
export function tradeReadiness(
  p: {
    balance: Balance | null;
    loading: boolean;
  } & (
    | { network: "devnet" }
    | {
        network: "mainnet";
        snapshot: TokenSnapshot;
        /** 売る額（USD 換算）。amountRaw を渡すときは不要 */
        usd?: number;
        /** 売る数量を指定したとき。usd より優先する（null は、まだ決まっていない） */
        amountRaw?: bigint | null;
      }
  ),
): Readiness {
  const { network, balance, loading } = p;
  if (balance === null) return { kind: loading ? "loading" : "unknown" };

  if (network === "devnet") {
    return balance.lamports >= DEVNET_MIN_BALANCE_LAMPORTS
      ? { kind: "ready" }
      : { kind: "solShort", need: DEVNET_MIN_BALANCE_LAMPORTS };
  }

  const held = balance.token?.amount ?? 0n;
  if (held <= 0n) return { kind: "noToken" };
  const need =
    p.amountRaw !== undefined
      ? p.amountRaw
      : p.usd !== undefined
        ? sellAmountRaw(p.snapshot, p.usd)
        : null;
  if (need !== null && held < need) return { kind: "tokenShort", need };
  if (balance.lamports < MAINNET_MIN_LAMPORTS)
    return { kind: "solShort", need: MAINNET_MIN_LAMPORTS };
  return { kind: "ready" };
}

/** 取引の承認ボタンを押せるか。確認できなかったときは押せる（取引の側で判定される）。 */
export const canApprove = (r: Readiness): boolean => r.kind === "ready" || r.kind === "unknown";
