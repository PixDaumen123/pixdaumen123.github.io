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
