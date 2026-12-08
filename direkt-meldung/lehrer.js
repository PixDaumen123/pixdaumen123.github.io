// Direkt-Meldung – Lehrkraft-Bereich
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
        <div class="b-titel">${esc(name)}</div>
        <div class="b-label">Kurscode</div>
        <div class="b-code">${esc(code)}</div>
        <div class="b-label">Seite</div>
        <div class="b-url">pixdaumen123.github.io/direkt-meldung</div>
        <ol class="b-schritte"><li>QR-Code scannen oder Seite öffnen</li><li>„Neues Konto“ – Name, Benutzername, Passwort</li><li>Kurscode eingeben – fertig ✋</li></ol>
      </div>
    </div>`;
  el.querySelector('.zu').onclick = () => el.remove();
  document.addEventListener('keydown', function esc_(e) { if (e.key === 'Escape') { el.remove(); document.removeEventListener('keydown', esc_); } });
  document.body.appendChild(el);
}

// ================= Kursübersicht =================
async function ansichtKurse() {
  const d = await rpc('dm_l_kurse', { p_token: token });
  ichName = d.name; kopf(); setPfad('');
  zeige('v-kurse');
  const v = $('#v-kurse');
  v.innerHTML = `
    <div class="reihe zw" style="margin:4px 0 18px">
      <div><h1>Hallo, ${esc(d.name)}!</h1><div class="blass">${datumLang(d.heute)}</div></div>
    </div>
    <div class="kursgitter">
      ${d.kurse.map(k => `
        <div class="kurskarte">
          <div class="reihe zw"><h2>${esc(k.name)}</h2>${k.offen ? '<span class="chip live">Stunde offen</span>' : ''}</div>
          <div class="blass klein">${k.lernende} Lernende · ${k.gespeichert} gespeicherte ${k.gespeichert === 1 ? 'Stunde' : 'Stunden'}</div>
          <button class="code-knopf" data-akt="beamer" data-n="${esc(k.name)}" data-c="${esc(k.code)}"><span>Beitritt zeigen 📽</span><b>${esc(k.code)}</b></button>
          <button class="gross voll ${k.offen ? 'gelb' : ''}" data-akt="start" data-k="${k.id}" ${k.offen ? `data-s="${k.offen.id}"` : ''}>
            ${k.offen ? '▶ Zur offenen Stunde' : '▶ Stunde starten'}</button>
          <div class="reihe">
            <a class="wachs" href="#/verlauf/${k.id}" style="text-decoration:none"><button class="zweit klein voll">📊 Verlauf &amp; Noten</button></a>
            <a class="wachs" href="#/kurs/${k.id}" style="text-decoration:none"><button class="zweit klein voll">⚙️ Kurs &amp; Lernende</button></a>
          </div>
        </div>`).join('')}
      <button class="neu-karte" data-akt="neu">＋ Neuen Kurs anlegen</button>
    </div>
    <details class="anleitung" ${d.kurse.length ? '' : 'open'}>
      <summary>So funktioniert’s</summary>
      <ol>
        <li><b>Kurs anlegen</b> und „Beitritt zeigen“ an den Beamer werfen – die Lernenden legen ein Konto an und geben den Code ein.</li>
        <li>Unter <b>Kurs &amp; Lernende</b> den <b>Notenschlüssel</b> festlegen (Prozent → Note).</li>
        <li><b>Stunde starten</b> und Fragen stellen: A–D, Ja/Nein, Richtig/Falsch oder Freitext. Alle antworten gleichzeitig – nur du siehst die Antworten.</li>
        <li>Richtige Antwort vorher oder nachträglich festlegen, Freitext mit ✓ ½ ✗ bewerten.</li>
        <li><b>Stunde beenden</b>: Quote und Notenvorschlag je Person prüfen, anpassen, speichern.</li>
        <li>Im <b>Verlauf</b> siehst du alle Tage und speicherst am Ende die <b>mündliche Note</b>.</li>
      </ol>
    </details>`;
  v.onclick = async e => {
    const b = e.target.closest('[data-akt]'); if (!b) return;
    if (b.dataset.akt === 'beamer') beamer(b.dataset.n, b.dataset.c);
    if (b.dataset.akt === 'neu') {
      const r = await dialog({ titel: 'Neuer Kurs', ok: 'Anlegen', felder: [{ label: 'Kursname', platzhalter: 'z. B. 10b Englisch' }] });
      if (!r || !r[0].trim()) return;
      try { const k = await rpc('dm_l_kurs_anlegen', { p_token: token, p_name: r[0] }); toast('Kurs angelegt ✓'); location.hash = '#/kurs/' + k.id; }
      catch (err) { toast(err.message, true); }
    }
    if (b.dataset.akt === 'start') {
      if (b.dataset.s) { location.hash = '#/stunde/' + b.dataset.s; return; }
      const r = await dialog({ titel: 'Stunde starten', ok: '▶ Starten', felder: [
        { label: 'Thema (optional)', platzhalter: 'z. B. Trad Wives – Diskussion' },
        { label: 'Datum', typ: 'date', wert: d.heute, hinweis: 'Liegt das Datum in der Zukunft, sehen die Lernenden die Stunde erst an diesem Tag – so kannst du Fragen vorbereiten.' }] });
      if (!r) return;
      try {
        const s = await rpc('dm_l_stunde_neu', { p_token: token, p_kurs: b.dataset.k, p_datum: r[1] || null, p_titel: r[0] });
        location.hash = '#/stunde/' + s.id;
      } catch (err) { toast(err.message, true); }
    }
  };
}

// ================= Kurs & Lernende =================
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
          <div class="klein mono blass" style="word-break:break-all" id="k-url">${esc(url)}</div>
        </div>
      </div>
      <div class="reihe luft">
        <button class="gelb" data-akt="beamer">📽 Am Beamer zeigen</button>
        <button class="rand" data-akt="kopieren">📋 Link kopieren</button>
        <button class="rand" data-akt="code">🔄 Neuer Code</button>
      </div>
      <div class="hinweis">Neuer Code: Der alte gilt dann nicht mehr – wer schon im Kurs ist, bleibt drin.</div>
    </div>

    <div class="karte">
      <h2>Einstellungen</h2>
      <label for="k-name">Kursname</label>
      <input id="k-name" maxlength="60" value="${esc(k.name)}">
      <label style="margin-top:18px">Notenschlüssel</label>
      <div class="hinweis" style="margin-top:0">Ab welcher Quote richtiger Antworten welche Note vorgeschlagen wird. Du kannst jede Note später noch anpassen.</div>
      <div class="segment luft" id="ns-vorlagen">
        ${Object.entries(VORLAGEN).map(([id, v]) => `<button data-v="${id}">${esc(v.name)}</button>`).join('')}
      </div>
      <div class="ns-kopf luft"><span></span><span>Quote ab</span><span></span><span>Note</span><span class="wert-zelle">Wert ⓘ</span><span></span></div>
      <div class="ns-tabelle" id="ns"></div>
      <div class="reihe luft"><button class="zweit klein" id="ns-plus">＋ Stufe</button><span class="blass klein" id="ns-bsp"></span></div>
      <div class="hinweis">„Wert“ wird für Durchschnitte genutzt (z. B. 2+ = 1,7 · 2- = 2,3). Bei Punkten = Punktzahl.</div>
      <label class="schalter"><input type="checkbox" id="k-unb" ${k.unbeantwortet_falsch ? 'checked' : ''}>
        <span><b>Nicht beantwortete Fragen zählen als falsch</b><br><span class="blass klein">Gilt nur für Lernende, die in der Stunde angemeldet waren. Wer fehlt, bekommt keine Tagesnote.</span></span></label>
      <div class="reihe end luft"><button id="k-speichern">💾 Speichern</button></div>
    </div>

    <div class="karte">
      <div class="reihe zw"><h2 style="margin:0">Lernende (${d.lernende.length})</h2></div>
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
      <p class="blass klein">Löscht den Kurs mit allen Stunden, Antworten und Noten. Die Konten der Lernenden bleiben bestehen.</p>
      <button class="rot luft" data-akt="loeschen">Kurs endgültig löschen</button>
    </div>`;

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
    if (schluessel.some(r => isNaN(r.ab) || isNaN(r.wert))) return toast('Bitte alle Zahlen ausfüllen.', true);
    try {
      const r = await rpc('dm_l_kurs_speichern', { p_token: token, p_kurs: k.id, p_name: $('#k-name').value,
        p_notenschluessel: schluessel, p_unbeantwortet_falsch: $('#k-unb').checked });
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
      if (!await dialog({ titel: 'Neuen Kurscode erzeugen?', text: 'Der bisherige Code funktioniert dann nicht mehr.', ok: 'Neuer Code' })) return;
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
      if (!await dialog({ titel: 'Aus dem Kurs entfernen?', text: `${esc(b.dataset.n)} kann mit dem Code wieder beitreten. Gespeicherte Noten bleiben im Verlauf.`, ok: 'Entfernen', gefahr: true })) return;
      try { await rpc('dm_l_lernende_aktion', { p_token: token, p_kurs: k.id, p_lernender: b.dataset.l, p_aktion: 'entfernen' }); route(); }
      catch (err) { toast(err.message, true); }
    }
    if (a === 'loeschen') {
      const r = await dialog({ titel: 'Kurs wirklich löschen?', text: 'Alle Stunden, Antworten und Noten dieses Kurses werden gelöscht. Das lässt sich nicht rückgängig machen.',
        ok: 'Endgültig löschen', gefahr: true, felder: [{ label: 'Zur Bestätigung den Kursnamen eingeben', platzhalter: k.name }] });
      if (!r) return;
      if (r[0].trim() !== k.name) return toast('Name stimmt nicht – nichts gelöscht.', true);
      try { await rpc('dm_l_kurs_aktion', { p_token: token, p_kurs: k.id, p_aktion: 'loeschen' }); toast('Kurs gelöscht'); location.hash = '#/'; }
      catch (err) { toast(err.message, true); }
    }
  };
}

// ================= Auswertung (gemeinsam für Live, Abschluss) =================
function bewertbar(f) { return f.typ === 'text' || (f.richtig && f.richtig.length > 0); }
function auswerten(D, beitraege) {
  const gestellt = D.fragen.filter(f => f.status !== 'geplant');
  const anw = new Map(D.anwesenheit.map(a => [a.id, a.online]));
  const proL = new Map(D.lernende.map(l => [l.id, { l, antworten: new Map(), frei: [] }]));
  for (const b of beitraege) { const e = proL.get(b.l); if (!e) continue; if (b.f) e.antworten.set(b.f, b); else e.frei.push(b); }
  const s = D.kurs.notenschluessel;
  return [...proL.values()].map(({ l, antworten, frei }) => {
    let punkte = 0, moeglich = 0, beantwortet = 0, unbewertet = 0, richtigN = 0;
    const da = anw.has(l.id) || antworten.size > 0 || frei.length > 0;
    for (const f of gestellt) {
      const b = antworten.get(f.id), g = Number(f.gewicht);
      if (b) {
        beantwortet++;
        if (b.b == null) unbewertet++;
        else { punkte += Number(b.b) * g; moeglich += g; if (Number(b.b) === 1) richtigN++; }
      } else if (D.kurs.unbeantwortet_falsch && da && bewertbar(f)) moeglich += g;
    }
    let meldungenBewertet = 0;
    for (const b of frei) if (b.b != null) { punkte += Number(b.b); moeglich += 1; meldungenBewertet++; }
    const quote = moeglich > 0 ? punkte / moeglich : null;
    const v = quote == null ? null : noteFuer(quote * 100, s);
    return { id: l.id, name: l.name, da, online: !!anw.get(l.id), antworten, beantwortet, gestellt: gestellt.length,
      unbewertet, punkte, moeglich, quote, richtigN, meldungen: frei.length, meldungenBewertet,
      vorschlag: v ? v.note : '', vorschlagWert: v ? v.wert : null };
  });
}
function frageStat(f, beitraege) {
  const ant = beitraege.filter(b => b.f === f.id);
  const pro = new Map((f.optionen || []).map(o => [o.k, []]));
  let r = 0, h = 0, x = 0, u = 0, summe = 0;
  for (const b of ant) {
    if (b.w != null && pro.has(b.w)) pro.get(b.w).push(b);
    if (b.b == null) u++; else { summe += Number(b.b); if (Number(b.b) === 1) r++; else if (Number(b.b) === 0.5) h++; else x++; }
  }
  const bewertet = r + h + x;
  return { ant, pro, r, h, x, u, quote: bewertet ? summe / bewertet : null };
}

// ================= Live-Stunde =================
const LIVE = poller(liveTick, 2000);
let S = null; // Zustand der offenen Stunde

async function ansichtStunde(id) {
  const d = await rpc('dm_l_stunde', { p_token: token, p_stunde: id, p_seit: 0 });
  S = { id, D: d, beitraege: new Map(), stand: 0, sel: null, filter: 'alle', tab: 'frage', rechts: 'chat', sort: 'name',
        gesehen: new Set(), erstesMal: true, sig: '', chatSig: '' };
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
  for (const [id, b] of S.beitraege) if (b.f && !fids.has(b.f)) S.beitraege.delete(id);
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
        <button class="gelb klein" data-akt="ende" id="ls-ende">Stunde beenden &amp; bewerten →</button>
      </div>
    </div>
    <div id="ls-banner"></div>
    <div class="segment live-tabs" id="ls-tabs">
      <button data-akt="tab" data-t="frage">❓ Frage</button>
      <button data-akt="tab" data-t="chat">💬 Chat <span id="ls-neu"></span></button>
      <button data-akt="tab" data-t="klasse">👥 Klasse</button>
    </div>
    <div class="lraster" id="live">
      <div class="panel" id="p-frage">
        <div id="buehne"></div>
        <div class="box">
          <div class="box-kopf"><h3>Neue Frage – sofort starten</h3><span class="blass klein">Frage mündlich stellen, Lernende tippen</span></div>
          <div class="schnell-gitter">
            <button class="zweit" data-akt="schnell" data-v="abcd">A–D<small>4 Antworten</small></button>
            <button class="zweit" data-akt="schnell" data-v="abc">A–C<small>3 Antworten</small></button>
            <button class="zweit" data-akt="schnell" data-v="ab">A / B<small>2 Antworten</small></button>
            <button class="zweit" data-akt="schnell" data-v="janein">Ja / Nein</button>
            <button class="zweit" data-akt="schnell" data-v="rf">Richtig / Falsch</button>
            <button class="zweit" data-akt="schnell" data-v="text">Freitext<small>schreiben</small></button>
          </div>
          <button class="rand voll luft" data-akt="neu">✎ Frage mit Text &amp; Lösung vorbereiten …</button>
        </div>
        <div class="box">
          <div class="box-kopf"><h3>Fragen dieser Stunde</h3><span class="blass klein" id="fl-info"></span></div>
          <div class="liste" id="fragen-liste"></div>
        </div>
      </div>
      <div class="panel" id="p-chat">
        <div class="box">
          <div class="box-kopf"><h3>💬 Alle Meldungen</h3>
            <div class="segment" id="chat-filter" style="padding:3px">
              <button data-akt="filter" data-v="alle">Alle</button><button data-akt="filter" data-v="meldung">Meldungen</button><button data-akt="filter" data-v="frage">Akt. Frage</button>
            </div></div>
          <div class="chatliste" id="chatliste"></div>
        </div>
      </div>
      <div class="panel" id="p-klasse">
        <div class="box">
          <div class="box-kopf"><h3>👥 Klasse – Stand jetzt</h3>
            <div class="segment" style="padding:3px"><button data-akt="sort" data-v="name">A–Z</button><button data-akt="sort" data-v="quote">Quote</button></div></div>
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

function zeichneLive() {
  const D = S.D, alle = liste();
  const zeilen = auswerten(D, alle);
  const online = zeilen.filter(z => z.online).length;
  $('#v-stunde').classList.toggle('anonym', anonym);
  $('#ls-anonym').textContent = anonym ? '👁 Namen zeigen' : '🙈 Namen verbergen';
  $('#ls-titel').textContent = D.kurs.name + (D.stunde.titel ? ' · ' + D.stunde.titel : '');
  $('#ls-datum').textContent = datumMittel(D.stunde.datum);
  $('#ls-online').className = 'chip ' + (online ? 'ok' : 'grau');
  $('#ls-online').innerHTML = `<span class="punkt ${online ? 'on' : ''}"></span> ${online} online · ${D.lernende.length} im Kurs`;
  const gesp = D.stunde.status === 'gespeichert';
  $('#ls-ende').innerHTML = gesp ? 'Zur Auswertung →' : 'Stunde beenden &amp; bewerten →';
  let banner = '';
  if (gesp) banner = `<div class="warn" style="margin:0 0 12px">Diese Stunde ist gespeichert. Neue Fragen und Antworten sind erst nach dem Öffnen wieder möglich.
      <div class="reihe luft"><button class="klein" data-akt="oeffnen">Stunde wieder öffnen</button></div></div>`;
  else if (D.stunde.datum > D.heute) banner = `<div class="info" style="margin:0 0 12px">📅 Vorbereitet für ${datumLang(D.stunde.datum)} – die Lernenden sehen die Stunde erst an diesem Tag.</div>`;
  $('#ls-banner').innerHTML = banner;

  const live = $('#live'); live.dataset.tab = S.tab; live.dataset.rechts = S.rechts;
  $$('#ls-tabs button').forEach(b => b.classList.toggle('aktiv', b.dataset.t === S.tab || (S.tab === 'frage' && b.dataset.t === S.rechts && innerWidth >= 820)));
  $$('#chat-filter button').forEach(b => b.classList.toggle('aktiv', b.dataset.v === S.filter));
  $$('#p-klasse .segment button').forEach(b => b.classList.toggle('aktiv', b.dataset.v === S.sort));

  const f = aktuelleFrage();
  const sig = JSON.stringify([D.fragen, D.anwesenheit, S.stand, S.sel, anonym, D.lernende.length, S.sort, f && f.id, D.stunde]);
  if (sig !== S.sig) {
    S.sig = sig;
    zeichneBuehne(f, zeilen, alle);
    zeichneFragenListe(f, alle);
    zeichneKlasse(zeilen, f);
  }
  zeichneChat(alle);
}

function zeichneBuehne(f, zeilen, alle) {
  const box = $('#buehne');
  if (!f) {
    box.innerHTML = `<div class="buehne"><div class="b-nr">Noch keine Frage</div>
      <p class="blass" style="margin-top:6px">Stell eine Frage mündlich und tippe unten z. B. auf <b>A–D</b>. Die Lernenden können dir außerdem jederzeit schreiben.</p></div>`;
    return;
  }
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
      const liste = st.pro.get(o.k) || [];
      const pct = st.ant.length ? Math.round(liste.length / st.ant.length * 100) : 0;
      const ri = f.richtig.includes(o.k);
      return `<div class="b-opt o${i % 6}">
        <button class="okey-btn o${i % 6} ${lang ? 'lang' : ''} ${ri ? 'ist-richtig' : ''}" data-akt="richtig" data-f="${f.id}" data-k="${esc(o.k)}" title="Als richtig markieren">${esc(o.k)}</button>
        <div class="wachs">
          <div class="b-opt-kopf"><span class="ot">${esc(o.t || '')}</span>${ri ? '<span class="chip ok">✓ richtig</span>' : ''}
            <span class="b-zahl">${liste.length} · ${pct} %</span></div>
          <div class="balken"><div style="width:${pct}%"></div></div>
          ${liste.length ? `<div class="namen">${liste.map(b => `<span>${esc(name(b.l))}</span>`).join('')}</div>` : ''}
        </div></div>`;
    }).join('') + `</div>
      <div class="hinweis">Tippe auf ${esc(f.optionen.map(o => o.k).join(' / '))}, um die richtige Antwort festzulegen – auch nachträglich. Mehrere richtige sind möglich.</div>`;
    if (!f.richtig.length && f.status !== 'geplant') inhalt += `<div class="warn">Noch keine richtige Antwort festgelegt – die Antworten zählen erst, wenn du eine markierst.</div>`;
  } else {
    inhalt = (f.loesungen.length ? `<div class="info">Musterlösung: <b>${esc(f.loesungen.join(' / '))}</b> – passende Antworten werden automatisch als richtig erkannt.</div>` : '')
      + `<div class="liste luft">${st.ant.length ? st.ant.map(b => msgHtml(b, true)).join('') : '<div class="blass">Noch keine Antworten.</div>'}</div>`;
  }
  const fehlen = offen ? da.filter(z => !z.antworten.has(f.id)) : [];
  const knoepfe = gespeichert() ? '' : offen
    ? `<button class="rand" data-akt="schliessen" data-f="${f.id}">■ Schließen</button><button data-akt="aufloesen" data-f="${f.id}">Schließen &amp; Auflösung zeigen</button>`
    : f.status === 'geplant'
      ? `<button class="gelb gross" data-akt="starten" data-f="${f.id}">▶ Frage starten</button>`
      : `${f.aufgeloest ? `<button class="rand" data-akt="verbergen" data-f="${f.id}">Auflösung verbergen</button>` : `<button data-akt="aufloesen" data-f="${f.id}">Auflösung zeigen</button>`}
         <button class="rand" data-akt="starten" data-f="${f.id}">↺ Wieder öffnen</button>`;
  box.innerHTML = `<div class="buehne ${offen ? 'offen' : ''}">
    <div class="b-kopf"><span class="b-nr">Frage ${f.nr}</span>${statusChip}<span class="chip grau">${esc(frageArt(f))}</span>
      ${Number(f.gewicht) !== 1 ? `<span class="chip blau">Gewicht ×${zahl(f.gewicht)}</span>` : ''}
      ${f.aufgeloest ? '<span class="chip ok">Auflösung sichtbar</span>' : ''}
      <span style="flex:1"></span>
      <button class="zweit icon" data-akt="bearbeiten" data-f="${f.id}" title="Bearbeiten">✎</button>
      <button class="zweit icon" data-akt="loeschen" data-f="${f.id}" title="Löschen">🗑</button></div>
    ${f.text ? `<div class="b-text">${esc(f.text)}</div>` : '<div class="blass" style="margin-top:6px">🗣️ mündlich gestellt</div>'}
    ${f.status !== 'geplant' ? `<div class="fortschritt"><span>${st.ant.length} von ${bezug} anwesenden</span><div class="bar"><div style="width:${pctAnt}%"></div></div><span>${pctAnt} %</span></div>` : ''}
    ${inhalt}
    ${st.ant.length ? `<div class="stat-reihe"><span class="chip ok">✓ ${st.r}</span><span class="chip half">½ ${st.h}</span><span class="chip bad">✗ ${st.x}</span>
      ${st.u ? `<span class="chip grau">unbewertet ${st.u}</span>` : ''}<span class="chip blau">Quote ${prozent(st.quote)}</span></div>` : ''}
    ${fehlen.length ? `<div class="fehlen">Noch keine Antwort (${fehlen.length}): ${fehlen.map(z => `<b>${nm(z.name)}</b>`).join(', ')}</div>` : ''}
    <div class="reihe luft">${knoepfe}</div>
  </div>`;
}
function gespeichert() { return S.D.stunde.status === 'gespeichert'; }
function name(id) { const l = S.D.lernende.find(x => x.id === id); return l ? l.name : '?'; }

function zeichneFragenListe(akt, alle) {
  const fr = S.D.fragen;
  $('#fl-info').textContent = fr.length ? fr.filter(f => f.status !== 'geplant').length + ' gestellt' : '';
  $('#fragen-liste').innerHTML = fr.length ? fr.slice().reverse().map(f => {
    const st = frageStat(f, alle);
    const rechts = f.status === 'offen' ? '<span class="chip live">läuft</span>'
      : f.status === 'geplant' ? (gespeichert() ? '<span class="chip grau">geplant</span>' : `<button class="gelb klein" data-akt="starten" data-f="${f.id}">▶ Start</button>`)
      : `<span class="chip ${st.quote == null ? 'grau' : st.quote >= .67 ? 'ok' : st.quote >= .34 ? 'half' : 'bad'}">${st.ant.length} · ${prozent(st.quote)}</span>`;
    return `<div class="fz ${akt && akt.id === f.id ? 'aktiv' : ''}" data-akt="sel" data-f="${f.id}">
      <span class="fz-nr">F${f.nr}</span><span class="wachs"><b>${esc(frageArt(f))}</b> ${f.text ? '· ' + esc(f.text) : ''}</span>${rechts}</div>`;
  }).join('') : '<div class="blass klein">Noch keine Fragen. Tipp: Fragen kannst du vorab mit „vorbereiten“ anlegen und später mit ▶ starten.</div>';
}

function msgHtml(b, kompakt) {
  const f = b.f ? S.D.fragen.find(x => x.id === b.f) : null;
  let inhalt;
  if (f && f.typ === 'auswahl') {
    const i = f.optionen.findIndex(o => o.k === b.w); const o = f.optionen[i];
    inhalt = `<span class="okey o${i % 6}">${esc(b.w)}</span> ${o && o.t ? esc(o.t) : ''}`;
  } else inhalt = esc(b.t);
  const badge = f ? `<span class="chip blau">F${f.nr}</span>` : (kompakt ? '' : '<span class="chip">💬 Meldung</span>');
  const neu = !S.erstesMal && !S.gesehen.has(b.id + ':' + b.a);
  return `<div class="msg ${neu ? 'frisch' : ''}">
    <span class="ava" style="background:${anonym ? '#b9b4a8' : farbe(b.l)}">${anonym ? '?' : esc(initialen(name(b.l)))}</span>
    <div class="wachs"><div class="msg-kopf"><b>${nm(name(b.l))}</b><time>${uhrzeit(b.e)}</time>${badge}${b.a > 0 ? '<span class="blass">· geändert</span>' : ''}</div>
      <div class="msg-text">${inhalt}</div></div>
    <div class="bew">${[[1, '✓', 'ok', 'richtig'], [0.5, '½', 'half', 'teilweise'], [0, '✗', 'bad', 'falsch']].map(([w, s, c, t]) =>
      `<button class="bw ${c} ${b.b != null && Number(b.b) === w ? (b.m ? 'an' : 'auto') : ''}" data-akt="bew" data-b="${b.id}" data-v="${w}" title="${t}${b.b != null && Number(b.b) === w && !b.m ? ' (automatisch)' : ''}">${s}</button>`).join('')}</div>
  </div>`;
}

function zeichneChat(alle) {
  const f = aktuelleFrage();
  let l = alle;
  if (S.filter === 'meldung') l = alle.filter(b => !b.f);
  if (S.filter === 'frage') l = f ? alle.filter(b => b.f === f.id) : [];
  const sig = JSON.stringify([l.map(b => [b.id, b.nr]), anonym, S.filter]);
  if (sig === S.chatSig) return;
  S.chatSig = sig;
  const c = $('#chatliste');
  const unten = c.scrollHeight - c.scrollTop - c.clientHeight < 60;
  const alt = c.scrollTop;
  const neue = l.filter(b => !S.gesehen.has(b.id + ':' + b.a) && !S.erstesMal).length;
  c.innerHTML = l.length ? l.map(b => msgHtml(b, false)).join('')
    : `<div class="blass mitte" style="margin:auto;padding:20px">${S.filter === 'meldung' ? 'Noch keine Meldungen.' : 'Noch nichts angekommen.'}<br><span class="klein">Hier erscheint alles, was die Lernenden schreiben oder antworten – nur für dich sichtbar.</span></div>`;
  for (const b of alle) S.gesehen.add(b.id + ':' + b.a);
  if (unten || S.erstesMal) c.scrollTop = c.scrollHeight;
  else {
    c.scrollTop = alt;
    if (neue) {
      const r = document.createElement('button'); r.className = 'runter'; r.id = 'runter'; r.textContent = '↓ ' + neue + ' neu';
      r.onclick = () => { c.scrollTop = c.scrollHeight; r.remove(); };
      c.appendChild(r);
    }
  }
  if (neue && S.tab !== 'chat' && innerWidth < 820) $('#ls-neu').textContent = '(' + neue + ')';
}

function zeichneKlasse(zeilen, f) {
  const z = zeilen.slice().sort((a, b) => {
    if (a.da !== b.da) return a.da ? -1 : 1;
    if (S.sort === 'quote') return (b.quote ?? -1) - (a.quote ?? -1) || a.name.localeCompare(b.name, 'de');
    return a.name.localeCompare(b.name, 'de');
  });
  const s = S.D.kurs.notenschluessel;
  $('#klasse').innerHTML = z.length ? z.map(r => {
    let akt = '';
    if (f && f.status !== 'geplant') {
      const b = r.antworten.get(f.id);
      akt = !b ? '<span class="blass">–</span>' : b.b == null ? '<span style="color:var(--blue)">•</span>'
        : Number(b.b) === 1 ? '<span style="color:var(--ok)">✓</span>' : Number(b.b) === 0.5 ? '<span style="color:var(--half)">½</span>' : '<span style="color:var(--bad)">✗</span>';
    }
    return `<div class="kz ${r.da ? '' : 'fehlt'}">
      <span class="punkt ${r.online ? 'on' : ''}"></span>
      <div class="wachs"><b>${nm(r.name)}</b><div class="sub">${r.da ? `${r.beantwortet}/${r.gestellt} beantwortet${r.meldungen ? ' · ' + r.meldungen + ' Meldung' + (r.meldungen > 1 ? 'en' : '') : ''}${r.unbewertet ? ' · ' + r.unbewertet + ' unbewertet' : ''}` : 'nicht angemeldet'}</div></div>
      <span class="kz-akt" title="aktuelle Frage">${akt}</span>
      <span class="kz-q">${r.da ? prozent(r.quote) : ''}</span>
      <span class="nb ${notenFarbe(r.vorschlagWert, s)}">${r.da && r.vorschlag ? esc(r.vorschlag) : '–'}</span>
    </div>`;
  }).join('') : '<div class="blass">Noch keine Lernenden im Kurs.</div>';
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
    if (a === 'tab') { S.tab = b.dataset.t; if (S.tab !== 'frage') S.rechts = S.tab; if (S.tab === 'chat') $('#ls-neu').textContent = ''; S.sig = ''; zeichneLive(); return; }
    if (a === 'filter') { S.filter = b.dataset.v; S.chatSig = ''; zeichneLive(); return; }
    if (a === 'sort') { S.sort = b.dataset.v; S.sig = ''; zeichneLive(); return; }
    if (a === 'anonym') { anonym = !anonym; localStorage.setItem('dm_anonym', anonym ? '1' : '0'); S.sig = ''; S.chatSig = ''; zeichneLive(); return; }
    if (a === 'beamer') { beamer(S.D.kurs.name, S.D.kurs.code); return; }
    if (a === 'ende') { location.hash = '#/auswertung/' + S.id; return; }
    if (a === 'sel') { S.sel = fid; S.sig = ''; S.chatSig = ''; zeichneLive(); if (innerWidth < 820) { S.tab = 'frage'; zeichneLive(); window.scrollTo({ top: 0, behavior: 'smooth' }); } return; }
    if (a === 'thema') {
      const r = await dialog({ titel: 'Thema & Datum', ok: 'Speichern', felder: [
        { label: 'Thema', wert: S.D.stunde.titel || '', platzhalter: 'optional' }, { label: 'Datum', typ: 'date', wert: S.D.stunde.datum }] });
      if (!r) return;
      await rpc('dm_l_stunde_aktion', { p_token: token, p_stunde: S.id, p_aktion: 'aendern', p_titel: r[0], p_datum: r[1] || null });
      S.D.stunde.titel = r[0]; if (r[1]) S.D.stunde.datum = r[1]; S.sig = ''; zeichneLive(); return;
    }
    if (a === 'oeffnen') { await rpc('dm_l_stunde_aktion', { p_token: token, p_stunde: S.id, p_aktion: 'oeffnen' }); S.D.stunde.status = 'offen'; toast('Stunde wieder geöffnet'); }
    if (a === 'schnell') {
      const v = b.dataset.v;
      const daten = v === 'text' ? { typ: 'text' } : { typ: 'auswahl', optionen: SCHNELL[v].map(k => ({ k })) };
      b.disabled = true;
      await frageSpeichern(null, daten, true);
      b.disabled = false; S.sel = null;
      toast('Frage gestartet – Lernende können antworten');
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
  } catch (err) { toast(err.message, true); b.disabled = false; }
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
    function sichern() {
      const t = $('#fe-text', hg); if (t) fragText = t.value;
      const l = $('#fe-loes', hg); if (l) loes = l.value;
      $$('[data-ot]', hg).forEach(i => texte[i.dataset.ot] = i.value);
    }
    let gerendert = false;
    function render() {
      const ks = keys();
      richtig = new Set([...richtig].filter(k => ks.includes(k)));
      hg.innerHTML = `<div class="dialog breit" role="dialog" aria-modal="true">
        <h2>${f ? `Frage ${f.nr} bearbeiten` : 'Neue Frage'}</h2>
        <label>Art</label>
        <div class="segment">${[['abcd', 'A–D Auswahl'], ['janein', 'Ja / Nein'], ['rf', 'Richtig / Falsch'], ['text', 'Freitext']].map(([v, t]) =>
          `<button data-art="${v}" class="${art === v ? 'aktiv' : ''}">${t}</button>`).join('')}</div>
        <label for="fe-text">Fragetext <span class="blass" style="font-weight:400">(optional – sonst mündlich stellen)</span></label>
        <textarea id="fe-text" maxlength="1000" placeholder="z. B. Which statement fits the text best?">${esc(fragText)}</textarea>
        ${art === 'text' ? `
          <label for="fe-loes">Musterlösung(en) <span class="blass" style="font-weight:400">(optional, eine pro Zeile)</span></label>
          <textarea id="fe-loes" placeholder="London">${esc(loes)}</textarea>
          <div class="hinweis">Stimmt eine Antwort mit einer Musterlösung überein (Groß-/Kleinschreibung und Satzzeichen egal), wird sie automatisch als richtig gewertet – sonst als falsch. Du kannst jede Bewertung mit ✓ ½ ✗ ändern. Ohne Musterlösung bewertest du selbst.</div>`
        : `
          ${art === 'abcd' ? `<label>Anzahl Antworten</label><div class="segment">${[2, 3, 4, 5, 6].map(n => `<button data-anz="${n}" class="${anzahl === n ? 'aktiv' : ''}">${n}</button>`).join('')}</div>` : ''}
          <label>Antworten &amp; Lösung <span class="blass" style="font-weight:400">(Text optional – richtige antippen)</span></label>
          <div class="fe-opts">${ks.map((k, i) => `<div class="fe-opt">
            <span class="okey o${i % 6}" style="min-width:${k.length > 2 ? 74 : 38}px;height:38px">${esc(k)}</span>
            ${art === 'abcd' ? `<input data-ot="${k}" maxlength="200" value="${esc(texte[k] || '')}" placeholder="Antworttext (optional)">` : '<span style="flex:1"></span>'}
            <button class="fe-r ${richtig.has(k) ? 'an' : ''}" data-r="${esc(k)}">${richtig.has(k) ? '✓ richtig' : 'richtig?'}</button></div>`).join('')}</div>
          <div class="hinweis">Du kannst die richtige Antwort auch später festlegen oder ändern – alle Antworten werden dann neu bewertet.</div>`}
        <label>Gewicht</label>
        <div class="segment">${[[0.5, '½'], [1, '1×'], [2, '2×'], [3, '3×']].map(([w, t]) => `<button data-gew="${w}" class="${gewicht === w ? 'aktiv' : ''}">${t}</button>`).join('')}</div>
        <div class="reihe end" style="margin-top:20px">
          <button class="zweit" data-a="0">Abbrechen</button>
          <button class="rand" data-a="1">Speichern</button>
          ${!f || f.status !== 'offen' ? `<button class="gelb" data-a="2">▶ ${f && f.status === 'geplant' || !f ? 'Speichern &amp; starten' : 'Speichern &amp; wieder öffnen'}</button>` : ''}
        </div></div>`;
      if (gerendert) $('.dialog', hg).classList.add('still');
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
async function ansichtAuswertung(id) {
  const d = await rpc('dm_l_stunde', { p_token: token, p_stunde: id, p_seit: 0 });
  setPfad(`<a href="#/">Kurse</a> › <a href="#/verlauf/${d.kurs.id}">${esc(d.kurs.name)}</a> › Auswertung`);
  zeige('v-auswertung');
  const s = d.kurs.notenschluessel;
  const zeilen = auswerten(d, d.beitraege);
  const gespeichertAlt = new Map((d.noten || []).map(n => [n.id, n]));
  const istGesp = d.stunde.status === 'gespeichert';
  const R = zeilen.map(z => {
    const alt = gespeichertAlt.get(z.id);
    const da = alt ? alt.anwesend : z.da;
    return { ...z, da, note: alt ? (alt.note || '') : (da ? z.vorschlag : ''), bemerkung: alt ? (alt.bemerkung || '') : '' };
  }).sort((a, b) => a.name.localeCompare(b.name, 'de'));
  const gestellt = d.fragen.filter(f => f.status !== 'geplant');
  const unbew = zeilen.reduce((n, z) => n + z.unbewertet, 0);
  const ohneLoesung = gestellt.filter(f => f.typ === 'auswahl' && !f.richtig.length);
  const v = $('#v-auswertung');
  const notenOpts = sel => `<option value="">–</option>` + sortiert(s).map(r => `<option ${r.note === sel ? 'selected' : ''}>${esc(r.note)}</option>`).join('');
  v.innerHTML = `
    <div class="reihe zw" style="margin:4px 0 14px">
      <div><h1>Auswertung</h1><div class="blass">${esc(d.kurs.name)} · ${datumLang(d.stunde.datum)}${d.stunde.titel ? ' · ' + esc(d.stunde.titel) : ''}</div></div>
      <span class="chip ${istGesp ? 'ok' : 'live'}">${istGesp ? 'gespeichert' : 'noch nicht gespeichert'}</span>
    </div>
    <div class="karte">
      <h2>Fragen (${gestellt.length})</h2>
      <div class="reihe">${gestellt.length ? gestellt.map(f => { const st = frageStat(f, d.beitraege);
        return `<span class="chip ${st.quote == null ? 'grau' : st.quote >= .67 ? 'ok' : st.quote >= .34 ? 'half' : 'bad'}" title="${esc(f.text || '')}">F${f.nr} · ${esc(frageArt(f))} · ${st.ant.length} Antw. · ${prozent(st.quote)}</span>`; }).join('')
        : '<span class="blass">In dieser Stunde wurden keine Fragen gestellt.</span>'}</div>
      ${unbew ? `<div class="warn">⚠︎ ${unbew} Antwort${unbew > 1 ? 'en sind' : ' ist'} noch unbewertet und ${unbew > 1 ? 'zählen' : 'zählt'} nicht. <a href="#/stunde/${id}">Zur Stunde → bewerten</a></div>` : ''}
      ${ohneLoesung.length ? `<div class="warn">⚠︎ Ohne richtige Antwort: ${ohneLoesung.map(f => 'F' + f.nr).join(', ')}. <a href="#/stunde/${id}">Zur Stunde → festlegen</a></div>` : ''}
      <div class="hinweis">Quote = Punkte ÷ mögliche Punkte (✓ = 1, ½ = 0,5, ✗ = 0; × Gewicht). ${d.kurs.unbeantwortet_falsch ? 'Nicht beantwortete Fragen zählen als falsch.' : 'Nicht beantwortete Fragen zählen nicht.'} Bewertete Chat-Meldungen zählen je 1 Punkt mit. Notenschlüssel: <a href="#/kurs/${d.kurs.id}">ändern</a></div>
    </div>
    <div class="tab-wrap">
      <table class="daten karten" id="at">
        <thead><tr><th class="name">Name</th><th>Da</th><th>Antworten</th><th>Punkte</th><th>Quote</th><th>Vorschlag</th><th>Tagesnote</th><th>Bemerkung</th></tr></thead>
        <tbody>${R.map((r, i) => `
          <tr class="${r.da ? '' : 'aus'}" data-i="${i}">
            <td class="name">${esc(r.name)}</td>
            <td class="da" data-l="Anwesend"><input type="checkbox" data-f="da" ${r.da ? 'checked' : ''} style="width:22px;height:22px;accent-color:var(--ink)"></td>
            <td class="zahl" data-l="Antworten">${r.beantwortet}/${r.gestellt}${r.meldungen ? ` <span class="blass klein">+${r.meldungen} 💬</span>` : ''}${r.unbewertet ? ` <span class="chip grau">${r.unbewertet} offen</span>` : ''}</td>
            <td class="zahl" data-l="Punkte">${zahl(r.punkte)} / ${zahl(r.moeglich)}</td>
            <td class="zahl" data-l="Quote"><b>${prozent(r.quote)}</b></td>
            <td data-l="Vorschlag"><span class="nb ${notenFarbe(r.vorschlagWert, s)}">${esc(r.vorschlag || '–')}</span></td>
            <td data-l="Tagesnote"><select data-f="note" ${r.da ? '' : 'disabled'}>${notenOpts(r.note)}</select></td>
            <td data-l="Bemerkung"><input type="text" data-f="bem" maxlength="300" value="${esc(r.bemerkung)}" placeholder="optional"></td>
          </tr>`).join('')}</tbody>
      </table>
    </div>
    ${R.length ? '' : '<div class="karte leer luft">Noch keine Lernenden im Kurs.</div>'}
    <div class="reihe zw luft nodruck">
      <a href="#/stunde/${id}"><button class="rand">← Zurück zur Stunde</button></a>
      <div class="reihe">
        <button class="zweit" id="a-alle">Alle Vorschläge übernehmen</button>
        <button class="gelb gross" id="a-speichern">💾 ${istGesp ? 'Änderungen speichern' : 'Noten speichern &amp; Stunde abschließen'}</button>
      </div>
    </div>`;
  const atHandler = e => {
    const tr = e.target.closest('tr[data-i]'); if (!tr) return;
    const r = R[+tr.dataset.i];
    if (e.target.dataset.f === 'da') {
      if (r.da === e.target.checked) return;
      r.da = e.target.checked; tr.classList.toggle('aus', !r.da);
      const sel = $('select', tr); sel.disabled = !r.da;
      r.note = r.da ? r.vorschlag : ''; sel.value = r.note;
    }
    if (e.target.dataset.f === 'note') r.note = e.target.value;
    if (e.target.dataset.f === 'bem') r.bemerkung = e.target.value;
  };
  $('#at').addEventListener('input', atHandler); $('#at').addEventListener('change', atHandler);
  $('#a-alle').onclick = () => {
    R.forEach((r, i) => { if (r.da) { r.note = r.vorschlag; const sel = $(`tr[data-i="${i}"] select`); if (sel) sel.value = r.note; } });
    toast('Vorschläge übernommen');
  };
  $('#a-speichern').onclick = async () => {
    if (!istGesp && !await dialog({ titel: 'Stunde abschließen?', text: 'Die Noten werden gespeichert, offene Fragen geschlossen. Die Lernenden können danach nicht mehr antworten. Du kannst die Stunde später wieder öffnen.', ok: 'Speichern' })) return;
    const p = R.map(r => ({ id: r.id, anwesend: r.da, beantwortet: r.beantwortet, punkte: r.punkte, moeglich: r.moeglich,
      quote: r.da ? r.quote : null, vorschlag: r.da ? r.vorschlag : null, note: r.da ? r.note : null,
      wert: r.da && r.note ? wertVon(r.note, s) : null, bemerkung: r.bemerkung }));
    try {
      await rpc('dm_l_stunde_speichern', { p_token: token, p_stunde: id, p_noten: p });
      toast('Tagesnoten gespeichert ✓');
      location.hash = '#/verlauf/' + d.kurs.id;
    } catch (e) { toast(e.message, true); }
  };
}

// ================= Verlauf & Endnote =================
async function ansichtVerlauf(kid) {
  const V = await rpc('dm_l_verlauf', { p_token: token, p_kurs: kid });
  setPfad(`<a href="#/">Kurse</a> › ${esc(V.kurs.name)} › Verlauf`);
  zeige('v-verlauf');
  const s = V.kurs.notenschluessel;
  const tage = V.stunden.filter(x => x.status === 'gespeichert');
  const offen = V.stunden.filter(x => x.status === 'offen');
  const R = V.lernende.map(l => {
    let sumW = 0, nW = 0, sumP = 0, sumM = 0, da = 0, fehlt = 0;
    for (const t of tage) {
      const n = t.noten[l.id]; if (!n) continue;
      if (!n.a) { fehlt++; continue; }
      da++; sumP += Number(n.p || 0); sumM += Number(n.m || 0);
      if (n.w != null) { sumW += Number(n.w); nW++; }
    }
    const schnitt = nW ? sumW / nW : null;
    const quote = sumM > 0 ? sumP / sumM : null;
    const vs = schnitt != null ? noteNachWert(schnitt, s) : quote != null ? noteFuer(quote * 100, s) : null;
    const e = V.endnoten[l.id];
    return { ...l, schnitt, quote, da, fehlt, nW, vorschlag: vs ? vs.note : '', vorschlagWert: vs ? vs.wert : null,
      note: e ? (e.n || '') : (vs ? vs.note : ''), bemerkung: e ? (e.x || '') : '', gespeichert: !!e, am: e ? e.am : null };
  });
  const notenOpts = sel => `<option value="">–</option>` + sortiert(s).map(r => `<option ${r.note === sel ? 'selected' : ''}>${esc(r.note)}</option>`).join('');
  const v = $('#v-verlauf');
  v.innerHTML = `
    <div class="reihe zw" style="margin:4px 0 14px">
      <div><h1>Verlauf &amp; mündliche Note</h1><div class="blass">${esc(V.kurs.name)} · ${tage.length} gespeicherte ${tage.length === 1 ? 'Stunde' : 'Stunden'}</div></div>
      <div class="reihe nodruck"><button class="rand klein" id="v-csv">⬇ CSV (Excel)</button><button class="rand klein" id="v-druck">🖨 Drucken</button></div>
    </div>
    ${offen.length ? `<div class="warn nodruck" style="margin:0 0 14px">Offene Stunde vom ${offen.map(o => datumMittel(o.datum)).join(', ')} – noch nicht gespeichert.
      <a href="#/auswertung/${offen[0].id}">Jetzt bewerten →</a></div>` : ''}
    <div class="tab-wrap">
      <table class="daten" id="vt">
        <thead><tr><th class="name">Name</th>
          ${tage.map(t => `<th class="zelle-note" title="${esc(t.titel || '')}"><a href="#/auswertung/${t.id}" style="color:inherit">${esc(datumKurz(t.datum))}</a></th>`).join('')}
          <th>Ø Tage</th><th>Quote ges.</th><th>Vorschlag</th><th>Mündliche Note</th><th>Bemerkung</th></tr></thead>
        <tbody>${R.map((r, i) => `
          <tr data-i="${i}">
            <td class="name">${esc(r.name)}${r.mitglied ? '' : ' <span class="chip grau">ausgetreten</span>'}</td>
            ${tage.map(t => { const n = t.noten[r.id];
              if (!n) return '<td class="zelle-note fehlt-txt">·</td>';
              if (!n.a) return '<td class="zelle-note fehlt-txt">fehlt</td>';
              return `<td class="zelle-note" title="Quote ${prozent(n.q)}${n.x ? ' · ' + esc(n.x) : ''}"><span class="nb ${notenFarbe(n.w, s)}">${esc(n.n || '–')}</span></td>`; }).join('')}
            <td class="zahl">${r.schnitt == null ? '–' : zahl(r.schnitt, 2)}</td>
            <td class="zahl">${prozent(r.quote)}</td>
            <td><span class="nb ${notenFarbe(r.vorschlagWert, s)}">${esc(r.vorschlag || '–')}</span></td>
            <td><select data-f="note">${notenOpts(r.note)}</select>${r.gespeichert ? '' : ' <span class="blass klein nodruck">Vorschlag</span>'}</td>
            <td><input type="text" data-f="bem" maxlength="300" value="${esc(r.bemerkung)}" placeholder="optional"></td>
          </tr>`).join('')}</tbody>
      </table>
    </div>
    ${R.length ? '' : '<div class="karte leer luft">Noch keine Lernenden.</div>'}
    <div class="reihe zw luft nodruck">
      <span class="blass klein">Vorschlag = Durchschnitt der Tagesnoten (gerundet auf deinen Notenschlüssel); ohne Tagesnoten aus der Gesamtquote.</span>
      <button class="gelb gross" id="v-speichern">💾 Mündliche Noten speichern</button>
    </div>
    <div class="karte luft nodruck">
      <h2>Alle Stunden</h2>
      <div class="liste">${V.stunden.length ? V.stunden.slice().reverse().map(t => `
        <div class="zeile">
          <div class="wachs"><div class="titel">${esc(datumMittel(t.datum))}${t.titel ? ' · ' + esc(t.titel) : ''}</div>
            <div class="sub">${t.fragen} ${t.fragen === 1 ? 'Frage' : 'Fragen'} · ${Object.values(t.noten).filter(n => n.a).length} anwesend</div></div>
          <span class="chip ${t.status === 'offen' ? 'live' : 'ok'}">${t.status === 'offen' ? 'offen' : 'gespeichert'}</span>
          <a href="#/stunde/${t.id}"><button class="zweit klein">Stunde</button></a>
          <a href="#/auswertung/${t.id}"><button class="zweit klein">Noten</button></a>
          <button class="rot-text klein" data-weg="${t.id}" data-d="${esc(datumMittel(t.datum))}" title="Stunde löschen">🗑</button>
        </div>`).join('') : '<div class="blass">Noch keine Stunden.</div>'}</div>
    </div>`;
  const vtHandler = e => {
    const tr = e.target.closest('tr[data-i]'); if (!tr) return;
    const r = R[+tr.dataset.i];
    if (e.target.dataset.f === 'note') r.note = e.target.value;
    if (e.target.dataset.f === 'bem') r.bemerkung = e.target.value;
  };
  $('#vt').addEventListener('input', vtHandler); $('#vt').addEventListener('change', vtHandler);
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
    const kopfz = ['Name', ...tage.map(t => datumZahl(t.datum) + (t.titel ? ' ' + t.titel : '')), 'Ø Tagesnoten', 'Quote gesamt', 'Vorschlag', 'Mündliche Note', 'Bemerkung'];
    const zeilen = R.map(r => [r.name, ...tage.map(t => { const n = t.noten[r.id]; return !n ? '' : !n.a ? 'fehlt' : (n.n || ''); }),
      r.schnitt == null ? '' : zahl(r.schnitt, 2), r.quote == null ? '' : Math.round(r.quote * 100) + ' %', r.vorschlag, r.note, r.bemerkung]);
    const csv = '﻿' + [kopfz, ...zeilen].map(z => z.map(zelle).join(';')).join('\r\n');
    const a = document.createElement('a');
    a.href = URL.createObjectURL(new Blob([csv], { type: 'text/csv;charset=utf-8' }));
    a.download = 'Muendlich ' + V.kurs.name.replace(/[^\p{L}\p{N} _-]/gu, '') + '.csv';
    document.body.appendChild(a); a.click(); a.remove();
  };
  v.onclick = async e => {
    const b = e.target.closest('[data-weg]'); if (!b) return;
    if (!await dialog({ titel: 'Stunde löschen?', text: `Die Stunde vom ${esc(b.dataset.d)} mit allen Fragen, Antworten und Tagesnoten wird gelöscht.`, ok: 'Löschen', gefahr: true })) return;
    try { await rpc('dm_l_stunde_aktion', { p_token: token, p_stunde: b.dataset.weg, p_aktion: 'loeschen' }); toast('Gelöscht'); route(); }
    catch (err) { toast(err.message, true); }
  };
}

route();
