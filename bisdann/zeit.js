// Zeit in Worten und Farben. Reine Funktionen, geprüft in tests/zeit.test.mjs.
const MINUTE = 6e4, STUNDE = 36e5, TAG = 864e5;

// Eine Nachricht trägt die Farbe des Himmels zu der Stunde, in der sie sich öffnet. Die Farben stehen in stil.css.
const HIMMEL = [[5, 'nacht'], [7, 'daemmerung'], [9, 'morgen'], [12, 'vormittag'], [15, 'mittag'], [18, 'nachmittag'], [20, 'abend'], [22, 'spaet'], [24, 'nacht']];
export const himmel = d => HIMMEL.find(([bis]) => d.getHours() < bis)[1];

const f = o => new Intl.DateTimeFormat('de-DE', o);
const WOCHENTAG = f({ weekday: 'long' }), DATUM = f({ day: 'numeric', month: 'long', year: 'numeric' });
export const wochentag = d => WOCHENTAG.format(d);
export const uhr = d => `${d.getHours()}:${String(d.getMinutes()).padStart(2, '0')} Uhr`;
export const datum = d => DATUM.format(d);
export const wann = d => `${wochentag(d)}, ${datum(d)}, um ${uhr(d)}`;

const mehr = (n, eins, viele) => `${n} ${n === 1 ? eins : viele}`;
function jahre(von, bis) {
  const j = bis.getFullYear() - von.getFullYear(), d = new Date(von); d.setFullYear(von.getFullYear() + j);
  return d > bis ? j - 1 : j;
}
// Kurz, für Liste und Vorschau: „noch 5 Tage“. Jahre sind gerundet, damit „In 5 Jahren“ nicht „noch 4 Jahre“ heißt.
export function noch(bis, jetzt) {
  const ms = bis - jetzt, h = Math.floor(ms / STUNDE);
  if (ms <= 0) return 'jetzt offen';
  if (h >= 700 * 24) return `noch ${Math.round(h / 8766)} Jahre`;
  if (h >= 48) return `noch ${Math.floor(h / 24)} Tage`;
  if (h >= 1) return `noch ${h} Std ${Math.floor(ms / MINUTE) % 60} Min`;
  if (ms >= MINUTE) return `noch ${Math.floor(ms / MINUTE)} Min`;
  return `noch ${Math.ceil(ms / 1000)} Sek`;
}
// Genau, für die einzelne Nachricht: „noch 5 Tage 22 Std 14 Min 05 Sek“
export function genau(bis, jetzt) {
  const ms = Math.max(0, bis - jetzt), a = new Date(jetzt), j = jahre(a, new Date(bis));
  if (j >= 1) { a.setFullYear(a.getFullYear() + j); return `noch ${mehr(j, 'Jahr', 'Jahre')} ${mehr(Math.floor((bis - a) / TAG), 'Tag', 'Tage')}`; }
  const t = Math.floor(ms / TAG), h = Math.floor(ms / STUNDE) % 24, m = Math.floor(ms / MINUTE) % 60, s = String(Math.floor(ms / 1000) % 60).padStart(2, '0');
  return 'noch ' + [t && mehr(t, 'Tag', 'Tage'), (t || h) && `${h} Std`, (t || h || m) && `${m} Min`, `${s} Sek`].filter(Boolean).join(' ');
}
// Für <input type="date"> und <input type="time">, in der Zeitzone des Geräts
const zwei = n => String(n).padStart(2, '0');
export const alsTag = d => `${d.getFullYear()}-${zwei(d.getMonth() + 1)}-${zwei(d.getDate())}`;
export const alsUhr = d => `${zwei(d.getHours())}:${zwei(d.getMinutes())}`;
export function ausFeldern(tag, uhrzeit) {
  if (!/^\d{4}-\d\d-\d\d$/.test(tag) || !/^\d\d:\d\d/.test(uhrzeit)) return null;
  const d = new Date(`${tag}T${uhrzeit.slice(0, 5)}`);
  return isNaN(d) ? null : d;
}
// Ein ganzer Monat oder ein ganzes Jahr weiter, am Monatsende gekürzt: Aus dem 31. Januar wird der 28. Februar
function spaeter(d, monate) {
  const z = new Date(d.getFullYear(), d.getMonth() + monate, 1), letzter = new Date(z.getFullYear(), z.getMonth() + 1, 0).getDate();
  z.setDate(Math.min(d.getDate(), letzter));
  return z;
}
// Vorschläge beim Schreiben. Mit null als Uhrzeit bleibt stehen, was im Feld steht.
export function vorschlaege(jetzt) {
  const gleich = new Date(Math.ceil((+jetzt + 10 * MINUTE) / MINUTE) * MINUTE);
  return [['Morgen', new Date(jetzt.getFullYear(), jetzt.getMonth(), jetzt.getDate() + 1)], ['In 1 Monat', spaeter(jetzt, 1)], ['In 1 Jahr', spaeter(jetzt, 12)], ['In 5 Jahren', spaeter(jetzt, 60)], ['In 10 Minuten', gleich]]
    .map(([text, z]) => ({ text, tag: alsTag(z), uhrzeit: z === gleich ? alsUhr(z) : null }));
}
