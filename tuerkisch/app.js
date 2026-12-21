"use strict";
/* ---------- Einstellungen ---------- */
const SB_URL = "https://ikjcmqlafpynogzirndz.supabase.co";
const SB_KEY = "sb_publishable_nVLP1o5FMsxNcbouualJHg_wWLNJWiy"; // öffentlicher Schlüssel, Zugriff nur über die tk_-Funktionen
const SPEICHER = "tuerkisch_v1";
const ARTEN = {
  v: { name: "Verben", ein: "Verb", welches: "Welches Verb passt?", schreib: "Schreib das Verb auf Türkisch", themen: THEMEN, zahl: 2, ...Logik.aufbauen("v", THEMEN, NAH) },
  n: { name: "Nomen", ein: "Nomen", welches: "Welches Nomen passt?", schreib: "Schreib das Nomen auf Türkisch", themen: NOMEN, zahl: 3, ...Logik.aufbauen("n", NOMEN, NAH_NOMEN) } };
const D = { liste: [...ARTEN.v.liste, ...ARTEN.n.liste], nach: new Map([...ARTEN.v.nach, ...ARTEN.n.nach]) };
const STUFEN = [
  { n: 1, name: "Grundwortschatz", text: "Zum Beispiel gelmek, sormak, ev, su" },
  { n: 2, name: "Aufbau", text: "Zum Beispiel güvenmek, taşınmak, köprü" },
  { n: 3, name: "Fortgeschritten", text: "Zum Beispiel yanılmak, sağlamak, çevre" }];

const $ = s => document.querySelector(s);
const app = $("#app"), leiste = $("#leiste"), dialog = $("#dialog");
const esc = s => String(s ?? "").replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
const jetzt = () => Math.floor(Date.now() / 1000);
const heute = () => Logik.tag();
const mz = (n, eins, viele) => `${n} ${n === 1 ? eins : viele}`;
const eingebettet = window.self !== window.top;
const alsApp = matchMedia("(display-mode: standalone)").matches || navigator.standalone === true;
const iOS = /iPhone|iPad|iPod/.test(navigator.userAgent) || (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1);

let P = null;        // Profil mit Lernstand
let R = null;        // laufende Runde
let installieren = null;

/* ---------- Speichern und Abgleich ---------- */
function lesen() { try { return JSON.parse(localStorage.getItem(SPEICHER)); } catch (e) { return null; } }
function ablegen() { try { localStorage.setItem(SPEICHER, JSON.stringify(P)); } catch (e) {} }
function sichern() { P.upd = jetzt(); ablegen(); clearTimeout(sichern.t); sichern.t = setTimeout(hochladen, 3000); }
function neuerCode() {
  const A = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789", r = new Uint8Array(8);
  crypto.getRandomValues(r);
  return Array.from(r, x => A[x % 32]).join("");
}
const codeZeigen = c => c.slice(0, 4) + "-" + c.slice(4);
const codeLesen = s => String(s || "").toUpperCase().replace(/[^A-Z0-9]/g, "");
async function rpc(name, daten, keepalive) {
  const r = await fetch(`${SB_URL}/rest/v1/rpc/${name}`, { method: "POST", keepalive: !!keepalive,
    headers: { apikey: SB_KEY, "Content-Type": "application/json" }, body: JSON.stringify(daten) });
  if (!r.ok) throw new Error("Server " + r.status);
  const t = await r.text(); return t ? JSON.parse(t) : null;
}
let offen = false; // noch nicht hochgeladene Änderungen
function speicherText() { const e = $("#gespeichert"); if (e) e.textContent = offen ? "Dein Lernstand ist auf diesem Gerät gespeichert. Die Sicherung im Internet folgt, sobald du online bist." : "Dein Lernstand ist gespeichert und gesichert."; }
async function hochladen(keepalive) {
  clearTimeout(sichern.t);
  if (!P || !Object.keys(P.st).length) return;
  const { code, ...daten } = P, upd = P.upd;
  offen = true;
  try { await rpc("tk_speichern", { lerncode: code, ldaten: daten }, keepalive === true); if (P && P.upd === upd) offen = false; } catch (e) {}
  speicherText();
}
async function abholen() {
  if (!P) return;
  const code = P.code;
  try {
    const s = await rpc("tk_laden", { lerncode: code });
    if (!P || P.code !== code) return;
    if (s && s.st) {
      const vorher = JSON.stringify([P.st, P.tage, P.ziel, P.stufe]);
      P = Logik.vereinen(P, s); ablegen();
      if (!R && location.hash !== "#runde" && vorher !== JSON.stringify([P.st, P.tage, P.ziel, P.stufe]) && !dialog.open && !/^(INPUT|SELECT)$/.test(document.activeElement.tagName)) zeigen();
    }
    if (offen || !s || (s.upd || 0) < P.upd) hochladen();
  } catch (e) {}
}
const frisch = (stufe, code) => ({ v: 1, code: code || neuerCode(), ziel: 10, stufe, schreiben: true, vorlesen: true, st: {}, tage: {}, upd: jetzt() });
async function codeLaden(code) {
  const s = await rpc("tk_laden", { lerncode: code });
  if (!s || !s.st) return false;
  P = Object.assign(frisch(1, code), s, { code }); ablegen();
  return true;
}

/* ---------- Aussprache ---------- */
let stimme = null;
function stimmenLaden() {
  if (!("speechSynthesis" in window)) return;
  const v = speechSynthesis.getVoices().filter(x => /^tr([-_]|$)/i.test(x.lang));
  const da = v.find(x => x.localService) || v[0] || null;
  if (!!da !== !!stimme) document.documentElement.classList.toggle("mit-stimme", !!da);
  stimme = da;
  document.querySelectorAll("[data-akt=hoeren]").forEach(b => { b.hidden = !stimme; });
}
if ("speechSynthesis" in window) { stimmenLaden(); speechSynthesis.addEventListener?.("voiceschanged", stimmenLaden); }
function sprechen(t) {
  if (!stimme) return;
  speechSynthesis.cancel();
  const u = new SpeechSynthesisUtterance(t);
  u.voice = stimme; u.lang = "tr-TR"; u.rate = .9;
  speechSynthesis.speak(u);
}
const vorlesen = t => { if (P.vorlesen) sprechen(t); };

/* ---------- Bausteine ---------- */
function verb(w, klasse = "") {
  const t = w.tr, e = t.slice(-3);
  if (w.art === "n") return `<span class="verb ${klasse}" lang="tr">${esc(t)}</span>`;
  return `<span class="verb ${klasse}" lang="tr">${esc(t.slice(0, -3))}<b class="${e}">${e}</b></span>`;
}
const gross = w => "gross " + (Math.max(...w.tr.split(" ").map(x => x.length)) > 11 || w.tr.length > 17 ? "sehrlang" : w.tr.length > 10 ? "lang" : "");
const hoeren = w => `<button class="textknopf" data-akt="hoeren" data-tr="${esc(w.tr)}" ${stimme ? "" : "hidden"}>Anhören</button>`;
function setzen(html, oben = true) { app.innerHTML = html; if (oben) scrollTo(0, 0); }
const ansagen = t => { $("#ansage").textContent = t; };
const standText = w => { const s = P.st[w.id]; return !s ? "" : s[0] >= Logik.SITZT ? "sitzt" : "in Arbeit"; };
function fragen(html) { dialog.innerHTML = html; if (!dialog.open) dialog.showModal(); }

/* ---------- Seiten ---------- */
function willkommen(fehler) {
  leiste.hidden = true;
  setzen(`<div class="tafel"><div><h1>Türkisch-Wortschatz</h1>
      <p class="marke">${ARTEN.v.liste.length} Verben und ${ARTEN.n.liste.length} Nomen</p>${verb(D.nach.get("öğrenmek"), "gross")}<p class="de">lernen</p></div></div>
    <form class="seite start" data-form="start">
      <fieldset><legend><h2>Womit möchtest du anfangen?</h2></legend>
        <div class="optionen">${stufenWahl(1)}</div></fieldset>
      <p class="leise klein abstand">Du kannst das später ändern. Wörter, die du schon kennst, überspringst du mit einem Tippen.</p>
      <button class="knopf abstand">Loslegen</button>
      <button type="button" class="textknopf" data-akt="code-eingeben">Ich habe schon einen Lerncode</button>
      ${fehler ? `<p class="meldung f abstand" role="alert">${esc(fehler)}</p>` : ""}
    </form>`);
}
const stufenWahl = an => STUFEN.map(s => `<label><input type="radio" name="stufe" value="${s.n}" ${s.n === an ? "checked" : ""}><span>${s.name}<small>${s.text}</small></span></label>`).join("");

const fertigHeute = (art, t) => (P.tage[t] || [])[ARTEN[art].zahl] || 0;
function artBlock(art, t) {
  const A = ARTEN[art], f = Logik.faellige(P.st, A.nach, t).length, rest = Logik.neue(P.st, A.folge, P.stufe).length;
  const n = Math.min(rest, Math.max(0, P.ziel - fertigHeute(art, t))), z = Logik.zahlen(P.st, A.liste);
  let aufgabe, knopf;
  if (n || f) {
    aufgabe = [n ? mz(n, "neues Wort", "neue Wörter") : "", f ? `${f} zum Wiederholen` : ""].filter(Boolean).join(", ");
    knopf = `<button class="knopf" data-akt="lernen" data-art="${art}">${A.name} lernen</button>`;
  } else if (rest) {
    aufgabe = "Für heute ist alles erledigt.";
    knopf = `<button class="knopf zwei" data-akt="mehr-neue" data-art="${art}">Weitere ${Math.min(rest, P.ziel)} ${A.name} lernen</button>`;
  } else {
    aufgabe = "Du hast alle angefangen. Morgen geht es mit der Wiederholung weiter.";
    knopf = `<a class="knopf zwei" href="#ueben">Frei üben</a>`;
  }
  return { heute: `<section class="aufgabe"><h2>${A.name}</h2><p>${aufgabe}</p>${knopf}</section>`,
    wand: `<section class="block"><h2>Deine ${A.name}</h2>
        <div class="wand" role="img" aria-label="${A.name}: ${z.sitzt} sitzen, ${z.dabei} in Arbeit, ${z.neu} noch neu">${
          A.folge.map(w => { const s = P.st[w.id]; return s ? `<i class="${s[0] >= Logik.SITZT ? "s" : "d"}"></i>` : "<i></i>"; }).join("")}</div>
        <p class="legende"><span><i class="s"></i>${z.sitzt} sitzen</span><span><i class="d"></i>${z.dabei} in Arbeit</span><span><i></i>${z.neu} noch neu</span></p></section>` };
}
const gelernte = art => D.liste.filter(w => P.st[w.id] && (!art || w.art === art));
function startseite() {
  const t = heute(), serie = Logik.serie(P.tage, t), g = gelernte().length;
  const grund = (t % 2 ? ARTEN.v : ARTEN.n).folge.filter(w => w.stufe === P.stufe), wdt = grund[(t * 7) % grund.length];
  const v = artBlock("v", t), n = artBlock("n", t);
  setzen(`<div class="tafel"><div><div class="tafelkopf"><h1>Türkisch-Wortschatz</h1><a class="gelerntknopf" href="#gelernt">Gelernte Wörter <b>${g}</b></a></div>
      <p class="marke">Wort des Tages</p>${verb(wdt, gross(wdt))}<p class="de">${esc(wdt.de)}</p>${hoeren(wdt)}</div></div>
    <div class="seite start">
      <div class="aufgaben">${v.heute}${n.heute}</div>
      ${serie > 1 ? `<p class="block">Du lernst seit ${serie} Tagen in Folge.</p>` : ""}
      ${v.wand}${n.wand}
      ${alsApp ? "" : `<section class="block hinweis"><h2>Aufs Handy holen</h2>
        <p>Als App auf dem Startbildschirm öffnet sich der Wortschatz mit einem Tippen, auch ohne Internet.</p>${installKnopf()}</section>`}
    </div>`);
}
const artWahl = (name, an) => `<fieldset><legend class="unsichtbar">Wortart</legend><div class="optionen drei">${[["", "Alle"], ["v", "Verben"], ["n", "Nomen"]].map(([k, x]) =>
  `<label><input type="radio" name="${name}" value="${k}" ${an === k ? "checked" : ""}><span>${x}</span></label>`).join("")}</div></fieldset>`;

/* Sammlung der gelernten Wörter: links Deutsch, rechts Türkisch */
let sammlung = { art: "", folge: "neu" };
function gelerntSeite() {
  const g = gelernte().length;
  setzen(`<div class="seite"><a class="textknopf zurueck" href="#lernen">Zurück</a><h1>Gelernte Wörter</h1>
    ${g ? `<div class="block">${artWahl("sammlung-art", sammlung.art)}
      <label class="unsichtbar" for="sammlung-folge">Reihenfolge</label><select class="feld abstand" id="sammlung-folge">
        ${[["neu", "Zuletzt geübte zuerst"], ["de", "Deutsch von A bis Z"], ["tr", "Türkisch von A bis Z"]].map(([k, x]) => `<option value="${k}" ${sammlung.folge === k ? "selected" : ""}>${x}</option>`).join("")}</select></div>
      <div id="sammlung"></div>`
    : `<p class="abstand">Hier sammeln sich alle Wörter, die du lernst. Nach deiner ersten Runde steht hier die Liste.</p><a class="knopf abstand" href="#lernen">Erste Wörter lernen</a>`}</div>`);
  if (g) sammlungZeigen();
}
const ohneArtikel = w => w.de.replace(/^(der|die|das|sich|den|ein|eine|einen) /, "");
function sammlungZeigen() {
  const w = gelernte(sammlung.art);
  w.sort(sammlung.folge === "de" ? (a, b) => ohneArtikel(a).localeCompare(ohneArtikel(b), "de") : sammlung.folge === "tr" ? (a, b) => a.tr.localeCompare(b.tr, "tr") : (a, b) => P.st[b.id][4] - P.st[a.id][4]);
  $("#sammlung").innerHTML = w.length ? `<table class="paare"><caption>${mz(w.length, "Wort", "Wörter")}</caption><thead><tr><th scope="col">Deutsch</th><th scope="col">Türkisch</th></tr></thead><tbody>${w.map(x =>
    `<tr data-akt="wort" data-id="${esc(x.id)}"><td>${esc(x.de)}</td><td><button data-akt="wort" data-id="${esc(x.id)}">${verb(x)}</button></td></tr>`).join("")}</tbody></table>`
    : `<p class="abstand">Du hast noch keine ${ARTEN[sammlung.art].name} gelernt.</p>`;
}
const installKnopf = () => eingebettet
  ? `<a class="knopf zwei abstand" href="./#mehr" target="_blank" rel="noopener">In eigenem Fenster öffnen</a>`
  : `<button class="knopf zwei abstand" data-akt="installieren">Als App installieren</button>`;

let uebenWahl = null;
const MITFEHLER = w => P.st[w.id] && P.st[w.id][3] > 0 && P.st[w.id][0] < Logik.SITZT;
function uebenWorte(was) { // "gelernt-v", "schwer-n" oder ein Thema
  const [k, art] = was.split("-");
  if (k === "gelernt") return gelernte(art);
  if (k === "schwer") return gelernte(art).filter(MITFEHLER);
  return D.liste.filter(w => w.thema === was);
}
function uebenSeite() {
  uebenWahl ||= { was: ["gelernt-v", "gelernt-n"].find(x => uebenWorte(x).length >= 5) || THEMEN[0].id, wie: "auswahl" };
  if (!uebenWorte(uebenWahl.was).length) uebenWahl.was = THEMEN[0].id;
  const opt = (id, name) => { const n = uebenWorte(id).length; return `<option value="${id}" ${uebenWahl.was === id ? "selected" : ""} ${n ? "" : "disabled"}>${esc(name)} (${n})</option>`; };
  const gruppe = k => `<optgroup label="${ARTEN[k].name}">${opt("gelernt-" + k, `Gelernte ${ARTEN[k].name}`)}${opt("schwer-" + k, `${ARTEN[k].name} mit Fehlern`)}${ARTEN[k].themen.map(t => opt(t.id, t.name)).join("")}</optgroup>`;
  const art = (id, name, text) => `<label><input type="radio" name="wie" value="${id}" ${uebenWahl.wie === id ? "checked" : ""}><span>${name}<small>${text}</small></span></label>`;
  setzen(`<form class="seite" data-form="ueben"><h1>Üben</h1><p class="leise abstand">Zusätzlich zum täglichen Lernen, so oft du willst.</p>
    <div class="block"><label class="titel" for="was">Welche Wörter?</label><select class="feld" id="was" name="was">${gruppe("v")}${gruppe("n")}</select></div>
    <fieldset class="block"><legend>Wie?</legend><div class="optionen">
      ${art("auswahl", "Auswählen", "Aus vier Antworten die richtige antippen")}
      ${art("karten", "Karten umdrehen", "Selbst überlegen, dann die Lösung ansehen")}
      ${art("schreiben", "Schreiben", "Das türkische Wort selbst eintippen")}</div></fieldset>
    <button class="knopf block">Üben starten</button></form>`);
}

let suche = { text: "", art: "", thema: "" };
const themen = () => Object.keys(ARTEN).filter(k => !suche.art || k === suche.art);
const themenWahl = () => `<option value="">Alle Themen</option>${themen().map(k => `<optgroup label="${ARTEN[k].name}">${ARTEN[k].themen.map(t => `<option value="${t.id}" ${suche.thema === t.id ? "selected" : ""}>${esc(t.name)}</option>`).join("")}</optgroup>`).join("")}`;
function woerterSeite() {
  setzen(`<div class="seite"><h1>Wörter</h1>
    <div class="filter"><input class="feld" type="search" id="suche" placeholder="Türkisch oder Deutsch suchen" aria-label="Wort suchen" autocomplete="off" autocapitalize="off" spellcheck="false" value="${esc(suche.text)}">
      ${artWahl("suche-art", suche.art)}
      <select class="feld" id="thema" aria-label="Thema">${themenWahl()}</select></div>
    <div id="treffer"></div></div>`);
  treffer();
}
const falten = s => Logik.glatt(s).replace(/ı/g, "i").normalize("NFD").replace(/[\u0300-\u036f]/g, "");
function treffer() {
  const q = falten(suche.text);
  const html = themen().flatMap(k => ARTEN[k].themen).filter(t => !suche.thema || t.id === suche.thema).map(t => {
    const w = D.liste.filter(x => x.thema === t.id && (!q || falten(x.tr).includes(q) || falten(x.de).includes(q)));
    return w.length ? `<section class="abstand" style="margin-bottom:26px"><h2>${esc(t.name)}</h2><ul class="liste">${w.map(x =>
      `<li><button data-akt="wort" data-id="${esc(x.id)}">${verb(x)}<span class="de">${esc(x.de)}</span><span class="stand">${standText(x)}</span></button></li>`).join("")}</ul></section>` : "";
  }).join("");
  $("#treffer").innerHTML = html || `<p class="abstand">Kein Wort gefunden. Suche nach einem Teil des Wortes oder wähle „Alle Themen“.</p>`;
}
function wortDialog(w) {
  const s = P.st[w.id];
  let stand = "Dieses Wort hast du noch nicht gelernt.";
  if (s) { const d = s[1] - heute(); stand = `${s[0] >= Logik.SITZT ? "Sitzt" : "In Arbeit"}. Nächste Wiederholung ${d <= 0 ? "heute" : d === 1 ? "morgen" : `in ${d} Tagen`}.`; }
  fragen(`${verb(w, gross(w))}<p class="de" style="font-size:21px;margin-top:6px">${esc(w.de)}</p>${hoeren(w)}<p class="leise">${stand}</p>
    ${s ? "" : `<button class="knopf zwei" data-akt="kenne-wort" data-id="${esc(w.id)}">Kenne ich schon</button>`}
    <button class="knopf" data-akt="zu">Schließen</button>`);
}

function mehrSeite() {
  const haken = (id, text) => `<label class="schalter"><input type="checkbox" data-setz="${id}" ${P[id] ? "checked" : ""}><span>${text}</span></label>`;
  setzen(`<div class="seite"><h1>Einstellungen</h1>
    <fieldset class="block"><legend>Neue Wörter pro Tag, je Verben und Nomen</legend><div class="optionen vier">${[5, 10, 15, 20].map(n =>
      `<label><input type="radio" name="ziel" value="${n}" ${P.ziel === n ? "checked" : ""}><span>${n}</span></label>`).join("")}</div></fieldset>
    <fieldset class="block"><legend>Neue Wörter ab</legend><div class="optionen">${stufenWahl(P.stufe)}</div></fieldset>
    <div class="block">${haken("schreiben", "Wörter auch selbst schreiben")}${haken("vorlesen", "Wörter automatisch vorlesen")}
      <p class="leise klein" ${stimme ? "hidden" : ""}>Auf diesem Gerät ist keine türkische Stimme installiert. Zum Vorlesen lade in den Einstellungen des Handys bei der Sprachausgabe Türkisch herunter.</p></div>
    <section class="block"><h2>Dein Lerncode</h2><p class="code">${codeZeigen(P.code)}</p>
      <p class="abstand">Mit diesem Code lernst du auf einem anderen Gerät weiter. Bewahre ihn auf, damit dein Lernstand nicht verloren geht.</p>
      <button class="knopf zwei abstand" data-akt="link">Link für ein anderes Gerät kopieren</button>
      <button class="textknopf" data-akt="code-eingeben">Anderen Lerncode laden</button></section>
    ${alsApp ? "" : `<section class="block"><h2>App</h2><p>Leg den Wortschatz auf den Startbildschirm. Er funktioniert dann auch ohne Internet.</p>${installKnopf()}</section>`}
    <section class="block"><h2>Farben bei Verben</h2><p>${verb(D.nach.get("gelmek"))} und ${verb(D.nach.get("almak"))}: Die Endung ist immer farbig, damit du den Stamm sofort erkennst.</p></section>
    <section class="block"><h2>Datenschutz</h2><p>Du brauchst kein Konto und gibst keinen Namen an. Gespeichert wird nur dein Lernstand unter deinem Lerncode, auf diesem Gerät und in einer Datenbank bei Supabase in Frankfurt.</p>
      <button class="knopf weg abstand" data-akt="loeschen">Lernstand löschen</button></section>
    <p class="block"><a href="/" target="_top">Zu Utaz</a></p></div>`);
}
function codeDialog(fehler, wert = "") {
  fragen(`<form data-form="code"><h2>Lerncode laden</h2><label class="titel" for="code">Dein Lerncode mit 8 Zeichen</label>
    <input class="feld" id="code" name="code" autocomplete="off" autocapitalize="characters" spellcheck="false" maxlength="12" value="${esc(wert)}">
    ${P && Object.keys(P.st).length ? `<p class="leise klein abstand">Der Lernstand auf diesem Gerät wird dadurch ersetzt. Dein bisheriger Code ist ${codeZeigen(P.code)}.</p>` : ""}
    ${fehler ? `<p class="meldung f abstand" role="alert">${esc(fehler)}</p>` : ""}
    <button class="knopf">Laden</button><button type="button" class="knopf zwei" data-akt="zu">Abbrechen</button></form>`);
}
function installDialog() {
  if (iOS) {
    // Beim Hinzufügen übernimmt das iPhone diese Adresse, so bleibt der Lernstand in der App erhalten
    $("link[rel=manifest]")?.remove();
    history.replaceState(null, "", "#code=" + P.code);
    hochladen();
  }
  fragen(`<h2>Als App installieren</h2><ol>${iOS
    ? "<li>Tippe in Safari auf „Teilen“, das Quadrat mit dem Pfeil nach oben.</li><li>Wähle „Zum Home-Bildschirm“.</li><li>Tippe auf „Hinzufügen“.</li>"
    : "<li>Öffne das Menü des Browsers, die drei Punkte oben rechts.</li><li>Wähle „App installieren“ oder „Zum Startbildschirm hinzufügen“.</li><li>Bestätige mit „Installieren“.</li>"}</ol>
    ${iOS ? `<p>Fragt die App nach einem Lerncode, gib diesen ein:</p><p class="code">${codeZeigen(P.code)}</p>` : ""}
    <button class="knopf" data-akt="zu">Schließen</button>`);
}

/* ---------- Runde ---------- */
const typFuer = w => { const s = P.st[w.id]; const b = s ? s[0] : 0; return b >= 3 && P.schreiben ? "schreiben" : b === 1 ? "auswahl-tr" : b === 2 ? "auswahl-de" : Math.random() < .5 ? "auswahl-tr" : "auswahl-de"; };
function rundeStarten(schritte, art, vorrat = []) {
  R = { art, schlange: schritte, vorrat, alle: new Set(schritte.map(s => s.w.id)), fertig: new Set(), gewertet: new Set(), fehler: new Set(), neu: 0, bekannt: 0, richtig: 0, antworten: 0 };
  leiste.hidden = true;
  if (location.hash !== "#runde") history.pushState(null, "", "#runde");
  naechste();
}
function lernen(art, extra) {
  const t = heute(), A = ARTEN[art], f = Logik.faellige(P.st, A.nach, t).slice(0, 25), offeneNeue = Logik.neue(P.st, A.folge, P.stufe);
  const n = extra ? P.ziel : Math.max(0, P.ziel - fertigHeute(art, t));
  const neu = offeneNeue.slice(0, n).map(w => ({ w, typ: "neu" })), alt = f.map(w => ({ w, typ: typFuer(w) }));
  const s = [];
  while (neu.length || alt.length) s.push(...alt.splice(0, 3), ...neu.splice(0, 2));
  rundeStarten(s, "lernen", offeneNeue.slice(n));
}
function ueben(was, wie) {
  uebenWahl = { was, wie };
  let w = uebenWorte(was);
  // zuerst die Wörter, die am längsten nicht dran waren
  w = Logik.mischen(w).sort((a, b) => ((P.st[a.id] || [])[4] || 0) - ((P.st[b.id] || [])[4] || 0)).slice(0, 15);
  rundeStarten(Logik.mischen(w).map((x, i) => ({ w: x, typ: wie === "auswahl" ? (i % 2 ? "auswahl-de" : "auswahl-tr") : wie })), "ueben");
}
function einreihen(schritt, abstand) { R.schlange.splice(Math.min(abstand, R.schlange.length), 0, schritt); }
function kopf() {
  const a = R.alle.size, f = R.fertig.size;
  return `<div class="kopf"><button class="textknopf" data-akt="beenden">Beenden</button><div class="balken" role="progressbar" aria-label="Fortschritt" aria-valuemin="0" aria-valuemax="${a}" aria-valuenow="${f}"><i style="width:${a ? f / a * 100 : 0}%"></i></div><span class="rest">${f} von ${a}</span></div>`;
}
function naechste() {
  clearTimeout(naechste.t);
  if (!R) return;
  R.jetzt = R.schlange.shift(); R.beantwortet = false;
  if (!R.jetzt) return ergebnis();
  const { w, typ } = R.jetzt;
  if (typ === "neu") {
    setzen(`<div class="runde">${kopf()}<div class="frage"><h1 class="auftrag">Neues ${ARTEN[w.art].ein}</h1>${verb(w, gross(w))}<p class="loesung">${esc(w.de)}</p><div>${hoeren(w)}</div></div>
      <div class="fuss paar"><button class="knopf zwei" data-akt="kenne">Kenne ich</button><button class="knopf" data-akt="lerne">Lernen</button></div></div>`);
    vorlesen(w.tr);
  } else if (typ === "karten") {
    setzen(`<div class="runde">${kopf()}<div class="frage"><h1 class="auftrag">Was heißt das auf Deutsch?</h1>${verb(w, gross(w))}<div>${hoeren(w)}</div><p class="loesung" id="loesung" hidden>${esc(w.de)}</p></div>
      <div class="fuss" id="fuss"><button class="knopf" data-akt="umdrehen">Lösung zeigen</button></div></div>`);
    vorlesen(w.tr);
  } else if (typ === "schreiben") {
    setzen(`<div class="runde">${kopf()}<div class="frage"><h1 class="auftrag">${ARTEN[w.art].schreib}</h1><p class="deutsch">${esc(w.de)}</p></div>
      <form class="fuss" id="fuss" data-form="antwort"><div id="meldung" role="status"></div>
        <input class="feld schreibfeld" id="eingabe" lang="tr" aria-label="Türkisches Wort" autocomplete="off" autocorrect="off" autocapitalize="off" spellcheck="false" enterkeyhint="done">
        <div class="tasten">${[..."çğıöşü"].map(z => `<button type="button" lang="tr" data-zeichen="${z}">${z}</button>`).join("")}</div>
        <button class="knopf">Prüfen</button><button type="button" class="textknopf" data-akt="weissnicht">Weiß ich nicht</button></form></div>`);
    $("#eingabe").focus({ preventScroll: true });
  } else {
    const deutsch = typ === "auswahl-tr"; // türkische Frage, deutsche Antworten
    R.wahl = Logik.mischen([w, ...Logik.ablenker(w, ARTEN[w.art].liste)]);
    setzen(`<div class="runde">${kopf()}<div class="frage"><h1 class="auftrag">${deutsch ? "Was heißt das auf Deutsch?" : ARTEN[w.art].welches}</h1>
      ${deutsch ? verb(w, gross(w)) + `<div>${hoeren(w)}</div>` : `<p class="deutsch">${esc(w.de)}</p>`}</div>
      <div id="meldung" role="status"></div>
      <div class="wahl">${R.wahl.map((x, i) => `<button data-akt="wahl" data-i="${i}">${deutsch ? esc(x.de) : verb(x)}</button>`).join("")}</div>
      <div class="fuss" id="fuss"><button class="knopf" data-akt="weiter" style="visibility:hidden">Weiter</button></div></div>`);
    if (deutsch) vorlesen(w.tr);
  }
}
function buchen(ok) {
  const { w, typ } = R.jetzt, t = heute(), d = P.tage[t] ||= [0, 0, 0, 0], z = ARTEN[w.art].zahl;
  d[z] ||= 0;
  d[0]++; if (ok) d[1]++;
  R.antworten++; if (ok) R.richtig++;
  if (!ok) R.fehler.add(w.id);
  if (R.jetzt.einfuehrung) {
    // neues Wort: zählt erst, wenn beide Richtungen sitzen
    if (!ok) einreihen(R.jetzt, 3);
    else if (typ === "auswahl-tr") einreihen({ w, typ: "auswahl-de", einfuehrung: true }, 4);
    else { Logik.antwort(P.st, w.id, true, t, jetzt()); d[z]++; R.neu++; R.fertig.add(w.id); }
  } else {
    if (!R.gewertet.has(w.id)) { R.gewertet.add(w.id); if (!P.st[w.id]) d[z]++; Logik.antwort(P.st, w.id, ok, t, jetzt()); }
    if (ok) R.fertig.add(w.id); else einreihen(R.jetzt, 3);
  }
  sichern();
}
function auswerten(i) {
  if (R.beantwortet) return; R.beantwortet = true;
  const { w, typ } = R.jetzt, ok = R.wahl[i] === w;
  document.querySelectorAll(".wahl button").forEach((b, k) => {
    b.disabled = true;
    if (R.wahl[k] === w) b.classList.add("r");
    else if (k === i) { b.classList.add("f"); b.insertAdjacentHTML("beforeend", `<small>${typ === "auswahl-tr" ? verb(R.wahl[k]) : esc(R.wahl[k].de)}</small>`); }
  });
  buchen(ok);
  ansagen(ok ? "Richtig" : `Falsch. Richtig ist: ${typ === "auswahl-tr" ? w.de : w.tr}`);
  $("#meldung").innerHTML = `<p class="meldung ${ok ? "r" : "f"}">${ok ? "Richtig" : "Falsch, richtig ist die grüne Antwort"}</p>`;
  if (typ === "auswahl-de") vorlesen(w.tr);
  const b = $("#fuss .knopf"); b.style.visibility = ""; b.focus({ preventScroll: true });
  b.scrollIntoView({ block: "nearest" });
  if (ok) naechste.t = setTimeout(naechste, 1300);
}
function schreibPruefen(aufgeben) {
  if (R.beantwortet) return;
  const { w } = R.jetzt, feld = $("#eingabe"), e = feld.value;
  if (!aufgeben && !e.trim()) { feld.focus(); return; }
  const erg = aufgeben ? "falsch" : Logik.pruefen(e, w, D.nach);
  if (erg === "auch") {
    $("#meldung").innerHTML = `<p class="meldung a">Das passt auch. Gesucht ist ein anderes Wort, es beginnt mit „${esc([...w.tr][0])}“.</p>`;
    feld.select(); return;
  }
  R.beantwortet = true;
  const ok = erg !== "falsch";
  buchen(ok);
  $("#fuss").innerHTML = `<div class="meldung ${ok ? "r" : "f"}" role="alert">${erg === "richtig" ? "Richtig" : erg === "fast" ? "Richtig, achte auf die Buchstaben" : "Richtig ist"}${verb(w)}</div>
    ${!ok && e.trim() ? `<p class="leise">Deine Antwort: <span lang="tr">${esc(e.trim())}</span></p>` : ""}<div>${hoeren(w)}</div><button type="button" class="knopf" data-akt="weiter">Weiter</button>`;
  $("#fuss .knopf").focus({ preventScroll: true });
  vorlesen(w.tr);
}
function ergebnis() {
  const r = R; R = null;
  const teile = [];
  if (r.neu) teile.push(mz(r.neu, "neues Wort gelernt", "neue Wörter gelernt"));
  if (r.bekannt) teile.push(mz(r.bekannt, "Wort kanntest du schon", "Wörter kanntest du schon"));
  if (r.gewertet.size) teile.push(mz(r.gewertet.size, r.art === "ueben" ? "Wort geübt" : "Wort wiederholt", r.art === "ueben" ? "Wörter geübt" : "Wörter wiederholt"));
  if (r.antworten) teile.push(`${r.richtig} von ${r.antworten} Antworten richtig`);
  const f = [...r.fehler].map(x => D.nach.get(x));
  setzen(`<div class="runde"><div class="frage" style="justify-content:flex-start;padding-top:40px"><h1 style="font-size:40px">Geschafft</h1>
      <ul style="list-style:none;margin-top:16px;font-size:19px;line-height:1.7">${teile.map(x => `<li>${x}</li>`).join("")}</ul>
      ${f.length ? `<section class="block"><h2>Schau dir diese noch einmal an</h2><ul class="liste">${f.map(w => `<li><button data-akt="wort" data-id="${esc(w.id)}">${verb(w)}<span class="de">${esc(w.de)}</span></button></li>`).join("")}</ul></section>` : ""}<p class="block leise" id="gespeichert" role="status">Dein Lernstand ist auf diesem Gerät gespeichert.</p></div>
    <div class="fuss"><a class="knopf zwei" href="#gelernt">Gelernte Wörter ansehen</a>${r.art === "ueben" ? `<button class="knopf zwei" data-akt="nochmal">Noch eine Runde</button>` : ""}<button class="knopf" data-akt="fertig">Fertig</button></div></div>`);
  app.focus({ preventScroll: true });
  hochladen();
}
function rundeVerlassen() { clearTimeout(naechste.t); if ("speechSynthesis" in window) speechSynthesis.cancel(); R = null; }

/* ---------- Bedienung ---------- */
const AKT = {
  hoeren: b => sprechen(b.dataset.tr),
  lernen: b => lernen(b.dataset.art, false),
  "mehr-neue": b => lernen(b.dataset.art, true),
  kenne: () => {
    const { w } = R.jetzt;
    Logik.bekannt(P.st, w.id, heute(), jetzt()); R.bekannt++; R.alle.delete(w.id);
    P.tage[heute()] ||= [0, 0, 0, 0];
    const n = R.vorrat.shift();
    if (n) { R.alle.add(n.id); einreihen({ w: n, typ: "neu" }, 1); }
    sichern(); naechste();
  },
  lerne: () => { einreihen({ w: R.jetzt.w, typ: "auswahl-tr", einfuehrung: true }, 2); naechste(); },
  umdrehen: () => {
    $("#loesung").hidden = false;
    $("#fuss").innerHTML = `<div class="paar"><button class="knopf zwei" data-akt="nichtgewusst">Nicht gewusst</button><button class="knopf" data-akt="gewusst">Gewusst</button></div>`;
    ansagen(R.jetzt.w.de);
  },
  gewusst: () => { buchen(true); naechste(); },
  nichtgewusst: () => { buchen(false); naechste(); },
  wahl: b => auswerten(+b.dataset.i),
  weiter: () => naechste(),
  weissnicht: () => schreibPruefen(true),
  beenden: () => { rundeVerlassen(); location.hash = uebenRueck(); },
  fertig: () => { location.hash = "#lernen"; },
  nochmal: () => ueben(uebenWahl.was, uebenWahl.wie),
  wort: b => wortDialog(D.nach.get(b.dataset.id)),
  "kenne-wort": b => { Logik.bekannt(P.st, b.dataset.id, heute(), jetzt()); sichern(); dialog.close(); if ($("#treffer")) treffer(); },
  zu: () => dialog.close(),
  "code-eingeben": () => codeDialog(),
  link: async b => {
    hochladen();
    const l = location.origin + location.pathname + "#code=" + P.code;
    try { await navigator.clipboard.writeText(l); b.textContent = "Link kopiert"; } catch (e) { fragen(`<h2>Link für ein anderes Gerät</h2><p style="user-select:all;-webkit-user-select:all">${esc(l)}</p><button class="knopf" data-akt="zu">Schließen</button>`); }
  },
  installieren: async () => {
    if (!installieren) return installDialog();
    const i = installieren; installieren = null; i.prompt(); await i.userChoice;
  },
  loeschen: () => fragen(`<h2>Lernstand löschen?</h2><p>Dein ganzer Lernstand wird auf diesem Gerät und in der Datenbank gelöscht. Das lässt sich nicht rückgängig machen.</p>
    <button class="knopf weg" data-akt="wirklich">Lernstand löschen</button><button class="knopf" data-akt="zu">Behalten</button>`),
  wirklich: async () => {
    clearTimeout(sichern.t);
    try { await rpc("tk_loeschen", { lerncode: P.code }); }
    catch (e) { return fragen(`<h2>Nicht gelöscht</h2><p>Zum Löschen brauchst du eine Internetverbindung. Dein Lernstand ist unverändert.</p><button class="knopf" data-akt="zu">Schließen</button>`); }
    try { localStorage.removeItem(SPEICHER); } catch (e) {}
    P = null; offen = false; uebenWahl = null; dialog.close(); history.replaceState(null, "", "#lernen"); zeigen();
  },
  "link-laden": async b => {
    try { if (await codeLaden(b.dataset.code)) { dialog.close(); zeigen(); } else codeDialog("Diesen Lerncode gibt es nicht. Prüfe die Zeichen.", b.dataset.code); }
    catch (e) { codeDialog("Keine Verbindung. Prüfe dein Internet und versuche es noch einmal.", b.dataset.code); }
  }
};
let rueck = "#lernen";
const uebenRueck = () => rueck;
document.addEventListener("click", e => {
  const z = e.target.closest("[data-zeichen]");
  if (z) {
    const f = $("#eingabe"), a = f.selectionStart ?? f.value.length, b = f.selectionEnd ?? a;
    f.setRangeText(z.dataset.zeichen, a, b, "end"); f.focus({ preventScroll: true }); return;
  }
  const b = e.target.closest("[data-akt]");
  if (b && !b.disabled) AKT[b.dataset.akt](b);
});
document.addEventListener("pointerdown", e => { if (e.target.closest("[data-zeichen]")) e.preventDefault(); }); // Tastatur bleibt offen
document.addEventListener("submit", async e => {
  e.preventDefault();
  const f = e.target, d = new FormData(f);
  switch (f.dataset.form) {
    case "start": P = frisch(+d.get("stufe") || 1); ablegen(); zeigen(); break;
    case "ueben": ueben(d.get("was"), d.get("wie")); break;
    case "antwort": schreibPruefen(false); break;
    case "code": {
      const c = codeLesen(d.get("code"));
      if (!/^[A-Z2-9]{8}$/.test(c)) return codeDialog("Ein Lerncode hat 8 Buchstaben und Zahlen, zum Beispiel ABCD-2345.", c);
      if (P && c === P.code) { dialog.close(); return; }
      if (P) hochladen();
      f.querySelector(".knopf").disabled = true;
      await AKT["link-laden"]({ dataset: { code: c } });
    }
  }
});
document.addEventListener("input", e => { if (e.target.id === "suche") { suche.text = e.target.value; treffer(); } });
document.addEventListener("change", e => {
  const x = e.target;
  if (x.id === "thema") { suche.thema = x.value; treffer(); return; }
  if (x.name === "suche-art") { suche.art = x.value; suche.thema = ""; $("#thema").innerHTML = themenWahl(); treffer(); return; }
  if (x.name === "sammlung-art") { sammlung.art = x.value; sammlungZeigen(); return; }
  if (x.id === "sammlung-folge") { sammlung.folge = x.value; sammlungZeigen(); return; }
  if (!P || x.closest("form")) return;
  if (x.name === "ziel") P.ziel = +x.value;
  else if (x.name === "stufe") P.stufe = +x.value;
  else if (x.dataset.setz) P[x.dataset.setz] = x.checked;
  else return;
  sichern();
});
dialog.addEventListener("close", () => { if (/^#code=/.test(location.hash)) history.replaceState(null, "", "#lernen"); });

const SEITEN = { lernen: startseite, ueben: uebenSeite, woerter: woerterSeite, mehr: mehrSeite, gelernt: gelerntSeite };
function zeigen() {
  const c = location.hash.match(/^#code=([A-Za-z0-9-]+)/);
  if (c) {
    const code = codeLesen(c[1]);
    history.replaceState(null, "", "#lernen");
    if (!P || (P.code !== code && !Object.keys(P.st).length)) {
      if (!P) willkommen();
      AKT["link-laden"]({ dataset: { code } }); return;
    }
    if (P.code !== code) fragen(`<h2>Anderen Lernstand laden?</h2><p>Der Link gehört zum Lerncode ${esc(codeZeigen(code))}. Der Lernstand auf diesem Gerät wird ersetzt. Dein bisheriger Code ist ${codeZeigen(P.code)}.</p>
      <button class="knopf" data-akt="link-laden" data-code="${esc(code)}">Lernstand laden</button><button class="knopf zwei" data-akt="zu">Abbrechen</button>`);
  }
  if (!P) return willkommen();
  let id = location.hash.slice(1);
  if (!SEITEN[id]) { id = "lernen"; history.replaceState(null, "", "#lernen"); }
  if (id === "lernen" || id === "ueben") rueck = "#" + id;
  leiste.hidden = false;
  leiste.querySelectorAll("a").forEach(a => a.getAttribute("href") === "#" + (id === "gelernt" ? "lernen" : id) ? a.setAttribute("aria-current", "page") : a.removeAttribute("aria-current"));
  SEITEN[id]();
}
addEventListener("hashchange", () => { if (location.hash === "#runde") { if (!R) location.replace("#lernen"); return; } rundeVerlassen(); if (dialog.open) dialog.close(); zeigen(); });
addEventListener("beforeinstallprompt", e => { e.preventDefault(); installieren = e; });
addEventListener("pagehide", () => { if (offen || sichern.t) hochladen(true); });
document.addEventListener("visibilitychange", () => {
  if (!P) return;
  if (document.visibilityState === "hidden") hochladen(true);
  else { abholen(); if (!R && !dialog.open && location.hash === "#lernen") zeigen(); } // neuer Tag, neue Aufgaben
});

/* ---------- Start ---------- */
P = lesen();
if (P && (!P.code || !P.st)) P = null;
if (P) P = Object.assign(frisch(1, P.code), P);
zeigen();
if (P) abholen();
navigator.storage?.persist?.().catch(() => {}); // Browser soll den Lernstand nicht von sich aus löschen
if ("serviceWorker" in navigator && location.protocol === "https:") {
  const vorher = navigator.serviceWorker.controller;
  navigator.serviceWorker.register("sw.js").catch(() => {});
  // neue Version ist da: einmal neu laden, aber nie mitten in einer Runde oder Eingabe
  navigator.serviceWorker.addEventListener("controllerchange", () => { if (vorher && !R && !dialog.open && location.hash === "#lernen") location.reload(); });
}
