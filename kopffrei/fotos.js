// Fotos vom Klassenraum. Sie liegen einzeln im Speicher dieses Geräts (Schlüssel foto-<id>), nicht im übrigen Stand,
// damit eine Bewertung nicht jedes Mal alle Bilder neu schreibt. Im Stand steht nur { id, b, h }.
const W = self.Wecker, KANTE = 1600, KOPF = 'data:image/jpeg;base64,';
const bilder = new Map();

// Verkleinert das Bild und zeichnet es neu. Dabei fallen Ort und Kameradaten weg, die im Original stecken.
export async function ausDatei(datei) {
  const url = URL.createObjectURL(datei), img = new Image();
  try {
    img.src = url;
    await img.decode().catch(() => { throw new Error('Dieses Bild lässt sich nicht öffnen.'); });
    const f = Math.min(1, KANTE / Math.max(img.naturalWidth, img.naturalHeight));
    const c = Object.assign(document.createElement('canvas'), { width: Math.max(1, Math.round(img.naturalWidth * f)), height: Math.max(1, Math.round(img.naturalHeight * f)) }), x = c.getContext('2d');
    x.fillStyle = '#fff'; x.fillRect(0, 0, c.width, c.height); x.drawImage(img, 0, 0, c.width, c.height);
    const blob = await new Promise(gut => c.toBlob(gut, 'image/jpeg', .8));
    if (!blob) throw new Error('Dieses Bild lässt sich nicht öffnen.');
    const id = Date.now().toString(36) + '-' + Math.random().toString(36).slice(2, 10);
    await W.schreiben('foto-' + id, await blob.arrayBuffer()).catch(() => { throw new Error('Das Foto konnte nicht gespeichert werden. Ist der Speicher voll?'); });
    return { id, b: c.width, h: c.height };
  } finally { URL.revokeObjectURL(url); }
}
// Immer dasselbe Element, damit das Bild beim Neuzeichnen nicht flackert
export function bild(id) {
  if (!bilder.has(id)) {
    const i = Object.assign(new Image(), { alt: '', draggable: false });
    bilder.set(id, i);
    W.lesen('foto-' + id).then(d => { if (d) i.src = URL.createObjectURL(new Blob([d], { type: 'image/jpeg' })); else bilder.delete(id); }).catch(() => bilder.delete(id));
  }
  return bilder.get(id);
}
// Für die Sicherung als Datei
export async function alsText(ids) {
  const aus = {};
  for (const id of ids) {
    const d = await W.lesen('foto-' + id);
    if (!d) continue;
    const b = new Uint8Array(d); let t = '';
    for (let i = 0; i < b.length; i += 32768) t += String.fromCharCode(...b.subarray(i, i + 32768));
    aus[id] = KOPF + btoa(t);
  }
  return aus;
}
export async function ausText(fotos, ids) {
  for (const id of ids) {
    const t = fotos?.[id];
    if (typeof t !== 'string' || !t.startsWith(KOPF)) continue;
    await W.schreiben('foto-' + id, Uint8Array.from(atob(t.slice(KOPF.length)), z => z.charCodeAt(0)).buffer);
    bilder.delete(id);
  }
}
// Fotos, die kein Sitzplan mehr braucht. Frische bleiben kurz liegen, damit Rückgängig noch geht.
export async function aufraeumen(ids, alter = 12e4) {
  for (const k of await W.schluessel()) {
    if (typeof k !== 'string' || !k.startsWith('foto-') || ids.has(k.slice(5))) continue;
    if (Date.now() - parseInt(k.slice(5), 36) < alter) continue;
    await W.loeschen(k); bilder.delete(k.slice(5));
  }
}
