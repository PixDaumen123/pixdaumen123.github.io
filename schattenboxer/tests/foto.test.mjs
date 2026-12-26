// Test des Zuschnitts: Der Rahmen ist nie leer und nichts wird verzerrt.
import test from "node:test";
import assert from "node:assert/strict";
import { startlage, begrenze, zoome, ausschnitt, RAHMEN } from "../js/foto.js";
const FOTOS = [[3024, 4032], [4032, 3024], [1280, 720], [100, 1200], [2000, 90], [640, 640]];
const passt = (l, b, h) => { const a = ausschnitt(l), e = 1e-6 * Math.max(b, h); assert.ok(a.x >= -e && a.y >= -e && a.x + a.b <= b + e && a.y + a.h <= h + e, JSON.stringify([b, h, a])); assert.ok(Math.abs(a.b / a.h - RAHMEN.b / RAHMEN.h) < 1e-9, "verzerrt"); };
test("jede Lage füllt den Rahmen", () => {
  for (const [b, h] of FOTOS) { let l = startlage(b, h); passt(l, b, h); for (let i = 0; i < 300; i++) { l = zoome({ ...l, x: l.x + Math.sin(i * 7) * 60, y: l.y + Math.cos(i * 3) * 60 }, 1 + Math.sin(i) * 0.5, 50 + 40 * Math.sin(i * 5), 60, b, h); passt(l, b, h); } passt(begrenze({ s: 1e9, x: 1e9, y: -1e9 }, b, h), b, h); passt(begrenze({ s: 0, x: 0, y: 0 }, b, h), b, h); }
});
test("beim Vergrößern bleibt der Punkt unter dem Finger stehen", () => {
  const b = 3000, h = 4000, l = startlage(b, h), n = zoome(l, 3, 50, 60, b, h);
  assert.ok(Math.abs((50 - l.x) / l.s - (50 - n.x) / n.s) < 1e-6 && Math.abs((60 - l.y) / l.s - (60 - n.y) / n.s) < 1e-6);
});
