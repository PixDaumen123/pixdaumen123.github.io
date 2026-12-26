// Werkstatt: Aufträge, Filament, Produkte, Einrichtung
let key = null, S = null, reiter = "auftraege", gezeichnet = "", letztesEreignis = null, bearbeitet = null, uhr;
const bereich = $("#bereich");
const adm = (aktion, d = {}) => api("admin_" + aktion, { ...d, schluessel: key });
const geld = s => { const n = Math.round(parseFloat(String(s).replace(/\./g, m => String(s).includes(",") ? "" : m).replace(",", ".")) * 100); return Number.isFinite(n) ? n : NaN; };
const komma = c => (c / 100).toFixed(2).replace(".", ",");
const datum = d => new Date(d).toLocaleString("de-DE", { day: "2-digit", month: "2-digit", hour: "2-digit", minute: "2-digit" });
let toastAus;
function toast(t) { const e = $("#toast"); e.textContent = t; e.hidden = false; clearTimeout(toastAus); toastAus = setTimeout(() => { e.hidden = true; }, 6000); }

// ---------- Aufträge ----------
const STATUS = { wartet: "Wartet", druckt: "Druckt", gedruckt: "Fertig, liegt bereit", entnommen: "Fertig", fehler: "Gestoppt", abgebrochen: "Abgebrochen" };
function druckzeile(a) {
  const f = S.filament.find(x => x.id === a.farbe), kannDrucken = /\.(gcode|gco|g|bgcode|3mf)$/i.test(a.datei || "");
  let grund = "";
  if (a.status === "wartet" && a.echt) grund = !kannDrucken ? "Keine druckbare Datei hinterlegt. Von Hand drucken oder Datei beim Produkt hochladen." : f?.platz == null ? `${a.farbe_name} ist nicht eingelegt.` : f.gramm_rest < a.gramm ? `${a.farbe_name}: nur noch ${f.gramm_rest} g, gebraucht werden ${a.gramm} g.` : "";
  const p = a.status === "druckt" && a.drucker_id === "virtuell" ? Math.min(99, Math.round((new Date(S.jetzt) - new Date(a.gestartet_am)) / 400)) : a.fortschritt;
  return `<div class="druckzeile"><div><strong>${esc(a.name)}</strong> in ${esc(a.farbe_name)}<div class="klein leise">${esc(a.datei_name || "keine Datei")}</div>${grund ? `<div class="klein warnung">${esc(grund)}</div>` : ""}${a.fehler ? `<div class="klein warnung">${esc(a.fehler)}</div>` : ""}</div>
    <div class="reihe"><span class="status">${STATUS[a.status]}${a.status === "druckt" ? ` ${p} %` : ""}</span>
    ${a.status === "wartet" && (a.echt || kannDrucken) ? (a.echt ? `<button class="knopf zweit klein2" data-a="von_hand" data-id="${a.id}">Ist gedruckt</button>` : `<button class="knopf zweit klein2" data-a="echt" data-id="${a.id}">Auf echtem Drucker drucken</button>`) : ""}
    ${a.status === "fehler" ? `<button class="knopf klein2" data-a="nochmal" data-id="${a.id}">Nochmal drucken</button><button class="knopf zweit klein2" data-a="von_hand" data-id="${a.id}">Ist gedruckt</button>` : ""}
    ${["gedruckt", "entnommen"].includes(a.status) ? `<button class="textknopf klein" data-a="nochmal" data-id="${a.id}">Fehldruck, nochmal</button>` : ""}</div></div>`;
}
const istBereit = b => b.auftraege.length > 0 && b.auftraege.every(x => ["gedruckt", "entnommen"].includes(x.status));
function bestellung(b) {
  const a = b.auftraege, bereit = istBereit(b);
  return `<article class="karte${bereit ? " bereit" : ""}" id="b-${b.id}">
    <div class="zeile"><h3>${bereit ? "Versandbereit: " : ""}Bestellung ${esc(b.nr)}</h3><span class="klein leise">${datum(b.bezahlt_am)}, ${eur(b.summe_cent)}</span></div>
    ${b.widerruf_am ? `<p class="warnung">Widerrufen am ${datum(b.widerruf_am)}. ${esc(b.widerruf_text)}</p>` : ""}
    <div>${a.map(druckzeile).join("")}</div>
    <p style="white-space:pre-line">${esc([b.name, b.strasse, b.zusatz, `${b.plz} ${b.ort}`].filter(Boolean).join("\n"))}</p>
    ${bereit ? `<div class="gitter"><label class="feld"><span>Paketdienst</span><select data-f="dienst"><option>DHL</option><option>Hermes</option><option>DPD</option><option>GLS</option><option>UPS</option><option>Deutsche Post</option></select></label><label class="feld"><span>Sendungsnummer (wenn vorhanden)</span><input data-f="sendungsnummer" maxlength="60" autocomplete="off"></label></div>
    <button class="knopf voll" data-a="versenden" data-id="${b.id}">Versand freigeben</button>` : ""}
    <div class="reihe"><button class="textknopf" data-a="zettel" data-id="${b.id}">Adresse und Lieferschein drucken</button><button class="textknopf" data-a="storno" data-id="${b.id}">Stornieren und erstatten</button></div>
  </article>`;
}
function drucker() {
  const echt = S.drucker.find(d => d.id === "haupt"), test = S.drucker.find(d => d.id === "virtuell"), alle = [...S.offen, ...S.alt].flatMap(b => b.auftraege);
  const karte = (d, an) => {
    const l = alle.find(a => a.drucker_id === d.id && a.status === "druckt");
    return `<div class="karte zeile"><div><strong>${esc(d.name)}</strong><div class="klein">${an}${l ? `, druckt ${esc(l.name)}` : d.platte_frei ? ", bereit" : ", Platte belegt"}</div>${d.meldung ? `<div class="klein warnung">${esc(d.meldung)}</div>` : ""}</div>
      ${!l && !d.platte_frei ? `<button class="knopf klein2" data-a="platte_frei" data-id="${d.id}">Teil entnommen, weiter drucken</button>` : ""}</div>`;
  };
  const an = echt.letzter_kontakt && new Date(S.jetzt) - new Date(echt.letzter_kontakt) < 90e3;
  return (echt.letzter_kontakt || !echt.platte_frei ? karte(echt, an ? "Verbunden" : `<span class="warnung">Kein Kontakt seit ${echt.letzter_kontakt ? datum(echt.letzter_kontakt) : "Start"}</span>`) : `<div class="karte zeile"><div><strong>Noch kein Drucker verbunden</strong><div class="klein">Testbestellungen laufen so lange auf dem Testdrucker.</div></div><button class="knopf zweit klein2" data-a="einrichtung">Drucker verbinden</button></div>`)
    + (alle.some(a => a.drucker_id === "virtuell" && ["druckt", "gedruckt"].includes(a.status)) || !test.platte_frei ? karte(test, "Simulation") : "");
}
function auftraege() {
  return `${S.geraete.length ? "" : `<div class="karte zeile"><div><strong>Meldungen sind auf keinem Gerät an</strong><div class="klein">Einschalten, dann klingelt es bei jeder Bestellung.</div></div><button class="knopf klein2" data-a="push_an">Meldungen einschalten</button></div>`}
    ${S.offen.filter(istBereit).map(bestellung).join("")}
    ${drucker()}
    ${S.offen.filter(b => !istBereit(b)).map(bestellung).join("") || (S.offen.length ? "" : `<div class="karte"><h3>Keine offenen Bestellungen</h3><p>Zum Ausprobieren im <a href="../" target="_blank" rel="noopener">Shop</a> einen Testkauf machen. Er erscheint hier nach wenigen Sekunden.</p></div>`)}
    <details class="karte" data-d="log"><summary>Letzte Meldungen</summary><ul class="liste">${S.ereignisse.map(e => `<li><strong>${esc(e.titel)}</strong> <span class="klein leise">${datum(e.zeit)}</span><br>${esc(e.text)}</li>`).join("") || "<li>Noch keine.</li>"}</ul></details>
    <details class="karte" data-d="alt"><summary>Erledigte Bestellungen</summary><ul class="liste">${S.alt.map(b => `<li class="zeile"><div><strong>${esc(b.nr)}</strong> ${esc(b.name)}, ${eur(b.summe_cent)}<div class="klein leise">${b.status === "storniert" ? "storniert und erstattet" : `verschickt am ${datum(b.versendet_am)}${b.sendungsnummer ? `, ${esc(b.versanddienst)} ${esc(b.sendungsnummer)}` : ""}`}</div>${b.widerruf_am && b.status !== "storniert" ? `<div class="klein warnung">${esc(b.widerruf_text)}</div>` : ""}</div>${b.status === "versendet" ? `<button class="textknopf" data-a="storno" data-id="${b.id}">Erstatten</button>` : ""}</li>`).join("") || "<li>Noch keine.</li>"}</ul></details>`;
}

// ---------- Filament ----------
function filament() {
  return `<p>Eingelegte Farben werden automatisch gedruckt. Der Rest wartet, bis die Farbe drin ist.</p>${S.filament.map(f => `<form class="karte" data-form="filament" data-id="${esc(f.id)}">
    <div class="zeile"><h3><i class="punkt" style="--f:${esc(f.hex)}"></i>${esc(f.name)}</h3><span class="${f.gramm_rest < f.warn_ab ? "warnung" : ""}">noch ${f.gramm_rest} g</span></div>
    <div class="balken"><i style="--p:${Math.min(100, f.gramm_rest / 10)}%"></i></div>
    <div class="reihe"><select name="platz" data-platz aria-label="${esc(f.name)} eingelegt"><option value="">Nicht eingelegt</option>${[1, 2, 3, 4].map(n => `<option value="${n}"${f.platz === n ? " selected" : ""}>${n === 1 ? "Eingelegt" : `Farbwechsler, Platz ${n}`}</option>`).join("")}</select><button type="button" class="knopf klein2" data-a="rolle" data-id="${esc(f.id)}">Neue Rolle, 1000 g</button></div>
    <details data-d="f-${esc(f.id)}"><summary>Ändern</summary><div class="gitter"><label class="feld"><span>Rest in Gramm</span><input name="gramm_rest" type="number" min="0" max="100000" value="${f.gramm_rest}"></label>
    <label class="feld"><span>Warnen unter (Gramm)</span><input name="warn_ab" type="number" min="0" max="100000" value="${f.warn_ab}"></label></div>
    <label class="haken"><input type="checkbox" name="aktiv"${f.aktiv ? " checked" : ""}> Im Shop anbieten</label>
    <button class="knopf zweit klein2">Speichern</button></details></form>`).join("")}
    <details class="karte" data-d="farbe"><summary>Neue Farbe</summary><form data-form="filament"><div class="gitter"><label class="feld"><span>Name</span><input name="name" required maxlength="40"></label><label class="feld"><span>Farbton</span><input name="hex" type="color" value="#8A6A4F" style="width:100%;height:3rem"></label><label class="feld"><span>Material</span><input name="material" value="PLA" maxlength="20"></label><label class="feld"><span>Menge in Gramm</span><input name="gramm_rest" type="number" min="0" value="1000"></label></div><button class="knopf klein2">Farbe anlegen</button></form></details>`;
}

// ---------- Produkte ----------
const src = u => /^https?:/.test(u) ? u : "../" + u;
function produkte() {
  if (bearbeitet) return produktform(bearbeitet);
  return `<div class="reihe" style="margin-bottom:1rem"><button class="knopf" data-a="neu">Neues Produkt</button></div><div class="pliste">${S.produkte.map(p => `<article class="karte"><img src="${esc(src(p.bilder[p.farben[0]] || Object.values(p.bilder)[0] || "assets/symbol.svg"))}" alt="" loading="lazy">
    <div><h3>${esc(p.name)}</h3><div>${eur(p.preis_cent)}, ${esc(KATEGORIEN.find(k => k.id === p.kategorie).name)}${p.aktiv ? "" : ", ausgeblendet"}${p.ist_muster ? ", Testprodukt" : ""}</div><div class="klein ${p.druckbar ? "leise" : "warnung"}">${p.druckbar ? esc(p.datei_name) : "Druckdatei fehlt (GCODE oder 3MF)"}</div>
    <button class="knopf zweit klein2" data-a="bearbeiten" data-id="${esc(p.id)}">Bearbeiten</button></div></article>`).join("")}</div>`;
}
function produktform(p) {
  const feld = (n, l, v, extra = "") => `<label class="feld"><span>${l}</span><input name="${n}" value="${esc(v)}" ${extra}></label>`;
  return `<form class="karte" data-form="produkt"><h2>${p.id ? esc(p.name) : "Neues Produkt"}</h2><div class="gitter">
    ${feld("name", "Name", p.name, 'required maxlength="80"')}${feld("preis", "Preis in Euro", p.preis_cent ? komma(p.preis_cent) : "", 'required inputmode="decimal"')}
    <label class="feld ganz"><span>Kategorie</span><select name="kategorie">${KATEGORIEN.map(k => `<option value="${k.id}"${k.id === p.kategorie ? " selected" : ""}>${esc(k.name)}</option>`).join("")}</select></label>
    <div class="ganz">${feld("kurz", "Ein Satz für die Übersicht", p.kurz, 'maxlength="160"')}</div>
    <label class="feld ganz"><span>Beschreibung</span><textarea name="beschreibung" rows="5" maxlength="3000">${esc(p.beschreibung)}</textarea></label>
    ${feld("masse", "Größe, zum Beispiel 12 x 12 x 18 cm", p.masse, 'maxlength="80"')}${feld("gramm", "Filament je Teil in Gramm", p.gramm ?? "", 'type="number" min="1" max="20000" required')}${feld("minuten", "Druckzeit in Minuten", p.minuten ?? "", 'type="number" min="1" max="20000" required')}${feld("reihenfolge", "Platz in der Übersicht", p.reihenfolge ?? S.produkte.length + 1, 'type="number" min="0" max="9999"')}</div>
    <div><strong>Farben</strong>${S.filament.map(f => `<label class="haken"><input type="checkbox" name="farbe" value="${esc(f.id)}"${p.farben.includes(f.id) ? " checked" : ""}> <span><i class="punkt" style="--f:${esc(f.hex)}"></i>${esc(f.name)}</span></label>`).join("")}</div>
    <div><strong>Bilder</strong><p class="klein leise">Ein Bild für alle Farben reicht. Mit Bild je Farbe wechselt es im Shop beim Anklicken.</p><div class="bilder" style="margin-top:.6rem">${[["alle", "Alle Farben"], ...S.filament.map(f => [f.id, f.name])].map(([id, n]) => `<label><input type="file" accept="image/*" data-bild="${esc(id)}" aria-label="Bild ${esc(n)}"><span class="rahmen">${p.bilder[id] ? `<img src="${esc(src(p.bilder[id]))}" alt="">` : "Bild wählen"}</span>${esc(n)}</label>`).join("")}</div></div>
    <label class="feld"><span>Druckdatei: GCODE, BGCODE oder gesliceter 3MF</span><input type="file" data-datei accept=".gcode,.gco,.g,.bgcode,.3mf" style="padding:.7rem 0"><span class="klein leise" id="dateiname" style="font-weight:400">${esc(p.datei_name || "Noch keine Datei")}${p.datei && !p.druckbar ? " (Modell, bitte erst für deinen Drucker slicen)" : ""}</span></label>
    <label class="haken"><input type="checkbox" name="aktiv"${p.aktiv ? " checked" : ""}> Im Shop zeigen</label>
    <label class="haken"><input type="checkbox" name="ist_muster"${p.ist_muster ? " checked" : ""}> Testprodukt (bei echtem Verkauf unsichtbar)</label>
    <div class="fehlertext" role="alert"></div>
    <div class="reihe"><button class="knopf">Speichern</button><button type="button" class="knopf zweit" data-a="zurueck">Zurück</button>${p.id ? `<button type="button" class="textknopf" data-a="produkt_loeschen" data-id="${esc(p.id)}">Produkt löschen</button>` : ""}</div></form>`;
}
async function hochladen(art, blob, name) {
  const z = await adm("upload", { art, name });
  const r = await fetch(z.url, { method: "PUT", headers: { "Content-Type": blob.type || "application/octet-stream" }, body: blob });
  if (!r.ok) throw new Error("Hochladen hat nicht geklappt. Die Datei darf höchstens 50 MB groß sein.");
  return z;
}
async function verkleinern(datei) {
  const b = await createImageBitmap(datei).catch(() => { throw new Error("Dieses Bildformat kann der Browser nicht lesen. Bitte JPG oder PNG nehmen."); });
  const f = Math.min(1, 1400 / Math.max(b.width, b.height)), c = document.createElement("canvas");
  c.width = Math.round(b.width * f); c.height = Math.round(b.height * f); c.getContext("2d").drawImage(b, 0, 0, c.width, c.height);
  return new Promise((ok, nein) => c.toBlob(x => x ? ok(x) : nein(new Error("Das Bild konnte nicht umgewandelt werden.")), "image/webp", .85));
}

// ---------- Einrichtung ----------
function einrichtung() {
  const e = S.einstellungen, b = S.bereit, live = e.modus === "live", schau = e.modus === "schau", eigene = S.produkte.filter(p => p.aktiv && !p.ist_muster), dateien = eigene.filter(p => p.druckbar).length, bereit = b.angaben && b.paypal_live && b.email && eigene.length, dr = S.drucker.find(d => d.id === "haupt").letzter_kontakt;
  const punkt = (ok, t) => `<li>${t}: <span class="${ok ? "ok" : "fehlt"}">${ok ? "fertig" : "fehlt noch"}</span></li>`;
  const feld = (n, l, v, extra = "") => `<label class="feld"><span>${l}</span><input name="${n}" value="${esc(v)}" ${extra}></label>`;
  return `<div class="karte"><h2>${live ? "Der Shop verkauft" : schau ? "Schaufenster" : "Testbetrieb"}</h2><p>${live ? "Bestellungen werden über PayPal bezahlt und gedruckt." : `${schau ? "Besucher sehen nur die Produkte, Bestellen ist aus." : "Jeder Kauf ist ein Test."} Für echte Verkäufe brauchst du:`}</p>
      <ol class="schritte">${punkt(b.angaben, "Name, Anschrift und E-Mail fürs Impressum")}${punkt(b.paypal_live, "PayPal, echte Zahlungen")}${punkt(b.email, "E-Mail für Bestätigungen")}${punkt(eigene.length, "Mindestens ein eigenes Produkt")}${punkt(eigene.length && dateien === eigene.length, `Druckdateien, damit der Drucker von selbst startet (${dateien} von ${eigene.length})`)}${punkt(dr, "Drucker (ohne ihn druckst du von Hand)")}</ol>
      <div class="reihe">${live ? `<button class="knopf zweit" data-a="modus" data-id="schau">Verkauf anhalten</button>` : `<button class="knopf" data-a="modus" data-id="live"${bereit ? "" : " disabled"}>Verkauf starten</button><button class="knopf zweit" data-a="modus" data-id="${schau ? "test" : "schau"}">${schau ? "Testkäufe zulassen" : "Bestellen ausschalten"}</button>`}</div></div>
  <details class="karte" data-d="geraet"${S.geraete.length ? "" : " open"}><summary>Meldungen aufs Gerät</summary><p>iPhone: Diese Seite über Teilen, „Zum Home-Bildschirm“ ablegen, dort öffnen und den Schlüssel einfügen. Android und Computer: direkt einschalten.</p><p>${S.geraete.length ? "An auf: " + S.geraete.map(g => esc(g.geraet || "Gerät")).join(", ") : "Noch auf keinem Gerät eingeschaltet."}</p><div class="reihe"><button class="knopf klein2" data-a="push_an">Auf diesem Gerät einschalten</button><button class="knopf zweit klein2" data-a="push_test">Probe-Meldung schicken</button></div><div class="reihe"><button class="textknopf" data-a="key_kopieren">Schlüssel kopieren</button><button class="textknopf" data-a="key_neu">Neuen Schlüssel erzeugen</button></div></details>
  <details class="karte" data-d="angaben"><summary>Shop und Impressum</summary><form data-form="einstellungen"><div class="gitter">${feld("shop_name", "Name des Shops", e.shop_name, 'required maxlength="60"')}${feld("inhaber", "Vor- und Nachname oder Firma", e.inhaber, 'maxlength="120"')}<label class="feld ganz"><span>Anschrift</span><textarea name="anschrift" rows="2" maxlength="300" placeholder="Straße und Hausnummer&#10;PLZ Ort">${esc(e.anschrift)}</textarea></label>${feld("email", "E-Mail", e.email, 'type="email"')}${feld("telefon", "Telefon", e.telefon)}<label class="feld"><span>Umsatzsteuer</span><select name="steuer"><option value="kleinunternehmer"${e.steuer === "kleinunternehmer" ? " selected" : ""}>Kleinunternehmer, keine MwSt.</option><option value="regelbesteuert"${e.steuer === "regelbesteuert" ? " selected" : ""}>19 % MwSt. im Preis enthalten</option></select></label>${feld("ust_id", "USt-IdNr. (wenn vorhanden)", e.ust_id)}${feld("versand", "Versandkosten in Euro", komma(e.versand_cent), 'inputmode="decimal" required')}${feld("frei", "Versandfrei ab Euro (leer: nie)", e.versand_frei_ab_cent ? komma(e.versand_frei_ab_cent) : "", 'inputmode="decimal"')}${feld("lieferzeit", "Lieferzeit", e.lieferzeit, 'required maxlength="60"')}</div><div class="fehlertext" role="alert"></div><button class="knopf klein2">Speichern</button></form></details>
  <details class="karte" data-d="paypal"><summary>PayPal verbinden</summary><ol class="schritte"><li>Auf <a href="https://developer.paypal.com/dashboard/applications/live" target="_blank" rel="noopener">developer.paypal.com</a> mit dem Geschäftskonto anmelden.</li><li>Oben „Live“ wählen, unter „Apps &amp; Credentials“ auf „Create App“ klicken.</li><li>Client ID und Secret hierher kopieren.</li></ol><p>Echte Zahlungen: <strong>${b.paypal_live ? "verbunden" : "nicht verbunden"}</strong>. PayPal-Sandbox: <strong>${b.paypal_sandbox ? "verbunden" : "nicht verbunden"}</strong>.</p><form data-form="paypal"><label class="feld"><span>Wofür</span><select name="umgebung"><option value="live">Echte Zahlungen (Live)</option><option value="sandbox">Testzahlungen (Sandbox)</option></select></label>${feld("id", "Client ID", "", 'required autocomplete="off"')}${feld("secret", "Secret", "", 'required type="password" autocomplete="off"')}<div class="fehlertext" role="alert"></div><button class="knopf klein2">Prüfen und verbinden</button></form></details>
  <details class="karte" data-d="mail"><summary>E-Mail verbinden</summary><p>${b.email ? `Verbunden. Meldungen gehen an <strong>${esc(b.meldung_an)}</strong>.` : "Zugangsdaten (SMTP) stehen in der Hilfe deines Mailanbieters. Nötig ist Port 465 (SSL). Bei Gmail brauchst du ein App-Passwort. Outlook-, Hotmail- und Live-Adressen können nicht senden, aber Meldungen empfangen."}</p><form data-form="smtp"><div class="gitter">${feld("host", "SMTP-Server", "", 'required placeholder="smtp.gmail.com" autocomplete="off"')}${feld("port", "Port", "465", 'required inputmode="numeric"')}${feld("user", "Benutzer", "", 'required autocomplete="off"')}${feld("pass", "Passwort", "", 'type="password" autocomplete="off"')}${feld("von", "Absender-Adresse (leer: Benutzer)", "", 'type="email"')}${feld("meldung_an", "Bestellungen melden an", b.meldung_an || "", 'type="email" required')}</div><div class="fehlertext" role="alert"></div><button class="knopf klein2">Prüfen und verbinden</button></form></details>
  <details class="karte" data-d="drucker"><summary>Drucker verbinden</summary><p>Ein kleines Programm auf einem Computer oder Raspberry Pi im selben WLAN holt die Aufträge ab und startet den Drucker. Der Computer muss dafür laufen.</p><form data-form="agent"><div class="gitter"><label class="feld"><span>Drucker</span><select name="typ"><option value="bambu">Bambu Lab (LAN-Modus)</option><option value="prusalink">Prusa (PrusaLink)</option><option value="moonraker">Klipper (Moonraker, Mainsail, Fluidd)</option><option value="octoprint">OctoPrint</option><option value="simulation">Ohne Drucker ausprobieren</option></select></label>${feld("adresse", "Adresse im WLAN", "", 'placeholder="192.168.178.50" autocomplete="off"')}${feld("code", "API-Schlüssel, Passwort oder Zugangscode", "", 'autocomplete="off"')}${feld("seriennummer", "Seriennummer (nur Bambu)", "", 'autocomplete="off"')}</div><p class="klein leise">Adresse und Code landen nur in der Datei auf deinem Computer.</p><button class="knopf klein2" style="margin-top:.8rem">Einstellungsdatei herunterladen</button></form><ol class="schritte"><li><a href="../agent/druck_agent.py" download>druck_agent.py</a> in denselben Ordner legen wie die Datei config.json.</li><li>Python 3 installieren, falls es fehlt.</li><li>Im Ordner <code>python druck_agent.py</code> starten.</li></ol></details>
  <details class="karte" data-d="test"><summary>Testdaten</summary><p>Testbestellungen verschwinden nach 14 Tagen von selbst.</p><button class="knopf zweit klein2" data-a="test_loeschen">Testbestellungen jetzt löschen</button></details>`;
}

// ---------- Anzeige ----------
const ANSICHT = { auftraege, filament, produkte, einrichtung };
function zeichnen(erzwingen) {
  const html = ANSICHT[reiter]();
  if (!erzwingen && (html === gezeichnet || reiter !== "auftraege" || (bereich.contains(document.activeElement) && document.activeElement.matches("input, select")))) return;
  const offen = [...bereich.querySelectorAll("details[open]")].map(d => d.dataset.d), warSchon = bereich.dataset.r === reiter;
  const eingaben = warSchon && reiter === "auftraege" ? [...bereich.querySelectorAll(".karte [data-f]")].map(i => [i.closest(".karte").id, i.dataset.f, i.value]) : [];
  bereich.innerHTML = gezeichnet = html; bereich.dataset.r = reiter;
  if (warSchon) offen.forEach(d => { const e = $(`details[data-d="${d}"]`, bereich); if (e) e.open = true; });
  eingaben.forEach(([k, f, v]) => { const i = document.getElementById(k)?.querySelector(`[data-f="${f}"]`); if (i) i.value = v; });
  document.querySelectorAll(".reiter button").forEach(b => b.dataset.r === reiter ? b.setAttribute("aria-current", "page") : b.removeAttribute("aria-current"));
  $("#modus").textContent = ({ live: "Verkauf läuft", schau: "Schaufenster" })[S.einstellungen.modus] || "Testbetrieb";
}
async function holen(erzwingen) {
  clearTimeout(uhr);
  try {
    S = await adm("stand");
    const neu = S.ereignisse[0]?.id ?? 0;
    if (letztesEreignis !== null && neu > letztesEreignis) toast(S.ereignisse[0].titel);
    letztesEreignis = neu;
    $("#anmelden").hidden = true; $("#app").hidden = false; zeichnen(erzwingen);
  } catch (x) {
    if (x.status === 401) { abmelden(x.message); return; }
    if (S) toast(x.message); else { $("#app").hidden = false; bereich.innerHTML = `<div class="karte"><p>${esc(x.message)}</p></div>`; }
  }
  if (!document.hidden) uhr = setTimeout(holen, 6000);
}
document.addEventListener("visibilitychange", () => { if (!document.hidden && key) holen(); });
function abmelden(grund) { key = null; S = null; localStorage.removeItem("ds_werkstatt"); $("#app").hidden = true; $("#anmelden").hidden = false; $("#anmelden .fehlertext").textContent = grund || ""; }
async function anmelden(k) { key = k; localStorage.setItem("ds_werkstatt", k); await holen(true); const z = location.hash.match(/^#b-[\w-]+$/); if (z) document.getElementById(z[0].slice(1))?.scrollIntoView({ block: "center" }); }

function lieferschein(b) {
  $("#zettel").innerHTML = `<div class="an">${esc([b.name, b.strasse, b.zusatz, `${b.plz} ${b.ort}`].filter(Boolean).join("\n"))}</div><h2>Lieferschein ${esc(b.nr)}</h2><p>${esc(S.einstellungen.shop_name)}${S.einstellungen.anschrift ? ", " + esc(S.einstellungen.anschrift.replace(/\n/g, ", ")) : ""}</p><table>${b.posten.map(p => `<tr><td>${p.menge} x</td><td>${esc(p.name)} in ${esc(p.farbe_name)}</td></tr>`).join("")}</table>`;
  document.body.classList.add("druckt"); print(); document.body.classList.remove("druckt");
}
const b64 = s => Uint8Array.from(atob((s + "=".repeat((4 - s.length % 4) % 4)).replace(/-/g, "+").replace(/_/g, "/")), c => c.charCodeAt(0));
async function pushAn() {
  if (!("serviceWorker" in navigator) || !("PushManager" in window)) throw new Error(/iPhone|iPad/.test(navigator.userAgent) ? "Auf dem iPhone geht das nur über das Symbol auf dem Home-Bildschirm: Teilen, „Zum Home-Bildschirm“, dort öffnen." : "Dieser Browser kann keine Meldungen empfangen.");
  if (await Notification.requestPermission() !== "granted") throw new Error("Meldungen sind für diese Seite blockiert. Bitte in den Browser-Einstellungen erlauben.");
  const r = await navigator.serviceWorker.register("sw.js"); await navigator.serviceWorker.ready;
  const alt = await r.pushManager.getSubscription(); if (alt) await alt.unsubscribe();
  const abo = await r.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: b64(S.vapid) });
  const u = navigator.userAgent, geraet = /iPhone/.test(u) ? "iPhone" : /iPad/.test(u) ? "iPad" : /Android/.test(u) ? "Android" : /Mac/.test(u) ? "Mac" : /Windows/.test(u) ? "Windows" : "Computer";
  await adm("push_an", { abo: abo.toJSON(), geraet }); await adm("push_test");
  toast("Eingeschaltet. Die Probe-Meldung müsste gleich da sein.");
}

const AKTION = {
  einrichtung() { reiter = "einrichtung"; zeichnen(true); $('[data-d="drucker"]').open = true; $('[data-d="drucker"]').scrollIntoView(); return "still"; },
  push_an: pushAn,
  async push_test() { const r = await adm("push_test"); toast(`Probe-Meldung an ${r.geraete} ${r.geraete === 1 ? "Gerät" : "Geräte"} geschickt.`); },
  platte_frei: id => adm("platte_frei", { drucker: id }),
  von_hand: id => adm("von_hand", { id: +id }), nochmal: id => adm("nochmal", { id: +id }),
  async echt(id) { if (!confirm("Diesen Testauftrag wirklich auf dem echten Drucker starten?")) return "still"; await adm("echt", { id: +id }); },
  async versenden(id, k) { const c = k.closest(".karte"); const r = await adm("versenden", { id, dienst: $('[data-f="dienst"]', c).value, sendungsnummer: $('[data-f="sendungsnummer"]', c).value }); toast(r.mail ? "Versand freigegeben, die Versandmail ist raus." : "Versand freigegeben."); },
  async storno(id) { const b = [...S.offen, ...S.alt].find(x => x.id === id); if (!confirm(`Bestellung ${b.nr} stornieren und ${eur(b.summe_cent)} erstatten?`)) return "still"; await adm("storno", { id }); toast("Storniert und erstattet."); },
  zettel(id) { lieferschein([...S.offen, ...S.alt].find(x => x.id === id)); return "still"; },
  async rolle(id) { await adm("filament", { filament: { id, gramm_rest: 1000 } }); toast("Rolle mit 1000 g eingetragen."); },
  neu() { bearbeitet = { name: "", kurz: "", beschreibung: "", masse: "", kategorie: "sonstiges", farben: S.filament.map(f => f.id), bilder: {}, aktiv: true, ist_muster: false }; zeichnen(true); scrollTo(0, 0); return "still"; },
  bearbeiten(id) { bearbeitet = structuredClone(S.produkte.find(p => p.id === id)); zeichnen(true); scrollTo(0, 0); return "still"; },
  zurueck() { bearbeitet = null; zeichnen(true); return "still"; },
  async produkt_loeschen(id) { if (!confirm("Dieses Produkt löschen? Alte Bestellungen bleiben erhalten.")) return "still"; await adm("produkt_loeschen", { id }); bearbeitet = null; },
  async modus(id) { if (!confirm({ live: "Ab jetzt zahlen Kunden echtes Geld. Verkauf starten?", test: "Testkäufe zulassen? Besucher können dann bestellen, ohne zu bezahlen. Geliefert wird nichts.", schau: "Bestellen ausschalten? Besucher sehen dann nur noch die Produkte." }[id])) return "still"; await adm("einstellungen", { einstellungen: { modus: id } }); },
  async key_kopieren() { await navigator.clipboard.writeText(key); toast("Schlüssel kopiert."); return "still"; },
  async key_neu() { if (!confirm("Alle anderen Geräte müssen sich danach neu anmelden. Weiter?")) return "still"; key = (await adm("schluessel_neu")).schluessel; localStorage.setItem("ds_werkstatt", key); toast("Neuer Schlüssel gilt. Bitte kopieren und sicher aufbewahren."); },
  async test_loeschen() { if (!confirm("Alle Testbestellungen löschen?")) return "still"; const r = await adm("test_loeschen"); toast(`${r.geloescht} Testbestellungen gelöscht.`); },
};
bereich.addEventListener("click", async e => {
  const k = e.target.closest("[data-a]"); if (!k || k.disabled) return;
  k.disabled = true;
  try { if (await AKTION[k.dataset.a](k.dataset.id, k) !== "still") await holen(true); }
  catch (x) { toast(x.message); } finally { k.disabled = false; }
});
document.querySelector(".reiter").addEventListener("click", e => { const b = e.target.closest("[data-r]"); if (!b) return; reiter = b.dataset.r; bearbeitet = null; zeichnen(true); scrollTo(0, 0); });

bereich.addEventListener("change", async e => {
  const i = e.target, d = i.files?.[0];
  if ("platz" in i.dataset) { try { await adm("filament", { filament: { id: i.form.dataset.id, platz: i.value ? +i.value : null } }); toast("Gespeichert."); } catch (x) { toast(x.message); } return holen(true); }
  if (!d || !bearbeitet) return;
  try {
    if (i.dataset.bild) {
      const r = i.nextElementSibling; r.textContent = "Lädt …";
      const z = await hochladen("bild", await verkleinern(d), d.name.replace(/\.\w+$/, "") + ".webp");
      bearbeitet.bilder[i.dataset.bild] = z.oeffentlich; $(".fehlertext", bereich).textContent = ""; r.innerHTML = `<img src="${esc(z.oeffentlich)}" alt="">`;
    } else if ("datei" in i.dataset) {
      const n = $("#dateiname"); n.textContent = "Lädt …";
      const z = await hochladen("datei", d, d.name); bearbeitet.datei = z.pfad; bearbeitet.datei_name = d.name; n.textContent = d.name;
    }
  } catch (x) { toast(x.message); if (i.dataset.bild) i.nextElementSibling.textContent = "Bild wählen"; else $("#dateiname").textContent = bearbeitet.datei_name || "Noch keine Datei"; }
});
const FORM = {
  async filament(d, f) { const x = f.dataset.id ? { id: f.dataset.id, gramm_rest: +d.gramm_rest, warn_ab: +d.warn_ab, platz: d.platz ? +d.platz : null, aktiv: "aktiv" in d } : { ...d, gramm_rest: +d.gramm_rest }; await adm("filament", { filament: x }); toast("Gespeichert."); },
  async produkt(d, f) {
    const b = bearbeitet; if (!Object.keys(b.bilder).length) throw new Error("Bitte mindestens ein Bild hochladen.");
    if (!(geld(d.preis) > 0)) throw new Error("Bitte einen Preis eintragen, zum Beispiel 12,90.");
    await adm("produkt", { produkt: { id: b.id, name: d.name, kurz: d.kurz, beschreibung: d.beschreibung, masse: d.masse, kategorie: d.kategorie, preis_cent: geld(d.preis), gramm: +d.gramm, minuten: +d.minuten, reihenfolge: +d.reihenfolge, farben: new FormData(f).getAll("farbe"), bilder: b.bilder, datei: b.datei, datei_name: b.datei_name, aktiv: "aktiv" in d, ist_muster: "ist_muster" in d } });
    bearbeitet = null; toast("Produkt gespeichert.");
  },
  async einstellungen(d) { const { versand, frei, ...r } = d; await adm("einstellungen", { einstellungen: { ...r, versand_cent: geld(versand), versand_frei_ab_cent: frei ? geld(frei) : null } }); toast("Gespeichert."); },
  async paypal(d) { await adm("paypal", d); toast("PayPal ist verbunden."); },
  async smtp(d) { await adm("smtp", { ...d, port: +d.port }); toast("E-Mail ist verbunden, die Probe-Mail ist raus."); },
  async agent(d) {
    if (S.einstellungen.agent && !confirm("Es gibt schon eine Verbindung. Die alte Einstellungsdatei gilt danach nicht mehr. Weiter?")) return;
    const { schluessel } = await adm("agent");
    const a = document.createElement("a"); a.href = URL.createObjectURL(new Blob([JSON.stringify({ shop: DS_API, schluessel, drucker: { typ: d.typ, adresse: d.adresse.trim(), code: d.code.trim(), seriennummer: d.seriennummer.trim() } }, null, 2)], { type: "application/json" }));
    a.download = "config.json"; a.click(); toast("config.json ist heruntergeladen.");
  },
};
bereich.addEventListener("submit", async e => {
  e.preventDefault(); const f = e.target, k = f.querySelector("button:not([type=button])"), fehler = $(".fehlertext", f); if (k.disabled) return;
  if (fehler) fehler.textContent = ""; k.disabled = true;
  try { await FORM[f.dataset.form](Object.fromEntries(new FormData(f)), f); await holen(true); }
  catch (x) { if (fehler) fehler.textContent = x.message; else toast(x.message); } finally { k.disabled = false; }
});
$("#anmelden").addEventListener("submit", e => { e.preventDefault(); const k = e.target.k.value.trim(); e.target.reset(); if (k) anmelden(k); });

const ausLink = location.hash.match(/^#k=([\w-]{20,})$/);
if (ausLink) history.replaceState(null, "", location.pathname);
const gespeichert = ausLink?.[1] || localStorage.getItem("ds_werkstatt");
if (gespeichert) anmelden(gespeichert); else abmelden();
