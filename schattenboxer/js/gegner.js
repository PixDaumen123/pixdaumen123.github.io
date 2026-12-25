// Computergegner: entscheidet, wann er kommt, schlägt, deckt und ausweicht.
import { klemm } from "./erkennung.js";
import { REGELN, abstand } from "./kampf.js";

// Schläge: erstes Zeichen Hand, zweites Art (G Gerade, H Haken, A Aufwärtshaken)
const ART = { G: "gerade", H: "haken", A: "aufwaerts" };

export const GEGNER = [
  { id: "kalle", name: "Kalle Kreide", stufe: "Einstieg", satz: "Holt weit aus und vergisst die Deckung.", leben: 80, schaden: 0.7,
    ausholen: 0.75, pause: [1.6, 2.8], folge: 0.6, decken: 0.25, ducken: 0, zaeh: 0.1, tempo: 1.7, kombos: ["LG", "RG", "LG", "LG RG"],
    farbe: "#2F9E6E", haut: "#E3B08C", haar: "#7A4A25", mund: "froh" },
  { id: "rosa", name: "Rosa Rechts", stufe: "Mittel", satz: "Kommt mit Haken von beiden Seiten.", leben: 95, schaden: 0.75,
    ausholen: 0.58, pause: [1.1, 2.1], folge: 0.4, decken: 0.42, ducken: 0.12, zaeh: 0.35, tempo: 2.4, kombos: ["LG RG", "RH", "LG RH", "LH RH", "LG LG RG"],
    farbe: "#B5387A", haut: "#A86B45", haar: "#1F1512", mund: "ernst" },
  { id: "don", name: "Don Dampf", stufe: "Schwer", satz: "Schnell, geduckt und immer zu nah.", leben: 105, schaden: 0.9,
    ausholen: 0.44, pause: [0.8, 1.7], folge: 0.3, decken: 0.52, ducken: 0.2, zaeh: 0.5, tempo: 3.2, kombos: ["LG RG LH", "LG RA", "RH LH", "LG LG RH", "RA LH", "LG RG"],
    farbe: "#6B4BA3", haut: "#6E452E", haar: "#0E0B0A", mund: "grimmig" },
];
export const TRAINER = { id: "trainer", name: "Trainer Pratze", stufe: "Training", satz: "Steht still und zählt mit.", leben: 100, schaden: 0, passiv: true,
  ausholen: 1, pause: [9, 9], folge: 1, decken: 0, ducken: 0, zaeh: 1, tempo: 1.2, kombos: ["LG"], farbe: "#E0A526", haut: "#D39C7A", haar: "#8C8C8C", mund: "froh" };

export class Gegner {
  constructor(profil, kaempfer, { zufall = Math.random, ereignis = () => {} } = {}) {
    Object.assign(this, { p: profil, k: kaempfer, zufall, ereignis });
    this.neu();
  }
  neu() { this.plan = "lauern"; this.zeit = 1; this.zielZ = -0.2; this.zielX = 0; this.zielDuck = 0; this.folge = []; this.schlag = null; this.deckZeit = 0; this.uhr = 0; this.wach = true; }
  zwischen([a, b]) { return a + (b - a) * this.zufall(); }

  // dt Sekunden; treffer(schlag) wird im Moment des Einschlags gerufen
  tick(dt, gegenueber, treffer) {
    const z = this.k.zustand, p = this.p;
    this.uhr += dt; this.zeit -= dt; this.deckZeit -= dt;
    if (p.passiv) { this.zielZ = 0.35 + 0.1 * Math.sin(this.uhr * 0.7); this.zielX = 0.12 * Math.sin(this.uhr * 0.9); this.zielDuck = 0; z.deckung.L = z.deckung.R = false; return this.folgeZiel(dt); }

    if (this.plan === "lauern") {
      this.zielZ = -0.15 + 0.25 * Math.sin(this.uhr * 1.3); this.zielX = 0.35 * Math.sin(this.uhr * 0.8);
      if (this.zeit <= 0) { this.plan = "anlauf"; this.zeit = 1.6; this.folge = this.p.kombos[Math.floor(this.zufall() * p.kombos.length)].split(" "); }
    } else if (this.plan === "anlauf") {
      const reich = REGELN.reichweite[ART[this.folge[0][1]]];
      this.zielZ = klemm((REGELN.grundabstand - reich) / REGELN.schritt - gegenueber.z + 0.25, -0.2, 1); this.zielX = 0;
      if (abstand(z, gegenueber) < reich - 0.02) this.holeAus();
      else if (this.zeit <= 0) this.zurueck(0.5);
    } else if (this.plan === "angriff") {
      const s = this.schlag;
      s.rest -= dt;
      if (!s.los && s.rest <= 0.13) { s.los = true; this.ereignis("schlaegt", { hand: s.hand, art: s.art }); }
      if (s.rest <= 0) {
        this.k.stat.geworfen[s.hand]++; this.k.schlagZeit = 0;
        treffer({ hand: s.hand, art: s.art, kraft: p.schaden * (0.9 + 0.25 * this.zufall()) });
        if (this.plan === "angriff") { if (this.folge.length) this.holeAus(true); else this.zurueck(this.zwischen([0.35, 0.8])); }
      }
    } else if (this.zeit <= 0) { this.plan = "lauern"; this.zeit = this.zwischen(p.pause); this.schlag = null; }

    // Deckung: beim Schlagen und Taumeln offen, sonst je nach Können
    const zu = this.deckZeit > 0 && this.plan !== "taumeln", s = this.schlag;
    z.deckung.L = zu && !(s && s.hand === "L"); z.deckung.R = zu && !(s && s.hand === "R");
    this.folgeZiel(dt);
  }
  folgeZiel(dt) {
    const z = this.k.zustand, m = this.p.tempo * dt, geh = (a, b, v) => a + klemm(b - a, -v, v);
    z.z = geh(z.z, this.zielZ, m); z.x = geh(z.x, this.zielX, m); z.duck = geh(z.duck, this.zielDuck, m * 2.2);
    if (this.duckBis && this.uhr > this.duckBis) { this.zielDuck = 0; this.duckBis = 0; }
  }
  holeAus(folge = false) {
    const code = this.folge.shift(), dauer = folge ? this.p.folge : this.p.ausholen;
    this.plan = "angriff"; this.schlag = { hand: code[0], art: ART[code[1]], rest: dauer };
    this.zielDuck = 0;
    this.ereignis("ausholen", { hand: code[0], art: ART[code[1]], dauer });
  }
  zurueck(dauer) { this.plan = "zurueck"; this.zeit = dauer; this.zielZ = -0.55; this.schlag = null; this.folge = []; if (this.zufall() < this.p.decken + 0.2) this.deckZeit = dauer + 0.4; }

  // Der Mensch schlägt: rechtzeitig decken oder abducken
  sieht(schlag) {
    if (this.p.passiv || this.plan === "taumeln" || this.plan === "angriff") return;
    const w = this.zufall();
    if (w < this.p.ducken && schlag.art !== "aufwaerts") { this.zielDuck = 1; this.k.zustand.duck = Math.max(this.k.zustand.duck, 0.7); this.duckBis = this.uhr + 0.45; }
    else if (w < this.p.ducken + this.p.decken) { this.deckZeit = 0.55; const s = this.schlag, d = this.k.zustand.deckung; d.L = !(s && s.hand === "L"); d.R = !(s && s.hand === "R"); }
  }
  // Getroffen worden: taumelt und verliert oft den eigenen Angriff
  getroffen(erg) {
    if (erg.schaden <= 0 || erg.wirkung === "block") return;
    if (this.p.passiv) return;
    if (this.plan === "angriff" && this.zufall() < this.p.zaeh) return;
    const abgebrochen = this.plan === "angriff";
    this.plan = "taumeln"; this.zeit = 0.25 + erg.schaden * 0.035; this.zielZ = -0.4; this.schlag = null; this.folge = [];
    if (abgebrochen) this.ereignis("abbruch", {});
    if (this.zufall() < this.p.decken) this.deckZeit = this.zeit + 0.6;
  }
}
