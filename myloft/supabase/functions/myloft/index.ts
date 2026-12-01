// MY Loft – Buchungs-API (Supabase Edge Function)
// Secrets: PAYPAL_CLIENT_ID, PAYPAL_SECRET, PAYPAL_ENV (sandbox|live),
//          SMTP_HOST, SMTP_PORT, SMTP_USER, SMTP_PASS, MAIL_FROM, OWNER_EMAIL, SITE_URL (optional)
// VAPID-Keys, Admin-/Cron-Key, Pakete und Türcode liegen in ml_settings.
import { createClient } from "npm:@supabase/supabase-js@2.45.4";
import nodemailer from "npm:nodemailer@6.9.16";
import webpush from "npm:web-push@3.6.7";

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
async function mail(to: string, subject: string, html: string, ics?: string) {
  if (!env("SMTP_HOST") || !to) { console.log("Mail übersprungen:", subject); return; }
  const port = Number(env("SMTP_PORT") || 465);
  const t = nodemailer.createTransport({ host: env("SMTP_HOST"), port, secure: port === 465, auth: { user: env("SMTP_USER"), pass: env("SMTP_PASS") } });
  await t.sendMail({
    from: env("MAIL_FROM") || `MYLOFT Studio <${env("SMTP_USER")}>`, to, subject,
    html: `<div style="font-family:Helvetica,Arial,sans-serif;color:#141414;max-width:560px">${html}<p style="color:#888;font-size:12px;margin-top:32px">MYLOFT Studio · Creative Studio · Frankfurt am Main</p></div>`,
    ...(ics ? { icalEvent: { method: "PUBLISH", content: ics } } : {}),
  }).catch((e: Error) => console.error("Mail-Fehler", e.message));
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
    `<h2>Hallo ${esc(b.customer_name)},</h2><p>morgen geht's los! Hier ist dein Türcode für <b>${whenOf(b)}</b>:</p>
     <p style="font-size:30px;letter-spacing:8px;font-weight:bold;background:#eef1ee;padding:18px;text-align:center">${esc(c)}</p>
     <p>Der Code funktioniert in deinem gebuchten Zeitraum.</p>
     ${s.access_note ? `<p>${esc(s.access_note).replace(/\n/g, "<br>")}</p>` : ""}<p>Deine Buchung: <a href="${SITE}/buchung/?t=${b.customer_token}">ansehen</a></p>`);
  await push("Code gesendet ✓", `${b.customer_name} · ${whenOf(b)}`, `${SITE}/admin/#${b.id}`);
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
    push("Türcode senden 🔑", `${b.customer_name} · ${whenOf(b)}`, `${SITE}/admin/#${b.id}`),
    mail(env("OWNER_EMAIL"), `Türcode senden: ${b.customer_name}, ${whenOf(b)}`,
      `<p>Für die Buchung von <b>${esc(b.customer_name)}</b> (${whenOf(b)}) ist noch kein Türcode hinterlegt.</p>
       <p><a href="${SITE}/admin/#${b.id}" style="display:inline-block;background:#2f4a3a;color:#fff;padding:14px 22px;text-decoration:none;border-radius:4px">Code eintragen &amp; senden</a></p>`),
  ]);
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
          amount_cents: amount, package_key: pkg.key,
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
        const when = whenOf(upd);
        const pkg = pkgs.find((p) => p.key === upd.package_key);
        await Promise.all([
          push("Neue Buchung 📸", `${upd.customer_name} · ${pkg?.label ?? ""} · ${when}`, `${SITE}/admin/#${upd.id}`),
          mail(env("OWNER_EMAIL"), `Neue Buchung: ${when}`,
            `<h2>Neue Buchung</h2><p><b>${esc(upd.customer_name)}</b><br>${esc(upd.customer_email)}<br>${esc(upd.customer_phone)}</p>
             <p>${when}<br>Paket: ${esc(pkg?.label ?? "-")} · Personen: ${esc(upd.persons ?? "-")} · Zweck: ${esc(upd.purpose ?? "-")}<br>Notiz: ${esc(upd.note ?? "-")}<br>Bezahlt: ${eur(upd.amount_cents)}</p>
             <p><a href="${SITE}/admin/#${upd.id}" style="display:inline-block;background:#2f4a3a;color:#fff;padding:14px 22px;text-decoration:none;border-radius:4px">In der App öffnen</a></p>`),
          mail(upd.customer_email, "Buchungsbestätigung MYLOFT Studio",
            `<h2>Danke, ${esc(upd.customer_name)}!</h2><p>Deine Buchung ist bestätigt:</p><p><b>${when}</b><br>Paket: ${esc(pkg?.label ?? "")}<br>Betrag: ${eur(upd.amount_cents)} (bezahlt per PayPal)</p>
             <p>Deinen <b>Türcode bekommst du 1 Tag vor deinem Termin</b> per E-Mail.</p>
             <p><b>Stornierung:</b> bis 72 Std. vorher kostenlos, 72–24 Std. vorher 50 %, danach oder bei Nichterscheinen 100 %. Dir bleibt der Nachweis eines geringeren Schadens gestattet. Ein gesetzliches Widerrufsrecht besteht nach § 312g Abs. 2 Nr. 9 BGB nicht.</p>
             <p><a href="${SITE}/buchung/?t=${upd.customer_token}">Buchung ansehen oder stornieren</a> · <a href="${SITE}/agb.html">AGB</a></p>`,
            wrapIcs([icsEvent(upd)], "MYLOFT Studio")),
        ]);
        await processAccess(upd, s).catch((e) => console.error(e));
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
          can_cancel: b.status === "paid" && h > 0,
        });
      }

      case "cancel": {
        const { data: b } = await db.from("ml_bookings").select("*").eq("customer_token", body.t).single();
        if (!b || b.status !== "paid") return err("Buchung nicht stornierbar.");
        const h = (new Date(b.starts_at).getTime() - Date.now()) / 3600e3;
        if (h <= 0) return err("Der Termin hat bereits begonnen.");
        const refund = h >= 72 ? b.amount_cents : h >= 24 ? Math.round(b.amount_cents / 2) : 0;
        if (refund > 0) await pp(`/v2/payments/captures/${b.paypal_capture_id}/refund`, { amount: { currency_code: "EUR", value: (refund / 100).toFixed(2) } }, "ref-" + b.id);
        await db.from("ml_bookings").update({ status: "cancelled", cancelled_at: new Date().toISOString(), refunded_cents: refund }).eq("id", b.id);
        const when = whenOf(b);
        await Promise.all([
          push("Buchung storniert", `${b.customer_name} · ${when}`, `${SITE}/admin/`),
          mail(env("OWNER_EMAIL"), `Storniert: ${when}`, `<p>${esc(b.customer_name)} hat storniert. Erstattet: ${eur(refund)}</p>`),
          mail(b.customer_email, "Stornierung MYLOFT Studio", `<p>Hallo ${esc(b.customer_name)},</p><p>deine Buchung am ${when} ist storniert. Erstattung: <b>${eur(refund)}</b> auf dein PayPal-Konto.</p>`),
        ]);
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
        return json({ ok: true, checked: data?.length ?? 0 });
      }

      // ----- Admin -----
      case "admin_list": {
        if (!isAdmin(body.key)) return err("Nicht berechtigt", 401);
        const { data } = await db.from("ml_bookings").select("*").in("status", ["paid", "cancelled"]).gt("ends_at", new Date(Date.now() - 7 * 86400e3).toISOString()).order("starts_at");
        return json({
          bookings: data, calendar_url: `${FN_URL}?action=calendar&token=${s.calendar_token}`, vapid_public: s.vapid_public,
          settings: { packages: pkgs, open_hour: s.open_hour, close_hour: s.close_hour, lead_hours: s.lead_hours, horizon_days: s.horizon_days, code_lead_hours: s.code_lead_hours, door_code: s.door_code, access_note: s.access_note },
          status: { paypal: !!env("PAYPAL_CLIENT_ID"), paypal_env: env("PAYPAL_ENV") || "sandbox", mail: !!env("SMTP_HOST"), owner_email: !!env("OWNER_EMAIL") },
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
        const allowed = ["packages", "open_hour", "close_hour", "lead_hours", "horizon_days", "code_lead_hours", "door_code", "access_note"];
        const patch: Record<string, unknown> = { updated_at: new Date().toISOString() };
        for (const k of allowed) if (k in (body.settings ?? {})) patch[k] = body.settings[k];
        const { error } = await db.from("ml_settings").update(patch).eq("id", 1);
        if (error) return err(error.message);
        return json({ ok: true });
      }
      case "push_subscribe": {
        if (!isAdmin(body.key)) return err("Nicht berechtigt", 401);
        await db.from("ml_push_subscriptions").upsert({ endpoint: body.subscription.endpoint, subscription: body.subscription });
        return json({ ok: true });
      }
      case "push_test": {
        if (!isAdmin(body.key)) return err("Nicht berechtigt", 401);
        await push("MYLOFT Studio", "Test: Benachrichtigungen funktionieren ✓", `${SITE}/admin/`);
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
