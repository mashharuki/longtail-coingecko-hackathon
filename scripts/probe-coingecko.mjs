// 実データの fixture を保存する。手元のターミナルで実行する:
//   node --env-file=.env scripts/probe-coingecko.mjs [address ...]
// アドレスを渡さなければ Solana の trending / new pools から base token を足して計10個にする。
// --query=TSLAx のように渡すと、プール検索でヒットした base token も加える。
import { mkdir, writeFile } from "node:fs/promises";

const BASE = "https://pro-api.coingecko.com/api/v3/onchain";
const KEY = process.env.COINGECKO_API_KEY;
if (!KEY) {
  console.error("COINGECKO_API_KEY が .env にありません");
  process.exit(1);
}
const OUT = new URL("../packages/core/test/fixtures/real/", import.meta.url);
const LIMIT = 10;

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
async function get(path) {
  const res = await fetch(`${BASE}${path}`, { headers: { "x-cg-pro-api-key": KEY } });
  if (!res.ok) throw new Error(`${res.status} ${path}: ${(await res.text()).slice(0, 200)}`);
  await sleep(300);
  return res.json();
}
const baseTokenAddresses = (pools) =>
  pools.data.map((p) => p.relationships.base_token.data.id.replace(/^solana_/, ""));

const args = process.argv.slice(2);
const queries = args.filter((a) => a.startsWith("--query=")).map((a) => a.slice(8));
const addresses = new Set(args.filter((a) => !a.startsWith("--")));

for (const q of queries) {
  const found = await get(`/search/pools?network=solana&query=${encodeURIComponent(q)}`);
  for (const a of baseTokenAddresses(found).slice(0, 1)) addresses.add(a);
}
if (!args.some((a) => !a.startsWith("--"))) {
  for (const path of ["/networks/solana/trending_pools", "/networks/solana/new_pools"]) {
    for (const a of baseTokenAddresses(await get(path))) {
      if (addresses.size < LIMIT) addresses.add(a);
    }
  }
}

await mkdir(OUT, { recursive: true });
const fetchedAt = new Date().toISOString();
for (const address of addresses) {
  const token = await get(`/networks/solana/tokens/${address}?include=top_pools`);
  const info = await get(`/networks/solana/tokens/${address}/info`);
  await writeFile(
    new URL(`${address}.json`, OUT),
    JSON.stringify({ fetchedAt, token, info }, null, 2),
  );
  const h = info.data.attributes.holders;
  console.log(
    token.data.attributes.symbol.padEnd(12),
    address,
    "holders.top_10 =",
    h?.distribution_percentage?.top_10 ?? "なし",
  );
}
console.log(`${addresses.size} 件を packages/core/test/fixtures/real/ に保存しました`);
