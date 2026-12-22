// Erst Netz, dann Speicher: Mit Internet immer die neueste Version, ohne Internet die zuletzt geladene.
const VERSION = 'schulfighter-10d4f34aca';
const DATEIEN = ['./', 'manifest.webmanifest', 'icon-180.png', 'icon-192.png', 'icon-512.png'];
self.addEventListener('install', e => e.waitUntil(caches.open(VERSION).then(c => c.addAll(DATEIEN.map(d => new Request(d, { cache: 'reload' })))).then(() => self.skipWaiting())));
self.addEventListener('activate', e => e.waitUntil(caches.keys().then(k => Promise.all(k.filter(x => x.startsWith('schulfighter-') && x !== VERSION).map(x => caches.delete(x)))).then(() => self.clients.claim())));
self.addEventListener('fetch', e => {
  const u = new URL(e.request.url);
  if (e.request.method !== 'GET' || u.origin !== location.origin) return;
  const key = e.request.mode === 'navigate' ? './' : e.request;
  e.respondWith((async () => {
    const c = await caches.open(VERSION), old = await c.match(key, { ignoreSearch: true });
    try {
      const r = await fetch(e.request, { signal: old ? AbortSignal.timeout(4000) : undefined });
      if (r.ok) await c.put(key, r.clone());
      return r;
    } catch (err) { if (old) return old; throw err; }
  })());
});
