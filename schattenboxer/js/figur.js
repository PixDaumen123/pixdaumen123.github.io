// Realistische Boxfigur: Körper mit Skelett, Kleidung, Handschuhe, Mimik.
// Die Bewegung wird berechnet (keine festen Animationen), damit die Figur echte Menschen vor der Kamera nachmachen kann.
import * as T from "../lib/three.min.js";
import { klemm } from "./erkennung.js";

const V = (x = 0, y = 0, z = 0) => new T.Vector3(x, y, z), Q = () => new T.Quaternion();
const weich = u => u * u * (3 - 2 * u), misch = (a, b, k) => a + (b - a) * k;
const ORT = new URL("../figuren/", import.meta.url).href;

// ---------- Dateien laden ----------
// Zähler für die Ladeanzeige
export const ladung = { soll: 0, da: 0 };
const zaehle = f => { ladung.soll++; return f.finally(() => { ladung.da++; }); };
const ablage = new Map(), merken = (k, f) => { if (!ablage.has(k)) ablage.set(k, zaehle(f()).catch(e => { ablage.delete(k); throw e; })); return ablage.get(k); };
export const ladeTeile = name => merken("box:" + name, async () => {
  const a = await fetch(ORT + name + ".box"); if (!a.ok) throw new Error("Figur " + name + " fehlt"); const b = await a.arrayBuffer();
  const lang = new Uint32Array(b, 4, 1)[0], kopf = JSON.parse(new TextDecoder().decode(new Uint8Array(b, 8, lang))), ab = 8 + lang, ART = { u1: Uint8Array, i1: Int8Array, u2: Uint16Array, i2: Int16Array, u4: Uint32Array };
  const lies = ([o, n, t]) => new ART[t](b, ab + o, n);
  kopf.netze = {};
  for (const t of kopf.teile) {
    const g = new T.BufferGeometry(), roh = lies(t.pos), pos = new Float32Array(t.n * 3); for (let i = 0; i < t.n; i++) for (let k = 0; k < 3; k++) pos[i * 3 + k] = t.lo[k] + roh[i * 4 + k] / 65535 * t.sp[k];
    const ru = lies(t.uv), uv = new Float32Array(t.n * 2); for (let i = 0; i < t.n; i++) for (let k = 0; k < 2; k++) uv[i * 2 + k] = t.ulo[k] + ru[i * 2 + k] / 65535 * t.usp[k];
    g.setAttribute("position", new T.BufferAttribute(pos, 3)); g.setAttribute("normal", new T.BufferAttribute(lies(t.nor), 4, true)); g.setAttribute("uv", new T.BufferAttribute(uv, 2)); g.setIndex(new T.BufferAttribute(lies(t.idx), 1));
    if (t.si) { g.setAttribute("skinIndex", new T.BufferAttribute(lies(t.si), 4)); g.setAttribute("skinWeight", new T.BufferAttribute(lies(t.sw), 4, true)); }
    if (t.farbe) g.setAttribute("maske", new T.BufferAttribute(lies(t.farbe), 3, true));
    if (t.morph) { g.morphTargetsRelative = true; g.morphAttributes.position = []; g.userData.morph = Object.keys(t.morph); for (const [mx, wo, was] of Object.values(t.morph)) { const d = new Float32Array(t.n * 3), i = lies(wo), w = lies(was); for (let j = 0; j < i.length; j++) for (let k = 0; k < 3; k++) d[i[j] * 3 + k] = w[j * 3 + k] / 32767 * mx; g.morphAttributes.position.push(new T.BufferAttribute(d, 3)); } }
    kopf.netze[t.name] = g;
  }
  return kopf;
});
export const ladeBild = (name, farbe = true, wieder = false) => merken("bild:" + name + farbe, async () => {
  const a = await fetch(ORT + name + ".webp"); if (!a.ok) throw new Error("Bild " + name + " fehlt");
  const t = new T.Texture(await createImageBitmap(await a.blob(), { imageOrientation: "flipY", premultiplyAlpha: "none", colorSpaceConversion: "none" }));
  t.flipY = false; if (farbe) t.colorSpace = T.SRGBColorSpace; t.anisotropy = 8; t.generateMipmaps = true; t.minFilter = T.LinearMipmapLinearFilter; if (wieder) t.wrapS = t.wrapT = T.RepeatWrapping; t.needsUpdate = true; return t;
});
const leinwand = (b, h) => { const c = document.createElement("canvas"); c.width = b; c.height = h; return c; };

// Ledernarben und Stoff als kachelbares Relief, einmal berechnet
function relief(n, hoehe, staerke) {
  const h = new Float32Array(n * n); for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) h[y * n + x] = hoehe(x, y, n);
  const d = new Uint8Array(n * n * 4), q = (x, y) => h[((y + n) % n) * n + (x + n) % n];
  for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) { const a = (q(x - 1, y) - q(x + 1, y)) * staerke, b = (q(x, y - 1) - q(x, y + 1)) * staerke, l = Math.hypot(a, b, 1), i = (y * n + x) * 4; d[i] = (a / l * 0.5 + 0.5) * 255; d[i + 1] = (b / l * 0.5 + 0.5) * 255; d[i + 2] = (1 / l * 0.5 + 0.5) * 255; d[i + 3] = 255; }
  const t = new T.DataTexture(d, n, n); t.wrapS = t.wrapT = T.RepeatWrapping; t.generateMipmaps = true; t.minFilter = T.LinearMipmapLinearFilter; t.magFilter = T.LinearFilter; t.anisotropy = 8; t.needsUpdate = true; return t;
}
const RELIEF = {}; let saat = 7; const zuf = () => (saat = (saat * 16807) % 2147483647) / 2147483647;
export const leder = () => RELIEF.leder ??= (() => { const N = 256, z = 340, p = Array.from({ length: z }, () => [zuf() * N, zuf() * N]); return relief(N, (x, y) => { let a = 1e9, b = 1e9; for (const [u, v] of p) { let dx = Math.abs(x - u), dy = Math.abs(y - v); if (dx > N / 2) dx = N - dx; if (dy > N / 2) dy = N - dy; const d = dx * dx + dy * dy; if (d < a) { b = a; a = d; } else if (d < b) b = d; } return Math.min(1, (Math.sqrt(b) - Math.sqrt(a)) / 4); }, 0.5); })();
export const gewebe = () => RELIEF.gewebe ??= relief(64, (x, y) => (Math.sin(x / 64 * Math.PI * 16) * ((y >> 2) & 1 ? 1 : -1) + Math.sin(y / 64 * Math.PI * 16)) * 0.25, 0.5);

// ---------- Oberflächen ----------
// Haut: Licht dringt etwas ein (rötliche Schattenkante), Schweiß glänzt, Foto kann aufs Gesicht gelegt werden
function hautstoff(bild, rel, info) {
  const m = new T.MeshStandardMaterial({ map: bild, normalMap: rel, normalScale: new T.Vector2(0.9, 0.9), roughness: 0.5, envMapIntensity: 0.8 });
  m.u = { foto: { value: null }, fotoAn: { value: 0 }, rahmen: { value: new T.Vector4(0.14, 0.188, 1.7, 0) }, ton: { value: new T.Color(1, 1, 1) }, rot: { value: 0 } };
  m.customProgramCacheKey = () => "haut" + info.auge.join();      // der Shader enthält Maße des Kopfes
  m.onBeforeCompile = s => {
    Object.assign(s.uniforms, m.u);
    s.vertexShader = s.vertexShader.replace("#include <common>", "#include <common>\nvarying vec3 vRuhe; varying float vVorn; uniform float fotoAn; uniform vec4 rahmen;").replace("#include <begin_vertex>", "#include <begin_vertex>\nvRuhe = position; vVorn = normal.z;")
      // Unter einem Foto gilt eine glatte Wölbung statt der Nasen- und Lippenform des Modells
      .replace("#include <beginnormal_vertex>", `vec3 objectNormal = vec3(normal); { vec2 e = vec2(position.x / rahmen.x, (position.y - rahmen.z) / rahmen.y + 0.51) / vec2(0.47, 0.485); float k = fotoAn * (1.0 - smoothstep(0.85, 1.05, length(e))) * step(${(info.auge[2] - 0.07).toFixed(3)}, position.z);
        objectNormal = normalize(mix(objectNormal, normalize(vec3(position.x * 9.0, (position.y - rahmen.z + rahmen.y * 0.5) * 5.0, 0.9)), k * 0.9)); }`);
    s.fragmentShader = s.fragmentShader.replace("#include <common>", "#include <common>\nvarying vec3 vRuhe; varying float vVorn; uniform sampler2D foto; uniform float fotoAn; uniform vec4 rahmen; uniform vec3 ton; uniform float rot;")
      .replace("#include <map_fragment>", `#include <map_fragment>
        diffuseColor.rgb *= ton; float fotoK = 0.0;
        if (fotoAn > 0.0) { vec2 q = vec2(vRuhe.x / rahmen.x + 0.5, 1.0 - (rahmen.z - vRuhe.y) / rahmen.y), e = (q - vec2(0.5, 0.51)) / vec2(0.47, 0.485);
          fotoK = (1.0 - smoothstep(0.84, 1.02, length(e))) * smoothstep(${(info.auge[2] - 0.075).toFixed(3)}, ${(info.auge[2] - 0.045).toFixed(3)}, vRuhe.z) * fotoAn; vec3 f = texture2D(foto, clamp(q, 0.0, 1.0)).rgb; diffuseColor.rgb = mix(diffuseColor.rgb, f, fotoK); }
        diffuseColor.rgb = mix(diffuseColor.rgb, diffuseColor.rgb * vec3(1.05, 0.62, 0.58), rot * smoothstep(0.1, 0.6, vVorn) * smoothstep(${(info.auge[1] - 0.13).toFixed(3)}, ${(info.auge[1] - 0.06).toFixed(3)}, vRuhe.y));`)
      .replace("#include <normal_fragment_maps>", T.ShaderChunk.normal_fragment_maps.replace("mapN.xy *= normalScale;", "mapN.xy *= normalScale * (1.0 - fotoK);"))
      .replace("#include <lights_fragment_end>", `#include <lights_fragment_end>
        vec3 hell = reflectedLight.directDiffuse / max(diffuseColor.rgb, vec3(0.02)); float l = dot(hell, vec3(0.333));
        reflectedLight.directDiffuse *= mix(vec3(1.0), vec3(1.16, 0.97, 0.90), exp(-l * 5.0) * smoothstep(0.0, 0.05, l));
        float rand_ = pow(1.0 - saturate(dot(normalize(vViewPosition), normal)), 3.0); reflectedLight.indirectDiffuse += diffuseColor.rgb * vec3(0.10, 0.045, 0.03) * rand_;`);
  };
  return m;
}
// Stoff und Leder mit zwei Farben aus einer Maske (Rot = Hauptfarbe, Grün = zweite Farbe, Blau = Tiefe)
function zweifarbig(opt, a, b) {
  const m = new T.MeshPhysicalMaterial(opt); m.u = { a: { value: new T.Color(a) }, b: { value: new T.Color(b) }, glut: { value: 0 } };
  m.onBeforeCompile = s => {
    Object.assign(s.uniforms, m.u);
    s.vertexShader = s.vertexShader.replace("#include <common>", "#include <common>\nattribute vec3 maske; varying vec3 vMaske;").replace("#include <begin_vertex>", "#include <begin_vertex>\nvMaske = maske;");
    s.fragmentShader = s.fragmentShader.replace("#include <common>", "#include <common>\nvarying vec3 vMaske; uniform vec3 a; uniform vec3 b; uniform float glut;")
      .replace("#include <color_fragment>", "#include <color_fragment>\ndiffuseColor.rgb = mix(b, a, smoothstep(0.35, 0.65, vMaske.r)) * mix(0.55, 1.0, vMaske.b);")
      .replace("#include <emissivemap_fragment>", "#include <emissivemap_fragment>\ntotalEmissiveRadiance += a * glut * (0.25 + 0.75 * pow(1.0 - saturate(dot(normalize(vViewPosition), normal)), 1.5));");
  };
  return m;
}
export const handschuhstoff = farbe => zweifarbig({ roughness: 0.42, clearcoat: 0.55, clearcoatRoughness: 0.28, normalMap: leder(), normalScale: new T.Vector2(0.35, 0.35), envMapIntensity: 1 }, farbe, "#EDEDE6");

// Schriftzug auf dem Hosenbund
function bundbild(text, grund, schrift) {
  const c = leinwand(2048, 96), g = c.getContext("2d"); g.fillStyle = grund; g.fillRect(0, 0, 2048, 96); g.fillStyle = "rgba(0,0,0,.14)"; for (let y = 6; y < 96; y += 9) g.fillRect(0, y, 2048, 2);
  g.fillStyle = schrift; g.font = "58px 'Bowlby One'"; g.textAlign = "center"; g.textBaseline = "middle"; for (const x of [1024, 0, 2048]) g.fillText(text, x, 51);
  const t = new T.CanvasTexture(c); t.colorSpace = T.SRGBColorSpace; t.anisotropy = 8; return t;
}

// ---------- Rechenhilfen für die Haltung ----------
const _a = V(), _b = V(), _c = V(), _m = new T.Matrix4(), _q = Q(), _q2 = Q();
// Drehung, die Richtung d und Gelenkachse n der Ruhehaltung auf die neuen legt
const dreiachs = (aus, d, n) => { _a.copy(d).normalize(); _b.copy(n).addScaledVector(_a, -n.dot(_a)).normalize(); _c.crossVectors(_a, _b); _m.makeBasis(_a, _b, _c); return aus.setFromRotationMatrix(_m); };
class Glied {   // zwei Knochen mit einem Gelenk: Arm oder Bein
  constructor(s, e, h, pol) {
    this.l1 = s.distanceTo(e); this.l2 = e.distanceTo(h); this.d1 = V().subVectors(e, s).normalize(); this.d2 = V().subVectors(h, e).normalize();
    const r = V().subVectors(h, s).normalize(), q = pol ? pol.clone() : V().subVectors(e, s); q.addScaledVector(r, -q.dot(r)).normalize(); this.n = V().crossVectors(q, r).normalize();
    this.r1 = dreiachs(Q(), this.d1, this.n).invert(); this.r2 = dreiachs(Q(), this.d2, this.n).invert(); this.E = V(); this.H = V(); this.u = V(); this.f = V(); this.nn = V(); this.q1 = Q(); this.q2 = Q(); this.r = V(); this.p = V();
  }
  loese(S, ziel, pol, dehnen = 0.995) {
    const { r, p } = this, max = (this.l1 + this.l2) * dehnen; r.subVectors(ziel, S); const d = klemm(r.length(), Math.abs(this.l1 - this.l2) + 0.03, max); r.normalize();
    const a = (this.l1 ** 2 - this.l2 ** 2 + d * d) / (2 * d), h = Math.sqrt(Math.max(1e-6, this.l1 ** 2 - a * a)); p.copy(pol).addScaledVector(r, -pol.dot(r)); if (p.lengthSq() < 1e-6) p.set(0, -1, 0); p.normalize();
    this.E.copy(S).addScaledVector(r, a).addScaledVector(p, h); this.H.copy(S).addScaledVector(r, d); this.u.subVectors(this.E, S).normalize(); this.f.subVectors(this.H, this.E).normalize(); this.nn.crossVectors(p, r).normalize();
    dreiachs(this.q1, this.u, this.nn).multiply(this.r1); dreiachs(this.q2, this.f, this.nn).multiply(this.r2);
  }
}
class Feder { constructor(hart, daempf, x = 0) { this.k = hart; this.d = daempf; this.x = x; this.v = 0; this.z = x; } tick(dt) { let r = dt; while (r > 0) { const h = Math.min(r, 0.008); this.v += (this.k * (this.z - this.x) - this.d * this.v) * h; this.x += this.v * h; r -= h; } return this.x; } }
class Feder3 { constructor(hart, daempf) { this.k = hart; this.d = daempf; this.x = V(); this.v = V(); this.z = V(); } tick(dt) { let r = dt; while (r > 0) { const h = Math.min(r, 0.008); this.v.addScaledVector(_a.subVectors(this.z, this.x), this.k * h).multiplyScalar(Math.max(0, 1 - this.d * h)); this.x.addScaledVector(this.v, h); r -= h; } return this.x; } }

// Ablauf eines Schlags: kurzes Ausholen, schneller Weg nach vorn, Treffer, zurück. u = 0..1
const TREFFER = 0.34;
export function schlaglauf(u) { return u < 0.10 ? -0.10 * weich(u / 0.10) : u < TREFFER ? misch(-0.10, 1, 1 - (1 - (u - 0.10) / (TREFFER - 0.10)) ** 2.2) : u < 0.44 ? 1 : 1 - weich((u - 0.44) / 0.56); }

export class Figur {
  static async lade(profil) {
    const m = profil.modell, info = await ladeTeile(m), [hs] = await Promise.all([ladeTeile("handschuh")]), n = info.netze, bild = {};
    const auf = [["haut", "haut_" + m, true], ["hautN", `haut_${m}_n`, false], ["auge", "auge_" + (profil.auge ?? "brown"), true], ["braue", "braue_" + m, true], ["wimper", "wimpern", true], ["schuh", "schuhe", true]];
    if (n.haar) auf.push(["haar", "haar_" + m, true]); if (n.oberteil) { const o = profil.oberteil ?? "hemd"; auf.push(["oben", o, true], ["obenN", o + "_n", false]); } if (n.anzug) { const a = profil.anzug ?? "anzug"; auf.push(["anzug", a, true], ["anzugN", a + "_n", false]); }
    await Promise.all(auf.map(async ([k, d, f]) => { bild[k] = await ladeBild(d, f, k.startsWith("oben") || k.startsWith("anzug")); }));
    return new Figur(profil, info, hs, bild);
  }
  constructor(profil, info, hs, bild) {
    this.p = profil; this.info = info; const G = this.G = {}; for (const [k, v] of Object.entries(info.gelenke)) G[k] = V(...v);
    this.mass = klemm(1.70 / info.groesse, 1, 1.09); this.wurzel = new T.Group(); this.wurzel.scale.setScalar(this.mass); this.kippe = new T.Group(); this.wurzel.add(this.kippe);
    // Knochen liegen flach nebeneinander, ihre Lage wird direkt gesetzt
    this.kn = {}; const kn = info.knochen.map(k => { const b = new T.Bone(); b.matrixAutoUpdate = false; b.pos = G[k].clone(); b.q = Q(); this.kn[k] = b; this.kippe.add(b); return b; });
    this.skelett = new T.Skeleton(kn, info.knochen.map(k => new T.Matrix4().makeTranslation(-G[k].x, -G[k].y, -G[k].z)));
    const M = this.stoffe = {}, dunkel = "#15181A", farbe = profil.farbe;
    M.haut = hautstoff(bild.haut, bild.hautN, info); M.haut.u.ton.value.set(profil.haut ?? "#F6E6DA");
    M.augen = new T.MeshPhysicalMaterial({ map: bild.auge, alphaTest: 0.5, color: "#D8D2CC", roughness: 0.15, clearcoat: 1, clearcoatRoughness: 0.05 });
    const haarig = (b, f, v = 0.4) => new T.MeshStandardMaterial({ map: b, color: f ?? "#FFFFFF", alphaTest: v, roughness: 0.62, side: T.DoubleSide, alphaToCoverage: true });
    M.brauen = haarig(bild.braue, profil.brauen, 0.25); M.wimpern = haarig(bild.wimper, "#201814", 0.3); if (bild.haar) M.haar = haarig(bild.haar, null, 0.35);
    M.schuhe = new T.MeshStandardMaterial({ map: bild.schuh, roughness: 0.6 });
    M.hose = zweifarbig({ roughness: 0.36, sheen: 0.6, sheenRoughness: 0.4, sheenColor: new T.Color(farbe), side: T.DoubleSide, normalMap: gewebe(), normalScale: new T.Vector2(0.12, 0.12), envMapIntensity: 0.9 }, profil.saum ?? "#F1F1EA", profil.hose ?? farbe);
    M.bund = new T.MeshStandardMaterial({ map: bundbild(profil.bund ?? "SCHATTENBOXER", profil.saum ?? "#F1F1EA", profil.hose ?? farbe), roughness: 0.7, side: T.DoubleSide });
    if (bild.oben) M.oberteil = new T.MeshStandardMaterial({ map: bild.oben, normalMap: bild.obenN, color: profil.hemd ?? "#FFFFFF", roughness: 0.85, side: T.DoubleSide });
    if (bild.anzug) M.anzug = new T.MeshStandardMaterial({ map: bild.anzug, normalMap: bild.anzugN, roughness: 0.88, side: T.DoubleSide });
    M.kopfschutz = zweifarbig({ roughness: 0.46, clearcoat: 0.4, clearcoatRoughness: 0.35, normalMap: leder(), normalScale: new T.Vector2(0.3, 0.3) }, farbe, dunkel);
    this.netze = {};
    for (const [k, g] of Object.entries(info.netze)) {
      if (k === "unterarm") continue;
      if (!g.attributes.skinIndex) { const n = g.attributes.position.count, i = new Uint8Array(n * 4), w = new Uint8Array(n * 4); for (let j = 0; j < n; j++) { i[j * 4] = info.knochen.indexOf("kopf"); w[j * 4] = 255; } g.setAttribute("skinIndex", new T.BufferAttribute(i, 4)); g.setAttribute("skinWeight", new T.BufferAttribute(w, 4, true)); }
      const s = new T.SkinnedMesh(g, M[k]); s.bind(this.skelett, new T.Matrix4()); s.frustumCulled = false; s.boundingSphere = new T.Sphere(V(0, 1, 0), 2); s.castShadow = !["brauen", "wimpern", "augen"].includes(k); s.receiveShadow = true; if (g.userData.morph) { s.morphTargetInfluences = g.userData.morph.map(() => 0); s.morphNamen = g.userData.morph; } this.netze[k] = s; this.kippe.add(s);
    }
    M.handschuh = handschuhstoff(farbe); this.arm = {}; this.bein = {};
    for (const [h, s] of [["L", 1], ["R", -1]]) {
      const g = new T.Group(), n = new T.Mesh(hs.netze.handschuh, M.handschuh.clone()); n.material.onBeforeCompile = M.handschuh.onBeforeCompile; const u = M.handschuh.u; n.material.u = { a: u.a, b: u.b, glut: { value: 0 } }; const eigen = n.material.u; n.material.onBeforeCompile = sh => { M.handschuh.onBeforeCompile(sh); sh.uniforms.glut = eigen.glut; };
      n.scale.x = s; n.castShadow = n.receiveShadow = true; if (s < 0) n.material.side = T.DoubleSide; g.add(n); g.matrixAutoUpdate = false; this.kippe.add(g);
      const f3 = new Feder3(260, 27);
      this.arm[h] = { s, handschuh: g, netz: n, glied: new Glied(G["oberarm" + h], G["unterarm" + h], G["hand" + h]), ab: f3, ziel: V(), S: V(), auf: V(), dreh: Q(), schlag: null, aushol: null, holK: 0, offen: new Feder(90, 16, 0), stoss: V() };
      this.bein[h] = { s, glied: new Glied(G["schenkel" + h], G["wade" + h], G["fuss" + h], V(0, 0, 1)), S: V(), F: V(s * 0.17, G["fuss" + h].y, 0), ruhe: h === "L" ? V(0.15, 0, 0.20) : V(-0.19, 0, -0.17), hoch: 0 };
    }
    if (profil.foto) this.setzeFoto(profil.foto);
    this.neig = new Feder(70, 14.5); this.quer = new Feder(60, 13); this.dreh = new Feder(230, 24); this.tief = new Feder(90, 15); this.vor = new Feder(150, 20);
    this.kopfV = new Feder(170, 13); this.kopfQ = new Feder(170, 13); this.kopfD = new Feder(170, 13); this.rumpfV = new Feder(120, 13);
    this.uhr = Math.random() * 20; this.takt = Math.random() * 6; this.boden = 0; this.liegt = false; this.jubelt = false; this.jubel = 0; this.schmerz = 0; this.blinzeln = 2; this.soll = { n: 0, x: 0, deckung: { L: true, R: true } }; this.q = { huefte: Q(), brust: Q(), kopf: Q() };
  }
  // Selfie aufs Gesicht. Die Augen des Modells werden geschlossen, denn die Augen kommen vom Foto.
  setzeFoto(bild) {
    const c = leinwand(384, 480), g = c.getContext("2d", { willReadFrequently: true }); g.imageSmoothingQuality = "high"; g.drawImage(bild, 0, 0, 384, 480); const u = this.stoffe.haut.u, f = this.info.foto; if (!f) return;
    const mittel = (x, y, b, h) => { const d = g.getImageData(x, y, b, h).data; let r = 0, gr = 0, bl = 0; for (let i = 0; i < d.length; i += 4) { r += d[i]; gr += d[i + 1]; bl += d[i + 2]; } const n = d.length / 4; return [r / n, gr / n, bl / n]; };
    const p = [mittel(96, 250, 56, 50), mittel(232, 250, 56, 50), mittel(160, 110, 64, 40)].sort((a, b) => a[0] - b[0])[1];
    if (p[0] > p[1] * 1.04 && p[1] > p[2] * 0.9 && p[0] > 40) { const z = new T.Color().setRGB(p[0] / 255, p[1] / 255, p[2] / 255, T.SRGBColorSpace), e = new T.Color(this.p.modell === "frau" ? "#D9A78A" : "#D2A583"); u.ton.value.setRGB(klemm(z.r / e.r, 0.08, 1.5), klemm(z.g / e.g, 0.06, 1.5), klemm(z.b / e.b, 0.05, 1.5)); this.hautton = u.ton.value; }
    const t = new T.CanvasTexture(c); t.colorSpace = T.SRGBColorSpace; t.anisotropy = 8; u.foto.value = t; u.fotoAn.value = 1; u.rahmen.value.set(f.b, f.h, f.oben, 0); this.foto = true; for (const n of ["augen", "brauen", "wimpern"]) if (this.netze[n]) this.netze[n].visible = false;
  }
  // zustand = {n: Neigung -1..1, x: Kopf seitlich, deckung}, haende = Abweichung von der Deckung je Hand (nur echte Menschen)
  setze(zustand, haende) {
    this.soll = zustand; for (const h of ["L", "R"]) { const a = this.arm[h], q = haende?.[h]; if (q) a.ab.z.set(klemm(q.x, -0.6, 0.6) * 1.15, klemm(q.y, -0.7, 0.7) * 1.15, klemm(q.z, -0.4, 0.4)); else a.ab.z.set(0, 0, 0); a.offen.z = q ? 0 : zustand.deckung?.[h] ? 0 : 1; }
  }
  schlage(hand, art, dauer = 0.42) { const a = this.arm[hand]; a.schlag = { art, t: 0, dauer }; a.aushol = null; }
  holeAus(hand, art, dauer) { this.arm[hand].aushol = { art, t: 0, dauer }; }
  brichAb() { this.arm.L.aushol = this.arm.R.aushol = null; }
  getroffen(hand, art, staerke) {
    const k = klemm(staerke / 9, 0.3, 1.4), s = hand === "L" ? 1 : -1; this.schmerz = Math.max(this.schmerz, 0.45 + 0.6 * k);
    if (art === "aufwaerts") { this.kopfV.v -= 13 * k; this.rumpfV.v -= 3.4 * k; } else if (art === "haken") { this.kopfD.v += s * 17 * k; this.kopfQ.v += s * 8 * k; this.quer.v += s * 2.4 * k; } else { this.kopfV.v -= 9 * k; this.kopfD.v += s * 4 * k; this.rumpfV.v -= 4.2 * k; }
  }
  zeichne(dt) {
    this.uhr += dt; const t = this.uhr, G = this.G, kn = this.kn, soll = this.soll, A = this.arm;
    this.boden = klemm(this.boden + (this.liegt ? dt / 1.15 : -dt / 0.6), 0, 1); this.jubel = klemm(this.jubel + (this.jubelt ? dt * 2.2 : -dt * 2.2), 0, 1); const fall = this.boden, jub = weich(this.jubel), stehend = 1 - weich(klemm(fall * 2, 0, 1));
    // Schläge und Ausholen bewegen den ganzen Körper: Hüfte und Schulter gehen mit
    let dreh = 0, vor = 0, tief = 0, neig = 0;
    for (const h of ["L", "R"]) {
      const a = A[h]; a.lauf = 0; if (a.schlag) { a.schlag.t += dt; const u = a.schlag.t / a.schlag.dauer; if (u >= 1) a.schlag = null; else { a.lauf = schlaglauf(u); a.art = a.schlag.art; } }
      if (a.aushol) { a.aushol.t += dt; if (a.aushol.t > a.aushol.dauer + 0.3) a.aushol = null; } const z = a.aushol ? weich(klemm(a.aushol.t / Math.min(0.34, a.aushol.dauer), 0, 1)) : 0; a.holK += (z - a.holK) * (1 - Math.exp(-dt * (a.aushol ? 18 : 30))); if (a.aushol) a.holArt = a.aushol.art;
      const l = a.lauf, k = a.art === "haken" ? 1.15 : a.art === "aufwaerts" ? 0.75 : 0.85; dreh -= a.s * (0.62 * k * l - 0.42 * a.holK * (a.holArt === "haken" ? 1.35 : 1)); vor += 0.20 * Math.max(0, l) * (a.art === "gerade" ? 1.2 : 0.8); neig += 0.16 * Math.max(0, l); tief += a.holArt === "aufwaerts" ? 0.07 * a.holK : 0; if (a.art === "aufwaerts") tief += 0.05 * Math.max(0, 1 - Math.abs(l)) * (a.schlag ? 1 : 0);
    }
    this.dreh.z = dreh; this.vor.z = vor; this.tief.z = tief + 0.05; this.neig.z = klemm(soll.n ?? 0, -1, 1); this.quer.z = klemm(soll.x ?? 0, -1, 1) * 0.10; this.kopfV.z = this.kopfQ.z = this.kopfD.z = this.rumpfV.z = 0;
    for (const f of [this.dreh, this.vor, this.tief, this.neig, this.quer, this.kopfV, this.kopfQ, this.kopfD, this.rumpfV]) f.tick(dt);
    const n = this.neig.x, D = this.dreh.x, atem = Math.sin(t * 2.3), wipp = Math.sin(t * 6.1), schau = Math.sin(t * 0.83) * 0.5 + Math.sin(t * 1.37) * 0.5;
    this.wurzel.position.set(-this.quer.x, 0, this.vor.x + 0.10 * n);
    // Sturz nach hinten: erst knicken die Knie ein, dann kippt der Körper, kleiner Nachfederer am Boden
    const kn1 = weich(klemm(fall / 0.4, 0, 1)), ki = klemm((fall - 0.22) / 0.56, 0, 1) ** 1.9, nach = fall > 0.78 ? Math.sin((fall - 0.78) / 0.22 * Math.PI) * 0.035 : 0;
    this.kippe.rotation.set(-ki * 1.50 + nach, 0, ki * 0.16); this.kippe.position.set(0, ki * 0.13, -ki * 0.15);

    // Becken und Wirbelsäule
    const beug = this.tief.x + 0.045 * Math.abs(n) + 0.012 * wipp * stehend + kn1 * 0.30 * (1 - ki) + ki * 0.03, hue = V(this.quer.x * 0.55 + 0.012 * Math.sin(t * 3.05) * stehend, G.huefte.y - beug, G.huefte.z - 0.05 * n - 0.04 * this.vor.x);
    const eul = (q, x, y, z) => q.setFromEuler(_e.set(x, y, z, "YXZ")), grund = (this.p.stellung ?? -0.42) * stehend;       // seitliche Boxstellung
    const vorn = 0.10 + 0.40 * Math.max(0, n) + 0.42 * Math.min(0, n) - this.rumpfV.x * -0.5, dreieck = (x, y, z) => [x, y, z];
    const qH = eul(this.q.huefte, vorn * 0.35, grund * 0.8 + D * 0.45, -this.quer.x * 0.5);
    kn.huefte.pos.copy(hue); kn.huefte.q.copy(qH); let eltern = "huefte"; const kette = (k, x, y, z) => { const b = kn[k], p = kn[eltern]; b.pos.copy(G[k]).sub(G[eltern]).applyQuaternion(p.q).add(p.pos); b.q.copy(p.q).multiply(eul(_q, x, y, z)); eltern = k; };
    kette("bauch", vorn * 0.22, D * 0.16, this.quer.x * 0.9); kette("rumpf", vorn * 0.24 + 0.006 * atem, D * 0.18, this.quer.x * 0.9); kette("brust", vorn * 0.26 + 0.010 * atem, D * 0.24, this.quer.x * 0.4);
    // Kopf bleibt auf den Gegner gerichtet
    const gier = grund * 0.8 + D * 1.03, blickX = 0.10 - 0.05 * n; const b0 = kn.brust; kn.hals.pos.copy(G.hals).sub(G.brust).applyQuaternion(b0.q).add(b0.pos); eul(_q, blickX + vorn * 0.35 - this.kopfV.x * -0.5, gier * 0.42 + this.kopfD.x * 0.45, -this.kopfQ.x * 0.4); kn.hals.q.copy(_q);
    kn.kopf.pos.copy(G.kopf).sub(G.hals).applyQuaternion(kn.hals.q).add(kn.hals.pos); eul(kn.kopf.q, blickX + 0.02 * schau + this.kopfV.x, gier * 0.06 + 0.05 * schau * stehend + this.kopfD.x, -this.quer.x * 0.8 - this.kopfQ.x + 0.02 * Math.sin(t * 1.9));

    for (const h of ["L", "R"]) {
      const a = A[h], s = a.s, l = a.lauf, k = a.holK, ab = a.ab.tick(dt), offen = a.offen.tick(dt), sk = kn["schluessel" + h];
      // Schulter schiebt beim Schlag nach vorn
      sk.pos.copy(G["schluessel" + h]).sub(G.brust).applyQuaternion(b0.q).add(b0.pos); sk.q.copy(b0.q).multiply(eul(_q, 0, -s * (0.30 * Math.max(0, l) - 0.22 * k + 0.10), s * (0.10 + 0.10 * Math.max(0, l) + (a.art === "haken" ? 0.08 * l : 0) + 0.35 * jub)));
      a.S.copy(G["oberarm" + h]).sub(G["schluessel" + h]).applyQuaternion(sk.q).add(sk.pos);
      // Deckung: Fäuste neben dem Kinn, folgt Kopf und Oberkörper
      const kopf = kn.kopf.pos, z = a.ziel.set(s * (0.108 + 0.062 * offen) + 0.0, kopf.y - 0.085 - 0.115 * offen + 0.008 * Math.sin(t * 2.3 + s), kopf.z + 0.185 + (s > 0 ? 0.06 : 0) + 0.02 * offen); z.x += (kopf.x) * 0.9; z.x += ab.x; z.y += ab.y; z.z += ab.z;
      a.auf.set(s * 0.8, 0.35, 0.25); let ell = _p.set(s * 0.38, -1, -0.12), straff = 0.985;
      if (k > 0.001) { const w = a.holArt; z.x += s * k * (w === "haken" ? 0.24 : w === "gerade" ? 0.05 : 0.07); z.y += k * (w === "aufwaerts" ? -0.36 : w === "haken" ? -0.03 : -0.06); z.z += k * (w === "haken" ? -0.18 : w === "gerade" ? -0.17 : -0.12); if (w === "haken") ell.y += 0.9 * k; }
      if (l) {
        const w = a.art, p = Math.max(0, l), ruck = Math.min(0, l); a.bogen = a.schlag ? Math.sin(Math.PI * klemm(a.schlag.t / a.schlag.dauer / TREFFER, 0, 1)) : 0;
        if (w === "gerade") { _z.set(s * 0.015, 1.60 / this.mass, z.z + 0.62); z.lerp(_z, p); z.z += ruck * 0.6; a.auf.lerp(_o.set(0, 1, 0.1), p); ell.lerp(_o.set(s * 0.8, -0.7, 0), p); straff = 0.997; }
        else if (w === "haken") { _z.set(-s * 0.05, 1.60 / this.mass, z.z + 0.40); z.lerp(_z, p); z.x += s * 0.30 * a.bogen; z.z += 0.05 * a.bogen; a.auf.lerp(_o.set(s * 0.35, 1, 0), p); ell.lerp(_o.set(s * 1, 0.25, -0.1), klemm(p + a.bogen * 0.6, 0, 1)); }
        else { _z.set(s * 0.02, 1.62 / this.mass, z.z + 0.32); z.lerp(_z, p); z.y -= 0.34 * a.bogen; z.z += 0.03 * a.bogen; a.auf.lerp(_o.set(0, 0.1, 1), klemm(p + a.bogen, 0, 1)); ell.lerp(_o.set(s * 0.25, -1, -0.2), p); }
      }
      if (jub) { z.lerp(_z.set(s * 0.34, kopf.y + 0.40 + 0.03 * Math.sin(t * 7 + s), kopf.z + 0.02), jub); ell.lerp(_o.set(s, 0, 0.2), jub); a.auf.lerp(_o.set(0, 0, 1), jub); }
      if (fall > 0) { z.lerp(_z.set(s * 0.62, kn.brust.pos.y + 0.10, kn.brust.pos.z - 0.02), weich(klemm((fall - 0.12) / 0.6, 0, 1))); ell.lerp(_o.set(s, -0.4, 0), fall); a.auf.lerp(_o.set(0, 0, 1), fall); }
      z.x += a.stoss.x; z.y += a.stoss.y; z.z += a.stoss.z; a.stoss.multiplyScalar(Math.exp(-dt * 9));
      const g = a.glied; g.loese(a.S, z, ell, straff);
      const o1 = kn["oberarm" + h], o2 = kn["oberarmB" + h], u1 = kn["unterarm" + h], u2 = kn["unterarmB" + h], ha = kn["hand" + h];
      o1.pos.copy(a.S); _q.setFromUnitVectors(_a.copy(g.d1).applyQuaternion(sk.q), g.u).multiply(sk.q); o1.q.copy(_q).slerp(g.q1, 0.45); o2.q.copy(g.q1); o2.pos.copy(G["oberarmB" + h]).sub(G["oberarm" + h]).applyQuaternion(g.q1).add(a.S);
      u1.pos.copy(g.E); u1.q.copy(g.q2);
      // Handschuh: zeigt in Richtung Unterarm, Handrücken nach "auf"
      _b.copy(a.auf).addScaledVector(g.f, -a.auf.dot(g.f)).normalize(); _c.crossVectors(_b, g.f); _m.makeBasis(_c, _b, g.f); _q2.setFromRotationMatrix(_m); if (!a.fest) { a.dreh.copy(_q2); a.fest = true; } a.dreh.slerp(_q2, 1 - Math.exp(-dt * 26));
      const gh = a.handschuh; _z.copy(g.H).addScaledVector(g.f, -0.012); gh.matrix.compose(_z, a.dreh, _eins); gh.matrixWorldNeedsUpdate = true; a.netz.material.u.glut.value = a.aushol ? weich(klemm(a.aushol.t / a.aushol.dauer, 0, 1)) * 0.55 : 0;
      u2.pos.copy(G["unterarmB" + h]).sub(G["unterarm" + h]).applyQuaternion(g.q2).add(g.E); u2.q.copy(g.q2); ha.pos.copy(g.H); ha.q.copy(g.q2);

      // Beine: kleine Ausgleichsschritte statt festgeklebter Füße
      const b = this.bein[h], th = kn["schenkel" + h]; b.S.copy(G["schenkel" + h]).sub(G.huefte).applyQuaternion(qH).add(hue);
      const takt = Math.sin(t * 3.05 + (s > 0 ? 0 : Math.PI)); b.hoch = Math.max(0, takt - 0.55) * 0.055 * stehend; b.F.x += (b.ruhe.x + this.quer.x * 0.25 - b.F.x) * (1 - Math.exp(-dt * (b.hoch > 0 ? 10 : 2))); b.F.z += (b.ruhe.z * (1 - 0.4 * ki) + (h === "L" ? this.vor.x * 0.35 : 0) + ki * 0.12 - b.F.z) * (1 - Math.exp(-dt * (b.hoch > 0 ? 10 : 4))); b.F.y = G["fuss" + h].y + b.hoch;
      b.glied.loese(b.S, b.F, _p.set(s * (0.32 + 0.5 * kn1), 0, 1), 0.999); th.pos.copy(b.S); th.q.copy(b.glied.q1); kn["wade" + h].pos.copy(b.glied.E); kn["wade" + h].q.copy(b.glied.q2); const fu = kn["fuss" + h]; fu.pos.copy(b.glied.H); eul(fu.q, b.hoch * 3 - ki * 0.5, h === "L" ? 0.05 : -0.75, 0);
    }
    for (const b of this.skelett.bones) { b.matrix.compose(b.pos, b.q, _eins); b.matrixWorldNeedsUpdate = true; }
    // Mimik
    this.schmerz = Math.max(0, this.schmerz - dt * 1.7); this.blinzeln -= dt; if (this.blinzeln < -0.14) this.blinzeln = 1.5 + Math.random() * 3.5; const bl = this.blinzeln < 0 ? Math.sin(-this.blinzeln / 0.14 * Math.PI) : 0, sc = this.liegt ? 0 : weich(klemm(this.schmerz, 0, 1));
    const lid = this.foto ? 0 : Math.max(bl, this.liegt ? weich(klemm(fall * 2, 0, 1)) : 0) * (1 - sc * 0.62), W = { lid, glatt: this.foto ? 1 : 0, schmerz: this.foto ? 0 : sc, auf: this.foto ? 0 : this.liegt ? 0.5 * fall : sc * 0.35 }; this.stoffe.haut.u.rot.value = klemm(this.schmerz * 0.5, 0, 0.4);
    for (const m of Object.values(this.netze)) if (m.morphNamen) for (let i = 0; i < m.morphNamen.length; i++) m.morphTargetInfluences[i] = W[m.morphNamen[i]] ?? 0;
  }
  kopfOrt(v) { this.wurzel.updateMatrixWorld(); return v.set(0, 0.08, 0.09).applyQuaternion(this.kn.kopf.q).add(this.kn.kopf.pos).applyMatrix4(this.kippe.matrixWorld); }
  weg() { this.wurzel.removeFromParent(); for (const m of Object.values(this.stoffe)) m.dispose(); for (const a of Object.values(this.arm)) a.netz.material.dispose(); this.stoffe.haut.u.foto.value?.dispose(); this.stoffe.bund.map?.dispose(); this.skelett.dispose(); }
}
const _e = new T.Euler(), _p = V(), _z = V(), _o = V(), _eins = V(1, 1, 1);
