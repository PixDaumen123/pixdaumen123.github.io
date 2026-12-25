// Kopffrei: Oberfläche. Rechnen steckt in logik.js, Speichern in wecker.js, der Push-Dienst in push.js.
import * as L from './logik.js';
import * as P from './push.js';

const $ = s => document.querySelector(s);
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const app = $('#app'), dialog = $('#dialog'), meldung = $('#meldung');
const heute = () => L.tagText(new Date());
const FASSUNG = 2;                                // zusammen mit VERSION in sw.js hochzählen
const LANG = { weekday: 'long', day: 'numeric', month: 'long' };

let stand = L.leer();
let speicherOk = true, pushAn = null;             // pushAn: true = weckt auch bei geschlossener App
let gezeigterTag = heute();                       // damit um Mitternacht neu gezeichnet wird
let notenTag = heute(), modus = 'eintragen', zeitraum = 'halbjahr', nurOffene = false;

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
  if (pushAn === false && !document.hidden && Date.now() - pushVersuch > 30000 && weckzeiten().length) pushAbgleich();
  const system = P.erlaubnis() === 'granted' && registrierung;
  if (!speicherOk || (!system && document.hidden)) return;
  const neu = await self.Wecker.faellige().catch(() => []);
  if (!neu.length) return;
  if (system) for (const e of neu) self.Wecker.zeigen(registrierung, e).catch(() => {});
  if (!document.hidden) sagen(neu.map(e => e.titel).join(' · '), null, true);
}
function weckHinweis(zeit) {
  if (zeit === null) return 'Ohne Benachrichtigung. Der Eintrag steht trotzdem im Tagesüberblick.';
  if (zeit <= Date.now()) return 'Dieser Zeitpunkt ist schon vorbei. Es kommt keine Benachrichtigung.';
  const wann = new Date(zeit).toLocaleString('de-DE', { ...LANG, hour: '2-digit', minute: '2-digit' });
  const s = P.erlaubnis();
  if (s === 'fehlt') return P.istIPhone() && !P.istInstalliert()
    ? 'Auf dem iPhone kommen Benachrichtigungen erst, wenn Kopffrei auf dem Home-Bildschirm liegt.'
    : 'Dieser Browser kann nicht benachrichtigen. Der Eintrag steht im Tagesüberblick.';
  if (s === 'denied') return 'Benachrichtigungen sind für diese Seite gesperrt. Freigeben kannst du sie in den Einstellungen des Browsers.';
  return `Meldet sich am ${wann} Uhr${pushAn === false ? ', solange die App geöffnet ist' : ''}.`;
}

// ---------- Bausteine ----------
const kopf = (titel, satz, rechts = '') => `<header class="kopf"><div><div><h1 class="${titel.length > 16 ? 'lang' : ''}">${titel}</h1>${satz ? `<p class="satz">${satz}</p>` : ''}</div>${rechts}</div></header>`;
const knopf = (a, text, art = '', mehr = '') => `<button type="button" class="${art || 'knopf'}" data-a="${a}" id="k-${a}" ${mehr}>${text}</button>`;
function terminZeile(t, links) {
  const jetzt = heute(), spaet = t.datum < jetzt && !t.fertig && L.abhakbar(t);
  const z = L.weckzeit(t), klingelt = !t.fertig && z > Date.now() && P.erlaubnis() === 'granted'
    ? 'Meldet sich ' + (L.tagText(new Date(z)) === t.datum ? '' : L.zeigeTag(L.tagText(new Date(z)), { weekday: 'short' }) + ' ') + 'um ' + new Date(z).toLocaleTimeString('de-DE', { hour: '2-digit', minute: '2-digit' }) : '';
  const art = { termin: '', frist: 'Frist', erinnerung: klingelt ? '' : 'Erinnerung' }[t.art];
  const n = -L.tageBis(t.datum, jetzt), rot = spaet && `seit ${n === 1 ? 'gestern' : n + ' Tagen'} überfällig`;
  const klein = [esc(art), rot && `<i class="rot">${rot}</i>`, esc(t.notiz.split('\n')[0]), klingelt].filter(Boolean).join(' · ');
  return `<li class="${t.fertig ? 'fertig' : ''}"><div class="wann">${links}</div>
    <button type="button" class="was" data-a="termin" data-id="${t.id}" id="t-${t.id}"><b>${esc(t.titel)}</b>${klein ? `<span>${klein}</span>` : ''}</button>
    ${L.abhakbar(t) ? `<label class="haken"><input type="checkbox" data-a="fertig" data-id="${t.id}" id="f-${t.id}" ${t.fertig ? 'checked' : ''} aria-label="${esc(t.titel)} erledigt"></label>` : '<span></span>'}</li>`;
}
const uhr = t => t.zeit ? `<b>${t.zeit}</b>` : '<span class="leise">Heute</span>';
const tagLinks = t => `<b>${L.zeigeTag(t.datum, { day: 'numeric', month: 'short' })}</b><span class="leise">${L.zeigeTag(t.datum, { weekday: 'short' })}${t.zeit ? ' ' + t.zeit : ''}</span>`;
function listenZeile(l) {
  const da = L.zahlDa(l), n = l.schueler.length, offen = L.listeOffen(l), spaet = offen && l.frist && l.frist < heute();
  return `<li><a href="#liste-${l.id}" id="l-${l.id}"><b>${esc(l.titel)}</b>
    <span class="leise"><span>${esc(L.klasseVon(stand, l.klasse).name)}${l.frist ? ` · <span class="${spaet ? 'rot' : ''}">bis ${L.zeigeTag(l.frist)}</span>` : ''}</span><span>${da} von ${n}</span></span>
    <span class="balken"><i style="width:${n ? da / n * 100 : 0}%"></i></span></a></li>`;
}

// ---------- Ansichten ----------
function ansichtHeute() {
  const h = heute(), u = L.ueberblick(stand, h), offen = u.heute.filter(t => !t.fertig).length, spaet = u.ueberfaellig.length;
  const satz = !offen && !spaet ? (u.heute.length ? 'Alles für heute ist erledigt.' : 'Heute steht nichts an.')
    : [offen && `${offen} ${offen === 1 ? 'Eintrag' : 'Einträge'} für heute`, spaet && `${spaet} überfällig`].filter(Boolean).join(', ') + '.';
  const neuHier = !stand.klassen.length && !stand.termine.length;
  const alt = stand.klassen.length && (!stand.gesichert || Date.now() - stand.gesichert > 30 * 864e5) && Object.keys(stand.noten).length;
  return kopf(L.zeigeTag(h, { weekday: 'long' }), `${L.zeigeTag(h, { day: 'numeric', month: 'long', year: 'numeric' })}<br>${satz}`, knopf('neu', 'Neuer Eintrag')) + `<div class="inhalt">
    ${neuHier && P.istIPhone() && !P.istInstalliert() ? `<p class="info">Bevor du beginnst: Tippe in Safari auf Teilen und dann auf „Zum Home-Bildschirm“. Öffne Kopffrei danach von dort. Nur so kommen Benachrichtigungen an, und deine Daten bleiben erhalten.</p>` : ''}
    <div class="spalten"><div>
      ${spaet ? `<section><h2 class="titelzeile">Überfällig</h2><ul class="zeilen">${u.ueberfaellig.map(t => terminZeile(t, tagLinks(t))).join('')}</ul></section>` : ''}
      <section><h2 class="titelzeile">Heute</h2>${u.heute.length ? `<ul class="zeilen">${u.heute.map(t => terminZeile(t, uhr(t))).join('')}</ul>` : `<p class="leer">Nichts eingetragen.${neuHier ? ' Schreib auf, was du nicht im Kopf behalten willst: Kopien, Konferenzen, Abgaben.' : ''}</p>`}</section>
      <section><div class="titelzeile"><h2>Demnächst</h2>${u.weitere > 0 ? `<a class="wort" href="#termine">${u.weitere} weitere</a>` : ''}</div>${u.demnaechst.length ? `<ul class="zeilen">${u.demnaechst.map(t => terminZeile(t, tagLinks(t))).join('')}</ul>` : '<p class="leer">Keine Konferenzen, Termine oder Fristen in Sicht.</p>'}</section>
    </div><div>
      <section><h2 class="titelzeile">Mündliche Mitarbeit</h2>${stand.klassen.length ? `<div class="wahl">${stand.klassen.map(k => `<a href="#klasse-${k.id}">${esc(k.name)}</a>`).join('')}</div>` : `<p class="leer">Noch keine Klasse angelegt.<br>${knopf('klasse', 'Klasse anlegen', 'knopf rand')}</p>`}</section>
      ${stand.klassen.length ? `<section><div class="titelzeile"><h2>Einsammeln</h2>${knopf('liste', 'Neue Liste', 'wort')}</div>${u.listen.length ? `<ul class="sammel">${u.listen.map(listenZeile).join('')}</ul>` : '<p class="leer">Es fehlt nichts.</p>'}</section>` : ''}
      ${alt ? `<section><p class="klein leise">${stand.gesichert ? `Letzte Sicherung ${L.relativ(L.tagText(new Date(stand.gesichert)), h)}.` : 'Deine Bewertungen sind noch nicht gesichert.'} ${knopf('sichern', 'Jetzt sichern', 'wort')}</p></section>` : ''}
    </div></div></div>`;
}

function ansichtMuendlich(id) {
  const k = L.klasseVon(stand, id) || L.klasseVon(stand, merk('klasse')) || stand.klassen[0];
  if (!k) return kopf('Mündlich') + `<div class="inhalt"><p class="leer">Lege zuerst eine Klasse mit ihren Schülerinnen und Schülern an. Danach genügt ein Tipp pro Bewertung.<br>${knopf('klasse', 'Klasse anlegen')}</p></div>`;
  merk('klasse', k.id);
  const wechsel = stand.klassen.length > 1 ? `<nav class="wahl" aria-label="Klasse" style="margin-top:20px">${stand.klassen.map(x => `<a href="#klasse-${x.id}" ${x === k ? 'aria-current="page"' : ''}>${esc(x.name)}</a>`).join('')}</nav>` : '';
  const seite = modus === 'eintragen' ? eintragen(k) : uebersicht(k);
  return kopf(esc(k.name), 'Mündliche Mitarbeit', knopf('klasse', 'Bearbeiten', 'wort', `data-id="${k.id}" aria-label="Klasse bearbeiten"`)) + `<div class="inhalt">${wechsel}
    <div class="wahl" style="margin-top:${wechsel ? 12 : 20}px" role="group" aria-label="Ansicht">${[['eintragen', 'Eintragen'], ['uebersicht', 'Übersicht']].map(([m, t]) => `<button type="button" data-a="modus" data-m="${m}" id="m-${m}" aria-pressed="${modus === m}">${t}</button>`).join('')}</div>${k.schueler.length ? seite : `<p class="leer">In dieser Klasse ist noch niemand eingetragen. Über „Bearbeiten“ fügst du Namen hinzu.</p>`}</div>`;
}
const skala = (sid, name, tag, w) => `<div class="skala" role="group" aria-label="${esc(name)}">${L.WERTE.map(x =>
  `<button type="button" data-a="note" data-s="${sid}" data-d="${tag}" data-w="${x.w}" id="n-${sid}-${tag}-${x.w}" aria-pressed="${w === x.w}" aria-label="${x.name}">${x.z}</button>`).join('')}</div>`;
function eintragen(k) {
  const da = k.schueler.filter(s => stand.noten[s.id]?.[notenTag] !== undefined).length, h = heute();
  return `<div class="tagwahl"><button type="button" class="wort" data-a="tag" data-n="-1" id="tag-z">Vortag</button>
      <input type="date" id="tag" aria-label="Tag" value="${notenTag}" max="${h}">
      <button type="button" class="wort" data-a="tag" data-n="1" id="tag-v" ${notenTag >= h ? 'disabled' : ''}>Folgetag</button></div>
    <ul class="reihe">${k.schueler.map(s => `<li><button type="button" class="name" data-a="schueler" data-s="${s.id}" id="s-${s.id}">${esc(s.name)}</button>${skala(s.id, s.name, notenTag, stand.noten[s.id]?.[notenTag])}</li>`).join('')}</ul>
    <div class="fuss"><p class="leise">${da} von ${k.schueler.length} bewertet. Noch einmal tippen nimmt den Wert zurück.</p>${da < k.schueler.length ? knopf('rest', 'Übrige auf neutral', 'knopf rand', `data-id="${k.id}"`) : ''}</div>`;
}
const spanne = () => zeitraum === 'halbjahr' ? L.halbjahr(heute()) : zeitraum === 'schuljahr' ? L.schuljahr(heute()) : { name: 'Gesamter Zeitraum' };
const zeichenKlasse = w => w > 0 ? 'p' : w < 0 ? 'm' : 'n';
function uebersicht(k) {
  const z = spanne(), h = heute();
  return `<div style="margin-top:16px;max-width:340px"><select id="zeitraum" aria-label="Zeitraum">${[['halbjahr', L.halbjahr(h).name], ['schuljahr', L.schuljahr(h).name], ['alles', 'Gesamter Zeitraum']].map(([v, t]) => `<option value="${v}" ${v === zeitraum ? 'selected' : ''}>${t}</option>`).join('')}</select></div>
    <ul class="reihe">${L.auswertung(stand, k, z).map(s => `<li><button type="button" class="zelle" data-a="schueler" data-s="${s.id}" id="s-${s.id}"><b>${esc(s.name)}</b>
      <span class="verlauf">${s.verlauf.length ? s.verlauf.slice(-12).map(e => `<span class="${zeichenKlasse(e.w)}">${L.wert(e.w).z}</span>`).join('') : '<span class="leise klein" style="font-weight:400">Noch nichts eingetragen</span>'}</span></button>
      <div class="schnitt">${s.verlauf.length ? `<b>${L.mittelText(s.mittel)}</b><span>${L.tendenz(s.mittel).name}, ${s.verlauf.length} ${s.verlauf.length === 1 ? 'Eintrag' : 'Einträge'}</span>` : ''}</div></li>`).join('')}</ul>
    <p class="hinweis" style="padding-top:14px">Die Zahl ist der Durchschnitt aller Einträge von −2 bis +2. Gezeigt werden die letzten zwölf, der neueste steht rechts.</p>`;
}

function ansichtListen() {
  const offen = L.ueberblick(stand, heute()).listen, zu = stand.listen.filter(l => !L.listeOffen(l)).reverse();
  return kopf('Listen', 'Einsammeln und abhaken', stand.klassen.length ? knopf('liste', 'Neue Liste') : '') + `<div class="inhalt">
    ${!stand.klassen.length ? `<p class="leer">Listen brauchen eine Klasse. Lege sie einmal an, dann wählst du bei jeder Liste nur noch aus, wer etwas abgeben muss.<br>${knopf('klasse', 'Klasse anlegen')}</p>`
      : `<section><h2 class="titelzeile">Offen</h2>${offen.length ? `<ul class="sammel">${offen.map(listenZeile).join('')}</ul>` : '<p class="leer">Nichts offen. Eine neue Liste eignet sich für Einverständniserklärungen, Geld, Hefte oder Unterschriften.</p>'}</section>
    ${zu.length ? `<section><h2 class="titelzeile">Erledigt</h2><ul class="sammel">${zu.map(listenZeile).join('')}</ul></section>` : ''}`}</div>`;
}
function ansichtListe(id) {
  const l = stand.listen.find(x => x.id === id);
  if (!l) return ansichtListen();
  const k = L.klasseVon(stand, l.klasse), da = L.zahlDa(l), n = l.schueler.length, alle = k.schueler.filter(s => l.schueler.includes(s.id));
  const zeige = nurOffene ? alle.filter(s => !l.da[s.id]) : alle;
  return kopf(esc(l.titel), `${esc(k.name)}${l.frist ? `, bis ${L.zeigeTag(l.frist, LANG)}` : ''}`, knopf('liste', 'Bearbeiten', 'wort', `data-id="${l.id}" aria-label="Liste bearbeiten"`)) + `<div class="inhalt">
    <div class="fuss" style="padding-top:20px"><p style="font-size:21px;font-weight:700">${da} von ${n} abgegeben</p>
      <div class="wahl" role="group" aria-label="Anzeigen">${[[false, 'Alle'], [true, `Fehlt noch (${n - da})`]].map(([v, t]) => `<button type="button" data-a="offene" data-v="${v}" id="o-${v}" aria-pressed="${nurOffene === v}">${t}</button>`).join('')}</div></div>
    <span class="balken" style="max-width:none;margin-top:14px"><i style="width:${n ? da / n * 100 : 0}%"></i></span>
    ${zeige.length ? `<ul class="haken-liste breit">${zeige.map(s => `<li><label><input type="checkbox" data-a="da" data-id="${l.id}" data-s="${s.id}" id="d-${s.id}" ${l.da[s.id] ? 'checked' : ''}><span>${esc(s.name)}${l.da[s.id] ? ` <span class="klein">am ${L.zeigeTag(l.da[s.id], { day: 'numeric', month: 'long' })}</span>` : ''}</span></label></li>`).join('')}</ul>` : `<p class="leer">${n ? 'Alles da.' : 'Auf dieser Liste steht niemand.'}</p>`}
    <div class="fuss"><a class="wort" href="#listen">Zu allen Listen</a>${da < n ? knopf('schliessen', l.fertig ? 'Wieder öffnen' : 'Trotzdem abschließen', 'wort', `data-id="${l.id}"`) : ''}</div></div>`;
}

function ansichtTermine() {
  const h = heute(), alle = [...stand.termine].sort(L.nachZeit);
  const offen = alle.filter(t => t.datum >= h || (L.abhakbar(t) && !t.fertig)), alt = alle.filter(t => !offen.includes(t)).reverse();
  const monate = Object.groupBy ? Object.groupBy(offen, t => t.datum.slice(0, 7)) : offen.reduce((m, t) => ((m[t.datum.slice(0, 7)] ??= []).push(t), m), {});
  const liste = ts => `<ul class="zeilen">${ts.map(t => terminZeile(t, tagLinks(t))).join('')}</ul>`;
  return kopf('Termine', 'Erinnerungen, Konferenzen, Fristen', knopf('neu', 'Neuer Eintrag')) + `<div class="inhalt">
    ${offen.length ? Object.keys(monate).sort().map(m => `<section><h2 class="titelzeile">${L.zeigeTag(m + '-01', { month: 'long', year: 'numeric' })}</h2>${liste(monate[m])}</section>`).join('') : '<p class="leer" style="padding-top:26px">Noch nichts eingetragen.</p>'}
    ${alt.length ? `<section><details><summary class="wort">Vergangen (${alt.length})</summary>${liste(alt.slice(0, 100))}</details></section>` : ''}</div>`;
}

function ansichtMehr() {
  const s = P.erlaubnis(), iphone = P.istIPhone() && !P.istInstalliert();
  const text = s === 'granted' ? (pushAn ? 'Eingeschaltet. Dieses Gerät ist angemeldet, Erinnerungen kommen auch, wenn die App geschlossen ist.'
      : pushAn === false ? `<span class="rot">Dieses Gerät ist noch nicht angemeldet.</span> ${esc(pushFehler)} Bis dahin kommen Erinnerungen nur solange die App geöffnet ist.`
      : merk('abgemeldet') ? 'Eingeschaltet. Das Gerät meldet sich mit der nächsten Erinnerung wieder an.' : 'Dieses Gerät wird gerade angemeldet.')
    : s === 'denied' ? 'Gesperrt. Freigeben kannst du sie in den Einstellungen des Browsers für diese Seite.'
    : s === 'fehlt' ? (iphone ? 'Auf dem iPhone zuerst in Safari auf Teilen und dann auf „Zum Home-Bildschirm“ tippen. Danach von dort öffnen.' : 'Dieser Browser kann nicht benachrichtigen.')
    : 'Noch nicht eingeschaltet.';
  return kopf('Mehr', 'Klassen, Benachrichtigungen, Sicherung') + `<div class="inhalt text">
    <section><div class="titelzeile"><h2>Klassen</h2>${knopf('klasse', 'Neue Klasse', 'wort')}</div>${stand.klassen.length ? `<ul class="sammel">${stand.klassen.map(k => `<li><button type="button" class="zelle" data-a="klasse" data-id="${k.id}" id="kl-${k.id}"><b>${esc(k.name)}</b><span class="leise klein">${k.schueler.length} ${k.schueler.length === 1 ? 'Person' : 'Personen'}</span></button></li>`).join('')}</ul>` : '<p class="leise">Noch keine Klasse.</p>'}</section>
    <section><h2 class="titelzeile">Benachrichtigungen</h2><p>${text}</p>${s === 'default' ? `<p style="margin-top:12px">${knopf('erlauben', 'Einschalten')}</p>` : s === 'granted' ? `<p style="margin-top:12px">${knopf('probe', 'Probe senden', 'knopf rand')}</p><p class="hinweis" style="margin-top:8px">Danach die App schließen. Die Probe kommt nach etwa zehn Sekunden.</p>` : ''}</section>
    <section><h2 class="titelzeile">Sicherung</h2><p>Alle Daten liegen nur auf diesem Gerät. Geht es verloren oder leerst du den Browser, sind sie weg. Sichere sie deshalb ab und zu als Datei. Darin stehen Namen und Bewertungen, bewahre sie also geschützt auf.</p>
      <p class="leise">${stand.gesichert ? `Letzte Sicherung ${L.relativ(L.tagText(new Date(stand.gesichert)), heute())}.` : 'Noch keine Sicherung.'}</p>
      <div class="wahl" style="gap:12px;margin-top:14px">${knopf('sichern', 'Sicherung speichern', 'knopf')}</div>
      <p><label class="wort" for="datei">Sicherung einspielen</label><input type="file" id="datei" accept=".json,application/json" style="position:absolute;opacity:0;width:1px;min-height:0;height:1px;padding:0;border:0"></p></section>
    <section><h2 class="titelzeile">Datenschutz</h2><p>Kein Konto, keine Werbung, keine Auswertung. Namen, Bewertungen und Titel verlassen dein Gerät nicht. Nur wenn du Benachrichtigungen einschaltest, speichert ein Dienst bei Supabase in Frankfurt die Push-Adresse deines Browsers und die Uhrzeiten. Zugestellt werden sie über den Push-Dienst des Browsers, also Apple, Google, Mozilla oder Microsoft. Mit „Alle Daten löschen“ verschwindet auch das.</p><p>Ob du Schülerdaten auf diesem Gerät führen darfst, regelt deine Schule.</p>
      ${knopf('leeren', 'Alle Daten löschen', 'wort rot', 'data-sicher="Wirklich alles löschen?"')}<p class="hinweis">Kopffrei, Version ${FASSUNG}</p></section></div>`;
}

// Kleine Merker, die nicht zur Sicherung gehören
function merk(k, w) {
  try { if (w === undefined) return localStorage.getItem('kopffrei-' + k); localStorage.setItem('kopffrei-' + k, w); } catch { return null; }
}

let letzteAnsicht;
function zeichnen() {
  const [, wo, id] = (location.hash.slice(1) || 'heute').match(/^(klasse|liste)-(.+)$/) || [, location.hash.slice(1) || 'heute'];
  const html = { muendlich: ansichtMuendlich, klasse: () => ansichtMuendlich(id), listen: ansichtListen, liste: () => ansichtListe(id), termine: ansichtTermine, mehr: ansichtMehr }[wo] || ansichtHeute;
  const reiter = { klasse: 'muendlich', liste: 'listen' }[wo] || (['muendlich', 'listen', 'termine', 'mehr'].includes(wo) ? wo : 'heute');
  const fokus = app.contains(document.activeElement) ? document.activeElement.id : null, auf = !!app.querySelector('details[open]');
  app.innerHTML = (speicherOk ? '' : '<p class="info" style="margin:16px var(--luft)">Dieser Browser speichert gerade nichts, zum Beispiel im privaten Modus. Eingaben gehen beim Schließen verloren.</p>') + html();
  for (const a of document.querySelectorAll('#leiste a')) a.hash === '#' + reiter ? a.setAttribute('aria-current', 'page') : a.removeAttribute('aria-current');
  if (location.hash === letzteAnsicht) {
    if (auf) app.querySelector('details')?.setAttribute('open', '');
    if (fokus) document.getElementById(fokus)?.focus({ preventScroll: true });
  }
  letzteAnsicht = location.hash;
}
addEventListener('hashchange', () => { nurOffene = false; if (dialog.open) dialog.close(); zeichnen(); scrollTo(0, 0); app.focus({ preventScroll: true }); });

// ---------- Dialoge ----------
function oeffnen(html, speichern) {
  dialog.innerHTML = `<form method="dialog" novalidate>${html}</form>`;
  const f = dialog.querySelector('form');
  f.onsubmit = e => { e.preventDefault(); if (speichern(f) !== false) dialog.close(); };
  if (!dialog.open) dialog.showModal();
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
  const f = oeffnen(`<h2 id="dialog-titel">${neu ? 'Neuer Eintrag' : 'Eintrag bearbeiten'}</h2>
    <div class="wahl" role="radiogroup" aria-label="Art">${L.ARTEN.map(([v, n]) => `<label><input type="radio" name="art" value="${v}" ${v === t.art ? 'checked' : ''}>${n}</label>`).join('')}</div>
    <div class="feld"><label for="titel">Titel</label><input id="titel" name="titel" maxlength="120" autocomplete="off" value="${esc(t.titel)}"></div>
    <div><div class="zwei"><div class="feld"><label for="datum">Tag</label><input type="date" id="datum" name="datum" value="${t.datum}"></div>
      <div class="feld"><label for="zeit">Uhrzeit</label><input type="time" id="zeit" name="zeit" value="${t.zeit || ''}"></div></div>
      <div style="display:flex;flex-wrap:wrap;gap:0 18px">${[[1, 'Morgen'], [7, 'In einer Woche']].map(([n, w]) => `<button type="button" class="wort" data-a="springe" data-n="${n}">${w}</button>`).join('')}<button type="button" class="wort" data-a="ohnezeit">Ohne Uhrzeit</button></div></div>
    <div class="feld"><label for="wecker">Benachrichtigung</label><select id="wecker" name="wecker"></select><p class="hinweis" id="weckt" aria-live="polite"></p></div>
    <div class="feld"><label for="notiz">Notiz (freiwillig)</label><textarea id="notiz" name="notiz" maxlength="1000" rows="2">${esc(t.notiz)}</textarea></div>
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
      if (r !== 'granted') return schreib(`${wort} gespeichert, aber ohne Benachrichtigung. ${r === 'denied' ? 'Sie sind im Browser gesperrt.' : ''}`);
      if (!pushAn) schreib(`${wort} gespeichert. Die Benachrichtigung wird eingerichtet, lass die App noch kurz offen.`);
      schreib(await pushAbgleich() ? `${wort} gespeichert. ${weckHinweis(z)}` : `${wort} gespeichert, meldet sich aber nur bei geöffneter App. ${pushFehler}`);
    });
  });
  f.titel.placeholder = 'Was willst du nicht vergessen?';
  const lesen = () => ({ ...t, art: f.art.value, titel: f.titel.value.trim(), datum: f.datum.value, zeit: L.istZeit(f.zeit.value) ? f.zeit.value : null, wecker: f.wecker.value, notiz: f.notiz.value.trim() });
  const auffrischen = () => {
    const mit = !!f.zeit.value, wahl = mit ? L.WECKER_MIT_ZEIT : L.WECKER_OHNE_ZEIT, bisher = f.wecker.value || t.wecker;
    const ueblich = { erinnerung: mit ? 'genau' : 'tag', termin: mit ? '60' : 'vortag', frist: mit ? '1440' : 'vortag' }[f.art.value];
    const jetzt = weckerSelbst && wahl.some(w => w[0] === bisher) ? bisher : ueblich;
    f.wecker.innerHTML = wahl.map(([v, n]) => `<option value="${v}" ${v === jetzt ? 'selected' : ''}>${n}</option>`).join('');
    $('#weckt').textContent = L.istTag(f.datum.value) ? weckHinweis(L.weckzeit(lesen())) : '';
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
    <div class="feld"><label for="titel">Was wird eingesammelt?</label><input id="titel" name="titel" maxlength="120" autocomplete="off" placeholder="Einverständniserklärung Wandertag" value="${esc(l?.titel)}"></div>
    <div class="zwei"><div class="feld"><label for="klasse">Klasse</label>${neu ? `<select id="klasse" name="klasse">${stand.klassen.map(k => `<option value="${k.id}" ${k === start ? 'selected' : ''}>${esc(k.name)}</option>`).join('')}</select>` : `<input id="klasse" name="klasse" value="${esc(start.name)}" disabled>`}</div>
      <div class="feld"><label for="frist">Abgabe bis</label><input type="date" id="frist" name="frist" value="${l?.frist || ''}"></div></div>
    <div class="zeile"><input type="checkbox" id="erinnern" name="erinnern" ${l?.wecker ?? true ? 'checked' : ''}><label for="erinnern">Am Abgabetag um 7 Uhr erinnern, falls etwas fehlt</label></div>
    <div class="feld"><span id="wer">Wer gibt ab?</span><div class="titelzeile" style="align-items:center;margin:0"><p class="hinweis" id="zahl" aria-live="polite"></p><span><button type="button" class="wort" data-a="alle" data-v="1">Alle</button>&emsp;<button type="button" class="wort" data-a="alle" data-v="">Niemand</button></span></div>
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
  const zaehlen = () => { const alle = f.querySelectorAll('[name=s]').length; $('#zahl').textContent = `${f.querySelectorAll('[name=s]:checked').length} von ${alle} ausgewählt`; f.erinnern.disabled = !f.frist.value; };
  const fuellen = () => { const k = neu ? L.klasseVon(stand, f.klasse.value) : start; $('#auswahl').innerHTML = schuelerWahl(k, new Set(l ? l.schueler : k.schueler.map(s => s.id))) || '<li class="leise" style="padding:12px 0">In dieser Klasse ist noch niemand.</li>'; zaehlen(); };
  f.addEventListener('input', e => e.target === f.klasse ? fuellen() : zaehlen());
  f.zaehlen = zaehlen;
  fuellen();
  if (neu) f.titel.focus();
}

function klasseDialog(k) {
  const neu = !k;
  const f = oeffnen(`<h2 id="dialog-titel">${neu ? 'Neue Klasse' : 'Klasse bearbeiten'}</h2>
    <div class="feld"><label for="name">Name der Klasse</label><input id="name" name="titel" maxlength="40" autocomplete="off" placeholder="7b Mathematik" value="${esc(k?.name)}"></div>
    ${neu || !k.schueler.length ? '' : `<div class="feld"><span>Schülerinnen und Schüler</span><ul class="namen">${k.schueler.map(s => `<li data-s="${s.id}"><input value="${esc(s.name)}" maxlength="80" aria-label="Name" autocomplete="off"><button type="button" class="wort" data-a="raus" aria-label="${esc(s.name)} entfernen">Entfernen</button></li>`).join('')}</ul><p class="hinweis">Beim Entfernen werden auch die Bewertungen dieser Person gelöscht.</p></div>`}
    <div class="feld"><label for="namen">${neu ? 'Schülerinnen und Schüler' : 'Weitere hinzufügen'}</label><textarea id="namen" name="namen" rows="${neu ? 8 : 3}" placeholder="Ein Name pro Zeile"></textarea><p class="hinweis">Du kannst eine ganze Namensliste einfügen, auch aus Excel. Vornamen genügen.</p></div>
    ${fuss(neu ? '' : `<button type="button" class="wort rot" data-a="klasse-weg" data-id="${k.id}" data-sicher="Mit allen Bewertungen löschen?">Klasse löschen</button>`)}`, () => {
    const name = f.titel.value.trim(), dazu = L.namenLesen(f.namen.value).map(n => ({ id: L.neueId(), name: n }));
    if (!name) return fehlt(f.titel, 'Bitte einen Namen eingeben.');
    const id = k?.id || L.neueId();
    aendern(s => {
      if (neu) s.klassen.push({ id, name, schueler: dazu });
      const kl = L.klasseVon(s, id);
      kl.name = name;
      for (const li of f.querySelectorAll('.namen li')) {
        const p = kl.schueler.find(x => x.id === li.dataset.s), n = li.querySelector('input').value.replace(/\s+/g, ' ').trim();
        if (li.classList.contains('weg')) L.schuelerLoeschen(s, id, li.dataset.s); else if (p && n) p.name = n;
      }
      if (!neu) kl.schueler.push(...dazu);
      kl.schueler.sort(L.nachName); s.klassen.sort(L.nachName);
    }, neu ? `Klasse ${name} angelegt.` : 'Klasse gespeichert.');
    if (neu) { modus = 'eintragen'; location.hash = 'klasse-' + id; }
  });
  if (neu) f.titel.focus();
}

function schuelerDialog(sid) {
  const k = stand.klassen.find(x => x.schueler.some(s => s.id === sid));
  if (!k) return;
  const z = spanne(), e = L.auswertung(stand, { schueler: k.schueler.filter(s => s.id === sid) }, z)[0];
  const tage = [...new Set([...e.verlauf.map(x => x.d), ...(dialog.dataset.s === sid ? dialog.dataset.tage.split(',').filter(Boolean) : [])])].sort().reverse();
  oeffnen(`<div><h2 id="dialog-titel">${esc(e.name)}</h2><p class="leise">${esc(k.name)}, ${z.name}</p></div>
    ${e.verlauf.length ? `<p style="font-size:21px;font-weight:700">Durchschnitt ${L.mittelText(e.mittel)}: ${L.tendenz(e.mittel).name}</p>` : ''}
    ${tage.length ? `<ul class="reihe" style="margin:0">${tage.map(d => `<li><span>${L.zeigeTag(d, { weekday: 'short', day: 'numeric', month: 'short' })}</span>${skala(sid, L.zeigeTag(d), d, stand.noten[sid]?.[d])}</li>`).join('')}</ul>` : '<p class="leise">In diesem Zeitraum ist noch nichts eingetragen.</p>'}
    <div class="ab"><button class="knopf">Schließen</button></div>`, () => {});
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
  sagen(`Sicherung erstellt: ${name}`);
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
  fertig: d => { const t = stand.termine.find(x => x.id === d.id), an = !t.fertig; aendern(() => { t.fertig = an; }, an ? `Erledigt: ${t.titel}` : ''); },
  springe: d => { const f = dialog.querySelector('form'); f.datum.value = L.plusTage(heute(), +d.n); geaendert = true; f.auffrischen(); },
  ohnezeit: () => { geaendert = true; dialog.querySelector('form').zeitWeg(); },
  klasse: d => klasseDialog(L.klasseVon(stand, d.id)),
  'klasse-weg': d => { const n = L.klasseVon(stand, d.id).name; dialog.close(); aendern(s => L.klasseLoeschen(s, d.id), `Klasse ${n} gelöscht.`); },
  raus: (d, el) => { const li = el.closest('li'), weg = li.classList.toggle('weg'); li.querySelector('input').disabled = weg; el.textContent = weg ? 'Behalten' : 'Entfernen'; geaendert = true; },
  modus: d => { modus = d.m; zeichnen(); },
  tag: d => { const t = L.plusTage(notenTag, +d.n); if (t <= heute()) { notenTag = t; zeichnen(); } },
  note: d => {
    aendern(s => L.bewerten(s, d.s, d.d, +d.w));
    if (dialog.open) { const id = document.activeElement?.id, y = dialog.scrollTop; schuelerDialog(d.s); dialog.scrollTop = y; document.getElementById(id) && dialog.querySelector('#' + CSS.escape(id))?.focus({ preventScroll: true }); }
  },
  rest: d => { let n; const k = L.klasseVon(stand, d.id); aendern(s => { n = L.restNeutral(s, k, notenTag); }, 'Alle übrigen stehen auf neutral.'); },
  schueler: d => schuelerDialog(d.s),
  liste: d => listeDialog(stand.listen.find(l => l.id === d.id)),
  'liste-weg': d => { dialog.close(); aendern(s => { s.listen = s.listen.filter(l => l.id !== d.id); }, 'Liste gelöscht.'); location.hash = 'listen'; },
  da: d => { const l = stand.listen.find(x => x.id === d.id); aendern(() => { if (l.da[d.s]) delete l.da[d.s]; else l.da[d.s] = heute(); }); if (L.zahlDa(l) === l.schueler.length) sagen('Alles da. Die Liste ist erledigt.'); },
  offene: d => { nurOffene = d.v === 'true'; zeichnen(); },
  schliessen: d => { const l = stand.listen.find(x => x.id === d.id), an = !l.fertig; aendern(() => { l.fertig = an; }, an ? 'Liste abgeschlossen.' : 'Liste ist wieder offen.'); },
  alle: d => { const f = dialog.querySelector('form'); f.querySelectorAll('[name=s]').forEach(x => { x.checked = !!d.v; }); geaendert = true; f.zaehlen(); },
  zu: () => dialog.close(),
  erlauben: () => erlaubnisHolen().then(zeichnen),
  // Geht den ganzen Weg über den Dienst, genau wie eine echte Erinnerung
  probe: async () => {
    let weg = false; const raus = () => { weg ||= document.hidden; };
    merk('abgemeldet', ''); bestaetigt = { zeiten: null, am: 0 };
    sagen('Einen Moment, das Gerät wird angemeldet.', null, true);
    if (!await pushAbgleich()) return sagen(`Die Probe hat nicht geklappt. ${pushFehler}`, null, true);
    document.addEventListener('visibilitychange', raus);
    sagen('Schließ jetzt die App. Die Probe kommt in etwa zehn Sekunden.', null, true);
    try {
      await self.Wecker.schreiben('probe', Date.now());
      const r = await P.probe();
      sagen(r.ergebnis === 'da' ? 'Die Probe wurde verschickt. Ist nichts erschienen, prüfe in den Einstellungen des Handys die Mitteilungen für Kopffrei.' : `Der Push-Dienst des Handys hat die Probe abgelehnt (${r.status}).`, null, true);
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
zeichnen();
pushAbgleich();
navigator.storage?.persist?.().catch(() => {});
pruefeFaellige();
setInterval(pruefeFaellige, 10000);
