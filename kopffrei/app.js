// Kopffrei: Oberfläche. Rechnen steckt in logik.js, Speichern in wecker.js, der Push-Dienst in push.js.
import * as L from './logik.js';
import * as P from './push.js';

const $ = s => document.querySelector(s);
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const app = $('#app'), dialog = $('#dialog'), meldung = $('#meldung');
const heute = () => L.tagText(new Date());
const FASSUNG = 4;                                // zusammen mit VERSION in sw.js hochzählen
const KURZ = { day: 'numeric', month: 'short' };

let stand = L.leer();
let speicherOk = true, pushAn = null;             // pushAn: true = weckt auch bei geschlossener App
let gezeigterTag = heute();                       // damit um Mitternacht neu gezeichnet wird
let notenTag = heute(), modus = 'eintragen', zeitraum = 'halbjahr', nurOffene = false;
let planOffen = false, pinsel = null;             // Stundenplan bearbeiten, gewählte Klasse

// ---------- Speichern ----------
const kanal = 'BroadcastChannel' in self ? new BroadcastChannel('kopffrei') : null;
async function laden() {
  const roh = await self.Wecker.lesen('stand');
  stand = roh ? L.pruefen(roh) : L.leer();
}
async function sichern() {
  pushAbgleich();
  try {
    await self.Wecker.speichern(stand, L.weckliste(stand, Date.now()));
    kanal?.postMessage('neu');
  } catch (e) {
    speicherOk = false; zeichnen();
    sagen('Das konnte nicht gespeichert werden. Ist der Speicher des Geräts voll?');
  }
}
// Jede Änderung läuft hier durch. Mit Text gibt es eine Meldung samt Rückgängig.
function aendern(tun, text) {
  const vorher = text && structuredClone(stand);
  schweigen();
  tun(stand);
  zeichnen(); sichern();
  if (text) sagen(text, () => { stand = vorher; zeichnen(); sichern(); });
}

// ---------- Meldung am unteren Rand ----------
let meldungWeg;
function schweigen() {
  clearTimeout(meldungWeg);
  if (!meldung.hidden && meldung.matches('[popover]')) try { meldung.hidePopover(); } catch {}
  meldung.hidden = true;
}
function sagen(text, zurueck, bleibt) {
  schweigen();
  meldung.innerHTML = `<p>${esc(text)}</p><button type="button">${zurueck ? 'Rückgängig' : 'Schließen'}</button>`;
  meldung.querySelector('button').onclick = () => { schweigen(); zurueck?.(); };
  meldung.hidden = false;
  try { meldung.showPopover(); } catch {}
  if (!bleibt) meldungWeg = setTimeout(schweigen, zurueck ? 9000 : 6000);
}

// ---------- Benachrichtigungen ----------
let registrierung = null, pushKette = Promise.resolve(), pushFehler = '', pushVersuch = 0;
let bestaetigt = { zeiten: null, am: 0 }, unterwegs = null;   // was der Dienst sicher weiß, was gerade gesendet wird
const weckzeiten = () => [...new Set(L.weckliste(stand, Date.now()).map(e => e.zeit).filter(z => z > Date.now()))].slice(0, 200);
// Läuft ohne Verzögerung los: Am Handy friert die App ein, sobald sie geschlossen wird.
// Mehrere Aufrufe kommen nacheinander dran, unveränderte Zeiten werden nicht noch einmal gesendet.
function pushAbgleich() {
  if (P.erlaubnis() !== 'granted' || !speicherOk) return Promise.resolve(false);
  return pushKette = pushKette.then(async () => {
    const zeiten = weckzeiten(), text = zeiten.join(), vorher = pushAn;
    if (zeiten.length) merk('abgemeldet', ''); else if (merk('abgemeldet')) return false;
    if (pushAn && bestaetigt.zeiten === text && Date.now() - bestaetigt.am < 864e5) return true;
    unterwegs = text; pushVersuch = Date.now();
    try { await P.abgleichen(zeiten); pushAn = true; pushFehler = ''; bestaetigt = { zeiten: text, am: Date.now() }; }
    catch (e) { pushAn = false; pushFehler = e.message; }
    unterwegs = null;
    if (vorher !== pushAn && location.hash === '#mehr') zeichnen();
    return pushAn;
  });
}
async function erlaubnisHolen() {
  if (P.erlaubnis() !== 'default') return P.erlaubnis();
  const e = await Notification.requestPermission();
  if (e === 'granted') { merk('abgemeldet', ''); pushAbgleich(); zeichnen(); }
  return e;
}
// Solange die App offen ist, prüft sie selbst. Der Push-Dienst übernimmt, wenn sie zu ist.
async function pruefeFaellige() {
  if (heute() !== gezeigterTag) {
    if (notenTag === gezeigterTag) notenTag = heute();
    gezeigterTag = heute(); zeichnen();
  }
  // Wenn es klingelt, wechselt der Vorschlag auf der Startseite von selbst
  if (['', '#', '#heute'].includes(location.hash) && dranText(L.jetztDran(stand, new Date())) !== gezeigterDran) zeichnen();
  if (pushAn === false && !document.hidden && Date.now() - pushVersuch > 30000 && weckzeiten().length) pushAbgleich();
  const system = P.erlaubnis() === 'granted' && registrierung;
  if (!speicherOk || (!system && document.hidden)) return;
  const neu = await self.Wecker.faellige().catch(() => []);
  if (!neu.length) return;
  if (system) for (const e of neu) self.Wecker.zeigen(registrierung, e).catch(() => {});
  if (!document.hidden) sagen(neu.map(e => e.titel).join(' · '), null, true);
}
// Nur was schiefgehen kann, steht schon beim Eintragen da
function weckProblem(zeit) {
  if (zeit === null) return '';
  if (zeit <= Date.now()) return 'Dieser Zeitpunkt ist schon vorbei.';
  const s = P.erlaubnis();
  if (s === 'fehlt') return P.istIPhone() && !P.istInstalliert() ? 'Meldet sich erst, wenn Kopffrei auf dem Home-Bildschirm liegt.' : 'Dieser Browser kann nicht benachrichtigen.';
  return s === 'denied' ? 'Benachrichtigungen sind im Browser gesperrt.' : '';
}
function weckHinweis(zeit) {
  const d = new Date(zeit), amTag = L.tagText(d) === heute() ? {} : { weekday: 'short', ...KURZ };
  return weckProblem(zeit) || `Meldet sich ${L.tagText(d) === heute() ? 'um ' : ''}${d.toLocaleString('de-DE', { ...amTag, hour: '2-digit', minute: '2-digit' })}.`;
}

// ---------- Bausteine ----------
const kopf = (titel, satz = '', rechts = '', davor = '') => `<header class="kopf ${davor ? '' : 'flach'}">${davor}<div><h1 class="${titel.length > 10 ? 'lang' : ''}">${titel}</h1>${satz ? `<p>${satz}</p>` : ''}</div>${rechts}</header>`;
const knopf = (a, text, art = '', mehr = '') => `<button type="button" class="${art || 'knopf'}" data-a="${a}" id="k-${a}" ${mehr}>${text}</button>`;
const leer = (text, mehr = '') => `<div class="flaeche leer">${text}${mehr}</div>`;
// Je näher, desto einfacher: Morgen, Donnerstag, 14. Jan.
function kurzTag(tag) {
  const n = L.tageBis(tag, heute());
  return n === 0 ? 'heute' : n === 1 ? 'morgen' : L.zeigeTag(tag, n > 1 && n < 7 ? { weekday: 'long' } : KURZ);
}
const gross = w => w[0].toUpperCase() + w.slice(1);
function terminZeile(t, wann) {
  const n = -L.tageBis(t.datum, heute()), spaet = n > 0 && !t.fertig && L.abhakbar(t);
  const klein = [spaet && `<span class="rot">seit ${n === 1 ? 'gestern' : n + ' Tagen'}</span>`, t.art === 'frist' && 'Frist', esc(t.notiz.split('\n')[0])].filter(Boolean).join(', ');
  return `<li class="${t.fertig ? 'fertig' : ''}">${L.abhakbar(t) ? `<label class="haken"><input type="checkbox" data-a="fertig" data-id="${t.id}" id="f-${t.id}" ${t.fertig ? 'checked' : ''} aria-label="${esc(t.titel)} erledigt"></label>` : '<span class="strich"></span>'}
    <button type="button" class="was" data-a="termin" data-id="${t.id}" id="t-${t.id}"><span><b>${esc(t.titel)}</b>${klein ? `<i>${klein}</i>` : ''}</span>${wann ? `<span class="wann">${wann}</span>` : ''}</button></li>`;
}
const mitTag = (t, tag) => `<b>${tag}</b>${t.zeit || ''}`;
const zeilen = (ts, wann) => `<ul class="flaeche zeilen">${ts.map(t => terminZeile(t, wann(t))).join('')}</ul>`;
function listenZeile(l) {
  const da = L.zahlDa(l), n = l.schueler.length, spaet = L.listeOffen(l) && l.frist && l.frist < heute();
  return `<li><a href="#liste-${l.id}" id="l-${l.id}"><span><b>${esc(l.titel)}</b><span class="leise">${esc(L.klasseVon(stand, l.klasse).name)}${l.frist && L.listeOffen(l) ? `, <span class="${spaet ? 'rot' : ''}">bis ${kurzTag(l.frist)}</span>` : ''}</span></span>
    <span class="ring ${da === n ? 'voll' : ''}" style="--teil:${n ? da / n * 100 : 0}%" role="img" aria-label="${da} von ${n}">${da}/${n}</span></a></li>`;
}
const listen = ls => `<ul class="flaeche sammel">${ls.map(listenZeile).join('')}</ul>`;

// ---------- Ansichten ----------
// Höhe der Sonne nach der Uhrzeit: um 6 geht sie auf, um 13 steht sie am höchsten, um 20 Uhr ist sie weg
function sonne() {
  const d = new Date(), hoch = Math.max(0, Math.sin(Math.PI * (d.getHours() + d.getMinutes() / 60 - 6) / 14));
  return `<span class="sonne" style="--stand:${Math.round(-72 + 90 * hoch)}px"></span>`;
}
function ansichtHeute() {
  const h = heute(), u = L.ueberblick(stand, h), jetzt = [...u.ueberfaellig, ...u.heute];
  const neuHier = !stand.klassen.length && !stand.termine.length;
  const alt = (!stand.gesichert || Date.now() - stand.gesichert > 30 * 864e5) && Object.keys(stand.noten).length;
  const plan = L.stundenAm(stand, h), dran = L.jetztDran(stand, new Date()), klassen = plan.length ? [...new Set(plan.map(b => b.klasse))] : stand.klassen;
  gezeigterDran = dranText(dran);
  return kopf(L.zeigeTag(h, { weekday: 'long' }), L.zeigeTag(h, { day: 'numeric', month: 'long' }), knopf('neu', 'Neu', 'knopf neu'), sonne()) + `<div class="inhalt">
    ${neuHier && P.istIPhone() && !P.istInstalliert() ? '<p class="info">Leg Kopffrei zuerst auf den Home-Bildschirm: in Safari auf Teilen tippen.</p>' : ''}
    <div class="spalten"><div>
      ${dran ? `<button type="button" class="dran" data-a="dran" data-id="${dran.klasse.id}" id="k-dran"><span><i>${dranText(dran)}</i><b>${esc(dran.klasse.name)}</b></span><span class="knopf hell">Bewerten</span></button>` : ''}
      ${jetzt.length ? `<section><h2 class="vh">Heute</h2>${zeilen(jetzt, t => t.zeit && t.datum === h ? `<b>${t.zeit}</b>` : '')}</section>` : dran ? '' : `<section>${leer(plan.length ? 'Heute steht nichts an.' : 'Heute ist frei.')}</section>`}
      ${u.demnaechst.length ? `<section><div class="titelzeile"><h2>Demnächst</h2>${u.weitere > 0 ? '<a class="wort" href="#termine">Alle</a>' : ''}</div>${zeilen(u.demnaechst, t => mitTag(t, gross(kurzTag(t.datum))))}</section>` : ''}
    </div><div>
      <section><div class="titelzeile"><h2>Mündlich</h2>${stand.klassen.length ? `<a class="wort" href="#stundenplan">${Object.keys(stand.plan).length ? 'Stundenplan' : 'Stundenplan anlegen'}</a>` : ''}</div>${stand.klassen.length ? `<div class="wahl">${klassen.map(k => { const da = L.bewertetAm(stand, k, h); return `<a href="#klasse-${k.id}" class="${da ? 'bewertet' : ''}">${esc(k.name)}${da ? '<span class="vh">, heute bewertet</span>' : ''}</a>`; }).join('')}</div>` : knopf('klasse', 'Klassenliste eingeben', 'knopf sanft')}</section>
      ${u.listen.length ? `<section><h2>Einsammeln</h2>${listen(u.listen)}</section>` : ''}
      ${alt ? `<section>${knopf('sichern', 'Bewertungen sichern', 'knopf sanft')}</section>` : ''}
    </div></div></div>`;
}

const LAGE = { jetzt: 'Jetzt', gleich: 'Gleich', eben: 'Eben' };
const dranText = d => d ? `${LAGE[d.lage]}, ${d.stunden.length > 1 ? `${d.stunden[0]}. ${d.stunden.length > 2 ? 'bis' : 'und'} ${d.stunden.at(-1)}.` : d.stunden[0] + '.'} Stunde` : '';
let gezeigterDran = '';
// Der Reiter „Mündlich“ öffnet die Klasse, die laut Stundenplan dran ist. Danach steht die Klasse fest in der Adresse,
// damit sie nicht mitten im Bewerten wechselt, wenn es klingelt.
function vorschlagen() {
  if (location.hash !== '#muendlich') return;
  const d = L.jetztDran(stand, new Date()), k = d?.klasse || L.klasseVon(stand, merk('klasse')) || stand.klassen[0];
  if (d) { modus = 'eintragen'; notenTag = heute(); }
  if (k) history.replaceState(null, '', '#klasse-' + k.id);
}
function ansichtMuendlich(id) {
  const k = L.klasseVon(stand, id) || L.klasseVon(stand, merk('klasse')) || stand.klassen[0];
  if (!k) return kopf('Mündlich') + `<div class="inhalt">${leer('Noch keine Klasse', knopf('klasse', 'Klassenliste eingeben'))}</div>`;
  merk('klasse', k.id);
  const d = L.jetztDran(stand, new Date());
  return kopf(stand.klassen.length > 1 ? 'Mündlich' : esc(k.name), d?.klasse === k ? dranText(d) : '', knopf('klasse', 'Bearbeiten', 'wort', `data-id="${k.id}" aria-label="Klasse bearbeiten"`)) + `<div class="inhalt schmal"><div class="oben">
    ${stand.klassen.length > 1 ? `<nav class="wahl" aria-label="Klasse">${stand.klassen.map(x => `<a href="#klasse-${x.id}" ${x === k ? 'aria-current="page"' : ''}>${esc(x.name)}</a>`).join('')}</nav>` : ''}
    <div class="schalter" role="group" aria-label="Ansicht">${[['eintragen', 'Eintragen'], ['uebersicht', 'Übersicht']].map(([m, t]) => `<button type="button" data-a="modus" data-m="${m}" id="m-${m}" aria-pressed="${modus === m}">${t}</button>`).join('')}</div></div>
    ${!k.schueler.length ? leer('Noch keine Namen', knopf('klasse', 'Namen eintragen', 'knopf', `data-id="${k.id}"`)) : modus === 'eintragen' ? eintragen(k) : uebersicht(k)}</div>`;
}
const skala = (sid, name, tag, w) => `<div class="skala" role="group" aria-label="${esc(name)}">${L.WERTE.map(x =>
  `<button type="button" data-a="note" data-s="${sid}" data-d="${tag}" data-w="${x.w}" id="n-${sid}-${tag}-${x.w}" aria-pressed="${w === x.w}" aria-label="${x.name}">${x.z}</button>`).join('')}</div>`;
function eintragen(k) {
  const offen = k.schueler.some(s => stand.noten[s.id]?.[notenTag] === undefined), h = heute(), n = L.tageBis(notenTag, h);
  return `<div class="flaeche"><div class="tagwahl"><button type="button" class="wort" data-a="tag" data-n="-1" id="tag-z">Vortag</button>
      <label class="tagfeld"><span>${n > -2 ? gross(L.relativ(notenTag, h)) : L.zeigeTag(notenTag, { weekday: 'short', ...KURZ })}</span><input type="date" id="tag" aria-label="Tag" value="${notenTag}" max="${h}"></label>
      ${notenTag < h ? '<button type="button" class="wort" data-a="tag" data-n="1" id="tag-v">Folgetag</button>' : '<span></span>'}</div>
    <ul class="reihe">${k.schueler.map(s => `<li><button type="button" class="name" data-a="schueler" data-s="${s.id}" id="s-${s.id}">${esc(s.name)}</button>${skala(s.id, s.name, notenTag, stand.noten[s.id]?.[notenTag])}</li>`).join('')}</ul></div>
    <div class="mitte">${offen ? knopf('rest', 'Rest neutral', 'knopf sanft', `data-id="${k.id}"`) : ''}${knopf('liste', 'Liste zum Abhaken', 'knopf sanft')}</div>`;
}
const spanne = () => zeitraum === 'halbjahr' ? L.halbjahr(heute()) : zeitraum === 'schuljahr' ? L.schuljahr(heute()) : { name: 'Gesamter Zeitraum' };
const zeichenKlasse = w => w > 0 ? 'p' : w < 0 ? 'm' : 'n';
const mittel = m => `<span class="mittel ${zeichenKlasse(L.tendenz(m).w)}">${L.mittelText(m)}</span>`;
function uebersicht(k) {
  const z = spanne(), h = heute();
  return `<div class="oben"><select id="zeitraum" aria-label="Zeitraum">${[['halbjahr', L.halbjahr(h).name], ['schuljahr', L.schuljahr(h).name], ['alles', 'Gesamter Zeitraum']].map(([v, t]) => `<option value="${v}" ${v === zeitraum ? 'selected' : ''}>${t}</option>`).join('')}</select></div>
    <ul class="flaeche reihe">${L.auswertung(stand, k, z).map(s => { const v = s.verlauf.slice(-12); return `<li><button type="button" class="zelle" data-a="schueler" data-s="${s.id}" id="s-${s.id}"><b>${esc(s.name)}</b>
      ${v.length ? `<span class="verlauf" role="img" aria-label="${v.map(e => L.wert(e.w).name).join(', ')}">${v.map(e => `<i class="${zeichenKlasse(e.w)}" style="--w:${e.w}"></i>`).join('')}</span>` : ''}</button>${v.length ? mittel(s.mittel) : ''}</li>`; }).join('')}</ul>`;
}

function ansichtPlan() {
  if (!stand.klassen.length) return kopf('Stundenplan') + `<div class="inhalt">${leer('Zuerst die Klassen', knopf('klasse', 'Klassenliste eingeben'))}</div>`;
  const nochLeer = !Object.keys(stand.plan).length;
  if (nochLeer) planOffen = true;
  if (!L.klasseVon(stand, pinsel)) pinsel = stand.klassen[0].id;
  const w = new Date().getDay(), d = L.jetztDran(stand, new Date());
  const letzte = planOffen ? stand.zeiten.length : Math.max(...Object.keys(stand.plan).map(f => +f.split('-')[1]));
  const feld = (t, n) => {
    const f = `${t + 1}-${n}`, k = L.klasseVon(stand, stand.plan[f]), dran = t + 1 === w && d?.lage === 'jetzt' && d.stunden.includes(n);
    if (!k && !planOffen) return '<td></td>';
    return `<td><button type="button" data-a="feld" data-f="${f}" id="p-${f}" class="${k ? 'f' + k.farbe : ''} ${dran ? 'laeuft' : ''}" aria-label="${L.TAGE[t]}, ${n}. Stunde, ${k ? esc(k.name) : 'frei'}"><span>${k ? esc(k.name) : ''}</span></button></td>`;
  };
  return kopf('Stundenplan', '', knopf('plan', planOffen ? 'Fertig' : 'Ändern', 'wort')) + `<div class="inhalt schmal">
    ${planOffen ? `<div class="oben">${nochLeer ? '<p class="tipp">Klasse wählen, dann ihre Stunden antippen.</p>' : ''}<div class="wahl pinsel" role="group" aria-label="Klasse">${stand.klassen.map(k => `<button type="button" class="f${k.farbe}" data-a="pinsel" data-id="${k.id}" id="q-${k.id}" aria-pressed="${k.id === pinsel}">${esc(k.name)}</button>`).join('')}${knopf('klasse', 'Neue Klasse', 'wort')}</div></div>` : ''}
    <div class="flaeche plan"><table><thead><tr><td></td>${L.TAGE.map((t, i) => `<th scope="col" class="${i + 1 === w ? 'heute' : ''}"><abbr title="${t}">${t.slice(0, 2)}</abbr></th>`).join('')}</tr></thead>
      <tbody>${stand.zeiten.slice(0, letzte).map((z, i) => `<tr><th scope="row"><b>${i + 1}</b><span>${z.von.replace(/^0/, '')}</span></th>${L.TAGE.map((_, t) => feld(t, i + 1)).join('')}</tr>`).join('')}</tbody></table></div>
    ${planOffen ? `<div class="mitte">${knopf('zeiten', 'Uhrzeiten ändern', 'knopf sanft')}</div>` : ''}</div>`;
}

function ansichtListen() {
  const offen = L.ueberblick(stand, heute()).listen, zu = stand.listen.filter(l => !L.listeOffen(l)).reverse();
  if (!stand.klassen.length) return kopf('Listen') + `<div class="inhalt">${leer('Noch keine Klasse', knopf('klasse', 'Klassenliste eingeben'))}</div>`;
  return kopf('Listen', '', knopf('liste', 'Neu', 'knopf neu', 'aria-label="Neue Liste"')) + `<div class="inhalt schmal">
    ${offen.length ? listen(offen) : leer('Nichts offen')}
    ${zu.length ? `<details><summary class="wort">Erledigt</summary>${listen(zu)}</details>` : ''}</div>`;
}
function ansichtListe(id) {
  const l = stand.listen.find(x => x.id === id);
  if (!l) return ansichtListen();
  const k = L.klasseVon(stand, l.klasse), da = L.zahlDa(l), n = l.schueler.length, alle = k.schueler.filter(s => l.schueler.includes(s.id));
  const zeige = nurOffene ? alle.filter(s => !l.da[s.id]) : alle;
  return kopf(esc(l.titel), `${esc(k.name)}${l.frist ? `, bis ${kurzTag(l.frist)}` : ''}`) + `<div class="inhalt">
    <div class="oben"><div style="padding:0 8px"><b class="zahl">${da} von ${n}</b><span class="balken ${da === n ? 'voll' : ''}"><i style="width:${n ? da / n * 100 : 0}%"></i></span></div>
      <div class="schalter" role="group" aria-label="Anzeigen">${[[false, 'Alle'], [true, 'Fehlt noch']].map(([v, t]) => `<button type="button" data-a="offene" data-v="${v}" id="o-${v}" aria-pressed="${nurOffene === v}">${t}</button>`).join('')}</div></div>
    ${zeige.length ? `<ul class="flaeche haken-liste breit">${zeige.map(s => `<li><label><input type="checkbox" data-a="da" data-id="${l.id}" data-s="${s.id}" id="d-${s.id}" ${l.da[s.id] ? 'checked' : ''}><span>${esc(s.name)}</span></label></li>`).join('')}</ul>` : leer(n ? 'Alles da' : 'Niemand auf der Liste')}
    <div class="mitte">${knopf('liste', 'Bearbeiten', 'knopf sanft', `data-id="${l.id}" aria-label="Liste bearbeiten"`)}${da < n ? knopf('schliessen', l.fertig ? 'Wieder öffnen' : 'Abschließen', 'knopf sanft', `data-id="${l.id}"`) : ''}</div></div>`;
}

function ansichtTermine() {
  const h = heute(), alle = [...stand.termine].sort(L.nachZeit);
  const offen = alle.filter(t => t.datum >= h || (L.abhakbar(t) && !t.fertig)), alt = alle.filter(t => !offen.includes(t)).reverse();
  const monate = offen.reduce((m, t) => ((m[t.datum.slice(0, 7)] ??= []).push(t), m), {});
  const tag = t => mitTag(t, L.zeigeTag(t.datum, { weekday: 'short', day: 'numeric' }).replace('.,', ','));
  return kopf('Termine', '', knopf('neu', 'Neu', 'knopf neu')) + `<div class="inhalt schmal">
    ${offen.length ? Object.keys(monate).sort().map(m => `<section><h2>${L.zeigeTag(m + '-01', { month: 'long', ...(m.slice(0, 4) !== h.slice(0, 4) && { year: 'numeric' }) })}</h2>${zeilen(monate[m], tag)}</section>`).join('') : leer('Nichts geplant')}
    ${alt.length ? `<details><summary class="wort">Vergangen</summary>${zeilen(alt.slice(0, 100), t => mitTag(t, L.zeigeTag(t.datum, KURZ)))}</details>` : ''}</div>`;
}

function ansichtMehr() {
  const s = P.erlaubnis(), iphone = P.istIPhone() && !P.istInstalliert();
  // Kurz, solange alles läuft. Mehr Worte nur, wenn etwas zu tun ist.
  const [marke, art, text, tun] = s === 'granted' ? (pushAn === false ? ['Nur bei offener App', 'zu', esc(pushFehler), knopf('probe', 'Noch einmal versuchen', 'knopf sanft')]
      : [pushAn || merk('abgemeldet') ? 'An' : 'Wird eingerichtet', 'an', '', knopf('probe', 'Probe senden', 'knopf sanft')])
    : s === 'denied' ? ['Gesperrt', 'zu', 'Freigeben kannst du sie in den Einstellungen des Browsers.', '']
    : s === 'fehlt' ? ['Aus', 'zu', iphone ? 'In Safari auf Teilen tippen, dann „Zum Home-Bildschirm“ und von dort öffnen.' : 'Dieser Browser kann nicht benachrichtigen.', '']
    : ['Aus', '', '', knopf('erlauben', 'Einschalten')];
  return kopf('Mehr') + `<div class="inhalt schmal">
    <section><div class="titelzeile"><h2>Klassen</h2>${stand.klassen.length ? knopf('klasse', 'Neue Klassenliste', 'wort') : ''}</div>${stand.klassen.length ? `<ul class="flaeche sammel">${stand.klassen.map(k => `<li><button type="button" data-a="klasse" data-id="${k.id}" id="kl-${k.id}"><b>${esc(k.name)}</b><span class="leise">${k.schueler.length}</span></button></li>`).join('')}</ul>` : knopf('klasse', 'Klassenliste eingeben', 'knopf sanft')}</section>
    ${stand.klassen.length ? `<section><a class="flaeche weit zeilenlink" href="#stundenplan"><h2>Stundenplan</h2><span class="marke">${Object.keys(stand.plan).length ? 'Ansehen' : 'Anlegen'}</span></a></section>` : ''}
    <section><div class="flaeche weit"><div class="status"><h2>Benachrichtigungen</h2><span class="marke ${art}">${marke}</span></div>${text ? `<p class="leise">${text}</p>` : ''}${tun ? `<div class="knoepfe">${tun}</div>` : ''}</div></section>
    <section><div class="flaeche weit"><div class="status"><h2>Sicherung</h2><span class="marke ${stand.gesichert ? 'an' : ''}">${stand.gesichert ? gross(L.relativ(L.tagText(new Date(stand.gesichert)), heute())) : 'Noch keine'}</span></div>
      <p class="leise">Alles liegt nur auf diesem Gerät.</p>
      <div class="knoepfe">${knopf('sichern', 'Sichern')}<label class="knopf sanft" for="datei">Einspielen</label><input type="file" id="datei" class="vh" accept=".json,application/json"></div></div></section>
    <section><details><summary class="wort">Datenschutz</summary><p>Kein Konto, keine Werbung, keine Auswertung. Namen, Bewertungen und Titel verlassen dein Gerät nicht, außer du sicherst sie als Datei. Bewahre diese Datei geschützt auf.</p><p>Sind Benachrichtigungen an, speichert ein Dienst bei Supabase in Frankfurt die Push-Adresse deines Browsers und die Uhrzeiten. Zugestellt wird über Apple, Google, Mozilla oder Microsoft. „Alle Daten löschen“ entfernt auch das.</p><p>Ob du Schülerdaten auf diesem Gerät führen darfst, regelt deine Schule.</p></details>
      ${knopf('leeren', 'Alle Daten löschen', 'wort rot', 'data-sicher="Wirklich alles löschen?"')}<p class="hinweis" style="padding:6px 8px">Version ${FASSUNG}</p></section></div>`;
}

// Kleine Merker, die nicht zur Sicherung gehören
function merk(k, w) {
  try { if (w === undefined) return localStorage.getItem('kopffrei-' + k); localStorage.setItem('kopffrei-' + k, w); } catch { return null; }
}

let letzteAnsicht;
function zeichnen() {
  const [, wo, id] = (location.hash.slice(1) || 'heute').match(/^(klasse|liste)-(.+)$/) || [, location.hash.slice(1) || 'heute'];
  const html = { muendlich: ansichtMuendlich, klasse: () => ansichtMuendlich(id), listen: ansichtListen, liste: () => ansichtListe(id), termine: ansichtTermine, mehr: ansichtMehr, stundenplan: ansichtPlan }[wo] || ansichtHeute;
  const reiter = { klasse: 'muendlich', liste: 'listen', stundenplan: 'mehr' }[wo] || (['muendlich', 'listen', 'termine', 'mehr'].includes(wo) ? wo : 'heute');
  const fokus = app.contains(document.activeElement) ? document.activeElement.id : null, auf = !!app.querySelector('details[open]');
  app.innerHTML = (speicherOk ? '' : '<p class="info" style="margin:calc(16px + var(--oben)) var(--luft) 0">Dieser Browser speichert gerade nichts. Eingaben gehen beim Schließen verloren.</p>') + html();
  for (const a of document.querySelectorAll('#leiste a')) a.hash === '#' + reiter ? a.setAttribute('aria-current', 'page') : a.removeAttribute('aria-current');
  if (location.hash === letzteAnsicht) {
    if (auf) app.querySelector('details')?.setAttribute('open', '');
    if (fokus) document.getElementById(fokus)?.focus({ preventScroll: true });
  }
  letzteAnsicht = location.hash;
}
addEventListener('hashchange', () => { nurOffene = planOffen = false; if (dialog.open) dialog.close(); vorschlagen(); zeichnen(); scrollTo(0, 0); app.focus({ preventScroll: true }); });

// ---------- Dialoge ----------
function oeffnen(html, speichern) {
  dialog.innerHTML = `<form method="dialog" novalidate>${html}</form>`;
  const f = dialog.querySelector('form');
  f.onsubmit = e => { e.preventDefault(); if (speichern(f) !== false) dialog.close(); };
  // Beim Bearbeiten soll die Tastatur nicht von selbst aufgehen
  if (!dialog.open) { dialog.showModal(); const h = dialog.querySelector('h2'); h.tabIndex = -1; h.focus(); }
  dialog.scrollTop = 0;
  return f;
}
dialog.addEventListener('click', e => { if (e.target === dialog && !geaendert) dialog.close(); });
let geaendert = false;                            // ein Tipp daneben soll keine Eingaben verwerfen
dialog.addEventListener('input', () => { geaendert = true; });
dialog.addEventListener('close', () => { geaendert = false; dialog.innerHTML = ''; });
const fuss = (weg = '') => `<div class="ab"><button class="knopf" id="speichern">Speichern</button><button type="button" class="wort" data-a="zu">Abbrechen</button>${weg}</div>`;
function fehlt(feld, text) {
  dialog.querySelector('.fehler')?.remove();
  feld.setAttribute('aria-invalid', 'true');
  feld.insertAdjacentHTML('afterend', `<p class="fehler rot klein" role="alert" style="margin-top:6px">${esc(text)}</p>`);
  feld.focus();
  return false;
}

function terminDialog(t) {
  const neu = !t;
  if (neu) {
    const d = new Date(Date.now() + 36e5), spaet = new Date().getHours() >= 21;
    t = { id: L.neueId(), art: 'erinnerung', titel: '', datum: spaet ? L.plusTage(heute(), 1) : L.tagText(d), zeit: spaet ? '07:00' : String(d.getHours()).padStart(2, '0') + ':00', notiz: '', wecker: 'genau', fertig: false };
  }
  let zeitSelbst = !neu, weckerSelbst = !neu;
  const f = oeffnen(`<h2 id="dialog-titel">${neu ? 'Neu' : 'Bearbeiten'}</h2>
    <div class="schalter" role="radiogroup" aria-label="Art">${L.ARTEN.map(([v, n]) => `<label><input type="radio" name="art" value="${v}" ${v === t.art ? 'checked' : ''}>${n}</label>`).join('')}</div>
    <div><label class="vh" for="titel">Titel</label><input class="gross" id="titel" name="titel" maxlength="120" autocomplete="off" placeholder="Was steht an?" value="${esc(t.titel)}"></div>
    <div><div class="zwei"><div class="feld"><label for="datum">Tag</label><input type="date" id="datum" name="datum" value="${t.datum}"></div>
      <div class="feld"><label for="zeit">Uhrzeit</label><input type="time" id="zeit" name="zeit" value="${t.zeit || ''}"></div></div>
      <div class="kurz">${[[1, 'Morgen'], [7, 'In einer Woche']].map(([n, w]) => `<button type="button" data-a="springe" data-n="${n}">${w}</button>`).join('')}<button type="button" data-a="ohnezeit">Ohne Uhrzeit</button></div></div>
    <div class="feld"><label for="wecker">Benachrichtigen</label><select id="wecker" name="wecker"></select><p class="hinweis" id="weckt" aria-live="polite"></p></div>
    <div><label class="vh" for="notiz">Notiz</label><textarea id="notiz" name="notiz" maxlength="1000" rows="1" placeholder="Notiz">${esc(t.notiz)}</textarea></div>
    ${fuss(neu ? '' : `<button type="button" class="wort rot" data-a="termin-weg" data-id="${t.id}">Löschen</button>`)}`, () => {
    const e = lesen();
    if (!e.titel) return fehlt(f.titel, 'Bitte einen Titel eingeben.');
    if (!L.istTag(e.datum)) return fehlt(f.datum, 'Bitte einen Tag wählen.');
    const z = L.weckzeit(e), kommt = z !== null && z > Date.now();
    // Nur wenn sich am Zeitpunkt etwas ändert, zählt der Eintrag als neu gestellt
    if (neu || z !== L.weckzeit(t)) e.seit = Date.now();
    const wort = L.ARTEN.find(a => a[0] === e.art)[1];
    const frage = kommt ? erlaubnisHolen() : Promise.resolve();   // muss direkt im Tipp passieren
    aendern(s => { const i = s.termine.findIndex(x => x.id === e.id); i < 0 ? s.termine.push(e) : s.termine[i] = e; }, `${wort} gespeichert.`);
    if (!kommt) return;
    // Erst wenn der Dienst die Zeit bestätigt hat, wird die Benachrichtigung versprochen
    const p = meldung.querySelector('p'), schreib = t => { if (p.isConnected && !meldung.hidden) p.textContent = t; };
    frage.then(async r => {
      if (r !== 'granted') return schreib(`${wort} gespeichert, aber ohne Benachrichtigung.`);
      if (!pushAn) schreib(`${wort} gespeichert. Einen Moment noch offen lassen.`);
      schreib(await pushAbgleich() ? `${wort} gespeichert. ${weckHinweis(z)}` : `${wort} gespeichert, meldet sich aber nur bei geöffneter App. ${pushFehler}`);
    });
  });
  const lesen = () => ({ ...t, art: f.art.value, titel: f.titel.value.trim(), datum: f.datum.value, zeit: L.istZeit(f.zeit.value) ? f.zeit.value : null, wecker: f.wecker.value, notiz: f.notiz.value.trim() });
  const auffrischen = () => {
    const mit = !!f.zeit.value, wahl = mit ? L.WECKER_MIT_ZEIT : L.WECKER_OHNE_ZEIT, bisher = f.wecker.value || t.wecker;
    const ueblich = { erinnerung: mit ? 'genau' : 'tag', termin: mit ? '60' : 'vortag', frist: mit ? '1440' : 'vortag' }[f.art.value];
    const jetzt = weckerSelbst && wahl.some(w => w[0] === bisher) ? bisher : ueblich;
    f.wecker.innerHTML = wahl.map(([v, n]) => `<option value="${v}" ${v === jetzt ? 'selected' : ''}>${n}</option>`).join('');
    $('#weckt').textContent = L.istTag(f.datum.value) ? weckProblem(L.weckzeit(lesen())) : '';
  };
  const vorschlag = f.zeit.value;
  f.addEventListener('input', e => {
    if (e.target === f.zeit) zeitSelbst = true;
    if (e.target === f.wecker) weckerSelbst = true;
    // Fristen und Termine haben oft keine Uhrzeit, der Vorschlag gilt nur für Erinnerungen
    if (e.target.name === 'art' && !zeitSelbst) f.zeit.value = f.art.value === 'erinnerung' ? vorschlag : '';
    auffrischen();
  });
  f.auffrischen = auffrischen; f.zeitWeg = () => { zeitSelbst = true; f.zeit.value = ''; auffrischen(); };
  auffrischen();
  if (neu) f.titel.focus();
}

function schuelerWahl(k, drin) {
  return k.schueler.map(s => `<li><label><input type="checkbox" name="s" value="${s.id}" ${drin.has(s.id) ? 'checked' : ''}><span>${esc(s.name)}</span></label></li>`).join('');
}
function listeDialog(l) {
  const neu = !l, start = L.klasseVon(stand, l?.klasse || merk('klasse')) || stand.klassen[0];
  if (!start) return klasseDialog();
  const f = oeffnen(`<h2 id="dialog-titel">${neu ? 'Neue Liste' : 'Liste bearbeiten'}</h2>
    <div><label class="vh" for="titel">Was sammelst du ein?</label><input class="gross" id="titel" name="titel" maxlength="120" autocomplete="off" placeholder="Was sammelst du ein?" value="${esc(l?.titel)}"></div>
    <div class="zwei"><div class="feld"><label for="klasse">Klasse</label>${neu ? `<select id="klasse" name="klasse">${stand.klassen.map(k => `<option value="${k.id}" ${k === start ? 'selected' : ''}>${esc(k.name)}</option>`).join('')}</select>` : `<input id="klasse" name="klasse" value="${esc(start.name)}" disabled>`}</div>
      <div class="feld"><label for="frist">Bis</label><input type="date" id="frist" name="frist" value="${l?.frist || ''}"></div></div>
    <label class="zeile"><input type="checkbox" id="erinnern" name="erinnern" ${l?.wecker ?? true ? 'checked' : ''}>Am letzten Tag um 7 Uhr erinnern</label>
    <div><div class="titelzeile" style="padding:0 0 0 4px"><b id="wer"><span class="vh">Wer gibt ab? </span><span id="zahl" aria-live="polite"></span></b><span><button type="button" class="wort" data-a="alle" data-v="1">Alle</button><button type="button" class="wort" data-a="alle" data-v="">Niemand</button></span></div>
      <div class="kasten"><ul class="haken-liste" id="auswahl" role="group" aria-labelledby="wer"></ul></div></div>
    ${fuss(neu ? '' : `<button type="button" class="wort rot" data-a="liste-weg" data-id="${l.id}" data-sicher="Wirklich löschen?">Löschen</button>`)}`, () => {
    const titel = f.titel.value.trim(), wer = [...f.querySelectorAll('[name=s]:checked')].map(x => x.value);
    if (!titel) return fehlt(f.titel, 'Bitte eintragen, was eingesammelt wird.');
    if (!wer.length) return fehlt(f.querySelector('.kasten'), 'Bitte mindestens eine Person auswählen.');
    const e = { ...(l || { id: L.neueId(), da: {}, fertig: false }), titel, klasse: neu ? f.klasse.value : l.klasse, frist: f.frist.value || null, wecker: f.erinnern.checked && !!f.frist.value, schueler: wer };
    e.da = Object.fromEntries(Object.entries(e.da).filter(([s]) => wer.includes(s)));
    if (neu || e.frist !== l.frist || e.wecker !== l.wecker) e.seit = Date.now();
    if (e.wecker && e.frist >= heute()) erlaubnisHolen();
    aendern(s => { const i = s.listen.findIndex(x => x.id === e.id); i < 0 ? s.listen.push(e) : s.listen[i] = e; }, 'Liste gespeichert.');
    if (neu) location.hash = 'liste-' + e.id;
  });
  const zaehlen = () => { const alle = f.querySelectorAll('[name=s]').length; $('#zahl').textContent = `${f.querySelectorAll('[name=s]:checked').length} von ${alle}`; f.erinnern.disabled = !f.frist.value; };
  const fuellen = () => { const k = neu ? L.klasseVon(stand, f.klasse.value) : start; $('#auswahl').innerHTML = schuelerWahl(k, new Set(l ? l.schueler : k.schueler.map(s => s.id))) || '<li class="leise" style="padding:12px 0">In dieser Klasse ist noch niemand.</li>'; zaehlen(); };
  f.addEventListener('input', e => e.target === f.klasse ? fuellen() : zaehlen());
  f.zaehlen = zaehlen;
  fuellen();
  if (neu) f.titel.focus();
}

function klasseDialog(k) {
  const neu = !k;
  const f = oeffnen(`<h2 id="dialog-titel">${neu ? 'Neue Klassenliste' : 'Klassenliste'}</h2>
    <div><label class="vh" for="name">Name der Klasse</label><input class="gross" id="name" name="titel" maxlength="40" autocomplete="off" placeholder="Klasse, zum Beispiel 7b" value="${esc(k?.name)}"></div>
    ${neu || !k.schueler.length ? '' : `<div><ul class="namen" aria-label="Schülerinnen und Schüler">${k.schueler.map(s => `<li data-s="${s.id}"><input value="${esc(s.name)}" maxlength="80" aria-label="Name" autocomplete="off"><button type="button" class="wort" data-a="raus" aria-label="${esc(s.name)} entfernen">Entfernen</button></li>`).join('')}</ul><p class="hinweis rot" style="margin:8px 4px 0">Die Bewertungen werden mit gelöscht.</p></div>`}
    <div class="feld"><label for="namen" class="paar">${neu ? 'Namen' : 'Weitere Namen'}<span class="marke an" id="anzahl" aria-live="polite" hidden></span></label><textarea id="namen" name="namen" rows="${neu ? 8 : 2}" placeholder="Ganze Liste einfügen oder einen Namen pro Zeile tippen"></textarea></div>
    ${fuss(neu ? '' : `<button type="button" class="wort rot" data-a="klasse-weg" data-id="${k.id}" data-sicher="Mit allen Bewertungen löschen?">Löschen</button>`)}`, () => {
    const name = f.titel.value.trim(), dazu = L.namenLesen(f.namen.value).map(n => ({ id: L.neueId(), name: n }));
    if (!name) return fehlt(f.titel, 'Bitte einen Namen eingeben.');
    const id = k?.id || L.neueId();
    aendern(s => {
      if (neu) s.klassen.push({ id, name, schueler: dazu, farbe: L.freieFarbe(s.klassen) });
      const kl = L.klasseVon(s, id);
      kl.name = name;
      for (const li of f.querySelectorAll('.namen li')) {
        const p = kl.schueler.find(x => x.id === li.dataset.s), n = li.querySelector('input').value.replace(/\s+/g, ' ').trim();
        if (li.classList.contains('weg')) L.schuelerLoeschen(s, id, li.dataset.s); else if (p && n) p.name = n;
      }
      if (!neu) kl.schueler.push(...dazu);
      kl.schueler.sort(L.nachName); s.klassen.sort(L.nachName);
    }, neu ? `${name} mit ${dazu.length} Namen angelegt.` : 'Klassenliste gespeichert.');
    if (!neu) return;
    if (location.hash === '#stundenplan') { pinsel = id; zeichnen(); } else { modus = 'eintragen'; location.hash = 'klasse-' + id; }
  });
  f.namen.addEventListener('input', () => { const n = L.namenLesen(f.namen.value).length; $('#anzahl').hidden = !n; $('#anzahl').textContent = n; });
  if (neu) f.titel.focus();
}

function zeitenDialog() {
  const zeile = (z, i) => `<li><b>${i + 1}.</b><input type="time" value="${z.von}" aria-label="${i + 1}. Stunde, Beginn"><input type="time" value="${z.bis}" aria-label="${i + 1}. Stunde, Ende"></li>`;
  const f = oeffnen(`<h2 id="dialog-titel">Uhrzeiten</h2><ul class="zeiten">${stand.zeiten.map(zeile).join('')}</ul>
    <div class="kurz"><button type="button" id="z-dazu">Stunde dazu</button><button type="button" id="z-weg">Letzte weg</button></div>${fuss()}`, () => {
    const neu = lesen(), falsch = L.zeitenFehler(neu);
    if (falsch) return fehlt(ul.children[falsch.i].lastElementChild, falsch.text);
    aendern(s => L.zeitenSetzen(s, neu), 'Uhrzeiten gespeichert.');
  });
  const ul = f.querySelector('.zeiten'), knoepfe = () => { f.querySelector('#z-dazu').disabled = ul.children.length >= 12; f.querySelector('#z-weg').disabled = ul.children.length < 2; };
  const lesen = () => [...ul.children].map(li => { const [von, bis] = [...li.querySelectorAll('input')].map(x => x.value); return { von, bis }; });
  f.querySelector('#z-dazu').onclick = () => {
    const ende = lesen().at(-1).bis, ab = Math.min(L.istZeit(ende) ? L.minuten(ende) : 900, 1390);
    ul.insertAdjacentHTML('beforeend', zeile({ von: L.uhrzeit(ab), bis: L.uhrzeit(Math.min(ab + 45, 1439)) }, ul.children.length)); geaendert = true; knoepfe();
  };
  f.querySelector('#z-weg').onclick = () => { ul.lastElementChild.remove(); geaendert = true; knoepfe(); };
  knoepfe();
}

function schuelerDialog(sid) {
  const k = stand.klassen.find(x => x.schueler.some(s => s.id === sid));
  if (!k) return;
  const z = spanne(), e = L.auswertung(stand, { schueler: k.schueler.filter(s => s.id === sid) }, z)[0];
  const tage = [...new Set([...e.verlauf.map(x => x.d), ...(dialog.dataset.s === sid ? dialog.dataset.tage.split(',').filter(Boolean) : [])])].sort().reverse();
  oeffnen(`<div><h2 id="dialog-titel">${esc(e.name)}</h2><p class="leise">${z.name}</p></div>
    ${e.verlauf.length ? `<p>${mittel(e.mittel)}&ensp;<b>${gross(L.tendenz(e.mittel).name)}</b></p>` : ''}
    ${tage.length ? `<ul class="reihe" style="margin:0">${tage.map(d => `<li><span>${L.zeigeTag(d, { weekday: 'short', ...KURZ })}</span>${skala(sid, L.zeigeTag(d), d, stand.noten[sid]?.[d])}</li>`).join('')}</ul>` : '<p class="leise">Noch nichts eingetragen</p>'}
    <div class="ab"><button class="knopf">Fertig</button></div>`, () => {});
  dialog.dataset.s = sid; dialog.dataset.tage = tage.join();
}
dialog.addEventListener('close', () => { delete dialog.dataset.s; });

// ---------- Sicherung ----------
async function sicherungSpeichern() {
  const name = `kopffrei-sicherung-${heute()}.json`, jetzt = Date.now();
  const datei = new File([JSON.stringify({ ...stand, gesichert: jetzt })], name, { type: 'application/json' });
  if (matchMedia('(pointer:coarse)').matches && navigator.canShare?.({ files: [datei] })) {
    try { await navigator.share({ files: [datei] }); } catch { return; }
  } else {
    const a = Object.assign(document.createElement('a'), { href: URL.createObjectURL(datei), download: name });
    a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 60000);
  }
  aendern(s => { s.gesichert = jetzt; });
  sagen('Sicherung erstellt.');
}
async function sicherungEinspielen(datei) {
  try {
    const neu = L.pruefen(JSON.parse(await datei.text()));
    aendern(() => { stand = neu; }, `Sicherung eingespielt: ${neu.klassen.length} ${neu.klassen.length === 1 ? 'Klasse' : 'Klassen'}, ${neu.termine.length} ${neu.termine.length === 1 ? 'Eintrag' : 'Einträge'}. Der bisherige Stand wurde ersetzt.`);
  } catch (e) { sagen(e instanceof SyntaxError ? 'Diese Datei ist keine Sicherung von Kopffrei.' : e.message); }
}

// ---------- Tippen und Klicken ----------
const taten = {
  neu: () => terminDialog(),
  termin: d => terminDialog(stand.termine.find(t => t.id === d.id)),
  'termin-weg': d => { dialog.close(); aendern(s => { s.termine = s.termine.filter(t => t.id !== d.id); }, 'Eintrag gelöscht.'); },
  fertig: d => { const t = stand.termine.find(x => x.id === d.id), an = !t.fertig; aendern(() => { t.fertig = an; }, an ? 'Erledigt.' : ''); },
  springe: d => { const f = dialog.querySelector('form'); f.datum.value = L.plusTage(heute(), +d.n); geaendert = true; f.auffrischen(); },
  ohnezeit: () => { geaendert = true; dialog.querySelector('form').zeitWeg(); },
  klasse: d => klasseDialog(L.klasseVon(stand, d.id)),
  'klasse-weg': d => { const n = L.klasseVon(stand, d.id).name; dialog.close(); aendern(s => L.klasseLoeschen(s, d.id), `Klasse ${n} gelöscht.`); },
  raus: (d, el) => { const li = el.closest('li'), weg = li.classList.toggle('weg'); li.querySelector('input').disabled = weg; el.textContent = weg ? 'Behalten' : 'Entfernen'; geaendert = true; },
  dran: d => { modus = 'eintragen'; notenTag = heute(); location.hash = 'klasse-' + d.id; },
  plan: () => { planOffen = !planOffen; zeichnen(); },
  pinsel: d => { pinsel = d.id; zeichnen(); },
  // Beim Bearbeiten malt der Tipp die gewählte Klasse, sonst öffnet er sie für diesen Tag der Woche
  feld: d => {
    if (planOffen) return aendern(s => L.planSetzen(s, d.f, pinsel));
    const tag = L.plusTage(heute(), +d.f[0] - (new Date().getDay() || 7));
    modus = 'eintragen'; notenTag = tag < heute() ? tag : heute(); location.hash = 'klasse-' + stand.plan[d.f];
  },
  zeiten: () => zeitenDialog(),
  modus: d => { modus = d.m; zeichnen(); },
  tag: d => { const t = L.plusTage(notenTag, +d.n); if (t <= heute()) { notenTag = t; zeichnen(); } },
  note: d => {
    aendern(s => L.bewerten(s, d.s, d.d, +d.w));
    if (dialog.open) { const id = document.activeElement?.id, y = dialog.scrollTop; schuelerDialog(d.s); dialog.scrollTop = y; document.getElementById(id) && dialog.querySelector('#' + CSS.escape(id))?.focus({ preventScroll: true }); }
  },
  rest: d => { let n; const k = L.klasseVon(stand, d.id); aendern(s => { n = L.restNeutral(s, k, notenTag); }, 'Rest steht auf neutral.'); },
  schueler: d => schuelerDialog(d.s),
  liste: d => listeDialog(stand.listen.find(l => l.id === d.id)),
  'liste-weg': d => { dialog.close(); aendern(s => { s.listen = s.listen.filter(l => l.id !== d.id); }, 'Liste gelöscht.'); location.hash = 'listen'; },
  da: d => { const l = stand.listen.find(x => x.id === d.id); aendern(() => { if (l.da[d.s]) delete l.da[d.s]; else l.da[d.s] = heute(); }); if (L.zahlDa(l) === l.schueler.length) sagen('Alles da.'); },
  offene: d => { nurOffene = d.v === 'true'; zeichnen(); },
  schliessen: d => { const l = stand.listen.find(x => x.id === d.id), an = !l.fertig; aendern(() => { l.fertig = an; }, an ? 'Liste abgeschlossen.' : 'Liste ist wieder offen.'); },
  alle: d => { const f = dialog.querySelector('form'); f.querySelectorAll('[name=s]').forEach(x => { x.checked = !!d.v; }); geaendert = true; f.zaehlen(); },
  zu: () => dialog.close(),
  erlauben: () => erlaubnisHolen().then(zeichnen),
  // Geht den ganzen Weg über den Dienst, genau wie eine echte Erinnerung
  probe: async () => {
    let weg = false; const raus = () => { weg ||= document.hidden; };
    merk('abgemeldet', ''); bestaetigt = { zeiten: null, am: 0 };
    sagen('Einen Moment.', null, true);
    if (!await pushAbgleich()) return sagen(`Die Probe hat nicht geklappt. ${pushFehler}`, null, true);
    document.addEventListener('visibilitychange', raus);
    sagen('Jetzt die App schließen. Die Probe kommt in zehn Sekunden.', null, true);
    try {
      await self.Wecker.schreiben('probe', Date.now());
      const r = await P.probe();
      sagen(r.ergebnis === 'da' ? 'Probe verschickt. Nichts erschienen? Dann in den Einstellungen des Handys die Mitteilungen für Kopffrei prüfen.' : `Der Push-Dienst des Handys hat die Probe abgelehnt (${r.status}).`, null, true);
    } catch (e) { if (weg) schweigen(); else sagen(`Die Probe hat nicht geklappt. ${e.message}`, null, true); }
    document.removeEventListener('visibilitychange', raus);
  },
  sichern: sicherungSpeichern,
  leeren: () => { merk('abgemeldet', '1'); pushAn = null; pushKette = pushKette.then(() => P.abmelden()).catch(() => {}); aendern(() => { stand = L.leer(); }, 'Alle Daten gelöscht.'); },
};
document.addEventListener('click', e => {
  const el = e.target.closest('[data-a]');
  if (!el || el.disabled) return;
  // Endgültiges braucht einen zweiten Tipp
  if (el.dataset.sicher && !el.dataset.gefragt) {
    const alt = el.textContent;
    el.dataset.gefragt = '1'; el.textContent = el.dataset.sicher;
    setTimeout(() => { delete el.dataset.gefragt; el.textContent = alt; }, 4000);
    return;
  }
  taten[el.dataset.a]?.(el.dataset, el);
});
app.addEventListener('change', e => {
  if (e.target.id === 'tag') { if (L.istTag(e.target.value) && e.target.value <= heute()) notenTag = e.target.value; zeichnen(); }
  if (e.target.id === 'zeitraum') { zeitraum = e.target.value; zeichnen(); }
  if (e.target.id === 'datei' && e.target.files[0]) sicherungEinspielen(e.target.files[0]);
});

// ---------- Start ----------
kanal?.addEventListener('message', () => laden().then(() => { schweigen(); zeichnen(); }).catch(() => {}));
document.addEventListener('visibilitychange', () => {
  if (!document.hidden) { pruefeFaellige(); pushAbgleich(); return; }
  const zeiten = weckzeiten(), text = zeiten.join();
  if (pushAn !== null && text !== bestaetigt.zeiten && text !== unterwegs) P.sofort(zeiten);
});
addEventListener('online', () => pushAbgleich());
if ('serviceWorker' in navigator) {
  navigator.serviceWorker.addEventListener('message', e => { if (/^[\w-]+$/.test(e.data?.ziel)) location.hash = e.data.ziel; });
  // Neue Fassung geladen: einmal neu öffnen, damit Seite und Service Worker zusammenpassen
  const gabSchon = !!navigator.serviceWorker.controller;
  navigator.serviceWorker.addEventListener('controllerchange', () => { if (gabSchon && !dialog.open) location.reload(); });
  navigator.serviceWorker.register('sw.js', { updateViaCache: 'none' }).then(() => navigator.serviceWorker.ready).then(r => { registrierung = r; pruefeFaellige(); }).catch(() => {});
}
try { await laden(); } catch { speicherOk = false; }
vorschlagen();
zeichnen();
pushAbgleich();
navigator.storage?.persist?.().catch(() => {});
pruefeFaellige();
setInterval(pruefeFaellige, 10000);
