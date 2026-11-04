// Offline shell: the app is one page, so cache /quiz and serve it when the network fails.
// Network first, so a new deploy shows on the next online load. /api/* is never touched.
const CACHE = "ai103-v1";
const PAGE = "/quiz";

self.addEventListener("install", e => {
  e.waitUntil(caches.open(CACHE).then(c => c.add(PAGE)).then(() => self.skipWaiting()));
});

self.addEventListener("activate", e => {
  e.waitUntil(caches.keys()
    .then(keys => Promise.all(keys.filter(k => k !== CACHE).map(k => caches.delete(k))))
    .then(() => self.clients.claim()));
});

self.addEventListener("fetch", e => {
  const req = e.request;
  const url = new URL(req.url);
  if (req.method !== "GET" || req.mode !== "navigate" || url.origin !== self.location.origin || url.pathname.startsWith("/api/")) return;
  e.respondWith((async () => {
    try {
      const res = await fetch(req);
      if (res.ok && url.pathname === PAGE) {
        const copy = res.clone();
        e.waitUntil(caches.open(CACHE).then(c => c.put(PAGE, copy)));
      }
      return res;
    } catch (_) {
      return (await caches.match(PAGE)) || Response.error();
    }
  })());
});
