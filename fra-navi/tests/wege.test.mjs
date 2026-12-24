import test from "node:test";
import assert from "node:assert/strict";
import { leseGate, leseFlug, ort, nurBereich, BEREICHE, alleGates, abstand } from "../js/flughafen.js";
import { plane } from "../js/wege.js";

const G = s => { const g = leseGate(s); assert.ok(!g.fehler, s + ": " + g.fehler); return g; };
const arten = (a, b, o) => plane(typeof a === "string" ? G(a) : a, typeof b === "string" ? G(b) : b, o).schritte.map(s => s.art);
const PASS = ["passAus", "passEin", "passRaus"];

test("Gates werden gelesen", () => {
  assert.equal(G("z 25").name, "Z25");
  assert.equal(G("Gate A-20").name, "A20");
  assert.equal(G("b19").bereich, "BS");
  assert.equal(G("B20").bereich, "BN");
  assert.equal(leseGate("D5").fehler, "t2_zu");
  assert.equal(leseGate("E9").fehler, "t2_zu");
  assert.equal(leseGate("B").fehler, "b_nummer");
  assert.equal(leseGate("A99").fehler, "nummer");
  assert.equal(leseGate("").fehler, "leer");
  assert.equal(leseGate("hallo").fehler, "kein_gate");
  assert.equal(leseGate(null).fehler, "leer");
  assert.equal(G("A27").bekannt, false);
});

test("Flugnummern werden gelesen", () => {
  assert.equal(leseFlug("lh 0330").text, "LH 330");
  assert.equal(leseFlug("4Y 1205").code, "4Y1205");
  assert.equal(leseFlug("U24621").text, "U2 4621");
  assert.equal(leseFlug("LH"), null);
  assert.equal(leseFlug("12345"), null);
  assert.equal(leseFlug("LH 0"), null);
});

test("bekannte Verbindungen haben genau die erwarteten Schritte", () => {
  assert.deepEqual(arten("A20", "A62"), ["gate"]);
  assert.deepEqual(arten("A20", "B10"), ["tunnel", "gate"]);
  assert.deepEqual(arten("B10", "A20"), ["tunnel", "gate"]);
  assert.deepEqual(arten("A20", "Z62"), ["passAus", "gate"]);
  assert.deepEqual(arten("A20", "B44"), ["tunnel", "passAus", "gate"]);
  assert.deepEqual(arten("Z25", "A20"), ["sicherUmst", "passEin", "gate"]);
  assert.deepEqual(arten("Z25", "B10"), ["sicherUmst", "passEin", "tunnel", "gate"]);
  assert.deepEqual(arten("Z25", "B44"), ["zurBahnTransit", "fahrt", "sicherUmst", "gate"]);
  assert.deepEqual(arten("B44", "A20"), ["sicherUmst", "passEin", "tunnel", "gate"]);
  assert.deepEqual(arten("C15", "A20"), ["zurBahnTransit", "fahrt", "sicherUmst", "passEin", "gate"]);
  assert.deepEqual(arten("A20", "C15"), ["passAus", "zurBahnTransit", "fahrt", "gate"]);
  assert.deepEqual(arten("H5", "J5"), ["passAus", "gate"]);
  assert.deepEqual(arten("J5", "H5"), ["sicherUmst", "passEin", "gate"]);
  assert.deepEqual(arten("Z25", "J5"), ["zurBahnTransit", "fahrtT2", "umstieg", "sicher", "gate"]);
  assert.deepEqual(arten("J5", "Z25"), ["zurBahnTransit", "fahrtT2", "umstieg", "sicher", "gate"]);
  assert.deepEqual(arten("A20", "H5"), ["zurBahnT1", "fahrtDirekt", "sicher", "gate"]);
  assert.deepEqual(arten("A20", "J5"), ["zurBahnT1", "fahrtDirekt", "sicher", "passAus", "gate"]);
  assert.deepEqual(arten("Z25", "H5"), ["zurBahnTransit", "fahrtT2", "umstieg", "sicher", "passEin", "gate"]);
  assert.deepEqual(arten("J5", "A20"), ["zurBahnTransit", "fahrtT2", "umstieg", "sicher", "passEin", "gate"]);
  assert.deepEqual(arten("J5", "B10"), ["zurBahnTransit", "fahrtT2", "umstieg", "sicher", "passEin", "gate"]);
  assert.deepEqual(arten("H5", "Z25"), ["zurBahnT3", "fahrtDirekt", "passAus", "sicher", "gate"]);
});

test("Ankunft und Abflug", () => {
  assert.deepEqual(arten("A20", ort("taxi")), ["gepaeck", "taxi"]);
  assert.deepEqual(arten("Z25", ort("fern")), ["passRaus", "gepaeck", "fern"]);
  assert.deepEqual(arten("J5", ort("regio")), ["passRaus", "gepaeck", "zurBahnT3", "fahrtDirekt", "regio"]);
  assert.deepEqual(arten("H5", ort("gepaeck")), ["gepaeck"]);
  assert.deepEqual(arten(ort("regio"), "A20"), ["halle", "sicher", "gate"]);
  assert.deepEqual(arten(ort("fern"), "Z25"), ["halle", "passAus", "sicher", "gate"]);
  assert.deepEqual(arten(ort("fern"), "J5"), ["zurBahnT1", "fahrtDirekt", "sicher", "passAus", "gate"]);
  assert.deepEqual(arten(ort("t3"), "H5"), ["sicher", "gate"]);
  assert.deepEqual(arten(ort("regio"), ort("t3")), ["zurBahnT1", "fahrtDirekt"]);
  assert.deepEqual(arten(ort("t3"), ort("fern")), ["zurBahnT3", "fahrtDirekt", "fern"]);
});

test("alle Gate-Paare: Kontrollen und Wege sind schlüssig", () => {
  const alle = [...alleGates(), "G4", "G", "A", "Z", "C", "H", "J"];
  let n = 0;
  for (const a of alle) for (const b of alle) {
    if (a === b) continue;
    const von = G(a), nach = G(b), r = plane(von, nach), S = r.schritte, wo = `${a} → ${b}`;
    const sA = BEREICHE[von.bereich].s, sB = BEREICHE[nach.bereich].s;
    n++;
    assert.ok(S.length >= 1 && S.length <= 6, `${wo}: ${S.length} Schritte`);
    assert.equal(S.at(-1).farbe, "ziel", wo);
    const pass = S.filter(s => PASS.includes(s.art));
    if (sA !== null && sB !== null) {
      if (sA !== sB) assert.equal(pass.length, 1, `${wo}: genau eine Passkontrolle`);
      else assert.equal(pass.length, 0, `${wo}: keine Passkontrolle`);
    }
    // Tunnel nur im Schengen-Bereich von Terminal 1
    if (S.some(s => s.art === "tunnel")) assert.ok(von.t === 1 && nach.t === 1 && !(sA === false && sB === false), wo);
    // Terminalwechsel nie zu Fuß
    const bahn = S.some(s => ["fahrtDirekt", "umstieg"].includes(s.art));
    assert.equal(bahn, von.t !== nach.t, `${wo}: SkyLine nur beim Terminalwechsel`);
    // Transit-SkyLine nur bei Nicht-Schengen-Ankunft, sonst öffentliche Bahn
    if (von.t !== nach.t) assert.equal(S.some(s => s.art === "umstieg"), sA === false, wo);
    // nach Terminalwechsel immer Sicherheitskontrolle
    if (von.t !== nach.t) assert.ok(S.some(s => s.art === "sicher"), `${wo}: Sicherheitskontrolle am Zielterminal`);
    // Pfade hängen zusammen, Zeiten sind plausibel
    S.forEach((s, i) => {
      assert.ok(s.minuten >= 1 && s.minuten <= 40, `${wo} ${s.art}: ${s.minuten} min`);
      assert.ok(s.pfad.length >= 1 && s.pfad.every(p => p.every(Number.isFinite)), wo);
      if (i) assert.ok(abstand(S[i - 1].pfad.at(-1), s.pfad[0]) < 60, `${wo}: Lücke vor ${s.art}`);
    });
    assert.ok(r.minuten >= 1 && r.minuten <= 75, `${wo}: ${r.minuten} min gesamt`);
  }
  assert.ok(n > 20000);
});

test("langsam dauert nie kürzer, bekannte saubere Herkunft spart die Kontrolle", () => {
  for (const [a, b] of [["A20", "B44"], ["Z62", "A20"], ["C15", "J5"], ["H5", "A62"]])
    assert.ok(plane(G(a), G(b), { langsam: true }).minuten >= plane(G(a), G(b)).minuten);
  assert.deepEqual(arten("Z25", "A20", { herkunftSauber: true }), ["passEin", "gate"]);
  assert.equal(plane(G("Z25"), G("A20"), { herkunftSauber: false }).schritte[0].vielleicht, false);
});

test("nach jedem Schritt kann neu geplant werden (Gate-Wechsel unterwegs)", () => {
  const alle = ["A20", "Z62", "B10", "B44", "C15", "H5", "J5"].map(G);
  for (const a of alle) for (const b of alle) for (const neu of alle) {
    if (a === b) continue;
    for (const s of plane(a, b).schritte.slice(0, -1)) {
      assert.ok(s.dort, `${a.name} → ${b.name}: ${s.art} ohne Ort`);
      const r = plane(s.dort, neu);
      assert.ok(r.schritte.length >= 1 && r.minuten < 90, `${s.art} → ${neu.name}`);
      assert.ok(abstand(r.schritte[0].pfad[0], s.pfad.at(-1)) < 60, `${a.name} → ${b.name}, ${s.art} → ${neu.name}: Sprung`);
    }
  }
});

test("Terminal 3 ohne bekanntes Gate", () => {
  assert.deepEqual(arten("A20", nurBereich("T3")), ["zurBahnT1", "fahrtDirekt", "sicher", "gates"]);
  assert.deepEqual(arten("Z25", nurBereich("T3")), ["zurBahnTransit", "fahrtT2", "umstieg", "sicher", "gates"]);
});

test("wer die Transfer-Sicherheitskontrolle hinter sich hat, muss nach einem Gate-Wechsel nicht noch einmal hin", () => {
  const erster = plane(G("Z25"), G("A20")).schritte[0];
  assert.equal(erster.art, "sicherUmst");
  assert.deepEqual(arten(erster.dort, "B12"), ["passEin", "tunnel", "gate"]);
  assert.deepEqual(arten(erster.dort, "Z50"), ["gate"]);
  // mit der Transit-Bahn weiter: dort wird wieder kontrolliert
  assert.deepEqual(arten(erster.dort, "C15"), ["zurBahnTransit", "fahrt", "sicherUmst", "gate"]);
});
