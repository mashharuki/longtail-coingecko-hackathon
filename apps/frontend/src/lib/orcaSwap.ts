import "./bufferPolyfill.ts";
import {
  fetchWhirlpoolsByTokenPair,
  setNativeMintWrappingStrategy,
  swapInstructions,
  WhirlpoolDeployment,
} from "@orca-so/whirlpools";
import {
  address,
  appendTransactionMessageInstructions,
  compileTransaction,
  createNoopSigner,
  createSolanaRpc,
  createTransactionMessage,
  getTransactionEncoder,
  pipe,
  setTransactionMessageFeePayer,
  setTransactionMessageLifetimeUsingBlockhash,
} from "@solana/kit";
import {
  DEVNET_MIN_BALANCE_LAMPORTS,
  DEVNET_SWAP_LAMPORTS,
  DEVNET_USDC_MINT,
  DevnetSwapError,
  type DevnetSwapSummary,
  pickPool,
} from "./devnetSwap.ts";

// SOL を包むのに、使い捨ての鍵（追加の署名者）ではなく、所有者の口座を使う。
// ウォレットが署名できるのは所有者の分だけなので、署名者を所有者 1 人に保つ。
setNativeMintWrappingStrategy("ata");

const SOL = address("So11111111111111111111111111111111111111112");
const SLIPPAGE_BPS = 300;

/**
 * 署名前の取引（バイト列）と、見積もり。ウォレットが署名して送る。
 * devnet の RPC を数回読むだけ（残高、プール、tick、blockhash）。公開 RPC は回数に制限があるので、
 * 多用する場合は `VITE_SOLANA_DEVNET_RPC` で自分の RPC を使う。
 */
export async function buildDevnetSwap(input: {
  owner: string;
  rpcUrl: string;
}): Promise<{ transaction: Uint8Array; summary: DevnetSwapSummary }> {
  const owner = address(input.owner);
  const rpc = createSolanaRpc(input.rpcUrl);

  const { value: balance } = await rpc.getBalance(owner).send();
  if (balance < DEVNET_MIN_BALANCE_LAMPORTS) {
    throw new DevnetSwapError("devnetSolShort", `devnet balance ${balance} lamports is too low`);
  }

  const pools = await fetchWhirlpoolsByTokenPair(
    rpc,
    SOL,
    address(DEVNET_USDC_MINT),
    WhirlpoolDeployment.devnet,
  );
  const pool = pickPool(pools);
  if (!pool)
    throw new DevnetSwapError("noTestPool", "no initialized SOL/devUSDC pool with liquidity");

  const { instructions, quote } = await swapInstructions(
    rpc,
    { inputAmount: DEVNET_SWAP_LAMPORTS, mint: SOL },
    pool.address,
    {
      slippageToleranceBps: SLIPPAGE_BPS,
      signer: createNoopSigner(owner),
      whirlpoolDeployment: WhirlpoolDeployment.devnet,
    },
  );
  if (quote.tokenEstOut <= 0n) {
    throw new DevnetSwapError("noTestPool", "the pool quotes zero devUSDC");
  }

  const { value: latest } = await rpc.getLatestBlockhash().send();
  const message = pipe(
    createTransactionMessage({ version: 0 }),
    (m) => setTransactionMessageFeePayer(owner, m),
    (m) => setTransactionMessageLifetimeUsingBlockhash(latest, m),
    (m) => appendTransactionMessageInstructions(instructions, m),
  );

  return {
    // 署名の欄は空（0 埋め）で、ウォレットが所有者の署名を入れる
    transaction: Uint8Array.from(getTransactionEncoder().encode(compileTransaction(message))),
    summary: {
      inLamports: DEVNET_SWAP_LAMPORTS,
      outRaw: quote.tokenEstOut,
      minOutRaw: quote.tokenMinOut,
      pool: pool.address,
    },
  };
}
