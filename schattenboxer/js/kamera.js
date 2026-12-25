// Kamera öffnen, Erkennungsmodell laden, Körperpunkte liefern.
// Das Kamerabild bleibt im Browser. Es wird weder gespeichert noch verschickt.
import { kurz } from "./erkennung.js";

const MODELL = "modell/pose_landmarker_lite.task", WASM = "lib/mediapipe/vision_wasm_internal.wasm";
const GROESSE = { [MODELL]: 5777746, [WASM]: 13793926 }, SPEICHER = "schattenboxer-modell-1";

export class KameraFehler extends Error {}

// Große Dateien nur einmal laden, danach kommen sie aus dem Speicher des Browsers.
async function lade(pfad, melde) {
  const url = new URL(pfad, document.baseURI).href;
  let ablage = null;
  try { ablage = await caches.open(SPEICHER); const da = await ablage.match(url); if (da) { const b = await da.arrayBuffer(); if (b.byteLength === GROESSE[pfad]) { melde(b.byteLength); return b; } } } catch { ablage = null; }
  const a = await fetch(url);
  if (!a.ok) throw new KameraFehler("Die Erkennung konnte nicht geladen werden. Prüfe deine Internetverbindung und lade die Seite neu.");
  const teile = [], leser = a.body.getReader(); let n = 0;
  for (;;) { const { done, value } = await leser.read(); if (done) break; teile.push(value); n += value.length; melde(n); }
  const b = await new Blob(teile).arrayBuffer();
  try { await ablage?.put(url, new Response(b.slice(0), { headers: { "Content-Type": "application/octet-stream" } })); } catch { /* Speicher voll: egal */ }
  return b;
}

export class Kamera {
  constructor(video) { this.video = video; this.strom = null; this.arbeiter = null; this.fertig = false; this.beiPose = () => {}; this.beiAbriss = () => {}; this.dauer = 0; this.bilder = 0; this.fps = 0; }
  get laeuft() { return !!this.strom && this.fertig; }
  get seiten() { return (this.video.videoWidth || 4) / (this.video.videoHeight || 3); }

  async oeffne() {
    if (this.strom) return;
    if (!navigator.mediaDevices?.getUserMedia) throw new KameraFehler("Dieser Browser gibt die Kamera nicht frei. Öffne die Seite über https in Chrome, Edge oder Safari.");
    try {
      this.strom = await navigator.mediaDevices.getUserMedia({ audio: false, video: { facingMode: "user", width: { ideal: 640 }, height: { ideal: 480 }, frameRate: { ideal: 60, min: 15 } } })
        .catch(f => f.name === "OverconstrainedError" ? navigator.mediaDevices.getUserMedia({ audio: false, video: true }) : Promise.reject(f));
    } catch (f) {
      throw new KameraFehler({
        NotAllowedError: "Die Kamera ist blockiert. Erlaube sie in den Einstellungen links neben der Adresse und versuche es noch einmal.",
        NotFoundError: "Es wurde keine Kamera gefunden. Schließe eine Webcam an und versuche es noch einmal.",
        NotReadableError: "Die Kamera wird gerade von einem anderen Programm benutzt. Schließe zum Beispiel Teams oder Zoom und versuche es noch einmal.",
      }[f.name] ?? "Die Kamera lässt sich nicht öffnen: " + f.message);
    }
    this.strom.getVideoTracks()[0].addEventListener("ended", () => { this.stopp(); this.beiAbriss(); });
    this.video.srcObject = this.strom; this.video.muted = true; this.video.playsInline = true;
    await this.video.play();
  }

  async ladeErkennung(melde = () => {}) {
    if (this.fertig) return;
    const stand = {}, alle = GROESSE[MODELL] + GROESSE[WASM], m = p => n => { stand[p] = n; melde(Math.min(0.98, Object.values(stand).reduce((a, b) => a + b, 0) / alle)); };
    const [modell, wasm] = await Promise.all([lade(MODELL, m(MODELL)), lade(WASM, m(WASM))]);
    this.modell = modell; this.wasm = URL.createObjectURL(new Blob([wasm], { type: "application/wasm" }));
    try { await this.starteArbeiter("GPU"); }
    catch (f) { console.warn("Erkennung läuft ohne Hintergrundprozess:", f.message); await this.starteHier(); }
    this.fertig = true; melde(1);
    this.schleife();
  }
  starteArbeiter(rechner) {
    return new Promise((ja, nein) => {
      this.arbeiter?.terminate();
      const a = this.arbeiter = new Worker(new URL("./pose-arbeiter.js", import.meta.url));
      const uhr = setTimeout(() => ende("Zeitüberschreitung"), 45000);
      const ende = text => { clearTimeout(uhr); a.terminate(); if (this.arbeiter === a) this.arbeiter = null; nein(new Error(text)); };
      a.onerror = e => ende(e.message || "Hintergrundprozess startet nicht");
      a.onmessage = e => {
        const m = e.data;
        if (m.k === "bereit") { clearTimeout(uhr); a.onerror = null; this.rechner = m.rechner; this.frei = true; this.messung = []; ja(); }
        else if (m.k === "fehler") ende(m.text);
        else if (m.k === "pose") { this.frei = true; this.melde(m); this.pruefeTempo(m.dauer); }
      };
      a.postMessage({ k: "start", rechner, wasm: this.wasm, modell: this.modell.slice(0) });
    });
  }
  async starteHier() {
    if (!window.Vision) await new Promise((ja, nein) => { const s = document.createElement("script"); s.src = "lib/mediapipe/vision.js"; s.onload = ja; s.onerror = () => nein(new KameraFehler("Die Erkennung konnte nicht gestartet werden. Lade die Seite neu.")); document.head.append(s); });
    const datei = { wasmLoaderPath: new URL("lib/mediapipe/vision_wasm_internal.js", document.baseURI).href, wasmBinaryPath: this.wasm };
    const bau = delegate => window.Vision.PoseLandmarker.createFromOptions(datei, { baseOptions: { modelAssetBuffer: new Uint8Array(this.modell.slice(0)), delegate }, runningMode: "VIDEO", numPoses: 1 });
    try { this.hier = await bau("GPU"); this.rechner = "GPU"; } catch { this.hier = await bau("CPU"); this.rechner = "CPU"; }
    this.frei = true;
  }
  // Manche Grafikchips sind hier langsamer als der Prozessor. Dann einmal umschalten.
  pruefeTempo(dauer) {
    if (this.rechner !== "GPU" || this.umgestellt || !this.messung) return;
    this.messung.push(dauer);
    if (this.messung.length < 50) return;
    const mittel = this.messung.slice(15).reduce((a, b) => a + b, 0) / 35; this.messung = null;
    if (mittel > 60) { this.umgestellt = true; this.frei = false; this.starteArbeiter("CPU").catch(() => this.starteHier()); }
  }
  melde(m) {
    this.dauer += 0.1 * (m.dauer - this.dauer);
    const jetzt = performance.now(); if (this.zuletzt) this.fps += 0.08 * (1000 / Math.max(1, jetzt - this.zuletzt) - this.fps); this.zuletzt = jetzt; this.bilder++;
    this.beiPose(kurz(m.lm), kurz(m.wl), m.t);
  }
  schleife() {
    const v = this.video;
    const bild = async () => {
      if (!this.strom) return;
      weiter();
      if (!this.frei || v.readyState < 2 || document.hidden) return;
      this.frei = false;
      const t = performance.now();
      try {
        if (this.arbeiter) { const b = await createImageBitmap(v); this.arbeiter ? this.arbeiter.postMessage({ k: "bild", bild: b, t }, [b]) : b.close(); }
        else if (this.hier) { const r = this.hier.detectForVideo(v, t); this.frei = true; this.melde({ t, dauer: performance.now() - t, lm: r.landmarks[0] ?? null, wl: r.worldLandmarks[0] ?? null }); }
      } catch { this.frei = true; }
    };
    const weiter = () => v.requestVideoFrameCallback ? v.requestVideoFrameCallback(bild) : requestAnimationFrame(bild);
    weiter();
  }
  stopp() { this.strom?.getTracks().forEach(s => s.stop()); this.strom = null; this.video.srcObject = null; }
  async wieder() { await this.oeffne(); if (this.fertig) { this.frei = true; this.schleife(); } }
}
