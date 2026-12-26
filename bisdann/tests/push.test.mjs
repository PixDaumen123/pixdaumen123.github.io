import test from 'node:test';
import assert from 'node:assert/strict';
import { createECDH, randomBytes } from 'node:crypto';
import * as ece from 'http_ece';
import { ausweis, ergebnis, gleich, neuesPaar, oeffentlich, verschluesseln } from '../supabase/functions/bisdann-push/kern.js';

test('Das Gerät kann den Hinweis entschlüsseln (Gegenprobe mit http_ece)', async () => {
  const geraet = createECDH('prime256v1'), auth = randomBytes(16);
  const p256dh = geraet.generateKeys('base64url');
  assert.equal(p256dh.length, 87); assert.equal(auth.toString('base64url').length, 22);
  const klar = JSON.stringify({ art: 'neu', von: 'Jörg Öztürk', zeit: '2027-01-01T00:00:00+01:00' });
  const zu = await verschluesseln(p256dh, auth.toString('base64url'), klar);
  assert.ok(!Buffer.from(zu).includes('Jörg'));
  assert.equal(ece.decrypt(Buffer.from(zu), { version: 'aes128gcm', privateKey: geraet, authSecret: auth.toString('base64url') }).toString(), klar);
});

test('Ausweis trägt eine gültige Unterschrift', async () => {
  const paar = await neuesPaar(), a = await ausweis(paar, 'https://web.push.apple.com/xyz', 1_800_000_000_000);
  const [, jwt, k] = a.match(/^vapid t=([^,]+), k=(.+)$/), [kopf, inhalt, unterschrift] = jwt.split('.');
  assert.equal(k, oeffentlich(paar));
  const d = JSON.parse(Buffer.from(inhalt, 'base64url'));
  assert.equal(d.aud, 'https://web.push.apple.com'); assert.equal(d.exp, 1_800_000_000 + 43200);
  const key = await crypto.subtle.importKey('raw', Buffer.from(k, 'base64url'), { name: 'ECDSA', namedCurve: 'P-256' }, false, ['verify']);
  assert.ok(await crypto.subtle.verify({ name: 'ECDSA', hash: 'SHA-256' }, key, Buffer.from(unterschrift, 'base64url'), Buffer.from(`${kopf}.${inhalt}`)));
});

test('Kennwortvergleich und Antworten der Push-Dienste', async () => {
  assert.equal(await gleich('abc', 'abc'), true); assert.equal(await gleich('abc', 'abd'), false); assert.equal(await gleich(null, 'x'), false);
  assert.deepEqual([201, 410, 404, 503, 0, 400].map(ergebnis), ['da', 'weg', 'weg', 'nochmal', 'nochmal', 'abgelehnt']);
});
