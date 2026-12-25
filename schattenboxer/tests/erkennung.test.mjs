// Test der Bewegungserkennung mit einer künstlichen Person. Aufruf: node --test
import test from "node:test";
import assert from "node:assert/strict";
import { Erkennung, STANDARD } from "../js/erkennung.js";

// Zufall mit festem Startwert, damit der Test immer gleich läuft
const zufall = saat => () => { saat = (saat * 1664525 + 1013904223) >>> 0; return saat / 4294967296; };
const RUHE = { L: [0.14, -0.05, 0.25], R: [-0.14, -0.05, 0.25] };
// eingemessen wie im Spiel: die Deckung der Person ist bekannt
const punkt = ([x, y, z]) => ({ x, y, z }), eingemessen = () => new Erkennung({ werte: { ...STANDARD, wache: { L: punkt(RUHE.L), R: punkt(RUHE.R) } } });
const glatt = u => u * u * (3 - 2 * u);

// bewegung(t) liefert {vor, seite, tief, dreh, L, R}; Hände als Abweichung von der Deckung (Meter)
function spiele(bewegung, { dauer, fps = 30, rausch = 1, saat = 7, abstand = 1.8, e = eingemessen(), start = 0 } = {}) {
  const r = zufall(saat), n = s => (r() + r() + r() - 1.5) * s * rausch * 1.4, schlaege = [], bilder = [];
  for (let t = 0; t <= dauer; t += 1000 / fps) {
    const b = { vor: 0, seite: 0, tief: 0, dreh: 0, L: [0, 0, 0], R: [0, 0, 0], ...bewegung(t) };
    const w = Array.from({ length: 33 }, () => ({ x: 0, y: 0, z: 0, v: 0.95 }));
    const setze = (i, x, y, z, s = 0.006) => Object.assign(w[i], { x: x + n(s), y: y + n(s), z: z + n(s * 2.5) });
    const c = Math.cos(b.dreh), si = Math.sin(b.dreh);
    setze(11, 0.17 * c, -0.48, 0.17 * si); setze(12, -0.17 * c, -0.48, -0.17 * si);
    setze(0, 0, -0.68, -0.1); setze(7, 0.07, -0.66, 0); setze(8, -0.07, -0.66, 0);
    setze(23, 0.1, 0, 0); setze(24, -0.1, 0, 0);
    for (const [h, i] of [["L", 15], ["R", 16]]) setze(i, RUHE[h][0] + b[h][0], -0.48 - RUHE[h][1] - b[h][1], -RUHE[h][2] - b[h][2], 0.012);
    const f = 0.95, seiten = 4 / 3;
    const lm = w.map(p => { const Z = abstand - b.vor + p.z * 0.5; return { x: 0.5 + f * (p.x - b.seite) / Z / seiten, y: 0.5 + f * (p.y + 0.55 + b.tief) / Z, z: 0, v: p.v }; });
    const z = e.update(lm, w, seiten, start + t);
    for (const s of z.schlaege) schlaege.push({ t, ...s });
    bilder.push({ t, x: z.x, z: z.z, duck: z.duck, L: z.deckung.L, R: z.deckung.R, hoch: z.haendeHoch });
  }
  return { schlaege, bilder, e };
}
// Schlagkurve: raus in 180 ms, zurück in 260 ms, alle 900 ms
const kurve = (t, weg) => { const u = t % 900 - 400; if (u < 0 || u > 440) return [0, 0, 0]; const k = u < 180 ? glatt(u / 180) : 1 - glatt((u - 180) / 260); return weg(k, u); };
const ARTEN = {
  gerade: s => k => [-0.1 * s * k, 0.05 * k, 0.24 * k],
  haken: s => (k, u) => { const w = u < 180 ? Math.sin(Math.PI * u / 180) : 0; return [s * (0.12 * w - 0.26 * k), 0.03 * k, 0.12 * k]; },
  aufwaerts: s => (k, u) => { const a = u < 90 ? -0.24 * glatt(u / 90) : u < 230 ? -0.24 + 0.34 * glatt((u - 90) / 140) : 0.1 * (1 - glatt((u - 230) / 210)); return [-0.06 * s * k, a, 0.13 * k]; },
};

for (const art of Object.keys(ARTEN)) for (const hand of ["L", "R"]) for (const fps of [20, 30, 50])
  test(`${art} ${hand} bei ${fps} Bildern pro Sekunde`, () => {
    const s = hand === "L" ? 1 : -1;
    const { schlaege } = spiele(t => ({ [hand]: kurve(t, ARTEN[art](s)), dreh: 0 }), { dauer: 18000, fps });
    assert.ok(schlaege.length >= 19 && schlaege.length <= 21, `erkannt: ${schlaege.length} von 20`);
    assert.ok(schlaege.every(x => x.hand === hand), "falsche Hand: " + schlaege.filter(x => x.hand !== hand).length);
    const richtig = schlaege.filter(x => x.art === art).length;
    assert.ok(richtig >= schlaege.length * 0.85, `Art richtig: ${richtig} von ${schlaege.length} ` + JSON.stringify(schlaege.map(x => x.art)));
  });

test("Links-rechts-Kombination im Wechsel", () => {
  const { schlaege } = spiele(t => ({ L: kurve(t, ARTEN.gerade(1)), R: kurve(t + 450, ARTEN.gerade(-1)) }), { dauer: 18000 });
  const L = schlaege.filter(x => x.hand === "L").length, R = schlaege.length - L;
  assert.ok(Math.abs(L - 20) <= 1 && Math.abs(R - 20) <= 1, `L ${L}, R ${R}`);
});

const w = (t, d) => (1 - Math.cos(2 * Math.PI * t / d)) / 2;
const STILL = {
  "ruhig in Deckung": () => ({}),
  "vor und zurück gehen": t => ({ vor: 0.45 * Math.sin(2 * Math.PI * t / 2500) }),
  "seitlich ausweichen": t => ({ seite: 0.25 * Math.sin(2 * Math.PI * t / 1600) }),
  "ducken": t => ({ tief: 0.3 * w(t, 1500) }),
  "Oberkörper drehen": t => ({ dreh: 0.6 * Math.sin(2 * Math.PI * t / 1400) }),
  "Arme hängen lassen und wieder hoch": t => ({ L: [0, -0.45 * w(t, 2600), -0.2 * w(t, 2600)], R: [0, -0.45 * w(t, 2600), -0.2 * w(t, 2600)] }),
};
for (const [name, f] of Object.entries(STILL)) test("kein Schlag bei: " + name, () => {
  const { schlaege } = spiele(f, { dauer: 20000 });
  assert.ok(schlaege.length <= 1, `falsch erkannt: ${schlaege.length} ` + JSON.stringify(schlaege.slice(0, 6)));
});

test("näher kommen und weggehen", () => {
  const { bilder } = spiele(t => ({ vor: t < 1500 ? 0 : t < 4000 ? 0.45 : t < 6500 ? 0 : -0.5 }), { dauer: 9000 });
  const m = (a, b) => { const v = bilder.filter(x => x.t > a && x.t < b).map(x => x.z); return v.reduce((p, q) => p + q, 0) / v.length; };
  assert.ok(Math.abs(m(500, 1400)) < 0.12, "Grundstellung " + m(500, 1400));
  assert.ok(m(2500, 4000) > 0.75, "nah " + m(2500, 4000));
  assert.ok(Math.abs(m(5000, 6500)) < 0.15, "wieder Mitte " + m(5000, 6500));
  assert.ok(m(7500, 9000) < -0.6, "weit " + m(7500, 9000));
});

test("ausweichen, ducken und Deckung", () => {
  const { bilder } = spiele(t => ({ seite: t > 2000 && t < 3500 ? 0.25 : 0, tief: t > 5000 && t < 6500 ? 0.3 : 0 }), { dauer: 8000 });
  const bei = t => bilder.find(b => b.t >= t);
  assert.ok(bei(3000).x > 0.7, "x " + bei(3000).x); assert.ok(bei(6000).duck > 0.7, "duck " + bei(6000).duck);
  assert.ok(Math.abs(bei(4500).x) < 0.25); assert.ok(bei(4500).duck < 0.2);
  assert.ok(bilder.filter(b => b.t > 500 && b.L && b.R).length > bilder.length * 0.75, "Deckung");
});

test("Hände hoch wird erkannt und ist kein Schlag", () => {
  const { bilder, schlaege } = spiele(t => { const k = t > 1500 ? glatt(Math.min(1, (t - 1500) / 500)) : 0; return { L: [0, 0.4 * k, -0.15 * k], R: [0, 0.4 * k, -0.15 * k] }; }, { dauer: 4000 });
  assert.ok(bilder.at(-1).hoch); assert.equal(schlaege.length, 0);
});

test("ohne Person oder mit unsicheren Punkten kein Absturz", () => {
  const e = new Erkennung();
  assert.equal(e.update(null, null, 1.33, 0).sichtbar, false);
  const p = Array.from({ length: 33 }, () => ({ x: 0, y: 0, z: 0, v: 0.1 }));
  assert.equal(e.update(p, p, 1.33, 30).sichtbar, false);
});
