// Eigenes Foto zuschneiden: verschieben, vergrößern, Ausschnitt fürs Gesicht der Figur.
// Alles passiert im Browser. Behalten wird nur der kleine Ausschnitt, ohne Aufnahmeort und andere Bilddaten.
import { klemm } from "./erkennung.js";

// Sucher in Einheiten 100 x 125. RAHMEN ist genau die Fläche, die auf die Figur kommt,
// das Oval im Sucher zeigt, was die Öffnung im Kopfschutz davon frei lässt.
export const SUCHER = { b: 100, h: 125 }, RAHMEN = { x: 8, y: 6.5, b: 84, h: 112 }, MASS = { b: 256, h: 320 };

// Lage so begrenzen, dass der Rahmen immer ganz mit Bild gefüllt ist. lage = {s, x, y}: Größe und linke obere Ecke
export function begrenze(lage, b, h) {
  const klein = Math.max(RAHMEN.b / b, RAHMEN.h / h), s = klemm(lage.s, klein, klein * 14);
  return { s, x: klemm(lage.x, RAHMEN.x + RAHMEN.b - b * s, RAHMEN.x), y: klemm(lage.y, RAHMEN.y + RAHMEN.h - h * s, RAHMEN.y) };
}
export const startlage = (b, h) => { const s = Math.max(SUCHER.b / b, SUCHER.h / h); return begrenze({ s, x: (SUCHER.b - b * s) / 2, y: (SUCHER.h - h * s) / 2 }, b, h); };
// Um einen Punkt des Suchers vergrößern: der Punkt bleibt unter dem Finger
export function zoome(lage, faktor, px, py, b, h) {
  const s = begrenze({ ...lage, s: lage.s * faktor }, b, h).s, k = s / lage.s;
  return begrenze({ s, x: px - (px - lage.x) * k, y: py - (py - lage.y) * k }, b, h);
}
// Welcher Teil des Originals kommt auf die Figur?
export const ausschnitt = l => ({ x: (RAHMEN.x - l.x) / l.s, y: (RAHMEN.y - l.y) / l.s, b: RAHMEN.b / l.s, h: RAHMEN.h / l.s });

// Datei oder Videobild auf eine handliche Größe bringen (Drehung aus dem Foto wird dabei beachtet)
export function handlich(quelle, b, h, gross = 1800) {
  const k = Math.min(1, gross / Math.max(b, h)), c = document.createElement("canvas"); c.width = Math.max(1, Math.round(b * k)); c.height = Math.max(1, Math.round(h * k));
  c.getContext("2d").drawImage(quelle, 0, 0, c.width, c.height); return c;
}
export async function ausDatei(datei) {
  if (!datei || (datei.type && !datei.type.startsWith("image/"))) throw new Error("Das ist kein Bild. Nimm ein Foto als JPG oder PNG.");
  const url = URL.createObjectURL(datei);
  try {
    const bild = new Image(); bild.src = url; await bild.decode();
    if (bild.naturalWidth < 80 || bild.naturalHeight < 80) throw new Error("klein");
    return handlich(bild, bild.naturalWidth, bild.naturalHeight);
  } catch (f) { throw new Error(f.message === "klein" ? "Das Bild ist zu klein. Nimm ein größeres Foto." : "Dieses Bildformat kann der Browser nicht öffnen. Nimm ein Foto als JPG oder PNG."); }
  finally { URL.revokeObjectURL(url); }
}

// Bedienung: ziehen, mit zwei Fingern oder Mausrad vergrößern, Pfeiltasten
export class Zuschnitt {
  constructor(flaeche, regler) {
    this.c = flaeche; this.r = regler; this.bild = null; const finger = new Map();
    const ort = e => { const r = flaeche.getBoundingClientRect(); return { x: (e.clientX - r.left) / r.width * SUCHER.b, y: (e.clientY - r.top) / r.height * SUCHER.h }; };
    flaeche.addEventListener("pointerdown", e => { if (!this.bild) return; flaeche.setPointerCapture(e.pointerId); finger.set(e.pointerId, ort(e)); });
    flaeche.addEventListener("pointermove", e => {
      if (!this.bild || !finger.has(e.pointerId)) return; const alt = [...finger.values()], neu = ort(e), vor = finger.get(e.pointerId); finger.set(e.pointerId, neu);
      if (alt.length === 1) this.setze({ ...this.lage, x: this.lage.x + neu.x - vor.x, y: this.lage.y + neu.y - vor.y });
      else if (alt.length === 2) {
        const jetzt = [...finger.values()], weit = p => Math.hypot(p[0].x - p[1].x, p[0].y - p[1].y), mitte = p => ({ x: (p[0].x + p[1].x) / 2, y: (p[0].y + p[1].y) / 2 }), m0 = mitte(alt), m1 = mitte(jetzt);
        this.setze(zoome({ ...this.lage, x: this.lage.x + m1.x - m0.x, y: this.lage.y + m1.y - m0.y }, weit(jetzt) / Math.max(1, weit(alt)), m1.x, m1.y, this.bild.width, this.bild.height));
      }
    });
    for (const n of ["pointerup", "pointercancel"]) flaeche.addEventListener(n, e => finger.delete(e.pointerId));
    flaeche.addEventListener("wheel", e => { if (!this.bild) return; e.preventDefault(); const p = ort(e); this.setze(zoome(this.lage, Math.exp(-klemm(e.deltaY, -120, 120) * 0.002), p.x, p.y, this.bild.width, this.bild.height)); }, { passive: false });
    flaeche.addEventListener("keydown", e => { const w = { ArrowLeft: [-2, 0], ArrowRight: [2, 0], ArrowUp: [0, -2], ArrowDown: [0, 2] }[e.key]; if (!w || !this.bild) return; e.preventDefault(); this.setze({ ...this.lage, x: this.lage.x + w[0], y: this.lage.y + w[1] }); });
    regler.addEventListener("input", () => { if (this.bild) this.setze(zoome(this.lage, this.klein * 14 ** +regler.value / this.lage.s, SUCHER.b / 2, 61, this.bild.width, this.bild.height)); });
  }
  oeffne(bild) { this.bild = bild; this.klein = Math.max(RAHMEN.b / bild.width, RAHMEN.h / bild.height); this.c.width = 600; this.c.height = 750; this.setze(startlage(bild.width, bild.height)); }
  schliesse() { this.bild = null; }
  setze(lage) {
    this.lage = begrenze(lage, this.bild.width, this.bild.height); this.r.value = Math.log(this.lage.s / this.klein) / Math.log(14);
    const g = this.c.getContext("2d"), k = this.c.width / SUCHER.b, { s, x, y } = this.lage; g.clearRect(0, 0, this.c.width, this.c.height); g.drawImage(this.bild, x * k, y * k, this.bild.width * s * k, this.bild.height * s * k);
  }
  fertig() {
    const c = document.createElement("canvas"); c.width = MASS.b; c.height = MASS.h; const a = ausschnitt(this.lage), g = c.getContext("2d"); g.fillStyle = "#fff"; g.fillRect(0, 0, c.width, c.height); g.imageSmoothingQuality = "high"; g.drawImage(this.bild, a.x, a.y, a.b, a.h, 0, 0, MASS.b, MASS.h);
    // So klein, dass es sicher durch die Verbindung passt
    let url; for (const q of [0.84, 0.7, 0.5, 0.3]) { url = c.toDataURL("image/jpeg", q); if (url.length < 55000) break; } return url;
  }
}
