// Meldo – gemeinsame Helfer (Supabase Projekt A, Zugriff nur über RPCs dm_*)
const DM_URL = 'https://ikjcmqlafpynogzirndz.supabase.co';
const DM_KEY = 'sb_publishable_nVLP1o5FMsxNcbouualJHg_wWLNJWiy';
const DM_SEITE = 'https://pixdaumen123.github.io/meldo/';

let _offline = false;
async function rpc(name, args) {
  const ctrl = new AbortController();
  const t = setTimeout(() => ctrl.abort(), 12000);
  let r;
  try {
    r = await fetch(`${DM_URL}/rest/v1/rpc/${name}`, {
      method: 'POST', signal: ctrl.signal,
      headers: { 'Content-Type': 'application/json', apikey: DM_KEY },
      body: JSON.stringify(args || {})
    });
  } catch (e) {
    verbindung(false);
    throw new Error('Keine Verbindung – bitte Internet prüfen.');
  } finally { clearTimeout(t); }
  verbindung(true);
  const txt = await r.text();
  let data = null;
  try { data = txt ? JSON.parse(txt) : null; } catch (e) { data = null; }
  if (!r.ok) {
    const msg = (data && (data.message || data.hint)) || 'Fehler ' + r.status;
    const err = new Error(msg);
    err.abgemeldet = /Nicht angemeldet/.test(msg);
    throw err;
  }
  return data;
}

function verbindung(ok) {
  if (ok === !_offline) return;
  _offline = !ok;
  let el = document.getElementById('dm-verbindung');
  if (_offline && !el) {
    el = document.createElement('div');
    el.id = 'dm-verbindung'; el.className = 'verbindung';
    el.textContent = '⚠︎ Verbindung unterbrochen – versuche erneut …';
    document.body.appendChild(el);
  } else if (!_offline && el) el.remove();
}

const $ = (s, el = document) => el.querySelector(s);
const $$ = (s, el = document) => Array.from(el.querySelectorAll(s));
function esc(s) {
  return String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
}
function datumKurz(d) {
  return new Date(d + 'T12:00:00').toLocaleDateString('de-DE', { weekday: 'short', day: 'numeric', month: 'numeric' });
}
function datumMittel(d) {
  return new Date(d + 'T12:00:00').toLocaleDateString('de-DE', { weekday: 'short', day: 'numeric', month: 'short', year: 'numeric' });
}
function datumLang(d) {
  return new Date(d + 'T12:00:00').toLocaleDateString('de-DE', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' });
}
function datumZahl(d) {
  return new Date(d + 'T12:00:00').toLocaleDateString('de-DE', { day: '2-digit', month: '2-digit', year: 'numeric' });
}
function uhrzeit(ts) {
  return new Date(ts).toLocaleTimeString('de-DE', { hour: '2-digit', minute: '2-digit' });
}
function zahl(x, stellen = 1) {
  if (x == null || isNaN(x)) return '–';
  return Number(x).toLocaleString('de-DE', { maximumFractionDigits: stellen, minimumFractionDigits: 0 });
}
function prozent(q) { return q == null ? '–' : Math.round(q * 100) + ' %'; }

// Farbe je Person (immer gleich für dieselbe ID)
const FARBEN = ['#ef6c4a', '#3b82f6', '#22a06b', '#8b5cf6', '#ec4899', '#0ea5b7', '#d9480f', '#5c7cfa', '#2f9e44', '#c2255c'];
function farbe(id) {
  let h = 0; for (const ch of String(id)) h = (h * 31 + ch.charCodeAt(0)) >>> 0;
  return FARBEN[h % FARBEN.length];
}
function initialen(name) {
  const t = String(name || '?').trim().split(/\s+/);
  return ((t[0] || '?')[0] + (t[1] ? t[1][0] : '')).toUpperCase();
}

// ---------- Notenschlüssel ----------
const VORLAGEN = {
  noten: { name: 'Noten 1–6', zeilen: [[87.5, '1', 1], [75, '2', 2], [62.5, '3', 3], [50, '4', 4], [25, '5', 5], [0, '6', 6]] },
  tendenz: { name: 'Noten mit Tendenz', zeilen: [[95.8, '1+', 0.7], [91.7, '1', 1], [87.5, '1-', 1.3], [83.3, '2+', 1.7], [79.2, '2', 2], [75, '2-', 2.3],
    [70.8, '3+', 2.7], [66.7, '3', 3], [62.5, '3-', 3.3], [58.3, '4+', 3.7], [54.2, '4', 4], [50, '4-', 4.3], [41.7, '5+', 4.7], [33.3, '5', 5], [25, '5-', 5.3], [0, '6', 6]] },
  punkte: { name: 'Punkte 0–15', zeilen: [[95, '15', 15], [90, '14', 14], [85, '13', 13], [80, '12', 12], [75, '11', 11], [70, '10', 10], [65, '09', 9], [60, '08', 8],
    [55, '07', 7], [50, '06', 6], [45, '05', 5], [40, '04', 4], [33, '03', 3], [27, '02', 2], [20, '01', 1], [0, '00', 0]] }
};
function vorlage(id) { return VORLAGEN[id].zeilen.map(([ab, note, wert]) => ({ ab, note, wert })); }
function sortiert(s) { return [...(s || [])].sort((a, b) => b.ab - a.ab); }
function noteFuer(pct, s) {
  pct = Math.round(pct * 10) / 10; // wie angezeigt (eine Nachkommastelle)
  const z = sortiert(s);
  return z.find(r => pct >= r.ab - 1e-9) || z[z.length - 1] || null;
}
function noteNachWert(w, s) {
  let best = null, abst = Infinity;
  for (const r of sortiert(s)) { const d = Math.abs(r.wert - w); if (d < abst - 1e-9) { abst = d; best = r; } }
  return best;
}
function wertVon(note, s) {
  const r = (s || []).find(x => x.note === note);
  return r ? r.wert : null;
}
// Farbe für eine Note relativ zur Skala (gut = grün, schlecht = rot)
function notenFarbe(wert, s) {
  if (wert == null || !s || !s.length) return '';
  const ws = s.map(r => r.wert); const min = Math.min(...ws), max = Math.max(...ws);
  const besserHoch = s.slice().sort((a, b) => b.ab - a.ab)[0].wert > s.slice().sort((a, b) => a.ab - b.ab)[0].wert;
  let t = max === min ? 0.5 : (wert - min) / (max - min);
  if (!besserHoch) t = 1 - t; // t = 1 → beste Note
  if (t >= 0.8) return 'n-1'; if (t >= 0.6) return 'n-2'; if (t >= 0.4) return 'n-3'; if (t >= 0.2) return 'n-4'; return 'n-5';
}

// ---------- Auswertung (gleiche Logik wie meldung.stunden_stat in der Datenbank) ----------
// Kurzschlüssel je Person: da = anwesend, me = Meldungen (zählend, 20-s-Regel), ei = Einträge (Hand + Text),
// p = Sternpunkte (⭐ = 1, ⭐⭐ = 2), pn = Anzahl ⭐, sn = Anzahl ⭐⭐, gn = nur ✓ gesehen, oh = ohne Rückmeldung,
// fp = Fragenpunkte, fb = bewertetes Fragengewicht der Antworten, fa = Antworten
function bewertbar(f) { return f.typ === 'auswahl' ? (f.richtig || []).length > 0 : (f.loesungen || []).length > 0; }
function leerAgg() { return { da: false, me: 0, ei: 0, p: 0, pn: 0, sn: 0, gn: 0, oh: 0, mi: 0, fp: 0, fb: 0, fa: 0, eigene: 0 }; }
function aggregiere(D, beitraege) {
  const gestellt = D.fragen.filter(f => f.status !== 'geplant');
  const fMap = new Map(D.fragen.map(f => [f.id, f]));
  const L = { fn: gestellt.length, fg: gestellt.filter(bewertbar).reduce((s, f) => s + Number(f.gewicht), 0), pv: false, pro: {} };
  for (const a of D.anwesenheit) { L.pro[a.id] = L.pro[a.id] || leerAgg(); L.pro[a.id].da = true; }
  for (const b of beitraege) {
    const a = L.pro[b.l] = L.pro[b.l] || leerAgg();
    if (b.art !== 'lehrer') { a.eigene++; a.da = true; }
    if (b.z) a.me++;
    if (b.mi) a.mi += Number(b.mi);
    const p = Number(b.p || 0);
    if (p > 0) { L.pv = true; a.p += p; if (p === 1) a.pn++; else a.sn++; }
    if (b.art === 'text' || b.art === 'hand') { a.ei++; if (!p) { if (b.g) a.gn++; else a.oh++; } }
    if (b.f) {
      a.fa++;
      const f = fMap.get(b.f);
      if (f && f.status !== 'geplant' && bewertbar(f) && b.b != null) { a.fp += Number(b.b) * Number(f.gewicht); a.fb += Number(f.gewicht); }
    }
  }
  return L;
}
// Vorläufiger Notenvorschlag: alle starten mit der Grundnote des Fachs (Standard 4).
// Jeder Sternpunkt (⭐ = 1, ⭐⭐ = 2) verbessert um eine halbe Note, jeder Minuspunkt verschlechtert um eine halbe Note.
// Automatisch nie schlechter als die vorletzte Stufe (z. B. 5) und nie über die beste Stufe hinaus.
function vorschlagNote(a, kurs) {
  if (!a || !a.da) return null;
  const s = sortiert(kurs.notenschluessel);
  if (!s.length) return null;
  const beste = s[0], schlechteste = s[s.length - 1];
  const hoch = beste.wert > schlechteste.wert;        // Punkte: höher = besser
  const schritt = Math.abs(beste.wert - schlechteste.wert) / 10;
  const basis = s.find(r => r.note === kurs.grundnote) || s[Math.floor(s.length / 2)];
  const delta = (Number(a.p || 0) - Number(a.mi || 0)) * schritt;
  let w = Number(basis.wert) + (hoch ? delta : -delta);
  const grenze = s.length > 1 ? s[s.length - 2].wert : schlechteste.wert;
  w = hoch ? Math.min(Math.max(w, grenze), beste.wert) : Math.max(Math.min(w, grenze), beste.wert);
  return noteNachWert(w, s);
}
// F = Fragen-Quote, M = Mitarbeit (Pluspunkte ÷ Ziel), S = Gesamt
function wertung(a, L, kurs) {
  a = a || leerAgg();
  const fm = kurs.unbeantwortet_falsch && a.da ? Number(L.fg) : Number(a.fb);
  const F = fm > 0 ? a.fp / fm : null;
  const M = L.pv ? Math.min(1, a.p / Number(kurs.plus_ziel || 2)) : null;
  const g = Number(kurs.gewicht_fragen ?? 0.5);
  let S;
  if (F != null && M != null) S = g * F + (1 - g) * M;
  else S = F ?? M;
  return { F, M, S, fm };
}

// ---------- Fragen ----------
function frageArt(f) {
  if (f.typ === 'text') return 'Freitext';
  const k = (f.optionen || []).map(o => o.k).join('|');
  if (k === 'Ja|Nein') return 'Ja / Nein';
  if (k === 'Richtig|Falsch') return 'Richtig / Falsch';
  const n = (f.optionen || []).length;
  return 'A–' + String.fromCharCode(64 + n);
}

// ---------- Dialoge ----------
function dialog({ titel, text = '', html = '', felder = [], ok = 'OK', abbrechen = 'Abbrechen', gefahr = false, breit = false }) {
  return new Promise(resolve => {
    const hg = document.createElement('div');
    hg.className = 'dialog-hg';
    hg.innerHTML = `<div class="dialog ${breit ? 'breit' : ''}" role="dialog" aria-modal="true">
      <h2>${esc(titel)}</h2>
      ${text ? `<p class="blass" style="margin-bottom:6px">${text}</p>` : ''}
      ${html}
      ${felder.map((f, i) => `<label for="df${i}">${esc(f.label)}</label>
        ${f.typ === 'select'
          ? `<select id="df${i}">${f.optionen.map(o => `<option value="${esc(o.wert)}" ${o.wert === f.wert ? 'selected' : ''}>${esc(o.text)}</option>`).join('')}</select>`
          : f.typ === 'textarea' ? `<textarea id="df${i}" maxlength="${f.max || 2000}" placeholder="${esc(f.platzhalter || '')}">${esc(f.wert || '')}</textarea>`
          : `<input id="df${i}" type="${f.typ || 'text'}" value="${esc(f.wert || '')}" placeholder="${esc(f.platzhalter || '')}"
             ${f.code ? 'class="code" autocapitalize="characters" autocomplete="off" maxlength="6"' : ''} ${f.attr || ''}>`}
        ${f.hinweis ? `<div class="hinweis">${f.hinweis}</div>` : ''}`).join('')}
      <div class="reihe end" style="margin-top:20px">
        ${abbrechen ? `<button class="zweit" data-a="0">${esc(abbrechen)}</button>` : ''}
        ${ok ? `<button class="${gefahr ? 'rot' : ''}" data-a="1">${esc(ok)}</button>` : ''}
      </div></div>`;
    const zu = wert => { hg.remove(); resolve(wert); };
    hg.addEventListener('click', e => {
      if (e.target === hg) return zu(null);
      const a = e.target.closest('[data-a]'); if (!a) return;
      if (a.dataset.a === '0') return zu(null);
      zu(felder.length ? felder.map((_, i) => hg.querySelector('#df' + i).value) : true);
    });
    hg.addEventListener('keydown', e => {
      if (e.key === 'Enter' && e.target.tagName === 'INPUT') { e.preventDefault(); hg.querySelector('[data-a="1"]')?.click(); }
      if (e.key === 'Escape') zu(null);
    });
    if (document.activeElement && document.activeElement.blur) document.activeElement.blur();
    document.body.appendChild(hg);
    const erstes = hg.querySelector('input,select,textarea'); if (erstes) setTimeout(() => erstes.focus(), 60);
  });
}
// Kleines Auswahlmenü: eintraege = [{k, text, gefahr}] → liefert k oder null
function menue(titel, eintraege, text = '') {
  return new Promise(resolve => {
    const hg = document.createElement('div');
    hg.className = 'dialog-hg';
    hg.innerHTML = `<div class="dialog" role="dialog" aria-modal="true">
      <h2>${esc(titel)}</h2>${text ? `<p class="blass" style="margin-bottom:8px">${text}</p>` : ''}
      <div class="liste" style="margin-top:10px">
        ${eintraege.map(e => `<button class="${e.gefahr ? 'rot-text rand' : 'rand'} voll" style="justify-content:flex-start" data-k="${esc(e.k)}">${esc(e.text)}</button>`).join('')}
        <button class="zweit voll" data-k="">Schließen</button>
      </div></div>`;
    hg.addEventListener('click', e => {
      if (e.target === hg) { hg.remove(); return resolve(null); }
      const b = e.target.closest('[data-k]'); if (!b) return;
      hg.remove(); resolve(b.dataset.k || null);
    });
    document.body.appendChild(hg);
  });
}
function toast(text, fehler = false, ms = 2600) {
  $$('.toast').forEach(t => t.remove());
  const t = document.createElement('div'); t.className = 'toast' + (fehler ? ' fehler-t' : ''); t.textContent = text;
  document.body.appendChild(t); setTimeout(() => t.remove(), ms);
}

// Wiederholtes Abfragen; pausiert, wenn die Seite im Hintergrund ist
function poller(fn, ms) {
  let timer = null, aktiv = false, laeuft = false, intervall = ms;
  async function tick() {
    clearTimeout(timer);
    if (!aktiv) return;
    if (!document.hidden && !laeuft) {
      laeuft = true;
      try { await fn(); } catch (e) { console.warn(e); }
      laeuft = false;
    }
    clearTimeout(timer);
    if (aktiv) timer = setTimeout(tick, intervall);
  }
  const sichtbar = () => { if (aktiv && !document.hidden) tick(); };
  document.addEventListener('visibilitychange', sichtbar);
  return {
    start() { if (!aktiv) { aktiv = true; tick(); } },
    stop() { aktiv = false; clearTimeout(timer); },
    jetzt() { if (aktiv) tick(); },
    tempo(n) { intervall = n; }
  };
}

// QR-Code als SVG (Bibliothek qrcode.js, MIT)
function qrSvg(text) {
  if (typeof qrcode !== 'function') return '';
  const q = qrcode(0, 'M'); q.addData(text); q.make();
  return q.createSvgTag({ cellSize: 6, margin: 2, scalable: true });
}
