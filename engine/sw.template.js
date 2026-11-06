// Offline shell: the app is one page, so cache {{page}} and serve it when the network fails.
// Network first, so a new deploy shows on the next online load. /api/* is never touched.
const CACHE = "{{cache}}";
const PAGE = "{{page}}";
// The page is required; the icons and manifest are best-effort so a missing asset cannot block install.
const EXTRAS = ["{{base}}manifest.webmanifest", "{{base}}icon.svg", "{{base}}icon-192.png", "{{base}}icon-512.png",
  "{{base}}icon-192-maskable.png", "{{base}}icon-512-maskable.png", "{{base}}icon-180.png"];

self.addEventListener("install", e => {
  e.waitUntil(caches.open(CACHE)
    .then(c => c.add(PAGE).then(() => Promise.allSettled(EXTRAS.map(u => c.add(u)))))
    .then(() => self.skipWaiting()));
});

self.addEventListener("activate", e => {
  e.waitUntil(caches.keys()
    .then(keys => Promise.all(keys.filter(k => k.startsWith("{{id}}-") && k !== CACHE).map(k => caches.delete(k))))
    .then(() => self.clients.claim()));
});

self.addEventListener("fetch", e => {
  const req = e.request;
  const url = new URL(req.url);
  {{ignore}}
  if (req.method !== "GET" || url.origin !== self.location.origin || url.pathname.startsWith("/api/")) return;
  // Icons and the manifest are served from the precache, then refreshed in the background.
  if (req.mode !== "navigate"){
    if (!EXTRAS.includes(url.pathname)) return;
    e.respondWith((async () => {
      const hit = await caches.match(url.pathname).catch(() => null);
      const net = fetch(req).then(res => {
        if (res.ok) e.waitUntil(caches.open(CACHE).then(c => c.put(url.pathname, res.clone())).catch(() => {}));
        return res;
      }).catch(() => null);
      if (hit){ e.waitUntil(net); return hit; }
      return (await net) || Response.error();
    })());
    return;
  }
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
