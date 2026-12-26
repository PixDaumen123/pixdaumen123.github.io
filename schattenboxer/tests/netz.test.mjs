import test from "node:test";
import assert from "node:assert/strict";
import { neuerCode, saubererCode, codeGueltig, packe, entpacke, pruefeKarte } from "../js/netz.js";
test("Raumcodes", () => { for (let i = 0; i < 200; i++) assert.ok(codeGueltig(neuerCode())); assert.equal(saubererCode(" ab-c2 3x"), "ABC23"); assert.ok(!codeGueltig("ABC0O")); assert.ok(!codeGueltig("ABC")); });
test("Haltung hin und zurück", () => {
  const w = { L: { x: .15, y: 0, z: .2 }, R: { x: -.15, y: 0, z: .2 } }, z = { x: -.5, n: .25, deckung: { L: false, R: true }, haende: { L: { x: .25, y: .1, z: .5 }, R: { x: -.15, y: 0, z: .2 } } };
  const e = entpacke(JSON.parse(JSON.stringify(packe(z, w))));
  assert.deepEqual(e.zustand, { x: -.5, n: .25, deckung: { L: false, R: true } }); assert.deepEqual(e.haende.L, { x: .1, y: .1, z: .3 });
  for (const m of [null, {}, { p: [1, 2] }, { p: Array(11).fill("x") }, { p: [NaN, ...Array(10).fill(0)] }]) assert.equal(entpacke(m), null);
  assert.equal(entpacke({ p: Array(11).fill(1e9) }).zustand.n, 1);
});
test("Name und Selfie werden geprüft", () => {
  assert.equal(pruefeKarte({ name: "<img onerror=x>Mesut" }).name, "img onerror=xMes"); assert.equal(pruefeKarte(null).name, "Gast"); assert.equal(pruefeKarte({ koerper: "frau" }).koerper, "frau"); assert.equal(pruefeKarte({ koerper: "../x" }).koerper, "mann");
  assert.equal(pruefeKarte({ gesicht: "javascript:alert(1)" }).gesicht, null); assert.equal(pruefeKarte({ gesicht: "https://x.de/a.jpg" }).gesicht, null);
  assert.equal(pruefeKarte({ gesicht: "data:image/svg+xml;base64,AAAA" }).gesicht, null); assert.ok(pruefeKarte({ gesicht: "data:image/jpeg;base64,/9j/4AAQ" }).gesicht);
  assert.equal(pruefeKarte({ gesicht: "data:image/jpeg;base64," + "A".repeat(70000) }).gesicht, null);
});
