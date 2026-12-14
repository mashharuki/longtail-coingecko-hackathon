import type { TokenSnapshot } from "core";
import { useEffect, useState } from "react";
import type { Lang } from "../i18n/i18n.ts";
import { deletePushWatch, pushPublicKey, putPushWatch } from "../lib/api.ts";

const OWNER_KEY = "oshi-scout:push-owner";
const TARGET_KEY = "oshi-scout:push-target";
const WATCH_KEY = "oshi-scout:push-endpoint";

function owner() {
  const existing = localStorage.getItem(OWNER_KEY);
  if (existing) return existing;
  const id = crypto.randomUUID();
  localStorage.setItem(OWNER_KEY, id);
  return id;
}

async function saveWatch(subscription: PushSubscription, baseline: TokenSnapshot, lang: Lang) {
  const { keys } = subscription.toJSON();
  if (!keys?.p256dh || !keys.auth) return false;
  return putPushWatch({
    owner: owner(),
    baseline,
    lang,
    subscription: {
      endpoint: subscription.endpoint,
      keys: { p256dh: keys.p256dh, auth: keys.auth },
    },
  });
}

type Ready = { registration: ServiceWorkerRegistration; publicKey: string };

/** OS の購読とサーバー側の見守りを、操作が成功した時点で揃える。 */
export function usePushWatch(lang: Lang, legacyAddress?: string) {
  const [endpoint, setEndpoint] = useState(() => localStorage.getItem(WATCH_KEY));
  const [target, setTarget] = useState(() => localStorage.getItem(TARGET_KEY) ?? legacyAddress);
  const [ready, setReady] = useState<Ready | null>(null);
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState(false);
  const [denied, setDenied] = useState(false);
  const supported = typeof PushManager !== "undefined" && "serviceWorker" in navigator;

  useEffect(() => {
    if (!supported) return;
    let active = true;
    void pushPublicKey()
      .then(async (publicKey) => {
        if (!publicKey) return;
        const registration = await navigator.serviceWorker.ready;
        if (active) {
          setReady({ registration, publicKey });
          setDenied(Notification.permission === "denied");
        }
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, [supported]);

  async function change(operation: () => Promise<boolean>) {
    setBusy(true);
    setFailed(false);
    try {
      const ok = await operation();
      if (!ok) setFailed(true);
      return ok;
    } catch {
      if (supported && Notification.permission === "denied") setDenied(true);
      else setFailed(true);
      return false;
    } finally {
      setBusy(false);
    }
  }

  function enable(baseline: TokenSnapshot) {
    if (!ready) return;
    void change(async () => {
      // subscribe 自体をクリックから直接呼ぶ。iOS でも許可をその場で求められる。
      const subscription = await ready.registration.pushManager.subscribe({
        userVisibleOnly: true,
        applicationServerKey: ready.publicKey,
      });
      if (!(await saveWatch(subscription, baseline, lang))) return false;
      localStorage.setItem(WATCH_KEY, subscription.endpoint);
      localStorage.setItem(TARGET_KEY, baseline.address);
      setTarget(baseline.address);
      setEndpoint(subscription.endpoint);
      return true;
    });
  }

  async function disable() {
    if (!endpoint) return true;
    return change(async () => {
      if (!(await deletePushWatch(owner(), endpoint))) return false;
      localStorage.removeItem(WATCH_KEY);
      localStorage.removeItem(TARGET_KEY);
      setTarget(undefined);
      setEndpoint(null);
      // サーバー側で停止済み。端末側の購読の後片付けは通知停止の成否と独立。
      if (ready) {
        const subscription = await ready.registration.pushManager
          .getSubscription()
          .catch(() => null);
        if (subscription?.endpoint === endpoint)
          await subscription.unsubscribe().catch(() => false);
      }
      return true;
    });
  }

  return {
    target: endpoint ? target : undefined,
    available: ready !== null,
    supported,
    busy,
    failed,
    denied,
    enable,
    disable,
  };
}
