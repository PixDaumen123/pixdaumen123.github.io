// Bis dann zum Ausprobieren auf dem eigenen Rechner, mit echter Datenbank im Speicher:
//   npm i --no-save @electric-sql/pglite && node bisdann/tests/server.mjs   dann http://localhost:8123/bisdann/
// E-Mails gehen hier nirgendwohin. Sie stehen unter http://localhost:8123/test/post
import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { extname, join, normalize } from 'node:path';
import { fileURLToPath } from 'node:url';
import { abarbeiten, nachsehen } from '../supabase/functions/bisdann-post/kern.js';
import { datenbank } from './db.mjs';

const WURZEL = fileURLToPath(new URL('../../', import.meta.url)), PORT = +(process.env.PORT || 8123);
const ART = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.mjs': 'text/javascript', '.css': 'text/css; charset=utf-8', '.svg': 'image/svg+xml', '.png': 'image/png', '.jpg': 'image/jpeg', '.webp': 'image/webp', '.woff2': 'font/woff2', '.webmanifest': 'application/manifest+json', '.json': 'application/json' };
const { db, ruf, dienst } = await datenbank();

// Postdienst und Zeitplan in einem. Adressen mit „gibtsnicht“ kommen nicht an.
const post = [];
let laeuft = false;
async function takt() {
  if (laeuft) return; laeuft = true;
  try {
    await abarbeiten(dienst, async b => { post.push(b); return { ergebnis: 'da', kennung: b.an }; });
    await nachsehen(dienst, async an => an.includes('gibtsnicht') ? 'unzustellbar' : 'angekommen');
  } catch (e) { console.error(e); } finally { laeuft = false; }
}
setInterval(takt, 1000);

createServer(async (req, res) => {
  const u = new URL(req.url, 'http://x'), json = (s, d) => { res.writeHead(s, { 'Content-Type': 'application/json' }); res.end(JSON.stringify(d)); };
  let roh = ''; for await (const t of req) roh += t;
  try {
    const rpc = u.pathname.match(/^\/rest\/v1\/rpc\/(bd_\w+)$/);
    if (rpc) {
      try { json(200, await ruf(rpc[1], JSON.parse(roh || '{}'))); }
      catch (e) { json(400, { code: e.code, message: e.message }); }
      return void takt();
    }
    if (u.pathname === '/test/sql') return json(200, (await db.query(roh)).rows);          // nur hier, zum Vorstellen der Uhr
    if (u.pathname === '/test/post') return json(200, post);
    let p = normalize(decodeURIComponent(u.pathname)); if (p.endsWith('/')) p += 'index.html';
    const d = await readFile(join(WURZEL, p));
    res.writeHead(200, { 'Content-Type': ART[extname(p)] || 'application/octet-stream', 'Cache-Control': 'no-store' }); res.end(d);
  } catch { res.writeHead(404); res.end('nicht gefunden'); }
}).listen(PORT, () => console.log(`http://localhost:${PORT}/bisdann/`));
