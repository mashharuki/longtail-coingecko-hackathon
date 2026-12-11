import type { TokenSnapshot } from "core";
import { describe, expect, it, vi } from "vitest";
import { checkPushWatches, createPushApi, type PushStore, type PushWatch } from "../src/push.ts";
import { pushWatchSchema } from "../src/schemas.ts";

const baseline: TokenSnapshot = {
  address: "XsDoVfqeBukxuZHWhdvWHBhgEHjGNst4MLodqsJHzoB",
  name: "Test",
  symbol: "TEST",
  decimals: 6,
  imageUrl: null,
  coingeckoCoinId: null,
  category: "other",
  fetchedAt: "2026-12-11T00:00:00.000Z",
  priceUsd: 100,
  liquidityUsd: 100_000,
  volume24hUsd: null,
  top10HolderPct: null,
  holderCount: null,
  priceChange: { h1: null, h6: null, h24: null },
  trades1h: null,
  poolCreatedAt: null,
};
const subscription = {
  endpoint: "https://fcm.googleapis.com/fcm/send/unit-test",
  keys: { p256dh: "A".repeat(87), auth: "A".repeat(22) },
};
const owner = "ea5468f1-07dd-49d6-8ad3-e38c63ab488f";

function fixture(priceUsd = 100) {
  let watch: PushWatch | null = null;
  const store: PushStore = {
    async get(id) {
      return watch?.id === id ? watch : null;
    },
    async put(next, expected) {
      if ((watch?.revision ?? null) !== expected) return false;
      watch = next;
      return true;
    },
    async remove(id, expected) {
      if (watch?.id !== id || watch.revision !== expected) return false;
      watch = null;
      return true;
    },
    async *list() {
      if (watch) yield watch;
    },
  };
  const snapshot = async () => ({ ...baseline, priceUsd });
  const api = createPushApi(store, snapshot, "public-key");
  const send = vi.fn<Parameters<typeof checkPushWatches>[2]>(async () => "sent");
  const enable = () => api.watch({ owner, subscription, baseline, lang: "ja" });
  const tick = (price: number) => {
    priceUsd = price;
    return checkPushWatches(store, snapshot, send);
  };
  return { api, send, enable, tick };
}

describe("background push watches", () => {
  it("sends only ok → warning and warning → critical, once per episode", async () => {
    const { enable, send, tick } = fixture();
    expect(await enable()).toBe(true);
    for (const price of [89, 89, 77, 77, 89, 77, 100, 88]) await tick(price);
    expect(
      send.mock.calls.map(([, notice]) => [notice.severity, notice.kind, notice.percent]),
    ).toEqual([
      ["warning", "price_drop", 11],
      ["critical", "price_drop", 23],
      ["warning", "price_drop", 12],
    ]);
    expect(send.mock.calls[0]?.[1]).toMatchObject({
      address: baseline.address,
      body: "登録時より価格が11%下がりました",
    });
  });

  it("does not send for pre-existing illness or a direct ok → critical change", async () => {
    const { enable, send, tick } = fixture(85);
    await enable();
    for (const price of [85, 100, 75, 85, 75]) await tick(price);
    expect(send).not.toHaveBeenCalled();
  });

  it("retries a temporary failure using the same notification id and removes an expired endpoint", async () => {
    const { enable, send, tick } = fixture();
    await enable();
    const log = vi.spyOn(console, "warn").mockImplementation(() => {});
    try {
      send.mockRejectedValueOnce(new Error("temporary"));
      await tick(87);
      await tick(87);
      expect(send.mock.calls[0]?.[1].id).toBe(send.mock.calls[1]?.[1].id);
      send.mockResolvedValueOnce("gone");
      await tick(76);
      await tick(100);
      await tick(86);
      expect(send).toHaveBeenCalledTimes(3);
    } finally {
      log.mockRestore();
    }
  });

  it("requires the original owner to change or stop an existing subscription", async () => {
    const { api, enable, send, tick } = fixture();
    await enable();
    const attacker = "ea5468f1-07dd-49d6-8ad3-e38c63ab488e";
    expect(await api.stop({ owner: attacker, endpoint: subscription.endpoint })).toBe(false);
    expect(await api.watch({ owner: attacker, subscription, baseline, lang: "ja" })).toBe(false);
    expect(await api.stop({ owner, endpoint: subscription.endpoint })).toBe(true);
    await tick(88);
    expect(send).not.toHaveBeenCalled();
  });

  it("rejects arbitrary HTTPS hosts, including look-alikes", () => {
    for (const endpoint of [
      "https://127.0.0.1/",
      "https://fcm.googleapis.com.example.test/",
      "https://web.push.apple.com:444/",
    ]) {
      expect(
        pushWatchSchema.safeParse({
          owner,
          baseline,
          lang: "ja",
          subscription: { ...subscription, endpoint },
        }).success,
      ).toBe(false);
    }
  });
});
