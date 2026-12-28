import test from 'node:test';
import assert from 'node:assert/strict';
process.env.TZ = 'Europe/Berlin';
const { alsTag, alsUhr, ausFeldern, genau, himmel, noch, uhr, vorschlaege, wann } = await import('../zeit.js');
const { satz } = await import('../blatt.js');
const { html } = await import('../html.js');
const jetzt = new Date(2026, 11, 26, 1, 40, 0), in_ = (t, h = 0, m = 0, s = 0) => new Date(+jetzt + ((t * 24 + h) * 60 + m) * 6e4 + s * 1000);

test('Datum und Uhrzeit in Worten', () => {
  const n = new Date(2027, 0, 1);
  assert.equal(wann(n), 'Freitag, 1. Januar 2027, um 0:00 Uhr');
  assert.equal(uhr(new Date(2027, 0, 1, 18, 5)), '18:05 Uhr');
});
test('Restzeit, kurz', () => {
  const p = { 'noch 5 Tage': in_(5, 22), 'noch 2 Tage': in_(2), 'noch 47 Std 59 Min': in_(1, 23, 59), 'noch 1 Std 0 Min': in_(0, 1), 'noch 59 Min': in_(0, 0, 59, 59),
    'noch 1 Min': in_(0, 0, 1), 'noch 40 Sek': in_(0, 0, 0, 40), 'jetzt offen': in_(0), 'noch 364 Tage': in_(364, 1), 'noch 2 Jahre': new Date(2028, 11, 26), 'noch 5 Jahre': new Date(2031, 11, 25), 'noch 50 Jahre': new Date(2076, 11, 25) };
  for (const [soll, bis] of Object.entries(p)) assert.equal(noch(bis, jetzt), soll);
});
test('Restzeit, genau', () => {
  assert.equal(genau(new Date(2027, 0, 1), jetzt), 'noch 5 Tage 22 Std 20 Min 00 Sek');
  assert.equal(genau(in_(1, 0, 0, 5), jetzt), 'noch 1 Tag 0 Std 0 Min 05 Sek');
  assert.equal(genau(in_(0, 0, 0, 7), jetzt), 'noch 07 Sek'); assert.equal(genau(in_(0, 0, -5), jetzt), 'noch 00 Sek');
  assert.equal(genau(new Date(2045, 0, 1, 1, 40), jetzt), 'noch 18 Jahre 6 Tage');
});
test('Himmel', () => {
  assert.deepEqual([0, 4, 5, 7, 9, 12, 15, 18, 20, 22, 23].map(h => himmel(new Date(2027, 0, 1, h))),
    ['nacht', 'nacht', 'daemmerung', 'morgen', 'vormittag', 'mittag', 'nachmittag', 'abend', 'spaet', 'nacht', 'nacht']);
});
test('Felder und Vorschläge', () => {
  const d = new Date(2027, 1, 3, 7, 5);
  assert.equal(alsTag(d), '2027-02-03'); assert.equal(alsUhr(d), '07:05'); assert.equal(+ausFeldern('2027-02-03', '07:05'), +d);
  assert.equal(ausFeldern('', '07:05'), null); assert.equal(ausFeldern('2027-02-03', ''), null);
  assert.deepEqual(vorschlaege(jetzt).map(v => [v.text, v.tag, v.uhrzeit]), [['Morgen', '2026-12-27', null], ['In 1 Monat', '2027-01-26', null], ['In 1 Jahr', '2027-12-26', null], ['In 5 Jahren', '2031-12-26', null], ['In 10 Minuten', '2026-12-26', '01:50']]);
  assert.equal(vorschlaege(new Date(2027, 0, 31))[1].tag, '2027-02-28'); assert.equal(vorschlaege(new Date(2028, 1, 29))[2].tag, '2029-02-28');
});
test('Der Satz auf dem Deckblatt', () => {
  const klar = x => String(x).replace(/<[^>]+>/g, '').replace(/\u00a0/g, ' '), z = new Date(2030, 2, 24, 18);
  assert.equal(klar(satz.von('Max Mustermann', z)), 'Max Mustermann hat dir für den 24. März 2030 eine Nachricht hinterlassen.');
  assert.equal(klar(satz.selbst(z)), 'Du hast dir für den 24. März 2030 eine Nachricht hinterlassen.');
  assert.equal(klar(satz.fuer('Omar', z)), 'Du hast Omar für den 24. März 2030 eine Nachricht hinterlassen.');
  assert.equal(klar(satz.fuer(null, z)), 'Du hast jemandem per Link für den 24. März 2030 eine Nachricht hinterlassen.');
  assert.ok(!String(satz.von('<script>', z)).includes('<script>'));
});
test('Vorlagen maskieren alles Fremde', () => {
  assert.equal(String(html`<p title="${'"><script>'}">${'<b>'}${html`<i>${['&', null, false]}</i>`}</p>`), '<p title="&#34;&#62;&#60;script&#62;">&#60;b&#62;<i>&#38;</i></p>');
});
