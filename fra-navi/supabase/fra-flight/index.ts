// FRA Transfer Navi – Edge Function "fra-flight" (Supabase, Projekt A)
// ---------------------------------------------------------------------------
// GET  /fra-flight?no=LH401&role=arr|dep
//      → Live-Daten des Flugs mit Bezug auf Frankfurt (Gate, Terminal, Zeiten,
//        Verspätung, Status, Herkunfts-/Zielland) + Hinweise der Airline.
// POST /fra-flight   (Header x-partner-key: <FRANAVI_PARTNER_KEY>)
//      {"flight":"LH330","art":"abholung","text":"...","treffpunkt":"...","stunden":6}
//      → Fluggesellschaften hinterlegen z. B. einen Abholservice am Flugzeug.
//
// Datenquellen (Secrets in Supabase setzen, mindestens eine):
//   LH_CLIENT_ID / LH_CLIENT_SECRET   Lufthansa Open API (kostenlos, LH-Gruppe)
//   AERODATABOX_KEY                   AeroDataBox über RapidAPI (alle Airlines)
//   AVIATIONSTACK_KEY                 aviationstack (Ausweichquelle)
// ---------------------------------------------------------------------------
import { createClient } from "npm:@supabase/supabase-js@2";

const sb = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!);
const CORS = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "content-type, x-partner-key, authorization, apikey",
  "Access-Control-Allow-Methods": "GET, POST, OPTIONS",
};
const json = (d: unknown, s = 200) =>
  new Response(JSON.stringify(d), { status: s, headers: { ...CORS, "content-type": "application/json; charset=utf-8", "cache-control": "no-store" } });

const LH_GROUP = new Set(["LH", "LX", "OS", "SN", "EN", "WK", "4Y", "VL", "CL"]);
const TTL = 60; // Sekunden

type Leg = { iata?: string; name?: string; country?: string | null; terminal?: string | null; gate?: string | null; sched?: string | null; est?: string | null; act?: string | null };
type Flight = { flight: string; airline?: string; status?: string; dep: Leg; arr: Leg };

// ---------- Hilfen ----------
function parseNo(raw: string) {
  const s = raw.toUpperCase().replace(/[^A-Z0-9]/g, "");
  const m = s.match(/^([A-Z0-9]{2})(\d{1,4})([A-Z]?)$/);
  if (!m) return null;
  return { carrier: m[1], num: String(+m[2]) + m[3], code: m[1] + String(+m[2]) + m[3] };
}
function tzOffset(ms: number) {
  const p = new Intl.DateTimeFormat("en-US", { timeZone: "Europe/Berlin", hourCycle: "h23", year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit" }).formatToParts(new Date(ms));
  const g = (k: string) => +p.find((x) => x.type === k)!.value;
  return Date.UTC(g("year"), g("month") - 1, g("day"), g("hour"), g("minute")) - ms;
}
function berlinIso(local?: string | null) { // "2026-12-07T14:05" (Ortszeit FRA) → ISO UTC
  const m = local?.match(/(\d{4})-(\d{2})-(\d{2})[T ](\d{2}):(\d{2})/);
  if (!m) return null;
  const guess = Date.UTC(+m[1], +m[2] - 1, +m[3], +m[4], +m[5]);
  return new Date(guess - tzOffset(guess)).toISOString();
}
const utcIso = (s?: string | null) => (s ? new Date(s.replace(" ", "T").replace(/Z?$/, "Z")).toISOString() : null);
function berlinDate(offsetDays = 0) {
  return new Intl.DateTimeFormat("en-CA", { timeZone: "Europe/Berlin" }).format(new Date(Date.now() + offsetDays * 864e5));
}
const normGate = (g?: string | null) => (g ? String(g).toUpperCase().replace(/\s+/g, "") : null);
const normTerm = (t?: string | null) => { const m = String(t ?? "").match(/\d/); return m ? m[0] : null; };

// ---------- Quelle 1: Lufthansa Open API ----------
let lhTok = { t: "", exp: 0 };
async function lhToken() {
  const id = Deno.env.get("LH_CLIENT_ID"), sec = Deno.env.get("LH_CLIENT_SECRET");
  if (!id || !sec) return null;
  if (lhTok.t && Date.now() < lhTok.exp) return lhTok.t;
  const r = await fetch("https://api.lufthansa.com/v1/oauth/token", {
    method: "POST", headers: { "content-type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({ client_id: id, client_secret: sec, grant_type: "client_credentials" }),
  });
  if (!r.ok) throw new Error("lh token " + r.status);
  const j = await r.json();
  lhTok = { t: j.access_token, exp: Date.now() + ((j.expires_in ?? 3600) - 120) * 1000 };
  return lhTok.t;
}
const lhCountry = new Map<string, string | null>();
async function lhAirportCountry(code: string, tok: string) {
  if (lhCountry.has(code)) return lhCountry.get(code)!;
  let c: string | null = null;
  try {
    const r = await fetch(`https://api.lufthansa.com/v1/mds-references/airports/${code}?limit=1&LHoperated=0`, { headers: { authorization: "Bearer " + tok, accept: "application/json" } });
    if (r.ok) { const j = await r.json(); let a = j?.AirportResource?.Airports?.Airport; if (Array.isArray(a)) a = a[0]; c = a?.CountryCode ?? null; }
  } catch { /* egal */ }
  lhCountry.set(code, c);
  return c;
}
async function fromLufthansa(code: string, dates: string[]): Promise<Flight[] | null> {
  const tok = await lhToken();
  if (!tok) return null;
  const out: Flight[] = [];
  for (const d of dates) {
    const r = await fetch(`https://api.lufthansa.com/v1/operations/customerflightinformation/${code}/${d}`, { headers: { authorization: "Bearer " + tok, accept: "application/json" } });
    if (r.status === 404) continue;
    if (!r.ok) throw new Error("lh " + r.status);
    const j = await r.json();
    let fl = j?.FlightInformation?.Flights?.Flight;
    if (!fl) continue;
    if (!Array.isArray(fl)) fl = [fl];
    for (const f of fl) {
      const leg = async (x: any): Promise<Leg> => {
        const fra = x?.AirportCode === "FRA";
        const t = (o: any) => (o?.Date && o?.Time ? (fra ? berlinIso(`${o.Date}T${o.Time}`) : null) : null);
        return {
          iata: x?.AirportCode, name: x?.AirportCode,
          country: fra ? "DE" : await lhAirportCountry(x?.AirportCode, tok),
          terminal: x?.Terminal?.Name ?? null, gate: x?.Terminal?.Gate ?? null,
          sched: t(x?.Scheduled), est: t(x?.Estimated), act: t(x?.Actual),
        };
      };
      out.push({ flight: code, airline: f?.OperatingCarrier?.AirlineID ?? code.slice(0, 2), status: f?.Status?.Code ?? f?.Status?.Description, dep: await leg(f.Departure), arr: await leg(f.Arrival) });
    }
  }
  return out;
}

// ---------- Quelle 2: AeroDataBox (RapidAPI) ----------
async function fromAeroDataBox(code: string, date?: string): Promise<Flight[] | null> {
  const key = Deno.env.get("AERODATABOX_KEY");
  if (!key) return null;
  const host = Deno.env.get("AERODATABOX_HOST") ?? "aerodatabox.p.rapidapi.com";
  const r = await fetch(`https://${host}/flights/number/${code}${date ? "/" + date : ""}?withAircraftImage=false&withLocation=false`, {
    headers: { "x-rapidapi-key": key, "x-rapidapi-host": host },
  });
  if (r.status === 204 || r.status === 404) return [];
  if (!r.ok) throw new Error("adb " + r.status);
  const arr = await r.json();
  const leg = (x: any): Leg => ({
    iata: x?.airport?.iata, name: x?.airport?.municipalityName ?? x?.airport?.shortName ?? x?.airport?.name,
    country: x?.airport?.countryCode ?? null, terminal: x?.terminal ?? null, gate: x?.gate ?? null,
    sched: utcIso(x?.scheduledTime?.utc), est: utcIso(x?.revisedTime?.utc ?? x?.predictedTime?.utc), act: utcIso(x?.runwayTime?.utc),
  });
  return (Array.isArray(arr) ? arr : []).map((f: any) => ({ flight: f?.number ?? code, airline: f?.airline?.name, status: f?.status, dep: leg(f?.departure), arr: leg(f?.arrival) }));
}

// ---------- Quelle 3: aviationstack ----------
async function fromAviationstack(code: string): Promise<Flight[] | null> {
  const key = Deno.env.get("AVIATIONSTACK_KEY");
  if (!key) return null;
  const r = await fetch(`https://api.aviationstack.com/v1/flights?access_key=${encodeURIComponent(key)}&flight_iata=${code}&limit=10`);
  if (!r.ok) throw new Error("avs " + r.status);
  const j = await r.json();
  // aviationstack liefert Ortszeiten mit "+00:00" → für FRA als Berliner Ortszeit lesen
  const leg = (x: any): Leg => {
    const fra = x?.iata === "FRA";
    const t = (s: any) => (fra ? berlinIso(s) : null);
    return { iata: x?.iata, name: x?.airport, country: fra ? "DE" : null, terminal: x?.terminal, gate: x?.gate, sched: t(x?.scheduled), est: t(x?.estimated), act: t(x?.actual) };
  };
  return (j?.data ?? []).map((f: any) => ({ flight: f?.flight?.iata ?? code, airline: f?.airline?.name, status: f?.flight_status, dep: leg(f?.departure), arr: leg(f?.arrival) }));
}

// ---------- Auswahl & Vereinheitlichung ----------
function pick(list: Flight[], role: "arr" | "dep") {
  const now = Date.now();
  let best: Flight | null = null, bestScore = Infinity;
  for (const f of list) {
    const leg = role === "arr" ? f.arr : f.dep;
    if (leg?.iata !== "FRA") continue;
    const t = Date.parse(leg.est ?? leg.sched ?? "");
    if (isNaN(t)) continue;
    if (t < now - (role === "arr" ? 12 : 3) * 3600e3) continue;
    const score = Math.abs(t - now);
    if (score < bestScore) { best = f; bestScore = score; }
  }
  return best;
}
function normStatus(s: string | undefined, role: "arr" | "dep") {
  const x = String(s ?? "").toLowerCase().replace(/[\s_-]/g, "");
  if (x === "cd" || x.includes("cancel") || x.includes("annul")) return "cancelled";
  if (x === "dv" || x.includes("divert")) return "diverted";
  if (x.includes("gateclosed")) return "gateclosed";
  if (x.includes("board")) return "boarding";
  if (x === "ld" || x.includes("arriv") || x.includes("landed")) return "landed";
  if (x === "dp" || x.includes("depart") || x.includes("enroute") || x.includes("active") || x.includes("airborne"))
    return role === "dep" ? "departed" : "enroute";
  if (x.includes("delay")) return "delayed";
  return "scheduled";
}

async function lookup(no: string, role: "arr" | "dep") {
  const p = parseNo(no);
  if (!p) return { ok: false, error: "bad_number" };
  const ck = `${p.code}:${role}`;
  try { const { data } = await sb.rpc("franavi_cache_get", { p_k: ck, p_ttl: TTL }); if (data) return data; } catch { /* ohne Cache weiter */ }

  const dates = role === "arr" ? [berlinDate(0), berlinDate(-1)] : [berlinDate(0), berlinDate(1)];
  const sources: [string, () => Promise<Flight[] | null>][] = [];
  if (LH_GROUP.has(p.carrier)) sources.push(["lufthansa", () => fromLufthansa(p.code, dates)]);
  sources.push(["aerodatabox", async () => {
    const a = await fromAeroDataBox(p.code);
    if (a && pick(a, role)) return a;
    const b = await fromAeroDataBox(p.code, dates[0]);
    return [...(a ?? []), ...(b ?? [])];
  }]);
  sources.push(["aviationstack", () => fromAviationstack(p.code)]);

  let configured = false, found: Flight | null = null, any = false, source = "";
  for (const [name, fn] of sources) {
    try {
      const list = await fn();
      if (list === null) continue;
      configured = true;
      if (list.length) any = true;
      found = pick(list, role);
      if (found) { source = name; break; }
    } catch (e) { console.error(name, String(e)); configured = true; }
  }
  if (!configured) return { ok: false, error: "not_configured" };
  if (!found) return { ok: false, error: any ? "not_fra" : "not_found" };

  const fra = role === "arr" ? found.arr : found.dep, other = role === "arr" ? found.dep : found.arr;
  const delay = fra.est && fra.sched ? Math.round((Date.parse(fra.est) - Date.parse(fra.sched)) / 60000) : null;
  let hinweise: unknown[] = [];
  try { const { data } = await sb.rpc("franavi_hinweise_get", { p_flight: p.code }); hinweise = data ?? []; } catch { /* keine */ }
  const res = {
    ok: true, source, updated: new Date().toISOString(),
    flight: p.carrier + " " + p.num, airline: found.airline ?? null, status: normStatus(found.status, role),
    fra: { role, terminal: normTerm(fra.terminal), gate: normGate(fra.gate), sched: fra.sched, est: fra.est, act: fra.act, delay },
    other: { iata: other?.iata ?? null, name: other?.name ?? null, country: other?.country ?? null },
    hinweise,
  };
  try { await sb.rpc("franavi_cache_put", { p_k: ck, p_data: res }); } catch { /* egal */ }
  return res;
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response(null, { headers: CORS });
  const url = new URL(req.url);
  if (req.method === "GET") {
    const no = url.searchParams.get("no") ?? "";
    const role = url.searchParams.get("role") === "arr" ? "arr" : "dep";
    return json(await lookup(no, role));
  }
  if (req.method === "POST") {
    const key = Deno.env.get("FRANAVI_PARTNER_KEY");
    if (!key || req.headers.get("x-partner-key") !== key) return json({ ok: false, error: "forbidden" }, 403);
    const b = await req.json().catch(() => ({}));
    const p = parseNo(String(b.flight ?? ""));
    if (!p || !["abholung", "info", "umbuchung"].includes(b.art) || !b.text) return json({ ok: false, error: "bad_request" }, 400);
    const { data, error } = await sb.rpc("franavi_hinweis_add", {
      p_flight: p.code, p_art: b.art, p_text: String(b.text), p_treffpunkt: b.treffpunkt ? String(b.treffpunkt) : null,
      p_quelle: b.quelle ? String(b.quelle) : null, p_stunden: Number(b.stunden) || 6,
    });
    if (error) return json({ ok: false, error: "db" }, 500);
    return json({ ok: true, id: data });
  }
  return json({ ok: false, error: "method" }, 405);
});
