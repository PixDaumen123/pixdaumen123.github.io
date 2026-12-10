// Meldo – Lehrkraft-Bereich (Klassen → Fächer → Stunden → Protokoll)
let token = localStorage.getItem('dm_l_token') || '';
let ichName = localStorage.getItem('dm_l_name') || '';
let anonym = localStorage.getItem('dm_anonym') === '1';
const VIEWS = ['v-login', 'v-kurse', 'v-kurs', 'v-stunde', 'v-auswertung', 'v-verlauf'];

function zeige(id) { VIEWS.forEach(v => $('#' + v).classList.toggle('versteckt', v !== id)); window.scrollTo(0, 0); }
function setPfad(html) { $('#pfad').innerHTML = html || ''; }
function pfadFach(k, rest) {
  return `<a href="#/">Klassen</a> › <a href="#/klasse/${k.klasse_id}">${esc(k.klasse || '')}</a> › <a href="#/fach/${k.id}">${esc(k.name)}</a>${rest ? ' › ' + rest : ''}`;
}
function abmeldenLokal() { token = ''; localStorage.removeItem('dm_l_token'); localStorage.removeItem('dm_l_name'); ichName = ''; kopf(); }
function kopf() {
  if (ichName) localStorage.setItem('dm_l_name', ichName);
  const b = $('#ich-btn'); b.classList.toggle('versteckt', !token || !ichName);
  b.textContent = '👤 ' + ichName;
}
$('#ich-btn').onclick = async () => {
  const w = await menue(ichName, [{ k: 'ab', text: '↩︎ Abmelden', gefahr: true }]);
  if (w === 'ab') {
    try { await rpc('dm_l_abmelden', { p_token: token }); } catch (e) {}
    abmeldenLokal(); location.hash = '#/'; route();
  }
};
function nm(name) { return `<span class="nm">${esc(name)}</span>`; }
function pz(x) { return x == null ? '–' : Math.round(x * 100) + ' %'; }
function zeitSeit(ts) {
  const s = Math.max(0, Math.round((Date.now() - new Date(ts).getTime()) / 1000));
  return s < 60 ? s + ' s' : Math.floor(s / 60) + ':' + String(s % 60).padStart(2, '0') + ' min';
}
function toastRueck(text, fn) {
  $$('.toast').forEach(t => t.remove());
  const t = document.createElement('div'); t.className = 'toast';
  t.innerHTML = `${esc(text)} <button class="klein" style="margin-left:10px;min-height:30px;background:#fff;color:var(--ink)">Rückgängig</button>`;
  t.querySelector('button').onclick = () => { t.remove(); fn(); };
  document.body.appendChild(t); setTimeout(() => t.remove(), 5000);
}
// Rückmeldung eines Beitrags: 0 keine · 1 ✓ gesehen · 2 ⭐ · 3 ⭐⭐
function rueckWert(b) { const p = Number(b.p || 0); return p === 2 ? 3 : p === 1 ? 2 : b.g ? 1 : 0; }

// ================= Anmeldung =================
let regModus = false;
function setModus(reg) {
  regModus = reg;
  $('#t-an').classList.toggle('aktiv', !reg); $('#t-neu').classList.toggle('aktiv', reg);
  $('#reg-name').classList.toggle('versteckt', !reg); $('#reg-hinweis').classList.toggle('versteckt', !reg);
  $('#l-los').textContent = reg ? 'Konto erstellen' : 'Anmelden';
  $('#l-pw').autocomplete = reg ? 'new-password' : 'current-password';
}
$('#t-an').onclick = () => setModus(false);
$('#t-neu').onclick = () => setModus(true);
async function login() {
  $('#l-fehler').textContent = ''; $('#l-los').disabled = true;
  try {
    const r = regModus
      ? await rpc('dm_l_registrieren', { p_benutzer: $('#l-benutzer').value, p_passwort: $('#l-pw').value, p_name: $('#l-name').value })
      : await rpc('dm_l_anmelden', { p_benutzer: $('#l-benutzer').value, p_passwort: $('#l-pw').value });
    token = r.token; localStorage.setItem('dm_l_token', token); $('#l-pw').value = '';
    route();
  } catch (e) { $('#l-fehler').textContent = e.message; }
  finally { $('#l-los').disabled = false; }
}
$('#l-los').onclick = login;
$('#l-pw').onkeydown = e => { if (e.key === 'Enter') login(); };

// ================= Routing =================
async function route() {
  LIVE.stop();
  if (!token) { setPfad(''); kopf(); zeige('v-login'); return; }
  const [art, id] = location.hash.replace(/^#\/?/, '').split('/');
  try {
    if (art === 'klasse' && id) await ansichtKlasse(id);
    else if (art === 'fach' && id) await ansichtFach(id);
    else if (art === 'kurs' && id) await ansichtEinstellungen(id);
    else if (art === 'stunde' && id) await ansichtStunde(id);
    else if (art === 'protokoll' && id) await ansichtProtokoll(id);
    else if (art === 'auswertung' && id) await ansichtAuswertung(id);
    else if (art === 'verlauf' && id) await ansichtVerlauf(id);
    else await ansichtKlassen();
  } catch (e) {
    if (e.abgemeldet) { abmeldenLokal(); route(); return; }
    toast(e.message, true);
    if (art) { location.hash = '#/'; }
  }
}
window.addEventListener('hashchange', route);

// ================= Beamer / Beitritt =================
function beamer(name, code) {
  const url = DM_SEITE + '?kurs=' + code;
  const el = document.createElement('div');
  el.className = 'beamer';
  el.innerHTML = `<button class="zu hell" aria-label="Schließen">✕ Schließen</button>
    <div class="b-inhalt">
      <div class="b-qr">${qrSvg(url)}</div>
      <div>
        <div class="b-titel">✋ Meldo · Klasse ${esc(name)}</div>
        <div class="b-label">Klassencode</div>
        <div class="b-code">${esc(code)}</div>
        <div class="b-label">Seite</div>
        <div class="b-url">pixdaumen123.github.io/meldo</div>
        <ol class="b-schritte"><li>QR-Code scannen</li><li>„Neues Konto“ – Name, Benutzername, Passwort</li><li>Fertig – der Code ist schon eingetragen ✋</li></ol>
      </div>
    </div>`;
  el.querySelector('.zu').onclick = () => el.remove();
  document.addEventListener('keydown', function weg(e) { if (e.key === 'Escape') { el.remove(); document.removeEventListener('keydown', weg); } });
  document.body.appendChild(el);
}

// Stunde starten (alte, nicht gespeicherte Stunde vorher automatisch speichern)
async function stundeStarten(fach, heute) {
  if (fach.offen) {
    if (fach.offen.datum >= heute) { location.hash = '#/stunde/' + fach.offen.id; return; }
    await autoSpeichern(fach.offen.id);
    toast('Stunde vom ' + datumMittel(fach.offen.datum) + ' automatisch gespeichert');
  }
  const s = await rpc('dm_l_stunde_neu', { p_token: token, p_kurs: fach.id, p_datum: null, p_titel: null });
  location.hash = '#/stunde/' + s.id;
}
async function autoSpeichern(stundeId) {
  const d = await rpc('dm_l_stunde', { p_token: token, p_stunde: stundeId, p_seit: 0 });
  const R = zeilenFuer(d, d.beitraege);
  await rpc('dm_l_stunde_speichern', { p_token: token, p_stunde: stundeId, p_noten: R.map(r => notenZeile(r, d.kurs)) });
}
function fachKnopf(f, heute) {
  const alt = f.offen && f.offen.datum < heute, zukunft = f.offen && f.offen.datum > heute;
  const status = f.offen && !alt && !zukunft ? '<span class="chip live">läuft</span>' : zukunft ? '<span class="chip blau">vorbereitet</span>' : alt ? '<span class="chip half">nicht gespeichert</span>' : '';
  return `<div class="fach-zeile">
    <a class="wachs fach-link" href="#/fach/${f.id}"><b>${esc(f.name)}</b> ${status}<span class="sub">${f.stunden} ${f.stunden === 1 ? 'Stunde' : 'Stunden'} – Verlauf ansehen ›</span></a>
    <button class="${f.offen && !alt ? 'gelb' : ''} klein" data-akt="start" data-f="${f.id}">${f.offen && !alt && !zukunft ? '▶ Zur Stunde' : '▶ Starten'}</button>
  </div>`;
}

// ================= Klassenübersicht =================
async function ansichtKlassen() {
  const d = await rpc('dm_l_klassen', { p_token: token });
  ichName = d.name; kopf(); setPfad('');
  zeige('v-kurse');
  const v = $('#v-kurse');
  v.innerHTML = `
    <div style="margin:4px 0 18px"><h1>Hallo, ${esc(d.name)}!</h1><div class="blass">${datumLang(d.heute)}</div></div>
    <div class="kursgitter">
      ${d.klassen.map(k => `
        <div class="kurskarte">
          <div class="reihe zw"><a href="#/klasse/${k.id}" style="text-decoration:none"><h2>Klasse ${esc(k.name)}</h2></a>
            <a href="#/klasse/${k.id}" class="klein" style="font-weight:700">⚙️ Klasse</a></div>
          <div class="blass klein">${k.lernende} Lernende</div>
          <button class="code-knopf" data-akt="beamer" data-n="${esc(k.name)}" data-c="${esc(k.code)}"><span>Beitritt zeigen 📽</span><b>${esc(k.code)}</b></button>
          <div class="fach-liste">${k.faecher.length ? k.faecher.map(f => fachKnopf(f, d.heute)).join('')
            : '<div class="blass klein">Noch kein Fach.</div>'}</div>
          <button class="zweit klein" data-akt="fach" data-k="${k.id}" style="align-self:flex-start">＋ Fach hinzufügen</button>
        </div>`).join('')}
      <button class="neu-karte" data-akt="neu">＋ Neue Klasse anlegen</button>
    </div>
    <details class="anleitung" ${d.klassen.length ? '' : 'open'}>
      <summary>So funktioniert Meldo</summary>
      <ol>
        <li><b>Klasse anlegen</b> (z. B. 10b) mit ihren <b>Fächern</b> (Englisch, Ethik …). „Beitritt zeigen“ an den Beamer – die Lernenden scannen den QR-Code. Einmal pro Klasse, gilt für alle Fächer.</li>
        <li>Beim Fach <b>▶ Starten</b>. Die Lernenden <b>melden sich per Knopf</b> oder <b>schreiben dir</b> – nur du siehst es.</li>
        <li><b>📣 An alle</b>: Aufgabe oder Frage in den Chat – jede:r sieht sie einzeln, alle Antworten landen bei dir.</li>
        <li>Rückmeldung mit einem Klick: <b>✓</b> gesehen, <b>⭐</b> gut, <b>⭐⭐</b> herausragend, <b>−</b> Minuspunkt (z. B. Störung). Auch keine Rückmeldung wird festgehalten.</li>
        <li>Alles wird gespeichert: Beim Fach findest du jede Stunde mit Datum – mit dem ganzen Chat und der Statistik, auch zu Hause.</li>
      </ol>
    </details>`;
  v.onclick = async e => {
    const b = e.target.closest('[data-akt]'); if (!b) return;
    const a = b.dataset.akt;
    try {
      if (a === 'beamer') beamer(b.dataset.n, b.dataset.c);
      if (a === 'neu') {
        const r = await dialog({ titel: 'Neue Klasse', ok: 'Anlegen', felder: [
          { label: 'Klasse', platzhalter: 'z. B. 10b' },
          { label: 'Fächer (mit Komma getrennt)', platzhalter: 'z. B. Englisch, Ethik', hinweis: 'Weitere Fächer kannst du jederzeit hinzufügen.' }] });
        if (!r || !r[0].trim()) return;
        const faecher = r[1].split(',').map(x => x.trim()).filter(Boolean);
        const k = await rpc('dm_l_klasse_anlegen', { p_token: token, p_name: r[0], p_faecher: faecher });
        toast('Klasse angelegt ✓'); route();
        beamer(r[0].trim(), k.code);
      }
      if (a === 'fach') {
        const r = await dialog({ titel: 'Fach hinzufügen', ok: 'Hinzufügen', felder: [{ label: 'Fach', platzhalter: 'z. B. Ethik' }] });
        if (!r || !r[0].trim()) return;
        await rpc('dm_l_fach_anlegen', { p_token: token, p_klasse: b.dataset.k, p_name: r[0] }); route();
      }
      if (a === 'start') {
        const f = d.klassen.flatMap(k => k.faecher).find(x => x.id === b.dataset.f);
        b.disabled = true; await stundeStarten(f, d.heute);
      }
    } catch (err) { toast(err.message, true); b.disabled = false; }
  };
}

// ================= Klasse: Code, Fächer, Lernende =================
async function ansichtKlasse(id) {
  const d = await rpc('dm_l_klasse', { p_token: token, p_klasse: id });
  ichName = d.lehrkraft; kopf();
  const kl = d.klasse;
  setPfad(`<a href="#/">Klassen</a> › Klasse ${esc(kl.name)}`);
  zeige('v-kurs');
  const v = $('#v-kurs');
  const url = DM_SEITE + '?kurs=' + kl.code;
  v.innerHTML = `
    <a href="#/" class="klein" style="text-decoration:none;font-weight:700;color:var(--muted)">← Alle Klassen</a>
    <h1 style="margin:6px 0 16px">Klasse ${esc(kl.name)}</h1>
    <div class="karte">
      <div class="reihe zw"><h2 style="margin:0">Fächer</h2><button class="zweit klein" data-akt="fach">＋ Fach</button></div>
      <div class="fach-liste luft">${d.faecher.length ? d.faecher.map(f => fachKnopf(f, d.heute)).join('') : '<div class="blass">Noch kein Fach.</div>'}</div>
    </div>
    <div class="karte gelb">
      <h2>Beitritt für Lernende</h2>
      <div class="reihe" style="align-items:center;gap:18px">
        <div class="mini-qr">${qrSvg(url)}</div>
        <div class="wachs">
          <div class="blass klein">Klassencode – gilt für alle Fächer</div>
          <div class="code-gross">${esc(kl.code)}</div>
          <div class="klein mono blass" style="word-break:break-all">${esc(url)}</div>
        </div>
      </div>
      <div class="reihe luft">
        <button class="gelb" data-akt="beamer">📽 Am Beamer zeigen</button>
        <button class="rand" data-akt="kopieren">📋 Link kopieren</button>
        <button class="rand" data-akt="code">🔄 Neuer Code</button>
      </div>
    </div>
    <div class="karte">
      <h2 style="margin:0">Lernende (${d.lernende.length})</h2>
      <div class="liste luft">
        ${d.lernende.length ? d.lernende.map(l => `
          <div class="zeile">
            <span class="ava" style="background:${farbe(l.id)}">${esc(initialen(l.name))}</span>
            <div class="wachs"><div class="titel">${esc(l.name)}</div><div class="sub mono">${esc(l.benutzer)}</div></div>
            <button class="zweit klein" data-akt="pw" data-l="${l.id}" data-n="${esc(l.name)}" title="Passwort zurücksetzen">🔑<span class="nur-breit">Passwort</span></button>
            <button class="rot-text klein" data-akt="raus" data-l="${l.id}" data-n="${esc(l.name)}" title="Aus der Klasse entfernen">✕</button>
          </div>`).join('') : '<div class="blass">Noch niemand beigetreten. Zeig den Code am Beamer.</div>'}
      </div>
    </div>
    <div class="karte">
      <h2>Klasse verwalten</h2>
      <div class="reihe"><button class="rand" data-akt="umbenennen">✎ Umbenennen</button><button class="rot" data-akt="loeschen">Klasse löschen</button></div>
      <p class="blass klein luft">Löschen entfernt die Klasse mit allen Fächern, Stunden, Chats und Noten. Die Konten der Lernenden bleiben bestehen.</p>
    </div>`;
  v.onclick = async e => {
    const b = e.target.closest('[data-akt]'); if (!b) return;
    const a = b.dataset.akt;
    try {
      if (a === 'beamer') beamer(kl.name, kl.code);
      if (a === 'kopieren') { await navigator.clipboard.writeText(url); toast('Link kopiert ✓'); }
      if (a === 'start') { b.disabled = true; await stundeStarten(d.faecher.find(x => x.id === b.dataset.f), d.heute); }
      if (a === 'fach') {
        const r = await dialog({ titel: 'Fach hinzufügen', ok: 'Hinzufügen', felder: [{ label: 'Fach', platzhalter: 'z. B. Ethik' }] });
        if (!r || !r[0].trim()) return;
        await rpc('dm_l_fach_anlegen', { p_token: token, p_klasse: kl.id, p_name: r[0] }); route();
      }
      if (a === 'code') {
        if (!await dialog({ titel: 'Neuen Klassencode erzeugen?', text: 'Der bisherige Code funktioniert dann nicht mehr. Wer schon in der Klasse ist, bleibt drin.', ok: 'Neuer Code' })) return;
        const r = await rpc('dm_l_klasse_aktion', { p_token: token, p_klasse: kl.id, p_aktion: 'code' }); route(); toast('Neuer Code: ' + r.code);
      }
      if (a === 'umbenennen') {
        const r = await dialog({ titel: 'Klasse umbenennen', ok: 'Speichern', felder: [{ label: 'Klasse', wert: kl.name }] });
        if (!r) return;
        await rpc('dm_l_klasse_aktion', { p_token: token, p_klasse: kl.id, p_aktion: 'umbenennen', p_name: r[0] }); route();
      }
      if (a === 'pw') {
        if (!await dialog({ titel: 'Passwort zurücksetzen?', text: `${esc(b.dataset.n)} bekommt ein neues Passwort und wird auf allen Geräten abgemeldet.`, ok: 'Zurücksetzen' })) return;
        const r = await rpc('dm_l_klasse_lernende', { p_token: token, p_klasse: kl.id, p_lernender: b.dataset.l, p_aktion: 'passwort' });
        dialog({ titel: 'Neues Passwort', abbrechen: '', ok: 'Fertig',
          html: `<p>Für <b>${esc(b.dataset.n)}</b>:</p><div class="karte gelb luft" style="text-align:center">
            <div class="blass klein">Benutzername</div><div class="mono" style="font-size:1.3rem;font-weight:800">${esc(r.benutzer)}</div>
            <div class="blass klein luft">Neues Passwort</div><div class="mono" style="font-size:2rem;font-weight:800;letter-spacing:.1em">${esc(r.passwort)}</div></div>
            <p class="blass klein">Bitte notieren und weitergeben. Unter 👤 → „Passwort ändern“ kann es selbst geändert werden.</p>` });
      }
      if (a === 'raus') {
        if (!await dialog({ titel: 'Aus der Klasse entfernen?', text: `${esc(b.dataset.n)} kann mit dem Code wieder beitreten. Bisherige Einträge und Noten bleiben erhalten.`, ok: 'Entfernen', gefahr: true })) return;
        await rpc('dm_l_klasse_lernende', { p_token: token, p_klasse: kl.id, p_lernender: b.dataset.l, p_aktion: 'entfernen' }); route();
      }
      if (a === 'loeschen') {
        const r = await dialog({ titel: 'Klasse wirklich löschen?', text: 'Alle Fächer, Stunden, Chats und Noten dieser Klasse werden gelöscht. Das lässt sich nicht rückgängig machen.',
          ok: 'Endgültig löschen', gefahr: true, felder: [{ label: 'Zur Bestätigung den Klassennamen eingeben', platzhalter: kl.name }] });
        if (!r) return;
        if (r[0].trim() !== kl.name) return toast('Name stimmt nicht – nichts gelöscht.', true);
        await rpc('dm_l_klasse_aktion', { p_token: token, p_klasse: kl.id, p_aktion: 'loeschen' }); toast('Klasse gelöscht'); location.hash = '#/';
      }
    } catch (err) { toast(err.message, true); b.disabled = false; }
  };
}

// ================= Fach: Stunden mit Datum (Historie) =================
async function ansichtFach(id) {
  const d = await rpc('dm_l_fach', { p_token: token, p_kurs: id });
  ichName = d.lehrkraft; kopf();
  const k = d.fach;
  setPfad(pfadFach(k));
  zeige('v-kurs');
  const offen = d.stunden.find(s => s.status === 'offen');
  const fachInfo = { id: k.id, offen: offen ? { id: offen.id, datum: offen.datum } : null };
  const v = $('#v-kurs');
  const zeilen = d.stunden.map(s => {
    const pro = Object.values(s.stat.pro).filter(a => a.da);
    const sum = key => pro.reduce((x, a) => x + Number(a[key] || 0), 0);
    const ziel = s.status === 'offen' && s.datum === d.heute ? `#/stunde/${s.id}` : `#/protokoll/${s.id}`;
    return `<a class="zeile stunden-zeile" href="${ziel}">
      <div class="datum-block"><b>${new Date(s.datum + 'T12:00').getDate()}</b><span>${new Date(s.datum + 'T12:00').toLocaleDateString('de-DE', { month: 'short' })}</span></div>
      <div class="wachs"><div class="titel">${esc(datumLang(s.datum))}${s.titel ? ' · ' + esc(s.titel) : ''}</div>
        <div class="sub">${pro.length} da · ✋ ${sum('me')} Meldungen · ⭐ ${sum('pn') + sum('sn')} · ✓ ${sum('gn')} · ${sum('oh')} ohne Rückmeldung${sum('mi') ? ' · − ' + sum('mi') : ''}${s.stat.fn ? ' · ❓ ' + s.stat.fn : ''}${s.nachrichten ? ' · 📣 ' + s.nachrichten : ''}</div></div>
      ${s.status === 'offen' ? (s.datum === d.heute ? '<span class="chip live">läuft</span>' : s.datum > d.heute ? '<span class="chip blau">vorbereitet</span>' : '<span class="chip half">offen</span>') : '<span class="chip ok">gespeichert</span>'}
      <span class="blass">›</span></a>`;
  }).join('');
  v.innerHTML = `
    <a href="#/klasse/${k.klasse_id}" class="klein" style="text-decoration:none;font-weight:700;color:var(--muted)">← Klasse ${esc(k.klasse)}</a>
    <h1 style="margin:6px 0 4px">${esc(k.name)} <span class="blass" style="font-weight:700">· ${esc(k.klasse)}</span></h1>
    <div class="blass" style="margin-bottom:16px">${d.lernende} Lernende</div>
    <div class="reihe" style="margin-bottom:16px">
      <button class="gelb gross" data-akt="start">${offen && offen.datum === d.heute ? '▶ Zur laufenden Stunde' : '▶ Stunde starten'}</button>
      <a href="#/verlauf/${k.id}"><button class="rand gross">📊 Statistik &amp; Noten</button></a>
      <a href="#/kurs/${k.id}"><button class="zweit gross">⚙️ Einstellungen</button></a>
    </div>
    <div class="karte">
      <div class="reihe zw"><h2 style="margin:0">Unterrichtsstunden</h2>${offen ? '' : '<button class="linkbtn klein" data-akt="vorbereiten">📅 Stunde vorbereiten</button>'}</div>
      <p class="blass klein" style="margin:4px 0 10px">Jede Stunde mit dem kompletten Chat, allen Meldungen und deinen Rückmeldungen – bleibt gespeichert.</p>
      <div class="liste">${zeilen || '<div class="blass">Noch keine Stunden. Starte die erste mit „▶ Stunde starten“.</div>'}</div>
    </div>`;
  v.onclick = async e => {
    const b = e.target.closest('[data-akt]'); if (!b) return;
    try {
      if (b.dataset.akt === 'start') { b.disabled = true; await stundeStarten(fachInfo, d.heute); }
      if (b.dataset.akt === 'vorbereiten') {
        const morgen = new Date(Date.now() + 86400000).toISOString().slice(0, 10);
        const r = await dialog({ titel: 'Stunde vorbereiten', ok: 'Anlegen', felder: [
          { label: 'Datum', typ: 'date', wert: morgen, hinweis: 'Die Lernenden sehen die Stunde erst an diesem Tag. Du kannst schon Fragen anlegen.' },
          { label: 'Thema (optional)' }] });
        if (!r) return;
        const s = await rpc('dm_l_stunde_neu', { p_token: token, p_kurs: k.id, p_datum: r[0] || null, p_titel: r[1] });
        location.hash = '#/stunde/' + s.id;
      }
    } catch (err) { toast(err.message, true); b.disabled = false; }
  };
}

// ================= Einstellungen eines Fachs =================
function noteZuWert(note) {
  const m = String(note).trim().match(/^(\d+(?:[.,]\d+)?)\s*([+-]?)$/);
  if (!m) return null;
  let w = parseFloat(m[1].replace(',', '.'));
  if (m[2] === '+') w -= 0.3; if (m[2] === '-') w += 0.3;
  return Math.round(w * 10) / 10;
}
async function ansichtEinstellungen(id) {
  const d = await rpc('dm_l_kurs', { p_token: token, p_kurs: id });
  ichName = d.lehrkraft; kopf();
  const k = d.kurs;
  let ns = sortiert(k.notenschluessel).map(r => ({ ...r }));
  setPfad(pfadFach(k, 'Einstellungen'));
  zeige('v-kurs');
  const v = $('#v-kurs');
  v.innerHTML = `
    <a href="#/fach/${k.id}" class="klein" style="text-decoration:none;font-weight:700;color:var(--muted)">← ${esc(k.name)}</a>
    <h1 style="margin:6px 0 16px">Einstellungen · ${esc(k.name)} ${esc(k.klasse)}</h1>
    <div class="karte">
      <h2>Erfassung</h2>
      <p class="blass klein">Meldo zählt automatisch: Meldungen (✋ und Nachrichten), deine Rückmeldungen ✓ / ⭐ / ⭐⭐, Einträge ohne Rückmeldung, Minuspunkte und die Antworten auf Fragen. Die Zahlen findest du in jedem Stundenprotokoll und unter „Statistik &amp; Noten“.</p>
      <label class="schalter"><input type="checkbox" id="k-sicht" ${k.plus_sichtbar ? 'checked' : ''}>
        <span><b>Lernende sehen deine Rückmeldungen (✓ / ⭐)</b><br><span class="blass klein">Zeigt: „Meine Meldung ist angekommen.“ Minuspunkte und Noten sehen sie nie.</span></span></label>
    </div>
    <div class="karte">
      <h2>Grundnote (vorläufiger Vorschlag)</h2>
      <p class="blass klein">Jede:r startet in jeder Stunde mit dieser Note. Jeder ⭐-Punkt (⭐⭐ = 2) macht eine halbe Note besser, jeder Minuspunkt eine halbe Note schlechter – automatisch nie schlechter als 5. Wer nichts sagt, bleibt bei der Grundnote. Die endgültige Bewertung entscheidest du.</p>
      <label for="k-grund">Grundnote</label>
      <select id="k-grund" style="max-width:200px"></select>
    </div>
    <div class="karte">
      <h2>Notenschlüssel</h2>
      <div class="hinweis" style="margin-top:0">Welche Noten es gibt (z. B. mit Tendenz oder Punkte 0–15). Die Prozentwerte werden erst in einer späteren Bewertungsphase wichtig.</div>
      <div class="segment luft" id="ns-vorlagen">${Object.entries(VORLAGEN).map(([id, v]) => `<button data-v="${id}">${esc(v.name)}</button>`).join('')}</div>
      <div class="ns-kopf luft"><span></span><span>ab</span><span></span><span>Note</span><span class="wert-zelle">Wert ⓘ</span><span></span></div>
      <div class="ns-tabelle" id="ns"></div>
      <div class="reihe luft"><button class="zweit klein" id="ns-plus">＋ Stufe</button><span class="blass klein" id="ns-bsp"></span></div>
      <div class="hinweis">„Wert“ wird für Durchschnitte genutzt (z. B. 2+ = 1,7 · 2- = 2,3). Bei Punkten = Punktzahl.</div>
    </div>
    <div class="karte">
      <label for="k-name" style="margin-top:0">Fach</label>
      <input id="k-name" maxlength="40" value="${esc(k.name)}">
      <div class="reihe end luft"><button id="k-speichern" class="gelb gross">💾 Einstellungen speichern</button></div>
    </div>
    <div class="karte">
      <h2>Fach löschen</h2>
      <p class="blass klein">Löscht das Fach mit allen Stunden, Chats und Noten. Die Klasse bleibt bestehen.</p>
      <button class="rot luft" data-akt="loeschen">Fach endgültig löschen</button>
    </div>`;
  let grund = k.grundnote || '4';
  function zeichneGrund() {
    const noten = sortiert(ns.map(r => ({ ...r, ab: Number(r.ab) }))).map(r => String(r.note).trim()).filter(Boolean);
    if (!noten.includes(grund)) grund = noten.includes('4') ? '4' : noten[Math.floor(noten.length / 2)] || '';
    $('#k-grund').innerHTML = noten.map(n => `<option ${n === grund ? 'selected' : ''}>${esc(n)}</option>`).join('');
  }
  function zeichneNs() {
    $('#ns').innerHTML = ns.map((r, i) => `
      <div class="ns-zeile">
        <span class="klein-l">ab</span>
        <input type="number" inputmode="decimal" step="0.1" min="0" max="100" data-i="${i}" data-f="ab" value="${r.ab}">
        <span class="klein-l">% →</span>
        <input data-i="${i}" data-f="note" maxlength="10" value="${esc(r.note)}">
        <input class="wert-zelle" type="number" inputmode="decimal" step="0.1" data-i="${i}" data-f="wert" value="${r.wert}">
        <button class="zweit icon" data-weg="${i}" title="Stufe entfernen">✕</button>
      </div>`).join('');
    beispiele();
  }
  function beispiele() {
    const ok = ns.length && ns.some(r => Number(r.ab) === 0);
    $('#ns-bsp').textContent = ok ? 'Beispiel: ' + [90, 70, 50, 30].map(p => p + ' % → ' + (noteFuer(p, ns.map(r => ({ ...r, ab: Number(r.ab) })))?.note ?? '?')).join(' · ')
      : '⚠︎ Eine Stufe muss bei 0 % beginnen.';
    zeichneGrund();
  }
  zeichneNs();
  $('#k-grund').onchange = e => { grund = e.target.value; };
  $('#ns').oninput = e => {
    const i = e.target.dataset.i; if (i == null) return;
    const f = e.target.dataset.f;
    if (f === 'note') { ns[i].note = e.target.value; const w = noteZuWert(e.target.value); if (w != null) { ns[i].wert = w; const wi = $(`[data-i="${i}"][data-f="wert"]`); if (wi) wi.value = w; } }
    else ns[i][f] = e.target.value === '' ? '' : Number(e.target.value);
    beispiele();
  };
  $('#ns').onclick = e => { const b = e.target.closest('[data-weg]'); if (!b) return; ns.splice(+b.dataset.weg, 1); zeichneNs(); };
  $('#ns-plus').onclick = () => { ns.push({ ab: 0, note: '', wert: 0 }); zeichneNs(); };
  $('#ns-vorlagen').onclick = e => { const b = e.target.closest('[data-v]'); if (!b) return; ns = vorlage(b.dataset.v); zeichneNs(); toast(VORLAGEN[b.dataset.v].name + ' übernommen – Speichern nicht vergessen'); };
  $('#k-speichern').onclick = async () => {
    const schluessel = ns.map(r => ({ ab: Number(r.ab), note: String(r.note).trim(), wert: Number(r.wert) }));
    if (schluessel.some(r => isNaN(r.ab) || isNaN(r.wert))) return toast('Bitte alle Zahlen im Notenschlüssel ausfüllen.', true);
    try {
      const r = await rpc('dm_l_fach_speichern', { p_token: token, p_kurs: k.id, p_name: $('#k-name').value,
        p_notenschluessel: schluessel, p_grundnote: $('#k-grund').value, p_plus_sichtbar: $('#k-sicht').checked });
      ns = sortiert(r.notenschluessel); zeichneNs(); toast('Gespeichert ✓');
    } catch (e) { toast(e.message, true); }
  };
  v.onclick = async e => {
    const b = e.target.closest('[data-akt="loeschen"]'); if (!b) return;
    const r = await dialog({ titel: 'Fach wirklich löschen?', text: 'Alle Stunden, Chats und Noten dieses Fachs werden gelöscht. Das lässt sich nicht rückgängig machen.',
      ok: 'Endgültig löschen', gefahr: true, felder: [{ label: 'Zur Bestätigung den Fachnamen eingeben', platzhalter: k.name }] });
    if (!r) return;
    if (r[0].trim() !== k.name) return toast('Name stimmt nicht – nichts gelöscht.', true);
    try { await rpc('dm_l_kurs_aktion', { p_token: token, p_kurs: k.id, p_aktion: 'loeschen' }); toast('Fach gelöscht'); location.hash = '#/klasse/' + k.klasse_id; }
    catch (err) { toast(err.message, true); }
  };
}

// ================= Auswertung je Stunde =================
function zeilenFuer(D, beitraege) {
  const L = aggregiere(D, beitraege);
  const s = D.kurs.notenschluessel;
  const online = new Map(D.anwesenheit.map(a => [a.id, a.online]));
  return D.lernende.map(l => {
    const a = L.pro[l.id] || leerAgg();
    const w = wertung(a, L, D.kurs);
    const v = vorschlagNote(a, D.kurs);
    return { id: l.id, name: l.name, ...a, online: !!online.get(l.id), F: w.F, fm: w.fm, L,
      vorschlag: v ? v.note : '', vorschlagWert: v ? v.wert : null };
  }).sort((x, y) => x.name.localeCompare(y.name, 'de'));
}
function notenZeile(r, kurs) {
  const note = r.note !== undefined ? r.note : r.vorschlag;
  return { id: r.id, anwesend: r.da, beantwortet: r.fa, punkte: r.fp, moeglich: r.fm || 0,
    quote: null, vorschlag: r.da ? r.vorschlag : null, note: r.da ? note : null,
    wert: r.da && note ? wertVon(note, kurs.notenschluessel) : null, bemerkung: r.bemerkung || '',
    meldungen: r.me, plus: r.pn, superplus: r.sn, fragen_quote: r.F, mitarbeit: null, minus: r.mi || 0 };
}
function frageStat(f, beitraege) {
  const ant = beitraege.filter(b => b.f === f.id);
  const pro = new Map((f.optionen || []).map(o => [o.k, []]));
  let r = 0, x = 0, u = 0;
  for (const b of ant) {
    if (b.w != null && pro.has(b.w)) pro.get(b.w).push(b);
    if (b.b == null) u++; else if (Number(b.b) >= 1) r++; else x++;
  }
  return { ant, pro, r, x, u, quote: bewertbar(f) && r + x ? r / (r + x) : null };
}

// ================= Gemeinsame Bausteine für Live und Protokoll =================
let S = null;
function name(id) { const l = S.D.lernende.find(x => x.id === id); return l ? l.name : '?'; }
function gespeichert() { return S.D.stunde.status === 'gespeichert'; }
function liste() { return [...S.beitraege.values()].sort((a, b) => a.e < b.e ? -1 : a.e > b.e ? 1 : 0); }
function ava(id) { return `<span class="ava" style="background:${anonym ? '#b9b4a8' : farbe(id)}">${anonym ? '?' : esc(initialen(name(id)))}</span>`; }

function rueckKnoepfe(b) {
  const w = rueckWert(b);
  if (b.art === 'lehrer' && Number(b.mi)) return `<div class="rk"><button class="rkb" data-akt="rueck" data-b="${b.id}" data-v="0" title="Minuspunkt entfernen">✕</button></div>`;
  if (b.art === 'lehrer') return `<div class="rk">
    <button class="rkb stern ${w === 2 ? 'an' : ''}" data-akt="rueck" data-b="${b.id}" data-v="2" title="Stern">⭐</button>
    <button class="rkb stern ${w === 3 ? 'an' : ''}" data-akt="rueck" data-b="${b.id}" data-v="3" title="Superstern">⭐⭐</button></div>`;
  return `<div class="rk">
    <button class="rkb ok ${w === 1 ? 'an' : ''}" data-akt="rueck" data-b="${b.id}" data-v="1" title="✓ gesehen / vermerkt">✓</button>
    <button class="rkb stern ${w === 2 ? 'an' : ''}" data-akt="rueck" data-b="${b.id}" data-v="2" title="⭐ gut">⭐</button>
    <button class="rkb stern ${w === 3 ? 'an' : ''}" data-akt="rueck" data-b="${b.id}" data-v="3" title="⭐⭐ herausragend">⭐⭐</button></div>`;
}
function antwortenAuf(b) { return (S.D.nachrichten || []).filter(n => n.bezug === b.id); }
function msgHtml(b, opt = {}) {
  const f = b.f ? S.D.fragen.find(x => x.id === b.f) : null;
  let inhalt, badge = '', rechts = '', antwortBtn = '';
  if (b.art === 'hand') {
    const st = b.h === 'oben' ? '<span class="chip live">meldet sich</span>' : b.h === 'dran' ? '<span class="chip ok">drangenommen</span>' : '<span class="chip grau">Hand runter</span>';
    inhalt = `✋ hat sich gemeldet ${st}`;
    rechts = (b.h === 'oben' && !opt.protokoll ? `<button class="gelb klein" data-akt="dran" data-b="${b.id}">🎤 Dran</button>` : '') + rueckKnoepfe(b);
  } else if (b.art === 'lehrer') {
    inhalt = Number(b.mi) ? `<span class="minus-text">➖ Minuspunkt (z. B. Störung)</span>` : `<span class="blass">Stern von dir für mündlichen Beitrag</span>`;
    rechts = rueckKnoepfe(b);
  } else if (b.art === 'antwort') {
    badge = f ? `<span class="chip blau">F${f.nr}</span>` : '';
    if (f && f.typ === 'auswahl') {
      const i = f.optionen.findIndex(o => o.k === b.w); const o = f.optionen[i];
      inhalt = `<span class="okey o${i % 6}">${esc(b.w)}</span> ${o && o.t ? esc(o.t) : ''}`;
      rechts = b.b == null ? '' : `<span class="auto ${Number(b.b) >= 1 ? 'ok' : 'bad'}">${Number(b.b) >= 1 ? '✓' : '✗'}</span>`;
    } else {
      inhalt = esc(b.t);
      rechts = (f && bewertbar(f) ? `<div class="bew">
          <button class="bw ok ${b.b != null && Number(b.b) >= 1 ? (b.m ? 'an' : 'auto') : ''}" data-akt="bew" data-b="${b.id}" data-v="1" title="richtig">richtig</button>
          <button class="bw bad ${b.b != null && Number(b.b) === 0 ? (b.m ? 'an' : 'auto') : ''}" data-akt="bew" data-b="${b.id}" data-v="0" title="nicht richtig">falsch</button></div>` : '') + rueckKnoepfe(b);
      antwortBtn = `<button class="linkbtn klein" data-akt="antworten" data-b="${b.id}">↩︎ antworten</button>`;
    }
  } else {
    badge = opt.kompakt ? '' : '<span class="chip">💬</span>';
    inhalt = esc(b.t);
    rechts = rueckKnoepfe(b);
    antwortBtn = `<button class="linkbtn klein" data-akt="antworten" data-b="${b.id}">↩︎ antworten</button>`;
  }
  const neu = !S.erstesMal && !S.gesehen.has(b.id + ':' + b.a + ':' + b.h);
  const antw = antwortenAuf(b).map(n => `<div class="lehrer-antwort">↩︎ Du: ${esc(n.t)} <time>${uhrzeit(n.e)}</time></div>`).join('');
  const ohne = !opt.protokoll ? '' : (b.art === 'text' || b.art === 'hand') && rueckWert(b) === 0 ? '<span class="chip grau">ohne Rückmeldung</span>' : '';
  return `<div class="msg ${neu ? 'frisch' : ''} ${b.art === 'lehrer' ? (Number(b.mi) ? 'minus' : 'lehrer') : ''}">
    ${ava(b.l)}
    <div class="wachs"><div class="msg-kopf"><b>${nm(name(b.l))}</b><time>${uhrzeit(b.e)}</time>${badge}${b.a > 0 ? '<span class="blass">· geändert</span>' : ''}${ohne}</div>
      <div class="msg-text">${inhalt}</div>${antw}${antwortBtn ? `<div>${antwortBtn}</div>` : ''}</div>
    <div class="msg-rechts">${rechts}</div>
  </div>`;
}
function anAlleHtml(n, anzahl) {
  const txt = anzahl == null ? '' : `${anzahl} ${anzahl === 1 ? 'Antwort' : 'Antworten'}`;
  const zahlTeil = anzahl == null ? '' : S.protokoll ? ` · ${txt}` : ` · <button class="linkbtn klein" data-akt="filter" data-v="bc:${n.id}">${txt}</button>`;
  return `<div class="an-alle-zeile"><div class="aa-kopf">📣 Du an alle · ${uhrzeit(n.e)}${zahlTeil}</div>${esc(n.t)}</div>`;
}
// Antworten auf eine Nachricht an alle = Text-Beiträge zwischen dieser und der nächsten Nachricht an alle
function antwortenAufAlle(alle) {
  const bcs = (S.D.nachrichten || []).filter(n => !n.an).sort((a, b) => a.e < b.e ? -1 : 1);
  const map = new Map();
  bcs.forEach((n, i) => {
    const bis = bcs[i + 1] ? bcs[i + 1].e : '9999';
    map.set(n.id, alle.filter(b => b.art === 'text' && b.e >= n.e && b.e < bis));
  });
  return { bcs, map };
}

// Aktionen, die in Live und Protokoll gleich sind
async function gemeinsameAktion(a, b) {
  if (a === 'rueck') {
    const bt = S.beitraege.get(b.dataset.b); if (!bt) return true;
    const v = Number(b.dataset.v);
    const neu = Number(bt.mi) ? 0 : rueckWert(bt) === v ? 0 : v;
    bt.g = neu > 0; bt.p = Math.max(neu - 1, 0);
    S.chatSig = ''; S.sig = ''; S.meldeSig = '';
    await rpc('dm_l_rueckmeldung', { p_token: token, p_beitrag: bt.id, p_wert: neu });
    return true;
  }
  if (a === 'antworten') {
    const bt = S.beitraege.get(b.dataset.b); if (!bt) return true;
    const r = await dialog({ titel: 'Antwort an ' + name(bt.l), text: 'Nur ' + esc(name(bt.l)) + ' sieht diese Antwort.', ok: 'Senden',
      html: bt.t ? `<div class="zitat-box">${esc(bt.t)}</div>` : '', felder: [{ label: 'Deine Antwort', typ: 'textarea', platzhalter: 'z. B. Guter Gedanke – erkläre das gleich der Klasse!' }] });
    if (!r || !r[0].trim()) return true;
    await rpc('dm_l_nachricht', { p_token: token, p_stunde: S.id, p_text: r[0], p_an: bt.l, p_bezug: bt.id });
    toast('Antwort gesendet ✓');
    return true;
  }
  if (a === 'bew') {
    const bt = S.beitraege.get(b.dataset.b); if (!bt) return true;
    const w = Number(b.dataset.v);
    const zurueck = bt.m && bt.b != null && Number(bt.b) === w;
    await rpc('dm_l_bewerten', { p_token: token, p_beitrag: bt.id, p_bewertung: zurueck ? null : w });
    return true;
  }
  return false;
}

// ================= Live-Stunde =================
const LIVE = poller(liveTick, 2000);

async function ansichtStunde(id) {
  const d = await rpc('dm_l_stunde', { p_token: token, p_stunde: id, p_seit: 0 });
  S = { id, D: null, beitraege: new Map(), stand: 0, sel: null, filter: 'alle', tab: 'live', rechts: 'chat', sort: 'name',
        gesehen: new Set(), erstesMal: true, sig: '', chatSig: '', meldeSig: '', aaSig: '' };
  uebernehmen(d);
  setPfad(pfadFach(d.kurs, 'Stunde'));
  zeige('v-stunde');
  baueLive();
  zeichneLive();
  S.erstesMal = false;
  LIVE.start();
}
function uebernehmen(d) {
  const alteNoten = S.D && S.D.noten;
  S.D = d; if (d.noten == null) S.D.noten = alteNoten;
  for (const b of d.beitraege) { const alt = S.beitraege.get(b.id); if (!alt || b.nr >= alt.nr) S.beitraege.set(b.id, b); }
  const fids = new Set(d.fragen.map(f => f.id));
  const lehrerIds = d.ids ? new Set(d.ids) : null;
  for (const [id, b] of S.beitraege) {
    if (b.f && !fids.has(b.f)) S.beitraege.delete(id);
    if (lehrerIds && b.art === 'lehrer' && !lehrerIds.has(id)) S.beitraege.delete(id);
  }
  S.stand = Math.max(S.stand || 0, d.stand);
}
let anfrageNr = 0, angewandtNr = 0;
async function liveTick() {
  if (!S || S.protokoll) return;
  const meine = ++anfrageNr, sid = S.id;
  const d = await rpc('dm_l_stunde', { p_token: token, p_stunde: sid, p_seit: S.stand });
  if (!S || S.id !== sid || S.protokoll || meine < angewandtNr) return;
  angewandtNr = meine;
  uebernehmen(d); zeichneLive();
}
function aktuelleFrage() {
  const fr = S.D.fragen;
  if (S.sel && fr.some(f => f.id === S.sel)) return fr.find(f => f.id === S.sel);
  const offen = fr.find(f => f.status === 'offen'); if (offen) return offen;
  const gest = fr.filter(f => f.gestartet_am).sort((a, b) => a.gestartet_am < b.gestartet_am ? 1 : -1);
  if (gest.length) return gest[0];
  return fr.find(f => f.status === 'geplant') || null;
}

function baueLive() {
  const v = $('#v-stunde');
  v.innerHTML = `
    <div class="live-kopf">
      <div class="wachs">
        <div class="lk-titel" id="ls-titel"></div>
        <div class="blass klein"><span id="ls-datum"></span> · <button class="linkbtn" data-akt="thema">✎ Thema/Datum</button></div>
      </div>
      <span class="chip" id="ls-online"></span>
      <div class="reihe">
        <button class="rand klein" data-akt="anonym" id="ls-anonym"></button>
        <button class="rand klein" data-akt="beamer">📽 Beitritt</button>
        <button class="gelb klein" data-akt="ende" id="ls-ende"></button>
      </div>
    </div>
    <div id="ls-banner"></div>
    <div class="segment live-tabs" id="ls-tabs">
      <button data-akt="tab" data-t="live">📣 Live <span id="ls-haende"></span></button>
      <button data-akt="tab" data-t="chat">📥 Eingang <span id="ls-neu"></span></button>
      <button data-akt="tab" data-t="klasse">👥 Klasse</button>
    </div>
    <div class="lraster" id="live">
      <div class="panel" id="p-live">
        <div class="box analle">
          <div class="box-kopf"><h3>📣 An alle</h3><span class="blass klein">jede:r sieht es einzeln · Antworten kommen in den Eingang</span></div>
          <form id="aa-form" class="aa-form">
            <textarea id="aa-text" rows="2" maxlength="2000" placeholder="Aufgabe oder Frage an alle, z. B. „Lest S. 12 und schreibt mir eure Meinung.“"></textarea>
            <button type="submit" class="gelb">📣 Senden</button>
          </form>
          <div id="aa-liste" class="liste"></div>
        </div>
        <div id="meldeliste"></div>
        <div id="buehne"></div>
        <div class="box">
          <div class="box-kopf"><h3>❓ Abstimmung / Frage</h3><span class="blass klein">alle tippen – wird automatisch ausgewertet</span></div>
          <div class="schnell-gitter">
            <button class="zweit" data-akt="schnell" data-v="abcd">A–D<small>4 Antworten</small></button>
            <button class="zweit" data-akt="schnell" data-v="abc">A–C<small>3 Antworten</small></button>
            <button class="zweit" data-akt="schnell" data-v="ab">A / B<small>2 Antworten</small></button>
            <button class="zweit" data-akt="schnell" data-v="janein">Ja / Nein</button>
            <button class="zweit" data-akt="schnell" data-v="rf">Richtig / Falsch</button>
            <button class="zweit" data-akt="schnell" data-v="text">Freitext<small>schreiben</small></button>
          </div>
          <button class="rand voll luft" data-akt="neu">✎ Frage mit Text &amp; Lösung vorbereiten …</button>
          <div id="fragen-liste" class="liste luft"></div>
        </div>
      </div>
      <div class="panel" id="p-chat">
        <div class="box">
          <div class="box-kopf"><h3>📥 Eingang – nur du siehst das</h3>
            <div class="segment" id="chat-filter" style="padding:3px">
              <button data-akt="filter" data-v="alle">Alle</button><button data-akt="filter" data-v="meldung">Meldungen</button><button data-akt="filter" data-v="offen">ohne Rückm.</button>
            </div></div>
          <div id="chat-filter-info"></div>
          <div class="chatliste" id="chatliste"></div>
        </div>
      </div>
      <div class="panel" id="p-klasse">
        <div class="box">
          <div class="box-kopf"><h3>👥 Klasse heute</h3>
            <div class="segment" style="padding:3px"><button data-akt="sort" data-v="name">A–Z</button><button data-akt="sort" data-v="meldungen">✋</button><button data-akt="sort" data-v="sterne">⭐</button><button data-akt="sort" data-v="minus">−</button></div></div>
          <div class="hinweis" style="margin:-4px 0 8px">⭐ / ⭐⭐ = Stern für einen mündlichen Beitrag ohne Meldung · − = Minuspunkt (z. B. Störung). Jeder Klick lässt sich rückgängig machen.</div>
          <div id="klasse"></div>
        </div>
      </div>
    </div>`;
  v.onclick = liveKlick;
  $('#aa-form').onsubmit = async e => {
    e.preventDefault();
    const t = $('#aa-text').value.trim(); if (!t) return;
    const btn = $('#aa-form button'); btn.disabled = true;
    try {
      await rpc('dm_l_nachricht', { p_token: token, p_stunde: S.id, p_text: t, p_an: null, p_bezug: null });
      $('#aa-text').value = ''; toast('📣 An alle gesendet'); await liveTick();
    } catch (err) { toast(err.message, true); }
    btn.disabled = false;
  };
  $('#chatliste').addEventListener('scroll', () => {
    const c = $('#chatliste');
    if (c.scrollHeight - c.scrollTop - c.clientHeight < 40) { $('#ls-neu').textContent = ''; const r = $('#runter'); if (r) r.remove(); }
  });
}

function zeichneLive() {
  const D = S.D, alle = liste();
  const zeilen = zeilenFuer(D, alle);
  const online = zeilen.filter(z => z.online).length;
  const haende = alle.filter(b => b.h === 'oben');
  $('#v-stunde').classList.toggle('anonym', anonym);
  $('#ls-anonym').textContent = anonym ? '👁 Namen zeigen' : '🙈 Namen verbergen';
  $('#ls-titel').textContent = D.kurs.klasse + ' · ' + D.kurs.name + (D.stunde.titel ? ' · ' + D.stunde.titel : '');
  $('#ls-datum').textContent = datumMittel(D.stunde.datum);
  $('#ls-online').className = 'chip ' + (online ? 'ok' : 'grau');
  $('#ls-online').innerHTML = `<span class="punkt ${online ? 'on' : ''}"></span> ${online} online · ${D.lernende.length} in der Klasse`;
  $('#ls-haende').textContent = haende.length ? '✋' + haende.length : '';
  const gesp = gespeichert();
  $('#ls-ende').innerHTML = gesp ? 'Zum Protokoll →' : 'Stunde beenden →';
  let banner = '';
  if (gesp) banner = `<div class="warn" style="margin:0 0 12px">Diese Stunde ist gespeichert. Melden und Schreiben sind erst nach dem Öffnen wieder möglich.
      <div class="reihe luft"><button class="klein" data-akt="oeffnen">Stunde wieder öffnen</button></div></div>`;
  else if (D.stunde.datum > D.heute) banner = `<div class="info" style="margin:0 0 12px">📅 Vorbereitet für ${datumLang(D.stunde.datum)} – die Lernenden sehen die Stunde erst an diesem Tag.</div>`;
  else if (D.stunde.datum < D.heute) banner = `<div class="warn" style="margin:0 0 12px">Diese Stunde ist vom ${datumLang(D.stunde.datum)} – die Lernenden sehen sie nicht mehr. Bitte beenden.</div>`;
  $('#ls-banner').innerHTML = banner;

  const live = $('#live'); live.dataset.tab = S.tab; live.dataset.rechts = S.rechts;
  $$('#ls-tabs button').forEach(b => b.classList.toggle('aktiv', b.dataset.t === S.tab || (S.tab === 'live' && b.dataset.t === S.rechts && innerWidth >= 820)));
  $$('#chat-filter button').forEach(b => b.classList.toggle('aktiv', b.dataset.v === S.filter));
  $$('#p-klasse .segment button').forEach(b => b.classList.toggle('aktiv', b.dataset.v === S.sort));

  zeichneAnAlle(alle);
  zeichneMeldeliste(alle, zeilen);
  const f = aktuelleFrage();
  const sig = JSON.stringify([D.fragen, D.anwesenheit, S.stand, S.sel, anonym, D.lernende.length, S.sort, f && f.id, D.stunde, alle.length]);
  if (sig !== S.sig) {
    S.sig = sig;
    zeichneBuehne(f, zeilen, alle);
    zeichneFragenListe(f, alle);
    zeichneKlasse(zeilen, f);
  }
  zeichneChat(alle);
}

function zeichneAnAlle(alle) {
  const { bcs, map } = antwortenAufAlle(alle);
  const sig = JSON.stringify(bcs.map(n => [n.id, (map.get(n.id) || []).length]));
  if (sig === S.aaSig) return;
  S.aaSig = sig;
  const da = S.D.lernende.length;
  $('#aa-liste').innerHTML = bcs.slice().reverse().slice(0, 4).map(n => {
    const anz = new Set((map.get(n.id) || []).map(b => b.l)).size;
    return `<div class="aa-eintrag" data-akt="filter" data-v="bc:${n.id}">
      <div class="wachs"><div class="aa-text">${esc(n.t)}</div><div class="sub">${uhrzeit(n.e)}</div></div>
      <span class="chip ${anz ? 'ok' : 'grau'}">${anz}/${da} geantwortet</span></div>`;
  }).join('') + (bcs.length > 4 ? `<div class="blass klein">… und ${bcs.length - 4} frühere (im Protokoll)</div>` : '');
}

function zeichneMeldeliste(alle, zeilen) {
  const box = $('#meldeliste');
  const z = new Map(zeilen.map(r => [r.id, r]));
  const dranHeute = id => alle.filter(b => b.l === id && b.h === 'dran').length;
  const oben = alle.filter(b => b.h === 'oben').sort((a, b) => a.e < b.e ? -1 : 1);
  const zuletzt = alle.filter(b => b.h === 'dran').sort((a, b) => (a.d || '') < (b.d || '') ? 1 : -1).slice(0, 3);
  const sig = JSON.stringify([oben.map(b => [b.id, b.nr]), zuletzt.map(b => [b.id, b.p, b.g, b.nr]), anonym, gespeichert(),
    [...new Set([...oben, ...zuletzt].map(b => b.l))].map(id => { const r = z.get(id) || {}; return [id, r.me, r.p, dranHeute(id)]; })]);
  if (sig === S.meldeSig) { $$('[data-seit]', box).forEach(el => el.textContent = zeitSeit(el.dataset.seit)); return; }
  S.meldeSig = sig;
  const zeile = (b, i, art) => {
    const r = z.get(b.l) || { me: 0, p: 0 };
    return `<div class="mz ${art}">
      ${art === 'oben' ? `<span class="mz-nr">${i + 1}</span>` : ''}
      ${ava(b.l)}
      <div class="wachs"><b>${nm(name(b.l))}</b>
        <div class="sub">${art === 'oben' ? `wartet <span data-seit="${b.e}">${zeitSeit(b.e)}</span> · ` : 'drangenommen ' + uhrzeit(b.d) + ' · '}${r.me} ✋ heute${r.p ? ' · ' + r.p + ' ⭐' : ''}${art === 'oben' ? ' · ' + dranHeute(b.l) + '× dran' : ''}</div></div>
      ${art === 'oben'
        ? `<button class="gelb" data-akt="dran" data-b="${b.id}">🎤 Dran</button><button class="zweit icon" data-akt="runter" data-b="${b.id}" title="Hand runter">✕</button>`
        : rueckKnoepfe(b)}
    </div>`;
  };
  box.innerHTML = `<div class="box meldebox ${oben.length ? 'aktiv' : ''}">
    <div class="box-kopf"><h3>✋ Meldungen ${oben.length ? `<span class="chip live">${oben.length}</span>` : ''}</h3>
      ${oben.length ? `<div class="reihe"><button class="rand klein" data-akt="zufall" title="Zufällig – bevorzugt, wer heute seltener dran war">🎲 Zufall</button>
        <button class="zweit klein" data-akt="alle-runter">Alle runter</button></div>` : ''}</div>
    ${oben.length ? oben.map((b, i) => zeile(b, i, 'oben')).join('') : `<div class="blass klein">${gespeichert() ? 'Stunde gespeichert.' : 'Gerade meldet sich niemand. Die Lernenden tippen auf „✋ Melden“.'}</div>`}
    ${zuletzt.length ? `<div class="mz-trenner">Zuletzt dran – Rückmeldung mit einem Klick:</div>${zuletzt.map(b => zeile(b, 0, 'dran')).join('')}` : ''}
  </div>`;
}

function zeichneBuehne(f, zeilen, alle) {
  const box = $('#buehne');
  if (!f) { box.innerHTML = ''; return; }
  const st = frageStat(f, alle);
  const da = zeilen.filter(z => z.da);
  const offen = f.status === 'offen';
  const statusChip = offen ? '<span class="chip live">läuft</span>' : f.status === 'geplant' ? '<span class="chip grau">geplant</span>' : '<span class="chip">geschlossen</span>';
  const bezug = Math.max(da.length, st.ant.length);
  const pctAnt = bezug ? Math.round(st.ant.length / bezug * 100) : 0;
  let inhalt = '';
  if (f.typ === 'auswahl') {
    const lang = f.optionen.some(o => o.k.length > 2);
    inhalt = `<div class="b-opts">` + f.optionen.map((o, i) => {
      const l = st.pro.get(o.k) || [];
      const pct = st.ant.length ? Math.round(l.length / st.ant.length * 100) : 0;
      const ri = f.richtig.includes(o.k);
      return `<div class="b-opt o${i % 6}">
        <button class="okey-btn o${i % 6} ${lang ? 'lang' : ''} ${ri ? 'ist-richtig' : ''}" data-akt="richtig" data-f="${f.id}" data-k="${esc(o.k)}" title="Als richtig markieren">${esc(o.k)}</button>
        <div class="wachs">
          <div class="b-opt-kopf"><span class="ot">${esc(o.t || '')}</span>${ri ? '<span class="chip ok">✓ richtig</span>' : ''}
            <span class="b-zahl">${l.length} · ${pct} %</span></div>
          <div class="balken"><div style="width:${pct}%"></div></div>
          ${l.length ? `<div class="namen">${l.map(b => `<span>${esc(name(b.l))}</span>`).join('')}</div>` : ''}
        </div></div>`;
    }).join('') + `</div>`;
    inhalt += f.richtig.length ? `<div class="hinweis">Richtige Antwort ändern: auf den Buchstaben tippen – alles wird neu ausgewertet.</div>`
      : f.status !== 'geplant' ? `<div class="warn">👉 Tippe auf die richtige Antwort (${esc(f.optionen.map(o => o.k).join(' / '))}) – oder lass es offen, wenn es eine Meinungsumfrage ist.</div>` : '';
  } else {
    inhalt = (f.loesungen.length ? `<div class="info">Musterlösung: <b>${esc(f.loesungen.join(' / '))}</b> – passende Antworten zählen automatisch als richtig.</div>`
        : `<div class="info">Offene Frage: nichts ist falsch. Gute Antworten mit ⭐ belohnen, ✓ = gesehen.</div>`)
      + `<div class="liste luft">${st.ant.length ? st.ant.map(b => msgHtml(b, { kompakt: true })).join('') : '<div class="blass">Noch keine Antworten.</div>'}</div>`;
  }
  const fehlen = offen ? da.filter(z => !alle.some(b => b.f === f.id && b.l === z.id)) : [];
  const knoepfe = gespeichert() ? '' : offen
    ? `<button class="rand" data-akt="schliessen" data-f="${f.id}">■ Schließen</button>${bewertbar(f) ? `<button data-akt="aufloesen" data-f="${f.id}">Schließen &amp; Lösung zeigen</button>` : ''}`
    : f.status === 'geplant'
      ? `<button class="gelb gross" data-akt="starten" data-f="${f.id}">▶ Frage starten</button>`
      : `${f.aufgeloest ? `<button class="rand" data-akt="verbergen" data-f="${f.id}">Lösung verbergen</button>` : bewertbar(f) ? `<button data-akt="aufloesen" data-f="${f.id}">Lösung zeigen</button>` : ''}
         <button class="rand" data-akt="starten" data-f="${f.id}">↺ Wieder öffnen</button>`;
  box.innerHTML = `<div class="buehne ${offen ? 'offen' : ''}">
    <div class="b-kopf"><span class="b-nr">Frage ${f.nr}</span>${statusChip}<span class="chip grau">${esc(frageArt(f))}</span>
      ${Number(f.gewicht) !== 1 ? `<span class="chip blau">×${zahl(f.gewicht)}</span>` : ''}
      ${f.aufgeloest ? '<span class="chip ok">Lösung sichtbar</span>' : ''}
      <span style="flex:1"></span>
      <button class="zweit icon" data-akt="bearbeiten" data-f="${f.id}" title="Bearbeiten">✎</button>
      <button class="zweit icon" data-akt="loeschen" data-f="${f.id}" title="Löschen">🗑</button></div>
    ${f.text ? `<div class="b-text">${esc(f.text)}</div>` : '<div class="blass" style="margin-top:6px">🗣️ mündlich gestellt</div>'}
    ${f.status !== 'geplant' ? `<div class="fortschritt"><span>${st.ant.length} von ${bezug} geantwortet</span><div class="bar"><div style="width:${pctAnt}%"></div></div><span>${pctAnt} %</span></div>` : ''}
    ${inhalt}
    ${st.ant.length && bewertbar(f) ? `<div class="stat-reihe"><span class="chip ok">✓ ${st.r}</span><span class="chip bad">✗ ${st.x}</span><span class="chip blau">${pz(st.quote)} richtig</span></div>` : ''}
    ${fehlen.length ? `<div class="fehlen">Noch keine Antwort (${fehlen.length}): ${fehlen.map(z => `<b>${nm(z.name)}</b>`).join(', ')}</div>` : ''}
    <div class="reihe luft">${knoepfe}</div>
  </div>`;
}

function zeichneFragenListe(akt, alle) {
  $('#fragen-liste').innerHTML = S.D.fragen.slice().reverse().map(f => {
    const st = frageStat(f, alle);
    const rechts = f.status === 'offen' ? '<span class="chip live">läuft</span>'
      : f.status === 'geplant' ? (gespeichert() ? '<span class="chip grau">geplant</span>' : `<button class="gelb klein" data-akt="starten" data-f="${f.id}">▶ Start</button>`)
      : `<span class="chip ${st.quote == null ? 'grau' : st.quote >= .67 ? 'ok' : st.quote >= .34 ? 'half' : 'bad'}">${st.ant.length} Antw.${st.quote == null ? '' : ' · ' + pz(st.quote)}</span>`;
    return `<div class="fz ${akt && akt.id === f.id ? 'aktiv' : ''}" data-akt="sel" data-f="${f.id}">
      <span class="fz-nr">F${f.nr}</span><span class="wachs"><b>${esc(frageArt(f))}</b> ${f.text ? '· ' + esc(f.text) : ''}</span>${rechts}</div>`;
  }).join('');
}

function zeichneChat(alle) {
  const { bcs, map } = antwortenAufAlle(alle);
  let l = alle.filter(b => b.art === 'text' || b.art === 'hand' || b.art === 'lehrer');
  let info = '';
  if (S.filter === 'meldung') l = l.filter(b => b.art === 'text' || b.art === 'hand');
  if (S.filter === 'offen') l = l.filter(b => (b.art === 'text' || b.art === 'hand') && rueckWert(b) === 0);
  if (S.filter.startsWith('bc:')) {
    const id = S.filter.slice(3), n = bcs.find(x => x.id === id);
    l = map.get(id) || [];
    info = n ? `<div class="filter-info">${anAlleHtml(n)}<button class="linkbtn klein" data-akt="filter" data-v="alle">× Filter aufheben</button></div>` : '';
  }
  const items = l.map(b => ({ e: b.e, b }));
  if (S.filter === 'alle') bcs.forEach(n => items.push({ e: n.e, n }));
  items.sort((x, y) => x.e < y.e ? -1 : x.e > y.e ? 1 : 0);
  const sig = JSON.stringify([items.map(x => x.b ? [x.b.id, x.b.nr] : x.n.id), anonym, S.filter, (S.D.nachrichten || []).length]);
  if (sig === S.chatSig) return;
  S.chatSig = sig;
  $('#chat-filter-info').innerHTML = info;
  const c = $('#chatliste');
  const unten = c.scrollHeight - c.scrollTop - c.clientHeight < 60;
  const alt = c.scrollTop;
  const key = b => b.id + ':' + b.a + ':' + b.h;
  const neue = S.erstesMal ? 0 : l.filter(b => !S.gesehen.has(key(b))).length;
  c.innerHTML = items.length ? items.map(x => x.b ? msgHtml(x.b) : anAlleHtml(x.n, new Set((map.get(x.n.id) || []).map(b => b.l)).size)).join('')
    : `<div class="blass mitte" style="margin:auto;padding:20px">${S.filter === 'offen' ? 'Alles hat eine Rückmeldung 👍' : 'Noch nichts angekommen.'}<br><span class="klein">Hier erscheint alles, was die Lernenden melden oder schreiben – nur für dich.</span></div>`;
  for (const b of alle) S.gesehen.add(key(b));
  if (unten || S.erstesMal) c.scrollTop = c.scrollHeight;
  else {
    c.scrollTop = alt;
    if (neue) {
      const r = document.createElement('button'); r.className = 'runter'; r.id = 'runter'; r.textContent = '↓ ' + neue + ' neu';
      r.onclick = () => { c.scrollTop = c.scrollHeight; r.remove(); };
      c.appendChild(r);
    }
  }
  if (neue && S.tab !== 'chat' && innerWidth < 820) $('#ls-neu').textContent = '•';
}

function zeichneKlasse(zeilen, f) {
  const z = zeilen.slice().sort((a, b) => {
    if (a.da !== b.da) return a.da ? -1 : 1;
    if (S.sort === 'meldungen') return b.me - a.me || b.p - a.p || a.name.localeCompare(b.name, 'de');
    if (S.sort === 'sterne') return b.p - a.p || b.me - a.me || a.name.localeCompare(b.name, 'de');
    if (S.sort === 'minus') return (b.mi || 0) - (a.mi || 0) || a.name.localeCompare(b.name, 'de');
    return a.name.localeCompare(b.name, 'de');
  });
  const anw = zeilen.filter(r => r.da);
  const schnitt = anw.length ? anw.reduce((s, r) => s + r.me, 0) / anw.length : 0;
  $('#klasse').innerHTML = (anw.length ? `<div class="klasse-schnitt">Ø ${zahl(schnitt)} Meldungen pro Person · ${anw.filter(r => r.me === 0).length} noch ohne Meldung</div>` : '') +
    (z.length ? z.map(r => {
      let akt = '';
      if (f && f.status !== 'geplant' && r.da) {
        const b = [...S.beitraege.values()].find(x => x.f === f.id && x.l === r.id);
        akt = !b ? '<span class="blass">–</span>' : !bewertbar(f) || b.b == null ? '<span style="color:var(--blue)">•</span>'
          : Number(b.b) >= 1 ? '<span style="color:var(--ok)">✓</span>' : '<span style="color:var(--bad)">✗</span>';
      }
      return `<div class="kz ${r.da ? '' : 'fehlt'}">
        <span class="punkt ${r.online ? 'on' : ''}"></span>
        <div class="wachs"><b>${nm(r.name)}</b>${r.da && r.me === 0 ? ' <span class="chip grau">still</span>' : ''}
          <div class="sub">${r.da ? `✋ ${r.me}${r.pn || r.sn ? ` · ⭐ ${r.pn + r.sn}` : ''}${r.gn ? ` · ✓ ${r.gn}` : ''}${r.oh ? ` · ${r.oh} ohne Rückm.` : ''}${r.mi ? ` · <span class="minus-text">− ${r.mi}</span>` : ''}${r.fa ? ` · Fragen ${r.fm ? zahl(r.fp) + '/' + zahl(r.fm) : r.fa}` : ''}` : 'nicht da'}</div></div>
        ${akt ? `<span class="kz-akt" title="aktuelle Frage">${akt}</span>` : ''}
        ${r.da && !gespeichert() ? `<div class="rk"><button class="rkb stern" data-akt="sterndirekt" data-l="${r.id}" data-v="1" title="Stern für mündlichen Beitrag">⭐</button><button class="rkb stern" data-akt="sterndirekt" data-l="${r.id}" data-v="2" title="Superstern">⭐⭐</button><button class="rkb minus" data-akt="minus" data-l="${r.id}" title="Minuspunkt (z. B. Störung)">−</button></div>` : ''}
      </div>`;
    }).join('') : '<div class="blass">Noch keine Lernenden in der Klasse.</div>');
}

// ---------- Aktionen in der Live-Ansicht ----------
const SCHNELL = { abcd: ['A', 'B', 'C', 'D'], abc: ['A', 'B', 'C'], ab: ['A', 'B'], janein: ['Ja', 'Nein'], rf: ['Richtig', 'Falsch'] };
async function frageSpeichern(f, daten, starten) {
  const r = await rpc('dm_l_frage_speichern', { p_token: token, p_stunde: S.id, p_frage: f ? f.id : null,
    p_typ: daten.typ, p_text: daten.text || null, p_optionen: daten.optionen || [], p_richtig: daten.richtig || [],
    p_loesungen: daten.loesungen || [], p_gewicht: daten.gewicht ?? 1, p_starten: !!starten });
  return r.id;
}
async function liveKlick(e) {
  const b = e.target.closest('[data-akt]'); if (!b) return;
  const a = b.dataset.akt, fid = b.dataset.f;
  const f = fid ? S.D.fragen.find(x => x.id === fid) : null;
  try {
    if (a === 'tab') { S.tab = b.dataset.t; if (S.tab !== 'live') S.rechts = S.tab; if (S.tab === 'chat') $('#ls-neu').textContent = ''; S.sig = ''; zeichneLive(); return; }
    if (a === 'filter') { S.filter = b.dataset.v; S.chatSig = ''; if (S.filter.startsWith('bc:')) { S.tab = 'chat'; S.rechts = 'chat'; } zeichneLive(); return; }
    if (a === 'sort') { S.sort = b.dataset.v; S.sig = ''; zeichneLive(); return; }
    if (a === 'anonym') { anonym = !anonym; localStorage.setItem('dm_anonym', anonym ? '1' : '0'); S.sig = ''; S.chatSig = ''; S.meldeSig = ''; zeichneLive(); return; }
    if (a === 'beamer') { beamer(S.D.kurs.klasse, S.D.kurs.code); return; }
    if (a === 'ende') { location.hash = (gespeichert() ? '#/protokoll/' : '#/auswertung/') + S.id; return; }
    if (a === 'sel') { S.sel = fid; S.sig = ''; zeichneLive(); return; }
    if (await gemeinsameAktion(a, b)) { zeichneLive(); await liveTick(); return; }
    if (a === 'thema') {
      const r = await dialog({ titel: 'Thema & Datum', ok: 'Speichern', felder: [
        { label: 'Thema', wert: S.D.stunde.titel || '', platzhalter: 'optional' }, { label: 'Datum', typ: 'date', wert: S.D.stunde.datum }] });
      if (!r) return;
      await rpc('dm_l_stunde_aktion', { p_token: token, p_stunde: S.id, p_aktion: 'aendern', p_titel: r[0], p_datum: r[1] || null });
      S.D.stunde.titel = r[0]; if (r[1]) S.D.stunde.datum = r[1]; S.sig = ''; zeichneLive(); return;
    }
    if (a === 'oeffnen') { await rpc('dm_l_stunde_aktion', { p_token: token, p_stunde: S.id, p_aktion: 'oeffnen' }); S.D.stunde.status = 'offen'; toast('Stunde wieder geöffnet'); }
    if (a === 'dran' || a === 'runter') {
      const bt = S.beitraege.get(b.dataset.b);
      if (bt) { bt.h = a; if (a === 'dran') bt.d = new Date().toISOString(); S.meldeSig = ''; zeichneLive(); }
      await rpc('dm_l_hand', { p_token: token, p_stunde: S.id, p_beitrag: b.dataset.b, p_aktion: a });
      if (a === 'dran' && bt) toast('🎤 ' + (anonym ? 'Jemand' : name(bt.l)) + ' ist dran');
    }
    if (a === 'alle-runter') await rpc('dm_l_hand', { p_token: token, p_stunde: S.id, p_beitrag: null, p_aktion: 'alle_runter' });
    if (a === 'zufall') {
      const alle = liste();
      const oben = alle.filter(x => x.h === 'oben');
      if (!oben.length) return;
      const dran = id => alle.filter(x => x.l === id && x.h === 'dran').length;
      const min = Math.min(...oben.map(x => dran(x.l)));
      const kand = oben.filter(x => dran(x.l) === min);
      const wahl = kand[Math.floor(Math.random() * kand.length)];
      wahl.h = 'dran'; wahl.d = new Date().toISOString(); S.meldeSig = ''; zeichneLive();
      await rpc('dm_l_hand', { p_token: token, p_stunde: S.id, p_beitrag: wahl.id, p_aktion: 'dran' });
      toast('🎲 ' + (anonym ? 'Jemand' : name(wahl.l)) + ' ist dran');
    }
    if (a === 'sterndirekt') {
      const v = Number(b.dataset.v), lid = b.dataset.l;
      const r = await rpc('dm_l_plus_direkt', { p_token: token, p_stunde: S.id, p_lernender: lid, p_plus: v });
      toastRueck(`${v === 2 ? '⭐⭐ Superstern' : '⭐ Stern'} für ${anonym ? 'diese Person' : name(lid)}`, async () => {
        try { await rpc('dm_l_rueckmeldung', { p_token: token, p_beitrag: r.id, p_wert: 0 }); S.beitraege.delete(r.id); await liveTick(); } catch (err) { toast(err.message, true); }
      });
    }
    if (a === 'minus') {
      const lid = b.dataset.l;
      const r = await rpc('dm_l_minus', { p_token: token, p_stunde: S.id, p_lernender: lid });
      toastRueck(`− Minuspunkt für ${anonym ? 'diese Person' : name(lid)}`, async () => {
        try { await rpc('dm_l_rueckmeldung', { p_token: token, p_beitrag: r.id, p_wert: 0 }); S.beitraege.delete(r.id); S.sig = ''; await liveTick(); } catch (err) { toast(err.message, true); }
      });
    }
    if (a === 'schnell') {
      const v = b.dataset.v;
      const daten = v === 'text' ? { typ: 'text' } : { typ: 'auswahl', optionen: SCHNELL[v].map(k => ({ k })) };
      b.disabled = true;
      await frageSpeichern(null, daten, true);
      b.disabled = false; S.sel = null;
      toast(v === 'text' ? 'Freitext-Frage läuft' : 'Frage läuft – tippe danach auf die richtige Antwort');
    }
    if (a === 'neu' || a === 'bearbeiten') {
      const r = await frageEditor(a === 'bearbeiten' ? f : null);
      if (!r) return;
      await frageSpeichern(a === 'bearbeiten' ? f : null, r, r.starten);
      if (r.starten) S.sel = null;
      toast(r.starten ? 'Frage gestartet' : 'Gespeichert ✓');
    }
    if (['starten', 'schliessen', 'aufloesen', 'verbergen'].includes(a)) {
      await rpc('dm_l_frage_aktion', { p_token: token, p_frage: fid, p_aktion: a });
      if (a === 'starten') S.sel = null;
    }
    if (a === 'loeschen') {
      const n = frageStat(f, liste()).ant.length;
      if (!await dialog({ titel: `Frage ${f.nr} löschen?`, text: n ? `Auch die ${n} Antworten werden gelöscht.` : '', ok: 'Löschen', gefahr: true })) return;
      await rpc('dm_l_frage_aktion', { p_token: token, p_frage: fid, p_aktion: 'loeschen' });
      if (S.sel === fid) S.sel = null;
    }
    if (a === 'richtig') {
      const k = b.dataset.k;
      const r = new Set(f.richtig); r.has(k) ? r.delete(k) : r.add(k);
      f.richtig = [...r]; S.sig = ''; zeichneLive();
      await frageSpeichern(f, { typ: f.typ, text: f.text, optionen: f.optionen, richtig: f.richtig, loesungen: f.loesungen, gewicht: f.gewicht }, false);
    }
    await liveTick();
  } catch (err) { toast(err.message, true); b.disabled = false; try { await liveTick(); } catch (e2) {} }
}

// ---------- Frage-Editor ----------
function frageEditor(f) {
  return new Promise(resolve => {
    let art = 'abcd', anzahl = 4, gewicht = 1;
    const texte = {}; let richtig = new Set();
    if (f) {
      const k = f.optionen.map(o => o.k).join('|');
      art = f.typ === 'text' ? 'text' : k === 'Ja|Nein' ? 'janein' : k === 'Richtig|Falsch' ? 'rf' : 'abcd';
      if (art === 'abcd') anzahl = f.optionen.length;
      f.optionen.forEach(o => texte[o.k] = o.t || '');
      richtig = new Set(f.richtig); gewicht = Number(f.gewicht);
    }
    let fragText = f ? (f.text || '') : '', loes = f ? f.loesungen.join('\n') : '';
    const keys = () => art === 'janein' ? ['Ja', 'Nein'] : art === 'rf' ? ['Richtig', 'Falsch'] : 'ABCDEF'.slice(0, anzahl).split('');
    const hg = document.createElement('div'); hg.className = 'dialog-hg';
    let gerendert = false;
    function sichern() {
      const t = $('#fe-text', hg); if (t) fragText = t.value;
      const l = $('#fe-loes', hg); if (l) loes = l.value;
      $$('[data-ot]', hg).forEach(i => texte[i.dataset.ot] = i.value);
    }
    function render() {
      const ks = keys();
      richtig = new Set([...richtig].filter(k => ks.includes(k)));
      hg.innerHTML = `<div class="dialog breit ${gerendert ? 'still' : ''}" role="dialog" aria-modal="true">
        <h2>${f ? `Frage ${f.nr} bearbeiten` : 'Neue Frage'}</h2>
        <label>Art</label>
        <div class="segment">${[['abcd', 'A–D Auswahl'], ['janein', 'Ja / Nein'], ['rf', 'Richtig / Falsch'], ['text', 'Freitext']].map(([v, t]) =>
          `<button data-art="${v}" class="${art === v ? 'aktiv' : ''}">${t}</button>`).join('')}</div>
        <label for="fe-text">Fragetext <span class="blass" style="font-weight:400">(optional – sonst mündlich stellen)</span></label>
        <textarea id="fe-text" maxlength="1000" placeholder="z. B. Which statement fits the text best?">${esc(fragText)}</textarea>
        ${art === 'text' ? `
          <label for="fe-loes">Musterlösung(en) <span class="blass" style="font-weight:400">(optional, eine pro Zeile)</span></label>
          <textarea id="fe-loes" placeholder="London">${esc(loes)}</textarea>
          <div class="hinweis">Mit Musterlösung: passende Antworten zählen automatisch als richtig (Groß-/Kleinschreibung und Satzzeichen egal). Ohne Musterlösung: offene Frage – du gibst ✓ oder ⭐.</div>`
        : `
          ${art === 'abcd' ? `<label>Anzahl Antworten</label><div class="segment">${[2, 3, 4, 5, 6].map(n => `<button data-anz="${n}" class="${anzahl === n ? 'aktiv' : ''}">${n}</button>`).join('')}</div>` : ''}
          <label>Antworten &amp; Lösung <span class="blass" style="font-weight:400">(Text optional – richtige antippen)</span></label>
          <div class="fe-opts">${ks.map((k, i) => `<div class="fe-opt">
            <span class="okey o${i % 6}" style="min-width:${k.length > 2 ? 74 : 38}px;height:38px">${esc(k)}</span>
            ${art === 'abcd' ? `<input data-ot="${k}" maxlength="200" value="${esc(texte[k] || '')}" placeholder="Antworttext (optional)">` : '<span style="flex:1"></span>'}
            <button class="fe-r ${richtig.has(k) ? 'an' : ''}" data-r="${esc(k)}">${richtig.has(k) ? '✓ richtig' : 'richtig?'}</button></div>`).join('')}</div>
          <div class="hinweis">Ohne richtige Antwort ist es eine Umfrage – das zählt nicht in die Note.</div>`}
        <label>Gewicht</label>
        <div class="segment">${[[0.5, '½'], [1, '1×'], [2, '2×'], [3, '3×']].map(([w, t]) => `<button data-gew="${w}" class="${gewicht === w ? 'aktiv' : ''}">${t}</button>`).join('')}</div>
        <div class="reihe end" style="margin-top:20px">
          <button class="zweit" data-a="0">Abbrechen</button>
          <button class="rand" data-a="1">Speichern</button>
          ${!f || f.status !== 'offen' ? `<button class="gelb" data-a="2">▶ ${!f || f.status === 'geplant' ? 'Speichern &amp; starten' : 'Speichern &amp; wieder öffnen'}</button>` : ''}
        </div></div>`;
      gerendert = true;
    }
    hg.addEventListener('click', e => {
      if (e.target === hg) { hg.remove(); return resolve(null); }
      const t = e.target.closest('button'); if (!t) return;
      sichern();
      if (t.dataset.art) { art = t.dataset.art; render(); return; }
      if (t.dataset.anz) { anzahl = +t.dataset.anz; render(); return; }
      if (t.dataset.gew) { gewicht = +t.dataset.gew; render(); return; }
      if (t.dataset.r) { const k = t.dataset.r; richtig.has(k) ? richtig.delete(k) : richtig.add(k); render(); return; }
      if (t.dataset.a === '0') { hg.remove(); return resolve(null); }
      if (t.dataset.a) {
        const ks = keys();
        const daten = art === 'text'
          ? { typ: 'text', text: fragText, loesungen: loes.split('\n').map(s => s.trim()).filter(Boolean), gewicht }
          : { typ: 'auswahl', text: fragText, optionen: ks.map(k => ({ k, t: art === 'abcd' ? (texte[k] || '') : '' })), richtig: [...richtig], gewicht };
        daten.starten = t.dataset.a === '2';
        hg.remove(); resolve(daten);
      }
    });
    render();
    document.body.appendChild(hg);
  });
}

// ================= Protokoll einer Stunde (Chat-Aufzeichnung + Statistik) =================
async function ansichtProtokoll(id, behalten) {
  const d = await rpc('dm_l_stunde', { p_token: token, p_stunde: id, p_seit: 0 });
  const person = behalten && S && S.protokoll && S.id === id ? S.person : '';
  S = { id, D: d, beitraege: new Map(d.beitraege.map(b => [b.id, b])), stand: d.stand, gesehen: new Set(), erstesMal: true, protokoll: true, person };
  setPfad(pfadFach(d.kurs, datumKurz(d.stunde.datum)));
  zeige('v-auswertung');
  zeichneProtokoll(behalten);
}
function zeichneProtokoll(behalten) {
  const d = S.D, alle = liste();
  const zeilen = zeilenFuer(d, alle);
  const noten = new Map((d.noten || []).map(n => [n.id, n]));
  const anw = zeilen.filter(r => r.da);
  const sum = k => anw.reduce((x, r) => x + Number(r[k] || 0), 0);
  const laeuft = d.stunde.status === 'offen' && d.stunde.datum === d.heute;
  const { bcs, map } = antwortenAufAlle(alle);
  const ev = [];
  for (const b of alle) if (b.art !== 'antwort') ev.push({ e: b.e, b });
  for (const n of bcs) ev.push({ e: n.e, n });
  for (const f of d.fragen) if (f.gestartet_am) ev.push({ e: f.gestartet_am, f });
  ev.sort((x, y) => x.e < y.e ? -1 : x.e > y.e ? 1 : 0);
  const p = S.person;
  const sichtbar = ev.filter(x => !p || (x.b && x.b.l === p) || x.n || x.f);
  const v = $('#v-auswertung');
  const vorher = behalten ? window.scrollY : 0;
  v.innerHTML = `
    <a href="#/fach/${d.kurs.id}" class="klein" style="text-decoration:none;font-weight:700;color:var(--muted)">← ${esc(d.kurs.name)} · alle Stunden</a>
    <div class="reihe zw" style="margin:6px 0 14px">
      <div><h1>${esc(datumLang(d.stunde.datum))}</h1><div class="blass">${esc(d.kurs.klasse)} · ${esc(d.kurs.name)}${d.stunde.titel ? ' · ' + esc(d.stunde.titel) : ''}</div></div>
      <div class="reihe nodruck">
        ${laeuft ? `<a href="#/stunde/${d.stunde.id}"><button class="gelb">▶ Live öffnen</button></a>` : ''}
        <a href="#/auswertung/${d.stunde.id}"><button class="rand">${d.stunde.status === 'gespeichert' ? '📝 Tagesnoten' : '📝 Tagesnoten &amp; speichern'}</button></a>
        <button class="zweit" data-akt="drucken">🖨</button>
      </div>
    </div>
    <div class="kpi-reihe">
      <div class="kpi"><b>${anw.length}</b><span>anwesend</span></div>
      <div class="kpi"><b>${sum('ei')}</b><span>Einträge (✋ ${sum('me')} gezählte Meldungen)</span></div>
      <div class="kpi"><b>${sum('pn') + sum('sn')}</b><span>⭐ Sterne (${sum('sn')}× ⭐⭐)</span></div>
      <div class="kpi"><b>${sum('gn')}</b><span>✓ gesehen</span></div>
      <div class="kpi"><b>${sum('oh')}</b><span>ohne Rückmeldung</span></div>
      <div class="kpi"><b>${sum('mi')}</b><span>− Minuspunkte</span></div>
    </div>
    <div class="tab-wrap">
      <table class="daten karten">
        <thead><tr><th class="name">Name</th><th>Da</th><th>✋ Meldungen</th><th>⭐</th><th>⭐⭐</th><th>✓</th><th>ohne Rückm.</th><th>−</th><th>❓ Fragen</th><th>Tagesnote</th></tr></thead>
        <tbody>${zeilen.map(r => `<tr class="${r.da ? '' : 'aus'} ${p === r.id ? 'gewaehlt' : ''}">
          <td class="name"><button class="linkbtn" data-akt="person" data-l="${r.id}">${esc(r.name)}</button></td>
          <td data-l="Anwesend">${r.da ? '✓' : '–'}</td>
          <td class="zahl" data-l="Meldungen">${r.me}${r.ei > r.me ? ` <span class="blass klein">(${r.ei} Einträge)</span>` : ''}</td>
          <td class="zahl" data-l="⭐">${r.pn || ''}</td><td class="zahl" data-l="⭐⭐">${r.sn || ''}</td>
          <td class="zahl" data-l="✓ gesehen">${r.gn || ''}</td><td class="zahl" data-l="ohne Rückmeldung">${r.oh || ''}</td>
          <td class="zahl" data-l="Minuspunkte">${r.mi || ''}</td>
          <td class="zahl" data-l="Fragen">${r.F == null ? '–' : `${zahl(r.fp)}/${zahl(r.fm)}`}</td>
          <td data-l="Tagesnote">${noten.get(r.id) && noten.get(r.id).note ? `<span class="nb">${esc(noten.get(r.id).note)}</span>` : '<span class="blass">–</span>'}</td>
        </tr>`).join('')}</tbody>
      </table>
    </div>
    <div class="karte luft">
      <div class="reihe zw"><h2 style="margin:0">💬 Verlauf der Stunde</h2>
        <select id="pr-person" style="max-width:240px"><option value="">Alle Lernenden</option>${zeilen.filter(r => r.da).map(r => `<option value="${r.id}" ${p === r.id ? 'selected' : ''}>${esc(r.name)}</option>`).join('')}</select></div>
      <p class="blass klein" style="margin:6px 0 12px">Alles bleibt gespeichert. Rückmeldungen (✓ ⭐ ⭐⭐) kannst du auch jetzt noch geben oder ändern.</p>
      <div class="protokoll">${sichtbar.length ? sichtbar.map(x => {
        if (x.n) return anAlleHtml(x.n, new Set((map.get(x.n.id) || []).map(b => b.l)).size);
        if (x.f) {
          const st = frageStat(x.f, alle);
          const eig = p ? st.ant.filter(b => b.l === p) : st.ant;
          return `<details class="pr-frage"><summary>❓ <b>Frage ${x.f.nr}</b> · ${esc(frageArt(x.f))}${x.f.text ? ' · ' + esc(x.f.text) : ''} <span class="blass">· ${uhrzeit(x.f.gestartet_am)} · ${st.ant.length} Antworten${st.quote == null ? '' : ' · ' + pz(st.quote) + ' richtig'}</span></summary>
            <div class="liste luft">${eig.length ? eig.map(b => msgHtml(b, { protokoll: true, kompakt: true })).join('') : '<div class="blass">Keine Antworten.</div>'}</div></details>`;
        }
        return msgHtml(x.b, { protokoll: true });
      }).join('') : '<div class="blass">In dieser Stunde wurde nichts geschrieben.</div>'}</div>
    </div>`;
  if (behalten) window.scrollTo(0, vorher);
  $('#pr-person').onchange = e => { S.person = e.target.value; zeichneProtokoll(true); };
  v.onclick = async e => {
    const b = e.target.closest('[data-akt]'); if (!b) return;
    const a = b.dataset.akt;
    if (a === 'drucken') return window.print();
    if (a === 'person') { S.person = S.person === b.dataset.l ? '' : b.dataset.l; zeichneProtokoll(true); return; }
    if (a === 'filter') return;
    try {
      if (await gemeinsameAktion(a, b)) { zeichneProtokoll(true); await ansichtProtokoll(S.id, true); }
    } catch (err) { toast(err.message, true); }
  };
}

// ================= Tagesnoten einer Stunde =================
function formelText(kurs) {
  return `Vorläufiger Vorschlag: Alle starten mit der Grundnote <b>${esc(kurs.grundnote || '4')}</b>. Jeder ⭐-Punkt (⭐⭐ = 2) macht eine halbe Note besser, jeder Minuspunkt eine halbe Note schlechter – automatisch nie schlechter als 5. Wer nichts sagt, bleibt bei der Grundnote. Die eigentliche Bewertung entscheidest du.`;
}
async function ansichtAuswertung(id) {
  const d = await rpc('dm_l_stunde', { p_token: token, p_stunde: id, p_seit: 0 });
  setPfad(pfadFach(d.kurs, 'Tagesnoten'));
  zeige('v-auswertung');
  const s = d.kurs.notenschluessel;
  const alt = new Map((d.noten || []).map(n => [n.id, n]));
  const istGesp = d.stunde.status === 'gespeichert';
  const R = zeilenFuer(d, d.beitraege).map(z => {
    const n = alt.get(z.id);
    const da = n ? n.anwesend : z.da;
    return { ...z, da, note: n ? (n.note || '') : (da ? z.vorschlag : ''), bemerkung: n ? (n.bemerkung || '') : '' };
  });
  const L = R.length ? R[0].L : aggregiere(d, d.beitraege);
  const gestellt = d.fragen.filter(f => f.status !== 'geplant');
  const ohneLoesung = gestellt.filter(f => f.typ === 'auswahl' && !f.richtig.length);
  const anw = R.filter(r => r.da);
  const sum = k => anw.reduce((x, r) => x + Number(r[k] || 0), 0);
  const notenOpts = sel => `<option value="">–</option>` + sortiert(s).map(r => `<option ${r.note === sel ? 'selected' : ''}>${esc(r.note)}</option>`).join('');
  const v = $('#v-auswertung');
  v.innerHTML = `
    <a href="#/protokoll/${id}" class="klein" style="text-decoration:none;font-weight:700;color:var(--muted)">← Protokoll der Stunde</a>
    <div class="reihe zw" style="margin:6px 0 14px">
      <div><h1>Tagesnoten</h1><div class="blass">${esc(d.kurs.klasse)} · ${esc(d.kurs.name)} · ${datumLang(d.stunde.datum)}${d.stunde.titel ? ' · ' + esc(d.stunde.titel) : ''}</div></div>
      <span class="chip ${istGesp ? 'ok' : 'live'}" style="align-self:flex-start">${istGesp ? 'gespeichert' : 'noch nicht gespeichert'}</span>
    </div>
    <div class="kpi-reihe">
      <div class="kpi"><b>${anw.length}</b><span>anwesend</span></div>
      <div class="kpi"><b>${sum('me')}</b><span>Meldungen (Ø ${zahl(anw.length ? sum('me') / anw.length : 0)})</span></div>
      <div class="kpi"><b>${sum('pn') + sum('sn')}</b><span>⭐ vergeben (${sum('sn')}× ⭐⭐)</span></div>
      <div class="kpi"><b>${sum('oh')}</b><span>ohne Rückmeldung</span></div>
      <div class="kpi"><b>${sum('mi')}</b><span>− Minuspunkte</span></div>
    </div>
    ${ohneLoesung.length ? `<div class="info">Umfragen ohne richtige Antwort (zählen nicht): ${ohneLoesung.map(f => 'F' + f.nr).join(', ')}.</div>` : ''}
    <div class="hinweis" style="margin:10px 0 12px">${formelText(d.kurs)} <a href="#/kurs/${d.kurs.id}">Einstellungen</a></div>
    <div class="tab-wrap">
      <table class="daten karten" id="at">
        <thead><tr><th class="name">Name</th><th>Da</th><th>✋</th><th>⭐</th><th>✓ / ohne</th><th>−</th><th>❓ Fragen</th><th>Vorschlag</th><th>Tagesnote</th><th>Bemerkung</th></tr></thead>
        <tbody>${R.map((r, i) => `
          <tr class="${r.da ? '' : 'aus'}" data-i="${i}">
            <td class="name">${esc(r.name)}</td>
            <td class="da" data-l="Anwesend"><input type="checkbox" data-f="da" ${r.da ? 'checked' : ''} style="width:22px;height:22px;accent-color:var(--ink)"></td>
            <td class="zahl" data-l="Meldungen">${r.me}</td>
            <td class="zahl" data-l="Sterne">${r.pn || r.sn ? `${r.pn ? r.pn + '× ⭐' : ''}${r.pn && r.sn ? ' ' : ''}${r.sn ? r.sn + '× ⭐⭐' : ''}` : '–'}</td>
            <td class="zahl" data-l="✓ / ohne">${r.gn} / ${r.oh}</td>
            <td class="zahl" data-l="Minuspunkte">${r.mi || '–'}</td>
            <td class="zahl" data-l="Fragen">${r.F == null ? '–' : `${zahl(r.fp)}/${zahl(r.fm)} <span class="blass">(${pz(r.F)})</span>`}</td>
            <td data-l="Vorschlag"><span class="nb ${notenFarbe(r.vorschlagWert, s)}">${esc(r.vorschlag || '–')}</span></td>
            <td data-l="Tagesnote"><select data-f="note" ${r.da ? '' : 'disabled'}>${notenOpts(r.note)}</select></td>
            <td data-l="Bemerkung"><input type="text" data-f="bem" maxlength="300" value="${esc(r.bemerkung)}" placeholder="optional"></td>
          </tr>`).join('')}</tbody>
      </table>
    </div>
    ${R.length ? '' : '<div class="karte leer luft">Noch keine Lernenden in der Klasse.</div>'}
    <div class="reihe zw luft nodruck">
      <a href="#/stunde/${id}"><button class="rand">← Zur Stunde</button></a>
      <button class="gelb gross" id="a-speichern">💾 ${istGesp ? 'Änderungen speichern' : 'Speichern &amp; Stunde beenden'}</button>
    </div>`;
  const handler = e => {
    const tr = e.target.closest('tr[data-i]'); if (!tr) return;
    const r = R[+tr.dataset.i];
    if (e.target.dataset.f === 'da') {
      if (r.da === e.target.checked) return;
      r.da = e.target.checked; tr.classList.toggle('aus', !r.da);
      const sel = $('select', tr); sel.disabled = !r.da;
      if (r.da && !r.vorschlag) { const vv = vorschlagNote({ ...r, da: true }, d.kurs); r.vorschlag = vv ? vv.note : ''; r.vorschlagWert = vv ? vv.wert : null; }
      r.note = r.da ? r.vorschlag : ''; sel.value = r.note;
    }
    if (e.target.dataset.f === 'note') r.note = e.target.value;
    if (e.target.dataset.f === 'bem') r.bemerkung = e.target.value;
  };
  $('#at').addEventListener('input', handler); $('#at').addEventListener('change', handler);
  $('#a-speichern').onclick = async () => {
    try {
      await rpc('dm_l_stunde_speichern', { p_token: token, p_stunde: id, p_noten: R.map(r => notenZeile(r, d.kurs)) });
      toast('Gespeichert ✓');
      location.hash = '#/protokoll/' + id;
    } catch (e) { toast(e.message, true); }
  };
}

// ================= Statistik & mündliche Note eines Fachs =================
async function ansichtVerlauf(kid) {
  const V = await rpc('dm_l_verlauf', { p_token: token, p_kurs: kid });
  const kurs = V.kurs, s = kurs.notenschluessel;
  setPfad(pfadFach(kurs, 'Statistik'));
  zeige('v-verlauf');
  const stunden = V.stunden;
  const tage = stunden.filter(x => x.status === 'gespeichert');
  const offen = stunden.filter(x => x.status === 'offen');
  const R = V.lernende.map(l => {
    let me = 0, ei = 0, pn = 0, sn = 0, gn = 0, oh = 0, mi = 0, p = 0, fp = 0, fm = 0, da = 0, sumW = 0, nW = 0;
    for (const st of stunden) {
      const a = st.stat.pro[l.id];
      if (!a || !a.da) continue;
      da++; me += a.me; ei += a.ei; pn += a.pn; sn += a.sn; gn += a.gn; oh += a.oh; p += a.p; mi += Number(a.mi || 0);
      const w = wertung(a, st.stat, kurs);
      fp += a.fp; fm += w.fm;
    }
    for (const t of tage) { const n = t.noten[l.id]; if (n && n.a && n.w != null) { sumW += Number(n.w); nW++; } }
    const schnitt = nW ? sumW / nW : null;
    const vs = schnitt != null ? noteNachWert(schnitt, s) : da ? vorschlagNote({ da: true, p: p / da, mi: mi / da }, kurs) : null;
    const e = V.endnoten[l.id];
    return { ...l, me, ei, pn, sn, gn, oh, mi, p, fp, fm, da, schnitt, proStunde: da ? me / da : null,
      vorschlag: vs ? vs.note : '', vorschlagWert: vs ? vs.wert : null,
      note: e ? (e.n || '') : (vs ? vs.note : ''), bemerkung: e ? (e.x || '') : '', gespeichert: !!e };
  });
  const aktiv = R.filter(r => r.da > 0);
  const avg = k => aktiv.length ? aktiv.reduce((x, r) => x + (r[k] || 0), 0) / aktiv.length : 0;
  const notenOpts = sel => `<option value="">–</option>` + sortiert(s).map(r => `<option ${r.note === sel ? 'selected' : ''}>${esc(r.note)}</option>`).join('');
  const v = $('#v-verlauf');
  v.innerHTML = `
    <a href="#/fach/${kurs.id}" class="klein" style="text-decoration:none;font-weight:700;color:var(--muted)">← ${esc(kurs.name)} · alle Stunden</a>
    <div class="reihe zw" style="margin:6px 0 14px">
      <div><h1>Statistik &amp; mündliche Note</h1><div class="blass">${esc(kurs.klasse)} · ${esc(kurs.name)} · ${stunden.length} ${stunden.length === 1 ? 'Stunde' : 'Stunden'}</div></div>
      <div class="reihe nodruck"><button class="rand klein" id="v-csv">⬇ CSV (Excel)</button><button class="rand klein" id="v-druck">🖨 Drucken</button></div>
    </div>
    ${offen.length ? `<div class="warn nodruck" style="margin:0 0 14px">Noch ohne Tagesnote: ${offen.map(o => datumMittel(o.datum)).join(', ')}. Meldungen und Sterne sind unten schon enthalten.
      <a href="#/auswertung/${offen[0].id}">Tagesnoten speichern →</a></div>` : ''}
    <div class="kpi-reihe">
      <div class="kpi"><b>${zahl(avg('me'))}</b><span>Ø Meldungen pro Person</span></div>
      <div class="kpi"><b>${zahl(avg('proStunde'))}</b><span>Ø Meldungen pro Stunde</span></div>
      <div class="kpi"><b>${zahl(avg('pn') + avg('sn'))}</b><span>Ø Sterne pro Person</span></div>
    </div>
    <div class="tab-wrap luft">
      <table class="daten" id="vt">
        <thead><tr><th class="name">Name</th>
          ${tage.map(t => `<th class="zelle-note" title="${esc(t.titel || '')}"><a href="#/protokoll/${t.id}" style="color:inherit">${esc(datumKurz(t.datum))}</a></th>`).join('')}
          <th title="gezählte Meldungen">✋ Meldungen</th><th>pro Std.</th><th title="Meldungen mit Stern">⭐</th><th title="Superstern">⭐⭐</th><th title="nur gesehen">✓</th><th title="ohne Rückmeldung">ohne</th><th title="Minuspunkte">−</th><th>❓ Fragen</th>
          <th>Ø Tagesnote</th><th>Vorschlag</th><th>Mündliche Note</th><th>Bemerkung</th></tr></thead>
        <tbody>${R.map((r, i) => `
          <tr data-i="${i}">
            <td class="name">${esc(r.name)}${r.mitglied ? '' : ' <span class="chip grau">ausgetreten</span>'}</td>
            ${tage.map(t => { const n = t.noten[r.id];
              if (!n) return '<td class="zelle-note fehlt-txt">·</td>';
              if (!n.a) return '<td class="zelle-note fehlt-txt">fehlt</td>';
              return `<td class="zelle-note" title="Wert ${pz(n.q)}${n.x ? ' · ' + esc(n.x) : ''}"><span class="nb ${notenFarbe(n.w, s)}">${esc(n.n || '–')}</span></td>`; }).join('')}
            <td class="zahl"><b>${r.me}</b> ${r.da ? `<span class="vgl ${r.me >= avg('me') ? 'hoch' : 'tief'}">${r.me >= avg('me') ? '▲' : '▼'}</span>` : ''}</td>
            <td class="zahl">${r.proStunde == null ? '–' : zahl(r.proStunde)}</td>
            <td class="zahl">${r.pn || ''}</td><td class="zahl">${r.sn || ''}</td><td class="zahl">${r.gn || ''}</td><td class="zahl">${r.oh || ''}</td><td class="zahl">${r.mi || ''}</td>
            <td class="zahl">${r.fm ? pz(r.fp / r.fm) : '–'}</td>
            <td class="zahl">${r.schnitt == null ? '–' : zahl(r.schnitt, 2)}</td>
            <td><span class="nb ${notenFarbe(r.vorschlagWert, s)}">${esc(r.vorschlag || '–')}</span></td>
            <td><select data-f="note">${notenOpts(r.note)}</select>${r.gespeichert ? '' : ' <span class="blass klein nodruck">Vorschlag</span>'}</td>
            <td><input type="text" data-f="bem" maxlength="300" value="${esc(r.bemerkung)}" placeholder="optional"></td>
          </tr>`).join('')}
          ${aktiv.length ? `<tr class="schnitt-zeile"><td class="name">Ø Klasse</td>${tage.map(() => '<td></td>').join('')}
            <td class="zahl">${zahl(avg('me'))}</td><td class="zahl">${zahl(avg('proStunde'))}</td><td class="zahl">${zahl(avg('pn'))}</td><td class="zahl">${zahl(avg('sn'))}</td><td class="zahl">${zahl(avg('gn'))}</td><td class="zahl">${zahl(avg('oh'))}</td><td class="zahl">${zahl(avg('mi'))}</td><td></td><td></td><td></td><td></td><td></td></tr>` : ''}
        </tbody>
      </table>
    </div>
    ${R.length ? '' : '<div class="karte leer luft">Noch keine Lernenden.</div>'}
    <div class="reihe zw luft nodruck">
      <span class="blass klein" style="max-width:560px">✋ = gezählte Meldungen · ⭐/⭐⭐ = deine Sterne · ✓ = nur gesehen · ohne = keine Rückmeldung · − = Minuspunkte. Vorschlag (vorläufig) = Ø der Tagesnoten, sonst Grundnote ± Sterne/Minuspunkte. ▲/▼ = über/unter dem Klassen-Ø.</span>
      <button class="gelb gross" id="v-speichern">💾 Mündliche Noten speichern</button>
    </div>`;
  const handler = e => {
    const tr = e.target.closest('tr[data-i]'); if (!tr) return;
    const r = R[+tr.dataset.i];
    if (e.target.dataset.f === 'note') r.note = e.target.value;
    if (e.target.dataset.f === 'bem') r.bemerkung = e.target.value;
  };
  $('#vt').addEventListener('input', handler); $('#vt').addEventListener('change', handler);
  $('#v-speichern').onclick = async () => {
    try {
      await rpc('dm_l_endnoten_speichern', { p_token: token, p_kurs: kid,
        p_noten: R.map(r => ({ id: r.id, note: r.note, wert: r.note ? wertVon(r.note, s) : null, bemerkung: r.bemerkung })) });
      toast('Mündliche Noten gespeichert ✓'); route();
    } catch (e) { toast(e.message, true); }
  };
  $('#v-druck').onclick = () => window.print();
  $('#v-csv').onclick = () => {
    const zelle = x => '"' + String(x ?? '').replace(/"/g, '""') + '"';
    const kopfz = ['Name', ...tage.map(t => datumZahl(t.datum) + (t.titel ? ' ' + t.titel : '')), 'Meldungen', 'Meldungen pro Stunde',
      'Stern', 'Superstern', 'gesehen', 'ohne Rückmeldung', 'Minuspunkte', 'Fragen richtig', 'Ø Tagesnote', 'Vorschlag', 'Mündliche Note', 'Bemerkung'];
    const zeilen = R.map(r => [r.name, ...tage.map(t => { const n = t.noten[r.id]; return !n ? '' : !n.a ? 'fehlt' : (n.n || ''); }),
      r.me, r.proStunde == null ? '' : zahl(r.proStunde), r.pn, r.sn, r.gn, r.oh, r.mi, r.fm ? Math.round(r.fp / r.fm * 100) + ' %' : '',
      r.schnitt == null ? '' : zahl(r.schnitt, 2), r.vorschlag, r.note, r.bemerkung]);
    const csv = '﻿' + [kopfz, ...zeilen].map(z => z.map(zelle).join(';')).join('\r\n');
    const a = document.createElement('a');
    a.href = URL.createObjectURL(new Blob([csv], { type: 'text/csv;charset=utf-8' }));
    a.download = 'Meldo ' + (kurs.klasse + ' ' + kurs.name).replace(/[^\p{L}\p{N} _-]/gu, '') + '.csv';
    document.body.appendChild(a); a.click(); a.remove();
  };
}

route();
