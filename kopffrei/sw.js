// Macht die App ohne Internet nutzbar und zeigt Erinnerungen, auch wenn die App zu ist.
// Bei Änderungen an den Dateien VERSION hochzählen, ebenso FASSUNG in app.js.
importScripts('wecker.js');
const VERSION = 'kopffrei-2';
const DATEIEN = ['./', 'stil.css', 'app.js', 'logik.js', 'push.js', 'wecker.js', 'manifest.webmanifest', 'icon-180.png', 'icon-192.png',
  'schrift/hanken-grotesk-latin-wght-normal.woff2', 'schrift/hanken-grotesk-latin-ext-wght-normal.woff2'];

self.addEventListener('install', e => {
  e.waitUntil(caches.open(VERSION).then(c => c.addAll(DATEIEN.map(d => new Request(d, { cache: 'reload' })))).then(() => self.skipWaiting()));
});
self.addEventListener('activate', e => {
  e.waitUntil(caches.keys().then(k => Promise.all(k.filter(x => x.startsWith('kopffrei-') && x !== VERSION).map(x => caches.delete(x)))).then(() => self.clients.claim()));
});
self.addEventListener('fetch', e => {
  const u = new URL(e.request.url);
  if (e.request.method !== 'GET' || u.origin !== location.origin) return;
  e.respondWith((async () => {
    const c = await caches.open(VERSION);
    return await c.match(e.request.mode === 'navigate' ? './' : e.request, { ignoreSearch: true }) || fetch(e.request);
  })());
});

// Der Push-Dienst schickt keinen Inhalt, nur den Weckruf. Der Text kommt aus dem Speicher dieses Geräts.
self.addEventListener('push', e => {
  e.waitUntil((async () => {
    const jetzt = Date.now() + 5000;
    const neu = await Wecker.faellige(jetzt).catch(() => []);
    if (neu.length) return Promise.all(neu.map(x => Wecker.zeigen(self.registration, x)));
    const probe = await Wecker.lesen('probe').catch(() => 0);
    if (probe && Date.now() - probe < 12e4) {
      await Wecker.schreiben('probe', 0);
      return Wecker.zeigen(self.registration, { id: 'probe', titel: 'Kopffrei', text: 'Geschafft. Erinnerungen kommen auch bei geschlossener App an.', ziel: 'mehr' });
    }
    // Jeder Push muss etwas zeigen, sonst entzieht der Browser die Erlaubnis. Dann das zuletzt Fällige noch einmal, leise.
    const letzter = (await Wecker.liste().catch(() => [])).filter(x => x.zeit <= jetzt).sort((a, b) => b.zeit - a.zeit)[0];
    return Wecker.zeigen(self.registration, letzter || { id: 'leer', titel: 'Kopffrei', text: 'Diese Erinnerung ist schon erledigt.', ziel: 'heute' }, true);
  })());
});
self.addEventListener('notificationclick', e => {
  e.notification.close();
  const ziel = './#' + (e.notification.data?.ziel || 'heute');
  e.waitUntil((async () => {
    const offen = (await self.clients.matchAll({ type: 'window', includeUncontrolled: true })).find(c => c.url.startsWith(self.registration.scope));
    if (!offen) return self.clients.openWindow(ziel);
    offen.postMessage({ ziel: e.notification.data?.ziel || 'heute' });
    return offen.focus();
  })());
});
