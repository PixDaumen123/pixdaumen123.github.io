/* =====================================================================
   FRA Navi – Flugdaten
   LIVE_URL ist leer, solange die Schnittstelle nicht freigeschaltet ist.
   Danach hier die Adresse der Edge Function eintragen
   (Code: ../supabase/fra-flight/index.ts) und in index.html steht sie
   schon in der Content-Security-Policy.
   ===================================================================== */
export const LIVE_URL = "";
export const LIVE = LIVE_URL !== "";

/** Flug abfragen. rolle: "arr" = Ankunft in FRA, "dep" = Abflug ab FRA */
export async function holeFlug(code, rolle, signal) {
  const a = await fetch(`${LIVE_URL}?no=${encodeURIComponent(code)}&role=${rolle}`, { headers: { accept: "application/json" }, signal });
  if (!a.ok) throw new Error("http " + a.status);
  const j = await a.json();
  if (!j.ok) return { fehler: j.error || "not_found" };
  const ms = s => { const n = Date.parse(s ?? ""); return Number.isNaN(n) ? null : n; };
  const soll = ms(j.fra.sched), zeit = ms(j.fra.est) ?? soll;
  return {
    flug: j.flight, gate: j.fra.gate, terminal: j.fra.terminal, soll, zeit, status: j.status,
    verspaetung: soll && zeit ? Math.round((zeit - soll) / 60000) : 0,
    ort: j.other.name || j.other.iata || "", land: j.other.country, sauber: j.other.clean ?? null, hinweise: j.hinweise || [],
  };
}

/** Wie oft nachgefragt wird: je näher der Abflug, desto öfter */
export function abstandAbfrage(abflug, jetzt = Date.now()) {
  const min = (abflug - jetzt) / 60000;
  return (min > 180 ? 300 : min > 75 ? 120 : 60) * 1000;
}

/** Erfundene Flüge für die Vorführung; nach 20 Sekunden wechselt das Gate */
export function vorfuehrFlug(rolle, start, texte) {
  const neu = Date.now() - start > 20000, m = 60000;
  if (rolle === "arr") return { flug: "DM 101", gate: "Z25", terminal: "1", soll: start - 30 * m, zeit: start - 4 * m, status: "landed", verspaetung: 26, ort: "New York", land: "US", sauber: false, hinweise: [] };
  const soll = start + 62 * m;
  return { flug: "DM 202", gate: neu ? "B12" : "A20", terminal: "1", soll, zeit: soll + (neu ? 10 * m : 0), status: neu ? "delayed" : "scheduled", verspaetung: neu ? 10 : 0,
    ort: "Roma", land: "IT", sauber: true, hinweise: neu ? [{ art: "abholung", text: texte.text, treffpunkt: texte.ort }] : [] };
}
