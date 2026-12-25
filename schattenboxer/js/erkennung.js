// Bewegungserkennung: macht aus Körperpunkten Boxbewegungen.
// Reine Rechnung ohne Kamera und ohne Browser, deshalb auch im Test nutzbar.
//
// Eingabe je Bild (MediaPipe Pose, ungespiegelt):
//   lm = 33 Punkte im Bild (0 bis 1), wl = dieselben 33 Punkte in Metern um die Hüfte
// Ausgabe:
//   z     Abstand: -1 weit zurück, 0 Grundstellung, 1 ganz nah
//   x     Ausweichen: -1 links, 1 rechts (aus Sicht der Person)
//   duck  0 aufrecht, 1 ganz geduckt
//   deckung.L/.R, haende.L/.R (Meter ab Halsansatz: x Bildrichtung, y hoch, z nach vorn)
//   schlaege: [{hand:"L"|"R", art:"gerade"|"haken"|"aufwaerts", kraft}]

const NASE = 0;
const HG = { L: 15, R: 16 };

export const klemm = (v, a, b) => (v < a ? a : v > b ? b : v);
const laenge = (x, y, z = 0) => Math.sqrt(x * x + y * y + z * z);
const median = a => { const s = [...a].sort((p, q) => p - q), n = s.length; return n ? (n % 2 ? s[(n - 1) / 2] : (s[n / 2 - 1] + s[n / 2]) / 2) : 0; };

// Glättung, die bei schnellen Bewegungen kaum verzögert (One-Euro-Filter)
export class Glaetter {
  constructor(ruhe = 1.2, tempo = 0.6) { this.ruhe = ruhe; this.tempo = tempo; this.x = null; this.dx = 0; this.t = 0; }
  filter(x, t) {
    if (this.x === null || t - this.t > 500) { this.x = x; this.dx = 0; this.t = t; return x; }
    const dt = Math.max(0.004, (t - this.t) / 1000), a = f => 1 / (1 + 1 / (2 * Math.PI * f * dt));
    this.dx += a(1) * ((x - this.x) / dt - this.dx);
    this.x += a(this.ruhe + this.tempo * Math.abs(this.dx)) * (x - this.x);
    this.t = t;
    return this.x;
  }
}

export const STANDARD = {
  wache: { L: { x: 0.15, y: 0.02, z: 0.24 }, R: { x: -0.15, y: 0.02, z: 0.24 } },
  weg: { L: 0.15, R: 0.15 },      // so weit muss die Faust aus der Deckung (Meter)
  tempo: { L: 0.85, R: 0.85 },    // und so schnell (Meter pro Sekunde)
  spitze: { L: 2, R: 2 },         // übliches Tempo beim Schlag, für die Kraft
};

export class Erkennung {
  constructor({ werte = null, schritt = 1, schlag = 1 } = {}) {
    this.werte = structuredClone(werte ?? STANDARD);
    this.schritt = schritt;       // Empfindlichkeit Abstand, 1 = normal
    this.schlag = schlag;         // Empfindlichkeit Schläge, 1 = normal
    this.grund = null;            // Grundstellung {s, X, Y}
    this.verlauf = [];
    this.g = { s: new Glaetter(1.6, 4), X: new Glaetter(2, 3), Y: new Glaetter(2, 3) };
    this.hand = { L: this.neueHand(), R: this.neueHand() };
    this.letzter = { L: -1e9, R: -1e9 };
    this.zustand = { sichtbar: false, haendeSichtbar: false, x: 0, z: 0, duck: 0, haendeHoch: false, breite: 0, kopf: null,
      deckung: { L: false, R: false }, haende: { L: { ...this.werte.wache.L }, R: { ...this.werte.wache.R } }, schlaege: [] };
  }
  neueHand() { return { verlauf: [], bereit: true, spitze: 0, tempo: 0, seit: 0, gx: new Glaetter(3, 5), gy: new Glaetter(3, 5), gz: new Glaetter(2.2, 5) }; }

  // Aktuelle Haltung als Grundstellung nehmen (Mittel der letzten halben Sekunde)
  setzeGrund() {
    const neu = this.verlauf.filter(v => v.t > (this.verlauf.at(-1)?.t ?? 0) - 500);
    if (neu.length < 3) return false;
    this.grund = { s: median(neu.map(v => v.s)), X: median(neu.map(v => v.X)), Y: median(neu.map(v => v.Y)) };
    return true;
  }
  // Aktuelle Handhaltung als Deckung nehmen
  setzeWache() {
    for (const h of ["L", "R"]) {
      const v = this.hand[h].verlauf.slice(-20);
      if (v.length < 5) return false;
      this.werte.wache[h] = { x: median(v.map(p => p.x)), y: median(v.map(p => p.y)), z: median(v.map(p => p.z)) };
    }
    return true;
  }
  // Schwellen aus Probeschlägen: proben = [{weite, tempo}]
  setzeSchlag(hand, proben) {
    if (!proben.length) return;
    const weite = median(proben.map(p => p.weite)), tempo = median(proben.map(p => p.tempo));
    this.werte.weg[hand] = klemm(weite * 0.5, 0.11, 0.24);
    this.werte.tempo[hand] = klemm(tempo * 0.4, 0.6, 1.8);
    this.werte.spitze[hand] = klemm(tempo, 1.2, 5);
  }

  update(lm, wl, seiten, t) {
    const z = this.zustand;
    z.schlaege = [];
    if (!lm || !wl || lm[NASE].v < 0.3 || lm[11].v < 0.5 || lm[12].v < 0.5) {
      z.sichtbar = z.haendeSichtbar = z.haendeHoch = false;
      z.deckung.L = z.deckung.R = false;
      return z;
    }
    z.sichtbar = true;

    // --- Größe im Bild gegen Größe in Metern: ergibt den Abstand, auch wenn sich der Körper dreht ---
    const bx = i => lm[i].x * seiten, by = i => lm[i].y;
    const mitte2 = { x: (bx(11) + bx(12)) / 2, y: (by(11) + by(12)) / 2 };
    const mitte3 = { x: (wl[11].x + wl[12].x) / 2, y: (wl[11].y + wl[12].y) / 2 };
    const imBild = laenge(bx(11) - bx(12), by(11) - by(12)) + laenge(bx(0) - mitte2.x, by(0) - mitte2.y);
    const inMeter = laenge(wl[11].x - wl[12].x, wl[11].y - wl[12].y) + laenge(wl[0].x - mitte3.x, wl[0].y - mitte3.y);
    const roh = imBild / Math.max(0.12, inMeter);
    // Stark eingedreht oder mitten im Schlag ist die Messung unsicher: dann nur langsam folgen.
    const breit = laenge(wl[11].x - wl[12].x, wl[11].y - wl[12].y), gerade = breit / Math.max(0.05, laenge(breit, wl[11].z - wl[12].z));
    const trauen = this.sRoh ? (gerade > 0.88 ? 1 : 0.12) * (t - Math.max(this.letzter.L, this.letzter.R) < 260 ? 0.35 : 1) : 1;
    this.sRoh = this.sRoh ? this.sRoh + trauen * (roh - this.sRoh) : roh;
    const s = this.g.s.filter(this.sRoh, t);
    const X = this.g.X.filter((bx(0) - seiten / 2) / s, t), Y = this.g.Y.filter((by(0) - 0.5) / s, t);
    this.verlauf.push({ t, s, X, Y });
    if (this.verlauf.length > 60) this.verlauf.shift();
    z.breite = laenge(bx(11) - bx(12), by(11) - by(12)) / seiten;
    z.kopf = { x: lm[0].x, y: lm[0].y };
    if (!this.grund && this.verlauf.length >= 10) this.setzeGrund();
    if (this.grund) {
      const vor = (1 - this.grund.s / s) * this.schritt / 0.25;
      z.z = klemm(Math.abs(vor) < 0.15 ? 0 : (vor - Math.sign(vor) * 0.15) / 0.85, -1, 1);
      z.x = klemm(-(X - this.grund.X) / 0.22, -1, 1);
      z.duck = klemm(((Y - this.grund.Y) - 0.06) / 0.2, 0, 1);
    }

    // --- Hände ---
    z.haendeSichtbar = lm[HG.L].v > 0.4 && lm[HG.R].v > 0.4 && lm[HG.L].y < 1.02 && lm[HG.R].y < 1.02;
    z.haendeHoch = [15, 16].every(i => lm[i].v > 0.4 && wl[i].y < wl[0].y - 0.1);
    const funde = [];
    for (const h of ["L", "R"]) { const f = this.pruefeHand(h, lm, wl, t); if (f) funde.push(f); }
    // Dreht sich der Oberkörper, zuckt oft die andere Hand mit: nur der klarere Schlag zählt.
    if (funde.length === 2) funde.sort((a, b) => b.klar - a.klar).pop();
    for (const f of funde) {
      const andere = f.hand === "L" ? "R" : "L";
      if (t - this.letzter[andere] < 130 && f.klar < 1.5) continue;
      this.letzter[f.hand] = t;
      z.schlaege.push({ hand: f.hand, art: f.art, kraft: f.kraft });
    }
    return z;
  }

  pruefeHand(hand, lm, wl, t) {
    // Bezugspunkt ist die Mitte zwischen den Schultern: die ruhende Hand bleibt dann auch beim Eindrehen ruhig.
    const h = this.hand[hand], z = this.zustand, hg = wl[HG[hand]], g = this.werte.wache[hand];
    const sch = { x: (wl[11].x + wl[12].x) / 2, y: (wl[11].y + wl[12].y) / 2, z: (wl[11].z + wl[12].z) / 2 };
    if (lm[HG[hand]].v < 0.25) { z.deckung[hand] = false; return null; }
    const p = { t, x: hg.x - sch.x, y: sch.y - hg.y, z: sch.z - hg.z };
    h.verlauf.push(p);
    while (h.verlauf.length && h.verlauf[0].t < t - 700) h.verlauf.shift();
    const aus = z.haende[hand];
    aus.x = h.gx.filter(p.x, t); aus.y = h.gy.filter(p.y, t); aus.z = h.gz.filter(p.z, t);

    // Tempo über etwa 80 ms, damit einzelnes Zittern nicht zählt
    let alt = h.verlauf[0];
    for (const v of h.verlauf) if (v.t <= t - 75) alt = v;
    const dt = (t - alt.t) / 1000;
    const ab = { x: p.x - g.x, y: p.y - g.y, z: p.z - g.z }, weite = laenge(ab.x, ab.y, ab.z);

    // Deckung: Hand nahe am Kinn oder da, wo sie beim Einrichten war
    const amKopf = laenge(hg.x - wl[0].x, hg.y - wl[0].y) < 0.26 && p.y > -0.14;
    z.deckung[hand] = (weite < 0.13 || amKopf) && t - this.letzter[hand] > 220 && p.y > g.y - 0.14;
    if (dt < 0.03) return null;

    const v = { x: (p.x - alt.x) / dt, y: (p.y - alt.y) / dt, z: (p.z - alt.z) / dt };
    const hinaus = (v.x * ab.x + v.y * ab.y + v.z * ab.z) / Math.max(weite, 0.01), tempo = laenge(v.x, v.y, v.z);
    const weg = this.werte.weg[hand] / this.schlag, vmin = this.werte.tempo[hand] / this.schlag;
    h.weite = weite; h.tempo = tempo;

    if (!h.bereit) {
      h.spitze = Math.max(h.spitze, weite); h.spitzeTempo = Math.max(h.spitzeTempo, tempo);
      const zurueck = hinaus < -0.3 * vmin && weite < 0.75 * h.spitze;
      if (t - h.seit > (h.art === "aufwaerts" ? 280 : 170) && (weite < weg * 0.7 || zurueck)) { h.bereit = true; h.fertig = { weite: h.spitze, tempo: h.spitzeTempo }; h.zu = t; }
      return null;
    }
    if (t - (h.zu ?? -1e9) < 60) return null;

    // Startpunkt der Bewegung: tiefster und äußerster Punkt der letzten 400 ms
    const innen = q => (hand === "L" ? -q.x : q.x);
    let tief = p, aussen = p;
    for (const q of h.verlauf) if (q.t > t - 400) { if (q.y < tief.y) tief = q; if (innen(q) < innen(aussen)) aussen = q; }
    const vor = p.z - g.z, rein = innen(p) - innen(aussen), hoch = p.y - tief.y, vHoch = hoch / Math.max(0.03, (t - tief.t) / 1000);

    let art = null;
    if (tief.y < g.y - 0.1 && hoch > 0.05 && vHoch > vmin && ab.y < 0) return null;     // Faust steigt noch: abwarten, was es wird
    if (tief.y < g.y - 0.1 && hoch > weg * 1.15 && vHoch > vmin * 0.8 && vHoch > Math.abs(p.x - tief.x) / Math.max(0.03, (t - tief.t) / 1000) && hoch > rein * 1.4 && (vor > weg * 0.35 || p.y > g.y + 0.07)) art = "aufwaerts";
    else if (weite > weg && hinaus > vmin && ab.y > -0.7 * weite) {
      const seitlich = innen(ab);                                    // positiv: über die Mitte
      if (ab.y > 0.75 * weite && vor < weg * 0.5) art = null;        // Arme heben ist kein Schlag
      else if (rein > weg && rein > vor && seitlich > 0.03) art = "haken";
      else if (vor > weg * 0.45 || Math.abs(seitlich) > weg) art = "gerade";
    }
    if (!art) return null;
    h.bereit = false; h.seit = t; h.art = art; h.spitze = weite; h.spitzeTempo = tempo;
    return { hand, art, klar: weite / weg, kraft: klemm(tempo / this.werte.spitze[hand] + 0.25, 0.6, 1.4) };
  }

  // Werte des letzten abgeschlossenen Schlags, zum Einmessen
  letzteProbe(hand) { const f = this.hand[hand].fertig; this.hand[hand].fertig = null; return f ?? null; }
}

// MediaPipe-Punkte in das kurze Format bringen
export const kurz = l => l?.map(p => ({ x: p.x, y: p.y, z: p.z, v: p.visibility ?? 1 })) ?? null;
