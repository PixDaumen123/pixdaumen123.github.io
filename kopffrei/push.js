// Anmeldung beim Push-Dienst. Übertragen werden nur die Push-Adresse dieses Browsers und die Uhrzeiten der Erinnerungen,
// nie Titel, Namen oder Bewertungen.
export const PUSH_URL = 'https://ikjcmqlafpynogzirndz.supabase.co/functions/v1/kopffrei-wecker';

export const kannMelden = () => 'Notification' in self && 'serviceWorker' in navigator;
export const erlaubnis = () => kannMelden() ? Notification.permission : 'fehlt';
export const istIPhone = () => /iPhone|iPad|iPod/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
export const istInstalliert = () => matchMedia('(display-mode: standalone)').matches || navigator.standalone === true;

// text/plain erspart die Vorabfrage des Browsers. keepalive bringt die Meldung auch dann ans Ziel,
// wenn die App im selben Moment geschlossen wird.
async function ruf(daten, geduld = 12000) {
  let r;
  try {
    r = await fetch(PUSH_URL, { signal: AbortSignal.timeout(geduld), ...(daten && { method: 'POST', keepalive: true, headers: { 'Content-Type': 'text/plain' }, body: JSON.stringify(daten) }) });
  } catch { throw new Error('Keine Verbindung zum Dienst.'); }
  if (!r.ok) throw new Error(`Der Dienst antwortet mit Fehler ${r.status}.`);
  return r.json();
}
const bytes = s => Uint8Array.from(atob(s.replace(/-/g, '+').replace(/_/g, '/')), c => c.charCodeAt(0));

let ich = null;                                   // Ausweis dieses Geräts, sobald es Push-Nachrichten bekommen kann
async function anmelden() {
  const reg = await Promise.race([navigator.serviceWorker.ready, new Promise((_, nein) => setTimeout(nein, 10000, new Error('Die App ist noch nicht fertig geladen.')))]);
  if (!reg.pushManager) throw new Error('Dieser Browser kennt keine Push-Nachrichten.');
  let g = await self.Wecker.lesen('geraet');
  if (!g) {
    g = { id: crypto.randomUUID(), geheim: [...crypto.getRandomValues(new Uint8Array(24))].map(b => b.toString(16).padStart(2, '0')).join('') };
    await self.Wecker.schreiben('geraet', g);
  }
  let abo = await reg.pushManager.getSubscription();
  if (!abo) {
    const schluessel = bytes((await ruf()).schluessel);
    try { abo = await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: schluessel }); }
    catch (e) { throw new Error(`Das Gerät hat die Anmeldung abgelehnt (${e.name}: ${e.message}).`); }
  }
  return ich = { geraet: g.id, geheim: g.geheim, abo: abo.endpoint };
}
// Übergibt alle Weckzeiten. Wirft einen Fehler mit lesbarem Text, wenn es nicht klappt.
export const abgleichen = async zeiten => ruf({ aktion: 'abgleich', ...(ich ?? await anmelden()), zeiten });
// Letzte Gelegenheit beim Schließen der App: sofort senden, ohne auf etwas zu warten
export const sofort = zeiten => { if (ich) ruf({ aktion: 'abgleich', ...ich, zeiten }).catch(() => {}); };
// Der Dienst schickt nach acht Sekunden einen Push und meldet, wie es ausging
export const probe = () => ruf({ aktion: 'probe', geraet: ich.geraet, geheim: ich.geheim }, 25000);
export async function abmelden() {
  ich = null;
  const g = await self.Wecker.lesen('geraet').catch(() => null);
  if (!g) return;
  const reg = await navigator.serviceWorker?.getRegistration();
  await (await reg?.pushManager?.getSubscription())?.unsubscribe();
  await ruf({ aktion: 'abmelden', geraet: g.id, geheim: g.geheim }).catch(() => {});
}
