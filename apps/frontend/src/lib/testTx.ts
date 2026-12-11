import { base58Encode } from "./base58.ts";
import { DevnetSwapError, type DevnetSwapSummary } from "./devnetSwap.ts";
import type { AppError } from "./errors.ts";

export type TestStep = "preparing" | "signing";

export interface TestDeps {
  /** devnet の RPC を読んで、署名前のスワップ取引と見積もりを作る */
  build(): Promise<{ transaction: Uint8Array; summary: DevnetSwapSummary }>;
  /** ウォレットが署名して、devnet に送る。戻りは署名（バイト列） */
  signAndSend(transaction: Uint8Array): Promise<Uint8Array>;
}

export type TestResult =
  | { ok: true; signature: string; summary: DevnetSwapSummary }
  | { ok: false; error: AppError };

/** ウォレットの「拒否」は、ウォレットごとに表し方が違う。コード 4001 か、文面で見分ける。 */
export function isRejection(e: unknown): boolean {
  const { code, message } = (e ?? {}) as { code?: unknown; message?: unknown };
  return code === 4001 || /reject|denied|declin|cancel/i.test(String(message ?? ""));
}

/** 取引を作る途中の失敗。RPC の読み取りが原因なら network、それ以外はテスト取引の失敗。 */
function buildError(e: unknown): AppError {
  if (e instanceof DevnetSwapError) return { kind: e.kind };
  const text = String((e as { message?: unknown } | null)?.message ?? e);
  return /http error|failed to fetch|fetch failed|network|429|too many|timeout|rpc/i.test(text)
    ? { kind: "network" }
    : { kind: "testTxFailed" };
}

/**
 * devnet のテストスワップ。Orca のテスト用プールで、少額の devnet SOL を devUSDC に替える。
 * 手数料と口座の賃料のぶんの devnet SOL（faucet で無料）が要る。
 */
export async function runTestSwap(
  deps: TestDeps,
  onStep: (step: TestStep) => void,
): Promise<TestResult> {
  onStep("preparing");
  let built: Awaited<ReturnType<TestDeps["build"]>>;
  try {
    built = await deps.build();
  } catch (e) {
    return { ok: false, error: buildError(e) };
  }

  onStep("signing");
  try {
    const signature = base58Encode(await deps.signAndSend(built.transaction));
    return { ok: true, signature, summary: built.summary };
  } catch (e) {
    return { ok: false, error: { kind: isRejection(e) ? "rejected" : "testTxFailed" } };
  }
}
