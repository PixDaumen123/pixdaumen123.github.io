// Meldo: gemeinsame Bausteine für Lehrkraft und Lernende
const API = (['localhost', '127.0.0.1'].includes(location.hostname)) ? { url: location.origin, key: 'lokal' }
  : { url: 'https://ikjcmqlafpynogzirndz.supabase.co', key: 'sb_publishable_nVLP1o5FMsxNcbouualJHg_wWLNJWiy' };

class Offline extends Error {}
async function rpc(name, daten) {
  const ab = new AbortController(), uhr = setTimeout(() => ab.abort(), 12000);
  let r;
  try {
    r = await fetch(`${API.url}/rest/v1/rpc/${name}`, { method: 'POST', signal: ab.signal,
      headers: { 'Content-Type': 'application/json', apikey: API.key }, body: JSON.stringify(daten || {}) });
  } catch { throw new Offline('Keine Verbindung.'); } finally { clearTimeout(uhr); }
  const t = await r.text(); let d = null;
  try { d = t ? JSON.parse(t) : null; } catch { /* keine JSON-Antwort */ }
  if (r.status >= 500 || r.status === 429) throw new Offline('Der Server antwortet gerade nicht.');
  if (!r.ok) throw new Error(d?.message || 'Das hat nicht geklappt.');
  if (d?.fehler && typeof d.fehler === 'string') throw new Error(d.fehler);
  return d;
}

const $ = (s, el = document) => el.querySelector(s);
const $$ = (s, el = document) => [...el.querySelectorAll(s)];
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const neueId = () => crypto.randomUUID ? crypto.randomUUID() : '10000000-1000-4000-8000-100000000000'.replace(/[018]/g, c => (+c ^ crypto.getRandomValues(new Uint8Array(1))[0] & 15 >> +c / 4).toString(16));
const sym = (n, klasse = '') => `<svg class="sym ${klasse}" viewBox="0 0 24 24" aria-hidden="true">${SYMBOLE[n]}</svg>`;
const symKnopf = (n, titel, attr = '', klasse = '') => `<button type="button" class="sk ${klasse}" title="${esc(titel)}" aria-label="${esc(titel)}" ${attr}>${sym(n)}</button>`;
const merken = { lies: (k, sonst = null) => { try { return JSON.parse(localStorage.getItem(k)) ?? sonst; } catch { return sonst; } },
  setz: (k, v) => { try { v == null ? localStorage.removeItem(k) : localStorage.setItem(k, JSON.stringify(v)); } catch { /* Speicher gesperrt */ } } };

// ---------- Zahlen und Daten ----------
const zahl = (x, st = 1) => x == null || isNaN(x) ? '–' : Number(x).toLocaleString('de-DE', { maximumFractionDigits: st });
const alsTag = d => new Date(d + 'T12:00:00');
const datum = (d, art = 'kurz') => alsTag(d).toLocaleDateString('de-DE', art === 'lang' ? { weekday: 'long', day: 'numeric', month: 'long' }
  : art === 'zahl' ? { day: '2-digit', month: '2-digit', year: 'numeric' } : { weekday: 'short', day: '2-digit', month: '2-digit' });
const uhrzeit = t => new Date(t).toLocaleTimeString('de-DE', { hour: '2-digit', minute: '2-digit' });
const heute = () => new Date().toLocaleDateString('sv-SE', { timeZone: 'Europe/Berlin' });
const mehrzahl = (n, eins, viele) => `${n} ${n === 1 ? eins : viele}`;

// Strichliste wie auf Papier: Fünferblöcke
function striche(n) {
  if (!n) return '';
  if (n > 20) return '';
  let s = '', x = 3;
  for (let i = 1; i <= n; i++) {
    if (i % 5 === 0) { s += `<path d="M${x - 23} 15.5 L${x - 1} 4.5"/>`; x += 7; }
    else { const k = (i * 7 % 3 - 1) * .7; s += `<path d="M${x + k} 3 L${x - k} 17"/>`; x += 5.5; }
  }
  return `<svg class="striche" width="${x}" height="20" viewBox="0 0 ${x} 20" aria-hidden="true">${s}</svg>`;
}

// ---------- Oberfläche ----------
// Ändert nur, was sich unterscheidet. Eingaben und Scrollstellung bleiben erhalten.
function einsetzen(ziel, html) {
  const neu = document.createElement(ziel.tagName); neu.innerHTML = html; kinder(ziel, neu);
  function kinder(a, b) {
    const nachKey = new Map([...a.children].filter(k => k.dataset.key).map(k => [k.dataset.key, k]));
    let steht = a.firstChild;
    for (const n of [...b.childNodes]) {
      const key = n.nodeType === 1 && n.dataset.key;
      let alt = key ? nachKey.get(key) : steht && steht.nodeType === n.nodeType && steht.nodeName === n.nodeName && !(steht.dataset?.key) ? steht : null;
      if (alt && alt.nodeName !== n.nodeName) alt = null;
      if (!alt) { a.insertBefore(n, steht); continue; }
      if (alt !== steht) a.insertBefore(alt, steht); else steht = steht.nextSibling;
      if (n.nodeType !== 1) { if (alt.nodeValue !== n.nodeValue) alt.nodeValue = n.nodeValue; continue; }
      if (alt.hasAttribute('data-halten') && n.hasAttribute('data-halten') && alt.dataset.halten === n.dataset.halten) continue;
      for (const { name } of [...alt.attributes]) if (!n.hasAttribute(name) && name !== 'open') alt.removeAttribute(name);
      for (const { name, value } of [...n.attributes]) if (alt.getAttribute(name) !== value) alt.setAttribute(name, value);
      if (alt !== document.activeElement) { if ('value' in n && alt.value !== n.value) alt.value = n.value; if ('checked' in n) alt.checked = n.checked; }
      if (alt.nodeName !== 'TEXTAREA') kinder(alt, n);
    }
    while (steht) { const w = steht; steht = steht.nextSibling; w.remove(); }
  }
}

function meldung(text, rueck) {
  $$('.hinweisband').forEach(h => h.remove());
  const h = document.createElement('div'); h.className = 'hinweisband'; h.setAttribute('role', 'status');
  h.innerHTML = `<span>${esc(text)}</span>${rueck ? '<button type="button">Rückgängig</button>' : ''}`;
  if (rueck) $('button', h).onclick = () => { h.remove(); rueck(); };
  ($('dialog[open]') || document.body).append(h); setTimeout(() => h.remove(), rueck ? 5000 : 3000);
}

// Dialog: liefert beim Absenden die Formularwerte, sonst null. pruefen(werte) darf einen Fehler werfen und hält den Dialog offen.
function dialog({ titel, html = '', ok = 'Speichern', gefahr = false, breit = false, pruefen, bereit }) {
  return new Promise(fertig => {
    const d = document.createElement('dialog'); if (breit) d.className = 'breit';
    d.innerHTML = `<form method="dialog" novalidate><header><h2>${esc(titel)}</h2>${symKnopf('x', 'Schließen', 'data-zu')}</header>
      <div class="dinhalt">${html}</div><p class="fehler" role="alert"></p>
      ${ok ? `<footer><button type="button" class="k" data-zu>Abbrechen</button><button type="submit" class="k ${gefahr ? 'rot' : 'haupt'}">${esc(ok)}</button></footer>` : ''}</form>`;
    let wert = null; const f = $('form', d);
    f.onsubmit = async e => {
      e.preventDefault(); const w = Object.fromEntries(new FormData(f)), b = $('footer [type=submit]', d); if (b) b.disabled = true;
      try { wert = (pruefen && await pruefen(w, d)) ?? w; d.close(); } catch (x) { $('.fehler', d).textContent = x.message; } finally { if (b) b.disabled = false; }
    };
    d.onclick = e => { if (e.target === d || e.target.closest('[data-zu]')) d.close(); };
    d.onclose = () => { d.remove(); fertig(wert); };
    document.body.append(d); d.showModal(); d.fertig = w => { wert = w; d.close(); }; bereit?.(d);
  });
}
const frage = (titel, text, ok, gefahr = true) => dialog({ titel, html: `<p>${esc(text)}</p>`, ok, gefahr });
function auswahl(titel, punkte) {
  return dialog({ titel, ok: '', html: `<ul class="menue">${punkte.filter(Boolean).map(p => `<li><button type="button" data-w="${esc(p.w)}" class="${p.gefahr ? 'gefahr' : ''} ${p.aktiv ? 'aktiv' : ''}">${p.sym ? sym(p.sym) : ''}<span>${esc(p.text)}</span>${p.neben ? `<small>${esc(p.neben)}</small>` : ''}</button></li>`).join('')}</ul>`,
    bereit: d => { $('.menue', d).onclick = e => { const b = e.target.closest('[data-w]'); if (b) d.fertig(b.dataset.w); }; } });
}
const feld = (name, label, attr = '', wert = '') => `<label class="feld"><span>${esc(label)}</span><input name="${name}" value="${esc(wert)}" ${attr}></label>`;
const wahlfeld = (name, label, opt, wert) => `<label class="feld"><span>${esc(label)}</span><select name="${name}">${opt.map(([w, t]) => `<option value="${esc(w)}" ${String(w) === String(wert) ? 'selected' : ''}>${esc(t)}</option>`).join('')}</select></label>`;
const MARKE = `<span class="marke"><span class="marke-zeichen">${'<svg class="sym" viewBox="0 0 24 24" aria-hidden="true">' + SYMBOLE.hand + '</svg>'}</span>Meldo</span>`;

const passwortDialog = (fn, min) => dialog({ titel: 'Passwort ändern', ok: 'Passwort ändern',
  html: feld('alt', 'Bisheriges Passwort', 'type="password" autocomplete="current-password" required') + feld('neu', `Neues Passwort (mindestens ${min} Zeichen)`, 'type="password" autocomplete="new-password" required'),
  pruefen: w => fn(w.alt, w.neu) }).then(w => w && meldung('Passwort geändert'));

if ('serviceWorker' in navigator && !location.search.includes('ohnesw')) addEventListener('load', () => navigator.serviceWorker.register('sw.js').catch(() => {}));
