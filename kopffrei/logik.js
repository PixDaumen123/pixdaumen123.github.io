// Kopffrei: reine Logik ohne Oberfläche und ohne Speicher. Wird von app.js benutzt und in tests/ geprüft.
// Tage sind immer Text im Format JJJJ-MM-TT in Ortszeit, damit keine Zeitzone den Tag verschiebt.

export const WERTE = [
  { w: -2, z: '−−', name: 'sehr schwach' },
  { w: -1, z: '−', name: 'schwach' },
  { w: 0, z: 'o', name: 'neutral' },
  { w: 1, z: '+', name: 'gut' },
  { w: 2, z: '++', name: 'sehr gut' },
];
export const ARTEN = [['erinnerung', 'Erinnerung'], ['termin', 'Termin'], ['frist', 'Frist']];
export const WECKER_MIT_ZEIT = [
  ['genau', 'Zur Uhrzeit'], ['15', '15 Minuten vorher'], ['60', '1 Stunde vorher'],
  ['1440', '1 Tag vorher'], ['keine', 'Nicht benachrichtigen'],
];
export const WECKER_OHNE_ZEIT = [
  ['tag', 'Am selben Tag um 7 Uhr'], ['vortag', 'Am Vortag um 16 Uhr'], ['keine', 'Nicht benachrichtigen'],
];

// Übliche Zeiten als Vorschlag, jede Schule kann sie ändern
export const ZEITEN = [['08:00', '08:45'], ['08:45', '09:30'], ['09:50', '10:35'], ['10:35', '11:20'], ['11:40', '12:25'], ['12:25', '13:10'], ['13:30', '14:15'], ['14:15', '15:00']];
export const TAGE = ['Montag', 'Dienstag', 'Mittwoch', 'Donnerstag', 'Freitag'];
export const FARBEN = 8;

// plan: { '1-3': id } heißt Montag, dritte Stunde
export const leer = () => ({ v: 1, klassen: [], noten: {}, listen: [], termine: [], zeiten: ZEITEN.map(([von, bis]) => ({ von, bis })), plan: {}, gesichert: null });
export const neueId = () => globalThis.crypto?.randomUUID?.() ?? Date.now().toString(36) + Math.random().toString(36).slice(2, 10);

// ---------- Tage ----------
const zwei = n => String(n).padStart(2, '0');
export const tagText = d => `${d.getFullYear()}-${zwei(d.getMonth() + 1)}-${zwei(d.getDate())}`;
export const istTag = s => typeof s === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(s) && tagText(datum(s)) === s;
export const istZeit = s => typeof s === 'string' && /^([01]\d|2[0-3]):[0-5]\d$/.test(s);
export function datum(tag, zeit = '12:00', plusTage = 0) {
  const [j, m, t] = tag.split('-').map(Number), [h, min] = zeit.split(':').map(Number);
  return new Date(j, m - 1, t + plusTage, h, min);
}
export const plusTage = (tag, n) => tagText(datum(tag, '12:00', n));
export const tageBis = (tag, heute) => Math.round((datum(tag) - datum(heute)) / 864e5);
export function relativ(tag, heute) {
  const n = tageBis(tag, heute);
  return { 0: 'heute', 1: 'morgen', 2: 'übermorgen', [-1]: 'gestern' }[n] ?? (n > 0 ? `in ${n} Tagen` : `vor ${-n} Tagen`);
}
export const zeigeTag = (tag, form = { weekday: 'short', day: 'numeric', month: 'long' }) => datum(tag).toLocaleDateString('de-DE', form);

// Schulhalbjahre: August bis Januar, Februar bis Juli
export function halbjahr(tag) {
  const j = +tag.slice(0, 4), m = +tag.slice(5, 7), erstes = m >= 8 || m === 1, start = m >= 8 ? j : j - 1;
  const kurz = String((start + 1) % 100).padStart(2, '0');
  return erstes
    ? { von: `${start}-08-01`, bis: `${start + 1}-01-31`, name: `1. Halbjahr ${start}/${kurz}` }
    : { von: `${start + 1}-02-01`, bis: `${start + 1}-07-31`, name: `2. Halbjahr ${start}/${kurz}` };
}
export function schuljahr(tag) {
  const j = +tag.slice(0, 4), start = +tag.slice(5, 7) >= 8 ? j : j - 1;
  return { von: `${start}-08-01`, bis: `${start + 1}-07-31`, name: `Schuljahr ${start}/${String((start + 1) % 100).padStart(2, '0')}` };
}

// ---------- Klassen ----------
export const nachName = (a, b) => a.name.localeCompare(b.name, 'de', { sensitivity: 'base', numeric: true });

// Ein Name je Zeile. Auch aus Excel kopiert (Tabulator) oder nummeriert ("1. Ali").
export function namenLesen(text) {
  let zeilen = String(text ?? '').split(/\r?\n/);
  const voll = zeilen.filter(z => z.trim());
  if (voll.length === 1 && (voll[0].match(/[,;]/g) || []).length >= 2) zeilen = voll[0].split(/[,;]/);
  return zeilen.map(z => z.replace(/^\s*\d+\s*[.):\t]\s*/, '').replace(/\s+/g, ' ').trim().slice(0, 80)).filter(Boolean);
}
export const klasseVon = (stand, id) => stand.klassen.find(k => k.id === id);

export function klasseLoeschen(stand, id) {
  for (const s of klasseVon(stand, id)?.schueler ?? []) delete stand.noten[s.id];
  stand.klassen = stand.klassen.filter(k => k.id !== id);
  stand.listen = stand.listen.filter(l => l.klasse !== id);
  for (const f of Object.keys(stand.plan)) if (stand.plan[f] === id) delete stand.plan[f];
}
// Jede Klasse behält ihre Farbe im Stundenplan. Vergeben wird die, die am seltensten vorkommt.
export function freieFarbe(klassen) {
  const zahl = Array(FARBEN).fill(0);
  for (const k of klassen) zahl[k.farbe]++;
  return zahl.indexOf(Math.min(...zahl));
}
export function schuelerLoeschen(stand, klasseId, sid) {
  const k = klasseVon(stand, klasseId);
  k.schueler = k.schueler.filter(s => s.id !== sid);
  delete stand.noten[sid];
  if (k.sitze) delete k.sitze[sid];
  for (const l of stand.listen) {
    l.schueler = l.schueler.filter(x => x !== sid);
    delete l.da[sid];
  }
}

// ---------- Mündliche Mitarbeit ----------
// Derselbe Wert noch einmal nimmt ihn zurück. Kein Eintrag heißt: nicht bewertet, zum Beispiel weil jemand fehlt.
export function bewerten(stand, sid, tag, w) {
  const n = (stand.noten[sid] ??= {});
  if (n[tag] === w) delete n[tag]; else n[tag] = w;
  if (!Object.keys(n).length) delete stand.noten[sid];
}
export function restNeutral(stand, klasse, tag) {
  let zahl = 0;
  for (const s of klasse.schueler) if (stand.noten[s.id]?.[tag] === undefined) { bewerten(stand, s.id, tag, 0); zahl++; }
  return zahl;
}
export function auswertung(stand, klasse, { von = '0000', bis = '9999' } = {}) {
  return klasse.schueler.map(s => {
    const verlauf = Object.entries(stand.noten[s.id] ?? {}).filter(([d]) => d >= von && d <= bis)
      .sort(([a], [b]) => a < b ? -1 : 1).map(([d, w]) => ({ d, w }));
    const mittel = verlauf.length ? verlauf.reduce((x, e) => x + e.w, 0) / verlauf.length : null;
    return { ...s, verlauf, mittel };
  });
}
export const wert = w => WERTE.find(x => x.w === w);
export function mittelText(m) {
  if (m === null) return '';
  const g = Math.round(m * 10) / 10;
  return (g > 0 ? '+' : g < 0 ? '−' : '') + Math.abs(g).toLocaleString('de-DE', { minimumFractionDigits: 1, maximumFractionDigits: 1 });
}
// Halbe Schritte gehen auf beiden Seiten von der Mitte weg, damit plus und minus gleich behandelt werden
export const tendenz = m => m === null ? null : wert(Math.sign(m) * Math.round(Math.abs(m)) || 0);

export const bewertetAm = (stand, klasse, tag) => klasse.schueler.some(s => stand.noten[s.id]?.[tag] !== undefined);

// ---------- Sitzplan ----------
// klasse.sitze: { schuelerId: [x, y] }, beides von 0 bis 1, gemessen am Foto. So passt der Platz auf jedem Bildschirm.
// klasse.foto: { id, b, h } oder nichts
const grenze = (w, a, b) => Math.round(Math.min(b, Math.max(a, w)) * 1000) / 1000;
export const platz = (x, y) => [grenze(x, .07, .93), grenze(y, .12, .96)];
export const ohnePlatz = klasse => klasse.schueler.filter(s => !klasse.sitze?.[s.id]);
export const hatSitze = klasse => Object.keys(klasse?.sitze ?? {}).length > 0;
export function setzen(klasse, sid, x, y) { (klasse.sitze ??= {})[sid] = platz(x, y); }
// Alle ohne Platz in Reihen, ohne jemanden zu verdecken, der schon sitzt
export function verteilen(klasse) {
  const frei = ohnePlatz(klasse), besetzt = Object.values(klasse.sitze ?? {});
  for (let n = klasse.schueler.length; frei.length; n += 4) {
    const spalten = Math.min(8, Math.max(3, Math.ceil(Math.sqrt(n * 1.1)))), reihen = Math.ceil(n / spalten);
    const plaetze = Array.from({ length: spalten * reihen }, (_, i) => [.03 + .94 * (i % spalten + .5) / spalten, .2 + .62 * (reihen > 1 ? Math.floor(i / spalten) / (reihen - 1) : .5)])
      .filter(p => n > 400 || !besetzt.some(q => Math.abs(q[0] - p[0]) < .45 / spalten && Math.abs(q[1] - p[1]) < .3 / reihen));
    if (plaetze.length < frei.length) continue;
    frei.forEach((s, i) => setzen(klasse, s.id, ...plaetze[i]));
    break;
  }
  return frei.length;
}
export const fotoIds = stand => new Set(stand.klassen.map(k => k.foto?.id).filter(Boolean));

// ---------- Stundenplan ----------
export const minuten = zeit => { const [h, m] = zeit.split(':').map(Number); return h * 60 + m; };
export const uhrzeit = min => `${zwei(Math.floor(min / 60))}:${zwei(min % 60)}`;
// Dieselbe Klasse noch einmal macht das Feld wieder frei
export function planSetzen(stand, feld, klasseId) {
  if (stand.plan[feld] === klasseId) delete stand.plan[feld]; else stand.plan[feld] = klasseId;
}
export function zeitenFehler(zeiten) {
  for (const [i, z] of zeiten.entries()) {
    if (!istZeit(z.von) || !istZeit(z.bis)) return { i, text: 'Bitte Beginn und Ende eintragen.' };
    if (z.von >= z.bis) return { i, text: 'Das Ende muss nach dem Beginn liegen.' };
    if (i && z.von < zeiten[i - 1].bis) return { i, text: `Beginnt vor dem Ende der ${i}. Stunde.` };
  }
  return null;
}
export function zeitenSetzen(stand, zeiten) {
  stand.zeiten = zeiten;
  for (const f of Object.keys(stand.plan)) if (+f.split('-')[1] > zeiten.length) delete stand.plan[f];
}
// Unterricht an einem Tag. Doppelstunden werden zu einem Block.
export function stundenAm(stand, tag) {
  const w = datum(tag).getDay(), aus = [];
  stand.zeiten.forEach((z, i) => {
    const klasse = klasseVon(stand, stand.plan[`${w}-${i + 1}`]), davor = aus.at(-1);
    if (!klasse) return;
    if (davor?.klasse === klasse && davor.stunden.at(-1) === i) { davor.stunden.push(i + 1); davor.bis = z.bis; }
    else aus.push({ klasse, von: z.von, bis: z.bis, stunden: [i + 1] });
  });
  return aus;
}
// Welche Klasse passt gerade? Läuft Unterricht, dann diese. In der Pause noch die letzte, damit man nachtragen kann,
// kurz vor dem Klingeln schon die nächste.
export function jetztDran(stand, jetzt) {
  const m = jetzt.getHours() * 60 + jetzt.getMinutes(), alle = stundenAm(stand, tagText(jetzt)).map(b => ({ ...b, a: minuten(b.von), e: minuten(b.bis) }));
  const jetztB = alle.find(b => b.a <= m && m < b.e), vor = alle.filter(b => b.e <= m).at(-1), nach = alle.find(b => b.a > m);
  const wahl = jetztB ? [jetztB, 'jetzt'] : nach && nach.a - m <= 5 ? [nach, 'gleich'] : vor && m - vor.e < 30 ? [vor, 'eben'] : nach && nach.a - m <= 20 ? [nach, 'gleich'] : null;
  return wahl && { klasse: wahl[0].klasse, von: wahl[0].von, bis: wahl[0].bis, stunden: wahl[0].stunden, lage: wahl[1] };
}

// ---------- Listen zum Einsammeln ----------
export const zahlDa = l => l.schueler.filter(s => l.da[s]).length;
export const fehltText = l => { const n = l.schueler.length - zahlDa(l); return n ? `${n} ${n === 1 ? 'fehlt' : 'fehlen'} noch` : 'Alles da'; };
export const listeOffen = l => !l.fertig && zahlDa(l) < l.schueler.length;

// ---------- Termine und Wecker ----------
export const abhakbar = t => t.art !== 'termin';
export function weckzeit(t) {
  if (!t.datum || !t.wecker || t.wecker === 'keine') return null;
  if (!t.zeit) return t.wecker === 'vortag' ? +datum(t.datum, '16:00', -1) : +datum(t.datum, '07:00');
  if (t.wecker === '1440') return +datum(t.datum, t.zeit, -1);
  return +datum(t.datum, t.zeit) - (t.wecker === 'genau' ? 0 : +t.wecker * 6e4);
}
// Alles, was noch melden soll. Verpasstes bleibt zwölf Stunden drin und wird beim Öffnen nachgeholt.
// Was beim Speichern schon vorbei war, meldet sich nicht.
export function weckliste(stand, jetzt) {
  const aus = [];
  const dazu = (id, zeit, seit, titel, text, ziel) => {
    if (zeit !== null && zeit > jetzt - 432e5 && zeit > (seit ?? 0)) aus.push({ id, zeit, titel, text, ziel });
  };
  for (const t of stand.termine) {
    if (t.fertig) continue;
    const wann = zeigeTag(t.datum) + (t.zeit ? `, ${t.zeit} Uhr` : '');
    dazu(t.id, weckzeit(t), t.seit, t.titel, { termin: 'Termin: ', frist: 'Frist: ', erinnerung: '' }[t.art] + wann, 'heute');
  }
  for (const l of stand.listen) if (l.frist && l.wecker && listeOffen(l)) {
    dazu(l.id, +datum(l.frist, '07:00'), l.seit, l.titel, `Heute einsammeln: ${fehltText(l)}`, 'liste-' + l.id);
  }
  return aus.sort((a, b) => a.zeit - b.zeit);
}
export const nachZeit = (a, b) => (a.datum + (a.zeit || '')).localeCompare(b.datum + (b.zeit || '')) || a.titel.localeCompare(b.titel, 'de');

export function ueberblick(stand, heute) {
  const t = [...stand.termine].sort(nachZeit);
  const kommend = t.filter(x => x.datum > heute && !x.fertig);
  const bald = kommend.filter(x => tageBis(x.datum, heute) <= 30).slice(0, 6);
  return {
    ueberfaellig: t.filter(x => x.datum < heute && !x.fertig && abhakbar(x)),
    heute: t.filter(x => x.datum === heute),
    demnaechst: bald.length ? bald : kommend.slice(0, 1),
    weitere: kommend.length - (bald.length || Math.min(1, kommend.length)),
    listen: stand.listen.filter(listeOffen).sort((a, b) => (a.frist || '9999').localeCompare(b.frist || '9999')),
  };
}

// ---------- Sicherung ----------
// Nimmt nur, was die App kennt. Kaputte oder fremde Dateien werden abgelehnt, einzelne kaputte Einträge weggelassen.
export function pruefen(roh) {
  if (!roh || typeof roh !== 'object' || roh.v !== 1 || !Array.isArray(roh.klassen)) throw new Error('Das ist keine Sicherung von Kopffrei.');
  const text = (x, n) => typeof x === 'string' ? x.trim().slice(0, n) : '';
  const id = x => typeof x === 'string' && /^[\w-]{4,64}$/.test(x) ? x : null;
  const feld = x => Array.isArray(x) ? x.filter(y => y && typeof y === 'object') : [];
  const aus = leer(), alle = new Set();
  for (const k of feld(roh.klassen)) {
    if (!id(k.id) || !text(k.name, 40)) continue;
    const schueler = feld(k.schueler).filter(s => id(s.id) && text(s.name, 80) && !alle.has(s.id)).map(s => { alle.add(s.id); return { id: s.id, name: text(s.name, 80) }; });
    const farbe = Number.isInteger(k.farbe) && k.farbe >= 0 && k.farbe < FARBEN ? k.farbe : freieFarbe(aus.klassen);
    const neu = { id: k.id, name: text(k.name, 40), schueler, farbe }, mass = x => Number.isInteger(x) && x > 0 && x <= 4000;
    const sitze = schueler.map(s => [s.id, k.sitze?.[s.id]]).filter(([, p]) => Array.isArray(p) && p.length === 2 && p.every(x => Number.isFinite(x) && x >= 0 && x <= 1));
    if (sitze.length) neu.sitze = Object.fromEntries(sitze.map(([s, p]) => [s, platz(...p)]));
    if (id(k.foto?.id) && mass(k.foto.b) && mass(k.foto.h)) neu.foto = { id: k.foto.id, b: k.foto.b, h: k.foto.h };
    aus.klassen.push(neu);
  }
  // Der Stundenplan kam später dazu, ältere Sicherungen haben keinen
  const zeiten = feld(roh.zeiten).map(z => ({ von: z.von, bis: z.bis }));
  if (zeiten.length && zeiten.length <= 12 && !zeitenFehler(zeiten)) aus.zeiten = zeiten;
  for (const [f, k] of Object.entries(roh.plan ?? {})) {
    const [, n] = /^[1-5]-([1-9]\d?)$/.exec(f) || [];
    if (n && +n <= aus.zeiten.length && klasseVon(aus, k)) aus.plan[f] = k;
  }
  for (const sid of alle) {
    const gut = Object.entries(roh.noten?.[sid] ?? {}).filter(([d, w]) => istTag(d) && wert(w));
    if (gut.length) aus.noten[sid] = Object.fromEntries(gut);
  }
  for (const l of feld(roh.listen)) {
    const k = klasseVon(aus, l.klasse);
    if (!id(l.id) || !text(l.titel, 120) || !k) continue;
    const drin = (Array.isArray(l.schueler) ? l.schueler : []).filter(s => k.schueler.some(x => x.id === s));
    aus.listen.push({
      id: l.id, titel: text(l.titel, 120), klasse: k.id, frist: istTag(l.frist) ? l.frist : null, wecker: !!l.wecker, seit: +l.seit || 0,
      schueler: [...new Set(drin)], da: Object.fromEntries(drin.filter(s => istTag(l.da?.[s])).map(s => [s, l.da[s]])), fertig: !!l.fertig,
    });
  }
  for (const t of feld(roh.termine)) {
    if (!id(t.id) || !text(t.titel, 120) || !istTag(t.datum) || !ARTEN.some(a => a[0] === t.art)) continue;
    const zeit = istZeit(t.zeit) ? t.zeit : null;
    const wahl = (zeit ? WECKER_MIT_ZEIT : WECKER_OHNE_ZEIT).some(w => w[0] === t.wecker) ? t.wecker : 'keine';
    aus.termine.push({ id: t.id, art: t.art, titel: text(t.titel, 120), datum: t.datum, zeit, notiz: text(t.notiz, 1000), wecker: wahl, seit: +t.seit || 0, fertig: !!t.fertig });
  }
  aus.gesichert = Number.isFinite(roh.gesichert) ? roh.gesichert : null;
  return aus;
}
