// Meldo offline: Oberfläche liegt auf dem Gerät. Nummer bei jeder Änderung erhöhen, zusammen mit ?v= in den HTML-Seiten.
const V = '10', LAGER = 'meldo-' + V, SEITEN = ['index.html', 'lehrer.html'];
const DATEIEN = [...SEITEN, ...['app.css', 'symbole.js', 'qrcode.js', 'kern.js', 'speicher.js', 'lehrer.js', 'lernende.js'].map(d => `${d}?v=${V}`),
  'schrift/public-sans-latin-wght-normal.woff2', 'schrift/public-sans-latin-ext-wght-normal.woff2', 'symbole/meldo.svg', 'symbole/meldo-180.png', 'symbole/meldo-192.png', 'symbole/meldo-512.png', 'lehrer.webmanifest', 'lernende.webmanifest'];
self.addEventListener('install', e => e.waitUntil(caches.open(LAGER).then(c => c.addAll(DATEIEN.map(d => new Request(d, { cache: 'reload' })))).then(() => self.skipWaiting())));
self.addEventListener('activate', e => e.waitUntil(caches.keys().then(k => Promise.all(k.filter(n => n.startsWith('meldo-') && n !== LAGER).map(n => caches.delete(n)))).then(() => self.clients.claim())));
self.addEventListener('fetch', e => {
  const u = new URL(e.request.url); if (e.request.method !== 'GET' || u.origin !== location.origin) return;
  if (e.request.mode === 'navigate') { // Seite aus dem Netz, nach 2,5 Sekunden oder ohne Netz vom Gerät
    const lager = () => caches.match(new URL(u.pathname.endsWith('lehrer.html') ? 'lehrer.html' : 'index.html', self.registration.scope).href);
    e.respondWith(new Promise(ja => { let fertig = false; const nimm = async () => { const r = await lager(); if (r && !fertig) { fertig = true; ja(r); } }; const uhr = setTimeout(nimm, 2500);
      fetch(e.request).then(r => { clearTimeout(uhr); if (!fertig) { fertig = true; ja(r); } }).catch(async () => { clearTimeout(uhr); if (!fertig) { fertig = true; ja(await lager() || Response.error()); } }); }));
  } else e.respondWith(caches.match(e.request).then(r => r || fetch(e.request)));
});
