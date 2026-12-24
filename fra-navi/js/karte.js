/* =====================================================================
   FRA Navi – Karte
   Maßstäbliche, vereinfachte Zeichnung als SVG. Die Kamera fährt über
   den viewBox. Beschriftungen behalten ihre Größe auf dem Bildschirm:
   --e ist die Länge eines Bildschirmpixels in Metern.
   ===================================================================== */
import { GEBAEUDE, T2, BAHN_ALT, BAHN_NEU, PISTEN, PUNKTE as P, karte as W, gateMarken, abstand } from "./flughafen.js";
import { zeichenPfad } from "./zeichen.js";

const r = n => Math.round(n * 10) / 10;
const xy = p => { const [x, y] = W(p); return `${r(x)} ${r(y)}`; };
const zug = pfad => "M" + pfad.map(xy).join("L");
/** weiche Kurve durch alle Punkte (Catmull-Rom), für die Bahnstrecken */
const kurve = pfad => {
  const g = pfad.map(W), P0 = i => g[Math.max(0, Math.min(g.length - 1, i))];
  return `M${r(g[0][0])} ${r(g[0][1])}` + g.slice(1).map((q, i) => {
    const a = P0(i - 1), b = P0(i), c = q, d = P0(i + 2);
    return `C${r(b[0] + (c[0] - a[0]) / 6)} ${r(b[1] + (c[1] - a[1]) / 6)} ${r(c[0] - (d[0] - b[0]) / 6)} ${r(c[1] - (d[1] - b[1]) / 6)} ${r(c[0])} ${r(c[1])}`;
  }).join("");
};
const letzter = a => a[a.length - 1];
const ruhig = () => matchMedia("(prefers-reduced-motion: reduce)").matches;
const esc = s => String(s).replace(/[&<>"]/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));

/** Marke mit fester Bildschirmgröße an einem Ort */
const marke = (p, inhalt, klasse = "") => {
  const [x, y] = W(p);
  return `<g class="${klasse}" style="transform:translate(${r(x)}px,${r(y)}px) scale(var(--e))">${inhalt}</g>`;
};
/** wie marke, dazu ein Versatz in Bildschirmpixeln: Beschriftung bleibt neben dem Gebäude */
const daneben = (p, dx, dy, inhalt, klasse = "") => marke(p, `<g transform="translate(${dx} ${dy})">${inhalt}</g>`, klasse);
const pikto = (name, groesse, x = 0, y = 0) => {
  const z = zeichenPfad(name), k = groesse / z.groesse;
  return `<path d="${z.d}" transform="translate(${x - groesse / 2} ${y - groesse / 2}) scale(${k})"/>`;
};
const schild = (text, klasse = "tafel") => {
  const b = 12 + text.length * 11;
  return `<rect class="${klasse}" x="${-b / 2}" y="-13" width="${b}" height="26" rx="3"/><text class="${klasse}-t" y="6.500">${esc(text)}</text>`;
};

/* Buchstaben der Flugsteige: Ort, Versatz in Pixeln */
const KACHELN = [
  ["A", "A Z", [-450, 465], 0, 27], ["A", "A Z", [-560, 852], 0, -27], ["B", "B", [268, 790], 0, 12], ["C", "C", [790, 1079], 0, 29],
  ["H", "H", [632, -618], 0, -21], ["J", "J", [84, -893], -12, -20], ["G", "G", [1218, -424], 12, -20],
];

export function erzeugeKarte(ziel, t) {
  const haus = GEBAEUDE.map(g => `<path style="--b:${g.b}" d="${zug(g.p)}"/>`).join("");
  const gruppen = {};
  for (const g of gateMarken()) (gruppen[g.gruppe] = gruppen[g.gruppe] || []).push(marke(g.pos, `<text>${g.name}</text>`));

  ziel.innerHTML = `
  <svg class="plan" role="img" preserveAspectRatio="xMidYMid slice">
    <path class="pisten" d="${PISTEN.map(zug).join("")}"/>
    <path class="gleis" d="${kurve(BAHN_ALT)}${kurve(BAHN_NEU)}"/>
    <g class="rand">${haus}</g>
    <path class="t2" style="--b:${T2.b}" d="${zug(T2.p)}"/>
    <path class="t2-innen" style="--b:${T2.b}" d="${zug(T2.p)}"/>
    <g class="flaeche">${haus}</g>
    ${Object.entries(gruppen).map(([k, v]) => `<g class="gates" data-g="${k}">${v.join("")}</g>`).join("")}
    <g class="weg"></g>
    <g class="namen"></g>
    <g class="buchstaben">
      ${KACHELN.map(([l, text, p, dx, dy]) => daneben(p, dx, dy, schild(text), "kachel k-" + l)).join("")}
    </g>
    <g class="marken"></g>
    <g class="ich"></g>
  </svg>`;
  const svg = ziel.firstElementChild;
  const q = s => svg.querySelector(s);
  let kamera = null, lauf = 0, bedient = false;

  function namen() {
    svg.setAttribute("aria-label", t("karte"));
    const n = (p, text, k = "") => marke(p, `<text>${esc(text)}</text>`, k);
    q(".namen").innerHTML =
      daneben([-131, 1129], 0, -15, `<text>${esc(t("terminal", { t: 1 }))}</text>`, "gross anfangs") +
      daneben([720, -1322], -10, 10, `<text>${esc(t("terminal", { t: 3 }))}</text>`, "gross endlich") +
      daneben([1277, 1341], 0, 20, `<text>${esc(t("terminal", { t: 2 }))}</text>`, "gross grau") +
      n([-32, 1126], t("halle", { h: "A" }), "klein") + n([127, 1190], t("halle", { h: "B" }), "klein") + n([300, 1260], t("halle", { h: "C" }), "klein") +
      [P.skyZ, P.skyB, P.skyC, P.skyT1, P.skyT2, P.skyT3].map(p =>
        marke(p, `<rect class="halt" x="-10" y="-10" width="20" height="20" rx="3"/><g class="halt-z">${pikto("bahn", 15)}</g>`, "station")).join("") +
      [P.regio, P.fern].map(p => marke(p, `<rect class="halt" x="-10" y="-10" width="20" height="20" rx="3"/><g class="halt-z">${pikto("zug", 14)}</g>`, "station zug")).join("");
  }

  /* ---- Kamera ---- */
  function setze(k) {
    kamera = k;
    const b = ziel.clientWidth || 360, h = ziel.clientHeight || 240;
    // sichtbarer Ausschnitt füllt das Feld („slice“): Höhe aus dem Seitenverhältnis
    const e = k.w / b;
    svg.setAttribute("viewBox", `${r(k.x - k.w / 2)} ${r(k.y - e * h / 2)} ${r(k.w)} ${r(e * h)}`);
    svg.style.setProperty("--e", e.toFixed(3));
    svg.classList.toggle("nah", e <= 1.35);
    svg.classList.toggle("fern", e > 3.4);
  }
  function fahre(k, sofort) {
    cancelAnimationFrame(lauf);
    if (!kamera || sofort || ruhig()) return setze(k);
    const von = { ...kamera }, start = performance.now(), dauer = 550;
    const schritt = jetzt => {
      const f = Math.min(1, (jetzt - start) / dauer), g = 1 - Math.pow(1 - f, 3);
      setze({ x: von.x + (k.x - von.x) * g, y: von.y + (k.y - von.y) * g, w: von.w * Math.pow(k.w / von.w, g) });
      if (f < 1) lauf = requestAnimationFrame(schritt);
    };
    lauf = requestAnimationFrame(schritt);
  }
  /** Ausschnitt, der alle Punkte zeigt */
  function rahmen(punkte, { min = 0.72, rand = 0.2 } = {}) {
    const g = punkte.map(W), xs = g.map(p => p[0]), ys = g.map(p => p[1]);
    const b = ziel.clientWidth || 360, voll = ziel.clientHeight || 240, unten = bedient ? 76 : 0, h = Math.max(120, voll - unten);
    const bw = Math.max(...xs) - Math.min(...xs), bh = Math.max(...ys) - Math.min(...ys);
    const w = Math.max(min * b, bw * (1 + 2 * rand), bh * (1 + 2 * rand) * b / h);
    return { x: (Math.max(...xs) + Math.min(...xs)) / 2, y: (Math.max(...ys) + Math.min(...ys)) / 2 + unten / 2 * w / b, w };
  }

  /* ---- Weg ---- */
  let route = null;
  function zeige(rt, i, { sofort = false, alles = false } = {}) {
    route = rt;
    // Nur zeigen, was für diesen Weg zählt: ohne Bahnfahrt keine Bahnstationen
    svg.classList.toggle("ohne-bahn", !!rt && !rt.schritte.some(s => s.farbe === "bahn"));
    svg.querySelectorAll(".kachel").forEach(k => k.classList.toggle("weg-damit", !!rt && rt.nach.art === "gate" && k.classList.contains("k-" + (rt.nach.buchstabe === "Z" ? "A" : rt.nach.buchstabe))));
    if (!rt) { q(".weg").innerHTML = q(".marken").innerHTML = ""; gatesFuer(null); return fahre(gesamt(), sofort); }
    const S = rt.schritte, jetzt = S[Math.min(i, S.length - 1)], fertig = i >= S.length;
    const teil = (von, bis) => S.slice(von, bis).map(s => (s.pfad.length < 2 ? zug([s.pfad[0], s.pfad[0]]) : s.farbe === "bahn" && !s.meter ? kurve(s.pfad) : zug(s.pfad))).join("");
    q(".weg").innerHTML =
      (i > 0 ? `<path class="weg-alt" d="${teil(0, i)}"/>` : "") +
      (i + 1 < S.length ? `<path class="weg-neu" d="${teil(i + 1, S.length)}"/>` : "") +
      (!fertig ? `<path class="weg-jetzt-rand" d="${teil(i, i + 1)}"/><path class="weg-jetzt ${jetzt.farbe === "bahn" && !jetzt.meter ? "faehrt" : ""}" d="${teil(i, i + 1)}"/>` : "");
    const ende = letzter(letzter(S).pfad), anfang = S[0].pfad[0];
    // Kontrollen liegen oft dicht beieinander: Zeichen dann nebeneinander stellen
    const stellen = S.filter(s => s.farbe === "kontrolle").map(s => ({ p: letzter(s.pfad), icon: s.schild.icon }));
    const kontrollen = stellen.map((k, n) => {
      const eng = stellen.some((x, m) => m !== n && abstand(x.p, k.p) < 60), dx = eng ? (n % 2 ? 17 : -17) : 0;
      return marke(k.p, `<g transform="translate(${dx} 0)"><circle class="kontrolle" r="13"/><g class="kontrolle-z">${pikto(k.icon, 16)}</g></g>`);
    }).join("");
    const zielText = rt.nach.name || "";
    q(".marken").innerHTML = kontrollen + marke(anfang, `<circle class="anfang" r="7"/>`) +
      marke(ende, zielText
        ? `<path class="fahne" d="M0 0v-14"/><g transform="translate(0 -27)">${schild(zielText, "zieltafel")}</g><circle class="zielpunkt" r="5"/>`
        : `<rect class="zieltafel" x="-14" y="-14" width="28" height="28" rx="3"/><g class="zieltafel-z">${pikto(letzter(S).schild.icon || "flug", 19)}</g>`) +
      (i > 0 && !fertig ? marke(jetzt.pfad[0], `<circle class="hier" r="8"/>`) : "");
    gatesFuer(fertig ? letzter(S) : jetzt);
    if (alles) return fahre(rahmen(S.flatMap(s => s.pfad), { rand: 0.16 }), sofort);
    fahre(fertig ? rahmen([ende]) : rahmen(jetzt.pfad, { rand: 0.24 }), sofort);
  }
  const gesamt = () => rahmen([...GEBAEUDE.flatMap(g => g.p), ...T2.p, ...BAHN_NEU, P.fern], { rand: 0.05 });

  /** A und Z liegen übereinander: nur die passende Ebene beschriften */
  function gatesFuer(s) {
    const oben = s && s.t === 1 && (s.ebeneNach === 3 || s.ebeneNach === 4 || (s.ebeneVon === 3 && s === route.schritte[0]));
    svg.querySelectorAll(".gates").forEach(g => {
      const k = g.dataset.g;
      const unten = [route?.von, route?.nach].some(x => x?.bus && x.buchstabe + "1" === k);
      g.classList.toggle("weg-damit", k === "A" ? !!oben : k === "Z" ? !oben : k.endsWith("1") ? !unten : [route?.von, route?.nach].some(x => x?.bus && x.buchstabe === k));
    });
  }

  function standort(p, genau) {
    q(".ich").innerHTML = p ? `<circle class="ich-kreis" cx="${r(W(p)[0])}" cy="${r(W(p)[1])}" r="${Math.max(8, Math.min(300, genau || 20))}"/>` + marke(p, `<circle class="ich-punkt" r="8"/>`) : "";
  }

  /* ---- Bedienung mit Finger, Maus und Tasten (nur in der großen Karte) ---- */
  const finger = new Map();
  let griff = null;
  function bedienbar() {
    bedient = true;
    const zuWelt = (cx, cy) => {
      const b = ziel.getBoundingClientRect(), e = kamera.w / b.width;
      return [kamera.x + (cx - b.left - b.width / 2) * e, kamera.y + (cy - b.top - b.height / 2) * e];
    };
    const grenze = k => ({ x: Math.max(-1300, Math.min(2700, k.x)), y: Math.max(-2100, Math.min(1500, k.y)), w: Math.max(120, Math.min(5200, k.w)) });
    const mitte = () => { const a = [...finger.values()]; return { x: a.reduce((s, f) => s + f[0], 0) / a.length, y: a.reduce((s, f) => s + f[1], 0) / a.length, d: a.length > 1 ? Math.hypot(a[0][0] - a[1][0], a[0][1] - a[1][1]) : 0 }; };
    const neuGreifen = () => { if (finger.size) { const m = mitte(); griff = { welt: zuWelt(m.x, m.y), d: m.d, w: kamera.w }; } else griff = null; };
    ziel.addEventListener("pointerdown", ev => { if (ev.target.closest("button")) return; cancelAnimationFrame(lauf); ziel.setPointerCapture(ev.pointerId); finger.set(ev.pointerId, [ev.clientX, ev.clientY]); neuGreifen(); });
    ziel.addEventListener("pointermove", ev => {
      if (!finger.has(ev.pointerId)) return;
      finger.set(ev.pointerId, [ev.clientX, ev.clientY]);
      const m = mitte(), b = ziel.getBoundingClientRect();
      const w = griff.d ? griff.w * griff.d / Math.max(20, m.d) : kamera.w, e = w / b.width;
      setze(grenze({ w, x: griff.welt[0] - (m.x - b.left - b.width / 2) * e, y: griff.welt[1] - (m.y - b.top - b.height / 2) * e }));
    });
    const los = ev => { finger.delete(ev.pointerId); if (kamera) neuGreifen(); };
    ziel.addEventListener("pointerup", los); ziel.addEventListener("pointercancel", los);
    ziel.addEventListener("wheel", ev => { ev.preventDefault(); zoome(Math.exp(ev.deltaY * 0.0015), ev.clientX, ev.clientY); }, { passive: false });
    ziel.addEventListener("dblclick", ev => zoome(0.5, ev.clientX, ev.clientY, true));
    ziel.tabIndex = 0;
    ziel.addEventListener("keydown", ev => {
      const s = kamera.w * 0.15, k = { ...kamera };
      if (ev.key === "ArrowLeft") k.x -= s; else if (ev.key === "ArrowRight") k.x += s; else if (ev.key === "ArrowUp") k.y -= s; else if (ev.key === "ArrowDown") k.y += s;
      else if (ev.key === "+") k.w *= 0.7; else if (ev.key === "-") k.w /= 0.7; else return;
      ev.preventDefault(); fahre(grenze(k));
    });
    function zoome(f, cx, cy, sanft) {
      const b = ziel.getBoundingClientRect(), [wx, wy] = zuWelt(cx ?? b.left + b.width / 2, cy ?? b.top + b.height / 2);
      const k = grenze({ ...kamera, w: kamera.w * f }), g = k.w / kamera.w;
      const n = grenze({ w: k.w, x: wx + (kamera.x - wx) * g, y: wy + (kamera.y - wy) * g });
      sanft ? fahre(n) : setze(n);
    }
    api.zoome = f => zoome(f, null, null, true);
  }

  const api = {
    zeige, standort, bedienbar, namen,
    zeigeAlles: () => fahre(gesamt()),
    zeigePunkt: p => fahre(rahmen([p], { min: 0.9 })),
    neuVermessen: () => kamera && setze(kamera),
  };
  namen();
  zeige(null, 0, { sofort: true });
  return api;
}
