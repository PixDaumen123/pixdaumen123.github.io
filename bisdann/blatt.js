// Die verschlossene Nachricht: Auf dem Deckblatt steht, von wem sie ist und für wann. Abreißen lässt es sich erst dann.
import { html } from './html.js';
import { datum, genau, himmel, noch, uhr, wochentag } from './zeit.js';

const ruhig = () => matchMedia('(prefers-reduced-motion: reduce)').matches;

const tag = z => html`<b>${datum(z).replace('. ', '.\u00a0')}</b>`;
export const satz = {
  von: (name, zeit) => html`<b>${name}</b> hat dir für\u00a0den ${tag(zeit)} eine Nachricht hinterlassen.`,
  selbst: zeit => html`Du hast dir für\u00a0den ${tag(zeit)} eine Nachricht hinterlassen.`,
  fuer: (wen, zeit) => html`Du hast ${wen ? html`<b>${wen}</b>` : 'jemandem per Link'} für\u00a0den ${tag(zeit)} eine Nachricht hinterlassen.`,
};

// genau: mit laufenden Sekunden, für die eine Nachricht, auf die jemand wartet
const vorne = ({ satz, zeit, jetzt, gross, gelesen, genau: tickt }) => html`<span class="satz">${satz}</span>
  <span class="unten"><span>${gross && wochentag(zeit) + ', '}${uhr(zeit)}</span>${gelesen ? html`<span class="noch">gelesen</span>`
    : html`<span class="noch" data-bis="${+zeit}" ${tickt && html`data-genau`}>${zeit <= jetzt ? 'jetzt offen' : (tickt ? genau : noch)(zeit, jetzt)}</span>`}</span>`;
const huelle = d => `block ${himmel(d.zeit)}${d.zeit <= d.jetzt ? ' reif' : ''}${d.gross ? ' gross' : ''}`;
const ruecken = html`<span class="streifen" aria-hidden="true"></span>`;

// In der Liste, führt zur Nachricht. id ist hier der Code aus dem Link.
export const blattKlein = d => html`<a class="${huelle(d)}" href="#/l/${d.id}" data-blatt="${d.id}"><span class="bogen" aria-hidden="true"></span><span class="blatt">${vorne(d)}</span>${ruecken}</a>`;
// Groß, zum Ziehen. Dahinter liegt der Bogen mit dem Brief.
export const blattGross = d => html`<div class="${huelle({ ...d, gross: true })}" data-id="${d.id}"><div class="bogen"></div><button type="button" class="blatt">${vorne({ ...d, gross: true })}<span class="unsichtbar">Aufreißen</span></button>${ruecken}</div>`;
// Nur zum Ansehen: groß bei geschickten Nachrichten, klein als Vorschau beim Schreiben
export const blattFest = d => html`<div class="${huelle(d)}" data-id="${d.id}"><span class="bogen" aria-hidden="true"></span><div class="blatt">${vorne(d)}</div>${ruecken}</div>`;
// Zum Schreiben: derselbe Bogen, den die andere Person später freilegt
export const papier = (zeit, feld) => html`<div class="block gross ab papier ${himmel(zeit)}"><div class="bogen">${feld}</div>${ruecken}</div>`;
// Aufgerissen: Der Brief liegt frei
export const briefOffen = ({ id, zeit }, brief) => html`<div class="block gross ab ${himmel(zeit)}" data-id="${id}"><div class="bogen">${brief}</div>${ruecken}</div>`;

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
