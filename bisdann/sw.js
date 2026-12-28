// Startet die App auch ohne Internet und zeigt Benachrichtigungen.
// Code kommt frisch aus dem Netz, ersatzweise aus dem Speicher. Schriften und Bilder zuerst aus dem Speicher.
const LAGER = 'bisdann-1';
const DATEIEN = ['./', 'stil.css', 'app.js', 'adresse.js', 'api.js', 'blatt.js', 'html.js', 'push.js', 'zeit.js', 'manifest.webmanifest', 'bilder/symbol.svg', 'bilder/symbol-192.png',
  'schrift/besley-latin-wght-normal.woff2', 'schrift/besley-latin-ext-wght-normal.woff2', 'schrift/schibsted-grotesk-latin-wght-normal.woff2', 'schrift/schibsted-grotesk-latin-ext-wght-normal.woff2'];

self.addEventListener('install', e => {
  e.waitUntil(caches.open(LAGER).then(c => c.addAll(DATEIEN.map(d => new Request(d, { cache: 'reload' })))).then(() => self.skipWaiting()));
});
self.addEventListener('activate', e => {
  e.waitUntil(caches.keys().then(k => Promise.all(k.filter(x => x.startsWith('bisdann-') && x !== LAGER).map(x => caches.delete(x)))).then(() => self.clients.claim()));
});
self.addEventListener('fetch', e => {
  const u = new URL(e.request.url);
  if (e.request.method !== 'GET' || u.origin !== location.origin || !u.href.startsWith(self.registration.scope)) return;
  const start = e.request.mode === 'navigate' && /\/(index\.html)?$/.test(u.pathname), wonach = start ? './' : e.request;
  e.respondWith((async () => {
    const c = await caches.open(LAGER), da = await c.match(wonach, { ignoreSearch: true });
    if (da && /\/(schrift|bilder)\//.test(u.pathname)) return da;
    try {
      const r = await fetch(e.request, { cache: 'no-cache', ...(da && { signal: AbortSignal.timeout(3000) }) });
      if (r.ok && da) await c.put(wonach, r.clone());
      return r;
    } catch (x) { if (da) return da; throw x; }
  })());
});

// Der Hinweis nennt Namen und Tag, nie den Text der Nachricht. Titel und Text lesen sich zusammen als ein Satz.
const tag = z => new Date(z).toLocaleDateString('de-DE', { day: 'numeric', month: 'long', year: 'numeric' });
self.addEventListener('push', e => {
  let d = {};
  try { d = e.data.json(); } catch { /* ohne Inhalt */ }
  const [titel, text] = d.art === 'offen'
    ? d.selbst ? ['Deine Nachricht an dich ist offen', 'Lies, was du dir hinterlassen hast.'] : [d.von, 'hat dir für heute eine Nachricht hinterlassen. Jetzt kannst du sie lesen.']
    : d.art === 'neu'
      ? [d.von, d.anzahl > 1 ? `hat dir ${d.anzahl} Nachrichten hinterlassen. Die erste öffnet sich am ${tag(d.zeit)}.` : `hat dir für den ${tag(d.zeit)} eine Nachricht hinterlassen.`]
      : ['Bis dann', 'Es gibt etwas Neues für dich.'];
  e.waitUntil(self.registration.showNotification(titel, { body: text, tag: d.id || 'bisdann', renotify: !!d.id, icon: 'bilder/symbol-192.png', lang: 'de', data: { ziel: d.code && !(d.anzahl > 1) ? '#/l/' + d.code : '#/nachrichten' } }));
});
self.addEventListener('notificationclick', e => {
  e.notification.close();
  const ziel = e.notification.data?.ziel || '#/nachrichten';
  e.waitUntil((async () => {
    const offen = (await self.clients.matchAll({ type: 'window', includeUncontrolled: true })).find(c => c.url.startsWith(self.registration.scope));
    if (!offen) return self.clients.openWindow('./' + ziel);
    offen.postMessage({ ziel });
    return offen.focus();
  })());
});
