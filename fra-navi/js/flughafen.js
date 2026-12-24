/* =====================================================================
   FRA Navi – Modell des Flughafens
   ---------------------------------------------------------------------
   Koordinaten in Metern: x nach Osten, y nach Norden,
   Nullpunkt 50,0400° N / 8,5700° O. Alle Lagen sind eigene, gerundete
   Näherungen für Wegzeiten und Karte, keine Vermessung.
   Stand der Fakten: Dezember 2026 (Quellen siehe info/).
   ===================================================================== */

/* ---- Gates: Bereiche mit Ebene, Grenzstatus und Lage --------------------
   s: true  = Schengen, false = Nicht-Schengen
   von/bis  = Lage des ersten und letzten Gates, dazwischen wird gemittelt
   bus      = Bus-Gate auf der unteren Ebene
   seite    = Beschriftung nur links (1) oder rechts (-1) der Reihe        */
const REIHEN = [
  // Terminal 1, Flugsteig A (Schengen)
  { l: "A", a: 1,  b: 5,  e: 2, s: true,  von: [35, 1053],   bis: [-20, 1035], seite: 1 },
  { l: "A", a: 6,  b: 10, e: 1, s: true,  von: [-70, 1000],  bis: [-175, 962], bus: true },
  { l: "A", a: 11, b: 27, e: 2, s: true,  von: [-69, 981],   bis: [-264, 553] },
  { l: "A", a: 28, b: 42, e: 2, s: true,  von: [-345, 503],  bis: [-600, 410] },
  { l: "A", a: 50, b: 69, e: 2, s: true,  von: [-352, 930],  bis: [-800, 764] },
  // Terminal 1, Flugsteig Z (Nicht-Schengen, eine Ebene über A)
  { l: "Z", a: 11, b: 25, e: 3, s: false, von: [-69, 981],   bis: [-239, 607] },
  { l: "Z", a: 50, b: 69, e: 3, s: false, von: [-352, 930],  bis: [-800, 764] },
  // Terminal 1, Flugsteig B
  { l: "B", a: 1,  b: 1,  e: 2, s: true,  von: [243, 1009],  bis: [243, 1008], seite: 1 },
  { l: "B", a: 2,  b: 4,  e: 3, s: true,  von: [214, 1062],  bis: [232, 1022], seite: 1 },
  { l: "B", a: 5,  b: 9,  e: 3, s: true,  von: [263, 957],   bis: [327, 926], seite: 1 },
  { l: "B", a: 10, b: 13, e: 2, s: true,  von: [182, 990],   bis: [178, 944], seite: -1 },
  { l: "B", a: 14, b: 16, e: 1, s: false, von: [260, 1060],  bis: [273, 1029], bus: true },
  { l: "B", a: 17, b: 19, e: 2, s: true,  von: [176, 940],   bis: [180, 919], seite: -1 },
  { l: "B", a: 20, b: 21, e: 2, s: false, von: [176, 880],   bis: [165, 858], seite: -1 },
  { l: "B", a: 22, b: 28, e: 2, s: false, von: [147, 822],   bis: [103, 716] },
  { l: "B", a: 30, b: 33, e: 2, s: false, von: [284, 882],   bis: [222, 882], seite: 1 },
  { l: "B", a: 41, b: 45, e: 2, s: false, von: [340, 896],   bis: [462, 854], seite: 1 },
  { l: "B", a: 46, b: 48, e: 2, s: false, von: [455, 846],   bis: [395, 864], seite: 1 },
  { l: "B", a: 50, b: 59, e: 1, s: false, von: [232, 980],   bis: [272, 935], bus: true },
  { l: "B", a: 60, b: 63, e: 1, s: false, von: [262, 1054],  bis: [278, 1015], bus: true },
  // Terminal 1, Flugsteig C (Nicht-Schengen)
  { l: "C", a: 1,  b: 9,  e: 2, s: false, von: [288, 1180],  bis: [420, 1156], seite: -1 },
  { l: "C", a: 10, b: 16, e: 2, s: false, von: [690, 1045],  bis: [884, 1100], seite: -1 },
  { l: "C", a: 17, b: 20, e: 2, s: false, von: [810, 1106],  bis: [878, 1132], seite: 1 },
  // Terminal 3, Flugsteig H (Schengen)
  { l: "H", a: 1,  b: 14, e: 2, s: true,  von: [738, -925],  bis: [636, -640] },
  { l: "H", a: 50, b: 59, e: 1, s: true,  von: [710, -865],  bis: [690, -795], bus: true },
  // Terminal 3, Flugsteig J (Nicht-Schengen)
  { l: "J", a: 1,  b: 14, e: 3, s: false, von: [540, -1104], bis: [106, -903] },
  { l: "J", a: 50, b: 59, e: 1, s: false, von: [563, -1115], bis: [446, -1060], bus: true },
];

/* Gates, die es laut Flughafenplan gibt (für eine sanfte Rückfrage bei Tippfehlern) */
const VORHANDEN = {
  A: "1-11 13-26 28 30 32 34 36 38 40 50 52 54 56 58 60 62 64 66 68 69",
  Z: "11 13 15-25 50 52 54 56 58 60 62 64 66 68 69",
  B: "1-16 19 20 22-28 30-33 41-48 54-62",
  C: "1 2 4 6 13-20",
  H: "1-6 8 9 12 13 51 52 54-56",
  J: "1-14 50 51 53-58",
};

/* ---- Bereiche ----------------------------------------------------------- */
export const BEREICHE = {
  A:  { t: 1, buchstabe: "A", s: true,  ebene: 2, mitte: [-68, 985] },
  Z:  { t: 1, buchstabe: "Z", s: false, ebene: 3, mitte: [-76, 966] },
  BS: { t: 1, buchstabe: "B", s: true,  ebene: 2, mitte: [185, 960] },
  BN: { t: 1, buchstabe: "B", s: false, ebene: 2, mitte: [196, 900] },
  C:  { t: 1, buchstabe: "C", s: false, ebene: 2, mitte: [645, 1130] },
  G:  { t: 3, buchstabe: "G", s: null,  ebene: 2, mitte: [1030, -930] },
  H:  { t: 3, buchstabe: "H", s: true,  ebene: 2, mitte: [755, -1060] },
  J:  { t: 3, buchstabe: "J", s: false, ebene: 3, mitte: [700, -1178] },
  // Terminal 3, wenn der Flugsteig noch nicht feststeht
  T3: { t: 3, buchstabe: "T3", s: null, ebene: 3, mitte: [757, -1112] },
};

/* ---- Feste Punkte -------------------------------------------------------- */
export const PUNKTE = {
  tunnelA: [-114, 872], tunnelB: [178, 900],
  passAZ: [-84, 948], secAZ: [-74, 972], secZ: [-44, 1040], secA: [-46, 1036],
  passB: [207, 926], secBN: [186, 872], secB: [212, 1058],
  passC: [400, 1200], secC: [330, 1172], secCN: [705, 1085],
  halleA: [-32, 1126], halleB: [127, 1190], halleC: [290, 1255],
  skyZ: [-109, 890], skyB: [207, 1101], skyC: [626, 1207], skyT2: [1206, 1348],
  skyT1: [187, 1287], skyT3: [899, -1293],
  regio: [107, 1243], fern: [-18, 1439],
  gepaeckA: [-20, 1095], gepaeckB: [130, 1172], gepaeckC: [320, 1266],
  taxi1: [80, 1212], bus1: [45, 1232], ausgang1: [100, 1205],
  halle3: [847, -1231], sec3: [774, -1158], secT3: [714, -1214],
  passHJ: [750, -1136], passJH: [759, -1051], passJ2: [742, -1189],
  gepaeck3: [800, -1200], taxi3: [870, -1262], bus3: [820, -1317], ausgang3: [860, -1240],
};

/* ---- Karte: eigene, vereinfachte Zeichnung -------------------------------
   Gebäude als Linienzüge mit Breite (Meter)                                */
export const GEBAEUDE = [
  // Terminal 1: Hallen A, B, C und die Flugsteige
  { id: "t1", b: 80, p: [[-116, 1092], [378, 1289]] },
  { id: "a",  b: 42, p: [[-24, 1080], [-60, 1000], [-264, 553], [-340, 508], [-592, 414]] },
  { id: "ap", b: 42, p: [[-48, 1040], [-820, 756]] },
  { id: "b",  b: 54, p: [[176, 1180], [207, 1085], [196, 905]] },
  { id: "bw", b: 38, p: [[200, 925], [150, 822], [102, 708]] },
  { id: "bo", b: 38, p: [[190, 899], [335, 897], [472, 846]] },
  { id: "bs", b: 30, p: [[212, 1040], [262, 958], [338, 921]] },
  { id: "c",  b: 34, p: [[270, 1205], [428, 1158]] },
  { id: "cv", b: 26, p: [[405, 1168], [640, 1142], [700, 1070]] },
  { id: "cs", b: 50, p: [[686, 1038], [896, 1121]] },
  // Terminal 3: Halle, Marktplatz und die Flugsteige
  { id: "t3", b: 104, p: [[752, -1302], [908, -1132]] },
  { id: "m3", b: 96,  p: [[800, -1180], [757, -1064]] },
  { id: "h",  b: 42,  p: [[757, -1080], [742, -929], [632, -618]] },
  { id: "j",  b: 44,  p: [[770, -1168], [700, -1178], [540, -1104], [84, -893]] },
  { id: "t3g", b: 74, p: [[898, -1160], [1004, -1076]] },
  { id: "g",  b: 40,  p: [[990, -1100], [1030, -930], [1218, -424]] },
];
export const T2 = { b: 66, p: [[985, 1225], [1570, 1458]] };
export const BAHN_ALT = [[-109, 890], [-20, 985], [207, 1101], [420, 1175], [626, 1207], [900, 1262], [1206, 1348]];
export const BAHN_NEU = [[187, 1287], [520, 1330], [900, 1330], [1206, 1370], [1650, 1510], [1960, 1430], [2060, 1080],
                         [1980, 200], [1720, -620], [1380, -1090], [1130, -1270], [899, -1293]];
export const PISTEN = [[[-900, -224], [1215, 567]], [[-900, -769], [1180, 11]]];

/* ---- Drehung der Karte: Hallen von Terminal 1 liegen waagerecht ---------- */
const WINKEL = 21.8 * Math.PI / 180, COS = Math.cos(WINKEL), SIN = Math.sin(WINKEL);
export const karte = ([x, y]) => [x * COS + y * SIN, x * SIN - y * COS];
export const vonGps = (breite, laenge) => [(laenge - 8.57) * 71497, (breite - 50.04) * 111260];

/* ---- Hilfen --------------------------------------------------------------- */
const mische = (p, q, t) => [Math.round(p[0] + (q[0] - p[0]) * t), Math.round(p[1] + (q[1] - p[1]) * t)];
export const abstand = (p, q) => Math.hypot(p[0] - q[0], p[1] - q[1]);
export const laenge = pfad => pfad.slice(1).reduce((s, p, i) => s + abstand(pfad[i], p), 0);

function inListe(liste, n) {
  return liste.split(" ").some(teil => {
    const [a, b] = teil.split("-").map(Number);
    return b ? n >= a && n <= b : n === a;
  });
}

/** „z 25“ → { art, buchstabe, nr, bereich, … } oder { fehler } */
export function leseGate(text) {
  const roh = String(text ?? "").toUpperCase().replace(/^GATE/, "").replace(/[\s.\-–/]/g, "");
  if (!roh) return { fehler: "leer" };
  const m = roh.match(/^([A-Z])(\d{0,3})[A-Z]?$/);
  if (!m) return { fehler: "kein_gate", text: roh };
  const l = m[1], nr = m[2] ? Number(m[2]) : null;
  if (l === "D" || l === "E") return { fehler: "t2_zu", text: roh };
  if (!"ABCZGHJ".includes(l)) return { fehler: "kein_gate", text: roh };
  if (l === "G") return { art: "gate", buchstabe: "G", nr, bereich: "G", t: 3, ebene: null, bus: false, pos: nr ? mische([1030, -930], [1215, -430], Math.min(nr, 16) / 16) : BEREICHE.G.mitte, bekannt: true, name: l + (nr ?? "") };
  if (nr == null) {
    if (l === "B") return { fehler: "b_nummer", text: "B" };
    const b = BEREICHE[l];
    return { art: "gate", buchstabe: l, nr: null, bereich: l, t: b.t, ebene: b.ebene, bus: false, pos: b.mitte, bekannt: true, name: l };
  }
  const reihe = REIHEN.find(r => r.l === l && nr >= r.a && nr <= r.b);
  if (!reihe) return { fehler: "nummer", text: l + nr, buchstabe: l };
  const t = reihe.b === reihe.a ? 0 : (nr - reihe.a) / (reihe.b - reihe.a);
  const bereich = l === "B" ? (reihe.s ? "BS" : "BN") : l;
  return { art: "gate", buchstabe: l, nr, bereich, t: BEREICHE[bereich].t, ebene: reihe.e, bus: !!reihe.bus,
           pos: mische(reihe.von, reihe.bis, t), bekannt: inListe(VORHANDEN[l], nr), name: l + nr };
}

/** Flugsteig B ohne Nummer: Bereich wird gefragt */
export function nurBereich(bereich) {
  const b = BEREICHE[bereich];
  return { art: "gate", buchstabe: b.buchstabe, nr: null, bereich, t: b.t, ebene: b.ebene, bus: false, pos: b.mitte, bekannt: true, name: b.buchstabe };
}

/** „lh 0330“ → „LH 330“ oder null */
export function leseFlug(text) {
  const s = String(text ?? "").toUpperCase().replace(/[^A-Z0-9]/g, "");
  const m = s.match(/^([A-Z]{2}|[A-Z]\d|\d[A-Z])(\d{1,4})([A-Z]?)$/);
  if (!m || Number(m[2]) === 0) return null;
  return { airline: m[1], nummer: Number(m[2]) + m[3], text: m[1] + " " + Number(m[2]) + m[3], code: m[1] + Number(m[2]) + m[3] };
}

/* ---- Orte außerhalb des Sicherheitsbereichs ------------------------------- */
export const ORTE = {
  t1:      { t: 1, pos: PUNKTE.halleB, ebene: 2 },
  t3:      { t: 3, pos: PUNKTE.halle3, ebene: 3 },
  regio:   { t: 1, pos: PUNKTE.regio, ebene: "U1" },
  fern:    { t: 1, pos: PUNKTE.fern, ebene: null },
  gepaeck: { ziel: true },
  ausgang: { ziel: true },
  taxi:    { ziel: true },
  bus:     { ziel: true },
};
export const ort = id => ({ art: "ort", id, ...ORTE[id] });

/* ---- Airlines → Terminal und Check-in-Halle (Stand Dezember 2026) ---------- */
const AIRLINES = {
  "1A": "LH 4Y",
  "1B": "A3 EN AI NH OS SN DX MS ET AZ LO VL CL LX TP UA BT",
  "1C": "AC CA DE OU LY EW LA SQ XQ TG TK",
  "3G": "EI SM 4O XC H4 PC HH RO UD",
  "3J": "AH KC UX AF JU AA OZ BA FB CX C6 CI MU CZ DL EK EY AY GF IB FI JL KL KE KU ME OM BJ WY QR AT RJ SK S4 SV UL TW X3 TU T5 HY VN U2",
};
/** „LH“ → { t: 1, halle: "A" } oder null */
export function airlineOrt(code) {
  for (const [wo, liste] of Object.entries(AIRLINES)) {
    if (liste.split(" ").includes(code)) return { t: Number(wo[0]), halle: wo[1] };
  }
  return null;
}

/** Nächster Flugsteig zu einer GPS-Position (Ebenen kann GPS nicht unterscheiden) */
export function naechsterFlugsteig(p) {
  let best = null;
  for (const r of REIHEN) {
    for (let i = 0; i <= 8; i++) {
      const d = abstand(p, mische(r.von, r.bis, i / 8));
      if (!best || d < best.d) best = { d, l: r.l, nr: Math.round(r.a + (r.b - r.a) * i / 8) };
    }
  }
  return best && best.d < 160 ? best : null;
}
/** Beschriftung der Gates auf der Karte: außen neben dem Flugsteig, damit der Weg frei bleibt */
export function gateMarken() {
  return REIHEN.flatMap(r => {
    const dx = r.bis[0] - r.von[0], dy = r.bis[1] - r.von[1], len = Math.hypot(dx, dy) || 1;
    const quer = [-dy / len, dx / len];
    const nummern = [];
    for (let n = r.a; n <= r.b; n++) if (inListe(VORHANDEN[r.l], n)) nummern.push(n);
    return nummern.map(n => {
      const p = mische(r.von, r.bis, r.a === r.b ? 0 : (n - r.a) / (r.b - r.a));
      const ab = (r.seite || (n % 2 ? 1 : -1)) * 31;
      return { name: r.l + n, gruppe: r.l + (r.bus ? "1" : ""), pos: [p[0] + quer[0] * ab, p[1] + quer[1] * ab] };
    });
  });
}
export const alleGates = () => Object.entries(VORHANDEN).flatMap(([l, liste]) =>
  liste.split(" ").flatMap(t => { const [a, b] = t.split("-").map(Number); return Array.from({ length: (b || a) - a + 1 }, (_, i) => l + (a + i)); }));
