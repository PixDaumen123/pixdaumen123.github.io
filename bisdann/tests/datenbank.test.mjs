import test from 'node:test';
import assert from 'node:assert/strict';
import { datenbank } from './db.mjs';

const { db, ruf } = await datenbank();
const id = () => crypto.randomUUID();
const in_ = ms => new Date(Date.now() + ms).toISOString();
const STUNDE = 36e5;
const konto = async (name, benutzer) => (await ruf('bd_registrieren', { p_name: name, p_benutzer: benutzer, p_passwort: 'geheim-' + benutzer }));
const zeitVergeht = i => db.query(`update bisdann.nachrichten set oeffnet_am = now() - interval '1 second' where id = $1`, [i]);
const schicke = async (t, an, text, wann = in_(STUNDE), i = id()) => ruf('bd_schicken', { p_token: t, p_id: i, p_an: an, p_text: text, p_oeffnet_am: wann });

const lena = await konto('Lena Berger', 'lena'), omar = await konto('Omar', '@Omar'), frida = await konto('Frida', 'frida');
const L = lena.token, O = omar.token, F = frida.token;

test('Konto: Regeln, Anmelden, vergebene Namen', async () => {
  assert.match(lena.ersatzcode, /^[A-Z2-9]{12}$/);
  await assert.rejects(konto('X', 'lena'), /gibt es schon/);
  await assert.rejects(konto('X', 'zu kurz!'), /3 bis 24 Zeichen/);
  await assert.rejects(konto('   ', 'leer'), /Namen/);
  await assert.rejects(ruf('bd_registrieren', { p_name: 'K', p_benutzer: 'kurz', p_passwort: '1234567' }), /8 Zeichen/);
  assert.ok((await ruf('bd_anmelden', { p_benutzer: ' LENA ', p_passwort: 'geheim-lena' })).token);
  assert.match((await ruf('bd_anmelden', { p_benutzer: 'lena', p_passwort: 'falsch' })).fehler, /stimmt nicht/);
  assert.match((await ruf('bd_anmelden', { p_benutzer: 'niemand', p_passwort: 'falsch' })).fehler, /stimmt nicht/);
  await assert.rejects(ruf('bd_start', { p_token: 'erfunden' }), /ABGEMELDET/);
  await assert.rejects(ruf('bd_start', { p_token: null }), /ABGEMELDET/);
});

test('Zeitschloss: vor dem Zeitpunkt gibt es Absender und Datum, aber keinen Text', async () => {
  const i = id(), wann = in_(5 * STUNDE), geheim = 'Der Schatz liegt unter der Eiche';
  await schicke(L, 'omar', geheim, wann, i);
  const start = await ruf('bd_start', { p_token: O }), m = start.fuer_dich.find(x => x.id === i);
  assert.equal(m.von, 'Lena Berger');
  assert.equal(new Date(m.oeffnet_am).getTime(), new Date(wann).getTime());
  assert.equal(m.anfang, null);
  assert.ok(!JSON.stringify(start).includes('Schatz'));
  const zu = await ruf('bd_oeffnen', { p_token: O, p_id: i });
  assert.equal(zu.zu, true); assert.equal(zu.text, undefined);
  assert.ok(!JSON.stringify(zu).includes('Schatz'));
  // Fremde kommen gar nicht heran, die Absenderin sieht ihren eigenen Text
  await assert.rejects(ruf('bd_oeffnen', { p_token: F, p_id: i }), /gibt es nicht mehr/);
  assert.equal((await ruf('bd_oeffnen', { p_token: L, p_id: i })).text, geheim);
  assert.equal((await ruf('bd_start', { p_token: L })).von_dir.find(x => x.id === i).geoeffnet_am, null);
  // In der Tabelle steht der Text nicht lesbar
  const roh = await db.query(`select encode(inhalt, 'escape') t from bisdann.nachrichten where id = $1`, [i]);
  assert.ok(!roh.rows[0].t.includes('Schatz'));

  await zeitVergeht(i);
  const auf = await ruf('bd_oeffnen', { p_token: O, p_id: i });
  assert.equal(auf.text, geheim); assert.ok(auf.geoeffnet_am);
  assert.equal((await ruf('bd_oeffnen', { p_token: O, p_id: i })).geoeffnet_am, auf.geoeffnet_am);
  assert.ok((await ruf('bd_start', { p_token: L })).von_dir.find(x => x.id === i).geoeffnet_am);
  assert.equal((await ruf('bd_start', { p_token: O })).fuer_dich.find(x => x.id === i).anfang, geheim);
});

test('Tabellen und innere Funktionen sind von außen nicht erreichbar', async () => {
  for (const rolle of ['anon', 'authenticated']) for (const sql of [
    'select * from bisdann.nachrichten', 'select * from bisdann.geheim', 'select * from bisdann.faellig', `select bisdann.auf('')`,
    `select bisdann.neue_sitzung('${id()}')`, 'select public.bd_push_abholen()', `select public.bd_push_schluessel('text')`, `select public.bd_push_weg('x')`]) {
    await assert.rejects(db.transaction(async tx => { await tx.exec(`set local role ${rolle}`); await tx.query(sql); }), /permission denied/, `${rolle}: ${sql}`);
  }
  const offen = await db.query(`select relname from pg_class c join pg_namespace n on n.oid = c.relnamespace where nspname = 'bisdann' and relkind = 'r' and not relrowsecurity`);
  assert.equal(offen.rows.length, 0);
});

test('Schicken: Prüfungen und doppeltes Absenden', async () => {
  await assert.rejects(schicke(L, 'omar', '   '), /Schreib erst/);
  await assert.rejects(schicke(L, 'omar', 'x'.repeat(5001)), /zu lang/);
  await assert.rejects(schicke(L, 'omar', 'x', in_(-1000)), /Zukunft/);
  await assert.rejects(schicke(L, 'omar', 'x', in_(51 * 365.25 * 24 * STUNDE)), /50 Jahre/);
  await assert.rejects(schicke(L, 'gibtsnicht', 'x'), /gibt es nicht/);
  const i = id(); await schicke(L, 'omar', 'einmal', undefined, i); await schicke(L, 'omar', 'einmal', undefined, i);
  assert.equal((await ruf('bd_start', { p_token: O })).fuer_dich.filter(x => x.id === i).length, 1);
  await assert.rejects(schicke(F, 'omar', 'fremde Nummer', undefined, i), /noch einmal/);
  assert.deepEqual(await ruf('bd_person', { p_token: L, p_benutzer: '@Omar' }), { name: 'Omar', benutzer: 'omar' });
  assert.deepEqual(await ruf('bd_person', { p_token: L, p_benutzer: 'oma' }), {});
});

test('Link: nur Name und Zeitpunkt sichtbar, der Erste bekommt die Nachricht', async () => {
  const { id: i, link } = await schicke(L, null, 'Überraschung');
  assert.match(link, /^[a-z2-9]{16}$/);
  const gast = await ruf('bd_link', { p_code: link });
  assert.equal(gast.stand, 'frei'); assert.equal(gast.von, 'Lena Berger'); assert.equal(gast.id, null);
  assert.ok(!JSON.stringify(gast).includes('Überraschung'));
  assert.equal((await ruf('bd_link', { p_code: link, p_token: L })).stand, 'eigen');
  assert.equal((await ruf('bd_annehmen', { p_token: F, p_code: link.toUpperCase() })).id, i);
  assert.equal((await ruf('bd_annehmen', { p_token: F, p_code: link })).id, i);
  assert.equal((await ruf('bd_link', { p_code: link, p_token: F })).stand, 'deine');
  const fremd = await ruf('bd_link', { p_code: link, p_token: O });
  assert.equal(fremd.stand, 'vergeben'); assert.equal(fremd.von, undefined);
  await assert.rejects(ruf('bd_annehmen', { p_token: O, p_code: link }), /schon jemand angenommen/);
  assert.equal((await ruf('bd_oeffnen', { p_token: F, p_id: i })).zu, true);
  assert.equal((await ruf('bd_start', { p_token: L })).von_dir.find(x => x.id === i).an, 'Frida');
  assert.equal((await ruf('bd_link', { p_code: 'gibtesnicht' })).stand, 'weg');
});

test('An mich selbst: auch der eigene Text bleibt bis dahin zu', async () => {
  const i = id(); await schicke(F, 'frida', 'Hast du es geschafft?', undefined, i);
  const s = await ruf('bd_start', { p_token: F });
  assert.equal(s.von_dir.some(x => x.id === i), false);
  assert.equal(s.fuer_dich.find(x => x.id === i).selbst, true);
  assert.ok(!JSON.stringify(s).includes('geschafft'));
  assert.equal((await ruf('bd_oeffnen', { p_token: F, p_id: i })).zu, true);
});

test('Zurückziehen, ablehnen, aufheben', async () => {
  const a = id(); await schicke(L, 'omar', 'zurück', undefined, a);
  await ruf('bd_entfernen', { p_token: F, p_id: a });                                 // fremd: ändert nichts
  assert.ok((await ruf('bd_start', { p_token: O })).fuer_dich.some(x => x.id === a));
  await ruf('bd_entfernen', { p_token: L, p_id: a });
  assert.ok(!(await ruf('bd_start', { p_token: O })).fuer_dich.some(x => x.id === a));

  const b = id(); await schicke(L, 'omar', 'abgelehnt', undefined, b);
  await ruf('bd_entfernen', { p_token: O, p_id: b });
  assert.ok(!(await ruf('bd_start', { p_token: O })).fuer_dich.some(x => x.id === b));
  assert.ok((await ruf('bd_start', { p_token: L })).von_dir.some(x => x.id === b));    // Lena erfährt nichts davon
  await assert.rejects(ruf('bd_oeffnen', { p_token: O, p_id: b }), /gibt es nicht mehr/);

  const c = id(); await schicke(L, 'omar', 'bleibt', undefined, c); await zeitVergeht(c); await ruf('bd_oeffnen', { p_token: O, p_id: c });
  await ruf('bd_entfernen', { p_token: L, p_id: c });                                  // gelesen: bleibt bei Omar
  assert.equal((await ruf('bd_oeffnen', { p_token: O, p_id: c })).text, 'bleibt');
  await ruf('bd_entfernen', { p_token: O, p_id: c });
  assert.equal((await db.query('select 1 from bisdann.nachrichten where id = $1', [c])).rows.length, 0);
});

test('Blockieren, melden, Leitung', async () => {
  const boese = (await konto('Boris', 'boris')).token, a = id(), b = id();
  await schicke(boese, 'frida', 'gemein', undefined, a); await schicke(boese, 'frida', 'noch zu', undefined, b);
  await zeitVergeht(a); await ruf('bd_oeffnen', { p_token: F, p_id: a });
  await ruf('bd_blockieren', { p_token: F, p_id: a, p_melden: true });
  const s = await ruf('bd_start', { p_token: F });
  assert.ok(!s.fuer_dich.some(x => x.von === 'Boris')); assert.deepEqual(s.blockiert, [{ name: 'Boris', benutzer: 'boris' }]);
  const still = await schicke(boese, 'frida', 'hallo?'); assert.ok(still.id);          // Boris merkt nichts
  assert.ok(!(await ruf('bd_start', { p_token: F })).fuer_dich.some(x => x.id === still.id));
  await assert.rejects(ruf('bd_meldungen', { p_token: F }), /Leitung/);
  await assert.rejects(ruf('bd_meldung_erledigen', { p_token: F, p_id: id() }), /Leitung/);
  await db.exec(`update bisdann.konten set leitung = true where benutzer = 'lena'`);
  const offen = await ruf('bd_meldungen', { p_token: L });
  assert.equal(offen.length, 1); assert.equal(offen[0].text, 'gemein'); assert.equal(offen[0].gegen_benutzer, 'boris');
  assert.equal((await ruf('bd_start', { p_token: L })).ich.meldungen, 1);
  await ruf('bd_meldung_erledigen', { p_token: L, p_id: offen[0].id, p_sperren: true });
  await assert.rejects(ruf('bd_start', { p_token: boese }), /ABGEMELDET/);
  assert.match((await ruf('bd_anmelden', { p_benutzer: 'boris', p_passwort: 'geheim-boris' })).fehler, /gesperrt/);
  await ruf('bd_freigeben', { p_token: F, p_benutzer: 'boris' });
  assert.deepEqual((await ruf('bd_start', { p_token: F })).blockiert, []);
});

test('Ersatzcode, Passwort ändern, Durchprobieren', async () => {
  const k = await konto('Vera', 'vera');
  assert.match((await ruf('bd_neues_passwort', { p_benutzer: 'vera', p_code: 'FALSCHFALSCH', p_neu: 'neues-passwort' })).fehler, /passen nicht/);
  const mitStrich = k.ersatzcode.toLowerCase().replace(/(.{4})(?=.)/g, '$1-');
  const n = await ruf('bd_neues_passwort', { p_benutzer: 'vera', p_code: mitStrich, p_neu: 'neues-passwort' });
  assert.ok(n.token); assert.notEqual(n.ersatzcode, k.ersatzcode);
  await assert.rejects(ruf('bd_start', { p_token: k.token }), /ABGEMELDET/);           // alte Anmeldungen sind weg
  assert.match((await ruf('bd_neues_passwort', { p_benutzer: 'vera', p_code: k.ersatzcode, p_neu: 'neues-passwort' })).fehler, /passen nicht/);
  assert.match((await ruf('bd_passwort', { p_token: n.token, p_alt: 'falsch', p_neu: 'noch-eins-123' })).fehler, /stimmt nicht/);
  assert.ok((await ruf('bd_passwort', { p_token: n.token, p_alt: 'neues-passwort', p_neu: 'noch-eins-123' })).ok);
  for (let i = 0; i < 8; i++) await ruf('bd_anmelden', { p_benutzer: 'vera', p_passwort: 'rate' + i }, { ip: '198.51.100.9' });
  assert.match((await ruf('bd_anmelden', { p_benutzer: 'vera', p_passwort: 'noch-eins-123' }, { ip: '198.51.100.9' })).fehler, /Zu viele/);
  assert.ok((await ruf('bd_anmelden', { p_benutzer: 'vera', p_passwort: 'noch-eins-123' }, { ip: '198.51.100.10' })).token);  // andere stören sie nicht
  assert.match((await ruf('bd_konto_loeschen', { p_token: n.token, p_passwort: 'falsch' })).fehler, /stimmt nicht/);
  await schicke(n.token, 'omar', 'verschwindet');
  assert.ok((await ruf('bd_konto_loeschen', { p_token: n.token, p_passwort: 'noch-eins-123' })).ok);
  assert.ok(!(await ruf('bd_start', { p_token: O })).fuer_dich.some(x => x.von === 'Vera'));
});

test('Benachrichtigungen: einmal, gebündelt, nur an erlaubte Dienste', async () => {
  const holen = () => ruf('bd_push_abholen', {}, { rolle: 'service_role' });
  const nora = (await konto('Nora', 'nora')).token, adresse = 'https://fcm.googleapis.com/fcm/send/abc';
  const geraet = { p_p256dh: 'B'.repeat(87), p_auth: 'a'.repeat(22) };
  await schicke(L, 'nora', 'ohne Gerät');
  assert.deepEqual(await holen(), []);
  await assert.rejects(ruf('bd_push_an', { p_token: nora, p_adresse: 'https://intern.example/x', ...geraet }), /nicht unterstützt/);
  await ruf('bd_push_an', { p_token: nora, p_adresse: adresse, ...geraet });
  await schicke(L, 'nora', 'zwei');
  const neu = await holen();
  assert.equal(neu.length, 1); assert.equal(neu[0].inhalt.art, 'neu'); assert.equal(neu[0].inhalt.anzahl, 2); assert.equal(neu[0].inhalt.von, 'Lena Berger');
  assert.ok(!JSON.stringify(neu).includes('zwei'));
  assert.deepEqual(await holen(), []);
  const s = await ruf('bd_start', { p_token: nora }); await zeitVergeht(s.fuer_dich[0].id);
  const offen = await holen(); assert.equal(offen.length, 1); assert.equal(offen[0].inhalt.art, 'offen'); assert.equal(offen[0].inhalt.id, s.fuer_dich[0].id);
  assert.deepEqual(await holen(), []);
  await ruf('bd_abmelden', { p_token: nora, p_adresse: adresse });
  assert.equal((await db.query('select 1 from bisdann.geraete')).rows.length, 0);
});

test('Grenzen: 100 Nachrichten am Tag, 60 ungeöffnete je Person', async () => {
  const viel = (await konto('Viel', 'viel')).token;
  for (let i = 0; i < 60; i++) await schicke(viel, 'frida', 'n' + i);
  await assert.rejects(schicke(viel, 'frida', 'zu viel'), /60 ungeöffnete/);
  for (let i = 0; i < 40; i++) await schicke(viel, 'viel', 'n' + i);
  assert.match((await schicke(viel, 'viel', 'zu viel')).fehler, /100 Nachrichten/);
});

test('Aufräumen läuft durch', async () => {
  await db.exec(`select bisdann.aufraeumen()`);
});
