// Shop: Startseite mit Kacheln, Produktansicht, Warenkorb mit Kasse
let shop, produkte = [], farben = [], laeuft = false;
const ansicht = $("#ansicht"), start = $("#start");
const farbe = id => farben.find(f => f.id === id);
const produkt = id => produkte.find(p => p.id === id);
const kategorie = id => KATEGORIEN.find(k => k.id === id);
const bild = (p, f) => p.bilder[f] || p.bilder.alle || Object.values(p.bilder)[0] || "";
const korbLesen = () => { try { const k = JSON.parse(localStorage.getItem("ds_korb")); return Array.isArray(k) ? k.filter(x => x && x.p && x.f && x.m > 0) : []; } catch { return []; } };
let korb = korbLesen();
const teile = () => korb.reduce((s, x) => s + x.m, 0);
function korbSpeichern() {
  try { localStorage.setItem("ds_korb", JSON.stringify(korb)); } catch { /* privater Modus: Warenkorb gilt nur für diese Seite */ }
  $("#korbzahl").textContent = teile();
}
function hinein(p, f, m = 1) {
  const x = korb.find(y => y.p === p && y.f === f);
  if (x) x.m = Math.min(10, x.m + m); else korb.push({ p, f, m });
  korbSpeichern();
}
let meldungAus;
function melden(text) {
  $("#meldung span").textContent = text; $("#meldung").hidden = false;
  clearTimeout(meldungAus); meldungAus = setTimeout(() => { $("#meldung").hidden = true; }, 5000);
}
const farbwahl = (p, gewaehlt, name, namen) => `<fieldset class="farben${namen ? " namen" : ""}"><legend class="${namen ? "" : "sprung"}">Farbe</legend>${p.farben.map(id => { const f = farbe(id);
  return `<label title="${esc(f.name)}"><input type="radio" name="${name}" value="${esc(id)}"${id === gewaehlt ? " checked" : ""}${namen ? "" : ` aria-label="${esc(f.name)}"`}><i style="--f:${esc(f.hex)}"></i>${namen ? `<span>${esc(f.name)}</span>` : ""}</label>`; }).join("")}</fieldset>`;

// Kacheln und Menü stehen sofort, die Anzahl kommt mit den Produkten
$("#kacheln").innerHTML = KATEGORIEN.map(k => `<a class="kachel${k.hell ? " hell" : ""}" href="#/k/${k.id}" data-k="${k.id}" style="--k:${k.farbe}"><img src="assets/bilder/kachel-${k.id}.webp" alt="" width="800" height="800"><strong>${esc(k.name)}</strong><span class="klein">&nbsp;</span></a>`).join("");
$("#menue").innerHTML = KATEGORIEN.map(k => `<a href="#/k/${k.id}" data-k="${k.id}">${esc(k.name)}</a>`).join("") + `<a href="#ablauf" data-wenn="bestellen" hidden>Ablauf</a>`;

const karte = (p, wo) => `<article class="ware" data-p="${esc(p.id)}">
    <a class="bild" href="#/p/${esc(p.id)}" tabindex="-1" aria-hidden="true"><img src="${esc(bild(p, p.farben[0]))}" alt="" width="900" height="1125" loading="lazy"></a>
    <div class="kopfzeile"><h3><a href="#/p/${esc(p.id)}">${esc(p.name)}</a></h3><span class="preis">${eur(p.preis_cent)}</span></div>
    <p class="leise">${esc(p.kurz)}</p>
    <div class="unten">${farbwahl(p, p.farben[0], `${wo}-${p.id}`)}${shop.bestellen ? `<button class="knopf" data-rein aria-label="${esc(p.name)} in den Warenkorb">In den Warenkorb</button>` : ""}</div>
  </article>`;
const ausKategorie = k => produkte.filter(p => (kategorie(p.kategorie) || KATEGORIEN.at(-1)) === k);
function regal() {
  $("#regal").innerHTML = KATEGORIEN.map(k => { const l = ausKategorie(k), kachel = $(`.kachel[data-k="${k.id}"]`); kachel.hidden = !l.length; $("span", kachel).textContent = l.length === 1 ? "1 Produkt" : `${l.length} Produkte`;
    return l.length ? `<section data-k="${k.id}" aria-labelledby="h-${k.id}"><div class="reihentitel"><h2 id="h-${k.id}" tabindex="-1">${esc(k.name)}</h2><a href="#/" hidden>Alle Produkte zeigen</a></div><div class="regal">${l.map(p => karte(p, "r")).join("")}</div></section>` : ""; }).join("") || `<p>Gerade ist nichts im Regal. Schau bald wieder vorbei.</p>`;
  $("#preisnotiz").textContent = `${shop.bestellen ? "" : "Bestellen ist noch nicht möglich. "}${shop.steuer === "regelbesteuert" ? "Alle Preise inkl. 19 % MwSt." : "Endpreise, keine MwSt. ausgewiesen (§ 19 UStG)"}, zzgl. ${eur(shop.versand_cent)} Versand${shop.versand_frei_ab_cent ? `, ab ${eur(shop.versand_frei_ab_cent)} versandfrei` : ""}.${shop.bestellen ? " Lieferung nur innerhalb Deutschlands, Zahlung mit PayPal." : ""}`;
}
$("#inhalt").addEventListener("change", e => { const w = e.target.closest(".ware"); if (w) $("img", w).src = bild(produkt(w.dataset.p), e.target.value); });
$("#inhalt").addEventListener("click", e => {
  if (!e.target.closest("[data-rein]")) return;
  const w = e.target.closest(".ware"), f = $("input:checked", w).value, p = produkt(w.dataset.p);
  hinein(p.id, f); melden(`${p.name} in ${farbe(f).name} liegt im Warenkorb.`);
});

const mengenwahl = (m, was) => `<span class="menge"><button type="button" data-m="-1" aria-label="${esc(was)}: eins weniger"${m <= 1 ? " disabled" : ""}>−</button><output>${m}</output><button type="button" data-m="1" aria-label="${esc(was)}: eins mehr"${m >= 10 ? " disabled" : ""}>+</button></span>`;

function zeigeProdukt(p) {
  let f = p.farben[0], m = 1;
  const hersteller = [shop.inhaber, shop.anschrift, shop.email].filter(Boolean).join("\n"), k = kategorie(p.kategorie) || KATEGORIEN.at(-1), l = ausKategorie(k), i = l.indexOf(p);
  const weitere = [...l.slice(i + 1), ...l.slice(0, i)].slice(0, 3);
  ansicht.innerHTML = `<a class="zurueck" href="${letzteListe}">Zurück zur Übersicht</a><div class="zwei">
    <img class="gross haft" src="${esc(bild(p, f))}" alt="${esc(p.name)} in ${esc(farbe(f).name)}" width="900" height="1125">
    <div class="stapel"><div><h1 tabindex="-1">${esc(p.name)}</h1></div>
      <div><span class="preis" style="font-size:1.9rem">${eur(p.preis_cent)}</span><div class="leise klein">${esc(steuerText(shop))}, zzgl. ${eur(shop.versand_cent)} Versand</div></div>
      <p style="white-space:pre-line">${esc(p.beschreibung || p.kurz)}</p>
      ${farbwahl(p, f, "farbe", true)}
      ${shop.bestellen ? `<div class="reihe" id="menge">${mengenwahl(1, "Menge")}</div>
      <div class="reihe"><button class="knopf" id="kaufen">Jetzt kaufen</button><button class="knopf zweit" id="rein">In den Warenkorb</button></div>` : `<p><strong>Bestellen ist noch nicht möglich.</strong></p>`}
      <dl class="daten"><dt>Größe</dt><dd>${esc(p.masse || "siehe Beschreibung")}</dd><dt>Material</dt><dd>${esc(farbe(f).material)}</dd><dt>Druckzeit</dt><dd>etwa ${dauer(p.minuten)}</dd>${shop.bestellen ? `<dt>Lieferzeit</dt><dd>${esc(shop.lieferzeit)}</dd>` : ""}${hersteller ? `<dt>Hersteller</dt><dd>${esc(hersteller)}</dd>` : ""}</dl>
      ${bild(p, f).startsWith("assets/") ? `<p class="klein leise">${p.ist_muster && shop.bestellen ? "Testprodukt. " : ""}Das Bild ist aus dem 3D-Modell berechnet. Dekoration gehört nicht dazu.</p>` : ""}</div></div>
    ${weitere.length ? `<section class="weitere"><div class="reihentitel"><h2>Mehr aus ${esc(k.name)}</h2><a href="#/k/${k.id}">Alle zeigen</a></div><div class="regal">${weitere.map(x => karte(x, "w")).join("")}</div></section>` : ""}`;
  $(".zwei .farben", ansicht).addEventListener("change", e => { f = e.target.value; const b = $(".gross", ansicht); b.src = bild(p, f); b.alt = `${p.name} in ${farbe(f).name}`; });
  if (!shop.bestellen) return;
  $("#menge").addEventListener("click", e => { const d = e.target.closest("[data-m]"); if (!d) return; m += +d.dataset.m; $("#menge").innerHTML = mengenwahl(m, "Menge"); ($(`#menge [data-m="${d.dataset.m}"]:not(:disabled)`) || $("#menge button:not(:disabled)")).focus(); });
  $("#rein").addEventListener("click", () => { hinein(p.id, f, m); melden(`${m} x ${p.name} in ${farbe(f).name} ${m > 1 ? "liegen" : "liegt"} im Warenkorb.`); });
  $("#kaufen").addEventListener("click", () => { hinein(p.id, f, m); location.hash = "#/kasse"; });
}

const summen = () => {
  const waren = korb.reduce((s, x) => s + x.m * produkt(x.p).preis_cent, 0);
  const versand = shop.versand_frei_ab_cent && waren >= shop.versand_frei_ab_cent ? 0 : shop.versand_cent;
  return { waren, versand, summe: waren + versand };
};
const MUSTER = { name: "Max Mustermann", email: "max@example.com", strasse: "Teststraße 1", zusatz: "", plz: "60311", ort: "Frankfurt am Main" };
function kasseListe() {
  const s = summen();
  $("#posten").innerHTML = korb.map((x, i) => { const p = produkt(x.p), n = farbe(x.f).name;
    return `<li data-i="${i}"><img src="${esc(bild(p, x.f))}" alt="" width="76" height="92"><div><strong>${esc(p.name)} in ${esc(n)}</strong><span class="leise klein">${esc(p.masse)}, ${esc(farbe(x.f).material)}</span><div class="reihe" style="margin-top:.4rem">${mengenwahl(x.m, p.name)}<button type="button" class="textknopf klein" data-weg aria-label="${esc(p.name)} in ${esc(n)} entfernen">Entfernen</button></div></div><span class="preis">${eur(x.m * p.preis_cent)}</span></li>`; }).join("");
  $("#summe").innerHTML = `<tr><td>Zwischensumme</td><td>${eur(s.waren)}</td></tr><tr><td>Versand innerhalb Deutschlands</td><td>${s.versand ? eur(s.versand) : "frei"}</td></tr><tr class="ende"><td>Gesamt</td><td>${eur(s.summe)}</td></tr>`;
}
function zeigeKasse() {
  const vorher = korb.length;
  korb = korb.filter(x => produkt(x.p)?.farben.includes(x.f)); if (korb.length !== vorher) korbSpeichern();
  if (!korb.length) { ansicht.innerHTML = `<div style="padding-block:3rem 6rem"><h1 tabindex="-1">Dein Warenkorb ist leer</h1><p style="margin:1.2rem 0">Such dir etwas aus, wir drucken es dann für dich.</p><a class="knopf" href="#/">Produkte ansehen</a></div>`; return; }
  let k = {}; try { k = JSON.parse(sessionStorage.getItem("ds_kunde")) || {}; } catch { /* leer */ }
  if (shop.modus === "test") k = { ...MUSTER, ...k };
  const feld = (n, l, extra = "") => `<label class="feld"><span>${l}</span><input name="${n}" value="${esc(k[n])}" ${extra}></label>`;
  ansicht.innerHTML = `<h1 tabindex="-1" style="padding-top:1.5rem">Kasse</h1><form class="zwei" id="kasse" novalidate>
    <div><h2 style="margin-bottom:1rem">Lieferadresse</h2>
      ${shop.modus === "test" ? `<p class="leise">Für den Test ist schon alles ausgefüllt. Bitte keine echten Daten eintragen.</p>` : ""}
      ${feld("name", "Vor- und Nachname", 'autocomplete="name" required maxlength="100"')}
      ${feld("email", "E-Mail für Bestätigung und Versandinfo", 'type="email" autocomplete="email" required maxlength="200"')}
      ${feld("strasse", "Straße und Hausnummer", 'autocomplete="address-line1" required maxlength="120"')}
      ${feld("zusatz", "Zusatz (wenn nötig)", 'autocomplete="address-line2" maxlength="120"')}
      <div class="plzort">${feld("plz", "PLZ", 'inputmode="numeric" autocomplete="postal-code" required pattern="[0-9]{5}" maxlength="5"')}${feld("ort", "Ort", 'autocomplete="address-level2" required maxlength="80"')}</div>
    </div>
    <div class="kasten haft"><h2>Deine Bestellung</h2><ul class="posten" id="posten"></ul><table class="summe" id="summe"></table>
      <p class="klein leise">${esc(steuerText(shop))}. Lieferzeit ${esc(shop.lieferzeit)}.</p>
      <div class="fehlertext" id="kfehler" role="alert"></div>
      <button class="knopf voll" id="bestellen">${shop.testkauf ? "Testkauf abschließen" : "Zahlungspflichtig bestellen"}</button>
      <p class="klein leise" style="margin:.9rem 0 0">${shop.testkauf ? "Es wird nichts abgebucht." : "Du bezahlst im nächsten Schritt bei PayPal, auch ohne PayPal-Konto."} Es gelten unsere <a href="agb.html">AGB</a> und die <a href="widerruf.html">Widerrufsbelehrung</a>. Wie wir mit deinen Daten umgehen, steht im <a href="datenschutz.html">Datenschutz</a>.</p></div></form>`;
  kasseListe();
  const form = $("#kasse"), fehler = $("#kfehler");
  $("#posten").addEventListener("click", e => {
    const li = e.target.closest("li"), d = e.target.closest("[data-m]"), weg = e.target.closest("[data-weg]"); if (!li || !(d || weg) || laeuft) return;
    const i = +li.dataset.i; if (weg) korb.splice(i, 1); else korb[i].m += +d.dataset.m;
    korbSpeichern(); if (!korb.length) return zeige(); kasseListe();
    const neu = $(`#posten li[data-i="${Math.min(i, korb.length - 1)}"]`); ((d && $(`[data-m="${d.dataset.m}"]:not(:disabled)`, neu)) || $("button:not(:disabled)", neu)).focus();
  });
  form.addEventListener("input", () => { try { sessionStorage.setItem("ds_kunde", JSON.stringify(Object.fromEntries(new FormData(form)))); } catch { /* egal */ } });
  form.addEventListener("submit", async e => {
    e.preventDefault(); if (laeuft) return;
    fehler.textContent = "";
    const falsch = [...form.elements].find(x => x.willValidate && !x.checkValidity());
    if (falsch) { fehler.textContent = ({ name: "Bitte trage deinen Namen ein.", email: "Bitte trage eine gültige E-Mail-Adresse ein.", strasse: "Bitte trage Straße und Hausnummer ein.", plz: "Die Postleitzahl braucht fünf Ziffern.", ort: "Bitte trage den Ort ein." })[falsch.name]; falsch.focus(); return; }
    const b = $("#bestellen"), text = b.textContent; laeuft = true; b.disabled = true; b.textContent = "Einen Moment …";
    try {
      const r = await api("bestellen", { kunde: Object.fromEntries(new FormData(form)), posten: korb.map(x => ({ produkt: x.p, farbe: x.f, menge: x.m })), summe_cent: summen().summe });
      if (r.weiter) { location.href = r.weiter; return; }
      korb = []; korbSpeichern(); location.href = "bestellung/?t=" + encodeURIComponent(r.token);
    } catch (x) { fehler.textContent = x.message; b.disabled = false; b.textContent = text; laeuft = false; }
  });
}

// Übersicht (alle oder eine Kategorie), Produkt oder Kasse. Zurück zur Übersicht landet an derselben Stelle.
let letzteListe = "#/", stelle = 0;
history.scrollRestoration = "manual";
function zeige(ersterAufruf) {
  const [, art, id] = location.hash.split("/"), p = art === "p" && produkt(id), k = art === "k" && kategorie(id), kasse = art === "kasse" && shop.bestellen;
  const liste = !p && !kasse, vorherListe = !start.hidden;
  if (vorherListe) stelle = scrollY;
  $("#meldung").hidden = true;
  start.hidden = !liste; ansicht.hidden = liste;
  document.title = `${p ? p.name + " – " : kasse ? "Kasse – " : k ? k.name + " – " : ""}${shop.shop_name}${liste && !k ? ": Nützliches aus dem 3D-Drucker" : ""}`;
  document.querySelectorAll("a[data-k]").forEach(a => k && a.dataset.k === k.id ? a.setAttribute("aria-current", "true") : a.removeAttribute("aria-current"));
  if (!liste) {
    if (p) zeigeProdukt(p); else zeigeKasse();
    scrollTo({ top: 0, behavior: "instant" }); $("h1", ansicht)?.focus({ preventScroll: true }); return;
  }
  ansicht.innerHTML = "";
  document.querySelectorAll("#regal section").forEach(s => { s.hidden = !!k && s.dataset.k !== k.id; $(".reihentitel a", s).hidden = !k; });
  const hash = k ? "#/k/" + k.id : "#/", zurueck = !vorherListe && hash === letzteListe, anker = location.hash.match(/^#(produkte|ablauf)$/);
  letzteListe = hash;
  if (anker && !$("#" + anker[1]).hidden) $("#" + anker[1]).scrollIntoView();
  else if (zurueck) scrollTo({ top: stelle, behavior: "instant" });
  else if (k) { const h = $("#h-" + k.id); (h || $("#produkte")).scrollIntoView(ersterAufruf || !vorherListe ? { behavior: "instant" } : {}); h?.focus({ preventScroll: true }); }
  else if (!ersterAufruf) scrollTo({ top: 0, behavior: "instant" });
}
async function laden() {
  $("#regal").innerHTML = `<p class="leise" role="status">Produkte werden geladen …</p>`;
  try { ({ shop, produkte, farben } = await api("start")); }
  catch (x) { start.hidden = false; $("#regal").innerHTML = `<div role="alert"><p>${esc(x.message)}</p><button class="knopf" id="nochmal">Noch einmal laden</button></div>`; $("#nochmal").onclick = laden; return; }
  shopAngaben(shop); regal(); zeige(true);
  addEventListener("hashchange", () => zeige());
}
// Zurück von PayPal aus dem Browser-Speicher: Knopf wieder freigeben
addEventListener("pageshow", e => { if (e.persisted) location.reload(); });
addEventListener("storage", e => { if (e.key === "ds_korb") { korb = korbLesen(); $("#korbzahl").textContent = teile(); } });
korbSpeichern(); laden();
