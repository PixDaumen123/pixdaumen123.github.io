// Ablauf: Menü, Kamera einrichten, Kampf, Ergebnis. Hier laufen alle Teile zusammen.
import { Erkennung, klemm } from "./erkennung.js";
import { Kamera, KameraFehler } from "./kamera.js";
import { Kampf, Kaempfer, ARTNAME, abstand, REGELN } from "./kampf.js";
import { Gegner, GEGNER, TRAINER } from "./gegner.js";
import { Netz, neuerCode, saubererCode, codeGueltig, packe, entpacke, pruefeKarte } from "./netz.js";
import { Tastatur, TASTENHILFE } from "./tastatur.js";
import { ton } from "./ton.js";
import { Sprache, MikroFehler } from "./sprache.js";
import { Zuschnitt, ausDatei, handlich } from "./foto.js";

const $ = id => document.getElementById(id), frage = new URLSearchParams(location.search);

// ---------- Gespeichertes ----------
const ABLAGE = "schattenboxer", VORGABE = { name: "", gesicht: null, spiegel: false, ton: true, schlag: 1, schritt: 1, runden: 3, dauer: 60, werte: null, gegner: "kalle" };
let S = { ...VORGABE };
try { S = { ...S, ...JSON.parse(localStorage.getItem(ABLAGE) ?? "{}") }; } catch { /* privater Modus */ }
const merke = () => { try { localStorage.setItem(ABLAGE, JSON.stringify(S)); } catch { /* privater Modus */ } };
ton.setze(S.ton);
const ladeBild = src => new Promise(ja => { if (!src) return ja(null); const b = new Image(); b.onload = () => ja(b); b.onerror = () => ja(null); b.src = src; });
let meinBild = null;

// ---------- Bühne ----------
let buehne = null, figur = null;
try {
  await Promise.race([Promise.all([document.fonts.load("50px 'Bowlby One'"), document.fonts.load("20px Archivo")]), new Promise(r => setTimeout(r, 2500))]);
  const { Buehne } = await import("./buehne.js");
  buehne = new Buehne($("ring"));
} catch (f) {
  console.error(f);
  document.querySelector(".satz").textContent = "Dein Browser kann den Boxring nicht zeichnen. Schalte die Grafikbeschleunigung ein oder nimm Chrome, Edge oder Safari in einer aktuellen Version.";
  for (const b of document.querySelectorAll(".seil")) b.disabled = true;
}
const zeigeFigur = profil => { if (!buehne) return; figur = buehne.setzeGegner(profil); $("kampf").style.setProperty("--er", profil.farbe); };
const alsGegner = p => ({ ...p, foto: p !== TRAINER && S.spiegel ? meinBild : null });
const menueFigur = () => zeigeFigur(alsGegner(GEGNER.find(g => g.id === S.gegner) ?? GEGNER[0]));

// ---------- Seiten ----------
let seite = "start", hochSeit = 0;
const SEITEN = ["start", "gegner", "freund", "ich", "einstellung", "daten", "kamera", "kampf", "ergebnis"];
function zeige(neu) {
  const vorher = seite; seite = neu; document.body.dataset.seite = neu; hochSeit = 0;
  for (const s of SEITEN) $(s).hidden = s !== neu;
  if (buehne) { buehne.ansicht = neu === "kampf" ? "kampf" : "menue"; if (neu !== "kampf") { buehne.liege = false; buehne.ko = 0; } }
  if (vorher === "ich" && neu !== "ich") selfieAus();
  if (["start", "gegner"].includes(neu)) { kampf = gegner = null; menueFigur(); }
  tastatur.an = neu === "kampf" && ohneKamera;
  rahme(); $(neu).scrollTop = 0; const h = $(neu).querySelector("h1,h2"); if (h && neu !== "kampf") { h.tabIndex = -1; h.focus({ preventScroll: true }); }
}

// Die Figur steht immer in der Mitte der freien Fläche neben (oder über) der Tafel
function rahme() {
  if (!buehne || ["kampf", "kamera"].includes(seite)) return; const r = $(seite).getBoundingClientRect(), hoch = innerWidth < innerHeight;
  buehne.links = seite === "start" ? Math.min(0.5, 900 / innerWidth) : klemm(r.width / innerWidth, 0, 0.75); buehne.unten = hoch ? klemm(r.height / innerHeight, 0.2, 0.8) : 0;
}
addEventListener("resize", rahme);

// Die drei Ringseile im Menü geben unter dem Zeiger nach
for (const b of document.querySelectorAll(".seil")) {
  b.insertAdjacentHTML("afterbegin", '<svg viewBox="0 0 1000 100" preserveAspectRatio="none" aria-hidden="true"><path/><path class="glanz"/></svg>');
  const [p, g] = b.querySelectorAll("path"), text = b.querySelector("span"); let x = 500, zug = 0, soll = 0, v = 0, laeuft = false;
  const male = () => { p.setAttribute("d", `M-60 50Q${x} ${50 + zug * 2} 1000 50`); g.setAttribute("d", `M-60 32Q${x} ${32 + zug * 2} 1000 32`); text.style.transform = `translateY(${zug * 0.7}px)`; };
  const schritt = () => { v += (soll - zug) * 0.22; v *= 0.78; zug += v; male(); if (Math.abs(v) + Math.abs(soll - zug) > 0.05) requestAnimationFrame(schritt); else laeuft = false; };
  const los = () => { if (matchMedia("(prefers-reduced-motion:reduce)").matches) return; if (!laeuft) { laeuft = true; requestAnimationFrame(schritt); } };
  b.addEventListener("pointermove", e => { const r = b.getBoundingClientRect(); x = klemm((e.clientX - r.left) / r.width * 1000, 120, 880); soll = 10; los(); });
  for (const n of ["pointerleave", "pointercancel"]) b.addEventListener(n, () => { soll = 0; los(); });
  b.addEventListener("pointerdown", () => { soll = 18; los(); }); b.addEventListener("focus", () => { soll = 6; los(); }); b.addEventListener("blur", () => { soll = 0; los(); });
  male();
}

// ---------- Eingabe: Kamera oder Tastatur ----------
const kamera = new Kamera($("video")), punkte = $("punkte"), kleinPunkte = $("kleinPunkte");
let ohneKamera = frage.has("tastatur"), erkennung = null;
const neueErkennung = () => { erkennung = new Erkennung({ werte: S.werte, schritt: S.schritt, schlag: S.schlag }); };
neueErkennung();
const tastatur = new Tastatur(s => schlagVonMir(s));
const eingabe = () => ohneKamera ? tastatur : erkennung, bereitZumBoxen = () => ohneKamera || (kamera.laeuft && !!S.werte && !messung);
let unsichtbar = 0;

const LINIEN = [[11, 12], [11, 13], [13, 15], [12, 14], [14, 16], [11, 23], [12, 24]];
function maleKoerper(c, lm, dick) {
  const g = c.getContext("2d"), b = c.width, h = c.height; g.clearRect(0, 0, b, h); if (!lm) return;
  g.lineCap = "round"; g.lineWidth = dick; g.strokeStyle = "#FBFCF8"; const o = i => [lm[i].x * b, lm[i].y * h];
  g.beginPath(); for (const [p, q] of LINIEN) if (lm[p].v > 0.4 && lm[q].v > 0.4) { g.moveTo(...o(p)); g.lineTo(...o(q)); } g.stroke();
  const [kx, ky] = o(0), r = Math.max(dick * 2, Math.hypot(o(11)[0] - o(12)[0], o(11)[1] - o(12)[1]) * 0.27); g.beginPath(); g.arc(kx, ky, r, 0, 7); g.stroke();
  for (const [i, f] of [[15, "#CC3027"], [16, "#CC3027"]]) if (lm[i].v > 0.4) { g.fillStyle = f; g.beginPath(); g.arc(...o(i), dick * 1.9, 0, 7); g.fill(); }
}
kamera.beiPose = (lm, wl, t) => {
  const z = erkennung.update(lm, wl, kamera.seiten, t);
  if (seite === "kamera") { const v = $("video"); if (punkte.width !== v.videoWidth) { punkte.width = v.videoWidth; punkte.height = v.videoHeight; } maleKoerper(punkte, lm, 7); messung?.(z, t); }
  else if (seite === "kampf") { maleKoerper(kleinPunkte, lm, 6); for (const s of z.schlaege) schlagVonMir(s); }
  handzeichen(z, t);
};
kamera.beiAbriss = () => { if (seite === "kampf" && kampf) pausiere(true, "Die Kamera wurde getrennt."); };

// Beide Hände hoch und halten drückt den Hauptknopf, damit man nicht zum Rechner laufen muss.
let hochGesperrt = 0;
function handzeichen(z, t) {
  const knopf = [...document.querySelectorAll("[data-hoch]")].find(k => k.offsetParent && !k.disabled);
  if (!knopf || !z.haendeHoch || t < hochGesperrt) { hochSeit = 0; for (const k of document.querySelectorAll("[data-hoch]")) k.style.setProperty("--hoch", 0); return; }
  hochSeit ||= t; const k = klemm((t - hochSeit) / 1300, 0, 1); knopf.style.setProperty("--hoch", k);
  if (k >= 1) { hochGesperrt = t + 2500; hochSeit = 0; knopf.style.setProperty("--hoch", 0); ton.gut(); knopf.click(); }
}

// ---------- Kamera einrichten ----------
let messung = null, danach = null, zurueckZu = "start", uebergang = 0;
const sag = (text, hinweis = "", laut = true) => { if ($("k-text").textContent === text) { $("k-hinweis").textContent = hinweis; return; } $("k-text").textContent = text; $("k-hinweis").textContent = hinweis; if (laut) ton.sage(text); };
// neu = true misst alles neu ein. Sonst reicht nach dem ersten Mal der Platz-Check.
let allesNeu = false;
function richteEin(dann, zurueck = seite, neu = false) {
  allesNeu = neu || !S.werte; danach = dann; zurueckZu = zurueck; messung = null; clearTimeout(uebergang); zeige("kamera"); maleKoerper(punkte, null);
  $("k-fehler").hidden = $("k-weiter").hidden = $("k-zaehler").hidden = true; $("k-start").hidden = false; $("k-start").disabled = false; $("k-start").textContent = "Kamera einschalten";
  sag("Schaff dir Platz: zwei Schritte nach vorn, zurück und zur Seite.", "Stell den Bildschirm auf Brusthöhe. Das Kamerabild bleibt auf deinem Gerät.", false);
  if (kamera.laeuft) beginneMessung();
}
$("k-start").onclick = async () => {
  ton.wecke(); const k = $("k-start"); k.disabled = true; $("k-fehler").hidden = true;
  try {
    k.textContent = "Kamera wird geöffnet"; await kamera.oeffne();
    if (!kamera.fertig) { $("k-laden").hidden = false; k.textContent = "Erkennung wird geladen"; await kamera.ladeErkennung(n => { $("k-balken").style.width = Math.round(n * 100) + "%"; if (n >= 0.98) $("k-ladeText").textContent = "Erkennung startet"; }); }
    else await kamera.wieder();
    if (seite === "kamera") beginneMessung(); else if (seite !== "kampf") kamera.stopp();
  } catch (f) {
    console.error(f); kamera.stopp(); k.disabled = false; k.textContent = "Noch einmal versuchen"; $("k-fehler").hidden = false;
    $("k-fehler").textContent = f instanceof KameraFehler ? f.message : "Die Erkennung lässt sich nicht starten. Lade die Seite neu oder nimm einen anderen Browser. (" + (f.message ?? f) + ")";
  } finally { $("k-laden").hidden = true; }
};
$("k-zurueck").onclick = () => { clearTimeout(uebergang); messung = null; const d = zurueckZu; danach = null; if (!["freund"].includes(d)) kamera.stopp(); zeige(d === "kampf" || d === "kamera" ? "start" : d); };
const kreise = n => [...$("k-zaehler").children].forEach((c, i) => c.classList.toggle("an", i < n));

function beginneMessung() {
  erkennung = new Erkennung({ werte: allesNeu ? null : S.werte, schritt: S.schritt, schlag: 1 }); $("k-start").hidden = true; $("k-weiter").hidden = false;
  let stufe = "platz", gut = 0, zahl = 0, proben = [], ab = 0, falsch = 0;
  const weiter = (neu, t) => { stufe = neu; gut = 0; zahl = 0; proben = []; ab = t + 700; falsch = 0; ton.gut(); };
  const ende = t => {
    stufe = "fertig"; S.werte = erkennung.werte; merke(); messung = null; $("k-weiter").hidden = $("k-zaehler").hidden = true; ton.gut();
    neueErkennung(); sag("Fertig. Gleich geht es los.", "Nimm die Deckung hoch.");
    uebergang = setTimeout(() => { const d = danach; danach = null; d ? d() : zeige("start"); }, 1700);
  };
  $("k-weiter").onclick = () => { const t = performance.now(); if (stufe === "platz" || stufe === "wache") weiter(stufe === "platz" ? "wache" : "links", t); else if (stufe === "links") weiter("rechts", t); else if (stufe === "rechts") ende(t); };
  sag("Geh zurück, bis Kopf und beide Hände im Bild sind.");
  messung = (z, t) => {
    if (stufe === "platz") {
      let h = "Gut so. Kurz stehen bleiben.", ok = false;
      if (!z.sichtbar) h = "Ich sehe noch niemanden. Achte auf genug Licht von vorn.";
      else if (z.breite > 0.36) h = "Noch einen Schritt zurück."; else if (z.breite < 0.1) h = "Etwas näher kommen.";
      else if (z.kopf.x < 0.25 || z.kopf.x > 0.75) h = "Stell dich in die Mitte."; else if (z.kopf.y < 0.06) h = "Dein Kopf ist abgeschnitten. Geh zurück oder kippe die Kamera.";
      else if (!z.haendeSichtbar) h = "Halte beide Hände vor den Körper."; else ok = true;
      $("k-hinweis").textContent = h; gut = ok ? gut || t : 0; if (gut && t - gut > 1100) { if (!allesNeu) return ende(t); weiter("wache", t); sag("Deckung hoch: beide Fäuste ans Kinn.", "Zwei Sekunden halten."); }
    } else if (stufe === "wache") {
      sag("Deckung hoch: beide Fäuste ans Kinn.", $("k-hinweis").textContent);
      const tief = t - ab > 9000 ? -0.32 : -0.22, eil = t - ab > 18000 ? 99 : t - ab > 9000 ? 1.4 : 0.8;    // nach einer Weile nachsichtiger, niemand soll hier hängen bleiben
      const hoch = z.sichtbar && z.haende.L.y > tief && z.haende.R.y > tief && z.haende.L.y < 0.35 && z.haende.R.y < 0.35, ruhig = erkennung.hand.L.tempo < eil && erkennung.hand.R.tempo < eil;
      $("k-hinweis").textContent = !hoch ? "Fäuste höher, auf Kinnhöhe." : !ruhig ? "Ruhig halten." : "Zwei Sekunden halten."; gut = hoch && ruhig && t > ab ? gut || t : 0;
      if (gut && t - gut > 1600 && erkennung.setzeWache() && erkennung.setzeGrund()) { weiter("links", t); }
    } else if (stufe === "links" || stufe === "rechts") {
      const hand = stufe === "links" ? "L" : "R"; $("k-zaehler").hidden = false; kreise(zahl);
      sag(hand === "L" ? "Dreimal links schlagen." : "Dreimal rechts schlagen.", falsch ? $("k-hinweis").textContent : "Gerade zur Kamera, danach zurück ans Kinn.");
      if (t < ab) return;
      for (const s of z.schlaege) if (s.hand === hand) { zahl++; ton.treffer(4 + zahl); } else { falsch++; $("k-hinweis").textContent = hand === "L" ? "Das war rechts. Jetzt bitte die linke Faust." : "Das war links. Jetzt bitte die rechte Faust."; }
      const p = erkennung.letzteProbe(hand); if (p) proben.push(p); kreise(zahl);
      if (zahl >= 3 && proben.length >= 3) { erkennung.setzeSchlag(hand, proben); if (hand === "L") weiter("rechts", t); else ende(t); }
    }
  };
}

// ---------- Kampf ----------
let kampf = null, gegner = null, modus = "computer", steht = false, online = null, sperre = null;
const mitEingabe = dann => { ton.wecke(); if (bereitZumBoxen()) dann(); else if (S.werte && kamera.laeuft) dann(); else richteEin(dann); };
const meinName = () => S.name.trim() || "Du";

function starteKampf(art) {
  modus = art; const p = art === "training" ? TRAINER : GEGNER.find(g => g.id === S.gegner) ?? GEGNER[0];
  zeigeFigur(alsGegner(p)); const ich = new Kaempfer(meinName()), er = new Kaempfer(p.name, p.leben);
  kampf = new Kampf({ ich, er, runden: art === "training" ? 1 : S.runden, dauer: S.dauer, endlos: art === "training", ereignis: beiEreignis });
  gegner = new Gegner(p, er, { ereignis: beiGegner }); betrete(); kampf.start();
}
function starteOnline(rolle, runden, dauer) {
  modus = "online"; gegner = null; const p = online.gegner; zeigeFigur(p.profil); online.haltung = null; online.ichBereit = online.erBereit = false;
  kampf = new Kampf({ ich: new Kaempfer(meinName()), er: new Kaempfer(p.name), runden, dauer, rolle, ereignis: beiEreignis, senden: m => online?.netz.sende(m) }); betrete(); if (rolle === "host") kampf.start();
}
function betrete() {
  zeige("kampf"); steht = false; $("pause").hidden = true; $("n-ich").textContent = kampf.ich.name; $("n-er").textContent = kampf.er.name; $("meldung").textContent = ""; $("kleinbild").hidden = ohneKamera;
  $("pauseKnopf").textContent = modus === "training" ? "Beenden" : "Pause"; $("abstand").hidden = false; unsichtbar = 0; anzeige(true);
  navigator.wakeLock?.request("screen").then(w => { sperre = w; }).catch(() => {});
}
function verlasse() { sperre?.release().catch(() => {}); sperre = null; }

const ansage = (text, lang = false) => { const a = $("ansage"); if (a.textContent !== text) a.textContent = text; a.classList.toggle("lang", lang); };
let meldungUhr = 0;
const melde = text => { const m = $("meldung"); m.textContent = text; m.classList.remove("zu"); clearTimeout(meldungUhr); meldungUhr = setTimeout(() => m.classList.add("zu"), 650); };
const TEXT = { treffer: "Treffer", halb: "Halb geblockt", block: "Geblockt", weit: "Zu weit weg", geduckt: "Abgeduckt", ausgewichen: "Ausgewichen" };

function schlagVonMir(s) { if (seite === "kampf" && kampf && !steht) kampf.meinSchlag(s); }
function beiGegner(name, d) { if (name === "ausholen") figur?.holeAus(d.hand, d.art, d.dauer); else if (name === "schlaegt") { figur?.schlage(d.hand, d.art); ton.schwung(); } else if (name === "abbruch") figur?.brichAb(); }

function beiEreignis(name, d) {
  if (name === "phase") {
    gegner?.neu(); figur?.brichAb();
    if (d.phase === "grund") { ansage(modus === "training" ? "Training" : `Runde ${d.runde}`); ton.sage(modus === "training" ? "Training. Geh in Grundstellung." : `Runde ${d.runde}. Geh in Grundstellung.`); melde("Grundstellung, Deckung hoch"); }
    else if (d.phase === "runde") { eingabe().setzeGrund(); ansage("Box"); setTimeout(() => { if ($("ansage").textContent === "Box") ansage(""); }, 700); ton.gong(1); }
    else if (d.phase === "pause") { ton.gong(2); const [a, b] = kampf.punkte.at(-1) ?? [10, 10]; ansage(a === b ? `Runde ausgeglichen ${a}:${b}` : a > b ? `Runde an dich ${a}:${b}` : `Runde an ${kampf.er.name} ${b}:${a}`, true); }
    else if (d.phase === "ende") kampfVorbei(d);
    anzeige(true);
  } else if (name === "sekunde") {
    if (d.phase === "grund" && d.rest <= 3 && d.rest > 0) { ansage(String(d.rest)); ton.tick(false); }
    if (d.phase === "runde" && d.rest === 10) ton.tick(true);
    if (d.phase === "pause" && d.rest === REGELN.pause - 4) ansage("Kurz durchatmen", true);
  } else if (name === "ichSchlage") { buehne?.haende.schlage(d.schlag.hand, d.schlag.art); ton.schwung(); gegner?.sieht(d.schlag); }
  else if (name === "ergebnisMein") {
    gegner?.getroffen(d); melde(d.wirkung === "treffer" ? `${ARTNAME[d.schlag.art]} ${d.schlag.hand === "L" ? "links" : "rechts"}` : TEXT[d.wirkung]);
    if (d.schaden > 0 && d.wirkung !== "block") { figur?.getroffen(d.schlag.hand, d.schlag.art, d.schaden); buehne?.spritze(d.schaden); ton.treffer(d.schaden); if (buehne) buehne.wackel = Math.max(buehne.wackel, 0.25); } else if (d.wirkung === "block") ton.block();
  } else if (name === "erSchlaegt") { figur?.schlage(d.schlag.hand, d.schlag.art); ton.schwung(); }
  else if (name === "ergebnisGegen") {
    if (d.schaden > 0 && d.wirkung !== "block") { const k = klemm(d.schaden / 9, 0.3, 1.2); if (buehne) buehne.wackel = k; blitz = Math.max(blitz, k); ton.selbst(d.schaden); }
    else if (d.wirkung === "block") { ton.block(); melde("Gut geblockt"); if (buehne) buehne.haende.arm[d.schlag.hand === "L" ? "R" : "L"].block = 1; if (buehne) buehne.wackel = 0.15; }
    else if (d.wirkung !== "weit") melde(d.wirkung === "geduckt" ? "Gut geduckt" : "Gut ausgewichen"); else melde("Rechtzeitig zurück");
  }
}

function kampfVorbei({ sieger, grund }) {
  const k = kampf, sieg = sieger === "ich"; ton.gong(3); verlasse();
  if (grund === "ko") { ansage("K. o."); ton.fall(); if (sieg) figur.liegt = true; else if (buehne) buehne.liege = true; } else ansage("Schluss");
  if (sieger === "er") figur.jubelt = true;
  setTimeout(() => { if (kampf === k && seite === "kampf") zeigeErgebnis(k); }, 2600);
}
function zeigeErgebnis(k) {
  const { sieger, grund, punkte: p } = k.ergebnis, s = p.reduce((a, r) => [a[0] + r[0], a[1] + r[1]], [0, 0]);
  $("h-ergebnis").textContent = modus === "training" ? "Training beendet" : sieger === "ich" ? "Gewonnen" : sieger === "er" ? "Verloren" : "Unentschieden";
  $("r-satz").textContent = modus === "training" ? "So viele Schläge hat die Kamera erkannt:" : grund === "ko" ? (sieger === "ich" ? `${k.er.name} geht in Runde ${k.runde} zu Boden.` : `K. o. in Runde ${k.runde} gegen ${k.er.name}.`) : `Nach Punkten ${s[0]}:${s[1]} gegen ${k.er.name}.`;
  const a = k.ich.stat, b = k.er.stat, sum = o => o.L + o.R, quote = o => sum(o.geworfen) ? Math.round(sum(o.treffer) / sum(o.geworfen) * 100) + " %" : "0 %";
  const zeilen = modus === "training" ? [["Links", a.geworfen.L, a.treffer.L], ["Rechts", a.geworfen.R, a.treffer.R], ["Zusammen", sum(a.geworfen), sum(a.treffer)]]
    : [["Schläge links", a.geworfen.L, b.geworfen.L], ["Schläge rechts", a.geworfen.R, b.geworfen.R], ["Treffer", sum(a.treffer), sum(b.treffer)], ["Trefferquote", quote(a), quote(b)], ["Härtester Treffer", a.haertester.toFixed(1).replace(".", ","), b.haertester.toFixed(1).replace(".", ",")], ["Ausgewichen", a.vermieden, b.vermieden]];
  const t = $("r-tabelle"); t.replaceChildren(); const kopf = t.createTHead().insertRow(); for (const x of modus === "training" ? ["", "Erkannt", "Getroffen"] : ["", k.ich.name, k.er.name]) { const th = document.createElement("th"); th.scope = "col"; th.textContent = x; kopf.append(th); }
  const tb = t.createTBody(); for (const [n, x, y] of zeilen) { const r = tb.insertRow(), th = document.createElement("th"); th.scope = "row"; th.textContent = n; r.append(th); for (const w of [x, y]) r.insertCell().textContent = w; }
  $("nochmal").textContent = modus === "online" ? "Revanche" : "Noch einmal"; $("nochmal").disabled = false; $("r-gegner").hidden = modus !== "computer"; $("r-hoch").hidden = ohneKamera; $("r-stand").textContent = ""; hochGesperrt = performance.now() + 1500;
  $("r-hoch").textContent = `Beide Hände hoch und halten: ${modus === "online" ? "Revanche" : "noch einmal"}.`; $("r-menue").textContent = modus === "online" ? "Raum verlassen" : "Zum Menü";
  zeige("ergebnis"); if (modus === "online") bereitText();
}
$("nochmal").onclick = () => { if (modus === "online") meldeBereit(); else starteKampf(modus); };
$("r-gegner").onclick = () => oeffneGegner();
$("r-menue").onclick = () => { if (modus === "online") verlasseRaum(); kamera.stopp(); zeige("start"); };

// Pause: gegen den Computer steht alles, online läuft der Kampf weiter
function pausiere(an, titel = "Pause") {
  if (!kampf || kampf.phase === "ende") return;
  steht = an && modus !== "online"; $("pause").hidden = !an; $("h-pause").textContent = modus === "online" && titel === "Pause" ? "Der Kampf läuft weiter" : titel; $("p-messen").hidden = ohneKamera || modus === "online"; $("p-tasten").hidden = !ohneKamera; $("p-tasten").textContent = TASTENHILFE;
  if (an) $("weiter").focus(); else eingabe().setzeGrund();
}
$("pauseKnopf").onclick = () => { if (modus === "training") { kampf.beende("unentschieden", "punkte"); verlasse(); zeigeErgebnis(kampf); } else pausiere(true); };
$("weiter").onclick = async () => { if (!ohneKamera && !kamera.strom) { try { await kamera.wieder(); } catch (f) { $("h-pause").textContent = f.message; return; } } pausiere(false); };
$("p-messen").onclick = () => { const m = modus; verlasse(); kampf = gegner = null; richteEin(() => starteKampf(m), "start", true); };
$("aufgeben").onclick = () => { verlasse(); if (modus === "online") verlasseRaum(); kampf = gegner = null; kamera.stopp(); zeige("start"); };
addEventListener("keydown", e => { if (e.code !== "Escape") return; if (seite === "kampf") { if (modus !== "training") pausiere($("pause").hidden); } else document.querySelector(`#${seite} .zurueck`)?.click(); });
document.addEventListener("visibilitychange", () => { if (document.hidden && seite === "kampf" && modus === "computer") pausiere(true); });

// Anzeige oben und unten
const alt = {};
const setze = (id, art, w) => { const k = id + art; if (alt[k] === w) return; alt[k] = w; if (art === "t") $(id).textContent = w; else $(id).style[art] = w; };
let blitz = 0;
function anzeige() {
  if (!kampf) return; const { ich, er } = kampf, f = v => `scaleX(${v.toFixed(3)})`;
  for (const [n, k] of [["ich", ich], ["er", er]]) { const l = f(k.leben / k.lebenMax); setze("l-" + n, "transform", l); setze(`l-${n}-alt`, "transform", l); setze("a-" + n, "transform", f(k.ausdauer / 100)); }
  if (kampf.phase !== "ende") setze("uhr", "t", modus === "training" ? String(ich.stat.geworfen.L + ich.stat.geworfen.R) : kampf.phase === "runde" || kampf.phase === "pause" ? String(Math.ceil(kampf.rest)) : String(kampf.dauer));
  setze("runde", "t", modus === "training" ? "Schläge" : `Runde ${kampf.runde} von ${kampf.runden}`);
  // Drei Felder: zu weit, Reichweite der Geraden, Reichweite der Haken
  const g = abstand(ich.zustand, er.zustand), R = REGELN.reichweite, max = REGELN.grundabstand + 2 * REGELN.schritt, min = REGELN.grundabstand - 2 * REGELN.schritt;
  const o = g > R.gerade ? (max - g) / (max - R.gerade) / 3 : g > R.haken ? 1 / 3 + (R.gerade - g) / (R.gerade - R.haken) / 3 : 2 / 3 + (R.haken - g) / (R.haken - min) / 3;
  setze("marke", "left", (klemm(o, 0.03, 0.97) * 100).toFixed(1) + "%");
}

// ---------- Hauptschleife ----------
let zeit = performance.now(), sendeZeit = 0;
function bild(jetzt) {
  requestAnimationFrame(bild); const dt = klemm((jetzt - zeit) / 1000, 0, 0.05); zeit = jetzt;
  if (online) zeigePegel();
  if (seite === "kamera") return;
  if (seite === "kampf" && kampf) {
    if (ohneKamera) tastatur.update(dt);
    const e = eingabe(), z = e.zustand; unsichtbar = z.sichtbar || ohneKamera ? 0 : unsichtbar + dt; const fehlt = unsichtbar > 1.1 && kampf.phase !== "ende";
    if (fehlt) ansage("Komm zurück ins Bild", true); else if ($("ansage").textContent === "Komm zurück ins Bild") { ansage(""); if (kampf.phase === "runde") e.setzeGrund(); }
    $("kleinbild").classList.toggle("weg", unsichtbar > 0.4);
    const meins = kampf.ich.zustand; if (kampf.phase === "grund") Object.assign(meins, { x: 0, z: 0, duck: 0 }); else Object.assign(meins, { x: z.x, z: z.z, duck: z.duck }); meins.deckung.L = z.deckung.L; meins.deckung.R = z.deckung.R;
    const w = e.werte.wache, ab = h => ({ x: z.haende[h].x - w[h].x, y: z.haende[h].y - w[h].y, z: z.haende[h].z - w[h].z });
    if (!steht && !(fehlt && modus !== "online")) {
      if (gegner && kampf.phase === "runde") gegner.tick(dt, meins, s => kampf?.schlagGegenMich(s)); else if (gegner) { const q = kampf.er.zustand; q.x *= 0.9; q.duck *= 0.9; q.z += (-0.3 - q.z) * dt * 3; q.deckung.L = q.deckung.R = kampf.phase === "grund"; }
      kampf?.tick(dt);
    }
    if (kampf) {
      if (modus === "online" && online) {
        const h = online.haltung; if (h) { Object.assign(kampf.er.zustand, h.zustand); kampf.er.ausdauer = h.ausdauer; } figur?.setze(kampf.er.zustand, h?.haende);
        if (jetzt - sendeZeit > (online.netz.direkt ? 45 : 125)) { sendeZeit = jetzt; online.netz.sende(packe({ ...z, ...meins, ausdauer: kampf.ich.ausdauer }, w), true); }
      } else figur?.setze(kampf.er.zustand);
      if (buehne) { buehne.sollIch = meins; buehne.haende.setze({ L: ab("L"), R: ab("R") }); }
      anzeige();
    }
    blitz *= Math.exp(-dt * 5); setze("blitz", "opacity", blitz < 0.02 ? "0" : blitz.toFixed(2));
  } else if (figur) {     // Schattenboxen im Menü
    menueUhr -= dt; if (menueUhr <= 0) { menueUhr = 0.35 + Math.random() * 1.5; if (!buehne.ruhig) figur.schlage(Math.random() < 0.5 ? "L" : "R", ["gerade", "gerade", "haken", "aufwaerts"][Math.floor(Math.random() * 4)], 0.42); }
    figur.setze({ x: Math.sin(jetzt / 900) * 0.35, z: Math.sin(jetzt / 1300) * 0.3, duck: 0, deckung: { L: true, R: true } });
  }
  buehne?.zeichne(dt);
}
let menueUhr = 1;

// ---------- Menü ----------
for (const k of document.querySelectorAll(".zurueck")) k.addEventListener("click", () => { if (seite === "freund") verlasseRaum(); if (seite === "ich" && ichZurueck === "freund") { zeigeFreund(); return; } zeige("start"); });
$("zuComputer").onclick = () => { ton.wecke(); oeffneGegner(); };
$("zuTraining").onclick = () => mitEingabe(() => starteKampf("training"));
$("zuFreund").onclick = () => { ton.wecke(); zeigeFreund(); };
function zeigeFreund() { zeige("freund"); if (online?.gegner) zeigeFigur(online.gegner.profil); else zeigeFigur({ ...ICH_PROFIL, foto: meinBild }); raumAnsicht(); }
$("f-foto").onclick = () => oeffneIch("freund");
let ichZurueck = "start";
function oeffneIch(von) { ichZurueck = von; zeige("ich"); $("name").value = S.name; ichFigur(); }
$("zuIch").onclick = () => oeffneIch("start");
$("zuDaten").onclick = () => { $("wegText").textContent = ""; zeige("daten"); };
$("tasten").onclick = () => { ohneKamera = !ohneKamera; tastenText(); };
const tastenText = () => { if (!buehne) return; $("tasten").textContent = ohneKamera ? "Mit Kamera spielen" : "Ohne Kamera ausprobieren"; document.querySelector("#start .satz").textContent = ohneKamera ? TASTENHILFE : satz; };
const satz = document.querySelector("#start .satz").textContent;
if (matchMedia("(pointer:coarse)").matches && !matchMedia("(any-pointer:fine)").matches) $("tasten").hidden = true;

function oeffneGegner() {
  zeige("gegner"); const l = $("gegnerliste"); l.replaceChildren();
  const waehle = (id, fokus) => { S.gegner = id; merke(); for (const b of l.children) { const an = b.dataset.id === id; b.setAttribute("aria-checked", an); b.tabIndex = an ? 0 : -1; if (an && fokus) b.focus(); } menueFigur(); $("kaempfen").textContent = `Kämpfen gegen ${GEGNER.find(g => g.id === id).name}`; };
  for (const g of GEGNER) {
    const b = document.createElement("button"); b.className = "wahl"; b.type = "button"; b.dataset.id = g.id; b.setAttribute("role", "radio"); b.style.setProperty("--farbe", g.farbe);
    for (const [t, x] of [["b", g.name], ["span", g.stufe], ["p", g.satz]]) { const e = document.createElement(t); e.textContent = x; b.append(e); }
    b.onclick = () => waehle(g.id); b.onkeydown = e => { const r = { ArrowDown: 1, ArrowRight: 1, ArrowUp: -1, ArrowLeft: -1 }[e.key]; if (r) { e.preventDefault(); waehle(GEGNER[(GEGNER.findIndex(x => x.id === S.gegner) + r + GEGNER.length) % GEGNER.length].id, true); } }; l.append(b);
  }
  $("spiegelZeile").hidden = !meinBild; rahme(); $("spiegel").checked = S.spiegel; waehle(GEGNER.some(g => g.id === S.gegner) ? S.gegner : "kalle");
}
$("spiegel").onchange = e => { S.spiegel = e.target.checked; merke(); menueFigur(); };
$("kaempfen").onclick = () => mitEingabe(() => starteKampf("computer"));

// ---------- Name und Selfie ----------
const ICH_PROFIL = { farbe: "#2A59A3", haut: "#D9A583", haar: "#3A2A20", mund: "froh" };
// Drei Zustände: Übersicht, Sucher mit laufender Kamera, Foto zuschneiden
function ichFigur() { fotoZustand("wahl"); zeigeFigur({ ...ICH_PROFIL, foto: meinBild }); $("selfieWeg").hidden = !meinBild; $("fotoHoch").textContent = meinBild ? "Anderes Foto hochladen" : "Foto hochladen"; $("selfieText").textContent = meinBild ? "So sieht dich dein Gegner." : "Mit einem Foto trägt deine Boxfigur dein Gesicht."; }
$("name").oninput = e => { S.name = e.target.value.slice(0, 16); merke(); online?.netz.neueKarte(meineKarte()); };
let selfieStrom = null, selfieLauf = 0, fotoTun = null;
const zuschnitt = new Zuschnitt($("schnitt"), $("zoom")), fotoFehler = t => { $("fotoFehler").textContent = t ?? ""; $("fotoFehler").hidden = !t; };
function fotoZustand(z) {
  fotoFehler(); $("sucher").hidden = z === "wahl"; $("selfieVideo").hidden = z !== "kamera"; $("schnitt").hidden = $("zoomZeile").hidden = z !== "schnitt"; $("fotoWahl").hidden = z !== "wahl"; $("fotoTun").hidden = z === "wahl"; $("fotoOk").disabled = false; $("selfieZahl").textContent = "";
  if (z !== "schnitt") zuschnitt.schliesse(); requestAnimationFrame(() => { rahme(); if (z !== "wahl") $("sucher").scrollIntoView({ block: "center" }); });
}
function kameraAus() { selfieStrom?.getTracks().forEach(t => t.stop()); selfieStrom = null; $("selfieVideo").srcObject = null; }
function selfieAus() { selfieLauf++; kameraAus(); fotoZustand("wahl"); }
function schneide(bild) {
  selfieLauf++; kameraAus(); fotoZustand("schnitt"); zuschnitt.oeffne(bild); $("selfieText").textContent = "Schieb dein Gesicht ins Oval und passe die Größe an. Augen auf die Linie."; $("fotoOk").textContent = "Übernehmen";
  fotoTun = async () => { S.gesicht = zuschnitt.fertig(); meinBild = await ladeBild(S.gesicht); merke(); ton.gut(); online?.netz.neueKarte(meineKarte()); ichFigur(); };
}
$("fotoHoch").onclick = () => { ton.wecke(); $("fotoDatei").click(); };
$("fotoDatei").onchange = async e => { const d = e.target.files[0]; e.target.value = ""; if (!d) return; const lauf = ++selfieLauf; try { const bild = await ausDatei(d); if (lauf === selfieLauf && seite === "ich") schneide(bild); } catch (f) { if (lauf === selfieLauf) fotoFehler(f.message); } };
$("selfieAn").onclick = async () => {
  ton.wecke(); const v = $("selfieVideo"), lauf = ++selfieLauf; $("selfieAn").disabled = true;
  try {
    if (!navigator.mediaDevices?.getUserMedia) throw new Error("keine Kamera");
    const strom = await navigator.mediaDevices.getUserMedia({ audio: false, video: { facingMode: "user", width: { ideal: 1280 }, height: { ideal: 960 } } });
    if (lauf !== selfieLauf || seite !== "ich") { strom.getTracks().forEach(t => t.stop()); return; }
    selfieStrom = strom; v.srcObject = strom; fotoZustand("kamera"); await v.play(); $("selfieText").textContent = "Gesicht ins Oval, Augen auf die Linie."; $("fotoOk").textContent = "Auslösen";
    fotoTun = async () => {
      $("fotoOk").disabled = true; for (const n of [3, 2, 1]) { $("selfieZahl").textContent = n; ton.tick(false); await new Promise(r => setTimeout(r, 750)); if (lauf !== selfieLauf) return; }
      schneide(handlich(v, v.videoWidth, v.videoHeight));
    };
  } catch (f) { console.warn(f); selfieAus(); ichFigur(); fotoFehler(f.name === "NotAllowedError" ? "Die Kamera ist blockiert. Erlaube sie in den Einstellungen links neben der Adresse oder lade ein Foto hoch." : "Die Kamera lässt sich nicht öffnen. Du kannst stattdessen ein Foto hochladen."); }
  finally { $("selfieAn").disabled = false; }
};
$("fotoOk").onclick = () => fotoTun?.();
$("fotoAb").onclick = () => { selfieAus(); ichFigur(); };
$("selfieWeg").onclick = () => { S.gesicht = null; S.spiegel = false; meinBild = null; merke(); online?.netz.neueKarte(meineKarte()); ichFigur(); };

// ---------- Einstellungen ----------
const stufe = v => v < 0.85 ? "weniger empfindlich" : v > 1.15 ? "empfindlicher" : "normal";
$("zuEinstellung").onclick = () => { zeige("einstellung"); for (const n of ["schlag", "schritt"]) { $("e-" + n).value = S[n]; $(`e-${n}T`).textContent = stufe(S[n]); } $("e-runden").value = S.runden; $("e-dauer").value = S.dauer; $("e-ton").checked = S.ton; $("neuMessen").hidden = ohneKamera; };
for (const n of ["schlag", "schritt"]) $("e-" + n).oninput = e => { S[n] = +e.target.value; $(`e-${n}T`).textContent = stufe(S[n]); merke(); erkennung[n] = S[n]; };
for (const n of ["runden", "dauer"]) $("e-" + n).onchange = e => { S[n] = +e.target.value; merke(); };
$("e-ton").onchange = e => { S.ton = e.target.checked; ton.setze(S.ton); merke(); };
$("neuMessen").onclick = () => richteEin(() => { kamera.stopp(); zeige("start"); }, "einstellung", true);
$("allesWeg").onclick = async () => { try { localStorage.removeItem(ABLAGE); for (const k of await caches.keys()) if (k.startsWith("schattenboxer")) await caches.delete(k); } catch { /* nichts da */ } S = { ...VORGABE }; meinBild = null; ton.setze(true); neueErkennung(); $("wegText").textContent = "Alles gelöscht."; };

// ---------- Online ----------
function raumAnsicht() {
  requestAnimationFrame(rahme); $("f-bild").hidden = !meinBild; if (meinBild) $("f-bild").src = meinBild.src; $("f-bildText").textContent = meinBild ? "Dein Gesicht für den Gegner" : "Dein Gegner sieht noch kein Foto von dir."; $("f-foto").textContent = meinBild ? "Ändern" : "Foto hinzufügen"; $("f-foto").disabled = !!online?.ichBereit;
  sprechAnsicht(); const da = !!online; $("f-wahl").hidden = da; $("f-raum").hidden = !da; if (!da) return; const host = online.rolle === "host"; $("f-code").textContent = online.code; $("teilen").hidden = !host || !!online.gegner; $("f-hinweis").textContent = online.gegner ? `${online.gegner.name} ist da.` : host ? "Schick deinem Freund diesen Code oder teile die Einladung." : "Du trittst diesem Raum bei:"; $("bereit").hidden = !online.gegner; bereitText();
}
function bereitText() {
  if (!online) return; const { gegner: g, ichBereit: a, erBereit: b } = online; let t = online.offen ? (g ? "" : "Warte auf deinen Gegner.") : "Verbindung wird aufgebaut.";
  if (g) t = a ? `Warte auf ${g.name}.` : b ? `${g.name} ist bereit.` : "Drückt beide auf Bereit, dann geht es los.";
  $("f-foto").disabled = a; $("f-stand").textContent = t; $("r-stand").textContent = seite === "ergebnis" ? (a ? `Warte auf ${g?.name}.` : b ? `${g?.name} will eine Revanche.` : "") : ""; $("bereit").disabled = $("nochmal").disabled = false; if (a) { $("bereit").disabled = true; if (modus === "online") $("nochmal").disabled = true; }
}
const fehler = t => { $("f-fehler").textContent = t ?? ""; $("f-fehler").hidden = !t; };
function oeffneRaum(code, rolle) {
  fehler(); const netz = new Netz({
    offen: () => { if (online) { online.offen = true; bereitText(); } },
    verbunden: karte => gegnerKarte(karte, true),
    leitung: stand => { if (stand !== "direkt") sprache.still(); if (stand === "umweg") sprache.ausschalten(); sprechAnsicht(); },
    ton: spur => { sprache.empfange(spur); sprechAnsicht(); },
    nachricht: beiNachricht, weg: raumWeg, fehler: t => raumWeg(t),
  }, { lokal: frage.get("netz") === "lokal", nurVermittlung: frage.has("umweg") });
  online = { netz, rolle, code, gegner: null, ichBereit: false, erBereit: false, offen: false, haltung: null, erMikro: false }; netz.oeffne(code, rolle, meineKarte()); raumAnsicht();
}
const meineKarte = () => ({ name: S.name.trim() || "Gast", gesicht: S.gesicht });
async function gegnerKarte(karte, neu) {
  const k = pruefeKarte(karte), o = online, foto = await ladeBild(k.gesicht); if (!o || online !== o) return;
  o.gegner = { name: k.name, profil: { ...ICH_PROFIL, mund: "ernst", foto } }; if (neu) { ton.gut(); if (sprache.an) o.netz.sende({ k: "mikro", ein: true }); }
  if (seite === "freund") { zeigeFigur(o.gegner.profil); raumAnsicht(); }
}

// Sprechen: drei gleiche Schalter (Raum, Kampf, Ergebnis), einer gilt für alle
const sprache = new Sprache({ ctx: () => ton.ctx(), beiSpur: spur => online?.netz.setzeSpur(spur), beiAbriss: () => { meldeMikro(); sprechAnsicht("Das Mikrofon wurde getrennt."); } });
const mikros = [...document.querySelectorAll(".mikro input")];
function meldeMikro() { ton.ansagenAus(sprache.an); if (online?.gegner) online.netz.sende({ k: "mikro", ein: sprache.an }); }
function sprechAnsicht(hinweis = "") {
  const o = online, zu = o?.netz.leitung === "umweg"; for (const id of ["f-sprechen", "k-sprechen", "r-sprechen"]) $(id).hidden = !o?.gegner; $("hoerenZeile").hidden = !o?.gegner;
  for (const m of mikros) { m.checked = sprache.an; m.disabled = zu; }
  if (!o?.gegner) return; const n = o.gegner.name;
  const text = hinweis || (zu ? "Sprechen geht gerade nicht, weil eure Netze keine direkte Verbindung zulassen. Boxen könnt ihr trotzdem. Oft hilft ein anderes WLAN."
    : o.netz.leitung !== "direkt" ? "Tonverbindung wird aufgebaut." : sprache.an ? (o.erMikro ? `Ihr könnt miteinander reden. Mit Kopfhörern hallt es nicht.` : `${n} hört dich, hat aber sein Mikrofon noch aus.`) : o.erMikro ? `${n} spricht mit dir. Schalte dein Mikrofon ein, um zu antworten.` : `Schalte das Mikrofon ein, um mit ${n} zu reden.`);
  for (const p of document.querySelectorAll(".sprechtext")) if (p.textContent !== text) p.textContent = text;
}
for (const m of mikros) m.onchange = async () => {
  ton.wecke(); let hinweis = ""; const an = m.checked; if (seite === "kampf") m.blur();
  if (!an) sprache.ausschalten();
  else { for (const x of mikros) x.disabled = true; try { await sprache.einschalten(); } catch (f) { hinweis = f instanceof MikroFehler ? f.message : "Das Mikrofon lässt sich nicht einschalten."; if (seite === "kampf") melde("Mikrofon blockiert"); } if (!online) sprache.schliesse(); }
  meldeMikro(); sprechAnsicht(hinweis);
};
$("hoeren").onchange = e => sprache.setzeHoeren(e.target.checked);
function zeigePegel() { if (!online) return; const p = sprache.lies(); for (const m of mikros) if (sprache.an) m.closest("label").style.setProperty("--pegel", p.ich.toFixed(2)); $("n-er").classList.toggle("spricht", p.er > 0.16); }
function beiNachricht(m) {
  if (!online) return;
  if (m.k === "h") { online.haltung = entpacke(m) ?? online.haltung; return; }
  if (m.k === "karte") { gegnerKarte(m.karte, false); return; }
  if (m.k === "mikro") { online.erMikro = m.ein === true; sprechAnsicht(); return; }
  if (m.k === "bereit") { online.erBereit = true; bereitText(); pruefeStart(); return; }
  if (m.k === "phase" && online.rolle === "gast" && m.phase === "grund" && +m.runde === 1 && online.gegner && (!kampf || kampf.phase === "ende" || kampf.phase === "bereit")) { if (!online.ichBereit) return; starteOnline("gast", klemm(Math.round(+m.runden) || 3, 1, 12), klemm(+m.dauer || 60, 10, 600)); }
  if (modus === "online" && kampf) kampf.empfange(m);
}
function meldeBereit() { mitEingabe(() => { if (!online) return zeige("start"); online.ichBereit = true; online.netz.sende({ k: "bereit" }); if (seite === "kamera") { zeige("freund"); if (online.gegner) zeigeFigur(online.gegner.profil); raumAnsicht(); } bereitText(); pruefeStart(); }); }
function pruefeStart() { if (online?.rolle === "host" && online.ichBereit && online.erBereit && online.gegner) starteOnline("host", S.runden, S.dauer); }
function sprachEnde() { sprache.schliesse(); ton.ansagenAus(false); $("n-er").classList.remove("spricht"); }
function verlasseRaum() { sprachEnde(); online?.netz.schliesse(true); online = null; fehler(); raumAnsicht(); }
function raumWeg(text) { const o = online; online = null; if (!o) return; sprachEnde(); verlasse(); if (modus === "online") kampf = null; if (["kampf", "ergebnis", "freund"].includes(seite)) { zeige("freund"); menueFigur(); } raumAnsicht(); fehler(text); }
$("raumNeu").onclick = () => { ton.wecke(); oeffneRaum(neuerCode(), "host"); };
$("raumForm").onsubmit = e => { e.preventDefault(); ton.wecke(); const c = saubererCode($("raumCode").value); if (!codeGueltig(c)) return fehler("Der Code hat 5 Zeichen, zum Beispiel ABC23. Die Ziffern 0 und 1 und die Buchstaben O, I und L kommen nicht vor."); oeffneRaum(c, "gast"); };
$("bereit").onclick = meldeBereit;
$("teilen").onclick = async () => {
  const url = new URL(location.pathname, location.href); url.searchParams.set("raum", online.code); const text = `Boxkampf gegen mich? Raum ${online.code}`;
  try { if (navigator.share && matchMedia("(pointer:coarse)").matches) await navigator.share({ title: "Schattenboxer", text, url: url.href }); else { await navigator.clipboard.writeText(url.href); $("teilen").textContent = "Link kopiert"; setTimeout(() => { $("teilen").textContent = "Einladung teilen"; }, 1800); } }
  catch (f) { if (f.name !== "AbortError") $("f-hinweis").textContent = "Kopieren ging nicht. Der Link: " + url.href; }
};
addEventListener("pagehide", () => { sprache.schliesse(); online?.netz.schliesse(true); kamera.stopp(); });

// ---------- Los ----------
meinBild = await ladeBild(S.gesicht);
tastenText(); if (!buehne) $("tasten").hidden = true; zeige("start"); requestAnimationFrame(bild);
const eingeladen = saubererCode(frage.get("raum")); if (buehne && codeGueltig(eingeladen)) { zeige("freund"); $("raumCode").value = eingeladen; zeigeFigur({ ...ICH_PROFIL, foto: meinBild }); raumAnsicht(); }
if (frage.has("test")) Object.assign(window, { SB: { get kampf() { return kampf; }, get erkennung() { return erkennung; }, get seite() { return seite; }, get online() { return online; }, get gegner() { return gegner; }, kamera, buehne, S, sprache } });
document.documentElement.dataset.da = "1";
