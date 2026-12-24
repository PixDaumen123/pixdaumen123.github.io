// FRA Navi – Edge Function „fra-flight“ (Supabase). Noch NICHT veröffentlicht.
// ---------------------------------------------------------------------------
// GET  ?no=LH401&role=arr|dep   Gate, Terminal, Zeiten, Verspätung, Hinweise
// POST (Header x-partner-key)   Airline hinterlegt einen Hinweis:
//      {"flight":"LH330","art":"abholung","text":"…","treffpunkt":"…","stunden":6}
//
// Geheimnisse in Supabase (Edge Functions > Secrets), nie im Code:
//   FRAPORT_TOKEN        amtliche Flugdaten des Flughafens, alle Flüge (erste Wahl)
//   AERODATABOX_KEY      Ausweichquelle über RapidAPI, kostet pro Abfrage
//   FRANAVI_PARTNER_KEY  Schlüssel für Airlines, nur für POST
//   TAGESLIMIT           höchste Zahl bezahlter Abfragen pro Tag (Standard 300)
//
// Grenzen: Fraport erlaubt 20 Abrufe pro Minute. Deshalb wird die ganze Liste
// höchstens einmal pro Minute geholt und für alle Fahrgäste benutzt.
// ---------------------------------------------------------------------------
import { createClient } from "npm:@supabase/supabase-js@2";
import { antwort, ausAeroDataBox, ausFraport, flugnummer, pruefeHinweis, waehle } from "./kern.js";

const env = (k: string) => Deno.env.get(k) ?? "";
const db = createClient(env("SUPABASE_URL"), env("SUPABASE_SERVICE_ROLE_KEY"), { auth: { persistSession: false } });
const HERKUNFT = (env("ERLAUBTE_HERKUNFT") || "https://pixdaumen123.github.io").split(",");
const FRISCH = 60; // Sekunden

const sekunden = (ms: number) => (Date.now() - ms) / 1000;
const nah = new Map<string, { am: number; daten: unknown }>(); // Zwischenspeicher dieser Instanz

/** Ergebnis höchstens einmal pro Minute holen, für alle gemeinsam */
async function gemerkt<T>(schluessel: string, holen: () => Promise<T | null>): Promise<T | null> {
  const n = nah.get(schluessel);
  if (n && sekunden(n.am) < FRISCH) return n.daten as T;
  const { data } = await db.from("franavi_cache").select("daten, am").eq("schluessel", schluessel).maybeSingle();
  if (data && sekunden(Date.parse(data.am)) < FRISCH) return data.daten as T;
  const frisch = await holen();
  if (frisch === null) return null;
  if (nah.size > 500) nah.clear();
  nah.set(schluessel, { am: Date.now(), daten: frisch });
  await db.from("franavi_cache").upsert({ schluessel, daten: frisch, am: new Date().toISOString() });
  return frisch;
}
/** Zählt bezahlte Abfragen. Ohne Antwort der Datenbank wird nicht abgefragt. */
async function darfAbfragen(quelle: string) {
  const { data, error } = await db.rpc("franavi_zaehle", { p_quelle: quelle, p_max: Number(env("TAGESLIMIT")) || 300 });
  return !error && data === true;
}

async function fraport(rolle: string) {
  if (!env("FRAPORT_TOKEN")) return null;
  const basis = env("FRAPORT_BASIS") || "https://developer.fraport.de/api";
  return await gemerkt(`fraport:${rolle}`, async () => {
    const r = await fetch(`${basis}/flights/1.0/flight/FRA/${rolle === "arr" ? "arrival" : "departure"}`, {
      headers: { authorization: `Bearer ${env("FRAPORT_TOKEN")}`, accept: "application/json" }, signal: AbortSignal.timeout(8000),
    });
    if (!r.ok) throw new Error(`fraport ${r.status}`);
    return ausFraport(await r.json());
  });
}
async function aeroDataBox(code: string) {
  if (!env("AERODATABOX_KEY")) return null;
  return await gemerkt(`adb:${code}`, async () => {
    if (!(await darfAbfragen("aerodatabox"))) throw new Error("tageslimit");
    const host = env("AERODATABOX_HOST") || "aerodatabox.p.rapidapi.com", basis = env("AERODATABOX_BASIS") || `https://${host}`;
    const r = await fetch(`${basis}/flights/number/${code}?withAircraftImage=false&withLocation=false`, {
      headers: { "x-rapidapi-key": env("AERODATABOX_KEY"), "x-rapidapi-host": host }, signal: AbortSignal.timeout(8000),
    });
    if (r.status === 204 || r.status === 404) return [];
    if (!r.ok) throw new Error(`aerodatabox ${r.status}`);
    return ausAeroDataBox(await r.json(), code);
  });
}

async function suche(no: string, rolle: "arr" | "dep") {
  const nr = flugnummer(no);
  if (!nr) return { ok: false, error: "bad_number" };
  let eingerichtet = false, gestoert = false;
  for (const [quelle, holen] of [["fraport", () => fraport(rolle)], ["aerodatabox", () => aeroDataBox(nr.code)]] as const) {
    try {
      const liste = await holen();
      if (liste === null) continue;
      eingerichtet = true;
      const flug = waehle(liste, nr.code, rolle);
      if (!flug) continue;
      const { data } = await db.from("franavi_hinweise").select("art, text, treffpunkt").eq("flug", nr.code).gt("bis", new Date().toISOString()).order("am", { ascending: false }).limit(3);
      return antwort(flug, nr, rolle, data ?? [], quelle);
    } catch (e) {
      eingerichtet = gestoert = true;
      console.error(quelle, String(e));
    }
  }
  return { ok: false, error: !eingerichtet ? "not_configured" : gestoert ? "unavailable" : "not_found" };
}

async function gleich(a: string, b: string) { // Vergleich ohne Zeitunterschied
  const h = async (s: string) => new Uint8Array(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(s)));
  const [x, y] = await Promise.all([h(a), h(b)]);
  return x.reduce((u, v, i) => u | (v ^ y[i]), 0) === 0;
}

Deno.serve(async (req) => {
  const herkunft = req.headers.get("origin") ?? "";
  const kopf = {
    "access-control-allow-origin": HERKUNFT.includes(herkunft) ? herkunft : HERKUNFT[0], vary: "origin",
    "access-control-allow-headers": "content-type, x-partner-key", "access-control-allow-methods": "GET, POST, OPTIONS",
    "content-type": "application/json; charset=utf-8", "cache-control": "no-store", "x-content-type-options": "nosniff",
  };
  const sende = (d: unknown, status = 200) => new Response(JSON.stringify(d), { status, headers: kopf });
  try {
    if (req.method === "OPTIONS") return new Response(null, { status: 204, headers: kopf });
    if (req.method === "GET") {
      const q = new URL(req.url).searchParams;
      return sende(await suche(q.get("no") ?? "", q.get("role") === "arr" ? "arr" : "dep"));
    }
    if (req.method === "POST") {
      const soll = env("FRANAVI_PARTNER_KEY");
      if (soll.length < 24 || !(await gleich(req.headers.get("x-partner-key") ?? "", soll))) return sende({ ok: false, error: "forbidden" }, 403);
      const h = pruefeHinweis(await req.json().catch(() => null));
      if (!h) return sende({ ok: false, error: "bad_request" }, 400);
      const { stunden, ...zeile } = h;
      const { error } = await db.from("franavi_hinweise").insert({ ...zeile, bis: new Date(Date.now() + stunden * 3600e3).toISOString() });
      return error ? sende({ ok: false, error: "db" }, 500) : sende({ ok: true });
    }
    return sende({ ok: false, error: "method" }, 405);
  } catch (e) {
    console.error(String(e));
    return sende({ ok: false, error: "unavailable" }, 500);
  }
});
