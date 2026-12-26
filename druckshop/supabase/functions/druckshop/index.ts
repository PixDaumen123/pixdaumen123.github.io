// Druckshop: Bestellung, PayPal, Druckaufträge, Meldungen (Supabase Edge Function, verify_jwt = false).
// Öffentlich: start, bestellen, abschliessen, bestellung, widerruf
// Werkstatt (Admin-Schlüssel): admin_*   Druck-Programm (Agent-Schlüssel): agent_*   Zeitplan: cron
// Zugangsdaten für PayPal, E-Mail und Push liegen im Supabase Vault (ds_paypal_live, ds_paypal_sandbox, ds_smtp, ds_vapid).
import { createClient } from "npm:@supabase/supabase-js@2.45.4";
import nodemailer from "npm:nodemailer@6.9.16";
import webpush from "npm:web-push@3.6.7";
import { adresse, esc, eur, knopf, postenTabelle, rahmen, steuerText, widerrufsbelehrung, zeit } from "./texte.ts";

const env = (k: string) => Deno.env.get(k) ?? "";
const db = createClient(env("SUPABASE_URL"), env("SUPABASE_SERVICE_ROLE_KEY"), { auth: { persistSession: false } });
const SITE = env("DS_SITE") || "https://pixdaumen123.github.io/druckshop";
const PP = (u: string) => env("DS_PAYPAL_BASE") || (u === "live" ? "https://api-m.paypal.com" : "https://api-m.sandbox.paypal.com");

const cors = { "Access-Control-Allow-Origin": "*", "Access-Control-Allow-Headers": "authorization, apikey, content-type", "Access-Control-Allow-Methods": "GET, POST, OPTIONS" };
const json = (d: unknown, s = 200) => new Response(JSON.stringify(d), { status: s, headers: { ...cors, "Content-Type": "application/json", "Cache-Control": "no-store" } });
class Fehler extends Error { constructor(m: string, public status = 400) { super(m); } }

const text = (v: unknown, max: number) => String(v ?? "").replace(/[\u0000-\u0008\u000b-\u001f\u007f]/g, " ").trim().slice(0, max);
const ganz = (v: unknown, min: number, max: number, was: string) => { const n = Number(v); if (!Number.isInteger(n) || n < min || n > max) throw new Fehler(`${was}: bitte eine Zahl von ${min} bis ${max} eintragen.`); return n; };
const MAIL = /^[^@\s<>",;]+@[^@\s<>",;]+\.[^@\s<>",;]{2,}$/;
const sha = async (s: string) => Array.from(new Uint8Array(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(s)))).map((b) => b.toString(16).padStart(2, "0")).join("");
const zufall = () => Array.from(crypto.getRandomValues(new Uint8Array(24))).map((b) => b.toString(16).padStart(2, "0")).join("");
function ok<T>(r: { data: T; error: any }): NonNullable<T> { if (r.error) throw new Error(r.error.message); return r.data as NonNullable<T>; }
const rpc = async (name: string, p: Record<string, unknown> = {}): Promise<any> => ok(await db.rpc(name, p));
const einst = async (): Promise<any> => ok(await db.from("ds_einstellungen").select("*").eq("id", 1).single());

// ---------- Zugangsdaten ----------
async function geheim<T = any>(name: string): Promise<T | null> {
  const { data, error } = await db.rpc("ds_geheim_lesen", { p_name: name });
  if (error) throw new Error(error.message);
  return data ? JSON.parse(data) : null;
}
const geheimSetzen = (name: string, wert: unknown, nurNeu = false) => rpcLeer("ds_geheim_setzen", { p_name: name, p_wert: JSON.stringify(wert), p_nur_neu: nurNeu });
async function rpcLeer(name: string, p: Record<string, unknown> = {}) { const { error } = await db.rpc(name, p); if (error) throw new Error(error.message); }

// ---------- PayPal ----------
type PPZugang = { id: string; secret: string };
async function ppToken(z: PPZugang, umgebung: string) {
  const r = await fetch(PP(umgebung) + "/v1/oauth2/token", { method: "POST", headers: { Authorization: "Basic " + btoa(`${z.id}:${z.secret}`), "Content-Type": "application/x-www-form-urlencoded" }, body: "grant_type=client_credentials" });
  const d = await r.json().catch(() => ({}));
  if (!r.ok || !d.access_token) throw new Fehler("PayPal lehnt die Zugangsdaten ab. Client-ID, Secret und Umgebung prüfen.", 502);
  return d.access_token as string;
}
class PPFehler extends Error { constructor(public issue: string) { super("PayPal: " + issue); } }
async function pp(umgebung: string, methode: string, pfad: string, body?: unknown, idem?: string) {
  const z = await geheim<PPZugang>("ds_paypal_" + umgebung);
  if (!z) throw new Fehler("PayPal ist nicht verbunden.", 503);
  const t = await ppToken(z, umgebung);
  const r = await fetch(PP(umgebung) + pfad, { method: methode, headers: { Authorization: `Bearer ${t}`, "Content-Type": "application/json", Prefer: "return=representation", ...(idem ? { "PayPal-Request-Id": idem } : {}) }, body: body ? JSON.stringify(body) : undefined });
  const d = await r.json().catch(() => ({}));
  if (!r.ok) throw new PPFehler(d?.details?.[0]?.issue || d?.name || String(r.status));
  return d;
}

// ---------- Meldungen ----------
async function mail(an: string, betreff: string, html: string): Promise<string | null> {
  const s = await geheim("ds_smtp");
  if (!s?.host || !an) return "E-Mail ist nicht verbunden.";
  const t = nodemailer.createTransport({ host: s.host, port: s.port, secure: s.port === 465, auth: { user: s.user, pass: s.pass }, connectionTimeout: 10000, socketTimeout: 15000 });
  try { await t.sendMail({ from: { name: (await einst()).shop_name, address: s.von || s.user }, to: an, subject: betreff, html }); return null; }
  catch (e) { console.error("Mail", (e as Error).message); return (e as Error).message; }
}
async function vapid() {
  let v = await geheim("ds_vapid");
  if (!v) { await geheimSetzen("ds_vapid", webpush.generateVAPIDKeys(), true); v = await geheim("ds_vapid"); }
  return v as { publicKey: string; privateKey: string };
}
async function push(titel: string, body: string, url: string) {
  const { data } = await db.from("ds_push").select("*");
  if (!data?.length) return 0;
  const v = await vapid();
  let n = 0;
  await Promise.all(data.map(async (s) => {
    try { await webpush.sendNotification(s.abo, JSON.stringify({ titel, text: body, url }), { vapidDetails: { subject: "https://pixdaumen123.github.io/druckshop/", publicKey: v.publicKey, privateKey: v.privateKey }, TTL: 86400, urgency: "high" }); n++; }
    catch (e) {
      const c = (e as { statusCode?: number }).statusCode ?? 0;
      if (c === 404 || c === 410) await db.from("ds_push").delete().eq("endpoint", s.endpoint); else console.error("Push", c, (e as Error).message);
    }
  }));
  return n;
}
// Eine Meldung an euch: Protokoll, Push auf alle angemeldeten Geräte und E-Mail, falls verbunden.
async function melden(titel: string, body: string, bestellungId?: string, html?: string) {
  await db.from("ds_ereignisse").insert({ titel, text: body, bestellung_id: bestellungId ?? null });
  const url = `${SITE}/admin/${bestellungId ? "#b-" + bestellungId : ""}`;
  const e = await einst(), s = await geheim("ds_smtp");
  await Promise.all([push(titel, body, url), s?.meldung_an ? mail(s.meldung_an, titel, rahmen(e, `<h2>${esc(titel)}</h2>${html ?? `<p>${esc(body)}</p>`}${knopf(url, "In der Werkstatt öffnen")}`)) : null]).catch((x) => console.error(x));
}
// Mails an Kundschaft. Im Testbetrieb gehen sie nur an euch, nie an fremde Adressen.
async function kundenmail(b: any, betreff: string, html: string) {
  const e = await einst(), s = await geheim("ds_smtp");
  return mail(b.ist_test ? s?.meldung_an : b.email, (b.ist_test ? "[TEST] " : "") + betreff, rahmen(e, html));
}

// ---------- Abläufe ----------
const nr = (b: any) => (b.ist_test ? "T-" : "") + b.nummer;
const holeBestellung = async (id: string): Promise<any> => ok(await db.from("ds_bestellungen").select("*, ds_positionen(*), ds_auftraege(*)").eq("id", id).single());

async function nachZahlung(id: string) {
  const b = await holeBestellung(id), e = await einst();
  const pos = b.ds_positionen as any[];
  const dateien = [...new Map((b.ds_auftraege as any[]).map((a) => [a.datei_name || a.name, a])).values()].map((a) => a.datei_name || `${a.name} (keine Datei hinterlegt)`);
  const kurz = pos.map((p) => `${p.menge} x ${p.name} in ${p.farbe_name}`).join(", ");
  await Promise.all([
    melden(`${b.ist_test ? "Test: " : ""}Neue Bestellung ${nr(b)}`, `${kurz}. Druckdatei: ${dateien.join(", ")}`, b.id,
      `<p><b>Drucken:</b> ${dateien.map(esc).join(", ")}</p>${postenTabelle(b, pos)}<p>${esc(adresse(b)).replace(/\n/g, "<br>")}</p>`),
    kundenmail(b, `Bestellung ${nr(b)} ist da`, `<h2>Danke, ${esc(b.name)}!</h2><p>Deine Zahlung ist eingegangen. Wir drucken jetzt für dich, Lieferzeit ${esc(e.lieferzeit)}.</p>${postenTabelle(b, pos)}<p style="font-size:13px">${esc(steuerText(e))}, bezahlt mit ${b.paypal_order_id ? "PayPal" : "Testkauf"} am ${zeit(b.bezahlt_am)}</p><p><b>Lieferung an</b><br>${esc(adresse(b)).replace(/\n/g, "<br>")}</p>${knopf(`${SITE}/bestellung/?t=${b.token}`, "Stand der Bestellung ansehen")}<div style="font-size:12px">${widerrufsbelehrung(e, SITE)}<p>Unsere AGB: <a href="${SITE}/agb.html">${SITE}/agb.html</a>. Es gilt das gesetzliche Mängelhaftungsrecht.</p></div>`),
  ]);
  await weiter();
}
async function nachDruck(a: any) {
  const b = await holeBestellung(a.bestellung_id);
  const offen = (b.ds_auftraege as any[]).filter((x) => !["gedruckt", "entnommen", "abgebrochen"].includes(x.status)).length;
  if (offen) await melden(`${a.name} in ${a.farbe_name} ist gedruckt`, `Bitte entnehmen, dann geht es weiter. Bestellung ${nr(b)}: noch ${offen} ${offen === 1 ? "Teil" : "Teile"}.`, b.id);
  else await melden(`Bestellung ${nr(b)} ist versandbereit`, `Alles gedruckt. Einpacken und Versand freigeben.`, b.id);
}
// Testdrucker weiterlaufen lassen und fehlendes Filament melden
async function weiter() {
  const { data: d } = await db.from("ds_drucker").select("*").eq("id", "virtuell").single();
  const agentUebernimmt = d?.letzter_kontakt && Date.now() - new Date(d.letzter_kontakt).getTime() < 120e3;
  if (!agentUebernimmt) {
    for (const a of await rpc("ds_virtuell_fertig")) await nachDruck(a);
    await rpc("ds_druck_holen", { p_drucker: "virtuell" });
  }
  const { data: warten } = await db.from("ds_auftraege").select("id,bestellung_id,farbe,farbe_name,gramm,ds_bestellungen!inner(status)").eq("status", "wartet").eq("echt", true).eq("filament_gemeldet", false).eq("ds_bestellungen.status", "bezahlt");
  if (!warten?.length) return;
  const { data: fil } = await db.from("ds_filament").select("*");
  const fehlt = warten.filter((a) => !fil?.some((f) => f.id === a.farbe && f.platz != null && f.gramm_rest >= a.gramm));
  for (const farbe of new Set(fehlt.map((a) => a.farbe))) {
    const ids = fehlt.filter((a) => a.farbe === farbe).map((a) => a.id);
    // Nur melden, wer die Markierung selbst gesetzt hat: sonst kämen bei gleichzeitigen Aufrufen doppelte Meldungen.
    const neu = ok(await db.from("ds_auftraege").update({ filament_gemeldet: true }).in("id", ids).eq("filament_gemeldet", false).select("id,farbe_name,gramm"));
    if (!neu.length) continue;
    const f = fil?.find((x) => x.id === farbe), g = neu.reduce((s: number, a: any) => s + a.gramm, 0);
    await melden(`Filament ${neu[0].farbe_name} ${f?.platz == null ? "einlegen" : "auffüllen"}`, `${neu.length} ${neu.length === 1 ? "Teil wartet" : "Teile warten"} darauf, gebraucht werden ${g} g, vorhanden sind ${f?.gramm_rest ?? 0} g.`);
  }
}
async function filamentWarnung(farbe: string, vorher: number) {
  const { data: f } = await db.from("ds_filament").select("*").eq("id", farbe).single();
  if (f && f.gramm_rest < f.warn_ab && vorher >= f.warn_ab) await melden(`Filament ${f.name} geht zur Neige`, `Noch etwa ${f.gramm_rest} g auf der Rolle.`);
}

// Zahlung abschließen. Mehrfach aufrufbar (Rückkehr von PayPal, Neuladen, Zeitplan).
async function abschliessen(b: any): Promise<string> {
  if (b.status !== "offen") return b.status;
  if (!b.paypal_order_id) return "offen";
  const u = b.paypal_umgebung;
  let c: any;
  if (b.paypal_capture_id) c = await pp(u, "GET", `/v2/payments/captures/${b.paypal_capture_id}`);
  else {
    let o: any;
    try { o = await pp(u, "POST", `/v2/checkout/orders/${b.paypal_order_id}/capture`, {}, "zahlung-" + b.id); }
    catch (e) {
      const i = e instanceof PPFehler ? e.issue : "";
      if (i === "ORDER_ALREADY_CAPTURED") o = await pp(u, "GET", `/v2/checkout/orders/${b.paypal_order_id}`);
      else if (["ORDER_NOT_APPROVED", "PAYER_ACTION_REQUIRED"].includes(i)) return "offen";
      else if (i === "INSTRUMENT_DECLINED") throw new Fehler("PayPal konnte die gewählte Zahlungsquelle nicht belasten. Bitte wähle bei PayPal eine andere.", 402);
      else throw e;
    }
    c = o?.purchase_units?.[0]?.payments?.captures?.[0];
    if (!c) return "offen";
  }
  if (c.amount?.currency_code !== "EUR" || Math.round(Number(c.amount?.value) * 100) !== b.summe_cent) {
    const d = ok(await db.from("ds_bestellungen").update({ status: "verfallen", paypal_capture_id: c.id }).eq("id", b.id).eq("status", "offen").select("id"));
    if (d.length) await melden(`Zahlung prüfen: Bestellung ${nr(b)}`, `PayPal meldet ${c.amount?.value} ${c.amount?.currency_code}, erwartet waren ${eur(b.summe_cent)}. Es wird nichts gedruckt, bitte bei PayPal klären.`, b.id);
    throw new Fehler("Der gezahlte Betrag passt nicht zur Bestellung. Wir prüfen das und melden uns.", 409);
  }
  if (c.status === "PENDING") { await db.from("ds_bestellungen").update({ paypal_capture_id: c.id }).eq("id", b.id); return "pruefung"; }
  if (c.status !== "COMPLETED") { await db.from("ds_bestellungen").update({ status: "verfallen", paypal_capture_id: null }).eq("id", b.id).eq("status", "offen"); return "verfallen"; }
  if (await rpc("ds_bezahlen", { p_id: b.id, p_capture: c.id })) await nachZahlung(b.id);
  return "bezahlt";
}

const oeffentlich = (e: any) => ({ shop_name: e.shop_name, modus: e.modus, versand_cent: e.versand_cent, versand_frei_ab_cent: e.versand_frei_ab_cent, lieferzeit: e.lieferzeit, inhaber: e.inhaber, anschrift: e.anschrift, email: e.email, telefon: e.telefon, ust_id: e.ust_id, steuer: e.steuer });
async function bereit(e: any) {
  const [ppLive, ppTest, smtp] = await Promise.all([geheim("ds_paypal_live"), geheim("ds_paypal_sandbox"), geheim("ds_smtp")]);
  return { angaben: !!(e.inhaber && e.anschrift && e.email), paypal_live: !!ppLive, paypal_sandbox: !!ppTest, email: !!smtp?.host, meldung_an: smtp?.meldung_an ?? null };
}
const istDruckbar = (d?: string | null) => /\.(gcode|gco|g|bgcode|3mf)$/i.test(d ?? "");
const sichererName = (s: unknown) => text(s, 100).normalize("NFKD").replace(/[^\w.-]+/g, "-").replace(/^[-.]+/, "").slice(-80) || "datei";
const slug = (s: string) => s.toLowerCase().replace(/ä/g, "ae").replace(/ö/g, "oe").replace(/ü/g, "ue").replace(/ß/g, "ss").replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "").slice(0, 50);

// ---------- Aktionen ----------
type Ctx = { body: any; ip: string };
const kunde: Record<string, (c: Ctx) => Promise<unknown>> = {
  async start() {
    const e = await einst();
    const [p, f] = await Promise.all([
      db.from("ds_produkte").select("id,name,kurz,beschreibung,preis_cent,minuten,masse,farben,bilder,kategorie,ist_muster").eq("aktiv", true).order("reihenfolge").order("name"),
      db.from("ds_filament").select("id,name,hex,material").eq("aktiv", true).order("reihenfolge"),
    ]);
    const farben = ok(f), ids = farben.map((x: any) => x.id);
    const produkte = ok(p).filter((x: any) => e.modus !== "live" || !x.ist_muster).map((x: any) => ({ ...x, farben: x.farben.filter((y: string) => ids.includes(y)) })).filter((x: any) => x.farben.length);
    // Auch wenn der Verkauf angehalten ist: Wer bezahlt hat, muss AGB und Widerruf weiter finden.
    const vertraege = e.modus !== "schau" || !!ok(await db.from("ds_bestellungen").select("id").eq("ist_test", false).in("status", ["bezahlt", "versendet"]).limit(1)).length;
    return { shop: { ...oeffentlich(e), vertraege, testkauf: e.modus === "test" && !(await geheim("ds_paypal_sandbox")) }, produkte, farben };
  },

  async bestellen({ body, ip }) {
    const e = await einst(), test = e.modus === "test";
    if (e.modus === "schau") throw new Fehler("Bestellen ist noch nicht möglich.", 403);
    const k = body.kunde ?? {};
    const name = text(k.name, 100), email = text(k.email, 200), strasse = text(k.strasse, 120), zusatz = text(k.zusatz, 120) || null, plz = text(k.plz, 5), ort = text(k.ort, 80);
    if (name.length < 2) throw new Fehler("Bitte Vor- und Nachnamen eintragen.");
    if (!MAIL.test(email)) throw new Fehler("Bitte eine gültige E-Mail-Adresse eintragen.");
    if (strasse.length < 3 || ort.length < 2) throw new Fehler("Bitte die Lieferadresse vollständig eintragen.");
    if (!/^\d{5}$/.test(plz)) throw new Fehler("Die Postleitzahl braucht fünf Ziffern.");
    if (!Array.isArray(body.posten) || !body.posten.length || body.posten.length > 20) throw new Fehler("Der Warenkorb ist leer.");
    if (!test) {
      const r = await bereit(e);
      if (!r.angaben || !r.paypal_live || !r.email) throw new Fehler("Der Shop nimmt gerade keine Bestellungen an.", 503);
    }
    const sb = test ? !!(await geheim("ds_paypal_sandbox")) : false;
    const produkte = ok(await db.from("ds_produkte").select("*").eq("aktiv", true)), farben = ok(await db.from("ds_filament").select("*").eq("aktiv", true));
    const pos = body.posten.map((x: any) => {
      const p = produkte.find((y: any) => y.id === x?.produkt), f = farben.find((y: any) => y.id === x?.farbe);
      if (!p || !f || !p.farben.includes(f.id) || (!test && p.ist_muster)) throw new Fehler("Ein Artikel im Warenkorb ist nicht mehr verfügbar. Bitte entferne ihn.", 409);
      return { produkt_id: p.id, name: p.name, farbe: f.id, farbe_name: f.name, menge: ganz(x.menge, 1, 10, "Menge"), einzel_cent: p.preis_cent };
    });
    if (pos.reduce((s: number, p: any) => s + p.menge, 0) > 20) throw new Fehler("Mehr als 20 Teile bitte per E-Mail anfragen.");
    const waren = pos.reduce((s: number, p: any) => s + p.menge * p.einzel_cent, 0);
    const versand = e.versand_frei_ab_cent && waren >= e.versand_frei_ab_cent ? 0 : e.versand_cent, summe = waren + versand;
    // Hat jemand den Preis geändert, während der Warenkorb offen war, zeigen wir erst die neue Summe.
    if (Number(body.summe_cent) !== summe) throw new Fehler("Die Preise haben sich geändert. Bitte lade die Seite neu und prüfe die Summe.", 409);
    const erlaubt = await rpc("ds_grenze", { p_schluessel: "b:" + ip, p_max: test ? 6 : 12, p_minuten: 60 }) && (!test || await rpc("ds_grenze", { p_schluessel: "test", p_max: 40, p_minuten: 1440 }));
    if (!erlaubt) throw new Fehler("Zu viele Bestellungen in kurzer Zeit. Bitte versuche es später noch einmal.", 429);

    const umgebung = test ? (sb ? "sandbox" : null) : "live";
    const b = ok(await db.from("ds_bestellungen").insert({ ist_test: test, name, email, strasse, zusatz, plz, ort, waren_cent: waren, versand_cent: versand, summe_cent: summe, paypal_umgebung: umgebung }).select().single());
    try {
      ok(await db.from("ds_positionen").insert(pos.map((p: any) => ({ ...p, bestellung_id: b.id }))).select("id"));
      if (!umgebung) { await rpc("ds_bezahlen", { p_id: b.id, p_capture: null }); await nachZahlung(b.id); return { token: b.token }; }
      const w = (c: number) => ({ currency_code: "EUR", value: (c / 100).toFixed(2) });
      const o = await pp(umgebung, "POST", "/v2/checkout/orders", {
        intent: "CAPTURE",
        purchase_units: [{
          custom_id: b.id, invoice_id: `${e.shop_name}-${nr(b)}`.slice(0, 127), description: `${e.shop_name} Bestellung ${nr(b)}`.slice(0, 127),
          amount: { ...w(summe), breakdown: { item_total: w(waren), shipping: w(versand) } },
          items: pos.map((p: any) => ({ name: `${p.name} in ${p.farbe_name}`.slice(0, 127), quantity: String(p.menge), unit_amount: w(p.einzel_cent), category: "PHYSICAL_GOODS" })),
          shipping: { name: { full_name: name }, address: { address_line_1: strasse, ...(zusatz ? { address_line_2: zusatz } : {}), admin_area_2: ort, postal_code: plz, country_code: "DE" } },
        }],
        payment_source: { paypal: { experience_context: { brand_name: e.shop_name, locale: "de-DE", shipping_preference: "SET_PROVIDED_ADDRESS", user_action: "PAY_NOW", return_url: `${SITE}/bestellung/?t=${b.token}&zahlung=1`, cancel_url: `${SITE}/#/kasse` } } },
      }, "bestellung-" + b.id);
      const link = o.links?.find((l: any) => ["payer-action", "approve"].includes(l.rel))?.href;
      if (!link) throw new Error("PayPal lieferte keinen Zahlungslink");
      ok(await db.from("ds_bestellungen").update({ paypal_order_id: o.id }).eq("id", b.id).select("id"));
      return { token: b.token, weiter: link };
    } catch (x) {
      await db.from("ds_bestellungen").update({ status: "verfallen" }).eq("id", b.id).eq("status", "offen");
      if (x instanceof PPFehler) { console.error(x); throw new Fehler("PayPal hat die Zahlung nicht angenommen. Es wurde nichts abgebucht.", 502); }
      throw x;
    }
  },

  async abschliessen({ body }) {
    const { data: b } = await db.from("ds_bestellungen").select("*").eq("token", text(body.t, 80)).maybeSingle();
    if (!b) throw new Fehler("Bestellung nicht gefunden.", 404);
    try { return { status: await abschliessen(b) }; }
    catch (x) { if (x instanceof PPFehler) { console.error(x); throw new Fehler("PayPal antwortet gerade nicht. Wir prüfen die Zahlung automatisch weiter.", 502); } throw x; }
  },

  async bestellung({ body }) {
    const { data: b } = await db.from("ds_bestellungen").select("*, ds_positionen(name,farbe_name,menge,einzel_cent), ds_auftraege(status,fortschritt)").eq("token", text(body.t, 80)).maybeSingle();
    if (!b) throw new Fehler("Bestellung nicht gefunden.", 404);
    if (b.ist_test) await weiter();
    const a = (b.ds_auftraege as any[]).filter((x) => x.status !== "abgebrochen"), fertig = a.filter((x) => ["gedruckt", "entnommen"].includes(x.status)).length;
    return {
      nummer: nr(b), status: b.status === "offen" && b.paypal_capture_id ? "pruefung" : b.status, ist_test: b.ist_test, erstellt_am: b.erstellt_am, name: b.name, adresse: adresse(b), posten: b.ds_positionen,
      versand_cent: b.versand_cent, summe_cent: b.summe_cent, erstattet_cent: b.erstattet_cent, teile: a.length, fertig, druckt: a.some((x) => x.status === "druckt"),
      versendet_am: b.versendet_am, versanddienst: b.versanddienst, sendungsnummer: b.sendungsnummer, widerruf_am: b.widerruf_am,
    };
  },

  // Elektronische Widerrufsfunktion nach § 356a BGB
  async widerruf({ body, ip }) {
    const name = text(body.name, 100), nummer = text(body.nummer, 30), email = text(body.email, 200), umfang = text(body.umfang, 500);
    if (name.length < 2 || !nummer || !MAIL.test(email)) throw new Fehler("Bitte Name, Bestellnummer und eine gültige E-Mail-Adresse eintragen.");
    if (!(await rpc("ds_grenze", { p_schluessel: "w:" + ip, p_max: 8, p_minuten: 60 }))) throw new Fehler("Zu viele Versuche. Bitte schicke den Widerruf per E-Mail.", 429);
    const jetzt = new Date(), e = await einst();
    const n = Number(nummer.replace(/\D/g, ""));
    const { data: b } = n > 0 && n < 2e9 ? await db.from("ds_bestellungen").select("*").eq("nummer", n).in("status", ["bezahlt", "versendet"]).maybeSingle() : { data: null };
    const passt = b && b.email.toLowerCase() === email.toLowerCase();
    const inhalt = `Widerruf von ${name}, Bestellung ${nummer}, ${umfang ? "nur für: " + umfang : "gesamte Bestellung"}. Bestätigung an ${email}.`;
    if (passt) {
      await db.from("ds_bestellungen").update({ widerruf_am: b.widerruf_am ?? jetzt.toISOString(), widerruf_text: inhalt }).eq("id", b.id);
      if (!umfang) await db.from("ds_auftraege").update({ status: "abgebrochen" }).eq("bestellung_id", b.id).eq("status", "wartet");
    }
    await melden(`Widerruf zu Bestellung ${nummer}`, inhalt + (passt ? "" : " Achtung: Keine Bestellung mit dieser Nummer und E-Mail gefunden, bitte prüfen."), passt ? b.id : undefined);
    const html = `<h2>Dein Widerruf ist eingegangen</h2><p>Eingang: ${zeit(jetzt)}</p><p>${esc(inhalt)}</p><p>Wir melden uns mit den nächsten Schritten.</p>`;
    const fehler = await kundenmail({ ist_test: e.modus === "test", email }, "Eingangsbestätigung Widerruf", html);
    return { eingang: jetzt.toISOString(), inhalt, mail: !fehler && e.modus !== "test" };
  },
};

const admin: Record<string, (c: Ctx) => Promise<unknown>> = {
  async admin_stand() {
    await weiter();
    const spalten = "*, ds_positionen(*), ds_auftraege(*)";
    const [e, offen, alt, fil, pr, dr, er, pu] = await Promise.all([
      einst(), db.from("ds_bestellungen").select(spalten).eq("status", "bezahlt").order("bezahlt_am"),
      db.from("ds_bestellungen").select(spalten).in("status", ["versendet", "storniert"]).order("bezahlt_am", { ascending: false }).limit(40),
      db.from("ds_filament").select("*").order("reihenfolge").order("name"), db.from("ds_produkte").select("*").order("reihenfolge").order("name"),
      db.from("ds_drucker").select("*"), db.from("ds_ereignisse").select("*").order("id", { ascending: false }).limit(30), db.from("ds_push").select("endpoint,geraet"),
    ]);
    const form = (b: any) => { const { token: _t, ds_positionen, ds_auftraege, ...r } = b; return { ...r, nr: nr(b), posten: ds_positionen, auftraege: ds_auftraege.sort((x: any, y: any) => x.id - y.id) }; };
    return {
      einstellungen: { ...oeffentlich(e), agent: !!e.agent_hash }, bereit: await bereit(e), vapid: (await vapid()).publicKey,
      offen: ok(offen).map(form), alt: ok(alt).map(form), filament: ok(fil), produkte: ok(pr).map((p: any) => ({ ...p, druckbar: istDruckbar(p.datei) })), drucker: ok(dr), ereignisse: ok(er), geraete: ok(pu), jetzt: new Date().toISOString(),
    };
  },
  async admin_versenden({ body }) {
    if (!(await rpc("ds_versenden", { p_id: body.id, p_dienst: text(body.dienst, 40) || null, p_nummer: text(body.sendungsnummer, 60) || null }))) throw new Fehler("Noch nicht alle Teile sind gedruckt.", 409);
    const b = await holeBestellung(body.id);
    const fehler = await kundenmail(b, `Bestellung ${nr(b)} ist unterwegs`, `<h2>Dein Paket ist unterwegs</h2><p>Hallo ${esc(b.name)}, wir haben deine Bestellung heute verschickt.</p>${b.sendungsnummer ? `<p>${esc(b.versanddienst || "Sendungsnummer")}: <b>${esc(b.sendungsnummer)}</b></p>` : ""}${postenTabelle(b, b.ds_positionen)}${knopf(`${SITE}/bestellung/?t=${b.token}`, "Bestellung ansehen")}`);
    await weiter();
    return { ok: true, mail: !fehler };
  },
  async admin_platte_frei({ body }) {
    if (!(await rpc("ds_platte_frei", { p_drucker: body.drucker === "virtuell" ? "virtuell" : "haupt" }))) throw new Fehler("Es läuft gerade ein Druck.", 409);
    await weiter(); return { ok: true };
  },
  async admin_von_hand({ body }) {
    const [a] = await rpc("ds_von_hand", { p_id: ganz(body.id, 1, 1e12, "Auftrag") });
    if (!a) throw new Fehler("Der Auftrag wartet nicht mehr.", 409);
    await nachDruck(a); return { ok: true };
  },
  async admin_nochmal({ body }) {
    if (!(await rpc("ds_nochmal", { p_id: ganz(body.id, 1, 1e12, "Auftrag") }))) throw new Fehler("Dieser Auftrag kann nicht neu gestartet werden.", 409);
    await weiter(); return { ok: true };
  },
  // Testauftrag bewusst auf den echten Drucker legen
  async admin_echt({ body }) {
    const d = ok(await db.from("ds_auftraege").update({ echt: true }).eq("id", ganz(body.id, 1, 1e12, "Auftrag")).eq("status", "wartet").select("id"));
    if (!d.length) throw new Fehler("Der Auftrag wartet nicht mehr.", 409);
    await weiter(); return { ok: true };
  },
  async admin_storno({ body }) {
    const b = await holeBestellung(body.id);
    if (!["bezahlt", "versendet"].includes(b.status)) throw new Fehler("Diese Bestellung ist nicht erstattbar.", 409);
    if (b.paypal_capture_id) {
      try { await pp(b.paypal_umgebung, "POST", `/v2/payments/captures/${b.paypal_capture_id}/refund`, {}, "storno-" + b.id); }
      catch (x) { if (!(x instanceof PPFehler && x.issue === "CAPTURE_FULLY_REFUNDED")) { console.error(x); throw new Fehler("PayPal hat die Erstattung abgelehnt. Bitte direkt bei PayPal prüfen.", 502); } }
    }
    ok(await db.from("ds_bestellungen").update({ status: "storniert", erstattet_cent: b.summe_cent }).eq("id", b.id).select("id"));
    await db.from("ds_auftraege").update({ status: "abgebrochen" }).eq("bestellung_id", b.id).in("status", ["wartet", "fehler"]);
    const fehler = await kundenmail(b, `Bestellung ${nr(b)} ist storniert`, `<h2>Bestellung storniert</h2><p>Hallo ${esc(b.name)}, wir haben dir ${eur(b.summe_cent)} über PayPal erstattet.</p>`);
    return { ok: true, mail: !fehler };
  },
  async admin_filament({ body }) {
    const f = body.filament ?? {}, id = f.id ? text(f.id, 40) : slug(text(f.name, 40));
    if (!id) throw new Fehler("Bitte einen Namen eintragen.");
    const { data: alt } = await db.from("ds_filament").select("*").eq("id", id).maybeSingle();
    if (!f.id && alt) throw new Fehler("Diese Farbe gibt es schon.", 409);
    if (!/^#[0-9a-f]{6}$/i.test(f.hex ?? alt?.hex ?? "")) throw new Fehler("Bitte eine Farbe wählen.");
    const zeile = { id, name: text(f.name ?? alt?.name, 40) || id, hex: f.hex ?? alt?.hex, material: text(f.material ?? alt?.material ?? "PLA", 20), gramm_rest: ganz(f.gramm_rest ?? alt?.gramm_rest ?? 0, 0, 100000, "Restmenge"), warn_ab: ganz(f.warn_ab ?? alt?.warn_ab ?? 200, 0, 100000, "Warnung"), aktiv: f.aktiv ?? alt?.aktiv ?? true };
    ok(await db.from("ds_filament").upsert(zeile).select("id"));
    if ("platz" in f) await rpcLeer("ds_filament_einlegen", { p_id: id, p_platz: f.platz == null ? null : ganz(f.platz, 1, 16, "Platz") });
    await weiter(); return { ok: true };
  },
  async admin_produkt({ body }) {
    const p = body.produkt ?? {}, name = text(p.name, 80);
    if (!name) throw new Fehler("Bitte einen Namen eintragen.");
    const id = p.id ? text(p.id, 60) : slug(name);
    if (!id) throw new Fehler("Der Name braucht mindestens einen Buchstaben.");
    const { data: alt } = await db.from("ds_produkte").select("id").eq("id", id).maybeSingle();
    if (!p.id && alt) throw new Fehler("Ein Produkt mit diesem Namen gibt es schon.", 409);
    const farben = ok(await db.from("ds_filament").select("id")).map((f: any) => f.id);
    const gewaehlt = (Array.isArray(p.farben) ? p.farben : []).filter((f: string) => farben.includes(f));
    if (!gewaehlt.length) throw new Fehler("Bitte mindestens eine Farbe wählen.");
    const basis = `${env("DS_STORAGE_PUBLIC") || env("SUPABASE_URL")}/storage/v1/object/public/ds-bilder/`;
    const bilder: Record<string, string> = {};
    for (const [k, v] of Object.entries(p.bilder ?? {})) if (["alle", ...farben].includes(k) && typeof v === "string" && (v.startsWith(basis) || /^assets\/bilder\/[\w.-]+$/.test(v))) bilder[k] = v;
    const kategorie = text(p.kategorie, 20) || "sonstiges";
    if (!["technik", "haushalt", "werkstatt", "sonstiges"].includes(kategorie)) throw new Fehler("Bitte eine Kategorie wählen.");
    const datei = p.datei ? text(p.datei, 200) : null;
    if (datei && !/^(produkte|modelle)\/[\w./-]+$/.test(datei)) throw new Fehler("Ungültige Druckdatei.");
    ok(await db.from("ds_produkte").upsert({
      id, name, kurz: text(p.kurz, 160), beschreibung: text(p.beschreibung, 3000), masse: text(p.masse, 80), preis_cent: ganz(p.preis_cent, 1, 500000, "Preis in Cent"), gramm: ganz(p.gramm, 1, 20000, "Filament in Gramm"), minuten: ganz(p.minuten, 1, 20000, "Druckzeit in Minuten"),
      kategorie, farben: gewaehlt, bilder, datei, datei_name: datei ? text(p.datei_name, 100) : null, aktiv: !!p.aktiv, ist_muster: !!p.ist_muster, reihenfolge: ganz(p.reihenfolge ?? 0, 0, 9999, "Reihenfolge"),
    }).select("id"));
    // Wartende Aufträge ohne druckbare Datei bekommen die neue Datei gleich mit.
    if (istDruckbar(datei)) {
      const { data: ps } = await db.from("ds_positionen").select("id, ds_bestellungen!inner(status)").eq("produkt_id", id).eq("ds_bestellungen.status", "bezahlt");
      if (ps?.length) await db.from("ds_auftraege").update({ datei, datei_name: text(p.datei_name, 100) }).in("position_id", ps.map((x) => x.id)).eq("status", "wartet");
    }
    await weiter(); return { ok: true, id };
  },
  async admin_produkt_loeschen({ body }) { ok(await db.from("ds_produkte").delete().eq("id", text(body.id, 60)).select("id")); return { ok: true }; },
  async admin_upload({ body }) {
    const bild = body.art === "bild", bucket = bild ? "ds-bilder" : "ds-dateien";
    const pfad = `produkte/${crypto.randomUUID().slice(0, 8)}-${sichererName(body.name)}`;
    const d = ok(await db.storage.from(bucket).createSignedUploadUrl(pfad));
    return { url: d.signedUrl, pfad, oeffentlich: bild ? db.storage.from(bucket).getPublicUrl(pfad).data.publicUrl : null };
  },
  async admin_einstellungen({ body }) {
    const x = body.einstellungen ?? {}, patch: Record<string, unknown> = {};
    for (const [k, n] of Object.entries({ shop_name: 60, inhaber: 120, anschrift: 300, email: 200, telefon: 60, ust_id: 30, lieferzeit: 60 })) if (k in x) patch[k] = String(x[k] ?? "").trim().slice(0, n) || null;
    for (const k of ["shop_name", "lieferzeit"]) if (k in patch && !patch[k]) throw new Fehler("Shopname und Lieferzeit dürfen nicht leer sein.");
    if (patch.email && !MAIL.test(String(patch.email))) throw new Fehler("Die E-Mail-Adresse ist ungültig.");
    if ("versand_cent" in x) patch.versand_cent = ganz(x.versand_cent, 0, 100000, "Versandkosten in Cent");
    if ("versand_frei_ab_cent" in x) patch.versand_frei_ab_cent = x.versand_frei_ab_cent ? ganz(x.versand_frei_ab_cent, 1, 10000000, "Versandfrei ab (Cent)") : null;
    if (["kleinunternehmer", "regelbesteuert"].includes(x.steuer)) patch.steuer = x.steuer;
    if (["schau", "test", "live"].includes(x.modus)) {
      if (x.modus === "live") { const r = await bereit({ ...(await einst()), ...patch }); if (!r.angaben || !r.paypal_live || !r.email) throw new Fehler("Für echte Verkäufe fehlen noch Schritte unter Einrichtung.", 409); }
      patch.modus = x.modus;
    }
    if (Object.keys(patch).length) ok(await db.from("ds_einstellungen").update(patch).eq("id", 1).select("id"));
    return { ok: true };
  },
  async admin_paypal({ body }) {
    const u = body.umgebung === "live" ? "live" : "sandbox", z = { id: text(body.id, 200), secret: text(body.secret, 200) };
    if (!z.id || !z.secret) throw new Fehler("Bitte Client-ID und Secret eintragen.");
    await ppToken(z, u);
    await geheimSetzen("ds_paypal_" + u, z); return { ok: true };
  },
  async admin_smtp({ body }) {
    const alt = await geheim("ds_smtp");
    const s = { host: text(body.host, 200), port: ganz(body.port, 1, 65535, "Port"), user: text(body.user, 200), pass: String(body.pass || alt?.pass || ""), von: text(body.von, 200), meldung_an: text(body.meldung_an, 200) };
    if (!s.host || !s.user || !s.pass) throw new Fehler("Bitte Server, Benutzer und Passwort eintragen.");
    if ([25, 587].includes(s.port)) throw new Fehler("Port 25 und 587 sind auf dem Server gesperrt. Bitte Port 465 (SSL) nehmen.");
    if (!MAIL.test(s.meldung_an) || (s.von && !MAIL.test(s.von))) throw new Fehler("Bitte gültige E-Mail-Adressen eintragen.");
    await geheimSetzen("ds_smtp", s);
    const f = await mail(s.meldung_an, "E-Mail ist verbunden", rahmen(await einst(), "<h2>Das hat geklappt</h2><p>Neue Bestellungen kommen ab jetzt auch hier an.</p>"));
    if (f) { await geheimSetzen("ds_smtp", alt); throw new Fehler("Der Mailserver hat abgelehnt: " + f, 502); }
    return { ok: true };
  },
  async admin_push_an({ body }) {
    const a = body.abo;
    if (!/^https:\/\//.test(a?.endpoint ?? "") || !a?.keys?.p256dh || !a?.keys?.auth) throw new Fehler("Das Gerät hat keine gültige Anmeldung geliefert.");
    ok(await db.from("ds_push").upsert({ endpoint: a.endpoint, abo: a, geraet: text(body.geraet, 80) }).select("endpoint"));
    return { ok: true };
  },
  async admin_push_test() {
    const n = await push("Probe-Meldung", "Neue Bestellungen kommen ab jetzt so bei dir an.", `${SITE}/admin/`);
    if (!n) throw new Fehler("Kein Gerät hat die Meldung angenommen. Bitte Meldungen neu einschalten.", 502);
    return { ok: true, geraete: n };
  },
  async admin_agent() { const k = zufall(); ok(await db.from("ds_einstellungen").update({ agent_hash: await sha(k) }).eq("id", 1).select("id")); return { schluessel: k }; },
  async admin_schluessel_neu() { const k = zufall(); ok(await db.from("ds_einstellungen").update({ admin_hash: await sha(k) }).eq("id", 1).select("id")); return { schluessel: k }; },
  async admin_test_loeschen() {
    const d = ok(await db.from("ds_bestellungen").delete().eq("ist_test", true).select("id"));
    await rpc("ds_platte_frei", { p_drucker: "virtuell" }); return { geloescht: d.length };
  },
};

const agent: Record<string, (c: Ctx) => Promise<unknown>> = {
  // Alle paar Sekunden: Lebenszeichen, laufenden oder nächsten Auftrag liefern
  async agent_abholen({ body }) {
    const sim = body.treiber === "simulation", d = sim ? "virtuell" : "haupt";
    ok(await db.from("ds_drucker").update({ treiber: text(body.treiber, 30), zustand: text(body.zustand, 30), meldung: text(body.meldung, 200) || null, letzter_kontakt: new Date().toISOString(), offline_gemeldet: false }).eq("id", d).select("id"));
    let { data: a } = await db.from("ds_auftraege").select("*").eq("drucker_id", d).eq("status", "druckt").maybeSingle();
    const neu = !a;
    if (!a && body.bereit) {
      a = (await rpc("ds_druck_holen", { p_drucker: d }))[0] ?? null;
      if (a?.echt) { const { data: f } = await db.from("ds_filament").select("gramm_rest").eq("id", a.farbe).single(); if (f) await filamentWarnung(a.farbe, f.gramm_rest + a.gramm); }
    }
    if (!a) return { auftrag: null };
    const { data: f } = await db.from("ds_filament").select("platz").eq("id", a.farbe).maybeSingle();
    let url: string | null = null;
    if (a.datei?.startsWith("modelle/")) url = `${SITE}/${a.datei}`;
    else if (a.datei) url = ok(await db.storage.from("ds-dateien").createSignedUrl(a.datei, 3600)).signedUrl;
    return { auftrag: { id: a.id, name: a.name, farbe: a.farbe_name, platz: f?.platz ?? 1, datei_name: a.datei_name, url, neu } };
  },
  async agent_melden({ body }) {
    const d = body.treiber === "simulation" ? "virtuell" : "haupt";
    const status = ["druckt", "gedruckt", "fehler"].includes(body.status) ? body.status : null;
    if (!status) throw new Fehler("Status unbekannt.");
    await db.from("ds_drucker").update({ letzter_kontakt: new Date().toISOString(), zustand: text(body.zustand, 30) }).eq("id", d);
    const [a] = await rpc("ds_druck_melden", { p_id: ganz(body.id, 1, 1e12, "Auftrag"), p_drucker: d, p_status: status, p_fortschritt: Math.round(Number(body.fortschritt) || 0), p_text: text(body.text, 300), p_begonnen: body.begonnen !== false });
    if (a?.status === "gedruckt") await nachDruck(a);
    if (a?.status === "fehler") await melden(`Druck gestoppt: ${a.name} in ${a.farbe_name}`, a.fehler || "Bitte am Drucker nachsehen.", a.bestellung_id);
    return { ok: true, geaendert: !!a };
  },
};

async function cron() {
  await weiter();
  const { data: offen } = await db.from("ds_bestellungen").select("*").eq("status", "offen").not("paypal_order_id", "is", null).lt("erstellt_am", new Date(Date.now() - 180e3).toISOString()).limit(20);
  for (const b of offen ?? []) await abschliessen(b).catch((x) => console.error("Zahlung", b.nummer, x.message));
  const seit = new Date(Date.now() - 600e3).toISOString();
  const { count } = await db.from("ds_auftraege").select("id", { count: "exact", head: true }).eq("echt", true).in("status", ["wartet", "druckt"]);
  if (count) {
    const weg = ok(await db.from("ds_drucker").update({ offline_gemeldet: true }).eq("id", "haupt").eq("offline_gemeldet", false).lt("letzter_kontakt", seit).select("id"));
    if (weg.length) await melden("Drucker nicht erreichbar", `Seit 10 Minuten kein Kontakt zum Druck-Programm, ${count} ${count === 1 ? "Auftrag ist" : "Aufträge sind"} offen.`);
  }
  return { ok: true };
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: cors });
  try {
    const url = new URL(req.url);
    const body = req.method === "POST" ? await req.json().catch(() => ({})) : Object.fromEntries(url.searchParams);
    const aktion = String(body.aktion ?? "");
    const ctx: Ctx = { body, ip: (await sha("ds" + (req.headers.get("cf-connecting-ip") ?? req.headers.get("x-forwarded-for") ?? "").split(",")[0].trim())).slice(0, 24) };
    if (Object.hasOwn(kunde, aktion)) return json(await kunde[aktion](ctx));
    if (req.method !== "POST") throw new Fehler("Unbekannte Aktion.", 404);
    const e = await einst(), h = await sha(String(body.schluessel ?? ""));
    if (Object.hasOwn(admin, aktion)) { if (h !== e.admin_hash) throw new Fehler("Der Schlüssel stimmt nicht.", 401); return json(await admin[aktion](ctx)); }
    if (Object.hasOwn(agent, aktion)) { if (!e.agent_hash || h !== e.agent_hash) throw new Fehler("Der Drucker-Schlüssel stimmt nicht.", 401); return json(await agent[aktion](ctx)); }
    if (aktion === "cron") { if (body.schluessel !== e.cron_schluessel) throw new Fehler("Nicht berechtigt.", 401); return json(await cron()); }
    throw new Fehler("Unbekannte Aktion.", 404);
  } catch (x) {
    if (x instanceof Fehler) return json({ fehler: x.message }, x.status);
    console.error(x);
    return json({ fehler: "Auf dem Server ist etwas schiefgegangen. Bitte versuche es noch einmal." }, 500);
  }
});
