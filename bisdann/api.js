// Verbindung zur Datenbank und Speicher dieses Geräts
const LOKAL = ['localhost', '127.0.0.1'].includes(location.hostname);
export const BASIS = LOKAL ? '' : 'https://ikjcmqlafpynogzirndz.supabase.co';
const SCHLUESSEL = 'sb_publishable_nVLP1o5FMsxNcbouualJHg_wWLNJWiy';   // öffentlicher Schlüssel, Zugriff nur über die bd_-Funktionen

export class Fehler extends Error {
  constructor(text, art = '') { super(text); this.art = art; }
}
export async function ruf(name, daten = {}) {
  let r;
  try {
    r = await fetch(`${BASIS}/rest/v1/rpc/bd_${name}`, { method: 'POST', headers: { apikey: SCHLUESSEL, 'Content-Type': 'application/json' }, body: JSON.stringify(daten), signal: AbortSignal.timeout(15000) });
  } catch { throw new Fehler('Keine Verbindung. Schau, ob du Internet hast, und versuch es noch einmal.', 'netz'); }
  const d = await r.json().catch(() => null);
  if (!r.ok) {
    if (d?.message === 'ABGEMELDET') throw new Fehler('Bitte bestätige deine E-Mail-Adresse noch einmal.', 'abgemeldet');
    throw new Fehler(d?.code === 'P0001' ? d.message : 'Das hat nicht geklappt. Versuch es gleich noch einmal.');
  }
  if (d?.fehler) throw new Fehler(d.fehler);
  return d;
}

const lager = art => ({
  lies(k) { try { return JSON.parse(art().getItem('bisdann-' + k)); } catch { return null; } },
  setz(k, w) { try { w == null ? art().removeItem('bisdann-' + k) : art().setItem('bisdann-' + k, JSON.stringify(w)); } catch { /* Speicher gesperrt oder voll */ } },
});
export const merk = lager(() => localStorage), kurz = lager(() => sessionStorage);

// Damit weist sich dieses Gerät für eine Nachricht aus, die ohne E-Mail-Adresse geschrieben wurde
export const geheimnis = () => Array.from(crypto.getRandomValues(new Uint8Array(16)), b => b.toString(16).padStart(2, '0')).join('');
