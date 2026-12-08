// Gemeinsame Helfer für das Tagebuch (Supabase Projekt A, nur RPCs)
const TB_URL = 'https://ikjcmqlafpynogzirndz.supabase.co';
const TB_KEY = 'sb_publishable_nVLP1o5FMsxNcbouualJHg_wWLNJWiy';

async function rpc(name, args) {
  const r = await fetch(`${TB_URL}/rest/v1/rpc/${name}`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', apikey: TB_KEY },
    body: JSON.stringify(args || {})
  });
  const txt = await r.text();
  const data = txt ? JSON.parse(txt) : null;
  if (!r.ok) throw new Error((data && (data.message || data.hint)) || 'Fehler ' + r.status);
  return data;
}

function esc(s) {
  return String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
}

function datumLang(d) {
  return new Date(d + 'T12:00:00').toLocaleDateString('de-DE', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' });
}

function $(sel) { return document.querySelector(sel); }

// Baut das druckbare Tagebuch (ein Buch je Kind)
function buchHTML(vorname, klasse, eintraege) {
  const seiten = eintraege.map(e => `
    <article class="buch-eintrag">
      <div class="buch-datum">${esc(datumLang(e.datum))}</div>
      ${e.impuls ? `<div class="buch-impuls">${esc(e.impuls)}</div>` : ''}
      <div class="buch-text">${esc(e.text)}</div>
    </article>`).join('');
  return `
    <section class="buch">
      <div class="buch-titel">
        <div class="buch-klein">Mein Tagebuch</div>
        <h1>${esc(vorname)}</h1>
        ${klasse ? `<div class="buch-klein">zuletzt Klasse ${esc(klasse)}</div>` : ''}
        <p class="buch-vorwort">Nachrichten an mein zukünftiges Ich – geschrieben während meiner Schulzeit.
        <br><small>Die Einträge entstanden im Unterricht; die Lehrkraft konnte sie lesen.</small></p>
      </div>
      ${seiten || '<p><em>Noch keine Einträge.</em></p>'}
    </section>`;
}

// Farbe je Person (immer gleich für dieselbe ID)
const FARBEN = ['#ff6b6b', '#f4a52b', '#2ec4a6', '#4d96ff', '#8f5cf7', '#ff6fb5', '#20a4c9', '#e8793a'];
function farbe(id) {
  let h = 0; for (const ch of String(id)) h = (h * 31 + ch.charCodeAt(0)) >>> 0;
  return FARBEN[h % FARBEN.length];
}

// Eigene Dialoge (statt alert/prompt/confirm – auf iPad/Handy angenehmer)
function dialog({ titel, text = '', felder = [], ok = 'OK', abbrechen = 'Abbrechen', gefahr = false }) {
  return new Promise(resolve => {
    const hg = document.createElement('div');
    hg.className = 'dialog-hg';
    hg.innerHTML = `<div class="dialog" role="dialog" aria-modal="true">
      <h2>${esc(titel)}</h2>
      ${text ? `<p style="margin-top:0">${text}</p>` : ''}
      ${felder.map((f, i) => `<label for="df${i}">${esc(f.label)}</label>
        <input id="df${i}" value="${esc(f.wert || '')}" placeholder="${esc(f.platzhalter || '')}" ${f.code ? 'class="code" autocapitalize="characters" autocomplete="off"' : ''}>`).join('')}
      <div class="reihe stapel" style="margin-top:18px">
        ${abbrechen ? `<button class="zweit" data-a="0">${esc(abbrechen)}</button>` : ''}
        <button class="${gefahr ? 'koralle' : ''}" data-a="1">${esc(ok)}</button>
      </div></div>`;
    const zu = wert => { hg.remove(); resolve(wert); };
    hg.addEventListener('click', e => {
      if (e.target === hg) return zu(null);
      const a = e.target.closest('[data-a]'); if (!a) return;
      if (a.dataset.a === '0') return zu(null);
      zu(felder.length ? felder.map((_, i) => hg.querySelector('#df' + i).value) : true);
    });
    hg.addEventListener('keydown', e => { if (e.key === 'Enter' && e.target.tagName === 'INPUT') hg.querySelector('[data-a="1"]').click(); });
    document.body.appendChild(hg);
    const erstes = hg.querySelector('input'); if (erstes) setTimeout(() => erstes.focus(), 50);
  });
}
function toast(text, ms = 2600) {
  const t = document.createElement('div'); t.className = 'toast'; t.textContent = text;
  document.body.appendChild(t); setTimeout(() => t.remove(), ms);
}
