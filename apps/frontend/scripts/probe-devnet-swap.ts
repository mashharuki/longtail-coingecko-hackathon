// devnet のテストスワップが、いま実際の devnet で通るかを確かめる（署名も送信もしない、状態は変わらない）。
//   pnpm --filter frontend probe:devnet [--owner <devnet のアドレス>]
// アプリと同じ buildDevnetSwap で取引を組み立て、devnet でシミュレーションする。
// --owner を省くと、最近 Orca のプールを使ったアドレスのうち、残高のあるものを借りる（読み取りだけ）。
import { buildDevnetSwap } from "../src/lib/orcaSwap.ts";

const RPC = process.env.SOLANA_DEVNET_RPC ?? "https://api.devnet.solana.com";
const POOL_FOR_DISCOVERY = "3KBZiL2g8C7tiJ32hTv5v3KM7aK9htpqTw4cTXz1HvPt";

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

/** 公開 RPC は回数に制限がある（429）。待って、やり直す。 */
async function retry<T>(fn: () => Promise<T>): Promise<T> {
  for (let i = 1; i <= 6; i++) {
    try {
      return await fn();
    } catch (e) {
      if (!/429|too many/i.test(String((e as Error)?.message)) || i === 6) throw e;
      await sleep(2500 * i);
    }
  }
  throw new Error("unreachable");
}

async function rpc<T>(method: string, params: unknown[]): Promise<T> {
  return retry(async () => {
    const res = await fetch(RPC, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ jsonrpc: "2.0", id: 1, method, params }),
    });
    if (!res.ok) throw new Error(`RPC ${res.status}`);
    const body = (await res.json()) as { result?: T; error?: { message: string } };
    if (body.error) throw new Error(body.error.message);
    return body.result as T;
  });
}

async function findFundedOwner(): Promise<string> {
  const sigs = await rpc<{ signature: string }[]>("getSignaturesForAddress", [
    POOL_FOR_DISCOVERY,
    { limit: 12 },
  ]);
  let best = { owner: "", lamports: 0 };
  for (const { signature } of sigs.slice(0, 6)) {
    await sleep(900);
    const tx = await rpc<{ transaction: { message: { accountKeys: string[] } } } | null>(
      "getTransaction",
      [signature, { maxSupportedTransactionVersion: 0, encoding: "json" }],
    );
    const owner = tx?.transaction.message.accountKeys[0];
    if (!owner) continue;
    await sleep(700);
    const { value } = await rpc<{ value: number }>("getBalance", [owner]);
    if (value > best.lamports) best = { owner, lamports: value };
  }
  if (best.lamports < 100_000_000)
    throw new Error("残高のあるアドレスが見つかりません。--owner で指定してください");
  return best.owner;
}

const flag = process.argv.indexOf("--owner");
const owner = (flag >= 0 ? process.argv[flag + 1] : undefined) ?? (await findFundedOwner());
console.log("owner:", owner);

const { transaction, summary } = await retry(() => buildDevnetSwap({ owner, rpcUrl: RPC }));
console.log("pool:", summary.pool);
console.log(
  `quote: ${Number(summary.inLamports) / 1e9} SOL -> ${Number(summary.outRaw) / 1e6} devUSDC (min ${Number(summary.minOutRaw) / 1e6})`,
);
console.log("transaction bytes:", transaction.length);

const sim = await rpc<{ value: { err: unknown; unitsConsumed?: number; logs?: string[] } }>(
  "simulateTransaction",
  [
    Buffer.from(transaction).toString("base64"),
    { encoding: "base64", sigVerify: false, replaceRecentBlockhash: true, commitment: "confirmed" },
  ],
);
const swapped = (sim.value.logs ?? []).some((l) => /Instruction: SwapV2/.test(l));
console.log(
  "simulation error:",
  JSON.stringify(sim.value.err),
  "| compute units:",
  sim.value.unitsConsumed,
);
if (sim.value.err !== null || !swapped) {
  console.error("FAIL: シミュレーションが通りませんでした");
  console.error((sim.value.logs ?? []).slice(-8).join("\n"));
  process.exit(1);
}
console.log("OK: Orca の SwapV2 が devnet で成功しました（送信はしていません）");
