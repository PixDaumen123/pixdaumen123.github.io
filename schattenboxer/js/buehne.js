// Boxarena in 3D: Ring, Licht, Publikum, Werbebande, eigene Handschuhe und Bildaufbereitung.
import * as T from "../lib/three.min.js";
import { klemm } from "./erkennung.js";
import { Figur, ladeTeile, ladeBild, handschuhstoff, gewebe, schlaglauf } from "./figur.js";
import { WERBUNG } from "./werbung.js";

const V = (x = 0, y = 0, z = 0) => new T.Vector3(x, y, z), misch = (a, b, k) => a + (b - a) * k, weich = u => u * u * (3 - 2 * u);
const leinwand = (b, h) => { const c = document.createElement("canvas"); c.width = b; c.height = h; return c; };
const alsTextur = (c, wieder = false) => { const t = new T.CanvasTexture(c); t.colorSpace = T.SRGBColorSpace; t.anisotropy = 8; if (wieder) t.wrapS = t.wrapT = T.RepeatWrapping; return t; };
const wuerfel = saat => () => { saat = (saat * 16807) % 2147483647; return saat / 2147483647; };
const RING = 2.95, MITTE = 0.65;         // halbe Ringbreite und Ringmitte (z)

// ---------- Ring ----------
function ringboden() {
  const N = 2048, c = leinwand(N, N), g = c.getContext("2d"), r = wuerfel(41);
  g.fillStyle = "#B9BDC2"; g.fillRect(0, 0, N, N);
  g.strokeStyle = "#1C3F87"; g.lineWidth = 150; g.strokeRect(75, 75, N - 150, N - 150); g.strokeStyle = "#A92A22"; g.lineWidth = 16; g.strokeRect(166, 166, N - 332, N - 332);
  // Aufdruck in der Mitte, von der Kamera aus lesbar
  g.save(); g.translate(N / 2, N / 2); g.strokeStyle = "#1C3F87"; g.lineWidth = 22; g.beginPath(); g.arc(0, 0, 520, 0, 7); g.stroke(); g.lineWidth = 6; g.beginPath(); g.arc(0, 0, 490, 0, 7); g.stroke();
  g.fillStyle = "#1C3F87"; g.textAlign = "center"; g.font = "118px 'Bowlby One'"; g.fillText("Schatten", 0, -10); g.fillText("boxer", 0, 110); g.restore();
  g.fillStyle = "#1C3F87"; g.textAlign = "center"; g.font = "84px 'Bowlby One'"; g.fillText("Hier könnte deine Werbung stehen", N / 2, 330); g.save(); g.translate(N / 2, N - 330); g.rotate(Math.PI); g.fillText("Hier könnte deine Werbung stehen", 0, 0); g.restore();
  // Gebrauchsspuren: Abrieb, Schuhstreifen, Flecken
  for (let i = 0; i < 900; i++) { const x = N / 2 + (r() + r() - 1) * N * 0.46, y = N / 2 + (r() + r() - 1) * N * 0.46, l = 14 + r() * 70, w = r() * 6.3; g.strokeStyle = r() < 0.6 ? `rgba(40,44,52,${0.03 + r() * 0.07})` : `rgba(235,238,242,${0.05 + r() * 0.12})`; g.lineWidth = 2 + r() * 7; g.beginPath(); g.moveTo(x, y); g.quadraticCurveTo(x + Math.cos(w) * l, y + Math.sin(w) * l, x + Math.cos(w + 0.6) * l * 1.6, y + Math.sin(w + 0.6) * l * 1.6); g.stroke(); }
  for (let i = 0; i < 70; i++) { const x = r() * N, y = r() * N, k = 30 + r() * 150, f = g.createRadialGradient(x, y, 0, x, y, k), h = r() < 0.7; f.addColorStop(0, h ? "rgba(60,58,62,.10)" : "rgba(120,62,50,.10)"); f.addColorStop(1, "rgba(60,58,62,0)"); g.fillStyle = f; g.fillRect(x - k, y - k, 2 * k, 2 * k); }
  // Bahnen des Segeltuchs
  g.fillStyle = "rgba(20,24,34,.18)"; for (let x = N / 4; x < N; x += N / 4) { g.fillRect(x, 0, 3, N); g.fillStyle = "rgba(255,255,255,.12)"; g.fillRect(x + 4, 0, 2, N); g.fillStyle = "rgba(20,24,34,.18)"; }
  const rel = gewebe().clone(); rel.repeat.set(90, 90); rel.needsUpdate = true;
  const m = new T.Mesh(new T.PlaneGeometry(RING * 2 + 0.9, RING * 2 + 0.9), new T.MeshStandardMaterial({ map: alsTextur(c), normalMap: rel, normalScale: new T.Vector2(0.35, 0.35), roughness: 0.86, envMapIntensity: 0.6 }));
  m.rotation.x = -Math.PI / 2; m.position.z = MITTE; m.receiveShadow = true; return m;
}
function ring(szene) {
  szene.add(ringboden());
  const schuerze = leinwand(1024, 160), s = schuerze.getContext("2d"); s.fillStyle = "#10275A"; s.fillRect(0, 0, 1024, 160); s.fillStyle = "#F0EDE4"; s.font = "78px 'Bowlby One'"; s.textAlign = "center"; s.fillText("Schattenboxer", 512, 108);
  const kante = new T.Mesh(new T.BoxGeometry(RING * 2 + 0.9, 0.95, RING * 2 + 0.9), new T.MeshStandardMaterial({ map: alsTextur(schuerze), roughness: 0.8 })); kante.position.set(0, -0.485, MITTE); szene.add(kante);
  const ecken = [[-1, -1, "#B5261F"], [1, -1, "#ECEAE2"], [1, 1, "#1F4FA8"], [-1, 1, "#ECEAE2"]], stahl = new T.MeshStandardMaterial({ color: "#5B6068", metalness: 0.85, roughness: 0.38 });
  for (const [a, b, f] of ecken) {
    const x = a * RING, z = MITTE + b * RING, pf = new T.Mesh(new T.CylinderGeometry(0.055, 0.055, 1.42, 18), stahl); pf.position.set(x + a * 0.14, 0.66, z + b * 0.14); szene.add(pf);
    const ps = new T.Mesh(new T.CapsuleGeometry(0.115, 0.86, 8, 20), new T.MeshPhysicalMaterial({ color: f, roughness: 0.42, clearcoat: 0.4, clearcoatRoughness: 0.4 })); ps.scale.set(1.25, 1, 0.8); ps.position.set(x * 0.985, 0.755, MITTE + b * RING * 0.985); ps.rotation.y = a * b > 0 ? Math.PI / 4 : -Math.PI / 4; ps.castShadow = true; szene.add(ps);
  }
  const seile = [["#A8211B", 1.32], ["#E8E6DE", 1.0], ["#E8E6DE", 0.68], ["#1F4FA8", 0.36]], band = new T.MeshStandardMaterial({ color: "#D9D6CC", roughness: 0.8 });
  for (const [f, y] of seile) {
    const mat = new T.MeshPhysicalMaterial({ color: f, roughness: 0.35, clearcoat: 0.6, clearcoatRoughness: 0.25 });
    for (let i = 0; i < 4; i++) { const p = ecken[i], q = ecken[(i + 1) % 4], a = V(p[0] * RING, y, MITTE + p[1] * RING), b = V(q[0] * RING, y, MITTE + q[1] * RING), m = V().addVectors(a, b).multiplyScalar(0.5); m.y -= 0.03; const t = new T.Mesh(new T.TubeGeometry(new T.CatmullRomCurve3([a, m, b]), 24, 0.0235, 14), mat); t.castShadow = i === 0; szene.add(t); }
  }
  for (let i = 0; i < 4; i++) for (const u of [0.33, 0.67]) { const p = ecken[i], q = ecken[(i + 1) % 4], m = new T.Mesh(new T.BoxGeometry(0.028, 1.02, 0.052), band); m.position.set(misch(p[0], q[0], u) * RING, 0.82, MITTE + misch(p[1], q[1], u) * RING); if (p[0] !== q[0]) m.rotation.y = Math.PI / 2; szene.add(m); }
}

// ---------- Halle: Bande, Tribüne, Traversen ----------
const RAND = 6.7, WINKEL = 0.555;        // Abstand der Bande, Breite einer Werbefläche im Bogenmaß
function werbetafel(w) {
  const c = leinwand(1024, 256), g = c.getContext("2d"), t = alsTextur(c);
  g.fillStyle = w.grund ?? "#14306B"; g.fillRect(0, 0, 1024, 256); g.fillStyle = w.schrift ?? "#FFFFFF"; g.textAlign = "center"; g.textBaseline = "middle";
  const z = (w.zeilen ?? []).slice(0, 2); let gr = z.length > 1 ? 104 : 150; do { g.font = `${gr}px 'Bowlby One'`; gr -= 4; } while (z.some(x => g.measureText(x).width > 940) && gr > 30); z.forEach((x, i) => g.fillText(x, 512, z.length > 1 ? 74 + i * 114 : 134));
  if (w.bild) { const b = new Image(); b.crossOrigin = "anonymous"; b.onload = () => { g.drawImage(b, 0, 0, 1024, 256); t.needsUpdate = true; }; b.src = w.bild; }
  return t;
}
function halle(szene) {
  const g = new T.Group(); g.position.z = MITTE; szene.add(g); const bande = new T.Group(); g.add(bande);
  const bogen = (r, unten, hoch, mitte, breite, mat) => { const m = new T.Mesh(new T.CylinderGeometry(r, r, hoch, 24, 1, true, Math.PI + mitte - breite / 2, breite), mat); m.position.y = unten + hoch / 2; return m; };
  const tafeln = WERBUNG.map(w => { const t = werbetafel(w); t.wrapS = T.RepeatWrapping; t.repeat.x = -1; return new T.MeshBasicMaterial({ map: t, side: T.BackSide, color: new T.Color(0.92, 0.92, 0.92) }); });
  for (let i = -4; i <= 4; i++) bande.add(bogen(RAND, 1.05, 0.92, i * WINKEL, WINKEL - 0.012, tafeln[((i % tafeln.length) + tafeln.length) % tafeln.length]));
  const dunkel = new T.MeshStandardMaterial({ color: "#0C1018", roughness: 0.7, side: T.DoubleSide }), blech = new T.MeshStandardMaterial({ color: "#1B2130", roughness: 0.5, metalness: 0.4, side: T.DoubleSide });
  g.add(bogen(RAND + 0.05, -1, 2.06, 0, 5.2, dunkel), bogen(RAND - 0.02, 1.965, 0.05, 0, 5.2, blech), bogen(RAND - 0.02, 1.01, 0.045, 0, 5.2, blech));
  const boden = new T.Mesh(new T.PlaneGeometry(30, 30), new T.MeshStandardMaterial({ color: "#0E131D", roughness: 0.42 })); boden.rotation.x = -Math.PI / 2; boden.position.y = -0.99; g.add(boden);
  // Hallenwand: dunkler Verlauf mit fernen, unscharfen Lichtern
  const c = leinwand(2048, 512), q = c.getContext("2d"), r = wuerfel(9), f = q.createLinearGradient(0, 0, 0, 512); f.addColorStop(0, "#05070C"); f.addColorStop(0.45, "#0B1220"); f.addColorStop(0.8, "#17233A"); f.addColorStop(1, "#1B2942"); q.fillStyle = f; q.fillRect(0, 0, 2048, 512);
  for (let i = 0; i < 150; i++) { const x = r() * 2048, y = 120 + r() * 330, k = 2 + r() * 5, l = q.createRadialGradient(x, y, 0, x, y, k), h = [["255,226,180", 0.5], ["170,200,255", 0.4], ["255,255,255", 0.35]][Math.floor(r() * 3)]; l.addColorStop(0, `rgba(${h[0]},${h[1] * (0.3 + 0.7 * r())})`); l.addColorStop(0.6, `rgba(${h[0]},${h[1] * 0.35})`); l.addColorStop(1, `rgba(${h[0]},0)`); q.fillStyle = l; q.fillRect(x - k, y - k, 2 * k, 2 * k); }
  g.add(bogen(16.5, -1, 13, 0, 5.6, new T.MeshBasicMaterial({ map: alsTextur(c), side: T.BackSide })));
  // Traverse mit Scheinwerfern
  const stahl = new T.MeshBasicMaterial({ color: "#1A1F2B" }), rohr = (a, b, d = 0.022) => { const m = new T.Mesh(new T.CylinderGeometry(d, d, a.distanceTo(b), 8), stahl); m.position.addVectors(a, b).multiplyScalar(0.5); m.quaternion.setFromUnitVectors(V(0, 1, 0), V().subVectors(b, a).normalize()); g.add(m); };
  const Y = 5.35, Z = -5.4; for (const [y, z] of [[Y, Z], [Y, Z - 0.34], [Y + 0.32, Z - 0.17]]) rohr(V(-9, y, z), V(9, y, z), 0.028); for (let i = -18; i < 18; i++) { const x = i * 0.5; rohr(V(x, Y, Z), V(x + 0.25, Y + 0.32, Z - 0.17), 0.012); rohr(V(x + 0.25, Y + 0.32, Z - 0.17), V(x + 0.5, Y, Z), 0.012); }
  const kopf = new T.MeshStandardMaterial({ color: "#14171E", roughness: 0.5, metalness: 0.3 }), linse = f => new T.MeshBasicMaterial({ color: new T.Color(f).multiplyScalar(5.5) }), warm = linse("#FFE8C8"), kalt = linse("#BFD6FF"), strahlen = [];
  for (let i = 0; i < 9; i++) {
    const x = (i - 4) * 1.75, o = V(x, Y - 0.24, Z), ziel = V(x * 0.32, 0.4, 0), d = V().subVectors(ziel, o).normalize(), k = new T.Group(); k.position.copy(o); k.quaternion.setFromUnitVectors(V(0, 0, 1), d);
    const topf = new T.Mesh(new T.CylinderGeometry(0.15, 0.11, 0.3, 20), kopf); topf.rotation.x = Math.PI / 2; const l = new T.Mesh(new T.SphereGeometry(0.115, 20, 10, 0, 7, 0, 0.9), i % 2 ? kalt : warm); l.rotation.x = Math.PI / 2; l.position.z = 0.075; k.add(topf, l); g.add(k); if (i % 2 === 0) strahlen.push([o, x * 0.32, i % 4 ? "#BFD6FF" : "#FFE6C4"]);
  }
  return { gruppe: g, bande, strahlen };
}
// Lichtkegel im Dunst: ein Rechteck je Strahl, die Form entsteht im Shader
function lichtkegel(g, strahlen) {
  const mat = new T.ShaderMaterial({ transparent: true, depthWrite: false, blending: T.AdditiveBlending, side: T.DoubleSide, uniforms: { zeit: { value: 0 }, staerke: { value: 1 } },
    vertexShader: "attribute vec3 farbe; attribute float nr; varying vec2 q; varying vec3 f; varying float n; void main(){ q = uv; f = farbe; n = nr; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }",
    fragmentShader: `varying vec2 q; varying vec3 f; varying float n; uniform float zeit, staerke;
      float w(vec2 p){ return sin(p.x * 2.1 + zeit * 0.13 + n) * sin(p.y * 3.3 - zeit * 0.21 + n * 2.0) * 0.5 + sin(p.x * 5.3 - zeit * 0.17 + n * 3.0) * sin(p.y * 6.1 + zeit * 0.11) * 0.25; }
      void main(){ float l = 1.0 - q.y, b = mix(0.05, 0.5, l), x = (q.x - 0.5) / b, k = exp(-x * x * 5.0) * (1.0 - smoothstep(0.5, 1.0, abs(q.x - 0.5) * 2.0)); k *= mix(0.55, 0.06, pow(l, 0.55)) * smoothstep(1.0, 0.7, l) * (0.85 + 0.35 * w(vec2(q.x * 4.0, l * 5.0))); gl_FragColor = vec4(f * k * staerke * 0.30, 1.0); }` });
  const pos = [], uv = [], farbe = [], nr = [], idx = []; strahlen.forEach(([o, zx, f], i) => {
    const b = 1.5, c = new T.Color(f), u = V(zx - o.x, -5.6, 1.2), s = V(1, -(zx - o.x) / 5.6 * -1, 0).normalize(), n = pos.length / 3;
    for (const [a, l] of [[-1, 0], [1, 0], [1, 1], [-1, 1]]) { pos.push(o.x + u.x * l + s.x * a * b, o.y + u.y * l + s.y * a * b * 0.2, o.z + u.z * l); uv.push(a / 2 + 0.5, 1 - l); farbe.push(c.r, c.g, c.b); nr.push(i * 1.7); } idx.push(n, n + 1, n + 2, n, n + 2, n + 3);
  });
  const geo = new T.BufferGeometry(); geo.setAttribute("position", new T.BufferAttribute(new Float32Array(pos), 3)); geo.setAttribute("uv", new T.BufferAttribute(new Float32Array(uv), 2)); geo.setAttribute("farbe", new T.BufferAttribute(new Float32Array(farbe), 3)); geo.setAttribute("nr", new T.BufferAttribute(new Float32Array(nr), 1)); geo.setIndex(idx);
  const m = new T.Mesh(geo, mat); m.renderOrder = 5; m.frustumCulled = false; g.add(m); return mat;
}

// ---------- Publikum: kleine Bilder von Menschen auf einer Tribüne ----------
const LEUTE = 20, SPALTEN = 8, ZEILEN = 5;
function publikum(g, bild) {
  const r = wuerfel(77), plaetze = [], dazu = (rad, w, y, hell, reihe) => plaetze.push([Math.sin(w) * rad, y, -Math.cos(w) * rad, hell, reihe]);
  for (let i = 8; i >= 0; i--) { const rad = RAND + 0.55 + i * 0.84, n = Math.floor(4.4 * rad / 0.60); for (let j = 0; j < n; j++) if (r() > 0.05) dazu(rad + (r() - 0.5) * 0.12, (j + 0.5 + (i % 2) * 0.5 + (r() - 0.5) * 0.25) / n * 4.4 - 2.2, 1.68 + i * 0.52 + r() * 0.07, misch(1.0, 0.30, Math.pow(i / 8, 0.7)) * (0.8 + 0.4 * r()), i); }
  // Erste Reihe direkt am Ring, hinter den Seilen
  for (let j = 0; j < 26; j++) dazu(RAND - 0.9 + (r() - 0.5) * 0.1, (j + 0.5 + (r() - 0.5) * 0.3) / 26 * 3.4 - 1.7, -0.86 + r() * 0.05, 0.5 * (0.8 + 0.4 * r()), -1);
  const n = plaetze.length, ort = new Float32Array(n * 3), art = new Float32Array(n * 4); let vorher = -1;
  plaetze.forEach((p, i) => { ort.set(p.slice(0, 3), i * 3); let a; do a = Math.floor(r() * LEUTE); while (a === vorher); vorher = a; art.set([a, r() * 6.28, p[4] < 0 ? 0.93 + 0.06 * r() : r() * 0.92, p[3]], i * 4); });
  // Vorn am Ring springt niemand auf, sonst verdeckt er die Bande
  const geo = new T.InstancedBufferGeometry(); geo.setAttribute("position", new T.BufferAttribute(new Float32Array([-0.5, 0, 0, 0.5, 0, 0, 0.5, 1, 0, -0.5, 1, 0]), 3)); geo.setIndex([0, 1, 2, 0, 2, 3]); geo.setAttribute("ort", new T.InstancedBufferAttribute(ort, 3)); geo.setAttribute("art", new T.InstancedBufferAttribute(art, 4)); geo.instanceCount = n;
  const mat = new T.ShaderMaterial({ transparent: true, depthWrite: false, uniforms: { bild: { value: bild }, zeit: { value: 0 }, jubel: { value: 0 }, bewegt: { value: 1 }, licht: { value: 1 } },
    vertexShader: `attribute vec3 ort; attribute vec4 art; uniform float zeit, jubel, bewegt; varying vec2 q; varying float hell, fern;
      void main(){ float an = step(art.z + 0.05, jubel), takt = zeit * (4.6 + art.z * 1.6) + art.y; vec3 p = ort; p.y += bewegt * (sin(zeit * (0.9 + art.z) + art.y) * 0.012 + an * abs(sin(takt)) * 0.075); p.x += bewegt * sin(zeit * (0.6 + art.z * 0.5) + art.y * 2.0) * 0.014;
        vec3 s = normalize(vec3(-ort.z, 0.0, ort.x)); float gr = 0.93 + 0.14 * fract(art.y * 3.7), sp = fract(art.z * 7.0) < 0.5 ? -1.0 : 1.0; p += -s * position.x * 0.98 * gr * -1.0 + vec3(0.0, position.y * 1.3475 * gr, 0.0);
        float z = art.x * 2.0 + an; q = vec2((mod(z, ${SPALTEN}.0) + 0.5 + position.x * sp * 0.985) / ${SPALTEN}.0, 1.0 - (floor(z / ${SPALTEN}.0) + 1.0 - position.y * 0.99) / ${ZEILEN}.0);
        hell = art.w * mix(0.62, 1.0, smoothstep(0.0, 0.55, position.y)); vec4 b = modelViewMatrix * vec4(p, 1.0); fern = -b.z; gl_Position = projectionMatrix * b; }`,
    fragmentShader: `uniform sampler2D bild; uniform float licht; varying vec2 q; varying float hell, fern;
      void main(){ vec4 c = texture2D(bild, q, 0.55); if (c.a < 0.02) discard; vec3 f = c.rgb / max(c.a, 0.25) * hell * licht; f = mix(f, vec3(0.018, 0.030, 0.060), smoothstep(7.0, 19.0, fern) * 0.72); float g = dot(f, vec3(0.3, 0.59, 0.11)); f = mix(vec3(g), f, 0.82) * vec3(0.86, 0.93, 1.08); gl_FragColor = vec4(f * 0.54, smoothstep(0.02, 0.9, c.a));
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }` });
  const m = new T.Mesh(geo, mat); m.frustumCulled = false; m.renderOrder = 2; g.add(m); return mat;
}

// ---------- Eigene Handschuhe ----------
// Gerechnet wird aus Sicht einer Figur, die nach +z boxt. Die Gruppe ist umgedreht an der Kamera befestigt.
const _a = V(), _b = V(), _c = V(), _m = new T.Matrix4(), _q = new T.Quaternion();
class Haende {
  constructor(teil) {
    this.g = new T.Group(); this.g.rotation.y = Math.PI; this.arm = {};
    // Dunkler Ärmel: passt zu jeder Hautfarbe und reicht immer bis aus dem Bild
    const form = new T.LatheGeometry([[0.0365, 0.02], [0.038, -0.03], [0.0425, -0.09], [0.049, -0.16], [0.0505, -0.22], [0.0475, -0.29], [0.050, -0.38], [0.054, -0.5], [0.054, -0.85]].map(([x, y]) => new T.Vector2(x, y)), 36); form.rotateX(Math.PI / 2);
    const web = gewebe().clone(); web.repeat.set(26, 190); web.needsUpdate = true; const stoff = new T.MeshPhysicalMaterial({ color: "#12161F", roughness: 0.62, sheen: 0.7, sheenRoughness: 0.45, sheenColor: new T.Color("#5B6C90"), normalMap: web, normalScale: new T.Vector2(0.22, 0.22), side: T.DoubleSide });
    this.leder = handschuhstoff("#B3141A");
    for (const [h, s] of [["L", 1], ["R", -1]]) {
      const g = new T.Group(), hs = new T.Mesh(teil.netze.handschuh, this.leder), un = new T.Mesh(form, stoff); hs.scale.setScalar(1.02); hs.scale.x *= s; un.position.z = -0.02; if (s < 0) { hs.material = this.leder.clone(); hs.material.onBeforeCompile = this.leder.onBeforeCompile; hs.material.u = this.leder.u; hs.material.side = T.DoubleSide; } g.add(hs, un); this.g.add(g);
      this.arm[h] = { s, g, un, ab: V(), v: V(), soll: V(), ort: V(s * 0.25, -0.3, 0.5), auf: V(), elle: V(), schlag: null, block: 0, dreh: new T.Quaternion(), neu: true };
    }
    this.uhr = 0; this.ziel = V(0, 0, 1);
  }
  setze(haende) { for (const h of ["L", "R"]) { const q = haende?.[h]; if (q) this.arm[h].soll.set(klemm(q.x, -0.35, 0.35), klemm(q.y, -0.34, 0.3), klemm(q.z * 0.8, -0.2, 0.25)); } }
  schlage(hand, art) { this.arm[hand].schlag = { art, t: 0, dauer: 0.38 }; }
  // ziel = Kopf des Gegners, aus Sicht der Hände
  zeichne(dt, hochkant, weg) {
    this.uhr += dt; let satz = 0, dreh = 0;
    for (const h of ["L", "R"]) {
      const a = this.arm[h], s = a.s; a.v.addScaledVector(_a.subVectors(a.soll, a.ab), 300 * dt).multiplyScalar(Math.max(0, 1 - 30 * dt)); a.ab.addScaledVector(a.v, dt); a.block = Math.max(0, a.block - dt * 3.6);
      const o = a.ort.set(s * (hochkant ? 0.135 : 0.225) - weg.x * 0.02, -0.245 + 0.006 * Math.sin(this.uhr * 2.2 + s) - weg.y, 0.50 + 0.008 * Math.sin(this.uhr * 1.7 + s * 2)); o.x += a.ab.x * (hochkant ? 0.5 : 0.9); o.y += a.ab.y; o.z += a.ab.z;
      const auf = a.auf.set(s * 0.75, 0.25, 0.55), elle = a.elle.set(s * (hochkant ? 0.2 : 0.33), -0.78, 0.18); let l = 0;
      if (a.schlag) {
        a.schlag.t += dt; const u = a.schlag.t / a.schlag.dauer, w = a.schlag.art; if (u >= 1) a.schlag = null; else {
          l = schlaglauf(u); const p = Math.max(0, l), bo = Math.sin(Math.PI * klemm(u / 0.34, 0, 1)), Z = this.ziel, reich = klemm(Z.length() - 0.16, 0.6, 0.98); _b.copy(Z).normalize().multiplyScalar(reich);
          if (w === "gerade") { _b.x += s * 0.015; o.lerp(_b, p); o.z += 0.4 * Math.min(0, l); auf.lerp(_c.set(0, 1, 0.1), p); elle.lerp(_c.set(s * 0.24, -0.42, 0.1), p); }
          else if (w === "haken") { _b.x -= s * 0.03; o.lerp(_b, p); o.x += s * 0.34 * bo; o.y += 0.05 * bo; auf.lerp(_c.set(s * 0.5, 1, 0), klemm(p + bo, 0, 1)); elle.lerp(_c.set(s * 0.72, -0.30, 0.25), klemm(p + 0.8 * bo, 0, 1)); }
          else { _b.y -= 0.07; _b.z *= 0.95; o.lerp(_b, p); o.y -= 0.26 * bo; auf.lerp(_c.set(0, 0.1, 1), klemm(p + bo, 0, 1)); elle.lerp(_c.set(s * 0.12, -0.75, 0.42), p); }
          satz = Math.max(satz, p * (w === "gerade" ? 1 : 0.7)); dreh += s * p * (w === "haken" ? 1.3 : 0.8);
        }
      }
      o.z -= a.block * 0.10; o.y += a.block * 0.02;
      const f = _a.subVectors(o, elle).normalize(); _b.copy(auf).addScaledVector(f, -auf.dot(f)).normalize(); _c.crossVectors(_b, f); _m.makeBasis(_c, _b, f); _q.setFromRotationMatrix(_m); if (a.neu) { a.dreh.copy(_q); a.neu = false; } a.dreh.slerp(_q, 1 - Math.exp(-dt * 30));
      a.g.position.copy(o); a.g.quaternion.copy(a.dreh);
    }
    this.satz = satz; this.dreh = dreh;
  }
}

// ---------- Bildaufbereitung: Kantenglättung, Leuchten, Filmkurve ----------
const DREIECK = "varying vec2 q; void main(){ q = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }";
class Nachbild {
  constructor(r) {
    this.r = r; this.kam = new T.OrthographicCamera(-1, 1, 1, -1, 0, 1); const g = new T.BufferGeometry(); g.setAttribute("position", new T.BufferAttribute(new Float32Array([-1, -1, 0, 3, -1, 0, -1, 3, 0]), 3)); g.setAttribute("uv", new T.BufferAttribute(new Float32Array([0, 0, 2, 0, 0, 2]), 2));
    this.netz = new T.Mesh(g); this.netz.frustumCulled = false; this.szene = new T.Scene(); this.szene.add(this.netz); const M = (f, u) => new T.ShaderMaterial({ vertexShader: DREIECK, fragmentShader: f, uniforms: u, depthTest: false, depthWrite: false, toneMapped: false });
    this.ab = M("varying vec2 q; uniform sampler2D a; uniform vec2 px; uniform float ab; void main(){ vec3 c = texture2D(a, q).rgb * 4.0; c += texture2D(a, q + px * vec2(1.0, 1.0)).rgb + texture2D(a, q + px * vec2(-1.0, 1.0)).rgb + texture2D(a, q + px * vec2(1.0, -1.0)).rgb + texture2D(a, q - px).rgb; c = min(c / 8.0, vec3(12.0)); float h = max(c.r, max(c.g, c.b)); c *= mix(1.0, smoothstep(0.95, 2.4, h), ab); gl_FragColor = vec4(c, 1.0); }", { a: { value: null }, px: { value: new T.Vector2() }, ab: { value: 0 } });
    this.auf = M("varying vec2 q; uniform sampler2D a, b; uniform vec2 px; void main(){ vec3 c = texture2D(a, q + px * vec2(-2.0, 0.0)).rgb + texture2D(a, q + px * vec2(2.0, 0.0)).rgb + texture2D(a, q + px * vec2(0.0, 2.0)).rgb + texture2D(a, q + px * vec2(0.0, -2.0)).rgb + 2.0 * (texture2D(a, q + px * vec2(-1.0, 1.0)).rgb + texture2D(a, q + px).rgb + texture2D(a, q + px * vec2(1.0, -1.0)).rgb + texture2D(a, q - px).rgb); gl_FragColor = vec4(c / 12.0 + texture2D(b, q).rgb, 1.0); }", { a: { value: null }, b: { value: null }, px: { value: new T.Vector2() } });
    this.ende = M(`varying vec2 q; uniform sampler2D bild, glanz; uniform float licht, zeit, treffer, rand, dunkel; uniform vec2 richtung;
      float zf(vec2 p){ return fract(sin(dot(p, vec2(12.9898, 78.233))) * 43758.5453); }
      vec3 film(vec3 c){ c = mat3(0.59719, 0.07600, 0.02840, 0.35458, 0.90834, 0.13383, 0.04823, 0.01566, 0.83777) * c; vec3 a = c * (c + 0.0245786) - 0.000090537, b = c * (0.983729 * c + 0.4329510) + 0.238081; return clamp(mat3(1.60475, -0.10208, -0.00327, -0.53108, 1.10813, -0.07276, -0.07367, -0.00605, 1.07602) * (a / b), 0.0, 1.0); }
      void main(){ vec2 m = q - 0.5; vec3 c = texture2D(bild, q).rgb; if (treffer > 0.01) { vec2 d = m * 0.012 * treffer; c.r = texture2D(bild, q + d).r; c.b = texture2D(bild, q - d).b; }
        c += texture2D(glanz, q).rgb * 0.11; c *= licht * mix(1.0, 0.45, dunkel); float r = dot(m, m); c *= mix(1.0, 1.0 - smoothstep(0.12, 0.62, r) * 0.62, rand);
        c = film(c); float g = dot(c, vec3(0.2126, 0.7152, 0.0722)); c = mix(vec3(g), c, 1.07 - 0.5 * dunkel); c = mix(c * vec3(0.97, 1.0, 1.06), c * vec3(1.03, 1.0, 0.965), smoothstep(0.1, 0.75, g));
        float seite = clamp(dot(m, richtung) * 2.4 + 0.75, 0.0, 1.0); c = mix(c, vec3(0.55, 0.03, 0.02), treffer * smoothstep(0.06, 0.5, r) * 0.75 * seite);
        c = mix(c * 12.92, 1.055 * pow(max(c, vec3(0.0)), vec3(1.0 / 2.4)) - 0.055, step(0.0031308, c)); c += (zf(q * 913.0 + fract(zeit) * 7.0) - 0.5) * 0.022; gl_FragColor = vec4(c, 1.0); }`,
      { bild: { value: null }, glanz: { value: null }, licht: { value: 1 }, zeit: { value: 0 }, treffer: { value: 0 }, rand: { value: 1 }, dunkel: { value: 0 }, richtung: { value: new T.Vector2() } });
  }
  groesse(b, h, proben) {
    this.weg(); const o = { type: T.HalfFloatType, minFilter: T.LinearFilter, magFilter: T.LinearFilter, depthBuffer: false, generateMipmaps: false }; this.bild = new T.WebGLRenderTarget(b, h, { ...o, depthBuffer: true, samples: proben }); this.runter = []; this.hoch = [];
    let x = b >> 1, y = h >> 1; for (let i = 0; i < 5 && x > 8 && y > 8; i++) { this.runter.push(new T.WebGLRenderTarget(x, y, o)); this.hoch.push(new T.WebGLRenderTarget(x, y, o)); x >>= 1; y >>= 1; }
  }
  weg() { for (const t of [this.bild, ...(this.runter ?? []), ...(this.hoch ?? [])]) t?.dispose(); }
  lauf(mat, ziel) { this.netz.material = mat; this.r.setRenderTarget(ziel); this.r.render(this.szene, this.kam); }
  zeichne(szene, kam) {
    const { r, runter: d, hoch: u, ab, auf, ende } = this; r.setRenderTarget(this.bild); r.render(szene, kam); let q = this.bild;
    for (let i = 0; i < d.length; i++) { ab.uniforms.a.value = q.texture; ab.uniforms.px.value.set(1 / q.width, 1 / q.height); ab.uniforms.ab.value = i ? 0 : 1; this.lauf(ab, d[i]); q = d[i]; }
    let v = d.at(-1); for (let i = d.length - 2; i >= 0; i--) { auf.uniforms.a.value = v.texture; auf.uniforms.b.value = d[i].texture; auf.uniforms.px.value.set(1 / v.width, 1 / v.height); this.lauf(auf, u[i]); v = u[i]; }
    ende.uniforms.bild.value = this.bild.texture; ende.uniforms.glanz.value = v.texture; this.lauf(ende, null);
  }
}

// ---------- Die Bühne ----------
class Feder { constructor(k, d, x = 0) { this.k = k; this.d = d; this.x = this.z = x; this.v = 0; } tick(dt) { let r = dt; while (r > 0) { const h = Math.min(r, 0.008); this.v += (this.k * (this.z - this.x) - this.d * this.v) * h; this.x += this.v * h; r -= h; } return this.x; } }
export const STUFEN = { hoch: { pixel: 1.75, proben: 4, schatten: 2048, nach: true }, mittel: { pixel: 1.2, proben: 4, schatten: 1024, nach: true }, niedrig: { pixel: 1, proben: 0, schatten: 512, nach: false } };
const BELICHTUNG = 1.3, KAMZ = 1.36;

export class Buehne {
  // Erst die Arena, dann die Figuren: so steht schnell etwas im Bild
  static async oeffne(canvas, stufe) { const b = new Buehne(canvas, stufe); await b.lade(); return b; }
  constructor(canvas, stufe) {
    this.r = new T.WebGLRenderer({ canvas, antialias: false, powerPreference: "high-performance" }); this.r.toneMapping = T.NoToneMapping; this.r.toneMappingExposure = BELICHTUNG; this.r.shadowMap.enabled = true; this.r.shadowMap.type = T.PCFShadowMap;
    this.kannNach = this.r.extensions.has("EXT_color_buffer_float") || this.r.extensions.has("EXT_color_buffer_half_float"); this.szene = new T.Scene(); this.szene.background = new T.Color("#070B14"); this.kam = new T.PerspectiveCamera(58, 1, 0.06, 40); this.szene.add(this.kam); this.nach = new Nachbild(this.r);
    this.licht(); ring(this.szene); this.halle = halle(this.szene); this.kegel = lichtkegel(this.halle.gruppe, this.halle.strahlen);
    this.sollIch = { x: 0, n: 0 }; this.n = new Feder(95, 17); this.x = new Feder(70, 15); this.gesicht = new Feder(40, 12.6); this.satz = new Feder(260, 27); this.dreh = new Feder(200, 24); this.kopfV = new Feder(210, 15); this.kopfQ = new Feder(210, 15); this.kopfD = new Feder(210, 15);
    this.treffer = 0; this.ko = 0; this.liege = false; this.ansicht = "menue"; this.laune = 0.12; this.jubelZeit = 0; this.uhr = 0; this.zeitlupe = 0; this.ruhig = matchMedia("(prefers-reduced-motion:reduce)").matches;
    this.schweiss(); this.setzeStufe(stufe);
  }
  async lade() {
    const [hs, leute] = await Promise.all([ladeTeile("handschuh"), ladeBild("publikum")]);
    this.haende = new Haende(hs); this.kam.add(this.haende.g); this.leute = publikum(this.halle.gruppe, leute);
  }
  licht() {
    // Spiegelungen: große Leuchtflächen über dem Ring, sonst dunkle Halle
    const e = new T.Scene(); e.background = new T.Color(0.035, 0.045, 0.07); const f = (x, y, z, b, h, i, c = "#FFFFFF") => { const m = new T.Mesh(new T.PlaneGeometry(b, h), new T.MeshBasicMaterial({ color: new T.Color(c).multiplyScalar(i), side: T.DoubleSide })); m.position.set(x, y, z); m.lookAt(0, 1, 0); e.add(m); };
    f(0, 5.5, 2.4, 4.5, 2, 9, "#FFF2DE"); f(-5, 3.6, -3.4, 1.6, 3, 6, "#C9DCFF"); f(5, 3.6, -3.4, 1.6, 3, 6, "#C9DCFF"); f(0, 1.5, 7, 7, 1.1, 0.5, "#FFE0B8"); f(0, -1.4, 0, 7, 7, 0.10, "#8FA3C8");
    const p = new T.PMREMGenerator(this.r); this.szene.environment = p.fromScene(e, 0.03).texture; this.szene.environmentIntensity = 0.42; p.dispose();
    const spot = (farbe, i, x, y, z, w, b = 0.5) => { const l = new T.SpotLight(farbe, i, 16, w, b, 2); l.position.set(x, y, z); l.target.position.set(0, 1.0, 0.1); this.szene.add(l, l.target); return l; };
    const k = this.haupt = spot("#FFEEDB", 112, 1.05, 4.5, 3.7, 0.62); k.castShadow = true; k.shadow.bias = -0.0004; k.shadow.normalBias = 0.012; k.shadow.camera.near = 1.5; k.shadow.camera.far = 9; k.shadow.radius = 3;
    spot("#FFE2C4", 24, -2.6, 3.2, 3.4, 0.6, 0.8); spot("#BCD4FF", 105, -2.9, 3.9, -3.0, 0.55, 0.6); spot("#BCD4FF", 105, 2.9, 3.9, -3.0, 0.55, 0.6);
  }
  setzeStufe(s) { this.stufe = STUFEN[s] ? s : "hoch"; const o = STUFEN[this.stufe]; this.mitNach = o.nach && this.kannNach; this.r.toneMapping = this.mitNach ? T.NoToneMapping : T.ACESFilmicToneMapping; this.haupt.shadow.mapSize.set(o.schatten, o.schatten); this.haupt.shadow.map?.dispose(); this.haupt.shadow.map = null; this.b = 0; this.szene.traverse(m => { if (m.material) for (const x of [m.material].flat()) x.needsUpdate = true; }); this.passe(); }
  passe() {
    const c = this.r.domElement, b = c.clientWidth || 1, h = c.clientHeight || 1; if (b === this.b && h === this.h) return; this.b = b; this.h = h; const o = STUFEN[this.stufe];
    // Sehr große Bildschirme: Bildpunkte begrenzen, damit es flüssig bleibt
    const p = Math.min(devicePixelRatio || 1, o.pixel, Math.sqrt((this.stufe === "hoch" ? 3.4e6 : 1.7e6) / (b * h))); this.r.setPixelRatio(p); this.r.setSize(b, h, false); if (this.mitNach) this.nach.groesse(Math.max(2, Math.round(b * p)), Math.max(2, Math.round(h * p)), o.proben);
  }
  // Lädt die Figur und tauscht sie erst aus, wenn sie vollständig ist
  async setzeGegner(profil) {
    const nr = this.nr = (this.nr ?? 0) + 1, f = await Figur.lade(profil); if (nr !== this.nr) { f.weg(); return null; }
    f.zeichne(0.016); try { await this.r.compileAsync(f.wurzel, this.kam, this.szene); } catch { /* dann übersetzt die Grafikkarte beim ersten Bild */ } if (nr !== this.nr) { f.weg(); return null; }
    this.figur?.weg(); this.figur = f; this.szene.add(f.wurzel); return f;
  }

  schweiss() {
    const n = 70, g = new T.BufferGeometry(); this.tropfen = { ort: new Float32Array(n * 3), rest: new Float32Array(n), v: Array.from({ length: n }, () => V()), n: 0 };
    g.setAttribute("position", new T.BufferAttribute(this.tropfen.ort, 3)); g.setAttribute("rest", new T.BufferAttribute(this.tropfen.rest, 1)); this.tropfen.geo = g;
    const m = new T.Points(g, new T.ShaderMaterial({ transparent: true, depthWrite: false, blending: T.AdditiveBlending, uniforms: { hoehe: { value: 800 } }, vertexShader: "attribute float rest; uniform float hoehe; varying float r; void main(){ r = rest; vec4 p = modelViewMatrix * vec4(position, 1.0); gl_Position = projectionMatrix * p; gl_PointSize = rest > 0.0 ? clamp(hoehe * 0.011 / -p.z, 1.5, 14.0) : 0.0; }", fragmentShader: "varying float r; void main(){ float d = length(gl_PointCoord - 0.5); if (d > 0.5 || r <= 0.0) discard; gl_FragColor = vec4(vec3(1.0, 0.97, 0.9) * (1.0 - d * 2.0) * min(1.0, r * 3.0) * 1.1, 1.0); }" })); m.frustumCulled = false; m.renderOrder = 6; this.szene.add(m); this.tropfen.netz = m;
  }
  // Treffer beim Gegner: Schweiß spritzt, Publikum reagiert
  spritze(staerke, hand = "L") {
    this.stimmung(0.12 + staerke * 0.035); if (!this.figur || this.ruhig) return; const o = this.figur.kopfOrt(_a), t = this.tropfen, s = hand === "L" ? 1 : -1;
    for (let i = 0; i < 10 + staerke * 3; i++) { const k = t.n++ % t.rest.length; t.ort.set([o.x + (Math.random() - 0.5) * 0.12, o.y + (Math.random() - 0.3) * 0.12, o.z + 0.02], k * 3); t.rest[k] = 0.35 + Math.random() * 0.35; t.v[k].set(s * (0.3 + Math.random() * 1.7) + (Math.random() - 0.5), 0.4 + Math.random() * 1.8, (Math.random() - 0.55) * 1.5); }
  }
  // Ich werde getroffen: Kopf ruckt in Schlagrichtung
  stoss(hand, art, k) {
    const s = hand === "L" ? 1 : -1; this.treffer = Math.max(this.treffer, klemm(0.35 + k * 0.6, 0, 1)); this.nach.ende.uniforms.richtung.value.set(art === "aufwaerts" ? 0 : -s, art === "aufwaerts" ? -1 : 0); if (this.ruhig) return;
    if (art === "haken") { this.kopfD.v += s * 5.5 * k; this.kopfQ.v += s * 3.2 * k; } else if (art === "aufwaerts") this.kopfV.v += 5.5 * k; else { this.kopfV.v += 3.4 * k; this.kopfD.v += s * 1.4 * k; } this.stimmung(0.1 + 0.25 * k);
  }
  blockt(hand) { const a = this.haende?.arm[hand]; if (a) a.block = 1; if (!this.ruhig) this.kopfV.v += 0.9; }
  stimmung(k) { this.laune = klemm(this.laune + k, 0, 1); }

  zeichne(dt) {
    this.passe(); if (this.zeitlupe > 0) { this.zeitlupe -= dt; dt *= 0.38; } this.uhr += dt; const s = this.sollIch, c = this.kam, hochkant = this.b < this.h, menue = this.ansicht === "menue", H = this.haende;
    this.n.z = menue ? 0 : s.n; this.x.z = menue ? 0 : s.x; const n = this.n.tick(dt), x = this.x.tick(dt); this.satz.z = menue ? 0 : H?.satz ?? 0; this.dreh.z = menue ? 0 : H?.dreh ?? 0; const satz = this.satz.tick(dt), dreh = this.dreh.tick(dt), kv = this.kopfV.tick(dt), kq = this.kopfQ.tick(dt), kd = this.kopfD.tick(dt);
    this.figur?.zeichne(dt); this.ko = klemm(this.ko + (this.liege ? dt / 1.2 : -dt / 0.5), 0, 1); const f = this.ko * this.ko * (3 - 2 * this.ko), atem = this.ruhig ? 0 : Math.sin(this.uhr * 1.9) * 0.004;
    c.aspect = this.b / this.h; const boden = this.figur?.boden ?? 0;
    if (menue) {
      // Hochkant bleibt über der Tafel nur ein Streifen frei: so weit aufziehen, dass Kopf und Oberkörper hineinpassen
      const g = this.gesicht.tick(dt), frei = 1 - (hochkant ? this.unten ?? 0.4 : 0), hoch = misch(hochkant ? 1.3 : 2.2, 0.62, g) / frei, d = misch(3.35, 1.5, g);
      c.fov = klemm(2 * Math.atan(hoch / 2 / d) * 180 / Math.PI, 20, 74); c.position.set(misch(0.35, 0.16, g), misch(1.5, 1.62, g), d); c.lookAt(0, misch(hochkant ? 1.4 : 1.08, 1.57, g), 0);
    }
    else {
      c.fov = hochkant ? 66 : 58; const vor = Math.max(0, n), rueck = Math.max(0, -n), tief = f * 1.28;
      c.position.set(x * 0.07 + dreh * 0.02, 1.60 - vor * 0.10 - rueck * 0.05 + atem - tief, KAMZ - vor * 0.24 + rueck * 0.36 - satz * 0.17 + f * 0.25);
      c.lookAt(x * 0.02, 1.47 + 0.07 * rueck - vor * 0.02 + f * 0.9 - weich(klemm(boden * 1.3, 0, 1)) * 0.95, -0.1 - boden * 0.5); c.rotateX(kv * 0.5); c.rotateY(-dreh * 0.02 + kd * 0.35); c.rotateZ(-x * 0.03 + kq * 0.35 + f * 0.62 + dreh * 0.008);
    }
    if (menue) { if (hochkant) c.setViewOffset(this.b, this.h, 0, this.h * (this.unten ?? 0.4) / 2, this.b, this.h); else c.setViewOffset(this.b, this.h, -this.b * (this.links ?? 0.42) / 2, 0, this.b, this.h); } else c.clearViewOffset();
    c.updateProjectionMatrix(); c.updateMatrixWorld();
    if (H) { H.g.visible = !menue && this.ko < 0.35; if (H.g.visible) { if (this.figur) { this.figur.kopfOrt(H.ziel); H.g.worldToLocal(H.ziel); } H.zeichne(dt, hochkant, _z.set(x, Math.max(0, -n) * 0.05, 0)); } }
    this.halle.bande.rotation.y = hochkant && !menue ? WINKEL : 0;
    // Publikum: Grundstimmung, die nach Treffern hochgeht und wieder abklingt
    this.laune += ((this.jubelZeit > 0 ? 1 : menue ? 0.10 : 0.16) - this.laune) * (1 - Math.exp(-dt * (this.jubelZeit > 0 ? 3 : 0.55))); this.jubelZeit -= dt; if (this.leute) { this.leute.uniforms.zeit.value = this.uhr; this.leute.uniforms.jubel.value = this.laune; this.leute.uniforms.bewegt.value = this.ruhig ? 0 : 1; }
    this.kegel.uniforms.zeit.value = this.ruhig ? 0 : this.uhr;
    const t = this.tropfen; for (let i = 0; i < t.rest.length; i++) if (t.rest[i] > 0) { t.rest[i] -= dt; t.v[i].y -= 6 * dt; t.ort[i * 3] += t.v[i].x * dt; t.ort[i * 3 + 1] += t.v[i].y * dt; t.ort[i * 3 + 2] += t.v[i].z * dt; } t.geo.attributes.position.needsUpdate = t.geo.attributes.rest.needsUpdate = true; t.netz.material.uniforms.hoehe.value = this.h * this.r.getPixelRatio();
    this.treffer *= Math.exp(-dt * 4.2); const u = this.nach.ende.uniforms; u.licht.value = BELICHTUNG; u.zeit.value = this.ruhig ? 0 : this.uhr; u.treffer.value = this.ruhig ? this.treffer * 0.5 : this.treffer; u.dunkel.value = f * 0.8; u.rand.value = menue ? 0.7 : 1;
    if (this.mitNach) this.nach.zeichne(this.szene, c); else { this.r.setRenderTarget(null); this.r.render(this.szene, c); }
  }
}
const _z = V();
