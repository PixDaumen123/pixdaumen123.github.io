// Meldo Lehrkraft: Ansichten und Aktionen
const D = () => Speicher.D, app = $('#app');
const Z = { jahr: null, hj: null, teil: 'verlauf', person: null, unbeantwortet: false, verdeckt: false, art: 'text', regist: false }; // nur Anzeige
const nachName = (a, b) => a.name.localeCompare(b.name, 'de', { numeric: true });
const werte = (t, f) => { const r = []; for (const z of D()[t].values()) if (f(z)) r.push(z); return r; };
const aendern = (...p) => Speicher.aendern(...p);

// ---------- Daten ----------
const jahr = () => Z.jahr || Speicher.ich.schuljahr;
const archiv = () => jahr() !== Speicher.ich.schuljahr;
const folgejahr = j => { const a = +j.slice(0, 4) + 1; return `${a}/${String((a + 1) % 100).padStart(2, '0')}`; };
const halbjahr = d => { const m = alsTag(d).getMonth() + 1; return m >= 8 || m === 1 ? 1 : 2; };
const hj = () => Z.hj || (archiv() ? (imZweiten() ? 2 : 1) : halbjahr(heute()));
const imZweiten = () => { const imJahr = f => D().klassen.get(D().faecher.get(f)?.klasse_id)?.schuljahr === jahr(); // Archiv öffnet mit dem letzten Halbjahr, das Einträge hat
  return [...D().stunden.values()].some(s => halbjahr(s.datum) === 2 && imJahr(s.fach_id)) || [...D().leistungen.values(), ...D().endnoten.values()].some(l => l.halbjahr === 2 && imJahr(l.fach_id)); };
const klassen = j => werte('klassen', k => k.schuljahr === j).sort(nachName);
const faecher = k => werte('faecher', f => f.klasse_id === k).sort(nachName);
const mitglieder = k => werte('mitglieder', m => m.klasse_id === k).sort(nachName);
// Einträge und Verbindungen je Stunde, neu sortiert, sobald sich etwas geändert hat
const ordnung = {}; const zu = (t, st) => { if (ordnung.v !== Speicher.version) { ordnung.v = Speicher.version; for (const n of ['beitraege', 'anwesenheit']) { ordnung[n] = new Map(); for (const z of D()[n].values()) (ordnung[n].get(z.stunde_id) || ordnung[n].set(z.stunde_id, []).get(z.stunde_id)).push(z); } } return ordnung[t].get(st) || []; };
const stundenVon = f => werte('stunden', s => s.fach_id === f).sort((a, b) => b.datum.localeCompare(a.datum) || b.erstellt_am.localeCompare(a.erstellt_am));
const klasseVon = f => D().klassen.get(f.klasse_id);
const nameVon = (st, l) => D().mitglieder.get(D().faecher.get(st.fach_id).klasse_id + '|' + l)?.name || 'Nicht mehr in der Klasse';
const nurLesen = f => klasseVon(f).schuljahr !== Speicher.ich.schuljahr;
const laeuftHeute = s => s.status === 'offen' && s.datum === heute();

// Zählt eine Stunde je Person zusammen. Anwesend ist während der Stunde, wer verbunden ist oder kein Konto hat;
// beim Beenden wird das für alle festgeschrieben, damit spätere Änderungen an der Klasse alte Stunden nicht verschieben.
function zaehle(st) {
  const p = new Map(), hol = l => p.get(l) || p.set(l, { meld: 0, sterne: 0, minus: 0, offen: 0, richtig: 0, fragen: 0, da: false, auto: false, war: true }).get(l);
  let geraete = false;
  for (const a of zu('anwesenheit', st.id)) { hol(a.lernender_id).auto = true; geraete = true; }
  for (const b of zu('beitraege', st.id)) {
    const x = hol(b.lernender_id); x.auto = true;
    if (b.zaehlt) x.meld++; x.sterne += b.sterne; x.minus += b.minus;
    if ((b.art === 'text' || b.art === 'hand') && !b.gesehen && !b.sterne) x.offen++;
    if (b.richtig != null) { x.fragen++; if (b.richtig) x.richtig++; }
  }
  for (const m of mitglieder(D().faecher.get(st.fach_id).klasse_id)) {
    const x = hol(m.lernender_id), t = D().tagesnoten.get(st.id + '|' + m.lernender_id);
    if (st.status !== 'beendet' && (!geraete || !m.zugang)) x.auto = true;
    x.da = t?.anwesend ?? x.auto; x.war = x.da || t?.anwesend === false; // war = gehörte damals schon zur Klasse
  }
  return p;
}
const beenden = st => { const z = zaehle(st); return [...mitglieder(D().faecher.get(st.fach_id).klasse_id).filter(m => D().tagesnoten.get(st.id + '|' + m.lernender_id)?.anwesend == null).map(m => ['tagesnote', { stunde_id: st.id, lernender_id: m.lernender_id, anwesend: z.get(m.lernender_id).da }]), ['stunde', { id: st.id, status: 'beendet' }]]; };
const fortsetzen = st => { const offen = { ...st, status: 'offen' }, z = zaehle(offen); Z.art = 'text'; return [...z].filter(([l, x]) => { const t = D().tagesnoten.get(st.id + '|' + l); return t?.anwesend != null && t.anwesend === x.auto; }).map(([l]) => ['tagesnote', { stunde_id: st.id, lernender_id: l, anwesend: null }]).concat([['stunde', { id: st.id, status: 'offen', datum: heute() }]]); };

// ---------- Noten ----------
const SKALEN = {
  noten: { name: 'Noten 1 bis 6', stufen: [1, 2, 3, 4, 5, 6].map(n => [String(n), n]), einheit: 1, grund: '4', schlecht: 5 },
  tendenz: { name: 'Noten mit Plus und Minus', stufen: [['1+', .7], ['1', 1], ['1-', 1.3], ['2+', 1.7], ['2', 2], ['2-', 2.3], ['3+', 2.7], ['3', 3], ['3-', 3.3], ['4+', 3.7], ['4', 4], ['4-', 4.3], ['5+', 4.7], ['5', 5], ['5-', 5.3], ['6', 6]], einheit: 1, grund: '4', schlecht: 5 },
  punkte: { name: 'Punkte 0 bis 15', stufen: Array.from({ length: 16 }, (_, i) => [String(15 - i), 15 - i]), einheit: -3, grund: '5', schlecht: 2 } };
const wertVon = (f, n) => SKALEN[f.skala].stufen.find(s => s[0] === n)?.[1] ?? null;
const stufe = (f, w) => w == null ? null : SKALEN[f.skala].stufen.reduce((b, s) => Math.abs(s[1] - w) < Math.abs(b[1] - w) - 1e-9 ? s : b)[0];
const mittel = l => { const g = l.reduce((s, [, x]) => s + x, 0); return g ? l.reduce((s, [w, x]) => s + w * x, 0) / g : null; };
const hatNoten = f => [...D().endnoten.values()].some(n => n.fach_id === f && n.note) || [...D().noten.values()].some(n => n.note && D().leistungen.get(n.leistung_id)?.fach_id === f) || [...D().tagesnoten.values()].some(n => n.note && D().stunden.get(n.stunde_id)?.fach_id === f);
function stundenwert(f, x) { // Grundnote, je Stern besser, je Minuspunkt schlechter, nie von selbst schlechter als eine 5
  const s = SKALEN[f.skala], w = (wertVon(f, f.grundnote) ?? wertVon(f, s.grund)) - (x.sterne - x.minus) * f.schritt * s.einheit;
  const beste = s.stufen[0][1]; return s.einheit > 0 ? Math.max(beste, Math.min(w, Math.max(s.schlecht, wertVon(f, f.grundnote)))) : Math.min(beste, Math.max(w, Math.min(s.schlecht, wertVon(f, f.grundnote))));
}
// Alles zu einem Fach und Halbjahr, je Person
function bilanz(f, h) {
  const stunden = stundenVon(f.id).filter(s => s.status !== 'geplant' && halbjahr(s.datum) === h), zaehlung = stunden.map(s => [s, zaehle(s)]);
  const leistungen = werte('leistungen', l => l.fach_id === f.id && l.halbjahr === h).sort((a, b) => a.datum.localeCompare(b.datum));
  const zeilen = mitglieder(f.klasse_id).map(m => {
    const r = { id: m.lernender_id, name: m.name, meld: 0, sterne: 0, minus: 0, offen: 0, richtig: 0, fragen: 0, da: 0, fehlt: 0, noten: {} }, mit = [];
    for (const [s, p] of zaehlung) {
      const x = p.get(m.lernender_id); if (!x.da) { if (x.war) r.fehlt++; continue; }
      r.da++; for (const k of ['meld', 'sterne', 'minus', 'offen', 'richtig', 'fragen']) r[k] += x[k];
      mit.push([D().tagesnoten.get(s.id + '|' + m.lernender_id)?.wert ?? stundenwert(f, x), 1]);
    }
    const ein = { schriftlich: [], muendlich: [] };
    for (const l of leistungen) { const n = D().noten.get(l.id + '|' + m.lernender_id); if (n?.note) { r.noten[l.id] = n.note; ein[l.bereich].push([+n.wert, +l.gewicht]); } }
    r.mitarbeit = mittel(mit);
    r.muendlich = mittel([...(r.mitarbeit == null ? [] : [[r.mitarbeit, 2]]), ...ein.muendlich]);
    r.schriftlich = mittel(ein.schriftlich);
    r.eigenMuendlich = D().endnoten.get([f.id, m.lernender_id, h, 'muendlich'].join('|')); r.eigenVornote = D().endnoten.get([f.id, m.lernender_id, h, 'vornote'].join('|'));
    const mu = r.eigenMuendlich?.note ? +r.eigenMuendlich.wert : r.muendlich;
    r.vornote = mittel([...(mu == null ? [] : [[mu, f.anteil_muendlich]]), ...(r.schriftlich == null ? [] : [[r.schriftlich, 100 - f.anteil_muendlich]])]) ?? mu ?? r.schriftlich;
    return r;
  });
  return { stunden, leistungen, zeilen };
}

// ---------- Rahmen ----------
const weg = () => location.hash.replace(/^#\/?/, '').split('/');
function zeichne() {
  if (!Speicher.token) return zeichneAnmeldung();
  if (!Speicher.ich) { einsetzen(app, `<div class="anmeldung">${MARKE}<p class="leer">${Speicher.offline ? 'Für das erste Laden brauchst du eine Internetverbindung.' : 'Deine Daten werden geladen.'}</p></div>`); return; }
  const [ort = '', id, teil] = weg(); let inhalt = null, fach = null;
  if (ort === 'fach' && (fach = D().faecher.get(id))) inhalt = ansichtFach(fach, teil || 'stunden');
  else if (ort === 'stunde' && D().stunden.get(id) && (fach = D().faecher.get(D().stunden.get(id).fach_id))) inhalt = ansichtStunde(D().stunden.get(id), fach);
  else if (ort === 'leistung' && D().leistungen.get(id) && (fach = D().faecher.get(D().leistungen.get(id).fach_id))) inhalt = ansichtLeistung(D().leistungen.get(id), fach);
  else if (ort === 'person' && (fach = D().faecher.get(id)) && D().mitglieder.get(fach.klasse_id + '|' + teil)) inhalt = ansichtPerson(fach, teil);
  if (fach) { const j = klasseVon(fach)?.schuljahr; Z.jahr = j === Speicher.ich.schuljahr ? null : j; }
  const start = inhalt == null;
  const chat = $('.verlauf'), unten = chat && innerHeight + scrollY > document.documentElement.scrollHeight - 90, schluessel = chat?.dataset.key;
  einsetzen(app, `<div class="app ${start ? 'start' : ''}">${leiste(fach?.id)}<main class="inhalt ${Z.verdeckt ? 'verdeckt' : ''}" data-key="${esc(start ? 'start' : ort + id)}">${archiv() ? `<div class="archivband"><span>Archiv ${esc(jahr())}, nur zum Lesen</span><button type="button" class="link" data-a="jahrZeigen" data-j="">Zum aktuellen Schuljahr</button></div>` : ''}${inhalt ?? ansichtStart()}</main></div>`);
  const jetzt = $('.verlauf'); if (jetzt && jetzt.dataset.live && (unten || schluessel !== jetzt.dataset.key) && Z.teil === 'verlauf') scrollTo(0, document.documentElement.scrollHeight);
  document.title = start ? 'Meldo für Lehrkräfte' : `${klasseVon(fach).name} ${fach.name}, Meldo`;
}
Speicher.beiAenderung = () => { if (!zeichne.bald) zeichne.bald = requestAnimationFrame(() => { zeichne.bald = 0; zeichne(); }); };

function leiste(aktiv) {
  const S = Speicher, wartet = S.ablage.length;
  const stand = S.abgemeldet ? `${sym('cloud-off')}<button type="button" class="link" data-a="neuAnmelden">Bitte neu anmelden</button>`
    : S.offline ? `${sym('cloud-off')}<span>Offline${wartet ? `, ${mehrzahl(wartet, 'Änderung wartet', 'Änderungen warten')}` : ''}</span>` : '';
  return `<nav class="leiste" aria-label="Klassen"><a class="marke-link" href="#/">${MARKE}</a>
    <button type="button" class="jahr" data-a="jahrMenue"><span>Schuljahr ${esc(jahr())}</span>${sym('chevron-down')}</button>
    ${klassen(jahr()).map(k => `<section class="nav-klasse" data-key="${k.id}"><div><span>${esc(k.name)}</span>${archiv() ? '' : symKnopf('more-horizontal', `Klasse ${k.name} bearbeiten`, `data-a="klasseMenue" data-id="${k.id}"`)}</div>
      ${faecher(k.id).map(f => `<a href="#/fach/${f.id}" data-key="${f.id}" class="${f.id === aktiv ? 'aktiv' : ''}" ${f.id === aktiv ? 'aria-current="page"' : ''}><span>${esc(f.name)}</span>${stundenVon(f.id).some(laeuftHeute) ? '<span class="laeuft" title="Stunde läuft"></span>' : ''}</a>`).join('')}</section>`).join('')}
    ${archiv() ? '' : '<button type="button" class="link" data-a="klasseNeu">Klasse anlegen</button>'}
    <div class="leiste-fuss"><button type="button" class="konto" data-a="konto">${sym('user')}<span>${esc(S.ich.name)}</span></button></div><div class="stand" role="status">${stand}</div></nav>`;
}

function ansichtStart() {
  const ks = klassen(jahr());
  if (!ks.length) return `<h1>Schuljahr ${esc(jahr())}</h1><div class="leer"><h2>Noch keine Klasse</h2><p>Lege deine erste Klasse mit ihren Fächern an.</p><button type="button" class="k haupt" data-a="klasseNeu">Klasse anlegen</button></div>`;
  return `<h1>Schuljahr ${esc(jahr())}</h1>${ks.map(k => `<section class="abschnitt" data-key="${k.id}"><h2>${esc(k.name)}</h2><ul class="liste">${faecher(k.id).map(f => { const s = stundenVon(f.id), l = s.find(laeuftHeute), z = s.find(x => x.status !== 'geplant');
    return `<li><div class="zeile"><a class="wachs haupttext" href="#/fach/${f.id}">${esc(f.name)}</a><small>${z && !l ? 'zuletzt ' + datum(z.datum) : ''}</small>${archiv() ? '' : `<button type="button" class="k klein ${l ? 'haupt' : ''}" data-a="stundeStart" data-id="${f.id}">${l ? 'Zur Stunde' : 'Stunde starten'}</button>`}</div></li>`; }).join('') || '<li><p class="zeile neben">Noch kein Fach</p></li>'}</ul></section>`).join('')}`;
}

function kopfFach(f, teil) {
  const lauf = stundenVon(f.id).find(laeuftHeute), k = klasseVon(f), t = (id, n) => `<a href="#/fach/${f.id}/${id}" class="${teil === id ? 'aktiv' : ''}" ${teil === id ? 'aria-current="page"' : ''}>${n}</a>`;
  return `<a class="zurueck" href="#/">${sym('chevron-left')}Klassen</a><div class="kopf"><h1>${esc(k.name)} ${esc(f.name)}</h1>${nurLesen(f) ? '' : `<div class="kopf-knoepfe"><button type="button" class="k haupt" data-a="stundeStart" data-id="${f.id}">${lauf ? 'Zur Stunde' : 'Stunde starten'}</button>${symKnopf('settings', 'Einstellungen', `data-a="fachEinstellungen" data-id="${f.id}"`)}</div>`}</div>
    <nav class="reiter" aria-label="Bereiche">${t('stunden', 'Stunden')}${t('noten', 'Noten')}${t('lernende', 'Lernende')}</nav>`;
}
const hjWahl = () => `<div class="umschalter" role="group" aria-label="Halbjahr">${[1, 2].map(n => `<button type="button" data-a="hj" data-n="${n}" class="${hj() === n ? 'aktiv' : ''}" aria-pressed="${hj() === n}">${n}. Halbjahr</button>`).join('')}</div>`;

function ansichtFach(f, teil) {
  if (teil === 'noten') return kopfFach(f, teil) + teilNoten(f);
  if (teil === 'lernende') return kopfFach(f, teil) + teilLernende(f);
  const s = stundenVon(f.id), lesen = nurLesen(f);
  return kopfFach(f, 'stunden') + (s.length ? `<ul class="liste">${s.map(x => { let m = 0, st = 0; for (const b of zu('beitraege', x.id)) { m += b.zaehlt; st += b.sterne; }
    return `<li data-key="${x.id}"><a class="zeile" href="#/stunde/${x.id}"><span class="tag">${datum(x.datum)}</span><span class="wachs haupttext">${esc(x.titel || '')}</span>${x.status === 'geplant' ? '<span class="schild">geplant</span>' : laeuftHeute(x) ? '<span class="schild jetzt">läuft</span>' : `<small>${mehrzahl(m, 'Meldung', 'Meldungen')}</small>`}</a></li>`; }).join('')}</ul>`
    : '<div class="leer"><h2>Noch keine Stunde</h2><p>Jede Stunde wird hier mit Datum und Verlauf gespeichert.</p></div>')
    + (lesen ? '' : `<div class="werkzeug"><button type="button" class="link" data-a="stundePlanen" data-id="${f.id}">Stunde vorbereiten</button></div>`);
}

const noteKnopf = (gesetzt, vorschlag, attr, lesen, was) => `<button type="button" class="note ${gesetzt ? '' : 'vorschlag'}" ${attr} ${lesen ? 'disabled' : ''} aria-label="${esc(was)}: ${gesetzt ? esc(gesetzt) : vorschlag ? 'Vorschlag ' + esc(vorschlag) : 'keine Note'}">${esc(gesetzt || vorschlag || '–')}</button>`;

function teilNoten(f) {
  const h = hj(), b = bilanz(f, h), lesen = nurLesen(f), offen = b.zeilen.some(z => !z.eigenVornote?.note && z.vornote != null);
  return `<div class="werkzeug"><div>${hjWahl()}</div><div>${lesen ? '' : `<button type="button" class="k klein" data-a="leistungNeu" data-id="${f.id}">${sym('plus')}Noten eintragen</button>`}${symKnopf('download', 'Als Tabelle speichern', `data-a="csv" data-id="${f.id}"`)}${symKnopf('printer', 'Drucken', 'data-a="drucken"')}</div></div>
  ${b.zeilen.length ? `<div class="tafel-rahmen"><table><thead><tr><th scope="col">Name</th><th scope="col">Vornote</th><th scope="col">Mündlich</th><th scope="col">Schriftlich</th>${b.leistungen.map(l => `<th scope="col"><button type="button" data-a="gehe" data-ziel="#/leistung/${l.id}">${esc(l.titel)}</button></th>`).join('')}<th scope="col" class="z">Meldungen</th></tr></thead><tbody>
    ${b.zeilen.map(z => { const at = a => `data-a="endnote" data-art="${a}" data-id="${f.id}" data-l="${z.id}"`;
      return `<tr data-key="${z.id}"><td class="name"><a href="#/person/${f.id}/${z.id}">${esc(z.name)}</a></td><td>${noteKnopf(z.eigenVornote?.note, stufe(f, z.vornote), at('vornote'), lesen, 'Vornote ' + z.name)}</td><td>${noteKnopf(z.eigenMuendlich?.note, stufe(f, z.muendlich), at('muendlich'), lesen, 'Mündlich ' + z.name)}</td><td>${z.schriftlich == null ? '–' : zahl(z.schriftlich)}</td>${b.leistungen.map(l => `<td>${esc(z.noten[l.id] || '–')}</td>`).join('')}<td class="z">${z.meld}</td></tr>`; }).join('')}</tbody></table></div>
  <div class="werkzeug"><small>Gestrichelt ist ein Vorschlag. Antippen und wählen speichert die Note.</small>${lesen || !offen ? '' : `<button type="button" class="link" data-a="vornotenAlle" data-id="${f.id}">Alle Vornoten-Vorschläge übernehmen</button>`}</div>`
  : `<div class="leer"><h2>Noch keine Lernenden</h2><p>Trage zuerst die Klassenliste ein.</p><a class="k" href="#/fach/${f.id}/lernende">Zur Klassenliste</a></div>`}`;
}

function teilLernende(f) {
  const k = klasseVon(f), m = mitglieder(k.id), lesen = nurLesen(f), ohne = m.filter(x => x.eigen && !x.zugang && x.benutzer);
  return `<div class="werkzeug"><span class="neben">${mehrzahl(m.length, 'Person', 'Personen')}</span>${lesen ? '' : `<div><button type="button" class="k klein" data-a="namenEintragen" data-id="${k.id}">${sym('plus')}Namen eintragen</button><button type="button" class="k klein" data-a="beitritt" data-id="${k.id}">${sym('qr-code')}Klassencode</button></div>`}</div>
  ${m.length ? `<ul class="liste">${m.map(x => `<li data-key="${x.lernender_id}"><div class="zeile"><a class="wachs haupttext" href="#/person/${f.id}/${x.lernender_id}">${esc(x.name)}</a><small>${x.zugang ? '' : 'ohne Zugang'}</small>${lesen ? '' : symKnopf('more-horizontal', `${x.name} bearbeiten`, `data-a="personMenue" data-k="${k.id}" data-id="${x.lernender_id}"`)}</div></li>`).join('')}</ul>${!lesen && ohne.length ? `<div class="werkzeug"><button type="button" class="link" data-a="zugaenge" data-id="${k.id}">Zugangsdaten für ${mehrzahl(ohne.length, 'Person', 'Personen')} erstellen</button></div>` : ''}`
  : '<div class="leer"><h2>Klassenliste ist leer</h2><p>Trage die Namen ein oder zeige den Klassencode, damit sich die Klasse selbst anmeldet.</p></div>'}`;
}

function ansichtLeistung(l, f) {
  const lesen = nurLesen(f), m = mitglieder(f.klasse_id), alle = m.map(x => D().noten.get(l.id + '|' + x.lernender_id)).filter(n => n?.note);
  return `<a class="zurueck" style="display:inline-flex" href="#/fach/${f.id}/noten">${sym('chevron-left')}Noten</a><div class="kopf"><div><h1>${esc(l.titel)}</h1><p class="neben">${esc(klasseVon(f).name)} ${esc(f.name)}, ${l.bereich === 'schriftlich' ? 'schriftlich' : 'mündlich'}, ${datum(l.datum, 'zahl')}</p></div>${lesen ? '' : `<div class="kopf-knoepfe">${symKnopf('pencil', 'Bearbeiten', `data-a="leistungBearbeiten" data-id="${l.id}"`)}${symKnopf('trash-2', 'Löschen', `data-a="leistungLoeschen" data-id="${l.id}"`)}</div>`}</div>
  <div class="werkzeug"><small>${f.skala === 'tendenz' ? 'Zum Beispiel 2+ oder 3-. ' : ''}Enter springt weiter.</small><span class="neben">${alle.length ? `Schnitt ${zahl(mittel(alle.map(n => [+n.wert, 1])), 2)}, ${alle.length} von ${m.length}` : ''}</span></div>
  <ul class="liste" id="noteneingabe">${m.map(x => `<li data-key="${x.lernender_id}"><label class="zeile"><span class="wachs haupttext">${esc(x.name)}</span><input style="width:84px;text-align:center;font-weight:700" ${f.skala === 'tendenz' ? '' : 'inputmode="numeric"'} maxlength="3" autocomplete="off" enterkeyhint="next" data-c="note" data-l="${x.lernender_id}" data-id="${l.id}" value="${esc(D().noten.get(l.id + '|' + x.lernender_id)?.note || '')}" ${lesen ? 'disabled' : ''}></label></li>`).join('')}</ul>`;
}

function ansichtPerson(f, l) {
  const h = hj(), b = bilanz(f, h), z = b.zeilen.find(x => x.id === l), lesen = nurLesen(f), da = b.zeilen.filter(x => x.da), schnitt = da.length ? da.reduce((s, x) => s + x.meld, 0) / da.length : null;
  const ids = new Set(b.stunden.map(s => s.id)), texte = werte('beitraege', x => x.lernender_id === l && ids.has(x.stunde_id) && x.text).sort((x, y) => y.erstellt_am.localeCompare(x.erstellt_am));
  const at = a => `data-a="endnote" data-art="${a}" data-id="${f.id}" data-l="${l}"`;
  return `<a class="zurueck" style="display:inline-flex" href="#/fach/${f.id}/noten">${sym('chevron-left')}${esc(klasseVon(f).name)} ${esc(f.name)}</a><div class="kopf"><h1>${esc(z.name)}</h1>${hjWahl()}</div>
  <section class="abschnitt"><h2>Mitarbeit</h2><dl class="werte"><div><dt>Meldungen</dt><dd>${z.meld} <small>Klasse ${zahl(schnitt)}</small></dd></div><div><dt>Sterne</dt><dd>${z.sterne}</dd></div><div><dt>Minuspunkte</dt><dd>${z.minus}</dd></div><div><dt>Ohne Rückmeldung</dt><dd>${z.offen}</dd></div><div><dt>Anwesend</dt><dd>${z.da} <small>von ${z.da + z.fehlt}</small></dd></div>${z.fragen ? `<div><dt>Fragen richtig</dt><dd>${z.richtig} <small>von ${z.fragen}</small></dd></div>` : ''}</dl></section>
  <div class="zweispaltig"><section class="abschnitt"><h2>Noten</h2><ul class="liste">
    <li><div class="zeile"><span class="wachs haupttext">Vornote</span>${noteKnopf(z.eigenVornote?.note, stufe(f, z.vornote), at('vornote'), lesen, 'Vornote')}</div></li><li><div class="zeile"><span class="wachs haupttext">Mündlich</span>${noteKnopf(z.eigenMuendlich?.note, stufe(f, z.muendlich), at('muendlich'), lesen, 'Mündlich')}</div></li>
    ${z.mitarbeit == null ? '' : `<li><div class="zeile"><span class="wachs">Mitarbeit <small>zählt mündlich doppelt</small></span><b>${zahl(z.mitarbeit)}</b></div></li>`}
    ${b.leistungen.map(x => `<li><a class="zeile" href="#/leistung/${x.id}"><span class="wachs">${esc(x.titel)} <small>${x.bereich === 'schriftlich' ? 'schriftlich' : 'mündlich'}</small></span><b>${esc(z.noten[x.id] || '–')}</b></a></li>`).join('')}</ul></section>
  <section class="abschnitt"><h2><label for="notiz">Notiz</label></h2><textarea id="notiz" style="margin-top:12px" rows="5" maxlength="1000" data-c="notiz" data-id="${f.id}" data-l="${l}" ${lesen ? 'disabled' : ''} placeholder="Nur für dich sichtbar">${esc(z.eigenVornote?.notiz || '')}</textarea></section></div>
  ${texte.length ? `<section class="abschnitt"><h2>Geschrieben</h2><ul class="verlauf">${texte.slice(0, 60).map(x => `<li><div class="eintrag"><div><a href="#/stunde/${x.stunde_id}">${datum(D().stunden.get(x.stunde_id).datum)}</a><p>${esc(x.text)}</p></div>${lesen ? '' : rueck(x)}</div></li>`).join('')}</ul></section>` : ''}`;
}

// ---------- Stunde ----------
const doppelstern = `<span class="doppel">${sym('star')}${sym('star')}</span>`;
function rueck(b, antworten) {
  const k = (n, an, inhalt, titel, kl = '') => `<button type="button" class="sk ${kl} ${an ? 'an' : ''}" data-a="rueck" data-id="${b.id}" data-w="${n}" aria-pressed="${an}" title="${titel}" aria-label="${titel}">${inhalt}</button>`;
  return `<div class="rueck">${k('gesehen', b.gesehen && !b.sterne, sym('check'), 'Gesehen')}${k(1, b.sterne === 1, sym('star'), 'Stern', 'stern')}${k(2, b.sterne === 2, doppelstern, 'Zwei Sterne', 'stern')}${antworten ? symKnopf('corner-up-left', 'Antworten', `data-a="antworten" data-id="${b.id}"`) : ''}</div>`;
}
function eintrag(st, b, lesen) {
  const n = `<b class="wer-name">${esc(nameVon(st, b.lernender_id))}</b><time>${uhrzeit(b.dran_am || b.erstellt_am)}</time>`;
  if (b.art === 'lehrer') return `<li data-key="${b.id}"><div class="eintrag"><div>${n}<p class="neben">${b.minus ? 'Minuspunkt' : b.sterne ? (b.sterne === 2 ? 'Zwei Sterne' : 'Stern') + ' für einen Beitrag' : 'Meldung notiert'}</p></div>${lesen ? '' : `<div class="rueck">${symKnopf('trash-2', 'Entfernen', `data-a="beitragWeg" data-id="${b.id}"`)}</div>`}</div></li>`;
  const antw = werte('nachrichten', x => x.bezug_id === b.id).sort((x, y) => x.erstellt_am.localeCompare(y.erstellt_am));
  return `<li data-key="${b.id}"><div class="eintrag"><div>${n}<p ${b.art === 'hand' ? 'class="neben"' : ''}>${b.art === 'hand' ? (b.hand === 'dran' ? 'Ist dran' : b.dran_am ? 'Hat sich gemeldet und war dran' : 'Hat sich gemeldet') : esc(b.text)}</p>${antw.map(a => `<p class="antwort">${esc(a.text)}</p>`).join('')}</div>${lesen ? '' : rueck(b, b.art === 'text')}</div></li>`;
}
function frageBlock(st, f, lesen) {
  const ant = werte('beitraege', b => b.frage_id === f.id), lauf = f.status === 'offen';
  const knopf = (a, t) => `<button type="button" class="link" data-a="frageSetzen" data-id="${f.id}" data-w='${JSON.stringify(a)}'>${t}</button>`;
  const inhalt = f.typ === 'auswahl' ? f.optionen.map(o => { const w = ant.filter(b => b.wahl === o.k), r = f.richtig.includes(o.k);
    return `<div class="option"><button type="button" class="buchstabe ${r ? 'richtig' : ''} ${o.k.length > 1 ? 'wort' : ''}" data-a="loesung" data-id="${f.id}" data-k="${esc(o.k)}" aria-pressed="${r}" title="Als richtig markieren" ${lesen ? 'disabled' : ''}>${esc(o.k)}</button><div>${esc(o.t || '')}<div class="balken"><i style="width:${ant.length ? w.length / ant.length * 100 : 0}%"></i></div></div><b>${w.length}</b>${w.length ? `<span class="wer">${w.map(b => esc(nameVon(st, b.lernender_id))).sort().join(', ')}</span>` : ''}</div>`; }).join('')
    : `<ul class="verlauf">${ant.map(b => `<li data-key="${b.id}"><div class="eintrag"><div><b class="wer-name">${esc(nameVon(st, b.lernender_id))}</b>${b.richtig == null ? '' : ` <span class="schild">${b.richtig ? 'richtig' : 'falsch'}</span>`}<p>${esc(b.text)}</p>${b.richtig == null || lesen ? '' : `<button type="button" class="link" data-a="richtigDrehen" data-id="${b.id}">Als ${b.richtig ? 'falsch' : 'richtig'} werten</button>`}</div>${lesen ? '' : rueck(b)}</div></li>`).join('')}</ul>`;
  const wertbar = f.typ === 'auswahl' ? f.richtig.length : f.loesungen.length;
  return `<li data-key="${f.id}"><div class="von-mir"><p><b>${esc(f.text || 'Mündlich gestellte Frage')}</b></p>${f.loesungen.length ? `<p class="neben">Lösung: ${esc(f.loesungen.join(' oder '))}</p>` : ''}${inhalt}<div class="fuss"><span>${mehrzahl(ant.length, 'Antwort', 'Antworten')}${f.typ === 'auswahl' && !wertbar && !lesen ? '. Tippe die richtige Antwort an.' : ''}</span>${lesen ? '' : `<span>${lauf ? knopf({ status: 'geschlossen' }, 'Schließen') : ''} ${wertbar && !f.aufgeloest ? knopf({ status: 'geschlossen', aufgeloest: true }, 'Lösung zeigen') : ''}</span>`}</div></div></li>`;
}
function ansichtStunde(st, f) {
  const lesen = nurLesen(f), lauf = laeuftHeute(st), plan = st.status === 'geplant', z = zaehle(st), ms = mitglieder(f.klasse_id), alle = zu('beitraege', st.id);
  const oben = lauf ? alle.filter(b => b.hand === 'oben').sort((a, b) => a.erstellt_am.localeCompare(b.erstellt_am)) : [], wann = b => b.dran_am || b.erstellt_am;
  let ev = [...alle.filter(b => b.art !== 'antwort' && !oben.includes(b)).map(b => [wann(b), b.lernender_id, () => eintrag(st, b, lesen), b]),
    ...werte('nachrichten', n => n.stunde_id === st.id && !n.an).map(n => [n.erstellt_am, null, () => `<li data-key="${n.id}"><div class="von-mir"><p>${esc(n.text)}</p><div class="fuss">An alle, ${uhrzeit(n.erstellt_am)}</div></div></li>`]),
    ...werte('fragen', q => q.stunde_id === st.id && q.gestartet_am).map(q => [q.gestartet_am, null, () => frageBlock(st, q, lesen)])].sort((a, b) => a[0].localeCompare(b[0]));
  const offen = ev.filter(e => e[3] && (e[3].art === 'text' || e[3].art === 'hand') && !e[3].gesehen && !e[3].sterne).length;
  if (Z.person) ev = ev.filter(e => e[1] === Z.person); if (Z.unbeantwortet) ev = ev.filter(e => e[3] && !e[3].gesehen && !e[3].sterne && e[3].art !== 'lehrer');
  const entwurf = werte('fragen', q => q.stunde_id === st.id && !q.gestartet_am).sort((a, b) => a.erstellt_am.localeCompare(b.erstellt_am));
  const klasse = [...ms].map(m => { const x = z.get(m.lernender_id), t = D().tagesnoten.get(st.id + '|' + m.lernender_id), at = `data-l="${m.lernender_id}" data-id="${st.id}"`, zeig = (n, s, kl, a, titel) => lesen || plan || !x.da ? `<span class="zaehler ${kl} ${n ? 'hat' : ''}">${n || ''}</span>` : `<button type="button" class="zaehler ${kl} ${n ? 'hat' : ''}" data-a="${a}" ${at} title="${titel}" aria-label="${titel} für ${esc(m.name)}, bisher ${n}">${s}${n || ''}</button>`;
    return `<tr data-key="${m.lernender_id}" class="${x.da ? '' : 'fehlt'}"><td class="name"><button type="button" class="wer-name" data-a="personStunde" ${at}>${esc(m.name)}</button>${Speicher.online.has(m.lernender_id) && lauf ? '<span class="da" title="verbunden"></span>' : ''}</td>${x.da ? `<td>${zeig(x.meld, striche(x.meld) || (x.meld ? '' : sym('hand')), '', 'strich', 'Meldung notieren')}</td><td>${zeig(x.sterne, sym('star'), 'stern', 'stern', 'Stern')}</td><td>${zeig(x.minus, sym('minus'), 'minus', 'minus', 'Minuspunkt')}</td>${lauf || plan ? '' : `<td>${noteKnopf(t?.note, stufe(f, stundenwert(f, x)), `data-a="tagesnote" ${at}`, lesen, 'Stundennote ' + m.name)}</td>`}` : `<td colspan="${lauf || plan ? 3 : 4}">fehlt${lesen ? '' : ` <button type="button" class="link" data-a="istDa" ${at}>ist da</button>`}</td>`}</tr>`; }).join('');
  const da = ms.filter(m => z.get(m.lernender_id).da).length;
  return `<a class="zurueck" style="display:inline-flex" href="#/fach/${f.id}">${sym('chevron-left')}${esc(klasseVon(f).name)} ${esc(f.name)}</a>
  <div class="kopf"><div><h1><span class="lang-datum">${datum(st.datum, 'lang')}</span><span class="kurz-datum">${datum(st.datum)}</span></h1>${lesen ? `<p class="neben">${esc(st.titel || '')}</p>` : `<button type="button" class="link" data-a="stundeThema" data-id="${st.id}">${esc(st.titel || 'Thema eintragen')}</button>`}</div>
    ${lesen ? '' : `<div class="kopf-knoepfe">${lauf ? `${symKnopf(Z.verdeckt ? 'eye' : 'eye-off', Z.verdeckt ? 'Namen zeigen' : 'Namen verbergen', 'data-a="verdecken"')}<button type="button" class="k" data-a="stundeStatus" data-s="beendet" data-id="${st.id}"><span class="lang-datum">Stunde beenden</span><span class="kurz-datum">Beenden</span></button>` : plan ? `<button type="button" class="k haupt" data-a="stundeStatus" data-s="offen" data-id="${st.id}">Stunde starten</button>` : ''}${symKnopf('more-horizontal', 'Mehr', `data-a="stundeMenue" data-id="${st.id}"`)}</div>`}</div>
  <div class="stunde ${lauf ? 'live' : ''}" data-teil="${Z.teil}"><div class="reiter">${[['verlauf', 'Verlauf'], ['klasse', 'Klasse']].map(([t, n]) => `<button type="button" data-a="teil" data-t="${t}" class="${Z.teil === t ? 'aktiv' : ''}">${n}${t === 'verlauf' && oben.length ? ` (${oben.length})` : ''}</button>`).join('')}</div>
    <section class="teil-verlauf" aria-label="Verlauf"><div class="spalte-kopf"><h2>Verlauf</h2>${Z.person ? `<button type="button" class="link" data-a="personFilter" data-l="">Alle zeigen</button>` : offen || Z.unbeantwortet ? `<button type="button" class="link" data-a="unbeantwortet" aria-pressed="${Z.unbeantwortet}">${Z.unbeantwortet ? 'Alle zeigen' : `${offen} ohne Rückmeldung`}</button>` : ''}</div>
      ${oben.length ? `<div class="haende"><div class="haende-kopf"><span>${sym('hand')}${mehrzahl(oben.length, 'Meldung', 'Meldungen')}</span>${oben.length > 1 ? symKnopf('shuffle', 'Zufällig aufrufen, wer seltener dran war zuerst', `data-a="zufall" data-id="${st.id}"`) : ''}</div><ul>${oben.map(b => `<li data-key="${b.id}"><span class="wachs wer-name">${esc(nameVon(st, b.lernender_id))}</span><button type="button" class="k klein" data-a="aufrufen" data-id="${b.id}">Aufrufen</button></li>`).join('')}</ul></div>` : ''}
      <ul class="verlauf" data-key="v${st.id}" ${lauf ? 'data-live="1"' : ''}>${ev.map(e => e[2]()).join('')}</ul>
      ${ev.length || oben.length || entwurf.length ? '' : `<div class="leer"><p>${lauf ? 'Hier erscheint, was die Klasse meldet und schreibt. Nur du siehst es.' : plan ? 'Du kannst schon Fragen vorbereiten.' : 'In dieser Stunde gibt es keine Einträge.'}</p></div>`}
      ${!lesen && (lauf || plan) ? `${entwurf.length ? `<ul class="vorbereitet">${entwurf.map(q => `<li data-key="${q.id}"><span class="wachs">${esc(q.text || 'Mündliche Frage')}</span>${lauf ? `<button type="button" class="k klein" data-a="frageSetzen" data-id="${q.id}" data-w='{"status":"offen"}'>Stellen</button>` : ''}${symKnopf('trash-2', 'Entfernen', `data-a="frageSetzen" data-id="${q.id}" data-w='{"weg":true}'`)}</li>`).join('')}</ul>` : ''}${schreibfeld(st, plan)}` : ''}</section>
    <section class="teil-klasse" aria-label="Klasse"><div class="spalte-kopf"><h2>Klasse</h2><span class="neben">${plan ? '' : `${da} von ${ms.length} da`}</span></div>
      ${ms.length ? `<table class="klasse-tab"><thead><tr><th scope="col">Name</th><th scope="col">Meldungen</th><th scope="col">Sterne</th><th scope="col">Minus</th>${lauf || plan ? '' : '<th scope="col">Note</th>'}</tr></thead><tbody>${klasse}</tbody></table>` : `<div class="leer"><p>Noch niemand in der Klasse.</p><a class="k" href="#/fach/${f.id}/lernende">Zur Klassenliste</a></div>`}</section></div>`;
}
const ANTWORTARTEN = [['text', 'Antworten im Chat'], ['kurz', 'Kurze Antwort'], ['abcd', 'A bis D'], ['abc', 'A bis C'], ['janein', 'Ja oder Nein'], ['rf', 'Richtig oder Falsch']];
const OPTIONEN = { abcd: ['A', 'B', 'C', 'D'], abc: ['A', 'B', 'C'], janein: ['Ja', 'Nein'], rf: ['Richtig', 'Falsch'] };
function schreibfeld(st, plan) {
  const o = OPTIONEN[Z.art];
  return `<form class="schreiben" data-f="senden" data-id="${st.id}"><textarea name="text" rows="1" maxlength="2000" data-halten="${plan ? 'p' : 'l'}" placeholder="${plan ? 'Frage vorbereiten' : 'An alle schreiben'}" aria-label="${plan ? 'Frage vorbereiten' : 'An alle schreiben'}"></textarea>
    ${o ? `<div class="optionen-feld ${o[0] === 'A' ? '' : 'wort'}" data-halten="${Z.art}">${o.map((k, i) => `<div><b>${k}</b>${o[0] === 'A' ? `<input name="o${i}" maxlength="200" placeholder="Text, falls nötig" aria-label="Antwort ${k}">` : '<span></span>'}<label><input type="checkbox" name="r${i}">richtig</label></div>`).join('')}</div>` : Z.art === 'kurz' ? `<div class="optionen-feld" data-halten="kurz"><input name="loesung" maxlength="300" placeholder="Lösung, mehrere mit Komma trennen (freiwillig)" aria-label="Lösung"></div>` : ''}
    <div class="schreiben-fuss"><select name="art" data-c="art" aria-label="Wie wird geantwortet?">${ANTWORTARTEN.filter(a => !plan || a[0] !== 'text').map(([w, t]) => `<option value="${w}" ${Z.art === w ? 'selected' : ''}>${t}</option>`).join('')}</select>${plan || Z.art === 'text' ? '' : '<button type="button" class="k" data-a="vorbereiten">Für später</button>'}<button type="submit" class="k haupt">${plan ? 'Vorbereiten' : 'Senden'}</button></div></form>`;
}

// ---------- Anmeldung ----------
function zeichneAnmeldung() {
  const r = Z.regist;
  einsetzen(app, `<main class="anmeldung" data-key="anmeldung">${MARKE}<h1>${r ? 'Konto anlegen' : 'Anmelden'}</h1><p class="neben">Für Lehrkräfte</p>
    <form data-f="anmelden" novalidate>${r ? feld('name', 'Name, den die Klasse sieht', 'maxlength="60" autocomplete="name" placeholder="Herr Yilmaz"') : ''}${feld('benutzer', 'Benutzername', 'autocomplete="username" autocapitalize="none" spellcheck="false" maxlength="30" required')}
    ${feld('passwort', r ? 'Passwort (mindestens 10 Zeichen)' : 'Passwort', `type="password" autocomplete="${r ? 'new-password' : 'current-password'}" required`)}<p class="fehler" role="alert"></p><button type="submit" class="k haupt voll">${r ? 'Konto anlegen' : 'Anmelden'}</button></form>
    <div class="wechsel"><button type="button" class="link" data-a="regist">${r ? 'Ich habe schon ein Konto' : 'Neues Konto anlegen'}</button><a class="link" href="./">Zur Seite für Lernende</a></div></main>`);
}

// ---------- Dialoge ----------
function notenwahl(f, titel, gesetzt, vorschlagWert, fn) {
  const s = SKALEN[f.skala], sp = f.skala === 'noten' ? 6 : 4;
  dialog({ titel, ok: '', html: `${vorschlagWert == null ? '' : `<p class="neben">Berechnet: ${zahl(vorschlagWert, 2)}</p>`}<div class="notenwahl" style="--sp:${sp}">${s.stufen.map(([n]) => `<button type="button" data-n="${n}" class="${n === gesetzt ? 'aktiv' : ''}">${n}</button>`).join('')}</div>${gesetzt ? `<button type="button" class="link" style="margin-top:16px" data-n="">${vorschlagWert == null ? 'Note entfernen' : 'Zurück zum Vorschlag'}</button>` : ''}`,
    bereit: d => { d.addEventListener('click', e => { const b = e.target.closest('[data-n]'); if (b) d.fertig({ n: b.dataset.n || null }); }); } }).then(r => r && 'n' in r && fn(r.n, r.n ? wertVon(f, r.n) : null));
}
function jahrDialog() {
  const alt = Speicher.ich.schuljahr, vor = folgejahr(alt), ks = klassen(alt), hoch = n => n.replace(/\d+/, z => +z + 1);
  dialog({ titel: 'Neues Schuljahr', ok: 'Schuljahr starten', breit: true, html: `<p>${esc(alt)} kommt ins Archiv und bleibt vollständig lesbar. Übernommene Klassen behalten Lernende und Fächer, die Noten beginnen neu.</p>${feld('name', 'Schuljahr', 'maxlength="7" required', vor)}
    ${ks.length ? `<ul class="liste" style="margin-top:18px">${ks.map((k, i) => `<li><div class="zeile"><label class="haken wachs" style="margin:0"><input type="checkbox" name="k${i}" checked>${esc(k.name)} übernehmen als</label><input name="n${i}" value="${esc(hoch(k.name))}" maxlength="40" style="width:120px" aria-label="Neuer Name für ${esc(k.name)}"></div></li>`).join('')}</ul>` : ''}`,
    pruefen: w => {
      const m = w.name.trim().match(/^(\d{4})\/(\d{2})$/); if (!m || (+m[1] + 1) % 100 !== +m[2]) throw new Error('Schuljahr bitte so angeben: 2027/28');
      if ([...D().klassen.values()].some(k => k.schuljahr === w.name.trim()) || w.name.trim() === alt) throw new Error('Dieses Schuljahr gibt es schon.');
      return { name: w.name.trim(), klassen: ks.flatMap((k, i) => w['k' + i] ? [{ alt: k.id, id: neueId(), name: w['n' + i].trim() || k.name, faecher: faecher(k.id).map(f => ({ alt: f.id, id: neueId() })) }] : []) };
    } }).then(d => { if (!d) return; Z.jahr = null; Z.hj = null; location.hash = '#/'; aendern(['schuljahr', d]); meldung(`Schuljahr ${d.name} gestartet`); });
}
function leistungDialog(f, l) {
  return dialog({ titel: l ? 'Bearbeiten' : 'Noten eintragen', ok: l ? 'Speichern' : 'Weiter', html: feld('titel', 'Bezeichnung', 'maxlength="60" placeholder="Klassenarbeit 1" required', l?.titel) + `<div class="zweispaltig">${wahlfeld('bereich', 'Bereich', [['schriftlich', 'Schriftlich'], ['muendlich', 'Mündlich']], l?.bereich || 'schriftlich')}${wahlfeld('gewicht', 'Zählt', [['0.5', 'halb'], ['1', 'einfach'], ['2', 'doppelt'], ['3', 'dreifach']], l ? +l.gewicht : 1)}${feld('datum', 'Datum', 'type="date" required', l?.datum || heute())}${wahlfeld('halbjahr', 'Halbjahr', [[1, '1. Halbjahr'], [2, '2. Halbjahr']], l?.halbjahr || hj())}</div>`,
    pruefen: w => { if (!w.titel.trim()) throw new Error('Bitte eine Bezeichnung eingeben.'); if (!w.datum) throw new Error('Bitte ein Datum wählen.'); return { ...w, titel: w.titel.trim(), gewicht: +w.gewicht, halbjahr: +w.halbjahr }; } });
}
async function zugaengeZeigen(k, ids) {
  let l; try { l = await rpc('meldo_l_zugang', { p_token: Speicher.token, p_klasse: k, p_ids: ids }); } catch (e) { return meldung(e instanceof Offline ? 'Dafür brauchst du eine Internetverbindung.' : e.message); }
  Speicher.abgleichen();
  dialog({ titel: 'Zugangsdaten', ok: '', breit: true, html: `<p>Die Passwörter werden nur jetzt angezeigt.</p><ul class="zettel">${l.map(z => `<li><b>${esc(z.name)}</b><br><code>${esc(z.benutzer)}<br>${z.passwort ? esc(z.passwort) : 'eigenes Konto, Passwort nicht änderbar'}</code></li>`).join('')}</ul><p class="neben">pixdaumen123.github.io/meldo</p><button type="button" class="k" style="margin-top:14px" onclick="print()">${sym('printer')}Drucken</button>` });
}
function herunterladen(name, inhalt, typ) { const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([inhalt], { type: typ })); a.download = name.replace(/[^\p{L}\p{N} ._-]/gu, '-'); a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 5000); }

// ---------- Aktionen ----------
const mitRueck = (text, d) => { const id = neueId(); aendern(['beitrag', { id, ...d }]); meldung(text, () => aendern(['beitrag', { id, weg: true }])); };
const AKTION = {
  regist() { Z.regist = !Z.regist; zeichne(); },
  gehe: d => { location.hash = d.ziel; },
  hj(d) { Z.hj = +d.n; zeichne(); }, teil(d) { Z.teil = d.t; zeichne(); }, verdecken() { Z.verdeckt = !Z.verdeckt; zeichne(); },
  unbeantwortet() { Z.unbeantwortet = !Z.unbeantwortet; zeichne(); }, personFilter(d) { Z.person = d.l || null; Z.teil = 'verlauf'; zeichne(); },
  drucken: () => print(),
  jahrZeigen(d) { Z.jahr = d.j || null; Z.hj = null; if (weg()[0]) location.hash = '#/'; else zeichne(); },
  async jahrMenue() {
    const jetzt = Speicher.ich.schuljahr, js = [...new Set([jetzt, ...[...D().klassen.values()].map(k => k.schuljahr)])].sort().reverse();
    const w = await auswahl('Schuljahr', [...js.map(j => ({ w: 'z' + j, text: j, neben: j === jetzt ? 'aktuell' : 'Archiv', aktiv: j === jahr() })), archiv() ? { w: 'setzen', text: `${jahr()} wieder als aktuelles Schuljahr nutzen` } : { w: 'neu', text: 'Neues Schuljahr', sym: 'plus' }]);
    if (w === 'neu') jahrDialog(); else if (w === 'setzen') { const j = jahr(); Z.jahr = null; aendern(['schuljahr', { name: j }]); } else if (w) AKTION.jahrZeigen({ j: w.slice(1) === jetzt ? '' : w.slice(1) });
  },
  async konto() {
    const w = await auswahl(Speicher.ich.name, [{ w: 'name', text: 'Name ändern', sym: 'pencil' }, { w: 'pw', text: 'Passwort ändern', sym: 'key-round' }, { w: 'sichern', text: 'Sicherung herunterladen', sym: 'download' }, { w: 'ab', text: 'Abmelden', sym: 'log-out', gefahr: true }]);
    if (w === 'name') { const r = await dialog({ titel: 'Name ändern', html: feld('name', 'Name, den die Klasse sieht', 'maxlength="60" required', Speicher.ich.name), pruefen: x => { if (!x.name.trim()) throw new Error('Bitte einen Namen eingeben.'); } }); if (r) aendern(['profil', { name: r.name.trim() }]); }
    if (w === 'pw') passwortDialog((alt, neu) => rpc('meldo_l_passwort', { p_token: Speicher.token, p_alt: alt, p_neu: neu }).then(() => {}), 10);
    if (w === 'sichern') herunterladen(`Meldo Sicherung ${heute()}.json`, JSON.stringify({ konto: Speicher.ich, ...Object.fromEntries(Object.entries(D()).map(([t, m]) => [t, [...m.values()]])) }, null, 1), 'application/json');
    if (w === 'ab') {
      await Speicher.abgleichen(); const n = Speicher.ablage.length;
      if (!await frage('Abmelden', n ? `${mehrzahl(n, 'Änderung ist', 'Änderungen sind')} noch nicht übertragen und ${n === 1 ? 'geht' : 'gehen'} verloren.` : 'Die Daten werden von diesem Gerät entfernt und bleiben in deinem Konto gespeichert.', 'Abmelden')) return;
      rpc('meldo_abmelden', { p_token: Speicher.token }).catch(() => {}); await Speicher.loeschen(); location.hash = ''; zeichne();
    }
  },
  neuAnmelden() { dialog({ titel: 'Neu anmelden', ok: 'Anmelden', html: feld('passwort', `Passwort für ${Speicher.ich.benutzer}`, 'type="password" autocomplete="current-password" required'), pruefen: async w => { const r = await rpc('meldo_l_anmelden', { p_benutzer: Speicher.ich.benutzer, p_passwort: w.passwort }); await Speicher.tokenSetzen(r.token); } }).then(() => { zeichne(); Speicher.abgleichen(); }); },

  async klasseNeu() {
    const r = await dialog({ titel: 'Klasse anlegen', ok: 'Klasse anlegen', html: feld('name', 'Klasse', 'maxlength="40" placeholder="10b" required') + feld('faecher', 'Fächer, mit Komma getrennt', 'placeholder="Englisch, Ethik" required'),
      pruefen: w => { const f = [...new Set(w.faecher.split(',').map(x => x.trim()).filter(Boolean))]; if (!w.name.trim()) throw new Error('Bitte einen Klassennamen eingeben.'); if (!f.length) throw new Error('Bitte mindestens ein Fach eingeben.'); return { name: w.name.trim(), f }; } });
    if (!r) return; const id = neueId(), fs = r.f.map(name => ({ id: neueId(), klasse_id: id, name })); aendern(['klasse', { id, name: r.name }], ...fs.map(f => ['fach', f])); location.hash = `#/fach/${fs[0].id}/lernende`;
  },
  async klasseMenue({ id }) {
    const k = D().klassen.get(id), w = await auswahl(k.name, [{ w: 'fach', text: 'Fach hinzufügen', sym: 'plus' }, { w: 'code', text: 'Klassencode zeigen', sym: 'qr-code' }, { w: 'name', text: 'Umbenennen', sym: 'pencil' }, { w: 'weg', text: 'Klasse löschen', sym: 'trash-2', gefahr: true }]);
    if (w === 'code') AKTION.beitritt({ id });
    if (w === 'fach' || w === 'name') { const r = await dialog({ titel: w === 'fach' ? 'Fach hinzufügen' : 'Klasse umbenennen', html: feld('n', w === 'fach' ? 'Fach' : 'Klasse', 'maxlength="40" required', w === 'fach' ? '' : k.name), pruefen: x => { if (!x.n.trim()) throw new Error('Bitte einen Namen eingeben.'); } }); if (r) aendern(w === 'fach' ? ['fach', { id: neueId(), klasse_id: id, name: r.n.trim() }] : ['klasse', { id, name: r.n.trim() }]); }
    if (w === 'weg' && await frage(`${k.name} löschen`, 'Alle Fächer, Stunden und Noten dieser Klasse werden gelöscht.', 'Klasse löschen')) { location.hash = '#/'; aendern(['klasse', { id, weg: true }]); }
  },
  async fachEinstellungen({ id }) {
    const f = D().faecher.get(id), skala = s => SKALEN[s].stufen.map(x => [x[0], x[0]]);
    const r = await dialog({ titel: 'Einstellungen', html: feld('name', 'Fach', 'maxlength="40" required', f.name) + wahlfeld('skala', 'Notensystem', Object.entries(SKALEN).map(([k, v]) => [k, v.name]), f.skala) + `<div class="zweispaltig">${wahlfeld('grundnote', 'Grundnote jeder Stunde', skala(f.skala), f.grundnote)}${wahlfeld('schritt', 'Ein Stern oder Minuspunkt', [['0', 'ändert nichts'], ['0.25', 'eine viertel Note'], ['0.5', 'eine halbe Note'], ['1', 'eine ganze Note']], +f.schritt)}</div>`
      + wahlfeld('anteil', 'Vornote aus mündlich und schriftlich', [[100, 'nur mündlich'], [75, '75 zu 25'], [67, 'zwei Drittel zu ein Drittel'], [60, '60 zu 40'], [50, '50 zu 50'], [40, '40 zu 60'], [0, 'nur schriftlich']], f.anteil_muendlich) + `<label class="haken"><input type="checkbox" name="sichtbar" ${f.rueck_sichtbar ? 'checked' : ''}>Lernende sehen Haken und Sterne</label><button type="button" class="link" style="color:var(--rot);margin-top:18px" data-w="weg">Fach löschen</button>`,
      bereit: d => { $('[name=skala]', d).onchange = e => { const s = e.target.value; $('[name=grundnote]', d).innerHTML = skala(s).map(([w]) => `<option ${w === SKALEN[s].grund ? 'selected' : ''}>${w}</option>`).join(''); }; $('[data-w=weg]', d).onclick = () => d.fertig('weg'); },
      pruefen: w => {
        if (!w.name.trim()) throw new Error('Bitte einen Namen eingeben.');
        if ((w.skala === 'punkte') !== (f.skala === 'punkte') && hatNoten(id)) throw new Error('Es sind schon Noten gespeichert. Zwischen Noten und Punkten kannst du deshalb erst im neuen Schuljahr wechseln.');
      } });
    if (r === 'weg') { if (await frage(`${f.name} löschen`, 'Alle Stunden und Noten dieses Fachs werden gelöscht.', 'Fach löschen')) { location.hash = '#/'; aendern(['fach', { id, weg: true }]); } }
    else if (r) aendern(['fach', { id, name: r.name.trim(), skala: r.skala, grundnote: r.grundnote, schritt: +r.schritt, anteil_muendlich: +r.anteil, rueck_sichtbar: !!r.sichtbar }]);
  },

  async namenEintragen({ id }) {
    const r = await dialog({ titel: 'Namen eintragen', ok: 'Hinzufügen', html: `<label class="feld"><span>Ein Name pro Zeile</span><textarea name="namen" rows="10" placeholder="Ada K.&#10;Ben S."></textarea></label>`,
      pruefen: w => { const da = new Set(mitglieder(id).map(m => m.name.toLowerCase())), n = [...new Set(w.namen.split(/\n/).map(x => x.trim().replace(/\s+/g, ' ').slice(0, 40)).filter(Boolean))].filter(x => !da.has(x.toLowerCase())); if (!n.length) throw new Error('Bitte mindestens einen neuen Namen eingeben.'); return n; } });
    if (r) { aendern(...r.map(name => ['mitglied', { klasse_id: id, id: neueId(), name }])); meldung(`${mehrzahl(r.length, 'Person', 'Personen')} hinzugefügt`); }
  },
  async personMenue({ k, id }) {
    const m = D().mitglieder.get(k + '|' + id), w = await auswahl(m.name, [{ w: 'name', text: 'Umbenennen', sym: 'pencil' }, m.eigen && { w: 'pw', text: m.zugang ? 'Neues Passwort' : 'Zugangsdaten erstellen', sym: 'key-round', neben: m.benutzer || '' }, { w: 'weg', text: 'Aus der Klasse entfernen', sym: 'trash-2', gefahr: true }]);
    if (w === 'name') { const r = await dialog({ titel: 'Umbenennen', html: feld('n', 'Name', 'maxlength="40" required', m.name), pruefen: x => { if (!x.n.trim()) throw new Error('Bitte einen Namen eingeben.'); } }); if (r) aendern(['mitglied', { klasse_id: k, id, name: r.n.trim() }]); }
    if (w === 'pw' && (!m.zugang || await frage('Neues Passwort', `Das bisherige Passwort von ${m.name} gilt dann nicht mehr.`, 'Neues Passwort erstellen', false))) zugaengeZeigen(k, [id]);
    if (w === 'weg' && await frage('Aus der Klasse entfernen', `${m.name} erscheint dann nicht mehr in Listen und Noten dieser Klasse.`, 'Entfernen')) aendern(['mitglied', { klasse_id: k, id, weg: true }]);
  },
  zugaenge({ id }) { zugaengeZeigen(id, mitglieder(id).filter(x => x.eigen && !x.zugang).map(x => x.lernender_id)); },
  async beitritt({ id }) {
    const k = D().klassen.get(id); if (!k.code) return meldung('Der Klassencode erscheint, sobald du online bist.');
    const url = new URL('./?klasse=' + k.code, location.href).href, q = qrcode(0, 'M'); q.addData(url); q.make();
    const r = await dialog({ titel: `Klasse ${k.name}`, ok: '', breit: true, html: `<div class="beitritt">${q.createSvgTag({ cellSize: 6, margin: 0, scalable: true })}<div><p class="neben">Code scannen oder öffnen:</p><p><b>${esc(location.host + location.pathname.replace(/[^/]*$/, ''))}</b></p><p class="code">${esc(k.code)}</p><button type="button" class="link" data-w="neu">Neuen Code erzeugen</button></div></div>`, bereit: d => { $('[data-w=neu]', d).onclick = () => d.fertig('neu'); } });
    if (r === 'neu') { aendern(['klasse', { id, code_neu: true }]); meldung('Neuer Klassencode wird erzeugt'); }
  },

  stundeStart({ id }) {
    const s = stundenVon(id), l = s.find(laeuftHeute), plan = s.find(x => x.status === 'geplant' && x.datum === heute()); Object.assign(Z, { teil: 'verlauf', person: null, unbeantwortet: false });
    if (l) { location.hash = '#/stunde/' + l.id; return; }
    Z.art = 'text'; const n = plan?.id || neueId(), k = D().faecher.get(id).klasse_id;
    aendern(...faecher(k).flatMap(f => stundenVon(f.id)).filter(x => x.status === 'offen').flatMap(beenden), ['stunde', { id: n, fach_id: id, datum: heute(), status: 'offen' }]); location.hash = '#/stunde/' + n;
  },
  async stundePlanen({ id }) {
    const r = await dialog({ titel: 'Stunde vorbereiten', ok: 'Anlegen', html: feld('datum', 'Datum', `type="date" min="${heute()}" required`, heute()) + feld('titel', 'Thema', 'maxlength="80"'), pruefen: w => { if (!w.datum) throw new Error('Bitte ein Datum wählen.'); } });
    if (r) { const n = neueId(); Z.art = 'abcd'; aendern(['stunde', { id: n, fach_id: id, datum: r.datum, titel: r.titel.trim() || null, status: 'geplant' }]); location.hash = '#/stunde/' + n; }
  },
  async stundeThema({ id }) { const s = D().stunden.get(id), r = await dialog({ titel: 'Stunde', html: feld('titel', 'Thema', 'maxlength="80"', s.titel || '') + feld('datum', 'Datum', 'type="date" required', s.datum), pruefen: w => { if (!w.datum) throw new Error('Bitte ein Datum wählen.'); } }); if (r) aendern(['stunde', { id, titel: r.titel.trim() || null, datum: r.datum }]); },
  stundeStatus({ id, s }) { const st = D().stunden.get(id); if (s === 'offen') AKTION.stundeOeffnen(st); else { Z.teil = 'klasse'; aendern(...beenden(st)); meldung('Stunde beendet', () => aendern(...fortsetzen(D().stunden.get(id)))); } },
  stundeOeffnen(st) { aendern(...stundenVon(st.fach_id).filter(x => x.status === 'offen').flatMap(beenden), ...fortsetzen(st)); },
  async stundeMenue({ id }) {
    const s = D().stunden.get(id), k = D().faecher.get(s.fach_id).klasse_id, w = await auswahl(datum(s.datum, 'lang'), [{ w: 'code', text: 'Klassencode zeigen', sym: 'qr-code' }, s.status === 'beendet' && s.datum === heute() && { w: 'auf', text: 'Stunde fortsetzen' }, { w: 'thema', text: 'Thema und Datum ändern', sym: 'pencil' }, { w: 'druck', text: 'Drucken', sym: 'printer' }, { w: 'weg', text: 'Stunde löschen', sym: 'trash-2', gefahr: true }]);
    if (w === 'code') AKTION.beitritt({ id: k }); if (w === 'auf') AKTION.stundeOeffnen(s); if (w === 'thema') AKTION.stundeThema({ id }); if (w === 'druck') print();
    if (w === 'weg' && await frage('Stunde löschen', 'Der Verlauf und alle Einträge dieser Stunde werden gelöscht.', 'Stunde löschen')) { location.hash = '#/fach/' + s.fach_id; aendern(['stunde', { id, weg: true }]); }
  },
  rueck({ id, w }) { const b = D().beitraege.get(id), n = w === 'gesehen' ? { gesehen: !(b.gesehen && !b.sterne), sterne: 0 } : +w === b.sterne ? { gesehen: false, sterne: 0 } : { gesehen: true, sterne: +w }; aendern(['beitrag', { id, ...n, ...(b.hand === 'dran' ? { hand: 'runter' } : {}) }]); },
  async antworten({ id }) { const b = D().beitraege.get(id), st = D().stunden.get(b.stunde_id), r = await dialog({ titel: `Antwort an ${nameVon(st, b.lernender_id)}`, ok: 'Senden', html: `<p class="antwort">${esc(b.text)}</p><label class="feld"><span>Antwort</span><textarea name="t" maxlength="2000" required></textarea></label>`, pruefen: w => { if (!w.t.trim()) throw new Error('Bitte etwas schreiben.'); } }); if (r) aendern(['nachricht', { id: neueId(), stunde_id: st.id, an: b.lernender_id, bezug_id: id, text: r.t.trim() }]); },
  beitragWeg({ id }) { aendern(['beitrag', { id, weg: true }]); },
  aufrufen({ id }) { const st = D().beitraege.get(id).stunde_id; aendern(...zu('beitraege', st).filter(b => b.hand === 'dran').map(b => ['beitrag', { id: b.id, hand: 'runter' }]), ['beitrag', { id, hand: 'dran' }]); },
  zufall({ id }) { const alle = zu('beitraege', id).filter(b => b.art === 'hand'), oft = l => alle.filter(b => b.lernender_id === l && b.dran_am).length, oben = alle.filter(b => b.hand === 'oben'), min = Math.min(...oben.map(b => oft(b.lernender_id))), k = oben.filter(b => oft(b.lernender_id) === min), b = k[Math.floor(Math.random() * k.length)]; if (b) { AKTION.aufrufen(b); if (!Z.verdeckt) meldung(`${nameVon(D().stunden.get(id), b.lernender_id)} ist dran`); } },
  strich({ id, l }) { mitRueck('Meldung notiert', { stunde_id: id, lernender_id: l, zaehlt: true }); }, stern({ id, l }) { mitRueck('Stern vergeben', { stunde_id: id, lernender_id: l, sterne: 1 }); }, minus({ id, l }) { mitRueck('Minuspunkt vergeben', { stunde_id: id, lernender_id: l, minus: 1 }); },
  async personStunde({ id, l }) {
    const s = D().stunden.get(id), f = D().faecher.get(s.fach_id), da = zaehle(s).get(l).da, lesen = nurLesen(f), w = await auswahl(nameVon(s, l), [{ w: 'nur', text: 'Einträge dieser Stunde', sym: 'list-checks' }, { w: 'person', text: 'Alle Werte und Noten', sym: 'user' }, !lesen && da && { w: 'zwei', text: 'Zwei Sterne geben', sym: 'star' }, !lesen && { w: 'da', text: da ? 'Fehlt heute' : 'Ist anwesend', sym: da ? 'x' : 'check' }]);
    if (w === 'nur') AKTION.personFilter({ l }); if (w === 'person') location.hash = `#/person/${f.id}/${l}`; if (w === 'zwei') mitRueck('Zwei Sterne vergeben', { stunde_id: id, lernender_id: l, sterne: 2 }); if (w === 'da') aendern(['tagesnote', { stunde_id: id, lernender_id: l, anwesend: !da }]);
  },
  istDa({ id, l }) { aendern(['tagesnote', { stunde_id: id, lernender_id: l, anwesend: true }]); },
  tagesnote({ id, l }) { const s = D().stunden.get(id), f = D().faecher.get(s.fach_id), t = D().tagesnoten.get(id + '|' + l); notenwahl(f, `Stundennote ${nameVon(s, l)}`, t?.note, stundenwert(f, zaehle(s).get(l)), (note, wert) => aendern(['tagesnote', { stunde_id: id, lernender_id: l, note, wert }])); },
  frageSetzen({ id, w }) { aendern(['frage', { id, ...JSON.parse(w) }]); },
  loesung({ id, k }) { const f = D().fragen.get(id); aendern(['frage', { id, richtig: f.richtig.includes(k) ? f.richtig.filter(x => x !== k) : [...f.richtig, k] }]); },
  richtigDrehen({ id }) { aendern(['beitrag', { id, richtig: !D().beitraege.get(id).richtig }]); },
  vorbereiten(d, el) { FORM.senden(el.closest('form'), true); },

  endnote({ id, l, art }) { const f = D().faecher.get(id), h = hj(), z = bilanz(f, h).zeilen.find(x => x.id === l), e = art === 'vornote' ? z.eigenVornote : z.eigenMuendlich; notenwahl(f, `${art === 'vornote' ? 'Vornote' : 'Mündlich'} ${z.name}`, e?.note, art === 'vornote' ? z.vornote : z.muendlich, (note, wert) => aendern(['endnote', { fach_id: id, lernender_id: l, halbjahr: h, art, note, wert }])); },
  async vornotenAlle({ id }) { const f = D().faecher.get(id), h = hj(), l = bilanz(f, h).zeilen.filter(z => !z.eigenVornote?.note && z.vornote != null); if (await frage('Vorschläge übernehmen', `${mehrzahl(l.length, 'Vornote wird', 'Vornoten werden')} gespeichert. Du kannst jede danach ändern.`, 'Übernehmen', false)) { aendern(...l.map(z => { const note = stufe(f, z.vornote); return ['endnote', { fach_id: id, lernender_id: z.id, halbjahr: h, art: 'vornote', note, wert: wertVon(f, note) }]; })); meldung('Vornoten gespeichert'); } },
  async leistungNeu({ id }) { const r = await leistungDialog(D().faecher.get(id)); if (r) { const n = neueId(); Z.hj = r.halbjahr; aendern(['leistung', { id: n, fach_id: id, ...r }]); location.hash = '#/leistung/' + n; } },
  async leistungBearbeiten({ id }) { const l = D().leistungen.get(id), r = await leistungDialog(D().faecher.get(l.fach_id), l); if (r) aendern(['leistung', { id, ...r }]); },
  async leistungLoeschen({ id }) { const l = D().leistungen.get(id); if (await frage(`${l.titel} löschen`, 'Alle Noten dieser Leistung werden gelöscht.', 'Löschen')) { location.hash = `#/fach/${l.fach_id}/noten`; aendern(['leistung', { id, weg: true }]); } },
  csv({ id }) {
    const f = D().faecher.get(id), k = klasseVon(f), h = hj(), b = bilanz(f, h), c = x => { const s = String(x ?? ''); return '"' + (/^[=+@\t]|^-\D/.test(s) ? "'" + s : s).replace(/"/g, '""') + '"'; };
    const z = [['Name', 'Vornote', 'Vorschlag Vornote', 'Mündlich', 'Mündlich berechnet', 'Schriftlich berechnet', ...b.leistungen.map(l => l.titel), 'Meldungen', 'Sterne', 'Minuspunkte', 'Ohne Rückmeldung', 'Anwesend', 'Fehlt', 'Notiz'], ...b.zeilen.map(r => [r.name, r.eigenVornote?.note, stufe(f, r.vornote), r.eigenMuendlich?.note, r.muendlich == null ? '' : zahl(r.muendlich, 2), r.schriftlich == null ? '' : zahl(r.schriftlich, 2), ...b.leistungen.map(l => r.noten[l.id]), r.meld, r.sterne, r.minus, r.offen, r.da, r.fehlt, r.eigenVornote?.notiz])];
    herunterladen(`${k.name} ${f.name} ${k.schuljahr.replace('/', '-')} ${h}. Halbjahr.csv`, '\ufeff' + z.map(r => r.map(c).join(';')).join('\r\n'), 'text/csv;charset=utf-8');
  },
};
const FORM = {
  async anmelden(f) {
    const w = Object.fromEntries(new FormData(f)), b = $('[type=submit]', f); b.disabled = true; $('.fehler', f).textContent = '';
    try { const r = await rpc(Z.regist ? 'meldo_l_registrieren' : 'meldo_l_anmelden', { p_benutzer: w.benutzer, p_passwort: w.passwort, ...(Z.regist ? { p_name: w.name } : {}) }); await Speicher.loeschen(); await Speicher.tokenSetzen(r.token); navigator.storage?.persist?.(); zeichne(); await Speicher.abgleichen(); }
    catch (e) { $('.fehler', f).textContent = e.message; } finally { b.disabled = false; }
  },
  senden(f, spaeter) {
    const st = D().stunden.get(f.dataset.id), plan = spaeter === true || st.status === 'geplant', w = Object.fromEntries(new FormData(f)), text = w.text.trim(), o = OPTIONEN[w.art];
    if (!text && !o) { $('textarea', f).focus(); return meldung('Bitte zuerst etwas schreiben.'); }
    if (w.art === 'text' && !plan) aendern(['nachricht', { id: neueId(), stunde_id: st.id, text }]);
    else aendern(['frage', { id: neueId(), stunde_id: st.id, typ: o ? 'auswahl' : 'kurz', text: text || null, optionen: (o || []).map((k, i) => ({ k, t: (w['o' + i] || '').trim() })), richtig: (o || []).filter((k, i) => w['r' + i]), loesungen: (w.loesung || '').split(',').map(x => x.trim()).filter(Boolean), status: plan ? 'geplant' : 'offen' }]);
    f.reset(); $('textarea', f).style.height = ''; if (!plan) Z.art = 'text'; zeichne(); scrollTo(0, document.documentElement.scrollHeight);
  },
};
const WECHSEL = {
  art(el) { Z.art = el.value; zeichne(); },
  notiz(el) { aendern(['endnote', { fach_id: el.dataset.id, lernender_id: el.dataset.l, halbjahr: hj(), art: 'vornote', notiz: el.value.trim() || null }]); },
  note(el) {
    const f = D().faecher.get(D().leistungen.get(el.dataset.id).fach_id), n = el.value.replace(/\s/g, '').replace('−', '-').replace(/^0(\d)$/, '$1'), wert = n ? wertVon(f, n) : null;
    if (n && wert == null) { el.setAttribute('aria-invalid', 'true'); meldung(`„${n}“ gibt es im Notensystem nicht.`); el.value = D().noten.get(el.dataset.id + '|' + el.dataset.l)?.note || ''; el.focus(); return; }
    aendern(['note', { leistung_id: el.dataset.id, lernender_id: el.dataset.l, note: n || null, wert }]);
  },
};
document.addEventListener('click', e => { const el = e.target.closest('[data-a]'); if (el && app.contains(el)) AKTION[el.dataset.a](el.dataset, el); });
document.addEventListener('submit', e => { const f = e.target.closest('[data-f]'); if (f) { e.preventDefault(); FORM[f.dataset.f](f); } });
document.addEventListener('change', e => { const el = e.target.closest('[data-c]'); if (el) WECHSEL[el.dataset.c](el); });
document.addEventListener('input', e => { if (e.target.closest('.schreiben textarea')) { e.target.style.height = 'auto'; e.target.style.height = e.target.scrollHeight + 2 + 'px'; } });
document.addEventListener('keydown', e => {
  if (e.key !== 'Enter') return;
  if (e.target.dataset?.c === 'note') { e.preventDefault(); const l = $$('#noteneingabe input'), n = l[l.indexOf(e.target) + 1]; n ? (n.focus(), n.select()) : e.target.blur(); }
  if (e.target.matches?.('.schreiben textarea') && !e.shiftKey && matchMedia('(pointer:fine)').matches) { e.preventDefault(); e.target.form.requestSubmit(); }
});
addEventListener('hashchange', () => { Z.person = null; Z.unbeantwortet = false; $$('dialog').forEach(d => d.close()); zeichne(); scrollTo(0, weg()[0] === 'stunde' && laeuftHeute(D().stunden.get(weg()[1]) || {}) ? document.documentElement.scrollHeight : 0); });

// ---------- Start ----------
(async () => {
  await Speicher.oeffnen(); zeichne();
  if (Speicher.stand) Speicher.stand = Math.max(1, Speicher.stand - 2000); // beim Start etwas Überlappung, falls auf einem anderen Gerät gearbeitet wurde
  const aufraeumen = () => { const alt = Speicher.ich ? werte('stunden', s => s.status === 'offen' && s.datum < heute()) : []; if (alt.length) aendern(...alt.flatMap(beenden)); };
  await Speicher.abgleichen(); aufraeumen();
  let warten = 0; const takt = async () => { if (!document.hidden) { const live = weg()[0] === 'stunde' && laeuftHeute(D().stunden.get(weg()[1]) || {}); if (live || ++warten >= 15 || Speicher.offline || Speicher.ablage.length) { warten = 0; await Speicher.abgleichen(); aufraeumen(); } } setTimeout(takt, Speicher.offline ? 6000 : 2000); }; takt();
  addEventListener('storage', e => { if (e.key === 'meldo.l.ab') location.reload(); }); // in einem anderen Fenster abgemeldet
  addEventListener('online', () => Speicher.abgleichen()); addEventListener('visibilitychange', () => { if (!document.hidden) Speicher.abgleichen(); });
})();
