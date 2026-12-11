import { parseLamports, sumTokenAccounts } from "core";
import { walletBalance } from "./api.ts";
import { DEVNET_USDC_MINT } from "./devnetSwap.ts";
import { DEVNET_RPC_URL, type Network } from "./network.ts";

export interface Balance {
  /** SOL の残高（lamports） */
  lamports: bigint;
  /** 数量を見たトークン。口座が無ければ amount は 0、decimals は null。見ていなければ null */
  token: { amount: bigint; decimals: number | null } | null;
}

export type BalanceResult = { ok: true; balance: Balance } | { ok: false };

/**
 * devnet の公開 RPC は、ブラウザから直接呼べる（mainnet は断られるので、バックエンドが中継する）。
 * 見るトークンは、テストスワップの受け取り先の devUSDC。
 */
export async function devnetBalance(
  owner: string,
  { url = DEVNET_RPC_URL, fetcher = fetch }: { url?: string; fetcher?: typeof fetch } = {},
): Promise<BalanceResult> {
  const call = async (method: string, params: unknown[]) => {
    const res = await fetcher(url, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ jsonrpc: "2.0", id: 1, method, params }),
    });
    if (!res.ok) throw new Error(`RPC ${res.status}`);
    return res.json();
  };
  try {
    const [sol, tokens] = await Promise.all([
      call("getBalance", [owner]),
      call("getTokenAccountsByOwner", [
        owner,
        { mint: DEVNET_USDC_MINT },
        { encoding: "jsonParsed" },
      ]),
    ]);
    return {
      ok: true,
      balance: { lamports: parseLamports(sol), token: sumTokenAccounts(tokens) },
    };
  } catch {
    return { ok: false };
  }
}

/** ネットワークに応じた経路で残高を取る。`mint` は mainnet で、推しのトークンの数量を見るためのもの。 */
export function fetchBalance(p: {
  network: Network;
  owner: string;
  mint: string | null;
}): Promise<BalanceResult> {
  return p.network === "devnet" ? devnetBalance(p.owner) : walletBalance(p.owner, p.mint);
}
