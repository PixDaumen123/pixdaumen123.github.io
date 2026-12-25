// Läuft im Hintergrund (Web Worker), damit das Bild auch bei langsamer Erkennung flüssig bleibt.
/* global importScripts, Vision */
importScripts("../lib/mediapipe/vision.js");
let modell = null, art = "";
onmessage = async e => {
  const m = e.data;
  if (m.k === "start") {
    try {
      const datei = { wasmLoaderPath: new URL("../lib/mediapipe/vision_wasm_internal.js", location.href).href, wasmBinaryPath: m.wasm };
      const bau = delegate => Vision.PoseLandmarker.createFromOptions(datei, {
        baseOptions: { modelAssetBuffer: new Uint8Array(m.modell), delegate }, runningMode: "VIDEO", numPoses: 1,
        minPoseDetectionConfidence: 0.5, minPosePresenceConfidence: 0.5, minTrackingConfidence: 0.5,
      });
      modell?.close(); modell = null;
      try { modell = await bau(m.rechner); art = m.rechner; } catch (f) { if (m.rechner === "CPU") throw f; modell = await bau("CPU"); art = "CPU"; }
      postMessage({ k: "bereit", rechner: art });
    } catch (f) { postMessage({ k: "fehler", text: String(f?.message ?? f) }); }
  } else if (m.k === "bild") {
    const t0 = performance.now();
    let r = null;
    try { r = modell?.detectForVideo(m.bild, m.t); } catch (f) { postMessage({ k: "bildfehler", text: String(f?.message ?? f) }); }
    m.bild.close?.();
    postMessage({ k: "pose", t: m.t, dauer: performance.now() - t0, lm: r?.landmarks?.[0] ?? null, wl: r?.worldLandmarks?.[0] ?? null });
  }
};
