import test from 'node:test';
import assert from 'node:assert/strict';
import * as L from '../logik.js';

const stand = () => {
  const s = L.leer();
  s.klassen.push({ id: 'k-7b', name: '7b', schueler: [{ id: 's-ali', name: 'Ali' }, { id: 's-ben', name: 'Ben' }, { id: 's-cem', name: 'Cem' }] });
  return s;
};
const termin = (x) => ({ id: 't-' + Math.random().toString(36).slice(2, 9), art: 'erinnerung', titel: 'X', datum: '2027-01-05', zeit: null, notiz: '', wecker: 'keine', seit: 0, fertig: false, ...x });

test('fünf Stufen, die Mitte ist neutral', () => {
  assert.deepEqual(L.WERTE.map(x => x.w), [-2, -1, 0, 1, 2]);
  assert.equal(L.WERTE[2].name, 'neutral');
});
test('bewerten setzt, ändert und nimmt zurück', () => {
  const s = stand();
  L.bewerten(s, 's-ali', '2027-01-05', 2); assert.equal(s.noten['s-ali']['2027-01-05'], 2);
  L.bewerten(s, 's-ali', '2027-01-05', -1); assert.equal(s.noten['s-ali']['2027-01-05'], -1);
  L.bewerten(s, 's-ali', '2027-01-05', -1); assert.equal(s.noten['s-ali'], undefined);
});
test('neutral ist ein Eintrag, nicht bewertet ist keiner', () => {
  const s = stand();
  L.bewerten(s, 's-ali', '2027-01-05', 2);
  L.bewerten(s, 's-ali', '2027-01-06', 0);
  const [ali, ben] = L.auswertung(s, s.klassen[0]);
  assert.equal(ali.mittel, 1); assert.equal(ben.mittel, null);
});
test('Rest neutral lässt vorhandene Werte stehen', () => {
  const s = stand();
  L.bewerten(s, 's-ben', '2027-01-05', -2);
  assert.equal(L.restNeutral(s, s.klassen[0], '2027-01-05'), 2);
  assert.equal(s.noten['s-ben']['2027-01-05'], -2); assert.equal(s.noten['s-cem']['2027-01-05'], 0);
  assert.equal(L.restNeutral(s, s.klassen[0], '2027-01-05'), 0);
});
test('Mittelwert und Tendenz sind nach beiden Seiten gleich', () => {
  assert.equal(L.mittelText(0.84), '+0,8'); assert.equal(L.mittelText(-1.5), '−1,5'); assert.equal(L.mittelText(-0.04), '0,0');
  assert.equal(L.tendenz(1.5).w, 2); assert.equal(L.tendenz(-1.5).w, -2); assert.equal(L.tendenz(-0.4).w, 0);
});
test('Halbjahre', () => {
  assert.deepEqual(L.halbjahr('2026-12-24'), { von: '2026-08-01', bis: '2027-01-31', name: '1. Halbjahr 2026/27' });
  assert.equal(L.halbjahr('2027-01-31').von, '2026-08-01');
  assert.equal(L.halbjahr('2027-02-01').von, '2027-02-01');
  assert.equal(L.halbjahr('2027-07-31').name, '2. Halbjahr 2026/27');
  assert.equal(L.schuljahr('2027-03-01').von, '2026-08-01');
});
test('Namen lesen: Zeilen, Nummern, Excel, Kommaliste', () => {
  assert.deepEqual(L.namenLesen('1. Ali\n 2) Ben \n\nCem'), ['Ali', 'Ben', 'Cem']);
  assert.deepEqual(L.namenLesen('Yıldız\tŞule\r\nMüller\tJan'), ['Yıldız Şule', 'Müller Jan']);
  assert.deepEqual(L.namenLesen('Ali, Ben, Cem'), ['Ali', 'Ben', 'Cem']);
  assert.deepEqual(L.namenLesen('Müller, Jan\nYılmaz, Ece'), ['Müller, Jan', 'Yılmaz, Ece']);
  assert.deepEqual(L.namenLesen(''), []);
});
test('Tage: Sommerzeit, Monatswechsel, relative Angabe', () => {
  assert.equal(L.plusTage('2027-03-27', 1), '2027-03-28'); assert.equal(L.plusTage('2027-03-28', 1), '2027-03-29');
  assert.equal(L.tageBis('2027-03-29', '2027-03-27'), 2);
  assert.equal(L.relativ('2027-01-01', '2026-12-31'), 'morgen'); assert.equal(L.relativ('2026-12-20', '2026-12-24'), 'vor 4 Tagen');
  assert.equal(L.istTag('2027-02-30'), false); assert.equal(L.istTag('2028-02-29'), true);
});
test('Weckzeiten', () => {
  const z = (x) => { const w = L.weckzeit(termin(x)); return w && new Date(w).toLocaleString('sv-SE').slice(0, 16); };
  assert.equal(z({ zeit: '14:00', wecker: 'genau' }), '2027-01-05 14:00');
  assert.equal(z({ zeit: '14:00', wecker: '60' }), '2027-01-05 13:00');
  assert.equal(z({ zeit: '14:00', wecker: '1440' }), '2027-01-04 14:00');
  assert.equal(z({ datum: '2027-03-28', zeit: '14:00', wecker: '1440' }), '2027-03-27 14:00');
  assert.equal(z({ wecker: 'tag' }), '2027-01-05 07:00'); assert.equal(z({ wecker: 'vortag' }), '2027-01-04 16:00');
  assert.equal(z({ wecker: 'keine' }), null);
});
test('Weckliste: ohne Erledigtes, ohne Altes, ohne beim Speichern schon Vergangenes', () => {
  const s = stand(), jetzt = +L.datum('2027-01-05', '10:00');
  s.termine.push(
    termin({ titel: 'kommt', zeit: '12:00', wecker: 'genau' }),
    termin({ titel: 'verpasst', zeit: '09:00', wecker: 'genau' }),
    termin({ titel: 'erledigt', zeit: '12:00', wecker: 'genau', fertig: true }),
    termin({ titel: 'alt', datum: '2027-01-03', zeit: '12:00', wecker: 'genau' }),
    termin({ titel: 'zu spät angelegt', zeit: '08:00', wecker: 'genau', seit: jetzt - 1000 }));
  assert.deepEqual(L.weckliste(s, jetzt).map(x => x.titel), ['verpasst', 'kommt']);
});
test('Weckliste: Liste erinnert nur, solange etwas fehlt', () => {
  const s = stand(), jetzt = +L.datum('2027-01-04', '10:00');
  const l = { id: 'l-1234', titel: 'Zettel', klasse: 'k-7b', frist: '2027-01-05', wecker: true, seit: 0, schueler: ['s-ali', 's-cem'], da: { 's-ali': '2027-01-04' }, fertig: false };
  s.listen.push(l);
  assert.match(L.weckliste(s, jetzt)[0].text, /1 fehlt noch/);
  l.da['s-cem'] = '2027-01-04';
  assert.equal(L.weckliste(s, jetzt).length, 0);
});
test('Tagesüberblick sortiert richtig ein', () => {
  const s = stand(), h = '2027-01-05';
  s.termine.push(
    termin({ titel: 'spät', zeit: '15:00', art: 'termin' }), termin({ titel: 'früh', zeit: '08:00', art: 'termin' }), termin({ titel: 'ganztags' }),
    termin({ titel: 'offene Frist', art: 'frist', datum: '2027-01-02' }), termin({ titel: 'alter Termin', art: 'termin', datum: '2027-01-02' }),
    termin({ titel: 'Konferenz', art: 'termin', datum: '2027-01-12' }), termin({ titel: 'weit weg', art: 'termin', datum: '2027-06-01' }));
  const u = L.ueberblick(s, h);
  assert.deepEqual(u.heute.map(x => x.titel), ['ganztags', 'früh', 'spät']);
  assert.deepEqual(u.ueberfaellig.map(x => x.titel), ['offene Frist']);
  assert.deepEqual(u.demnaechst.map(x => x.titel), ['Konferenz']); assert.equal(u.weitere, 1);
});
test('Löschen räumt Bewertungen und Listen mit auf', () => {
  const s = stand();
  L.bewerten(s, 's-ali', '2027-01-05', 1);
  s.listen.push({ id: 'l-1234', titel: 'Z', klasse: 'k-7b', frist: null, wecker: false, seit: 0, schueler: ['s-ali', 's-ben'], da: { 's-ali': '2027-01-04' }, fertig: false });
  L.schuelerLoeschen(s, 'k-7b', 's-ali');
  assert.deepEqual([s.noten, s.listen[0].schueler, s.listen[0].da], [{}, ['s-ben'], {}]);
  L.klasseLoeschen(s, 'k-7b');
  assert.deepEqual([s.klassen, s.listen], [[], []]);
});
test('Sicherung: hin und zurück gleich, Fremdes abgelehnt, Kaputtes weggelassen', () => {
  const s = stand();
  L.bewerten(s, 's-ali', '2027-01-05', 1);
  s.termine.push(termin({ zeit: '14:00', wecker: '60' }));
  s.listen.push({ id: 'l-1234', titel: 'Z', klasse: 'k-7b', frist: '2027-01-09', wecker: true, seit: 5, schueler: ['s-ali'], da: { 's-ali': '2027-01-04' }, fertig: false });
  assert.deepEqual(L.pruefen(JSON.parse(JSON.stringify(s))), s);
  assert.throws(() => L.pruefen({ hallo: 1 })); assert.throws(() => L.pruefen(null));
  const k = JSON.parse(JSON.stringify(s));
  k.noten['s-ali']['2027-01-06'] = 99; k.termine.push({ id: '"><img>', titel: 'x' }, null); k.listen[0].schueler.push('fremd');
  assert.deepEqual(L.pruefen(k), s);
});
