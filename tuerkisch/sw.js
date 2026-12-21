// Macht die App ohne Internet nutzbar. Bei Änderungen an den Dateien VERSION hochzählen.
const VERSION = "tuerkisch-2";
const DATEIEN = ["./", "stil.css", "woerter.js", "nomen.js", "logik.js", "app.js", "manifest.webmanifest", "icon-180.png", "icon-192.png",
  "schrift/schibsted-grotesk-latin-wght-normal.woff2", "schrift/schibsted-grotesk-latin-ext-wght-normal.woff2",
  "schrift/instrument-sans-latin-wght-normal.woff2", "schrift/instrument-sans-latin-ext-wght-normal.woff2"];

self.addEventListener("install", e => {
  e.waitUntil(caches.open(VERSION).then(c => c.addAll(DATEIEN.map(d => new Request(d, { cache: "reload" })))).then(() => self.skipWaiting()));
});
self.addEventListener("activate", e => {
  e.waitUntil(caches.keys().then(k => Promise.all(k.filter(x => x.startsWith("tuerkisch-") && x !== VERSION).map(x => caches.delete(x)))).then(() => self.clients.claim()));
});
self.addEventListener("fetch", e => {
  const u = new URL(e.request.url);
  if (e.request.method !== "GET" || u.origin !== location.origin) return;
  e.respondWith((async () => {
    const c = await caches.open(VERSION);
    const da = await c.match(e.request.mode === "navigate" ? "./" : e.request, { ignoreSearch: true });
    return da || fetch(e.request);
  })());
});
