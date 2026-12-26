// Bewegungserkennung: macht aus Körperpunkten Boxbewegungen.
// Reine Rechnung ohne Kamera und ohne Browser, deshalb auch im Test nutzbar.
//
// Eingabe je Bild (MediaPipe Pose, ungespiegelt):
//   lm = 33 Punkte im Bild (0 bis 1), wl = dieselben 33 Punkte in Metern um die Hüfte
// Ausgabe:
//   n     Neigung: -1 weit zurückgelehnt, 0 aufrecht, 1 weit nach vorn
//   x     Kopf seitlich: -1 links, 1 rechts (aus Sicht der Person, nur für das Aussehen)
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
  wache: { L: { x: 0.15, y: 0.02, z: 0.24, e: -0.75 }, R: { x: -0.15, y: 0.02, z: 0.24, e: -0.75 } },   // e = Höhe des Ellbogens im Bild, in Schulterbreiten
  weg: { L: 0.15, R: 0.15 },      // so weit muss die Faust aus der Deckung (Meter)
  heben: { L: 0.32, R: 0.32 },    // oder so weit muss der Ellbogen steigen: bei einer Geraden zur Kamera das sicherste Zeichen
  tempo: { L: 0.85, R: 0.85 },    // und so schnell (Meter pro Sekunde)
  spitze: { L: 2, R: 2 },         // übliches Tempo beim Schlag, für die Kraft
  // So ändern sich die Merkmale bei voller Neigung (wird beim Einrichten durch eigene Werte ersetzt)
  // bei = Schulterbreite im Bild (Logarithmus), zu der die Werte gehören: von weiter weg wirkt dieselbe Bewegung kleiner
  vor: { schulter: 0.11, kopf: 0.10, groesse: 0.11, tiefe: 0.035, kinn: 0, bei: -1.66 },
  zurueck: { schulter: -0.10, kopf: -0.17, groesse: -0.14, tiefe: -0.025, kinn: 0, bei: -1.66 },
};
// So stark schwanken die Merkmale, ohne dass sich jemand neigt (Drehen, Schlagen, Messfehler)
const UNRUHE = { schulter: 0.035, kopf: 0.06, groesse: 0.03, tiefe: 0.024, kinn: 0.08 }, MERKMALE = Object.keys(UNRUHE);
const TOT = 0.16;                 // kleine Bewegungen zählen nicht als Neigung

export class Erkennung {
  constructor({ werte = null, neigung = 1, schlag = 1 } = {}) {
    this.werte = { ...structuredClone(STANDARD), ...structuredClone(werte ?? {}) };
    this.neigung = neigung;       // Empfindlichkeit Neigen, 1 = normal
    this.schlag = schlag;         // Empfindlichkeit Schläge, 1 = normal
    this.grund = null;            // Grundstellung: Merkmale im aufrechten Stand
    this.verlauf = [];
    this.g = { n: new Glaetter(2.2, 1.6), X: new Glaetter(2, 3) }; this.folgt = null; this.lange = 0;
    this.hand = { L: this.neueHand(), R: this.neueHand() };
    this.letzter = { L: -1e9, R: -1e9 };
    this.zustand = { sichtbar: false, haendeSichtbar: false, x: 0, n: 0, haendeHoch: false, breite: 0, kopf: null,
      deckung: { L: false, R: false }, haende: { L: { ...this.werte.wache.L }, R: { ...this.werte.wache.R } }, schlaege: [] };
  }
  neueHand() { return { verlauf: [], bereit: true, k: 0, drausen: null, spitze: 0, tempo: 0, seit: 0, gx: new Glaetter(3, 5), gy: new Glaetter(3, 5), gz: new Glaetter(2.2, 5) }; }

  // Mittel der letzten halben Sekunde
  mittel() {
    const neu = this.verlauf.filter(v => v.t > (this.verlauf.at(-1)?.t ?? 0) - 500);
    return neu.length < 3 ? null : Object.fromEntries([...MERKMALE, "X"].map(k => [k, median(neu.map(v => v[k]))]));
  }
  // Aktuelle Haltung als Grundstellung nehmen
  setzeGrund() { const m = this.mittel(); if (!m) return false; this.grund = m; this.lange = 0; return true; }
  // Eigene Neigung einmessen: richtung "vor" oder "zurueck". Falsch, wenn sich zu wenig geändert hat.
  setzeNeigung(richtung) {
    const m = this.mittel(), s = richtung === "vor" ? 1 : -1; if (!m || !this.grund) return false;
    const d = Object.fromEntries(MERKMALE.map(k => [k, m[k] - this.grund[k]]));
    if ((d.schulter + d.groesse) * s < 0.03) return false;
    for (const k of ["schulter", "kopf", "groesse", "tiefe"]) if (d[k] * s < 0) d[k] = 0;      // läuft ein Merkmal verkehrt herum, ist es bei dieser Kamera unbrauchbar
    this.werte[richtung] = { ...d, bei: this.grund.schulter }; return true;
  }
  // Wie viel der vollen Neigung in diese Richtung ist erreicht?
  anteil(m, voll) { let a = 0, b = 0; for (const k of MERKMALE) { const w = voll[k] / UNRUHE[k] ** 2; a += w * (m[k] - this.grund[k]); b += w * voll[k]; } return a / Math.max(b, 1e-6) / klemm(Math.exp(this.grund.schulter - voll.bei), 0.45, 1.8); }
  // Aktuelle Handhaltung als Deckung nehmen
  setzeWache() {
    for (const h of ["L", "R"]) {
      const v = this.hand[h].verlauf.slice(-20);
      if (v.length < 5) return false;
      this.werte.wache[h] = { x: median(v.map(p => p.x)), y: median(v.map(p => p.y)), z: median(v.map(p => p.z)), e: median(v.map(p => p.e)) };
    }
    return true;
  }
  // Schwellen aus Probeschlägen: proben = [{weite, tempo}]
  setzeSchlag(hand, proben) {
    if (!proben.length) return;
    const weite = median(proben.map(p => p.weite)), tempo = median(proben.map(p => p.tempo));
    this.werte.weg[hand] = klemm(weite * 0.5, 0.11, 0.24);
    this.werte.heben[hand] = klemm(median(proben.map(p => p.heben)) * 0.4, 0.2, 0.5);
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

    // --- Neigung: wer sich vorbeugt, wird im Bild größer, wer sich zurücklehnt, kleiner ---
    const bx = i => lm[i].x * seiten, by = i => lm[i].y;
    const mitte = { x: (bx(11) + bx(12)) / 2, y: (by(11) + by(12)) / 2 }, breit = laenge(bx(11) - bx(12), by(11) - by(12));
    // Dreht sich der Oberkörper ein, wirken die Schultern schmaler: das wird herausgerechnet
    const quer = laenge(wl[11].x - wl[12].x, wl[11].y - wl[12].y), gerade = klemm(quer / Math.max(0.05, laenge(quer, wl[11].z - wl[12].z)), 0.55, 1), schulter = Math.max(0.01, breit / gerade);
    const hals = laenge(bx(0) - mitte.x, by(0) - mitte.y);
    const roh = { schulter: Math.log(schulter), kopf: Math.log(Math.max(0.005, laenge(bx(7) - bx(8), by(7) - by(8)))), groesse: Math.log(Math.max(0.01, schulter + hals)), tiefe: -wl[0].z, kinn: (mitte.y - by(0)) / schulter };
    // Stark eingedreht oder mitten im Schlag ist die Messung unsicher: dann nur langsam folgen.
    const dt = this.folgt ? klemm((t - this.tNeu) / 1000, 0.001, 0.2) : 0; this.tNeu = t;
    const trauen = (gerade > 0.86 ? 1 : 0.2) * (t - Math.max(this.letzter.L, this.letzter.R) < 280 ? 0.35 : 1), f = this.folgt ? 1 - Math.exp(-dt * 26 * trauen) : 1;
    this.folgt ??= { ...roh }; for (const k of MERKMALE) this.folgt[k] += f * (roh[k] - this.folgt[k]);
    const X = this.g.X.filter((bx(0) - seiten / 2) / schulter * 0.36, t);
    this.verlauf.push({ t, ...this.folgt, X });
    if (this.verlauf.length > 60) this.verlauf.shift();
    z.breite = breit / seiten;
    z.kopf = { x: lm[0].x, y: lm[0].y };
    if (!this.grund && this.verlauf.length >= 10) this.setzeGrund();
    if (this.grund) {
      const vor = this.anteil(this.folgt, this.werte.vor), rueck = this.anteil(this.folgt, this.werte.zurueck), n = this.g.n.filter((vor > rueck ? vor : -rueck) * this.neigung, t);
      z.roh = n; z.n = klemm(Math.abs(n) < TOT ? 0 : (n - Math.sign(n) * TOT) / (0.9 - TOT), -1, 1);
      z.x = klemm(-(X - this.grund.X) / 0.22, -1, 1);
      // Wer langsam wandert oder lange in einer Haltung bleibt, bekommt dort eine neue Mitte
      this.lange = Math.abs(n) > 0.45 ? this.lange + dt : 0; const zieh = 1 - Math.exp(-dt / (this.lange > 3 ? 1.5 : Math.abs(n) < 0.45 ? 9 : 60));
      if (this.zieht !== false) for (const k of [...MERKMALE, "X"]) this.grund[k] += zieh * ((k === "X" ? X : this.folgt[k]) - this.grund[k]);
    }

    // --- Hände ---
    z.haendeSichtbar = lm[HG.L].v > 0.4 && lm[HG.R].v > 0.4 && lm[HG.L].y < 1.02 && lm[HG.R].y < 1.02;
    z.haendeHoch = [15, 16].every(i => lm[i].v > 0.4 && wl[i].y < wl[0].y - 0.1);
    const M = {}, funde = [];
    for (const [h, e] of [["L", 13], ["R", 14]]) M[h] = this.messeHand(h, lm, wl, t, (mitte.y - by(e)) / schulter);
    for (const [h, a] of [["L", "R"], ["R", "L"]]) { const f = M[h] && this.deute(h, M[h], M[a], t); if (f) funde.push(f); }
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

  // Wo ist die Hand, wie weit weg von der Deckung und wie schnell?
  messeHand(hand, lm, wl, t, ellbogen) {
    // Bezugspunkt ist die Mitte zwischen den Schultern: die ruhende Hand bleibt dann auch beim Eindrehen ruhig.
    const h = this.hand[hand], z = this.zustand, hg = wl[HG[hand]], g = this.werte.wache[hand];
    const sch = { x: (wl[11].x + wl[12].x) / 2, y: (wl[11].y + wl[12].y) / 2, z: (wl[11].z + wl[12].z) / 2 };
    if (lm[HG[hand]].v < 0.25) { z.deckung[hand] = false; h.k = 0; return null; }
    const p = { t, x: hg.x - sch.x, y: sch.y - hg.y, z: sch.z - hg.z, e: ellbogen };
    h.verlauf.push(p);
    while (h.verlauf.length && h.verlauf[0].t < t - 700) h.verlauf.shift();
    const aus = z.haende[hand];
    aus.x = h.gx.filter(p.x, t); aus.y = h.gy.filter(p.y, t); aus.z = h.gz.filter(p.z, t);

    // Tempo über etwa 80 ms, damit einzelnes Zittern nicht zählt
    let alt = h.verlauf[0];
    for (const v of h.verlauf) if (v.t <= t - 75) alt = v;
    const dt = Math.max(0.001, (t - alt.t) / 1000);
    const ab = { x: p.x - g.x, y: p.y - g.y, z: p.z - g.z }, weite = laenge(ab.x, ab.y, ab.z), v = { x: (p.x - alt.x) / dt, y: (p.y - alt.y) / dt, z: (p.z - alt.z) / dt };

    // Deckung: Hand nahe am Kinn oder da, wo sie beim Einrichten war
    const amKopf = laenge(hg.x - wl[0].x, hg.y - wl[0].y) < 0.26 && p.y > -0.14;
    z.deckung[hand] = (weite < 0.13 || amKopf) && t - this.letzter[hand] > 220 && p.y > g.y - 0.14;
    const heben = (p.e - g.e) / (this.werte.heben[hand] / this.schlag), weg = this.werte.weg[hand] / this.schlag;
    h.weite = weite; h.tempo = laenge(v.x, v.y, v.z); h.k = Math.max(weite / weg, heben);
    return { p, g, ab, v, weite, weg, heben, vHeben: (p.e - alt.e) / dt, tempo: h.tempo, hinaus: (v.x * ab.x + v.y * ab.y + v.z * ab.z) / Math.max(weite, 0.01), neu: dt < 0.03 };
  }

  // Ist das gerade ein Schlag, und welcher?
  deute(hand, m, andere, t) {
    const h = this.hand[hand], o = this.hand[hand === "L" ? "R" : "L"], { p, g, ab, v, weite, weg, heben, vHeben, tempo, hinaus } = m, vmin = this.werte.tempo[hand] / this.schlag;
    if (m.neu) return null;
    if (!h.bereit) {
      h.hoch = Math.max(h.hoch, heben); h.spitze = Math.max(h.spitze, weite); h.spitzeTempo = Math.max(h.spitzeTempo, tempo); h.spitzeHeben = Math.max(h.spitzeHeben, p.e - g.e);
      const zurueck = hinaus < -0.3 * vmin && weite < 0.75 * h.spitze;
      if (t - h.seit > (h.art === "aufwaerts" ? 280 : 170) && (weite < weg * 0.7 && heben < 0.7 || zurueck || heben < 0.55 * h.hoch && vHeben < -1)) { h.bereit = true; h.fertig = { weite: h.spitze, tempo: h.spitzeTempo, heben: h.spitzeHeben }; h.zu = t; }
      return null;
    }
    if (t - (h.zu ?? -1e9) < 60) return null;

    // Woher kommt die Faust? Tiefster und äußerster Punkt der letzten 450 ms.
    const innen = q => (hand === "L" ? -q.x : q.x);
    let tief = p, aussen = p;
    for (const q of h.verlauf) if (q.t > t - 450 && q.t >= (h.zu ?? 0)) { if (q.y < tief.y) tief = q; if (innen(q) < innen(aussen)) aussen = q; }
    const raus = innen(g) - innen(aussen), rein = innen(p) - innen(aussen), hoch = p.y - tief.y, unten = g.y - tief.y, vor = ab.z;
    const vRein = rein / Math.max(0.03, (t - aussen.t) / 1000), vHoch = hoch / Math.max(0.03, (t - tief.t) / 1000);
    if (weite < weg * 0.8) h.drausen = null; else h.drausen ??= t;

    let art = null;
    // Von der Seite: Faust war deutlich außen und kommt schnell zur Mitte
    if (raus > 0.10 && rein > weg && vRein > vmin && tempo > vmin && innen(ab) > 0 && rein > hoch * 0.55 && p.y > g.y - 0.3) art = "haken";
    // Von unten: Faust war deutlich unter der Deckung und steigt schnell
    else if (unten > 0.11 && hoch > Math.max(0.17, weg) && vHoch > vmin && tempo > vmin && hoch > rein * 1.1 && (ab.y > 0.02 || vor > 0.05 && p.y > g.y - 0.16)) art = "aufwaerts";
    else if (weite > weg && (hinaus > vmin || weite > 1.5 * weg && hinaus > 0.3 * vmin) || heben > 1 && vHeben > 1.1) {
      // Faust ist noch außen oder unten: abwarten, was daraus wird
      const holtAus = innen(ab) < -0.08 || raus > 0.10 && t - aussen.t < 260, sinkt = ab.y < -0.06 && (ab.y < -0.5 * weite || v.y < -0.6 * tempo), steigt = unten > 0.11 && v.y > 0.5 * tempo && ab.y < 0.05;
      // Beide Arme gehen hoch: das ist das Handzeichen und kein Schlag
      const beide = ab.y > 0.6 * weite && andere && andere.ab.y > 0.13;
      // Streckt sich der Arm zur Kamera, steigt der Ellbogen auf Schulterhöhe. Das zählt nur, wenn nicht die andere Hand der Grund ist.
      const steil = heben > 1 && vHeben > 1.1 && ab.y > -0.08 && (o.k < 0.7 * heben || !o.bereit && heben > 1.5 && o.k < heben);
      const nachVorn = vor > weg * 0.45 && innen(ab) > -0.75 * weite, quer = innen(ab) > weg && vor > -0.05;
      // Seitlich hinaus und dort geblieben: kein Ausholen, sondern eine Gerade von jemandem, der schräg zur Kamera steht
      const schraeg = h.drausen !== null && t - h.drausen > 130 && weite > 1.5 * weg && vor > 0.07 && ab.y > -0.1;
      if (!sinkt && !steigt && !beide && (!holtAus && (steil || weite > weg && (nachVorn || quer)) || schraeg)) art = "gerade";
    }
    if (!art) return null;
    h.bereit = false; h.seit = t; h.art = art; h.spitze = weite; h.spitzeTempo = tempo; h.spitzeHeben = p.e - g.e; h.hoch = Math.max(heben, 1);
    return { hand, art, klar: Math.max(weite / weg, heben), kraft: klemm(tempo / this.werte.spitze[hand] + 0.25, 0.6, 1.4) };
  }

  // Werte des letzten abgeschlossenen Schlags, zum Einmessen
  letzteProbe(hand) { const f = this.hand[hand].fertig; this.hand[hand].fertig = null; return f ?? null; }
}

// MediaPipe-Punkte in das kurze Format bringen
export const kurz = l => l?.map(p => ({ x: p.x, y: p.y, z: p.z, v: p.visibility ?? 1 })) ?? null;
