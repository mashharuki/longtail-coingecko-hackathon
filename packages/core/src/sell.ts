import type { TokenSnapshot } from "./snapshot.ts";

/**
 * 約 usd ドル分のトークン数量（最小単位の整数）。価格か小数桁が分からなければ null。
 * 小数はいったん 6 桁までの整数にして BigInt で桁を戻す（number の丸め誤差で桁があふれないように）。
 */
export function sellAmountRaw(snapshot: TokenSnapshot, usd: number): bigint | null {
  const { priceUsd, decimals } = snapshot;
  if (priceUsd === null || priceUsd <= 0 || decimals === null || !(usd > 0)) return null;
  const scale = Math.min(decimals, 6);
  const units = Math.floor((usd / priceUsd) * 10 ** scale);
  if (!Number.isSafeInteger(units) || units <= 0) return null;
  return BigInt(units) * 10n ** BigInt(decimals - scale);
}
