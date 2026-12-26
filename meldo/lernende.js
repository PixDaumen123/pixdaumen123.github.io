// Meldo Lernende
const app = $('#app');
const Z = { token: merken.lies('meldo.s'), start: merken.lies('meldo.s.start'), live: null, stat: {}, post: merken.lies('meldo.s.post', []), teil: 'stunde', fach: null, regist: false, offline: false, entwurf: {}, aendert: null, hand: null,
  code: (new URLSearchParams(location.search).get('klasse') || new URLSearchParams(location.search).get('kurs') || '').toUpperCase().slice(0, 6) };
if (Z.code) { history.replaceState(null, '', location.pathname + location.hash); Z.regist = true; }
const klasse = () => { const id = location.hash.replace(/^#\/?/, ''); return Z.start?.klassen.find(k => k.id === id) || null; };

async function hole(name, daten) {
  try { const r = await rpc(name, { p_token: Z.token, ...daten }); Z.offline = false; return r; }
  catch (e) { if (e instanceof Offline) Z.offline = true; else if (/Nicht angemeldet/.test(e.message)) abgemeldet(); throw e; }
}
function abgemeldet() { for (const k of ['meldo.s', 'meldo.s.start', 'meldo.s.post', 'meldo.s.stat', 'meldo.s.live']) merken.setz(k, null); Object.assign(Z, { token: null, start: null, live: null, stat: {}, post: [], regist: false }); location.hash = ''; }

function zeichne() {
  if (!Z.token) return zeichneAnmeldung();
  if (!Z.start) return einsetzen(app, `<main class="anmeldung">${MARKE}<p class="leer">${Z.offline ? 'Für das erste Laden brauchst du eine Internetverbindung.' : 'Wird geladen.'}</p></main>`);
  const k = klasse(), L = k && Z.live?.id === k.id ? Z.live : null;
  const alt = $('.sv'), unten = !alt || innerHeight + scrollY > document.documentElement.scrollHeight - 120;
  einsetzen(app, `<div class="schueler" data-key="${k?.id || 'klassen'}"><header>${k ? `<a class="zurueck" style="display:inline-flex;margin:0" href="#/">${sym('chevron-left')}Klassen</a>` : MARKE}<button type="button" class="k klein" data-a="konto">${sym('user')}${esc(Z.start.name)}</button></header>${k ? ansichtKlasse(k, L) : ansichtKlassen()}</div>`);
  if (k && Z.teil === 'stunde' && L?.stunde && unten) scrollTo(0, document.documentElement.scrollHeight);
}
const offlineZeile = () => Z.offline ? `<p class="offline" role="status">${sym('cloud-off')}Keine Verbindung. ${Z.post.length ? 'Deine Nachricht wird gesendet, sobald du wieder online bist.' : 'Meldo versucht es weiter.'}</p>` : '';

function ansichtKlassen() {
  return `<main class="sv"><h1>Deine Klassen</h1>${offlineZeile()}${Z.start.klassen.length ? `<ul class="liste">${Z.start.klassen.map(k => `<li><a class="zeile" href="#/${k.id}"><span class="wachs"><span class="haupttext">${esc(k.name)}</span> <small>${esc(k.lehrkraft)}</small></span>${k.laeuft ? `<span class="schild jetzt">${esc(k.laeuft)} läuft</span>` : sym('chevron-right')}</a></li>`).join('')}</ul>` : '<p class="neben">Gib den Klassencode ein, den deine Lehrkraft zeigt.</p>'}
    <form data-f="beitreten" style="display:flex;gap:8px;align-items:flex-end"><label class="feld" style="flex:1"><span>Klassencode</span><input name="code" maxlength="6" autocapitalize="characters" autocomplete="off" spellcheck="false" style="text-transform:uppercase" required></label><button type="submit" class="k">Beitreten</button></form></main>`;
}

function ansichtKlasse(k, L) {
  const reiter = `<h1>${esc(k.name)}${L?.fach && Z.teil === 'stunde' ? ' ' + esc(L.fach) : ''}</h1><p class="neben">${esc(k.lehrkraft)}</p><nav class="reiter" aria-label="Bereiche">${[['stunde', 'Unterricht'], ['mitarbeit', 'Meine Mitarbeit']].map(([t, n]) => `<button type="button" data-a="teil" data-t="${t}" class="${Z.teil === t ? 'aktiv' : ''}">${n}</button>`).join('')}</nav>`;
  if (Z.teil === 'mitarbeit') return reiter + mitarbeit(k, L);
  if (!L) return reiter + `<main class="sv">${offlineZeile()}</main>`;
  if (!L.stunde) return reiter + `<main class="sv">${offlineZeile()}<div class="leer"><h2>Gerade läuft keine Stunde</h2><p>Sobald ${esc(L.lehrkraft)} die Stunde startet, kannst du dich hier melden.</p></div></main>`;
  const eigene = new Map(L.verlauf.map(v => [v.id, v])), warten = Z.post.filter(p => p.stunde === L.stunde.id && !eigene.has(p.id));
  const v = L.verlauf.map(n => {
    if (n.art === 'alle' || n.art === 'dich') return `<div class="blase" data-key="${n.id}">${n.art === 'dich' ? '<span class="wem">Nur an dich</span>' : ''}${esc(n.text)}</div>`;
    const stern = n.sterne ? sym('star', 'stern').repeat(n.sterne) : '';
    if (n.art !== 'text') return `<div class="ereignis" data-key="${n.id}">${stern}${n.sterne === 2 ? 'Zwei Sterne' : 'Ein Stern'} für deinen Beitrag</div>`;
    return `<div class="blase ich" data-key="${n.id}">${esc(n.text)}<span class="fuss">${stern || (n.gesehen ? sym('check') : '')}<span>${n.sterne ? (n.sterne === 2 ? 'zwei Sterne' : 'ein Stern') : n.gesehen ? 'gesehen' : uhrzeit(n.am)}</span></span></div>`;
  }).join('') + warten.map(p => `<div class="blase ich wartet" data-key="${p.id}">${esc(p.text)}<span class="fuss">wird gesendet</span></div>`).join('');
  const h = Z.hand && Z.hand.bis > Date.now() ? (Z.hand.hoch ? { status: 'oben' } : null) : L.hand, st = h?.status;
  return reiter + `<main class="sv" aria-label="Verlauf">${v || '<p class="neben">Melde dich oder schreibe. Nur deine Lehrkraft sieht es.</p>'}${L.frage ? frageKarte(L.frage) : ''}${offlineZeile()}</main>
    <div class="unten">${st === 'dran' ? '<div class="melden dran" role="status">Du bist dran</div>' : `<button type="button" class="melden ${st || ''}" data-a="melden" aria-pressed="${st === 'oben'}" ${Z.offline ? 'disabled' : ''}>${sym('hand')}${st === 'oben' ? `Hand senken${h.platz ? ` <small>Platz ${h.platz}</small>` : ''}` : 'Melden'}</button>`}
    <form data-f="schreiben" data-id="${L.stunde.id}"><textarea name="text" rows="1" maxlength="1000" data-halten="t" placeholder="Schreiben" aria-label="Nachricht an deine Lehrkraft"></textarea><button type="submit" class="k haupt" style="min-height:48px" aria-label="Senden">${sym('send')}</button></form></div>`;
}

function frageKarte(f) {
  const m = f.meine, l = f.loesung; let inhalt;
  if (f.typ === 'auswahl') inhalt = `<div class="wahl ${f.optionen.every(o => !o.t) ? 'kurz' : ''}">${f.optionen.map(o => `<button type="button" data-a="waehlen" data-id="${f.id}" data-k="${esc(o.k)}" class="${m?.wahl === o.k ? 'gewaehlt' : ''} ${l?.optionen.includes(o.k) ? 'loesung' : ''}" aria-pressed="${m?.wahl === o.k}" ${f.offen ? '' : 'disabled'}><b>${esc(o.k)}</b>${esc(o.t || '')}</button>`).join('')}</div>`;
  else if (f.offen && (!m || Z.aendert === f.id)) inhalt = `<form data-f="antworten" data-id="${f.id}" style="display:flex;gap:8px"><input name="text" maxlength="500" data-halten="${f.id}" value="${esc(m?.text || '')}" aria-label="Deine Antwort" placeholder="Deine Antwort" autocomplete="off"><button type="submit" class="k haupt">Senden</button></form>`;
  else inhalt = m ? `<p>${esc(m.text)}</p>${f.offen ? '<button type="button" class="link" data-a="aendern" data-id="' + f.id + '">Ändern</button>' : ''}` : '';
  const wertbar = l && (l.optionen.length || l.texte.length);
  const ergebnis = wertbar ? `<p class="ergebnis ${l.richtig === true ? 'richtig' : l.richtig === false ? 'falsch' : ''}">${l.richtig === true ? 'Richtig' : l.richtig === false ? 'Nicht richtig' : 'Nicht beantwortet'}${l.richtig !== true ? `. Lösung: ${esc((l.optionen.length ? l.optionen : l.texte).join(' oder '))}` : ''}</p>` : f.offen ? (m ? '<p class="ergebnis">Gesendet. Du kannst noch ändern.</p>' : '') : `<p class="ergebnis">${m ? 'Geschlossen' : 'Geschlossen, nicht beantwortet'}</p>`;
  return `<section class="fragekarte" data-key="${f.id}"><h2>${esc(f.text || 'Frage deiner Lehrkraft')}</h2>${inhalt}${ergebnis}</section>`;
}

function mitarbeit(k, L) {
  if (!k.faecher.length) return '<main class="sv"><p class="neben">Noch keine Fächer.</p></main>';
  const id = k.faecher.some(f => f.id === Z.fach) ? Z.fach : L?.fach_id || k.faecher[0].id, s = Z.stat[id];
  const vergleich = (ich, kl) => { const m = Math.max(ich, kl, 1); return `<div class="vergleich"><span>Du</span><i style="width:${ich / m * 100}%"></i><b>${zahl(ich)}</b><span>Klasse</span><i class="klasse" style="width:${kl / m * 100}%"></i><b>${zahl(kl)}</b></div>`; };
  const satz = s && (s.meldungen === 0 && +s.schnitt === 0 ? 'Noch hat sich niemand gemeldet.' : s.meldungen > s.schnitt * 1.1 ? 'Du meldest dich öfter als der Durchschnitt.' : s.meldungen < s.schnitt * .9 ? 'Du meldest dich seltener als der Durchschnitt.' : 'Du liegst im Durchschnitt der Klasse.');
  return `<main class="sv">${k.faecher.length > 1 ? `<div class="umschalter" style="align-self:flex-start;max-width:100%;overflow-x:auto">${k.faecher.map(f => `<button type="button" data-a="fach" data-id="${f.id}" class="${f.id === id ? 'aktiv' : ''}">${esc(f.name)}</button>`).join('')}</div>` : ''}${offlineZeile()}
    ${s ? `<section class="abschnitt" style="margin-top:14px"><h2>Meldungen in ${esc(k.faecher.find(f => f.id === id).name)}</h2>${vergleich(+s.meldungen, +s.schnitt)}<p style="margin-top:14px">${satz}</p></section>
    ${L?.stunde && L.fach_id === id ? `<section class="abschnitt"><h2>Heute</h2>${vergleich(+L.heute.meldungen, +L.heute.schnitt)}</section>` : ''}
    <section class="abschnitt"><dl class="werte" style="border-top:2px solid var(--tinte)">${s.sterne != null ? `<div><dt>Sterne</dt><dd>${s.sterne}</dd></div>` : ''}<div><dt>Dabei</dt><dd>${s.dabei} <small>von ${mehrzahl(s.stunden, 'Stunde', 'Stunden')}</small></dd></div>${s.fragen ? `<div><dt>Fragen richtig</dt><dd>${s.richtig} <small>von ${s.fragen}</small></dd></div>` : ''}</dl></section>` : ''}</main>`;
}

function zeichneAnmeldung() {
  const r = Z.regist;
  einsetzen(app, `<main class="anmeldung" data-key="anmeldung">${MARKE}<h1>${r ? 'Konto anlegen' : 'Anmelden'}</h1><p class="neben">Für Schülerinnen und Schüler</p>
    <form data-f="anmelden" novalidate>${r ? feld('code', 'Klassencode', 'maxlength="6" autocapitalize="characters" autocomplete="off" spellcheck="false" style="text-transform:uppercase" required', Z.code) + feld('name', 'Vorname und erster Buchstabe des Nachnamens', 'maxlength="40" placeholder="Ada K." autocomplete="off" required') : ''}
    ${feld('benutzer', 'Benutzername', 'maxlength="30" autocapitalize="none" autocomplete="username" spellcheck="false" required')}${feld('passwort', r ? 'Passwort (mindestens 8 Zeichen)' : 'Passwort', `type="password" autocomplete="${r ? 'new-password' : 'current-password'}" required`)}<p class="fehler" role="alert"></p><button type="submit" class="k haupt voll">${r ? 'Konto anlegen' : 'Anmelden'}</button></form>
    <div class="wechsel"><button type="button" class="link" data-a="regist">${r ? 'Ich habe schon ein Konto' : 'Neues Konto mit Klassencode'}</button><a class="link" href="lehrer.html">Zur Seite für Lehrkräfte</a></div></main>`);
}

// ---------- Laden ----------
async function startLaden() { Z.start = await hole('meldo_s_start'); merken.setz('meldo.s.start', Z.start); }
async function statLaden() { const k = klasse(); if (!k) return; for (const f of k.faecher) Z.stat[f.id] = await hole('meldo_s_statistik', { p_fach: f.id }); merken.setz('meldo.s.stat', Z.stat); }
let postLaeuft = false;
async function postSenden() {
  if (postLaeuft) return; postLaeuft = true;
  try { while (Z.post.length) { const p = Z.post[0]; try { await hole('meldo_s_schreiben', { p_stunde: p.stunde, p_id: p.id, p_text: p.text }); } catch (e) { if (e instanceof Offline || !Z.token) break; meldung(`Nicht gesendet: ${e.message}`); } Z.post = Z.post.filter(x => x.id !== p.id); merken.setz('meldo.s.post', Z.post); if (Z.live?.stunde?.id === p.stunde && !Z.live.verlauf.some(v => v.id === p.id)) (Z.live.stand = null, Z.live.verlauf).push({ id: p.id, art: 'text', text: p.text, am: new Date().toISOString(), sterne: 0 }); } } finally { postLaeuft = false; }
}
let taktNr = 0;
async function laden() {
  const nr = ++taktNr, k = klasse(); if (!Z.token) return;
  try { if (Z.post.length) await postSenden(); if (!k) await startLaden(); else { const war = Z.live; let l = await hole('meldo_s_live', { p_klasse: k.id, p_stand: war?.id === k.id ? war.stand ?? null : null }); if (klasse()?.id !== k.id) return; if (l.gleich) l = war; Z.live = { ...l, id: k.id }; merken.setz('meldo.s.live', { ...Z.live, tag: heute() }); if (l.hand?.status === 'dran' && war?.hand?.status !== 'dran') navigator.vibrate?.([120, 80, 120]); if (Z.hand && !!l.hand === Z.hand.hoch) Z.hand = null; } }
  catch (e) { if (/nicht mehr in dieser Klasse/.test(e.message)) { meldung(e.message); location.hash = '#/'; } }
  if (nr === taktNr || !Z.token) zeichne();
}
async function takt() { if (!document.hidden && Z.token) await laden(); clearTimeout(takt.uhr); takt.uhr = setTimeout(takt, klasse() && (Z.live?.stunde || Z.offline) ? 3000 : 8000); }

const AKTION = {
  regist() { Z.regist = !Z.regist; zeichne(); }, fach(d) { Z.fach = d.id; zeichne(); }, aendern(d) { Z.aendert = d.id; zeichne(); $('.fragekarte input')?.focus(); },
  teil(d) { Z.teil = d.t; zeichne(); scrollTo(0, 0); if (d.t === 'mitarbeit') statLaden().catch(() => {}).then(zeichne); },
  async melden() { const hoch = (Z.hand && Z.hand.bis > Date.now() ? Z.hand.hoch : Z.live.hand?.status === 'oben') !== true; Z.hand = { hoch, bis: Date.now() + 5000 }; zeichne(); try { await hole('meldo_s_melden', { p_stunde: Z.live.stunde.id, p_hoch: hoch }); } catch (e) { Z.hand = null; meldung(e instanceof Offline ? 'Melden geht nur mit Internetverbindung.' : e.message); } laden(); },
  waehlen: d => antwort(d.id, d.k, null),
  async konto() {
    const w = await auswahl(Z.start.name, [{ w: 'pw', text: 'Passwort ändern', sym: 'key-round', neben: Z.start.benutzer }, { w: 'ab', text: 'Abmelden', sym: 'log-out', gefahr: true }]);
    if (w === 'pw') passwortDialog((alt, neu) => hole('meldo_s_passwort', { p_alt: alt, p_neu: neu }).then(() => {}), 8);
    if (w === 'ab') { rpc('meldo_abmelden', { p_token: Z.token }).catch(() => {}); abgemeldet(); zeichne(); }
  },
};
async function antwort(id, wahl, text) {
  const f = Z.live.frage, vor = f?.meine; if (f?.id !== id) return; Z.live.stand = null; f.meine = { wahl, text }; Z.aendert = null; zeichne();
  try { await hole('meldo_s_antworten', { p_frage: id, p_wahl: wahl, p_text: text }); } catch (e) { f.meine = vor; meldung(e instanceof Offline ? 'Nicht gesendet, keine Verbindung.' : e.message); } laden();
}
const FORM = {
  async anmelden(f) {
    const w = Object.fromEntries(new FormData(f)), b = $('[type=submit]', f); b.disabled = true; $('.fehler', f).textContent = '';
    try { const r = await rpc(Z.regist ? 'meldo_s_registrieren' : 'meldo_s_anmelden', { p_benutzer: w.benutzer, p_passwort: w.passwort, ...(Z.regist ? { p_name: w.name, p_code: w.code } : {}) }); Z.token = r.token; merken.setz('meldo.s', r.token); await startLaden(); const ein = r.klasse || (Z.start.klassen.length === 1 && Z.start.klassen[0].id); if (ein) location.hash = '#/' + ein; Z.code = ''; zeichne(); takt(); }
    catch (e) { const z = $('.fehler', f); if (z) z.textContent = e.message; } finally { b.disabled = false; }
  },
  async beitreten(f) { try { const r = await hole('meldo_s_beitreten', { p_code: f.code.value }); f.reset(); await startLaden(); location.hash = '#/' + r.klasse; } catch (e) { meldung(e.message); } },
  schreiben(f) { const t = f.text.value.trim(); if (!t) return; Z.post.push({ id: neueId(), stunde: f.dataset.id, text: t }); merken.setz('meldo.s.post', Z.post); f.reset(); f.text.style.height = ''; zeichne(); scrollTo(0, document.documentElement.scrollHeight); postSenden().then(zeichne); },
  antworten(f) { const t = f.text.value.trim(); if (t) antwort(f.dataset.id, null, t); },
};
document.addEventListener('click', e => { const el = e.target.closest('[data-a]'); if (el && app.contains(el)) AKTION[el.dataset.a](el.dataset); });
document.addEventListener('submit', e => { const f = e.target.closest('[data-f]'); if (f) { e.preventDefault(); FORM[f.dataset.f](f); } });
document.addEventListener('input', e => { if (e.target.matches('.unten textarea')) { e.target.style.height = 'auto'; e.target.style.height = e.target.scrollHeight + 2 + 'px'; } });
document.addEventListener('keydown', e => { if (e.key === 'Enter' && !e.shiftKey && e.target.matches?.('.unten textarea') && matchMedia('(pointer:fine)').matches) { e.preventDefault(); e.target.form.requestSubmit(); } });
addEventListener('hashchange', () => { Z.teil = 'stunde'; Z.live = null; Z.hand = null; zeichne(); takt(); });
addEventListener('visibilitychange', () => { if (!document.hidden) takt(); }); addEventListener('online', takt);

Z.stat = merken.lies('meldo.s.stat', {});
const alt = merken.lies('meldo.s.live'); if (alt?.tag === heute()) Z.live = alt; // nach einem Neuladen ohne Netz
(async () => {
  zeichne();
  if (Z.token) { try { await startLaden(); } catch { /* offline: gemerkte Daten */ } }
  if (Z.token && Z.code) { const c = Z.code; Z.code = ''; Z.regist = false; try { const r = await hole('meldo_s_beitreten', { p_code: c }); await startLaden(); location.hash = '#/' + r.klasse; } catch (e) { meldung(e.message); } }
  else if (Z.start && !location.hash && Z.start.klassen.length === 1) location.replace('#/' + Z.start.klassen[0].id);
  zeichne(); takt();
})();
