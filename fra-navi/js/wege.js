/* =====================================================================
   FRA Navi – Wegplanung
   ---------------------------------------------------------------------
   plane(von, nach) liefert Schritte. Jeder Schritt endet an einem Punkt,
   den man vor Ort sicher erkennt (Kontrolle, Station, Gate).

   Regeln am Flughafen Frankfurt, auf denen das beruht:
   - A und B1–B19 (Schengen) sind durch einen Tunnel verbunden,
     Eingänge bei Gate A15 und Gate B19.
   - Z liegt über A, dazwischen ist eine Passkontrolle.
   - Wer aus einem Nicht-Schengen-Land kommt, bleibt im Transitbereich:
     SkyLine-Stationen in Z, B und C (Ebene 4), nach Terminal 3 mit
     Umstieg an der Station Terminal 2. Kontrollen am Zielterminal.
   - Wer aus dem Schengen-Raum kommt, wechselt das Terminal mit der
     öffentlichen SkyLine: Station vor Terminal 1 (Ebene 3) ↔ Terminal 3.
     Danach folgt wieder eine Sicherheitskontrolle.
   ===================================================================== */
import { BEREICHE, PUNKTE as P, BAHN_ALT, BAHN_NEU, laenge, abstand, nurBereich, ort } from "./flughafen.js";

/* Schätzwerte in Minuten */
export const ZEITEN = {
  tempo: 70, tempoLangsam: 45,       // Meter pro Minute
  ebene: 1, ebeneLangsam: 2,         // je Ebenenwechsel
  passAus: 8, passEin: 12, sicher: 10,
  warten: 2, umstieg: 2,
  fahrt: { "Z-B": 2, "B-C": 2, "Z-C": 3, "Z-T2": 5, "B-T2": 4, "C-T2": 2, "T2-T3": 6, "T1-T3": 8 },
  gateSchluss: 20,                   // Gate schließt so viele Minuten vor Abflug
};

const HALTE_ALT = { Z: 0, B: 2, C: 4, T2: 6 };
const HALLE = { A: "A", Z: "A", BS: "B", BN: "B", C: "C" };
const STATION_BEREICH = { Z: "Z", B: "BN", C: "C", T3: "J" };
/** In welchem Bereich steht man hinter einer Kontrolle? Passkontrollen: [Einreise, Ausreise] */
const HINTER = new Map([
  [P.passAZ, ["A", "Z"]], [P.passB, ["BS", "BN"]], [P.passJH, ["H", "J"]], [P.passHJ, ["H", "J"]], [P.passC, ["C", "C"]], [P.secZ, ["Z", "Z"]],
  [P.secAZ, ["Z"]], [P.secBN, ["BN"]], [P.secCN, ["C"]], [P.secT3, ["J"]],
  [P.secA, ["A"]], [P.secB, ["BS"]], [P.secC, ["C"]], [P.sec3, ["H"]],
]);
const stufe = e => (e === "U1" ? 0 : Number(e));

/** Fußweg vom Gate bis zur Hauptachse des Flugsteigs. Von dort geht es geradeaus weiter. */
function bisAchse(g) {
  const n = g.nr;
  if (n == null) return [g.pos];
  const ueber = {
    A: n >= 50 ? [[-352, 930], [-96, 1022]] : n >= 28 ? [[-338, 510], [-264, 553]] : [],
    Z: n >= 50 ? [[-352, 930], [-96, 1022]] : [],
    BS: n >= 5 && n <= 9 ? [[255, 962]] : [],
    BN: n >= 41 && n <= 48 ? [[335, 897], [214, 896]] : n >= 20 && n <= 28 ? [[192, 890]] : n >= 30 && n <= 33 ? [[212, 882]] : [[222, 965]],
    C: n >= 10 ? [[700, 1080], [645, 1138]] : [[420, 1165]],
    G: [[1030, -930], [1000, -1080]],
    T3: [],
    H: [[742, -929]],
    J: [[540, -1104]],
  }[g.bereich];
  return glatt([g.pos, ...ueber]);
}
/** doppelte Punkte und Umwege kürzer als 12 m entfernen */
function glatt(p) {
  return p.filter((q, i) => i === 0 || abstand(q, p[i - 1]) > 12);
}

export function plane(von, nach, { langsam = false, herkunftSauber = null } = {}) {
  const S = [];
  const tempo = langsam ? ZEITEN.tempoLangsam : ZEITEN.tempo;
  let weg = von.art === "gate" ? bisAchse(von) : [von.pos];
  let ebene = von.art === "gate" ? von.ebene ?? 2 : von.ebene;
  let t = von.t;

  /** Schritt anhängen: Fußweg bis „bis“ plus feste Minuten */
  function schritt(art, { bis = [], fest = 0, nachEbene = ebene, werte = {}, schild, farbe, bahn = null, vielleicht = false, dort = null }) {
    const pfad = bahn || glatt([...weg, ...bis]);
    const meter = bahn ? 0 : Math.round(laenge(pfad));
    const stufen = bahn || ebene == null || nachEbene == null ? 0 : Math.abs(stufe(nachEbene) - stufe(ebene));
    const min = meter / tempo + stufen * (langsam ? ZEITEN.ebeneLangsam : ZEITEN.ebene) + fest;
    S.push({
      art, pfad, meter, minuten: Math.max(1, Math.round(min)),
      ebeneVon: ebene, ebeneNach: nachEbene, werte: { ...werte, l: nachEbene },
      schild, farbe, vielleicht, t,
      // Ort, von dem aus neu geplant wird, wenn sich das Ziel danach ändert
      dort: dort && { ...dort, pos: pfad[pfad.length - 1], ebene: nachEbene },
    });
    weg = [pfad[pfad.length - 1]];
    ebene = nachEbene;
  }

  /* ---- Bausteine ---- */
  const tunnel = nachB => nachB
    ? schritt("tunnel", { bis: [P.tunnelA, P.tunnelB], fest: 1, nachEbene: 2, werte: { p: "B", g: "A15" }, schild: { text: "B" }, farbe: "weg", dort: nurBereich("BS") })
    : schritt("tunnel", { bis: [P.tunnelB, P.tunnelA], fest: 1, nachEbene: 2, werte: { p: nach.buchstabe, g: "B19" }, schild: { text: nach.buchstabe }, farbe: "weg", dort: nurBereich("A") });

  const passAus = (wo, e, p) => schritt("passAus", { bis: [wo], fest: ZEITEN.passAus, nachEbene: e, werte: { p }, schild: { icon: "pass", text: p }, farbe: "kontrolle", dort: nurBereich(HINTER.get(wo)[1]) });
  const passEin = (wo, e, p) => schritt("passEin", { bis: [wo], fest: ZEITEN.passEin, nachEbene: e, werte: { p }, schild: { icon: "pass", text: p }, farbe: "kontrolle", dort: nurBereich(HINTER.get(wo)[0]) });
  const passRaus = (wo, e) => schritt("passRaus", { bis: [wo], fest: ZEITEN.passEin, nachEbene: e, schild: { icon: "pass" }, farbe: "kontrolle", dort: ort(t === 1 ? "t1" : "t3") });

  /** Transfer-Sicherheitskontrolle: entfällt bei bekannter „sauberer“ Herkunft und wenn man
      sie schon hinter sich hat (nach einer Umplanung), solange man nicht wieder Bahn fährt */
  const sicherUmst = (wo, e, p) => {
    if (herkunftSauber === true || (von.sauber && !S.some(s => s.art.startsWith("fahrt")))) return;
    schritt("sicherUmst", { bis: [wo], fest: ZEITEN.sicher, nachEbene: e, werte: { p }, schild: { icon: "sicher", text: p }, farbe: "kontrolle", vielleicht: herkunftSauber === null, dort: { ...nurBereich(HINTER.get(wo)[0]), sauber: true } });
  };
  const sicher = (wo, e, p) => schritt("sicher", { bis: [wo], fest: ZEITEN.sicher, nachEbene: e, werte: { p }, schild: { icon: "sicher", text: p }, farbe: "kontrolle", dort: nurBereich(HINTER.get(wo)[0]) });

  /** Transit-SkyLine zwischen Z, B, C innerhalb von Terminal 1 */
  function transit(a, b) {
    schritt("zurBahnTransit", { bis: [P["sky" + a]], nachEbene: 4, werte: { ziel: b }, schild: { icon: "bahn", text: b }, farbe: "bahn", dort: nurBereich(STATION_BEREICH[a]) });
    schritt("fahrt", { bahn: altStrecke(a, b), fest: ZEITEN.warten + fahrzeit(a, b), werte: { ziel: b }, schild: { icon: "bahn", text: b }, farbe: "bahn", dort: nurBereich(STATION_BEREICH[b]) });
  }
  /** Transit-SkyLine zwischen den Terminals, Umstieg an Terminal 2 */
  function transitTerminal(a, b) {
    const ziel = b === "T3" ? "Terminal 3" : b;
    const ab = a === "T3" ? P.skyT3 : P["sky" + a];
    schritt("zurBahnTransit", { bis: [ab], nachEbene: a === "T3" ? 3 : 4, werte: { ziel }, schild: { icon: "bahn", text: ziel }, farbe: "bahn", dort: nurBereich(STATION_BEREICH[a]) });
    const eins = a === "T3" ? neuStrecke("T3", "T2") : altStrecke(a, "T2");
    const zwei = b === "T3" ? neuStrecke("T2", "T3") : altStrecke("T2", b);
    schritt("fahrtT2", { bahn: eins, fest: ZEITEN.warten + fahrzeit(a, "T2"), werte: { ziel }, schild: { icon: "bahn", text: "Terminal 2" }, farbe: "bahn", dort: nurBereich(STATION_BEREICH[a]) });
    t = b === "T3" ? 3 : 1;
    schritt("umstieg", { bahn: zwei, fest: ZEITEN.umstieg + ZEITEN.warten + fahrzeit("T2", b), nachEbene: b === "T3" ? 3 : 4, werte: { ziel }, schild: { icon: "bahn", text: ziel }, farbe: "bahn", dort: nurBereich(STATION_BEREICH[b]) });
  }
  /** Öffentliche SkyLine Terminal 1 ↔ Terminal 3 */
  function oeffentlich() {
    const nachT = t === 1 ? 3 : 1;
    const drinnen = von.art === "gate" && S.every(s => s.art !== "passRaus" && s.art !== "gepaeck");
    schritt(t === 1 ? "zurBahnT1" : "zurBahnT3", {
      bis: t === 1 ? [P["halle" + (HALLE[bereichJetzt()] || "B")], P.halleB, P.skyT1] : [P.halle3, P.skyT3],
      nachEbene: 3, werte: { t: nachT, drinnen }, schild: { icon: "bahn", text: "Terminal " + nachT }, farbe: "bahn", dort: ort(t === 1 ? "t1" : "t3"),
    });
    const strecke = t === 1 ? neuStrecke("T1", "T3") : neuStrecke("T3", "T1");
    t = nachT;
    schritt("fahrtDirekt", { bahn: strecke, fest: ZEITEN.warten + ZEITEN.fahrt["T1-T3"], werte: { t: nachT }, schild: { icon: "bahn", text: "Terminal " + nachT }, farbe: "bahn", dort: ort(nachT === 1 ? "t1" : "t3") });
  }
  const bereichJetzt = () => (von.art === "gate" ? von.bereich : null);

  /** letzter Schritt zum Gate */
  function zumGate() {
    const hin = bisAchse(nach).reverse();
    if (nach.nr == null) {
      schritt("gates", { bis: hin, nachEbene: nach.ebene ?? ebene, werte: { p: nach.buchstabe }, schild: { text: nach.buchstabe }, farbe: "ziel" });
    } else {
      schritt("gate", { bis: hin, nachEbene: nach.ebene ?? ebene, werte: { g: nach.name, p: nach.buchstabe, bus: nach.bus }, schild: { text: nach.name }, farbe: "ziel" });
    }
  }
  /** Kontrollen vom öffentlichen Bereich zum Flugsteig */
  function hinein() {
    const p = nach.buchstabe;
    switch (nach.bereich) {
      case "A":  sicher(P.secA, 2, p); break;
      case "Z":  passAus(P.secZ, 3, p); sicher(P.secZ, 3, p); break;
      case "BS": sicher(P.secB, 2, p); break;
      case "BN": sicher(P.secB, 2, p); passAus(P.passB, 2, p); break;
      case "C":  passAus(P.passC, 2, p); sicher(P.secC, 2, p); break;
      case "H":  sicher(P.sec3, 3, p); break;
      case "J":  sicher(P.sec3, 3, p); passAus(P.passHJ, 3, p); break;
      case "G":
      case "T3": sicher(P.sec3, 3, p); break;
    }
  }

  /* ---- Fall 1: Umsteigen von Gate zu Gate ---- */
  if (von.art === "gate" && nach.art === "gate") {
    const a = von.bereich, b = nach.bereich, p = nach.buchstabe;
    const sA = BEREICHE[a].s, sB = BEREICHE[b].s;
    if (von.t === nach.t) {
      if (von.t === 1) {
        if (a === "A") {
          if (b === "Z") passAus(P.passAZ, 3, p);
          if (b === "BS") tunnel(true);
          if (b === "BN") { tunnel(true); passAus(P.passB, 2, p); }
          if (b === "C") { passAus(P.passAZ, 3, "Z"); transit("Z", "C"); }
        } else if (a === "BS") {
          if (b === "A") tunnel(false);
          if (b === "Z") { tunnel(false); passAus(P.passAZ, 3, p); }
          if (b === "BN") passAus(P.passB, 2, p);
          if (b === "C") { passAus(P.passB, 2, p); transit("B", "C"); }
        } else {
          // aus dem Nicht-Schengen-Bereich
          const stA = { Z: "Z", BN: "B", C: "C" }[a];
          const stB = { Z: "Z", A: "Z", BN: "B", BS: "B", C: "C" }[b];
          // nur nötig, wenn man in einen anderen Flugsteig ohne gemeinsamen Schengen-Weg muss
          const perBahn = !sB ? stA !== stB : a === "C";
          if (perBahn) transit(stA, stB);
          const st = perBahn ? stB : stA;
          if (st === "Z") sicherUmst(P.secAZ, 4, p);
          if (st === "B") sicherUmst(P.secBN, 3, p);
          if (st === "C") sicherUmst(P.secCN, 2, p);
          if (sB) {
            if (st === "Z") { passEin(P.passAZ, 2, p); if (b === "BS") tunnel(true); }
            if (st === "B") { passEin(P.passB, 2, p); if (b === "A") tunnel(false); }
          }
        }
      } else {
        if (a === "J" && b !== "J") { sicherUmst(P.secT3, 3, p); if (b === "H") passEin(P.passJH, 3, p); }
        else if (a === "J") sicherUmst(P.secT3, 3, p);
        else if (b === "J") passAus(P.passHJ, 3, p);
      }
    } else if (sA === false) {
      // Nicht-Schengen-Ankunft: im Transitbereich bleiben, Kontrollen am Zielterminal
      if (von.t === 1) {
        transitTerminal({ Z: "Z", BN: "B", C: "C" }[a], "T3");
        sicher(P.secT3, 3, p);
        if (b === "H") passEin(P.passJH, 3, p);
      } else {
        const st = { Z: "Z", A: "Z", BN: "B", BS: "B", C: "C" }[b];
        transitTerminal("T3", st);
        if (st === "Z") sicher(P.secAZ, 4, p);
        if (st === "B") sicher(P.secBN, 3, p);
        if (st === "C") sicher(P.secCN, 2, p);
        if (b === "A") passEin(P.passAZ, 2, p);
        if (b === "BS") passEin(P.passB, 2, p);
      }
    } else {
      // Schengen-Ankunft: über den öffentlichen Bereich, danach neu durch die Kontrollen
      oeffentlich();
      hinein();
    }
    zumGate();
  }

  /* ---- Fall 2: Ankunft, hinaus zu Gepäck, Ausgang, Bahn, Taxi ---- */
  else if (von.art === "gate") {
    const a = von.bereich, h = HALLE[a];
    if (BEREICHE[a].s === false) passRaus(t === 1 ? { Z: [-91, 1037], BN: [202, 933], C: P.passC }[a] : P.passJ2, t === 1 ? (a === "C" ? 2 : 1) : 2);
    schritt("gepaeck", { bis: [t === 1 ? P["gepaeck" + h] : P.gepaeck3], nachEbene: 1, fest: nach.id === "gepaeck" ? 0 : 5, schild: { icon: "koffer" }, farbe: nach.id === "gepaeck" ? "ziel" : "weg", dort: ort(t === 1 ? "t1" : "t3") });
    if (nach.id !== "gepaeck") zumOrt();
  }

  /* ---- Fall 3: Abflug, vom Bahnhof oder Eingang zum Gate ---- */
  else if (nach.art === "gate") {
    if (von.t !== nach.t) oeffentlich();
    else if (von.t === 1) {
      const h = HALLE[nach.bereich];
      schritt("halle", { bis: von.id === "fern" ? [P.halleB, P["halle" + h]] : [P["halle" + h]], nachEbene: 2, werte: { h }, schild: { text: h }, farbe: "weg", dort: ort("t1") });
    }
    hinein();
    zumGate();
  }

  /* ---- Fall 4: außerhalb der Kontrollen von Ort zu Ort ---- */
  else zumOrt();

  function zumOrt() {
    const bahnhof = nach.id === "regio" || nach.id === "fern" || nach.id === "t1";
    if ((bahnhof && t === 3) || (nach.id === "t3" && t === 1)) oeffentlich();
    if (nach.id === "t1" || nach.id === "t3") {
      if (!S.length) schritt("terminal", { bis: [t === 1 ? P.halleB : P.halle3], nachEbene: t === 1 ? 2 : 3, werte: { t }, schild: { text: "T" + t }, farbe: "ziel" });
      else S[S.length - 1].farbe = "ziel";
      return;
    }
    const zielPunkt = { ausgang: "ausgang", taxi: "taxi", bus: "bus" }[nach.id];
    if (zielPunkt) return schritt(nach.id, { bis: [P[zielPunkt + (t === 1 ? 1 : 3)]], nachEbene: 1, schild: { icon: { ausgang: "ausgang", taxi: "taxi", bus: "bus" }[nach.id] }, farbe: "ziel" });
    if (nach.id === "regio") return schritt("regio", { bis: [P.regio], nachEbene: "U1", schild: { icon: "zug" }, farbe: "ziel" });
    if (nach.id === "fern") return schritt("fern", { bis: [[150, 1330], P.fern], nachEbene: null, schild: { icon: "zug" }, farbe: "ziel" });
    if (nach.id === "gepaeck") return schritt("gepaeck", { bis: [t === 1 ? P.gepaeckB : P.gepaeck3], nachEbene: 1, schild: { icon: "koffer" }, farbe: "ziel" });
  }

  return {
    von, nach, schritte: S,
    minuten: S.reduce((s, x) => s + x.minuten, 0),
    meter: S.reduce((s, x) => s + x.meter, 0),
  };
}

function altStrecke(a, b) {
  const i = HALTE_ALT[a], j = HALTE_ALT[b];
  return i < j ? BAHN_ALT.slice(i, j + 1) : BAHN_ALT.slice(j, i + 1).reverse();
}
function neuStrecke(a, b) {
  const idx = { T1: 0, T2: 3, T3: BAHN_NEU.length - 1 };
  const i = idx[a], j = idx[b];
  return i < j ? BAHN_NEU.slice(i, j + 1) : BAHN_NEU.slice(j, i + 1).reverse();
}
function fahrzeit(a, b) {
  return ZEITEN.fahrt[`${a}-${b}`] ?? ZEITEN.fahrt[`${b}-${a}`];
}
