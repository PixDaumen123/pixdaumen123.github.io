/* =====================================================================
   FRA Navi – Flugdaten vereinheitlichen
   Reine Funktionen ohne Netz und Datenbank, damit sie sich mit
   „npm test“ prüfen lassen. index.ts kümmert sich um Abruf und Grenzen.

   Einheitliche Form eines Flugs:
   { code, airline, status, ab: Teil, an: Teil }
   Teil = { iata, ort, land, terminal, gate, soll, erwartet, ist }  (Zeiten in ms)
   ===================================================================== */

/** „lh 0401“ → { airline: "LH", code: "LH401", text: "LH 401" } oder null */
export function flugnummer(roh) {
  const s = String(roh ?? "").toUpperCase().replace(/[^A-Z0-9]/g, "");
  const m = s.length <= 9 && s.match(/^([A-Z]{2}|[A-Z]\d|\d[A-Z])(\d{1,4})([A-Z]?)$/);
  if (!m || !Number(m[2])) return null;
  const nr = Number(m[2]) + m[3];
  return { airline: m[1], code: m[1] + nr, text: `${m[1]} ${nr}` };
}

/* ---- Zeiten ---------------------------------------------------------------- */
const VERSATZ = new Intl.DateTimeFormat("en-US", { timeZone: "Europe/Berlin", hourCycle: "h23", year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit" });
function berlinVersatz(ms) {
  const p = Object.fromEntries(VERSATZ.formatToParts(ms).map(x => [x.type, x.value]));
  return Date.UTC(p.year, p.month - 1, p.day, p.hour, p.minute) - Math.floor(ms / 60000) * 60000;
}
/** Zeitangabe → ms. Ohne Zeitzone gilt Frankfurter Ortszeit. */
export function zeit(s) {
  if (typeof s !== "string" || !s) return null;
  const m = s.trim().match(/^(\d{4})-(\d{2})-(\d{2})[T ](\d{2}):(\d{2})(?::\d{2}(?:\.\d+)?)?\s*(Z|[+-]\d{2}:?\d{2})?$/i);
  if (!m) return null;
  const utc = Date.UTC(m[1], m[2] - 1, m[3], m[4], m[5]);
  if (!m[6]) return utc - berlinVersatz(utc);
  if (/z/i.test(m[6])) return utc;
  const [, v, h, min] = m[6].match(/([+-])(\d{2}):?(\d{2})/);
  return utc - (v === "-" ? -1 : 1) * (Number(h) * 60 + Number(min)) * 60000;
}

/* ---- Quelle Fraport: Liste aller Ankünfte oder Abflüge -----------------------
   Der Aufbau { flight: { flightNumber, departure, arrival, … } } ist bekannt,
   die genauen Feldnamen für Gate und Zeiten nicht. Deshalb wird nach dem
   Namensanfang gesucht. Beim ersten echten Abruf prüfen. */
function suche(o, muster, tiefe = 3) {
  if (!o || typeof o !== "object") return null;
  for (const [k, v] of Object.entries(o)) if (muster.test(k) && v !== "" && ["string", "number"].includes(typeof v)) return String(v);
  if (tiefe) for (const [k, v] of Object.entries(o)) {
    if (muster.test(k) && v && typeof v === "object") { const x = Object.values(v).find(w => ["string", "number"].includes(typeof w)); if (x !== undefined) return String(x); }
  }
  if (tiefe) for (const v of Object.values(o)) { const x = suche(v, muster, tiefe - 1); if (x) return x; }
  return null;
}
const dreiBuchstaben = x => (typeof x === "string" ? x : suche(x, /iata|code/i) || "").toUpperCase().match(/\b[A-Z]{3}\b/)?.[0] ?? null;

export function ausFraport(json) {
  const liste = Array.isArray(json) ? json : json?.flights || json?.data || [];
  return liste.map(x => {
    const f = x?.flight ?? x, nr = f?.flightNumber ?? {};
    const code = flugnummer(typeof nr === "string" ? nr : `${nr.airlineCode ?? ""}${nr.trackNumber ?? ""}${nr.suffix ?? ""}`)?.code;
    const teil = (o, hafen) => ({
      iata: dreiBuchstaben(hafen), ort: suche(hafen, /name|city/i), land: suche(hafen, /country/i),
      terminal: suche(o, /^terminal/i), gate: suche(o, /^gate/i),
      soll: zeit(suche(o, /^(scheduled|planned)/i)), erwartet: zeit(suche(o, /^(estimated|expected|calculated)/i)), ist: zeit(suche(o, /^actual/i)),
    });
    return { code, airline: suche(f?.operatingAirline, /name/i), status: suche({ s: f?.flightStatus }, /^s$/) || suche(f?.flightStatus, /./), ab: teil(f?.departure, f?.departureAirport), an: teil(f?.arrival, f?.arrivalAirport) };
  }).filter(f => f.code);
}

/* ---- Quelle AeroDataBox: ein Flug nach Nummer ---------------------------------- */
export function ausAeroDataBox(json, code) {
  const teil = o => ({
    iata: o?.airport?.iata ?? null, ort: o?.airport?.municipalityName ?? o?.airport?.shortName ?? o?.airport?.name ?? null, land: o?.airport?.countryCode ?? null,
    terminal: o?.terminal ?? null, gate: o?.gate ?? null,
    soll: zeit(o?.scheduledTime?.utc), erwartet: zeit(o?.revisedTime?.utc ?? o?.predictedTime?.utc), ist: zeit(o?.runwayTime?.utc),
  });
  return (Array.isArray(json) ? json : []).map(f => ({ code: flugnummer(f?.number)?.code ?? code, airline: f?.airline?.name ?? null, status: f?.status ?? null, ab: teil(f?.departure), an: teil(f?.arrival) }));
}

/* ---- Auswahl und Antwort ---------------------------------------------------------- */
const zeitVon = t => t.erwartet ?? t.soll;
/** Den passenden Flug finden: richtige Richtung, zeitlich am nächsten */
export function waehle(liste, code, rolle, jetzt = Date.now()) {
  const seite = rolle === "arr" ? "an" : "ab", zurueck = (rolle === "arr" ? 12 : 3) * 3600e3;
  return liste
    .filter(f => f.code === code && f[seite].iata === "FRA" && zeitVon(f[seite]) && zeitVon(f[seite]) > jetzt - zurueck && zeitVon(f[seite]) < jetzt + 36 * 3600e3)
    .sort((a, b) => Math.abs(zeitVon(a[seite]) - jetzt) - Math.abs(zeitVon(b[seite]) - jetzt))[0] ?? null;
}

export function status(roh, rolle) {
  const x = String(roh ?? "").toLowerCase().replace(/[\s_-]/g, "");
  if (/cancel|annul|gestrichen/.test(x)) return "cancelled";
  if (/divert/.test(x)) return "diverted";
  if (/gateclosed/.test(x)) return "gateclosed";
  if (/board/.test(x)) return "boarding";
  if (/arriv|landed/.test(x)) return "landed";
  if (/depart|enroute|active|airborne/.test(x)) return rolle === "dep" ? "departed" : "enroute";
  if (/delay/.test(x)) return "delayed";
  return "scheduled";
}

/* EU, EWR, Schweiz und Vereinigtes Königreich: Umsteiger gelten als kontrolliert.
   Für weitere Länder gibt es Abkommen, die sich ändern. Dort bleibt es offen. */
const SAUBER = new Set("AT BE BG HR CY CZ DK EE FI FR DE GR HU IE IT LV LT LU MT NL PL PT RO SK SI ES SE IS LI NO CH GB".split(" "));

export function antwort(f, nr, rolle, hinweise = [], quelle = "") {
  const fra = rolle === "arr" ? f.an : f.ab, fern = rolle === "arr" ? f.ab : f.an;
  const iso = ms => (ms ? new Date(ms).toISOString() : null);
  const land = /^[A-Z]{2}$/i.test(fern.land ?? "") ? fern.land.toUpperCase() : null;
  return {
    ok: true, flight: nr.text, status: status(f.status, rolle), source: quelle, updated: new Date().toISOString(),
    fra: { terminal: String(fra.terminal ?? "").match(/\d/)?.[0] ?? null, gate: fra.gate ? String(fra.gate).toUpperCase().replace(/\s/g, "") : null, sched: iso(fra.soll), est: iso(fra.erwartet ?? fra.soll) },
    other: { iata: fern.iata, name: fern.ort, country: land, clean: land && SAUBER.has(land) ? true : null },
    hinweise,
  };
}

/** Meldung einer Airline prüfen, zum Beispiel ein Abholservice am Flugzeug */
export function pruefeHinweis(b) {
  const nr = flugnummer(b?.flight), text = String(b?.text ?? "").trim(), ort = String(b?.treffpunkt ?? "").trim();
  if (!nr || !["abholung", "info"].includes(b?.art) || !text || text.length > 300 || ort.length > 120) return null;
  return { flug: nr.code, art: b.art, text, treffpunkt: ort || null, stunden: Math.min(24, Math.max(1, Number(b.stunden) || 6)) };
}
