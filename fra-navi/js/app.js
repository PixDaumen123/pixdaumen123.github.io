/* =====================================================================
   FRA Navi – Oberfläche
   Ablauf: von → nach → zeit → navi → da
   Alles läuft auf dem Gerät. Ohne Live-Daten geht keine Eingabe hinaus.
   ===================================================================== */
import { leseGate, leseFlug, nurBereich, ort, ORTE, airlineOrt, naechsterFlugsteig, vonGps } from "./flughafen.js";
import { plane, ZEITEN } from "./wege.js";
import { erzeugeKarte } from "./karte.js";
import { zeichen } from "./zeichen.js";
import { LIVE, holeFlug, abstandAbfrage, vorfuehrFlug } from "./live.js";

const $ = (s, w = document) => w.querySelector(s);
const esc = s => String(s ?? "").replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
const speicher = {
  lies(k) { try { return JSON.parse(localStorage.getItem("fraNavi." + k)); } catch { return null; } },
  schreib(k, v) { try { v === null ? localStorage.removeItem("fraNavi." + k) : localStorage.setItem("fraNavi." + k, JSON.stringify(v)); } catch { /* privates Fenster */ } },
};

/* ---- Sprache --------------------------------------------------------------- */
const SPRACHEN = { de: "Deutsch", en: "English", tr: "Türkçe", ar: "العربية", zh: "中文", es: "Español", fr: "Français", ru: "Русский" };
const STIMME = { de: "de-DE", en: "en-GB", tr: "tr-TR", ar: "ar-SA", zh: "zh-CN", es: "es-ES", fr: "fr-FR", ru: "ru-RU" };
let sprache = "de", texte = {};
function t(k, w = {}) {
  const s = texte[k];
  if (s === undefined) { console.warn("Text fehlt:", k); return k; }
  return s.replace(/\{(\w+)\}/g, (m, x) => (w[x] !== undefined ? w[x] : m));
}
async function ladeSprache(l) {
  const neu = SPRACHEN[l] ? l : "en";
  texte = (await import(`./sprachen/${neu}.js`)).default;
  sprache = neu;
  document.documentElement.lang = sprache;
  document.documentElement.dir = sprache === "ar" ? "rtl" : "ltr";
  document.title = t("titel");
  speicher.schreib("sprache", sprache);
}

/* ---- Zeit: immer Ortszeit Frankfurt, egal wie das Handy eingestellt ist ------ */
const uhr = ms => new Intl.DateTimeFormat(sprache === "ar" ? "ar-u-nu-latn" : sprache, { hour: "2-digit", minute: "2-digit", hourCycle: "h23", timeZone: "Europe/Berlin" }).format(ms);
function berlin(ms = Date.now()) {
  const p = Object.fromEntries(new Intl.DateTimeFormat("en-CA", { timeZone: "Europe/Berlin", hourCycle: "h23", year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit", second: "2-digit" }).formatToParts(ms).map(x => [x.type, x.value]));
  return { ...p, versatz: Date.UTC(p.year, p.month - 1, p.day, p.hour, p.minute, p.second) - Math.floor(ms / 1000) * 1000 };
}
/** „14:35“ → Zeitpunkt; liegt er mehr als 3 Stunden zurück, ist morgen gemeint */
export function abflugAus(text, jetzt = Date.now()) {
  const m = String(text ?? "").match(/^(\d{1,2}):(\d{2})$/);
  if (!m || m[1] > 23 || m[2] > 59) return null;
  const b = berlin(jetzt);
  let ms = Date.UTC(b.year, b.month - 1, b.day, m[1], m[2]) - b.versatz;
  if (ms < jetzt - 3 * 3600e3) ms += 24 * 3600e3;
  return ms;
}

/* ---- Zustand ----------------------------------------------------------------- */
const LEER = { ansicht: "von", von: null, nach: null, ab: null, schritt: 0, seit: 0, modus: "", start: 0, flug: null, meldung: [], umleiten: false, sauber: null, teil: null };
let Z = { ...LEER, langsam: false };
let route = null, karteKlein = null, karteGross = null, gps = null, gpsStand = null, wach = null, abfrage = 0, fragt = false, zuGemacht = false;

const ortText = o => (o.art === "ort" ? o.id : o.nr == null ? o.bereich : o.name);
const ortAus = s => (!s ? null : Object.keys(ORTE).includes(s) ? ort(s) : /^(BS|BN|T3)$/.test(s) ? nurBereich(s) : (g => (g.fehler ? null : g))(leseGate(s)));
const ORT_NAME = { t1: "ortT1", t3: "ortT3", regio: "ortRegio", fern: "ortFern", gepaeck: "ortGepaeck", ausgang: "ortAusgang", taxi: "ortTaxi", bus: "ortBus" };
const name = o => (o.art === "ort" ? t(ORT_NAME[o.id]) : o.bereich === "T3" ? t("terminal", { t: 3 }) : o.name);

function merke() {
  const { ansicht, ab, schritt, seit, modus, langsam, sauber, flug } = Z;
  speicher.schreib("stand", Z.von && Z.nach && modus !== "demo" ? { ansicht, ab, schritt, seit, modus, langsam, sauber, flug, von: ortText(Z.von), nach: ortText(Z.nach), am: Date.now() } : null);
}

/* ---- Ansichten wechseln: der Zurück-Knopf des Handys funktioniert --------------- */
const verlauf = () => ({ ansicht: Z.ansicht, schritt: Z.schritt, teil: Z.teil, umleiten: Z.umleiten, von: Z.von && ortText(Z.von), nach: Z.nach && ortText(Z.nach) });
function gehe(ansicht, werte = {}, { ersetze = false } = {}) {
  Object.assign(Z, { teil: null }, werte, { ansicht });
  ersetze ? history.replaceState(verlauf(), "") : history.pushState(verlauf(), "");
  zeichne(true);
  merke();
}
addEventListener("popstate", ev => {
  if (zuGemacht) { zuGemacht = false; return; }   // Karte über den Knopf geschlossen
  if (schliesseKarte(false)) return;
  let v = ev.state;
  if (!v) return;
  // Hat die Airline das Gate geändert, führt „Zurück“ nicht mehr zum alten Gate
  if (Z.modus && v.nach && Z.nach && v.nach !== ortText(Z.nach)) {
    v = { ...verlauf(), ansicht: "navi", schritt: 0 };
    history.replaceState(v, "");
  }
  if (v.von && (!Z.von || v.von !== ortText(Z.von))) Z.von = ortAus(v.von);
  if (v.nach && (!Z.nach || v.nach !== ortText(Z.nach))) Z.nach = ortAus(v.nach);
  if (["navi", "da"].includes(v.ansicht) && !(Z.von && Z.nach)) return;
  Object.assign(Z, { ansicht: v.ansicht, schritt: v.schritt || 0, teil: v.teil || null, umleiten: !!v.umleiten, seit: Date.now(), meldung: [] });
  planeNeu();
  zeichne(true);
  merke();
});

/** Wo man gerade steht: hinter dem zuletzt bestätigten Schritt oder schon am Ziel */
const hier = () => (!route ? Z.von : Z.schritt >= route.schritte.length ? route.nach : route.schritte[Z.schritt - 1]?.dort || Z.von);

function planeNeu() {
  route = Z.von && Z.nach ? plane(Z.von, Z.nach, { langsam: Z.langsam, herkunftSauber: Z.sauber }) : null;
  if (route) Z.schritt = Math.min(Z.schritt, route.schritte.length);
}
function losgehen(werte = {}) {
  Object.assign(Z, werte, { schritt: 0, seit: Date.now(), umleiten: false });
  planeNeu();
  gehe("navi");
  bleibWach();
}

/* ====================================================================== */
/* Zeichnen                                                               */
/* ====================================================================== */
const buehne = $("#ansicht");
function zeichne(neu) {
  if (["navi", "da"].includes(Z.ansicht)) planeNeu();
  document.body.dataset.ansicht = Z.ansicht;
  $("#marke").innerHTML = `${esc(t("app"))}<small>${esc(t("flughafen"))}</small>`;
  $("#sprache").setAttribute("aria-label", t("sprache"));
  $("#hinweis").textContent = t("hinweis");
  $("#info").textContent = t("info");
  $("#info").href = "info/" + (sprache === "de" ? "" : "#en");
  $("#leiste").innerHTML = "";
  $("#leiste").setAttribute("aria-label", t("alleSchritte"));
  netz();
  ({ von: zeigeVon, nach: zeigeNach, zeit: zeigeZeit, finde: zeigeFinde, fluege: zeigeFluege, navi: zeigeNavi, da: zeigeDa }[Z.ansicht] || zeigeVon)();
  zeigeGrosseKarte();
  if (Z.ansicht !== "navi") { wach?.release?.().catch(() => {}); wach = null; }
  if (neu) {
    scrollTo(0, 0);
    const h = $("h1", buehne);
    if (h) { h.tabIndex = -1; h.focus({ preventScroll: true }); }
  }
}

function netz() {
  const o = $("#offline");
  o.hidden = navigator.onLine !== false;
  o.textContent = o.hidden ? "" : t("offline");
}
addEventListener("online", netz);
addEventListener("offline", netz);

/* ---- Fragen: Wo bist du? Wohin musst du? ---------------------------------- */
const taste = (l, klasse = "") => `<button type="button" class="taste ${klasse}" data-buchstabe="${l}">${l}</button>`;
const hilfe = () => `<p class="hilfe"><b>${esc(t("hilfeT"))}</b>${sprache === "zh" ? "" : " "}${esc(t("hilfeD"))}</p>`;
const zeile = (id, text, bild) => `<li><button type="button" class="zeile" data-ort="${id}">${zeichen(bild)}<span>${esc(text)}</span></button></li>`;

function frage({ titel, feldtext, beispiel, oder, oben = "", unten }) {
  buehne.innerHTML = `
    ${oben}
    <section class="tafel frage">
      <h1>${esc(titel)}</h1>
      <form class="eingabe" novalidate>
        <input id="feld" type="text" inputmode="text" autocapitalize="characters" autocomplete="off" autocorrect="off" spellcheck="false" maxlength="9" enterkeyhint="go"
          aria-label="${esc(feldtext)}" placeholder="${esc(beispiel)}" aria-describedby="meldung">
        <button class="knopf">${esc(t("weiter"))}</button>
      </form>
      <p id="meldung" class="meldung" role="alert" hidden></p>
      <p class="oder">${esc(oder)}</p>
      <div class="tasten">
        <div role="group" aria-label="${esc(t("terminal", { t: 1 }))}"><span>${esc(t("terminal", { t: 1 }))}</span><div>${["A", "B", "C", "Z"].map(l => taste(l)).join("")}</div></div>
        <div role="group" aria-label="${esc(t("terminal", { t: 3 }))}"><span>${esc(t("terminal", { t: 3 }))}</span><div>${["G", "H", "J"].map(l => taste(l)).join("")}</div></div>
      </div>
    </section>
    <div class="mehr">${unten}</div>`;
}
function melde(text, knopf) {
  const m = $("#meldung");
  if (!m) return;
  m.hidden = !text;
  m.innerHTML = text ? esc(text) + (knopf ? ` <button type="button" class="textknopf" data-trotzdem>${esc(knopf.text)}</button>` : "") : "";
  if (knopf) $("[data-trotzdem]", m).onclick = knopf.tu;
}

/** Auswahl eines Buchstabens: Nummer nachfragen */
function zeigeNummer(rolle) {
  const l = Z.teil, vonRolle = rolle === "von";
  const weiter = o => nimm(rolle, o);
  buehne.innerHTML = `
    ${rolle === "nach" ? vonStreifen() : ""}
    <section class="tafel frage nummer">
      <div class="nummer-kopf"><span class="gross">${l}</span><h1>${esc(t(vonRolle ? "nummerVon" : "nummerNach"))}</h1></div>
      <form class="eingabe" novalidate>
        <input id="feld" type="text" inputmode="numeric" pattern="[0-9]*" autocomplete="off" maxlength="3" enterkeyhint="go" aria-label="${esc(t(vonRolle ? "nummerVon" : "nummerNach"))}" aria-describedby="meldung">
        <button class="knopf">${esc(t("weiter"))}</button>
      </form>
      <p id="meldung" class="meldung" role="alert" hidden></p>
      <p class="oder">${esc(t(vonRolle ? "nummerHinweisVon" : "nummerHinweisNach"))}</p>
    </section>
    <div class="mehr">
      ${l === "B" ? `<p class="mehr-titel">${esc(t("ohneNummer"))}</p><ul class="zeilen"><li><button type="button" class="zeile" data-teil="BS"><span>${esc(t("bis", { a: "B1", b: "B19" }))}</span></button></li><li><button type="button" class="zeile" data-teil="BN"><span>${esc(t("bis", { a: "B20", b: "B63" }))}</span></button></li></ul>`
        : `<ul class="zeilen"><li><button type="button" class="zeile" data-teil="${l}"><span>${esc(t("ohneNummer"))}</span></button></li></ul>`}
    </div>`;
  buehne.querySelectorAll("[data-teil]").forEach(b => (b.onclick = () => weiter(nurBereich(b.dataset.teil))));
  $("form", buehne).onsubmit = ev => { ev.preventDefault(); const w = $("#feld").value.trim(); pruefe(/^[a-z]/i.test(w) ? w : l + w, rolle); };
  $("#feld").focus({ preventScroll: true });
}

function pruefe(text, rolle) {
  const g = leseGate(text), f = g.fehler ? leseFlug(text) : null;
  if (!g.fehler) {
    if (!g.bekannt) return melde(t("fUnsicher", { g: g.name }), { text: t("fTrotzdem", { g: g.name }), tu: () => nimm(rolle, g) });
    return nimm(rolle, g);
  }
  if (f && !["t2_zu", "nummer"].includes(g.fehler)) return rolle === "nach" ? gehe("finde", { flug: { ...Z.flug, ab: f } }) : melde(t("flugVon"));
  if (g.fehler === "b_nummer") return gehe(Z.ansicht, { teil: "B" });
  if (g.fehler === "t2_zu") return melde(t("fT2"));
  if (g.fehler === "nummer") return melde(t("fNummer", { g: g.text }));
  if (g.fehler === "leer") return $("#feld").focus();
  melde(t("fKein"));
}

function nimm(rolle, o) {
  if (rolle === "von") {
    if (Z.umleiten && Z.nach) {
      if (ortText(o) !== ortText(Z.nach)) return losgehen({ von: o });
      Object.assign(Z, { von: o, umleiten: false });
      planeNeu();
      return gehe("da", { schritt: route.schritte.length });
    }
    return gehe("nach", { von: o });
  }
  const von = Z.umleiten ? hier() : Z.von;
  if (ortText(von) === ortText(o)) return melde(t("fGleich"));
  if (o.art === "ort" || Z.ab || Z.umleiten) return losgehen({ von, nach: o });
  gehe("zeit", { nach: o });
}

function bindeFrage(rolle) {
  $("form", buehne).onsubmit = ev => { ev.preventDefault(); pruefe($("#feld").value, rolle); };
  buehne.querySelectorAll("[data-buchstabe]").forEach(b => (b.onclick = () => gehe(Z.ansicht, { teil: b.dataset.buchstabe })));
  buehne.querySelectorAll("[data-ort]").forEach(b => (b.onclick = () => nimm(rolle, ort(b.dataset.ort))));
}

function zeigeVon() {
  if (Z.teil) return zeigeNummer("von");
  frage({
    titel: t("wo"), feldtext: t("eingabe"), beispiel: t("bspVon"), oder: t("oderVon"),
    unten: `
      ${"geolocation" in navigator ? `<button type="button" class="knopf umriss" id="orten">${esc(t("standort"))}</button>` : ""}
      <p class="mehr-titel">${esc(t("nichtAmGate"))}</p>
      <ul class="zeilen">${zeile("regio", t("ortRegio"), "zug")}${zeile("fern", t("ortFern"), "zug")}${zeile("t1", t("ortT1"), "flug")}${zeile("t3", t("ortT3"), "flug")}</ul>
      ${Z.umleiten ? hilfe() : `<button type="button" class="textknopf vorfuehren">${esc(t("vorfuehrungStart"))}</button>`}`,
  });
  bindeFrage("von");
  const o = $("#orten");
  if (o) o.onclick = () => orte();
  const v = $(".vorfuehren");
  if (v) v.onclick = vorfuehren;
}
const vonStreifen = () => `<div class="streifen"><span>${esc(t("von"))}</span><b>${esc(name(Z.umleiten ? hier() : Z.von))}</b><button type="button" class="textknopf" data-zurueck="von">${esc(t("aendern"))}</button></div>`;
buehne.addEventListener("click", ev => { const b = ev.target.closest("[data-zurueck]"); if (b) gehe(b.dataset.zurueck); });

function zeigeNach() {
  if (!Z.von) return gehe("von", {}, { ersetze: true });
  if (Z.teil) return zeigeNummer("nach");
  const draussen = Z.von.art === "ort";
  frage({
    oben: vonStreifen(), titel: t("wohin"), feldtext: t("eingabe"), beispiel: t("bspNach"), oder: t("oderNach"),
    unten: `
      <button type="button" class="knopf umriss" id="unbekannt">${esc(t("gateUnbekannt"))}</button>
      <p class="mehr-titel">${esc(t("anderesZiel"))}</p>
      <ul class="zeilen">${draussen
        ? (Z.von.id === "t3" ? zeile("t1", t("ortT1"), "flug") : zeile("t3", t("ortT3"), "flug")) + (Z.von.id !== "regio" ? zeile("regio", t("ortRegio"), "zug") : "") + (Z.von.id !== "fern" ? zeile("fern", t("ortFern"), "zug") : "") + zeile("taxi", t("ortTaxi"), "taxi") + zeile("bus", t("ortBus"), "bus")
        : zeile("gepaeck", t("ortGepaeck"), "koffer") + zeile("ausgang", t("ortAusgang"), "ausgang") + zeile("regio", t("ortRegio"), "zug") + zeile("fern", t("ortFern"), "zug") + zeile("taxi", t("ortTaxi"), "taxi") + zeile("bus", t("ortBus"), "bus")}</ul>`,
  });
  bindeFrage("nach");
  $("#unbekannt").onclick = () => gehe("finde");
}

/* ---- Gate noch unbekannt ------------------------------------------------------- */
function flugseite(f) {
  const b = berlin();
  return `https://www.frankfurt-airport.com/de/fluege-und-airlines/abfluege/flug.html/d${b.year}${b.month}${b.day}${f.airline.toLowerCase()}${String(f.nummer).toLowerCase().replace(/^\d+/, n => n.padStart(3, "0"))}.html`;
}
function zeigeFinde() {
  if (!Z.von) return gehe("von", {}, { ersetze: true });
  const f = Z.flug?.ab?.airline ? Z.flug.ab : null, wo = f && airlineOrt(f.airline);
  const los3 = wo?.t === 3 && Z.von.t === 1;
  buehne.innerHTML = `
    ${vonStreifen()}
    <section class="tafel frage">
      <h1>${esc(t("findeT"))}</h1>
      ${f ? `<p class="flugzeile"><b dir="ltr">${esc(f.text)}</b> ${wo ? esc(t("airlineTerminal", { f: f.airline, t: wo.t })) : ""}</p>` : `
      <form class="eingabe" novalidate>
        <input id="feld" type="text" autocapitalize="characters" autocomplete="off" autocorrect="off" spellcheck="false" maxlength="9" enterkeyhint="go" aria-label="${esc(t("flugnummer"))}" placeholder="${esc(t("bspFlug"))}" aria-describedby="meldung">
        <button class="knopf">${esc(t("weiter"))}</button>
      </form>
      <p id="meldung" class="meldung" role="alert" hidden></p>`}
    </section>
    <div class="mehr">
      <ol class="anleitung">
        <li>${esc(t("finde1"))}</li>
        <li>${esc(t("finde2"))}<br><a class="knopf umriss" target="_blank" rel="noopener" href="${f ? flugseite(f) : "https://www.frankfurt-airport.com/de/fluege-und-airlines/abfluege.html"}">${esc(t(f ? "flugseite" : "abflugseite"))}</a></li>
        <li>${esc(t("finde3"))}<br><button type="button" class="knopf" id="gateda">${esc(t("gateEingeben"))}</button></li>
      </ol>
      ${los3 ? `<button type="button" class="knopf umriss" id="los3">${esc(t("schonLos", { t: 3 }))}</button>` : ""}
    </div>`;
  const form = $("form", buehne);
  if (form) form.onsubmit = ev => {
    ev.preventDefault();
    const w = $("#feld").value, g = leseFlug(w);
    if (g) return gehe("finde", { flug: { ab: g } }, { ersetze: true });
    if (!leseGate(w).fehler) return pruefe(w, "nach");
    if (w.trim()) melde(t("liveNicht", { f: w.toUpperCase() }));
  };
  $("#gateda").onclick = () => gehe("nach");
  const l = $("#los3");
  if (l) l.onclick = () => nimm("nach", nurBereich("T3"));
}

/* ---- Abflugzeit ------------------------------------------------------------------- */
function zeigeZeit() {
  if (!Z.von || !Z.nach) return gehe("von", {}, { ersetze: true });
  buehne.innerHTML = `
    <div class="streifen"><span>${esc(t("von"))}</span><b>${esc(name(Z.von))}</b><span>${esc(t("nach"))}</span><b>${esc(name(Z.nach))}</b><button type="button" class="textknopf" data-zurueck="nach">${esc(t("aendern"))}</button></div>
    <section class="tafel frage">
      <h1>${esc(t("zeitFrage"))}</h1>
      <form class="eingabe" novalidate>
        <input id="feld" type="time" aria-label="${esc(t("zeitFeld"))}" value="${Z.ab ? uhr(Z.ab) : ""}">
        <button class="knopf">${esc(t("wegZeigen"))}</button>
      </form>
      <p class="oder">${esc(t("zeitHinweis"))}</p>
    </section>
    <div class="mehr"><button type="button" class="knopf umriss" id="ohne">${esc(t("ohneZeit"))}</button></div>`;
  $("form", buehne).onsubmit = ev => { ev.preventDefault(); const ab = abflugAus($("#feld").value); ab ? losgehen({ ab }) : $("#feld").focus(); };
  $("#ohne").onclick = () => losgehen({ ab: null });
}

/* ---- Flugnummern (nur mit Live-Daten) ------------------------------------------------ */
function zeigeFluege() {
  buehne.innerHTML = `
    <section class="tafel frage">
      <h1>${esc(t("liveT"))}</h1>
      <form class="eingabe doppelt" novalidate>
        <label><span>${esc(t("liveAn"))}</span><input id="fan" type="text" autocapitalize="characters" autocomplete="off" autocorrect="off" spellcheck="false" maxlength="9" placeholder="LH 401" value="${esc(Z.flug?.an?.text ?? "")}"></label>
        <label><span>${esc(t("liveAb"))}</span><input id="feld" type="text" autocapitalize="characters" autocomplete="off" autocorrect="off" spellcheck="false" maxlength="9" enterkeyhint="go" placeholder="LH 330" value="${esc(Z.flug?.ab?.text ?? "")}"></label>
        <button class="knopf">${esc(t("wegZeigen"))}</button>
      </form>
      <p id="meldung" class="meldung" role="alert" hidden></p>
    </section>
    <div class="mehr"><button type="button" class="knopf umriss" id="ohne">${esc(t("liveOhne"))}</button>
    <button type="button" class="textknopf vorfuehren">${esc(t("vorfuehrungStart"))}</button></div>`;
  $("#ohne").onclick = () => gehe("von");
  $(".vorfuehren").onclick = vorfuehren;
  $("form", buehne).onsubmit = ev => {
    ev.preventDefault();
    const an = leseFlug($("#fan").value), ab = leseFlug($("#feld").value);
    if (!an) return $("#fan").value ? melde(t("liveNicht", { f: $("#fan").value })) : $("#fan").focus();
    if (!ab) return $("#feld").value ? melde(t("liveNicht", { f: $("#feld").value })) : $("#feld").focus();
    starteLive(an, ab);
  };
}
async function starteLive(an, ab) {
  Z.flug = { an, ab };
  melde(t("liveLade"));
  const knopf = $("form .knopf", buehne);
  if (knopf) knopf.disabled = true;
  try {
    const [a, d] = await Promise.all([holeFlug(an.code, "arr"), holeFlug(ab.code, "dep")]);
    if (a.fehler) return melde(t("liveNicht", { f: an.text }));
    if (d.fehler) return melde(t("liveNicht", { f: ab.text }));
    uebernimm(a, d, "live");
  } catch {
    melde(t("liveFehler"));
  } finally { if (knopf) knopf.disabled = false; }
}
const zielAus = d => ortAus(d.gate) || (d.terminal === "3" ? nurBereich("T3") : null);
/** Was der Fahrgast sofort wissen muss */
function neuigkeiten(alt, d) {
  const neu = [], holtAb = f => f?.hinweise?.find(h => h.art === "abholung"), h = holtAb(d);
  if (alt && d.zeit && alt.zeit && Math.abs(d.zeit - alt.zeit) >= 5 * 60000) neu.push({ art: "zeit", text: t("zeitNeu", { t: uhr(d.zeit) }) });
  if (d.status === "cancelled" && alt?.status !== "cancelled") neu.push({ art: "aus", text: t("annulliert") });
  if (h && !holtAb(alt)) neu.push({ art: "abholung", titel: t("abholungT"), text: [h.text, h.treffpunkt && t("treffpunkt", { m: h.treffpunkt }) + ".", t("abholungD")].filter(Boolean).join(" ") });
  return neu;
}
function uebernimm(a, d, modus) {
  const von = ortAus(a.gate), nach = zielAus(d);
  Object.assign(Z, { modus, start: Date.now(), ab: d.zeit, sauber: a.sauber, meldung: neuigkeiten(null, d), flug: { ...Z.flug, daten: { ...d, stand: Date.now() } } });
  frageRegelmaessig();
  if (!von) return gehe("von", { nach, umleiten: !!nach });
  if (!nach) return gehe("finde", { von });
  losgehen({ von, nach });
}
function vorfuehren() {
  Z = { ...LEER, langsam: Z.langsam, start: Date.now() };
  const texteV = { text: t("vorfuehrungText"), ort: t("vorfuehrungOrt") };
  uebernimm(vorfuehrFlug("arr", Date.now(), texteV), vorfuehrFlug("dep", Date.now(), texteV), "demo");
}
function frageRegelmaessig() {
  clearTimeout(abfrage);
  if (!Z.modus) return;
  abfrage = setTimeout(async () => {
    if (!document.hidden) await aktualisiere();
    frageRegelmaessig();
  }, Z.modus === "demo" ? 2000 : abstandAbfrage(Z.ab));
}
async function aktualisiere() {
  if (fragt || !Z.modus) return;
  const start = Z.start;
  let d;
  fragt = true;
  try {
    d = Z.modus === "demo" ? vorfuehrFlug("dep", Z.start, { text: t("vorfuehrungText"), ort: t("vorfuehrungOrt") }) : await holeFlug(Z.flug.ab.code, "dep");
  } catch { return; } finally { fragt = false; }
  if (d.fehler || !Z.modus || Z.start !== start) return;   // inzwischen beendet oder neu begonnen
  const ziel = zielAus(d), neu = neuigkeiten(Z.flug.daten, d);
  Z.flug = { ...Z.flug, daten: { ...d, stand: Date.now() } };
  if (d.zeit) Z.ab = d.zeit;
  if (ziel && !Z.nach) {                                    // Gate war noch nicht bekannt
    Z.meldung = neu;
    return Z.von ? losgehen({ nach: ziel }) : Object.assign(Z, { nach: ziel, umleiten: true });
  }
  if (d.gate && ziel && ortText(ziel) !== ortText(Z.nach)) {
    neu.unshift({ art: "gate", text: t("gateNeu", { a: name(Z.nach), b: ziel.name }) });
    Object.assign(Z, { von: hier(), nach: ziel, schritt: 0, seit: Date.now() });
    if (Z.ansicht === "da") Z.ansicht = "navi";
  }
  if (!neu.length) return;
  Z.meldung = neu;
  if (!["navi", "da"].includes(Z.ansicht)) return;          // erscheint, sobald der Weg wieder zu sehen ist
  try { navigator.vibrate?.([200, 100, 200]); } catch { /* egal */ }
  $("#plan").classList.remove("offen");
  history.replaceState(verlauf(), "");
  zeichne(true);
  merke();
}

/* ====================================================================== */
/* Navi                                                                    */
/* ====================================================================== */
function schrittText(s) {
  const w = s.werte, ziel = x => (x.length === 1 ? t("station", { s: x }) : t("zielTerminal", { t: x.slice(-1) }));
  const p = w.p === "T3" ? null : w.p;
  // Aus dem Nicht-Schengen-Bereich führen zuerst die Transfer-Schilder zur Kontrolle
  const transfer = s === route.schritte[0] && s.farbe === "kontrolle" && ["Z", "BN", "C", "J"].includes(route.von.bereich);
  const folge = p ? t(transfer ? "folgeTransfer" : "folge", { p }) : "";
  const satz = (...a) => a.filter(Boolean).join(sprache === "zh" ? "" : " ");
  switch (s.art) {
    case "tunnel": return { t: t("tunnelT", { p }), d: satz(t("folge", { p }), t("tunnelD", { g: w.g })), f: t("tunnelF", { p }) };
    case "passAus": return { t: t("passT"), d: satz(folge, t("bereitPass")), f: t("passF") };
    case "passEin": return { t: t("passT"), d: satz(folge, t("bereitAusweis")), f: t("passF") };
    case "passRaus": return { t: t("passT"), d: satz(t("folgeGepaeck"), t("bereitAusweis")), f: t("passF") };
    case "sicherUmst": return { t: t("sicherT"), d: satz(folge, s.vielleicht ? t("sicherVielleicht") : t("bereitBordkarte")), f: t("sicherF") };
    case "sicher": return { t: t("sicherT"), d: satz(folge, t("bereitBordkarte")), f: t("sicherF") };
    case "zurBahnTransit": return { t: t("zurBahnT"), d: t("zurBahnTransitD", { ziel: w.ziel }), f: t("zurBahnF") };
    case "zurBahnT1": return { t: t("zurBahnT"), d: satz(w.drinnen && t("zurBahnRaus"), t("zurBahnT1D")), f: t("zurBahnF") };
    case "zurBahnT3": return { t: t("zurBahnT"), d: satz(w.drinnen && t("zurBahnRaus"), t("zurBahnT3D")), f: t("zurBahnF") };
    case "fahrt": return { t: t("fahrtT", { ziel: ziel(w.ziel) }), d: t("fahrtD"), f: t("fahrtF") };
    case "fahrtT2": return { t: t("fahrtT", { ziel: ziel("Terminal 2") }), d: satz(t("fahrtD"), t("fahrtT2D")), f: t("fahrtF") };
    case "umstieg": return { t: t("umstiegT", { ziel: ziel(w.ziel) }), d: satz(t("umstiegD"), t("fahrtD")), f: t("fahrtF") };
    case "fahrtDirekt": return { t: t("fahrtT", { ziel: ziel("Terminal " + w.t) }), d: t("fahrtDirektD"), f: t("fahrtF") };
    case "halle": return { t: t("halleT", { h: w.h }), d: satz(t("folge", { p: w.h }), t("halleD")), f: t("halleF", { h: w.h }) };
    case "gate": return { t: t("gateT", { g: w.g }), d: satz(t("folge", { p }), w.bus && t("gateBus")), f: t("gateF") };
    case "gates": return p ? { t: t("gatesT", { p }), d: satz(t("folge", { p }), t("gatesD"), p === "G" && t("gatesPass")), f: t("gatesF") } : { t: t("findeT"), d: satz(t("gatesD"), t("gatesPass")), f: t("gatesF") };
    case "gepaeck": return { t: t("gepaeckT"), d: satz(t("folgeGepaeck"), t("gepaeckD")), f: t("gepaeckF") };
    case "ausgang": return { t: t("ausgangT"), d: t("zoll"), f: t("daF") };
    case "taxi": return { t: t("taxiT"), d: satz(t("zoll"), t("taxiD")), f: t("daF") };
    case "bus": return { t: t("busT"), d: satz(t("zoll"), t("busD")), f: t("daF") };
    case "regio": return { t: t("regioT"), d: t("regioD"), f: t("daF") };
    case "fern": return { t: t("fernT"), d: t("fernD"), f: t("daF") };
    default: return { t: t("terminalT", { t: w.t }), d: "", f: t("daF") };
  }
}
function tipp(s, i) {
  const stunde = Number(berlin().hour), g = route.nach;
  if (stunde >= 23 || stunde < 4) {
    if (["zurBahnT1", "zurBahnT3", "fahrtDirekt"].includes(s.art)) return t("tippNacht");
    if (["zurBahnTransit", "fahrt", "fahrtT2", "umstieg"].includes(s.art)) return t("tippNachtTransit");
  }
  if (s.art === "gate" && ["C1", "C2", "C4", "C6"].includes(g.name)) return t("tippFluessig");
  if (s.farbe === "kontrolle" && s.t === 1 && route.von.art === "gate" && ["knapp", "spaet"].includes(lage().ampel)) return t("tippKurz");
  if (i === 0 && route.von.art === "gate" && g.art === "gate" && route.schritte.length > 1) return t("tippKoffer");
  if (s.art === "gates") return t("tippWegezeit");
  return "";
}
/** Das Schild, nach dem man sucht: genau so, wie es am Flughafen steht, in jeder Sprache gleich */
function schild(text) {
  const terminal = String(text ?? "").match(/^T(?:erminal )?(\d)$/);
  if (terminal) return `<b class="terminal" dir="ltr"><small>Terminal</small>${terminal[1]}</b>`;
  return text ? `<b class="${text.length === 1 ? "eins" : "drei"}" dir="ltr">${esc(text)}</b>` : "";
}

/** Eine Zeile der Abflugtafel, nur mit Live-Daten */
function flugzeile(d) {
  const spaeter = d.verspaetung >= 5;
  return `<div class="flugtafel">
    <p class="zeiten">${spaeter ? `<s>${uhr(d.soll)}</s> ` : ""}<b>${d.zeit ? uhr(d.zeit) : ""}</b></p>
    <p class="nach"><b>${esc(t("flugNach", { f: d.flug, o: d.ort }))}</b>${spaeter ? `<span class="spaeter">${esc(t("verspaetet", { n: d.verspaetung }))}</span>` : ""}<small>${esc(t("stand", { t: uhr(d.stand || Date.now()) }))}</small></p>
  </div>`;
}

/** Meldungen und Flugzeile über dem Schild */
function meldekopf() {
  const d = Z.flug?.daten;
  return `
    ${Z.modus === "demo" ? `<div class="streifen demo"><span>${esc(t("vorfuehrung"))}</span><button type="button" class="textknopf" id="beenden">${esc(t("beenden"))}</button></div>` : ""}
    ${Z.meldung.map(m => `<div class="alarm a-${m.art}" role="alert">${m.titel ? `<b>${esc(m.titel)}</b>` : ""}<span>${esc(m.text)}</span></div>`).join("")}
    ${Z.meldung.length ? `<button type="button" class="alarm-ok" id="gesehen">${esc(t("ok"))}</button>` : ""}
    ${d ? flugzeile(d) : ""}`;
}
function bindeMeldekopf() {
  if ($("#beenden")) $("#beenden").onclick = neueRoute;
  if ($("#gesehen")) $("#gesehen").onclick = () => { Z.meldung = []; zeichne(false); };
}

/** Zeitlage: reicht die Zeit bis zum Schließen des Gates? */
function lage(jetzt = Date.now()) {
  const S = route.schritte, rest = S.slice(Z.schritt).reduce((m, s, i) => m + (i === 0 ? Math.max(1, s.minuten - (jetzt - Z.seit) / 60000) : s.minuten), 0);
  const weg = Math.max(0, Math.round(rest));
  if (!Z.ab || route.nach.art !== "gate") return { ampel: "ohne", weg };
  const zu = Z.ab - ZEITEN.gateSchluss * 60000, frei = Math.floor((zu - jetzt) / 60000), reserve = frei - weg;
  return { ampel: frei <= 0 ? "zu" : reserve < 0 ? "spaet" : reserve < 12 ? "knapp" : "gut", weg, zu, frei, reserve };
}

function zeigeNavi() {
  if (!route) return gehe("von", {}, { ersetze: true });
  const S = route.schritte;
  if (Z.schritt >= S.length) return gehe("da", {}, { ersetze: true });
  const s = S[Z.schritt], x = schrittText(s), wechsel = s.ebeneVon != null && s.ebeneVon !== s.ebeneNach;
  const danach = S[Z.schritt + 1], hinweis = tipp(s, Z.schritt);
  const farbe = s.farbe === "ziel" ? "weg" : s.farbe;
  buehne.innerHTML = `
    ${meldekopf()}
    <article class="tafel ${farbe}">
      <p class="schrittnr"><span>${esc(t("schrittVon", { a: Z.schritt + 1, b: S.length }))}</span><span>${esc(t("etwaMin", { n: s.minuten }))}</span></p>
      <div class="zeichen" aria-hidden="true">${s.schild.icon ? zeichen(s.schild.icon) : ""}${schild(s.schild.text)}</div>
      ${s.meter > 0 && s.ebeneNach != null ? `<p class="ebene">${wechsel ? zeichen("lift") : ""}<span>${esc(wechsel ? t("ebeneWechsel", { a: s.ebeneVon, b: s.ebeneNach }) : t("ebene", { n: s.ebeneNach }))}</span></p>` : ""}
    </article>
    <div class="anweisung">
      <h1>${esc(x.t)}</h1>
      <p class="text">${esc(x.d)}</p>
      ${hinweis ? `<p class="tipp">${zeichen("info")}<span>${esc(hinweis)}</span></p>` : ""}
      <p class="knopfreihe">
        ${"speechSynthesis" in window ? `<button type="button" class="textknopf" id="vorlesen">${esc(t("vorlesen"))}</button>` : ""}
        <button type="button" class="textknopf" id="verlaufen">${esc(t("verlaufen"))}</button>
        ${route.nach.art === "gate" ? `<button type="button" class="textknopf" id="neuesgate">${esc(t("neuesGate"))}</button>` : ""}
      </p>
    </div>
    <div class="karte-klein"><div class="feld" id="karte1"></div><button type="button" class="knopf umriss" id="grosskarte">${esc(t("karteGross"))}</button></div>
    <section class="strecke">
      <h2>${esc(t("alleSchritte"))}</h2>
      <p class="strecke-kopf" id="wegnoch"></p>
      <ol>${S.map((q, i) => `<li class="${q.farbe} ${i < Z.schritt ? "fertig" : i === Z.schritt ? "jetzt" : ""}"><button type="button" data-schritt="${i}" ${i === Z.schritt ? 'aria-current="step"' : ""}><span>${esc(schrittText(q).t)}</span><small>${esc(t("min", { n: q.minuten }))}</small></button></li>`).join("")}</ol>
    </section>
    <div class="mehr">
      ${hilfe()}
      <label class="schalter"><input type="checkbox" id="langsam" ${Z.langsam ? "checked" : ""}><span>${esc(t("langsam"))}<small>${esc(t("langsamHinweis"))}</small></span></label>
      ${route.nach.art === "gate" && !Z.modus ? `<button type="button" class="knopf umriss" id="zeitneu">${esc(t("zeitEingeben"))}</button>` : ""}
      <button type="button" class="knopf umriss" id="teilen">${esc(t("teilen"))}</button>
      <button type="button" class="knopf umriss" id="neu">${esc(t("neueRoute"))}</button>
    </div>`;
  $("#leiste").innerHTML = `
    <div class="zeit" id="zeit"></div>
    ${danach ? `<p class="danach"><span>${esc(t("danach"))}</span> ${esc(schrittText(danach).t)}</p>` : ""}
    <div class="leiste-knoepfe">
      <button type="button" class="knopf umriss" id="zurueck">${esc(t(Z.schritt ? "zurueck" : "aendern"))}</button>
      <button type="button" class="knopf" id="fertig">${esc(x.f)}</button>
    </div>`;
  const gezeigt = performance.now();
  $("#fertig").onclick = () => { if (performance.now() - gezeigt > 400) geheZu(Z.schritt + 1); };   // Doppeltipp überspringt nichts
  $("#zurueck").onclick = () => (Z.schritt ? geheZu(Z.schritt - 1) : (endeLive(), gehe("nach")));
  $("#verlaufen").onclick = () => gehe("von", { umleiten: true });
  bindeNeuesGate();
  $("#grosskarte").onclick = oeffneKarte;
  $("#karte1").onclick = oeffneKarte;
  $("#neu").onclick = neueRoute;
  $("#teilen").onclick = teile;
  $("#langsam").onchange = ev => { Z.langsam = ev.target.checked; planeNeu(); merke(); zeitAnzeige(); buehne.querySelectorAll(".strecke small").forEach((e, i) => { e.textContent = t("min", { n: route.schritte[i].minuten }); }); };
  if ($("#zeitneu")) $("#zeitneu").onclick = () => gehe("zeit");
  if ($("#vorlesen")) $("#vorlesen").onclick = ev => liesVor(`${x.t}. ${x.d} ${hinweis}`, ev.currentTarget);
  bindeMeldekopf();
  buehne.querySelectorAll("[data-schritt]").forEach(b => (b.onclick = () => geheZu(Number(b.dataset.schritt))));
  karteKlein = erzeugeKarte($("#karte1"), t);
  karteKlein.zeige(route, Z.schritt, { sofort: true });
  zeitAnzeige();
}
const bindeNeuesGate = () => { const b = $("#neuesgate"); if (b) b.onclick = () => { endeLive(); gehe("nach", { umleiten: true }); }; };
function geheZu(i) {
  if (i === Z.schritt) return;
  window.speechSynthesis?.cancel();
  gehe(i >= route.schritte.length ? "da" : "navi", { schritt: i, seit: Date.now(), meldung: [] });
}

function zeitAnzeige() {
  const z = $("#zeit"), w = $("#wegnoch");
  if (!route || !z) return;
  const l = lage();
  if (w) w.textContent = t("noch", { n: l.weg });
  z.dataset.ampel = l.ampel;
  if (l.ampel === "ohne") { z.innerHTML = `<p><b>${esc(t("noch", { n: l.weg }))}</b></p>`; return; }
  const satz = t({ gut: "ampelGut", knapp: "ampelKnapp", spaet: "ampelSpaet", zu: "ampelZu" }[l.ampel]);
  const anteil = l.frei > 0 ? Math.min(100, Math.round(l.weg / l.frei * 100)) : 100;
  z.innerHTML = `<div class="balken" aria-hidden="true"><i style="inline-size:${anteil}%"></i></div>
    <p><b>${esc(satz)}</b>${l.ampel === "zu" ? "" : `<span>${esc(t("gateSchliesst", { t: uhr(l.zu) }))}</span>${l.reserve > 90 ? "" : `<span>${esc(t(l.reserve >= 0 ? "puffer" : "fehlt", { n: Math.abs(l.reserve) }))}</span>`}`}</p>`;
}
setInterval(() => { if (Z.ansicht === "navi" && !document.hidden) zeitAnzeige(); }, 10000);

function zeigeDa() {
  if (!route) return gehe("von", {}, { ersetze: true });
  const n = route.nach, s = route.schritte[route.schritte.length - 1];
  buehne.innerHTML = `
    ${meldekopf()}
    <article class="tafel ziel">
      <div class="zeichen" aria-hidden="true">${n.art === "gate" ? schild(n.name) : zeichen(s.schild.icon || "flug")}</div>
    </article>
    <div class="anweisung"><h1>${esc(t("daT"))}</h1><p class="text">${esc(t(n.art === "gate" ? "daGate" : "daOrt"))}</p>
    ${Z.ab && n.art === "gate" ? `<p class="text">${esc(t("gateSchliesst", { t: uhr(Z.ab - ZEITEN.gateSchluss * 60000) }))}</p>` : ""}</div>
    <div class="mehr">
      ${n.art === "gate" ? `<button type="button" class="knopf umriss" id="neuesgate">${esc(t("neuesGate"))}</button>` : ""}
      <button type="button" class="knopf umriss" id="zurueck">${esc(t("zurueck"))}</button>
      <button type="button" class="knopf" id="neu">${esc(t("neueRoute"))}</button>
    </div>`;
  bindeMeldekopf();
  bindeNeuesGate();
  $("#zurueck").onclick = () => gehe("navi", { schritt: route.schritte.length - 1, seit: Date.now() });
  $("#neu").onclick = neueRoute;
}

function endeLive() { clearTimeout(abfrage); Object.assign(Z, { modus: "", flug: null, meldung: [], sauber: null }); }
function neueRoute() {
  endeLive(); window.speechSynthesis?.cancel();
  Z = { ...LEER, langsam: Z.langsam };
  route = null;
  history.replaceState({ ansicht: startAnsicht() }, "", location.pathname);
  gehe(startAnsicht(), {}, { ersetze: true });
}
const startAnsicht = () => (LIVE ? "fluege" : "von");

/* ---- Karte ------------------------------------------------------------------------ */
const breit = matchMedia("(min-width: 960px)");
function zeigeGrosseKarte() {
  const feld = $("#plan");
  const offen = breit.matches || feld.classList.contains("offen");
  if (!offen) return;
  if (!karteGross) { karteGross = erzeugeKarte($("#karte2"), t); karteGross.bedienbar(); }
  karteGross.namen();
  $("#plan-zu").textContent = t("schliessen");
  $("#plan-weg").textContent = t("zeigeWeg");
  $("#plan-alles").textContent = t("zeigeAlles");
  $("#plan-ich").textContent = t("woBinIch");
  $("#plan-weg").hidden = !(route && ["navi", "da"].includes(Z.ansicht));
  $("#plan-ich").hidden = !("geolocation" in navigator);
  feld.setAttribute("aria-label", t("karte"));
  karteGross.neuVermessen();
  if (route && ["navi", "da"].includes(Z.ansicht)) karteGross.zeige(route, Z.schritt);
  else karteGross.zeige(null, 0);
  if (gpsStand) karteGross.standort(gpsStand.p, gpsStand.genau);
}
function oeffneKarte() {
  $("#plan").classList.add("offen");
  history.pushState({ ...verlauf(), karte: true }, "");
  zeigeGrosseKarte();
  $("#plan-zu").focus();
}
function schliesseKarte(zurueck = true) {
  const f = $("#plan");
  if (!f.classList.contains("offen")) return false;
  f.classList.remove("offen");
  if (gps !== null) { navigator.geolocation.clearWatch(gps); gps = null; }
  $("#grosskarte")?.focus({ preventScroll: true });
  if (zurueck && history.state?.karte) { zuGemacht = true; history.back(); }
  return true;
}
$("#plan-zu").onclick = () => schliesseKarte();
$("#plan-weg").onclick = () => karteGross.zeige(route, Z.schritt);
$("#plan-alles").onclick = () => karteGross.zeigeAlles();
$("#plan-plus").onclick = () => karteGross.zoome(0.6);
$("#plan-minus").onclick = () => karteGross.zoome(1 / 0.6);
$("#plan-ich").onclick = () => orte(true);
addEventListener("keydown", ev => { if (ev.key === "Escape") schliesseKarte(); });
breit.addEventListener("change", () => zeichne(false));
addEventListener("resize", () => { karteKlein?.neuVermessen(); karteGross?.neuVermessen(); });

/* ---- Standort: bleibt auf dem Gerät --------------------------------------------------- */
function orte(aufKarte) {
  const sag = (k, w) => (aufKarte ? ($("#plan-meldung").textContent = t(k, w)) : melde(t(k, w)));
  sag("standortSuche");
  navigator.geolocation.getCurrentPosition(pos => {
    const p = vonGps(pos.coords.latitude, pos.coords.longitude), genau = Math.round(pos.coords.accuracy);
    if (Math.abs(p[0]) > 4000 || Math.abs(p[1]) > 3000) return sag("fWeitWeg");
    gpsStand = { p, genau };
    if (aufKarte) {
      karteGross.standort(p, genau); karteGross.zeigePunkt(p); sag("genau", { n: genau });
      if (gps === null) gps = navigator.geolocation.watchPosition(q => { gpsStand = { p: vonGps(q.coords.latitude, q.coords.longitude), genau: q.coords.accuracy }; karteGross.standort(gpsStand.p, gpsStand.genau); }, () => {}, { enableHighAccuracy: true });
      return;
    }
    const n = naechsterFlugsteig(p);
    if (!n) return sag("fStandort");
    // A und Z liegen übereinander: das kann nur der Mensch sehen
    const paar = "AZ".includes(n.l) ? ["A", "Z"] : [n.l];
    sag("standortBei", { p: paar.map(l => l + n.nr).join(" / ") });
    buehne.querySelectorAll("[data-buchstabe]").forEach(b => b.classList.toggle("nahe", paar.includes(b.dataset.buchstabe)));
  }, () => sag("fStandort"), { enableHighAccuracy: true, timeout: 12000, maximumAge: 15000 });
}

/* ---- Vorlesen, Teilen, Bildschirm wach halten -------------------------------------------- */
function liesVor(text, knopf) {
  const s = speechSynthesis;
  if (s.speaking) { s.cancel(); knopf.textContent = t("vorlesen"); return; }
  const u = new SpeechSynthesisUtterance(text.replace(/[„“”"]/g, ""));
  u.lang = STIMME[sprache];
  const stimme = s.getVoices().find(v => v.lang.replace("_", "-").startsWith(sprache));
  if (stimme) u.voice = stimme;
  u.rate = 0.95;
  u.onend = u.onerror = () => { knopf.textContent = t("vorlesen"); };
  knopf.textContent = t("stopp");
  s.speak(u);
}
async function teile(ev) {
  const knopf = ev.currentTarget, q = new URLSearchParams({ von: ortText(Z.von), nach: ortText(Z.nach) });
  if (Z.ab) q.set("ab", uhr(Z.ab));
  q.set("lang", sprache);
  const url = `${location.origin}${location.pathname}?${q}`;
  const text = t("teilenText", { a: name(Z.von), b: name(Z.nach) });
  try {
    if (navigator.share) return await navigator.share({ title: t("app"), text, url });
    await navigator.clipboard.writeText(url);
    knopf.textContent = t("kopiert");
    setTimeout(() => { if (knopf.isConnected) knopf.textContent = t("teilen"); }, 2500);
  } catch { /* abgebrochen */ }
}
async function bleibWach() {
  try { wach = wach && !wach.released ? wach : await navigator.wakeLock?.request("screen"); } catch { /* nicht erlaubt */ }
}
document.addEventListener("visibilitychange", () => {
  if (document.hidden) return;
  if (Z.ansicht === "navi") { bleibWach(); zeitAnzeige(); }
  if (Z.modus) aktualisiere();
});

/* ====================================================================== */
/* Start                                                                   */
/* ====================================================================== */
async function beginne() {
  const q = new URLSearchParams(location.search), wahl = $("#sprache");
  const wunsch = [q.get("lang"), speicher.lies("sprache"), ...(navigator.languages || [navigator.language || "en"])].map(l => String(l || "").slice(0, 2).toLowerCase()).find(l => SPRACHEN[l]) || "en";
  await ladeSprache(wunsch);
  wahl.innerHTML = Object.entries(SPRACHEN).map(([k, v]) => `<option value="${k}" lang="${k}">${v}</option>`).join("");
  wahl.value = sprache;
  wahl.onchange = async () => {
    try { await ladeSprache(wahl.value); zeichne(false); } catch { wahl.value = sprache; }
  };

  // Links: ?von=Z25&nach=A20&ab=14:35 (auch die alten Namen ag, dg, dt)
  const start = ortAus(q.get("von") || q.get("ag")), von = start && !start.ziel ? start : null, nach = ortAus(q.get("nach") || q.get("dg")), ab = abflugAus(q.get("ab") || q.get("dt"));
  const an = leseFlug(q.get("af")), weiter = leseFlug(q.get("df"));
  if ([...q.keys()].length) history.replaceState(null, "", location.pathname);
  history.replaceState({ ansicht: startAnsicht() }, "");
  if (q.has("vorfuehrung") || q.has("demo")) { Z.ansicht = "von"; zeichne(); return vorfuehren(); }
  if (von && nach && ortText(von) !== ortText(nach)) { Z.ansicht = "von"; zeichne(); return losgehen({ von, nach, ab }); }
  if (LIVE && an && weiter) { Z.flug = { an, ab: weiter }; Z.ansicht = "fluege"; zeichne(); return starteLive(an, weiter); }
  if (von) return gehe("nach", { von, ab });

  // laufenden Weg nach dem Neuladen fortsetzen
  const alt = speicher.lies("stand");
  if (alt && Date.now() - alt.am < 4 * 3600e3 && ["navi", "da"].includes(alt.ansicht) && !(alt.ab && alt.ab < Date.now() - 3600e3)) {
    const { von: v, nach: n, am, modus, flug, ...rest } = alt;
    const live = LIVE && modus === "live";
    Object.assign(Z, rest, { von: ortAus(v), nach: ortAus(n) }, live && { modus, flug });
    if (Z.von && Z.nach) {
      gehe(alt.ansicht);
      if (live) { aktualisiere(); frageRegelmaessig(); }
      return;
    }
    Z = { ...LEER, langsam: false };
  }
  Z.ansicht = startAnsicht();
  zeichne();
}
if ("serviceWorker" in navigator && location.protocol === "https:") navigator.serviceWorker.register("sw.js").catch(() => {});
beginne().catch(() => { buehne.innerHTML = `<p class="meldung">Bitte neu laden. Please reload.</p>`; });
