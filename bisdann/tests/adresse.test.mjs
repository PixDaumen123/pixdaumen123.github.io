import test from 'node:test';
import assert from 'node:assert/strict';
import { gueltig, sauber, vorschlag } from '../adresse.js';

test('Prüfung', () => {
  for (const m of ['max@example.de', ' Max.Muster+x@Sub.Example.co.uk ', "o'neil@x-y.info", 'a@xn--mller-kva.de']) assert.ok(gueltig(m), m);
  for (const m of ['', 'max', 'max@', '@x.de', 'max@x', 'max muster@x.de', 'max@x.de, b@x.de', 'max@x..de', 'max@-x.de', null]) assert.ok(!gueltig(m), String(m));
  assert.equal(sauber(' Max@X.de '), 'max@x.de');
});
test('Tippfehler', () => {
  for (const [ein, aus] of [['lena@gmial.com', 'lena@gmail.com'], ['Lena@gmail.con', 'lena@gmail.com'], ['lena@gmai.com', 'lena@gmail.com'], ['lena@gmaill.com', 'lena@gmail.com'], ['a@web.d', 'a@web.de'], ['a@wbe.de', 'a@web.de'], ['a@outlok.de', 'a@outlook.de'], ['a@t-onlin.de', 'a@t-online.de'], ['a@gmx.dee', 'a@gmx.de'], ['a@iclud.com', 'a@icloud.com']]) assert.equal(vorschlag(ein), aus);
  for (const m of ['lena@gmail.com', 'a@example.de', 'a@yahoo.it', 'a@outlook.fr', 'a@schule.hessen.de', 'a@firma.com', 'lena', 'lena@', '@gmail.con', 'a@b@gmial.com']) assert.equal(vorschlag(m), null, m);
});
