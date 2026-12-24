import test from 'node:test';
import assert from 'node:assert/strict';
import * as K from '../supabase/kopffrei-wecker/kern.js';

const roh = s => Buffer.from(s, 'base64url');
test('nur echte Push-Dienste', () => {
  for (const s of ['https://fcm.googleapis.com/fcm/send/abc', 'https://web.push.apple.com/xyz', 'https://updates.push.services.mozilla.com/wpush/v2/x', 'https://wns2-par02p.notify.windows.com/w/?token=1']) assert.ok(K.erlaubteAdresse(s), s);
  for (const s of ['http://fcm.googleapis.com/x', 'https://fcm.googleapis.com.boese.de/x', 'https://boese.de/fcm.googleapis.com', 'https://a@fcm.googleapis.com/x', 'https://fcm.googleapis.com:8443/x', 'https://169.254.169.254/', 'x', null]) assert.ok(!K.erlaubteAdresse(s), String(s));
});
test('Zeiten: Zahlen, höchstens 200, ohne Doppelte', () => {
  assert.deepEqual(K.zeitenLesen([1.8e12, 1.8e12]), ['2027-01-15T08:00:00.000Z']);
  assert.equal(K.zeitenLesen(['x']), null); assert.equal(K.zeitenLesen(Array(201).fill(1)), null); assert.equal(K.zeitenLesen('1'), null);
  assert.deepEqual(K.zeitenLesen([]), []);
});
test('Ausweis ist gültig unterschrieben und nennt den Dienst', async () => {
  const paar = await K.neuesPaar(), a = await K.ausweis(paar, 'https://web.push.apple.com/abc', 1.8e12);
  const [, t, k] = a.match(/^vapid t=([\w.-]+), k=([\w-]+)$/), [h, i, s] = t.split('.');
  assert.equal(k, K.oeffentlich(paar)); assert.equal(roh(k).length, 65); assert.equal(roh(k)[0], 4);
  assert.deepEqual(JSON.parse(roh(h)), { typ: 'JWT', alg: 'ES256' });
  const inhalt = JSON.parse(roh(i)); assert.equal(inhalt.aud, 'https://web.push.apple.com'); assert.equal(inhalt.exp, 1.8e9 + 43200);
  const key = await crypto.subtle.importKey('raw', roh(k), { name: 'ECDSA', namedCurve: 'P-256' }, false, ['verify']);
  assert.ok(await crypto.subtle.verify({ name: 'ECDSA', hash: 'SHA-256' }, key, roh(s), Buffer.from(`${h}.${i}`)));
});
test('Antworten des Push-Dienstes', () => {
  assert.deepEqual([201, 410, 404, 429, 500].map(K.ergebnis), ['da', 'weg', 'weg', 'spaeter', 'spaeter']);
});
