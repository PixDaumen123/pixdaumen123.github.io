// Ansichten der App und der Start.
// Vier Bereiche: Rezepte, Meine Gerichte, Tagebuch, Profil. Auswertung und Vertraeglichkeit sind Unterseiten vom Tagebuch.
// Jede Ansicht wird einmal je Sprache gebaut. Bei neuen Daten malt sie nur ihre Teile neu, Eingabefelder bleiben stehen.

const ANSICHTEN = {};
let ansicht = null;

/* ---------- Neu malen, ohne beim Tippen oder Klicken zu stoeren ---------- */
let geplant = false, druckSeit = 0, blattWartet = false;
addEventListener('pointerdown', () => { druckSeit = performance.now(); }, true);
for (const art of ['pointerup', 'pointercancel']) addEventListener(art, () => setTimeout(() => { druckSeit = 0; }, 80), true);
const tippt = wo => { const a = document.activeElement; return !!a && wo.contains(a) && (a.tagName === 'TEXTAREA' || a.tagName === 'INPUT' && !['checkbox', 'button'].includes(a.type)); };
function plane() {
  if (geplant) return;
  geplant = true; let fertig = false;
  const los = () => {
    if (fertig) return;
    fertig = true; geplant = false;
    // Zwischen Druecken und Loslassen darf kein Knopf ersetzt werden, sonst geht der Klick verloren
    if (druckSeit && performance.now() - druckSeit < 1500) { setTimeout(plane, 50); return; }
    male();
  };
  requestAnimationFrame(los); setTimeout(los, document.hidden ? 30 : 120);   // im Hintergrund kommt kein Bildtakt
}
function male() {
  maleLage();
  if (!ansicht) return;
  ANSICHTEN[ansicht].male();
  herzen();
  if (blattOffen() && typeof blattNeu === 'function') { if (tippt($('#blatt'))) blattWartet = true; else blattNeu(); }
}
const herzen = () => document.querySelectorAll('[data-herz]').forEach(b => b.setAttribute('aria-pressed', String(App.favs.has(b.dataset.herz))));
function maleLage() {
  const z = Speicher.zustand(), l = $('#lage');
  const text = z.getrennt ? T('Die Verbindung zu deinem Speicher ist weg. Lade die Seite neu. Bis dahin wird nichts Neues gespeichert.')
    : z.gestoert ? T('Dein Speicher ist gerade nicht erreichbar. Lass die Seite offen: Neue Einträge werden gesichert, sobald die Verbindung wieder steht.')
      : z.art === 'browser' && window.claude ? T('Die Seite kann hier nicht in deinem Claude-Konto speichern. Deine Einträge bleiben nur in diesem Browser.')
        : z.art === 'sitzung' ? T('Hier lässt sich nichts speichern. Wenn du die Seite schließt, sind deine Einträge weg. Eine Sicherung bekommst du im Profil.')
          : !z.bereit ? T('Deine Daten werden geladen …') : '';
  if (l.textContent !== text) l.textContent = text;
  l.hidden = !text; l.className = z.getrennt || z.gestoert ? 'gestoert' : !z.bereit ? 'laedt' : '';
}

/* ---------- gemeinsame Teile ---------- */
let merk = {};
function auswerten(n) {
  if (merk.daten !== App.daten) merk = { daten: App.daten };
  const k = n + '|' + heute();
  return merk[k] ||= auswertung(tagebuch, gerichtVon, profil(), heute(), n);
}
const passtMir = g => passtErnaehrung(g, profil()) && schlimmste(pruefe(g, profil())) < 3 && !profil().nicht.includes(g.id);
const seitenkopf = (titel, ...rest) => h('div', { class: 'innen seitenkopf' }, h('h1', { tabindex: '-1' }, titel), ...rest);
const zurueck = () => h('a', { class: 'zurueck', href: '#heute' }, icon('links'), T('Tagebuch'));
const meter = (name, wert, ziel, einheit, d = 0, hoechstens = false) => {
  const a = ziel ? wert / ziel : 0, ueber = hoechstens && a > 1;
  return h('li', { class: ueber ? 'ueber' : null }, h('span', { class: 'm-name' }, name), h('span', { class: 'balken' }, h('i', { style: `width:${Math.min(100, a * 100).toFixed(1)}%` })), h('span', { class: 'm-wert' }, h('b', {}, zahl(wert, d)), ' ', T(hoechstens ? 'von höchstens {ziel} {einheit}' : 'von {ziel} {einheit}', { ziel: zahl(ziel, d), einheit }), ueber ? T(', zu viel') : ''));
};
const wahlfeld = (id, name, werte, aktiv, tun) => feld(id, name, h('select', { id, value: aktiv, onchange: e => tun(e.target.value) }, Object.entries(werte).map(([v, t]) => h('option', { value: v }, t))));
function verlauf() {
  const m = new Map();
  for (const [t, a] of Object.entries(tagebuch)) for (const e of a) { const x = m.get(e.g) || { n: 0, zuletzt: '' }; x.n++; if (t > x.zuletzt) x.zuletzt = t; m.set(e.g, x); }
  return m;
}
const umschalten = (name, k) => { const a = profil()[name]; Speicher.aendere({ art: 'profil', daten: { [name]: a.includes(k) ? a.filter(x => x !== k) : [...a, k] } }); };
const MZ_KURZ = uebersetzt({ F: 'Frühstück', M: 'Mittag', A: 'Abend', S: 'Snack' });
const mitAlle = o => ({ alle: T('Alle'), ...o });

/* ---------- Rezepte ---------- */
const FILTER_VORN = ['vegetarisch', 'vegan', 'schnell'];
const SORTEN = uebersetzt({ empfohlen: 'Empfohlen', zeit: 'Schnell gekocht zuerst', kcal: 'Wenig Kalorien zuerst', eiw: 'Viel Eiweiß zuerst', bal: 'Viele Ballaststoffe zuerst', name: 'A bis Z' });
const OHNE_FILTER = () => ({ text: '', an: [], mz: '', kat: '', gesund: false, passend: true, sort: 'empfohlen', menge: 12 });
function gefiltert(locker) {
  const f = App.filter, a = (f.text ? findeGerichte(f.text) : App.alle.slice()).filter(g => (g.eigen || hatRezept(g)) && (!f.kat || g.kat === f.kat) && (!f.mz || (g.mz || '').includes(f.mz)) && f.an.every(x => hat(g, x)) && (locker || (!f.gesund || gesundheit(g).stufe >= 2) && (!f.passend || passtMir(g))));
  // Empfohlen: gesunde zuerst, aber gemischt, damit nicht zwanzig aehnliche Gerichte oben stehen
  const rang = { empfohlen: g => -(gesundheit(g).stufe * 6 + Math.min(gesundheit(g).punkte, 10) * .4 + streu(g.id) * 7 + (g.eigen ? 9 : 0)), kcal: g => g.z.length || g.kcal ? werte(g).kcal : 1e5, eiw: g => -werte(g).eiw, bal: g => -werte(g).bal, zeit: g => g.min || 999 }[f.sort];
  if (!rang) return a.sort((x, y) => x.name.localeCompare(y.name, LOKAL()));
  return f.text && f.sort === 'empfohlen' ? a : a.map(g => [rang(g), g]).sort((x, y) => x[0] - y[0]).map(x => x[1]);
}
ANSICHTEN.gerichte = {
  bau() {
    const f = App.filter, neu = () => { f.menge = 12; plane(); }; let uhr = 0;
    const t = this.t = { mz: h('div'), ideen: h('div'), chips: h('div', { class: 'chips' }), mehr: h('div'), zahl: h('h2', { class: 'anzahl', role: 'status' }), karten: h('div', { class: 'karten' }), ende: h('div', { class: 'ende' }) };
    this.neu = neu; this.schl = null; this.ideen = null;
    this.eingabe = h('input', { id: 'k-such', type: 'search', autocomplete: 'off', enterkeyhint: 'search', placeholder: T('Gericht oder Zutat suchen'), 'aria-label': T('Gericht oder Zutat suchen'), value: f.text, oninput: e => { clearTimeout(uhr); uhr = setTimeout(() => { f.text = e.target.value.trim(); neu(); }, 130); } });
    return h('div', { class: 'ansicht' }, h('section', { class: 'band schmal' }, seitenkopf(T('Rezepte'), h('p', {}, T('Probiere etwas aus. Was dir schmeckt, merkst du dir mit dem Herz.')), h('div', { class: 'suchfeld gross' }, h('div', { class: 'sucheingabe' }, icon('suche'), this.eingabe)), t.mz)),
      t.ideen,
      h('section', { class: 'innen', 'aria-label': T('Alle Rezepte') }, t.zahl, h('div', { class: 'filter' }, t.chips, t.mehr), t.karten, t.ende));
  },
  male() {
    const f = App.filter, t = this.t, p = profil();
    this.maleIdeen(p);
    const a = gefiltert(), schl = JSON.stringify([f, a.length, a.slice(0, f.menge).map(g => g.id + (g.quelle || '')), p]);
    if (schl === this.schl) return;
    this.schl = schl;
    const um = k => () => { f.an = f.an.includes(k) ? f.an.filter(x => x !== k) : [...f.an, k]; this.neu(); }, angaben = p.al.length || p.unv.length || p.leiden.length || p.meiden.length || p.ernaehrung || p.ps || p.ohneSchwein;
    const hinten = Object.keys(EIGENSCHAFTEN).filter(k => !FILTER_VORN.includes(k)), versteckt = hinten.filter(k => f.an.includes(k)).length + (f.kat ? 1 : 0) + (f.sort !== 'empfohlen' ? 1 : 0);
    ersetze(t.mz, segment(T('Mahlzeit'), mitAlle(MZ_KURZ), f.mz || 'alle', v => { f.mz = v === 'alle' ? '' : v; this.neu(); }));
    ersetze(t.chips, chip(T('Nur gesunde'), f.gesund, () => { f.gesund = !f.gesund; this.neu(); }), FILTER_VORN.map(k => chip(EIGENSCHAFTEN[k][0], f.an.includes(k), um(k))));
    ersetze(t.mehr, klappe('filter', versteckt ? T('Mehr Filter ({n} aktiv)', { n: versteckt }) : T('Mehr Filter'), h('div', { class: 'chips' }, angaben ? chip(T('Passt zu mir'), f.passend, () => { f.passend = !f.passend; this.neu(); }) : null, hinten.map(k => chip(EIGENSCHAFTEN[k][0], f.an.includes(k), um(k)))),
      h('div', { class: 'paar' }, wahlfeld('k-kat', T('Rubrik'), Object.fromEntries([['', T('Alle')], ...[...new Set(App.alle.filter(g => g.eigen || hatRezept(g)).map(g => g.kat))].map(k => [k, T(k)])]), f.kat, v => { f.kat = v; this.neu(); }), wahlfeld('k-sort', T('Reihenfolge'), SORTEN, f.sort, v => { f.sort = v; this.neu(); }))));
    t.zahl.textContent = anzahl(a.length, '1 Rezept', '{n} Rezepte');
    const mehr = a.length ? 0 : gefiltert(true).length;
    ersetze(t.karten, a.slice(0, f.menge).map(g => karte(g, { wo: 'k' })));
    ersetze(t.ende, a.length > f.menge ? knopf(T('Mehr zeigen'), () => { const ab = f.menge; f.menge += 12; this.male(); herzen(); t.karten.children[ab]?.querySelector('.ganz')?.focus({ preventScroll: true }); }, { id: 'k-mehr', class: 'knopf zweit' }) : null,
      a.length ? null : h('div', { class: 'leer' }, h('p', {}, mehr ? T('Es gibt passende Rezepte, aber „Nur gesunde“ oder deine Angaben im Profil blenden sie aus.') : T('Dazu gibt es kein Rezept. Entferne einen Filter oder lege es selbst an.')), h('div', { class: 'reihe' }, mehr ? knopf(T('Trotzdem zeigen'), () => { f.gesund = f.passend = false; this.neu(); }, { id: 'k-alle' }) : null, knopf(T('Filter zurücksetzen'), () => { Object.assign(f, OHNE_FILTER()); this.eingabe.value = ''; this.neu(); }, { class: 'knopf zweit', id: 'k-reset' }), f.text ? knopf(T('„{name}“ anlegen', { name: f.text }), () => bearbeite({ name: f.text }), { class: 'knopf zweit', id: 'k-neu' }) : null)));
  },
  // Drei Vorschlaege mit Grund. Beim Suchen und Filtern treten sie zurueck.
  maleIdeen(p) {
    const f = App.filter, bereit = Speicher.zustand().bereit, zeig = bereit && !f.text && !f.an.length && !f.kat && f.sort === 'empfohlen', mz = f.mz || { S: 'A' }[mzJetzt()] || mzJetzt();
    this.t.ideen.hidden = !zeig; if (!zeig) return;
    const schl = JSON.stringify([mz, App.runde, heute(), p, App.eigene.size]);
    if (this.ideen === schl) return; this.ideen = schl;
    // Die Auswahl bleibt stehen, bis man andere Vorschlaege will: Karten sollen beim Antippen nicht wegspringen
    const v = vorschlaege({ alle: App.alle, favs: App.favs, tage: tagebuch, gerichtVon, profil: p, heute: heute(), mz, lueckenListe: luecken(auswerten(14)), runde: App.runde, gezeigt: this.gezeigt ??= new Set() }).neu.slice(0, 3);
    if (v.length && v.every(x => this.gezeigt.has(x.g.id))) this.gezeigt.clear();
    ersetze(this.t.ideen, v.length ? h('section', { class: 'innen' }, h('h2', {}, T('Vorschläge für dich')), h('div', { class: 'karten drei' }, v.map(x => karte(x.g, { zeile: x.persoenlich ? x.gruende[0] : null, wo: 'n' }))),
      h('div', { class: 'ende' }, h('button', { type: 'button', class: 'knopf zweit', id: 'i-andere', onclick: () => { for (const x of v) this.gezeigt.add(x.g.id); App.runde++; plane(); } }, icon('neu'), T('Andere zeigen')))) : null);
  }
};

/* ---------- Meine Gerichte ---------- */
const LISTE = { sort: 'neu', mz: '', text: '' };
// Reihenfolge, in der die gemerkten Gerichte fuer heute vorgeschlagen werden
function kochIdeen() {
  const v = verlauf(), z = ziele(profil()), top = luecken(auswerten(14)).slice(0, 4);
  let a = [...App.favs.values()].map(f => { const g = gerichtVon(f.id), x = v.get(f.id); return { f, g, d: x ? tageZwischen(x.zuletzt, heute()) : null }; });
  const enger = pruefung => { const b = a.filter(pruefung); if (b.length) a = b; };
  enger(x => x.g.kat !== 'Getränke'); enger(x => passtMir(x.g)); enger(x => /[MA]/.test(x.g.mz || 'MA')); if (a.length > 3) enger(x => x.d === null || x.d >= 3);
  return a.map(x => {
    const w = werte(x.g), hilft = top.filter(l => stoffWert(w, l.s) / z.min[l.s] >= .25).slice(0, 2);
    const grund = x.d ? T(x.d === 1 ? 'Gestern erst gegessen' : 'Zuletzt vor {n} Tagen gegessen', { n: x.d }) : x.d === 0 ? T('Heute schon gegessen') : T(x.f.sterne === 3 ? 'Dein Lieblingsessen' : 'Hast du dir gemerkt');
    return { ...x, grund: hilft.length ? `${grund}. ${T('Bringt dir {liste}', { liste: liste(hilft.map(l => STOFF[l.s][0])) })}.` : grund, punkte: Math.min(x.d ?? 21, 45) / 15 + x.f.sterne * .6 + gesundheit(x.g).stufe * .4 + hilft.length * .5 + streu(x.g.id + heute()) * 1.5 };
  }).sort((x, y) => y.punkte - x.punkte);
}
ANSICHTEN.lieblinge = {
  bau() {
    const t = this.t = { idee: h('div', { class: 'idee-platz' }), kopf: h('div', { class: 'zeilenkopf' }), wahl: h('div', { class: 'filter' }), liste: h('div') }; this.schl = this.ideeSchl = null;
    LISTE.text = '';
    this.eingabe = h('div', { class: 'sucheingabe', hidden: true }, icon('suche'), h('input', { id: 'l-filter', type: 'search', autocomplete: 'off', placeholder: T('In meinen Gerichten suchen'), 'aria-label': T('In meinen Gerichten suchen'), oninput: e => { LISTE.text = e.target.value.trim(); plane(); } }));
    return h('div', { class: 'ansicht' }, h('section', { class: 'band schmal' }, seitenkopf(T('Meine Gerichte'), t.idee)), h('section', { class: 'innen', 'aria-label': T('Meine Sammlung') }, t.kopf, h('div', { class: 'filter' }, this.eingabe, t.wahl), t.liste));
  },
  male() {
    const t = this.t, bereit = Speicher.zustand().bereit, n = App.favs.size;
    this.maleIdee(bereit, n);
    const v = verlauf(), schl = JSON.stringify([App.daten.lieblinge, LISTE, [...App.favs.keys()].map(id => [v.get(id), gerichtVon(id).quelle]), profil(), bereit, heute()]);
    if (schl === this.schl) return; this.schl = schl;
    ersetze(t.kopf, n ? h('h2', {}, anzahl(n, '1 gemerktes Gericht', '{n} gemerkte Gerichte')) : null, n ? h('button', { type: 'button', class: 'knopf zweit klein', id: 'l-neu', onclick: () => zeigeHinzufuegen() }, icon('plus'), T('Gericht hinzufügen')) : null);
    this.eingabe.hidden = n < 9; if (n < 9) { LISTE.text = ''; $('input', this.eingabe).value = ''; }
    if (n < 5) LISTE.mz = '';
    ersetze(t.wahl, n < 5 ? null : [segment(T('Mahlzeit'), mitAlle(MZ_KURZ), LISTE.mz || 'alle', x => { LISTE.mz = x === 'alle' ? '' : x; plane(); }), wahlfeld('l-sort', T('Reihenfolge'), { neu: T('Zuletzt gemerkt'), lange: T('Lange nicht gegessen'), stern: T('Am liebsten'), name: T('A bis Z') }, LISTE.sort, x => { LISTE.sort = x; plane(); })]);
    const zuletzt = x => v.get(x.id)?.zuletzt || '', alle = [...App.favs.values()], treffer = LISTE.text ? new Set(findeGerichte(LISTE.text, alle.map(x => gerichtVon(x.id))).map(g => g.id)) : null;
    const a = alle.filter(x => (!LISTE.mz || (gerichtVon(x.id).mz || 'MA').includes(LISTE.mz)) && (!treffer || treffer.has(x.id))), nachName = (x, y) => gerichtVon(x.id).name.localeCompare(gerichtVon(y.id).name, LOKAL());
    a.sort({ neu: (x, y) => y.um - x.um || (y.seit || '').localeCompare(x.seit || ''), lange: (x, y) => zuletzt(x).localeCompare(zuletzt(y)), stern: (x, y) => y.sterne - x.sterne || nachName(x, y), name: nachName }[LISTE.sort]);
    ersetze(t.liste, a.length ? h('div', { class: 'karten' }, a.map(x => karte(gerichtVon(x.id), { zeile: x.notiz || null, wo: 'l' }))) : n ? h('p', { class: 'leer' }, T('Hier passt keins deiner Gerichte.')) : null);
  },
  maleIdee(bereit, n) {
    const t = this.t, a = n ? kochIdeen() : [], x = a.length ? a[App.kochRunde % a.length] : null, schl = JSON.stringify([bereit, n > 0, x && [x.g.id, x.g.quelle, x.grund, a.length > 1], profil()]);
    if (schl === this.ideeSchl) return; this.ideeSchl = schl;
    if (!x) { ersetze(t.idee, !bereit ? null : [h('p', {}, T('Hier entsteht deine eigene Sammlung. Probiere ein Rezept aus und tippe auf das Herz, wenn es dir schmeckt. Später siehst du hier, was du kochen könntest.')), h('div', { class: 'reihe' }, h('a', { class: 'knopf', href: '#gerichte' }, T('Rezepte ansehen')), knopf(T('Gericht hinzufügen'), () => zeigeHinzufuegen(), { class: 'knopf zweit', id: 'l-erstes' }))]); return; }
    const g = x.g;
    ersetze(t.idee, h('section', { class: 'idee', 'aria-live': 'polite' }, h('div', { class: 'tuch' }, teller(g)), h('div', { class: 'idee-text' }, h('h2', {}, T('Was koche ich heute?')), h('p', { class: 'idee-name' }, g.name), h('p', {}, x.grund), h('p', { class: 'meta' }, g.min ? T('{n} Min.', { n: g.min }) : null, g.z.length ? stufe(g) : null), kurzhinweis(g),
      h('div', { class: 'reihe' }, knopf(T('Rezept öffnen'), () => zeigeGericht(g.id), { id: 'l-koche' }), a.length > 1 ? h('button', { type: 'button', class: 'knopf zweit', id: 'l-andere', onclick: () => { App.kochRunde++; plane(); } }, icon('neu'), T('Etwas anderes')) : null))));
  }
};

/* ---------- Tagebuch ---------- */
function setzeTag(t) { App.tag = t > heute() ? heute() : t; plane(); }
// was in den letzten vier Wochen oft gegessen wurde, bevorzugt zu dieser Tageszeit
function haeufig() {
  const mz = App.tag === heute() ? mzJetzt() : '', punkte = new Map();
  for (let i = 0; i < 28; i++) for (const e of tagebuch[tagPlus(heute(), -i)] || []) { const g = gerichtVon(e.g); if (g && !g.weg) punkte.set(g, (punkte.get(g) || 0) + (e.mz === mz ? 2 : .5)); }
  return [...punkte].sort((a, b) => b[1] - a[1]).slice(0, 3).map(x => x[0]);
}
ANSICHTEN.heute = {
  bau() {
    const t = this.t = { wahl: h('div', { class: 'tagwahl' }), bild: h('div', { class: 'tagesbild' }), zahlen: h('div', { class: 'zahlen' }), tag: h('div', { class: 'innen' }), luecken: h('div', { class: 'innen' }) }; this.bild = null;
    this.such = suchfeld({
      id: 'h-such', name: T('Was hast du gegessen?'), platzhalter: T('Zum Beispiel: Linseneintopf'), klasse: 'gross',
      treffer: x => findeGerichte(x).slice(0, 6),
      zeile: g => trefferZeile(g, () => { eintragen(g); this.such.leeren(); }, T('Eintragen')),
      leer: () => { const a = haeufig(); return a.length ? [h('div', { class: 'schnell' }, a.map(g => h('button', { type: 'button', class: 'chip', 'data-fk': 'oft-' + g.id, onclick: () => eintragen(g) }, icon('plus'), g.name)))] : []; },
      fuss: x => x ? h('button', { type: 'button', class: 'zeile anlegen', 'data-fk': 'anlegen', onclick: () => { this.such.leeren(); bearbeite({ name: x }); } }, icon('stift'), T('„{name}“ als eigenes Gericht anlegen', { name: x })) : null
    });
    return h('div', { class: 'ansicht' }, h('section', { class: 'band', 'aria-label': T('Tagesübersicht') }, h('div', { class: 'innen heute' }, t.wahl, t.bild, t.zahlen, this.such.el)), t.tag, t.luecken);
  },
  male() {
    const t = this.t, tag = App.tag, e = tagebuch[tag] || [], s = tagSumme(e, gerichtVon), z = ziele(profil()), bereit = Speicher.zustand().bereit, n = tageZwischen(tag, heute());
    ersetze(t.wahl, h('button', { type: 'button', class: 'rund', id: 'h-zurueck', 'aria-label': T('Einen Tag zurück'), onclick: () => setzeTag(tagPlus(tag, -1)) }, icon('links')),
      h('div', {}, h('h1', { tabindex: '-1', 'data-fk': 'titel' }, n === 0 ? T('Heute') : n === 1 ? T('Gestern') : datum(tag, { weekday: 'long' })), h('p', {}, datum(tag, n < 2 ? { weekday: 'long', day: 'numeric', month: 'long' } : { day: 'numeric', month: 'long', year: 'numeric' }))),
      h('button', { type: 'button', class: 'rund', id: 'h-weiter', 'aria-label': T('Einen Tag weiter'), disabled: n <= 0, onclick: () => setzeTag(tagPlus(tag, 1)) }, icon('rechts')));

    const bild = JSON.stringify([e.map(x => [x.g, x.p, gerichtVon(x.g)?.quelle]), z.kcal]);
    if (bild !== this.bild) { this.bild = bild; ersetze(t.bild, h('div', { role: 'img', 'aria-label': T('Teller mit allem, was du an diesem Tag gegessen hast. {n} von {ziel} Kilokalorien.', { n: zahl(s.kcal), ziel: zahl(z.kcal) }), bild: Teller.tagesteller(e.map(x => [gerichtVon(x.g), x.p]).filter(x => x[0]), s.kcal / z.kcal) })); }

    const rest = Math.round(z.kcal - s.kcal);
    ersetze(t.zahlen, h('p', { class: 'kcal' }, h('b', {}, zahl(s.kcal)), h('span', {}, T('von {n} kcal', { n: zahl(z.kcal) }))),
      h('p', {}, !e.length ? T('Noch nichts eingetragen.') : rest >= 0 ? T('Noch {n} kcal bis zu deinem Tagesbedarf.', { n: zahl(rest) }) : T('{n} kcal über deinem Tagesbedarf.', { n: zahl(-rest) }), z.berechnet ? null : [' ', h('a', { href: '#profil' }, T('Eigenen Bedarf berechnen'))]));
    if (document.activeElement !== this.such.eingabe && !this.such.eingabe.value) this.such.neu();
    this.maleTag(e, s, z);
    this.maleLuecken(bereit);
  },
  maleTag(e, s, z) {
    if (!e.length) { ersetze(this.t.tag); this.t.tag.hidden = true; return; }
    this.t.tag.hidden = false;
    const tag = App.tag;
    ersetze(this.t.tag, h('section', {}, h('h2', {}, T('Gegessen')), ['F', 'M', 'S', 'A'].map(mz => {
      const a = e.filter(x => x.mz === mz && gerichtVon(x.g)); if (!a.length) return null;
      return h('div', { class: 'mahl' }, h('h3', {}, MAHLZEITEN[mz]), h('ul', {}, a.map(x => {
        const g = gerichtVon(x.g), warn = schlimmste(pruefe(g, profil())) > 1;
        return h('li', {}, h('button', { type: 'button', class: 'zeile', 'data-fk': 'eintrag-' + x.id, onclick: () => zeigeEintrag(tag, x.id) }, teller(g, 'teller klein'), h('span', { class: 'zeile-text' }, h('b', {}, g.name), h('small', {}, `${portionText(x.p)}, ${x.t}`), warn ? kurzhinweis(g) : null), h('span', { class: 'zeile-zahl' }, g.z.length || g.kcal ? `${zahl(werte(g).kcal * x.p)} kcal` : T('ohne kcal'))));
      })));
    })), klappe('drin', T('So viel ist drin'), h('ul', { class: 'meter' },
      meter(T('Eiweiß'), s.n[NI.eiw], z.min.eiw, 'g'), meter(T('Ballaststoffe'), s.n[NI.bal], z.min.bal, 'g'), meter(T('Salz'), s.salz, z.max.salz, 'g', 1, true), meter(T('Zugesetzter Zucker'), s.zfrei, z.max.zfrei, 'g', 0, true), meter(T('Gesättigte Fette'), s.n[NI.sfa], z.max.sfa, 'g', 0, true)),
    h('p', { class: 'hilfe' }, T('Dazu {kh} g Kohlenhydrate und {fett} g Fett insgesamt.', { kh: zahl(s.n[NI.kh]), fett: zahl(s.n[NI.fett]) }))));
  },
  // Zwei Wege weiter: Was fehlt mir? Und: Was vertrage ich nicht?
  maleLuecken(bereit) {
    const aw = auswerten(14), l = luecken(aw), leer = !Object.keys(tagebuch).length && !Object.keys(App.daten.reaktionen).length;
    const weg = (ziel, titel, text) => h('a', { class: 'weiter', href: ziel }, h('span', {}, h('b', {}, titel), h('small', {}, text)), icon('rechts'));
    ersetze(this.t.luecken, !bereit || leer ? null : h('div', { class: 'wege' },
      weg('#auswertung', T('Was fehlt mir?'), !aw.genug ? T('Trage an drei Tagen ein, was du isst. Dann siehst du, welche Nährstoffe fehlen.') : l.length ? T('Zu wenig: {liste}', { liste: liste(l.slice(0, 3).map(x => STOFF[x.s][0])) }) : T('Du bist gerade gut versorgt.')),
      weg('#vertraeglichkeit', T('Etwas nicht vertragen?'), T('Beschwerden eintragen und mögliche Auslöser finden.'))));
  }
};

/* ---------- Auswertung ---------- */
function kcalBild(reihe, ziel) {
  const n = reihe.length, max = Math.max(ziel * 1.18, ...reihe.map(r => r.kcal)) * 1.02, tip = h('div', { class: 'tip', hidden: true }); let i = -1;
  const kurz = r => { const d = tagDatum(r.d); return n > 14 ? `${d.getDate()}.${d.getMonth() + 1}.` : datum(r.d, { weekday: 'short' }).replace('.', ''); };
  const saeulen = reihe.map((r, j) => h('div', { class: 'saeule' }, h('i', { style: `height:${(r.kcal / max * 100).toFixed(2)}%` }), h('span', {}, n <= 14 || (n - 1 - j) % 5 === 0 ? kurz(r) : '')));
  const zeig = j => {
    if (j === i) return; saeulen[i]?.classList.remove('an'); i = j; tip.hidden = j < 0; if (j < 0) return;
    const r = reihe[j]; saeulen[j].classList.add('an');
    ersetze(tip, h('b', {}, r.anzahl ? `${zahl(r.kcal)} kcal` : T('Nichts eingetragen')), h('span', {}, datumText(r.d)), r.anzahl ? h('span', {}, r.kcal > ziel * 1.1 ? T('{n} kcal über dem Bedarf', { n: zahl(r.kcal - ziel) }) : r.kcal < ziel * .6 ? T('Vielleicht fehlen Einträge') : T('Im üblichen Bereich')) : null);
    const x = (j + .5) / n * 100; tip.style.left = `clamp(0px, calc(${x}% - 90px), calc(100% - 180px))`;
  };
  const oeffne = () => { if (i >= 0) { App.tag = reihe[i].d; location.hash = '#heute'; } };
  const unter = e => { const b = feldEl.getBoundingClientRect(); zeig(Math.max(0, Math.min(n - 1, Math.floor((e.clientX - b.left) / b.width * n)))); };
  const feldEl = h('div', { class: 'saeulen', tabindex: '0', role: 'group', 'aria-label': T('Kalorien der letzten {n} Tage. Mit den Pfeiltasten durch die Tage gehen, mit der Eingabetaste den Tag öffnen.', { n }),
    onpointerdown: unter, onpointermove: unter, onpointerleave: () => { if (document.activeElement !== feldEl) zeig(-1); }, onblur: () => zeig(-1), onfocus: () => { if (i < 0) zeig(n - 1); }, onclick: e => { if (e.pointerType !== 'touch') oeffne(); },
    onkeydown: e => { if (e.key === 'ArrowLeft' || e.key === 'ArrowRight') { e.preventDefault(); zeig(Math.max(0, Math.min(n - 1, (i < 0 ? n : i) + (e.key === 'ArrowLeft' ? -1 : 1)))); ansage.textContent = `${datumText(reihe[i].d)}: ${zahl(reihe[i].kcal)} kcal`; } else if (e.key === 'Enter') oeffne(); } }, saeulen);
  const ansage = h('span', { class: 'nur-vorlesen', 'aria-live': 'polite' });
  return [h('p', { class: 'zielmarke' }, h('i', { 'aria-hidden': 'true' }), T('Bedarf {n} kcal', { n: zahl(ziel) })), h('div', { class: 'bild' }, h('div', { class: 'ziellinie', style: `bottom:calc(var(--achse) + (100% - var(--achse)) * ${(ziel / max).toFixed(4)})` }), feldEl, tip, ansage)];
}
const versorgung = a => { const p = Math.round(a * 100); return p >= 90 ? ['gut', T('Gut versorgt')] : p >= 70 ? ['knapp', T('Knapp')] : ['wenig', T('Zu wenig')]; };
ANSICHTEN.auswertung = {
  bau() { const t = this.t = { spanne: h('div'), inhalt: h('div', { class: 'auswertung' }) }; this.schl = null; return h('div', { class: 'ansicht' }, h('section', { class: 'band schmal' }, h('div', { class: 'innen' }, zurueck()), seitenkopf(T('Was fehlt mir?'), t.spanne)), t.inhalt); },
  male() {
    const t = this.t, n = App.spanne, p = profil(), aw = auswerten(n), l = luecken(aw), z = aw.ziele;
    ersetze(t.spanne, segment(T('Zeitraum'), Object.fromEntries([7, 14, 30].map(x => [x, T('{n} Tage', { n: x })])), n, v => { App.spanne = +v; plane(); }));
    const schl = JSON.stringify([n, heute(), aw.reihe, p, [...App.favs.keys()], aw.stoffe.map(x => x.wert), Speicher.zustand().bereit]);
    if (schl === this.schl) return; this.schl = schl;
    if (!aw.tageMit) { ersetze(t.inhalt, h('section', { class: 'innen' }, h('div', { class: 'leer' }, h('p', {}, Speicher.zustand().bereit ? T('In diesem Zeitraum ist noch nichts eingetragen. Nach drei Tagen siehst du hier, was dir fehlt.') : T('Deine Daten werden geladen …')), h('a', { class: 'knopf', href: '#heute' }, T('Zum Tagebuch'))))); return; }
    const kalorien = h('section', { class: 'innen' }, h('h2', {}, T('Kalorien')), h('div', { class: 'gross-zahl' }, h('p', { class: 'kcal' }, h('b', {}, zahl(aw.kcalMittel)), h('span', {}, T('kcal im Schnitt pro Tag'))), h('p', {}, T('Gezählt sind nur Tage mit Einträgen: {n}.', { n: aw.tageMit }))), kcalBild(aw.reihe, z.kcal),
      klappe('tabelle', T('Als Tabelle'), h('table', {}, h('thead', {}, h('tr', {}, ['Tag', 'kcal', 'Salz', 'Einträge'].map(x => h('th', { scope: 'col' }, T(x))))), h('tbody', {}, aw.reihe.slice().reverse().map(r => h('tr', {}, h('th', { scope: 'row' }, datumText(r.d)), h('td', {}, r.anzahl ? zahl(r.kcal) : '–'), h('td', {}, r.anzahl ? zahl(r.salz, 1) + ' g' : '–'), h('td', {}, r.anzahl)))))));
    if (!aw.genug) { ersetze(t.inhalt, h('section', { class: 'innen' }, h('p', { class: 'leer' }, T('Für eine brauchbare Aussage braucht die App mindestens drei Tage und sechs Einträge. Bisher: {tage} und {eintraege}.', { tage: anzahl(aw.tageMit, '1 Tag', '{n} Tage'), eintraege: anzahl(aw.eintraege, '1 Eintrag', '{n} Einträge') }))), kalorien); return; }
    const vd = aw.stoffe.find(x => x.s === 'vd'), rest = aw.stoffe.filter(x => x.s !== 'vd').sort((a, b) => a.anteil - b.anteil), opt = { alle: App.alle, favs: App.favs, profil: p };
    const zeile = x => { const [k, wort] = x.praeparat ? ['gut', T('Über Präparat')] : versorgung(x.anteil), [name, e, d, wofuer] = STOFF[x.s]; return h('li', {}, h('span', { class: 'n-name' }, h('b', {}, name), h('small', {}, wofuer)), h('span', { class: 'balken' }, h('i', { class: k, style: `width:${Math.min(100, x.anteil * 100).toFixed(1)}%` })), h('span', { class: 'n-wert' }, h('b', {}, prozent(x.anteil)), h('small', {}, zahl(x.wert, d) + ' ' + T('von {ziel} {einheit}', { ziel: zahl(x.ziel, d), einheit: e }))), h('span', { class: 'lage ' + k }, wort)); };
    const woher = (x, q) => q.length ? T('Steckt zum Beispiel in: {liste}.', { liste: liste(q) }) : x.s === 'b12' ? T('In pflanzlichen Lebensmitteln steckt kaum Vitamin B12. Nimm ein Präparat und lass den Wert ärztlich prüfen.') : x.s === 'epa' ? T('Ohne Fisch liefert Algenöl dieselben Fettsäuren.') : '';
    ersetze(t.inhalt,
      h('section', { class: 'innen' }, h('h2', {}, T(l.length ? 'Davon isst du gerade zu wenig' : 'Dir fehlt gerade nichts')),
        l.length ? h('div', { class: 'luecken' }, l.slice(0, 3).map(x => { const g = fuerStoff(x.s, opt, 2); return h('div', { class: 'luecke' }, h('h3', {}, STOFF[x.s][0], h('span', { class: 'lage ' + versorgung(x.anteil)[0] }, T('{p} vom Bedarf', { p: prozent(x.anteil) }))), h('p', {}, woher(x, quellen(x.s, p, 4))), g.length ? h('ul', {}, g.map(y => h('li', {}, h('button', { type: 'button', class: 'zeile', 'data-fk': `hilft-${x.s}-${y.g.id}`, onclick: () => zeigeGericht(y.g.id) }, teller(y.g, 'teller klein'), h('span', { class: 'zeile-text' }, h('b', {}, y.g.name), h('small', {}, y.anteil >= 2 ? T('Deckt mehr als den Tagesbedarf') : T('Deckt {p} vom Tagesbedarf', { p: prozent(y.anteil) }))))))) : null); }))
          : h('p', {}, T('Bei allen berechneten Nährstoffen erreichst du mindestens 90 % des Bedarfs.')),
        aw.faktor > 1.05 ? h('p', { class: 'hilfe' }, T('Du hast im Schnitt weniger eingetragen, als du brauchst. Wahrscheinlich fehlen Mahlzeiten. Die Nährstoffe sind deshalb auf {n} kcal am Tag hochgerechnet.', { n: zahl(z.kcal) })) : null),
      kalorien,
      h('div', { class: 'innen' },
        klappe('naehr', T('Alle Vitamine und Nährstoffe'), h('ul', { class: 'naehrliste' }, rest.map(zeile)), h('p', {}, h('b', {}, 'Vitamin D: '), vd.praeparat ? T('Du nimmst ein Präparat.') : T('{n} µg am Tag aus dem Essen.', { n: zahl(vd.wert, 1) }), ' ', T('Der größte Teil entsteht im Sommerhalbjahr durch Sonne auf der Haut, über Essen allein ist der Bedarf kaum zu decken. Ob ein Präparat sinnvoll ist, klärt ein Bluttest in der Arztpraxis.')), h('p', { class: 'hilfe' }, T('Jod und Selen rechnet die App nicht aus, weil ihr Gehalt in Lebensmitteln stark schwankt.'))),
        klappe('grenzen', T('Salz, Zucker und Fett'), h('ul', { class: 'meter' }, aw.grenzen.map(g => meter(g.name, g.wert, g.ziel, T('g am Tag'), g.d, true)))),
        klappe('gruppen', T('Deine Lebensmittel'), h('ul', { class: 'meter' }, aw.gruppen.map(g => meter(g.name, g.wert, g.ziel, g.einheit, g.d || 0, g.art === 'max'))), h('p', {}, h('b', {}, T('Verschiedene Pflanzen: {n}', { n: aw.pflanzen.size })), aw.pflanzen.size ? '. ' + [...aw.pflanzen].sort((a, b) => a.localeCompare(b, LOKAL())).join(', ') + '.' : ''))));
  }
};

/* ---------- Vertraeglichkeit ---------- */
function bericht() {
  const r = Object.values(App.daten.reaktionen).sort((a, b) => zeitpunkt(b.d, b.t) - zeitpunkt(a.d, a.t)).slice(0, 40), v = verdacht(tagebuch, Object.values(App.daten.reaktionen), gerichtVon);
  const z = [T('Beschwerden-Tagebuch, erstellt am {datum}', { datum: datum(heute()) }), '', T('Auffällige Häufungen (Statistik aus dem Tagebuch, keine Diagnose):')];
  if (!v.liste.length) z.push('- ' + T('keine')); for (const x of v.liste) z.push('- ' + T('{was}: Beschwerden nach {a} von {n} Mahlzeiten damit, nach {c} von {m} Mahlzeiten ohne', { was: [x.name, ...x.auch].join(' / '), a: x.a, n: x.n, c: x.c, m: x.m }));
  z.push('', T('Beschwerden und Mahlzeiten in den 24 Stunden davor:'));
  for (const x of r) {
    const ts = zeitpunkt(x.d, x.t); z.push('', `${datum(x.d)} ${x.t}: ${x.arten.map(a => BESCHWERDEN[a][0]).join(', ')} (${STAERKE[x.staerke]})${x.notiz ? `. ${T('Notiz')}: ${x.notiz}` : ''}`);
    for (const d of [tagPlus(x.d, -1), x.d]) for (const e of tagebuch[d] || []) { const q = zeitpunkt(d, e.t), g = gerichtVon(e.g); if (g && q <= ts + 6e5 && ts - q <= 864e5) z.push(`  ${datum(d)} ${e.t}: ${g.name}${g.z.length ? ` (${g.z.filter(y => y[1] >= 5).map(y => zutat(y[0]).name).join(', ')})` : ''}`); }
  }
  return z.join('\n');
}
async function sichereDatei(name, inhalt, titel) {
  if (App.downloads) { try { await App.downloads.save({ filename: name, data: inhalt }); meldung(T('Datei gespeichert.')); return; } catch { /* abgelehnt: kopieren anbieten */ } }
  // Eigene Webseite ausserhalb von Claude: ganz normal herunterladen
  else if (!window.claude) {
    const ort = URL.createObjectURL(new Blob([inhalt], { type: name.endsWith('.json') ? 'application/json' : 'text/plain;charset=utf-8' })), a = h('a', { href: ort, download: name, hidden: true });
    document.body.append(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(ort), 60000); meldung(T('Datei gespeichert.')); return;
  }
  await kopiere(inhalt, titel);
}
async function kopiere(inhalt, titel) {
  try { await navigator.clipboard.writeText(inhalt); meldung(T('In die Zwischenablage kopiert.')); }
  catch { blatt(titel, () => [h('p', {}, T('Kopieren hat nicht geklappt. Markiere den Text und kopiere ihn von Hand.')), h('textarea', { id: 'x-text', rows: '12', readonly: true, 'aria-label': titel, onfocus: e => e.target.select() }, inhalt)], { neu: false }); }
}
ANSICHTEN.vertraeglichkeit = {
  bau() {
    const t = this.t = { inhalt: h('div') }; this.schl = null;
    return h('div', { class: 'ansicht' }, h('section', { class: 'band schmal' }, h('div', { class: 'innen' }, zurueck()), seitenkopf(T('Was vertrage ich nicht?'), h('p', {}, T('Trage ein, wenn es dir nach dem Essen schlecht geht. Die App sucht nach Lebensmitteln, die sich davor häufen.')), h('button', { type: 'button', class: 'knopf', id: 'v-neu', onclick: () => zeigeBeschwerde() }, icon('plus'), T('Beschwerden eintragen')))),
      h('div', { class: 'innen' }, h('div', { class: 'notfall' }, icon('achtung'), h('p', {}, h('b', {}, T('Atemnot, Schwellungen im Gesicht oder Kreislaufprobleme nach dem Essen: sofort 112 anrufen.'))))), t.inhalt);
  },
  male() {
    const alle = Object.entries(App.daten.reaktionen).map(([id, x]) => ({ id, ...x })), v = verdacht(tagebuch, alle, gerichtVon), p = profil(), schl = JSON.stringify([alle, tagebuch, p.al, p.unv, p.meiden]);
    if (schl === this.schl) return; this.schl = schl;
    const MEHR = { laktose: 'laktose', histamin: 'histamin', fruktose: 'fruktose' };
    const meide = x => { const [feldname, k] = MEHR[x.id] ? ['unv', MEHR[x.id]] : x.id[0] === 'z' && kennt(ZUTATEN, x.id.slice(1)) ? ['meiden', x.id.slice(1)] : []; if (!feldname) return null; const an = p[feldname].includes(k); return an ? h('p', {}, T('Die App warnt dich bereits davor.')) : knopf(T('Bei Gerichten davor warnen'), () => { umschalten(feldname, k); meldung(T('Die App warnt dich jetzt vor: {was}.', { was: x.name })); }, { class: 'knopf zweit', id: 'v-meide-' + x.id }); };
    const balken = (name, a, n, art) => h('li', { class: art }, h('span', {}, name), h('span', { class: 'balken' }, h('i', { style: `width:${n ? (a / n * 100).toFixed(1) : 0}%` })), h('span', {}, T('nach {a} von {n} Mahlzeiten Beschwerden', { a, n })));
    ersetze(this.t.inhalt, h('section', { class: 'innen' }, h('h2', {}, T('Was sich davor häuft')),
      v.reaktionen < 2 || v.mahlzeiten < 8 ? h('p', { class: 'leer' }, T('Dafür braucht die App mindestens zwei Beschwerden und acht eingetragene Mahlzeiten mit Zutaten. Bisher: {r} und {m}.', { r: v.reaktionen, m: v.mahlzeiten }))
        : v.liste.length ? [h('p', {}, T('Verglichen wurden {n} Mahlzeiten. Ein Zusammenhang kann auch Zufall sein.', { n: v.mahlzeiten })), h('div', { class: 'verdacht' }, v.liste.slice(0, 3).map(x => h('article', {}, h('h3', {}, x.name), h('p', { class: 'lage ' + (x.stufe === 2 ? 'wenig' : 'knapp') }, T(x.stufe === 2 ? 'Deutliche Häufung' : 'Leichte Häufung')), h('ul', { class: 'vergleich' }, balken(T('Damit'), x.a, x.n, 'mit'), balken(T('Ohne'), x.c, x.m, 'ohne')), x.auch.length ? h('p', {}, T('Immer zusammen gegessen und deshalb nicht zu trennen: {liste}.', { liste: liste(x.auch.slice(0, 5)) })) : null, meide(x)))),
          h('p', {}, T('Nimm den Bericht mit in die Arztpraxis. Ob eine Allergie oder Unverträglichkeit dahintersteckt, zeigt nur ein Test. Lass Lebensmittel nicht auf eigene Faust dauerhaft weg.'))]
          : h('p', { class: 'leer' }, T('Bisher häuft sich nichts. Je mehr du einträgst, desto genauer wird der Vergleich.'))),
    alle.length ? h('section', { class: 'innen' }, h('div', { class: 'zeilenkopf' }, h('h2', {}, T('Eingetragene Beschwerden')), h('div', { class: 'reihe' }, knopf(T('Bericht kopieren'), () => kopiere(bericht(), T('Bericht')), { class: 'knopf zweit klein', id: 'v-kopie' }), App.downloads ? knopf(T('Als Datei speichern'), () => sichereDatei('lieblingsteller-bericht.txt', bericht(), T('Bericht')), { class: 'knopf zweit klein', id: 'v-datei' }) : null)),
      h('ul', { class: 'beschwerden' }, alle.sort((a, b) => zeitpunkt(b.d, b.t) - zeitpunkt(a.d, a.t)).map(x => { const m = x.mahl && Object.values(tagebuch).flat().find(e => e.id === x.mahl); return h('li', {}, h('div', {}, h('b', {}, x.arten.map(a => BESCHWERDEN[a][0]).join(', ')), h('p', {}, `${datumText(x.d)}, ${x.t}. ${STAERKE[x.staerke]}.`, m ? ' ' + T('Nach: {name}', { name: gerichtVon(m.g)?.name || T('Gericht') }) : ''), x.notiz ? h('p', { class: 'notiz' }, x.notiz) : null), h('button', { type: 'button', class: 'rund', 'aria-label': T('Diese Beschwerde löschen'), 'data-fk': 'v-weg-' + x.id, onclick: () => { const { id, ...daten } = x; Speicher.aendere({ art: 'reaktionen', id, daten: null }); meldung(T('Beschwerde gelöscht.'), { text: T('Rückgängig'), tun: () => Speicher.aendere({ art: 'reaktionen', id, daten }) }); } }, icon('muell'))); }))) : null);
  }
};

/* ---------- Profil ---------- */
const BEWEGUNG = uebersetzt({ 1.4: 'Überwiegend sitzend, wenig Bewegung', 1.6: 'Sitzend, dazu Gehen und Stehen', 1.8: 'Überwiegend gehend und stehend', 2: 'Körperlich anstrengende Arbeit', 1.2: 'Fast nur sitzend oder liegend' });
const ERNAEHRUNG = uebersetzt({ alles: 'Ich esse alles', pesc: 'Fisch, kein Fleisch', vegetarisch: 'Vegetarisch', vegan: 'Vegan' });
const SPRACHEN = { de: 'Deutsch', tr: 'Türkçe' };
const setzeProfil = daten => Speicher.aendere({ art: 'profil', daten });
ANSICHTEN.profil = {
  bau() {
    const t = this.t = Object.fromEntries(['sprache', 'sex', 'ziel', 'ps', 'ernaehrung', 'al', 'unv', 'leiden', 'meiden', 'supp', 'nicht', 'ziele'].map(k => [k, h('div')]));
    const k = this.kurz = Object.fromEntries(['essen', 'leiden', 'koerper', 'supp'].map(x => [x, h('small')])); this.felder = [];
    // Zahlenfelder bleiben stehen; ausserhalb der Grenzen wird nichts gespeichert, sondern erklaert
    const zahlfeld = (id, name, k, von, bis, hilfe) => {
      const fehler = h('p', { class: 'fehler', role: 'alert' }), e = h('input', { id, type: 'text', inputmode: k === 'gewicht' ? 'decimal' : 'numeric', autocomplete: 'off', maxlength: '7', onchange: () => { if (!e.value.trim()) { fehler.textContent = ''; setzeProfil({ [k]: null }); return; } const roh = zahlAus(e.value), v = k === 'gewicht' ? Math.round(roh * 10) / 10 : Math.round(roh); if (v >= von && v <= bis) { fehler.textContent = ''; setzeProfil({ [k]: v }); } else fehler.textContent = T('Bitte einen Wert zwischen {von} und {bis} eingeben.', k === 'jahr' ? { von, bis } : { von: zahl(von), bis: zahl(bis) }); } });
      this.felder.push([e, k, fehler]);
      return h('div', { class: 'feld' }, h('label', { for: id }, name), e, hilfe ? h('p', { class: 'hilfe' }, hilfe) : null, fehler);
    };
    const jahr = new Date().getFullYear();
    this.pal = h('select', { id: 'p-pal', onchange: e => setzeProfil({ pal: +e.target.value }) }, Object.entries(BEWEGUNG).sort((a, b) => a[0] - b[0]).map(([v, x]) => h('option', { value: v }, x)));
    this.such = suchfeld({ id: 'p-meiden', name: T('Zutat suchen, die du meidest'), platzhalter: T('Zutat suchen, z. B. Sellerie'), treffer: x => findeZutaten(x).filter(z => !profil().meiden.includes(z.k)).slice(0, 6), zeile: z => h('button', { type: 'button', class: 'zeile', 'data-fk': 'pm-' + z.k, onclick: () => { umschalten('meiden', z.k); this.such.leeren(); this.such.eingabe.focus(); } }, h('span', { class: 'farbe', style: `background:${z.farbe}` }), h('span', { class: 'zeile-text' }, h('b', {}, z.name)), h('span', { class: 'zeile-tun' }, icon('plus'), T('Meiden'))), fuss: (x, a) => x && !a.length ? h('p', { class: 'leer' }, T('Diese Zutat kennt die App nicht.')) : null });
    const datei = h('input', { type: 'file', id: 'p-datei', accept: '.json,application/json', hidden: true, onchange: async e => { const f = e.target.files[0]; e.target.value = ''; if (f) this.lies(await f.text()); } });
    const titel = (text, stand) => h('span', { class: 'klapptitel' }, text, stand || null), verweis = (url, text) => h('a', { href: url, target: '_blank', rel: 'noopener' }, text);
    this.nichtKlappe = klappe('p-nicht', titel(T('Nicht mehr vorschlagen')), h('p', { class: 'hilfe' }, T('Antippen, um ein Gericht wieder zuzulassen.')), t.nicht);
    return h('div', { class: 'ansicht' }, h('section', { class: 'band schmal' }, seitenkopf(T('Profil'), h('p', {}, T('Alles hier ist freiwillig. Je mehr du angibst, desto besser passen Vorschläge und Warnungen.')))),
      h('div', { class: 'innen klappen' },
        h('section', { class: 'sprache' }, h('h2', {}, T('Sprache')), t.sprache),
        klappe('p-essen', titel(T('Ernährung und Allergien'), k.essen), t.ernaehrung, h('h3', {}, T('Allergie gegen')), t.al, h('h3', {}, T('Unverträglichkeit')), t.unv, h('h3', {}, T('Zutaten, die du meidest')), t.meiden, this.such.el),
        klappe('p-leiden', titel(T('Erkrankungen'), k.leiden), h('p', { class: 'hilfe' }, T('Die App empfiehlt oder warnt passend dazu. Was für dich gilt, entscheidet deine Arztpraxis.')), t.leiden),
        klappe('p-koerper', titel(T('Körper und Kalorienbedarf'), k.koerper), t.ziele, t.sex, h('div', { class: 'paar' }, zahlfeld('p-jahr', T('Geburtsjahr'), 'jahr', 1900, jahr), zahlfeld('p-groesse', T('Größe in cm'), 'groesse', 120, 230), zahlfeld('p-gewicht', T('Gewicht in kg'), 'gewicht', 30, 300)), feld('p-pal', T('Bewegung im Alltag'), this.pal), t.ziel, t.ps, zahlfeld('p-kcal', T('Eigenes Kalorienziel'), 'kcalEigen', 1200, 6000, T('Leer lassen, dann rechnet die App.'))),
        klappe('p-supp', titel(T('Nahrungsergänzung'), k.supp), h('p', { class: 'hilfe' }, T('Was du regelmäßig als Präparat nimmst, zählt nicht als Lücke.')), t.supp),
        this.nichtKlappe,
        klappe('p-daten', titel(T('Deine Daten')), h('p', { class: 'hilfe' }, T(window.claude ? 'Nur du kannst deine Einträge lesen. Mit einer Sicherung kannst du sie aufheben oder übertragen.' : 'Deine Einträge bleiben nur in diesem Browser. Speichere ab und zu eine Sicherung: Löschst du die Browserdaten, sind sie sonst weg.')), h('div', { class: 'reihe' }, knopf(T('Sicherung speichern'), () => sichereDatei(`lieblingsteller-${heute()}.json`, this.sicherung(), T('Sicherung')), { id: 'p-sichern' }), knopf(T('Sicherung einspielen'), () => datei.click(), { class: 'knopf zweit', id: 'p-laden' }), datei, knopf(T('Alles löschen'), () => frage(T('Alles löschen?'), T('Gemerkte Gerichte, Tagebuch, eigene Rezepte, Beschwerden und Profil werden endgültig gelöscht. Das lässt sich nicht rückgängig machen.'), T('Alles löschen'), async () => { const r = await Speicher.leeren(); meldung(r.gut === r.gesamt ? T('Alles gelöscht.') : T('{n} Einträge konnten nicht gelöscht werden. Versuche es noch einmal.', { n: r.gesamt - r.gut })); }), { class: 'knopf zweit', id: 'p-leeren' }))),
        klappe('p-quellen', titel(T('So rechnet die App')), h('ul', { class: 'quellen' },
          h('li', {}, T('Nährwerte sind Schätzwerte. Sie werden aus den Zutaten berechnet, mit Abzug für Verluste beim Garen. Einzelne Werte sind an deutsche Produkte angepasst.'), ' ', T('Quelle'), ': ', verweis('https://fdc.nal.usda.gov/', 'USDA FoodData Central')),
          h('li', {}, T('Der Bedarf an Vitaminen, Mineralstoffen und Lebensmittelgruppen folgt der Deutschen Gesellschaft für Ernährung (DGE).'), ' ', T('Quelle'), ': ', verweis('https://www.dge.de/wissenschaft/referenzwerte/', T('DGE-Referenzwerte')), ', ', verweis('https://www.dge.de/gesunde-ernaehrung/gut-essen-und-trinken/dge-ernaehrungskreis/', T('DGE-Ernährungskreis'))),
          h('li', {}, T('Den Kalorienbedarf berechnet die App mit der Formel nach Mifflin-St. Jeor und deiner Bewegung im Alltag.')),
          h('li', {}, T('Einstufungen wie „Sehr gesund“ vergibt die App nach eigenen Regeln: Gemüse, Vollkorn, Ballaststoffe und Vitamine zählen dafür, viel Salz, Zucker, gesättigte Fette, Wurst und Alkohol dagegen.')),
          h('li', {}, T('Die App stellt keine Diagnose und ersetzt keine ärztliche Beratung.'))))));
  },
  sicherung: () => JSON.stringify({ app: 'lieblingsteller', version: 1, erstellt: heute(), ...App.daten, eigene: Object.fromEntries(Object.entries(App.daten.eigene).map(([id, x]) => [id, { ...x, z: Rein.alsText(x.z) }])) }, null, 1),
  lies(text) {
    let roh = null; try { roh = JSON.parse(text); } catch { /* keine lesbare Datei */ }
    if (!roh || roh.app !== 'lieblingsteller') { meldung(T('Diese Datei ist keine Sicherung von Lieblingsteller.')); return; }
    const x = Rein.alles(roh), n = [[x.lieblinge, '1 gemerktes Gericht', '{n} gemerkte Gerichte'], [x.tage, '1 Tag', '{n} Tage'], [x.eigene, '1 eigenes Rezept', '{n} eigene Rezepte'], [x.reaktionen, '1 Beschwerde', '{n} Beschwerden']].map(([o, a, b]) => anzahl(Object.keys(o).length, a, b));
    blatt(T('Sicherung einspielen?'), () => [h('p', {}, T('Die Datei enthält: {liste}. Vorhandene Einträge bleiben, gleiche werden ersetzt.', { liste: liste(n) })), h('div', { class: 'reihe' }, knopf(T('Einspielen'), async () => { schliesse(); meldung(T('Sicherung wird eingespielt …')); const r = await Speicher.einspielen(roh); meldung(r.gut === r.gesamt ? T('Sicherung eingespielt.') : T('{n} von {m} Einträgen konnten nicht gespeichert werden.', { n: r.gesamt - r.gut, m: r.gesamt })); }, { id: 'x-ja' }), knopf(T('Abbrechen'), schliesse, { class: 'knopf zweit', id: 'x-nein' }))], { klasse: 'schmal', neu: false });
  },
  male() {
    const t = this.t, p = profil(), z = ziele(p), a = document.activeElement, kurz = (x, leer) => x.length > 3 ? x.slice(0, 3).join(', ') + ' …' : x.length ? x.join(', ') : leer;
    for (const [e, k, fehler] of this.felder) if (e !== a && !fehler.textContent) e.value = alsEingabe(p[k]);
    if (this.pal !== a) this.pal.value = String(p.pal || 1.4);
    this.kurz.essen.textContent = kurz([p.ernaehrung && p.ernaehrung !== 'alles' ? ERNAEHRUNG[p.ernaehrung] : null, p.ohneSchwein ? T('Kein Schweinefleisch') : null, ...p.al.map(k => ALLERGENE[k]), ...p.unv.map(k => UNVERTRAEGLICH[k]), ...p.meiden.map(k => zutat(k).name)].filter(Boolean), T('Keine Einschränkungen'));
    this.kurz.leiden.textContent = kurz(p.leiden.map(k => LEIDEN[k]), T('Nichts angegeben'));
    this.kurz.koerper.textContent = T('{n} kcal am Tag', { n: zahl(z.kcal) }) + (z.berechnet ? '' : ' (' + T('Richtwert') + ')');
    this.kurz.supp.textContent = kurz(p.supp.map(k => STOFF[k][0]), T('Nichts angegeben'));
    const chips = (k, werte) => h('div', { class: 'chips' }, Object.entries(werte).map(([w, x]) => chip(x, p[k].includes(w), () => umschalten(k, w))));
    ersetze(t.sprache, segment(T('Sprache'), SPRACHEN, SPRACHE, v => setzeSprache(v)));
    ersetze(t.sex, h('h3', {}, T('Geschlecht')), segment(T('Geschlecht'), { w: T('Weiblich'), m: T('Männlich'), d: T('Divers') }, p.sex, v => setzeProfil({ sex: v })));
    ersetze(t.ziel, h('h3', {}, T('Dein Ziel')), segment(T('Dein Ziel'), { halten: T('Gewicht halten'), ab: T('Abnehmen'), zu: T('Zunehmen') }, p.ziel || 'halten', v => setzeProfil({ ziel: v })));
    ersetze(t.ps, p.sex === 'm' ? null : wahlfeld('p-ps', T('Schwangerschaft oder Stillzeit'), { '': T('Nein'), t1: T('Schwanger, 1. bis 3. Monat'), t2: T('Schwanger, 4. bis 6. Monat'), t3: T('Schwanger, 7. bis 9. Monat'), st: T('Ich stille') }, p.ps || '', v => setzeProfil({ ps: v || null })));
    ersetze(t.ernaehrung, segment(T('Ernährungsweise'), ERNAEHRUNG, p.ernaehrung || 'alles', v => setzeProfil({ ernaehrung: v })), h('label', { class: 'haken', for: 'p-schwein' }, h('input', { type: 'checkbox', id: 'p-schwein', checked: !!p.ohneSchwein, onchange: e => setzeProfil({ ohneSchwein: e.target.checked }) }), T('Kein Schweinefleisch')),
      p.ernaehrung === 'vegan' && !p.supp.includes('b12') ? h('p', { class: 'hinweis h2' }, icon('achtung'), h('span', {}, T('Vitamin B12 steckt fast nur in tierischen Lebensmitteln. Bei veganer Ernährung brauchst du es als Präparat.'))) : null);
    ersetze(t.al, chips('al', ALLERGENE)); ersetze(t.unv, chips('unv', UNVERTRAEGLICH)); ersetze(t.leiden, chips('leiden', LEIDEN));
    ersetze(t.supp, chips('supp', Object.fromEntries(['vd', 'b12', 'fe', 'fol', 'mg', 'ca', 'zn', 'epa', 'vc'].map(s => [s, STOFF[s][0]]))));
    ersetze(t.meiden, p.meiden.length ? h('div', { class: 'chips' }, p.meiden.map(k => h('button', { type: 'button', class: 'chip', 'aria-label': T('{name} nicht mehr meiden', { name: zutat(k).name }), onclick: () => umschalten('meiden', k) }, zutat(k).name, icon('zu')))) : null);
    const weg = p.nicht.map(gerichtVon).filter(Boolean); this.nichtKlappe.hidden = !weg.length;
    ersetze(t.nicht, h('div', { class: 'chips' }, weg.map(g => h('button', { type: 'button', class: 'chip', 'aria-label': T('{name} wieder vorschlagen', { name: g.name }), onclick: () => umschalten('nicht', g.id) }, g.name, icon('zu')))));
    ersetze(t.ziele, h('p', { class: 'kcal' }, h('b', {}, zahl(z.kcal)), h('span', {}, T('kcal am Tag'))), z.berechnet ? null : h('p', {}, T('Das ist ein Richtwert für Erwachsene mit wenig Bewegung. Mit Geburtsjahr, Größe und Gewicht wird er persönlich.')),
      z.hinweise.map(x => h('p', { class: 'hinweis h2' }, icon('achtung'), h('span', {}, x))), z.bmi ? h('p', {}, T('Dein BMI liegt bei {n}. Als Normalbereich gelten 18,5 bis 25.', { n: zahl(z.bmi, 1) })) : null,
      klappe('zielwerte', T('Alle Zielwerte zeigen'), h('table', {}, h('tbody', {}, STOFFE.map(s => h('tr', {}, h('th', { scope: 'row' }, STOFF[s][0]), h('td', {}, `${zahl(z.min[s], STOFF[s][2])} ${STOFF[s][1]}`))), [['Salz', z.max.salz], ['Gesättigte Fette', z.max.sfa], ['Zugesetzter Zucker', z.max.zfrei]].map(([n, v]) => h('tr', {}, h('th', { scope: 'row' }, T(n)), h('td', {}, T('höchstens {n} g', { n: zahl(v) }))))))));
  }
};

/* ---------- Wechsel zwischen den Ansichten ---------- */
const NAV = { gerichte: ['Rezepte', 'gerichte'], lieblinge: ['Meine Gerichte', 'herz'], heute: ['Tagebuch', 'heute'], profil: ['Profil', 'profil'] };
const UNTER = { auswertung: 'heute', vertraeglichkeit: 'heute' };
let startziel = 'gerichte';
function zeige(erstes) {
  const n = location.hash.slice(1), ziel = kennt(ANSICHTEN, n) ? n : startziel, v = ANSICHTEN[ziel];
  if (blattOffen()) schliesse();
  if (ziel === ansicht) { plane(); return; }
  ansicht = ziel;
  if (!v.el) { v.el = v.bau(); $('#inhalt').append(v.el); }
  for (const x of Object.values(ANSICHTEN)) if (x.el) x.el.hidden = x !== v;
  document.querySelectorAll('nav a').forEach(a => { if (a.hash.slice(1) === (UNTER[ziel] || ziel)) a.setAttribute('aria-current', 'page'); else a.removeAttribute('aria-current'); });
  male();
  if (!erstes) { scrollTo(0, 0); $('h1', v.el)?.focus({ preventScroll: true }); }
}
const ueberschrift = () => $('h1', ANSICHTEN[ansicht]?.el || document);

// Alles, was fest in der Seite steht: Menue, Sprachknoepfe, Fusszeile
function rahmen() {
  document.documentElement.lang = SPRACHE;
  for (const nav of document.querySelectorAll('nav')) { nav.setAttribute('aria-label', T('Bereiche')); nav.replaceChildren(...Object.entries(NAV).map(([k, [t, z]]) => h('a', { href: '#' + k }, icon(z), h('span', {}, T(t))))); }
  const w = $('#sprachwahl'); w.setAttribute('aria-label', 'Sprache / Dil');
  ersetze(w, Object.entries(SPRACHEN).map(([k, name]) => h('button', { type: 'button', lang: k, 'aria-label': name, 'aria-pressed': String(k === SPRACHE), 'data-fk': 'sprache-' + k, onclick: () => setzeSprache(k) }, k.toUpperCase())));
  $('#sprung').textContent = T('Zum Inhalt springen');
  if ($('#fuss-daten')) $('#fuss-daten').textContent = T('Datenschutz');
  $('#fuss').textContent = T('Alle Nährwerte sind Schätzwerte. Die App stellt keine Diagnose und ersetzt keine ärztliche Beratung.');
}
function setzeSprache(s, merken = true) {
  if (s !== SPRACHE) {
    const war = $('#inhalt').contains(document.activeElement), hoehe = scrollY;
    wechsleSprache(s); suchCache = new WeakMap(); zutatText = null; merk = {};
    for (const v of Object.values(ANSICHTEN)) { v.el?.remove(); v.el = null; }
    meldeFeld().classList.remove('da');
    rahmen();
    if (ansicht) { ansicht = null; zeige(true); scrollTo(0, hoehe); if (war) ueberschrift()?.focus({ preventScroll: true }); }
  }
  if (merken && profil().sprache !== s) setzeProfil({ sprache: s });
}

/* ---------- Start ---------- */
function start(alt) {
  if (alt && typeof alt === 'object') {
    if (/^\d{4}-\d{2}-\d{2}$/.test(alt.tag || '')) App.tag = alt.tag;
    if ([7, 14, 30].includes(alt.spanne)) App.spanne = alt.spanne;
    if (alt.filter && typeof alt.filter === 'object') Object.assign(App.filter, alt.filter);
  }
  rahmen();
  const d = $('#blatt');
  d.addEventListener('focusout', () => { if (blattWartet) { blattWartet = false; plane(); } });
  d.addEventListener('click', e => { if (e.target === d) { const b = d.getBoundingClientRect(); if (e.clientX < b.left || e.clientX > b.right || e.clientY < b.top || e.clientY > b.bottom) d.close(); } });
  d.addEventListener('close', () => {
    if (d.open) return;                                    // die Meldung kommt erst mit dem naechsten Bild, da kann schon der naechste Dialog offen sein
    blattNeu = null; blattWartet = false; document.body.append(meldeFeld());
    if (App.entwurf) { const e = App.entwurf; App.entwurf = null; if (e.name || e.z.length || e.rezept) meldung(T('Entwurf geschlossen, nicht gespeichert.'), { text: T('Weiter bearbeiten'), tun: () => { App.entwurf = e; zeigeEntwurf(); } }); }
    if (blattHer && (document.activeElement === document.body || !document.activeElement)) ($(blattHer) || ueberschrift())?.focus({ preventScroll: true });
  });
  $('#sprung').addEventListener('click', () => ueberschrift()?.focus());
  addEventListener('hashchange', () => zeige());
  let letzter = heute();
  document.addEventListener('visibilitychange', () => { if (!document.hidden && heute() !== letzter) { if (App.tag === letzter) App.tag = heute(); letzter = heute(); plane(); } });
  // Ohne Adresse beginnt die App bei den eigenen Gerichten, wenn es schon welche gibt, sonst bei den Rezepten
  const beginne = () => { if (ansicht) return; if (App.favs.size) startziel = 'lieblinge'; zeige(true); };
  if (kennt(ANSICHTEN, location.hash.slice(1))) zeige(true); else setTimeout(beginne, 1500);
  Speicher.start({
    melde: daten => { uebernimm(daten); const s = profil().sprache; if (s && s !== SPRACHE) setzeSprache(s, false); plane(); },
    meldeZustand: z => { if (z.bereit) beginne(); plane(); },
    meldeFehler: e => meldung(FEHLERTEXT[e?.code] || T('Das konnte nicht gespeichert werden. Versuche es noch einmal.'))
  });
  const c = window.claude;
  if (c && typeof c.use === 'function') {
    c.use('sample').then(s => { App.sample = s; App.maleClaude?.(); }, () => {});
    c.use('downloads').then(x => { App.downloads = x; plane(); }, () => {});
  }
  if (alt?.entwurf && typeof alt.entwurf === 'object') bearbeite(alt.entwurf);
}
window.claude?.hot?.snapshot?.(() => JSON.parse(JSON.stringify({ tag: App.tag, spanne: App.spanne, filter: App.filter, entwurf: blattOffen() ? App.entwurf : null })));
if (window.claude?.hot?.ready) window.claude.hot.ready(start); else start(window.claude?.hot?.data ?? {});
