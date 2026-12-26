// Kleine Vorlagen: Alles Eingesetzte wird maskiert, außer es stammt selbst aus html`…`.
class Fertig { constructor(s) { this.s = s; } toString() { return this.s; } }
const maske = s => String(s).replace(/[&<>"'`]/g, c => `&#${c.charCodeAt(0)};`);
const wert = x => x == null || x === false || x === true ? '' : Array.isArray(x) ? x.map(wert).join('') : x instanceof Fertig ? x.s : maske(x);
export const html = (teile, ...x) => new Fertig(teile.reduce((aus, t, i) => aus + t + (i < x.length ? wert(x[i]) : ''), ''));
