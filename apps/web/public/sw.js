// Offline service worker (replaces the Vite PWA generated one; same caching rules).
// Registered only from src/lib/pwa.ts in production. Push + background sync handlers are imported below.
importScripts("/push-sw.js", "/sync-sw.js");

const VERSION = "mt-v1";
const STATIC = `${VERSION}-static`, PAGES = `${VERSION}-pages`, DATA = `${VERSION}-data`, PHOTOS = `${VERSION}-photos`;

self.addEventListener("install", () => self.skipWaiting());
self.addEventListener("activate", (e) => {
  e.waitUntil((async () => {
    for (const k of await caches.keys()) if (!k.startsWith(VERSION)) await caches.delete(k);
    await self.clients.claim();
  })());
});

async function networkFirst(req, cacheName, timeoutMs, maxEntries) {
  const cache = await caches.open(cacheName);
  try {
    const res = await Promise.race([fetch(req), new Promise((_, rej) => setTimeout(() => rej(new Error("timeout")), timeoutMs))]);
    if (res.ok) {
      await cache.put(req, res.clone());
      if (maxEntries) { const keys = await cache.keys(); for (const k of keys.slice(0, Math.max(0, keys.length - maxEntries))) await cache.delete(k); }
    }
    return res;
  } catch (err) {
    const hit = await cache.match(req);
    if (hit) return hit;
    throw err;
  }
}
async function cacheFirst(req, cacheName) {
  const cache = await caches.open(cacheName);
  const hit = await cache.match(req);
  if (hit) return hit;
  const res = await fetch(req);
  if (res.ok) await cache.put(req, res.clone());
  return res;
}

self.addEventListener("fetch", (event) => {
  const req = event.request;
  if (req.method !== "GET") return;
  const url = new URL(req.url);
  if (url.origin !== self.location.origin) return;
  // App pages: network first, fall back to the last copy (works offline in the field).
  if (req.mode === "navigate" && !url.pathname.startsWith("/api/")) { event.respondWith(networkFirst(req, PAGES, 4000)); return; }
  // Built JS/CSS/fonts/icons are content-hashed: cache first.
  if (url.pathname.startsWith("/_next/static/") || /\.(png|svg|ico|woff2)$/.test(url.pathname)) { event.respondWith(cacheFirst(req, STATIC)); return; }
  // Data reads: network first, cached copy when offline.
  if (url.pathname.startsWith("/api/data/")) { event.respondWith(networkFirst(req, DATA, 5000, 400)); return; }
  // Signed photo links: cache first.
  if (url.pathname.startsWith("/api/storage/signed/")) { event.respondWith(cacheFirst(req, PHOTOS)); return; }
});
