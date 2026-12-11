// 画面の骨組み（HTML・JS・CSS・アイコン）だけをキャッシュして、オフラインでも開けるようにする。
// 別オリジンへの通信（CoinGecko 由来の API、売却の order / execute）は、ここでは一切触らない。
// 価格や取引の結果が古いまま見えたり、署名前の取引が再利用されたりしないように。

const CACHE = "oshi-scout-v1";
const SHELL = [
  "/",
  "/manifest.webmanifest",
  "/favicon.svg",
  "/icons/icon-192.png",
  "/icons/icon-512.png",
];

self.addEventListener("install", (event) => {
  event.waitUntil(
    (async () => {
      const cache = await caches.open(CACHE);
      // ビルドごとに変わるファイル名は、HTML から拾う
      const html = await (await fetch("/", { cache: "reload" })).text();
      const assets = [...html.matchAll(/(?:src|href)="(\/assets\/[^"]+)"/g)].map((m) => m[1]);
      await cache.addAll([...SHELL, ...assets]);
      await self.skipWaiting();
    })(),
  );
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    (async () => {
      for (const key of await caches.keys()) {
        if (key.startsWith("oshi-scout-") && key !== CACHE) await caches.delete(key);
      }
      await self.clients.claim();
    })(),
  );
});

self.addEventListener("fetch", (event) => {
  const { request } = event;
  const url = new URL(request.url);
  if (request.method !== "GET" || url.origin !== self.location.origin) return;

  // 画面そのもの：まずネットワーク（更新を取り込む）。オフラインなら保存した画面
  if (request.mode === "navigate") {
    event.respondWith(
      (async () => {
        try {
          const fresh = await fetch(request);
          if (fresh.ok) (await caches.open(CACHE)).put("/", fresh.clone());
          return fresh;
        } catch {
          return (await caches.match("/")) ?? Response.error();
        }
      })(),
    );
    return;
  }

  // 静的ファイル：保存したものをすぐ返し、裏で最新に差し替える
  event.respondWith(
    (async () => {
      const cache = await caches.open(CACHE);
      const cached = await cache.match(request);
      const refresh = fetch(request)
        .then((res) => {
          if (res.ok && res.type === "basic") cache.put(request, res.clone());
          return res;
        })
        .catch(() => undefined);
      return cached ?? (await refresh) ?? Response.error();
    })(),
  );
});

function noticeTarget(notice) {
  if (
    !notice ||
    !/^[1-9A-HJ-NP-Za-km-z]{32,44}$/.test(notice.address) ||
    !["price_drop", "liquidity_drain", "heavy_selling"].includes(notice.kind) ||
    !["warning", "critical"].includes(notice.severity) ||
    !Number.isInteger(notice.percent) ||
    notice.percent < 0 ||
    notice.percent > 100 ||
    !Number.isSafeInteger(notice.at) ||
    notice.at <= 0
  )
    return null;
  const url = new URL("/", self.location.origin);
  url.search = new URLSearchParams({
    push: "1",
    oshi: notice.address,
    kind: notice.kind,
    severity: notice.severity,
    percent: String(notice.percent),
    at: String(notice.at),
  }).toString();
  return url.href;
}

self.addEventListener("push", (event) => {
  let notice;
  try {
    notice = event.data?.json();
  } catch {
    return;
  }
  if (!noticeTarget(notice) || typeof notice.title !== "string" || typeof notice.body !== "string")
    return;

  event.waitUntil(
    self.registration.showNotification(notice.title.slice(0, 100), {
      body: notice.body.slice(0, 200),
      icon: "/icons/icon-192.png",
      renotify: false,
      tag: /^[A-Za-z0-9_-]{1,32}$/.test(notice.id) ? notice.id : undefined,
      data: notice,
    }),
  );
});

self.addEventListener("notificationclick", (event) => {
  event.notification.close();
  const url = noticeTarget(event.notification.data);
  if (!url) return;
  event.waitUntil(
    (async () => {
      const windows = await self.clients.matchAll({ type: "window", includeUncontrolled: true });
      const existing = windows.find((window) => window.url === url);
      if (existing) await existing.focus();
      else await self.clients.openWindow(url);
    })(),
  );
});
