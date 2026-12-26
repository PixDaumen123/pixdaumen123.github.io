// Das Kalenderblatt: zeigt, wann sich eine Nachricht öffnet, und lässt sich erst dann abreißen.
import { html } from './html.js';
import { genau, himmel, monat, noch, seiten, uhr, wochentag } from './zeit.js';

const ruhig = () => matchMedia('(prefers-reduced-motion: reduce)').matches;

function vorne({ zeit, jetzt, wer, gross, gelesen }) {
  const offen = zeit <= jetzt;
  return html`<span class="wer">${wer}</span>
    <span class="tag">${zeit.getDate()}</span>
    <span class="monat">${monat(zeit)}</span>
    <span class="uhr">${gross && (gross === 'vorschau' ? wochentag(zeit).slice(0, 2) : wochentag(zeit)) + ', '}${uhr(zeit)}</span>
    ${gelesen ? html`<span class="noch">gelesen</span>` : gross !== 'vorschau' && html`<span class="noch" data-bis="${+zeit}" ${gross && html`data-genau`}>${offen ? 'jetzt offen' : (gross ? genau : noch)(zeit, jetzt)}</span>`}`;
}
const huelle = d => `block ${himmel(d.zeit)}${d.zeit <= d.jetzt ? ' reif' : ''}`;

// Kleines Blatt in der Liste, führt zur Nachricht
export const blattKlein = d => html`<a class="${huelle(d)}" style="--seiten:${seiten(d.zeit, d.jetzt)}" href="#/n/${d.id}" data-blatt="${d.id}">
  <span class="bogen" aria-hidden="true"></span><span class="blatt">${vorne(d)}</span><span class="binder" aria-hidden="true"></span></a>`;

// Großes Blatt zum Ziehen. Dahinter liegt der Bogen mit dem Brief.
export const blattGross = d => html`<div class="${huelle(d)} gross" style="--seiten:${seiten(d.zeit, d.jetzt)}" data-id="${d.id}">
  <div class="bogen"></div><button type="button" class="blatt">${vorne({ ...d, gross: true })}<span class="unsichtbar">Blatt abreißen</span></button><span class="binder" aria-hidden="true"></span></div>`;

// Nur zum Ansehen: groß bei geschickten Nachrichten, klein als Vorschau beim Schreiben
export const blattFest = d => html`<div class="${huelle(d)}${d.gross && ' gross'}" style="--seiten:${seiten(d.zeit, d.jetzt)}" data-id="${d.id}">
  <span class="bogen" aria-hidden="true"></span><div class="blatt">${vorne({ ...d, gross: d.gross || 'vorschau' })}</div><span class="binder" aria-hidden="true"></span></div>`;
// Blättert die Vorschau um: Das alte Blatt fällt ab, darunter liegt schon das neue
export function umblaettern(platz, d) {
  const da = platz.firstElementChild, tag = +d.zeit;
  if (!da) { platz.innerHTML = blattFest(d); platz.dataset.zeit = tag; return; }
  const altesBlatt = da.querySelector('.blatt').cloneNode(true), alteFarbe = getComputedStyle(da.querySelector('.blatt')), farbe = [alteFarbe.backgroundColor, alteFarbe.color];
  const neu = document.createElement('div'); neu.innerHTML = blattFest(d);
  da.className = neu.firstElementChild.className; da.style.cssText = neu.firstElementChild.style.cssText;
  da.querySelector('.blatt').innerHTML = neu.querySelector('.blatt').innerHTML;
  if (platz.dataset.zeit === String(tag) || ruhig()) return void (platz.dataset.zeit = tag);
  platz.dataset.zeit = tag;
  altesBlatt.setAttribute('aria-hidden', 'true');
  Object.assign(altesBlatt.style, { position: 'absolute', top: 0, left: 0, backgroundColor: farbe[0], color: farbe[1] });
  da.append(altesBlatt);
  altesBlatt.animate([{ transform: 'none', opacity: 1 }, { transform: 'translateY(8%) rotate(7deg)', opacity: 1, offset: .35 }, { transform: 'translate(-6%, 70%) rotate(20deg)', opacity: 0 }], { duration: 460, easing: 'cubic-bezier(.4,0,.8,.7)' })
    .finished.catch(() => {}).then(() => altesBlatt.remove());
}

// Abgerissen: Der Brief liegt frei
export const briefOffen = ({ id, zeit }, brief) => html`<div class="block gross ab ${himmel(zeit)}" data-id="${id}"><div class="bogen">${brief}</div><span class="binder" aria-hidden="true"></span></div>`;

// Ziehen in jede Richtung. reif() sagt, ob das Blatt schon ab darf. Zu früh federt es zurück.
export function ziehbar(huelle, { reif, abreissen, zuFrueh }) {
  const b = huelle.querySelector('.blatt');
  let griff = null, winkel = 0, gezogen = false, fertig = false;
  const lage = (w, y = 0) => { winkel = w; b.style.transform = w || y ? `translateY(${y}px) rotate(${w}deg)` : ''; };
  const anfassen = rechts => { b.style.transformOrigin = rechts ? '0 0' : '100% 0'; return rechts ? 1 : -1; };

  async function zurueck() {
    const von = b.style.transform || 'none';
    lage(0); huelle.classList.remove('angehoben');
    if (!ruhig()) await b.animate([{ transform: von }, { transform: `rotate(${-winkel * .35}deg)`, offset: .45 }, { transform: 'none' }], { duration: 420, easing: 'cubic-bezier(.3,.7,.4,1)' }).finished.catch(() => {});
  }
  async function zupfen(richtung) {
    if (ruhig()) return;
    huelle.classList.add('angehoben');
    await b.animate([{ transform: 'none' }, { transform: `translateY(3px) rotate(${7 * richtung}deg)`, offset: .3, easing: 'cubic-bezier(.3,.7,.4,1)' }, { transform: `rotate(${-1.6 * richtung}deg)`, offset: .62 }, { transform: `rotate(${.6 * richtung}deg)`, offset: .82 }, { transform: 'none' }], { duration: 760, easing: 'cubic-bezier(.2,.8,.4,1)' }).finished.catch(() => {});
    huelle.classList.remove('angehoben');
  }
  async function los(richtung) {
    if (fertig) return;
    fertig = true;
    if (!await abreissen()) { fertig = false; return zurueck(); }            // erst wenn der Text da ist, reißt das Blatt
    navigator.vibrate?.(14);
    huelle.classList.add('angehoben', 'auf'); document.body.classList.add('faellt');
    if (!ruhig()) await b.animate([
      { transform: b.style.transform || 'none', easing: 'cubic-bezier(.3,0,.6,1)' },
      { transform: `translateY(18px) rotate(${13 * richtung}deg)`, offset: .3, easing: 'cubic-bezier(.5,0,.9,.6)' },
      { transform: `translate(${-14 * richtung}%, 115vh) rotate(${34 * richtung}deg)` }], { duration: 820 }).finished.catch(() => {});
    document.body.classList.remove('faellt');
    b.remove(); huelle.classList.remove('angehoben', 'auf'); huelle.classList.add('ab');
    huelle.querySelector('.bogen').focus({ preventScroll: true });
  }

  b.addEventListener('pointerdown', e => {
    if (e.button || fertig) return;
    const r = b.getBoundingClientRect();
    griff = { x: e.clientX, y: e.clientY, richtung: anfassen(e.clientX > r.left + r.width / 2) };
    gezogen = false;
  });
  b.addEventListener('pointermove', e => {
    if (!griff || fertig) return;
    const weg = Math.hypot(e.clientX - griff.x, e.clientY - griff.y);
    if (weg < 6 && !gezogen) return;
    if (!gezogen) { gezogen = true; b.setPointerCapture(e.pointerId); huelle.classList.add('angehoben'); }
    if (reif() && weg > 110) return los(griff.richtung);
    const k = 1 - Math.exp(-weg / (reif() ? 160 : 120));
    lage(k * (reif() ? 16 : 10) * griff.richtung, k * 10);
  });
  const ende = () => {
    if (!griff) return;
    griff = null;
    if (fertig || !gezogen) return;
    zurueck();
    if (!reif()) zuFrueh();
  };
  b.addEventListener('pointerup', ende);
  b.addEventListener('pointercancel', ende);
  b.addEventListener('click', e => {
    if (gezogen) { gezogen = false; return; }                                 // war ein Zug, kein Tipp
    const r = b.getBoundingClientRect(), richtung = anfassen(!e.detail || e.clientX > r.left + r.width / 2);
    if (reif()) return los(richtung);
    zupfen(richtung); zuFrueh();
  });
  return { zupfen: () => zupfen(anfassen(true)) };
}
