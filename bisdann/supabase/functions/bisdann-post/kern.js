// Die E-Mails von Bis dann: Texte, Aussehen und Ablauf, ohne Netz und Datenbank. Geprüft in tests/post.test.mjs.
// In keiner E-Mail steht der Text einer Nachricht. Werbung für die App steht auch nirgends, denn viele Empfänger haben nicht um Post gebeten.
const SEITE = 'https://pixdaumen123.github.io/bisdann/';

// Dieselben Farben wie auf der Seite (HIMMEL in zeit.js, Werte in stil.css): Deckblatt, Streifen, Schrift
export const HIMMEL = [[5, '#262E66', '#151B45', '#EEF1FA'], [7, '#AAA0EC', '#7F74D0', '#1C2147'], [9, '#FBBDAE', '#EC927E', '#1C2147'], [12, '#A9DAF7', '#6FB9E4', '#1C2147'],
  [15, '#FBD85C', '#E9B92B', '#1C2147'], [18, '#FBB160', '#E68F31', '#1C2147'], [20, '#F27B55', '#D25430', '#1C2147'], [22, '#5F53BB', '#40359A', '#F1EFFC'], [24, '#262E66', '#151B45', '#EEF1FA']];

const f = (zeit, zone, was) => {
  const o = (timeZone => new Intl.DateTimeFormat('de-DE', { timeZone, ...was }));
  let d; try { d = o(zone || 'Europe/Berlin'); } catch { d = o('Europe/Berlin'); }
  return d.format(new Date(zeit));
};
const datum = (zeit, zone) => f(zeit, zone, { day: 'numeric', month: 'long', year: 'numeric' });
const tag = (zeit, zone) => f(zeit, zone, { weekday: 'long' });
const uhr = (zeit, zone) => f(zeit, zone, { hour: 'numeric', minute: '2-digit', hourCycle: 'h23' }).replace(/^0(?=\d:)/, '') + ' Uhr';
const stunde = (zeit, zone) => +f(zeit, zone, { hour: 'numeric', hourCycle: 'h23' }).match(/\d+/)[0];

const maske = s => String(s ?? '').replace(/[&<>"']/g, c => `&#${c.charCodeAt(0)};`);
const fett = s => `<b style="font-weight:bold">${maske(s).replace(/(\d)\. /, '$1.&nbsp;')}</b>`;
const zeile = (inhalt, stil) => `<tr><td style="${stil}">${inhalt}</td></tr>`;
const verweis = (text, ziel) => `<a href="${maske(ziel)}" style="color:#555C82">${maske(text)}</a>`;

function gestalt({ titel, blatt, gross, text, knopf, klein }) {
  const KASTEN = 'padding:0 26px;font-family:Georgia,serif;';
  return `<!DOCTYPE html><html lang="de"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width"><meta name="color-scheme" content="light"><title>${maske(titel)}</title></head>
<body style="margin:0;padding:0;background:#E9EDF6"><table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="background:#E9EDF6"><tr><td align="center" style="padding:26px 16px 40px">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="max-width:460px;table-layout:fixed;text-align:left;font-family:Arial,Helvetica,sans-serif;color:#1C2147">
${zeile('Bis dann', 'padding:0 0 16px;font:bold 20px Georgia,serif')}
${blatt ? zeile('&nbsp;', `height:16px;line-height:16px;font-size:1px;background:${blatt.streifen};border-radius:4px 4px 0 0`)
    + zeile(blatt.satz, `${KASTEN}padding-top:24px;font-size:25px;line-height:1.3;background:${blatt.farbe};color:${blatt.schrift}`)
    + zeile(maske(blatt.unten), `padding:26px 26px 22px;font-size:16px;background:${blatt.farbe};color:${blatt.schrift};border-radius:0 0 4px 4px`) : ''}
${gross ? zeile(maske(gross), 'padding:22px 26px;font:bold 34px Georgia,serif;letter-spacing:2px;background:#FFFFFF;border-radius:4px') : ''}
${text.map(t => zeile(t, 'padding:20px 0 0;font-size:17px;line-height:1.5;word-break:break-word;overflow-wrap:anywhere')).join('')}
${knopf ? zeile(`<a href="${maske(knopf[1])}" style="display:inline-block;padding:14px 24px;font-weight:bold;font-size:17px;color:#FFFFFF;background:#1C2147;border-radius:10px;text-decoration:none">${maske(knopf[0])}</a>`, 'padding:22px 0 0') : ''}
${klein.map((t, i) => zeile(t, `padding:${i ? 10 : 30}px 0 0;font-size:14px;line-height:1.5;color:#555C82;word-break:break-word;overflow-wrap:anywhere`)).join('')}
</table></td></tr></table></body></html>`;
}

// Macht aus einem Eintrag der Versandliste (bd_post_abholen) eine fertige E-Mail
export function brief(p) {
  const { art, zone } = p, am = p.oeffnet_am && datum(p.oeffnet_am, zone), link = `${SEITE}#/l/${p.link}`, stopp = `${SEITE}#/stopp/${p.stopp}${p.link ? '/' + p.link : ''}`;
  const zeitpunkt = p.oeffnet_am && `${tag(p.oeffnet_am, zone)}, ${uhr(p.oeffnet_am, zone)}`;
  const fertig = (b, teile) => {
    const klartext = s => s.replace(/<a href="([^"]*)"[^>]*>(.*?)<\/a>/g, '$2: $1').replace(/<[^>]+>/g, '').replace(/&nbsp;/g, ' ').replace(/&#(\d+);/g, (_, n) => String.fromCharCode(n));
    const text = [teile.blatt && klartext(teile.blatt.satz), teile.blatt?.unten, teile.gross, ...teile.text.map(klartext), teile.knopf && `${teile.knopf[0]}: ${teile.knopf[1]}`, '--', ...teile.klein.map(klartext)];
    return { an: p.an, absender: 'Bis dann', ...b, html: gestalt({ titel: b.betreff, ...teile }), text: text.filter(Boolean).join('\n\n') + '\n' };
  };
  const datenschutz = verweis('Datenschutz', SEITE + 'datenschutz.html'), abmelden = `${verweis('Keine E-Mails mehr', stopp)} &nbsp; ${datenschutz}`;

  if (art === 'code') return fertig({ betreff: `${p.code} ist dein Code für Bis dann` }, { gross: p.code,
    text: ['Gib diesen Code auf der Seite ein, auf der du gerade bist. Er gilt 15 Minuten.'],
    klein: ['Du hast keinen Code angefordert? Dann hat sich wohl jemand bei der Adresse vertippt. Du musst nichts tun.'] });
  if (art === 'zurueck') return fertig({ betreff: `Deine Nachricht${p.ziel ? ` an ${p.ziel}` : ''} kam nicht an` }, {
    text: [`Deine Nachricht für den ${fett(am)} konnten wir ${p.ziel ? `an ${maske(p.ziel)} ` : ''}nicht per E-Mail zustellen. Vielleicht steckt ein Tippfehler in der Adresse.`,
      'Geschrieben ist sie trotzdem. Schick der Person einfach selbst den Link, zum Beispiel per WhatsApp:', verweis(link, link)],
    knopf: ['Meine Nachrichten ansehen', SEITE + '#/nachrichten'], klein: [datenschutz] });
  if (art === 'meldung') return fertig({ betreff: 'Bei Bis dann wurde eine Nachricht gemeldet' }, {
    text: ['Jemand hat eine Nachricht gemeldet. Schau sie dir bald an und entscheide, ob sie weg muss.'], knopf: ['Meldungen ansehen', SEITE + '#/meldungen'], klein: ['Du bekommst diese E-Mail, weil du bei Bis dann die Meldungen bearbeitest.'] });

  const [, farbe, streifen, schrift] = HIMMEL.find(([bis]) => stunde(p.oeffnet_am, zone) < bis), blatt = { farbe, streifen, schrift };
  // Der Name ist frei wählbar, die Adresse bestätigt. Deshalb steht sie immer dabei, und Antworten gehen dorthin.
  const persoenlich = p.von_email && p.ziel === p.an && !p.selbst;
  const b = persoenlich ? { absender: `${p.von} über Bis dann`, antwort_an: { email: p.von_email, name: p.von } } : {};
  const warum = p.selbst ? 'Du bekommst diese E-Mail, weil du dir bei Bis dann selbst geschrieben hast.'
    : persoenlich ? `${maske(p.von)} schreibt von ${maske(p.von_email)} und hat deine Adresse angegeben, damit dich die Nachricht erreicht. Wenn du auf diese E-Mail antwortest, geht das direkt dorthin.`
    : 'Du bekommst diese E-Mail, weil du bei Bis dann Bescheid haben wolltest, sobald sich die Nachricht öffnet.';
  if (art === 'neu') return fertig({ betreff: `${p.von} hat dir für den ${am} eine Nachricht hinterlassen`, ...b }, {
    blatt: { ...blatt, satz: `${fett(p.von)} hat dir für den ${fett(am)} eine Nachricht hinterlassen.`, unten: zeitpunkt },
    text: ['Bis dahin bleibt sie verschlossen. Sobald du sie lesen kannst, schreiben wir dir noch einmal.'], knopf: ['Nachricht ansehen', link], klein: [warum, abmelden] });
  return fertig({ betreff: p.selbst ? 'Deine Nachricht an dich ist jetzt offen' : `Die Nachricht von ${p.von} ist jetzt offen`, ...b }, {
    blatt: { ...blatt, satz: `${p.selbst ? 'Du hast dir' : fett(p.von) + ' hat dir'} am ${fett(datum(p.geschickt_am, zone))} eine Nachricht hinterlassen. Jetzt kannst du sie lesen.`, unten: `Offen seit ${tag(p.oeffnet_am, zone)}, ${am}` },
    text: [], knopf: ['Nachricht lesen', link], klein: [warum, abmelden] });
}

// ===== Maildienst (Brevo) =====
// contactPixelTrackingConsent: false zählt Öffnungen nur anonym
export const anfrage = (b, von) => ({ sender: { name: b.absender, email: von }, to: [{ email: b.an, contactPixelTrackingConsent: false }], ...(b.antwort_an && { replyTo: b.antwort_an }),
  subject: b.betreff, htmlContent: b.html, textContent: b.text, tags: ['bisdann'] });
// Im Zweifel „nochmal“: Eine Nachricht aufzugeben, weil bei uns etwas nicht stimmt, wäre schlimmer als ein Versuch zu viel
export function antwort(status, text) {
  const fehler = `${status} ${text}`.slice(0, 300);
  if (status >= 200 && status < 300) { try { return { ergebnis: 'da', kennung: JSON.parse(text).messageId ?? null }; } catch { return { ergebnis: 'da', kennung: null }; } }
  return { ergebnis: status === 400 && !/sender|reply/i.test(text) && /(not valid|invalid).{0,20}\bto\b/i.test(text) ? 'abgelehnt' : 'nochmal', fehler };
}
export function urteil(ereignisse) {
  const war = (...x) => ereignisse.some(e => x.includes(e.event));
  return war('spam', 'unsubscribed') ? 'abbestellt' : war('delivered', 'opened', 'clicks', 'loadedByProxy') ? 'angekommen' : war('hardBounces', 'invalid', 'blocked') ? 'unzustellbar' : null;
}

// ===== Ablauf =====
export async function abarbeiten(db, senden) {
  const zahl = { da: 0, nochmal: 0, abgelehnt: 0 };
  for (let runde = 0; runde < 5; runde++) {
    const liste = await db('bd_post_abholen');
    for (let i = 0; i < liste.length; i += 5) await Promise.all(liste.slice(i, i + 5).map(async p => {
      const r = await senden(brief(p));
      zahl[r.ergebnis]++;
      await db('bd_post_fertig', { p_id: p.id, p_ergebnis: r.ergebnis, p_kennung: r.kennung ?? null, p_fehler: r.fehler ?? null });
    }));
    if (liste.length < 40) break;
  }
  return zahl;
}
// Kamen die letzten E-Mails an? Sonst erfährt der Absender einen Tippfehler erst in fünf Jahren.
export async function nachsehen(db, fragen) {
  let geklaert = 0;
  for (const p of await db('bd_post_pruefen')) {
    const u = await fragen(p.kennung);
    if (u) { geklaert++; await db('bd_post_geprueft', { p_id: p.id, p_ereignis: u }); }
  }
  return geklaert;
}
// Vergleicht zwei Kennwörter, ohne über die Dauer etwas zu verraten
export async function gleich(a, b) {
  const [x, y] = await Promise.all([a, b].map(async s => new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(s ?? '')))));
  return x.reduce((n, v, i) => n | (v ^ y[i]), 0) === 0;
}
