// Kampfregeln: Reichweite, Treffer, Deckung, Ausdauer, Runden, Punkte.
// Reine Rechnung, deshalb auch im Test nutzbar.
import { klemm } from "./erkennung.js";

export const REGELN = {
  grundabstand: 1.0,            // beide aufrecht
  vor: 0.25,                    // so viel kürzer wird der Weg, wenn sich einer ganz vorbeugt
  zurueck: 0.36,                // so viel länger, wenn sich einer ganz zurücklehnt
  reichweite: { gerade: 1.08, haken: 1.04, aufwaerts: 0.92 },
  schaden: { gerade: 4, haken: 6, aufwaerts: 8.5 },
  ausdauer: { gerade: 8, haken: 12, aufwaerts: 14 },
  erholung: 17,                 // Ausdauer pro Sekunde
  mindestpause: 0.16,           // Sekunden zwischen zwei Schlägen
  flug: 0.09,                   // vom Erkennen bis zum Einschlag
  grundzeit: 4,                 // Sekunden Grundstellung vor jeder Runde
  pause: 15,
  rundenheilung: 8,
};
export const schlagname = s => s.art === "gerade" ? (s.hand === "L" ? "Frontstoß links" : "Frontstoß rechts") : s.art === "haken" ? (s.hand === "L" ? "Schwinger von links" : "Schwinger von rechts") : "Aufwärtshaken";

// Niemand läuft: Den Abstand macht allein die Neigung der beiden Oberkörper.
export const abstand = (a, b) => [a.n, b.n].reduce((d, n) => d + (n > 0 ? -REGELN.vor : -REGELN.zurueck) * n, REGELN.grundabstand);

// Was bewirkt ein Schlag beim Ziel? ziel = {n, deckung:{L,R}}, von = Neigung des Schlagenden
// wirkung: treffer | block | halb | weit | ausgewichen
export function werte(schlag, ziel, weg, { konter = false, von = 0 } = {}) {
  const { art, hand } = schlag, kraft = klemm(schlag.kraft ?? 1, 0.3, 1.5);
  if (weg > REGELN.reichweite[art]) return { wirkung: ziel.n < -0.2 ? "ausgewichen" : "weit", schaden: 0 };
  // Mit Körpergewicht nach vorn trifft es härter. Wer sich in einen Schlag hineinlehnt, spürt ihn mehr.
  const wucht = (1 + 0.25 * klemm(von, -1, 1)) * (1 + 0.25 * klemm(ziel.n, 0, 1));
  let schaden = REGELN.schaden[art] * kraft * wucht * (konter ? 1.4 : 1), wirkung = "treffer";
  const { L, R } = ziel.deckung;
  // Ein linker Schwinger kommt auf der rechten Seite des Ziels an und umgekehrt.
  const deckt = art === "haken" ? (hand === "L" ? R : L) : L && R;
  const deckthalb = art === "gerade" && (L || R);
  if (deckt && art === "aufwaerts") { wirkung = "halb"; schaden *= 0.5; }
  else if (deckt) { wirkung = "block"; schaden *= 0.1; }
  else if (deckthalb) { wirkung = "halb"; schaden *= 0.6; }
  return { wirkung, schaden: Math.round(schaden * 10) / 10 };
}

export class Kaempfer {
  constructor(name, leben = 100) {
    this.name = name; this.lebenMax = this.leben = leben; this.ausdauer = 100; this.sperre = 0; this.schlagZeit = 9;
    this.zustand = { x: 0, n: 0, deckung: { L: false, R: false } };
    this.stat = { geworfen: { L: 0, R: 0 }, treffer: { L: 0, R: 0 }, geblockt: 0, haertester: 0, summe: 0, vermieden: 0 };
    this.runde = 0;             // Schaden in der laufenden Runde
  }
  tick(dt) {
    this.sperre = Math.max(0, this.sperre - dt); this.schlagZeit += dt;
    this.ausdauer = klemm(this.ausdauer + REGELN.erholung * dt * (this.schlagZeit > 0.7 ? 1 : 0.35), 0, 100);
  }
  // Schlag ansetzen: kostet Ausdauer, müde Schläge sind schwächer
  ansetzen(schlag) {
    if (this.sperre > 0) return null;
    const kosten = REGELN.ausdauer[schlag.art], frisch = klemm(this.ausdauer / 60, 0.35, 1);
    this.ausdauer = Math.max(0, this.ausdauer - kosten);
    this.sperre = REGELN.mindestpause; this.schlagZeit = 0;
    this.stat.geworfen[schlag.hand]++;
    return { hand: schlag.hand, art: schlag.art, kraft: Math.round(klemm(schlag.kraft ?? 1, 0.5, 1.4) * frisch * 100) / 100 };
  }
  einstecken(schaden) { this.leben = Math.max(0, Math.round((this.leben - schaden) * 10) / 10); }
  verbuche(schlag, erg) {
    const s = this.stat;
    if (erg.schaden > 0 && erg.wirkung !== "block") s.treffer[schlag.hand]++;
    if (erg.wirkung === "block") s.geblockt++;
    s.haertester = Math.max(s.haertester, erg.schaden); s.summe += erg.schaden; this.runde += erg.schaden;
  }
}

// Ablauf eines Kampfes.
//   rolle "lokal": gegen den Computer. "host"/"gast": online, der Host führt die Uhr.
//   ereignis(name, daten) meldet alles, was Bild und Ton brauchen. senden(daten) geht an die Gegenseite.
export class Kampf {
  constructor({ ich, er, runden = 3, dauer = 60, rolle = "lokal", ereignis = () => {}, senden = () => {}, endlos = false, kennung = null }) {
    Object.assign(this, { ich, er, runden, dauer, rolle, ereignis, senden, endlos, kennung });
    this.phase = "bereit"; this.runde = 0; this.rest = 0; this.offen = []; this.nr = 0; this.warten = new Map(); this.punkte = []; this.ergebnis = null;
  }
  start() { if (this.rolle !== "gast") this.setze("grund", 1, REGELN.grundzeit); }
  setze(phase, runde, rest, extra = {}) {
    this.phase = phase; this.runde = runde; this.rest = rest; this.offen = []; this.warten.clear();
    if (phase === "grund" && runde > 1) for (const k of [this.ich, this.er]) if (k.leben > 0) { k.leben = Math.min(k.lebenMax, k.leben + REGELN.rundenheilung); k.ausdauer = 100; }
    if (phase === "grund") this.ich.runde = this.er.runde = 0;
    this.ereignis("phase", { phase, runde, rest, ...extra });
    if (this.rolle === "host") this.senden({ k: "phase", phase, runde, rest, runden: this.runden, dauer: this.dauer, kennung: this.kennung, punkte: this.punkte, ...extra });
  }
  tick(dt) {
    if (this.phase === "bereit" || this.phase === "ende") return;
    const vorher = Math.ceil(this.rest);
    this.rest = Math.max(0, this.rest - dt);
    if (this.phase === "runde") {
      this.ich.tick(dt); this.er.tick(dt);
      for (const o of this.offen) o.t -= dt;
      const reif = this.offen.filter(o => o.t <= 0); this.offen = this.offen.filter(o => o.t > 0);
      for (const o of reif) this.loeseAuf(o.schlag);
      if (this.phase !== "runde") return;
    }
    if (Math.ceil(this.rest) !== vorher) this.ereignis("sekunde", { rest: Math.ceil(this.rest), phase: this.phase });
    if (this.rest > 0 || this.rolle === "gast") return;
    if (this.phase === "grund") this.setze("runde", this.runde, this.endlos ? 1e6 : this.dauer);
    else if (this.phase === "pause") this.setze("grund", this.runde + 1, REGELN.grundzeit);
    else if (this.phase === "runde") this.rundeVorbei();
  }
  rundeVorbei() {
    const a = this.ich.runde, b = this.er.runde, nah = Math.abs(a - b) < 1;
    this.punkte.push(nah ? [10, 10] : a > b ? [10, 9] : [9, 10]);
    if (this.runde < this.runden) return this.setze("pause", this.runde, REGELN.pause);
    const s = this.punkte.reduce((p, r) => [p[0] + r[0], p[1] + r[1]], [0, 0]);
    this.beende(s[0] === s[1] ? "unentschieden" : s[0] > s[1] ? "ich" : "er", "punkte");
  }
  beende(sieger, grund) {
    if (this.phase === "ende") return;
    this.ergebnis = { sieger, grund, punkte: this.punkte, runde: this.runde };
    this.setze("ende", this.runde, 0, { sieger, grund });
  }

  // --- meine Schläge ---
  meinSchlag(s) {
    if (this.phase !== "runde") return null;
    const schlag = this.ich.ansetzen(s);
    if (!schlag) return null;
    schlag.nr = ++this.nr;
    this.ereignis("ichSchlage", { schlag });
    if (this.rolle === "lokal") this.offen.push({ t: REGELN.flug, schlag });
    else { this.warten.set(schlag.nr, schlag); this.senden({ k: "schlag", ...schlag }); }
    return schlag;
  }
  loeseAuf(schlag) {                                                        // nur gegen den Computer
    const erg = werte(schlag, this.er.zustand, abstand(this.ich.zustand, this.er.zustand), { konter: this.er.schlagZeit < 0.4, von: this.ich.zustand.n });
    if (this.endlos) erg.schaden && (this.er.leben = this.er.lebenMax);
    else this.er.einstecken(erg.schaden);
    this.bucheMeinen(schlag, erg);
    if (this.er.leben <= 0) this.beende("ich", "ko");
  }
  bucheMeinen(schlag, erg) {
    this.ich.verbuche(schlag, erg);
    if (["weit", "ausgewichen"].includes(erg.wirkung)) this.er.stat.vermieden++;
    this.ereignis("ergebnisMein", { schlag, ...erg });
  }

  // --- Schläge gegen mich: immer hier entschieden, weil nur hier meine Bewegung aktuell ist ---
  schlagGegenMich(schlag) {
    if (this.phase !== "runde") return null;
    const konter = this.ich.schlagZeit < 0.3;
    const erg = werte(schlag, this.ich.zustand, abstand(this.ich.zustand, this.er.zustand), { konter, von: this.er.zustand.n });
    this.ich.einstecken(erg.schaden);
    this.er.verbuche(schlag, erg);
    if (["ausgewichen", "weit"].includes(erg.wirkung)) this.ich.stat.vermieden++;
    this.ereignis("ergebnisGegen", { schlag, ...erg });
    if (this.rolle !== "lokal") this.senden({ k: "erg", nr: schlag.nr, ...erg, leben: this.ich.leben });
    if (this.ich.leben <= 0 && this.rolle !== "gast") this.beende("er", "ko");
    return erg;
  }

  // --- Nachrichten der Gegenseite (online). Alles wird geprüft, bevor es zählt. ---
  empfange(m) {
    if (m.k === "schlag") {
      const s = pruefeSchlag(m);
      if (!s || this.phase !== "runde") return;
      this.er.stat.geworfen[s.hand]++; this.er.schlagZeit = 0;
      this.er.ausdauer = Math.max(0, this.er.ausdauer - REGELN.ausdauer[s.art]);
      this.ereignis("erSchlaegt", { schlag: s });
      this.schlagGegenMich(s);
    } else if (m.k === "erg") {
      const schlag = this.warten.get(m.nr);
      if (!schlag) return;
      this.warten.delete(m.nr);
      const wirkung = ["treffer", "block", "halb", "weit", "ausgewichen"].includes(m.wirkung) ? m.wirkung : "weit";
      this.er.leben = klemm(+m.leben || 0, 0, this.er.lebenMax);
      this.bucheMeinen(schlag, { wirkung, schaden: klemm(+m.schaden || 0, 0, 25) });
      if (this.er.leben <= 0 && this.rolle === "host") this.beende("ich", "ko");
    } else if (m.k === "phase" && this.rolle === "gast") {
      if (!["grund", "runde", "pause", "ende"].includes(m.phase)) return;
      this.punkte = Array.isArray(m.punkte) ? m.punkte.slice(0, 12).map(p => [klemm(+p?.[1] || 0, 0, 10), klemm(+p?.[0] || 0, 0, 10)]) : [];
      const dreh = { ich: "er", er: "ich", unentschieden: "unentschieden" };
      const extra = m.phase === "ende" ? { sieger: dreh[m.sieger] ?? "unentschieden", grund: m.grund === "ko" ? "ko" : "punkte" } : {};
      if (m.phase === "ende") this.ergebnis = { ...extra, punkte: this.punkte, runde: this.runde };
      this.setze(m.phase, klemm(Math.round(+m.runde) || 1, 1, 12), klemm(+m.rest || 0, 0, 600), extra);
    }
  }
}

export function pruefeSchlag(m) {
  if (!["L", "R"].includes(m.hand) || !Object.hasOwn(REGELN.schaden, String(m.art)) || !Number.isFinite(+m.nr)) return null;
  return { hand: m.hand, art: m.art, kraft: klemm(+m.kraft || 0.5, 0.3, 1.4), nr: +m.nr };
}
