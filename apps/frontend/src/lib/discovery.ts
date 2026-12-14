import type { TokenSnapshot } from "core";
import { demoReports } from "./demo.ts";

// 同名の別銘柄を誤って表示しないよう、候補はシンボル検索せずミントで指定する。
export const picks = [
  ["PINO", "6d9fD5SxvN4DAG4SHQD8pebm8TM6XeSbYezPDjdapump"],
  ["Bonk", "DezXAZ8z7PnrnRJjz3wXBoRgixCa6xjnB7YaB1pPB263"],
  ["TSLAx", "XsDoVfqeBukxuZHWhdvWHBhgEHjGNst4MLodqsJHzoB"],
  ["USDC", "EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v"],
  ["CLAUDIA", "2j5SaS7xy776qCBpyPQbZjyQSAtKiFgrwjfErthnW2ZM"],
  ["Punch", "NV2RYH954cTJ3ckFUpvfqaQXU4ARqqDH3562nFSpump"],
  ["SOL", "So11111111111111111111111111111111111111112"],
  ["SI", "DEW9dSN6QpWyNthphCpMmAbZP1Q4cEKR9xQXAri98WDP"],
] as const;

// 架空の銘柄に既存のリプレイの3段階を適用。ウォレットや保存処理に渡さない。
function example(symbol: string, category: TokenSnapshot["category"], index: 0 | 1 | 2) {
  const base: TokenSnapshot = {
    symbol,
    name: symbol,
    category,
    address: `practice:${symbol}`,
    decimals: null,
    imageUrl: null,
    coingeckoCoinId: null,
    fetchedAt: "2026-01-01T00:00:00Z",
    priceUsd: 1,
    liquidityUsd: 1000000,
    volume24hUsd: 10000000,
    top10HolderPct: null,
    holderCount: null,
    priceChange: { h1: 0, h6: 0, h24: 0 },
    trades1h: null,
    poolCreatedAt: null,
  };
  return demoReports(base, "decline")[index];
}
export const practice = [
  example("MOMO", "meme", 0),
  example("SORA", "defi", 1),
  example("LUNA", "tokenized_stock", 2),
] as const;
