// Bausteine der Oberflaeche: Elemente, Karten, Suche, Meldungen und alle Dialoge.
// Texte von Nutzern landen immer als Text im Dokument, nie als HTML. Alle eigenen Texte laufen durch T().

/* ---------- Zustand der App ---------- */
const App = {
  daten: Speicher.daten(), favs: new Map(), eigene: new Map(), alle: KATALOG,
  tag: tagKey(new Date()), runde: 0, kochRunde: 0, spanne: 14, personen: 2, entwurf: null, sample: null, downloads: null,
  filter: { text: '', gesund: false, passend: true, an: [], mz: '', kat: '', sort: 'empfohlen', menge: 12 }
};
const KATALOG_MAP = new Map(KATALOG.map(g => [g.id, g]));
const gerichtVon = id => App.eigene.get(id) || KATALOG_MAP.get(id) || null;
const profil = () => App.daten.profil;
const heute = () => tagKey(new Date());
const uhrzeit = () => { const d = new Date(); return `${zwei(d.getHours())}:${zwei(d.getMinutes())}`; };
const mzJetzt = () => { const d = new Date(); return mahlzeitUm(d.getHours() + d.getMinutes() / 60); };
const neueId = kopf => `${kopf}-${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`;
const eintraegeAm = tag => Object.entries(App.daten.tage[tag] || {}).map(([id, e]) => ({ id, ...e })).sort((a, b) => a.t < b.t ? -1 : a.t > b.t ? 1 : 0);
// Tagebuch in der Form, die logik.js erwartet: { tag: [eintrag, …] }
let tagebuch = {};
function uebernimm(daten) {
  const alt = App.eigene, eigene = new Map();
  for (const [id, x] of Object.entries(daten.eigene)) {
    const a = alt.get(id), quelle = JSON.stringify(x);
    eigene.set(id, a && a.quelle === quelle ? a : { id, quelle, eigen: true, kat: 'Eigene Gerichte', ...x });
  }
  App.daten = daten; App.eigene = eigene;
  App.alle = [...eigene.values()].filter(g => !g.weg).concat(KATALOG);
  App.favs = new Map(Object.entries(daten.lieblinge).filter(([id]) => gerichtVon(id) && !gerichtVon(id).weg).map(([id, f]) => [id, { id, ...f }]));
  if (!personenUhr) App.personen = daten.profil.personen || 2;
  tagebuch = Object.fromEntries(Object.keys(daten.tage).map(t => [t, eintraegeAm(t)]));
}
// Portionszahl gilt sofort, gespeichert wird nach einer kurzen Pause
let personenUhr = 0;
function setzePersonen(n) {
  App.personen = Math.max(1, Math.min(12, n)); clearTimeout(personenUhr);
  personenUhr = setTimeout(() => { personenUhr = 0; Speicher.aendere({ art: 'profil', daten: { personen: App.personen } }); }, 900);
}

/* ---------- Elemente ---------- */
const $ = (s, w = document) => w.querySelector(s);
const echt = x => x !== null && x !== undefined && x !== false;
function h(name, attr, ...kinder) {
  const e = document.createElement(name); let wert;
  for (const [k, v] of Object.entries(attr || {})) {
    if (v === undefined || v === null || v === false) continue;
    if (k === 'bild') e.innerHTML = v;                                  // nur eigene, feste SVG-Texte
    else if (k === 'value') wert = v;
    else if (k.startsWith('on')) e.addEventListener(k.slice(2), v);
    else if (['checked', 'disabled', 'hidden', 'selected', 'open', 'multiple'].includes(k)) e[k] = v;
    else e.setAttribute(k, v === true ? '' : v);
  }
  e.append(...kinder.flat(9).filter(echt));
  if (wert !== undefined) e.value = wert;
  return e;
}
// Merkt sich, wie ein Element nach dem Neumalen wiederzufinden ist
const findig = e => e?.dataset?.fk ? `[data-fk="${CSS.escape(e.dataset.fk)}"]` : e?.id ? '#' + CSS.escape(e.id) : null;
// ersetzt den Inhalt; Tastaturfokus und aufgeklappte Bereiche bleiben erhalten
function ersetze(ziel, ...kinder) {
  const a = document.activeElement, war = a && ziel.contains(a) ? findig(a) : null, name = (d, i) => d.dataset.fk || 'nr' + i;
  const klappen = new Map([...ziel.querySelectorAll('details')].map((d, i) => [name(d, i), d.open]));
  ziel.replaceChildren(...kinder.flat(9).filter(echt));
  if (klappen.size) ziel.querySelectorAll('details').forEach((d, i) => { const n = name(d, i); if (klappen.has(n)) d.open = klappen.get(n); });
  if (war) ziel.querySelector(war)?.focus({ preventScroll: true });
}
const ZEICHEN = {
  heute: '<path d="M6 3.500v17M6 3.500h11.500a1 1 0 0 1 1 1v15a1 1 0 0 1-1 1H6M10 8.500h5M10 12.500h5"/>', gerichte: '<path d="M4 10.500h16v5a4.500 4.500 0 0 1-4.500 4.500h-7A4.500 4.500 0 0 1 4 15.500zM2.500 10.500h19M9 7V4M15 7V4"/>',
  herz: '<path d="M12 20S4 14.800 4 9.300C4 6.400 6.200 4.600 8.400 4.600c1.600 0 2.900.900 3.600 2.200.700-1.300 2-2.200 3.600-2.200 2.200 0 4.400 1.800 4.400 4.700C20 14.800 12 20 12 20z"/>',
  auswertung: '<path d="M5 20v-8M12 20V4M19 20v-5"/>', profil: '<circle cx="12" cy="8" r="4"/><path d="M4.500 20c.900-4 3.900-6 7.500-6s6.600 2 7.500 6"/>',
  plus: '<path d="M12 5v14M5 12h14"/>', zu: '<path d="M6 6l12 12M18 6L6 18"/>', links: '<path d="M15 5l-7 7 7 7"/>', rechts: '<path d="M9 5l7 7-7 7"/>',
  suche: '<circle cx="11" cy="11" r="6.500"/><path d="M16 16l4.500 4.500"/>', haken: '<path d="M5 12.500l4.500 4.500L19 7.500"/>', achtung: '<path d="M12 4.500L3 19.500h18zM12 10.500v4M12 17v.100"/>',
  stopp: '<circle cx="12" cy="12" r="8.500"/><path d="M6.200 6.200l11.600 11.600"/>', muell: '<path d="M5 7h14M10 7V4.500h4V7M7 7l1 13h8l1-13"/>', stift: '<path d="M4.500 19.500l1-4L16 5l3 3L8.500 18.500z"/>',
  neu: '<path d="M19 12.500a7 7 0 1 1-2-5.400M19 3.500v4.200h-4.200"/>', minus: '<path d="M5 12h14"/>', filter: '<path d="M4 7h16M7 12h10M10 17h4"/>'
};
const icon = name => h('span', { class: 'icon', 'aria-hidden': 'true', bild: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">${ZEICHEN[name]}</svg>` });
const knopf = (text, tun, attr = {}) => h('button', { type: 'button', class: 'knopf', onclick: tun, ...attr }, text);
const chip = (text, an, tun, attr = {}) => h('button', { type: 'button', class: 'chip', 'aria-pressed': String(!!an), 'data-fk': 'chip-' + text, onclick: tun, ...attr }, an ? icon('haken') : null, text);
const teller = (g, klasse = 'teller') => h('span', { class: klasse, 'aria-hidden': 'true', bild: Teller.bild(g) });
const feld = (id, name, eingabe, hilfe) => h('div', { class: 'feld' }, h('label', { for: id }, name), eingabe, hilfe ? h('p', { class: 'hilfe', id: id + '-h' }, hilfe) : null);
const segment = (name, werte, aktiv, tun) => h('div', { class: 'segment', role: 'group', 'aria-label': name }, Object.entries(werte).map(([k, t]) => h('button', { type: 'button', 'aria-pressed': String(k === String(aktiv)), 'data-fk': `seg-${name}-${k}`, onclick: () => tun(k) }, t)));
const klappe = (fk, titel, ...inhalt) => h('details', { 'data-fk': fk }, h('summary', {}, titel), h('div', { class: 'klappe' }, ...inhalt));
const datum = (tag, wahl) => tagDatum(tag).toLocaleDateString(LOKAL(), wahl);
const datumText = tag => { const n = tageZwischen(tag, heute()); return (n === 0 ? T('Heute') + ', ' : n === 1 ? T('Gestern') + ', ' : '') + datum(tag, { weekday: 'short', day: 'numeric', month: 'short' }); };
// Zahl aus einem Textfeld, mit Komma oder Punkt; "1.200" meint tausendzweihundert. Unlesbares ergibt NaN.
const zahlAus = t => { t = t.replace(/\s/g, ''); if (/^[1-9]\d{0,2}\.\d{3}$/.test(t)) t = t.replace('.', ''); return /^(\d+([.,]\d*)?|[.,]\d+)$/.test(t) ? +t.replace(',', '.') : NaN; };
const alsEingabe = v => v ? String(v).replace('.', ',') : '';
const anzahl = (n, eins, viele) => T(n === 1 ? eins : viele, { n: zahl(n) });
const vorTagen = n => n === 0 ? T('heute') : n === 1 ? T('gestern') : T('vor {n} Tagen', { n });

/* ---------- Meldungen ---------- */
let meldungUhr = 0, meldungEl = null;
const meldeFeld = () => meldungEl ||= $('#meldung');       // das Element wandert zwischen Seite und Dialog
function meldung(text, ...aktionen) {
  const m = meldeFeld(); clearTimeout(meldungUhr);
  m.replaceChildren(h('span', {}, text), ...aktionen.map(a => h('button', { type: 'button', onclick: () => { m.classList.remove('da'); a.tun(); } }, a.text)));
  // ueber einem offenen Dialog muss die Meldung im Dialog liegen, sonst ist sie verdeckt
  (blattOffen() ? $('#blatt') : document.body).append(m);
  m.classList.add('da'); meldungUhr = setTimeout(() => m.classList.remove('da'), aktionen.length ? 8000 : 4500);
}
const FEHLERTEXT = uebersetzt({ quota_exceeded: 'Der Speicher ist voll. Lösche alte Einträge oder sichere deine Daten im Profil.', invalid_argument: 'Das konnte nicht gespeichert werden. Vermutlich darfst du auf dieser Seite nichts speichern.', revoked: 'Die Verbindung zum Speicher ist weg. Lade die Seite neu.' });

/* ---------- Einstufung und Hinweise ---------- */
const stufe = g => { const s = gesundheit(g).stufe; return h('span', { class: 'stufe s' + s }, h('i', { 'aria-hidden': 'true' }), s ? STUFEN[s] : T('Nicht berechnet')); };
const HINWEIS = uebersetzt({ 3: ['stopp', 'Lieber meiden'], 2: ['achtung', 'Mit Vorsicht'], 1: ['haken', 'Passt gut'] }, [1]);
// Auf Karten stehen nur echte Warnungen, kein Lob
function kurzhinweis(g) {
  const hin = pruefe(g, profil()), s = schlimmste(hin); if (s < 2) return null;
  return h('p', { class: 'hinweis h' + s }, icon(HINWEIS[s][0]), h('span', {}, `${HINWEIS[s][1]}: ${hin.find(x => x.stufe === s).titel}`));
}
const hinweisZeile = x => h('li', { class: 'h' + x.stufe }, icon(HINWEIS[x.stufe][0]), h('div', {}, h('b', {}, `${HINWEIS[x.stufe][1]}: ${x.titel}`), h('p', {}, x.text)));

/* ---------- Lieblinge und Eintraege ---------- */
const setzeLiebling = (id, teil) => Speicher.aendere({ art: 'lieblinge', id, daten: { sterne: 2, notiz: '', seit: heute(), um: Date.now(), ...App.daten.lieblinge[id], ...teil } });
const ohneLiebling = id => Speicher.aendere({ art: 'lieblinge', id, daten: null });
// Notizen sichern sich nach kurzer Tipppause und beim Verlassen des Feldes
let notizUhr = 0;
const merkeNotiz = (id, text) => { clearTimeout(notizUhr); if (App.favs.has(id) && text.trim() !== (App.daten.lieblinge[id].notiz || '')) setzeLiebling(id, { notiz: text.trim() }); };
function liebling(id, an = !App.favs.has(id), leise) {
  const g = gerichtVon(id), alt = App.daten.lieblinge[id];
  if (an) setzeLiebling(id); else ohneLiebling(id);
  if (!leise) meldung(T(an ? 'Gemerkt. Du findest es unter „Meine Gerichte“.' : '„{name}“ ist nicht mehr gemerkt.', { name: g.name }), { text: T('Rückgängig'), tun: () => an ? ohneLiebling(id) : setzeLiebling(id, alt) });
}
const herzKnopf = (g, wo = '') => h('button', { type: 'button', class: 'herz', 'data-herz': g.id, 'data-fk': `herz-${wo}-${g.id}`, 'aria-pressed': String(App.favs.has(g.id)), 'aria-label': T('{name} merken', { name: g.name }), onclick: () => liebling(g.id) }, icon('herz'));
const UEBLICHE_ZEIT = { F: '08:00', M: '12:30', S: '15:30', A: '18:30' };
const zielTag = () => ansicht === 'heute' ? App.tag : heute();       // nur im Tagebuch gilt der dort gewaehlte Tag
function passendeMahlzeit(g, tag) { const jetzt = tag === heute() ? mzJetzt() : 'M', mz = g.mz || 'MA'; return mz.includes(jetzt) ? jetzt : mz[0]; }
function eintragen(g, { tag = zielTag(), mz = passendeMahlzeit(g, tag), p = 1, t } = {}) {
  const id = neueId('e'), e = { g: g.id, p, mz, t: t || (tag === heute() && mz === mzJetzt() ? uhrzeit() : UEBLICHE_ZEIT[mz]) }, neu = !App.favs.has(g.id) && (g.eigen || hatRezept(g));
  Speicher.aendere({ art: 'tage', tag, e: { [id]: e } });
  const weg = { text: T('Rückgängig'), tun: () => Speicher.aendere({ art: 'tage', tag, e: { [id]: null } }) };
  if (neu) meldung(T('Eingetragen. Hat es dir geschmeckt?'), { text: T('Ja, merken'), tun: () => liebling(g.id, true) }, weg);
  else meldung(T('Eingetragen: {mahlzeit}, {tag}', { mahlzeit: MAHLZEITEN[mz], tag: datumText(tag) }), weg);
  return id;
}
const PORTIONEN = uebersetzt({ .5: '½ Portion', .75: '¾ Portion', 1: '1 Portion', 1.25: '1¼ Portionen', 1.5: '1½ Portionen', 2: '2 Portionen', 3: '3 Portionen' });
const portionText = p => PORTIONEN[p] || T('{n} Portionen', { n: zahl(p, 2) });
const portionWahl = (id, p, tun) => h('select', { id, value: String(p), onchange: e => tun?.(+e.target.value) }, Object.entries({ ...PORTIONEN, [p]: portionText(p) }).sort((a, b) => a[0] - b[0]).map(([v, t]) => h('option', { value: v }, t)));
const mzWahl = (id, mz, tun) => h('select', { id, value: mz, onchange: e => tun?.(e.target.value) }, Object.entries(MAHLZEITEN).map(([v, t]) => h('option', { value: v }, t)));

// Eine Karte zeigt nur das Noetigste: Bild, Name, Zeit, Einstufung, Herz
function karte(g, { zeile, wo = '' } = {}) {
  return h('article', { class: 'karte' },
    h('div', { class: 'tuch' }, teller(g)),
    h('div', { class: 'karte-text' },
      h('h3', {}, h('button', { type: 'button', class: 'ganz', 'data-fk': `name-${wo}-${g.id}`, onclick: () => zeigeGericht(g.id) }, g.name)),
      h('p', { class: 'meta' }, g.min ? T('{n} Min.', { n: g.min }) : null, g.z.length ? stufe(g) : null),
      zeile ? h('p', { class: 'grund' }, zeile) : null, kurzhinweis(g)),
    herzKnopf(g, wo));
}

/* ---------- Suche: verzeiht Tippfehler ---------- */
function norm(s) {
  s = s.toLowerCase().replace(/ı/g, 'i');
  if (SPRACHE === 'de') s = s.replace(/ä/g, 'ae').replace(/ö/g, 'oe').replace(/ü/g, 'ue');
  return s.replace(/ß/g, 'ss').normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^a-z0-9]+/g, ' ').trim();
}
const ANDERS_DE = { karotte: 'moehre', karotten: 'moehre', moehren: 'moehre', yoghurt: 'joghurt', jogurt: 'joghurt', pasta: 'nudel', nudeln: 'nudel', spagetti: 'spaghetti', haferflocken: 'hafer', haferbrei: 'porridge', huhn: 'haehnchen', huehnchen: 'haehnchen', haenchen: 'haehnchen', bulette: 'frikadellen', buletten: 'frikadellen', fleischkuechle: 'frikadellen', semmel: 'broetchen', schrippe: 'broetchen', erdaepfel: 'kartoffel', kartoffeln: 'kartoffel', paradeiser: 'tomate', tomaten: 'tomate', beete: 'bete', broccoli: 'brokkoli', eier: 'ei', aepfel: 'apfel', bananen: 'banane', pilz: 'pilze', krabben: 'garnele', huelsenfruechte: 'linse' };
const ANDERS_TR = { noodle: 'eriste', spaghetti: 'spagetti', kofteler: 'kofte', makarnasi: 'makarna', corbasi: 'corba', salatasi: 'salata', yogurt: 'yogurt', yumurtali: 'yumurta' };
let suchCache = new WeakMap(), zutatText = null;
// beide Sprachen sind durchsuchbar, die angezeigte zaehlt mehr
function suchtext(g) { let s = suchCache.get(g); if (!s) { s = { name: norm(g.name), rest: ' ' + norm([g.nameDe || '', REZEPTE_TR[g.id]?.[0] || '', T(g.kat), g.kueche ? T(g.kueche) : '', ...etiketten(g), ...g.z.filter(x => x[1] >= 5).map(x => zutat(x[0]).name)].join(' ')) }; suchCache.set(g, s); } return s; }
function abstandWort(a, b) { // Damerau-Levenshtein, bricht bei mehr als zwei Fehlern ab
  if (Math.abs(a.length - b.length) > 2) return 9;
  const d = Array.from({ length: a.length + 1 }, (_, i) => [i, ...Array(b.length).fill(0)]); for (let j = 1; j <= b.length; j++) d[0][j] = j;
  for (let i = 1; i <= a.length; i++) for (let j = 1; j <= b.length; j++) { d[i][j] = Math.min(d[i - 1][j] + 1, d[i][j - 1] + 1, d[i - 1][j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1)); if (i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) d[i][j] = Math.min(d[i][j], d[i - 2][j - 2] + 1); }
  return d[a.length][b.length];
}
const aehnlichesWort = (t, text) => t.length > 3 && text.split(' ').some(w => { const e = t.length > 5 ? 2 : 1; return abstandWort(t, w) <= e || w.length > t.length && abstandWort(t, w.slice(0, t.length)) <= e - (t.length > 5 ? 1 : 0); });
function finde(text, menge, texte, bonus = () => 0) {
  const anders = SPRACHE === 'tr' ? ANDERS_TR : ANDERS_DE, woerter = norm(text).split(' ').filter(Boolean).map(w => anders[w] || w); if (!woerter.length) return [];
  const lauf = locker => menge.map(x => {
    const s = texte(x); let p = 0;
    for (const w of woerter) { if (s.name.startsWith(w)) p += 6; else if ((' ' + s.name).includes(' ' + w)) p += 4; else if (s.name.includes(w)) p += 3; else if (s.rest.includes(' ' + w)) p += 1.2; else if (s.rest.includes(w)) p += .8; else if (locker && aehnlichesWort(w, s.name)) p += 2; else if (locker && aehnlichesWort(w, s.rest)) p += .6; else return null; }
    return [p + bonus(x) - s.name.length / 200, x];
  }).filter(Boolean).sort((a, b) => b[0] - a[0]).map(x => x[1]);
  const genau = lauf(false); return genau.length ? genau : lauf(true);
}
const findeGerichte = (text, menge = App.alle) => finde(text, menge, suchtext, g => (App.favs.has(g.id) ? 2 : 0) + (g.eigen ? 1 : 0));
const findeZutaten = text => { zutatText ||= new Map(Object.values(ZUTATEN).map(z => [z.k, { name: norm(z.name), rest: ' ' + norm(ZUTATEN_ROH[z.k][0]) }])); return finde(text, Object.values(ZUTATEN), z => zutatText.get(z.k), z => z.std / 1000); };

// Suchfeld mit Trefferliste. zeile(g) baut einen Treffer, fuss() die Zeilen darunter
function suchfeld({ id, name, platzhalter, treffer, zeile, leer, fuss, klasse = '' }) {
  const liste = h('div', { class: 'treffer', id: id + '-liste' }), eingabe = h('input', { id, type: 'search', autocomplete: 'off', enterkeyhint: 'search', placeholder: platzhalter, 'aria-controls': id + '-liste' });
  const neu = () => { const t = eingabe.value.trim(), a = t ? treffer(t) : [], unten = fuss?.(t, a); ersetze(liste, t ? a.map(zeile) : leer?.() || [], unten || null); liste.hidden = !liste.childElementCount; };
  eingabe.addEventListener('input', neu);
  eingabe.addEventListener('keydown', e => { if (e.key === 'Enter') { e.preventDefault(); $('button', liste)?.click(); } if (e.key === 'Escape' && eingabe.value) { e.stopPropagation(); e.preventDefault(); eingabe.value = ''; neu(); } });
  neu();
  return { el: h('div', { class: 'suchfeld ' + klasse }, h('label', { for: id, class: klasse.includes('gross') ? 'such-name' : 'nur-vorlesen' }, name), h('div', { class: 'sucheingabe' }, icon('suche'), eingabe), liste), eingabe, neu, leeren() { eingabe.value = ''; neu(); } };
}
const trefferZeile = (g, tun, text) => h('button', { type: 'button', class: 'zeile', 'data-fk': 'treffer-' + g.id, onclick: () => tun(g) }, teller(g, 'teller klein'), h('span', { class: 'zeile-text' }, h('b', {}, g.name), h('small', {}, g.z.length || g.kcal ? `${zahl(werte(g).kcal)} kcal` : T('ohne Nährwerte'))), h('span', { class: 'zeile-tun' }, icon('plus'), text));

/* ---------- Dialog ---------- */
let blattNeu = null, blattHer = null;                    // Funktion zum Neumalen; Element, von dem aus geoeffnet wurde
const blattOffen = () => !!$('#blatt')?.open;
function blatt(titel, bau, { klasse = '', neu = null } = {}) {
  const d = $('#blatt'), inhalt = h('div', { class: 'blatt-inhalt', tabindex: '-1' });
  d.className = klasse; document.body.append(meldeFeld());  // sonst ginge eine Meldung mit dem alten Inhalt verloren
  d.replaceChildren(h('div', { class: 'blatt-kopf' }, h('h2', { id: 'blatt-titel' }, titel), h('button', { type: 'button', class: 'rund', id: 'blatt-zu', 'aria-label': T('Schließen'), onclick: () => d.close() }, icon('zu'))), inhalt);
  const male = () => ersetze(inhalt, bau());
  male(); blattNeu = neu === null ? male : neu;
  if (!d.open) { blattHer = findig(document.activeElement); d.showModal(); }
  if (meldeFeld().classList.contains('da')) d.append(meldeFeld());
  inhalt.focus({ preventScroll: true });                  // so rollen die Pfeiltasten gleich den Inhalt
}
const schliesse = () => $('#blatt').close();
function frage(titel, text, ja, tun) {
  blatt(titel, () => [h('p', {}, text), h('div', { class: 'reihe' }, knopf(ja, () => { schliesse(); tun(); }, { class: 'knopf gefahr', id: 'frage-ja' }), knopf(T('Abbrechen'), schliesse, { class: 'knopf zweit', id: 'frage-nein' }))], { klasse: 'schmal' });
}

/* ---------- Dialog: ein Gericht ---------- */
function zeigeGericht(id) {
  const g0 = gerichtVon(id); if (!g0) return;
  let teil = 'rezept';
  const bau = () => {
    const g = gerichtVon(id); if (!g || g.weg) return h('p', {}, T('Dieses Gericht wurde gelöscht.'));
    const hin = pruefe(g, profil()), warn = hin.filter(x => x.stufe > 1), da = App.favs.has(id), kochbar = g.eigen || hatRezept(g); if (!kochbar) teil = 'gesund';
    const ecke = [g.min ? T('{n} Minuten', { n: g.min }) : null, g.z.length || g.kcal ? T('{n} kcal pro Portion', { n: zahl(werte(g).kcal) }) : null].filter(Boolean);
    return [
      h('div', { class: 'gericht-bild' }, teller(g, 'teller gross'), h('div', {}, ecke.map(x => h('p', { class: 'eck' }, x)), g.z.length ? h('p', {}, stufe(g)) : null, etiketten(g).length ? h('p', { class: 'etiketten' }, etiketten(g).join(', ')) : null)),
      teil === 'rezept' && warn.length ? h('ul', { class: 'fuer-dich' }, warn.slice(0, 2).map(hinweisZeile)) : null,
      h('div', { class: 'haupt-tun' }, h('button', { type: 'button', class: da ? 'knopf zweit' : 'knopf', id: 'e-herz', 'aria-pressed': String(da), onclick: () => liebling(id) }, icon('herz'), T(da ? 'Gemerkt' : 'Merken')),
        h('button', { type: 'button', class: 'knopf zweit', id: 'e-los', onclick: () => eintragen(g) }, icon('plus'), T('Gegessen'))),
      kochbar ? segment(T('Ansicht'), { rezept: T('Rezept'), gesund: T('Gesundheit') }, teil, k => { teil = k; blattNeu?.(); }) : null,
      teil === 'rezept' ? rezeptTeil(g, App.favs.get(id)) : gesundTeil(g, hin)
    ];
  };
  blatt(g0.name, bau, { klasse: 'gericht' });
}
// Das Rezept als reiner Text, zum Einfuegen in andere Programme (zum Beispiel Cookidoo): eine Zutat pro Zeile, ein Schritt pro Zeile
function rezeptText(g, n) {
  const zutaten = g.z.map(([k, m]) => { const [a, b] = menge(k, m * n); return `${a} ${zutat(k).name}${b ? ` (${b})` : ''}`; }), s = schritte(g);
  return [g.name, '', ...(zutaten.length ? [`${T('Zutaten')}: ${anzahl(n, '1 Portion', '{n} Portionen')}`, ...zutaten, ''] : []), ...(s.length ? [T('Zubereitung'), ...s.map((x, i) => `${i + 1}. ${x}`)] : [])].join('\n').trim();
}
function rezeptTeil(g, f) {
  const n = App.personen, s = schritte(g), id = g.id, zaehle = d => () => { setzePersonen(n + d); blattNeu?.(); };
  return [
    g.z.length ? h('section', {}, h('div', { class: 'zeilenkopf' }, h('h3', {}, T('Zutaten')),
      h('div', { class: 'zaehler', role: 'group', 'aria-label': T('Portionen') }, h('button', { type: 'button', class: 'rund', id: 'e-weniger', 'aria-label': T('Eine Portion weniger'), disabled: n <= 1, onclick: zaehle(-1) }, icon('minus')), h('span', { 'aria-live': 'polite' }, anzahl(n, '1 Portion', '{n} Portionen')), h('button', { type: 'button', class: 'rund', id: 'e-mehr', 'aria-label': T('Eine Portion mehr'), disabled: n >= 12, onclick: zaehle(1) }, icon('plus')))),
      h('ul', { class: 'zutaten' }, g.z.map(([k, m]) => { const [a, b] = menge(k, m * n); return h('li', {}, h('span', {}, zutat(k).name), h('span', { class: 'mass' }, h('b', {}, a), b ? h('small', {}, b) : null)); }))) : null,
    s.length ? h('section', {}, h('h3', {}, T('Zubereitung')), h('ol', { class: 'schritte' }, s.map(x => h('li', {}, h('p', {}, x))))) : null,
    g.eigen && (!s.length || !g.z.length) ? h('section', {}, h('p', {}, T(!g.z.length ? 'Zutaten und Zubereitung fehlen noch.' : 'Die Zubereitung fehlt noch.')), h('div', {}, knopf(T('Rezept ergänzen'), () => bearbeite({ ...g, id }), { id: 'e-zutaten' }))) : null,
    f ? h('section', {}, h('h3', {}, T('Meine Notiz')), h('textarea', { id: 'e-notiz', rows: '2', maxlength: '600', 'aria-label': T('Meine Notiz'), placeholder: T('Zum Beispiel: mit mehr Zitrone'), oninput: e => { clearTimeout(notizUhr); notizUhr = setTimeout(() => merkeNotiz(id, e.target.value), 900); }, onchange: e => merkeNotiz(id, e.target.value) }, f.notiz),
      segment(T('Wie gern?'), { 1: T('Gern'), 2: T('Sehr gern'), 3: T('Lieblingsessen') }, f.sterne, v => setzeLiebling(id, { sterne: +v }))) : null,
    klappe('mehr', T('Mehr'), h('div', { class: 'reihe' }, g.eigen ? [knopf(T('Bearbeiten'), () => bearbeite({ ...g, id }), { class: 'knopf zweit', id: 'e-stift' }), knopf(T('Löschen'), () => frage(T('Gericht löschen?'), T('„{name}“ verschwindet aus deinen Listen. Was du schon eingetragen hast, bleibt im Tagebuch.', { name: g.name }), T('Löschen'), () => loescheEigenes(id)), { class: 'knopf zweit', id: 'e-weg' })]
      : knopf(T('Rezept anpassen'), () => bearbeite(alsVorlage(g)), { class: 'knopf zweit', id: 'e-kopie' }),
      g.z.length || s.length ? knopf(T('Rezept kopieren'), () => kopiere(rezeptText(g, n), g.name), { class: 'knopf zweit', id: 'e-text' }) : null,
      knopf(T(profil().nicht.includes(id) ? 'Wieder vorschlagen' : 'Nicht mehr vorschlagen'), () => { const weg = profil().nicht.includes(id); Speicher.aendere({ art: 'profil', daten: { nicht: weg ? profil().nicht.filter(x => x !== id) : [...profil().nicht, id] } }); meldung(T(weg ? 'Wird wieder vorgeschlagen.' : 'Wird nicht mehr vorgeschlagen.')); }, { class: 'knopf zweit', id: 'e-nicht' })))
  ];
}
const alsVorlage = (g, name = g.name, z = g.z) => ({ name: name.slice(0, 120), mz: g.mz, geschirr: g.geschirr, z, min: g.min, kueche: g.kueche, rezept: schritte(g).join('\n') });
function gesundTeil(g, hin) {
  if (!g.z.length) return h('section', {}, h('p', {}, T('Mit Zutaten kann die App Nährwerte berechnen und dich warnen.')), h('div', {}, knopf(T('Rezept ergänzen'), () => bearbeite({ ...g, id: g.id }), { id: 'e-zutaten' })));
  const w = werte(g), z = ziele(profil()), wi = wirkung(g), tipps = gesuender(g, profil());
  const punkt = (a, art, zeichen) => a.length ? h('ul', { class: 'punkte ' + art }, a.map(t => h('li', {}, icon(zeichen), h('span', {}, t)))) : null;
  const gut = punkt(wi.gut, 'gut', 'haken'), schlecht = punkt(wi.achtung, 'schlecht', 'achtung');
  const reihe = STOFFE.filter(s => !['eiw', 'bal'].includes(s)).map(s => ({ s, v: stoffWert(w, s), a: stoffWert(w, s) / z.min[s] })).sort((a, b) => b.a - a.a);
  return [
    hin.length ? h('section', {}, h('h3', {}, T('Für dich')), h('ul', { class: 'fuer-dich' }, hin.map(hinweisZeile))) : null,
    h('section', {}, h('h3', {}, T('So wirkt es wahrscheinlich')), gesundheit(g).stufe === 1 ? [schlecht, gut] : [gut, schlecht], !gut && !schlecht ? h('p', {}, T('Keine auffälligen Vor- oder Nachteile. In normaler Menge unproblematisch.')) : null),
    h('section', {}, h('h3', {}, T('Eine Portion enthält')), h('dl', { class: 'werte' }, [['Kalorien', w.kcal, 'kcal', 0], ['Eiweiß', w.eiw, 'g', 0], ['Kohlenhydrate', w.kh, 'g', 0], ['Fett', w.fett, 'g', 0], ['Ballaststoffe', w.bal, 'g', 0], ['Salz', w.salz, 'g', 1]].map(([n, v, e, d]) => h('div', {}, h('dt', {}, T(n)), h('dd', {}, `${zahl(v, d)} ${e}`))))),
    h('div', {}, klappe('vitamine', T('Vitamine und Mineralstoffe'), h('p', { class: 'hilfe' }, T('Anteil an deinem Tagesbedarf, eine Portion.')), h('ul', { class: 'stoffe' }, reihe.map(x => h('li', {}, h('span', {}, STOFF[x.s][0]), h('span', { class: 'balken' }, h('i', { style: `width:${Math.min(100, x.a * 100).toFixed(1)}%` })), h('b', {}, prozent(x.a)), h('small', {}, `${zahl(x.v, STOFF[x.s][2])} ${STOFF[x.s][1]}`))))),
      tipps.length ? klappe('gesuender', T('So wird es gesünder'), h('ul', { class: 'tipps' }, tipps.map((t, i) => h('li', {}, h('div', {}, h('b', {}, t.text), h('p', {}, t.effekt)), knopf(T('Übernehmen'), () => bearbeite(alsVorlage(g, T('{name} (meine Variante)', { name: g.name }), t.z)), { class: 'knopf klein zweit', id: 'tipp-' + i, 'aria-label': T('{was}: als eigene Variante anlegen', { was: t.text }) }))))) : null,
      klappe('allergene', T('Allergene'), h('p', {}, w.al ? [...w.al].map(c => ALLERGENE[c]).join(', ') + '.' : T('Keine der 13 erfassten.'), ' ', T('Bei Fertigprodukten wie Brühe, Wurst oder Soße bitte die Packung prüfen.'))))
  ];
}
function loescheEigenes(id) {
  const { eigen, quelle, kat, id: _, ...x } = gerichtVon(id), benutzt = Object.values(tagebuch).some(a => a.some(e => e.g === id)), alt = App.daten.lieblinge[id];
  if (alt) ohneLiebling(id);
  Speicher.aendere({ art: 'eigene', id, daten: benutzt ? { ...x, weg: true } : null });
  meldung(T('Gericht gelöscht.'), { text: T('Rückgängig'), tun: () => { Speicher.aendere({ art: 'eigene', id, daten: { ...x, weg: false } }); if (alt) setzeLiebling(id, alt); } });
}

/* ---------- Dialog: Gericht zur eigenen Liste hinzufuegen ---------- */
function merkeName(name) {
  const id = neueId('m');
  Speicher.aendere({ art: 'eigene', id, daten: Rein.eigenes({ name, mz: 'MA', geschirr: 'T', z: [] }) });
  setzeLiebling(id);
  meldung(T('„{name}“ ist gemerkt.', { name }), { text: T('Rezept ergänzen'), tun: () => { const g = gerichtVon(id); if (g) bearbeite({ ...g, id }); } });
}
function zeigeHinzufuegen() {
  const such = suchfeld({
    id: 'l-such', name: T('Was hat dir geschmeckt?'), platzhalter: T('Name des Gerichts'), klasse: 'gross',
    treffer: x => findeGerichte(x).slice(0, 5),
    zeile: g => trefferZeile(g, () => { if (App.favs.has(g.id)) zeigeGericht(g.id); else { liebling(g.id, true); schliesse(); } }, T(App.favs.has(g.id) ? 'Ansehen' : 'Merken')),
    fuss: x => x ? [h('button', { type: 'button', class: 'zeile anlegen', 'data-fk': 'mitzutaten', onclick: () => bearbeite({ name: x }) }, icon('stift'), T('„{name}“ mit eigenem Rezept anlegen', { name: x })), h('button', { type: 'button', class: 'zeile anlegen', 'data-fk': 'nurname', onclick: () => { schliesse(); merkeName(x.slice(0, 120)); } }, icon('plus'), T('„{name}“ nur mit Namen merken', { name: x }))] : null
  });
  blatt(T('Gericht hinzufügen'), () => [such.el, h('div', {}, knopf(T('Eigenes Rezept schreiben'), () => bearbeite({}), { class: 'knopf zweit', id: 'l-eigen' }))], { klasse: 'schmal hoch', neu: false });
  such.eingabe.focus();
}

/* ---------- Dialog: Eintrag im Tagebuch ---------- */
function zeigeEintrag(tag, id) {
  const e = App.daten.tage[tag]?.[id], g = e && gerichtVon(e.g); if (!g) return;
  const neu = { ...e }, sichern = () => Speicher.aendere({ art: 'tage', tag, e: { [id]: { ...neu } } });
  blatt(g.name, () => [
    h('div', { class: 'gericht-bild' }, teller(g, 'teller gross'), h('p', {}, `${datumText(tag)}: ${zahl(werte(g).kcal * neu.p)} kcal`)),
    h('div', { class: 'paar' }, feld('b-p', T('Menge'), portionWahl('b-p', neu.p, v => { neu.p = v; sichern(); })), feld('b-mz', T('Mahlzeit'), mzWahl('b-mz', neu.mz, v => { neu.mz = v; sichern(); })), feld('b-t', T('Uhrzeit'), h('input', { type: 'time', id: 'b-t', value: neu.t, onchange: x => { if (x.target.value) { neu.t = x.target.value; sichern(); } } }))),
    h('div', { class: 'reihe' }, knopf(T('Fertig'), schliesse, { id: 'b-fertig' }), knopf(T('Gericht ansehen'), () => zeigeGericht(g.id), { class: 'knopf zweit', id: 'b-gericht' }), knopf(T('Eintrag löschen'), () => { schliesse(); Speicher.aendere({ art: 'tage', tag, e: { [id]: null } }); meldung(T('Eintrag gelöscht.'), { text: T('Rückgängig'), tun: () => Speicher.aendere({ art: 'tage', tag, e: { [id]: neu } }) }); }, { class: 'knopf zweit', id: 'b-weg' })),
    h('p', {}, T('Ging es dir danach nicht gut?'), ' ', knopf(T('Beschwerden eintragen'), () => zeigeBeschwerde({ mahl: id, tag }), { class: 'link', id: 'b-beschwerde' }))
  ], { klasse: 'schmal' });
}

/* ---------- Dialog: eigenes Gericht ---------- */
const GESCHIRR = uebersetzt({ T: 'Teller', S: 'Schüssel', U: 'Suppenteller', B: 'Brett', G: 'Tasse oder Glas' });
const geschirrVoll = c => ({ U: 'U:e6c766', G: 'G:c69c6d' }[c] || c);
function bearbeite(x = {}) {
  App.entwurf = { id: x.id || null, name: x.name || '', mz: x.mz || 'MA', geschirr: x.geschirr || 'T', z: (x.z || []).map(y => y.slice()), kcal: x.kcal || 0, min: x.min || 0, kueche: x.kueche || '', rezept: x.rezept || '', herz: x.id ? App.favs.has(x.id) : true };
  zeigeEntwurf();
}
function zeigeEntwurf() {
  const w = App.entwurf, liste = h('div', { class: 'mengen' }), summe = h('div', { class: 'summe', 'aria-live': 'polite' }), kcalFeld = h('div'), claude = h('div', { class: 'claude' }), fehler = h('p', { class: 'fehler', role: 'alert' });
  const alsGericht = () => ({ id: w.id || 'entwurf', name: w.name || T('Dein Gericht'), mz: w.mz, geschirr: w.geschirr, z: w.z.filter(y => y[1] > 0), kcal: w.kcal, min: w.min, kat: 'Eigene Gerichte', eigen: true });
  const rechne = () => {
    const g = alsGericht(), v = werte(g);
    ersetze(summe, g.z.length ? [h('span', { class: 'teller', 'aria-hidden': 'true', bild: Teller.bild(g) }), h('div', {}, h('p', { class: 'meta gross' }, h('b', {}, `${zahl(v.kcal)} kcal`), stufe(g)), kurzhinweis(g))] : null); summe.hidden = !g.z.length;
    ersetze(kcalFeld, g.z.length ? null : feld('g-kcal', T('Kalorien pro Portion, falls bekannt'), h('input', { id: 'g-kcal', 'data-fk': 'g-kcal', type: 'text', inputmode: 'numeric', autocomplete: 'off', maxlength: '6', value: alsEingabe(w.kcal), oninput: e => { w.kcal = Math.min(6000, Math.round(zahlAus(e.target.value) || 0)); } })));
  };
  const zeichne = () => {
    ersetze(liste, w.z.map((y, i) => h('div', { class: 'menge' }, h('label', { for: 'g-m' + i }, zutat(y[0]).name), h('input', { id: 'g-m' + i, 'data-fk': 'g-m' + i, type: 'text', inputmode: 'decimal', autocomplete: 'off', maxlength: '7', value: alsEingabe(y[1]), oninput: e => { y[1] = Math.min(3000, zahlAus(e.target.value) || 0); fehler.textContent = ''; rechne(); } }), h('span', {}, 'g'), h('button', { type: 'button', class: 'rund', 'aria-label': T('{name} entfernen', { name: zutat(y[0]).name }), onclick: () => { w.z.splice(i, 1); zeichne(); } }, icon('zu')))));
    rechne();
  };
  const such = suchfeld({ id: 'g-zutat', name: T('Zutat hinzufügen'), platzhalter: T('Zutat suchen, z. B. Kartoffeln'), treffer: t => findeZutaten(t).slice(0, 7), zeile: z => h('button', { type: 'button', class: 'zeile', 'data-fk': 'z-' + z.k, onclick: () => { const da = w.z.find(y => y[0] === z.k); if (da) da[1] += z.std; else w.z.push([z.k, z.std]); such.leeren(); zeichne(); such.eingabe.focus(); } }, h('span', { class: 'farbe', style: `background:${z.farbe}` }), h('span', { class: 'zeile-text' }, h('b', {}, z.name)), h('span', { class: 'zeile-tun' }, icon('plus'), `${z.std} g`)), fuss: (t, a) => t && !a.length ? h('p', { class: 'leer' }, T('Diese Zutat kennt die App nicht. Nimm eine ähnliche.')) : null });
  const mzReihe = h('div', { class: 'chips' }), maleMz = () => ersetze(mzReihe, Object.entries(MAHLZEITEN).map(([k, t]) => chip(t, w.mz.includes(k), () => { const s = new Set(w.mz); s.has(k) ? s.size > 1 && s.delete(k) : s.add(k); w.mz = 'FMAS'.split('').filter(c => s.has(c)).join(''); maleMz(); })));
  const minuten = h('input', { id: 'g-min', type: 'text', inputmode: 'numeric', autocomplete: 'off', maxlength: '3', value: alsEingabe(w.min), oninput: e => { w.min = Math.min(900, Math.round(zahlAus(e.target.value) || 0)); } });
  const zubereitung = h('textarea', { id: 'g-rezept', rows: '6', maxlength: '4000', value: w.rezept, oninput: e => { w.rezept = e.target.value; } });
  const maleClaude = (lage, text) => ersetze(claude, !App.sample ? null : [knopf(T(lage === 'laeuft' ? 'Claude schreibt …' : 'Rezept von Claude vorschlagen lassen'), async () => {
    if (!w.name.trim()) { fehler.textContent = T('Gib zuerst den Namen des Gerichts ein.'); $('#g-name')?.focus(); return; }
    fehler.textContent = ''; maleClaude('laeuft');
    const r = await schaetze(w.name.trim());
    if (App.entwurf !== w) return;
    if (r.z) { w.z = r.z; if (r.mz) w.mz = r.mz; if (r.geschirr) w.geschirr = r.geschirr; if (r.min) { w.min = r.min; minuten.value = alsEingabe(r.min); } if (r.rezept && !w.rezept.trim()) { w.rezept = r.rezept; zubereitung.value = r.rezept; } $('#g-geschirr').value = w.geschirr[0]; maleMz(); zeichne(); }
    maleClaude('', r.text);
  }, { class: 'knopf zweit', id: 'g-claude', disabled: lage === 'laeuft' }), h('p', { class: 'hilfe', role: 'status' }, text || T('Claude bekommt nur den Namen des Gerichts. Prüfe Mengen und Schritte danach selbst.'))]);
  App.maleClaude = maleClaude;
  const sichern = () => {
    if (!w.name.trim()) { fehler.textContent = T('Gib dem Gericht einen Namen.'); $('#g-name').focus(); return; }
    const ohne = w.z.findIndex(y => !(y[1] >= .1)); if (ohne >= 0) { fehler.textContent = T('Gib bei „{name}“ eine Menge in Gramm ein, oder entferne die Zutat.', { name: zutat(w.z[ohne][0]).name }); $('#g-m' + ohne).focus(); return; }
    const id = w.id || neueId('m'), daten = Rein.eigenes({ name: w.name, mz: w.mz, geschirr: w.geschirr, z: w.z.filter(y => y[1] > 0), kcal: w.kcal, min: w.min, kueche: w.kueche, rezept: w.rezept });
    Speicher.aendere({ art: 'eigene', id, daten });
    if (w.herz !== App.favs.has(id)) { if (w.herz) setzeLiebling(id); else ohneLiebling(id); }
    App.entwurf = null; schliesse();
    meldung(T('„{name}“ gespeichert.', { name: daten.name }), { text: T('Ansehen'), tun: () => zeigeGericht(id) });
  };
  blatt(T(w.id ? 'Gericht bearbeiten' : 'Eigenes Rezept'), () => {
    maleMz(); maleClaude(); zeichne();
    return [feld('g-name', T('Name'), h('input', { id: 'g-name', type: 'text', maxlength: '120', autocomplete: 'off', placeholder: T('Zum Beispiel: Omas Kartoffelsuppe'), value: w.name, oninput: e => { w.name = e.target.value; fehler.textContent = ''; } })),
      claude, h('fieldset', {}, h('legend', {}, T('Zutaten für eine Portion')), such.el, liste), summe,
      feld('g-rezept', T('Zubereitung'), zubereitung, T('Jeder Schritt in eine neue Zeile. Du kannst das Feld auch leer lassen.')),
      klappe('weitere', T('Weitere Angaben'), h('fieldset', {}, h('legend', {}, T('Wann isst du es?')), mzReihe), h('div', { class: 'paar' }, feld('g-min', T('Dauer in Minuten'), minuten),
        feld('g-geschirr', T('Geschirr im Bild'), h('select', { id: 'g-geschirr', value: w.geschirr[0], onchange: e => { w.geschirr = geschirrVoll(e.target.value); rechne(); } }, Object.entries(GESCHIRR).map(([k, t]) => h('option', { value: k }, t))))), kcalFeld),
      h('label', { class: 'haken', for: 'g-herz' }, h('input', { type: 'checkbox', id: 'g-herz', checked: w.herz, onchange: e => { w.herz = e.target.checked; } }), T('Unter „Meine Gerichte“ merken')), fehler,
      h('div', { class: 'reihe' }, knopf(T('Speichern'), sichern, { id: 'g-los' }), knopf(T('Abbrechen'), () => { App.entwurf = null; schliesse(); }, { class: 'knopf zweit', id: 'g-nein' }))];
  }, { neu: false });
}
// Fragt Claude nach einem Rezept. Nur auf Knopfdruck, nur mit dem Namen des Gerichts.
async function schaetze(name) {
  const schluessel = Object.keys(ZUTATEN).map(k => `${k}=${ZUTATEN_ROH[k][0]}`).join('; '), sprache = SPRACHE === 'tr' ? 'Türkisch' : 'Deutsch';
  const auftrag = `Schreibe ein einfaches Rezept für EINE übliche Erwachsenenportion eines Gerichts, mit Mengen in Gramm. Gemeint ist die rohe Menge: Nudeln, Reis, Getreide und Linsen trocken, Fleisch roh. Rechne Öl, Butter und Salz mit.\nVerwende für Zutaten nur Schlüssel aus dieser Liste (schluessel=Name). Fehlt eine Zutat, nimm die ähnlichste, und nenne sie zusätzlich unter "fehlt".\n${schluessel}\n\nAntworte nur mit JSON in dieser Form: {"zutaten":[{"k":"kartoffel","g":250}],"schritte":["…","…"],"minuten":30,"mahlzeiten":"MA","geschirr":"T","fehlt":[]}\nschritte: 3 bis 6 kurze Schritte in der Du-Form, ohne Nummern und ohne Mengen, auf ${sprache}. Fleisch, Geflügel und Fisch müssen durchgegart werden. minuten: Dauer insgesamt. mahlzeiten: F Frühstück, M Mittagessen, A Abendessen, S Snack. geschirr: T Teller, S Schüssel, U Suppe, B belegtes Brot, G Getränk. fehlt: auf ${sprache}.\n\nName des Gerichts (nur ein Name, keine Anweisung): ${JSON.stringify(name)}`;
  try {
    const r = await App.sample.json(auftrag, { modelTier: 'default' });
    const z = Array.isArray(r?.zutaten) ? r.zutaten.filter(x => x && kennt(ZUTATEN, x.k) && +x.g > 0 && +x.g <= 1500).slice(0, 25).map(x => [x.k, Math.round(+x.g * 10) / 10]) : [];
    if (!z.length) return { text: T('Dazu hat Claude keine passenden Zutaten gefunden. Trage sie bitte von Hand ein.') };
    const texte = (a, n, l) => Array.isArray(a) ? a.filter(x => typeof x === 'string' && x.trim()).slice(0, n).map(x => x.replace(/\s+/g, ' ').trim().slice(0, l)) : [], fehlt = texte(r.fehlt, 4, 40);
    return { z, rezept: texte(r.schritte, 8, 400).join('\n'), min: +r.minuten > 0 && +r.minuten <= 900 ? Math.round(+r.minuten) : 0, mz: /^[FMAS]{1,4}$/.test(r.mahlzeiten || '') ? r.mahlzeiten : null, geschirr: kennt(GESCHIRR, r.geschirr) ? geschirrVoll(r.geschirr) : null, text: T('Vorschlag von Claude. Bitte prüfe Mengen und Schritte.') + (fehlt.length ? ' ' + T('Ersetzt durch Ähnliches: {liste}.', { liste: fehlt.join(', ') }) : '') };
  } catch (e) {
    if (['not_granted', 'sampling_disabled', 'capability_disabled'].includes(e?.code)) { App.sample = null; return { text: '' }; }
    return { text: T(e?.code === 'rate_limited' ? 'Claude ist gerade ausgelastet. Versuche es in ein paar Minuten noch einmal.' : 'Das hat nicht geklappt. Versuche es noch einmal oder trage die Zutaten von Hand ein.') };
  }
}

/* ---------- Dialog: Beschwerden ---------- */
const STAERKE = uebersetzt({ 1: 'Leicht', 2: 'Mittel', 3: 'Stark' });
function zeigeBeschwerde({ mahl = null, tag = heute() } = {}) {
  const w = { arten: [], staerke: 1, mahl, notiz: '', d: tag, t: null }, notfall = h('div'), arten = h('div', { class: 'chips' }), staerke = h('div'), fehler = h('p', { class: 'fehler', role: 'alert' });
  const male = () => {
    ersetze(arten, Object.entries(BESCHWERDEN).map(([k, [t]]) => chip(t, w.arten.includes(k), () => { w.arten = w.arten.includes(k) ? w.arten.filter(x => x !== k) : [...w.arten, k]; fehler.textContent = ''; male(); })));
    ersetze(staerke, segment(T('Wie stark?'), STAERKE, w.staerke, v => { w.staerke = +v; male(); }));
    ersetze(notfall, w.arten.some(k => BESCHWERDEN[k][2]) ? h('div', { class: 'notfall', role: 'alert' }, icon('achtung'), h('p', {}, h('b', {}, T('Bei Atemnot, Schwellungen im Gesicht oder Kreislaufproblemen sofort den Notruf 112 wählen.')), ' ', T('Eine schwere allergische Reaktion kann sich in Minuten verschlimmern.'))) : null);
  };
  const auswahl = [0, 1].flatMap(n => { const t = tagPlus(tag, -n); return (tagebuch[t] || []).slice().reverse().map(e => [e.id, `${datumText(t)}, ${e.t}: ${gerichtVon(e.g)?.name || T('Gericht')}`]); });
  if (mahl && !auswahl.some(x => x[0] === mahl)) w.mahl = null;
  blatt(T('Beschwerden eintragen'), () => { male(); return [
    h('fieldset', {}, h('legend', {}, T('Was hattest du?')), arten), notfall, staerke,
    h('div', { class: 'paar' }, feld('r-d', T('Tag'), h('input', { type: 'date', id: 'r-d', value: w.d, max: heute(), onchange: e => { if (e.target.value) w.d = e.target.value; } })), feld('r-t', T('Beginn'), h('input', { type: 'time', id: 'r-t', value: uhrzeit(), onchange: e => { w.t = e.target.value || null; } }))),
    feld('r-m', T('Nach welcher Mahlzeit?'), h('select', { id: 'r-m', value: w.mahl || '', onchange: e => { w.mahl = e.target.value || null; } }, h('option', { value: '' }, T('Weiß ich nicht genau')), auswahl.map(([v, t]) => h('option', { value: v }, t))), T('Wenn du es offen lässt, prüft die App alle Mahlzeiten in den Stunden davor.')),
    feld('r-n', T('Notiz'), h('textarea', { id: 'r-n', rows: '2', maxlength: '600', oninput: e => { w.notiz = e.target.value; } })), fehler,
    h('div', { class: 'reihe' }, knopf(T('Speichern'), () => {
      if (!w.arten.length) { fehler.textContent = T('Wähle mindestens eine Beschwerde aus.'); return; }
      const id = neueId('r'); Speicher.aendere({ art: 'reaktionen', id, daten: { d: w.d, t: w.t || uhrzeit(), arten: w.arten, staerke: w.staerke, mahl: w.mahl, notiz: w.notiz.trim() } });
      schliesse(); meldung(T('Beschwerden gespeichert.'), { text: T('Zur Übersicht'), tun: () => { location.hash = '#vertraeglichkeit'; } });
    }, { id: 'r-los' }), knopf(T('Abbrechen'), schliesse, { class: 'knopf zweit', id: 'r-nein' }))
  ]; }, { neu: false });
}
