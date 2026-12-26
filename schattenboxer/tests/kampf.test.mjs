// Test der Kampfregeln, des Computergegners und des Online-Ablaufs.
import test from "node:test";
import assert from "node:assert/strict";
import { werte, abstand, Kaempfer, Kampf, REGELN, pruefeSchlag } from "../js/kampf.js";
import { Gegner, GEGNER, TRAINER } from "../js/gegner.js";

const offen = { x: 0, n: 0, deckung: { L: false, R: false } }, zu = { ...offen, deckung: { L: true, R: true } };
const nah = 0.9, vor = { ...offen, n: 1 }, zurueck = { ...offen, n: -1 }, g = (hand, art, kraft = 1) => ({ hand, art, kraft });
const zufall = saat => () => { saat = (saat * 1664525 + 1013904223) >>> 0; return saat / 4294967296; };

test("Neigen macht den Abstand", () => {
  assert.ok(abstand(vor, offen) < abstand(offen, offen)); assert.ok(abstand(zurueck, offen) > abstand(offen, offen));
  const w = (art, ich, er) => werte(g("L", art), er, abstand(ich, er)).wirkung;
  for (const art of ["gerade", "haken"]) assert.equal(w(art, offen, offen), "treffer", art + " trifft aufrecht");
  assert.equal(w("aufwaerts", offen, offen), "weit", "Aufwärtshaken braucht Nähe"); assert.equal(w("aufwaerts", { ...offen, n: 0.5 }, offen), "treffer");
  for (const art of ["gerade", "haken", "aufwaerts"]) for (const ich of [offen, vor]) assert.equal(w(art, ich, zurueck), "ausgewichen", art + " geht vorbei");
  assert.equal(w("gerade", vor, { ...offen, n: -0.4 }), "treffer", "halb zurück reicht nicht gegen jemanden, der sich vorlehnt"); assert.equal(w("gerade", offen, { ...offen, n: -0.4 }), "ausgewichen");
});
test("Deckung und Wucht", () => {
  assert.equal(werte(g("L", "gerade"), zu, nah).wirkung, "block");
  assert.equal(werte(g("L", "haken"), { ...offen, deckung: { L: false, R: true } }, nah).wirkung, "block");
  assert.equal(werte(g("L", "haken"), { ...offen, deckung: { L: true, R: false } }, nah).wirkung, "treffer");
  assert.equal(werte(g("R", "aufwaerts"), zu, nah).wirkung, "halb");
  const s = (von, ziel) => werte(g("R", "gerade"), ziel, nah, { von }).schaden; assert.ok(s(1, offen) > s(0, offen)); assert.ok(s(0, vor) > s(0, offen)); assert.ok(s(-1, offen) < s(0, offen));
});
test("müde Schläge sind schwächer", () => {
  const k = new Kaempfer("A"); let erster, letzter;
  for (let i = 0; i < 14; i++) { const s = k.ansetzen(g("L", "haken")); erster ??= s.kraft; letzter = s.kraft; k.sperre = 0; }
  assert.ok(letzter < erster * 0.5); assert.equal(k.ausdauer, 0);
});
test("unsinnige Netzdaten werden verworfen", () => {
  assert.equal(pruefeSchlag({ hand: "X", art: "gerade", nr: 1 }), null);
  assert.equal(pruefeSchlag({ hand: "L", art: "toString", nr: 1 }), null);
  assert.equal(pruefeSchlag({ hand: "L", art: "haken", kraft: 1e9, nr: 1 }).kraft, 1.4);
});

// Mensch mit einstellbarem Können: Reaktionszeit, Deckung, Schlagfrequenz
function simuliere(profil, koennen, saat) {
  const r = zufall(saat), ich = new Kaempfer("Ich"), er = new Kaempfer(profil.name, profil.leben); let gegner, warnung = null, naechster = 1;
  const kampf = new Kampf({ ich, er, ereignis: (n, d) => { if (n === "ichSchlage") gegner.sieht(d.schlag); if (n === "ergebnisMein") gegner.getroffen(d); if (n === "phase") gegner?.neu(); } });
  gegner = new Gegner(profil, er, { zufall: r, ereignis: (n, d) => { if (n === "ausholen") warnung = { t: d.dauer }; } });
  kampf.start();
  const dt = 1 / 30; let zeit = 0;
  while (kampf.phase !== "ende" && zeit < 600) {
    zeit += dt;
    if (kampf.phase === "runde") {
      const z = ich.zustand; naechster -= dt;
      if (warnung) { warnung.t -= dt; if (!warnung.reagiert && r() < koennen.reaktion * dt * 6) { warnung.reagiert = true; } if (warnung.t < -0.15) warnung = null; }
      const schutz = warnung?.reagiert;
      z.deckung.L = z.deckung.R = !!schutz; z.n += Math.max(-dt * 4, Math.min(dt * 4, (schutz ? (warnung.weg ??= r() < koennen.lehnen) ? -1 : 0 : koennen.vor) - z.n));
      if (naechster <= 0 && !schutz) { kampf.meinSchlag(g(r() < 0.5 ? "L" : "R", ["gerade", "gerade", "haken", "aufwaerts"][Math.floor(r() * 4)], 1)); naechster = koennen.takt * (0.6 + 0.8 * r()); }
      gegner.tick(dt, z, s => kampf.schlagGegenMich(s));
    }
    kampf.tick(dt);
  }
  return { ...kampf.ergebnis, ich: ich.leben, er: er.leben, zeit, wurf: er.stat.geworfen.L + er.stat.geworfen.R };
}
const quote = (profil, koennen, n = 60) => { let s = 0; for (let i = 1; i <= n; i++) if (simuliere(profil, koennen, i * 977).sieger === "ich") s++; return s / n; };
export const ANFAENGER = { reaktion: 0.35, lehnen: 0.3, vor: 0.1, takt: 1.3 }, GEUEBT = { reaktion: 0.9, lehnen: 0.5, vor: 0.4, takt: 0.8 }, WILD = { reaktion: 0.1, lehnen: 0.2, vor: 0.5, takt: 0.5 };

test("Schwierigkeit steigt von Gegner zu Gegner", () => {
  const a = GEGNER.map(p => quote(p, ANFAENGER)), b = GEGNER.map(p => quote(p, GEUEBT)), c = GEGNER.map(p => quote(p, WILD));
  console.log("Siegquote Anfänger", a.map(x => x.toFixed(2)).join(" "), "| geübt", b.map(x => x.toFixed(2)).join(" "), "| wild", c.map(x => x.toFixed(2)).join(" "), "Dauer", GEGNER.map(p => Math.round(simuliere(p, GEUEBT, 5).zeit)).join(" "));
  assert.ok(a[0] >= 0.6, "Einstieg ist für Anfänger machbar"); assert.ok(a[2] <= 0.4, "Schwer ist für Anfänger schwer");
  assert.ok(b[0] > 0.85 && b[2] > 0.2, "Geübte können alle schlagen"); assert.ok(b[0] >= b[2]);
});
test("jeder Kampf endet, wer nichts tut verliert", () => {
  for (const p of GEGNER) for (let i = 1; i < 12; i++) assert.equal(simuliere(p, { reaktion: 0, vor: 0, takt: 1e9 }, i * 31).sieger, "er");
});
test("Trainer schlägt nie und geht nie zu Boden", () => {
  const ich = new Kaempfer("Ich"), er = new Kaempfer("T", 100), k = new Kampf({ ich, er, endlos: true }), t = new Gegner(TRAINER, er); k.start(); let schlaege = 0;
  ich.zustand.n = 0.6;
  for (let i = 0; i < 9000; i++) { t.tick(1 / 30, ich.zustand, () => schlaege++); if (i % 10 === 0) k.meinSchlag(g("R", "aufwaerts")); k.tick(1 / 30); }
  assert.equal(schlaege, 0); assert.equal(k.phase, "runde"); assert.equal(er.leben, 100); assert.ok(ich.stat.treffer.R > 100);
});

test("online: beide Seiten sehen denselben Kampf", () => {
  const post = []; const mk = rolle => new Kampf({ ich: new Kaempfer(rolle), er: new Kaempfer("andere"), rolle, runden: 2, dauer: 20, senden: m => post.push([rolle, JSON.parse(JSON.stringify(m))]) });
  const host = mk("host"), gast = mk("gast"), r = zufall(5);
  const zustelle = () => { while (post.length) { const [von, m] = post.shift(); (von === "host" ? gast : host).empfange(m); } };
  host.start(); zustelle();
  for (let i = 0; i < 30 * 120 && host.phase !== "ende"; i++) {
    for (const [a, b] of [[host, gast], [gast, host]]) { a.ich.zustand.n = 0.3; b.er.zustand.n = 0.3; if (r() < (a === host ? 0.05 : 0.03)) a.meinSchlag(g(r() < 0.5 ? "L" : "R", "gerade")); }
    host.tick(1 / 30); gast.tick(1 / 30); zustelle();
  }
  assert.equal(host.phase, "ende"); assert.equal(gast.phase, "ende");
  assert.equal(host.ergebnis.sieger, "ich"); assert.equal(gast.ergebnis.sieger, "er");
  assert.equal(host.er.leben, gast.ich.leben); assert.equal(gast.er.leben, host.ich.leben);
  assert.deepEqual(host.ergebnis.punkte.map(p => [p[1], p[0]]), gast.ergebnis.punkte);
  assert.equal(host.ich.stat.treffer.L, gast.er.stat.treffer.L);
});
