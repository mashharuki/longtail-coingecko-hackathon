// いま不調（警告・critical）になっている Solana のトークンを探す。撤退パネルを実際のデータで試したいときに使う。
//   node --env-file=.env scripts/scan-unwell.mts
// trending / 新しいプール / 出来高の多いプールの一覧から候補を拾い、上位は、アプリと同じ判定（packages/core）で確かめる。
// 判定は、その時点のデータだけで決まる（流動性の急減は、登録時との比較なので、ここでは見られない）。
import {
  ALERT_THRESHOLDS,
  computeMood,
  computePersonality,
  type RawTokenBundle,
  toSnapshot,
} from "../packages/core/src/index.ts";

const KEY = process.env.COINGECKO_API_KEY;
if (!KEY) {
  console.error("COINGECKO_API_KEY が .env にありません");
  process.exit(1);
}
const BASE = "https://pro-api.coingecko.com/api/v3/onchain";
const IGNORE = new Set([
  "So11111111111111111111111111111111111111112", // wSOL
  "EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v", // USDC
  "Es9vMFrzaCERmJfrF4H2FYD4KCoNkY11McCe8BenwNYB", // USDT
]);

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

async function get(path: string): Promise<unknown> {
  for (let attempt = 1; attempt <= 4; attempt++) {
    const res = await fetch(`${BASE}${path}`, { headers: { "x-cg-pro-api-key": KEY as string } });
    if (res.status === 429) {
      await sleep(2000 * attempt);
      continue;
    }
    if (!res.ok) throw new Error(`${res.status} ${path}`);
    await sleep(250);
    return res.json();
  }
  throw new Error(`rate limited: ${path}`);
}

interface PoolRow {
  token: string;
  name: string;
  liquidity: number;
  volume24h: number;
  h1: number | null;
  h24: number | null;
  buys: number;
  sells: number;
  ageDays: number | null;
}

const num = (v: unknown): number | null =>
  v == null || Number.isNaN(Number(v)) ? null : Number(v);

interface PoolJson {
  attributes: {
    name: string;
    pool_created_at?: string | null;
    reserve_in_usd?: string | null;
    price_change_percentage?: { h1?: string | null; h24?: string | null } | null;
    transactions?: { h1?: { buys: number; sells: number } | null } | null;
    volume_usd?: { h24?: string | null } | null;
  };
  relationships: { base_token: { data: { id: string } } };
}

function toRow(p: PoolJson): PoolRow | null {
  const a = p.attributes;
  const token = p.relationships.base_token.data.id.replace(/^solana_/, "");
  if (IGNORE.has(token)) return null;
  const created = a.pool_created_at ? Date.parse(a.pool_created_at) : Number.NaN;
  return {
    token,
    name: a.name,
    liquidity: num(a.reserve_in_usd) ?? 0,
    volume24h: num(a.volume_usd?.h24) ?? 0,
    h1: num(a.price_change_percentage?.h1),
    h24: num(a.price_change_percentage?.h24),
    buys: a.transactions?.h1?.buys ?? 0,
    sells: a.transactions?.h1?.sells ?? 0,
    ageDays: Number.isNaN(created) ? null : (Date.now() - created) / 86_400_000,
  };
}

const sellShare = (r: PoolRow) => (r.buys + r.sells > 0 ? r.sells / (r.buys + r.sells) : 0);

/** core の判定と同じ。さらに「あと少しで警告」の候補（watch）も拾う。 */
function classify(r: PoolRow): "critical" | "warning" | "watch" | null {
  const T = ALERT_THRESHOLDS;
  const trades = r.buys + r.sells;
  if (trades < T.minTrades || r.h1 === null || r.h1 >= 0) return null;
  const share = sellShare(r);
  if (share >= T.sellShareCritical && r.h1 <= T.dropCritical1hPct) return "critical";
  if (share >= T.sellShareWarn) return "warning";
  if (share >= 0.55 || r.h1 <= -5) return "watch";
  return null;
}

const sources = [
  ["trending", "/networks/solana/trending_pools?page="],
  ["new", "/networks/solana/new_pools?page="],
  ["top", "/networks/solana/pools?sort=h24_volume_usd_desc&page="],
] as const;

const rows = new Map<string, PoolRow>();
for (const [label, path] of sources) {
  for (let page = 1; page <= 3; page++) {
    try {
      const json = (await get(`${path}${page}`)) as { data?: PoolJson[] };
      for (const p of json.data ?? []) {
        const row = toRow(p);
        const prev = row && rows.get(row.token);
        if (row && (!prev || row.liquidity > prev.liquidity)) rows.set(row.token, row);
      }
    } catch (e) {
      console.error(`${label} p${page}: ${(e as Error).message}`);
    }
  }
}
console.log(`候補のトークン: ${rows.size} 件を調べました\n`);

const order = { critical: 0, warning: 1, watch: 2 } as const;
const hits = [...rows.values()]
  .map((r) => ({ r, level: classify(r) }))
  .filter((x): x is { r: PoolRow; level: "critical" | "warning" | "watch" } => x.level !== null)
  .sort((a, b) => order[a.level] - order[b.level] || sellShare(b.r) - sellShare(a.r));

const money = (n: number) => `$${Math.round(n).toLocaleString("en-US")}`;
const pct = (n: number | null) => (n === null ? "-" : `${n > 0 ? "+" : ""}${n}%`);
console.log(
  "レベル     銘柄                          1h       24h       売り比率  約定(1h)  流動性        アドレス",
);
for (const { r, level } of hits.slice(0, 25)) {
  console.log(
    `${level.padEnd(9)}  ${r.name.slice(0, 28).padEnd(28)}  ${pct(r.h1).padStart(8)} ${pct(r.h24).padStart(9)}  ${`${Math.round(sellShare(r) * 100)}%`.padStart(7)}  ${String(r.buys + r.sells).padStart(7)}  ${money(r.liquidity).padStart(11)}  ${r.token}`,
  );
}

// 上位は、アプリと同じ関数で、機嫌を確かめる（流動性の最大のプールの値で決まるので、一覧とずれることがある）
console.log("\nアプリの判定（packages/core）で確認:");
let confirmed = 0;
for (const { r } of hits.slice(0, 12)) {
  try {
    const token = await get(`/networks/solana/tokens/${r.token}?include=top_pools`);
    const info = await get(`/networks/solana/tokens/${r.token}/info`);
    const snapshot = toSnapshot({
      fetchedAt: new Date().toISOString(),
      token,
      info,
    } as RawTokenBundle);
    const mood = computeMood(computePersonality(snapshot), null, snapshot);
    confirmed++;
    console.log(
      `${mood.health.padEnd(9)} ${snapshot.symbol.padEnd(12)} 表情:${mood.expression.padEnd(8)} 撤退提案:${mood.suggestRetreat ? "あり" : "なし"}  ${r.token}`,
    );
  } catch (e) {
    console.log(`確認できませんでした ${r.token}: ${(e as Error).message}`);
  }
}
if (confirmed === 0) console.log("（確認できたものがありませんでした）");
