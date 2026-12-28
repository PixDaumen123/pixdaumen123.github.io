import test from 'node:test';
import assert from 'node:assert/strict';
import { datenbank } from './db.mjs';

const { db, ruf, dienst } = await datenbank();
const STUNDE = 36e5, TAG = 24 * STUNDE;
const in_ = ms => new Date(Date.now() + ms).toISOString();
const geheimnis = () => [...crypto.getRandomValues(new Uint8Array(16))].map(b => b.toString(16).padStart(2, '0')).join('');
const zeitVergeht = i => db.query(`with n as (update bisdann.nachrichten set oeffnet_am = now() - interval '1 second' where id = $1 returning id) update bisdann.post set faellig_am = now() - interval '1 second' where art = 'offen' and nachricht in (select id from n)`, [i]);
const eins = async (sql, ...x) => (await db.query(sql, x)).rows[0];
const zahl = async (sql, ...x) => +Object.values(await eins(sql, ...x))[0];
const codeVon = async email => (await eins(`select p.code from bisdann.post p join bisdann.adressen a on a.id = p.adresse where a.email = $1 and p.art = 'code' and p.code is not null`, email))?.code;
// Bestätigt eine Adresse so, wie es die App tut: Code anfordern, aus der E-Mail ablesen, eintippen
async function adresse(email, geheime = []) {
  assert.deepEqual(await ruf('bd_code', { p_email: email }), { email });
  const r = await ruf('bd_bestaetigen', { p_email: email, p_code: await codeVon(email), p_geheime: geheime });
  assert.ok(r.token, r.fehler); return r.token;
}
// Angemeldet, ohne den Weg über den Code
const sitzung = async email => { const t = geheimnis(); await db.query(`with a as (insert into bisdann.adressen (email, bestaetigt_am) values ($1, now()) returning id) insert into bisdann.sitzungen select bisdann.hash($2), id, now() + interval '1 year' from a`, [email, t]); return t; };
const schreib = async ({ art = 'link', name = 'Max Mustermann', text = 'Hallo', wann = in_(STUNDE), an = null, token = null, id = crypto.randomUUID(), geheim = geheimnis(), zone = 'Europe/Berlin' } = {}, mehr) =>
  ({ geheim, ...await ruf('bd_schreiben', { p_id: id, p_geheim: geheim, p_art: art, p_name: name, p_text: text, p_oeffnet_am: wann, p_zone: zone, p_an: an, p_token: token }, mehr) });
// Der Postdienst holt ab, was fällig ist, und meldet alles als verschickt
async function post(ergebnis = () => ['da', crypto.randomUUID()]) {
  const l = await dienst('bd_post_abholen');
  for (const p of l) { const [e, kennung, fehler] = ergebnis(p); await dienst('bd_post_fertig', { p_id: p.id, p_ergebnis: e, p_kennung: kennung ?? null, p_fehler: fehler ?? null }); }
  return l;
}

test('Ohne alles: Nachricht per Link schreiben, ansehen, zurückziehen', async () => {
  const text = 'Der Schatz liegt unter der Eiche', wann = in_(5 * STUNDE), n = await schreib({ text, wann });
  assert.match(n.code, /^[a-z2-9]{16}$/);
  const gast = await ruf('bd_ansehen', { p_code: n.code.toUpperCase() });
  assert.equal(gast.stand, 'da'); assert.equal(gast.von, 'Max Mustermann'); assert.equal(+new Date(gast.oeffnet_am), +new Date(wann)); assert.equal(gast.per_mail, false);
  assert.ok(!JSON.stringify(gast).includes('Schatz')); assert.equal(gast.id, undefined);
  // Der eigene Text ist nur mit dem Geheimnis des Geräts zu sehen
  assert.equal((await ruf('bd_eigene', { p_id: n.id, p_geheim: n.geheim })).text, text);
  await assert.rejects(ruf('bd_eigene', { p_id: n.id, p_geheim: geheimnis() }), /gibt es nicht mehr/);
  await assert.rejects(ruf('bd_eigene', { p_id: n.id }), /gibt es nicht mehr/);
  await ruf('bd_zurueckziehen', { p_id: n.id, p_geheim: geheimnis() });                                  // fremd: ändert nichts
  assert.equal((await ruf('bd_ansehen', { p_code: n.code })).stand, 'da');
  await ruf('bd_zurueckziehen', { p_id: n.id, p_geheim: n.geheim });
  assert.equal((await ruf('bd_ansehen', { p_code: n.code })).stand, 'weg');
  assert.equal((await ruf('bd_ansehen', { p_code: 'quatsch' })).stand, 'weg');
});

test('Zeitschloss: vor dem Zeitpunkt verlässt der Text die Datenbank nicht', async () => {
  const geheim = 'Der Schatz liegt unter der Eiche', n = await schreib({ text: geheim });
  const zu = await ruf('bd_oeffnen', { p_code: n.code });
  assert.equal(zu.zu, true); assert.ok(!JSON.stringify(zu).includes('Schatz'));
  const l = await ruf('bd_liste', { p_codes: [n.code] });
  assert.equal(l.fuer_dich[0].code, n.code); assert.equal(l.fuer_dich[0].anfang, null); assert.ok(!JSON.stringify(l).includes('Schatz'));
  const roh = await eins(`select encode(inhalt, 'escape') t from bisdann.nachrichten where id = $1`, n.id);
  assert.ok(!roh.t.includes('Schatz'));                                                                   // in der Tabelle nicht lesbar

  await zeitVergeht(n.id);
  const auf = await ruf('bd_oeffnen', { p_code: n.code });
  assert.equal(auf.text, geheim); assert.ok(auf.geoeffnet_am);
  assert.equal((await ruf('bd_oeffnen', { p_code: n.code })).geoeffnet_am, auf.geoeffnet_am);
  assert.ok((await ruf('bd_liste', { p_geheime: [n.geheim] })).von_dir[0].geoeffnet_am);
  assert.equal((await ruf('bd_liste', { p_codes: [n.code] })).fuer_dich[0].anfang, geheim);
  // Gelesen: Zurückziehen nimmt sie nur noch aus der eigenen Liste
  await ruf('bd_zurueckziehen', { p_id: n.id, p_geheim: n.geheim });
  assert.deepEqual((await ruf('bd_liste', { p_geheime: [n.geheim] })).von_dir, []);
  assert.equal((await ruf('bd_oeffnen', { p_code: n.code })).text, geheim);
});

test('Tabellen und innere Funktionen sind von außen nicht erreichbar', async () => {
  for (const rolle of ['anon', 'authenticated']) for (const sql of [
    'select * from bisdann.nachrichten', 'select * from bisdann.geheim', 'select * from bisdann.adressen', 'select * from bisdann.post', 'select * from bisdann.faellig', `select bisdann.auf('')`,
    `select bisdann.abbestellen('${crypto.randomUUID()}')`, 'select public.bd_push_abholen()', `select public.bd_push_schluessel('text')`, `select public.bd_push_weg('x')`,
    'select public.bd_post_abholen()', `select public.bd_post_fertig(1, 'da')`, 'select public.bd_post_pruefen()', `select public.bd_post_geprueft(1, 'abbestellt')`]) {
    await assert.rejects(db.transaction(async tx => { await tx.exec(`set local role ${rolle}`); await tx.query(sql); }), /permission denied/, `${rolle}: ${sql}`);
  }
  assert.equal(await zahl(`select count(*) from pg_class c join pg_namespace n on n.oid = c.relnamespace where nspname = 'bisdann' and relkind = 'r' and not relrowsecurity`), 0);
});

test('Prüfungen beim Schreiben und doppeltes Absenden', async () => {
  await assert.rejects(schreib({ text: '   ' }), /Schreib erst/);
  await assert.rejects(schreib({ text: 'x'.repeat(5001) }), /zu lang/);
  await assert.rejects(schreib({ wann: in_(-1000) }), /Zukunft/);
  await assert.rejects(schreib({ wann: in_(51 * 365.25 * TAG) }), /50 Jahre/);
  await assert.rejects(schreib({ geheim: 'kurz' }), /Seite neu/);
  await assert.rejects(schreib({ art: 'taube' }), /Seite neu/);
  const id = crypto.randomUUID(), geheim = geheimnis(), a = await schreib({ id, geheim }), b = await schreib({ id, geheim });
  assert.equal(a.code, b.code); assert.equal(await zahl('select count(*) from bisdann.nachrichten where id = $1', id), 1);
  await assert.rejects(schreib({ id }), /noch einmal/);                                                   // fremde Nummer
  // Im Namen darf nichts stehen, woraus ein Mailprogramm einen Link macht
  for (const name of ['', '   ', '12345678', '+++', 'max@example.de', 'http://x.de', 'Ruf 0190 123456', 'x'.repeat(41)]) await assert.rejects(schreib({ name }), /Namen|von wem/, name);
  for (const [ein, aus] of [['  Max \n Mustermann ', 'Max Mustermann'], ['gewinn.example', 'gewinn. example'], ['Dr.Öztürk', 'Dr. Öztürk'], ['Oma & Opa', 'Oma & Opa'], ['Мария', 'Мария'], ['a\u202Eb', 'ab'], ['Klasse 6b', 'Klasse 6b']])
    assert.equal((await ruf('bd_ansehen', { p_code: (await schreib({ name: ein })).code })).von, aus);
});

test('Code: gilt einmal, 15 Minuten und für fünf Versuche', async () => {
  for (const m of ['', 'max', 'max@', '@x.de', 'max@x', 'max mustermann@x.de', 'max@x.de, b@x.de', 'max@x..de', `${'x'.repeat(65)}@x.de`]) await assert.rejects(ruf('bd_code', { p_email: m }), /stimmt so nicht/, m);
  assert.deepEqual(await ruf('bd_code', { p_email: ' Max@Example.DE ' }), { email: 'max@example.de' });
  assert.match((await ruf('bd_bestaetigen', { p_email: 'max@example.de', p_code: '' })).fehler, /stimmt nicht/);
  const code = await codeVon('max@example.de'), falsch = code === '000000' ? '111111' : '000000';
  assert.match(code, /^\d{6}$/);
  for (let i = 0; i < 3; i++) assert.match((await ruf('bd_bestaetigen', { p_email: 'max@example.de', p_code: falsch })).fehler, /stimmt nicht/);
  const r = await ruf('bd_bestaetigen', { p_email: 'MAX@example.de', p_code: ` ${code.slice(0, 3)} ${code.slice(3)} ` });
  assert.ok(r.token); assert.equal(r.email, 'max@example.de');
  assert.match((await ruf('bd_bestaetigen', { p_email: 'max@example.de', p_code: code })).fehler, /gilt nicht mehr/);
  assert.equal((await ruf('bd_liste', { p_token: r.token })).ich.email, 'max@example.de');
  await assert.rejects(ruf('bd_liste', { p_token: 'erfunden' }), /ABGEMELDET/);

  await ruf('bd_code', { p_email: 'max@example.de' });
  for (let i = 0; i < 5; i++) await ruf('bd_bestaetigen', { p_email: 'max@example.de', p_code: 'x' });
  assert.match((await ruf('bd_bestaetigen', { p_email: 'max@example.de', p_code: await codeVon('max@example.de') })).fehler, /gilt nicht mehr/);
  await ruf('bd_code', { p_email: 'max@example.de' }); await db.exec(`update bisdann.codes set ablauf = now() - interval '1 second'`);
  assert.match((await ruf('bd_bestaetigen', { p_email: 'max@example.de', p_code: await codeVon('max@example.de') })).fehler, /gilt nicht mehr/);
  assert.match((await ruf('bd_bestaetigen', { p_email: 'niemand@example.de', p_code: '123456' })).fehler, /gilt nicht mehr/);
  await ruf('bd_code', { p_email: 'max@example.de' }); await ruf('bd_code', { p_email: 'max@example.de' });
  assert.match((await ruf('bd_code', { p_email: 'max@example.de' })).fehler, /sehr viele Codes/);          // fünf in der Stunde
  await ruf('bd_abmelden', { p_token: r.token }); await assert.rejects(ruf('bd_liste', { p_token: r.token }), /ABGEMELDET/);
});

test('Per E-Mail: erst nach Bestätigung, mit Ankündigung sofort und E-Mail zum Zeitpunkt', async () => {
  await assert.rejects(schreib({ art: 'mail', an: 'lena@example.de' }), /ABGEMELDET/);
  const omar = await adresse('omar@example.de'); await post();
  await assert.rejects(schreib({ art: 'mail', an: 'lena', token: omar }), /stimmt so nicht/);
  const n = await schreib({ art: 'mail', an: ' Lena@Example.de ', token: omar, name: 'Omar', text: 'Alles Gute, Lena', wann: '2030-03-24T07:00:00Z' });
  assert.ok((await ruf('bd_ansehen', { p_code: n.code })).per_mail);
  const [neu, ...rest] = await post();
  assert.equal(rest.length, 0); assert.equal(neu.art, 'neu'); assert.equal(neu.an, 'lena@example.de'); assert.equal(neu.von, 'Omar'); assert.equal(neu.von_email, 'omar@example.de'); assert.equal(neu.link, n.code);
  assert.equal(+new Date(neu.oeffnet_am), Date.UTC(2030, 2, 24, 7)); assert.equal(neu.zone, 'Europe/Berlin'); assert.equal(neu.selbst, false); assert.ok(neu.stopp);
  assert.ok(!JSON.stringify(neu).includes('Alles Gute'));                                                 // der Text steht in keiner E-Mail
  assert.deepEqual(await post(), []);                                                                    // bis zum Zeitpunkt passiert nichts

  await zeitVergeht(n.id);
  const [offen] = await post(); assert.equal(offen.art, 'offen'); assert.equal(offen.an, 'lena@example.de');
  assert.deepEqual(await post(), []);
  assert.equal((await ruf('bd_oeffnen', { p_code: n.code })).text, 'Alles Gute, Lena');
  const l = await ruf('bd_liste', { p_token: omar }); assert.equal(l.von_dir[0].an, 'lena@example.de'); assert.ok(l.von_dir[0].geoeffnet_am);

  // Lena bestätigt später ihre Adresse und findet alles, was an sie ging
  const lena = await adresse('lena@example.de'), d = (await ruf('bd_liste', { p_token: lena })).fuer_dich;
  assert.equal(d.length, 1); assert.equal(d[0].von, 'Omar'); assert.equal(d[0].direkt, true);
  await post();
});

test('Wer schon gelesen hat, bekommt keine E-Mail mehr', async () => {
  const omar = await adresse('omar@example.de'); await post();
  const n = await schreib({ art: 'mail', an: 'schnell@example.de', token: omar }); await post(); await zeitVergeht(n.id);
  await ruf('bd_oeffnen', { p_code: n.code }); assert.deepEqual(await post(), []);
  // Der eigene Link öffnet nichts und meldet nichts als gelesen
  const m = await schreib({ art: 'mail', an: 'schnell@example.de', token: omar }); await post(); await zeitVergeht(m.id);
  await ruf('bd_oeffnen', { p_code: m.code, p_token: omar }); assert.equal((await post()).length, 1);
  assert.equal((await ruf('bd_liste', { p_token: omar })).von_dir.find(x => x.id === m.id).geoeffnet_am, null);
});

test('An mich selbst: keine Ankündigung, und auch der eigene Text bleibt bis dahin zu', async () => {
  const eva = await adresse('eva@example.de'); await post();
  const n = await schreib({ art: 'selbst', name: '', token: eva, text: 'Hast du es geschafft?' });
  assert.deepEqual(await post(), []);
  const l = await ruf('bd_liste', { p_token: eva, p_geheime: [n.geheim], p_codes: [n.code] });
  assert.equal(l.von_dir.length, 0); assert.equal(l.fuer_dich.length, 1); assert.equal(l.fuer_dich[0].selbst, true); assert.ok(!JSON.stringify(l).includes('geschafft'));
  assert.deepEqual(await ruf('bd_eigene', { p_id: n.id, p_token: eva, p_geheim: n.geheim }), { zu: true });
  assert.equal((await ruf('bd_oeffnen', { p_code: n.code, p_token: eva })).zu, true);
  await zeitVergeht(n.id); const [p] = await post(); assert.equal(p.selbst, true); assert.equal(p.an, 'eva@example.de');
  assert.ok((await ruf('bd_oeffnen', { p_code: n.code, p_token: eva })).geoeffnet_am);
  await ruf('bd_weglegen', { p_token: eva, p_code: n.code }); assert.equal((await ruf('bd_ansehen', { p_code: n.code })).stand, 'weg');
  // Die eigene Adresse beim Empfänger eingetragen ist dasselbe
  const m = await schreib({ art: 'mail', an: 'eva@example.de', token: eva }); assert.deepEqual(await post(), []); assert.equal((await ruf('bd_ansehen', { p_code: m.code })).selbst, true);
});

test('Link bekommen: per E-Mail erinnern lassen', async () => {
  const n = await schreib({ name: 'Kim' }), jo = await adresse('jo@example.de'); await post();
  assert.equal((await ruf('bd_ansehen', { p_code: n.code, p_token: jo })).bescheid, false);
  assert.deepEqual(await ruf('bd_erinnern', { p_token: jo, p_code: n.code }), { email: 'jo@example.de' }); await ruf('bd_erinnern', { p_token: jo, p_code: n.code });
  assert.equal((await ruf('bd_ansehen', { p_code: n.code, p_token: jo })).bescheid, true);
  assert.equal((await ruf('bd_liste', { p_token: jo })).fuer_dich[0].von, 'Kim');                         // auf allen Geräten
  assert.deepEqual(await post(), []);
  await zeitVergeht(n.id); await ruf('bd_oeffnen', { p_code: n.code });                                  // jemand anderes hat denselben Link und war schneller
  const l = await post(); assert.equal(l.length, 1); assert.equal(l[0].an, 'jo@example.de'); assert.equal(l[0].von_email, null);
  await ruf('bd_weglegen', { p_token: jo, p_code: n.code }); assert.deepEqual((await ruf('bd_liste', { p_token: jo })).fuer_dich, []);
  assert.equal((await ruf('bd_oeffnen', { p_code: n.code })).text, 'Hallo');                              // für andere bleibt sie
});

test('Erst per Link, später mit Adresse: Nachrichten dieses Geräts ziehen um', async () => {
  const a = await schreib(), b = await schreib(), t = await adresse('umzug@example.de', [a.geheim]);
  const l = await ruf('bd_liste', { p_token: t }); assert.deepEqual(l.von_dir.map(x => x.id), [a.id]);
  assert.equal((await ruf('bd_liste', { p_token: t, p_geheime: [b.geheim] })).von_dir.length, 2);
  await ruf('bd_zurueckziehen', { p_id: a.id, p_token: t }); assert.equal((await ruf('bd_ansehen', { p_code: a.code })).stand, 'weg');
  await assert.rejects(ruf('bd_eigene', { p_id: a.id, p_token: 'abgelaufen' }), /ABGEMELDET/); await post();
});

test('Zurückziehen und weglegen bei E-Mails', async () => {
  const omar = await adresse('omar@example.de'), lena = await adresse('lena@example.de'); await post();
  const a = await schreib({ art: 'mail', an: 'lena@example.de', token: omar });
  await ruf('bd_zurueckziehen', { p_id: a.id, p_token: omar }); assert.deepEqual(await post(), []);        // auch die Ankündigung ist weg
  const b = await schreib({ art: 'mail', an: 'lena@example.de', token: omar }); await post();
  await ruf('bd_weglegen', { p_token: lena, p_code: b.code });
  assert.ok(!(await ruf('bd_liste', { p_token: lena, p_codes: [b.code] })).fuer_dich.some(x => x.code === b.code));
  assert.ok((await ruf('bd_liste', { p_token: omar })).von_dir.some(x => x.id === b.id));                  // Omar erfährt nichts davon
  await zeitVergeht(b.id); assert.deepEqual(await post(), []);
});

test('Blockieren: Wer blockiert ist, merkt nichts', async () => {
  const boris = await adresse('boris@example.de'), mia = await adresse('mia@example.de'); await post();
  const a = await schreib({ art: 'mail', an: 'mia@example.de', token: boris, name: 'Boris' }), b = await schreib({ art: 'mail', an: 'mia@example.de', token: boris, name: 'Boris' }); await post();
  await ruf('bd_blockieren', { p_token: mia, p_code: a.code });
  let l = await ruf('bd_liste', { p_token: mia }); assert.ok(!l.fuer_dich.some(x => x.von === 'Boris')); assert.equal(l.blockiert[0].email, 'boris@example.de');
  await zeitVergeht(b.id); assert.deepEqual(await post(), []);
  const c = await schreib({ art: 'mail', an: 'mia@example.de', token: boris, name: 'Boris' }); assert.ok(c.code); assert.equal(c.angekuendigt, true); assert.deepEqual(await post(), []);
  assert.equal((await ruf('bd_liste', { p_token: boris })).von_dir.length, 3);
  await ruf('bd_freigeben', { p_token: mia, p_id: l.blockiert[0].id }); assert.deepEqual((await ruf('bd_liste', { p_token: mia })).blockiert, []);
  await assert.rejects(ruf('bd_blockieren', { p_token: boris, p_code: a.code }), /gibt es nicht mehr/);
});

test('Melden und Leitung', async () => {
  const chef = await adresse('chef@example.de'), boris = await adresse('boris@example.de'); await post();
  const a = await schreib({ art: 'mail', an: 'opfer@example.de', token: boris, name: 'Boris', text: 'gemein' }), b = await schreib({ text: 'auch gemein', name: 'Niemand' }), c = await schreib({ art: 'mail', an: 'opfer@example.de', token: boris, name: 'Boris', text: 'noch zu' }); await post();
  await assert.rejects(ruf('bd_melden', { p_code: a.code }), /sobald du sie gelesen hast/);
  await zeitVergeht(a.id); await zeitVergeht(b.id); await ruf('bd_oeffnen', { p_code: a.code }); await ruf('bd_oeffnen', { p_code: b.code });
  await db.exec(`update bisdann.adressen set leitung = true where email = 'chef@example.de'`);
  await ruf('bd_melden', { p_code: a.code }); await ruf('bd_melden', { p_code: a.code }); await ruf('bd_melden', { p_code: b.code });
  const m = await post(); assert.deepEqual(m.map(x => [x.art, x.an]), [['meldung', 'chef@example.de']]);
  await assert.rejects(ruf('bd_meldungen', { p_token: boris }), /Leitung/); await assert.rejects(ruf('bd_meldung_erledigen', { p_token: boris, p_id: crypto.randomUUID() }), /Leitung/);
  const l = await ruf('bd_meldungen', { p_token: chef }); assert.deepEqual(l.map(x => [x.text, x.email]), [['gemein', 'boris@example.de'], ['auch gemein', null]]);
  assert.equal((await ruf('bd_liste', { p_token: chef })).ich.meldungen, 2);
  await ruf('bd_meldung_erledigen', { p_token: chef, p_id: l[1].id, p_was: 'loeschen' }); assert.equal((await ruf('bd_ansehen', { p_code: b.code })).stand, 'weg');
  await ruf('bd_meldung_erledigen', { p_token: chef, p_id: l[0].id, p_was: 'sperren' });
  await assert.rejects(ruf('bd_liste', { p_token: boris }), /ABGEMELDET/); assert.match((await ruf('bd_code', { p_email: 'boris@example.de' })).fehler, /gesperrt/);
  assert.equal((await ruf('bd_ansehen', { p_code: c.code })).stand, 'weg'); assert.deepEqual(await ruf('bd_meldungen', { p_token: chef }), []);
});

test('Keine E-Mails mehr: Adresse verschwindet, Absender erfährt nur, dass nichts ankam', async () => {
  const omar = await adresse('omar@example.de'); await post();
  const n = await schreib({ art: 'mail', an: 'ruhe@example.de', token: omar }), [neu] = await post();
  assert.deepEqual(await ruf('bd_stopp_lesen', { p_stopp: neu.stopp, p_code: n.code }), { aus: false, email: 'r***@example.de', von: 'Max Mustermann' });
  await assert.rejects(ruf('bd_stopp_lesen', { p_stopp: 'erfunden' }), /gilt nicht mehr/); await assert.rejects(ruf('bd_stopp', { p_stopp: 'erfunden', p_was: 'alles' }), /gilt nicht mehr/);
  await ruf('bd_stopp', { p_stopp: neu.stopp, p_was: 'alles' }); await ruf('bd_stopp', { p_stopp: neu.stopp, p_was: 'alles' });
  assert.equal(await zahl(`select count(*) from bisdann.adressen where email = 'ruhe@example.de'`), 0);
  const [z] = await post(); assert.equal(z.art, 'zurueck'); assert.equal(z.an, 'omar@example.de');
  const v = (await ruf('bd_liste', { p_token: omar })).von_dir.find(x => x.id === n.id); assert.equal(v.unzustellbar, true); assert.equal(v.an, null);
  assert.equal((await ruf('bd_ansehen', { p_code: n.code })).stand, 'da');                                // per Link geht es weiter
  await assert.rejects(schreib({ art: 'mail', an: 'ruhe@example.de', token: omar }), /Nimm stattdessen den Link/); assert.match((await ruf('bd_code', { p_email: 'ruhe@example.de' })).fehler, /abbestellt/);
  assert.deepEqual(await ruf('bd_stopp_lesen', { p_stopp: neu.stopp }), { aus: true });
  await ruf('bd_stopp', { p_stopp: neu.stopp, p_was: 'wieder' }); await schreib({ art: 'mail', an: 'ruhe@example.de', token: omar }); const [nochmal] = await post(); assert.equal(nochmal.an, 'ruhe@example.de');
  // Nur diese eine Person
  const m = await schreib({ art: 'mail', an: 'ruhe@example.de', token: omar }); await post();
  await ruf('bd_stopp', { p_stopp: nochmal.stopp, p_was: 'person', p_code: m.code }); await zeitVergeht(m.id); assert.deepEqual(await post(), []);
  await schreib({ art: 'mail', an: 'ruhe@example.de', token: omar }); assert.deepEqual(await post(), []);
});

test('Abbestellt, aber noch angemeldet: keine E-Mails, auch keine selbst bestellten', async () => {
  const t = await sitzung('still@example.de'), n = await schreib({ name: 'Kim' }), stopp = (await eins(`select stopp from bisdann.adressen where email = 'still@example.de'`)).stopp;
  await ruf('bd_erinnern', { p_token: t, p_code: n.code }); await ruf('bd_stopp', { p_stopp: stopp, p_was: 'alles' }); await zeitVergeht(n.id); assert.deepEqual(await post(), []);
  await assert.rejects(schreib({ art: 'selbst', token: t }), /abbestellt/); await assert.rejects(ruf('bd_erinnern', { p_token: t, p_code: (await schreib()).code }), /abbestellt/);
  await ruf('bd_stopp', { p_stopp: stopp, p_was: 'wieder' }); assert.ok((await schreib({ art: 'selbst', token: t })).code);
});

test('Postdienst: Fehler werden wiederholt, falsche Adressen dem Absender gemeldet', async () => {
  const omar = await adresse('omar@example.de'); await post();
  const n = await schreib({ art: 'mail', an: 'spaeter@example.de', token: omar });
  assert.equal((await post(() => ['nochmal', null, '500'])).length, 1); assert.deepEqual(await post(), []);
  await db.exec(`update bisdann.post set faellig_am = now() where gesendet_am is null and art = 'neu'`); assert.equal((await post()).length, 1); assert.deepEqual(await post(), []);
  // Zwei Dienste gleichzeitig holen nichts doppelt, und Hängengebliebenes kommt nach drei Minuten wieder
  await schreib({ art: 'mail', an: 'spaeter@example.de', token: omar }); const [erst] = await dienst('bd_post_abholen'); assert.deepEqual(await dienst('bd_post_abholen'), []);
  await db.exec(`update bisdann.post set in_arbeit_bis = now() - interval '1 second' where in_arbeit_bis is not null`); assert.equal((await post())[0].id, erst.id);
  // Direkt abgelehnt
  const a = await schreib({ art: 'mail', an: 'tippfehler@example.de', token: omar }); await post(() => ['abgelehnt', null, 'Adresse ungültig']);
  const [z] = await post(); assert.equal(z.art, 'zurueck'); assert.equal(z.ziel, 'tippfehler@example.de'); assert.equal(z.an, 'omar@example.de');
  assert.equal((await ruf('bd_liste', { p_token: omar })).von_dir.find(x => x.id === a.id).unzustellbar, true); await zeitVergeht(a.id); assert.deepEqual(await post(), []);
  // Erst später stellt sich heraus, dass es das Postfach nicht gibt
  const b = await schreib({ art: 'mail', an: 'weg@example.de', token: omar }); await post(() => ['da', '<nummer-1>']);
  assert.deepEqual((await dienst('bd_post_pruefen')).filter(x => x.kennung === '<nummer-1>'), []);
  await db.exec(`update bisdann.post set pruefen_ab = now() where kennung = '<nummer-1>'`);
  const [p] = await dienst('bd_post_pruefen'); assert.equal(p.kennung, '<nummer-1>'); assert.deepEqual(await dienst('bd_post_pruefen'), []);
  await dienst('bd_post_geprueft', { p_id: p.id, p_ereignis: 'unzustellbar' }); assert.equal((await post())[0].art, 'zurueck');
  assert.equal((await ruf('bd_liste', { p_token: omar })).von_dir.find(x => x.id === b.id).unzustellbar, true);
  await db.exec(`update bisdann.post set pruefen_ab = now() where kennung is not null and pruefen_ab is not null`);
  for (const x of await dienst('bd_post_pruefen')) await dienst('bd_post_geprueft', { p_id: x.id, p_ereignis: 'angekommen' });
  assert.equal(await zahl('select count(*) from bisdann.post where pruefen_ab is not null'), 0); assert.ok(n.code);
});

test('Benachrichtigungen: einmal, gebündelt, nur an erlaubte Dienste', async () => {
  const holen = () => dienst('bd_push_abholen'), omar = await adresse('omar2@example.de'), nora = await adresse('nora@example.de'), endpunkt = 'https://fcm.googleapis.com/fcm/send/abc';
  const geraet = { p_p256dh: 'B'.repeat(87), p_auth: 'a'.repeat(22) }, an = { art: 'mail', an: 'nora@example.de', token: omar, name: 'Omar' };
  const a = await schreib({ ...an, text: 'eins', wann: in_(STUNDE) }); assert.deepEqual(await holen(), []);
  await assert.rejects(ruf('bd_push_an', { p_token: nora, p_endpunkt: 'https://intern.example/x', ...geraet }), /nicht unterstützt/);
  await ruf('bd_push_an', { p_token: nora, p_endpunkt: endpunkt, ...geraet }); await schreib({ ...an, text: 'zwei', wann: in_(TAG) });
  const neu = await holen(); assert.equal(neu.length, 1); assert.deepEqual({ ...neu[0].inhalt, zeit: 0 }, { art: 'neu', id: a.id, code: a.code, von: 'Omar', anzahl: 2, zeit: 0 }); assert.ok(!JSON.stringify(neu).includes('zwei'));
  assert.deepEqual(await holen(), []);
  await zeitVergeht(a.id); const offen = await holen(); assert.equal(offen.length, 1); assert.equal(offen[0].inhalt.art, 'offen'); assert.equal(offen[0].inhalt.code, a.code); assert.deepEqual(await holen(), []);
  await ruf('bd_abmelden', { p_token: nora, p_endpunkt: endpunkt }); assert.equal(await zahl('select count(*) from bisdann.geraete'), 0); await post();
});

test('Grenzen gegen Missbrauch', async () => {
  const viel = await adresse('viel@example.de'); await post();
  // Zehn Nachrichten an dieselbe Person: drei Ankündigungen, aber jede wird zugestellt
  const zehn = []; for (let i = 0; i < 10; i++) zehn.push(await schreib({ art: 'mail', an: 'kind@example.de', token: viel }));
  assert.deepEqual(zehn.map(x => x.angekuendigt), [true, true, true, ...Array(7).fill(false)]); assert.equal((await post()).length, 3);
  for (const n of zehn) await zeitVergeht(n.id); assert.equal((await post()).length, 10);
  for (let i = 0; i < 20; i++) await schreib({ art: 'mail', an: `p${i}@example.de`, token: viel });
  await assert.rejects(schreib({ art: 'mail', an: 'noch@example.de', token: viel }), /schon 30 Nachrichten/); await post();
  for (let i = 0; i < 300; i++) await schreib({}, { ip: '198.51.100.1' });
  await assert.rejects(schreib({}, { ip: '198.51.100.1' }), /sehr viele Nachrichten/); await schreib({}, { ip: '198.51.100.2' });
  await db.exec(`insert into bisdann.versuche (was) select 'post' from generate_series(1, 200)`);
  assert.match((await ruf('bd_code', { p_email: 'frisch@example.de' })).fehler, /Per Link geht es sofort/);
  assert.equal((await schreib({ art: 'mail', an: 'noch@example.de', token: await sitzung('voll@example.de') })).angekuendigt, false);
  await db.exec(`delete from bisdann.versuche where was = 'post'`);
});

test('Alles löschen und Aufräumen', async () => {
  const uwe = await adresse('uwe@example.de'), n = await schreib({ art: 'mail', an: 'uwes-freund@example.de', token: uwe }), l = await schreib({ token: uwe });
  await ruf('bd_alles_loeschen', { p_token: uwe });
  for (const c of [n.code, l.code]) assert.equal((await ruf('bd_ansehen', { p_code: c })).stand, 'weg');
  assert.equal(await zahl(`select count(*) from bisdann.adressen where email = 'uwe@example.de'`), 0);
  const alt = await schreib(), bleibt = await schreib();
  await db.query(`update bisdann.nachrichten set oeffnet_am = now() - interval '13 months' where id = any($1::uuid[])`, [[alt.id, bleibt.id]]); await ruf('bd_oeffnen', { p_code: bleibt.code });
  await db.exec(`update bisdann.adressen set erstellt_am = now() - interval '2 days'; select bisdann.aufraeumen()`);
  assert.equal((await ruf('bd_ansehen', { p_code: alt.code })).stand, 'weg'); assert.equal((await ruf('bd_ansehen', { p_code: bleibt.code })).stand, 'da');   // gelesene bleiben
  assert.equal(await zahl(`select count(*) from bisdann.adressen where email = 'uwes-freund@example.de'`), 0);
  assert.ok(await zahl(`select count(*) from bisdann.adressen where email = 'omar@example.de'`));
});

test('Der Postdienst wird geweckt, sobald etwas eilt', async () => {
  await db.exec('delete from net.anrufe'); await schreib(); assert.equal(await zahl('select count(*) from net.anrufe'), 0);
  await ruf('bd_code', { p_email: 'weck@example.de' }); const a = await eins('select url, kopf from net.anrufe');
  assert.equal(a.url, 'https://ikjcmqlafpynogzirndz.supabase.co/functions/v1/bisdann-post'); assert.equal(a.kopf['x-cron'].length, 64);
  // Fällt der Weckruf aus, klappt der Aufruf trotzdem, der Zeitplan holt es nach
  await db.exec('alter table net.anrufe rename to kaputt'); assert.deepEqual(await ruf('bd_code', { p_email: 'weck@example.de' }), { email: 'weck@example.de' }); await db.exec('alter table net.kaputt rename to anrufe');
});
