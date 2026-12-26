// Rangliste: wer gegen wen gekämpft hat und wer ungeschlagen ist. Mitmachen ist freiwillig.
// Online-Kämpfe zählen nur, wenn beide Seiten dasselbe Ergebnis melden.
import { SCHLUESSEL } from "./netz.js";
const BASIS = "https://igtyknjwbfytcrgibejq.supabase.co/rest/v1/rpc/";

export class RangFehler extends Error {}
const TEXTE = {
  einverstanden: "Setz bitte zuerst den Haken.", name: "Der Kampfname braucht 3 bis 14 Zeichen: Buchstaben, Ziffern, Leerzeichen, Punkt oder Bindestrich.", tabu: "Diesen Namen kannst du nicht nehmen.",
  vergeben: "Diesen Namen gibt es schon. Nimm einen anderen.", zu_oft: "Heute geht das nicht mehr. Versuche es morgen wieder.", unbekannt: "Dein Eintrag in der Rangliste besteht nicht mehr.", fehlt: "Die Rangliste ist noch nicht freigeschaltet.",
};
async function ruf(name, daten = {}, fest = false) {
  let a; try { a = await fetch(BASIS + name, { method: "POST", keepalive: fest, headers: { apikey: SCHLUESSEL, "content-type": "application/json" }, body: JSON.stringify(daten), signal: fest ? undefined : AbortSignal.timeout(9000) }); }
  catch { throw new RangFehler("Die Rangliste ist gerade nicht erreichbar. Prüfe dein Internet."); }
  if (a.status === 404) throw Object.assign(new RangFehler(TEXTE.fehlt), { code: "fehlt" });
  if (!a.ok) throw new RangFehler("Die Rangliste antwortet gerade nicht. Versuche es später noch einmal.");
  const j = await a.json(); if (j?.fehler) throw Object.assign(new RangFehler(TEXTE[j.fehler] ?? "Das Ergebnis wurde nicht angenommen."), { code: j.fehler }); return j;
}
export const anmelden = (name, ok) => ruf("boxen_anmelden", { p_name: name, p_ok: ok });
export const meldeComputer = (schluessel, gegner, ergebnis, ko) => ruf("boxen_computer", { p_schluessel: schluessel, p_gegner: gegner, p_ergebnis: ergebnis, p_ko: ko });
export const meldeOnline = (schluessel, kampf, ergebnis, ko, runde, fest) => ruf("boxen_online", { p_schluessel: schluessel, p_kampf: kampf, p_ergebnis: ergebnis, p_ko: ko, p_runde: runde }, fest);
export const loeschen = schluessel => ruf("boxen_loeschen", { p_schluessel: schluessel });
export const neueKennung = () => Array.from(crypto.getRandomValues(new Uint8Array(16)), b => b.toString(16).padStart(2, "0")).join("");
export const kennungGueltig = k => typeof k === "string" && /^[0-9a-f]{32}$/.test(k);

// Antwort prüfen und für die Anzeige aufbereiten
const zahl = v => Math.max(0, Math.round(+v) || 0), kurzname = v => String(v ?? "").slice(0, 14);
export function ordne(j) {
  const liste = l => { let platz = 0, alt = ""; return (Array.isArray(l) ? l : []).slice(0, 100).map((x, i) => { const z = { name: kurzname(x.name), siege: zahl(x.s), remis: zahl(x.u), nieder: zahl(x.n), ko: zahl(x.k), punkte: zahl(x.p) }, wie = [z.siege, z.nieder, z.ko, z.punkte].join(); if (wie !== alt) { platz = i + 1; alt = wie; } return { ...z, platz, ungeschlagen: z.siege > 0 && z.nieder === 0 }; }); };
  return { online: liste(j?.online), computer: liste(j?.computer), kaempfe: (Array.isArray(j?.kaempfe) ? j.kaempfe : []).slice(0, 30).map(k => ({ a: kurzname(k.a) || "Gelöscht", b: kurzname(k.b) || "Gelöscht", sieger: [0, 1, 2].includes(k.sieger) ? k.sieger : 0, ko: k.ko === true, runde: zahl(k.runde), am: new Date(k.am) })) };
}
export const lade = async () => ordne(await ruf("boxen_rangliste"));
// Ein Kampf als Satz, der Sieger steht vorn
export function kampfsatz(k) { const [x, y] = k.sieger === 2 ? [k.b, k.a] : [k.a, k.b]; return k.sieger === 0 ? `${x} und ${y} trennen sich unentschieden` : k.ko ? `${x} schlägt ${y} k. o. in Runde ${k.runde}` : `${x} schlägt ${y} nach Punkten`; }
