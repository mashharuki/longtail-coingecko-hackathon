/**
 * devnet のテストスワップ：Orca のテスト用プールで、少額の devnet SOL を devUSDC に替える。
 * mainnet の「トークンを USDC に替える」と同じ形で、本物のスワップだが、テスト用のトークンで価値はない。
 * Jupiter は devnet にプログラムがないので使えない（README）。ここは重い SDK を読み込まない部分だけ。
 */

/** 0.01 SOL */
export const DEVNET_SWAP_LAMPORTS = 10_000_000n;

/** Orca が devnet で使う試験用の USDC（小数 6 桁）。 */
export const DEVNET_USDC_MINT = "BRjpCHtyQLNCo8gqRUr8jtdAj5AjPYQaoqbvcZiHok1k";
export const DEVNET_USDC_DECIMALS = 6;

/** 手数料と、受け取りの口座を作る賃料（口座 2 つぶん）の余裕を足した、最低限の残高。 */
export const DEVNET_MIN_BALANCE_LAMPORTS = DEVNET_SWAP_LAMPORTS + 10_000_000n;

export interface DevnetSwapSummary {
  inLamports: bigint;
  /** 見積もりの受け取り（devUSDC の最小単位） */
  outRaw: bigint;
  /** スリッページを見込んだ最低限の受け取り */
  minOutRaw: bigint;
  pool: string;
}

export class DevnetSwapError extends Error {
  readonly kind: "devnetSolShort" | "noTestPool";
  constructor(kind: "devnetSolShort" | "noTestPool", message: string) {
    super(message);
    this.kind = kind;
  }
}

interface PoolLike {
  address: string;
  initialized: boolean;
  liquidity?: bigint;
}

/**
 * 使うプール。作られていて流動性があるものだけから、流動性が最大のもの。
 * （SDK は、手数料の段ごとに、まだ作られていない候補のアドレスも返す）
 */
export function pickPool<T extends PoolLike>(pools: readonly T[]): T | null {
  let best: T | null = null;
  for (const pool of pools) {
    const liquidity = pool.initialized ? (pool.liquidity ?? 0n) : 0n;
    if (liquidity <= 0n) continue;
    if (best === null || liquidity > (best.liquidity ?? 0n)) best = pool;
  }
  return best;
}
