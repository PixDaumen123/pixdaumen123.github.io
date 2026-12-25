// Anmeldung beim Push-Dienst. Übertragen werden nur die Push-Adresse dieses Browsers und die Uhrzeiten der Erinnerungen,
// nie Titel, Namen oder Bewertungen.
export const PUSH_URL = 'https://ikjcmqlafpynogzirndz.supabase.co/functions/v1/kopffrei-wecker';

export const kannMelden = () => 'Notification' in self && 'serviceWorker' in navigator;
export const erlaubnis = () => kannMelden() ? Notification.permission : 'fehlt';
export const istIPhone = () => /iPhone|iPad|iPod/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
export const istInstalliert = () => matchMedia('(display-mode: standalone)').matches || navigator.standalone === true;

async function ruf(daten) {
  const r = await fetch(PUSH_URL, daten
    ? { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(daten), signal: AbortSignal.timeout(12000) }
    : { signal: AbortSignal.timeout(12000) });
  if (!r.ok) throw new Error('Push-Dienst antwortet mit ' + r.status);
  return r.json();
}
const bytes = s => Uint8Array.from(atob(s.replace(/-/g, '+').replace(/_/g, '/')), c => c.charCodeAt(0));

// Gibt true zurück, wenn der Dienst die Zeiten kennt und auch bei geschlossener App weckt
export async function abgleichen(zeiten) {
  if (erlaubnis() !== 'granted') return false;
  const reg = await navigator.serviceWorker.ready;
  if (!reg.pushManager) return false;
  let g = await self.Wecker.lesen('geraet');
  if (!g) {
    g = { id: crypto.randomUUID(), geheim: [...crypto.getRandomValues(new Uint8Array(24))].map(b => b.toString(16).padStart(2, '0')).join('') };
    await self.Wecker.schreiben('geraet', g);
  }
  let abo = await reg.pushManager.getSubscription();
  if (!abo && !zeiten.length) return false;
  if (!abo) abo = await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: bytes((await ruf()).schluessel) });
  await ruf({ aktion: 'abgleich', geraet: g.id, geheim: g.geheim, abo: abo.endpoint, zeiten });
  return true;
}
export async function abmelden() {
  const g = await self.Wecker.lesen('geraet').catch(() => null);
  if (!g) return;
  const reg = await navigator.serviceWorker?.getRegistration();
  await (await reg?.pushManager?.getSubscription())?.unsubscribe();
  await ruf({ aktion: 'abmelden', geraet: g.id, geheim: g.geheim }).catch(() => {});
}
