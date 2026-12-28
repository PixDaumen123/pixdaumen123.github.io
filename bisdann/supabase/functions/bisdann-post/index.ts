// Edge Function „bisdann-post“: verschickt fällige E-Mails und sieht nach, ob sie ankamen.
// Ohne JWT-Prüfung bereitstellen (verify_jwt = false): Datenbank und Zeitplan weisen sich mit x-cron aus.
// Secret: BREVO_API_KEY. Absender ist eine Adresse auf der Versanddomain, die Brevo dem Konto zugeteilt hat.
// Mit eigener Domain das Secret BISDANN_MAIL_FROM setzen. Nicht auf MAIL_FROM ausweichen: Das ist eine private Adresse.
import { abarbeiten, anfrage, antwort, gleich, nachsehen, urteil } from "./kern.js";

const env = (k: string) => Deno.env.get(k) ?? "";
const KEY = env("SUPABASE_SERVICE_ROLE_KEY"), BREVO = "https://api.brevo.com/v3", VON = env("BISDANN_MAIL_FROM") || "bisdann@13056723.brevosend.com";
const KOPF = { "api-key": env("BREVO_API_KEY"), "Content-Type": "application/json", accept: "application/json" };

async function db(name: string, args: unknown = {}) {
  const r = await fetch(`${env("SUPABASE_URL")}/rest/v1/rpc/${name}`, {
    method: "POST", headers: { "Content-Type": "application/json", apikey: KEY, Authorization: `Bearer ${KEY}` }, body: JSON.stringify(args),
  });
  if (!r.ok) throw new Error(`${name}: ${r.status} ${await r.text()}`);
  const t = await r.text();
  return t ? JSON.parse(t) : null;
}
async function senden(b: Record<string, unknown>) {
  if (!env("BREVO_API_KEY")) return { ergebnis: "nochmal", fehler: "Maildienst nicht eingerichtet" };
  try {
    const r = await fetch(`${BREVO}/smtp/email`, { method: "POST", headers: KOPF, body: JSON.stringify(anfrage(b, VON)), signal: AbortSignal.timeout(15000) });
    const a = antwort(r.status, await r.text());
    if (a.ergebnis !== "da") console.error("Maildienst antwortet", r.status);
    return a;
  } catch (x) {
    console.error("Versand fehlgeschlagen", (x as Error).name);
    return { ergebnis: "nochmal", fehler: (x as Error).name };
  }
}
async function fragen(kennung: string) {
  try {
    const r = await fetch(`${BREVO}/smtp/statistics/events?limit=20&days=5&messageId=${encodeURIComponent(kennung)}`, { headers: KOPF, signal: AbortSignal.timeout(10000) });
    return r.ok ? urteil((await r.json()).events ?? []) : null;
  } catch { return null; }
}

Deno.serve(async (req) => {
  const json = (status: number, d: unknown) => new Response(JSON.stringify(d), { status, headers: { "Content-Type": "application/json" } });
  try {
    if (req.method !== "POST") return json(405, { fehler: "Methode" });
    const soll = await db("bd_push_schluessel", { p_name: "cron" });
    if (!soll || !await gleich(req.headers.get("x-cron") ?? "", soll)) return json(403, { fehler: "nicht erlaubt" });
    return json(200, { ...await abarbeiten(db, senden), geklaert: await nachsehen(db, fragen) });
  } catch (e) {
    console.error((e as Error).message);
    return json(500, { fehler: "Dienst gestört" });
  }
});
