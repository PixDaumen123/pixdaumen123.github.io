// Benachrichtigungen, Kalendereintrag und Installation
import { BASIS, Fehler, ruf } from './api.js';

export const istIPhone = () => /iPhone|iPad|iPod/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
export const istApp = () => matchMedia('(display-mode: standalone)').matches || navigator.standalone === true;
export const geht = () => 'serviceWorker' in navigator && 'PushManager' in window && 'Notification' in window;

const anmeldung = async () => geht() ? (await navigator.serviceWorker.getRegistration())?.pushManager.getSubscription() : null;
export const aktiv = async () => geht() && Notification.permission === 'granted' && !!await anmeldung().catch(() => null);
export const endpunkt = async () => (await anmeldung().catch(() => null))?.endpoint ?? null;

const bytes = s => Uint8Array.from(atob(s.replace(/-/g, '+').replace(/_/g, '/')), c => c.charCodeAt(0));
export async function einschalten(token) {
  if (await Notification.requestPermission() !== 'granted') throw new Fehler('Dein Browser blockiert Benachrichtigungen. Du kannst sie in seinen Einstellungen für diese Seite erlauben.');
  const reg = await Promise.race([navigator.serviceWorker.ready, new Promise((_, nein) => setTimeout(nein, 8000, new Fehler('Die App ist noch nicht fertig geladen. Versuch es gleich noch einmal.')))]);
  let abo = await reg.pushManager.getSubscription();
  if (!abo) {
    let schluessel;
    try { schluessel = bytes((await (await fetch(`${BASIS}/functions/v1/bisdann-push`, { signal: AbortSignal.timeout(12000) })).json()).schluessel); }
    catch { throw new Fehler('Keine Verbindung. Versuch es gleich noch einmal.', 'netz'); }
    try { abo = await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: schluessel }); }
    catch { throw new Fehler('Dieser Browser lässt Benachrichtigungen gerade nicht zu.'); }
  }
  const { endpoint, keys } = abo.toJSON();
  await ruf('push_an', { p_token: token, p_endpunkt: endpoint, p_p256dh: keys.p256dh, p_auth: keys.auth });
}
export async function ausschalten(token) {
  const abo = await anmeldung().catch(() => null);
  if (!abo) return;
  await ruf('push_aus', { p_token: token, p_endpunkt: abo.endpoint });
  await abo.unsubscribe();
}

// Kalendereintrag für Browser ohne Benachrichtigungen, etwa Safari auf dem iPhone ohne installierte App
export function kalendereintrag({ id, titel, zeit, adresse: url }) {
  const z = t => new Date(t).toISOString().replace(/[-:]|\.\d{3}/g, ''), text = s => s.replace(/[\\;,]/g, '\\$&').replace(/\n/g, '\\n');
  return ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//Utaz//Bis dann//DE', 'BEGIN:VEVENT', `UID:${id}@bisdann`, `DTSTAMP:${z(Date.now())}`, `DTSTART:${z(zeit)}`, `DTEND:${z(+zeit + 9e5)}`,
    `SUMMARY:${text(titel)}`, `URL:${url}`, `DESCRIPTION:${text(url)}`, 'BEGIN:VALARM', 'TRIGGER:PT0M', 'ACTION:DISPLAY', `DESCRIPTION:${text(titel)}`, 'END:VALARM', 'END:VEVENT', 'END:VCALENDAR', '']
    .map(l => l.replace(/(.{60})(?=.)/gu, '$1\r\n ')).join('\r\n');
}

// Chrome, Edge und Android bieten die Installation selbst an, wir heben uns das Angebot auf
let angebot = null;
addEventListener('beforeinstallprompt', e => { e.preventDefault(); angebot = e; dispatchEvent(new Event('installierbar')); });
addEventListener('appinstalled', () => { angebot = null; });
export const installierbar = () => !!angebot;
export async function installieren() { const a = angebot; angebot = null; await a?.prompt(); }
