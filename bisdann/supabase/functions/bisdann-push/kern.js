// Reine Logik des Push-Dienstes, ohne Netz und Datenbank. Geprüft in tests/push.test.mjs.
const text = s => new TextEncoder().encode(s);
const zuB64 = x => btoa(String.fromCharCode(...new Uint8Array(x))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
const vonB64 = s => Uint8Array.from(atob(s.replace(/-/g, '+').replace(/_/g, '/')), c => c.charCodeAt(0));
function kette(...teile) {
  const aus = new Uint8Array(teile.reduce((n, t) => n + t.length, 0));
  let i = 0;
  for (const t of teile) { aus.set(t, i); i += t.length; }
  return aus;
}
async function ableiten(salz, material, info, laenge) {
  const k = await crypto.subtle.importKey('raw', material, 'HKDF', false, ['deriveBits']);
  return new Uint8Array(await crypto.subtle.deriveBits({ name: 'HKDF', hash: 'SHA-256', salt: salz, info }, k, laenge * 8));
}

// Verschlüsselt den Hinweis für genau dieses Gerät (RFC 8291). Der Push-Dienst kann ihn nicht lesen.
export async function verschluesseln(p256dh, auth, klartext) {
  const ECDH = { name: 'ECDH', namedCurve: 'P-256' }, geraet = vonB64(p256dh);
  const paar = await crypto.subtle.generateKey(ECDH, true, ['deriveBits']);
  const absender = new Uint8Array(await crypto.subtle.exportKey('raw', paar.publicKey));
  const gemeinsam = new Uint8Array(await crypto.subtle.deriveBits({ name: 'ECDH', public: await crypto.subtle.importKey('raw', geraet, ECDH, false, []) }, paar.privateKey, 256));
  const material = await ableiten(vonB64(auth), gemeinsam, kette(text('WebPush: info\0'), geraet, absender), 32);
  const salz = crypto.getRandomValues(new Uint8Array(16));
  const schluessel = await crypto.subtle.importKey('raw', await ableiten(salz, material, text('Content-Encoding: aes128gcm\0'), 16), 'AES-GCM', false, ['encrypt']);
  const iv = await ableiten(salz, material, text('Content-Encoding: nonce\0'), 12);
  const inhalt = new Uint8Array(await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, schluessel, kette(text(klartext), [2])));
  return kette(salz, [0, 0, 16, 0], [absender.length], absender, inhalt);      // Satzgröße 4096
}

const ART = { name: 'ECDSA', namedCurve: 'P-256' };
export async function neuesPaar() {
  return JSON.stringify(await crypto.subtle.exportKey('jwk', (await crypto.subtle.generateKey(ART, true, ['sign', 'verify'])).privateKey));
}
// Öffentlicher Schlüssel in der Form, die der Browser beim Anmelden erwartet
export function oeffentlich(paar) {
  const { x, y } = JSON.parse(paar);
  return zuB64(kette([4], vonB64(x), vonB64(y)));
}
// Ausweis gegenüber dem Push-Dienst (VAPID, RFC 8292)
export async function ausweis(paar, adresse, jetzt = Date.now()) {
  const { kty, crv, x, y, d } = JSON.parse(paar);
  const key = await crypto.subtle.importKey('jwk', { kty, crv, x, y, d }, ART, false, ['sign']);
  const kopf = zuB64(text(JSON.stringify({ typ: 'JWT', alg: 'ES256' })));
  const inhalt = zuB64(text(JSON.stringify({ aud: new URL(adresse).origin, exp: Math.floor(jetzt / 1000) + 43200, sub: 'https://pixdaumen123.github.io/bisdann/' })));
  const unterschrift = await crypto.subtle.sign({ name: 'ECDSA', hash: 'SHA-256' }, key, text(`${kopf}.${inhalt}`));
  return `vapid t=${kopf}.${inhalt}.${zuB64(unterschrift)}, k=${oeffentlich(paar)}`;
}
// Vergleicht zwei Kennwörter, ohne über die Dauer etwas zu verraten
export async function gleich(a, b) {
  const [x, y] = await Promise.all([a, b].map(async s => new Uint8Array(await crypto.subtle.digest('SHA-256', text(s ?? '')))));
  return x.reduce((n, v, i) => n | (v ^ y[i]), 0) === 0;
}
// Was die Antwort des Push-Dienstes bedeutet
export const ergebnis = status => status >= 200 && status < 300 ? 'da' : status === 404 || status === 410 ? 'weg' : status === 0 || status === 429 || status >= 500 ? 'nochmal' : 'abgelehnt';
