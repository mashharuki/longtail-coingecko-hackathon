import { fromBase64, toBase64 } from "./base64.ts";
import type { AppError } from "./errors.ts";

/** 少額だけ売る。上限はサーバー側にもある（MAX_SELL_USD）。 */
export const SELL_USD = 3;

export interface SellDeps {
  order(input: {
    address: string;
    taker: string;
    usd: number;
  }): Promise<
    { ok: true; requestId: string; transaction: string } | { ok: false; error: AppError }
  >;
  execute(input: {
    signedTransaction: string;
    requestId: string;
  }): Promise<
    { ok: true; signature: string; explorerUrl: string } | { ok: false; error: AppError }
  >;
  /** ユーザーのウォレットが署名する。ここで承認の確認が出る。 */
  sign(transaction: Uint8Array): Promise<Uint8Array>;
}

export type SellStep = "ordering" | "signing" | "executing";

export type SellResult =
  | { ok: true; signature: string; explorerUrl: string }
  | { ok: false; error: AppError };

/** 注文 → ウォレットで署名 → 実行。進行は onStep で知らせる。 */
export async function runSell(
  deps: SellDeps,
  input: { address: string; taker: string; usd: number },
  onStep: (step: SellStep) => void,
): Promise<SellResult> {
  onStep("ordering");
  const order = await deps.order(input);
  if (!order.ok) return order;

  return executeReviewedSell(deps, order, onStep);
}

/** 確認画面に出した注文と同じ取引だけを署名する。 */
export async function executeReviewedSell(
  deps: Pick<SellDeps, "sign" | "execute">,
  order: { requestId: string; transaction: string },
  onStep: (step: SellStep) => void,
): Promise<SellResult> {
  onStep("signing");
  let signed: Uint8Array;
  try {
    signed = await deps.sign(fromBase64(order.transaction));
  } catch {
    // 拒否も、ウォレット側の失敗も、ここでは同じ「署名されなかった」として扱う
    return { ok: false, error: { kind: "rejected" } };
  }

  onStep("executing");
  return deps.execute({ signedTransaction: toBase64(signed), requestId: order.requestId });
}
