// Edge Function „kopffrei-wecker“: weckt die App zur gewünschten Zeit, auch wenn sie geschlossen ist.
// Der Push hat keinen Inhalt. Den Text der Erinnerung kennt nur das Gerät.
// Ohne JWT-Prüfung bereitstellen (verify_jwt = false): Geräte weisen sich mit ihrem Geheimnis aus, der Zeitplan mit x-cron.
import { ausweis, ergebnis, erlaubteAdresse, geraetOk, hash, neuesPaar, oeffentlich, zeitenLesen } from "./kern.js";

const env = (k: string) => Deno.env.get(k) ?? "";
const KEY = env("SUPABASE_SERVICE_ROLE_KEY");
const SEITEN = ["https://pixdaumen123.github.io", "http://localhost:8123"];

async function db(name: string, args: unknown) {
  const r = await fetch(`${env("SUPABASE_URL")}/rest/v1/rpc/${name}`, {
    method: "POST", headers: { "Content-Type": "application/json", apikey: KEY, Authorization: `Bearer ${KEY}` }, body: JSON.stringify(args),
  });
  if (!r.ok) throw new Error(`${name}: ${r.status} ${await r.text()}`);
  const t = await r.text();
  return t ? JSON.parse(t) : null;
}
let paarMerk = "";
async function paar(): Promise<string> {
  if (!paarMerk) paarMerk = await db("kopffrei_einmalig", { p_schluessel: "vapid", p_wert: null }) || await db("kopffrei_einmalig", { p_schluessel: "vapid", p_wert: await neuesPaar() });
  return paarMerk;
}

async function senden() {
  const faellig = await db("kopffrei_abholen", {}) as { geraet: string; zeit: string; abo: string }[];
  const p = await paar();
  const zahl = { da: 0, weg: 0, spaeter: 0 } as Record<string, number>;
  for (let i = 0; i < faellig.length; i += 20) {
    await Promise.all(faellig.slice(i, i + 20).map(async (f) => {
      let e = "spaeter";
      try {
        const r = await fetch(f.abo, { method: "POST", redirect: "error", signal: AbortSignal.timeout(10000),
          headers: { TTL: "21600", Urgency: "high", "Content-Length": "0", Authorization: await ausweis(p, f.abo) } });
        await r.body?.cancel();
        e = ergebnis(r.status);
        if (e === "spaeter") console.error("Push-Dienst antwortet", r.status, new URL(f.abo).hostname);
      } catch (x) { console.error("Push fehlgeschlagen", (x as Error).name); }
      zahl[e]++;
      if (e !== "spaeter") await db("kopffrei_zugestellt", { p_geraet: f.geraet, p_zeit: f.zeit, p_weg: e === "weg" });
    }));
  }
  return zahl;
}

Deno.serve(async (req) => {
  const von = req.headers.get("origin") ?? "";
  const kopf: Record<string, string> = {
    "Access-Control-Allow-Origin": SEITEN.includes(von) ? von : SEITEN[0], "Access-Control-Allow-Headers": "content-type",
    "Access-Control-Allow-Methods": "GET, POST", "Access-Control-Max-Age": "86400", Vary: "Origin", "Content-Type": "application/json",
  };
  const antwort = (status: number, d: unknown) => new Response(JSON.stringify(d), { status, headers: kopf });
  try {
    if (req.method === "OPTIONS") return new Response(null, { status: 204, headers: kopf });
    if (req.method === "GET") return antwort(200, { schluessel: oeffentlich(await paar()) });
    if (req.method !== "POST") return antwort(405, { fehler: "Methode" });
    const roh = await req.text();
    if (roh.length > 8000) return antwort(413, { fehler: "zu groß" });
    let d: Record<string, unknown>;
    try { d = JSON.parse(roh); } catch { return antwort(400, { fehler: "kein JSON" }); }
    if (d?.aktion === "senden") {
      const soll = await db("kopffrei_einmalig", { p_schluessel: "cron", p_wert: null });
      if (!soll || await hash(req.headers.get("x-cron") ?? "") !== await hash(soll)) return antwort(403, { fehler: "nicht erlaubt" });
      return antwort(200, await senden());
    }
    if (!geraetOk(d)) return antwort(400, { fehler: "Gerät" });
    const wer = { p_geraet: d.geraet, p_hash: await hash(d.geheim as string) };
    if (d.aktion === "abmelden") { await db("kopffrei_abmelden", wer); return antwort(200, { ok: true }); }
    if (d.aktion !== "abgleich") return antwort(400, { fehler: "Aktion" });
    const zeiten = zeitenLesen(d.zeiten);
    if (!zeiten || !erlaubteAdresse(d.abo as string)) return antwort(400, { fehler: "Angaben" });
    const ok = await db("kopffrei_abgleich", { ...wer, p_abo: d.abo, p_zeiten: zeiten });
    return ok ? antwort(200, { ok: true }) : antwort(403, { fehler: "nicht erlaubt" });
  } catch (e) {
    console.error((e as Error).message);
    return antwort(500, { fehler: "Dienst gestört" });
  }
});
