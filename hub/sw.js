/* Family Hub service worker: our own files network-first, always checked with GitHub (updates show right away), saved copies when offline.
   Firebase and fonts from Google's CDNs: cache-first (their URLs are versioned). Firestore's live traffic is left alone.
   Only touches caches starting with "family-hub-", so the grocery app's caches are never removed.
   Bump CACHE to force old copies out. */
const PREFIX = "family-hub-";
const CACHE = PREFIX + "v11";
const SHELL = ["./", "index.html", "app.css", "manifest.webmanifest", "js/main.js", "js/util.js", "js/store.js", "js/calendar.js", "js/lists.js", "js/settings.js", "js/chores.js", "js/places.js", "icons/icon-192.png", "icons/apple-touch-icon.png"];
const CDN = ["www.gstatic.com", "fonts.googleapis.com", "fonts.gstatic.com"];

self.addEventListener("install", (e) => {
  e.waitUntil(caches.open(CACHE).then((c) => Promise.all(SHELL.map((u) => c.add(u).catch(() => {})))));
  self.skipWaiting();
});
self.addEventListener("activate", (e) => {
  e.waitUntil(caches.keys().then((keys) => Promise.all(keys.filter((k) => k.startsWith(PREFIX) && k !== CACHE).map((k) => caches.delete(k)))).then(() => self.clients.claim()));
});
function networkFirst(req) {
  return caches.open(CACHE).then((cache) => fetch(req, { cache: "no-cache" }).then((res) => { if (res.ok) cache.put(req, res.clone()); return res; })
    .catch(() => cache.match(req, { ignoreSearch: true }).then((hit) => hit || (req.mode === "navigate" ? cache.match("./") : Response.error()))));
}
function cacheFirst(req) {
  return caches.open(CACHE).then((cache) => cache.match(req).then((hit) => hit || fetch(req).then((res) => { if (res.ok || res.type === "opaque") cache.put(req, res.clone()); return res; })));
}
self.addEventListener("fetch", (e) => {
  const req = e.request;
  if (req.method !== "GET") return;
  const url = new URL(req.url);
  if (url.origin === location.origin) e.respondWith(networkFirst(req));
  else if (CDN.includes(url.hostname)) e.respondWith(cacheFirst(req));
});
