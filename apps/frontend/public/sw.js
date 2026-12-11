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
