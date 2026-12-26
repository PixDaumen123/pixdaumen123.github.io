// Gemeinsames für alle Seiten des Shops
const DS_API = "https://igtyknjwbfytcrgibejq.supabase.co/functions/v1/druckshop";
const $ = (s, w = document) => w.querySelector(s);
const esc = s => String(s ?? "").replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
const eur = c => (c / 100).toLocaleString("de-DE", { style: "currency", currency: "EUR" });
const dauer = m => m < 60 ? `${m} Minuten` : `${Math.floor(m / 60)} Std.${m % 60 ? ` ${m % 60} Min.` : ""}`;

// Kategorien in der Reihenfolge der Kacheln. farbe ist zugleich der Grund des Kachelbilds.
const KATEGORIEN = [
  { id: "technik", name: "Technik", farbe: "#4A3527", hell: true },
  { id: "haushalt", name: "Haushalt", farbe: "#E6D6BF" },
  { id: "werkstatt", name: "Werkstatt und Garten", farbe: "#8A4524", hell: true },
  { id: "sonstiges", name: "Wohnen und Sonstiges", farbe: "#B08A66" },
];

async function api(aktion, daten = {}) {
  let r, d;
  try {
    r = await fetch(DS_API, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ ...daten, aktion }) });
    d = await r.json();
  } catch { throw Object.assign(new Error("Keine Verbindung zum Shop. Bitte prüfe dein Internet und versuche es noch einmal."), { status: 0 }); }
  if (!r.ok) throw Object.assign(new Error(d.fehler || "Das hat nicht geklappt. Bitte versuche es noch einmal."), { status: r.status });
  return d;
}

const steuerText = s => s.steuer === "regelbesteuert" ? "inkl. 19 % MwSt." : "Endpreis, keine MwSt. ausgewiesen (§ 19 UStG)";

// Angaben aus den Einstellungen in die Seite schreiben, Testhinweis zeigen
function shopAngaben(s) {
  s.bestellen = s.modus !== "schau"; // Schaufenster: nur ansehen, nichts kaufen
  document.querySelectorAll("[data-ds]").forEach(e => {
    const v = s[e.dataset.ds];
    e.textContent = v || (e.dataset.leer ?? "[wird vor dem Verkaufsstart ergänzt]");
  });
  document.querySelectorAll("[data-wenn]").forEach(e => { e.hidden = !s[e.dataset.wenn]; });
  document.querySelectorAll("[data-steuer]").forEach(e => { e.hidden = e.dataset.steuer !== s.steuer; });
  const t = $("#testhinweis"); if (t) t.hidden = s.modus !== "test";
}
// Sprunglink ohne Adresswechsel, sonst würde die Produktansicht verlassen
$(".sprung")?.addEventListener("click", e => { e.preventDefault(); $("#inhalt").focus(); });
