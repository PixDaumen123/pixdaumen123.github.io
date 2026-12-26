import test from 'node:test';
import assert from 'node:assert/strict';
process.env.TZ = 'Europe/Berlin';
const { alsTag, alsUhr, ausFeldern, genau, himmel, monat, noch, seiten, uhr, vorschlaege, wann } = await import('../zeit.js');
const { html } = await import('../html.js');
const jetzt = new Date(2026, 11, 26, 1, 40, 0), in_ = (t, h = 0, m = 0, s = 0) => new Date(+jetzt + ((t * 24 + h) * 60 + m) * 6e4 + s * 1000);

test('Datum und Uhrzeit in Worten', () => {
  const n = new Date(2027, 0, 1);
  assert.equal(wann(n), 'Freitag, 1. Januar 2027, um 0:00 Uhr');
  assert.equal(monat(n), 'Januar 2027'); assert.equal(uhr(new Date(2027, 0, 1, 18, 5)), '18:05 Uhr');
});
test('Restzeit, kurz', () => {
  const p = { 'noch 5 Tage': in_(5, 22), 'noch 2 Tage': in_(2), 'noch 47 Std 59 Min': in_(1, 23, 59), 'noch 1 Std 0 Min': in_(0, 1), 'noch 59 Min': in_(0, 0, 59, 59),
    'noch 1 Min': in_(0, 0, 1), 'noch 40 Sek': in_(0, 0, 0, 40), 'jetzt offen': in_(0), 'noch 364 Tage': in_(364, 1), 'noch 2 Jahre': new Date(2028, 11, 26, 1, 40), 'noch 730 Tage': new Date(2028, 11, 26, 1, 39) };
  for (const [soll, bis] of Object.entries(p)) assert.equal(noch(bis, jetzt), soll);
});
test('Restzeit, genau', () => {
  assert.equal(genau(new Date(2027, 0, 1), jetzt), '5 Tage 22 Std 20 Min 00 Sek');
  assert.equal(genau(in_(1, 0, 0, 5), jetzt), '1 Tag 0 Std 0 Min 05 Sek');
  assert.equal(genau(in_(0, 0, 0, 7), jetzt), '07 Sek'); assert.equal(genau(in_(0, 0, -5), jetzt), '00 Sek');
  assert.equal(genau(new Date(2045, 0, 1, 1, 40), jetzt), '18 Jahre 6 Tage');
});
test('Himmel und Seiten', () => {
  assert.deepEqual([0, 4, 5, 7, 9, 12, 15, 18, 20, 22, 23].map(h => himmel(new Date(2027, 0, 1, h))),
    ['nacht', 'nacht', 'daemmerung', 'morgen', 'vormittag', 'mittag', 'nachmittag', 'abend', 'spaet', 'nacht', 'nacht']);
  assert.deepEqual([in_(-1), in_(0, 5), in_(3, 1), in_(90)].map(d => seiten(d, jetzt)), [0, 0, 3, 7]);
});
test('Felder und Vorschläge', () => {
  const d = new Date(2027, 1, 3, 7, 5);
  assert.equal(alsTag(d), '2027-02-03'); assert.equal(alsUhr(d), '07:05'); assert.equal(+ausFeldern('2027-02-03', '07:05'), +d);
  assert.equal(ausFeldern('', '07:05'), null); assert.equal(ausFeldern('2027-02-03', ''), null);
  const v = Object.fromEntries(vorschlaege(jetzt));
  assert.equal(alsUhr(v['In 10 Minuten']), '01:50'); assert.equal(wann(v['Morgen um 8']), 'Sonntag, 27. Dezember 2026, um 8:00 Uhr');
  assert.equal(+v['Neujahr, 0 Uhr'], +new Date(2027, 0, 1)); assert.equal(alsTag(v['In einem Jahr']), '2027-12-26');
});
test('Vorlagen maskieren alles Fremde', () => {
  assert.equal(String(html`<p title="${'"><script>'}">${'<b>'}${html`<i>${['&', null, false]}</i>`}</p>`), '<p title="&#34;&#62;&#60;script&#62;">&#60;b&#62;<i>&#38;</i></p>');
});
