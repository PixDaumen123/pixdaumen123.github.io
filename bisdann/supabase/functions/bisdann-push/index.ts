// Edge Function „bisdann-push“: sagt Bescheid, wenn eine Nachricht angekommen ist oder sich öffnet.
// Der Hinweis enthält nur Namen und Zeitpunkt, nie den Text der Nachricht.
// Ohne JWT-Prüfung bereitstellen (verify_jwt = false): Der Zeitplan weist sich mit x-cron aus.
import { ausweis, ergebnis, gleich, neuesPaar, oeffentlich, verschluesseln } from "./kern.js";

const env = (k: string) => Deno.env.get(k) ?? "";
const KEY = env("SUPABASE_SERVICE_ROLE_KEY");

async function db(name: string, args: unknown = {}) {
  const r = await fetch(`${env("SUPABASE_URL")}/rest/v1/rpc/${name}`, {
    method: "POST", headers: { "Content-Type": "application/json", apikey: KEY, Authorization: `Bearer ${KEY}` }, body: JSON.stringify(args),
  });
  if (!r.ok) throw new Error(`${name}: ${r.status} ${await r.text()}`);
  const t = await r.text();
  return t ? JSON.parse(t) : null;
}
// Das Schlüsselpaar entsteht beim ersten Aufruf und bleibt in der Datenbank
let paarMerk = "";
async function paar(): Promise<string> {
  if (!paarMerk) paarMerk = await db("bd_push_schluessel", { p_name: "vapid" }) || await db("bd_push_schluessel", { p_name: "vapid", p_wert: await neuesPaar() });
  return paarMerk;
}

type Hinweis = { endpunkt: string; p256dh: string; auth: string; inhalt: { art: string; id: string } };
async function schicken(h: Hinweis): Promise<string> {
  try {
    const r = await fetch(h.endpunkt, {
      method: "POST", redirect: "error", signal: AbortSignal.timeout(10000),
      headers: { TTL: h.inhalt.art === "offen" ? "259200" : "86400", Urgency: "high", Topic: h.inhalt.id.replaceAll("-", ""),
        "Content-Encoding": "aes128gcm", "Content-Type": "application/octet-stream", Authorization: await ausweis(await paar(), h.endpunkt) },
      body: await verschluesseln(h.p256dh, h.auth, JSON.stringify(h.inhalt)),
    });
    const text = (await r.text()).slice(0, 200), e = ergebnis(r.status);
    if (e === "nochmal" || e === "abgelehnt") console.error("Push-Dienst antwortet", r.status, new URL(h.endpunkt).hostname, text);
    return e;
  } catch (x) {
    console.error("Push fehlgeschlagen", (x as Error).name);
    return "nochmal";
  }
}

Deno.serve(async (req) => {
  const kopf = { "Access-Control-Allow-Origin": "*", "Access-Control-Allow-Methods": "GET", "Content-Type": "application/json" };
  const antwort = (status: number, d: unknown) => new Response(JSON.stringify(d), { status, headers: kopf });
  try {
    if (req.method === "OPTIONS") return new Response(null, { status: 204, headers: kopf });
    if (req.method === "GET") return antwort(200, { schluessel: oeffentlich(await paar()) });
    if (req.method !== "POST") return antwort(405, { fehler: "Methode" });
    const soll = await db("bd_push_schluessel", { p_name: "cron" });
    if (!soll || !await gleich(req.headers.get("x-cron") ?? "", soll)) return antwort(403, { fehler: "nicht erlaubt" });

    const liste = await db("bd_push_abholen") as Hinweis[];
    const zahl: Record<string, number> = { da: 0, weg: 0, nochmal: 0, abgelehnt: 0 };
    for (let i = 0; i < liste.length; i += 20) {
      await Promise.all(liste.slice(i, i + 20).map(async (h) => {
        let e = await schicken(h);
        if (e === "nochmal") { await new Promise((r) => setTimeout(r, 2000)); e = await schicken(h); }
        if (e === "weg") await db("bd_push_weg", { p_endpunkt: h.endpunkt });
        zahl[e]++;
      }));
    }
    return antwort(200, zahl);
  } catch (e) {
    console.error((e as Error).message);
    return antwort(500, { fehler: "Dienst gestört" });
  }
});
