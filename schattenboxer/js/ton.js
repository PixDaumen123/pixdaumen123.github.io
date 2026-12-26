// Alle Geräusche werden im Browser erzeugt, es gibt keine Tondateien.
let ctx = null, aus = null, rausch = null, an = true, stumm = false;
export const ton = {
  setze(v) { an = v; if (!v) globalThis.speechSynthesis?.cancel(); },
  ctx: () => ctx,
  // Bei offenem Mikrofon keine gesprochenen Ansagen, sonst hört sie der Gegner mit
  ansagenAus(v) { stumm = v; if (v) globalThis.speechSynthesis?.cancel(); },
  // Browser erlauben Ton erst nach dem ersten Antippen
  wecke() {
    if (ctx) { if (ctx.state === "suspended") ctx.resume(); return; }
    const K = globalThis.AudioContext ?? globalThis.webkitAudioContext; if (!K) return;
    ctx = new K(); aus = ctx.createDynamicsCompressor(); aus.connect(ctx.destination);
    rausch = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate); const d = rausch.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
  },
  welle(f0, f1, dauer, laut, form = "sine", ab = 0) {
    if (!ctx || !an) return; const t = ctx.currentTime + ab, o = ctx.createOscillator(), g = ctx.createGain(); o.type = form;
    o.frequency.setValueAtTime(f0, t); o.frequency.exponentialRampToValueAtTime(Math.max(20, f1), t + dauer); g.gain.setValueAtTime(laut, t); g.gain.exponentialRampToValueAtTime(0.0008, t + dauer); o.connect(g).connect(aus); o.start(t); o.stop(t + dauer + 0.02);
  },
  wind(f0, f1, dauer, laut, guete = 1, ab = 0) {
    if (!ctx || !an) return; const t = ctx.currentTime + ab, q = ctx.createBufferSource(), f = ctx.createBiquadFilter(), g = ctx.createGain(); q.buffer = rausch; q.loop = true; f.type = "bandpass"; f.Q.value = guete;
    f.frequency.setValueAtTime(f0, t); f.frequency.exponentialRampToValueAtTime(f1, t + dauer); g.gain.setValueAtTime(laut, t); g.gain.exponentialRampToValueAtTime(0.0008, t + dauer); q.connect(f).connect(g).connect(aus); q.start(t, Math.random() * 0.5); q.stop(t + dauer + 0.02);
  },
  schwung() { this.wind(500, 1700, 0.16, 0.22, 1.4); },
  treffer(s = 5) { const k = Math.min(1.3, 0.5 + s / 11); this.welle(170, 46, 0.2, 0.95 * k); this.wind(1900, 380, 0.09, 0.85 * k, 0.7); },
  block() { this.welle(120, 60, 0.12, 0.45); this.wind(700, 260, 0.09, 0.5, 0.8); },
  selbst(s = 5) { this.welle(110, 32, 0.32, Math.min(1.2, 0.6 + s / 12)); this.wind(600, 160, 0.16, 0.6, 0.6); },
  gong(n = 1) { for (let i = 0; i < n; i++) for (const [f, l, d] of [[622, 0.3, 1.5], [1244, 0.16, 1], [1867, 0.12, 0.7], [2790, 0.06, 0.4]]) this.welle(f, f * 0.995, d, l, "sine", i * 0.28); },
  tick(hoch) { this.welle(hoch ? 880 : 560, hoch ? 880 : 560, 0.11, 0.24, "triangle"); },
  gut() { this.welle(523, 523, 0.12, 0.22, "triangle"); this.welle(784, 784, 0.22, 0.22, "triangle", 0.1); },
  fall() { this.welle(90, 28, 0.6, 1, "sine", 0.55); this.wind(300, 90, 0.4, 0.7, 0.5, 0.55); },
  // Ansagen, weil man beim Einrichten weit weg vom Bildschirm steht
  sage(text) {
    const s = globalThis.speechSynthesis; if (!s || !an || stumm) return;
    try { s.cancel(); const u = new SpeechSynthesisUtterance(text); u.lang = "de-DE"; u.rate = 1.08; const st = s.getVoices().find(v => v.lang?.startsWith("de")); if (st) u.voice = st; s.speak(u); } catch { /* ohne Ansage geht es auch */ }
  },
};
