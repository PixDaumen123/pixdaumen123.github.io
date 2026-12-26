// Echte Postgres-Datenbank im Speicher (PGlite) mit dem Schema von Bis dann. Für Tests und den Testserver.
import { readFileSync } from 'node:fs';
import { PGlite } from '@electric-sql/pglite';
import { pgcrypto } from '@electric-sql/pglite/contrib/pgcrypto';

export async function datenbank() {
  const db = await PGlite.create({ extensions: { pgcrypto } });
  await db.exec(`create role anon; create role authenticated; create role service_role;
    create schema extensions; create extension pgcrypto with schema extensions;
    grant usage on schema extensions, public to anon, authenticated, service_role;`);
  for (const f of ['1_tabellen', '2_funktionen']) await db.exec(readFileSync(new URL(`../supabase/${f}.sql`, import.meta.url), 'utf8'));
  // Aufruf wie über die Data API: als Rolle anon, mit den Kopfzeilen der Anfrage
  async function ruf(name, daten = {}, { rolle = 'anon', ip = '203.0.113.7' } = {}) {
    const namen = Object.keys(daten);
    return db.transaction(async tx => {
      await tx.query(`select set_config('request.headers', $1, true)`, [JSON.stringify({ 'cf-connecting-ip': ip })]);
      await tx.exec(`set local role ${rolle}`);
      const r = await tx.query(`select public.${name}(${namen.map((n, i) => `${n} => $${i + 1}`).join(', ')}) as aus`, Object.values(daten));
      return r.rows[0].aus;
    });
  }
  return { db, ruf };
}
