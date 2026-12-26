// Zeit in Worten und Farben. Reine Funktionen, geprüft in tests/zeit.test.mjs.
const MINUTE = 6e4, STUNDE = 36e5, TAG = 864e5;

// Ein Blatt trägt die Farbe des Himmels zu der Stunde, in der es sich öffnet. Die Farben stehen in stil.css.
const HIMMEL = [[5, 'nacht'], [7, 'daemmerung'], [9, 'morgen'], [12, 'vormittag'], [15, 'mittag'], [18, 'nachmittag'], [20, 'abend'], [22, 'spaet'], [24, 'nacht']];
export const himmel = d => HIMMEL.find(([bis]) => d.getHours() < bis)[1];

const f = o => new Intl.DateTimeFormat('de-DE', o);
const MONAT = f({ month: 'long' }), WOCHENTAG = f({ weekday: 'long' }), DATUM = f({ day: 'numeric', month: 'long', year: 'numeric' });
export const monat = d => `${MONAT.format(d)} ${d.getFullYear()}`;
export const wochentag = d => WOCHENTAG.format(d);
export const uhr = d => `${d.getHours()}:${String(d.getMinutes()).padStart(2, '0')} Uhr`;
export const datum = d => DATUM.format(d);
export const wann = d => `${wochentag(d)}, ${datum(d)}, um ${uhr(d)}`;

const mehr = (n, eins, viele) => `${n} ${n === 1 ? eins : viele}`;
function jahre(von, bis) {
  const j = bis.getFullYear() - von.getFullYear(), d = new Date(von); d.setFullYear(von.getFullYear() + j);
  return d > bis ? j - 1 : j;
}
// Kurz, für die Blätter in der Liste: „noch 5 Tage“
export function noch(bis, jetzt) {
  const ms = bis - jetzt, h = Math.floor(ms / STUNDE), j = ms > 0 ? jahre(new Date(jetzt), new Date(bis)) : 0;
  if (ms <= 0) return 'jetzt offen';
  if (j >= 2) return `noch ${j} Jahre`;
  if (h >= 48) return `noch ${Math.floor(h / 24)} Tage`;
  if (h >= 1) return `noch ${h} Std ${Math.floor(ms / MINUTE) % 60} Min`;
  if (ms >= MINUTE) return `noch ${Math.floor(ms / MINUTE)} Min`;
  return `noch ${Math.ceil(ms / 1000)} Sek`;
}
// Genau, für das große Blatt: „5 Tage 22 Std 14 Min 05 Sek“
export function genau(bis, jetzt) {
  const ms = Math.max(0, bis - jetzt), a = new Date(jetzt), j = jahre(a, new Date(bis));
  if (j >= 1) { a.setFullYear(a.getFullYear() + j); return `${mehr(j, 'Jahr', 'Jahre')} ${mehr(Math.floor((bis - a) / TAG), 'Tag', 'Tage')}`; }
  const t = Math.floor(ms / TAG), h = Math.floor(ms / STUNDE) % 24, m = Math.floor(ms / MINUTE) % 60, s = String(Math.floor(ms / 1000) % 60).padStart(2, '0');
  return [t && mehr(t, 'Tag', 'Tage'), (t || h) && `${h} Std`, (t || h || m) && `${m} Min`, `${s} Sek`].filter(Boolean).join(' ');
}
// So viele Seiten liegen noch unter dem Blatt: eine je Tag, höchstens sieben
export const seiten = (bis, jetzt) => Math.max(0, Math.min(7, Math.floor((bis - jetzt) / TAG)));

// Für <input type="date"> und <input type="time">, in der Zeitzone des Geräts
const zwei = n => String(n).padStart(2, '0');
export const alsTag = d => `${d.getFullYear()}-${zwei(d.getMonth() + 1)}-${zwei(d.getDate())}`;
export const alsUhr = d => `${zwei(d.getHours())}:${zwei(d.getMinutes())}`;
export function ausFeldern(tag, uhrzeit) {
  if (!/^\d{4}-\d\d-\d\d$/.test(tag) || !/^\d\d:\d\d/.test(uhrzeit)) return null;
  const d = new Date(`${tag}T${uhrzeit.slice(0, 5)}`);
  return isNaN(d) ? null : d;
}
export function vorschlaege(jetzt) {
  const y = jetzt.getFullYear(), m = jetzt.getMonth(), t = jetzt.getDate();
  const gleich = new Date(Math.ceil((+jetzt + 10 * MINUTE) / MINUTE) * MINUTE), jahr = new Date(y + 1, m, t, jetzt.getHours(), jetzt.getMinutes());
  return [['In 10 Minuten', gleich], ['Morgen um 8', new Date(y, m, t + 1, 8)], ['Neujahr, 0 Uhr', new Date(y + 1, 0, 1)], ['In einem Jahr', jahr]];
}
