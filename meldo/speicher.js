// Meldo Lehrkraft: Daten liegen auf dem Gerät (IndexedDB) und werden mit dem Server abgeglichen.
// Jede Änderung gilt sofort lokal und wartet in der Ablage, bis der Server sie bestätigt hat.
const SCHLUESSEL = { klassen: ['id'], mitglieder: ['klasse_id', 'lernender_id'], faecher: ['id'], stunden: ['id'], fragen: ['id'], beitraege: ['id'], nachrichten: ['id'],
  anwesenheit: ['stunde_id', 'lernender_id'], tagesnoten: ['stunde_id', 'lernender_id'], leistungen: ['id'], noten: ['leistung_id', 'lernender_id'], endnoten: ['fach_id', 'lernender_id', 'halbjahr', 'art'] };
const ART = { klasse: 'klassen', mitglied: 'mitglieder', fach: 'faecher', stunde: 'stunden', frage: 'fragen', beitrag: 'beitraege', nachricht: 'nachrichten', tagesnote: 'tagesnoten', leistung: 'leistungen', note: 'noten', endnote: 'endnoten' };
const VORGABE = {
  klassen: () => ({ code: null, schuljahr: Speicher.ich?.schuljahr }), mitglieder: () => ({ benutzer: null, eigen: true, zugang: false }),
  faecher: () => ({ skala: 'noten', grundnote: '4', schritt: .5, anteil_muendlich: 50, rueck_sichtbar: true }),
  stunden: () => ({ datum: heute(), titel: null, status: 'geplant', erstellt_am: new Date().toISOString() }),
  fragen: () => ({ text: null, optionen: [], richtig: [], loesungen: [], status: 'geplant', aufgeloest: false, gestartet_am: null, erstellt_am: new Date().toISOString() }),
  beitraege: () => ({ art: 'lehrer', gesehen: true, sterne: 0, minus: 0, zaehlt: false, erstellt_am: new Date().toISOString() }),
  nachrichten: () => ({ an: null, bezug_id: null, erstellt_am: new Date().toISOString() }), leistungen: () => ({ gewicht: 1 }) };

const Speicher = {
  D: {}, ich: null, stand: 0, zuletzt: 0, token: null, ablage: [], online: new Set(), offline: false, abgemeldet: false, db: null, beiAenderung: () => {},
  letzteNr: 0, laeuft: null, version: 0,
  get nr() { return this.letzteNr = Math.max(this.letzteNr + 1, Date.now() * 1000 + Math.floor(Math.random() * 1000)); }, // aufsteigend, auch bei zwei offenen Fenstern eindeutig

  leer() { this.version++; for (const t in SCHLUESSEL) this.D[t] = new Map(); },
  key: (t, z) => SCHLUESSEL[t].map(k => z[k]).join('|'),

  async oeffnen() {
    this.leer();
    this.db = await new Promise((ja, nein) => {
      const r = indexedDB.open('meldo-lehrkraft', 1);
      r.onupgradeneeded = () => { r.result.createObjectStore('zeilen'); r.result.createObjectStore('meta'); r.result.createObjectStore('ablage'); };
      r.onsuccess = () => ja(r.result); r.onerror = () => nein(r.error);
    }).catch(() => null); // Privater Modus: läuft weiter, merkt sich aber nichts
    if (!this.db) { this.token = merken.lies('meldo.l'); return; }
    const tx = this.db.transaction(['zeilen', 'meta', 'ablage']), alles = s => new Promise(ja => { const e = []; tx.objectStore(s).openCursor().onsuccess = x => { const c = x.target.result; if (!c) return ja(e); e.push([c.key, c.value]); c.continue(); }; });
    const [zeilen, meta, ablage] = await Promise.all([alles('zeilen'), alles('meta'), alles('ablage')]);
    for (const [k, v] of zeilen) { const i = k.indexOf(':'); this.D[k.slice(0, i)]?.set(k.slice(i + 1), v); }
    for (const [k, v] of meta) this[k] = v;
    this.ablage = ablage.map(([, v]) => v);
  },
  schreibe(fn, stores = ['zeilen', 'meta', 'ablage']) {
    if (!this.db) return Promise.resolve();
    return new Promise((ja, nein) => { const tx = this.db.transaction(stores, 'readwrite'); fn(s => tx.objectStore(s)); tx.oncomplete = ja; tx.onerror = tx.onabort = () => nein(tx.error); })
      .catch(() => meldung('Der Gerätespeicher ist voll. Bitte Platz schaffen.'));
  },
  meta(s) { for (const k of ['ich', 'stand', 'zuletzt', 'token']) s('meta').put(this[k], k); },
  async tokenSetzen(t) { this.token = t; this.abgemeldet = false; merken.setz('meldo.l', this.db ? null : t); await this.schreibe(s => this.meta(s)); },
  async loeschen() {
    this.leer(); Object.assign(this, { ich: null, stand: 0, zuletzt: 0, token: null, ablage: [], online: new Set(), abgemeldet: false }); merken.setz('meldo.l', null); merken.setz('meldo.l.ab', Date.now());
    await this.schreibe(s => { s('zeilen').clear(); s('meta').clear(); s('ablage').clear(); });
  },

  // ---------- Ändern ----------
  aendern(...paare) { // [art, daten], …
    const neu = paare.map(([t, d]) => ({ nr: this.nr, t, d })); const beruehrt = new Set();
    for (const a of neu) { this.ablage.push(a); this.lokal(a, beruehrt); }
    this.schreibe(s => { for (const a of neu) s('ablage').put(a, a.nr); for (const b of beruehrt) this.zeileSichern(s, b); });
    this.beiAenderung(); clearTimeout(this.gleich); this.gleich = setTimeout(() => this.abgleichen(), 150);
  },
  zeileSichern(s, b) { const i = b.indexOf(':'), z = this.D[b.slice(0, i)].get(b.slice(i + 1)); z ? s('zeilen').put(z, b) : s('zeilen').delete(b); },
  setze(t, k, werte, beruehrt) {
    this.version++;
    if (werte.weg) this.D[t].delete(k);
    else { const { weg, code_neu, ...rest } = werte; this.D[t].set(k, { ...(this.D[t].get(k) || VORGABE[t]?.() || {}), ...rest }); }
    beruehrt?.add(t + ':' + k);
  },
  lokal({ t, d }, beruehrt) {
    if (t === 'profil') { if (this.ich) this.ich = { ...this.ich, name: d.name }; return; }
    if (t === 'schuljahr') {
      for (const k of d.klassen || []) {
        if (this.D.klassen.has(k.id)) continue;
        this.setze('klassen', k.id, { id: k.id, name: k.name, schuljahr: d.name }, beruehrt);
        for (const m of [...this.D.mitglieder.values()]) if (m.klasse_id === k.alt) this.setze('mitglieder', k.id + '|' + m.lernender_id, { ...m, klasse_id: k.id }, beruehrt);
        for (const f of k.faecher) { const alt = this.D.faecher.get(f.alt); if (alt) this.setze('faecher', f.id, { ...alt, id: f.id, klasse_id: k.id }, beruehrt); }
      }
      if (this.ich) this.ich = { ...this.ich, schuljahr: d.name }; return;
    }
    const tab = ART[t], w = t === 'mitglied' ? (({ id, ...r }) => ({ ...r, lernender_id: id }))(d) : d, k = this.key(tab, w);
    if (d.weg && !this.D[tab].has(k)) return;
    if (t === 'beitrag' && !this.D[tab].has(k) && !d.stunde_id) return;
    if (t === 'frage' && d.status === 'offen') for (const f of this.D.fragen.values()) if (f.id !== d.id && f.stunde_id === (d.stunde_id || this.D.fragen.get(d.id)?.stunde_id) && f.status === 'offen') this.setze('fragen', f.id, { status: 'geschlossen' }, beruehrt);
    this.setze(tab, k, w, beruehrt);
    if (t === 'frage' && d.status === 'offen') { const f = this.D.fragen.get(d.id); if (!f.gestartet_am) f.gestartet_am = new Date().toISOString(); }
    if (t === 'beitrag' && d.hand === 'dran') this.D.beitraege.get(d.id).dran_am = new Date().toISOString();
    if (t === 'nachricht' && d.bezug_id && this.D.beitraege.has(d.bezug_id)) this.setze('beitraege', d.bezug_id, { gesehen: true }, beruehrt);
  },

  // ---------- Abgleichen ----------
  abgleichen() { return this.laeuft ??= this._abgleichen().finally(() => { this.laeuft = null; }); },
  async _abgleichen() {
    if (!this.token || this.abgemeldet) return;
    let geaendert = false;
    try {
      for (let runde = 0; runde < 200; runde++) {
        // Lange nicht verbunden: vollständig neu laden, weil der Server Gelöschtes nur 30 Tage kennt
        const voll = !this.stand || (this.zuletzt && Date.now() - this.zuletzt > 25 * 864e5);
        const paket = this.ablage.slice(0, 200), seit = voll && !this.teil ? 0 : this.stand;
        const r = await rpc('meldo_l_sync', { p_token: this.token, p_aenderungen: paket, p_seit: seit });
        const beruehrt = new Set();
        if (seit === 0) { for (const t in this.D) for (const k of this.D[t].keys()) beruehrt.add(t + ':' + k); this.leer(); }
        this.teil = r.mehr;
        const erledigt = new Set(paket.map(a => a.nr)); this.ablage = this.ablage.filter(a => !erledigt.has(a.nr));
        for (const t in SCHLUESSEL) for (const z of r[t] || []) {
          const k = this.key(t, z), alt = this.D[t].get(k);
          if (alt?.rev === z.rev && !paket.length) continue;
          if (z.weg && !alt) continue;
          this.setze(t, k, z, beruehrt); geaendert = true;
        }
        if (JSON.stringify(this.ich) !== JSON.stringify(r.ich)) { this.ich = r.ich; geaendert = true; }
        for (const a of this.ablage) this.lokal(a, beruehrt); // noch Unbestätigtes bleibt sichtbar
        const on = new Set(r.online); if (on.size !== this.online.size || [...on].some(x => !this.online.has(x))) { this.online = on; geaendert = true; }
        this.stand = r.stand; if (!r.mehr) this.zuletzt = Date.now();
        await this.schreibe(s => { this.meta(s); for (const n of erledigt) s('ablage').delete(n); for (const b of beruehrt) this.zeileSichern(s, b); });
        if (this.offline) { this.offline = false; geaendert = true; }
        if (r.fehler.length) { meldung(r.fehler[0].text); this.stand = 0; this.teil = false; geaendert = true; await this.schreibe(s => this.meta(s)); continue; }
        if (paket.length) geaendert = true;
        if (!r.mehr && !this.ablage.length) break;
      }
    } catch (e) {
      if (e instanceof Offline) { if (!this.offline) { this.offline = true; geaendert = true; } }
      else if (/Nicht angemeldet/.test(e.message)) { this.abgemeldet = true; geaendert = true; }
      else { console.error(e); meldung(e.message); }
    }
    if (geaendert) this.beiAenderung();
  },
};
Speicher.leer();
