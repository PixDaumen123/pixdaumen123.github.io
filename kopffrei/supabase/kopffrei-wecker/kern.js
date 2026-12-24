// Reine Logik des Push-Dienstes, ohne Netz und Datenbank. Geprüft in tests/push.test.mjs.
const b64 = x => btoa(String.fromCharCode(...new Uint8Array(x))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
const text = s => new TextEncoder().encode(s);

// Nur echte Push-Dienste der Browser, sonst könnte man die Function beliebige Adressen aufrufen lassen
const DIENSTE = [/^fcm\.googleapis\.com$/, /^updates\.push\.services\.mozilla\.com$/, /^web\.push\.apple\.com$/, /^[a-z0-9-]+\.notify\.windows\.com$/];
export function erlaubteAdresse(s) {
  try {
    const u = new URL(s);
    return u.protocol === 'https:' && !u.port && !u.username && !u.password && s.length <= 1000 && DIENSTE.some(d => d.test(u.hostname));
  } catch { return false; }
}
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
export const geraetOk = d => UUID.test(d?.geraet ?? '') && /^[0-9a-f]{48}$/.test(d?.geheim ?? '');
export function zeitenLesen(z) {
  if (!Array.isArray(z) || z.length > 200 || !z.every(x => Number.isSafeInteger(x) && x > 0 && x < 4e12)) return null;
  return [...new Set(z)].map(x => new Date(x).toISOString());
}
export async function hash(s) {
  return [...new Uint8Array(await crypto.subtle.digest('SHA-256', text(s)))].map(b => b.toString(16).padStart(2, '0')).join('');
}
const ART = { name: 'ECDSA', namedCurve: 'P-256' };
export async function neuesPaar() {
  return JSON.stringify(await crypto.subtle.exportKey('jwk', (await crypto.subtle.generateKey(ART, true, ['sign', 'verify'])).privateKey));
}
// Öffentlicher Schlüssel in der Form, die der Browser beim Anmelden erwartet
export function oeffentlich(paar) {
  const { x, y } = JSON.parse(paar), roh = s => Uint8Array.from(atob(s.replace(/-/g, '+').replace(/_/g, '/')), c => c.charCodeAt(0));
  return b64(new Uint8Array([4, ...roh(x), ...roh(y)]));
}
// Ausweis gegenüber dem Push-Dienst (VAPID, RFC 8292)
export async function ausweis(paar, adresse, jetzt = Date.now()) {
  const { kty, crv, x, y, d } = JSON.parse(paar);
  const key = await crypto.subtle.importKey('jwk', { kty, crv, x, y, d }, ART, false, ['sign']);
  const kopf = b64(text(JSON.stringify({ typ: 'JWT', alg: 'ES256' })));
  const inhalt = b64(text(JSON.stringify({ aud: new URL(adresse).origin, exp: Math.floor(jetzt / 1000) + 43200, sub: 'https://pixdaumen123.github.io/kopffrei/' })));
  const unterschrift = await crypto.subtle.sign({ name: 'ECDSA', hash: 'SHA-256' }, key, text(`${kopf}.${inhalt}`));
  return `vapid t=${kopf}.${inhalt}.${b64(unterschrift)}, k=${oeffentlich(paar)}`;
}
// Was die Antwort des Push-Dienstes für den Weckruf heißt
export const ergebnis = status => status >= 200 && status < 300 ? 'da' : status === 404 || status === 410 ? 'weg' : 'spaeter';
