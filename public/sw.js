// Raven Tracer service worker. Network first, always: it caches nothing but the offline page, so traces,
// balances and prices are never stale. When a page can't load (no connection), it shows /offline.html.
// This is what lets the Android app (Seeker / Solana dApp Store) show a proper screen instead of an error.
const CACHE = "rt-offline-v1";
const OFFLINE_URL = "/offline.html";
const OFFLINE_ASSETS = [OFFLINE_URL, "/icon-192.png"];

self.addEventListener("install", (event) => {
  event.waitUntil(
    caches.open(CACHE).then((c) => c.addAll(OFFLINE_ASSETS.map((u) => new Request(u, { cache: "reload" })))),
  );
  self.skipWaiting();
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches.keys().then((keys) => Promise.all(keys.filter((k) => k !== CACHE).map((k) => caches.delete(k)))),
  );
  self.clients.claim();
});

self.addEventListener("fetch", (event) => {
  const { request } = event;
  // The offline page's icon, when the network is down.
  if (request.method === "GET" && new URL(request.url).pathname === "/icon-192.png") {
    event.respondWith(fetch(request).catch(async () => (await caches.match(request)) || Response.error()));
    return;
  }
  // Only page loads; API calls and everything else go straight to the network, untouched.
  if (request.mode !== "navigate") return;
  event.respondWith(fetch(request).catch(async () => (await caches.match(OFFLINE_URL)) || Response.error()));
});
