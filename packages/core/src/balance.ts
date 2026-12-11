import { z } from "zod";

/**
 * Solana の JSON-RPC の応答から、残高を取り出す純粋関数。
 * バックエンド（mainnet の中継）とフロント（devnet の直接呼び出し）で同じ読み方を使う。
 * 応答の形が違えば、黙って 0 にせず例外にする（残高の誤表示は、売れると誤解させるため）。
 */

const getBalanceSchema = z.object({ result: z.object({ value: z.number().int().nonnegative() }) });

const tokenAccountsSchema = z.object({
  result: z.object({
    value: z.array(
      z.object({
        account: z.object({
          data: z.object({
            parsed: z.object({
              info: z.object({
                tokenAmount: z.object({ amount: z.string().regex(/^\d+$/), decimals: z.number() }),
              }),
            }),
          }),
        }),
      }),
    ),
  }),
});

/** `getBalance` の応答 → lamports */
export function parseLamports(json: unknown): bigint {
  return BigInt(getBalanceSchema.parse(json).result.value);
}

/** `getTokenAccountsByOwner`（mint 指定、jsonParsed）の応答 → 口座の合計。口座が無ければ 0。 */
export function sumTokenAccounts(json: unknown): { amount: bigint; decimals: number | null } {
  const accounts = tokenAccountsSchema.parse(json).result.value;
  let amount = 0n;
  let decimals: number | null = null;
  for (const a of accounts) {
    const t = a.account.data.parsed.info.tokenAmount;
    amount += BigInt(t.amount);
    decimals = t.decimals;
  }
  return { amount, decimals };
}

/** 最小単位の整数 → 表示用の数（小数桁を戻す）。number なので表示専用で、計算には使わない。 */
export function toUiAmount(raw: bigint, decimals: number): number {
  return Number(raw) / 10 ** decimals;
}
