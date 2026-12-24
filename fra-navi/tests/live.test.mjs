import test from "node:test";
import assert from "node:assert/strict";
import { antwort, ausAeroDataBox, ausFraport, flugnummer, pruefeHinweis, waehle, zeit } from "../supabase/fra-flight/kern.js";
import { LIVE, LIVE_URL, holeFlug, abstandAbfrage, vorfuehrFlug } from "../js/live.js";

const JETZT = Date.UTC(2026, 11, 24, 12, 0); // 13 Uhr in Frankfurt

test("Zeiten: UTC, mit Versatz und als Frankfurter Ortszeit", () => {
  assert.equal(zeit("2026-12-24T13:35:00Z"), Date.UTC(2026, 11, 24, 13, 35));
  assert.equal(zeit("2026-12-24 14:35+01:00"), Date.UTC(2026, 11, 24, 13, 35));
  assert.equal(zeit("2026-12-24T14:35:00.000+0100"), Date.UTC(2026, 11, 24, 13, 35));
  assert.equal(zeit("2026-12-24T14:35"), Date.UTC(2026, 11, 24, 13, 35));
  assert.equal(zeit("2026-07-01T14:35"), Date.UTC(2026, 6, 1, 12, 35), "Sommerzeit");
  assert.equal(zeit("bald"), null);
});

test("Fraport-Liste: Nummer, Gate, Zeiten und Status werden gefunden", () => {
  const liste = ausFraport([
    { flight: { flightNumber: { airlineCode: "LH", trackNumber: "0330" }, departureAirport: "FRA", arrivalAirport: "BLQ", flightStatus: "Delayed",
      departure: { terminal: "1", gate: "A 24", scheduled: "2026-12-24T14:35:00+01:00", estimated: "2026-12-24T14:55:00+01:00" }, arrival: {} } },
    { flight: { flightNumber: { airlineCode: "EK", trackNumber: "46" }, departureAirport: { code: "FRA" }, arrivalAirport: { code: "DXB", name: "Dubai", country: "AE" }, flightStatus: { code: "Boarding" },
      departure: { terminal: { name: "3" }, gates: { gate: "J5" }, scheduledTime: "2026-12-24T15:20:00Z" }, arrival: {} } },
    { flight: {} }, null,
  ].filter(Boolean));
  assert.equal(liste.length, 2);
  const a = antwort(waehle(liste, "LH330", "dep", JETZT), flugnummer("lh330"), "dep");
  assert.deepEqual([a.flight, a.status, a.fra.gate, a.fra.terminal, a.fra.est], ["LH 330", "delayed", "A24", "1", "2026-12-24T13:55:00.000Z"]);
  const b = antwort(waehle(liste, "EK46", "dep", JETZT), flugnummer("EK 046"), "dep");
  assert.deepEqual([b.status, b.fra.gate, b.fra.terminal, b.other.name, b.other.clean], ["boarding", "J5", "3", "Dubai", null]);
  assert.equal(waehle(liste, "LH330", "arr", JETZT), null, "falsche Richtung");
  assert.equal(waehle(liste, "LH999", "dep", JETZT), null);
});

test("AeroDataBox: der zeitlich passende Tag gewinnt, EU-Herkunft gilt als kontrolliert", () => {
  const flug = tag => ({ number: "LH 1025", status: "Expected", airline: { name: "Lufthansa" },
    departure: { airport: { iata: "DUB", municipalityName: "Dublin", countryCode: "IE" }, scheduledTime: { utc: `2026-12-${tag} 10:00Z` } },
    arrival: { airport: { iata: "FRA", countryCode: "DE" }, terminal: "1", gate: "B44", scheduledTime: { utc: `2026-12-${tag} 12:10Z` }, revisedTime: { utc: `2026-12-${tag} 12:31Z` } } });
  const l = ausAeroDataBox([flug(23), flug(24), flug(25)], "LH1025");
  const a = antwort(waehle(l, "LH1025", "arr", JETZT), flugnummer("LH1025"), "arr");
  assert.equal(a.fra.sched, "2026-12-24T12:10:00.000Z");
  assert.deepEqual([a.other.name, a.other.clean, a.fra.gate], ["Dublin", true, "B44"]);
  assert.deepEqual(ausAeroDataBox({ message: "Fehler" }, "LH1"), []);
});

test("Hinweise von Airlines werden streng geprüft", () => {
  assert.deepEqual(pruefeHinweis({ flight: "lh 330", art: "abholung", text: " Wir holen dich ab. ", treffpunkt: "", stunden: 99 }),
    { flug: "LH330", art: "abholung", text: "Wir holen dich ab.", treffpunkt: null, stunden: 24 });
  for (const b of [null, {}, { flight: "LH330", art: "werbung", text: "x" }, { flight: "LH330", art: "info", text: "x".repeat(301) }, { flight: "'; drop", art: "info", text: "x" }])
    assert.equal(pruefeHinweis(b), null);
});

test("App versteht die Antwort der Function", async () => {
  globalThis.fetch = async url => { assert.match(String(url), /no=LH330&role=dep/); return { ok: true, json: async () => antwort({ status: "Delayed", ab: { iata: "FRA", terminal: "1", gate: "a24", soll: JETZT, erwartet: JETZT + 20 * 60000 }, an: { iata: "BLQ", ort: "Bologna", land: "it" } }, flugnummer("LH330"), "dep", [{ art: "abholung", text: "x", treffpunkt: null }]) }; };
  const f = await holeFlug("LH330", "dep");
  assert.deepEqual([f.gate, f.verspaetung, f.ort, f.sauber, f.status, f.hinweise.length], ["A24", 20, "Bologna", true, "delayed", 1]);
  globalThis.fetch = async () => ({ ok: true, json: async () => ({ ok: false, error: "not_found" }) });
  assert.deepEqual(await holeFlug("LH1", "dep"), { fehler: "not_found" });
  globalThis.fetch = async () => ({ ok: false, status: 500 });
  await assert.rejects(holeFlug("LH1", "dep"));
});

test("ohne Adresse bleibt Live aus; Abfrage nie öfter als einmal pro Minute", () => {
  assert.equal(LIVE, LIVE_URL !== "");
  for (const min of [-30, 5, 60, 100, 600]) assert.ok(abstandAbfrage(JETZT + min * 60000, JETZT) >= 60000);
  assert.equal(vorfuehrFlug("dep", Date.now(), {}).gate, "A20");
  assert.equal(vorfuehrFlug("dep", Date.now() - 30000, { text: "a", ort: "b" }).gate, "B12");
});
