import { parseLamports, sumTokenAccounts } from "core";

/** 公開の mainnet RPC。ブラウザの Origin 付きの呼び出しは 403 になるため、サーバーから呼ぶ。 */
export const DEFAULT_MAINNET_RPC = "https://api.mainnet-beta.solana.com";

export class RpcError extends Error {
  readonly status: number;
  constructor(status: number, message: string) {
    super(message);
    this.status = status;
  }
}

export interface WalletBalance {
  /** SOL の残高（lamports） */
  lamports: bigint;
  /** mint を指定したときだけ。口座が無ければ amount は 0、decimals は null */
  token: { amount: bigint; decimals: number | null } | null;
}

export interface RpcClient {
  balance(p: { owner: string; mint?: string }): Promise<WalletBalance>;
}

export function createRpcClient({
  url = DEFAULT_MAINNET_RPC,
  fetcher = fetch,
}: {
  url?: string;
  fetcher?: typeof fetch;
} = {}): RpcClient {
  async function call(method: string, params: unknown[]): Promise<unknown> {
    const res = await fetcher(url, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ jsonrpc: "2.0", id: 1, method, params }),
    });
    // 上流の本文はそのまま返さない
    if (!res.ok) throw new RpcError(res.status, `RPC returned ${res.status} for ${method}`);
    return res.json();
  }

  return {
    async balance({ owner, mint }) {
      const [sol, tokens] = await Promise.all([
        call("getBalance", [owner]),
        mint
          ? call("getTokenAccountsByOwner", [owner, { mint }, { encoding: "jsonParsed" }])
          : Promise.resolve(null),
      ]);
      return {
        lamports: parseLamports(sol),
        token: tokens === null ? null : sumTokenAccounts(tokens),
      };
    },
  };
}
