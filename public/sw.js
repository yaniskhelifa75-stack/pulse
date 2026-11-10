// Pulse's service worker: keeps the app itself on the phone, so it opens instantly and works with no internet.
// - The app's files (/_next/static/..., fonts, icons) never change once published, so they're kept and served from the
//   phone ("cache first"). Older versions' files stay for a while too, so a page opened before an update still works.
// - The page itself is served from the phone straight away, and a fresh copy is fetched in the background for next
//   time. When that fresh copy is a new version, the page is told, and Pulse offers "Updated · Reload".
// - Data (/api/...) always comes fresh from the server when there's internet; with none (or after 8 seconds of
//   waiting), the last copy is used, marked "x-pulse-saved-at" so the page can say how old it is. Athkar, duas and the tasbih are part of the app's files, so they always work.
// Only GET requests to Pulse itself are touched; the login page and signing in always go to the server.
// - Alarms: the server sends a push message at the minute an alarm is due (src/lib/alarms/), and this shows it as a
//   notification, even with Pulse closed. Tapping it opens Pulse (on the Athkar tab for a prayer alert).

const VERSION = "v1";
const STATIC = `pulse-static-${VERSION}`;
const PAGES = `pulse-pages-${VERSION}`;
const DATA = `pulse-data-${VERSION}`;
const KEEP = [STATIC, PAGES, DATA];
const LIMITS = { [STATIC]: 300, [DATA]: 80 };
const DATA_WAIT_MS = 8000;
/** Data that's never kept: signing in, error reports, the article-photo lookups (many and small), and the alarms (the
 *  page keeps its own copy, and an old one must never look like the current settings). */
const NOT_KEPT = /^\/api\/(login|client-error|article-image|alarms|version)/;

self.addEventListener("install", () => self.skipWaiting());

self.addEventListener("activate", (event) => {
  event.waitUntil(
    (async () => {
      for (const name of await caches.keys()) {
        if (name.startsWith("pulse-") && !KEEP.includes(name)) await caches.delete(name);
      }
      await self.clients.claim();
    })(),
  );
});

/** Keeps a cache to its size limit by dropping the oldest entries. */
async function trim(cacheName) {
  const limit = LIMITS[cacheName];
  if (!limit) return;
  const cache = await caches.open(cacheName);
  const keys = await cache.keys();
  for (let i = 0; i < keys.length - limit; i++) await cache.delete(keys[i]);
}

async function cacheFirst(request) {
  const cache = await caches.open(STATIC);
  const hit = await cache.match(request);
  if (hit) return hit;
  const res = await fetch(request);
  if (res.ok) {
    await cache.put(request, res.clone());
    void trim(STATIC);
  }
  return res;
}

/** A short fingerprint of the page, to tell a new version from the one already kept. */
async function fingerprint(res) {
  const text = await res.clone().text();
  let h = 0;
  for (let i = 0; i < text.length; i++) h = (Math.imul(31, h) + text.charCodeAt(i)) | 0;
  return `${text.length}:${h}`;
}

async function freshPage(request, kept) {
  const res = await fetch(request);
  // Signed out (sent to the login page) or an error: don't keep it.
  if (!res.ok || res.redirected || res.type === "opaqueredirect") return res;
  const cache = await caches.open(PAGES);
  if (kept && (await fingerprint(kept)) !== (await fingerprint(res))) {
    const clients = await self.clients.matchAll({ type: "window" });
    for (const client of clients) client.postMessage({ type: "pulse-updated" });
  }
  await cache.put("/", res.clone());
  return res;
}

async function page(event) {
  const cache = await caches.open(PAGES);
  const kept = await cache.match("/");
  // Opened to switch to a newer version ("/?update=...", see components/AppShell.tsx): the server's page first (it
  // also replaces the kept one), the kept page only if there's no internet.
  if (new URL(event.request.url).searchParams.has("update")) {
    try {
      return await freshPage(event.request, null);
    } catch {
      if (kept) return kept;
    }
  }
  if (kept) {
    // Show the kept page now; fetch the new one for next time.
    event.waitUntil(freshPage(event.request, kept.clone()).catch(() => {}));
    return kept;
  }
  try {
    return await freshPage(event.request, null);
  } catch {
    return new Response("<h1>Pulse needs the internet the first time it opens.</h1>", { status: 503, headers: { "content-type": "text/html" } });
  }
}

/** The copy to keep: the same answer, marked with when it was kept, so the page can say how old it is when it's used. */
async function keepable(res) {
  const headers = new Headers(res.headers);
  headers.set("x-pulse-saved-at", String(Date.now()));
  return new Response(await res.clone().blob(), { status: res.status, statusText: res.statusText, headers });
}

async function data(event) {
  const request = event.request;
  const cache = await caches.open(DATA);
  // The fresh answer is kept whenever it arrives, even after the kept copy was already shown.
  const network = fetch(request).then(async (res) => {
    if (res.ok) {
      await cache.put(request, await keepable(res));
      void trim(DATA);
    }
    return res;
  });
  const hit = await cache.match(request);
  if (!hit) return network; // nothing kept yet: wait for the server as usual
  event.waitUntil(network.catch(() => {}));
  // The Refresh button asked for a brand-new copy: wait for it (the last copy only if there's no internet), so a
  // slow answer isn't swapped for the old one and shown as "offline".
  const asked = new URL(request.url).searchParams.get("refresh") === "1";
  try {
    if (asked) return await network;
    return await Promise.race([network, new Promise((_, reject) => setTimeout(() => reject(new Error("slow")), DATA_WAIT_MS))]);
  } catch {
    return hit; // no internet, or the server is too slow: the last copy
  }
}

self.addEventListener("fetch", (event) => {
  const request = event.request;
  if (request.method !== "GET") return;
  const url = new URL(request.url);
  if (url.origin !== self.location.origin) return;

  if (url.pathname.startsWith("/_next/static/") || url.pathname.startsWith("/icons/") || url.pathname === "/icon.svg") {
    event.respondWith(cacheFirst(request));
  } else if (request.mode === "navigate" && url.pathname === "/") {
    event.respondWith(page(event));
  } else if (url.pathname.startsWith("/api/") && !NOT_KEPT.test(url.pathname)) {
    event.respondWith(data(event));
  }
});

// ---------- alarms ----------

/** Only Pulse's own pages, so a notification can't send you anywhere else. */
function ownUrl(value) {
  try {
    const url = new URL(typeof value === "string" ? value : "/", self.location.origin);
    return url.origin === self.location.origin ? url.href : self.location.origin + "/";
  } catch {
    return self.location.origin + "/";
  }
}

// A notification is always shown for every push: iPhones turn off notifications for apps whose pushes show nothing.
self.addEventListener("push", (event) => {
  let msg = {};
  try {
    msg = event.data ? event.data.json() : {};
  } catch {
    msg = { body: event.data ? event.data.text() : "" };
  }
  const title = typeof msg.title === "string" && msg.title ? msg.title : "Pulse";
  event.waitUntil(
    self.registration.showNotification(title, {
      body: typeof msg.body === "string" ? msg.body : "",
      // One tag per alarm and time: a repeated delivery replaces the notification instead of adding a second one.
      tag: typeof msg.tag === "string" && msg.tag ? msg.tag : undefined,
      icon: "/icons/icon-192.png",
      badge: "/icons/icon-192.png",
      data: { url: ownUrl(msg.url) },
    }),
  );
});

// Tapping the notification: bring Pulse to the front (or open it) on the right tab.
self.addEventListener("notificationclick", (event) => {
  event.notification.close();
  const url = ownUrl(event.notification.data && event.notification.data.url);
  event.waitUntil(
    (async () => {
      const windows = await self.clients.matchAll({ type: "window", includeUncontrolled: true });
      const open = windows.find((c) => new URL(c.url).origin === self.location.origin);
      if (open) {
        await open.focus();
        // The page switches tab itself (components/AppShell.tsx), without reloading.
        open.postMessage({ type: "pulse-open", url });
        return;
      }
      await self.clients.openWindow(url);
    })(),
  );
});
