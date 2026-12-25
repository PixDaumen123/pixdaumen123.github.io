// Boxring, Gegnerfigur und eigene Handschuhe in 3D.
import * as T from "../lib/three.min.js";
import { klemm } from "./erkennung.js";
import { REGELN } from "./kampf.js";

const V = (x, y, z) => new T.Vector3(x, y, z), OBEN = V(0, 1, 0), VORN = V(0, 0, 1);
const glatt = u => u * u * (3 - 2 * u), misch = (a, b, k) => a + (b - a) * k;
const stoff = (farbe, rau = 0.75) => new T.MeshStandardMaterial({ color: farbe, roughness: rau });
const netz = (form, mat, schatten = true) => { const m = new T.Mesh(form, mat); m.castShadow = schatten; return m; };

// Zylinder der Länge 1 zwischen zwei Punkte legen
const _d = V(0, 0, 0);
function spanne(m, a, b) { _d.subVectors(b, a); const l = Math.max(0.001, _d.length()); m.position.addVectors(a, b).multiplyScalar(0.5); m.scale.y = l; m.quaternion.setFromUnitVectors(OBEN, _d.divideScalar(l)); }
// Zweiteiliger Arm (oder Bein): liefert Gelenk und erreichbares Ende
const _r = V(0, 0, 0), _q = V(0, 0, 0);
function beuge(s, h, l1, l2, pol, gelenk, ende) {
  _r.subVectors(h, s); const d = klemm(_r.length(), 0.08, l1 + l2 - 0.004); _r.normalize();
  const a = (l1 * l1 - l2 * l2 + d * d) / (2 * d), hoch = Math.sqrt(Math.max(0, l1 * l1 - a * a));
  _q.copy(pol).addScaledVector(_r, -pol.dot(_r)).normalize();
  gelenk.copy(s).addScaledVector(_r, a).addScaledVector(_q, hoch); ende.copy(s).addScaledVector(_r, d);
}

// ---------- Gesichter ----------
const B = 256, H = 320;
const leinwand = (b, h) => { const c = document.createElement("canvas"); c.width = b; c.height = h; return c; };
const alsTextur = c => { const t = new T.CanvasTexture(c); t.colorSpace = T.SRGBColorSpace; t.anisotropy = 4; return t; };

function gemaltesGesicht(p, getroffen) {
  const c = leinwand(B, H), g = c.getContext("2d");
  g.fillStyle = p.haut; g.fillRect(0, 0, B, H);
  const schatten = g.createLinearGradient(0, 40, 0, H); schatten.addColorStop(0, "rgba(0,0,0,.10)"); schatten.addColorStop(0.35, "rgba(0,0,0,0)"); schatten.addColorStop(1, "rgba(40,0,0,.16)"); g.fillStyle = schatten; g.fillRect(0, 0, B, H);
  g.fillStyle = "rgba(200,40,30,.16)"; for (const x of [62, 194]) { g.beginPath(); g.ellipse(x, 190, 30, 22, 0, 0, 7); g.fill(); }
  g.lineCap = "round"; g.lineJoin = "round";
  for (const s of [-1, 1]) {
    const x = 128 + s * 46, y = 138;
    if (getroffen) { g.strokeStyle = "#1a1210"; g.lineWidth = 9; g.beginPath(); g.moveTo(x + s * 20, y - 14); g.lineTo(x - s * 14, y); g.lineTo(x + s * 20, y + 14); g.stroke(); }
    else {
      g.fillStyle = "#fff"; g.beginPath(); g.ellipse(x, y, 23, p.mund === "grimmig" ? 12 : 16, 0, 0, 7); g.fill();
      g.fillStyle = "#1a1210"; g.beginPath(); g.arc(x - s * 3, y + 1, 10, 0, 7); g.fill();
      g.fillStyle = "#fff"; g.beginPath(); g.arc(x - s * 3 + 4, y - 3, 3.2, 0, 7); g.fill();
    }
    g.strokeStyle = p.haar; g.lineWidth = 13; g.beginPath();
    const n = getroffen ? -10 : p.mund === "froh" ? 3 : p.mund === "ernst" ? 6 : 14;
    g.moveTo(x + s * 27, y - 32 - n * 0.3); g.lineTo(x - s * 21, y - 32 + n); g.stroke();
  }
  g.strokeStyle = "rgba(60,20,10,.38)"; g.lineWidth = 7; g.beginPath(); g.moveTo(121, 150); g.quadraticCurveTo(108, 194, 118, 200); g.quadraticCurveTo(128, 207, 142, 199); g.stroke();
  if (p.mund === "grimmig") { g.fillStyle = "rgba(10,8,8,.34)"; g.beginPath(); g.ellipse(128, 262, 74, 56, 0, 0, 7); g.fill(); }
  g.fillStyle = "#4a1512"; g.strokeStyle = "#4a1512"; g.lineWidth = 8;
  if (getroffen) { g.beginPath(); g.ellipse(128, 246, 24, 20, 0, 0, 7); g.fill(); g.fillStyle = "#f7f4ea"; g.fillRect(110, 230, 36, 9); }
  else if (p.mund === "froh") { g.beginPath(); g.moveTo(92, 232); g.quadraticCurveTo(128, 274, 164, 232); g.closePath(); g.fill(); g.save(); g.clip(); g.fillStyle = "#f7f4ea"; g.fillRect(90, 230, 76, 13); g.restore(); }
  else if (p.mund === "ernst") { g.beginPath(); g.moveTo(100, 242); g.lineTo(156, 238); g.stroke(); }
  else { g.beginPath(); g.moveTo(96, 250); g.quadraticCurveTo(128, 230, 160, 250); g.stroke(); }
  return c;
}
// Selfie: Ränder laufen in den Hautton aus, den wir aus dem Bild nehmen
function fotoGesicht(bild) {
  const c = leinwand(B, H), g = c.getContext("2d", { willReadFrequently: true }), k = Math.max(B / bild.width, H / bild.height);
  g.drawImage(bild, (B - bild.width * k) / 2, (H - bild.height * k) / 2, bild.width * k, bild.height * k);
  const d = g.getImageData(60, 160, 136, 60).data; let r = 0, gr = 0, b = 0; const n = d.length / 4;
  for (let i = 0; i < d.length; i += 4) { r += d[i]; gr += d[i + 1]; b += d[i + 2]; }
  // Nur übernehmen, wenn es wirklich nach Haut aussieht (nicht nach T-Shirt oder Handschuh)
  const haut = !(r > gr * 1.04 && gr > b * 0.92 && r / n > 45) ? null : `rgb(${Math.round(r / n)},${Math.round(gr / n)},${Math.round(b / n)})`;
  const e = g.getImageData(98, 0, 60, 14).data, m = [0, 0, 0]; for (let i = 0; i < e.length; i += 4) for (let j = 0; j < 3; j++) m[j] += e[i + j] / (e.length / 4);
  return { c, haut, haar: `rgb(${m.map(Math.round).join(",")})` };
}

function boxhandschuh(farbe) {
  const g = new T.Group(), leder = stoff(farbe, 0.42), weiss = stoff("#F4F4EE", 0.8);
  const faust = netz(new T.SphereGeometry(0.078, 20, 16), leder); faust.scale.set(1, 0.92, 1.18); faust.position.z = 0.045;
  const daumen = netz(new T.CapsuleGeometry(0.026, 0.05, 6, 10), leder); daumen.rotation.x = Math.PI / 2; daumen.position.set(0.062, 0.022, 0.035); daumen.name = "daumen";
  const bund = netz(new T.CylinderGeometry(0.056, 0.05, 0.075, 18), leder); bund.rotation.x = Math.PI / 2; bund.position.z = -0.055;
  const band = netz(new T.CylinderGeometry(0.058, 0.058, 0.026, 18), weiss); band.rotation.x = Math.PI / 2; band.position.z = -0.06;
  g.add(faust, daumen, bund, band); g.leder = leder;
  return g;
}

// Bewegung eines Schlags: Zusatz zur Handhaltung. v = nach vorn, h = hoch, q = nach außen, m = zur Mitte
function schlagkurve(art, u) {
  const raus = u < 0.4 ? glatt(u / 0.4) : 1 - glatt((u - 0.4) / 0.6), bogen = u < 0.4 ? Math.sin(Math.PI * u / 0.4) : 0;
  if (art === "haken") return { v: 0.3 * raus, h: 0.03 * raus, q: 0.24 * bogen, m: 0.2 * raus, dreh: raus };
  if (art === "aufwaerts") return { v: 0.27 * raus, h: 0.12 * raus - 0.26 * bogen, q: 0, m: 0.06 * raus, dreh: 0.6 * raus };
  return { v: 0.42 * raus, h: 0.03 * raus, q: 0, m: 0.1 * raus, dreh: 0.75 * raus };
}

// ---------- Die Gegnerfigur ----------
class Figur {
  constructor(profil) {
    this.p = profil; this.wurzel = new T.Group(); this.kippe = new T.Group(); this.wurzel.add(this.kippe);
    let gesicht, gesichtAu, haut = profil.haut;
    if (profil.foto) { const f = fotoGesicht(profil.foto); haut = f.haut ?? haut; profil.haar = f.haar; gesicht = gesichtAu = alsTextur(f.c); }
    else { gesicht = alsTextur(gemaltesGesicht(profil, false)); gesichtAu = alsTextur(gemaltesGesicht(profil, true)); }
    Object.assign(this, { gesicht, gesichtAu });
    const hautM = stoff(haut, 0.7), hose = stoff(profil.farbe, 0.65), weiss = stoff("#F3F3EC", 0.75), dunkel = stoff("#1B2B33", 0.6);

    // Rumpf: Ursprung an der Hüfte
    const r = this.rumpf = new T.Group(); this.kippe.add(r);
    const form = (pkte, tiefe, mat) => { const m = netz(new T.LatheGeometry(pkte.map(([x, y]) => new T.Vector2(x, y)), 28), mat); m.scale.z = tiefe; return m; };
    r.add(form([[0.001, -0.06], [0.15, -0.04], [0.146, 0.08], [0.158, 0.2], [0.185, 0.34], [0.176, 0.44], [0.12, 0.5], [0.062, 0.525], [0.001, 0.53]], 0.66, weiss));
    r.add(form([[0.162, -0.16], [0.166, -0.05], [0.158, 0.06]], 0.76, hose)); r.add(form([[0.16, 0.035], [0.163, 0.05], [0.16, 0.085]], 0.78, weiss));
    const hals = netz(new T.CylinderGeometry(0.052, 0.062, 0.14, 16), hautM); hals.position.set(0, 0.56, 0.005); r.add(hals);

    // Kopf mit Kopfschutz; die Öffnung vorn zeigt das Gesicht
    const k = this.kopf = new T.Group(); k.position.set(0, 0.6, 0.015); r.add(k);
    const schaedel = new T.Group(); schaedel.position.y = 0.105; k.add(schaedel); schaedel.scale.set(0.94, 1.16, 1.02);
    schaedel.add(netz(new T.SphereGeometry(0.112, 28, 22), hautM));
    const flaeche = new T.SphereGeometry(0.1155, 40, 40, 0, Math.PI), pos = flaeche.attributes.position, uv = flaeche.attributes.uv;
    for (let i = 0; i < pos.count; i++) uv.setXY(i, klemm(pos.getX(i) / 0.19 + 0.5, 0, 1), klemm((pos.getY(i) + 0.006) / 0.205 + 0.5, 0, 1));
    this.gesichtM = new T.MeshStandardMaterial({ map: gesicht, roughness: 0.75 }); schaedel.add(netz(flaeche, this.gesichtM, false));
    const oeffnung = (x, y) => (x / 0.082) ** 2 + ((y + 0.004) / 0.092) ** 2;
    const schale = new T.SphereGeometry(0.133, 64, 48), idx = schale.index.array, sp = schale.attributes.position, behalten = [];
    for (let i = 0; i < idx.length; i += 3) { let innen = 0; for (let j = 0; j < 3; j++) { const n = idx[i + j]; if (sp.getZ(n) > 0 && oeffnung(sp.getX(n), sp.getY(n)) < 1.05) innen++; } for (let j = 0; j < 3; j++) { const n = idx[i + j]; if (sp.getY(n) > 0 && (sp.getX(n) / 0.074) ** 2 + ((sp.getZ(n) + 0.012) / 0.078) ** 2 < 1.05) innen++; } if (innen < 1) behalten.push(idx[i], idx[i + 1], idx[i + 2]); }
    schale.setIndex(behalten); const helm = stoff(profil.farbe, 0.5); helm.side = T.DoubleSide; schaedel.add(netz(schale, helm));
    const rand = []; for (let i = 0; i < 40; i++) { const w = i / 40 * Math.PI * 2, x = Math.cos(w) * 0.084, y = Math.sin(w) * 0.094 - 0.004; rand.push(V(x, y, Math.sqrt(Math.max(0, 0.129 ** 2 - x * x - y * y)))); }
    schaedel.add(netz(new T.TubeGeometry(new T.CatmullRomCurve3(rand, true), 80, 0.0125, 10, true), helm));

    const oben = []; for (let i = 0; i < 36; i++) { const w = i / 36 * Math.PI * 2, x = Math.cos(w) * 0.076, z = Math.sin(w) * 0.08 - 0.012; oben.push(V(x, Math.sqrt(Math.max(0, 0.13 ** 2 - x * x - z * z)), z)); }
    schaedel.add(netz(new T.TubeGeometry(new T.CatmullRomCurve3(oben, true), 60, 0.011, 8, true), helm));
    const schopf = netz(new T.SphereGeometry(0.121, 28, 14, 0, Math.PI * 2, 0, 0.8), stoff(profil.haar ?? "#3A2A20", 0.95)); schaedel.add(schopf);
    for (const v of [-1, 1]) { const ohr = netz(new T.CylinderGeometry(0.036, 0.04, 0.02, 20), weiss); ohr.rotation.z = Math.PI / 2; ohr.position.set(v * 0.131, 0.0, -0.012); schaedel.add(ohr); }

    // Arme und Beine
    const glied = (o, u, mat) => { const m = netz(new T.CylinderGeometry(o, u, 1, 14), mat); this.kippe.add(m); return m; }, kugel = (rad, mat) => { const m = netz(new T.SphereGeometry(rad, 16, 12), mat); this.kippe.add(m); return m; };
    this.arm = {}; this.bein = {};
    for (const [h, s] of [["L", 1], ["R", -1]]) {
      const hs = boxhandschuh(profil.farbe); if (s > 0) hs.getObjectByName("daumen").position.x *= -1; this.kippe.add(hs);
      this.arm[h] = { s, ober: glied(0.057, 0.045, hautM), unter: glied(0.045, 0.035, hautM), schulter: kugel(0.066, hautM), elle: kugel(0.047, hautM), handschuh: hs, S: V(0, 0, 0), E: V(0, 0, 0), H: V(0, 0, 0), ziel: V(0, 0, 0), ab: V(0, 0, 0), soll: V(0, 0, 0), schlag: null, aushol: null };
      const schuh = netz(new T.CapsuleGeometry(0.05, 0.13, 6, 12), dunkel); schuh.rotation.x = Math.PI / 2; this.kippe.add(schuh);
      this.bein[h] = { s, ober: glied(0.092, 0.06, hautM), hose: glied(0.098, 0.112, hose), unter: glied(0.06, 0.042, hautM), knie: kugel(0.061, hautM), schaft: glied(0.056, 0.05, dunkel), schuh, fuss: h === "L" ? V(0.15, 0.09, 0.16) : V(-0.17, 0.09, -0.16), S: V(0, 0, 0), K: V(0, 0, 0), F: V(0, 0, 0) };
    }
    this.z = { x: 0, z: 0, duck: 0 }; this.offen = { L: 0, R: 0 }; this.uhr = Math.random() * 9; this.stoss = V(0, 0, 0); this.au = 0; this.boden = 0; this.jubel = 0; this.liegt = false; this.jubelt = false; this.dreh = 0;
  }
  // zustand = {x, z, duck, deckung}, haende = Abweichung von der Deckung je Hand (nur bei echten Menschen)
  setze(zustand, haende) {
    this.soll = zustand;
    for (const h of ["L", "R"]) { const a = this.arm[h], q = haende?.[h]; if (q) a.soll.set(klemm(q.x, -0.6, 0.6) * 1.25, klemm(q.y, -0.7, 0.7) * 1.25, klemm(q.z, -0.4, 0.4) * 1.1); else a.soll.set(zustand.deckung?.[h] ? 0 : a.s * 0.045, zustand.deckung?.[h] ? 0 : -0.085, zustand.deckung?.[h] ? 0 : 0.06); }
  }
  schlage(hand, art, dauer = 0.36) { this.arm[hand].schlag = { art, t: 0, dauer }; this.arm[hand].aushol = null; }
  holeAus(hand, art, dauer) { this.arm[hand].aushol = { art, t: 0, dauer }; }
  brichAb() { this.arm.L.aushol = this.arm.R.aushol = null; }
  getroffen(hand, art, staerke) { const k = klemm(staerke / 8, 0.25, 1.3); this.stoss.x += (art === "haken" ? (hand === "L" ? 1 : -1) : 0.15 * (hand === "L" ? 1 : -1)) * k; this.stoss.y += (art === "aufwaerts" ? 1 : 0.2) * k; this.stoss.z += k; this.au = 0.35 + 0.15 * k; }

  zeichne(dt) {
    this.uhr += dt; const z = this.z, soll = this.soll ?? z, k = 1 - Math.exp(-dt * 14);
    z.x += k * (soll.x - z.x); z.z += k * (soll.z - z.z); z.duck += k * (soll.duck - z.duck);
    this.stoss.multiplyScalar(Math.exp(-dt * 7)); this.au -= dt;
    this.boden = klemm(this.boden + (this.liegt ? dt / 0.85 : -dt / 0.6), 0, 1); this.jubel = klemm(this.jubel + (this.jubelt ? dt * 3 : -dt * 3), 0, 1);
    const map = this.au > 0 || this.liegt ? this.gesichtAu : this.gesicht; if (this.gesichtM.map !== map) this.gesichtM.map = map;
    this.gesichtM.color.set(this.au > 0 && this.p.foto ? "#ffc9c0" : "#ffffff");

    const wipp = Math.sin(this.uhr * 5.2) * 0.012 * (1 - this.boden), st = this.stoss;
    this.wurzel.position.set(-z.x * 0.24, 0, z.z * REGELN.schritt);
    const fall = glatt(this.boden); this.kippe.rotation.set(-fall * 1.5, 0, fall * 0.25); this.kippe.position.set(0, fall * 0.1, -fall * 0.35);

    let dreh = 0;
    for (const h of ["L", "R"]) {
      const a = this.arm[h]; a.kurve = null;
      if (a.schlag) { a.schlag.t += dt; const u = a.schlag.t / a.schlag.dauer; if (u >= 1) a.schlag = null; else { a.kurve = schlagkurve(a.schlag.art, u); dreh -= a.s * a.kurve.dreh * 0.42; } }
      if (a.aushol) { a.aushol.t += dt; if (a.aushol.t > a.aushol.dauer + 0.25) a.aushol = null; else dreh += a.s * 0.28 * glatt(klemm(a.aushol.t / Math.min(0.28, a.aushol.dauer), 0, 1)); }
    }
    const satz = Math.max(this.arm.L.kurve?.v ?? 0, this.arm.R.kurve?.v ?? 0); this.wurzel.position.z += satz * 0.8;   // Schritt in den Schlag hinein
    this.dreh += (1 - Math.exp(-dt * 22)) * (dreh - this.dreh);
    const huefte = 0.93 - z.duck * 0.3 + wipp;
    this.rumpf.position.set(0, huefte, -z.duck * 0.05 - st.z * 0.03);
    this.rumpf.rotation.set(0.1 + z.duck * 0.34 - st.z * 0.13 - st.y * 0.06, -0.3 + this.dreh + st.x * 0.12, z.x * 0.22 - st.x * 0.05);
    this.kopf.rotation.set(-0.1 - z.duck * 0.24 - st.z * 0.2 - st.y * 0.32, 0.26 - this.dreh * 0.7 + st.x * 0.5, -z.x * 0.14 - st.x * 0.12);
    this.rumpf.updateMatrix();

    for (const h of ["L", "R"]) {
      const a = this.arm[h], s = a.s;
      a.ab.lerp(a.soll, 1 - Math.exp(-dt * 18));
      a.S.set(s * 0.19, 0.445, 0).applyMatrix4(this.rumpf.matrix);
      const n = a.ziel.set(s * 0.14, huefte + 0.525 - z.duck * 0.04, 0.27 + z.duck * 0.12); n.x += Math.sin(z.x * 0.22) * -0.5 * 0.5; n.add(a.ab);
      if (a.kurve) { const c = a.kurve; n.z += c.v; n.y += c.h; n.x += s * (c.q - c.m); }
      if (a.aushol) { const u = glatt(klemm(a.aushol.t / Math.min(0.28, a.aushol.dauer), 0, 1)), art = a.aushol.art; n.z -= 0.17 * u; n.y -= (art === "aufwaerts" ? 0.3 : 0.05) * u; n.x += s * (art === "haken" ? 0.24 : 0.09) * u; }
      if (this.jubel) { const u = glatt(this.jubel); n.lerp(_q.set(s * 0.34, huefte + 1.04 + Math.sin(this.uhr * 9 + s) * 0.03, 0.06), u); }
      if (this.boden) n.lerp(_q.set(s * 0.55, huefte + 0.35, 0.05), fall);
      _d.set(s * 0.75, -1, -0.25);
      beuge(a.S, a.ziel, 0.285, 0.27, _pol.copy(_d), a.E, a.H);
      spanne(a.ober, a.E, a.S); spanne(a.unter, a.H, a.E); a.schulter.position.copy(a.S); a.elle.position.copy(a.E);
      a.handschuh.position.copy(a.H); a.handschuh.quaternion.setFromUnitVectors(VORN, _d.subVectors(a.H, a.E).normalize());
      const reiz = a.aushol ? glatt(klemm(a.aushol.t / a.aushol.dauer, 0, 1)) : 0; a.handschuh.scale.setScalar(1.02 + reiz * 0.28); a.handschuh.leder.emissive.set(this.p.farbe).multiplyScalar(reiz * 0.75);

      const b = this.bein[h];
      b.S.set(s * 0.085, -0.05, 0).applyMatrix4(this.rumpf.matrix); b.F.copy(b.fuss); b.F.y += Math.max(0, Math.sin(this.uhr * 5.2 + s)) * 0.012;
      beuge(b.S, b.F, 0.43, 0.43, _pol.set(s * 0.25, 0, 1), b.K, _e); b.F.copy(_e);
      spanne(b.ober, b.K, b.S); _d.lerpVectors(b.S, b.K, 0.62); _e.copy(_d); spanne(b.hose, _e, b.S); spanne(b.unter, b.F, b.K); b.knie.position.copy(b.K);
      _e.lerpVectors(b.F, b.K, 0.36); _e2.copy(_e); spanne(b.schaft, b.F, _e2); b.schuh.position.set(b.F.x, b.F.y - 0.04, b.F.z + 0.05);
    }
  }
  kopfOrt(v) { return v.set(0, 0.7, 0.1).applyMatrix4(this.rumpf.matrix).applyMatrix4(this.wurzel.matrixWorld); }
  weg() { this.wurzel.removeFromParent(); this.wurzel.traverse(o => { o.geometry?.dispose(); o.material?.dispose?.(); }); this.gesicht.dispose(); this.gesichtAu.dispose(); }
}
const _pol = V(0, 0, 0), _e = V(0, 0, 0), _e2 = V(0, 0, 0);

// ---------- Meine Handschuhe, fest an der Kamera ----------
class Haende {
  constructor(farbe, haut) {
    this.g = new T.Group(); this.arm = {}; const hautM = this.hautM = stoff(haut, 0.7);
    for (const [h, s] of [["L", -1], ["R", 1]]) {
      const hs = boxhandschuh(farbe); hs.scale.setScalar(0.98); if (s > 0) hs.getObjectByName("daumen").position.x *= -1;
      const unter = netz(new T.CylinderGeometry(0.038, 0.055, 1, 16), hautM, false); hs.traverse(o => { o.castShadow = false; }); this.g.add(hs, unter);
      this.arm[h] = { s, hs, unter, ab: V(0, 0, 0), soll: V(0, 0, 0), ort: V(0, 0, 0), elle: V(s * 0.4, -0.7, -0.22), schlag: null, block: 0 };
    }
  }
  setze(haende) { for (const h of ["L", "R"]) { const q = haende?.[h]; if (q) this.arm[h].soll.set(klemm(-q.x, -0.4, 0.4), klemm(q.y, -0.45, 0.4), klemm(-q.z * 0.8, -0.3, 0.2)); } }
  schlage(hand, art) { this.arm[hand].schlag = { art, t: 0, dauer: 0.34 }; }
  zeichne(dt, hochkant) {
    for (const h of ["L", "R"]) {
      const a = this.arm[h]; a.ab.lerp(a.soll, 1 - Math.exp(-dt * 20)); a.block = Math.max(0, a.block - dt * 4);
      const o = a.ort.set(a.s * (hochkant ? 0.15 : 0.29), -0.325, -0.72).add(a.ab);
      if (a.schlag) { a.schlag.t += dt; const u = a.schlag.t / a.schlag.dauer; if (u >= 1) a.schlag = null; else { const c = schlagkurve(a.schlag.art, u); o.z -= c.v * 1.5; o.y += c.h + c.v * 0.98; o.x += a.s * (c.q * 1.5 - c.m - c.v * 0.42); } }
      o.z += a.block * 0.06; o.x = klemm(o.x, -0.6, 0.6);
      a.hs.position.copy(o); _d.subVectors(o, a.elle).normalize(); a.hs.quaternion.setFromUnitVectors(VORN, _d); _e.copy(o).addScaledVector(_d, -0.06); spanne(a.unter, a.elle, _e); 
    }
  }
}

// ---------- Halle und Ring ----------
function halle(szene, fein) {
  const wand = leinwand(2048, 768), g = wand.getContext("2d");
  g.fillStyle = "#D6E2D8"; g.fillRect(0, 0, 2048, 768);
  g.fillStyle = "#1E4A41"; g.fillRect(0, 540, 2048, 228); g.fillStyle = "#F2F5EC"; g.fillRect(0, 528, 2048, 12);
  g.strokeStyle = "rgba(255,255,255,.10)"; g.lineWidth = 3; for (let y = 568; y < 768; y += 34) { g.beginPath(); g.moveTo(0, y); g.lineTo(2048, y); g.stroke(); } for (let x = 0; x < 2048; x += 68) { g.beginPath(); g.moveTo(x, 540); g.lineTo(x, 768); g.stroke(); }
  const wt = alsTextur(wand), hinten = netz(new T.PlaneGeometry(15, 5.625), new T.MeshBasicMaterial({ map: wt }), false); hinten.position.set(0, 1.85, -5.4); szene.add(hinten);
  // Schriftzug an der Wand, nur im Kampf zu sehen
  const zug = leinwand(1536, 256), q = zug.getContext("2d"); q.fillStyle = "#B3C8BA"; q.font = "150px 'Bowlby One'"; q.textAlign = "center"; q.fillText("Schattenboxer", 768, 190);
  const schriftzug = netz(new T.PlaneGeometry(11.25, 1.875), new T.MeshBasicMaterial({ map: alsTextur(zug), transparent: true }), false); schriftzug.position.set(0, 1.65, -5.38); szene.add(schriftzug);
  const seite = leinwand(1024, 384), s = seite.getContext("2d"); s.fillStyle = "#CBD9CF"; s.fillRect(0, 0, 1024, 384); s.fillStyle = "#1A4139"; s.fillRect(0, 270, 1024, 114); s.fillStyle = "#E8EDE2"; s.fillRect(0, 264, 1024, 6);
  const st = new T.MeshBasicMaterial({ map: alsTextur(seite) }); for (const v of [-1, 1]) { const w = netz(new T.PlaneGeometry(15, 5.625), st, false); w.position.set(v * 7.5, 1.85, 2); w.rotation.y = -v * Math.PI / 2; szene.add(w); }
  const decke = netz(new T.PlaneGeometry(15, 15), new T.MeshLambertMaterial({ color: "#F1F4EC" }), false); decke.rotation.x = Math.PI / 2; decke.position.set(0, 4.66, 2); szene.add(decke);
  // Fenster hoch oben: Tageslicht
  const glas = new T.MeshBasicMaterial({ color: "#FBFFFA" }), rahmen = stoff("#5D7A70", 0.8);
  for (const x of [-5, 0, 5]) { const f = netz(new T.PlaneGeometry(3.1, 0.92), glas, false); f.position.set(x, 3.86, -5.36); szene.add(f); for (const [b, h, dx, dy] of [[3.24, 0.07, 0, 0.48], [3.24, 0.07, 0, -0.48], [0.07, 1, -1.58, 0], [0.07, 1, 1.58, 0], [0.05, 0.95, -0.52, 0], [0.05, 0.95, 0.52, 0]]) { const l = netz(new T.BoxGeometry(b, h, 0.06), rahmen, false); l.position.set(x + dx, 3.86 + dy, -5.33); szene.add(l); } }
  const boden = netz(new T.PlaneGeometry(15, 15), new T.MeshLambertMaterial({ color: "#B08A5B" }), false); boden.rotation.x = -Math.PI / 2; boden.position.set(0, -0.96, 2); szene.add(boden);
  // Sandsäcke am Rand
  for (const [x, z, f] of [[-4.6, -4.2, "#7C2B22"], [4.7, -4.3, "#2B3A40"], [6, -2.2, "#7C2B22"]]) { const sack = netz(new T.CapsuleGeometry(0.24, 0.95, 8, 18), stoff(f, 0.55), false); sack.position.set(x, 1.15, z); const kette = netz(new T.CylinderGeometry(0.012, 0.012, 2.9, 6), rahmen, false); kette.position.set(x, 3.2, z); szene.add(sack, kette); }

  // Ringboden
  const R = 2.75, mitte = 0.55, matte = leinwand(1024, 1024), m = matte.getContext("2d");
  m.fillStyle = "#2F62B0"; m.fillRect(0, 0, 1024, 1024); m.strokeStyle = "#F4F6F0"; m.lineWidth = 12; m.strokeRect(56, 56, 912, 912); m.beginPath(); m.arc(512, 512, 190, 0, 7); m.stroke();
  m.globalAlpha = 0.05; m.fillStyle = "#0B1E40"; for (let i = 0; i < 60; i++) { m.beginPath(); m.ellipse(512 + 330 * Math.sin(i * 7.7), 512 + 330 * Math.cos(i * 4.3), 30 + i % 40, 14, i, 0, 7); m.fill(); }
  const bod = netz(new T.PlaneGeometry(R * 2 + 0.6, R * 2 + 0.6), new T.MeshStandardMaterial({ map: alsTextur(matte), roughness: 0.92 }), false); bod.rotation.x = -Math.PI / 2; bod.position.z = mitte; bod.receiveShadow = true; szene.add(bod);
  const kante = netz(new T.BoxGeometry(R * 2 + 0.6, 0.95, R * 2 + 0.6), stoff("#1D4688", 0.9), false); kante.position.set(0, -0.482, mitte); szene.add(kante);
  const eck = [[-R, mitte - R, "#D2352B"], [R, mitte - R, "#F6F5EF"], [R, mitte + R, "#2F62B0"], [-R, mitte + R, "#F6F5EF"]];
  for (const [x, z, f] of eck) { const pf = netz(new T.CylinderGeometry(0.06, 0.06, 1.5, 14), stoff("#33424A", 0.5), false); pf.position.set(x, 0.72, z); const po = netz(new T.CapsuleGeometry(0.12, 0.92, 6, 14), stoff(f, 0.55), false); po.position.set(x * 0.965, 0.82, mitte + (z - mitte) * 0.965); szene.add(pf, po); }
  const seile = [["#D2352B", 1.34], ["#F6F5EF", 1.02], ["#F6F5EF", 0.7], ["#2F62B0", 0.38]];
  for (const [f, y] of seile) { const mat = stoff(f, 0.5); for (let i = 0; i < 4; i++) { const [x1, z1] = eck[i], [x2, z2] = eck[(i + 1) % 4], kurve = new T.CatmullRomCurve3([V(x1, y, z1), V((x1 + x2) / 2, y - 0.035, (z1 + z2) / 2), V(x2, y, z2)]); szene.add(netz(new T.TubeGeometry(kurve, 16, 0.026, 10), mat, false)); } }

  szene.background = new T.Color("#D6E2D8");
  szene.add(new T.HemisphereLight("#FFFFFF", "#6E7F92", 1.75));
  const sonne = new T.DirectionalLight("#FFF6E4", 2.3); sonne.position.set(1.8, 4.4, 3.2); sonne.target.position.set(0, 0.9, 0); szene.add(sonne, sonne.target);
  if (fein) { sonne.castShadow = true; sonne.shadow.mapSize.set(1024, 1024); Object.assign(sonne.shadow.camera, { left: -1.6, right: 1.6, top: 2, bottom: -1.6, near: 1, far: 9 }); sonne.shadow.bias = -0.0006; sonne.shadow.normalBias = 0.02; }
  return schriftzug;
}

export class Buehne {
  constructor(canvas) {
    const klein = matchMedia("(pointer:coarse)").matches;
    this.r = new T.WebGLRenderer({ canvas, antialias: true, powerPreference: "high-performance" });
    this.r.outputColorSpace = T.SRGBColorSpace; this.r.toneMapping = T.NoToneMapping; this.r.shadowMap.enabled = !klein; this.r.shadowMap.type = T.PCFShadowMap;
    this.maxPixel = klein ? 1.5 : 1.75; this.szene = new T.Scene(); this.kam = new T.PerspectiveCamera(50, 1, 0.05, 40); this.szene.add(this.kam);
    this.schriftzug = halle(this.szene, !klein);
    this.haende = new Haende("#D2352B", "#D9A583"); this.kam.add(this.haende.g);
    this.ich = { x: 0, z: 0, duck: 0 }; this.sollIch = this.ich; this.wackel = 0; this.ko = 0; this.liege = false; this.ansicht = "menue"; this.ruhig = matchMedia("(prefers-reduced-motion:reduce)").matches;
    this.tropfen = Array.from({ length: 22 }, () => { const m = new T.Mesh(new T.SphereGeometry(0.011, 6, 5), new T.MeshBasicMaterial({ color: "#FFFFFF" })); m.visible = false; m.v = V(0, 0, 0); m.zeit = 0; this.szene.add(m); return m; });
    this.passe();
  }
  passe() { const c = this.r.domElement, b = c.clientWidth || 1, h = c.clientHeight || 1; if (b === this.b && h === this.h) return; this.b = b; this.h = h; this.r.setPixelRatio(Math.min(devicePixelRatio || 1, this.maxPixel)); this.r.setSize(b, h, false); }
  setzeGegner(profil) { this.figur?.weg(); this.figur = new Figur(profil); this.szene.add(this.figur.wurzel); return this.figur; }
  setzeHaut(farbe) { this.haende.hautM.color.set(farbe); }
  spritze(staerke) {
    if (!this.figur || this.ruhig) return; const o = this.figur.kopfOrt(_e2).clone();
    let n = Math.round(4 + staerke); for (const t of this.tropfen) if (!t.visible && n-- > 0) { t.visible = true; t.zeit = 0.6; t.position.copy(o); t.v.set((Math.random() - 0.5) * 2.4, 0.6 + Math.random() * 1.6, (Math.random() - 0.3) * 1.4); }
  }
  zeichne(dt) {
    this.passe(); const k = 1 - Math.exp(-dt * 13), i = this.ich, s = this.sollIch, hochkant = this.b < this.h, menue = this.ansicht === "menue";
    const x = i.x + k * ((menue ? 0 : s.x) - i.x), z = i.z + k * ((menue ? 0 : s.z) - i.z), d = i.duck + k * ((menue ? 0 : s.duck) - i.duck); this.ich = { x, z, duck: d };
    this.schriftzug.visible = !menue; this.figur?.zeichne(dt);
    this.wackel *= Math.exp(-dt * 8); this.ko = klemm(this.ko + (this.liege ? dt / 0.9 : -dt / 0.5), 0, 1); const f = glatt(this.ko), w = this.ruhig ? 0 : this.wackel, c = this.kam;
    c.fov = hochkant ? 62 : 50; c.aspect = this.b / this.h;
    c.position.set(x * 0.3 + (Math.random() - 0.5) * w * 0.05, 1.6 - d * 0.42 - f * 1.3 + (Math.random() - 0.5) * w * 0.05, REGELN.grundabstand + 0.4 - z * REGELN.schritt + w * 0.05 + (menue ? 0.55 : 0));
    c.lookAt(x * 0.08, (menue ? 1.2 : 1.3) - d * 0.14 + f * 0.5 - (this.figur?.boden ?? 0) * 0.75, 0); c.rotateZ(-x * 0.06 + f * 0.5 + (Math.random() - 0.5) * w * 0.05);
    if (menue) { if (hochkant) c.setViewOffset(this.b, this.h, 0, this.h * (this.unten ?? 0.4) / 2, this.b, this.h); else c.setViewOffset(this.b, this.h, -this.b * (this.links ?? 0.42) / 2, 0, this.b, this.h); } else c.clearViewOffset();
    c.updateProjectionMatrix();
    this.haende.g.visible = this.ansicht === "kampf" && this.ko < 0.3; this.haende.zeichne(dt, hochkant);
    for (const t of this.tropfen) if (t.visible) { t.zeit -= dt; t.v.y -= 7 * dt; t.position.addScaledVector(t.v, dt); if (t.zeit <= 0) t.visible = false; }
    this.r.render(this.szene, c);
  }
}
export { fotoGesicht };
