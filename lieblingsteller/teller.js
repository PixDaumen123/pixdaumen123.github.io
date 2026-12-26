// Zeichnet jedes Gericht von oben, aus seinen Zutaten. Gibt SVG-Text zurueck.
// In den Text gelangen nur Zahlen und Farben aus zutaten.js, nie Eingaben von Nutzern.
const Teller = (() => {
  const TAU = Math.PI * 2, r1 = x => Math.round(x * 10) / 10;
  const rgb = c => [1, 3, 5].map(i => parseInt(c.slice(i, i + 2), 16));
  const misch = (a, b, t) => { const y = rgb(b); return '#' + rgb(a).map((v, i) => Math.round(v + (y[i] - v) * t).toString(16).padStart(2, '0')).join(''); };
  const hell = (c, t = .3) => misch(c, '#ffffff', t), dunkel = (c, t = .2) => misch(c, '#3a1020', t);
  const wuerfel = text => { let a = Math.floor(streu(text) * 4294967296); return () => { a = a + 0x6D2B79F5 | 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; };

  // weicher, unregelmaessiger Kreis
  function klecks(r, rnd, n = 10, w = .1) {
    const p = Array.from({ length: n }, (_, i) => { const a = i / n * TAU, q = r * (1 - w + rnd() * 2 * w); return [Math.cos(a) * q, Math.sin(a) * q]; });
    const mitte = (a, b) => `${r1((a[0] + b[0]) / 2)} ${r1((a[1] + b[1]) / 2)}`;
    return `M${mitte(p[n - 1], p[0])}` + p.map((q, i) => `Q${r1(q[0])} ${r1(q[1])} ${mitte(q, p[(i + 1) % n])}`).join('') + 'Z';
  }
  const bogen = (r, a0, a1) => `M${r1(Math.cos(a0) * r)} ${r1(Math.sin(a0) * r)}A${r1(r)} ${r1(r)} 0 ${a1 - a0 > Math.PI ? 1 : 0} 1 ${r1(Math.cos(a1) * r)} ${r1(Math.sin(a1) * r)}`;
  const strich = (d, c, w, o = '') => `<path d="${d}" fill="none" stroke="${c}" stroke-width="${w}" stroke-linecap="round"${o}/>`;

  /* ---------- einzelne Formen, um den Nullpunkt gezeichnet, Licht von links oben ---------- */
  const FORM = {
    k: c => `<circle r="9" fill="${dunkel(c)}"/><circle cx="-.9" cy="-1.1" r="7.7" fill="${c}"/><circle cx="-3" cy="-3.2" r="2" fill="${hell(c, .55)}"/>`,
    K: (c, rnd) => `<circle r="17" fill="${dunkel(c, .28)}"/><circle cx="-1.4" cy="-1.8" r="14.8" fill="${c}"/>${strich('M-10-5A11 11 0 0 1-2-12', hell(c, .45), 2.6)}${[0, 1, 2, 3].map(() => `<circle cx="${r1(rnd() * 18 - 9)}" cy="${r1(rnd() * 16 - 6)}" r="${r1(1 + rnd())}" fill="${dunkel(c, .2)}"/>`).join('')}`,
    l: c => `<circle r="4.6" fill="${dunkel(c)}"/><circle cx="-.5" cy="-.6" r="3.9" fill="${c}"/><circle cx="-1.6" cy="-1.7" r="1" fill="${hell(c, .6)}"/>`,
    r: (c, rnd) => `<ellipse rx="3.3" ry="1.6" fill="${rnd() < .5 ? hell(c, .45) : dunkel(c, .12)}"/>`,
    h: (c, rnd) => `<path d="M-3.6.4L-1.4-3 2.4-2.6 3.8.8.4 3.2Z" fill="${rnd() < .5 ? c : dunkel(c, .16)}"/>`,
    s: c => `<circle r="11" fill="${dunkel(c, .14)}"/><circle cx="-.4" cy="-.5" r="9.3" fill="${hell(c, .24)}"/>${[0, 1, 2, 3, 4].map(i => `<ellipse cx="${r1(Math.cos(i * TAU / 5) * 4.9)}" cy="${r1(Math.sin(i * TAU / 5) * 4.9)}" rx="1.7" ry="1.2" fill="${hell(c, .6)}"/>`).join('')}`,
    b: c => `<path d="M0-14C9-8 9 6 0 13C-9 6-9-8 0-14Z" fill="${c}"/><path d="M0-14C-9-8-9 6 0 13Z" fill="${hell(c, .14)}"/>${strich('M0-10V10', dunkel(c, .22), 1)}`,
    w: c => `<rect x="-7" y="-7" width="14" height="14" rx="2.8" fill="${dunkel(c)}"/><rect x="-7" y="-7" width="11.8" height="11.8" rx="2.4" fill="${c}"/>`,
    n: (c, rnd) => strich('M-13 2Q-6.5-5.5 0 0T13-2', rnd() < .4 ? dunkel(c, .13) : c, 4.2),
    x: c => `<path d="M-2.4 11L-3.6 2H3.6L2.4 11Q0 12.5-2.4 11Z" fill="${hell(c, .5)}"/><g fill="${dunkel(c, .12)}"><circle cx="-5.4" cy="0" r="5.4"/><circle cx="5.4" cy="0" r="5.4"/><circle cy="-4.6" r="6.6"/><circle cy="1.6" r="5"/></g><g fill="${hell(c, .16)}"><circle cx="-6" cy="-1.2" r="3"/><circle cx="-.8" cy="-6" r="3.6"/><circle cx="4.4" cy="-1.2" r="2.7"/></g>`,
    m: c => `<path d="M-13-4C-9 10 9 10 13-4C6 2-6 2-13-4Z" fill="${hell(c, .28)}"/>${strich('M-12.6-3.6C-9 9 9 9 12.6-3.6', dunkel(c, .12), 2.2)}`,
    f: c => `<path d="M-33 3C-31-13-9-17 10-15C27-13 36-5 34 4C32 14 12 17-6 16C-23 15-34 12-33 3Z" fill="${dunkel(c, .22)}"/><path d="M-32 1C-30-13-9-16.6 9.600-15C26-13 34-6 32.600 1.600C31 10.600 12 13.600-6 12.800C-22 12-33 9-32 1Z" fill="${c}"/>${strich('M-19-9C-15-3-15 3-19 8M-5-11.500C-1-4-1 4-5 10M10-11.500C14-4 14 3 10 9', hell(c, .45), 2.2)}`,
    e: () => `<path d="M-14 1C-14-9-5-13 3-12C12-11 15-4 14 3C13 10 5 13-3 12.500C-11 12-14 7-14 1Z" fill="#ece5d3"/><path d="M-13.600 0C-13.600-9-5-12.600 3-11.600C11-10.600 13.600-4 12.800 2C11.800 9 4 11-3 10.600C-10 10.200-13.600 6-13.600 0Z" fill="#fffdf5"/><circle r="6.6" cy="-.6" fill="#eb9a14"/><circle cx="-.5" cy="-1.100" r="5.600" fill="#ffc22e"/><circle cx="-2.400" cy="-3" r="1.300" fill="#fff0b8"/>`,
    p: (c, rnd) => `<path d="${klecks(24, rnd, 9, .11)}" fill="${dunkel(c, .12)}"/><path d="${klecks(21, rnd, 9, .08)}" transform="translate(-1 -1.4)" fill="${c}"/>${strich('M-13-3A14 14 0 0 1-3-13', hell(c, .5), 2.2)}`,
    t: c => `<path d="M-27 23V-7C-35-14-29-29-12-27C-6-31 6-31 12-27C29-29 35-14 27-7V23Q27 28 22 28H-22Q-27 28-27 23Z" fill="${dunkel(c, .34)}"/><path d="M-23 21V-9C-29-15-25-24-12-22.600C-6-26 6-26 12-22.600C25-24 29-15 23-9V21Q23 24 20 24H-20Q-23 24-23 21Z" fill="${hell(c, .16)}"/><g fill="${dunkel(c, .12)}"><circle cx="-12" cy="-8" r="1.500"/><circle cx="9" cy="-13" r="1.300"/><circle cx="13" cy="8" r="1.600"/><circle cx="-8" cy="13" r="1.300"/><circle cx="2" cy="1" r="1.200"/></g>`,
    y: c => `<ellipse rx="29" ry="25" fill="${dunkel(c, .3)}"/><ellipse cx="-.6" cy="-.8" rx="25.500" ry="21.500" fill="${hell(c, .5)}"/><g fill="${dunkel(c, .02)}"><circle cx="-11" cy="-7" r="1.600"/><circle cx="8" cy="-11" r="1.400"/><circle cx="12" cy="7" r="1.700"/><circle cx="-6" cy="10" r="1.400"/></g>`,
    Y: c => `<ellipse rx="29" ry="25" fill="${dunkel(c, .34)}"/><ellipse cx="-1" cy="-2" rx="26.500" ry="21.800" fill="${c}"/>${strich('M-17-10A24 20 0 0 1 2-18', hell(c, .5), 3)}<g fill="${hell(c, .72)}"><ellipse cx="-8" cy="-4" rx="2" ry="1.200"/><ellipse cx="4" cy="-9" rx="2" ry="1.200"/><ellipse cx="11" cy="1" rx="2" ry="1.200"/><ellipse cx="0" cy="5" rx="2" ry="1.200"/></g>`,
    z: c => `<path d="M-30 20Q-34 14-29 7L0-29Q5-33 9-28L31 9Q34 16 28 20Q0 32-30 20Z" fill="${dunkel(c, .3)}"/><path d="M-26 15Q-28 12-25 8L1-24Q4-27 7-23L26 9Q28 13 24 15.500Q0 26-26 15Z" fill="${hell(c, .18)}"/><g fill="${dunkel(c, .18)}"><circle cx="-8" cy="4" r="2.200"/><circle cx="7" cy="-7" r="1.800"/><circle cx="11" cy="9" r="2"/></g>`,
    g: c => `<circle r="33" fill="${dunkel(c, .2)}"/><circle cx="-.6" cy="-.8" r="31" fill="${hell(c, .2)}"/><g fill="${dunkel(c, .24)}"><circle cx="-13" cy="-9" r="2.600"/><circle cx="12" cy="-14" r="2"/><circle cx="16" cy="10" r="2.700"/><circle cx="-7" cy="16" r="2.100"/><circle cx="2" cy="-1" r="1.700"/></g>`,
    i: c => `<rect x="-20" y="-4" width="40" height="8" rx="4" fill="${dunkel(c, .16)}"/><rect x="-20" y="-4" width="39" height="5.800" rx="2.900" fill="${hell(c, .1)}"/>`,
    I: c => `<rect x="-24" y="-7" width="48" height="14" rx="7" fill="${dunkel(c, .26)}"/><rect x="-23.500" y="-6.500" width="46" height="10.500" rx="5.200" fill="${c}"/>${strich('M-12-5L-8 3M-1-5L3 3M10-5L14 3', dunkel(c, .34), 1.800)}`,
    j: c => `<path d="M-21 0C-12-8 8-7 14-1L22-6V6L14 1C8 7-12 8-21 0Z" fill="${dunkel(c, .2)}"/><path d="M-20-.600C-12-7 8-6 14-1.400C6 1-8 2-20-.600Z" fill="${hell(c, .35)}"/><circle cx="-14" cy="-1.200" r="1.200" fill="#26122b"/>`,
    c: c => `<path d="M-10.500 0C-10.500-11 10.500-11 10.500 0C10.500 4.500 5 3.500 3.600 2.600L3.200 9.500Q0 11.500-3.200 9.500L-3.600 2.600C-5 3.500-10.500 4.500-10.500 0Z" fill="${hell(c, .3)}" stroke="${dunkel(c, .3)}" stroke-width="1.300"/>${strich('M-6.500-.500Q0-3.500 6.500-.500', dunkel(c, .2), 1.400)}`,
    R: (c, rnd) => `<path d="${klecks(11.5, rnd, 7, .2)}" fill="${dunkel(c, .14)}"/><path d="${klecks(9, rnd, 7, .2)}" transform="translate(-.8 -1)" fill="${hell(c, .12)}"/>`,
    O: c => `<path d="M-44 12A44 40 0 0 1 44 12Q44 21 35 21H-35Q-44 21-44 12Z" fill="${dunkel(c, .24)}"/><path d="M-41 10A41 37 0 0 1 40 10Q40 17 33 17H-34Q-41 17-41 10Z" fill="${c}"/><g fill="${dunkel(c, .3)}"><circle cx="-18" cy="-4" r="3"/><circle cx="4" cy="-14" r="2.400"/><circle cx="19" cy="2" r="3.200"/><circle cx="-4" cy="6" r="2"/></g>`,
    P: c => { const f = misch(c, '#d08a34', .55); return [[-15, -9], [15, -11], [1, 14]].map(([x, y]) => `<g transform="translate(${x} ${y})"><circle r="27" fill="${dunkel(f, .3)}"/><circle r="25" fill="${hell(f, .32)}"/><circle cx="-.8" cy="-1" r="20.500" fill="${f}"/>${strich('M-13-7A15 15 0 0 1-3-14', hell(f, .5), 2.200)}</g>`).join(''); },
    L: c => `<rect x="-34" y="-25" width="68" height="54" rx="7" fill="${dunkel(c, .34)}"/><path d="M-34 14H34V22Q34 29 27 29H-27Q-34 29-34 22Z" fill="#c23a22"/><path d="M-34 19H34M-34 24H33" stroke="#f6e3b4" stroke-width="2.200"/><rect x="-34" y="-25" width="68" height="40" rx="7" fill="#efb84e"/><g fill="#cf7a28"><circle cx="-18" cy="-10" r="5"/><circle cx="8" cy="-15" r="4"/><circle cx="18" cy="2" r="5.500"/><circle cx="-6" cy="5" r="3.600"/></g><g fill="#fff1c9"><circle cx="-3" cy="-7" r="4"/><circle cx="22" cy="-13" r="3"/><circle cx="-24" cy="5" r="3"/></g>`,
    V: (c, rnd, x) => { const f = x.f || c; return `<path d="M-40-26Q0-44 40-26L4 38Q0 43-4 38Z" fill="${dunkel(f, .32)}"/><path d="M-36-24Q0-39 36-24L3 33Q0 37-3 33Z" fill="${f}"/>${strich('M-38-26Q0-42 38-26', misch('#c98a45', f, .1), 6)}${strich('M-26-20Q0-29 18-23', hell(f, .4), 2.200)}`; },
    G: (c, rnd, x) => `<ellipse rx="35" ry="21" fill="${dunkel(c, .26)}"/><ellipse cx="-1" cy="-1.600" rx="33" ry="18.600" fill="${c}"/><ellipse cx="-.500" cy="-1" rx="26" ry="12.600" fill="${dunkel(x.f || '#b9733f', .12)}"/>${Array.from({ length: 9 }, (_, i) => `<circle cx="${r1((rnd() - .5) * 42)}" cy="${r1((rnd() - .5) * 15)}" r="${r1(2.4 + rnd() * 1.6)}" fill="${(x.bunt || ['#d99b62'])[i % (x.bunt || [1]).length]}"/>`).join('')}${strich('M-28-8A32 17 0 0 1-6-17', hell(c, .45), 2.200)}`,
    U: (c, rnd, x) => `<circle r="16" fill="#1f3329"/><circle cx="-.4" cy="-.5" r="13.600" fill="#fbf8ef"/><circle cx="-2" cy="1.500" r="5" fill="${(x.bunt || ['#f08a5d'])[x.i % (x.bunt || [1]).length]}"/><circle cx="4" cy="-3" r="3.400" fill="${(x.bunt || ['#8fbf5a'])[(x.i + 1) % (x.bunt || [1]).length]}"/>`,
    M: c => `<rect x="-17" y="-13" width="34" height="26" rx="5" fill="${dunkel(c, .24)}"/><rect x="-17" y="-13.500" width="32.500" height="24" rx="5" fill="${c}"/><rect x="-11" y="-8" width="21" height="13" rx="4" fill="${misch(c, '#7f9a4a', .34)}"/>`,
    F: () => `<rect x="-30" y="-9" width="60" height="18" rx="8" fill="#a8621d"/><rect x="-30" y="-9.500" width="58" height="14.500" rx="7" fill="#dd9a3f"/>${strich('M-15-8L-7 4M2-8L10 4M19-7L24 1', '#b8732a', 1.800)}${strich('M-24-5H-8', '#f6cd86', 2)}`,
    W: (c, rnd, x) => `<rect x="-34" y="-15" width="58" height="30" rx="13" fill="${dunkel(c, .26)}"/><rect x="-34" y="-15.500" width="56" height="27" rx="12.500" fill="${hell(c, .15)}"/><ellipse cx="19" rx="12" ry="15" fill="${hell(c, .45)}"/>${Array.from({ length: 7 }, (_, i) => `<circle cx="${r1(19 + (rnd() - .5) * 13)}" cy="${r1((rnd() - .5) * 19)}" r="3.300" fill="${(x.bunt || ['#8fbf5a'])[i % (x.bunt || [1]).length]}"/>`).join('')}`,
    q: c => { const d = 'M-24 6C-38-16-12-34 0-14C12-34 38-16 24 6C16 20 4 20-14-2M24 6C4 20-4 20 14-2'; return strich('M-14 4C-34-10-22-34 0-16C22-34 34-10 14 4L-16 24M-14 4L16 24', dunkel(c, .4), 13) + strich('M-14 4C-34-10-22-34 0-16C22-34 34-10 14 4L-16 24M-14 4L16 24', misch(c, '#9a4f1c', .5), 9.500) + `<g fill="#fff8ea"><circle cx="-20" cy="-14" r="1.500"/><circle cx="19" cy="-15" r="1.500"/><circle cx="8" cy="17" r="1.500"/><circle cx="-9" cy="18" r="1.500"/></g>`; },
    C: c => `<path d="M-34 12C-32-14-14-26 0-26C14-26 32-14 34 12C28 14 24 10 21 4C14-6 6-9 0-9C-6-9-14-6-21 4C-24 10-28 14-34 12Z" fill="${dunkel(misch(c, '#c67b2e', .4), .26)}"/><path d="M-32 9C-30-14-13-24 0-24C13-24 30-14 32 8C28 10 25 7 21 1C14-8 6-11.500 0-11.500C-6-11.500-14-8-21 1C-25 7-28 11-32 9Z" fill="${misch(c, '#d8923d', .5)}"/>${strich('M-24-9L-15-2M-11-20L-7-10M11-20L7-10M24-9L15-2', '#a8621d', 2)}`,
    A: c => `<circle r="34" fill="${dunkel(c, .24)}"/><circle cx="-1.600" cy="-2.200" r="31" fill="${c}"/><path d="M-20-9A23 23 0 0 1-5-23" fill="none" stroke="${hell(c, .55)}" stroke-width="5" stroke-linecap="round"/>${strich('M2-6C3-15 6-20 11-24', '#5a3a22', 3.200)}<path d="M10-19C17-27 26-27 30-22C25-15 17-13 10-19Z" fill="#6f9e3a"/>`,
    B: c => `${[-16, 0, 16].slice(0, 1).map(() => '').join('')}<path d="M-40-14C-30 22 22 32 44 6C46 3 45-1 41-1C24 14-14 6-27-22C-30-28-42-22-40-14Z" fill="${dunkel(c, .2)}"/><path d="M-37-15C-26 16 20 25 41 3C22 15-16 8-29-21C-32-25-39-21-37-15Z" fill="${c}"/>${strich('M-29-16C-17 8 8 18 28 11', hell(c, .5), 2.200)}<path d="M-41-15L-35-24L-29-22L-32-15Z" fill="#6b5a2a"/>`,
    E: c => `<circle r="22" fill="${dunkel(c, .14)}"/><circle cx="-1.400" cy="-1.800" r="19.600" fill="${c}"/>${strich('M-12-6A13.500 13.500 0 0 1-3-14', hell(c, .6), 2.800)}<circle cx="6" cy="5" r="1.200" fill="${dunkel(c, .3)}"/><circle cx="-4" cy="8" r="1" fill="${dunkel(c, .3)}"/><circle cx="9" cy="-6" r="1" fill="${dunkel(c, .3)}"/>`,
    T: c => `<path d="M-22-15H22V15H-22Z" fill="${dunkel(c, .3)}"/><path d="M-22-17H21V12H-22Z" fill="${c}"/><path d="M-22-2.500H21M-7.700-17V12M6.700-17V12" stroke="${dunkel(c, .34)}" stroke-width="1.800"/>${strich('M-19-14.500H-11M-4.500-14.500H3M10-14.500H17', hell(c, .3), 1.600)}`
  };
  // Zutaten, die eine eigene Form haben, wenn die Tabelle nur eine Grundform nennt
  const EIGEN = { broetchen: 'y', vollkornbroetchen: 'y', brezel: 'q', croissant: 'C', fladenbrot: 'z', weizentortilla: 'g', maistortilla: 'g', wiener: 'I', bratwurst: 'I', sardine: 'j', vanilleeis: 'E', schokodunkel: 'T', schokomilch: 'T' };
  const GROSS = 'fKLVOPGFWMtyYzgICAqBETjU', HAUFEN = 'rnbhl';
  const GRAMM_JE = { k: 34, K: 70, s: 20, b: 7, w: 13, n: 11, r: 2, l: 5, f: 175, e: 55, x: 26, m: 18, h: 5, i: 17, c: 16, R: 14, G: 125, U: 14, M: 14, I: 75, j: 28, t: 50, y: 60, Y: 60, z: 60, g: 45, E: 50, T: 20 };
  const HOECHST = { k: 8, K: 3, s: 11, b: 15, w: 13, n: 22, r: 34, l: 22, f: 1, e: 2, x: 9, m: 10, h: 18, i: 12, c: 9, R: 8, G: 2, U: 6, M: 4, I: 2, j: 3, t: 2, y: 2, Y: 1, z: 2, g: 2, E: 2, T: 2 };
  const anzahl = t => t.f === 'K' ? (['dattel', 'kichererbsetrocken'].includes(t.k) ? 3 : /knoedel|kloss/.test(t.k) ? 2 : Math.min(3, Math.ceil(t.g / 45))) : Math.max(1, Math.min(HOECHST[t.f] || 1, Math.round(t.g / (GRAMM_JE[t.f] || 1e4))));

  const setz = (f, x, y, w, s, c, rnd, extra) => `<g transform="translate(${r1(x)} ${r1(y)}) rotate(${Math.round(w)})${s === 1 ? '' : ` scale(${r1(s * 10) / 10})`}">${(FORM[f] || FORM.k)(c, rnd, extra || {})}</g>`;
  // verteilt Punkte gleichmaessig: aus mehreren Vorschlaegen gewinnt der mit dem groessten Abstand
  function verteile(n, ort, rnd, belegt = []) {
    const aus = [];
    for (let i = 0; i < n; i++) {
      let best = null, bd = -1;
      for (let k = 0; k < 9; k++) { const p = ort(); let d = 1e9; for (const q of belegt) d = Math.min(d, (q[0] - p[0]) ** 2 + (q[1] - p[1]) ** 2); if (d > bd) { bd = d; best = p; } }
      belegt.push(best); aus.push(best);
    }
    return aus;
  }
  const imKreis = (r, rnd, x = 0, y = 0) => () => { const a = rnd() * TAU, q = Math.sqrt(rnd()) * r; return [x + Math.cos(a) * q, y + Math.sin(a) * q]; };

  // Unterlage: ein runder Haufen aus Nudeln, Reis, Blaettern oder Brei
  function haufen(f, c, x, y, r, rnd) {
    let s = '';
    if (f === 'n') {
      s += `<circle cx="${r1(x)}" cy="${r1(y)}" r="${r1(r * .94)}" fill="${dunkel(c, .24)}"/>`;
      const m = Math.round(r * .62);
      for (let i = 0; i < m; i++) { const a = rnd() * TAU, q = Math.sqrt(rnd()) * r * .62, k = r * (.24 + rnd() * .3), a0 = rnd() * TAU; s += `<path transform="translate(${r1(x + Math.cos(a) * q)} ${r1(y + Math.sin(a) * q)})" d="${bogen(k, a0, a0 + 1.6 + rnd() * 2)}" fill="none" stroke="${i % 3 ? c : dunkel(c, .12)}" stroke-width="${r1(3 + r / 40)}" stroke-linecap="round"/>`; }
    } else if (f === 'b') {
      for (const p of verteile(Math.round(5 + r / 4.5), imKreis(r * .72, rnd, x, y), rnd)) s += setz('b', p[0], p[1], rnd() * 360, 1 + rnd() * .35, rnd() < .5 ? c : dunkel(c, .12), rnd);
    } else {
      s += `<path transform="translate(${r1(x)} ${r1(y)})" d="${klecks(r, rnd, 12, .05)}" fill="${dunkel(c, .12)}"/><path transform="translate(${r1(x - 1)} ${r1(y - 1.6)})" d="${klecks(r * .93, rnd, 12, .04)}" fill="${c}"/>`;
      if (f === 'r') for (const p of verteile(Math.round(r * .8), imKreis(r * .82, rnd, x, y), rnd)) s += setz('r', p[0], p[1], rnd() * 180, 1, c, rnd);
      else if (f === 'h') for (const p of verteile(Math.round(r * .5), imKreis(r * .78, rnd, x, y), rnd)) s += setz('h', p[0], p[1], rnd() * 360, 1, dunkel(c, .1), rnd);
      else s += strich(`M${r1(x - r * .5)} ${r1(y - r * .15)}q${r1(r * .16)} ${r1(-r * .36)} ${r1(r * .5)} ${r1(-r * .4)}`, hell(c, .5), 2.4) + strich(`M${r1(x - r * .1)} ${r1(y + r * .34)}q${r1(r * .3)} ${r1(r * .1)} ${r1(r * .48)} ${r1(-r * .22)}`, dunkel(c, .1), 2);
    }
    return s;
  }

  // sichtbare Bestandteile: [Form, Farbe, Gramm, Schluessel]
  const teile = g => g.z.map(([k, m, f]) => { const z = zutat(k); let form = f && (FORM[f] || f === '-' || f === 'o') ? f : EIGEN[k] || z.form; if (form === 'L' && !['nudel', 'vollkornnudel'].includes(k)) form = 'V'; return { f: form, c: 'RO'.includes(form) ? { ei: '#f6c544', tofu: '#efd98c' }[k] || z.farbe : z.farbe, g: +m || 0, k, kraut: m <= 12 && z.form === 'b' }; }).filter(t => t.f !== '-' && t.g > 0);
  const stufeVon = f => ({ p: 0, r: 1, n: 1, b: 2, i: 3 }[f] ?? (GROSS.includes(f) ? 4 : f === 'l' || f === 'h' ? 6 : 5));

  function streuen(ts, ort, rnd, mass, belegt = []) {
    const st = [];
    for (const t of ts) { const n = Math.max(1, Math.round(anzahl(t) * mass)); for (const p of verteile(n, ort, rnd, belegt)) st.push([t.kraut ? 9 : stufeVon(t.f), t, p]); }
    return st.sort((a, b) => a[0] - b[0]).map(([, t, p]) => setz(t.f, p[0], p[1], rnd() * 360, t.kraut ? .62 : .92 + rnd() * .16, t.c, rnd)).join('');
  }

  /* ---------- Geschirr ---------- */
  const SCHUESSELN = ['#4b2553', '#d9472f', '#6f8f2c', '#2f6f73', '#e9a93a'];
  const tellerForm = () => `<ellipse cx="102" cy="106" rx="93" ry="92" fill="#26122b" opacity=".16"/><circle cx="100" cy="100" r="93" fill="#fff"/><circle cx="100" cy="100" r="92" fill="none" stroke="#e4dde6" stroke-width="2"/><circle cx="100" cy="100" r="72" fill="#f6f3f7"/><path d="M37 65A72 72 0 0 1 135 37" fill="none" stroke="#dcd3df" stroke-width="2.400" stroke-linecap="round"/>`;
  const schuesselForm = c => `<ellipse cx="102" cy="107" rx="91" ry="90" fill="#26122b" opacity=".16"/><circle cx="100" cy="100" r="91" fill="${dunkel(c, .22)}"/><circle cx="99.200" cy="98.600" r="89" fill="${c}"/><circle cx="100" cy="100" r="78" fill="${dunkel(c, .34)}"/><path d="M20 72A85 85 0 0 1 78 17" fill="none" stroke="${hell(c, .5)}" stroke-width="3" stroke-linecap="round"/>`;

  function malTeller(g, rnd) {
    const alle = teile(g), kraut = alle.filter(t => t.kraut), ts = alle.filter(t => !t.kraut).sort((a, b) => b.g - a.g);
    let s = tellerForm();
    if (!ts.length) return s;
    const solo = ts[0], obst = { apfel: 'A', banane: 'B', orange: 'E' }[solo.k];
    if (ts.length === 1 && obst && solo.f !== 'k') return s + setz(obst, 100, 100, 0, 1.35, solo.c, rnd);
    if (ts.length === 1 && solo.f === 'k' && solo.k === 'apfel') return s + setz('A', 100, 100, 0, 1.4, solo.c, rnd);
    const bunt = ts.filter(t => !'GUWOF'.includes(t.f)).map(t => t.c);
    // Platzbedarf je Bestandteil; grosse Stuecke bekommen mehr
    const platz = ts.map(t => Math.max(.12, Math.sqrt(t.g)) * (GROSS.includes(t.f) ? 1.35 : 1)), summe = platz.reduce((a, b) => a + b, 0);
    let w = rnd() * TAU, unten = '', oben = '';
    const viele = ts.reduce((a, t) => a + anzahl(t), 0), mass = Math.min(1, 46 / viele);
    ts.slice(0, 6).forEach((t, nr) => {
      const teil = platz[nr] / summe, a0 = w, a1 = w + teil * TAU, m = (a0 + a1) / 2; w = a1;
      const allein = teil > .8, d = allein ? 0 : teil > .5 ? 24 : 36 + (1 - teil) * 6, x = 100 + Math.cos(m) * d, y = 100 + Math.sin(m) * d, breite = allein ? 58 : Math.min(48, 16 + teil * 62);
      if (GROSS.includes(t.f)) {
        const n = 'LVOPFW'.includes(t.f) ? ({ F: 3, W: 2, O: t.k === 'maistortilla' ? 3 : t.k === 'weizentortilla' ? 2 : 1 }[t.f] || 1) : anzahl(t);
        const gr = allein ? 1.3 : n > 2 ? .82 : teil > .42 ? 1.12 : .96;
        const punkte = n === 1 ? [[x, y]] : t.f === 'U' || n > 3 ? Array.from({ length: n }, (_, i) => [x + (i % 3 - 1) * 32 * gr, y + (Math.floor(i / 3) - .5) * 33 * gr]) : Array.from({ length: n }, (_, i) => { const q = (i - (n - 1) / 2) * (t.f === 'K' ? 31 : t.f === 'I' || t.f === 'F' || t.f === 'j' ? 19 : 34) * gr, ri = 'IFj'.includes(t.f) ? m + Math.PI / 2 : m + Math.PI / 2; return [x + Math.cos(ri) * q, y + Math.sin(ri) * q]; });
        punkte.forEach((p, i) => { oben += setz(t.f, p[0], p[1], 'KtyYEUT'.includes(t.f) ? (rnd() - .5) * 24 : 'LVPOC'.includes(t.f) ? (rnd() - .5) * 40 : m * 180 / Math.PI + (Math.abs(Math.cos(m)) > .7 ? 90 : 0) + (rnd() - .5) * 16, gr, t.c, rnd, { bunt, i, f: t.f === 'V' ? { schokodunkel: '#6b3a22', quark: '#fbeeb8' }[t.k] || '#f0c564' : bunt[0] }); });
      } else if (t.f === 'p') unten += setz('p', x, y, 0, allein ? 2.2 : Math.max(.7, Math.min(1.7, .5 + teil * 2.6)), t.c, rnd);
      else if ((HAUFEN.includes(t.f) && t.g >= 40) || t.f === 'r') unten += haufen(t.f === 'l' ? 'l' : t.f, t.c, x, y, breite * (t.f === 'b' ? 1 : .86), rnd) + (t.f === 'l' ? verteile(Math.min(20, anzahl({ f: 'l', g: t.g })), imKreis(breite * .66, rnd, x, y), rnd).map(p => setz('l', p[0], p[1], rnd() * 360, 1, t.c, rnd)).join('') : '');
      else {
        const n = Math.max(1, Math.round(anzahl(t) * mass)), wo = () => { const a = a0 + (a1 - a0) * (.14 + rnd() * .72), q = 14 + Math.sqrt(rnd()) * 47; return [100 + Math.cos(a) * q, 100 + Math.sin(a) * q]; };
        if (t.f === 'i') for (let i = 0; i < n; i++) { const q = (i - (n - 1) / 2) * 8.6, ri = m + Math.PI / 2; oben += setz('i', x + Math.cos(ri) * q + (rnd() - .5) * 4, y + Math.sin(ri) * q + (rnd() - .5) * 4, m * 180 / Math.PI + (rnd() - .5) * 12, 1, t.c, rnd); }
        else oben += verteile(n, allein ? imKreis(52, rnd, 100, 100) : imKreis(breite * .72, rnd, x, y), rnd).map(p => setz(t.f, p[0], p[1], rnd() * 360, t.f === 'x' ? 1.15 : 1, t.c, rnd)).join('');
      }
    });
    return s + unten + oben + (kraut.length ? streuen(kraut, imKreis(46, rnd, 100, 100), rnd, 1) : '');
  }

  function malUnterlage(g, rnd) {
    const [erst, ...rest] = teile(g), viele = rest.reduce((a, t) => a + anzahl(t), 0), mass = Math.min(1, 40 / (viele || 1));
    let s = tellerForm();
    if (!erst) return s;
    if (erst.f === 'o') s += `<circle cx="100" cy="100" r="84" fill="${dunkel(misch(erst.c, '#c9812f', .45), .25)}"/><circle cx="99" cy="98.500" r="81.500" fill="${misch(erst.c, '#dfa04c', .5)}"/><circle cx="100" cy="100" r="68" fill="${rest.some(t => t.k === 'tomatendose') ? '#d23d25' : '#fbf3e0'}"/>`;
    else s += haufen(erst.f, erst.c, 100, 100, 66, rnd);
    const o = erst.f === 'o', sosse = rest.filter(t => t.f === 'p' && !(o && t.k === 'tomatendose')), oben = rest.filter(t => t.f !== 'p');
    if (!o) sosse.forEach((t, i) => { s += setz('p', 100 + (i ? (rnd() - .5) * 40 : 0), 100 + (i ? (rnd() - .5) * 40 : 0), 0, Math.min(1.75, .8 + t.g / 170), t.c, rnd); });
    return s + streuen(oben.concat(o ? sosse.map(t => ({ ...t, f: 'h' })) : []), imKreis(o ? 60 : 48, rnd, 100, 100), rnd, mass);
  }

  function malSchuessel(g, rnd, suppe) {
    const ts = teile(g), inhalt = suppe || ts[0]?.c || '#ffffff', wahl = SCHUESSELN.filter(x => Math.hypot(...rgb(x).map((v, i) => v - rgb(inhalt)[i])) > 105), c = wahl[Math.floor(rnd() * wahl.length)] || SCHUESSELN[0];
    let s = schuesselForm(c), rest = ts;
    if (suppe) s += `<circle cx="100" cy="101" r="73" fill="${dunkel(suppe, .16)}"/><circle cx="99" cy="99" r="71.500" fill="${suppe}"/>${strich('M46 76A60 60 0 0 1 78 45', hell(suppe, .5), 3)}${strich('M118 152A56 56 0 0 0 148 128', hell(suppe, .3), 2.400)}`;
    else if (ts[0]) {
      const blatt = ts.filter(t => t.f === 'b' && !t.kraut).sort((a, b) => b.g - a.g)[0], brei = ts.filter(t => ('rph'.includes(t.f) || t.f === 'n' && ['vk', 'gk'].includes(zutat(t.k).gr)) && t.g >= (t.f === 'h' ? 60 : 25)).sort((a, b) => b.g - a.g)[0], grund = brei && (ts[0] === brei || !blatt && brei.g >= 40) ? brei : blatt || (ts.reduce((q, t) => q + t.g, 0) >= 150 && ts.length > 1 ? ts[0] : null);
      const pur = grund && 'rphnb'.includes(grund.f);
      if (grund) s += haufen(pur ? grund.f : 'p', pur ? grund.c : misch(grund.c, '#f4ead2', .6), 100, 100, 74, rnd);
      if (pur) rest = ts.filter(t => t !== grund);
    }
    const sosse = rest.filter(t => t.f === 'p'), oben = rest.filter(t => t.f !== 'p');
    sosse.slice(0, 2).forEach(t => { const p = imKreis(suppe ? 24 : 34, rnd, 100, 100)(); s += setz('p', p[0], p[1], 0, Math.min(suppe ? .9 : 1.5, .6 + t.g / 160), t.c, rnd); });
    const viele = oben.reduce((a, t) => a + anzahl(t), 0), leicht = !suppe && rest === ts && ts.reduce((q, t) => q + t.g, 0) < 150;
    // leichte Knabbereien fuellen die Schale mit mehr Stuecken, als ihr Gewicht vermuten laesst
    if (leicht) return s + (ts[0].k === 'vanilleeis' ? setz('E', 78, 88, 0, 1.75, ts[0].c, rnd) + setz('E', 124, 118, 30, 1.75, ts[0].c, rnd) : verteile(ts[0].f === 'l' ? 64 : ts[0].f === 'h' ? 60 : 34, imKreis(62, rnd, 100, 100), rnd).map((p, i) => setz(ts[i % ts.length].f, p[0], p[1], rnd() * 360, 'hl'.includes(ts[i % ts.length].f) ? 1.75 : 1.2, ts[i % ts.length].c, rnd)).join(''));
    const mass = Math.min(1, (suppe ? 34 : 46) / (viele || 1));
    return s + streuen(oben, imKreis(suppe ? 56 : 58, rnd, 100, 100), rnd, mass);
  }

  function malBrett(g, rnd) {
    const [brot, ...rest] = teile(g);
    let s = `<rect x="14" y="26" width="176" height="156" rx="26" fill="#26122b" opacity=".16"/><rect x="11" y="20" width="176" height="156" rx="26" fill="#a86a35"/><rect x="11" y="18" width="176" height="152" rx="25" fill="#cf9355"/>${strich('M30 48C70 40 128 56 170 46M28 92C78 84 118 100 172 90M30 140C72 132 130 148 168 138', '#b97d42', 2.200)}`;
    if (!brot) return s;
    if (brot.f === 'q' || brot.f === 'C') return s + setz(brot.f, 100, 96, 0, 1.9, brot.c, rnd);
    const burger = rest.some(t => t.f === 'K'), gr = 1.24, orte = burger ? [[62, 98], [140, 96]] : [[60, 78], [138, 114]];
    s += setz(brot.f, orte[0][0], orte[0][1], -8, gr, brot.c, rnd) + (burger ? setz('Y', orte[1][0], orte[1][1], 8, gr, brot.c, rnd) : setz(brot.f, orte[1][0], orte[1][1], 7, gr, brot.c, rnd));
    const seiten = burger ? [orte[0]] : orte, sosse = rest.filter(t => t.f === 'p'), oben = rest.filter(t => t.f !== 'p'), viele = oben.reduce((a, t) => a + anzahl(t), 0), mass = Math.min(1, 22 / (viele || 1));
    seiten.forEach((o, i) => {
      sosse.slice(0, 2).forEach((t, j) => { s += setz('p', o[0] + j * 6, o[1] + 2 + j * 4, 0, j ? .7 : 1.02, t.c, rnd); });
      const hier = oben.filter(t => anzahl(t) > 1 || t.f === 'f' || t.f === 'K' || oben.indexOf(t) % 2 === i || seiten.length === 1);
      s += hier.sort((a, b) => 'fK'.includes(b.f) - 'fK'.includes(a.f)).map(t => t.f === 'f' ? setz('f', o[0], o[1], -20 + rnd() * 40, .74, t.c, rnd) : t.f === 'K' ? setz('K', o[0], o[1], 0, 1.35, t.c, rnd) : t.f === 'I' ? setz('I', o[0], o[1], -12, 1, t.c, rnd) : verteile(Math.max(1, Math.round(anzahl(t) * mass / seiten.length)), imKreis(20, rnd, o[0], o[1]), rnd).map(p => setz(t.f, p[0], p[1], rnd() * 360, t.kraut ? .6 : .86, t.c, rnd)).join('')).join('');
    });
    return s;
  }

  function malGlas(g, farbe, rnd) {
    const heiss = !/^Gr/.test(g.geschirr), c = farbe || '#c9cf7a';
    if (heiss) return `<ellipse cx="103" cy="108" rx="86" ry="84" fill="#26122b" opacity=".16"/><circle cx="100" cy="100" r="86" fill="#fff"/><circle cx="100" cy="100" r="85" fill="none" stroke="#e4dde6" stroke-width="2"/><rect x="136" y="88" width="50" height="22" rx="11" fill="#d9472f" transform="rotate(-28 100 100)"/><circle cx="100" cy="100" r="54" fill="#b63822"/><circle cx="99" cy="98.500" r="52" fill="#d9472f"/><circle cx="100" cy="100" r="45" fill="${dunkel(c, .2)}"/><circle cx="99.200" cy="99" r="43.500" fill="${c}"/>${strich('M68 86A35 35 0 0 1 90 66', hell(c, .45), 3.400)}${g.id === 'cappuccino' ? '<path d="M100 122C82 108 84 90 100 98C116 90 118 108 100 122Z" fill="#fff4e2"/>' : ''}`;
    const bier = g.id === 'bier', wein = g.id === 'rotwein';
    if (wein) return `<ellipse cx="102" cy="182" rx="38" ry="7" fill="#26122b" opacity=".16"/><path d="M66 22H134C142 76 128 108 100 108C72 108 58 76 66 22Z" fill="#fff" opacity=".9"/><path d="M63 58H137C136 90 124 104 100 104C76 104 64 90 63 58Z" fill="${c}"/><path d="M97 108H103V172H97Z" fill="#fff"/><ellipse cx="100" cy="176" rx="32" ry="6" fill="#fff"/>${strich('M74 66C75 82 80 90 87 95', hell(c, .45), 3)}`;
    return `<ellipse cx="102" cy="180" rx="50" ry="8" fill="#26122b" opacity=".16"/><path d="M52 22H148L139 172Q138 180 130 180H70Q62 180 61 172Z" fill="#fff" opacity=".92"/><path d="M57 ${bier ? 48 : 40}H143L134.500 166Q134 172 128 172H72Q66 172 65.500 166Z" fill="${c}"/><path d="M57 ${bier ? 48 : 40}H72L78 172H72Q66 172 65.500 166Z" fill="${hell(c, .32)}"/>${bier ? '<path d="M52 50C48 30 66 24 74 30C82 18 104 20 108 28C120 18 140 26 138 34C152 36 150 50 146 52Z" fill="#fffaf0"/>' : ''}${/^Gr/.test(g.geschirr) && g.z.length > 2 ? strich('M116 12L98 150', '#d9472f', 6) : ''}`;
  }

  const huelle = (innen, klasse) => `<svg viewBox="0 0 200 200" aria-hidden="true" focusable="false"${klasse ? ` class="${klasse}"` : ''}>${innen}</svg>`;
  const cache = new WeakMap();                          // je Gericht-Objekt; geaenderte Gerichte sind neue Objekte
  function bild(g) {
    let s = cache.get(g);
    if (s) return s;
    const rnd = wuerfel(g.id || g.name || 'x'), [art, farbe] = (g.geschirr || 'T').split(':'), hex = /^[0-9a-f]{6}$/i.test(farbe || '') ? '#' + farbe : null;
    s = huelle({ T: malTeller, P: malUnterlage, S: malSchuessel, U: (x, r) => malSchuessel(x, r, hex || '#e6c766'), B: malBrett, G: (x, r) => malGlas(x, hex, r) }[art[0]]?.(g, rnd) || malTeller(g, rnd));
    cache.set(g, s);
    return s;
  }

  // Der grosse Tagesteller: fuellt sich mit dem, was gegessen wurde. anteil = Kalorien geteilt durch Tagesziel
  function tagesteller(gerichte, anteil) {
    const summe = new Map(); for (const [g, p] of gerichte) for (const t of teile(g)) { if (t.f === 'o') t.f = 'h'; if (t.f === 'p') t.f = 'R'; if (GROSS.includes(t.f) && !'fKI'.includes(t.f)) t.f = t.f === 'G' ? zutat(t.k).form : 't' === t.f || 'yYzg'.includes(t.f) ? 'w' : 'k'; const s = summe.get(t.k + t.f); if (s) s.g += t.g * p; else summe.set(t.k + t.f, { ...t, g: t.g * p }); }
    const ts = [...summe.values()].sort((a, b) => b.g - a.g).slice(0, 14), rnd = wuerfel(ts.map(t => t.k).join('') || 'leer');
    const a = Math.max(0, Math.min(1, anteil)), r = Math.max(26, Math.sqrt(a) * 68), rand = 86;
    let s = `<circle cx="100" cy="100" r="96" fill="var(--ring-grund)"/><circle cx="100" cy="100" r="79" fill="#fff"/><circle cx="100" cy="100" r="64" fill="#f6f3f7"/><path d="M44 69A64 64 0 0 1 131 44" fill="none" stroke="#dcd3df" stroke-width="2" stroke-linecap="round"/>`;
    if (ts.length) {
      const mass = Math.min(1, (18 + 34 * a) / ts.reduce((q, t) => q + anzahl(t), 0));
      const belegt = [], gross = ts.filter(t => 'fKI'.includes(t.f));
      s += streuen(gross, imKreis(r * .46, rnd, 100, 100), rnd, 1, belegt) + streuen(ts.filter(t => !gross.includes(t)).map(t => t.f === 'r' ? { ...t, g: Math.min(t.g, 40) } : t), imKreis(r * .84, rnd, 100, 100), rnd, mass, belegt);
    } else {                                                // leerer Teller: Besteck liegt bereit
      const c = '#cdc2d3'; s += strich('M73 60V79M82 60V79M91 60V79', c, 3.6) + strich('M73 79Q73 92 82 93Q91 92 91 79', c, 3.6) + strich('M82 94V141', c, 6) + `<path d="M113 58C125 63 127 86 124 101H113Z" fill="${c}"/>` + strich('M116.500 100V141', c, 6);
    }
    const voll = Math.min(anteil, 1), l = TAU * rand;
    if (anteil > 0) s += `<circle cx="100" cy="100" r="${rand + 2}" fill="none" stroke="var(--ring)" stroke-width="16" stroke-dasharray="${r1(l * 1.0233 * voll)} ${r1(l * 1.2)}" stroke-linecap="${voll < .985 ? 'round' : 'butt'}" transform="rotate(-90 100 100)"/>`;
    if (anteil > 1) { const u = Math.min(anteil - 1, 1); s += `<circle cx="100" cy="100" r="${rand + 2}" fill="none" stroke="var(--ring-ueber)" stroke-width="16" stroke-dasharray="${r1(l * 1.0233 * u)} ${r1(l * 1.2)}" stroke-linecap="round" transform="rotate(-90 100 100)"/>`; }
    return huelle(s, 'tagesteller');
  }
  return { bild, tagesteller };
})();
