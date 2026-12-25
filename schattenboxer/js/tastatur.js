// Steuerung ohne Kamera: zum Ausprobieren und Testen. Liefert dasselbe wie die Erkennung.
import { STANDARD } from "./erkennung.js";
const SCHLAG = { KeyF: ["L", "gerade"], KeyJ: ["R", "gerade"], KeyD: ["L", "haken"], KeyK: ["R", "haken"], KeyE: ["L", "aufwaerts"], KeyI: ["R", "aufwaerts"] };
export const TASTENHILFE = "F und J: Gerade links und rechts. D und K: Haken. E und I: Aufwärtshaken. Pfeiltasten: vor, zurück, ausweichen. S: ducken. Leertaste: Deckung.";
export class Tastatur {
  constructor(beiSchlag) {
    this.werte = structuredClone(STANDARD); this.unten = new Set(); this.beiSchlag = beiSchlag; this.an = false;
    this.zustand = { sichtbar: true, haendeSichtbar: true, x: 0, z: 0, duck: 0, haendeHoch: false, deckung: { L: false, R: false }, haende: structuredClone(STANDARD.wache), schlaege: [] };
    addEventListener("keydown", e => { if (!this.an || e.target.matches?.("input,select")) return; if (/^(Arrow|Space)/.test(e.code)) e.preventDefault(); if (e.repeat) return; this.unten.add(e.code); const s = SCHLAG[e.code]; if (s) this.beiSchlag({ hand: s[0], art: s[1], kraft: 1 }); });
    addEventListener("keyup", e => this.unten.delete(e.code)); addEventListener("blur", () => this.unten.clear());
  }
  setzeGrund() { return true; }
  update(dt) {
    const u = k => this.unten.has(k), z = this.zustand, geh = (a, b, v) => a + Math.min(v, Math.max(-v, b - a));
    z.z = geh(z.z, u("ArrowUp") ? 1 : u("ArrowDown") ? -1 : 0, dt * 5); z.x = geh(z.x, u("ArrowRight") ? 1 : u("ArrowLeft") ? -1 : 0, dt * 6); z.duck = geh(z.duck, u("KeyS") ? 1 : 0, dt * 7);
    const d = u("Space"); z.deckung.L = z.deckung.R = d;
    for (const h of ["L", "R"]) z.haende[h].y = geh(z.haende[h].y, STANDARD.wache[h].y + (d ? 0.12 : -0.02), dt * 2);
  }
}
