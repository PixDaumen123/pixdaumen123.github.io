// E-Mail-Adressen: grobe Prüfung und Hilfe bei Tippfehlern. Geprüft in tests/adresse.test.mjs.
export const sauber = s => String(s ?? '').trim().toLowerCase();
export const gueltig = s => /^[a-z0-9.!#$%&'*+/=?^_`{|}~-]{1,64}@([a-z0-9]([a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z][a-z0-9-]*[a-z0-9]$/.test(sauber(s));

const ANBIETER = ['gmail.com', 'googlemail.com', 'gmx.de', 'gmx.net', 'gmx.at', 'gmx.ch', 'web.de', 't-online.de', 'outlook.de', 'outlook.com', 'hotmail.de', 'hotmail.com', 'live.de', 'live.com',
  'icloud.com', 'me.com', 'mail.com', 'mail.de', 'yahoo.de', 'yahoo.com', 'freenet.de', 'posteo.de', 'proton.me', 'aol.com', 'arcor.de', 'mailbox.org'];
// Eine Taste daneben, zu viel, zu wenig oder zwei vertauscht?
function fastGleich(a, b) {
  if (Math.abs(a.length - b.length) > 1) return false;
  let i = 0; while (i < a.length && a[i] === b[i]) i++;
  const ab = n => a.slice(i + n), bb = n => b.slice(i + n);
  return ab(1) === bb(1) || ab(1) === bb(0) || ab(0) === bb(1) || (a[i] === b[i + 1] && a[i + 1] === b[i] && ab(2) === bb(2));
}
// Aus „lena@gmial.com“ wird der Vorschlag „lena@gmail.com“, sonst null
export function vorschlag(s) {
  const [vorn, hinten, zuViel] = sauber(s).split('@');
  if (!vorn || !hinten || zuViel !== undefined || ANBIETER.includes(hinten)) return null;
  const treffer = ANBIETER.find(a => fastGleich(hinten, a));
  return treffer ? `${vorn}@${treffer}` : null;
}
