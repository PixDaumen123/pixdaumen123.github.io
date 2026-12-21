// Lernlogik ohne Oberfläche: Wiederholungsplan, Auswahl der Wörter, Antwortprüfung.
"use strict";
const Logik = (() => {
  const ABSTAND = [0, 1, 3, 7, 16, 35, 80, 160]; // Tage bis zur nächsten Wiederholung je Stufe
  const SITZT = 4;                               // ab dieser Stufe gilt ein Wort als gelernt
  const KENNT = 3;                               // Einstieg, wenn ein Wort schon bekannt ist

  function tag(d = new Date()) { return Math.floor((d.getTime() - d.getTimezoneOffset() * 60000) / 864e5); }

  // Bedeutungen ohne Zusatz in Klammern, zum Vergleichen
  function bedeutungen(de) {
    return de.replace(/\s*\([^)]*\)/g, "").split(",").map(s => s.trim().toLowerCase()).filter(Boolean);
  }

  // Schlüssel im Lernstand: Verben ohne Zusatz (so seit der ersten Version), Nomen mit "n:".
  // Nie ändern, sonst geht der Lernstand verloren. Der Zusatz trennt z. B. yemek (essen) und yemek (das Essen).
  const schluessel = (art, tr) => (art === "n" ? "n:" : "") + tr;

  function aufbauen(art, themen, nah) {
    const liste = [], nach = new Map();
    for (const t of themen) for (const [stufe, tr, de] of t.w) {
      const w = { id: schluessel(art, tr), art, tr, de, stufe, thema: t.id, bed: bedeutungen(de), nah: new Set() };
      liste.push(w); nach.set(w.id, w);
    }
    for (const g of nah) for (const a of g) for (const b of g) if (a !== b) nach.get(schluessel(art, a)).nah.add(schluessel(art, b));
    // Lernreihenfolge: nach Stufe, darin reihum durch die Themen, damit ähnliche Wörter nicht zusammen kommen
    const folge = [];
    for (const s of [1, 2, 3]) {
      const spalten = themen.map(t => liste.filter(w => w.thema === t.id && w.stufe === s));
      for (let i = 0; spalten.some(x => i < x.length); i++) for (const x of spalten) if (x[i]) folge.push(x[i]);
    }
    return { liste, nach, folge };
  }

  const aehnlich = (a, b) => a.nah.has(b.id) || a.bed.some(x => b.bed.includes(x));

  function mischen(a, z = Math.random) {
    a = a.slice();
    for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(z() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; }
    return a;
  }

  // Drei falsche Antworten: möglichst gleiche Bauart und gleiche Stufe, nie mit passender Bedeutung
  function ablenker(w, liste, z = Math.random) {
    const mehr = w.tr.includes(" "), ref = w.de.startsWith("sich ");
    const kand = mischen(liste.filter(x => x !== w && !aehnlich(x, w)), z);
    const punkte = x => (x.tr.includes(" ") === mehr ? 2 : 0) + (x.stufe === w.stufe ? 1 : 0)
      + (x.de.startsWith("sich ") === ref ? 1 : 0) + (w.art === "v" && x.tr.slice(-3) === w.tr.slice(-3) ? 1 : 0);
    kand.sort((a, b) => punkte(b) - punkte(a));
    const aus = [], vorrat = mischen(kand.slice(0, 24), z).concat(kand.slice(24));
    for (const k of vorrat) {
      if (aus.length === 3) break;
      if (!aus.some(x => aehnlich(x, k))) aus.push(k);
    }
    return aus;
  }

  const glatt = s => String(s || "").normalize("NFC").toLocaleLowerCase("tr").replace(/[.!?,;]/g, "").replace(/\s+/g, " ").trim();
  const ohne = s => glatt(s).replace(/ı/g, "i").normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/-/g, "");

  // "richtig" | "fast" (nur Sonderzeichen falsch) | "auch" (anderes Verb, das auch passt) | "falsch"
  function pruefen(eingabe, w, nach) {
    const e = glatt(eingabe);
    if (e === glatt(w.tr)) return "richtig";
    const treffer = nach.get(schluessel(w.art, e));
    if (treffer) return aehnlich(treffer, w) ? "auch" : "falsch";
    return ohne(e) && ohne(e) === ohne(w.tr) ? "fast" : "falsch";
  }

  // Lernstand je Wort: [Stufe, fälliger Tag, richtig, falsch, Zeitstempel]
  function antwort(st, id, ok, heute, jetzt) {
    const s = st[id] ? st[id].slice() : [0, heute, 0, 0, 0];
    const faellig = s[0] === 0 || s[1] <= heute;
    if (ok) {
      if (faellig) { s[0] = Math.min(ABSTAND.length - 1, s[0] + 1); s[1] = heute + ABSTAND[s[0]]; }
      s[2]++;
    } else {
      s[0] = Math.max(1, Math.floor(s[0] / 2)); s[1] = heute + 1; s[3]++;
    }
    s[4] = jetzt; st[id] = s;
  }
  function bekannt(st, id, heute, jetzt, z = Math.random) {
    st[id] = [KENNT, heute + ABSTAND[KENNT] + Math.floor(z() * 4), 0, 0, jetzt];
  }

  const faellige = (st, nach, heute) => Object.keys(st)
    .filter(k => nach.has(k) && st[k][0] > 0 && st[k][1] <= heute)
    .sort((a, b) => st[a][1] - st[b][1] || st[a][0] - st[b][0]).map(k => nach.get(k));
  // erst ab der gewählten Stufe, danach die übersprungenen leichteren Wörter
  const neue = (st, folge, ab) => {
    const x = folge.filter(w => !st[w.id]);
    return x.filter(w => w.stufe >= ab).concat(x.filter(w => w.stufe < ab));
  };
  function zahlen(st, liste) {
    let sitzt = 0, dabei = 0;
    for (const w of liste) { const s = st[w.id]; if (s && s[0] >= SITZT) sitzt++; else if (s) dabei++; }
    return { sitzt, dabei, neu: liste.length - sitzt - dabei, alle: liste.length };
  }
  function serie(tage, heute) {
    let n = 0, d = tage[heute] ? heute : heute - 1;
    while (tage[d]) { n++; d--; }
    return n;
  }
  function vereinen(a, b) { // zwei Stände desselben Lerncodes, je Wort gewinnt der jüngere
    const m = Object.assign({}, (b.upd || 0) > (a.upd || 0) ? b : a);
    m.st = Object.assign({}, a.st);
    for (const k in b.st || {}) if (!m.st[k] || b.st[k][4] > m.st[k][4]) m.st[k] = b.st[k];
    m.tage = Object.assign({}, a.tage);
    for (const k in b.tage || {}) m.tage[k] = m.tage[k] ? [0, 1, 2, 3].map(i => Math.max(m.tage[k][i] || 0, b.tage[k][i] || 0)) : b.tage[k];
    m.code = a.code;
    return m;
  }
  return { ABSTAND, SITZT, tag, bedeutungen, aufbauen, aehnlich, mischen, ablenker, glatt, pruefen, antwort, bekannt, faellige, neue, zahlen, serie, vereinen };
})();
if (typeof module !== "undefined") module.exports = Logik;
