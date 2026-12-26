// Computergegner: entscheidet, wann er sich vorlehnt, schlägt, deckt und ausweicht.
import { klemm } from "./erkennung.js";
import { REGELN, abstand } from "./kampf.js";

// Schläge: erstes Zeichen Hand, zweites Art (G Gerade, H Schwinger, A Aufwärtshaken)
const ART = { G: "gerade", H: "haken", A: "aufwaerts" };

export const GEGNER = [
  { id: "kalle", name: "Kalle Kreide", stufe: "Einstieg", satz: "Holt weit aus und vergisst die Deckung.", leben: 85, schaden: 1.15,
    ausholen: 0.75, pause: [1.2, 2.2], folge: 0.6, decken: 0.28, weichen: 0.05, zaeh: 0.1, tempo: 2.6, kombos: ["LG", "RG", "LG", "LG RG"],
    modell: "kalle", haut: "#F6DDCC", farbe: "#1E8C5A", auge: "blue" },
  { id: "rosa", name: "Rosa Rechts", stufe: "Mittel", satz: "Schwingt von beiden Seiten.", leben: 105, schaden: 1.3,
    ausholen: 0.58, pause: [0.8, 1.6], folge: 0.42, decken: 0.45, weichen: 0.16, zaeh: 0.35, tempo: 3.4, kombos: ["LG RG", "RH", "LG RH", "LH RH", "LG LG RG"],
    modell: "rosa", haut: "#FFF2E8", farbe: "#B5387A", auge: "brown", oberteil: "sport", hemd: "#C24A8A" },
  { id: "don", name: "Don Dampf", stufe: "Schwer", satz: "Schnell, weicht aus und trifft von unten.", leben: 120, schaden: 1.4,
    ausholen: 0.44, pause: [0.45, 1.1], folge: 0.33, decken: 0.5, weichen: 0.26, zaeh: 0.5, tempo: 4.6, kombos: ["LG RG LH", "LG RA", "RH LH", "LG LG RH", "RA LH", "LG RG"],
    modell: "don", farbe: "#5B3FA0", auge: "grey" },
];
export const TRAINER = { id: "trainer", name: "Trainer Pratze", stufe: "Training", satz: "Steht still und zählt mit.", leben: 100, schaden: 0, passiv: true,
  ausholen: 1, pause: [9, 9], folge: 1, decken: 0, weichen: 0, zaeh: 1, tempo: 1.2, kombos: ["LG"], modell: "trainer", haut: "#FFF2E8", farbe: "#E0A526", auge: "brown" };

export class Gegner {
  constructor(profil, kaempfer, { zufall = Math.random, ereignis = () => {} } = {}) {
    Object.assign(this, { p: profil, k: kaempfer, zufall, ereignis });
    this.neu();
  }
  neu() { this.plan = "lauern"; this.zeit = 1; this.zielN = 0; this.zielX = 0; this.weichBis = 0; this.folge = []; this.schlag = null; this.deckZeit = 0; this.uhr = 0; this.wach = true; }
  zwischen([a, b]) { return a + (b - a) * this.zufall(); }

  // dt Sekunden; treffer(schlag) wird im Moment des Einschlags gerufen
  tick(dt, gegenueber, treffer) {
    const z = this.k.zustand, p = this.p;
    this.uhr += dt; this.zeit -= dt; this.deckZeit -= dt;
    if (p.passiv) { this.zielN = 0.22 + 0.1 * Math.sin(this.uhr * 0.7); this.zielX = 0.3 * Math.sin(this.uhr * 0.9); z.deckung.L = z.deckung.R = false; return this.folgeZiel(dt); }

    if (this.plan === "lauern") {
      this.zielN = this.uhr < this.weichBis ? -0.95 : 0.02 + 0.16 * Math.sin(this.uhr * 1.3); this.zielX = 0.7 * Math.sin(this.uhr * 0.8);
      if (this.zeit <= 0) { this.plan = "anlauf"; this.zeit = 0.9; this.folge = this.p.kombos[Math.floor(this.zufall() * p.kombos.length)].split(" "); }
    } else if (this.plan === "anlauf") {
      // So weit vorlehnen, dass der erste Schlag gerade reicht. Lehnt sich der Mensch danach zurück, geht er vorbei.
      const reich = REGELN.reichweite[ART[this.folge[0][1]]], bis = abstand({ n: 0 }, gegenueber) - reich;
      this.zielN = klemm(bis / REGELN.vor + 0.3, 0.2, 1); this.zielX = 0;
      if (z.n > this.zielN - 0.12) this.holeAus();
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
    z.n = geh(z.n, this.zielN, this.uhr < this.weichBis ? m * 3 : m); z.x = geh(z.x, this.zielX, m);
  }
  holeAus(folge = false) {
    const code = this.folge.shift(), dauer = folge ? this.p.folge : this.p.ausholen;
    this.plan = "angriff"; this.schlag = { hand: code[0], art: ART[code[1]], rest: dauer };
    this.ereignis("ausholen", { hand: code[0], art: ART[code[1]], dauer });
  }
  zurueck(dauer) { this.plan = "zurueck"; this.zeit = dauer; this.zielN = -0.1; this.schlag = null; this.folge = []; if (this.zufall() < this.p.decken + 0.2) this.deckZeit = dauer + 0.4; }

  // Der Mensch schlägt: rechtzeitig decken oder zurücklehnen
  sieht(schlag) {
    if (this.p.passiv || this.plan === "taumeln" || this.plan === "angriff") return;
    const w = this.zufall();
    if (w < this.p.weichen) { this.plan = "lauern"; this.zeit = Math.max(this.zeit, 0.5); this.folge = []; this.weichBis = this.uhr + 0.42; this.zielN = -0.95; this.k.zustand.n = Math.min(this.k.zustand.n, -0.6); }
    else if (w < this.p.weichen + this.p.decken) { this.deckZeit = 0.55; const s = this.schlag, d = this.k.zustand.deckung; d.L = !(s && s.hand === "L"); d.R = !(s && s.hand === "R"); }
  }
  // Getroffen worden: taumelt und verliert oft den eigenen Angriff
  getroffen(erg) {
    if (erg.schaden <= 0 || erg.wirkung === "block") return;
    if (this.p.passiv) return;
    if (this.plan === "angriff" && this.zufall() < this.p.zaeh) return;
    const abgebrochen = this.plan === "angriff";
    this.plan = "taumeln"; this.zeit = 0.25 + erg.schaden * 0.035; this.zielN = -0.25; this.weichBis = 0; this.schlag = null; this.folge = [];
    if (abgebrochen) this.ereignis("abbruch", {});
    if (this.zufall() < this.p.decken) this.deckZeit = this.zeit + 0.6;
  }
}
