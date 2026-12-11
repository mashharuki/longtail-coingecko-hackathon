/**
 * 取引をどのネットワークに出すか。
 * - mainnet：本物の売却（Jupiter）。
 * - devnet（テストネット）：テスト取引。Jupiter は devnet で動かない（流動性がない）ので、スワップはせず、
 *   Memo を書くだけの取引を署名・送信して、ウォレットと送信までの流れを無料で通せるようにする。
 * 相場データ（CoinGecko）は、どちらでも mainnet のもの。
 */
export const NETWORKS = ["mainnet", "devnet"] as const;
export type Network = (typeof NETWORKS)[number];

export const CHAIN = { mainnet: "solana:mainnet", devnet: "solana:devnet" } as const;

export const DEVNET_RPC_URL: string =
  import.meta.env.VITE_SOLANA_DEVNET_RPC ?? "https://api.devnet.solana.com";

export const FAUCET_URL = "https://faucet.solana.com";

/** 保存した選択。壊れた値や未保存は mainnet。 */
export function detectNetwork(stored: string | null): Network {
  return stored === "devnet" ? "devnet" : "mainnet";
}

export function explorerTxUrl(signature: string, network: Network): string {
  return network === "devnet"
    ? `https://explorer.solana.com/tx/${signature}?cluster=devnet`
    : `https://solscan.io/tx/${signature}`;
}

/** テスト取引に残す文字列。長すぎると Memo の上限を超えるので切る。 */
export function testMemo(symbol: string): string {
  return `oshi-scout:test-retreat:${symbol}`.slice(0, 100);
}
