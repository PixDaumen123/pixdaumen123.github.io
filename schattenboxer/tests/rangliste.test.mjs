import test from "node:test";
import assert from "node:assert/strict";
import { ordne, kampfsatz, neueKennung, kennungGueltig, anmelden, RangFehler } from "../js/rangliste.js";
test("Rangliste ordnen: Plätze, ungeschlagen, kaputte Daten", () => {
  const r = ordne({ online: [{ name: "Anna", s: 5, u: 1, n: 0, k: 2 }, { name: "Ben", s: 3, n: 1, k: 1 }, { name: "Cem", s: 3, n: 1, k: 1 }, { name: "Dora", s: 0, n: 0 }], computer: null, kaempfe: [{ a: "Anna", b: null, sieger: 1, ko: true, runde: 2, am: "2026-12-26T12:00:00Z" }, { a: "x".repeat(99), b: "B", sieger: 9 }] });
  assert.deepEqual(r.online.map(x => x.platz), [1, 2, 2, 4]); assert.deepEqual(r.online.map(x => x.ungeschlagen), [true, false, false, false]); assert.deepEqual(r.computer, []);
  assert.equal(kampfsatz(r.kaempfe[0]), "Anna schlägt Gelöscht k. o. in Runde 2"); assert.equal(r.kaempfe[1].a.length, 14); assert.equal(r.kaempfe[1].sieger, 0); assert.deepEqual(ordne(null).online, []);
  assert.equal(kampfsatz({ a: "A", b: "B", sieger: 2, ko: false }), "B schlägt A nach Punkten");
});
test("Kampfkennung", () => { const k = neueKennung(); assert.ok(kennungGueltig(k)); assert.notEqual(k, neueKennung()); for (const x of [null, "", "abc", k + "0", "G".repeat(32)]) assert.ok(!kennungGueltig(x)); });
test("Fehler vom Server werden verständlich", async () => {
  const echt = globalThis.fetch; const mit = (status, j) => { globalThis.fetch = async () => ({ status, ok: status === 200, json: async () => j }); };
  try {
    mit(404, {}); await assert.rejects(anmelden("A", true), f => f instanceof RangFehler && f.code === "fehlt"); mit(200, { fehler: "vergeben" }); await assert.rejects(anmelden("A", true), /schon/); mit(500, {}); await assert.rejects(anmelden("A", true), /später/);
    globalThis.fetch = async () => { throw new TypeError("x"); }; await assert.rejects(anmelden("A", true), /Internet/); mit(200, { schluessel: "s", name: "A" }); assert.equal((await anmelden("A", true)).schluessel, "s");
  } finally { globalThis.fetch = echt; }
});
