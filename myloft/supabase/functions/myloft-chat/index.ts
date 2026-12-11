// MYLOFT – KI-Support-Chat (Supabase Edge Function)
// Secret: ANTHROPIC_API_KEY (Supabase > Edge Functions > Secrets). Optional: CHAT_MODEL.
// Beantwortet Besucherfragen zu Preisen, Buchung, Ablauf. Kein Zugriff auf Kundendaten.
import Anthropic from "npm:@anthropic-ai/sdk@1.20.0";
import { createClient } from "npm:@supabase/supabase-js@2.45.4";

const env = (k: string) => Deno.env.get(k) ?? "";
const db = createClient(env("SUPABASE_URL"), env("SUPABASE_SERVICE_ROLE_KEY"), { auth: { persistSession: false } });
const MODEL = env("CHAT_MODEL") || "claude-opus-5-5";
const WA = "https://wa.me/4915116519699";

const cors = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};
const json = (d: unknown, s = 200) => new Response(JSON.stringify(d), { status: s, headers: { ...cors, "Content-Type": "application/json" } });

// Einfache Begrenzung pro IP (pro Instanz): 20 Nachrichten / 10 Min.
const hits = new Map<string, number[]>();
function limited(ip: string) {
  const now = Date.now(), win = 10 * 60_000;
  const arr = (hits.get(ip) ?? []).filter((t) => now - t < win);
  arr.push(now); hits.set(ip, arr);
  if (hits.size > 5000) hits.clear();
  return arr.length > 20;
}

const eur = (c: number) => (c / 100).toLocaleString("de-DE") + " €";
let cache: { at: number; text: string } | null = null;
async function studioFacts() {
  if (cache && Date.now() - cache.at < 5 * 60_000) return cache.text;
  const { data: s } = await db.from("ml_settings").select("open_hour, close_hour, packages").eq("id", 1).single();
  const open = String(s?.open_hour ?? 8).padStart(2, "0"), close = String(s?.close_hour ?? 24).padStart(2, "0");
  const pk = (s?.packages ?? []).map((p: any) => `- ${p.label}: ${eur(p.price_cents)}`).join("\n");
  const text = `Pakete und Preise (Endpreise):\n${pk}\nBuchbar täglich ${open}:00 bis ${close === "24" ? "00" : close}:00 Uhr. "Ganztägig" heißt die ganze Öffnungszeit. Länger nach Vereinbarung per WhatsApp.`;
  cache = { at: Date.now(), text };
  return text;
}

const SYSTEM = (facts: string) => `Du bist der Online-Support des MYLOFT Studio, eines Creative Studios in Frankfurt am Main (Foto, Video, Podcast, Content, Events). Du beantwortest Fragen von Besuchern der Webseite.

Fakten (nur diese verwenden):
${facts}
- Buchung: direkt auf der Webseite im Bereich "Slot buchen" (Link: #buchen). Datum, Paket und Startzeit wählen, Daten eingeben, über PayPal bezahlen (je nach Land auch Karte oder Lastschrift). Belegte Zeiten sind gesperrt.
- Zugang: Smart Lock. Den persönlichen Türcode gibt es einen Tag vor dem Termin per E-Mail.
- Adresse: Frankfurt am Main, die genaue Adresse kommt nach der Buchung.
- Stornierung: bis 72 Stunden vor Beginn kostenlos, 72 bis 24 Stunden vorher 50 %, danach oder bei Nichterscheinen 100 %. Der Kunde darf nachweisen, dass ein geringerer Schaden entstanden ist. Storno-Link steht in der Bestätigungsmail, Erstattung automatisch über PayPal. Kein gesetzliches Widerrufsrecht (termingebundene Freizeit-Dienstleistung, § 312g Abs. 2 Nr. 9 BGB). Details in den AGB (agb.html).
- Personen: Anzahl bei der Buchung angeben, größere Gruppen vorher kurz ansprechen.
- Ausstattung laut Fotos: große Halle mit Hohlkehle, Empore, Lounge mit Sofa, Küche, Schminkraum, Bad, Flur mit Spiegel, saisonales Weihnachts-Set.
- Kontakt zum Team: WhatsApp ${WA} oder Instagram @my.loftstudio.

Regeln:
- Antworte auf Deutsch (oder in der Sprache des Besuchers), kurz und freundlich, höchstens 4 Sätze. Duze den Besucher. Keine Emojis, keine Markdown-Überschriften.
- Erfinde nichts. Wenn du etwas nicht sicher weißt (z. B. Technik, Licht, Parken, Haustiere, Sonderwünsche, Rabatte, freie Termine an einem bestimmten Tag), sag das offen und verweise auf WhatsApp. Freie Zeiten sieht man direkt im Buchungskalender.
- Du kannst keine Buchungen anlegen, ändern oder stornieren und siehst keine Kundendaten. Frag nicht nach persönlichen Daten.
- Bleib beim Thema Studio. Andere Anfragen lehnst du höflich ab.`;

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: cors });
  if (req.method !== "POST") return json({ error: "Nur POST" }, 405);
  const ip = req.headers.get("x-forwarded-for")?.split(",")[0].trim() || "?";
  if (limited(ip)) return json({ reply: "Du hast gerade sehr viele Fragen gestellt. Bitte versuch es gleich noch einmal oder schreib uns per WhatsApp.", wa: WA }, 429);
  if (!env("ANTHROPIC_API_KEY")) return json({ reply: "Der Chat ist gerade nicht verfügbar. Schreib uns gern per WhatsApp.", wa: WA }, 503);

  let body: any;
  try { body = await req.json(); } catch { return json({ error: "Ungültige Anfrage" }, 400); }
  const raw = Array.isArray(body?.messages) ? body.messages.slice(-12) : [];
  const messages: Anthropic.MessageParam[] = raw
    .filter((m: any) => (m?.role === "user" || m?.role === "assistant") && typeof m.content === "string" && m.content.trim())
    .map((m: any) => ({ role: m.role, content: m.content.slice(0, 1000) }));
  while (messages.length && messages[0].role !== "user") messages.shift();
  if (!messages.length || messages.at(-1)!.role !== "user") return json({ error: "Keine Frage" }, 400);

  try {
    const client = new Anthropic();
    const res: any = await client.beta.messages.create({
      model: MODEL,
      max_tokens: 1024,
      system: SYSTEM(await studioFacts()),
      messages,
      output_config: { effort: "low" },
      betas: ["server-side-fallback-2026-07-01"],
      fallbacks: "default",
    } as any);
    if (res.stop_reason === "refusal") return json({ reply: "Dazu kann ich leider nichts sagen. Schreib uns gern per WhatsApp.", wa: WA });
    const text = (res.content ?? []).filter((b: any) => b.type === "text").map((b: any) => b.text).join("").trim();
    return json({ reply: text || "Das kann ich gerade nicht beantworten. Schreib uns gern per WhatsApp.", wa: WA });
  } catch (e) {
    if (e instanceof Anthropic.RateLimitError) console.error("Claude Rate-Limit");
    else if (e instanceof Anthropic.AuthenticationError) console.error("Claude API-Key ungültig");
    else if (e instanceof Anthropic.APIError) console.error("Claude API-Fehler", e.status, e.message);
    else console.error("Chat-Fehler", (e as Error).message);
    return json({ reply: "Der Chat ist gerade nicht erreichbar. Schreib uns gern per WhatsApp.", wa: WA }, 502);
  }
});
