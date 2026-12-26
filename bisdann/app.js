// Bis dann: Seiten und Abläufe
import { Fehler, kurz, merk, ruf } from './api.js';
import { blattFest, blattGross, blattKlein, briefOffen, satz, ziehbar } from './blatt.js';
import { html } from './html.js';
import * as push from './push.js';
import { alsTag, ausFeldern, datum, genau, himmel, noch, uhr, vorschlaege, wann } from './zeit.js';

const $ = (s, wo = document) => wo.querySelector(s);
const haupt = $('#inhalt');
let token = merk.lies('token'), stand = merk.lies('stand'), versatz = 0;
const jetzt = () => new Date(Date.now() + versatz);                         // Uhr des Servers
const heim = location.href.replace(/[?#].*$/, '').replace(/index\.html$/, '');
const gehe = ziel => { if (location.hash === ziel) zeige(); else location.hash = ziel; };
const weg = () => { const [name = '', ...rest] = location.hash.replace(/^#\/?/, '').split('/'); return [name, decodeURIComponent(rest.join('/'))]; };

// ===== Daten =====
async function laden() {
  const t0 = Date.now(), neu = await ruf('start', { p_token: token }), inhalt = d => JSON.stringify({ ...d, jetzt: 0 });
  versatz = Date.parse(neu.jetzt) - (t0 + Date.now()) / 2;
  const anders = !stand || inhalt(neu) !== inhalt(stand);
  stand = neu; merk.setz('stand', neu);
  return anders;
}
function vergessen(alles = true) {
  token = stand = null;
  for (const k of ['token', 'stand', ...alles ? ['entwurf', 'versuch'] : []]) merk.setz(k, null);
}
// Die Anmeldung ist abgelaufen: neu anmelden und dort weitermachen, der Entwurf bleibt
function neuAnmelden() { kurz.setz('nachher', { ziel: location.hash }); vergessen(false); gehe('#/anmelden'); }
const finde = id => ({ m: stand?.fuer_dich.find(x => x.id === id), g: stand?.von_dir.find(x => x.id === id) });

// Führt etwas aus und zeigt Fehler an: im Formular, sonst als kurze Meldung
async function versuche(tun, wo) {
  try { return await tun(); }
  catch (e) {
    if (!(e instanceof Fehler)) { console.error(e); e = new Fehler('Das hat nicht geklappt. Versuch es gleich noch einmal.'); }
    if (e.art === 'abgemeldet') { neuAnmelden(); wo = null; }
    const f = wo && $('.fehler', wo);
    if (f) { f.textContent = e.message; f.hidden = false; f.scrollIntoView({ block: 'nearest' }); } else melde(e.message);
  }
}
let meldeUhr;
function melde(text) {
  const m = $('#meldung');
  m.textContent = text; m.classList.add('da');
  clearTimeout(meldeUhr); meldeUhr = setTimeout(() => m.classList.remove('da'), Math.max(3200, text.length * 70));
}
// Rückfrage, liefert den Wert des gedrückten Knopfs oder ''
function frage(titel, text, knoepfe) {
  const d = $('#frage');
  d.innerHTML = html`<h2 id="frage-titel">${titel}</h2><p>${text}</p><div class="knoepfe">${knoepfe.map(([t, w, art]) => html`<button type="button" class="knopf ${art}" value="${w}">${t}</button>`)}<button type="button" class="knopf leicht" value="">${knoepfe.length ? 'Abbrechen' : 'Schließen'}</button></div>`;
  d.returnValue = ''; d.showModal();
  return new Promise(fertig => {
    d.onclick = e => {
      const k = e.target.closest('button'), r = d.getBoundingClientRect(), daneben = e.target === d && (e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom);
      if (k || daneben) d.close(k?.value ?? '');
    };
    d.onclose = () => fertig(d.returnValue);
  });
}

// ===== Bausteine =====
const feld = (titel, name, mehr, hinweis) => html`<label class="feld"><span>${titel}</span><input name="${name}" required ${mehr}>${hinweis && html`<small>${hinweis}</small>`}</label>`;
const passwort = (titel, name, art, hinweis) => html`<div class="feld"><label for="f-${name}">${titel}</label><span class="mit-knopf"><input id="f-${name}" name="${name}" type="password" required autocomplete="${art}" ${art === 'new-password' && html`minlength="8"`}><button type="button" data-tun="passwortZeigen" aria-controls="f-${name}">Anzeigen</button></span>${hinweis && html`<small>${hinweis}</small>`}</div>`;
const benutzerfeld = art => feld('Benutzername', 'benutzer', html`autocomplete="${art}" autocapitalize="none" autocorrect="off" spellcheck="false" maxlength="24"`);
const absenden = text => html`<p class="fehler" role="alert" hidden></p><button class="knopf">${text}</button>`;
const mini = (zeit, gelesen) => html`<span class="mini ${himmel(zeit)}${gelesen && ' auf'}" aria-hidden="true"></span>`;
const fuss = html`<footer class="fuss"><a href="datenschutz.html">Datenschutz</a><a href="../">Mehr von Utaz</a></footer>`;
const wer = m => m.selbst ? 'Von dir selbst' : 'Von ' + m.von;
const empfaenger = g => g.an ? 'An ' + g.an : 'Per Link';
const satzVon = m => m.selbst ? satz.selbst(new Date(m.oeffnet_am)) : satz.von(m.von, new Date(m.oeffnet_am));
const sichtbar = b => b.replace(/(.{4})(?=.)/g, '$1 ');

// Aus „Mesut Yılmaz“ wird „mesut.yilmaz“
const alsBenutzer = s => s.toLowerCase().replace(/ä/g, 'ae').replace(/ö/g, 'oe').replace(/ü/g, 'ue').replace(/ß/g, 'ss').replace(/ı/g, 'i')
  .normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^a-z0-9_-]+/g, '.').replace(/^[._-]+|[._-]+$/g, '').slice(0, 24);

// ===== Seiten für alle =====
function willkommen(an) {
  const n = jetzt(), zeit = new Date(n.getFullYear() + 4, 2, 24, 18);
  return { titel: '', inhalt: html`<section class="auftakt"><div>
      <h1>${an ? `Schick ${an} eine Nachricht in die Zukunft.` : 'Schick Nachrichten in die Zukunft.'}</h1>
      <p>${!an && 'An deine Liebsten oder an dich selbst. '}Du bestimmst den Tag, bis dann bleibt der Text verschlossen.</p>
      <a class="knopf" href="#/registrieren">Konto anlegen</a></div>
      <div class="buehne">${blattGross({ satz: satz.von('Lena', zeit), zeit, jetzt: n })}<p class="wink" role="status">Versuch mal, sie jetzt schon zu öffnen.</p></div></section>${fuss}`,
    danach() { if (an) kurz.setz('nachher', { ziel: '#/an/' + an }); nurSchauen(); } };
}
// Noch verschlossen: Das Deckblatt federt zurück und sagt, warum
function nurSchauen(reif = () => false, abreissen) {
  const block = $('.block.gross', haupt), wink = $('.wink', haupt);
  return ziehbar(block, { reif, abreissen, zuFrueh() { wink.textContent = ''; setTimeout(() => { wink.textContent = 'Noch nicht. Bis dann.'; }, 60); } });
}

const registrieren = () => ({ titel: 'Konto anlegen', inhalt: html`<form class="schmal" data-form="registrieren"><h1>Konto anlegen</h1>
    ${feld('Dein Name', 'name', html`autocomplete="name" maxlength="40"`, 'So sehen dich andere.')}
    ${feld('Benutzername', 'benutzer', html`autocomplete="username" autocapitalize="none" autocorrect="off" spellcheck="false" minlength="3" maxlength="24"`, 'Damit finden dich andere.')}
    ${passwort('Passwort', 'passwort', 'new-password', 'Mindestens 8 Zeichen.')}
    ${absenden('Konto anlegen')}
    <p>Schon dabei? <a href="#/anmelden">Anmelden</a></p><p class="klein">Was wir speichern, steht im <a href="datenschutz.html">Datenschutz</a>.</p></form>`,
  danach() {
    const f = $('form', haupt); let selbst = false;
    f.elements.name.addEventListener('input', () => { if (!selbst) f.elements.benutzer.value = alsBenutzer(f.elements.name.value); });
    f.elements.benutzer.addEventListener('input', () => { selbst = !!f.elements.benutzer.value; });
    f.elements.benutzer.addEventListener('change', () => { f.elements.benutzer.value = alsBenutzer(f.elements.benutzer.value); });
  } });
const anmelden = () => ({ titel: 'Anmelden', inhalt: html`<form class="schmal" data-form="anmelden"><h1>Anmelden</h1>
    ${benutzerfeld('username')}${passwort('Passwort', 'passwort', 'current-password')}
    ${absenden('Anmelden')}
    <p><a href="#/vergessen">Passwort vergessen?</a></p><p>Noch kein Konto? <a href="#/registrieren">Konto anlegen</a></p></form>` });
const passwortVergessen = () => ({ titel: 'Passwort vergessen', inhalt: html`<form class="schmal" data-form="vergessen"><h1>Neues Passwort</h1>
    <p>Dafür brauchst du den Ersatzcode, den du beim Anlegen deines Kontos bekommen hast.</p>
    ${benutzerfeld('username')}${feld('Ersatzcode', 'code', html`autocomplete="off" autocapitalize="characters" spellcheck="false" maxlength="20"`)}${passwort('Neues Passwort', 'passwort', 'new-password', 'Mindestens 8 Zeichen.')}
    ${absenden('Passwort speichern')}<p><a href="#/anmelden">Zurück zur Anmeldung</a></p></form>` });
function ersatzcode() {
  const code = kurz.lies('ersatz');
  if (!code) return token ? fuerDich() : anmelden();
  return { titel: 'Dein Ersatzcode', inhalt: html`<section class="schmal"><h1>Dein Ersatzcode</h1>
    <p>Wenn du dein Passwort vergisst, kommst du nur damit wieder in dein Konto. Mach am besten ein Bildschirmfoto.</p>
    <p class="code">${sichtbar(code)}</p>
    <div class="knoepfe"><button class="knopf" data-tun="weiter">Habe ich gesichert</button><button class="knopf leicht" data-tun="kopieren" data-text="${sichtbar(code)}">Kopieren</button></div></section>` };
}

function linkSeite(code) {
  return { titel: 'Nachricht für dich', inhalt: html`<p class="wartet">Einen Moment</p>`, async danach() {
    const hier = location.hash, d = await versuche(() => ruf('link', { p_code: code, p_token: token }));
    if (location.hash !== hier) return;
    if (!d) return void (haupt.innerHTML = html`<section class="schmal"><h1>Das hat nicht geklappt.</h1><button class="knopf" data-tun="nochmal">Noch einmal versuchen</button></section>`);
    versatz = Date.parse(d.jetzt) - Date.now();
    if (d.id) return location.replace('#/n/' + d.id);
    if (d.stand !== 'frei') return void (haupt.innerHTML = html`<section class="schmal"><h1>${d.stand === 'vergeben' ? 'Diese Nachricht hat schon jemand.' : 'Diese Nachricht gibt es nicht mehr.'}</h1>
      <p>${d.stand === 'vergeben' ? 'Jeder Link gilt nur für eine Person. Wenn du sie angenommen hast, melde dich mit deinem Konto an.' : 'Sie wurde zurückgezogen, oder der Link ist nicht vollständig.'}</p>
      <a class="knopf" href="${token ? '#/' : d.stand === 'vergeben' ? '#/anmelden' : '#/'}">${token ? 'Zu deinen Nachrichten' : d.stand === 'vergeben' ? 'Anmelden' : 'Was ist Bis dann?'}</a></section>`);
    const zeit = new Date(d.oeffnet_am), offen = () => zeit <= jetzt();
    if (!token) kurz.setz('nachher', { annehmen: code });
    haupt.innerHTML = html`<article class="einzeln"><h1 class="unsichtbar">Nachricht von ${d.von}</h1>
        <div class="buehne">${blattGross({ satz: satz.von(d.von, zeit), zeit, jetzt: jetzt() })}<p class="wink" role="status">${offen() && 'Es ist so weit.'}</p></div>
        <div class="daneben"><div class="knoepfe">${token ? html`<button class="knopf" data-tun="annehmen" data-code="${code}">Nachricht annehmen</button>` : html`<a class="knopf" id="annehmen" href="#/registrieren">Nachricht annehmen</a>`}</div>
        <p class="klein">${token ? 'Danach gehört sie dir, und der Link gilt für niemanden sonst.' : html`Dafür legst du ein kostenloses Konto an. <a href="#/anmelden">Ich habe schon eins</a>`}</p></div></article>${!token && fuss}`;
    const griff = nurSchauen(offen, async () => { $('.daneben .knopf', haupt).click(); return false; });
    setTimeout(griff.zupfen, 700);
  } };
}

// ===== Seiten nach der Anmeldung =====
function fuerDich() {
  const alle = stand?.fuer_dich ?? [], zu = alle.filter(m => !m.geoeffnet_am).sort((a, b) => a.oeffnet_am < b.oeffnet_am ? -1 : 1), gelesen = alle.filter(m => m.geoeffnet_am).sort((a, b) => a.geoeffnet_am < b.geoeffnet_am ? 1 : -1);
  return { titel: 'Für dich', inhalt: html`<h1>Für dich</h1>
    ${!stand ? html`<p class="wartet">Einen Moment</p>` : !alle.length && html`<div class="leer"><p>Noch hat dir niemand eine Nachricht hinterlassen. Sobald eine da ist, steht hier, von wem sie ist und ab wann du sie lesen kannst.</p>
      <div class="knoepfe"><a class="knopf" href="#/schreiben">Nachricht schreiben</a><button class="knopf leicht" data-tun="meinLink">Meinen Link teilen</button></div></div>`}
    ${zu.length > 0 && html`<div class="wand">${zu.map(m => blattKlein({ id: m.id, satz: satzVon(m), zeit: new Date(m.oeffnet_am), jetzt: jetzt() }))}</div>`}
    ${alle.length > 0 && installHinweis()}
    ${gelesen.length > 0 && html`<h2>Gelesen</h2><ul class="liste">${gelesen.map(m => html`<li><a href="#/n/${m.id}">${mini(new Date(m.oeffnet_am), true)}<span><b>${m.selbst ? 'Du an dich' : m.von}</b><span class="anfang">${m.anfang}</span><span class="lage">Geschrieben am ${datum(new Date(m.geschickt_am))}</span></span></a></li>`)}</ul>`}` };
}
const installHinweis = () => !push.istApp() && !merk.lies('ohne-app') && matchMedia('(pointer:coarse)').matches && (push.installierbar() || push.istIPhone())
  && html`<div class="tipp"><p>Leg Bis dann auf deinen Startbildschirm, dann bekommst du Bescheid, wenn sich etwas öffnet.</p><div><button data-tun="installieren">So geht es</button><button data-tun="ohneApp">Nein danke</button></div></div>`;

function lage(g) {
  const z = new Date(g.oeffnet_am), am = d => `${d.toLocaleDateString('de-DE')} um ${uhr(d)}`;
  if (g.geoeffnet_am) return `Gelesen am ${am(new Date(g.geoeffnet_am))}`;
  if (!g.an) return z > jetzt() ? `Link noch nicht angenommen, öffnet sich am ${am(z)}` : 'Link noch nicht angenommen';
  return z > jetzt() ? `Öffnet sich am ${am(z)}` : `Offen seit ${z.toLocaleDateString('de-DE')}, noch nicht gelesen`;
}
const vonDir = () => ({ titel: 'Von dir', inhalt: html`<h1>Von dir</h1>
  ${!stand ? html`<p class="wartet">Einen Moment</p>` : stand.von_dir.length
    ? html`<ul class="liste">${stand.von_dir.map(g => html`<li><a href="#/n/${g.id}">${mini(new Date(g.oeffnet_am), g.geoeffnet_am)}<span><b>${empfaenger(g)}</b><span class="anfang">${g.anfang}</span><span class="lage">${lage(g)}</span></span></a></li>`)}</ul>`
    : html`<div class="leer"><p>Du hast noch nichts verschickt.</p><a class="knopf" href="#/schreiben">Nachricht schreiben</a></div>`}` });

function nachricht(id) {
  const { m, g } = finde(id);
  if (m) return empfangen(m);
  if (g) return geschickt(g);
  return { titel: 'Nachricht', inhalt: html`<p class="wartet">Einen Moment</p>`, async danach() {
    const hier = location.hash, ok = await versuche(laden), da = finde(id);
    if (ok === undefined || location.hash !== hier) return;
    if (da.m || da.g) return zeige();
    haupt.innerHTML = html`<section class="schmal"><h1>Diese Nachricht gibt es nicht mehr.</h1><p>Sie wurde gelöscht oder zurückgezogen.</p><a class="knopf" href="#/">Zu deinen Nachrichten</a></section>`;
  } };
}
// Der Name ist frei wählbar, der Benutzername nicht. Deshalb steht er dabei.
const briefkopf = m => html`<header><b>${m.selbst ? 'Du an dich' : m.von}</b><span>${!m.selbst && m.benutzer + ', '}geschrieben am ${datum(new Date(m.geschickt_am))}</span></header>`;
const brief = (m, text) => html`${briefkopf(m)}<p class="brief">${text}</p>`;

function empfangen(m) {
  const zeit = new Date(m.oeffnet_am), offen = () => zeit <= jetzt(), pfad = `#/n/${m.id}`;
  const daneben = () => html`<div class="knoepfe">
      ${m.geoeffnet_am ? !m.selbst && html`<a class="knopf" href="#/an/${m.benutzer}">Antworten</a>` : !offen() && html`<button class="knopf" data-tun="erinnern" data-id="${m.id}" hidden></button>`}
      ${!m.geoeffnet_am && !m.selbst && html`<a class="knopf leicht" href="#/an/${m.benutzer}">Zurückschreiben</a>`}</div>
    ${!m.geoeffnet_am && !m.selbst && html`<p class="klein">Geschickt von ${m.benutzer} am ${datum(new Date(m.geschickt_am))}</p>`}
    <div class="still"><button data-tun="loeschen" data-id="${m.id}">Löschen</button>${!m.selbst && html`<button data-tun="blockieren" data-id="${m.id}">Blockieren</button>`}</div>`;
  const seite = { titel: wer(m), inhalt: html`<article class="einzeln"><h1 class="unsichtbar">${wer(m)}</h1>
      <div class="buehne">${m.geoeffnet_am ? briefOffen({ id: m.id, zeit }, html`${briefkopf(m)}<p class="wartet">Einen Moment</p>`) : blattGross({ id: m.id, satz: satzVon(m), zeit, jetzt: jetzt() })}
      ${!m.geoeffnet_am && html`<p class="wink" role="status">${offen() && 'Es ist so weit. Reiß die Nachricht auf.'}</p>`}</div>
      <div class="daneben">${daneben()}</div></article>` };

  seite.danach = async () => {
    const block = $('.block.gross', haupt), bogen = $('.bogen', block);
    if (m.geoeffnet_am) {
      const r = await versuche(() => ruf('oeffnen', { p_token: token, p_id: m.id }));
      if (r && location.hash === pfad) bogen.innerHTML = brief(m, r.text);
      else if (location.hash === pfad) $('.wartet', bogen).textContent = 'Der Text lässt sich gerade nicht laden.';
      return;
    }
    const griff = ziehbar(block, { reif: offen,
      zuFrueh() { const w = $('.wink', haupt); w.textContent = ''; setTimeout(() => { w.textContent = 'Noch nicht. Bis dann.'; }, 60); },
      async abreissen() {
        const holen = () => ruf('oeffnen', { p_token: token, p_id: m.id });
        const r = await versuche(async () => {
          let r = await holen();
          if (r.zu) {                                                       // die Uhr dieses Geräts geht vor
            versatz = Date.parse(r.jetzt) - Date.now();
            const rest = Date.parse(r.oeffnet_am) - Date.parse(r.jetzt);
            if (rest > 5000) throw new Fehler('Noch nicht. Die Uhr deines Geräts geht vor.');
            await new Promise(g => setTimeout(g, rest + 400)); r = await holen();
          }
          return r;
        });
        if (!r?.text) return false;
        Object.assign(m, { geoeffnet_am: r.geoeffnet_am, anfang: r.text.slice(0, 90) }); merk.setz('stand', stand);
        bogen.innerHTML = brief(m, r.text); bogen.tabIndex = -1;
        $('.wink', haupt)?.remove(); $('.daneben', haupt).innerHTML = daneben();
        return true;
      } });
    addEventListener('reif', () => {
      if (location.hash !== pfad || !block.isConnected || m.geoeffnet_am) return;
      block.classList.add('reif'); $('.wink', haupt).textContent = 'Es ist so weit. Reiß die Nachricht auf.';
      $('.daneben', haupt).innerHTML = daneben(); griff.zupfen();
    }, { once: true });
    if (offen()) setTimeout(griff.zupfen, 600);
    const k = $('[data-tun=erinnern]', haupt);
    if (k) { k.dataset.art = push.geht() ? 'push' : 'kalender'; k.textContent = push.geht() ? 'Sag mir dann Bescheid' : 'In den Kalender eintragen'; k.hidden = await push.aktiv(); }
  };
  return seite;
}

function geschickt(g) {
  const zeit = new Date(g.oeffnet_am), offenerLink = g.link && !g.an;
  return { titel: empfaenger(g), inhalt: html`<article class="einzeln"><h1 class="unsichtbar">${empfaenger(g)}</h1>
      <div class="buehne">${blattFest({ id: g.id, satz: satz.fuer(g.an, zeit), zeit, jetzt: jetzt(), gross: true, gelesen: !!g.geoeffnet_am })}</div>
      <div class="daneben"><p>${lage(g)}.</p>
        ${offenerLink && linkKnoepfe(g)}
        <div class="eigener"><h2>Dein Text</h2><p class="brief wartet">${g.anfang}</p></div>
        <div class="still"><button data-tun="${g.geoeffnet_am ? 'loeschen' : 'zurueckziehen'}" data-id="${g.id}">${g.geoeffnet_am ? 'Aus der Liste entfernen' : 'Zurückziehen'}</button></div></div></article>`,
    async danach() {
      const r = await versuche(() => ruf('oeffnen', { p_token: token, p_id: g.id })), b = $('.eigener .brief', haupt);
      if (r && b) { b.textContent = r.text; b.classList.remove('wartet'); }
    } };
}
const linkKnoepfe = g => html`<div class="knoepfe">${navigator.share && html`<button class="knopf" data-tun="linkTeilen" data-id="${g.id}">Link teilen</button>`}<button class="knopf ${navigator.share && 'leicht'}" data-tun="kopieren" data-text="${heim}#/l/${g.link}" data-sagt="Link kopiert">Link kopieren</button></div>`;

function abgeschickt(id) {
  const { m, g } = finde(id), n = m || g;
  if (!n) return vonDir();
  const zeit = new Date(n.oeffnet_am), link = g?.link && !g.an;
  return { titel: 'Abgeschickt', inhalt: html`<section class="auftakt"><div>
      <h1>${link ? 'Jetzt den Link verschicken.' : m ? 'Für dich aufgehoben.' : 'Abgeschickt.'}</h1>
      <p>${link ? 'Wer ihn zuerst annimmt, bekommt die Nachricht.' : m ? 'Lesen kannst du sie erst dann. Vorher auch du nicht.' : `${g.an} sieht ab jetzt, dass sie da ist, den Text aber erst, wenn es so weit ist.`}</p>
      ${link ? linkKnoepfe(g) : html`<div class="knoepfe"><a class="knopf" href="#/schreiben">Noch eine schreiben</a><a class="knopf leicht" href="${m ? '#/' : '#/von-dir'}">Fertig</a></div>`}</div>
      <div class="buehne">${blattFest({ id: n.id, satz: m ? satz.selbst(zeit) : satz.von(stand.ich.name, zeit), zeit, jetzt: jetzt(), gross: true })}</div></section>` };
}

// ===== Schreiben =====
function schreiben(an) {
  const e = merk.lies('entwurf') ?? {}, kontakte = [...stand?.kontakte ?? []];
  if (an && an === stand?.ich.benutzer) an = '';
  if (an && !kontakte.some(k => k.benutzer === an)) kontakte.unshift({ name: an, benutzer: an });
  const wahl = an ? '@' + an : ['link', 'name', 'ich'].includes(e.wahl) || kontakte.some(k => '@' + k.benutzer === e.wahl) ? e.wahl : kontakte.length ? '' : 'link';
  const marke = (w, text) => html`<label><input type="radio" name="an" value="${w}" ${w === wahl && html`checked`}><span>${text}</span></label>`;
  return { titel: 'Schreiben', inhalt: html`<form class="schreibtisch" data-form="schreiben" novalidate><h1>Schreiben</h1>
    <div class="links"><fieldset class="marken"><legend>An</legend><div>${kontakte.map(k => marke('@' + k.benutzer, kontakte.some(x => x !== k && x.name === k.name) ? `${k.name} (${k.benutzer})` : k.name))}${marke('link', 'Per Link')}${marke('name', 'Per Name')}${marke('ich', 'Mich selbst')}</div></fieldset>
      <div class="an-name" hidden><input name="benutzer" aria-label="Benutzername" placeholder="Benutzername" autocapitalize="none" autocorrect="off" autocomplete="off" spellcheck="false" maxlength="25" value="${e.benutzer}"></div>
      <p class="hinweis" id="an-hinweis" aria-live="polite"></p>
      <label class="feld"><span>Nachricht</span><textarea name="text" rows="5" maxlength="5000" placeholder="Was möchtest du hinterlassen?">${e.text}</textarea></label></div>
    <div class="rechts"><fieldset class="wann"><legend>Öffnet sich</legend>
      <div class="vorschlaege">${vorschlaege(jetzt()).map(({ text }, i) => html`<button type="button" data-tun="vorschlag" data-nr="${i}">${text}</button>`)}</div>
      <div class="felder"><label class="feld"><span>Tag</span><input type="date" name="tag" min="${alsTag(jetzt())}" value="${e.tag}"></label><label class="feld"><span>Uhrzeit</span><input type="time" name="uhrzeit" value="${e.uhrzeit || '08:00'}"></label></div></fieldset>
      <div class="vorschau" hidden><p></p><div></div></div>
    <div class="abschluss">${absenden('Abschicken')}</div></div></form>`,
  danach() {
    const f = $('form', haupt), hinweis = $('#an-hinweis'), name = $('.an-name', f);
    let suche = 0;
    // Zeigt beim Schreiben schon, was die andere Person bis dahin sieht
    function malen() {
      const { an, tag, uhrzeit, benutzer, text } = f.elements, z = ausFeldern(tag.value, uhrzeit.value), w = an.value, v = $('.vorschau', f);
      const wer = w === 'name' ? f.dataset.name : kontakte.find(k => '@' + k.benutzer === w)?.name;
      v.hidden = !z;
      if (z) {
        v.firstElementChild.textContent = w === 'ich' ? 'Das siehst du bis dann:' : w === 'link' ? 'Das sieht, wer den Link öffnet:' : wer ? `Das sieht ${wer} bis dann:` : 'Das ist bis dann zu sehen:';
        const neu = document.createElement('div'), platz = v.lastElementChild;
        neu.innerHTML = blattFest({ satz: w === 'ich' ? satz.selbst(z) : satz.von(stand.ich.name, z), zeit: z, jetzt: jetzt(), still: true });
        if (!platz.firstElementChild) platz.append(neu.firstElementChild);
        else { platz.firstElementChild.className = neu.firstElementChild.className; $('.blatt', platz).innerHTML = $('.blatt', neu).innerHTML; }   // so geht die Farbe weich über
      }
      merk.setz('entwurf', { wahl: w, benutzer: benutzer.value, text: text.value, tag: tag.value, uhrzeit: uhrzeit.value });
    }
    async function suchen() {
      const wen = alsBenutzer(f.elements.benutzer.value), nr = ++suche;
      delete f.dataset.name; hinweis.textContent = ''; malen();
      if (wen.length < 3) return;
      await new Promise(g => setTimeout(g, 450));
      if (nr !== suche || !f.isConnected) return;
      const p = await ruf('person', { p_token: token, p_benutzer: wen }).catch(() => null);
      if (nr !== suche || f.elements.an.value !== 'name' || !p) return;
      if (p.name) { f.dataset.name = p.name; hinweis.textContent = `Gefunden: ${p.name}`; malen(); }
      else hinweis.textContent = 'Diesen Benutzernamen gibt es nicht. Per Link geht es immer.';
    }
    function gewaehlt() {
      const w = f.elements.an.value;
      name.hidden = w !== 'name'; suche++;
      hinweis.textContent = w === 'link' ? 'Du bekommst gleich einen Link, den du selbst weiterschickst, zum Beispiel per WhatsApp.' : w === 'ich' ? 'Auch du kannst sie erst dann lesen.' : '';
      if (w === 'name') suchen(); else malen();
    }
    f.addEventListener('change', x => { if (x.target.name === 'an') { gewaehlt(); if (x.target.value === 'name') f.elements.benutzer.focus(); } });
    f.addEventListener('input', x => { if (x.target.name === 'benutzer') suchen(); else if (x.target.name !== 'an') malen(); });
    f.addEventListener('malen', malen);
    gewaehlt();
    if (an) ruf('person', { p_token: token, p_benutzer: an }).then(p => { if (!f.isConnected) return; if (p.name) { const k = kontakte.find(k => k.benutzer === an); k.name = p.name; $(`input[value="@${CSS.escape(an)}"] + span`, f).textContent = p.name; malen(); } else hinweis.textContent = `Den Benutzernamen ${an} gibt es nicht.`; }).catch(() => {});
  } };
}

// ===== Konto =====
function konto() {
  const ich = stand?.ich; if (!ich) return { titel: 'Konto', inhalt: html`<p class="wartet">Einen Moment</p>` };
  const klappe = (titel, inhalt) => html`<li><details><summary>${titel}</summary><div>${inhalt}</div></details></li>`;
  return { titel: 'Konto', inhalt: html`<section class="konto"><h1>${ich.name}</h1><p class="benutzer">Benutzername: ${ich.benutzer}</p>
    <p>Über deinen Link kann dir jeder direkt schreiben, auch ohne deinen Benutzernamen zu kennen.</p>
    <div class="knoepfe"><button class="knopf" data-tun="meinLink">Meinen Link teilen</button></div>
    <ul class="reihen">
      ${ich.leitung && html`<li><a href="#/meldungen">Gemeldete Nachrichten<span>${ich.meldungen}</span></a></li>`}
      ${push.geht() && html`<li class="schalter"><span id="s-push">Bescheid sagen, wenn sich etwas öffnet</span><button role="switch" aria-checked="false" aria-labelledby="s-push" data-tun="pushSchalter"><i></i></button></li>`}
      ${!push.istApp() && html`<li><button data-tun="installieren">Als App installieren</button></li>`}
      ${klappe('Name ändern', html`<form data-form="name">${feld('Dein Name', 'name', html`autocomplete="name" maxlength="40" value="${ich.name}"`)}${absenden('Name speichern')}</form>`)}
      ${klappe('Passwort ändern', html`<form data-form="passwort"><input type="text" name="benutzer" autocomplete="username" value="${ich.benutzer}" hidden>${passwort('Bisheriges Passwort', 'alt', 'current-password')}${passwort('Neues Passwort', 'neu', 'new-password', 'Mindestens 8 Zeichen.')}${absenden('Passwort speichern')}</form>`)}
      ${klappe('Neuer Ersatzcode', html`<form data-form="ersatz"><p>Der alte Code gilt dann nicht mehr.</p>${passwort('Passwort', 'code-pw', 'current-password')}${absenden('Neuen Code zeigen')}</form>`)}
      ${stand.blockiert.length > 0 && klappe('Blockierte Personen', html`<ul class="blockiert">${stand.blockiert.map(b => html`<li>${b.name}<button data-tun="freigeben" data-benutzer="${b.benutzer}">Freigeben</button></li>`)}</ul>`)}
      <li><button data-tun="abmelden">Abmelden</button></li>
      ${klappe('Konto löschen', html`<form data-form="kontoLoeschen"><p>Dein Konto und alle Nachrichten von dir und an dich werden gelöscht, auch die noch ungeöffneten. Das lässt sich nicht rückgängig machen.</p>${passwort('Passwort', 'loesch-pw', 'current-password')}<p class="fehler" role="alert" hidden></p><button class="knopf gefahr">Konto endgültig löschen</button></form>`)}
    </ul></section>${fuss}`,
    async danach() { const s = $('[role=switch]', haupt); if (s) s.setAttribute('aria-checked', await push.aktiv()); } };
}
const meldungen = () => ({ titel: 'Gemeldete Nachrichten', inhalt: html`<section class="konto"><h1>Gemeldet</h1><p class="wartet">Einen Moment</p></section>`, async danach() {
  const l = await versuche(() => ruf('meldungen', { p_token: token })), w = $('.wartet', haupt);
  if (!l || !w) return;
  w.outerHTML = l.length ? html`<ul class="gemeldet">${l.map(m => html`<li><p><b>${m.gegen}</b> (${m.gegen_benutzer}), gemeldet von ${m.von ?? 'gelöschtem Konto'} am ${datum(new Date(m.am))}</p><p class="brief">${m.text}</p>
    <div class="knoepfe"><button class="knopf leicht" data-tun="erledigt" data-id="${m.id}">Erledigt</button><button class="knopf gefahr" data-tun="sperren" data-id="${m.id}" data-name="${m.gegen}">Konto sperren</button></div></li>`)}</ul>` : html`<p>Im Moment ist nichts gemeldet.</p>`;
} });

// ===== Anzeigen =====
const OFFEN = { '': willkommen, an: willkommen, registrieren, anmelden, vergessen: passwortVergessen, ersatzcode, l: linkSeite };
const DRIN = { '': fuerDich, 'von-dir': vonDir, n: nachricht, l: linkSeite, schreiben: () => schreiben(), an: schreiben, abgeschickt, konto, meldungen, ersatzcode };
let zuerst = true;
function zeige() {
  const [name, wert] = weg(), liste = token ? DRIN : OFFEN;
  if (!liste[name]) {
    if (!token && DRIN[name]) { kurz.setz('nachher', { ziel: location.hash }); return location.replace('#/anmelden'); }
    return location.replace('#/');
  }
  const s = liste[name](wert);
  document.body.classList.toggle('mitglied', !!token);
  $('#leiste').hidden = !token;
  const r = $('#rechts'); r.textContent = token ? 'Konto' : 'Anmelden'; r.href = token ? '#/konto' : '#/anmelden'; r.hidden = !token && ['anmelden', 'registrieren', 'vergessen'].includes(name);
  const vorn = name === 'n' ? (finde(wert).g ? '#/von-dir' : '#/') : name === 'an' ? '#/schreiben' : name === 'abgeschickt' ? '' : '#/' + name;
  for (const a of document.querySelectorAll('#leiste a, #rechts')) a.getAttribute('href') === vorn ? a.setAttribute('aria-current', 'page') : a.removeAttribute('aria-current');
  haupt.innerHTML = s.inhalt;
  document.title = s.titel ? `${s.titel} – Bis dann` : 'Bis dann';
  s.danach?.();
  $('#frage').open && $('#frage').close();
}
// Beim Antippen wächst die Nachricht aus der Liste heraus, beim Zurückgehen wieder hinein
function wechsel() {
  const vorher = $('.block.gross', haupt)?.dataset.id, [name, id] = weg(), ruhig = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const fertig = () => { scrollTo(0, 0); if (!zuerst) haupt.focus({ preventScroll: true }); zuerst = false; };
  if (!document.startViewTransition || ruhig || document.hidden) { zeige(); return fertig(); }
  const klein = i => i && $(`[data-blatt="${CSS.escape(i)}"]`, haupt), quelle = name === 'n' && klein(id);
  if (quelle) quelle.style.viewTransitionName = 'blatt';
  let ziel;
  const v = document.startViewTransition(() => { zeige(); fertig(); ziel = klein(vorher); if (ziel) ziel.style.viewTransitionName = 'blatt'; });
  v.ready.catch(() => {}); v.finished.catch(() => {}).then(() => { if (ziel) ziel.style.viewTransitionName = ''; });
}

// ===== Knöpfe =====
async function kopieren(text, sagt = 'Kopiert') {
  try { await navigator.clipboard.writeText(text); melde(sagt); }
  catch { await frage('Zum Kopieren markieren', text, []); }
}
async function teilen(text, url) {
  if (navigator.share) try { return await navigator.share({ text, url }); } catch (e) { if (e.name === 'AbortError') return; }
  await kopieren(url, 'Link kopiert');
}
const tun = {
  passwortZeigen(k) { const f = $('#' + k.getAttribute('aria-controls')), an = f.type === 'password'; f.type = an ? 'text' : 'password'; k.textContent = an ? 'Verbergen' : 'Anzeigen'; },
  kopieren: k => kopieren(k.dataset.text, k.dataset.sagt),
  nochmal: () => zeige(),
  weiter() { kurz.setz('ersatz', null); return nachher('#/schreiben'); },
  meinLink: () => teilen('Hinterlass mir eine Nachricht, die ich erst in der Zukunft lesen kann.', `${heim}#/an/${stand.ich.benutzer}`),
  linkTeilen(k) { const { g } = finde(k.dataset.id); return teilen(`Ich habe dir für den ${datum(new Date(g.oeffnet_am))} eine Nachricht hinterlassen. Bis dann!`, `${heim}#/l/${g.link}`); },
  annehmen: k => versuche(async () => { const { id } = await ruf('annehmen', { p_token: token, p_code: k.dataset.code }); kurz.setz('nachher', null); await laden(); location.replace('#/n/' + id); }),
  vorschlag(k) { const f = k.form, v = vorschlaege(jetzt())[k.dataset.nr]; f.elements.tag.value = v.tag; if (v.uhrzeit) f.elements.uhrzeit.value = v.uhrzeit; f.dispatchEvent(new Event('malen')); },
  async erinnern(k) {
    const { m } = finde(k.dataset.id);
    if (k.dataset.art === 'kalender') {
      const a = document.createElement('a'), t = push.kalendereintrag({ id: m.id, titel: m.selbst ? 'Meine Nachricht an mich lesen' : `Nachricht von ${m.von} lesen`, zeit: new Date(m.oeffnet_am), adresse: `${heim}#/n/${m.id}` });
      a.href = URL.createObjectURL(new Blob([t], { type: 'text/calendar' })); a.download = 'bis-dann.ics'; a.click();
      return setTimeout(() => URL.revokeObjectURL(a.href), 60000);
    }
    await versuche(async () => { await push.einschalten(token); k.hidden = true; melde('Gut. Du bekommst Bescheid, sobald sie sich öffnet.'); });
  },
  pushSchalter: k => versuche(async () => { const an = k.getAttribute('aria-checked') === 'true'; await (an ? push.ausschalten(token) : push.einschalten(token)); k.setAttribute('aria-checked', !an); }),
  async installieren() {
    if (push.installierbar()) return push.installieren();
    await frage('Als App installieren', push.istIPhone() ? 'Öffne Bis dann in Safari, tippe auf „Teilen“ und dann auf „Zum Home-Bildschirm“. In der App kannst du danach unter Konto einschalten, dass wir dir Bescheid sagen.'
      : 'Öffne das Menü deines Browsers und wähle „App installieren“ oder „Zum Startbildschirm hinzufügen“.', []);
  },
  ohneApp() { merk.setz('ohne-app', true); $('.tipp', haupt)?.remove(); },
  async loeschen(k) {
    const { m, g } = finde(k.dataset.id), zu = m && !m.geoeffnet_am;
    if (await frage(g ? 'Aus der Liste entfernen?' : 'Nachricht löschen?', g ? `Bei ${g.an} bleibt die Nachricht erhalten.` : zu ? 'Du hast sie noch nicht gelesen. Danach ist sie weg.' : 'Danach ist sie weg.', [[g ? 'Entfernen' : 'Löschen', 'ja', 'gefahr']]))
      await versuche(async () => { await ruf('entfernen', { p_token: token, p_id: k.dataset.id }); await laden(); gehe(g ? '#/von-dir' : '#/'); });
  },
  async zurueckziehen(k) {
    if (await frage('Nachricht zurückziehen?', 'Sie wird gelöscht, auch bei der anderen Person.', [['Zurückziehen', 'ja', 'gefahr']]))
      await versuche(async () => { await ruf('entfernen', { p_token: token, p_id: k.dataset.id }); await laden(); gehe('#/von-dir'); });
  },
  async blockieren(k) {
    const { m } = finde(k.dataset.id);
    const w = await frage(`${m.von} blockieren?`, `${m.von} kann dir dann nichts mehr schicken und erfährt nichts davon.${m.geoeffnet_am ? ' Beim Melden bekommen wir den Text zu sehen und prüfen ihn.' : ' Ungeöffnete Nachrichten verschwinden.'}`,
      [['Blockieren', 'ja', 'gefahr'], ...m.geoeffnet_am ? [['Blockieren und melden', 'melden', 'gefahr']] : []]);
    if (w) await versuche(async () => { await ruf('blockieren', { p_token: token, p_id: m.id, p_melden: w === 'melden' }); await laden(); gehe('#/'); melde(w === 'melden' ? 'Blockiert und gemeldet.' : 'Blockiert.'); });
  },
  freigeben: k => versuche(async () => { await ruf('freigeben', { p_token: token, p_benutzer: k.dataset.benutzer }); await laden(); zeige(); }),
  async abmelden() {
    await ruf('abmelden', { p_token: token, p_adresse: await push.adresse() }).catch(() => {});
    vergessen(); gehe('#/');
  },
  erledigt: k => versuche(async () => { await ruf('meldung_erledigen', { p_token: token, p_id: k.dataset.id }); await laden(); zeige(); }),
  async sperren(k) {
    if (await frage(`${k.dataset.name} sperren?`, 'Das Konto kann sich nicht mehr anmelden, ungeöffnete Nachrichten verschwinden.', [['Sperren', 'ja', 'gefahr']]))
      await versuche(async () => { await ruf('meldung_erledigen', { p_token: token, p_id: k.dataset.id, p_sperren: true }); await laden(); zeige(); });
  },
};

// Nach dem Anmelden dorthin, wo man eigentlich hinwollte
async function nachher(sonst) {
  const n = kurz.lies('nachher'); kurz.setz('nachher', null);
  if (n?.annehmen) {
    const r = await versuche(async () => { const r = await ruf('annehmen', { p_token: token, p_code: n.annehmen }); await laden(); return r; });
    if (r) return gehe('#/n/' + r.id);
  }
  gehe(n?.ziel || sonst);
}
async function hinein(r, sonst) {
  token = r.token; stand = null; merk.setz('token', token); merk.setz('stand', null);
  await laden();
  if (r.ersatzcode) { kurz.setz('ersatz', r.ersatzcode); return gehe('#/ersatzcode'); }
  await nachher(sonst);
}
const formular = {
  registrieren: async f => hinein(await ruf('registrieren', { p_name: f.elements.name.value, p_benutzer: alsBenutzer(f.elements.benutzer.value), p_passwort: f.elements.passwort.value })),
  anmelden: async f => hinein(await ruf('anmelden', { p_benutzer: f.elements.benutzer.value, p_passwort: f.elements.passwort.value }), '#/'),
  vergessen: async f => hinein(await ruf('neues_passwort', { p_benutzer: f.elements.benutzer.value, p_code: f.elements.code.value, p_neu: f.elements.passwort.value })),
  async schreiben(f) {
    const z = ausFeldern(f.elements.tag.value, f.elements.uhrzeit.value), w = f.elements.an.value;
    if (!w || (w === 'name' && !alsBenutzer(f.elements.benutzer.value))) throw new Fehler('Wähl aus, an wen die Nachricht geht.');
    if (!f.elements.text.value.trim()) { f.elements.text.focus(); throw new Fehler('Schreib erst etwas hinein.'); }
    if (!z) throw new Fehler('Wähl aus, an welchem Tag und um wie viel Uhr sie sich öffnet.');
    if (z <= jetzt()) throw new Fehler('Der Zeitpunkt liegt in der Vergangenheit. Wähl einen späteren.');
    const an = w === 'link' ? null : w === 'ich' ? stand.ich.benutzer : w === 'name' ? alsBenutzer(f.elements.benutzer.value) : w.slice(1);
    // Bricht die Verbindung ab, wird derselbe Versuch wiederholt, statt die Nachricht doppelt zu schicken
    const abdruck = JSON.stringify([an, f.elements.text.value, +z]), alt = merk.lies('versuch'), id = alt?.abdruck === abdruck ? alt.id : crypto.randomUUID();
    merk.setz('versuch', { abdruck, id });
    const r = await ruf('schicken', { p_token: token, p_id: id, p_an: an, p_text: f.elements.text.value, p_oeffnet_am: z.toISOString() });
    merk.setz('versuch', null); merk.setz('entwurf', null);
    await laden(); gehe('#/abgeschickt/' + r.id);
  },
  async name(f) { await ruf('name', { p_token: token, p_name: f.elements.name.value }); await laden(); zeige(); melde('Name gespeichert.'); },
  async passwort(f) { await ruf('passwort', { p_token: token, p_alt: f.elements.alt.value, p_neu: f.elements.neu.value }); zeige(); melde('Passwort gespeichert. Andere Geräte sind abgemeldet.'); },
  async ersatz(f) { const r = await ruf('ersatzcode', { p_token: token, p_passwort: f.elements['code-pw'].value }); kurz.setz('ersatz', r.ersatzcode); kurz.setz('nachher', { ziel: '#/konto' }); gehe('#/ersatzcode'); },
  async kontoLoeschen(f) { await ruf('konto_loeschen', { p_token: token, p_passwort: f.elements['loesch-pw'].value }); vergessen(); gehe('#/'); melde('Dein Konto ist gelöscht.'); },
};
document.addEventListener('click', async e => {
  const k = e.target.closest('[data-tun]');
  if (!k || k.hasAttribute('aria-busy')) return;
  k.setAttribute('aria-busy', 'true');
  try { await tun[k.dataset.tun](k); } finally { k.removeAttribute('aria-busy'); }
});
document.addEventListener('submit', async e => {
  e.preventDefault();
  const f = e.target, k = $('button.knopf', f);
  if (k.hasAttribute('aria-busy')) return;
  k.setAttribute('aria-busy', 'true'); $('.fehler', f).hidden = true;
  try { await versuche(() => formular[f.dataset.form](f), f); } finally { k.removeAttribute('aria-busy'); }
});

// ===== Uhr, Aktualisieren, Start =====
setInterval(() => {
  if (document.hidden) return;
  const t = +jetzt(); let reif = false;
  for (const n of haupt.querySelectorAll('[data-bis]')) {
    const bis = +n.dataset.bis, neu = bis <= t ? 'jetzt offen' : ('genau' in n.dataset ? genau : noch)(bis, t);
    if (n.textContent !== neu) { reif ||= bis <= t; n.textContent = neu; }
  }
  if (!reif) return;
  if (weg()[0] === '') zeige(); else dispatchEvent(new Event('reif'));
}, 1000);
const LISTEN = ['', 'von-dir', 'konto'];
async function auffrischen() {
  if (!token || document.hidden) return;
  const anders = await laden().catch(e => { if (e.art === 'abgemeldet') { neuAnmelden(); melde(e.message); } });
  if (anders && LISTEN.includes(weg()[0]) && !$('#frage').open) zeige();
}
setInterval(auffrischen, 60000);
document.addEventListener('visibilitychange', auffrischen);
addEventListener('hashchange', wechsel);
addEventListener('installierbar', () => { if (token && weg()[0] === '') zeige(); });
$('#sprung').addEventListener('click', e => { e.preventDefault(); haupt.focus(); });
$('.marke').addEventListener('click', () => { if (weg()[0] === '') scrollTo({ top: 0, behavior: 'smooth' }); });
navigator.serviceWorker?.register('sw.js').catch(() => {});
navigator.serviceWorker?.addEventListener('message', async e => { if (e.data?.ziel) { await versuche(laden); gehe(e.data.ziel); } });
const leer = !stand;
zeige(); zuerst = false;
if (token) versuche(laden).then(anders => { if (anders && (leer || LISTEN.includes(weg()[0]))) zeige(); });
