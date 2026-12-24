/* Aushang mit QR-Code: ?gate=Z25 */
import qrcode from "./qrcode.js";
import { leseGate } from "../js/flughafen.js";

const $ = s => document.querySelector(s);

function zeige(text) {
  const g = leseGate(text), f = $("#fehler");
  f.hidden = !g.fehler;
  if (g.fehler) {
    f.textContent = g.fehler === "b_nummer" ? "Bei B bitte die Nummer angeben, zum Beispiel B24." : `Gate ${text.toUpperCase()} gibt es nicht.`;
    return;
  }
  const url = new URL("../", location.href);
  url.search = "?von=" + g.name;
  url.hash = "";
  const q = qrcode(0, "M");
  q.addData(url.href);
  q.make();
  // Ein Pfad statt vieler Rechtecke. Die weiße Ruhezone liefert das Blatt.
  const n = q.getModuleCount();
  let d = "";
  for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) if (q.isDark(y, x)) d += `M${x} ${y}h1v1h-1z`;
  $("#qr").innerHTML = `<svg viewBox="0 0 ${n} ${n}" role="img" aria-label="QR-Code für Gate ${g.name}" shape-rendering="crispEdges"><path d="${d}"/></svg>`;
  $("#gross").textContent = g.name;
  $("#gross").style.fontSize = g.name.length > 3 ? "52mm" : "";
  $("#adresse").textContent = url.host + url.pathname;
  $("#gate").value = g.name;
  document.title = `Aushang Gate ${g.name}, FRA Navi`;
  history.replaceState(null, "", "?gate=" + g.name);
}
const passe = () => $("#blatt").style.setProperty("--z", Math.min(1, (innerWidth - 24) / 794).toFixed(3));

$("form").onsubmit = ev => { ev.preventDefault(); zeige($("#gate").value.trim()); };
$("#drucken").onclick = () => print();
addEventListener("resize", passe);
passe();
zeige(new URLSearchParams(location.search).get("gate") || "Z25");
