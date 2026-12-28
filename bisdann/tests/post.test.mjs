import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { abarbeiten, anfrage, antwort, brief, gleich, HIMMEL, nachsehen, urteil } from '../supabase/functions/bisdann-post/kern.js';
import { himmel } from '../zeit.js';

const p = { id: 1, art: 'neu', an: 'lena@example.de', ziel: 'lena@example.de', stopp: 'abc', link: 'k3k3', von: 'Max Mustermann', von_email: 'max@example.de', selbst: false,
  oeffnet_am: '2030-03-24T07:00:00Z', geschickt_am: '2026-12-28T18:00:00Z', zone: 'Europe/Berlin' };
const HEIM = 'https://pixdaumen123.github.io/bisdann/';

test('Ankündigung: ein Satz, Zeitpunkt in der Zeitzone des Absenders, Antwort geht an ihn', () => {
  const b = brief(p);
  assert.equal(b.betreff, 'Max Mustermann hat dir für den 24. März 2030 eine Nachricht hinterlassen');
  assert.equal(b.absender, 'Max Mustermann über Bis dann'); assert.deepEqual(b.antwort_an, { email: 'max@example.de', name: 'Max Mustermann' });
  assert.match(b.text, /Sonntag, 8:00 Uhr/); assert.match(b.html, /Sonntag, 8:00 Uhr/); assert.match(b.text, /max@example\.de/);
  assert.ok(b.html.includes(`${HEIM}#/l/k3k3`)); assert.ok(b.text.includes(`Nachricht ansehen: ${HEIM}#/l/k3k3`)); assert.ok(b.text.includes(`Keine E-Mails mehr: ${HEIM}#/stopp/abc/k3k3`));
  assert.match(brief({ ...p, zone: 'America/New_York' }).text, /Sonntag, 3:00 Uhr/); assert.match(brief({ ...p, zone: 'Quatsch/Ort' }).text, /8:00 Uhr/);
  assert.match(brief({ ...p, oeffnet_am: '2030-03-23T23:05:00Z' }).text, /24\. März 2030[^]*Sonntag, 0:05 Uhr/);
});

test('Öffnung, an sich selbst, erinnern lassen', () => {
  const b = brief({ ...p, art: 'offen' });
  assert.equal(b.betreff, 'Die Nachricht von Max Mustermann ist jetzt offen'); assert.match(b.text, /Max Mustermann hat dir am 28\. Dezember 2026 eine Nachricht hinterlassen\. Jetzt kannst du sie lesen\./); assert.match(b.text, /Offen seit Sonntag, 24\. März 2030/);
  const s = brief({ ...p, art: 'offen', selbst: true, von: '', von_email: 'lena@example.de' });
  assert.equal(s.betreff, 'Deine Nachricht an dich ist jetzt offen'); assert.match(s.text, /^Du hast dir am 28\. Dezember 2026/); assert.equal(s.absender, 'Bis dann'); assert.equal(s.antwort_an, undefined);
  const e = brief({ ...p, art: 'offen', ziel: null, von_email: null });                                   // per Link bekommen
  assert.equal(e.absender, 'Bis dann'); assert.equal(e.antwort_an, undefined); assert.match(e.text, /Bescheid haben wolltest/);
  // Wer sich an eine Nachricht für jemand anderen erinnern lässt, erfährt die Adresse des Absenders nicht
  assert.ok(!JSON.stringify(brief({ ...p, art: 'offen', an: 'neugierig@example.de' })).includes('max@example.de'));
});

test('Code, Rückläufer, Meldung', () => {
  const c = brief({ id: 2, art: 'code', an: 'max@example.de', stopp: 'x', code: '042917' });
  assert.equal(c.betreff, '042917 ist dein Code für Bis dann'); assert.match(c.text, /^042917\n/); assert.ok(!c.html.includes('<a ')); assert.ok(!/undefined|null/.test(c.html + c.text));
  const z = brief({ ...p, art: 'zurueck', an: 'max@example.de', ziel: 'lena@exmaple.de' });
  assert.equal(z.betreff, 'Deine Nachricht an lena@exmaple.de kam nicht an'); assert.ok(z.text.includes(`${HEIM}#/l/k3k3`)); assert.match(z.text, /24\. März 2030/);
  const o = brief({ ...p, art: 'zurueck', ziel: null }); assert.equal(o.betreff, 'Deine Nachricht kam nicht an'); assert.ok(!/undefined|null/.test(o.html + o.text));
  const m = brief({ id: 3, art: 'meldung', an: 'chef@example.de', stopp: 'x' }); assert.ok(!/undefined|null/.test(m.html + m.text + m.betreff));
});

test('Fremder Text bleibt Text', () => {
  const b = brief({ ...p, von: '<img src=x onerror=alert(1)> "&"' });
  assert.ok(!b.html.includes('<img')); assert.ok(b.html.includes('&#60;img')); assert.ok(b.text.includes('<img src=x onerror=alert(1)> "&"'));
});

test('Farben stimmen mit der Seite überein', () => {
  const css = readFileSync(new URL('../stil.css', import.meta.url), 'utf8');
  for (let h = 0; h < 24; h++) {
    const [, h1, d1, s1] = HIMMEL.find(([bis]) => h < bis), name = himmel(new Date(2030, 0, 1, h)), z = css.match(new RegExp(`\\.${name}\\{--h:(\\S+?);--d:(\\S+?);--s:(\\S+?)\\}`));
    assert.deepEqual([h1, d1, s1], z.slice(1, 4), name);
  }
});

test('Anfrage und Antworten des Maildienstes', async () => {
  const a = anfrage(brief(p), 'post@example.de');
  assert.deepEqual(a.sender, { name: 'Max Mustermann über Bis dann', email: 'post@example.de' }); assert.deepEqual(a.to, [{ email: 'lena@example.de', contactPixelTrackingConsent: false }]); assert.deepEqual(a.replyTo, { email: 'max@example.de', name: 'Max Mustermann' });
  assert.equal('replyTo' in anfrage(brief({ ...p, selbst: true }), 'x@x.de'), false);
  assert.deepEqual(antwort(201, '{"messageId":"<1@x>"}'), { ergebnis: 'da', kennung: '<1@x>' });
  assert.equal(antwort(400, '{"code":"invalid_parameter","message":"email is not valid in to"}').ergebnis, 'abgelehnt');
  for (const [s, t] of [[400, '{"message":"valid sender email address is required"}'], [400, '{"message":"email is not valid in replyTo"}'], [401, 'Key not found'], [402, 'not_enough_credits'], [429, ''], [500, ''], [400, 'invalid body']]) assert.equal(antwort(s, t).ergebnis, 'nochmal', t);
  const e = (...x) => urteil(x.map(event => ({ event })));
  assert.equal(e('requests'), null); assert.equal(e(), null); assert.equal(e('requests', 'delivered'), 'angekommen'); assert.equal(e('requests', 'hardBounces'), 'unzustellbar'); assert.equal(e('softBounces', 'deferred'), null); assert.equal(e('delivered', 'spam'), 'abbestellt'); assert.equal(e('blocked'), 'unzustellbar');
  assert.equal(await gleich('a', 'a'), true); assert.equal(await gleich('a', 'b'), false); assert.equal(await gleich(null, 'b'), false);
});

test('Ablauf: jeder Eintrag bekommt genau ein Ergebnis', async () => {
  const listen = [Array.from({ length: 40 }, (_, i) => ({ ...p, id: i })), [{ ...p, id: 40 }]], fertig = [];
  const zahl = await abarbeiten(async (n, d) => n === 'bd_post_abholen' ? listen.shift() ?? [] : void fertig.push(d), async b => { assert.ok(b.html); return fertig.length === 3 ? { ergebnis: 'nochmal', fehler: '500' } : { ergebnis: 'da', kennung: 'x' }; });
  assert.equal(fertig.length, 41); assert.equal(new Set(fertig.map(d => d.p_id)).size, 41); assert.equal(zahl.da + zahl.nochmal, 41);
  const gemeldet = []; await nachsehen(async (n, d) => n === 'bd_post_pruefen' ? [{ id: 1, kennung: 'a' }, { id: 2, kennung: 'b' }] : void gemeldet.push(d), async k => k === 'a' ? 'angekommen' : null);
  assert.deepEqual(gemeldet, [{ p_id: 1, p_ereignis: 'angekommen' }]);
});
