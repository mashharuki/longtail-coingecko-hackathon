import { base58Encode } from "./base58.ts";
import type { AppError } from "./errors.ts";
import { buildMemoTransaction } from "./memoTx.ts";

export type TestStep = "preparing" | "signing";

export interface TestDeps {
  getBlockhash(): Promise<string>;
  /** ウォレットが署名して、devnet に送る。戻りは署名（バイト列） */
  signAndSend(transaction: Uint8Array): Promise<Uint8Array>;
}

export type TestResult = { ok: true; signature: string } | { ok: false; error: AppError };

/** ウォレットの「拒否」は、ウォレットごとに表し方が違う。コード 4001 か、文面で見分ける。 */
export function isRejection(e: unknown): boolean {
  const { code, message } = (e ?? {}) as { code?: unknown; message?: unknown };
  return code === 4001 || /reject|denied|declin|cancel/i.test(String(message ?? ""));
}

/**
 * devnet のテスト取引。スワップはせず、「撤退を決めた」という Memo を署名して送るだけ。
 * 手数料用の devnet SOL（faucet で無料）が要る。
 */
export async function runTestRetreat(
  deps: TestDeps,
  input: { payer: string; memo: string },
  onStep: (step: TestStep) => void,
): Promise<TestResult> {
  onStep("preparing");
  let transaction: Uint8Array;
  try {
    const blockhash = await deps.getBlockhash();
    transaction = buildMemoTransaction({ ...input, blockhash });
  } catch {
    return { ok: false, error: { kind: "network" } };
  }

  onStep("signing");
  try {
    return { ok: true, signature: base58Encode(await deps.signAndSend(transaction)) };
  } catch (e) {
    return { ok: false, error: { kind: isRejection(e) ? "rejected" : "testTxFailed" } };
  }
}
