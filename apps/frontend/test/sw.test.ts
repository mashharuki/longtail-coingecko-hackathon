import { readFileSync } from "node:fs";
import { beforeEach, describe, expect, it } from "vitest";

const ORIGIN = "https://app.test";
const code = readFileSync(new URL("../public/sw.js", import.meta.url), "utf8");

type Listener = (event: unknown) => void;
type Req = { method: string; url: string; mode?: string };

const absolute = (x: string | Req) => new URL(typeof x === "string" ? x : x.url, ORIGIN).href;

/** Service Worker の外側（caches・fetch・self）を、メモリ上で再現する */
function harness() {
  const stores = new Map<string, Map<string, Response>>();
  const listeners = new Map<string, Listener>();
  const network = new Map<string, Response>();
  const state = { offline: false, fetched: [] as string[] };

  const fakeFetch = async (x: string | Req) => {
    const url = absolute(x);
    state.fetched.push(url);
    if (state.offline) throw new TypeError("Failed to fetch");
    const hit = network.get(url);
    return hit ? hit.clone() : new Response("not found", { status: 404 });
  };

  const openCache = async (name: string) => {
    const store = stores.get(name) ?? new Map<string, Response>();
    stores.set(name, store);
    return {
      match: async (x: string | Req) => store.get(absolute(x))?.clone(),
      put: async (x: string | Req, res: Response) => void store.set(absolute(x), res),
      addAll: async (urls: string[]) => {
        for (const u of urls) {
          const res = await fakeFetch(u);
          if (!res.ok) throw new TypeError(`bad response for ${u}`);
          store.set(absolute(u), res);
        }
      },
      keys: async () => [...store.keys()],
    };
  };

  const fakeCaches = {
    open: openCache,
    keys: async () => [...stores.keys()],
    delete: async (name: string) => stores.delete(name),
    match: async (x: string | Req) => {
      for (const store of stores.values()) {
        const hit = store.get(absolute(x));
        if (hit) return hit.clone();
      }
      return undefined;
    },
  };

  const calls = { skipWaiting: 0, claim: 0 };
  const notifications: [string, NotificationOptions][] = [];
  const opened: string[] = [];
  const self = {
    location: { origin: ORIGIN },
    addEventListener: (type: string, fn: Listener) => void listeners.set(type, fn),
    skipWaiting: async () => void calls.skipWaiting++,
    registration: {
      showNotification: async (title: string, options: NotificationOptions) =>
        void notifications.push([title, options]),
    },
    clients: {
      claim: async () => void calls.claim++,
      matchAll: async () => [],
      openWindow: async (url: string) => void opened.push(url),
    },
  };
  new Function("self", "caches", "fetch", code)(self, fakeCaches, fakeFetch);

  const waitUntilEvent = async (type: string, event?: object) => {
    let done: Promise<unknown> = Promise.resolve();
    listeners.get(type)?.({
      ...event,
      waitUntil: (p: Promise<unknown>) => {
        done = p;
      },
    });
    await done;
  };
  const request = async (req: Req): Promise<Response | "passed"> => {
    let answer: Promise<Response> | undefined;
    listeners.get("fetch")?.({
      request: req,
      respondWith: (p: Promise<Response>) => {
        answer = p;
      },
    });
    return answer ? await answer : "passed";
  };

  return {
    stores,
    network,
    state,
    calls,
    fakeCaches,
    install: () => waitUntilEvent("install"),
    activate: () => waitUntilEvent("activate"),
    request,
    notifications,
    opened,
    waitUntilEvent,
  };
}

const html = (asset = "/assets/index-abc.js") =>
  new Response(
    `<html><script type="module" src="${asset}"></script><link href="/assets/index-abc.css"></head>`,
    {
      headers: { "content-type": "text/html" },
    },
  );

function serve(h: ReturnType<typeof harness>) {
  const text = (body: string) => new Response(body);
  h.network.set(`${ORIGIN}/`, html());
  for (const p of [
    "/manifest.webmanifest",
    "/favicon.svg",
    "/icons/icon-192.png",
    "/icons/icon-512.png",
    "/assets/index-abc.js",
    "/assets/index-abc.css",
  ]) {
    h.network.set(`${ORIGIN}${p}`, text(`body of ${p}`));
  }
}

describe("service worker", () => {
  let h: ReturnType<typeof harness>;
  beforeEach(() => {
    h = harness();
    serve(h);
  });

  it("インストールで画面の骨組みと、HTML から拾ったビルド後のファイルを保存する", async () => {
    await h.install();
    const cached = [...(h.stores.get("oshi-scout-v1")?.keys() ?? [])].map(
      (u) => new URL(u).pathname,
    );
    expect(cached).toEqual(
      expect.arrayContaining([
        "/",
        "/manifest.webmanifest",
        "/icons/icon-512.png",
        "/assets/index-abc.js",
        "/assets/index-abc.css",
      ]),
    );
    expect(h.calls.skipWaiting).toBe(1);
  });

  it("オフラインでも、保存した画面とファイルが開ける", async () => {
    await h.install();
    h.state.offline = true;

    const page = await h.request({ method: "GET", url: `${ORIGIN}/`, mode: "navigate" });
    expect(page).not.toBe("passed");
    expect(await (page as Response).text()).toContain("/assets/index-abc.js");

    const js = await h.request({ method: "GET", url: `${ORIGIN}/assets/index-abc.js` });
    expect(await (js as Response).text()).toBe("body of /assets/index-abc.js");
  });

  it("画面の読み込みは、オンラインなら最新を取り、保存も更新する", async () => {
    await h.install();
    h.network.set(`${ORIGIN}/`, new Response("<html>v2</html>"));
    const page = (await h.request({
      method: "GET",
      url: `${ORIGIN}/`,
      mode: "navigate",
    })) as Response;
    expect(await page.text()).toBe("<html>v2</html>");
    h.state.offline = true;
    const again = (await h.request({
      method: "GET",
      url: `${ORIGIN}/`,
      mode: "navigate",
    })) as Response;
    expect(await again.text()).toBe("<html>v2</html>");
  });

  it("別オリジン（API）と GET 以外には触らない", async () => {
    await h.install();
    h.state.fetched.length = 0;
    expect(await h.request({ method: "GET", url: "https://api.example.test/scout?q=TSLAx" })).toBe(
      "passed",
    );
    expect(await h.request({ method: "POST", url: `${ORIGIN}/sell/order` })).toBe("passed");
    expect(h.state.fetched).toEqual([]);
  });

  it("保存できていないものがオフラインなら、エラーを返す（古い嘘は返さない）", async () => {
    await h.install();
    h.state.offline = true;
    const res = (await h.request({ method: "GET", url: `${ORIGIN}/assets/other.js` })) as Response;
    expect(res.type).toBe("error");
  });

  it("有効化で、古い版のキャッシュだけを消す", async () => {
    await h.fakeCaches.open("oshi-scout-v0");
    await h.fakeCaches.open("other-app");
    await h.install();
    await h.activate();
    expect([...h.stores.keys()].sort()).toEqual(["oshi-scout-v1", "other-app"]);
    expect(h.calls.claim).toBe(1);
  });
});

it("shows a tagged notification and opens the matching profile with its alert details", async () => {
  const h = harness();
  const notice = {
    id: "event1",
    title: "TEST · Warning",
    body: "Liquidity is down 35%",
    address: "XsDoVfqeBukxuZHWhdvWHBhgEHjGNst4MLodqsJHzoB",
    kind: "liquidity_drain",
    severity: "warning",
    percent: 35,
    at: 1796947200000,
    url: "https://other.test/",
  };
  await h.waitUntilEvent("push", { data: { json: () => notice } });
  expect(h.notifications[0]).toMatchObject([notice.title, { tag: notice.id, data: notice }]);
  await h.waitUntilEvent("notificationclick", { notification: { data: notice, close: () => {} } });
  const target = new URL(h.opened[0] ?? "");
  expect(target.origin).toBe(ORIGIN);
  expect(target.searchParams.get("oshi")).toBe(notice.address);
  expect(target.searchParams.get("percent")).toBe("35");
  await h.waitUntilEvent("notificationclick", {
    notification: { data: { ...notice, address: "https://other.test" }, close: () => {} },
  });
  expect(h.opened).toHaveLength(1);
});
