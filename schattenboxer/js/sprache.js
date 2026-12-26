// Sprechen im Online-Kampf. Der Ton geht direkt und verschlüsselt von Gerät zu Gerät (WebRTC),
// nie über einen Server, und wird nirgends gespeichert. Das Mikrofon ist aus, bis man es einschaltet.
export class MikroFehler extends Error {}

// Lautstärke einer Tonspur messen, für die Anzeige
class Pegel {
  constructor(ctx, spur) {
    try { this.q = ctx.createMediaStreamSource(new MediaStream([spur])); this.a = ctx.createAnalyser(); this.a.fftSize = 512; this.q.connect(this.a); this.d = new Float32Array(512); } catch { this.a = null; }
    this.wert = 0;
  }
  lies() {
    if (!this.a) return 0;
    this.a.getFloatTimeDomainData(this.d); let s = 0; for (const v of this.d) s += v * v;
    const laut = Math.min(1, Math.sqrt(s / this.d.length) * 9);
    this.wert = Math.max(laut, this.wert * 0.86); return this.wert;
  }
  weg() { this.q?.disconnect(); this.a = null; }
}

export class Sprache {
  // beiSpur(spur|null): eigene Tonspur an die Verbindung geben. beiAbriss: Mikrofon wurde getrennt
  constructor({ ctx, beiSpur, beiAbriss = () => {} }) { Object.assign(this, { ctx, beiSpur, beiAbriss }); this.spur = null; this.hoeren = true; this.versuch = 0; }
  get an() { return !!this.spur; }

  async einschalten() {
    if (this.spur) return true;
    if (!navigator.mediaDevices?.getUserMedia) throw new MikroFehler("Dieser Browser gibt das Mikrofon nicht frei.");
    const versuch = ++this.versuch; let strom;
    try { strom = await navigator.mediaDevices.getUserMedia({ video: false, audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true } }); }
    catch (f) {
      throw new MikroFehler({
        NotAllowedError: "Das Mikrofon ist blockiert. Erlaube es in den Einstellungen links neben der Adresse.",
        NotFoundError: "Es wurde kein Mikrofon gefunden.",
        NotReadableError: "Das Mikrofon wird gerade von einem anderen Programm benutzt.",
      }[f.name] ?? "Das Mikrofon lässt sich nicht einschalten.");
    }
    // Inzwischen wieder ausgeschaltet oder Raum verlassen: sofort loslassen
    if (versuch !== this.versuch) { strom.getTracks().forEach(t => t.stop()); return false; }
    this.spur = strom.getAudioTracks()[0];
    this.spur.addEventListener("ended", () => { this.ausschalten(); this.beiAbriss(); });
    const c = this.ctx(); this.pegelIch = c ? new Pegel(c, this.spur) : null;
    this.beiSpur(this.spur); return true;
  }
  ausschalten() { this.versuch++; const s = this.spur; this.spur = null; this.pegelIch?.weg(); this.pegelIch = null; if (s) { this.beiSpur(null); s.stop(); } }

  // Tonspur des Gegners abspielen
  empfange(spur) {
    this.still(); const a = this.laut = new Audio(); a.srcObject = new MediaStream([spur]); a.autoplay = true; a.muted = !this.hoeren;
    const c = this.ctx(); this.pegelEr = c ? new Pegel(c, spur) : null;
    // Manche Browser spielen erst nach dem nächsten Antippen
    a.play().catch(() => { const los = () => { if (this.laut === a) a.play().catch(() => {}); }; for (const e of ["pointerdown", "keydown"]) addEventListener(e, los, { once: true }); });
  }
  setzeHoeren(an) { this.hoeren = an; if (this.laut) this.laut.muted = !an; }
  still() { if (this.laut) { this.laut.pause(); this.laut.srcObject = null; this.laut = null; } this.pegelEr?.weg(); this.pegelEr = null; }
  schliesse() { this.ausschalten(); this.still(); }
  lies() { return { ich: this.pegelIch?.lies() ?? 0, er: this.hoeren ? this.pegelEr?.lies() ?? 0 : 0 }; }
}
