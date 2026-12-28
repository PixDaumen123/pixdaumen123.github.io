// Bis dann: Seiten und Abläufe
import { gueltig, sauber, vorschlag } from './adresse.js';
import { Fehler, geheimnis, kurz, merk, ruf } from './api.js';
import { blattFest, blattGross, blattKlein, briefOffen, papier, satz, ziehbar } from './blatt.js';
import { html } from './html.js';
import * as push from './push.js';
import { alsTag, ausFeldern, datum, genau, himmel, noch, uhr, vorschlaege } from './zeit.js';

const $ = (s, wo = document) => wo.querySelector(s);
const haupt = $('#inhalt'), ausweis = $('#ausweis');
const leer = () => ({ ich: null, fuer_dich: [], von_dir: [], blockiert: [] });
let token = merk.lies('token'), stand = { ...leer(), ...merk.lies('stand') }, versatz = 0;
const jetzt = () => new Date(Date.now() + versatz);                         // Uhr des Servers
const heim = location.href.replace(/[?#].*$/, '').replace(/index\.html$/, '');
const gehe = ziel => { if (location.hash === ziel) zeige(); else location.hash = ziel; };
const weg = () => { const [name = '', ...rest] = location.hash.replace(/^#\/?/, '').split('/'); return [name, rest.join('/')]; };

// ===== Daten =====
// Was dieses Gerät ohne E-Mail-Adresse kennt: selbst geschriebene Nachrichten, angesehene Links und was davon gelesen ist
const liste = was => merk.lies(was) ?? [];
const merkCode = (was, code) => merk.setz(was, [code, ...liste(was).filter(c => c !== code)].slice(0, 300));
const vergissCode = code => { for (const was of ['codes', 'gelesen']) merk.setz(was, liste(was).filter(c => c !== code)); };
const geheimVon = id => liste('eigene').find(e => e.id === id)?.geheim ?? null;

// Ist die Bestätigung abgelaufen, geht es ohne sie weiter. Wo sie nötig ist, fragt mitAusweis() neu.
function abgelaufen() { token = null; merk.setz('token', null); }
async function laden() {
  const t0 = Date.now(), e = liste('eigene').map(x => x.geheim), c = liste('codes'), inhalt = d => JSON.stringify({ ...d, jetzt: 0 });
  let neu = leer();
  if (token || e.length || c.length) {
    try { neu = await ruf('liste', { p_token: token, p_geheime: e, p_codes: c }); }
    catch (x) { if (x.art !== 'abgemeldet') throw x; abgelaufen(); return laden(); }
    versatz = Date.parse(neu.jetzt) - (t0 + Date.now()) / 2;
  }
  const anders = inhalt(neu) !== inhalt(stand);
  stand = neu; merk.setz('stand', neu); zaehlen();
  return anders;
}
// Wie viele Nachrichten sind offen und noch ungelesen? Steht in der Leiste, damit man es auch beim Schreiben sieht.
function zaehlen() {
  const n = stand.fuer_dich.filter(m => !istGelesen(m) && new Date(m.oeffnet_am) <= jetzt()).length;
  $('#leiste .zahl').textContent = n || ''; $('#leiste .unsichtbar').hidden = !n;
}
function vergessen() {
  token = null; stand = leer();
  for (const k of ['token', 'stand', 'eigene', 'codes', 'gelesen', 'name', 'entwurf', 'versuch', 'code-an']) merk.setz(k, null);
}

// Führt etwas aus und zeigt Fehler an: im Formular, sonst als kurze Meldung
async function versuche(tun, wo) {
  try { return await tun(); }
  catch (e) {
    if (!(e instanceof Fehler)) { console.error(e); e = new Fehler('Das hat nicht geklappt. Versuch es gleich noch einmal.'); }
    if (e.art === 'abgemeldet') { abgelaufen(); if (['konto', 'meldungen'].includes(weg()[0])) gehe('#/nachrichten'); }
    const f = wo?.isConnected && $('.fehler', wo);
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
const absenden = text => html`<p class="fehler" role="alert" hidden></p><button class="knopf">${text}</button>`;
const mailfeld = (titel, name, mehr) => html`<label class="feld"><span>${titel}</span><input type="email" name="${name}" autocapitalize="none" autocorrect="off" spellcheck="false" maxlength="254" ${mehr}></label><p class="meinst" aria-live="polite"></p>`;
const mini = (zeit, gelesen) => html`<span class="mini ${himmel(zeit)}${gelesen && ' auf'}" aria-hidden="true"></span>`;
const fuss = () => html`<footer class="fuss">${!push.istApp() && html`<button type="button" data-tun="installieren">App installieren</button>`}<a href="datenschutz.html">Datenschutz</a><a href="../">Mehr von Utaz</a></footer>`;
const wartet = html`<p class="wartet">Einen Moment</p>`;
const zettel = (titel, text, knopf) => html`<section class="schmal"><h1>${titel}</h1>${text && html`<p>${text}</p>`}${knopf}</section>`;
const am = z => `am ${datum(z)} um ${uhr(z)}`;
const linkZu = code => `${heim}#/l/${code}`;
// WhatsApp zuerst, denn so verschicken es hier die meisten
const linkKnoepfe = (code, zeit) => {
  const text = `Ich habe dir für den ${datum(zeit)} eine Nachricht hinterlassen. Bis dann!`, url = linkZu(code);
  return html`<div class="knoepfe"><a class="knopf" href="https://wa.me/?text=${encodeURIComponent(`${text} ${url}`)}" target="_blank" rel="noopener">Per WhatsApp schicken</a>
    <button type="button" class="knopf leicht" data-tun="kopieren" data-text="${url}" data-sagt="Link kopiert">Link kopieren</button>
    ${navigator.share && html`<button type="button" class="knopf leicht" data-tun="teilen" data-text="${text}" data-url="${url}">Anders teilen</button>`}</div>`;
};
// Tauscht Satz und Farbe eines Deckblatts, ohne es neu aufzubauen: So geht die Farbe weich über
function umfaerben(block, neu) {
  const d = document.createElement('div'); d.innerHTML = neu;
  block.className = d.firstElementChild.className; $('.blatt', block).innerHTML = $('.blatt', d).innerHTML;
}
// Prüft ein Adressfeld. Sieht die Adresse nach einem Tippfehler aus, fragen wir einmal nach.
function pruefMail(feld, sonst) {
  const m = sauber(feld.value), v = vorschlag(m);
  if (!gueltig(m)) { feld.focus(); throw new Fehler(sonst); }
  if (v && feld.dataset.sicher !== m) { feld.dataset.sicher = m; meinst(feld); throw new Fehler('Schau noch einmal auf die Adresse. Stimmt sie so, dann drück einfach noch einmal auf den Knopf.'); }
  return m;
}
function meinst(feld) {
  const v = vorschlag(feld.value);
  feld.closest('.feld').nextElementSibling.innerHTML = v ? html`Meinst du <button type="button" data-tun="uebernehmen">${v}</button>?` : '';
}

// ===== E-Mail-Adresse bestätigen, statt sich anzumelden =====
let wofuer = {};
const adresseFragen = () => { ausweis.innerHTML = html`<form data-form="adresse" novalidate><h2 id="ausweis-titel">${wofuer.titel}</h2><p>${wofuer.grund}</p>
    ${mailfeld('Deine E-Mail-Adresse', 'email', html`autocomplete="email" autofocus value="${ausweis.dataset.email}"`)}
    ${absenden('Code schicken')}<button type="button" class="knopf leicht" data-tun="ausweisZu">Abbrechen</button>
    <p class="klein">Kein Passwort, keine Werbung. <a href="datenschutz.html">Datenschutz</a></p></form>`; $('input', ausweis).focus(); };
const codeFragen = email => { ausweis.dataset.email = email; ausweis.innerHTML = html`<form data-form="code" novalidate><h2 id="ausweis-titel">Schau in dein Postfach</h2>
    <p>Wir haben einen Code an <b>${email}</b> geschickt. Kommt nichts an, sieh auch im Spam-Ordner nach.</p>
    <label class="feld"><span>Code</span><input name="code" class="ziffern" inputmode="numeric" autocomplete="one-time-code" maxlength="8" autofocus></label>
    ${absenden('Bestätigen')}
    <div class="still"><button type="button" data-tun="neuerCode">Neuen Code schicken</button><button type="button" data-tun="andereAdresse">Andere Adresse</button><button type="button" data-tun="ausweisZu">Abbrechen</button></div></form>`; $('input', ausweis).focus(); };
// Wer zum Postfach wechselt, verliert auf dem Handy leicht die Seite. Deshalb merken wir uns, wohin der Code ging.
const codeUnterwegs = () => { const c = merk.lies('code-an'); return c?.bis > Date.now() ? c.email : null; };
// Liefert true, sobald eine Adresse bestätigt ist, und false beim Abbrechen
function ausweisen(titel, grund) {
  wofuer = { titel, grund };
  const an = codeUnterwegs();
  ausweis.returnValue = ''; ausweis.showModal();
  if (an) codeFragen(an); else adresseFragen();
  return new Promise(fertig => { ausweis.onclose = async () => {
    const ja = ausweis.returnValue === 'ja';
    ausweis.innerHTML = ''; if (ja) await laden().catch(() => {});
    fertig(ja);
  }; });
}
// Führt etwas aus, das eine bestätigte Adresse braucht. Wer abbricht, bekommt undefined.
async function mitAusweis(titel, grund, tun) {
  for (let i = 0; i < 2; i++) {
    if (!token && !await ausweisen(titel, grund)) return;
    try { return await tun(); } catch (e) { if (e.art !== 'abgemeldet' || i) throw e; abgelaufen(); }
  }
}

// ===== Schreiben =====
function schreiben() {
  const e = merk.lies('entwurf') ?? {}, name = merk.lies('name'), n = jetzt(), beispiel = new Date(n.getFullYear() + 4, 2, 24, 18);
  // Bis ein Tag feststeht, zeigt das Deckblatt ein Beispiel
  const lies = (tag, uhrzeit) => { const z = ausFeldern(tag ?? '', uhrzeit || '08:00'); return z > jetzt() ? { zeit: z, satz: satz.von(name || 'Dein Name', z) } : { zeit: beispiel, satz: satz.von(name || 'Lena', beispiel) }; };
  const da = lies(e.tag, e.uhrzeit);
  return { titel: '', inhalt: html`<form class="auftakt" data-form="schreiben" novalidate><div>
      <h1>Schreib in die Zukunft.</h1>
      <p>Deine Nachricht bleibt verschlossen bis zu dem Tag, den du bestimmst.</p>
      ${papier(da.zeit, html`<textarea name="text" aria-label="Deine Nachricht" rows="6" maxlength="5000" placeholder="Wenn du das liest, …">${e.text}</textarea>`)}
      <fieldset class="wann"><legend>Ab wann darf man sie lesen?</legend>
        <div class="vorschlaege">${vorschlaege(n).map(({ text }, i) => html`<button type="button" data-tun="vorschlag" data-nr="${i}">${text}</button>`)}</div>
        <div class="felder"><label class="feld"><span>Tag</span><input type="date" name="tag" min="${alsTag(n)}" value="${e.tag}"></label><label class="feld"><span>Uhrzeit</span><input type="time" name="uhrzeit" value="${e.uhrzeit || '08:00'}"></label></div></fieldset>
      ${absenden('Weiter')}</div>
      <div class="buehne"><p class="davor">Das sieht die andere Person bis dann:</p>${blattGross({ ...da, jetzt: n })}<p class="wink" role="status">Versuch mal, sie jetzt schon zu öffnen.</p></div></form>${fuss()}`,
  danach() {
    const f = $('form', haupt), block = $('.buehne .block', f), blatt = $('.papier', f);
    nurSchauen();
    f.addEventListener('input', () => {
      const { text, tag, uhrzeit } = f.elements, d = lies(tag.value, uhrzeit.value);
      merk.setz('entwurf', { ...merk.lies('entwurf'), text: text.value, tag: tag.value, uhrzeit: uhrzeit.value });
      umfaerben(block, blattGross({ ...d, jetzt: jetzt() }));
      blatt.className = blatt.className.replace(/\S+$/, himmel(d.zeit));
    });
  } };
}
// Noch verschlossen: Das Deckblatt federt zurück und sagt, warum
function nurSchauen(reif = () => false, abreissen) {
  const block = $('.buehne .block', haupt), wink = $('.wink', haupt);
  return ziehbar(block, { reif, abreissen, zuFrueh() { wink.textContent = ''; setTimeout(() => { wink.textContent = 'Noch nicht. Bis dann.'; }, 60); } });
}

const ARTEN = {
  mail: { titel: 'Per E-Mail', text: z => `Wir schicken sie am ${datum(z)}.`, knopf: 'Abschicken' },
  link: { titel: 'Per WhatsApp oder Link', text: () => 'Den Link verschickst du selbst.', knopf: 'Link erstellen' },
  selbst: { titel: 'An mich selbst', text: z => `Du bekommst sie am ${datum(z)}.`, knopf: 'Für mich aufheben' },
};
function schicken() {
  const e = merk.lies('entwurf') ?? {}, zeit = ausFeldern(e.tag ?? '', e.uhrzeit ?? '');
  if (!e.text?.trim() || !(zeit > jetzt())) return { ziel: '#/' };
  const bekannt = [...new Set(stand.von_dir.map(g => g.an).filter(Boolean))].slice(0, 20);
  return { titel: 'Verschicken', inhalt: html`<form class="auftakt versand" data-form="schicken" novalidate><div>
      <h1>Wie kommt sie an?</h1>
      <fieldset class="arten"><legend class="unsichtbar">Versandweg</legend>${Object.entries(ARTEN).map(([w, a]) => html`<label><input type="radio" name="art" value="${w}" ${w === e.art && html`checked`}><span><b>${a.titel}</b><small>${a.text(zeit)}</small></span></label>`)}
      <div class="angaben" hidden>
        <div data-nur="mail">${mailfeld('E-Mail-Adresse der anderen Person', 'an', html`autocomplete="off" list="bekannt" value="${e.an}"`)}<datalist id="bekannt">${bekannt.map(m => html`<option value="${m}">`)}</datalist></div>
        <label class="feld" data-nur="mail link"><span>Dein Name</span><input name="name" autocomplete="name" maxlength="40" value="${merk.lies('name')}"></label>
        <p class="hinweis"></p>
        ${absenden('Abschicken')}</div></fieldset>
      <a class="zurueck" href="#/">Text oder Datum ändern</a></div>
      <div class="buehne"><p class="davor"></p>${blattFest({ satz: satz.von('Dein Name', zeit), zeit, jetzt: jetzt(), gross: true })}</div></form>`,
  danach() {
    const f = $('form', haupt), block = $('.buehne .block', f), angaben = $('.angaben', f);
    function malen() {
      const { art, an, name } = f.elements, w = art.value, ich = stand.ich?.email;
      merk.setz('entwurf', { ...merk.lies('entwurf'), art: w, an: an.value }); merk.setz('name', name.value.trim() || null);
      umfaerben(block, blattFest({ satz: w === 'selbst' ? satz.selbst(zeit) : satz.von(name.value.trim() || 'Dein Name', zeit), zeit, jetzt: jetzt(), gross: true }));
      $('.davor', f).textContent = w === 'selbst' ? 'Das siehst du bis dann:' : 'Das sieht die andere Person bis dann:';
      angaben.hidden = !w; if (!w) return;
      const wahl = $('input[name=art]:checked', f).closest('label');
      if (wahl.nextElementSibling !== angaben) wahl.after(angaben);          // die Felder stehen direkt unter der gewählten Art
      for (const x of angaben.querySelectorAll('[data-nur]')) x.hidden = !x.dataset.nur.split(' ').includes(w);
      $('.hinweis', f).textContent = { mail: ich ? `Die andere Person sieht auch deine Adresse, ${ich}.` : 'Beim ersten Mal bestätigst du danach kurz deine eigene Adresse. Ein Passwort brauchst du nicht.',
        link: 'Dafür brauchst du kein Konto und keine E-Mail-Adresse.', selbst: ich ? `Sie geht an ${ich}. Vorher kannst auch du sie nicht lesen.` : 'Danach fragen wir dich, an welche Adresse. Vorher kannst auch du sie nicht lesen.' }[w];
      $('button.knopf', f).textContent = ARTEN[w].knopf;
    }
    f.addEventListener('input', x => {
      malen();
      if (x.target.name === 'art') { $('.fehler', f).hidden = true; angaben.scrollIntoView({ block: 'nearest', behavior: 'smooth' }); }
    });
    malen();
    // Aus dem Postfach zurück, aber die Seite wurde neu geladen: dort weitermachen, wo der Code gefragt ist
    if (zuerst && !token && codeUnterwegs() && ['mail', 'selbst'].includes(e.art)) setTimeout(() => f.isConnected && f.requestSubmit(), 50);
  } };
}

function fertig() {
  const n = kurz.lies('fertig');
  if (!n) return { ziel: '#/nachrichten' };
  const zeit = new Date(n.zeit), an = html`<b>${n.an}</b>`;
  const [h, text] = { link: ['Jetzt noch den Link verschicken.', html`Wer ihn öffnet, sieht, dass etwas wartet. Lesen geht erst ${am(zeit)}.`],
    selbst: ['Für dich aufgehoben.', html`Wir schicken dir ${am(zeit)} eine E-Mail an ${an}.`],
    mail: ['Abgeschickt.', n.angekuendigt ? html`Wir haben ${an} gerade geschrieben, dass etwas wartet. Öffnen geht erst ${am(zeit)}, dann schreiben wir noch einmal.` : html`Wir schreiben ${an} ${am(zeit)}, dass etwas zum Lesen da ist.`] }[n.art];
  return { titel: 'Fertig', inhalt: html`<section class="auftakt"><div><h1>${h}</h1><p>${text}</p>
      ${n.art === 'link' ? html`${linkKnoepfe(n.code, zeit)}<p class="klein">Den Link findest du auch später unter <a href="#/nachrichten">Nachrichten</a>.</p>` : html`<div class="knoepfe"><a class="knopf" href="#/">Noch eine schreiben</a><a class="knopf leicht" href="#/nachrichten">Meine Nachrichten</a></div>`}</div>
      <div class="buehne">${blattFest({ satz: n.art === 'selbst' ? satz.selbst(zeit) : satz.von(n.name, zeit), zeit, jetzt: jetzt(), gross: true })}</div></section>` };
}

// ===== Eine Nachricht für mich =====
const vonWem = m => m.selbst ? 'Von dir selbst' : 'Von ' + m.von;
const satzVon = m => m.selbst ? satz.selbst(new Date(m.oeffnet_am)) : satz.von(m.von, new Date(m.oeffnet_am));
let aktuell = null;                                                         // die gerade angezeigte, auch wenn die Liste sie noch nicht kennt
const finde = code => stand.fuer_dich.find(m => m.code === code) ?? (aktuell?.code === code ? aktuell : null);
// Einen Link können mehrere bekommen haben. Ob ich gelesen habe, weiß dann nur dieses Gerät.
const istGelesen = m => liste('gelesen').includes(m.code) || (m.direkt && !!m.geoeffnet_am);

function linkSeite(code) {
  code = code.toLowerCase();
  const eigen = stand.von_dir.find(g => g.code === code), m = finde(code);
  if (eigen) return { ziel: '#/n/' + eigen.id };
  if (m) return empfangen(m);
  return { titel: 'Nachricht für dich', inhalt: wartet, async danach() {
    const hier = location.hash, d = await versuche(() => ruf('ansehen', { p_code: code, p_token: token }));
    if (location.hash !== hier) return;
    if (!d) return void (haupt.innerHTML = zettel('Das hat nicht geklappt.', '', html`<button class="knopf" data-tun="nochmal">Noch einmal versuchen</button>`));
    versatz = Date.parse(d.jetzt) - Date.now();
    if (d.stand === 'weg') { vergissCode(code); return void (haupt.innerHTML = zettel('Diese Nachricht gibt es nicht mehr.', 'Sie wurde zurückgezogen, oder der Link ist nicht vollständig.', html`<a class="knopf" href="#/">Selbst eine schreiben</a>`)); }
    merkCode('codes', code); stand.fuer_dich.push(d); merk.setz('stand', stand);
    zeige();
  } };
}
const brief = (m, text) => html`<header><b>${m.selbst ? 'Du an dich' : m.von}</b><span>Geschrieben am ${datum(new Date(m.geschickt_am))}</span></header><p class="brief">${text}</p>`;

function empfangen(m) {
  aktuell = m;
  const zeit = new Date(m.oeffnet_am), offen = () => zeit <= jetzt(), pfad = `#/l/${m.code}`, da = istGelesen(m), wecken = () => m.selbst || m.per_mail || m.bescheid;
  const daneben = () => html`${istGelesen(m) ? html`<div class="knoepfe"><a class="knopf" href="#/">Selbst eine schreiben</a></div>`
      : !offen() && (wecken() ? html`<p>Sobald du sie lesen kannst, schreiben wir dir eine E-Mail.</p>`
        : html`<p>Sollen wir dir schreiben, sobald du sie lesen kannst?</p><div class="knoepfe"><button class="knopf" data-tun="bescheid" data-code="${m.code}">Gib mir Bescheid</button><button class="knopf leicht" data-tun="kalender" data-code="${m.code}">In den Kalender</button></div>`)}
    <div class="still">${istGelesen(m) ? html`<button data-tun="textKopieren">Text kopieren</button>` : html`<a href="#/">Selbst eine schreiben</a>`}
      <button data-tun="loeschen" data-code="${m.code}">${m.direkt || m.selbst ? 'Löschen' : 'Aus meiner Liste entfernen'}</button>
      ${m.direkt && !m.selbst && html`<button data-tun="blockieren" data-code="${m.code}">Blockieren</button>`}${istGelesen(m) && !m.selbst && html`<button data-tun="melden" data-code="${m.code}">Melden</button>`}</div>`;
  const holen = () => ruf('oeffnen', { p_code: m.code, p_token: token });
  return { titel: vonWem(m), inhalt: html`<article class="einzeln"><h1 class="unsichtbar">${vonWem(m)}</h1>
      <div class="buehne">${da ? briefOffen({ id: m.code, zeit }, html`${brief(m, 'Einen Moment')}`) : blattGross({ id: m.code, satz: satzVon(m), zeit, jetzt: jetzt(), genau: true })}
      ${!da && html`<p class="wink" role="status">${offen() && 'Es ist so weit. Reiß sie auf.'}</p>`}</div>
      <div class="daneben">${daneben()}</div></article>${!token && fuss()}`,
  async danach() {
    const block = $('.block.gross', haupt), bogen = $('.bogen', block);
    if (da) {
      const r = await versuche(holen);
      if (r && location.hash === pfad) $('.brief', bogen).textContent = r.text ?? '';
      else if (location.hash === pfad) $('.brief', bogen).textContent = 'Der Text lässt sich gerade nicht laden.';
      return;
    }
    // Weiß der Server schon, dass eine E-Mail kommt? Aus der Liste geöffnet fehlt das noch.
    if (!offen() && m.per_mail === undefined) ruf('ansehen', { p_code: m.code, p_token: token }).then(d => { if (d.stand !== 'da') return; Object.assign(m, { per_mail: d.per_mail, bescheid: d.bescheid }); if (location.hash === pfad && !istGelesen(m)) $('.daneben', haupt).innerHTML = daneben(); }).catch(() => {});
    const griff = nurSchauen(offen, async () => {
      const r = await versuche(async () => {
        let r = await holen();
        if (r.zu) {                                                         // die Uhr dieses Geräts geht vor
          versatz = Date.parse(r.jetzt) - Date.now();
          const rest = Date.parse(r.oeffnet_am) - Date.parse(r.jetzt);
          if (rest > 5000) throw new Fehler('Noch nicht. Die Uhr deines Geräts geht vor.');
          await new Promise(g => setTimeout(g, rest + 400)); r = await holen();
        }
        return r;
      });
      if (typeof r?.text !== 'string') return false;
      Object.assign(m, { geoeffnet_am: r.geoeffnet_am, anfang: r.text.slice(0, 90) }); merkCode('gelesen', m.code); merkCode('codes', m.code); merk.setz('stand', stand);
      bogen.innerHTML = brief(m, r.text); bogen.tabIndex = -1;
      $('.wink', haupt)?.remove(); $('.daneben', haupt).innerHTML = daneben();
      return true;
    });
    addEventListener('reif', () => {
      if (location.hash !== pfad || !block.isConnected || istGelesen(m)) return;
      block.classList.add('reif'); $('.wink', haupt).textContent = 'Es ist so weit. Reiß sie auf.';
      $('.daneben', haupt).innerHTML = daneben(); griff.zupfen();
    }, { once: true });
    if (offen()) setTimeout(griff.zupfen, 700);
  } };
}

// ===== Eine Nachricht von mir =====
function lage(g) {
  const z = new Date(g.oeffnet_am), kurzAm = d => `${d.toLocaleDateString('de-DE')} um ${uhr(d)}`;
  if (g.geoeffnet_am) return `Gelesen am ${kurzAm(new Date(g.geoeffnet_am))}`;
  if (g.unzustellbar) return 'Kam per E-Mail nicht an. Schick den Link selbst.';
  return z > jetzt() ? `Öffnet sich am ${kurzAm(z)}` : `Offen seit ${z.toLocaleDateString('de-DE')}, noch nicht gelesen`;
}
const empfaenger = g => g.an ? 'An ' + g.an : 'Per Link';
function geschickt(id) {
  const g = stand.von_dir.find(x => x.id === id);
  if (!g) return { titel: 'Nachricht', inhalt: wartet, async danach() {
    const hier = location.hash, ok = await versuche(laden);
    if (ok === undefined || location.hash !== hier) return;
    if (stand.von_dir.some(x => x.id === id)) return zeige();
    haupt.innerHTML = zettel('Diese Nachricht gibt es nicht mehr.', 'Sie wurde gelöscht oder zurückgezogen.', html`<a class="knopf" href="#/nachrichten">Zu deinen Nachrichten</a>`);
  } };
  const zeit = new Date(g.oeffnet_am), teilen = !g.geoeffnet_am && (!g.an || g.unzustellbar);
  return { titel: empfaenger(g), inhalt: html`<article class="einzeln"><h1 class="unsichtbar">${empfaenger(g)}</h1>
      <div class="buehne">${blattFest({ id: g.id, satz: satz.fuer(g.an, zeit), zeit, jetzt: jetzt(), gross: true, gelesen: !!g.geoeffnet_am })}</div>
      <div class="daneben"><p>${lage(g).replace(/([^.])$/, '$1.')}</p>
        ${teilen && linkKnoepfe(g.code, zeit)}
        <div class="eigener"><h2>Dein Text</h2><p class="brief wartet">${g.anfang}</p></div>
        <div class="still"><button data-tun="zurueckziehen" data-id="${g.id}">${g.geoeffnet_am ? 'Aus der Liste entfernen' : 'Zurückziehen'}</button></div></div></article>`,
  async danach() {
    const r = await versuche(() => ruf('eigene', { p_id: g.id, p_token: token, p_geheim: geheimVon(g.id) })), b = $('.eigener .brief', haupt);
    if (r?.text && b) { b.textContent = r.text; b.classList.remove('wartet'); }
  } };
}

// ===== Alle Nachrichten =====
function nachrichten() {
  const alle = stand.fuer_dich, von = stand.von_dir, zu = alle.filter(m => !istGelesen(m)).sort((a, b) => a.oeffnet_am < b.oeffnet_am ? -1 : 1), auf = alle.filter(istGelesen), nichts = !alle.length && !von.length, ich = stand.ich?.email;
  return { titel: 'Nachrichten', inhalt: html`<h1>Nachrichten</h1>
    ${nichts && html`<div class="leer"><p>${ich ? 'Hier ist noch nichts. Sobald dir jemand etwas hinterlässt, steht es hier.' : 'Hier ist noch nichts. Was du auf diesem Gerät schreibst oder öffnest, findest du hier wieder.'}</p><a class="knopf" href="#/">Nachricht schreiben</a></div>`}
    ${zu.length > 0 && html`<h2>Für dich</h2><div class="wand">${zu.map(m => blattKlein({ id: m.code, satz: satzVon(m), zeit: new Date(m.oeffnet_am), jetzt: jetzt() }))}</div>`}
    ${von.length > 0 && html`<h2>Von dir</h2><ul class="liste">${von.map(g => html`<li><a href="#/n/${g.id}">${mini(new Date(g.oeffnet_am), g.geoeffnet_am)}<span><b>${empfaenger(g)}</b><span class="anfang">${g.anfang}</span><span class="lage">${lage(g)}</span></span></a></li>`)}</ul>`}
    ${auf.length > 0 && html`<h2>Gelesen</h2><ul class="liste">${auf.map(m => html`<li><a href="#/l/${m.code}" data-blatt="${m.code}">${mini(new Date(m.oeffnet_am), true)}<span><b>${m.selbst ? 'Du an dich' : m.von}</b><span class="anfang">${m.anfang}</span><span class="lage">Geschrieben am ${datum(new Date(m.geschickt_am))}</span></span></a></li>`)}</ul>`}
    ${ich ? html`<p class="unten-an klein">Du bist mit ${ich} dabei. <a href="#/konto">Einstellungen</a></p>`
      : html`<div class="unten-an tipp"><p>${nichts ? 'Du hast woanders schon etwas geschrieben oder bekommen? Mit deiner E-Mail-Adresse siehst du es auch hier.' : 'Diese Liste kennt nur dieses Gerät. Mit deiner E-Mail-Adresse geht nichts verloren, und du siehst sie überall.'}</p><button data-tun="anmelden">E-Mail-Adresse angeben</button></div>`}
    ${fuss()}` };
}

function konto() {
  if (!token || !stand.ich) return { ziel: '#/nachrichten' };
  const ich = stand.ich;
  return { titel: 'Einstellungen', inhalt: html`<section class="konto"><h1>Einstellungen</h1><p class="benutzer">${ich.email}</p>
    <ul class="reihen">
      ${ich.leitung && html`<li><a href="#/meldungen">Gemeldete Nachrichten<span>${ich.meldungen}</span></a></li>`}
      ${push.geht() && html`<li class="schalter"><span id="s-push">Auch auf diesem Gerät Bescheid geben</span><button role="switch" aria-checked="false" aria-labelledby="s-push" data-tun="pushSchalter"><i></i></button></li>`}
      ${stand.blockiert.length > 0 && html`<li><details><summary>Blockierte Personen</summary><div><ul class="blockiert">${stand.blockiert.map(b => html`<li>${b.email}<button data-tun="freigeben" data-id="${b.id}">Freigeben</button></li>`)}</ul></div></details></li>`}
      <li><button data-tun="abmelden">Auf diesem Gerät abmelden</button></li>
      <li><button data-tun="allesLoeschen">Alles löschen</button></li>
    </ul></section>${fuss()}`,
    async danach() { const s = $('[role=switch]', haupt); if (s) s.setAttribute('aria-checked', await push.aktiv()); } };
}
const meldungen = () => !token ? { ziel: '#/nachrichten' } : { titel: 'Gemeldete Nachrichten', inhalt: html`<section class="konto"><h1>Gemeldet</h1>${wartet}</section>`, async danach() {
  const l = await versuche(() => ruf('meldungen', { p_token: token })), w = $('.wartet', haupt);
  if (!l || !w) return;
  w.outerHTML = l.length ? html`<ul class="gemeldet">${l.map(m => html`<li><p><b>${m.name}</b> (${m.email ?? 'ohne Adresse, per Link'}), gemeldet am ${datum(new Date(m.am))}</p><p class="brief">${m.text}</p>
    <div class="knoepfe"><button class="knopf leicht" data-tun="erledigt" data-id="${m.id}" data-was="erledigt">In Ordnung</button>${m.da && html`<button class="knopf gefahr" data-tun="erledigt" data-id="${m.id}" data-was="loeschen">Nachricht löschen</button>`}${m.email && html`<button class="knopf gefahr" data-tun="erledigt" data-id="${m.id}" data-was="sperren">Adresse sperren</button>`}</div></li>`)}</ul>` : html`<p>Im Moment ist nichts gemeldet.</p>`;
} };

// Hinter „Keine E-Mails mehr“ in den E-Mails
function stopp(wert) {
  const [schluessel, code] = wert.split('/'), knopf = (text, was, art = '') => html`<button class="knopf ${art}" data-tun="stopp" data-was="${was}" data-stopp="${schluessel}" data-code="${code}">${text}</button>`;
  return { titel: 'Keine E-Mails mehr', inhalt: wartet, async danach() {
    const hier = location.hash, d = await ruf('stopp_lesen', { p_stopp: schluessel, p_code: code || null }).catch(e => e);
    if (location.hash !== hier) return;
    haupt.innerHTML = d instanceof Error ? zettel(d.art === 'netz' ? 'Keine Verbindung.' : 'Dieser Link gilt nicht mehr.', d.art === 'netz' ? 'Schau, ob du Internet hast, und lade die Seite neu.' : 'Nimm den Link aus der neuesten E-Mail.')
      : d.aus ? zettel('Abbestellt.', 'An deine Adresse schicken wir nichts mehr.', knopf('Rückgängig machen', 'wieder', 'leicht'))
      : zettel(html`Keine <span class="fest">E-Mails</span> mehr?`, `An ${d.email} schicken wir dann nichts mehr, auch nicht, wenn dir jemand eine Nachricht hinterlässt.`, html`<div class="knoepfe">${knopf('Alles abbestellen', 'alles')}${d.von && knopf(`Nur nichts mehr von ${d.von}`, 'person', 'leicht')}</div>`);
  } };
}

// ===== Anzeigen =====
const SEITEN = { '': schreiben, schicken, fertig, l: linkSeite, n: geschickt, nachrichten, konto, meldungen, stopp };
let zuerst = true;
function zeige() {
  const [name, wert] = weg(), s = Object.hasOwn(SEITEN, name) ? SEITEN[name](wert) : { ziel: '#/' };
  if (s.ziel) return location.replace(s.ziel);
  const vorn = ['', 'schicken'].includes(name) ? '#/' : '#/nachrichten';
  for (const a of document.querySelectorAll('#leiste a')) a.getAttribute('href') === vorn ? a.setAttribute('aria-current', 'page') : a.removeAttribute('aria-current');
  zaehlen();
  haupt.innerHTML = s.inhalt;
  document.title = s.titel ? `${s.titel} – Bis dann` : 'Bis dann';
  s.danach?.();
  $('#frage').open && $('#frage').close();
}
// Beim Weitergehen schließt sich der Brief, beim Antippen wächst die Nachricht aus der Liste heraus, beim Zurückgehen wieder hinein
function wechsel() {
  const vorher = $('.block.gross', haupt)?.dataset.id, [name, code] = weg(), ruhig = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const fertig = () => { scrollTo(0, 0); if (!zuerst) haupt.focus({ preventScroll: true }); zuerst = false; };
  if (!document.startViewTransition || ruhig || document.hidden) { zeige(); return fertig(); }
  const klein = i => i && $(`[data-blatt="${CSS.escape(i)}"]`, haupt), quelle = name === 'l' && klein(code);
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
const tun = {
  kopieren: k => kopieren(k.dataset.text, k.dataset.sagt),
  textKopieren: () => kopieren($('.bogen .brief', haupt).textContent, 'Text kopiert'),
  async teilen(k) { try { await navigator.share({ text: k.dataset.text, url: k.dataset.url }); } catch (e) { if (e.name !== 'AbortError') await kopieren(k.dataset.url, 'Link kopiert'); } },
  nochmal: () => zeige(),
  uebernehmen(k) { const f = $('input', k.closest('.meinst').previousElementSibling); f.value = k.textContent; meinst(f); f.dispatchEvent(new Event('input', { bubbles: true })); f.focus(); },
  vorschlag(k) { const f = k.form, v = vorschlaege(jetzt())[k.dataset.nr]; f.elements.tag.value = v.tag; if (v.uhrzeit) f.elements.uhrzeit.value = v.uhrzeit; f.dispatchEvent(new Event('input')); },
  // E-Mail-Adresse bestätigen
  ausweisZu: () => { merk.setz('code-an', null); ausweis.close(''); },
  andereAdresse: () => { merk.setz('code-an', null); adresseFragen(); },
  neuerCode: k => versuche(async () => { await ruf('code', { p_email: ausweis.dataset.email }); codeFragen(ausweis.dataset.email); $('.fehler', ausweis).outerHTML = html`<p class="gut" role="status">Ein neuer Code ist unterwegs. Der alte gilt nicht mehr.</p><p class="fehler" role="alert" hidden></p>`; }, k.form),
  anmelden: () => versuche(async () => { if (await ausweisen('Deine Nachrichten', 'Wir zeigen dir alles, was an diese Adresse ging und was von ihr kam.')) zeige(); }),
  // Empfangene Nachrichten
  bescheid: k => versuche(async () => {
    const r = await mitAusweis('Wohin sollen wir schreiben?', 'Sobald du die Nachricht lesen kannst, bekommst du eine E-Mail.', () => ruf('erinnern', { p_token: token, p_code: k.dataset.code }));
    if (!r) return;
    await laden(); Object.assign(finde(k.dataset.code), { bescheid: true, per_mail: false });
    zeige(); melde(`Gut. Wir schreiben dir an ${r.email}.`);
  }),
  kalender(k) {
    const m = finde(k.dataset.code), a = document.createElement('a');
    a.href = URL.createObjectURL(new Blob([push.kalendereintrag({ id: m.code, titel: m.selbst ? 'Meine Nachricht an mich lesen' : `Nachricht von ${m.von} lesen`, zeit: new Date(m.oeffnet_am), adresse: linkZu(m.code) })], { type: 'text/calendar' }));
    a.download = 'bis-dann.ics'; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 60000);
  },
  async loeschen(k) {
    const code = k.dataset.code, m = finde(code), ganz = m.direkt || m.selbst;
    if (!await frage(ganz ? 'Nachricht löschen?' : 'Aus deiner Liste entfernen?', ganz ? (istGelesen(m) ? 'Danach ist sie weg.' : 'Du hast sie noch nicht gelesen. Danach ist sie weg.') : 'Über den Link kommst du jederzeit wieder zu ihr.', [[ganz ? 'Löschen' : 'Entfernen', 'ja', 'gefahr']])) return;
    await versuche(async () => { if (token) await ruf('weglegen', { p_token: token, p_code: code }); vergissCode(code); aktuell = null; await laden(); gehe('#/nachrichten'); });
  },
  async blockieren(k) {
    const m = finde(k.dataset.code);
    if (await frage(`${m.von} blockieren?`, `${m.von} kann dir dann nichts mehr schicken und erfährt nichts davon. Ungeöffnete Nachrichten verschwinden.`, [['Blockieren', 'ja', 'gefahr']]))
      await versuche(async () => { await ruf('blockieren', { p_token: token, p_code: m.code }); vergissCode(m.code); aktuell = null; await laden(); gehe('#/nachrichten'); melde('Blockiert.'); });
  },
  async melden(k) {
    if (await frage('Nachricht melden?', 'Wir bekommen den Text zu sehen, prüfen ihn und löschen ihn, wenn er gegen Regeln oder Gesetze verstößt.', [['Melden', 'ja', 'gefahr']]))
      await versuche(async () => { await ruf('melden', { p_code: k.dataset.code, p_token: token }); melde('Danke. Wir sehen uns das an.'); });
  },
  // Eigene Nachrichten
  async zurueckziehen(k) {
    const g = stand.von_dir.find(x => x.id === k.dataset.id), weg = g.geoeffnet_am;
    if (await frage(weg ? 'Aus der Liste entfernen?' : 'Nachricht zurückziehen?', weg ? 'Wer sie bekommen hat, kann sie weiter lesen.' : 'Sie wird gelöscht. Der Link führt dann ins Leere.', [[weg ? 'Entfernen' : 'Zurückziehen', 'ja', 'gefahr']]))
      await versuche(async () => { await ruf('zurueckziehen', { p_id: g.id, p_token: token, p_geheim: geheimVon(g.id) }); merk.setz('eigene', liste('eigene').filter(e => e.id !== g.id)); await laden(); gehe('#/nachrichten'); });
  },
  // Einstellungen
  pushSchalter: k => versuche(async () => { const an = k.getAttribute('aria-checked') === 'true'; await (an ? push.ausschalten(token) : push.einschalten(token)); k.setAttribute('aria-checked', !an); }),
  async installieren() {
    if (push.installierbar()) return push.installieren();
    await frage('Als App installieren', push.istIPhone() ? 'Öffne Bis dann in Safari, tippe auf „Teilen“ und dann auf „Zum Home-Bildschirm“.' : 'Öffne das Menü deines Browsers und wähle „App installieren“ oder „Zum Startbildschirm hinzufügen“.', []);
  },
  freigeben: k => versuche(async () => { await ruf('freigeben', { p_token: token, p_id: k.dataset.id }); await laden(); zeige(); }),
  async abmelden() {
    if (!await frage('Auf diesem Gerät abmelden?', 'Die Liste verschwindet hier. Mit deiner E-Mail-Adresse holst du sie jederzeit zurück.', [['Abmelden', 'ja']])) return;
    await ruf('abmelden', { p_token: token, p_endpunkt: await push.endpunkt() }).catch(() => {});
    vergessen(); gehe('#/');
  },
  async allesLoeschen() {
    if (await frage('Alles löschen?', `Alle Nachrichten von ${stand.ich.email} und an diese Adresse werden gelöscht, auch die noch ungeöffneten bei anderen. Das lässt sich nicht rückgängig machen.`, [['Endgültig löschen', 'ja', 'gefahr']]))
      await versuche(async () => { await ruf('alles_loeschen', { p_token: token }); vergessen(); gehe('#/'); melde('Alles gelöscht.'); });
  },
  async erledigt(k) {
    const text = { loeschen: ['Nachricht löschen?', 'Sie ist dann für alle weg.', 'Löschen'], sperren: ['Adresse sperren?', 'Die Nachricht und alles Ungeöffnete von dieser Adresse wird gelöscht. Sie kann nichts mehr per E-Mail verschicken.', 'Sperren'] }[k.dataset.was];
    if (!text || await frage(text[0], text[1], [[text[2], 'ja', 'gefahr']])) await versuche(async () => { await ruf('meldung_erledigen', { p_token: token, p_id: k.dataset.id, p_was: k.dataset.was }); await laden(); zeige(); });
  },
  stopp: k => versuche(async () => {
    await ruf('stopp', { p_stopp: k.dataset.stopp, p_was: k.dataset.was, p_code: k.dataset.code || null });
    if (k.dataset.was === 'person') haupt.innerHTML = zettel('Erledigt.', 'Von dieser Person kommt nichts mehr. Sie erfährt nichts davon.'); else zeige();
  }),
};

const formular = {
  schreiben(f) {
    const { text, tag, uhrzeit } = f.elements, z = ausFeldern(tag.value, uhrzeit.value);
    if (!text.value.trim()) { text.focus(); throw new Fehler('Schreib erst etwas hinein.'); }
    if (!z) throw new Fehler('Wähl aus, ab welchem Tag und um wie viel Uhr man sie lesen darf.');
    if (z <= jetzt()) throw new Fehler('Der Zeitpunkt liegt in der Vergangenheit. Wähl einen späteren.');
    gehe('#/schicken');
  },
  async schicken(f) {
    const e = merk.lies('entwurf'), z = ausFeldern(e.tag, e.uhrzeit), art = f.elements.art.value, name = f.elements.name.value.trim();
    if (!art) throw new Fehler('Wähl aus, wie sie ankommen soll.');
    if (z <= jetzt()) throw new Fehler('Der Zeitpunkt ist schon vorbei. Wähl einen späteren.');
    const an = art === 'mail' ? pruefMail(f.elements.an, 'Gib die E-Mail-Adresse der anderen Person ein.') : null;
    if (art !== 'selbst' && !name) { f.elements.name.focus(); throw new Fehler('Schreib dazu, von wem die Nachricht ist.'); }
    // Bricht die Verbindung ab, wird derselbe Versuch wiederholt, statt die Nachricht doppelt zu schicken
    const abdruck = JSON.stringify([art, an, name, e.text, +z]), alt = merk.lies('versuch'), v = alt?.abdruck === abdruck ? alt : { abdruck, id: crypto.randomUUID(), geheim: geheimnis() };
    merk.setz('versuch', v);
    const los = () => ruf('schreiben', { p_id: v.id, p_geheim: v.geheim, p_art: art, p_name: name, p_text: e.text, p_oeffnet_am: z.toISOString(), p_zone: Intl.DateTimeFormat().resolvedOptions().timeZone, p_an: an, p_token: token });
    const r = art === 'mail' ? await mitAusweis('Noch kurz bestätigen', 'Damit die andere Person weiß, dass die Nachricht wirklich von dir ist. Auf diesem Gerät machst du das nur einmal.', los)
      : art === 'selbst' ? await mitAusweis('Wohin sollen wir sie schicken?', `Am ${datum(z)} bekommst du sie an diese Adresse.`, los)
      : await los().catch(x => { if (x.art !== 'abgemeldet') throw x; abgelaufen(); return los(); });
    if (!r) return;
    merk.setz('eigene', [{ id: v.id, geheim: v.geheim }, ...liste('eigene').filter(x => x.id !== v.id)].slice(0, 300));
    merk.setz('versuch', null); merk.setz('entwurf', null);
    kurz.setz('fertig', { art, code: r.code, angekuendigt: r.angekuendigt, an: art === 'selbst' ? stand.ich?.email : an, name, zeit: +z });
    await laden().catch(() => {}); gehe('#/fertig');
  },
  async adresse(f) {
    const email = pruefMail(f.elements.email, 'Diese E-Mail-Adresse stimmt so nicht. Schau noch einmal drüber.');
    await ruf('code', { p_email: email }); merk.setz('code-an', { email, bis: Date.now() + 14 * 60000 }); codeFragen(email);
  },
  async code(f) {
    const feld = f.elements.code, code = feld.value.replace(/\D/g, '');
    if (code.length !== 6) { feld.focus(); throw new Fehler('Der Code hat sechs Ziffern.'); }
    const r = await ruf('bestaetigen', { p_email: ausweis.dataset.email, p_code: code, p_geheime: liste('eigene').map(e => e.geheim) }).catch(e => { feld.select(); throw e; });
    token = r.token; merk.setz('token', token); merk.setz('code-an', null); ausweis.close('ja');
  },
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
let meinstUhr;
document.addEventListener('input', e => {
  if (e.target.name === 'code' && e.target.value.replace(/\D/g, '').length === 6) e.target.form.requestSubmit();
  // Kurz nach dem Tippen, nicht erst beim Verlassen des Felds: Sonst rutscht der Knopf weg, während ihn jemand antippt
  if (e.target.type === 'email') { clearTimeout(meinstUhr); meinstUhr = setTimeout(() => e.target.isConnected && meinst(e.target), 450); }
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
  zaehlen();
  if (weg()[0] === 'nachrichten') zeige(); else dispatchEvent(new Event('reif'));
}, 1000);
const LISTEN = ['nachrichten', 'konto'];
async function auffrischen() {
  if (document.hidden || !LISTEN.includes(weg()[0])) return;
  const anders = await laden().catch(() => false);
  if (anders && LISTEN.includes(weg()[0]) && !$('dialog[open]')) zeige();
}
setInterval(auffrischen, 60000);
document.addEventListener('visibilitychange', auffrischen);
addEventListener('hashchange', wechsel);
$('#sprung').addEventListener('click', e => { e.preventDefault(); haupt.focus(); });
navigator.serviceWorker?.register('sw.js').catch(() => {});
navigator.serviceWorker?.addEventListener('message', async e => { if (e.data?.ziel) { await versuche(laden); gehe(e.data.ziel); } });
zeige(); zuerst = false;
versuche(laden).then(anders => { if (anders && LISTEN.includes(weg()[0])) zeige(); });
