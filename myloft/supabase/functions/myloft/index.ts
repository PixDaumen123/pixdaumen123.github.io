// MY Loft – Buchungs-API (Supabase Edge Function)
// Secrets: PAYPAL_CLIENT_ID, PAYPAL_SECRET, PAYPAL_ENV (sandbox|live),
//          SMTP_HOST, SMTP_PORT, SMTP_USER, SMTP_PASS, MAIL_FROM, OWNER_EMAIL, SITE_URL (optional)
// VAPID-Keys, Admin-/Cron-Key, Pakete, Türcode und Rechnungsangaben (biz_*, vat_mode) liegen in ml_settings.
// Rechnungen: Tabelle ml_invoices (unveränderbar, fortlaufende Nummer je Jahr), PDFs im privaten Bucket ml-invoices.
import { createClient } from "npm:@supabase/supabase-js@2.45.4";
import nodemailer from "npm:nodemailer@6.9.16";
import webpush from "npm:web-push@3.6.7";
import { Buffer } from "node:buffer";
import { renderInvoicePdf } from "./invoice.ts";

const env = (k: string) => Deno.env.get(k) ?? "";
const db = createClient(env("SUPABASE_URL"), env("SUPABASE_SERVICE_ROLE_KEY"), { auth: { persistSession: false } });
const TZ = "Europe/Berlin";
const SITE = env("SITE_URL") || "https://pixdaumen123.github.io/myloft";
const FN_URL = `${env("SUPABASE_URL")}/functions/v1/myloft`;
const PP_BASE = env("PAYPAL_ENV") === "live" ? "https://api-m.paypal.com" : "https://api-m.sandbox.paypal.com";
const HOLD_MIN = 15;

const cors = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "GET, POST, OPTIONS",
};
const json = (d: unknown, s = 200) => new Response(JSON.stringify(d), { status: s, headers: { ...cors, "Content-Type": "application/json" } });
const err = (m: string, s = 400) => json({ error: m }, s);

// ---------- Zeit (Europe/Berlin) ----------
function tzOffsetMin(d: Date): number {
  const p = Object.fromEntries(new Intl.DateTimeFormat("en-US", { timeZone: TZ, hourCycle: "h23", year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit", second: "2-digit" }).formatToParts(d).map((x) => [x.type, x.value]));
  const asUTC = Date.UTC(+p.year, +p.month - 1, +p.day, +p.hour, +p.minute, +p.second);
  return Math.round((asUTC - d.getTime()) / 60000);
}
function localToUtc(date: string, minutes: number): Date {
  const [y, m, d] = date.split("-").map(Number);
  const guess = new Date(Date.UTC(y, m - 1, d, 0, minutes));
  const off = tzOffsetMin(guess);
  const res = new Date(guess.getTime() - off * 60000);
  const off2 = tzOffsetMin(res);
  return off2 === off ? res : new Date(guess.getTime() - off2 * 60000);
}
const fmt = (d: string | Date, o: Intl.DateTimeFormatOptions) => new Intl.DateTimeFormat("de-DE", { timeZone: TZ, ...o }).format(new Date(d));
const fmtDate = (d: string | Date) => fmt(d, { weekday: "long", day: "2-digit", month: "long", year: "numeric" });
const fmtTime = (d: string | Date) => fmt(d, { hour: "2-digit", minute: "2-digit" });
const eur = (c: number) => (c / 100).toFixed(2).replace(".", ",") + " €";
const whenOf = (b: any) => `${fmtDate(b.starts_at)}, ${fmtTime(b.starts_at)}–${fmtTime(b.ends_at)} Uhr`;

type Pkg = { key: string; label: string; minutes: number | null; price_cents: number };
async function settings() {
  const { data, error } = await db.from("ml_settings").select("*").eq("id", 1).single();
  if (error) throw error;
  return data;
}
const pkgMinutes = (p: Pkg, s: any) => p.minutes ?? (s.close_hour - s.open_hour) * 60;
const esc = (s: unknown) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]!));

// ---------- PayPal ----------
async function ppToken() {
  const r = await fetch(`${PP_BASE}/v1/oauth2/token`, {
    method: "POST",
    headers: { Authorization: "Basic " + btoa(`${env("PAYPAL_CLIENT_ID")}:${env("PAYPAL_SECRET")}`), "Content-Type": "application/x-www-form-urlencoded" },
    body: "grant_type=client_credentials",
  });
  if (!r.ok) throw new Error("PayPal-Auth fehlgeschlagen");
  return (await r.json()).access_token as string;
}
async function pp(path: string, body?: unknown, idem?: string) {
  const t = await ppToken();
  const r = await fetch(`${PP_BASE}${path}`, {
    method: "POST",
    headers: { Authorization: `Bearer ${t}`, "Content-Type": "application/json", ...(idem ? { "PayPal-Request-Id": idem } : {}) },
    body: body ? JSON.stringify(body) : undefined,
  });
  const d = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error(d?.details?.[0]?.issue || d?.message || "PayPal-Fehler");
  return d;
}

// ---------- Benachrichtigungen ----------
type Att = { filename: string; content: Uint8Array | string; contentType?: string };
async function mail(to: string, subject: string, html: string, ics?: string, attachments: Att[] = []): Promise<boolean> {
  if (!env("SMTP_HOST") || !to) { console.log("Mail übersprungen:", subject); return false; }
  const port = Number(env("SMTP_PORT") || 465);
  const t = nodemailer.createTransport({ host: env("SMTP_HOST"), port, secure: port === 465, auth: { user: env("SMTP_USER"), pass: env("SMTP_PASS") } });
  return await t.sendMail({
    from: env("MAIL_FROM") || `MYLOFT Studio <${env("SMTP_USER")}>`, to, subject,
    html: `<div style="font-family:Helvetica,Arial,sans-serif;color:#141414;max-width:560px">${html}<p style="color:#888;font-size:12px;margin-top:32px">MYLOFT Studio · Creative Studio · Frankfurt am Main</p></div>`,
    ...(ics ? { icalEvent: { method: "PUBLISH", content: ics } } : {}),
    attachments: attachments.map((a) => ({ filename: a.filename, contentType: a.contentType, content: typeof a.content === "string" ? a.content : Buffer.from(a.content) })),
  }).then(() => true).catch((e: Error) => { console.error("Mail-Fehler", e.message); return false; });
}
async function push(title: string, body: string, url: string) {
  const st = await settings();
  if (!st.vapid_private) return;
  webpush.setVapidDetails("mailto:" + (env("OWNER_EMAIL") || "info@myloft.studio"), st.vapid_public, st.vapid_private);
  const { data } = await db.from("ml_push_subscriptions").select("*");
  for (const s of data ?? []) {
    try { await webpush.sendNotification(s.subscription, JSON.stringify({ title, body, url })); }
    catch (e) { if ([404, 410].includes((e as { statusCode?: number }).statusCode ?? 0)) await db.from("ml_push_subscriptions").delete().eq("endpoint", s.endpoint); }
  }
}
function icsEvent(b: any) {
  const d = (x: string) => new Date(x).toISOString().replace(/[-:]/g, "").replace(/\.\d{3}/, "");
  const e = (s: string) => String(s ?? "").replace(/[\\;,]/g, (c) => "\\" + c).replace(/\n/g, "\\n");
  return [
    "BEGIN:VEVENT", `UID:${b.id}@myloft`, `DTSTAMP:${d(b.created_at)}`, `DTSTART:${d(b.starts_at)}`, `DTEND:${d(b.ends_at)}`,
    `SUMMARY:${e("MYLOFT – " + b.customer_name)}`,
    `DESCRIPTION:${e(`${b.customer_name}\n${b.customer_email}\n${b.customer_phone ?? ""}\nPaket: ${b.package_key ?? "-"}\nPersonen: ${b.persons ?? "-"}\nZweck: ${b.purpose ?? "-"}\nNotiz: ${b.note ?? "-"}\nBetrag: ${eur(b.amount_cents)}\nCode gesendet: ${b.access_sent_at ? "ja" : "nein"}`)}`,
    "LOCATION:MYLOFT Studio", "END:VEVENT",
  ].join("\r\n");
}
const wrapIcs = (events: string[], name = "MYLOFT Buchungen") =>
  ["BEGIN:VCALENDAR", "VERSION:2.0", "PRODID:-//MYLOFT//Booking//DE", "CALSCALE:GREGORIAN", `X-WR-CALNAME:${name}`, "X-PUBLISHED-TTL:PT15M", "REFRESH-INTERVAL;VALUE=DURATION:PT15M", ...events, "END:VCALENDAR"].join("\r\n");

// Türcode an Kunden senden (Code der Buchung, sonst Standard-Code)
async function sendAccess(id: string, code?: string | null) {
  const s = await settings();
  const { data: b } = await db.from("ml_bookings").select("*").eq("id", id).single();
  if (!b || b.status !== "paid") throw new Error("Buchung nicht bezahlt oder nicht gefunden.");
  const c = (code ?? "").trim() || b.access_code || s.door_code;
  if (!c) throw new Error("Bitte zuerst einen Türcode eintragen.");
  await db.from("ml_bookings").update({ access_code: c, access_sent_at: new Date().toISOString() }).eq("id", id);
  await mail(b.customer_email, "Dein Türcode für das MYLOFT Studio",
    `<h2>Hallo ${esc(b.customer_name)},</h2><p>bald geht's los. Hier ist dein Türcode für <b>${whenOf(b)}</b>:</p>
     <p style="font-size:30px;letter-spacing:8px;font-weight:bold;background:#eef1ee;padding:18px;text-align:center">${esc(c)}</p>
     <p>Der Code funktioniert in deinem gebuchten Zeitraum.</p>
     ${s.biz_address ? `<p><b>Adresse:</b><br>${esc(s.biz_address).replace(/\n/g, "<br>")}<br><a href="https://maps.google.com/?q=${encodeURIComponent(String(s.biz_address).replace(/\n/g, ", "))}">In Google Maps öffnen</a></p>` : ""}
     ${s.access_note ? `<p>${esc(s.access_note).replace(/\n/g, "<br>")}</p>` : ""}
     <p>Fragen vor Ort? WhatsApp: <a href="https://wa.me/4915116519699">+49 151 16519699</a></p><p>Deine Buchung: <a href="${SITE}/buchung/?t=${b.customer_token}">ansehen</a></p>`);
  await push("Code gesendet", `${b.customer_name} · ${whenOf(b)}`, `${SITE}/admin/#${b.id}`);
  return b;
}
// Prüft eine Buchung: liegt sie im Code-Fenster (z. B. 24 h vorher)? Dann Code senden oder dich erinnern.
async function processAccess(b: any, s: any) {
  if (b.status !== "paid" || b.access_sent_at) return;
  const start = new Date(b.starts_at).getTime();
  if (start - Date.now() > s.code_lead_hours * 3600e3 || new Date(b.ends_at).getTime() < Date.now()) return;
  if (b.access_code || s.door_code) { await sendAccess(b.id); return; }
  if (b.reminder_sent_at) return;
  await db.from("ml_bookings").update({ reminder_sent_at: new Date().toISOString() }).eq("id", b.id);
  await Promise.all([
    push("Türcode senden", `${b.customer_name} · ${whenOf(b)}`, `${SITE}/admin/#${b.id}`),
    mail(env("OWNER_EMAIL"), `Türcode senden: ${b.customer_name}, ${whenOf(b)}`,
      `<p>Für die Buchung von <b>${esc(b.customer_name)}</b> (${whenOf(b)}) ist noch kein Türcode hinterlegt.</p>
       <p><a href="${SITE}/admin/#${b.id}" style="display:inline-block;background:#2f4a3a;color:#fff;padding:14px 22px;text-decoration:none;border-radius:4px">Code eintragen &amp; senden</a></p>`),
  ]);
}

// ---------- Rechnungen ----------
const sellerOf = (s: any) => ({ name: s.biz_name || "MYLOFT Studio", owner: s.biz_owner, address: s.biz_address, email: s.biz_email || null, phone: s.biz_phone, tax_no: s.biz_tax_no, vat_id: s.biz_vat_id, bank: s.biz_bank });
const sellerComplete = (s: any) => !!(s.biz_owner && s.biz_address && (s.biz_tax_no || s.biz_vat_id));
const pkgLabel = (s: any, key: string | null) => ((s.packages ?? []) as Pkg[]).find((p) => p.key === key)?.label ?? "";
const monthKey = (d: Date) => fmt(d, { year: "numeric", month: "2-digit" }).split(".").reverse().join("-"); // YYYY-MM (Berlin)

// Erstellt Rechnung oder Stornorechnung. Nummer + Datensatz entstehen in einer DB-Transaktion (keine Lücken).
async function issueInvoice(b: any, s: any, kind: "rechnung" | "storno" = "rechnung", amount?: number, refInv?: any, paymentRef?: string | null) {
  if (kind === "rechnung") {
    const { data: ex } = await db.from("ml_invoices").select("*").eq("booking_id", b.id).eq("kind", "rechnung").maybeSingle();
    if (ex) return ex;
  }
  if (!b.is_test && !sellerComplete(s)) return null; // Rechnungsangaben fehlen: Cron holt das nach
  const series = `${b.is_test ? "TEST" : (s.invoice_prefix || "ML")}-${fmt(new Date(), { year: "numeric" })}`;
  const gross = amount ?? b.amount_cents;
  const reg = s.vat_mode === "regelbesteuert";
  const net = reg ? Math.round(gross / (1 + Number(s.vat_rate) / 100)) : gross;
  const studio = s.biz_name || "MYLOFT Studio";
  const description = kind === "storno"
    ? `Erstattung nach Stornierung: Studiomiete ${studio}, Paket ${pkgLabel(s, b.package_key)}`
    : `Studiomiete ${studio}, Paket ${pkgLabel(s, b.package_key)}${b.purpose ? ` (${b.purpose})` : ""}${b.persons ? `, ${b.persons} Pers.` : ""}`;
  const { data, error } = await db.rpc("ml_create_invoice", {
    p_series: series,
    p: {
      kind, is_test: !!b.is_test, booking_id: b.id, ref_invoice_id: refInv?.id ?? "", service_from: b.starts_at, service_to: b.ends_at,
      customer_name: b.customer_name, customer_email: b.customer_email, customer_address: b.billing_address ?? null, description,
      net_cents: net, vat_cents: gross - net, gross_cents: gross, vat_rate: reg ? Number(s.vat_rate) : 0, vat_mode: s.vat_mode,
      seller: sellerOf(s), payment_ref: paymentRef ?? b.paypal_capture_id ?? null,
    },
  });
  if (error) {
    if (kind === "rechnung") { const { data: ex } = await db.from("ml_invoices").select("*").eq("booking_id", b.id).eq("kind", "rechnung").maybeSingle(); if (ex) return ex; }
    throw new Error("Rechnung: " + error.message);
  }
  return data;
}
// PDF laden (Archiv) oder einmalig erzeugen und archivieren
async function invoicePdf(inv: any): Promise<Uint8Array> {
  if (inv.pdf_path) {
    const { data } = await db.storage.from("ml-invoices").download(inv.pdf_path);
    if (data) return new Uint8Array(await data.arrayBuffer());
  }
  let ref_number: string | null = null;
  if (inv.ref_invoice_id) { const { data } = await db.from("ml_invoices").select("number").eq("id", inv.ref_invoice_id).single(); ref_number = data?.number ?? null; }
  const bytes = await renderInvoicePdf({ ...inv, ref_number }, SITE);
  if (!inv.pdf_path) {
    const path = `${inv.is_test ? "test" : fmt(inv.issued_at, { year: "numeric" })}/${inv.number}.pdf`;
    const up = await db.storage.from("ml-invoices").upload(path, bytes, { contentType: "application/pdf", upsert: inv.is_test });
    if (!up.error) await db.from("ml_invoices").update({ pdf_path: path }).eq("id", inv.id);
    else console.error("PDF-Archiv", up.error.message);
  }
  return bytes;
}
const pdfAtt = async (inv: any): Promise<Att[]> => inv ? [{ filename: `${inv.kind === "storno" ? "Stornorechnung" : "Rechnung"}_${inv.number}.pdf`, content: await invoicePdf(inv), contentType: "application/pdf" }] : [];
const markSent = (inv: any, ok: boolean) => inv && ok ? db.from("ml_invoices").update({ sent_at: new Date().toISOString() }).eq("id", inv.id) : null;

// Alles, was nach erfolgreicher Zahlung passiert (auch für Test-Buchungen)
async function afterPaid(upd: any, s: any) {
  const when = whenOf(upd);
  const label = pkgLabel(s, upd.package_key);
  const inv = await issueInvoice(upd, s).catch((e) => { console.error(e); return null; });
  const att = await pdfAtt(inv).catch((e) => { console.error(e); return [] as Att[]; });
  const test = upd.is_test ? "[TEST] " : "";
  const [, , ok] = await Promise.all([
    push(`${test}Neue Buchung`, `${upd.customer_name} · ${label} · ${when}`, `${SITE}/admin/#${upd.id}`),
    mail(env("OWNER_EMAIL"), `${test}Neue Buchung: ${when}`,
      `<h2>Neue Buchung</h2><p><b>${esc(upd.customer_name)}</b><br>${esc(upd.customer_email)}<br>${esc(upd.customer_phone)}</p>
       <p>${when}<br>Paket: ${esc(label || "-")} · Personen: ${esc(upd.persons ?? "-")} · Zweck: ${esc(upd.purpose ?? "-")}<br>Notiz: ${esc(upd.note ?? "-")}<br>Bezahlt: ${eur(upd.amount_cents)}${inv ? `<br>Rechnung: ${esc(inv.number)}` : "<br><b>Rechnung noch offen: Rechnungsangaben im Admin ergänzen.</b>"}</p>
       <p><a href="${SITE}/admin/#${upd.id}" style="display:inline-block;background:#2f4a3a;color:#fff;padding:14px 22px;text-decoration:none">In der App öffnen</a></p>`, undefined, att),
    mail(upd.customer_email, `${test}Buchungsbestätigung MYLOFT Studio`,
      `<h2>Danke, ${esc(upd.customer_name)}!</h2><p>Deine Buchung ist bestätigt:</p><p><b>${when}</b><br>Paket: ${esc(label)}<br>Betrag: ${eur(upd.amount_cents)} (bezahlt)</p>
       ${inv ? `<p>Deine Rechnung ${esc(inv.number)} hängt als PDF an.</p>` : "<p>Deine Rechnung schicken wir dir in Kürze separat.</p>"}
       <p>Deinen <b>Türcode und die Adresse bekommst du einen Tag vor deinem Termin</b> per E-Mail.</p>
       <p><b>Stornierung:</b> bis 72 Std. vorher kostenlos, 72 bis 24 Std. vorher 50 %, danach oder bei Nichterscheinen 100 %. Dir bleibt der Nachweis eines geringeren Schadens gestattet. Ein gesetzliches Widerrufsrecht besteht nach § 312g Abs. 2 Nr. 9 BGB nicht.</p>
       <p><a href="${SITE}/buchung/?t=${upd.customer_token}">Buchung ansehen, Rechnung laden oder stornieren</a> · <a href="${SITE}/agb.html">AGB</a></p>`,
      wrapIcs([icsEvent(upd)], "MYLOFT Studio"), att),
  ]);
  await markSent(inv, ok);
  await processAccess(upd, s).catch((e) => console.error(e));
}

// Rechnungen nachholen, die wegen fehlender Angaben oder Fehlern nicht erstellt wurden
async function ensureInvoices(s: any) {
  if (!sellerComplete(s)) return 0;
  const { data: paid } = await db.from("ml_bookings").select("*").in("status", ["paid", "cancelled"]).eq("is_test", false).not("paypal_capture_id", "is", null).gt("created_at", new Date(Date.now() - 400 * 86400e3).toISOString());
  if (!paid?.length) return 0;
  const { data: have } = await db.from("ml_invoices").select("booking_id").eq("kind", "rechnung").in("booking_id", paid.map((b) => b.id));
  const done = new Set((have ?? []).map((x) => x.booking_id));
  let n = 0;
  for (const b of paid.filter((x) => !done.has(x.id))) {
    const inv = await issueInvoice(b, s).catch((e) => { console.error(e); return null; });
    if (!inv) continue;
    n++;
    const ok = await mail(b.customer_email, `Deine Rechnung ${inv.number} – MYLOFT Studio`, `<p>Hallo ${esc(b.customer_name)},</p><p>anbei deine Rechnung für ${whenOf(b)}.</p>`, undefined, await pdfAtt(inv));
    await markSent(inv, ok);
    if (b.status === "cancelled" && b.refunded_cents > 0) await issueInvoice(b, s, "storno", b.refunded_cents, inv).catch((e) => console.error(e));
  }
  return n;
}

const csvCell = (v: unknown) => { const t = String(v ?? ""); return /[;"\n]/.test(t) ? `"${t.replace(/"/g, '""')}"` : t; };
const csvMoney = (c: number) => (c / 100).toFixed(2).replace(".", ",");
async function invoicesOfMonth(month: string, tests = false) {
  const [y, m] = month.split("-").map(Number);
  const from = localToUtc(`${y}-${String(m).padStart(2, "0")}-01`, 0);
  const nx = m === 12 ? `${y + 1}-01-01` : `${y}-${String(m + 1).padStart(2, "0")}-01`;
  const to = localToUtc(nx, 0);
  let q = db.from("ml_invoices").select("*").gte("issued_at", from.toISOString()).lt("issued_at", to.toISOString()).order("issued_at");
  if (!tests) q = q.eq("is_test", false);
  const { data } = await q;
  return data ?? [];
}
function invoicesCsv(list: any[]) {
  const head = ["Rechnungsnummer", "Art", "Rechnungsdatum", "Leistungsdatum", "Kunde", "E-Mail", "Beschreibung", "Netto", "USt-Satz", "USt", "Brutto", "Zahlungsreferenz", "Bezug"];
  const byId = new Map(list.map((i) => [i.id, i.number]));
  const rows = list.map((i) => {
    const sg = i.kind === "storno" ? -1 : 1;
    return [i.number, i.kind === "storno" ? "Stornorechnung" : "Rechnung", fmt(i.issued_at, { day: "2-digit", month: "2-digit", year: "numeric" }), fmt(i.service_from, { day: "2-digit", month: "2-digit", year: "numeric" }),
      i.customer_name, i.customer_email, i.description, csvMoney(sg * i.net_cents), String(i.vat_rate).replace(".", ","), csvMoney(sg * i.vat_cents), csvMoney(sg * i.gross_cents), i.payment_ref, byId.get(i.ref_invoice_id) ?? ""].map(csvCell).join(";");
  });
  return "\uFEFF" + [head.join(";"), ...rows].join("\r\n");
}
const sumOf = (list: any[]) => list.reduce((a, i) => { const sg = i.kind === "storno" ? -1 : 1; a.net += sg * i.net_cents; a.vat += sg * i.vat_cents; a.gross += sg * i.gross_cents; a.count++; return a; }, { net: 0, vat: 0, gross: 0, count: 0 });

// Monatsbericht an dich (am 1. des Monats für den Vormonat, mit CSV)
async function monthlyReport(s: any) {
  const now = new Date();
  const cur = monthKey(now);
  const [y, m] = cur.split("-").map(Number);
  const prev = m === 1 ? `${y - 1}-12` : `${y}-${String(m - 1).padStart(2, "0")}`;
  if (s.report_sent_month === prev || !env("OWNER_EMAIL")) return false;
  const list = await invoicesOfMonth(prev);
  const sum = sumOf(list);
  const { data: bk } = await db.from("ml_bookings").select("status").eq("is_test", false).gte("starts_at", localToUtc(prev + "-01", 0).toISOString()).lt("starts_at", localToUtc(cur + "-01", 0).toISOString());
  const nPaid = (bk ?? []).filter((b) => b.status === "paid").length, nCanc = (bk ?? []).filter((b) => b.status === "cancelled").length;
  const ok = await mail(env("OWNER_EMAIL"), `Monatsbericht ${prev}: ${eur(sum.gross)} Umsatz`,
    `<h2>Monatsbericht ${prev}</h2><p>Termine: ${nPaid} stattgefunden, ${nCanc} storniert.<br>Rechnungen: ${sum.count}<br>Umsatz brutto: <b>${eur(sum.gross)}</b>${s.vat_mode === "regelbesteuert" ? `<br>davon USt: ${eur(sum.vat)}<br>netto: ${eur(sum.net)}` : ""}</p>
     <p>Die CSV-Liste hängt an (für Steuerbüro oder Buchhaltung). Alle PDFs findest du im Admin unter Rechnungen.</p>`, undefined,
    [{ filename: `MYLOFT_Rechnungen_${prev}.csv`, content: invoicesCsv(list), contentType: "text/csv; charset=utf-8" }]);
  if (ok) await db.from("ml_settings").update({ report_sent_month: prev }).eq("id", 1);
  return ok;
}

// Danke-Mail nach dem Termin
async function thanksMails() {
  const { data } = await db.from("ml_bookings").select("*").eq("status", "paid").is("thanks_sent_at", null)
    .lt("ends_at", new Date(Date.now() - 3600e3).toISOString()).gt("ends_at", new Date(Date.now() - 3 * 86400e3).toISOString());
  for (const b of data ?? []) {
    await db.from("ml_bookings").update({ thanks_sent_at: new Date().toISOString() }).eq("id", b.id);
    await mail(b.customer_email, "Danke für deinen Besuch im MYLOFT Studio",
      `<p>Hallo ${esc(b.customer_name)},</p><p>danke, dass du bei uns warst. Wir hoffen, die Aufnahmen sind richtig gut geworden.</p>
       <p>Wenn du magst, markiere uns auf Instagram mit <a href="https://www.instagram.com/my.loftstudio/">@my.loftstudio</a>, wir teilen gerne.</p>
       <p>Bis zum nächsten Mal: <a href="${SITE}/#buchen">neuen Termin buchen</a></p>`);
  }
  return data?.length ?? 0;
}

// ---------- Handler ----------
Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: cors });
  const url = new URL(req.url);
  const body = req.method === "POST" ? await req.json().catch(() => ({})) : {};
  const action = url.searchParams.get("action") || body.action;
  try {
    await db.rpc("ml_expire_holds");
    const s = await settings();
    const isAdmin = (k?: string | null) => !!k && k === s.admin_key;
    const pkgs: Pkg[] = s.packages ?? [];

    switch (action) {
      case "config":
        return json({
          packages: pkgs.map((p) => ({ ...p, minutes: pkgMinutes(p, s), full_day: p.minutes == null })),
          open_hour: s.open_hour, close_hour: s.close_hour, lead_hours: s.lead_hours, horizon_days: s.horizon_days, code_lead_hours: s.code_lead_hours,
          paypal_client_id: env("PAYPAL_CLIENT_ID") || null, currency: "EUR",
        });

      case "availability": {
        const date = url.searchParams.get("date") || "";
        if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) return err("Datum ungültig");
        const from = localToUtc(date, 0), to = localToUtc(date, 24 * 60);
        const { data } = await db.from("ml_bookings").select("starts_at,ends_at").in("status", ["pending", "paid"]).lt("starts_at", to.toISOString()).gt("ends_at", from.toISOString());
        return json({ busy: data ?? [], open_from: localToUtc(date, s.open_hour * 60), open_to: localToUtc(date, s.close_hour * 60), earliest: new Date(Date.now() + s.lead_hours * 3600e3) });
      }

      case "create": {
        const { date, package_key, name, email, phone, persons, purpose, note, accepted_terms, accepted_no_withdrawal } = body;
        if (!env("PAYPAL_CLIENT_ID")) return err("Online-Zahlung ist noch nicht aktiv.");
        if (!accepted_terms || !accepted_no_withdrawal) return err("Bitte AGB und Stornobedingungen bestätigen.");
        if (!name || !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email || "")) return err("Name und gültige E-Mail erforderlich.");
        if (!/^\d{4}-\d{2}-\d{2}$/.test(date || "")) return err("Datum ungültig.");
        const pkg = pkgs.find((p) => p.key === package_key);
        if (!pkg) return err("Bitte ein Paket wählen.");
        const mins = pkgMinutes(pkg, s);
        const sm = pkg.minutes == null ? s.open_hour * 60 : Number(body.start_min);
        if (!(sm >= s.open_hour * 60 && sm + mins <= s.close_hour * 60 && sm % 30 === 0)) return err("Uhrzeit außerhalb der Buchungszeiten.");
        const start = localToUtc(date, sm), end = localToUtc(date, sm + mins);
        if (start.getTime() < Date.now() + s.lead_hours * 3600e3) return err("Dieser Termin ist zu kurzfristig.");
        if (start.getTime() > Date.now() + s.horizon_days * 86400e3) return err("Dieser Termin liegt zu weit in der Zukunft.");
        const amount = pkg.price_cents;
        const { data: b, error } = await db.from("ml_bookings").insert({
          starts_at: start.toISOString(), ends_at: end.toISOString(), hold_until: new Date(Date.now() + HOLD_MIN * 60e3).toISOString(),
          customer_name: String(name).slice(0, 120), customer_email: String(email).slice(0, 200), customer_phone: phone ? String(phone).slice(0, 40) : null,
          persons: persons ? Number(persons) : null, purpose: purpose ? String(purpose).slice(0, 80) : null, note: note ? String(note).slice(0, 1000) : null,
          amount_cents: amount, package_key: pkg.key, billing_address: body.address ? String(body.address).slice(0, 300) : null,
        }).select().single();
        if (error) return err(error.code === "23P01" ? "Der Slot wurde gerade vergeben. Bitte wähle eine andere Zeit." : "Buchung fehlgeschlagen.", 409);
        try {
          const order = await pp("/v2/checkout/orders", {
            intent: "CAPTURE",
            purchase_units: [{ reference_id: b.id, custom_id: b.id, description: `MYLOFT Studio ${pkg.label} ${fmtDate(start)} ${fmtTime(start)}–${fmtTime(end)}`.slice(0, 127), amount: { currency_code: "EUR", value: (amount / 100).toFixed(2) } }],
            application_context: { brand_name: "MYLOFT Studio", shipping_preference: "NO_SHIPPING", user_action: "PAY_NOW" },
          }, b.id);
          await db.from("ml_bookings").update({ paypal_order_id: order.id }).eq("id", b.id);
          return json({ orderID: order.id });
        } catch (e) {
          await db.from("ml_bookings").update({ status: "expired" }).eq("id", b.id);
          throw e;
        }
      }

      case "capture": {
        const { orderID } = body;
        const { data: b } = await db.from("ml_bookings").select("*").eq("paypal_order_id", orderID).single();
        if (!b) return err("Buchung nicht gefunden.", 404);
        if (b.status === "paid") return json({ token: b.customer_token });
        const cap = await pp(`/v2/checkout/orders/${orderID}/capture`, undefined, "cap-" + b.id);
        const c = cap?.purchase_units?.[0]?.payments?.captures?.[0];
        if (cap.status !== "COMPLETED" || !c) return err("Zahlung nicht abgeschlossen.");
        const { data: upd, error } = await db.from("ml_bookings").update({ status: "paid", paypal_capture_id: c.id, hold_until: null }).eq("id", b.id).select().single();
        if (error) {
          await pp(`/v2/payments/captures/${c.id}/refund`, {}, "ref-full-" + b.id).catch(() => {});
          return err("Der Slot ist leider nicht mehr frei. Deine Zahlung wurde vollständig erstattet.", 409);
        }
        await afterPaid(upd, s);
        return json({ token: upd.customer_token });
      }

      case "booking": {
        const t = url.searchParams.get("t");
        const { data: b } = await db.from("ml_bookings").select("*").eq("customer_token", t).single();
        if (!b || !["paid", "cancelled"].includes(b.status)) return err("Buchung nicht gefunden.", 404);
        const h = (new Date(b.starts_at).getTime() - Date.now()) / 3600e3;
        const pkg = pkgs.find((p) => p.key === b.package_key);
        return json({
          status: b.status, starts_at: b.starts_at, ends_at: b.ends_at, name: b.customer_name, amount_cents: b.amount_cents, package: pkg?.label ?? null,
          refunded_cents: b.refunded_cents, access_sent: !!b.access_sent_at, code_lead_hours: s.code_lead_hours,
          refund_if_cancel_now: b.status === "paid" ? (h >= 72 ? b.amount_cents : h >= 24 ? Math.round(b.amount_cents / 2) : 0) : 0,
          can_cancel: b.status === "paid" && h > 0, is_test: b.is_test,
          invoices: ((await db.from("ml_invoices").select("id,number,kind,gross_cents,issued_at").eq("booking_id", b.id).order("issued_at")).data ?? []),
        });
      }

      case "invoice_pdf": {
        const t = url.searchParams.get("t") || "", id = url.searchParams.get("id") || "";
        const { data: b } = await db.from("ml_bookings").select("id").eq("customer_token", t).single();
        if (!b) return err("Nicht gefunden", 404);
        const { data: inv } = await db.from("ml_invoices").select("*").eq("id", id).eq("booking_id", b.id).single();
        if (!inv) return err("Nicht gefunden", 404);
        return new Response((await invoicePdf(inv)) as unknown as BodyInit, { headers: { ...cors, "Content-Type": "application/pdf", "Content-Disposition": `inline; filename="Rechnung_${inv.number}.pdf"` } });
      }

      case "cancel": {
        const { data: b } = await db.from("ml_bookings").select("*").eq("customer_token", body.t).single();
        if (!b || b.status !== "paid") return err("Buchung nicht stornierbar.");
        const h = (new Date(b.starts_at).getTime() - Date.now()) / 3600e3;
        if (h <= 0) return err("Der Termin hat bereits begonnen.");
        const refund = h >= 72 ? b.amount_cents : h >= 24 ? Math.round(b.amount_cents / 2) : 0;
        let refundId: string | null = null;
        if (refund > 0 && !b.is_test) refundId = (await pp(`/v2/payments/captures/${b.paypal_capture_id}/refund`, { amount: { currency_code: "EUR", value: (refund / 100).toFixed(2) } }, "ref-" + b.id))?.id ?? null;
        await db.from("ml_bookings").update({ status: "cancelled", cancelled_at: new Date().toISOString(), refunded_cents: refund }).eq("id", b.id);
        const when = whenOf(b);
        let storno: any = null;
        if (refund > 0) {
          const { data: orig } = await db.from("ml_invoices").select("*").eq("booking_id", b.id).eq("kind", "rechnung").maybeSingle();
          if (orig) storno = await issueInvoice(b, s, "storno", refund, orig, refundId).catch((e) => { console.error(e); return null; });
        }
        const att = await pdfAtt(storno).catch(() => [] as Att[]);
        const test = b.is_test ? "[TEST] " : "";
        const [, , ok] = await Promise.all([
          push(`${test}Buchung storniert`, `${b.customer_name} · ${when}`, `${SITE}/admin/`),
          mail(env("OWNER_EMAIL"), `${test}Storniert: ${when}`, `<p>${esc(b.customer_name)} hat storniert. Erstattet: ${eur(refund)}${storno ? ` (Stornorechnung ${esc(storno.number)})` : ""}</p>`, undefined, att),
          mail(b.customer_email, `${test}Stornierung MYLOFT Studio`, `<p>Hallo ${esc(b.customer_name)},</p><p>deine Buchung am ${when} ist storniert. Erstattung: <b>${eur(refund)}</b> auf dein PayPal-Konto.${storno ? ` Die Stornorechnung ${esc(storno.number)} hängt an.` : ""}</p>`, undefined, att),
        ]);
        await markSent(storno, ok);
        return json({ ok: true, refunded_cents: refund });
      }

      case "calendar": {
        if (url.searchParams.get("token") !== s.calendar_token) return new Response("Forbidden", { status: 403 });
        const { data } = await db.from("ml_bookings").select("*").eq("status", "paid").gt("ends_at", new Date(Date.now() - 60 * 86400e3).toISOString()).order("starts_at");
        return new Response(wrapIcs((data ?? []).map(icsEvent)), { headers: { ...cors, "Content-Type": "text/calendar; charset=utf-8" } });
      }

      case "cron": {
        if (body.key !== s.cron_key) return err("Nicht berechtigt", 401);
        const { data } = await db.from("ml_bookings").select("*").eq("status", "paid").is("access_sent_at", null)
          .lte("starts_at", new Date(Date.now() + s.code_lead_hours * 3600e3).toISOString()).gt("ends_at", new Date().toISOString());
        for (const b of data ?? []) await processAccess(b, s).catch((e) => console.error(e));
        const invoices = await ensureInvoices(s).catch((e) => { console.error(e); return 0; });
        const thanks = await thanksMails().catch((e) => { console.error(e); return 0; });
        const report = await monthlyReport(s).catch((e) => { console.error(e); return false; });
        return json({ ok: true, checked: data?.length ?? 0, invoices, thanks, report });
      }

      // ----- Admin -----
      case "admin_list": {
        if (!isAdmin(body.key)) return err("Nicht berechtigt", 401);
        const { data } = await db.from("ml_bookings").select("*").in("status", ["paid", "cancelled"]).gt("ends_at", new Date(Date.now() - 7 * 86400e3).toISOString()).order("starts_at");
        const { data: invs } = await db.from("ml_invoices").select("id,number,kind,booking_id").in("booking_id", (data ?? []).map((b) => b.id));
        for (const b of data ?? []) (b as any).invoices = (invs ?? []).filter((i) => i.booking_id === b.id);
        const biz = { biz_name: s.biz_name, biz_owner: s.biz_owner, biz_address: s.biz_address, biz_email: s.biz_email, biz_phone: s.biz_phone, biz_tax_no: s.biz_tax_no, biz_vat_id: s.biz_vat_id, biz_bank: s.biz_bank, vat_mode: s.vat_mode, vat_rate: s.vat_rate, invoice_prefix: s.invoice_prefix };
        return json({
          bookings: data, calendar_url: `${FN_URL}?action=calendar&token=${s.calendar_token}`, vapid_public: s.vapid_public,
          settings: { packages: pkgs, open_hour: s.open_hour, close_hour: s.close_hour, lead_hours: s.lead_hours, horizon_days: s.horizon_days, code_lead_hours: s.code_lead_hours, door_code: s.door_code, access_note: s.access_note, ...biz },
          status: { paypal: !!env("PAYPAL_CLIENT_ID"), paypal_env: env("PAYPAL_ENV") || "sandbox", mail: !!env("SMTP_HOST"), owner_email: !!env("OWNER_EMAIL"), invoices: sellerComplete(s) },
        });
      }
      case "save_code": {
        if (!isAdmin(body.key)) return err("Nicht berechtigt", 401);
        const code = String(body.code ?? "").trim().slice(0, 40) || null;
        const { data: b } = await db.from("ml_bookings").update({ access_code: code }).eq("id", body.id).select().single();
        if (b && code) await processAccess(b, s);
        return json({ ok: true });
      }
      case "send_access": {
        if (!isAdmin(body.key)) return err("Nicht berechtigt", 401);
        await sendAccess(body.id, body.code);
        return json({ ok: true });
      }
      case "admin_settings": {
        if (!isAdmin(body.key)) return err("Nicht berechtigt", 401);
        const allowed = ["packages", "open_hour", "close_hour", "lead_hours", "horizon_days", "code_lead_hours", "door_code", "access_note",
          "biz_name", "biz_owner", "biz_address", "biz_email", "biz_phone", "biz_tax_no", "biz_vat_id", "biz_bank", "vat_mode", "vat_rate", "invoice_prefix"];
        const patch: Record<string, unknown> = { updated_at: new Date().toISOString() };
        for (const k of allowed) if (k in (body.settings ?? {})) patch[k] = body.settings[k];
        const { error } = await db.from("ml_settings").update(patch).eq("id", 1);
        if (error) return err(error.message);
        const n = await ensureInvoices(await settings()).catch(() => 0);
        return json({ ok: true, invoices_issued: n });
      }
      case "admin_invoices": {
        if (!isAdmin(body.key)) return err("Nicht berechtigt", 401);
        const month = /^\d{4}-\d{2}$/.test(body.month || "") ? body.month : monthKey(new Date());
        const list = await invoicesOfMonth(month, !!body.tests);
        return json({ month, invoices: list, sum: sumOf(list.filter((i) => !i.is_test)) });
      }
      case "admin_invoice_pdf": {
        if (!isAdmin(body.key)) return err("Nicht berechtigt", 401);
        const { data: inv } = await db.from("ml_invoices").select("*").eq("id", body.id).single();
        if (!inv) return err("Nicht gefunden", 404);
        return new Response((await invoicePdf(inv)) as unknown as BodyInit, { headers: { ...cors, "Content-Type": "application/pdf" } });
      }
      case "admin_export": {
        if (!isAdmin(body.key)) return err("Nicht berechtigt", 401);
        const month = /^\d{4}-\d{2}$/.test(body.month || "") ? body.month : monthKey(new Date());
        return new Response(invoicesCsv(await invoicesOfMonth(month)), { headers: { ...cors, "Content-Type": "text/csv; charset=utf-8" } });
      }
      // Test-Durchlauf ohne PayPal: legt eine bezahlte Test-Buchung an und löst alle Abläufe aus (Mails, Testrechnung TEST-…)
      case "admin_test_booking": {
        if (!isAdmin(body.key)) return err("Nicht berechtigt", 401);
        const pkg = pkgs.find((p) => p.key === (body.package_key || "2h")) || pkgs[0];
        const mins = pkgMinutes(pkg, s);
        const date = body.date || fmt(new Date(Date.now() + 5 * 86400e3), { year: "numeric", month: "2-digit", day: "2-digit" }).split(".").reverse().join("-");
        const sm = pkg.minutes == null ? s.open_hour * 60 : Number(body.start_min ?? 10 * 60);
        const { data: b, error } = await db.from("ml_bookings").insert({
          starts_at: localToUtc(date, sm).toISOString(), ends_at: localToUtc(date, sm + mins).toISOString(), status: "paid", is_test: true,
          customer_name: body.name || "Test Kunde", customer_email: body.email || env("OWNER_EMAIL") || "test@example.com", customer_phone: body.phone || null,
          persons: 2, purpose: "Foto-Shooting", note: "Testbuchung", amount_cents: pkg.price_cents, package_key: pkg.key,
          billing_address: body.address || "Teststraße 1\n60311 Frankfurt am Main", paypal_capture_id: "TEST-" + crypto.randomUUID().slice(0, 8),
        }).select().single();
        if (error) return err(error.code === "23P01" ? "Slot belegt, anderes Datum wählen." : error.message, 409);
        await afterPaid(b, s);
        return json({ ok: true, token: b.customer_token, id: b.id });
      }
      case "admin_test_cleanup": {
        if (!isAdmin(body.key)) return err("Nicht berechtigt", 401);
        const { data: tb } = await db.from("ml_bookings").select("id").eq("is_test", true);
        const ids = (tb ?? []).map((x) => x.id);
        if (ids.length) {
          const { data: ti } = await db.from("ml_invoices").select("id,pdf_path").in("booking_id", ids);
          const paths = (ti ?? []).map((i) => i.pdf_path).filter(Boolean);
          if (paths.length) await db.storage.from("ml-invoices").remove(paths);
          await db.from("ml_invoices").delete().in("booking_id", ids).not("ref_invoice_id", "is", null);
          await db.from("ml_invoices").delete().in("booking_id", ids);
          await db.from("ml_bookings").delete().in("id", ids);
        }
        await db.from("ml_invoice_counters").delete().like("series", "TEST-%");
        return json({ ok: true, removed: ids.length });
      }
      case "push_subscribe": {
        if (!isAdmin(body.key)) return err("Nicht berechtigt", 401);
        await db.from("ml_push_subscriptions").upsert({ endpoint: body.subscription.endpoint, subscription: body.subscription });
        return json({ ok: true });
      }
      case "push_test": {
        if (!isAdmin(body.key)) return err("Nicht berechtigt", 401);
        await push("MYLOFT Studio", "Test: Benachrichtigungen funktionieren", `${SITE}/admin/`);
        return json({ ok: true });
      }
      default:
        return err("Unbekannte Aktion", 404);
    }
  } catch (e) {
    console.error(e);
    return err((e as Error).message || "Serverfehler", 500);
  }
});
