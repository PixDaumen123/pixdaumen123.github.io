// Meldo – Lehrkraft-Bereich
let token = localStorage.getItem('dm_l_token') || '';
let ichName = localStorage.getItem('dm_l_name') || '';
let anonym = localStorage.getItem('dm_anonym') === '1';
const VIEWS = ['v-login', 'v-kurse', 'v-kurs', 'v-stunde', 'v-auswertung', 'v-verlauf'];

function zeige(id) { VIEWS.forEach(v => $('#' + v).classList.toggle('versteckt', v !== id)); window.scrollTo(0, 0); }
function setPfad(html) { $('#pfad').innerHTML = html || ''; }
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
// Hinweis mit „Rückgängig“
function toastRueck(text, fn) {
  $$('.toast').forEach(t => t.remove());
  const t = document.createElement('div'); t.className = 'toast';
  t.innerHTML = `${esc(text)} <button class="klein" style="margin-left:10px;min-height:30px;background:#fff;color:var(--ink)">Rückgängig</button>`;
  t.querySelector('button').onclick = () => { t.remove(); fn(); };
  document.body.appendChild(t); setTimeout(() => t.remove(), 5000);
}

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
    if (art === 'kurs' && id) await ansichtKurs(id);
    else if (art === 'stunde' && id) await ansichtStunde(id);
    else if (art === 'auswertung' && id) await ansichtAuswertung(id);
    else if (art === 'verlauf' && id) await ansichtVerlauf(id);
    else await ansichtKurse();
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
        <div class="b-titel">✋ Meldo · ${esc(name)}</div>
        <div class="b-label">Kurscode</div>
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

// ================= Kursübersicht =================
async function ansichtKurse() {
  const d = await rpc('dm_l_kurse', { p_token: token });
  ichName = d.name; kopf(); setPfad('');
  zeige('v-kurse');
  const v = $('#v-kurse');
  v.innerHTML = `
    <div style="margin:4px 0 18px"><h1>Hallo, ${esc(d.name)}!</h1><div class="blass">${datumLang(d.heute)}</div></div>
    <div class="kursgitter">
      ${d.kurse.map(k => {
        const alt = k.offen && k.offen.datum < d.heute;
        const zukunft = k.offen && k.offen.datum > d.heute;
        return `
        <div class="kurskarte">
          <div class="reihe zw"><h2>${esc(k.name)}</h2>${k.offen && !alt && !zukunft ? '<span class="chip live">läuft</span>' : ''}</div>
          <div class="blass klein">${k.lernende} Lernende · ${k.gespeichert} gespeicherte ${k.gespeichert === 1 ? 'Stunde' : 'Stunden'}</div>
          <button class="code-knopf" data-akt="beamer" data-n="${esc(k.name)}" data-c="${esc(k.code)}"><span>Beitritt zeigen 📽</span><b>${esc(k.code)}</b></button>
          ${alt ? `<div class="warn" style="margin:0">Die Stunde vom ${datumMittel(k.offen.datum)} ist noch nicht gespeichert.</div>
              <button class="gross voll gelb" data-akt="weiter" data-k="${k.id}" data-s="${k.offen.id}">▶ Neue Stunde starten</button>
              <div class="hinweis" style="margin-top:-6px">Die alte Stunde wird dabei automatisch mit den Notenvorschlägen gespeichert.</div>`
            : zukunft ? `<div class="info" style="margin:0">📅 Vorbereitet für ${datumMittel(k.offen.datum)}</div>
              <a href="#/stunde/${k.offen.id}"><button class="gross voll">Vorbereitete Stunde öffnen</button></a>`
            : k.offen ? `<a href="#/stunde/${k.offen.id}"><button class="gross voll gelb">▶ Zur laufenden Stunde</button></a>`
            : `<button class="gross voll" data-akt="start" data-k="${k.id}">▶ Stunde starten</button>`}
          <div class="reihe">
            <a class="wachs" href="#/verlauf/${k.id}" style="text-decoration:none"><button class="zweit klein voll">📊 Statistik &amp; Noten</button></a>
            <a class="wachs" href="#/kurs/${k.id}" style="text-decoration:none"><button class="zweit klein voll">⚙️ Kurs</button></a>
          </div>
          ${k.offen ? '' : `<button class="linkbtn klein" data-akt="vorbereiten" data-k="${k.id}" style="align-self:flex-start">📅 Stunde für später vorbereiten</button>`}
        </div>`; }).join('')}
      <button class="neu-karte" data-akt="neu">＋ Neuen Kurs anlegen</button>
    </div>
    <details class="anleitung" ${d.kurse.length ? '' : 'open'}>
      <summary>So funktioniert Meldo</summary>
      <ol>
        <li><b>Kurs anlegen</b>, „Beitritt zeigen“ an den Beamer – die Lernenden scannen den QR-Code und legen ein Konto an.</li>
        <li><b>Stunde starten</b> (ein Klick). Die Lernenden <b>melden sich per Knopf</b> oder schreiben dir – nur du siehst es.</li>
        <li>In der <b>Meldeliste</b> nimmst du jemanden dran (oder 🎲 per Zufall). Gute Beiträge: ein Klick auf <b>+</b>, besonders gute: <b>★ Superplus</b>. Keine Minuspunkte.</li>
        <li>Fragen mit A–D, Ja/Nein oder Freitext werden <b>automatisch ausgewertet</b>.</li>
        <li>Meldungen, Pluspunkte und Antworten zählt Meldo selbst. Am Ende: <b>Stunde beenden</b> → Notenvorschlag prüfen → speichern.</li>
        <li>Unter <b>Statistik &amp; Noten</b> siehst du alles über das Halbjahr und speicherst die <b>mündliche Note</b>.</li>
      </ol>
    </details>`;
  v.onclick = async e => {
    const b = e.target.closest('[data-akt]'); if (!b) return;
    const a = b.dataset.akt;
    try {
      if (a === 'beamer') beamer(b.dataset.n, b.dataset.c);
      if (a === 'neu') {
        const r = await dialog({ titel: 'Neuer Kurs', ok: 'Anlegen', felder: [{ label: 'Kursname', platzhalter: 'z. B. 10b Englisch' }] });
        if (!r || !r[0].trim()) return;
        const k = await rpc('dm_l_kurs_anlegen', { p_token: token, p_name: r[0] }); toast('Kurs angelegt ✓'); location.hash = '#/kurs/' + k.id;
      }
      if (a === 'start') {
        b.disabled = true;
        const s = await rpc('dm_l_stunde_neu', { p_token: token, p_kurs: b.dataset.k, p_datum: null, p_titel: null });
        location.hash = '#/stunde/' + s.id;
      }
      if (a === 'weiter') {
        b.disabled = true; b.textContent = 'Speichere alte Stunde …';
        await autoSpeichern(b.dataset.s);
        const s = await rpc('dm_l_stunde_neu', { p_token: token, p_kurs: b.dataset.k, p_datum: null, p_titel: null });
        toast('Alte Stunde gespeichert ✓ – neue Stunde läuft');
        location.hash = '#/stunde/' + s.id;
      }
      if (a === 'vorbereiten') {
        const morgen = new Date(Date.now() + 86400000).toISOString().slice(0, 10);
        const r = await dialog({ titel: 'Stunde vorbereiten', ok: 'Anlegen', felder: [
          { label: 'Datum', typ: 'date', wert: morgen, hinweis: 'Die Lernenden sehen die Stunde erst an diesem Tag. Du kannst schon Fragen anlegen.' },
          { label: 'Thema (optional)' }] });
        if (!r) return;
        const s = await rpc('dm_l_stunde_neu', { p_token: token, p_kurs: b.dataset.k, p_datum: r[0] || null, p_titel: r[1] });
        location.hash = '#/stunde/' + s.id;
      }
    } catch (err) { toast(err.message, true); b.disabled = false; }
  };
}

// Stunde mit den Vorschlägen speichern (ohne Ansicht)
async function autoSpeichern(stundeId) {
  const d = await rpc('dm_l_stunde', { p_token: token, p_stunde: stundeId, p_seit: 0 });
  const R = zeilenFuer(d, d.beitraege);
  await rpc('dm_l_stunde_speichern', { p_token: token, p_stunde: stundeId, p_noten: R.map(r => notenZeile(r, d.kurs)) });
}

// ================= Kurs-Einstellungen =================
function noteZuWert(note) {
  const m = String(note).trim().match(/^(\d+(?:[.,]\d+)?)\s*([+-]?)$/);
  if (!m) return null;
  let w = parseFloat(m[1].replace(',', '.'));
  if (m[2] === '+') w -= 0.3; if (m[2] === '-') w += 0.3;
  return Math.round(w * 10) / 10;
}
async function ansichtKurs(id) {
  const d = await rpc('dm_l_kurs', { p_token: token, p_kurs: id });
  ichName = d.lehrkraft; kopf();
  const k = d.kurs;
  let ns = sortiert(k.notenschluessel).map(r => ({ ...r }));
  let gewF = Number(k.gewicht_fragen), ziel = Number(k.plus_ziel);
  setPfad(`<a href="#/">Kurse</a> › ${esc(k.name)}`);
  zeige('v-kurs');
  const v = $('#v-kurs');
  const url = DM_SEITE + '?kurs=' + k.code;
  v.innerHTML = `
    <a href="#/" class="klein" style="text-decoration:none;font-weight:700;color:var(--muted)">← Alle Kurse</a>
    <h1 style="margin:6px 0 16px">${esc(k.name)}</h1>

    <div class="karte gelb">
      <h2>Beitritt für Lernende</h2>
      <div class="reihe" style="align-items:center;gap:18px">
        <div class="mini-qr">${qrSvg(url)}</div>
        <div class="wachs">
          <div class="blass klein">Kurscode</div>
          <div class="code-gross" id="k-code">${esc(k.code)}</div>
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
      <h2>So entsteht der Notenvorschlag</h2>
      <p class="blass klein">Meldo zählt alles selbst. Pro Stunde ergibt sich ein Wert aus zwei Teilen:</p>
      <div class="zwei-teile">
        <div><b>❓ Fragen</b><span>Anteil richtiger Antworten bei A–D, Ja/Nein und Freitext mit Musterlösung</span></div>
        <div><b>✋ Mitarbeit</b><span>Pluspunkte, die du vergibst (+ = 1, ★ Superplus = 2) – keine Minuspunkte</span></div>
      </div>
      <label>Gewichtung</label>
      <div class="segment" id="k-gew">${[[1, 'nur Fragen'], [0.75, '75 / 25'], [0.5, '50 / 50'], [0.25, '25 / 75'], [0, 'nur Mitarbeit']].map(([w, t]) =>
        `<button data-w="${w}" class="${gewF === w ? 'aktiv' : ''}">${t}</button>`).join('')}</div>
      <div class="hinweis" id="k-gew-txt"></div>
      <label for="k-ziel">Pluspunkte für volle Mitarbeit in einer Stunde</label>
      <select id="k-ziel" style="max-width:200px">${[1, 2, 3, 4, 5, 6].map(n => `<option ${ziel === n ? 'selected' : ''}>${n}</option>`).join('')}</select>
      <div class="hinweis">Beispiel bei ${ziel}: ${ziel} Pluspunkte (oder ★ + …) = 100 % Mitarbeit. Wurde in einer Stunde gar kein Pluspunkt vergeben, zählen nur die Fragen – und umgekehrt.</div>
      <label class="schalter"><input type="checkbox" id="k-unb" ${k.unbeantwortet_falsch ? 'checked' : ''}>
        <span><b>Nicht beantwortete Fragen zählen als falsch</b><br><span class="blass klein">Nur für Anwesende. Wer fehlt, bekommt keine Tagesnote.</span></span></label>
      <label class="schalter"><input type="checkbox" id="k-sicht" ${k.plus_sichtbar ? 'checked' : ''}>
        <span><b>Lernende sehen ihre Pluspunkte</b><br><span class="blass klein">Sie bekommen dann sofort „+ Pluspunkt“ bzw. „★ Superplus“ angezeigt – motiviert. Noten sehen sie nie.</span></span></label>
    </div>

    <div class="karte">
      <h2>Notenschlüssel</h2>
      <div class="hinweis" style="margin-top:0">Ab welchem Wert welche Note vorgeschlagen wird. Jede Note kannst du später noch anpassen.</div>
      <div class="segment luft" id="ns-vorlagen">
        ${Object.entries(VORLAGEN).map(([id, v]) => `<button data-v="${id}">${esc(v.name)}</button>`).join('')}
      </div>
      <div class="ns-kopf luft"><span></span><span>ab</span><span></span><span>Note</span><span class="wert-zelle">Wert ⓘ</span><span></span></div>
      <div class="ns-tabelle" id="ns"></div>
      <div class="reihe luft"><button class="zweit klein" id="ns-plus">＋ Stufe</button><span class="blass klein" id="ns-bsp"></span></div>
      <div class="hinweis">„Wert“ wird für Durchschnitte genutzt (z. B. 2+ = 1,7 · 2- = 2,3). Bei Punkten = Punktzahl.</div>
    </div>

    <div class="karte">
      <label for="k-name" style="margin-top:0">Kursname</label>
      <input id="k-name" maxlength="60" value="${esc(k.name)}">
      <div class="reihe end luft"><button id="k-speichern" class="gelb gross">💾 Einstellungen speichern</button></div>
    </div>

    <div class="karte">
      <h2 style="margin:0">Lernende (${d.lernende.length})</h2>
      <div class="liste luft">
        ${d.lernende.length ? d.lernende.map(l => `
          <div class="zeile">
            <span class="ava" style="background:${farbe(l.id)}">${esc(initialen(l.name))}</span>
            <div class="wachs"><div class="titel">${esc(l.name)}</div><div class="sub mono">${esc(l.benutzer)}</div></div>
            <button class="zweit klein" data-akt="pw" data-l="${l.id}" data-n="${esc(l.name)}" title="Passwort zurücksetzen">🔑<span class="nur-breit">Passwort</span></button>
            <button class="rot-text klein" data-akt="raus" data-l="${l.id}" data-n="${esc(l.name)}" title="Aus dem Kurs entfernen">✕</button>
          </div>`).join('') : '<div class="blass">Noch niemand beigetreten. Zeig den Code am Beamer.</div>'}
      </div>
    </div>

    <div class="karte">
      <h2>Kurs löschen</h2>
      <p class="blass klein">Löscht den Kurs mit allen Stunden, Meldungen und Noten. Die Konten der Lernenden bleiben bestehen.</p>
      <button class="rot luft" data-akt="loeschen">Kurs endgültig löschen</button>
    </div>`;

  function gewText() {
    $('#k-gew-txt').textContent = `Fragen ${Math.round(gewF * 100)} % · Mitarbeit ${Math.round((1 - gewF) * 100)} %`;
  }
  gewText();
  $('#k-gew').onclick = e => { const b = e.target.closest('[data-w]'); if (!b) return; gewF = Number(b.dataset.w); $$('#k-gew button').forEach(x => x.classList.toggle('aktiv', x === b)); gewText(); };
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
  }
  zeichneNs();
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
      const r = await rpc('dm_l_kurs_speichern', { p_token: token, p_kurs: k.id, p_name: $('#k-name').value,
        p_notenschluessel: schluessel, p_unbeantwortet_falsch: $('#k-unb').checked,
        p_plus_ziel: Number($('#k-ziel').value), p_gewicht_fragen: gewF, p_plus_sichtbar: $('#k-sicht').checked });
      ns = sortiert(r.notenschluessel); zeichneNs(); toast('Gespeichert ✓');
      setPfad(`<a href="#/">Kurse</a> › ${esc($('#k-name').value)}`);
    } catch (e) { toast(e.message, true); }
  };
  v.onclick = async e => {
    const b = e.target.closest('[data-akt]'); if (!b) return;
    const a = b.dataset.akt;
    if (a === 'beamer') beamer(k.name, $('#k-code').textContent);
    if (a === 'kopieren') {
      try { await navigator.clipboard.writeText(DM_SEITE + '?kurs=' + $('#k-code').textContent); toast('Link kopiert ✓'); }
      catch (err) { toast('Kopieren nicht möglich', true); }
    }
    if (a === 'code') {
      if (!await dialog({ titel: 'Neuen Kurscode erzeugen?', text: 'Der bisherige Code funktioniert dann nicht mehr. Wer schon im Kurs ist, bleibt drin.', ok: 'Neuer Code' })) return;
      try { const r = await rpc('dm_l_kurs_aktion', { p_token: token, p_kurs: k.id, p_aktion: 'code' }); route(); toast('Neuer Code: ' + r.code); }
      catch (err) { toast(err.message, true); }
    }
    if (a === 'pw') {
      if (!await dialog({ titel: 'Passwort zurücksetzen?', text: `${esc(b.dataset.n)} bekommt ein neues Passwort und wird auf allen Geräten abgemeldet.`, ok: 'Zurücksetzen' })) return;
      try {
        const r = await rpc('dm_l_lernende_aktion', { p_token: token, p_kurs: k.id, p_lernender: b.dataset.l, p_aktion: 'passwort' });
        dialog({ titel: 'Neues Passwort', abbrechen: '', ok: 'Fertig',
          html: `<p>Für <b>${esc(b.dataset.n)}</b>:</p><div class="karte gelb luft" style="text-align:center">
            <div class="blass klein">Benutzername</div><div class="mono" style="font-size:1.3rem;font-weight:800">${esc(r.benutzer)}</div>
            <div class="blass klein luft">Neues Passwort</div><div class="mono" style="font-size:2rem;font-weight:800;letter-spacing:.1em">${esc(r.passwort)}</div></div>
            <p class="blass klein">Bitte notieren und weitergeben. Unter 👤 → „Passwort ändern“ kann es selbst geändert werden.</p>` });
      } catch (err) { toast(err.message, true); }
    }
    if (a === 'raus') {
      if (!await dialog({ titel: 'Aus dem Kurs entfernen?', text: `${esc(b.dataset.n)} kann mit dem Code wieder beitreten. Gespeicherte Noten bleiben erhalten.`, ok: 'Entfernen', gefahr: true })) return;
      try { await rpc('dm_l_lernende_aktion', { p_token: token, p_kurs: k.id, p_lernender: b.dataset.l, p_aktion: 'entfernen' }); route(); }
      catch (err) { toast(err.message, true); }
    }
    if (a === 'loeschen') {
      const r = await dialog({ titel: 'Kurs wirklich löschen?', text: 'Alle Stunden, Meldungen und Noten dieses Kurses werden gelöscht. Das lässt sich nicht rückgängig machen.',
        ok: 'Endgültig löschen', gefahr: true, felder: [{ label: 'Zur Bestätigung den Kursnamen eingeben', platzhalter: k.name }] });
      if (!r) return;
      if (r[0].trim() !== k.name) return toast('Name stimmt nicht – nichts gelöscht.', true);
      try { await rpc('dm_l_kurs_aktion', { p_token: token, p_kurs: k.id, p_aktion: 'loeschen' }); toast('Kurs gelöscht'); location.hash = '#/'; }
      catch (err) { toast(err.message, true); }
    }
  };
}

// ================= Auswertung je Stunde (gemeinsam für Live und Abschluss) =================
function zeilenFuer(D, beitraege) {
  const L = aggregiere(D, beitraege);
  const s = D.kurs.notenschluessel;
  const online = new Map(D.anwesenheit.map(a => [a.id, a.online]));
  return D.lernende.map(l => {
    const a = L.pro[l.id] || { da: false, me: 0, p: 0, pn: 0, sn: 0, fp: 0, fb: 0, fa: 0 };
    const w = wertung(a, L, D.kurs);
    const v = w.S == null ? null : noteFuer(w.S * 100, s);
    return { id: l.id, name: l.name, ...a, online: !!online.get(l.id), ...w, L,
      vorschlag: a.da && v ? v.note : '', vorschlagWert: a.da && v ? v.wert : null };
  }).sort((x, y) => x.name.localeCompare(y.name, 'de'));
}
function notenZeile(r, kurs) {
  const note = r.note !== undefined ? r.note : r.vorschlag;
  return { id: r.id, anwesend: r.da, beantwortet: r.fa, punkte: r.fp, moeglich: r.fm || 0,
    quote: r.da ? r.S : null, vorschlag: r.da ? r.vorschlag : null, note: r.da ? note : null,
    wert: r.da && note ? wertVon(note, kurs.notenschluessel) : null, bemerkung: r.bemerkung || '',
    meldungen: r.me, plus: r.pn, superplus: r.sn, fragen_quote: r.F, mitarbeit: r.M };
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

// ================= Live-Stunde =================
const LIVE = poller(liveTick, 2000);
let S = null;

async function ansichtStunde(id) {
  const d = await rpc('dm_l_stunde', { p_token: token, p_stunde: id, p_seit: 0 });
  S = { id, D: null, beitraege: new Map(), stand: 0, sel: null, filter: 'alle', tab: 'live', rechts: 'chat', sort: 'name',
        gesehen: new Set(), erstesMal: true, sig: '', chatSig: '', meldeSig: '' };
  uebernehmen(d);
  setPfad(`<a href="#/">Kurse</a> › <a href="#/verlauf/${d.kurs.id}">${esc(d.kurs.name)}</a> › Stunde`);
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
  if (!S) return;
  const meine = ++anfrageNr, sid = S.id;
  const d = await rpc('dm_l_stunde', { p_token: token, p_stunde: sid, p_seit: S.stand });
  if (!S || S.id !== sid || meine < angewandtNr) return;
  angewandtNr = meine;
  uebernehmen(d); zeichneLive();
}
function liste() { return [...S.beitraege.values()].sort((a, b) => a.e < b.e ? -1 : a.e > b.e ? 1 : 0); }
function aktuelleFrage() {
  const fr = S.D.fragen;
  if (S.sel && fr.some(f => f.id === S.sel)) return fr.find(f => f.id === S.sel);
  const offen = fr.find(f => f.status === 'offen'); if (offen) return offen;
  const gest = fr.filter(f => f.gestartet_am).sort((a, b) => a.gestartet_am < b.gestartet_am ? 1 : -1);
  if (gest.length) return gest[0];
  return fr.find(f => f.status === 'geplant') || null;
}
function gespeichert() { return S.D.stunde.status === 'gespeichert'; }
function name(id) { const l = S.D.lernende.find(x => x.id === id); return l ? l.name : '?'; }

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
      <button data-akt="tab" data-t="live">✋ Live <span id="ls-haende"></span></button>
      <button data-akt="tab" data-t="chat">💬 Chat <span id="ls-neu"></span></button>
      <button data-akt="tab" data-t="klasse">👥 Klasse</button>
    </div>
    <div class="lraster" id="live">
      <div class="panel" id="p-live">
        <div id="meldeliste"></div>
        <div id="buehne"></div>
        <div class="box">
          <div class="box-kopf"><h3>❓ Frage stellen</h3><span class="blass klein">mündlich fragen, alle tippen – wird automatisch ausgewertet</span></div>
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
          <div class="box-kopf"><h3>💬 Alles, was ankommt</h3>
            <div class="segment" id="chat-filter" style="padding:3px">
              <button data-akt="filter" data-v="alle">Alle</button><button data-akt="filter" data-v="meldung">Meldungen</button><button data-akt="filter" data-v="antwort">Antworten</button>
            </div></div>
          <div class="chatliste" id="chatliste"></div>
        </div>
      </div>
      <div class="panel" id="p-klasse">
        <div class="box">
          <div class="box-kopf"><h3>👥 Klasse heute</h3>
            <div class="segment" style="padding:3px"><button data-akt="sort" data-v="name">A–Z</button><button data-akt="sort" data-v="meldungen">✋</button><button data-akt="sort" data-v="wert">Note</button></div></div>
          <div class="hinweis" style="margin:-4px 0 8px">+ / ★ für mündliche Beiträge ohne Meldung (z. B. wenn du jemanden aufrufst).</div>
          <div id="klasse"></div>
        </div>
      </div>
    </div>`;
  v.onclick = liveKlick;
  $('#chatliste').addEventListener('scroll', () => {
    const c = $('#chatliste');
    if (c.scrollHeight - c.scrollTop - c.clientHeight < 40) { $('#ls-neu').textContent = ''; const r = $('#runter'); if (r) r.remove(); }
  });
}

function plusKnoepfe(b) {
  const p = Number(b.p || 0);
  return `<div class="plus">
    <button class="pk ${p === 1 ? 'an' : ''}" data-akt="plus" data-b="${b.id}" data-v="1" title="Pluspunkt">+</button>
    <button class="pk super ${p === 2 ? 'an' : ''}" data-akt="plus" data-b="${b.id}" data-v="2" title="Superplus (zählt doppelt)">★</button></div>`;
}

function zeichneLive() {
  const D = S.D, alle = liste();
  const zeilen = zeilenFuer(D, alle);
  const online = zeilen.filter(z => z.online).length;
  const haende = alle.filter(b => b.h === 'oben');
  $('#v-stunde').classList.toggle('anonym', anonym);
  $('#ls-anonym').textContent = anonym ? '👁 Namen zeigen' : '🙈 Namen verbergen';
  $('#ls-titel').textContent = D.kurs.name + (D.stunde.titel ? ' · ' + D.stunde.titel : '');
  $('#ls-datum').textContent = datumMittel(D.stunde.datum);
  $('#ls-online').className = 'chip ' + (online ? 'ok' : 'grau');
  $('#ls-online').innerHTML = `<span class="punkt ${online ? 'on' : ''}"></span> ${online} online · ${D.lernende.length} im Kurs`;
  $('#ls-haende').textContent = haende.length ? '(' + haende.length + ')' : '';
  const gesp = gespeichert();
  $('#ls-ende').innerHTML = gesp ? 'Zur Auswertung →' : 'Stunde beenden →';
  let banner = '';
  if (gesp) banner = `<div class="warn" style="margin:0 0 12px">Diese Stunde ist gespeichert. Melden, Fragen und Antworten sind erst nach dem Öffnen wieder möglich.
      <div class="reihe luft"><button class="klein" data-akt="oeffnen">Stunde wieder öffnen</button></div></div>`;
  else if (D.stunde.datum > D.heute) banner = `<div class="info" style="margin:0 0 12px">📅 Vorbereitet für ${datumLang(D.stunde.datum)} – die Lernenden sehen die Stunde erst an diesem Tag.</div>`;
  else if (D.stunde.datum < D.heute) banner = `<div class="warn" style="margin:0 0 12px">Diese Stunde ist vom ${datumLang(D.stunde.datum)} – die Lernenden sehen sie nicht mehr. Bitte beenden und speichern.</div>`;
  $('#ls-banner').innerHTML = banner;

  const live = $('#live'); live.dataset.tab = S.tab; live.dataset.rechts = S.rechts;
  $$('#ls-tabs button').forEach(b => b.classList.toggle('aktiv', b.dataset.t === S.tab || (S.tab === 'live' && b.dataset.t === S.rechts && innerWidth >= 820)));
  $$('#chat-filter button').forEach(b => b.classList.toggle('aktiv', b.dataset.v === S.filter));
  $$('#p-klasse .segment button').forEach(b => b.classList.toggle('aktiv', b.dataset.v === S.sort));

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

function zeichneMeldeliste(alle, zeilen) {
  const box = $('#meldeliste');
  const z = new Map(zeilen.map(r => [r.id, r]));
  const dranHeute = id => alle.filter(b => b.l === id && b.h === 'dran').length;
  const oben = alle.filter(b => b.h === 'oben').sort((a, b) => a.e < b.e ? -1 : 1);
  const zuletzt = alle.filter(b => b.h === 'dran').sort((a, b) => (a.d || '') < (b.d || '') ? 1 : -1).slice(0, 3);
  const zeile = (b, i, art) => {
    const r = z.get(b.l) || { me: 0, p: 0 };
    return `<div class="mz ${art}">
      ${art === 'oben' ? `<span class="mz-nr">${i + 1}</span>` : ''}
      <span class="ava" style="background:${anonym ? '#b9b4a8' : farbe(b.l)}">${anonym ? '?' : esc(initialen(name(b.l)))}</span>
      <div class="wachs"><b>${nm(name(b.l))}</b>
        <div class="sub">${art === 'oben' ? `wartet <span data-seit="${b.e}">${zeitSeit(b.e)}</span> · ` : 'drangenommen ' + uhrzeit(b.d) + ' · '}${r.me} ✋ heute${r.p ? ' · ' + r.p + ' Plus' : ''}${art === 'oben' ? ' · ' + dranHeute(b.l) + '× dran' : ''}</div></div>
      ${art === 'oben'
        ? `<button class="gelb" data-akt="dran" data-b="${b.id}">🎤 Dran</button><button class="zweit icon" data-akt="runter" data-b="${b.id}" title="Hand runter">✕</button>`
        : plusKnoepfe(b)}
    </div>`;
  };
  const sig = JSON.stringify([oben.map(b => [b.id, b.nr]), zuletzt.map(b => [b.id, b.p, b.nr]), anonym, gespeichert(),
    [...new Set([...oben, ...zuletzt].map(b => b.l))].map(id => { const r = z.get(id) || {}; return [id, r.me, r.p, dranHeute(id)]; })]);
  if (sig === S.meldeSig) { $$('[data-seit]', box).forEach(el => el.textContent = zeitSeit(el.dataset.seit)); return; }
  S.meldeSig = sig;
  box.innerHTML = `<div class="box meldebox ${oben.length ? 'aktiv' : ''}">
    <div class="box-kopf"><h3>✋ Meldungen ${oben.length ? `<span class="chip live">${oben.length}</span>` : ''}</h3>
      ${oben.length ? `<div class="reihe"><button class="rand klein" data-akt="zufall" title="Zufällig – bevorzugt, wer heute seltener dran war">🎲 Zufall</button>
        <button class="zweit klein" data-akt="alle-runter">Alle runter</button></div>` : ''}</div>
    ${oben.length ? oben.map((b, i) => zeile(b, i, 'oben')).join('') : `<div class="blass klein">${gespeichert() ? 'Stunde gespeichert.' : 'Gerade meldet sich niemand. Die Lernenden tippen auf „✋ Melden“.'}</div>`}
    ${zuletzt.length ? `<div class="mz-trenner">Zuletzt dran – guter Beitrag? Ein Klick:</div>${zuletzt.map(b => zeile(b, 0, 'dran')).join('')}` : ''}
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
    inhalt += f.richtig.length ? `<div class="hinweis">Richtige Antwort ändern: einfach auf den Buchstaben tippen – alles wird neu ausgewertet.</div>`
      : f.status !== 'geplant' ? `<div class="warn">👉 Tippe auf die richtige Antwort (${esc(f.optionen.map(o => o.k).join(' / '))}) – dann wertet Meldo automatisch aus.</div>` : '';
  } else {
    inhalt = (f.loesungen.length ? `<div class="info">Musterlösung: <b>${esc(f.loesungen.join(' / '))}</b> – passende Antworten zählen automatisch als richtig. Mit ✓/✗ kannst du es ändern.</div>`
        : `<div class="info">Ohne Musterlösung: nichts ist falsch. Gute Antworten mit <b>+</b> oder <b>★</b> belohnen.</div>`)
      + `<div class="liste luft">${st.ant.length ? st.ant.map(b => msgHtml(b, true)).join('') : '<div class="blass">Noch keine Antworten.</div>'}</div>`;
  }
  const fehlen = offen ? da.filter(z => !alle.some(b => b.f === f.id && b.l === z.id)) : [];
  const knoepfe = gespeichert() ? '' : offen
    ? `<button class="rand" data-akt="schliessen" data-f="${f.id}">■ Schließen</button><button data-akt="aufloesen" data-f="${f.id}">Schließen &amp; Lösung zeigen</button>`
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
  const fr = S.D.fragen;
  $('#fragen-liste').innerHTML = fr.slice().reverse().map(f => {
    const st = frageStat(f, alle);
    const rechts = f.status === 'offen' ? '<span class="chip live">läuft</span>'
      : f.status === 'geplant' ? (gespeichert() ? '<span class="chip grau">geplant</span>' : `<button class="gelb klein" data-akt="starten" data-f="${f.id}">▶ Start</button>`)
      : `<span class="chip ${st.quote == null ? 'grau' : st.quote >= .67 ? 'ok' : st.quote >= .34 ? 'half' : 'bad'}">${st.ant.length} Antw.${st.quote == null ? '' : ' · ' + pz(st.quote)}</span>`;
    return `<div class="fz ${akt && akt.id === f.id ? 'aktiv' : ''}" data-akt="sel" data-f="${f.id}">
      <span class="fz-nr">F${f.nr}</span><span class="wachs"><b>${esc(frageArt(f))}</b> ${f.text ? '· ' + esc(f.text) : ''}</span>${rechts}</div>`;
  }).join('');
}

function msgHtml(b, kompakt) {
  const f = b.f ? S.D.fragen.find(x => x.id === b.f) : null;
  let inhalt, badge = '', rechts = '';
  if (b.art === 'hand') {
    const st = b.h === 'oben' ? '<span class="chip live">meldet sich</span>' : b.h === 'dran' ? '<span class="chip ok">drangenommen</span>' : '<span class="chip grau">Hand runter</span>';
    inhalt = `✋ hat sich gemeldet ${st}`;
    rechts = (b.h === 'oben' ? `<button class="gelb klein" data-akt="dran" data-b="${b.id}">🎤 Dran</button>` : '') + plusKnoepfe(b);
  } else if (b.art === 'lehrer') {
    inhalt = `<span class="blass">Pluspunkt für mündlichen Beitrag</span>`;
    rechts = plusKnoepfe(b);
  } else if (b.art === 'antwort') {
    badge = f ? `<span class="chip blau">F${f.nr}</span>` : '';
    if (f && f.typ === 'auswahl') {
      const i = f.optionen.findIndex(o => o.k === b.w); const o = f.optionen[i];
      inhalt = `<span class="okey o${i % 6}">${esc(b.w)}</span> ${o && o.t ? esc(o.t) : ''}`;
      rechts = b.b == null ? '' : `<span class="auto ${Number(b.b) >= 1 ? 'ok' : 'bad'}">${Number(b.b) >= 1 ? '✓' : '✗'}</span>`;
    } else {
      inhalt = esc(b.t);
      rechts = (f && bewertbar(f) ? `<div class="bew">
          <button class="bw ok ${b.b != null && Number(b.b) >= 1 ? (b.m ? 'an' : 'auto') : ''}" data-akt="bew" data-b="${b.id}" data-v="1" title="richtig">✓</button>
          <button class="bw bad ${b.b != null && Number(b.b) === 0 ? (b.m ? 'an' : 'auto') : ''}" data-akt="bew" data-b="${b.id}" data-v="0" title="nicht richtig">✗</button></div>` : '') + plusKnoepfe(b);
    }
  } else {
    badge = kompakt ? '' : '<span class="chip">💬</span>';
    inhalt = esc(b.t);
    rechts = plusKnoepfe(b);
  }
  const neu = !S.erstesMal && !S.gesehen.has(b.id + ':' + b.a + ':' + b.h);
  return `<div class="msg ${neu ? 'frisch' : ''} ${b.art === 'lehrer' ? 'lehrer' : ''}">
    <span class="ava" style="background:${anonym ? '#b9b4a8' : farbe(b.l)}">${anonym ? '?' : esc(initialen(name(b.l)))}</span>
    <div class="wachs"><div class="msg-kopf"><b>${nm(name(b.l))}</b><time>${uhrzeit(b.e)}</time>${badge}${b.a > 0 ? '<span class="blass">· geändert</span>' : ''}</div>
      <div class="msg-text">${inhalt}</div></div>
    <div class="msg-rechts">${rechts}</div>
  </div>`;
}

function zeichneChat(alle) {
  let l = alle;
  if (S.filter === 'meldung') l = alle.filter(b => b.art === 'text' || b.art === 'hand');
  if (S.filter === 'antwort') l = alle.filter(b => b.art === 'antwort');
  const sig = JSON.stringify([l.map(b => [b.id, b.nr]), anonym, S.filter]);
  if (sig === S.chatSig) return;
  S.chatSig = sig;
  const c = $('#chatliste');
  const unten = c.scrollHeight - c.scrollTop - c.clientHeight < 60;
  const alt = c.scrollTop;
  const key = b => b.id + ':' + b.a + ':' + b.h;
  const neue = S.erstesMal ? 0 : l.filter(b => !S.gesehen.has(key(b))).length;
  c.innerHTML = l.length ? l.map(b => msgHtml(b, false)).join('')
    : `<div class="blass mitte" style="margin:auto;padding:20px">Noch nichts angekommen.<br><span class="klein">Hier erscheint alles, was die Lernenden melden, schreiben oder antworten – nur für dich.</span></div>`;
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
    if (S.sort === 'wert') return (b.S ?? -1) - (a.S ?? -1) || a.name.localeCompare(b.name, 'de');
    return a.name.localeCompare(b.name, 'de');
  });
  const anw = zeilen.filter(r => r.da);
  const schnitt = anw.length ? anw.reduce((s, r) => s + r.me, 0) / anw.length : 0;
  const s = S.D.kurs.notenschluessel;
  $('#klasse').innerHTML = (anw.length ? `<div class="klasse-schnitt">Ø ${zahl(schnitt)} Meldungen pro Person · ${anw.filter(r => r.me === 0).length} noch ohne Meldung</div>` : '') +
    (z.length ? z.map(r => {
      let akt = '';
      if (f && f.status !== 'geplant' && r.da) {
        const b = S.beitraege && [...S.beitraege.values()].find(x => x.f === f.id && x.l === r.id);
        akt = !b ? '<span class="blass">–</span>' : !bewertbar(f) || b.b == null ? '<span style="color:var(--blue)">•</span>'
          : Number(b.b) >= 1 ? '<span style="color:var(--ok)">✓</span>' : '<span style="color:var(--bad)">✗</span>';
      }
      return `<div class="kz ${r.da ? '' : 'fehlt'}">
        <span class="punkt ${r.online ? 'on' : ''}"></span>
        <div class="wachs"><b>${nm(r.name)}</b>${r.da && r.me === 0 ? ' <span class="chip grau">still</span>' : ''}
          <div class="sub">${r.da ? `✋ ${r.me}${r.p ? ` · Plus ${r.pn ? r.pn + '×+' : ''}${r.pn && r.sn ? ' ' : ''}${r.sn ? r.sn + '×★' : ''}` : ''}${r.fa ? ` · Fragen ${r.fm ? zahl(r.fp) + '/' + zahl(r.fm) : r.fa}` : ''}` : 'nicht da'}</div></div>
        ${akt ? `<span class="kz-akt" title="aktuelle Frage">${akt}</span>` : ''}
        ${r.da ? `<span class="nb ${notenFarbe(r.vorschlagWert, s)}" title="${r.S == null ? '' : 'Wert ' + pz(r.S)}">${esc(r.vorschlag || '–')}</span>` : ''}
        ${r.da && !gespeichert() ? `<div class="plus"><button class="pk" data-akt="plusdirekt" data-l="${r.id}" data-v="1" title="Pluspunkt für mündlichen Beitrag">+</button><button class="pk super" data-akt="plusdirekt" data-l="${r.id}" data-v="2" title="Superplus">★</button></div>` : ''}
      </div>`;
    }).join('') : '<div class="blass">Noch keine Lernenden im Kurs.</div>');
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
    if (a === 'filter') { S.filter = b.dataset.v; S.chatSig = ''; zeichneLive(); return; }
    if (a === 'sort') { S.sort = b.dataset.v; S.sig = ''; zeichneLive(); return; }
    if (a === 'anonym') { anonym = !anonym; localStorage.setItem('dm_anonym', anonym ? '1' : '0'); S.sig = ''; S.chatSig = ''; S.meldeSig = ''; zeichneLive(); return; }
    if (a === 'beamer') { beamer(S.D.kurs.name, S.D.kurs.code); return; }
    if (a === 'ende') { location.hash = '#/auswertung/' + S.id; return; }
    if (a === 'sel') { S.sel = fid; S.sig = ''; zeichneLive(); return; }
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
    if (a === 'plus') {
      const bt = S.beitraege.get(b.dataset.b); if (!bt) return;
      const v = Number(b.dataset.v);
      const neu = Number(bt.p || 0) === v ? 0 : v;
      bt.p = neu; S.chatSig = ''; S.sig = ''; S.meldeSig = ''; zeichneLive();
      await rpc('dm_l_plus', { p_token: token, p_beitrag: bt.id, p_plus: neu });
    }
    if (a === 'plusdirekt') {
      const v = Number(b.dataset.v), lid = b.dataset.l;
      const r = await rpc('dm_l_plus_direkt', { p_token: token, p_stunde: S.id, p_lernender: lid, p_plus: v });
      toastRueck(`${v === 2 ? '★ Superplus' : '+ Pluspunkt'} für ${anonym ? 'diese Person' : name(lid)}`, async () => {
        try { await rpc('dm_l_plus', { p_token: token, p_beitrag: r.id, p_plus: 0 }); S.beitraege.delete(r.id); await liveTick(); } catch (err) { toast(err.message, true); }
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
    if (a === 'bew') {
      const bt = S.beitraege.get(b.dataset.b); if (!bt) return;
      const w = Number(b.dataset.v);
      const zurueck = bt.m && bt.b != null && Number(bt.b) === w;
      await rpc('dm_l_bewerten', { p_token: token, p_beitrag: bt.id, p_bewertung: zurueck ? null : w });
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
          <div class="hinweis">Mit Musterlösung: passende Antworten zählen automatisch als richtig (Groß-/Kleinschreibung und Satzzeichen egal). Ohne Musterlösung: offene Frage – gute Antworten belohnst du mit + oder ★.</div>`
        : `
          ${art === 'abcd' ? `<label>Anzahl Antworten</label><div class="segment">${[2, 3, 4, 5, 6].map(n => `<button data-anz="${n}" class="${anzahl === n ? 'aktiv' : ''}">${n}</button>`).join('')}</div>` : ''}
          <label>Antworten &amp; Lösung <span class="blass" style="font-weight:400">(Text optional – richtige antippen)</span></label>
          <div class="fe-opts">${ks.map((k, i) => `<div class="fe-opt">
            <span class="okey o${i % 6}" style="min-width:${k.length > 2 ? 74 : 38}px;height:38px">${esc(k)}</span>
            ${art === 'abcd' ? `<input data-ot="${k}" maxlength="200" value="${esc(texte[k] || '')}" placeholder="Antworttext (optional)">` : '<span style="flex:1"></span>'}
            <button class="fe-r ${richtig.has(k) ? 'an' : ''}" data-r="${esc(k)}">${richtig.has(k) ? '✓ richtig' : 'richtig?'}</button></div>`).join('')}</div>
          <div class="hinweis">Die richtige Antwort kannst du auch später festlegen – alles wird dann neu ausgewertet.</div>`}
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

// ================= Abschluss / Tagesnoten =================
function formelText(kurs) {
  const g = Number(kurs.gewicht_fragen);
  const teile = g === 1 ? 'nur Fragen' : g === 0 ? 'nur Mitarbeit' : `${Math.round(g * 100)} % Fragen + ${Math.round((1 - g) * 100)} % Mitarbeit`;
  return `Wert = ${teile}. Mitarbeit: ${zahl(kurs.plus_ziel)} Pluspunkte = 100 % (★ zählt doppelt). Meldungen ohne Plus zählen nicht negativ. ${kurs.unbeantwortet_falsch ? 'Unbeantwortete Fragen zählen als falsch.' : ''}`;
}
async function ansichtAuswertung(id) {
  const d = await rpc('dm_l_stunde', { p_token: token, p_stunde: id, p_seit: 0 });
  setPfad(`<a href="#/">Kurse</a> › <a href="#/verlauf/${d.kurs.id}">${esc(d.kurs.name)}</a> › Auswertung`);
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
    <div class="reihe zw" style="margin:4px 0 14px">
      <div><h1>Stunde auswerten</h1><div class="blass">${esc(d.kurs.name)} · ${datumLang(d.stunde.datum)}${d.stunde.titel ? ' · ' + esc(d.stunde.titel) : ''}</div></div>
      <span class="chip ${istGesp ? 'ok' : 'live'}" style="align-self:flex-start">${istGesp ? 'gespeichert' : 'noch nicht gespeichert'}</span>
    </div>
    <div class="kpi-reihe">
      <div class="kpi"><b>${anw.length}</b><span>anwesend</span></div>
      <div class="kpi"><b>${sum('me')}</b><span>Meldungen (Ø ${zahl(anw.length ? sum('me') / anw.length : 0)})</span></div>
      <div class="kpi"><b>${sum('pn') + sum('sn')}</b><span>Pluspunkte vergeben (${sum('sn')} ★)</span></div>
      <div class="kpi"><b>${gestellt.length}</b><span>Fragen gestellt</span></div>
    </div>
    ${ohneLoesung.length ? `<div class="warn">⚠︎ Ohne richtige Antwort: ${ohneLoesung.map(f => 'F' + f.nr).join(', ')} – diese Fragen zählen nicht. <a href="#/stunde/${id}">Zur Stunde → festlegen</a></div>` : ''}
    <div class="hinweis" style="margin:10px 0 12px">${formelText(d.kurs)} <a href="#/kurs/${d.kurs.id}">Einstellungen</a></div>
    <div class="tab-wrap">
      <table class="daten karten" id="at">
        <thead><tr><th class="name">Name</th><th>Da</th><th>✋ Meldungen</th><th>Plus</th><th>❓ Fragen</th><th>Mitarbeit</th><th>Wert</th><th>Vorschlag</th><th>Tagesnote</th><th>Bemerkung</th></tr></thead>
        <tbody>${R.map((r, i) => `
          <tr class="${r.da ? '' : 'aus'}" data-i="${i}">
            <td class="name">${esc(r.name)}</td>
            <td class="da" data-l="Anwesend"><input type="checkbox" data-f="da" ${r.da ? 'checked' : ''} style="width:22px;height:22px;accent-color:var(--ink)"></td>
            <td class="zahl" data-l="Meldungen">${r.me}</td>
            <td class="zahl" data-l="Plus">${r.pn || r.sn ? `${r.pn ? r.pn + '× +' : ''}${r.pn && r.sn ? ' · ' : ''}${r.sn ? r.sn + '× ★' : ''}` : '–'}</td>
            <td class="zahl" data-l="Fragen">${r.F == null ? '–' : `${zahl(r.fp)}/${zahl(r.fm)} <span class="blass">(${pz(r.F)})</span>`}</td>
            <td class="zahl" data-l="Mitarbeit">${r.M == null ? '–' : pz(r.M)}</td>
            <td class="zahl" data-l="Wert"><b>${r.da ? pz(r.S) : '–'}</b></td>
            <td data-l="Vorschlag"><span class="nb ${notenFarbe(r.vorschlagWert, s)}">${esc(r.vorschlag || '–')}</span></td>
            <td data-l="Tagesnote"><select data-f="note" ${r.da ? '' : 'disabled'}>${notenOpts(r.note)}</select></td>
            <td data-l="Bemerkung"><input type="text" data-f="bem" maxlength="300" value="${esc(r.bemerkung)}" placeholder="optional"></td>
          </tr>`).join('')}</tbody>
      </table>
    </div>
    ${R.length ? '' : '<div class="karte leer luft">Noch keine Lernenden im Kurs.</div>'}
    <div class="reihe zw luft nodruck">
      <a href="#/stunde/${id}"><button class="rand">← Zurück zur Stunde</button></a>
      <button class="gelb gross" id="a-speichern">💾 ${istGesp ? 'Änderungen speichern' : 'Speichern &amp; Stunde beenden'}</button>
    </div>`;
  const handler = e => {
    const tr = e.target.closest('tr[data-i]'); if (!tr) return;
    const r = R[+tr.dataset.i];
    if (e.target.dataset.f === 'da') {
      if (r.da === e.target.checked) return;
      r.da = e.target.checked; tr.classList.toggle('aus', !r.da);
      const sel = $('select', tr); sel.disabled = !r.da;
      if (r.da && !r.vorschlag) { const w = wertung(r, L, d.kurs); Object.assign(r, w); const vv = w.S == null ? null : noteFuer(w.S * 100, s); r.vorschlag = vv ? vv.note : ''; }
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
      location.hash = '#/verlauf/' + d.kurs.id;
    } catch (e) { toast(e.message, true); }
  };
}

// ================= Statistik & mündliche Note =================
async function ansichtVerlauf(kid) {
  const V = await rpc('dm_l_verlauf', { p_token: token, p_kurs: kid });
  setPfad(`<a href="#/">Kurse</a> › ${esc(V.kurs.name)} › Statistik`);
  zeige('v-verlauf');
  const kurs = V.kurs, s = kurs.notenschluessel;
  const stunden = V.stunden;
  const tage = stunden.filter(x => x.status === 'gespeichert');
  const offen = stunden.filter(x => x.status === 'offen');
  const R = V.lernende.map(l => {
    let me = 0, pn = 0, sn = 0, p = 0, fp = 0, fm = 0, da = 0, sumS = 0, nS = 0, sumW = 0, nW = 0;
    for (const st of stunden) {
      const a = st.stat.pro[l.id];
      if (!a || !a.da) continue;
      da++; me += a.me; pn += a.pn; sn += a.sn; p += a.p;
      const w = wertung(a, st.stat, kurs);
      fp += a.fp; fm += w.fm;
      if (w.S != null) { sumS += w.S; nS++; }
    }
    for (const t of tage) { const n = t.noten[l.id]; if (n && n.a && n.w != null) { sumW += Number(n.w); nW++; } }
    const schnitt = nW ? sumW / nW : null;
    const wert = nS ? sumS / nS : null;
    const vs = schnitt != null ? noteNachWert(schnitt, s) : wert != null ? noteFuer(wert * 100, s) : null;
    const e = V.endnoten[l.id];
    return { ...l, me, pn, sn, p, fp, fm, da, schnitt, wert, proStunde: da ? me / da : null,
      vorschlag: vs ? vs.note : '', vorschlagWert: vs ? vs.wert : null,
      note: e ? (e.n || '') : (vs ? vs.note : ''), bemerkung: e ? (e.x || '') : '', gespeichert: !!e };
  });
  const aktiv = R.filter(r => r.da > 0);
  const avg = k => aktiv.length ? aktiv.reduce((x, r) => x + (r[k] || 0), 0) / aktiv.length : 0;
  const notenOpts = sel => `<option value="">–</option>` + sortiert(s).map(r => `<option ${r.note === sel ? 'selected' : ''}>${esc(r.note)}</option>`).join('');
  const v = $('#v-verlauf');
  v.innerHTML = `
    <div class="reihe zw" style="margin:4px 0 14px">
      <div><h1>Statistik &amp; mündliche Note</h1><div class="blass">${esc(kurs.name)} · ${stunden.length} ${stunden.length === 1 ? 'Stunde' : 'Stunden'}</div></div>
      <div class="reihe nodruck"><button class="rand klein" id="v-csv">⬇ CSV (Excel)</button><button class="rand klein" id="v-druck">🖨 Drucken</button></div>
    </div>
    ${offen.length ? `<div class="warn nodruck" style="margin:0 0 14px">Noch nicht gespeichert: ${offen.map(o => datumMittel(o.datum)).join(', ')}. Meldungen und Pluspunkte sind unten schon enthalten, die Tagesnote fehlt noch.
      <a href="#/auswertung/${offen[0].id}">Jetzt speichern →</a></div>` : ''}
    <div class="kpi-reihe">
      <div class="kpi"><b>${zahl(avg('me'))}</b><span>Ø Meldungen pro Person</span></div>
      <div class="kpi"><b>${zahl(avg('proStunde'))}</b><span>Ø Meldungen pro Stunde</span></div>
      <div class="kpi"><b>${zahl(avg('pn') + avg('sn'))}</b><span>Ø Pluspunkte pro Person</span></div>
    </div>
    <div class="tab-wrap luft">
      <table class="daten" id="vt">
        <thead><tr><th class="name">Name</th>
          ${tage.map(t => `<th class="zelle-note" title="${esc(t.titel || '')}"><a href="#/auswertung/${t.id}" style="color:inherit">${esc(datumKurz(t.datum))}</a></th>`).join('')}
          <th title="Meldungen gesamt">✋ Meldungen</th><th title="Meldungen pro anwesender Stunde">pro Std.</th><th title="Pluspunkte : Meldungen">Plus : Meld.</th><th>❓ Fragen</th>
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
            <td class="zahl">${r.pn + r.sn} : ${r.me}${r.sn ? ` <span class="blass">(${r.sn} ★)</span>` : ''}</td>
            <td class="zahl">${r.fm ? pz(r.fp / r.fm) : '–'}</td>
            <td class="zahl">${r.schnitt == null ? '–' : zahl(r.schnitt, 2)}</td>
            <td><span class="nb ${notenFarbe(r.vorschlagWert, s)}">${esc(r.vorschlag || '–')}</span></td>
            <td><select data-f="note">${notenOpts(r.note)}</select>${r.gespeichert ? '' : ' <span class="blass klein nodruck">Vorschlag</span>'}</td>
            <td><input type="text" data-f="bem" maxlength="300" value="${esc(r.bemerkung)}" placeholder="optional"></td>
          </tr>`).join('')}
          ${aktiv.length ? `<tr class="schnitt-zeile"><td class="name">Ø Klasse</td>${tage.map(() => '<td></td>').join('')}
            <td class="zahl">${zahl(avg('me'))}</td><td class="zahl">${zahl(avg('proStunde'))}</td><td class="zahl">${zahl(avg('pn') + avg('sn'))} : ${zahl(avg('me'))}</td><td></td><td></td><td></td><td></td><td></td></tr>` : ''}
        </tbody>
      </table>
    </div>
    ${R.length ? '' : '<div class="karte leer luft">Noch keine Lernenden.</div>'}
    <div class="reihe zw luft nodruck">
      <span class="blass klein" style="max-width:560px">Vorschlag = Durchschnitt der Tagesnoten (auf deinen Notenschlüssel gerundet); ohne Tagesnoten aus dem Ø-Wert aller Stunden. ▲/▼ = über/unter dem Klassendurchschnitt bei den Meldungen.</span>
      <button class="gelb gross" id="v-speichern">💾 Mündliche Noten speichern</button>
    </div>
    <div class="karte luft nodruck">
      <h2>Alle Stunden</h2>
      <div class="liste">${stunden.length ? stunden.slice().reverse().map(t => {
        const pro = Object.values(t.stat.pro).filter(a => a.da);
        const me = pro.reduce((x, a) => x + a.me, 0), pl = pro.reduce((x, a) => x + a.pn + a.sn, 0);
        return `<div class="zeile">
          <div class="wachs"><div class="titel">${esc(datumMittel(t.datum))}${t.titel ? ' · ' + esc(t.titel) : ''}</div>
            <div class="sub">${pro.length} da · ${me} Meldungen · ${pl} Plus · ${t.stat.fn} ${t.stat.fn === 1 ? 'Frage' : 'Fragen'}</div></div>
          <span class="chip ${t.status === 'offen' ? 'live' : 'ok'}">${t.status === 'offen' ? 'offen' : 'gespeichert'}</span>
          <a href="#/stunde/${t.id}"><button class="zweit klein">Stunde</button></a>
          <a href="#/auswertung/${t.id}"><button class="zweit klein">Noten</button></a>
          <button class="rot-text klein" data-weg="${t.id}" data-d="${esc(datumMittel(t.datum))}" title="Stunde löschen">🗑</button>
        </div>`; }).join('') : '<div class="blass">Noch keine Stunden.</div>'}</div>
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
      'Pluspunkte (+)', 'Superplus (★)', 'Fragen richtig', 'Ø Tagesnote', 'Vorschlag', 'Mündliche Note', 'Bemerkung'];
    const zeilen = R.map(r => [r.name, ...tage.map(t => { const n = t.noten[r.id]; return !n ? '' : !n.a ? 'fehlt' : (n.n || ''); }),
      r.me, r.proStunde == null ? '' : zahl(r.proStunde), r.pn, r.sn, r.fm ? Math.round(r.fp / r.fm * 100) + ' %' : '',
      r.schnitt == null ? '' : zahl(r.schnitt, 2), r.vorschlag, r.note, r.bemerkung]);
    const csv = '﻿' + [kopfz, ...zeilen].map(z => z.map(zelle).join(';')).join('\r\n');
    const a = document.createElement('a');
    a.href = URL.createObjectURL(new Blob([csv], { type: 'text/csv;charset=utf-8' }));
    a.download = 'Meldo ' + kurs.name.replace(/[^\p{L}\p{N} _-]/gu, '') + '.csv';
    document.body.appendChild(a); a.click(); a.remove();
  };
  v.onclick = async e => {
    const b = e.target.closest('[data-weg]'); if (!b) return;
    if (!await dialog({ titel: 'Stunde löschen?', text: `Die Stunde vom ${esc(b.dataset.d)} mit allen Meldungen, Antworten und Tagesnoten wird gelöscht.`, ok: 'Löschen', gefahr: true })) return;
    try { await rpc('dm_l_stunde_aktion', { p_token: token, p_stunde: b.dataset.weg, p_aktion: 'loeschen' }); toast('Gelöscht'); route(); }
    catch (err) { toast(err.message, true); }
  };
}

route();
