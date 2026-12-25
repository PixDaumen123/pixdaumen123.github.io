// Texte und HTML für E-Mails
export const esc = (s: unknown) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]!));
export const eur = (c: number) => (c / 100).toLocaleString("de-DE", { style: "currency", currency: "EUR" });
export const zeit = (d: Date | string) => new Date(d).toLocaleString("de-DE", { timeZone: "Europe/Berlin", dateStyle: "long", timeStyle: "short" }) + " Uhr";
const br = (s: unknown) => esc(s).replace(/\n/g, "<br>");

export const steuerText = (e: any) => e.steuer === "regelbesteuert" ? "inkl. 19 % MwSt." : "Endpreis, keine MwSt. ausgewiesen (Kleinunternehmer nach § 19 UStG)";
export const anbieter = (e: any) => [e.shop_name, e.inhaber, e.anschrift, e.telefon && "Telefon: " + e.telefon, e.email && "E-Mail: " + e.email, e.ust_id && "USt-IdNr.: " + e.ust_id].filter(Boolean).join("\n");

export const rahmen = (e: any, html: string) => `<div style="background:#CFB598;padding:24px 12px;font-family:Helvetica,Arial,sans-serif;color:#2A1C13">
<div style="max-width:560px;margin:0 auto;background:#E9DAC4;padding:28px;border-radius:14px;line-height:1.55;font-size:15px">
${html}
<p style="margin-top:32px;font-size:12px;color:#5A4333">${br(anbieter(e))}</p></div></div>`;
export const knopf = (url: string, text: string) => `<p><a href="${esc(url)}" style="display:inline-block;background:#4A3527;color:#F3E8D8;padding:14px 22px;border-radius:999px;text-decoration:none;font-weight:bold">${esc(text)}</a></p>`;

export function postenTabelle(b: any, pos: any[]) {
  const z = (l: string, r: string, fett = false) => `<tr><td style="padding:6px 0;${fett ? "font-weight:bold;border-top:1px solid #B79A7B" : ""}">${l}</td><td style="padding:6px 0;text-align:right;white-space:nowrap;${fett ? "font-weight:bold;border-top:1px solid #B79A7B" : ""}">${r}</td></tr>`;
  return `<table style="width:100%;border-collapse:collapse;font-size:15px">${pos.map((p) => z(`${p.menge} x ${esc(p.name)} in ${esc(p.farbe_name)}`, eur(p.menge * p.einzel_cent))).join("")}${z("Versand", eur(b.versand_cent))}${z("Summe", eur(b.summe_cent), true)}</table>`;
}
export const adresse = (b: any) => [b.name, b.strasse, b.zusatz, `${b.plz} ${b.ort}`, "Deutschland"].filter(Boolean).join("\n");

export function widerrufsbelehrung(e: any, site: string) {
  return `<h3>Widerrufsbelehrung</h3>
<p><b>Widerrufsrecht</b><br>Sie haben das Recht, binnen vierzehn Tagen ohne Angabe von Gründen diesen Vertrag zu widerrufen. Die Widerrufsfrist beträgt vierzehn Tage ab dem Tag, an dem Sie oder ein von Ihnen benannter Dritter, der nicht der Beförderer ist, die letzte Ware in Besitz genommen haben bzw. hat.</p>
<p>Um Ihr Widerrufsrecht auszuüben, müssen Sie uns (${br(anbieter(e)).replace(/<br>/g, ", ")}) mittels einer eindeutigen Erklärung (z. B. ein mit der Post versandter Brief oder eine E-Mail) über Ihren Entschluss, diesen Vertrag zu widerrufen, informieren. Sie können dafür das Muster-Widerrufsformular verwenden, das jedoch nicht vorgeschrieben ist. Sie können Ihr Widerrufsrecht auch online unter <a href="${site}/widerruf.html">${site}/widerruf.html</a> ausüben. Wenn Sie diese Online-Funktion nutzen, übermitteln wir Ihnen auf einem dauerhaften Datenträger (z. B. durch eine E-Mail) unverzüglich eine Eingangsbestätigung mit Informationen zum Inhalt der Widerrufserklärung sowie dem Datum und der Uhrzeit ihres Eingangs.</p>
<p>Zur Wahrung der Widerrufsfrist reicht es aus, dass Sie die Mitteilung über die Ausübung des Widerrufsrechts vor Ablauf der Widerrufsfrist absenden.</p>
<p><b>Folgen des Widerrufs</b><br>Wenn Sie diesen Vertrag widerrufen, haben wir Ihnen alle Zahlungen, die wir von Ihnen erhalten haben, einschließlich der Lieferkosten (mit Ausnahme der zusätzlichen Kosten, die sich daraus ergeben, dass Sie eine andere Art der Lieferung als die von uns angebotene, günstigste Standardlieferung gewählt haben), unverzüglich und spätestens binnen vierzehn Tagen ab dem Tag zurückzuzahlen, an dem die Mitteilung über Ihren Widerruf dieses Vertrags bei uns eingegangen ist. Für diese Rückzahlung verwenden wir dasselbe Zahlungsmittel, das Sie bei der ursprünglichen Transaktion eingesetzt haben, es sei denn, mit Ihnen wurde ausdrücklich etwas anderes vereinbart; in keinem Fall werden Ihnen wegen dieser Rückzahlung Entgelte berechnet. Wir können die Rückzahlung verweigern, bis wir die Waren wieder zurückerhalten haben oder bis Sie den Nachweis erbracht haben, dass Sie die Waren zurückgesandt haben, je nachdem, welches der frühere Zeitpunkt ist.</p>
<p>Sie haben die Waren unverzüglich und in jedem Fall spätestens binnen vierzehn Tagen ab dem Tag, an dem Sie uns über den Widerruf dieses Vertrags unterrichten, an uns zurückzusenden oder zu übergeben. Die Frist ist gewahrt, wenn Sie die Waren vor Ablauf der Frist von vierzehn Tagen absenden. Sie tragen die unmittelbaren Kosten der Rücksendung der Waren. Sie müssen für einen etwaigen Wertverlust der Waren nur aufkommen, wenn dieser Wertverlust auf einen zur Prüfung der Beschaffenheit, Eigenschaften und Funktionsweise der Waren nicht notwendigen Umgang mit ihnen zurückzuführen ist.</p>
<p><b>Muster-Widerrufsformular</b><br>An ${br(anbieter(e)).replace(/<br>/g, ", ")}: Hiermit widerrufe(n) ich/wir den von mir/uns abgeschlossenen Vertrag über den Kauf der folgenden Waren. Bestellt am / erhalten am. Name des/der Verbraucher(s). Anschrift des/der Verbraucher(s). Unterschrift (nur bei Mitteilung auf Papier). Datum.</p>`;
}
