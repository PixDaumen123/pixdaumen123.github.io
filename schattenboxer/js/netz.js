// Online-Duell über Raumcode.
// Vermittlung: Supabase Realtime (nur Durchleitung, nichts wird gespeichert).
// Danach möglichst direkt von Gerät zu Gerät (WebRTC). Klappt das nicht, läuft alles über die Vermittlung.
// Übertragen werden Bewegungsdaten, Name, Foto und auf Wunsch der Ton des Mikrofons (nur direkt). Das Kamerabild nie.
const URL_NETZ = "wss://igtyknjwbfytcrgibejq.supabase.co/realtime/v1/websocket";
export const SCHLUESSEL = "sb_publishable_Dk941wRKpV5r-XbXtPm6PQ_6mmD7vJA";     // öffentlicher Schlüssel, darf im Browser stehen
const STUN = [{ urls: "stun:stun.cloudflare.com:3478" }];
const ZEICHEN = "ABCDEFGHJKMNPQRSTUVWXYZ23456789", LAENGE = 5, STAND = 3;

export const neuerCode = () => Array.from(crypto.getRandomValues(new Uint32Array(LAENGE)), n => ZEICHEN[n % ZEICHEN.length]).join("");
export const saubererCode = t => String(t ?? "").toUpperCase().replace(/[^A-Z0-9]/g, "").slice(0, LAENGE);
export const codeGueltig = c => c.length === LAENGE && [...c].every(z => ZEICHEN.includes(z));

// Vermittlung über Supabase (Phoenix-Protokoll)
class Vermittlung {
  constructor(code, auf) { this.thema = "realtime:schattenboxer-" + code; this.auf = auf; this.nr = 0; }
  oeffne() {
    const ws = this.ws = new WebSocket(`${URL_NETZ}?apikey=${SCHLUESSEL}&vsn=1.0.0`);
    ws.onopen = () => { this.roh(this.thema, "phx_join", { config: { broadcast: { ack: false, self: false }, presence: { enabled: false }, private: false } }, true); this.puls = setInterval(() => this.roh("phoenix", "heartbeat", {}), 20000); };
    ws.onmessage = e => {
      let m; try { m = JSON.parse(e.data); } catch { return; }
      if (m.topic !== this.thema) return;
      if (m.event === "phx_reply" && m.ref === "1") m.payload?.status === "ok" ? this.auf.offen() : this.auf.fehler("Der Raum konnte nicht geöffnet werden. Versuche es noch einmal.");
      else if (m.event === "broadcast" && m.payload?.event === "m") this.auf.nachricht(m.payload.payload);
    };
    ws.onclose = () => { clearInterval(this.puls); if (!this.zu) this.auf.fehler("Die Verbindung wurde getrennt. Prüfe dein Internet und öffne den Raum neu."); };
  }
  roh(topic, event, payload, beitritt) { if (this.ws?.readyState !== 1) return; const ref = String(++this.nr); this.ws.send(JSON.stringify({ topic, event, payload, ref, ...(beitritt || event === "broadcast" ? { join_ref: "1" } : {}) })); }
  sende(m) { this.roh(this.thema, "broadcast", { type: "broadcast", event: "m", payload: m }); }
  schliesse() { this.zu = true; clearInterval(this.puls); this.ws?.close(); }
}
// Zum Testen auf einem Rechner: zwei Fenster mit ?netz=lokal
class Nebenan {
  constructor(code, auf) { this.k = new BroadcastChannel("schattenboxer-" + code); this.k.onmessage = e => auf.nachricht(e.data); this.auf = auf; }
  oeffne() { setTimeout(() => this.auf.offen(), 10); }
  sende(m) { this.k.postMessage(m); }
  schliesse() { this.k.close(); }
}

export class Netz {
  // auf: verbunden(info), nachricht(m), weg(text), fehler(text), leitung("sucht"|"direkt"|"umweg"), ton(spur)
  constructor(auf, { lokal = false, nurVermittlung = false } = {}) { Object.assign(this, { auf, lokal, nurVermittlung }); this.ich = crypto.randomUUID().slice(0, 8); this.partner = null; this.rolle = null; this.gemeldet = 0; }
  get direkt() { return this.kanal?.readyState === "open" && this.pc?.connectionState !== "failed"; }
  oeffne(code, rolle, karte) {
    this.schliesse(); this.code = code; this.rolle = rolle; this.karte = karte; this.partner = null; this.aus = false; this.gang = 0; this.setzeLeitung("sucht");
    const v = this.v = new (this.lokal ? Nebenan : Vermittlung)(code, {
      offen: () => { if (this.v !== v) return; this.auf.offen?.(); this.gruss(); this.ruf = setInterval(() => { if (!this.partner) this.gruss(); }, 2000); },
      nachricht: m => { if (this.v === v) this.empfange(m); },
      fehler: t => { if (this.v === v && !this.direkt) { this.schliesse(); this.auf.fehler(t); } },
    });
    v.oeffne();
    this.wache = setInterval(() => { if (!this.partner) return; if (performance.now() - this.gemeldet > 9000) { const w = this.auf; this.schliesse(); w.weg("Dein Gegner ist nicht mehr da."); } else this.sende({ k: "da" }); }, 2500);
  }
  gruss() { this.v?.sende({ k: "hallo", id: this.ich, stand: STAND, rolle: this.rolle, karte: this.karte }); }
  // Die Felder id und an (Empfänger) sind vergeben
  sende(m, eilig = false) {
    const p = { ...m, id: this.ich, an: this.partner };
    if (eilig && this.direkt && this.schnell?.readyState === "open") { if (this.schnell.bufferedAmount < 4000) this.schnell.send(JSON.stringify(p)); }
    else if (this.direkt) this.kanal.send(JSON.stringify(p));
    else this.v?.sende(p);
  }
  empfange(m) {
    if (!m || typeof m !== "object" || m.id === this.ich || typeof m.id !== "string") return;
    if (m.k === "hallo") {
      if (m.rolle === this.rolle) { if (this.rolle === "host") return; if (!this.partner) return; return; }
      if (m.stand !== STAND) { this.schliesse(); this.auf.fehler("Ihr habt verschiedene Versionen. Ladet beide die Seite neu."); return; }
      if (this.partner && this.partner !== m.id) { if (this.rolle === "host") this.v.sende({ k: "voll", id: this.ich, an: m.id }); return; }
      this.gemeldet = performance.now();
      if (!this.partner) { this.partner = m.id; this.gruss(); this.auf.verbunden(m.karte ?? {}); if (this.rolle === "host") this.biete(); else this.warteAufLeitung(); }
      return;
    }
    if (m.an !== this.ich) return;
    if (m.k === "voll") { this.schliesse(); this.auf.fehler("In diesem Raum sind schon zwei Personen."); return; }
    if (m.id !== this.partner) return;
    this.gemeldet = performance.now();
    if (m.k === "da") return;
    if (m.k === "rtc") return void this.rtc(m);
    if (m.k === "tschuess") { const w = this.auf; this.schliesse(); w.weg("Dein Gegner hat den Raum verlassen."); return; }
    this.auf.nachricht(m);
  }
  // Name oder Foto geändert, während der Raum offen ist
  neueKarte(karte) { this.karte = karte; if (this.partner) this.sende({ k: "karte", karte }); }

  // --- direkte Verbindung ---
  setzeLeitung(stand) { if (this.leitung === stand) return; this.leitung = stand; this.auf.leitung?.(stand); }
  warteAufLeitung() { clearTimeout(this.geduld); this.geduld = setTimeout(() => { if (this.partner && this.leitung !== "direkt") this.setzeLeitung("umweg"); }, 14000); }
  get kannDirekt() { return !this.nurVermittlung && typeof RTCPeerConnection === "function"; }
  // Eigene Tonspur einsetzen oder herausnehmen, ohne die Verbindung neu auszuhandeln
  setzeSpur(spur) { this.spur = spur; this.tonsender?.replaceTrack(spur).catch(() => {}); }
  tonleitung(t) { t.direction = "sendrecv"; this.tonsender = t.sender; if (this.spur) t.sender.replaceTrack(this.spur).catch(() => {}); }
  rtcSende(m) { this.v?.sende({ k: "rtc", id: this.ich, an: this.partner, gang: this.gang, ...m }); }
  baue() {
    const alt = this.pc; this.pc = null; alt?.close(); this.kanal = this.schnell = this.tonsender = this.eis = null;
    const pc = this.pc = new RTCPeerConnection({ iceServers: this.lokal ? [] : STUN });
    pc.onicecandidate = e => { if (e.candidate && this.pc === pc) this.rtcSende({ eis: e.candidate.toJSON() }); };
    pc.ontrack = e => { if (this.pc === pc && e.track.kind === "audio") this.auf.ton?.(e.track); };
    pc.onconnectionstatechange = () => {
      if (this.pc !== pc) return;
      if (pc.connectionState === "connected") { clearTimeout(this.geduld); this.setzeLeitung("direkt"); }
      // Abgerissen (zum Beispiel WLAN gewechselt): der Host baut neu auf, bis dahin läuft der Kampf über die Vermittlung
      else if (pc.connectionState === "failed") { if (this.rolle === "host" && this.gang < 4) { this.setzeLeitung("sucht"); this.biete(); } else this.setzeLeitung("umweg"); }
    };
    this.warteAufLeitung(); return pc;
  }
  haenge(k) { if (k.label === "schnell") this.schnell = k; else this.kanal = k; k.onmessage = e => { let m; try { m = JSON.parse(e.data); } catch { return; } this.empfange(m); }; }
  async biete() {
    if (!this.kannDirekt) return this.setzeLeitung("umweg");
    try {
      this.gang++; const pc = this.baue(); this.haenge(pc.createDataChannel("sicher")); this.haenge(pc.createDataChannel("schnell", { ordered: false, maxRetransmits: 0 }));
      this.tonleitung(pc.addTransceiver("audio", { direction: "sendrecv" }));
      await pc.setLocalDescription(); this.rtcSende({ sdp: pc.localDescription.toJSON() });
    } catch { this.setzeLeitung("umweg"); }
  }
  async rtc(m) {
    if (!this.kannDirekt) return this.setzeLeitung("umweg");
    try {
      if (m.sdp?.type === "offer" && this.rolle === "gast" && m.gang > this.gang) {
        this.gang = m.gang; const pc = this.baue(); pc.ondatachannel = e => this.haenge(e.channel);
        await pc.setRemoteDescription(m.sdp); if (this.pc !== pc) return;
        const t = pc.getTransceivers().find(x => x.receiver.track?.kind === "audio"); if (t) this.tonleitung(t);
        await pc.setLocalDescription(); this.rtcSende({ sdp: pc.localDescription.toJSON() });
      } else if (m.gang !== this.gang) return;
      else if (m.sdp?.type === "answer" && this.pc?.signalingState === "have-local-offer") await this.pc.setRemoteDescription(m.sdp);
      else if (m.eis) { if (this.pc?.remoteDescription) await this.pc.addIceCandidate(m.eis); else (this.eis ??= []).push(m.eis); return; }
      if (this.pc?.remoteDescription && this.eis) { const alt = this.eis; this.eis = null; for (const c of alt) await this.pc.addIceCandidate(c); }
    } catch { /* dann eben über die Vermittlung */ }
  }
  schliesse(tschuess = false) {
    if (tschuess && this.partner) this.sende({ k: "tschuess" });
    clearInterval(this.ruf); clearInterval(this.wache); clearTimeout(this.geduld);
    const { v, pc } = this; this.v = this.pc = this.kanal = this.schnell = this.partner = this.eis = this.tonsender = null;
    if (tschuess) setTimeout(() => { pc?.close(); v?.schliesse(); }, 250); else { pc?.close(); v?.schliesse(); }
  }
}

// Haltung klein verpacken: ganze Zahlen statt langer Kommazahlen
export function packe(z, wache) {
  const n = v => Math.round(v * 100), h = s => [n(z.haende[s].x - wache[s].x), n(z.haende[s].y - wache[s].y), n(z.haende[s].z - wache[s].z)];
  return { k: "h", p: [n(z.x), n(z.n), (z.deckung.L ? 1 : 0) + (z.deckung.R ? 2 : 0), ...h("L"), ...h("R"), Math.round(z.ausdauer ?? 100)] };
}
export function entpacke(m) {
  const p = m?.p; if (!Array.isArray(p) || p.length < 9 || !p.every(Number.isFinite)) return null;
  const c = (v, a, b) => Math.min(b, Math.max(a, v / 100)), h = i => ({ x: c(p[i], -1, 1), y: c(p[i + 1], -1, 1), z: c(p[i + 2], -1, 1) });
  return { zustand: { x: c(p[0], -1, 1), n: c(p[1], -1, 1), deckung: { L: !!(p[2] & 1), R: !!(p[2] & 2) } }, haende: { L: h(3), R: h(6) }, ausdauer: Math.min(100, Math.max(0, p[9] ?? 100)) };
}
// Name und Selfie der Gegenseite nur annehmen, wenn sie harmlos sind
export function pruefeKarte(k) {
  const name = String(k?.name ?? "").replace(/[\u0000-\u001f\u200b-\u200f\u202a-\u202e<>]/g, "").trim().slice(0, 16) || "Gast";
  const bild = typeof k?.gesicht === "string" && k.gesicht.length < 60000 && /^data:image\/(jpeg|webp);base64,[A-Za-z0-9+/=]+$/.test(k.gesicht) ? k.gesicht : null;
  return { name, gesicht: bild, koerper: k?.koerper === "frau" ? "frau" : "mann" };
}
