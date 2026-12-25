// Bestellstatus. Kommt jemand von PayPal zurück, wird die Zahlung hier abgeschlossen.
const q = new URLSearchParams(location.search), t = q.get("t") || "", kasten = $("#stand");
let letzter = "", warten = 0;
const fehlerseite = (titel, text, knopf = "") => { kasten.innerHTML = `<h1>${esc(titel)}</h1><p style="margin:1.2rem 0">${esc(text)}</p>${knopf}`; };
const korbLeeren = () => { try { localStorage.removeItem("ds_korb"); } catch { /* egal */ } $("#korbzahl").textContent = 0; };

function zeichnen(b) {
  const bild = JSON.stringify(b); if (bild === letzter) return; letzter = bild;
  const nummer = `Bestellung ${b.nummer}`;
  if (b.status === "offen") return fehlerseite("Noch nicht bezahlt", `${nummer} ist angelegt, aber es wurde nichts abgebucht.`, `<a class="knopf" href="../#/kasse">Zurück zur Kasse</a>`);
  if (b.status === "verfallen") return fehlerseite("Bestellung abgebrochen", `Die Zahlung zu ${nummer} ist nicht zustande gekommen.`, `<a class="knopf" href="../">Zum Shop</a>`);
  if (b.status === "pruefung") return fehlerseite("PayPal prüft die Zahlung", `${nummer} ist da. Sobald PayPal die Zahlung freigibt, startet der Druck. Diese Seite aktualisiert sich von selbst.`);
  const weg = b.status === "versendet", fertig = b.fertig === b.teile, anteil = Math.max(8, Math.round(b.fertig / b.teile * 100));
  const druck = weg || fertig ? "da" : "jetzt";
  kasten.innerHTML = `<h1>${b.status === "storniert" ? "Bestellung storniert" : weg ? "Dein Paket ist unterwegs" : `Danke, ${esc(b.name.split(" ")[0])}!`}</h1>
    <p style="margin-top:1rem">${b.status === "storniert" ? `Wir haben ${eur(b.erstattet_cent)} erstattet.` : `${nummer}, bestellt am ${new Date(b.erstellt_am).toLocaleDateString("de-DE", { dateStyle: "long" })}.${b.ist_test ? " Das ist eine Testbestellung, sie läuft auf dem Testdrucker." : ""}`}</p>
    ${b.widerruf_am ? `<p>Dein Widerruf ist am ${new Date(b.widerruf_am).toLocaleString("de-DE", { dateStyle: "long", timeStyle: "short" })} Uhr eingegangen.</p>` : ""}
    ${b.status === "storniert" ? "" : `<ol class="stand"><li class="da"><strong>${b.ist_test ? "Bestellt" : "Bezahlt"}</strong></li>
      <li class="${druck}" style="--p:${anteil}%"><strong>${fertig || weg ? "Gedruckt" : b.druckt ? "Wird gerade gedruckt" : "Wartet auf den Drucker"}</strong><span>${b.fertig} von ${b.teile} ${b.teile === 1 ? "Teil" : "Teilen"}</span></li>
      <li class="${weg ? "da" : fertig ? "jetzt" : ""}" style="--p:50%"><strong>${weg ? "Verschickt" : fertig ? "Wird verpackt" : "Versand"}</strong>${b.sendungsnummer ? `<span>${esc(b.versanddienst || "Sendung")} ${esc(b.sendungsnummer)}</span>` : ""}</li></ol>`}
    <div class="kasten" style="max-width:46rem"><table class="summe" style="margin-top:0">${b.posten.map(p => `<tr><td>${p.menge} x ${esc(p.name)} in ${esc(p.farbe_name)}</td><td>${eur(p.menge * p.einzel_cent)}</td></tr>`).join("")}<tr><td>Versand</td><td>${eur(b.versand_cent)}</td></tr><tr class="ende"><td>Gesamt</td><td>${eur(b.summe_cent)}</td></tr></table>
    <p style="white-space:pre-line;margin:0"><strong>Lieferung an</strong>\n${esc(b.adresse)}</p></div>
    <p style="margin-top:1.6rem"><a href="../widerruf.html?nr=${encodeURIComponent(b.nummer)}#formular">Vertrag widerrufen</a></p>`;
}
async function laden() {
  try {
    const b = await api("bestellung", { t });
    if (["bezahlt", "pruefung"].includes(b.status) && q.get("zahlung")) { korbLeeren(); q.delete("zahlung"); q.delete("token"); q.delete("PayerID"); history.replaceState(null, "", "?" + q); }
    zeichnen(b);
    if (!["bezahlt", "pruefung"].includes(b.status)) return;
  } catch (x) {
    if (x.status === 404) return fehlerseite("Bestellung nicht gefunden", "Bitte öffne den Link aus deiner Bestätigung noch einmal.", `<a class="knopf" href="../">Zum Shop</a>`);
    if (!letzter) fehlerseite("Gerade keine Verbindung", x.message);
  }
  setTimeout(() => document.hidden ? document.addEventListener("visibilitychange", laden, { once: true }) : laden(), Math.min(60000, 5000 + 1000 * warten++));
}
(async () => {
  try { $("#korbzahl").textContent = JSON.parse(localStorage.getItem("ds_korb") || "[]").reduce((s, x) => s + x.m, 0); } catch { /* bleibt 0 */ }
  api("start").then(r => shopAngaben(r.shop)).catch(() => {});
  if (q.get("zahlung")) {
    kasten.innerHTML = `<h1>Zahlung wird abgeschlossen …</h1><p style="margin-top:1rem">Bitte lass die Seite kurz offen.</p>`;
    try { await api("abschliessen", { t }); }
    catch (x) { if (x.status === 402 || x.status === 409) return fehlerseite("Zahlung nicht abgeschlossen", x.message, `<a class="knopf" href="../#/kasse">Zurück zur Kasse</a>`); }
  }
  laden();
})();
