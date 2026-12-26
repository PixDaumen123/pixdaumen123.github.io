// Speicher und Benachrichtigungen. Läuft in der Seite und im Service Worker (deshalb ohne import).
// Alles liegt in der IndexedDB dieses Geräts: stand (Klassen, Bewertungen, Listen, Termine, Fotos vom Raum),
// wecker (was wann melden soll) und gemeldet (damit nichts doppelt kommt).
self.Wecker = (() => {
  let offen;
  const db = () => offen ??= new Promise((gut, schlecht) => {
    const r = indexedDB.open('kopffrei', 1);
    r.onupgradeneeded = () => {
      r.result.createObjectStore('stand');
      r.result.createObjectStore('wecker', { keyPath: 'id' });
      r.result.createObjectStore('gemeldet');
    };
    r.onsuccess = () => { r.result.onversionchange = () => { r.result.close(); offen = null; }; gut(r.result); };
    r.onerror = () => { offen = null; schlecht(r.error); };
  });
  // Führt tun(...) in einer Transaktion aus und wartet, bis wirklich gespeichert ist
  async function tx(laeden, art, tun) {
    const t = (await db()).transaction(laeden, art);
    return new Promise((gut, schlecht) => {
      const r = tun(...laeden.map(l => t.objectStore(l)));
      t.oncomplete = () => gut(r && 'result' in r ? r.result : undefined);
      t.onabort = t.onerror = () => schlecht(t.error || new Error('Speichern abgebrochen'));
    });
  }
  const lesen = k => tx(['stand'], 'readonly', s => s.get(k));
  const schreiben = (k, w) => tx(['stand'], 'readwrite', s => { s.put(w, k); });
  const loeschen = k => tx(['stand'], 'readwrite', s => { s.delete(k); });
  const schluessel = () => tx(['stand'], 'readonly', s => s.getAllKeys());
  const speichern = (stand, liste) => tx(['stand', 'wecker'], 'readwrite', (s, w) => {
    s.put(stand, 'stand'); w.clear(); liste.forEach(e => w.put(e));
  });
  const liste = () => tx(['wecker'], 'readonly', w => w.getAll());
  // Nur wer den Eintrag zuerst anlegt, darf melden. add() schlägt beim zweiten Mal fehl.
  const beanspruchen = e => tx(['gemeldet'], 'readwrite', g => { g.add(Date.now(), e.id + '@' + e.zeit); }).then(() => true, () => false);

  async function faellige(jetzt = Date.now()) {
    const aus = [];
    for (const e of (await liste()).sort((a, b) => a.zeit - b.zeit)) if (e.zeit <= jetzt && await beanspruchen(e)) aus.push(e);
    return aus;
  }
  const zeigen = (reg, e, still) => reg.showNotification(e.titel, {
    body: e.text, tag: e.id, icon: 'icon-192.png', lang: 'de', data: { ziel: e.ziel }, silent: !!still,
  });
  return { lesen, schreiben, loeschen, schluessel, speichern, liste, faellige, zeigen };
})();
