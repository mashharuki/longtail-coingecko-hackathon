import { createHash, randomUUID } from "node:crypto";
import { type Alert, detectAlerts, type Mood, type TokenSnapshot } from "core";
import type { PushStopInput, PushWatchInput } from "./schemas.ts";

type Health = Mood["health"];
type Notice = {
  id: string;
  address: string;
  severity: "warning" | "critical";
  kind: Alert["kind"];
  percent: number;
  at: number;
  title: string;
  body: string;
};

export interface PushWatch {
  id: string;
  revision: string;
  ownerHash: string;
  subscription: PushWatchInput["subscription"];
  baseline: TokenSnapshot;
  lang: PushWatchInput["lang"];
  health: Health;
  peak: Health;
  pending?: Notice;
}

export interface PushStore {
  get(id: string): Promise<PushWatch | null>;
  put(next: PushWatch, expected: string | null): Promise<boolean>;
  remove(id: string, expected: string): Promise<boolean>;
  list(): AsyncIterable<PushWatch>;
}

type GetSnapshot = (address: string) => Promise<TokenSnapshot>;
type Send = (subscription: PushWatch["subscription"], notice: Notice) => Promise<"sent" | "gone">;

const hash = (value: string) => createHash("sha256").update(value).digest("hex");
const rank = { ok: 0, warning: 1, critical: 2 };
const PUSH_LIFETIME_MS = 10 * 60_000;

function healthOf(alerts: Alert[]): Health {
  if (alerts.some((a) => a.severity === "critical")) return "critical";
  return alerts.length ? "warning" : "ok";
}

export function createPushApi(store: PushStore, getSnapshot: GetSnapshot, publicKey: string) {
  return {
    publicKey,
    async watch(input: PushWatchInput) {
      const id = hash(input.subscription.endpoint);
      const ownerHash = hash(input.owner);
      const current = await store.get(id);
      if (current && current.ownerHash !== ownerHash) return false;
      const sameWatch =
        current?.baseline.address === input.baseline.address &&
        current.baseline.fetchedAt === input.baseline.fetchedAt;
      const health = sameWatch
        ? current.health
        : healthOf(detectAlerts(input.baseline, await getSnapshot(input.baseline.address)));
      return store.put(
        {
          id,
          revision: randomUUID(),
          ownerHash,
          subscription: input.subscription,
          baseline: input.baseline,
          lang: input.lang,
          health,
          peak: sameWatch ? current.peak : health,
          pending: sameWatch ? current.pending : undefined,
        },
        current?.revision ?? null,
      );
    },
    async stop(input: PushStopInput) {
      const current = await store.get(hash(input.endpoint));
      if (!current) return true;
      return current.ownerHash === hash(input.owner) && store.remove(current.id, current.revision);
    },
  };
}

export type PushApi = ReturnType<typeof createPushApi>;

function makeNotice(watch: PushWatch, current: TokenSnapshot, alert: Alert, at: number): Notice {
  const ratio = alert.kind === "heavy_selling" ? alert.sellShare : alert.dropRatio;
  const percent = Math.min(100, Math.round(ratio * 100));
  const symbol = current.symbol.slice(0, 32);
  const ja = watch.lang === "ja";
  const reason = {
    price_drop: ja
      ? `登録時より価格が${percent}%下がりました`
      : `Price is down ${percent}% since registration`,
    liquidity_drain: ja
      ? `登録時より流動性が${percent}%減りました`
      : `Liquidity is down ${percent}% since registration`,
    heavy_selling: ja
      ? `直近1時間の約定の${percent}%が売りです`
      : `Sells make up ${percent}% of the past hour’s trades`,
  };
  return {
    id: randomUUID().replaceAll("-", ""),
    address: current.address,
    severity: alert.severity,
    kind: alert.kind,
    percent,
    at,
    title: ja
      ? `${symbol}から${alert.severity === "critical" ? "危険" : "注意"}のお知らせ`
      : `${symbol} · ${alert.severity === "critical" ? "Critical" : "Warning"}`,
    body: reason[alert.kind],
  };
}

async function checkWatch(
  store: PushStore,
  send: Send,
  watch: PushWatch,
  current: TokenSnapshot,
  now: number,
) {
  const alerts = detectAlerts(watch.baseline, current);
  const health = healthOf(alerts);
  const peak = health === "ok" || rank[health] > rank[watch.peak] ? health : watch.peak;
  const crossed =
    (watch.health === "ok" && health === "warning") ||
    (watch.health === "warning" && health === "critical");
  const alert =
    crossed && rank[health] > rank[watch.peak] && alerts.find((a) => a.severity === health);
  const pending = alert
    ? makeNotice(watch, current, alert, now)
    : watch.pending &&
        rank[health] >= rank[watch.pending.severity] &&
        now - watch.pending.at < PUSH_LIFETIME_MS
      ? watch.pending
      : undefined;

  if (!pending && health === watch.health && !watch.pending) return;
  const next = { ...watch, revision: randomUUID(), health, peak, pending };
  if (!(await store.put(next, watch.revision)) || !pending) return;

  if ((await send(next.subscription, pending)) === "gone") {
    await store.remove(next.id, next.revision);
  } else {
    await store.put({ ...next, revision: randomUUID(), pending: undefined }, next.revision);
  }
}

/** 同じ銘柄を見ている端末間で、1回の監視につき市場データを共有する。 */
export async function checkPushWatches(
  store: PushStore,
  getSnapshot: GetSnapshot,
  send: Send,
  now = Date.now(),
) {
  const snapshots = new Map<string, Promise<TokenSnapshot>>();
  const checks = new Set<Promise<void>>();
  for await (const watch of store.list()) {
    const address = watch.baseline.address;
    const current = snapshots.get(address) ?? getSnapshot(address);
    snapshots.set(address, current);
    const check = current
      .then((snapshot) => checkWatch(store, send, watch, snapshot, now))
      .catch(() => console.warn("Push watch check failed"));
    checks.add(check);
    void check.then(() => checks.delete(check));
    if (checks.size >= 8) await Promise.race(checks);
  }
  await Promise.all(checks);
}
