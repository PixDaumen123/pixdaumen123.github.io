/* FRA Navi – läuft auch ohne Netz.
   Alle Dateien der App werden einmal vollständig geladen und dann vom Gerät
   gezeigt. PRUEFSUMME gehört zum Inhalt: „npm test“ sagt, wenn sie neu muss. */
const PRUEFSUMME = "b929f1021e";
const LAGER = "fra-navi-" + PRUEFSUMME;
const DATEIEN = [
  "./", "app.css", "manifest.webmanifest", "info/",
  "js/app.js", "js/flughafen.js", "js/karte.js", "js/live.js", "js/wege.js", "js/zeichen.js",
  "js/sprachen/ar.js", "js/sprachen/de.js", "js/sprachen/en.js", "js/sprachen/es.js",
  "js/sprachen/fr.js", "js/sprachen/ru.js", "js/sprachen/tr.js", "js/sprachen/zh.js",
  "schrift/overpass-latin-wght-normal.woff2", "schrift/overpass-latin-ext-wght-normal.woff2", "schrift/overpass-cyrillic-wght-normal.woff2",
  "bilder/icon.svg", "bilder/icon-180.png", "bilder/icon-192.png",
];

self.addEventListener("install", ev => {
  ev.waitUntil(caches.open(LAGER)
    .then(l => l.addAll(DATEIEN.map(d => new Request(d, { cache: "reload" }))))
    .then(() => self.skipWaiting()));
});
self.addEventListener("activate", ev => {
  ev.waitUntil(caches.keys().then(alle => Promise.all(
    alle.filter(k => k.startsWith("fra-navi-") && k !== LAGER).map(k => caches.delete(k)))));
});
self.addEventListener("fetch", ev => {
  const url = new URL(ev.request.url);
  if (ev.request.method !== "GET" || url.origin !== location.origin) return;
  ev.respondWith(caches.open(LAGER)
    .then(l => l.match(ev.request, { ignoreSearch: true }))
    .then(da => da || fetch(ev.request)));
});
