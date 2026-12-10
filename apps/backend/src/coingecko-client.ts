import type { RawTokenBundle } from "core";

const BASE_URL = "https://pro-api.coingecko.com/api/v3/onchain";
const ADDRESS_RE = /^[1-9A-HJ-NP-Za-km-z]{32,44}$/;

export class CoinGeckoError extends Error {
  readonly status: number;
  constructor(status: number, message: string) {
    super(message);
    this.status = status;
  }
}

export interface CoinGeckoClient {
  /** 銘柄名・シンボル・コントラクトアドレスのどれかから、Solana のトークンアドレスを決める。 */
  resolveAddress(query: string): Promise<string | null>;
  fetchBundle(address: string): Promise<RawTokenBundle>;
}

interface Options {
  apiKey: string;
  fetcher?: typeof fetch;
  now?: () => Date;
}

function isSolanaAddress(s: string): boolean {
  return ADDRESS_RE.test(s);
}

export function createCoinGeckoClient({
  apiKey,
  fetcher = fetch,
  now = () => new Date(),
}: Options): CoinGeckoClient {
  async function get(path: string): Promise<unknown> {
    const res = await fetcher(`${BASE_URL}${path}`, {
      headers: { "x-cg-pro-api-key": apiKey, accept: "application/json" },
    });
    if (!res.ok) {
      // 本文にキーは含まれないが、念のため上流のメッセージはそのまま返さない
      throw new CoinGeckoError(
        res.status,
        `CoinGecko returned ${res.status} for ${path.split("?")[0]}`,
      );
    }
    return res.json();
  }

  return {
    async resolveAddress(query) {
      const q = query.trim();
      if (isSolanaAddress(q)) return q;
      const found = (await get(`/search/pools?network=solana&query=${encodeURIComponent(q)}`)) as {
        data?: { relationships?: { base_token?: { data?: { id?: string } } } }[];
      };
      const id = found.data?.[0]?.relationships?.base_token?.data?.id;
      return id ? id.replace(/^solana_/, "") : null;
    },

    async fetchBundle(address) {
      if (!isSolanaAddress(address)) throw new CoinGeckoError(400, "invalid address");
      const a = encodeURIComponent(address);
      const fetchedAt = now().toISOString();
      const [token, info] = await Promise.all([
        get(`/networks/solana/tokens/${a}?include=top_pools`),
        get(`/networks/solana/tokens/${a}/info`),
      ]);
      return { fetchedAt, token, info } as RawTokenBundle;
    },
  };
}
