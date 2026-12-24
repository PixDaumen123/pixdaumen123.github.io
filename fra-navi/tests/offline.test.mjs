import test from "node:test";
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { readFileSync, readdirSync } from "node:fs";

const wurzel = new URL("../", import.meta.url);
const sw = readFileSync(new URL("sw.js", wurzel), "utf8");
const liste = [...sw.match(/DATEIEN = \[([\s\S]*?)\]/)[1].matchAll(/"([^"]+)"/g)].map(m => m[1]);
const datei = d => new URL(d === "./" ? "index.html" : d.endsWith("/") ? d + "index.html" : d, wurzel);

test("alle Programmdateien liegen im Offline-Lager", () => {
  const da = ["js", "js/sprachen", "schrift"].flatMap(o => readdirSync(new URL(o + "/", wurzel)).filter(f => /\.(js|woff2)$/.test(f)).map(f => `${o}/${f}`));
  for (const d of da) assert.ok(liste.includes(d), `fehlt in sw.js: ${d}`);
});

test("die Prüfsumme in sw.js passt zum Inhalt", () => {
  const h = createHash("sha256");
  for (const d of liste) h.update(d).update(readFileSync(datei(d)));
  const soll = h.digest("hex").slice(0, 10);
  assert.equal(sw.match(/PRUEFSUMME = "(\w+)"/)[1], soll, `In sw.js eintragen: PRUEFSUMME = "${soll}"`);
});
