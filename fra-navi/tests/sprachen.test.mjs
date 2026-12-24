import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync, readdirSync } from "node:fs";

const ordner = new URL("../js/", import.meta.url);
const kuerzel = readdirSync(new URL("sprachen/", ordner)).filter(f => f.endsWith(".js")).map(f => f.slice(0, 2));
const alle = Object.fromEntries(await Promise.all(kuerzel.map(async k => [k, (await import(new URL(`sprachen/${k}.js`, ordner))).default])));
const luecken = s => [...s.matchAll(/\{(\w+)\}/g)].map(m => m[1]).sort().join();

test("alle 8 Sprachen sind da", () => assert.deepEqual(kuerzel.sort(), ["ar", "de", "en", "es", "fr", "ru", "tr", "zh"]));

test("gleiche Schlüssel und gleiche Platzhalter wie Deutsch", () => {
  for (const [k, texte] of Object.entries(alle)) {
    assert.deepEqual(Object.keys(texte).sort(), Object.keys(alle.de).sort(), k);
    for (const [s, text] of Object.entries(texte)) {
      assert.ok(text.trim(), `${k}.${s} ist leer`);
      assert.equal(luecken(text), luecken(alle.de[s]), `${k}.${s}: Platzhalter`);
    }
  }
});

test("jeder benutzte Text ist vorhanden, keiner überflüssig", () => {
  const code = ["app.js", "karte.js"].map(f => readFileSync(new URL(f, ordner), "utf8")).join("\n");
  const benutzt = new Set([...code.matchAll(/\bt\(\s*"(\w+)"/g)].map(m => m[1]));
  for (const s of benutzt) assert.ok(s in alle.de, `fehlt: ${s}`);
  for (const s of Object.keys(alle.de)) assert.match(code, new RegExp(`["'\`]${s}["'\`]`), `unbenutzt: ${s}`);
});

test("keine Emojis, keine Pfeile in den Texten", () => {
  for (const [k, texte] of Object.entries(alle)) for (const [s, text] of Object.entries(texte))
    assert.doesNotMatch(text, /[\p{Extended_Pictographic}\u2190-\u21ff]/u, `${k}.${s}`);
});
