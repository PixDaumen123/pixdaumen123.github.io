// Rechenlogik ohne Oberflaeche: Naehrwerte, Einschaetzung, Zielwerte, Warnungen, Vorschlaege, Vertraeglichkeit.
// Alle Funktionen sind rein: gleiche Eingabe, gleiche Ausgabe, kein Zugriff auf Seite oder Speicher.

/* ---------- Grunddaten ---------- */
const NI = Object.fromEntries(NAEHR.map((n, i) => [n, i]));
const ZUTATEN = {};
for (const [k, a] of Object.entries(ZUTATEN_ROH)) ZUTATEN[k] = { k, get name() { return zutatName(k, a[0]); }, gr: a[1], tier: a[2], al: a[3], mk: a[4], lak: a[5], pur: a[6], farbe: '#' + a[7], form: a[8], std: a[9], n: a[10] };

// uebersetzt() liest jede Beschriftung beim Zugriff neu, damit ein Sprachwechsel sofort wirkt
const ALLERGENE = uebersetzt({ G: 'Gluten', M: 'Milch', E: 'Ei', N: 'Nüsse', P: 'Erdnuss', S: 'Soja', F: 'Fisch', K: 'Krebstiere', W: 'Weichtiere', L: 'Sellerie', D: 'Senf', A: 'Sesam', X: 'Sulfit' });
const UNVERTRAEGLICH = uebersetzt({ laktose: 'Laktose', histamin: 'Histamin', fruktose: 'Fruktose' });
const LEIDEN = uebersetzt({
  hochdruck: 'Bluthochdruck', diabetes: 'Diabetes Typ 2', cholesterin: 'Hohes Cholesterin (LDL)', gicht: 'Gicht, hohe Harnsäure',
  reflux: 'Sodbrennen, Reflux', reizdarm: 'Reizdarm', eisen: 'Eisenmangel', niere: 'Nierenerkrankung', marcumar: 'Blutverdünner (Marcumar, Falithrom)'
});
const MAHLZEITEN = uebersetzt({ F: 'Frühstück', M: 'Mittagessen', A: 'Abendessen', S: 'Snacks' });

// Name, Einheit, Nachkommastellen, wofuer der Naehrstoff wichtig ist
const STOFF = uebersetzt({
  eiw: ['Eiweiß', 'g', 0, 'Muskeln, Sättigung'], bal: ['Ballaststoffe', 'g', 0, 'Verdauung, Blutzucker'],
  k: ['Kalium', 'mg', 0, 'Blutdruck, Nerven'], ca: ['Calcium', 'mg', 0, 'Knochen, Zähne'], mg: ['Magnesium', 'mg', 0, 'Muskeln, Nerven'],
  fe: ['Eisen', 'mg', 1, 'Blutbildung, Energie'], zn: ['Zink', 'mg', 1, 'Immunsystem, Haut'], va: ['Vitamin A', 'µg', 0, 'Augen, Haut'],
  b1: ['Vitamin B1', 'mg', 1, 'Nerven, Energie'], b2: ['Vitamin B2', 'mg', 1, 'Energie, Haut'], b6: ['Vitamin B6', 'mg', 1, 'Nerven, Immunsystem'],
  fol: ['Folat', 'µg', 0, 'Blutbildung, Zellteilung'], b12: ['Vitamin B12', 'µg', 1, 'Nerven, Blutbildung'], vc: ['Vitamin C', 'mg', 0, 'Immunsystem, Eisenaufnahme'],
  vd: ['Vitamin D', 'µg', 1, 'Knochen, Muskeln'], ve: ['Vitamin E', 'mg', 1, 'Zellschutz'], vk: ['Vitamin K', 'µg', 0, 'Blutgerinnung, Knochen'],
  ala: ['Omega-3, pflanzlich', 'g', 1, 'Herz, Cholesterin'], epa: ['Omega-3 aus Fisch', 'g', 2, 'Herz, Gehirn']
}, [0, 3]);
const STOFFE = Object.keys(STOFF);

/* ---------- kleine Helfer ---------- */
const zahl = (x, d = 0) => (Math.round(x * 10 ** d) / 10 ** d).toLocaleString(LOKAL(), { minimumFractionDigits: 0, maximumFractionDigits: d });
const zwei = n => String(n).padStart(2, '0');
const tagKey = d => `${d.getFullYear()}-${zwei(d.getMonth() + 1)}-${zwei(d.getDate())}`;
const tagDatum = key => { const [j, m, t] = key.split('-').map(Number); return new Date(j, m - 1, t, 12); };
const tagPlus = (key, n) => { const d = tagDatum(key); d.setDate(d.getDate() + n); return tagKey(d); };
const tageZwischen = (a, b) => Math.round((tagDatum(b) - tagDatum(a)) / 864e5);
const zeitpunkt = (key, t) => { const d = tagDatum(key), [h, m] = (t || '12:00').split(':').map(Number); d.setHours(h, m, 0, 0); return d.getTime(); };
const liste = a => a.length < 2 ? a.join('') : a.slice(0, -1).join(', ') + T(' und ') + a[a.length - 1];
const zutat = k => typeof k === 'object' ? k : ZUTATEN[k] || { k, name: k, gr: 'wuerz', tier: 0, al: '', mk: '', lak: 0, pur: 0, farbe: '#999999', form: '-', std: 10, n: NAEHR.map(() => 0) };

/* ---------- Katalog einlesen ---------- */
function leseKatalog(text) {
  const aus = []; let kat = '';
  for (const zeile of text.split('\n')) {
    const l = zeile.trim();
    if (!l) continue;
    if (l[0] === '#') { kat = l.slice(1).trim(); continue; }
    const [id, nameDe, mz, kueche, min, geschirr, zt] = l.split('|');
    aus.push({ id, nameDe, get name() { return SPRACHE === 'tr' && REZEPTE_TR[id]?.[0] || nameDe; }, mz, kueche, min: +min, geschirr, kat, z: zt.split(',').map(s => { const [kf, g] = s.trim().split(/\s+/), [k, form] = kf.split('^'); return form ? [k, +g, form] : [k, +g]; }) });
  }
  return aus;
}
const leseRezepte = text => Object.fromEntries(text.split('\n').filter(l => l.includes('|')).map(l => { const [id, ...rest] = l.trim().split('|'); return [id, rest]; }));
const REZEPTE = leseRezepte(REZEPTE_TEXT), REZEPTE_TR = leseRezepte(REZEPTE_TR_TEXT);
const KATALOG = leseKatalog(GERICHTE_TEXT);
// Zubereitung in der gewaehlten Sprache; eigene Gerichte bringen ihren Text selbst mit
const schritte = g => g.eigen ? (g.rezept || '').split('\n').map(x => x.trim()).filter(Boolean) : (SPRACHE === 'tr' && REZEPTE_TR[g.id]?.slice(1)) || REZEPTE[g.id] || [];
const hatRezept = g => g.eigen ? !!g.rezept?.trim() : !!REZEPTE[g.id];

/* ---------- Mengen, wie man sie in der Kueche abmisst ---------- */
const FLUESSIG = new Set('milch milch15 buttermilch sojadrink haferdrink mandeldrink kokosmilch sahne kaffee gruentee orangensaft apfelsaft cola bier rotwein weisswein'.split(' '));
const JE_TL = { rapsoel: 4.5, olivenoel: 4.5, sonnenblumenoel: 4.5, leinoel: 4.5, walnussoel: 4.5, sesamoel: 4.5, kokosoel: 4.5, zucker: 4, honig: 7, ahornsirup: 6.5, salz: 5.5, bruehe: 3.5, senf: 5, tomatenmark: 5.5, sojasauce: 5.5, fischsauce: 5.5, miso: 6, essig: 5, weinessig: 5, balsamico: 5, zitronensaft: 5, limettensaft: 5, maisstaerke: 2.7, mehl: 2.7, currypulver: 2, paprikapulver: 2, kreuzkuemmel: 2, kurkuma: 2.5, zimt: 2.3, pfeffer: 2, oregano: 1, rosmarin: 1, thymian: 1, hefe: 3, kakao: 2.3, sesam: 3, chia: 4, leinsamen: 3.5, petersilie: 1.2, basilikum: 1.2, dill: 1.2, koriander: 1.2, minze: 1.2, schnittlauch: 1.2, kapern: 3, meerrettich: 5, ketchup: 5.5, mayo: 4.5, tahini: 5, mandelmus: 5.5, erdnussmus: 5.5, kokosraspel: 2, ingwer: 2 };
const JE_STUECK = { zwiebel: 80, apfel: 150, banane: 120, orange: 150, birne: 150, kiwi: 75, moehre: 80, tomate: 90, paprika: 160, paprikagruen: 160, gurke: 400, zucchini: 200, aubergine: 250, avocado: 140, suesskartoffel: 250, broetchen: 60, vollkornbroetchen: 60, brezel: 85, croissant: 60, wiener: 45, bratwurst: 130, weizentortilla: 60, fruehlingszwiebel: 15 };
const JE_SCHEIBE = { vollkornbrot: 50, roggenbrot: 50, toast: 25, weissbrot: 25 };
const bruch = x => { const g = Math.floor(x + 1e-6), r = Math.round((x - g) * 4); return r === 4 ? String(g + 1) : (g || !r ? String(g) : '') + ['', '¼', '½', '¾'][r]; };
const aufs = (x, s) => Math.max(s, Math.round(x / s) * s);
// [Hauptangabe, Zusatz]: 80 g Zwiebeln werden zu ['80 g', 'etwa 1 Stück']
function menge(k, g) {
  if (k === 'ei') return [T('{n} Stück', { n: bruch(g < 80 ? aufs(g / 55, .5) : Math.round(g / 55)) }), ''];
  if (k === 'knoblauch') { const n = Math.max(1, Math.round(g / 3)); return [T(n === 1 ? '1 Zehe' : '{n} Zehen', { n }), '']; }
  if (FLUESSIG.has(k)) return [`${zahl(g >= 50 ? Math.round(g / 5) * 5 : Math.round(g))} ml`, ''];
  const tl = g / JE_TL[k];
  if (tl <= 12) {
    if (tl < .2) return [T('1 Prise'), ''];
    if (tl < 2.75) return [T('{n} TL', { n: bruch(aufs(tl, tl < 1 ? .25 : .5)) }), ''];
    return [T('{n} EL', { n: bruch(aufs(tl / 3, .5)) }), ''];
  }
  const stueck = g / JE_STUECK[k], scheibe = g / JE_SCHEIBE[k], q = stueck || scheibe || 0, n = q < 2 ? Math.round(q * 2) / 2 : Math.round(q);
  return [`${zahl(g >= 50 ? Math.round(g / 5) * 5 : g < 3 ? g : Math.round(g), 1)} g`, n < .5 ? '' : scheibe ? T(n <= 1 ? 'etwa {n} Scheibe' : 'etwa {n} Scheiben', { n: bruch(n) }) : T('etwa {n} Stück', { n: bruch(n) })];
}

/* ---------- Naehrwerte eines Gerichts (eine Portion) ---------- */
// Uebliche Verluste beim Garen, als Anteil der uebrig bleibt
const NACH_GAREN = { vc: .65, fol: .7, b1: .8, b6: .85, b2: .9, b12: .9, va: .95 };
const werteCache = new WeakMap();
function werte(g) {
  let w = werteCache.get(g);
  if (w) return w;
  const roh = /^[A-Z]r/.test(g.geschirr || '');
  w = { n: NAEHR.map(() => 0), gramm: 0, lak: 0, pur: 0, zfrei: 0, fsaft: 0, tier: 0, al: '', mk: '', gr: {}, bekannt: g.z.length > 0 || g.kcal > 0 };
  for (const [k, gramm] of g.z) {
    const z = zutat(k), f = gramm / 100;
    z.n.forEach((v, i) => { w.n[i] += v * f; });
    w.gramm += gramm; w.lak += z.lak * f; w.gr[z.gr] = (w.gr[z.gr] || 0) + gramm;
    if (z.tier >= 2) w.pur += z.pur * f;               // Purine aus Pflanzen gelten als wenig bedenklich
    if (z.mk.includes('z')) w.zfrei += z.n[NI.zucker] * f;
    if (z.mk.includes('f')) w.fsaft += z.n[NI.zucker] * f;
    w.tier = Math.max(w.tier, z.tier);
    for (const c of z.al) if (!w.al.includes(c)) w.al += c;
    for (const c of z.mk) if (!w.mk.includes(c)) w.mk += c;
  }
  if (!roh) for (const [s, f] of Object.entries(NACH_GAREN)) w.n[NI[s]] *= f;
  if (!g.z.length && g.kcal) w.n[NI.kcal] = g.kcal;
  w.salz = w.n[NI.na] * 2.5 / 1000;
  for (const s of NAEHR) w[s === 'k' ? 'kalium' : s] = w.n[NI[s]];
  werteCache.set(g, w);
  return w;
}
const stoffWert = (w, s) => w.n[NI[s]];

/* ---------- Eigenschaften fuer Filter und Etiketten ---------- */
const EIGENSCHAFTEN = uebersetzt({
  vegan: ['Vegan', w => w.tier === 0], vegetarisch: ['Vegetarisch', w => w.tier <= 1],
  laktosefrei: ['Laktosefrei', w => w.lak <= .1], glutenfrei: ['Glutenfrei', w => !w.al.includes('G')],
  milchfrei: ['Milchfrei', w => !w.al.includes('M')], eifrei: ['Ohne Ei', w => !w.al.includes('E')],
  nussfrei: ['Ohne Nüsse', w => !/[NP]/.test(w.al)], sojafrei: ['Ohne Soja', w => !w.al.includes('S')],
  ohneSchwein: ['Ohne Schwein', w => !w.mk.includes('w')], mitFisch: ['Mit Fisch', w => (w.gr.fisch || 0) >= 30],
  eiweissreich: ['Eiweißreich', w => w.eiw >= 20 && w.eiw * 4 / w.kcal >= .2], ballaststoffreich: ['Ballaststoffreich', w => w.bal >= 8],
  salzarm: ['Salzarm', w => w.salz <= 1.2], leicht: ['Unter 450 kcal', w => w.kcal > 0 && w.kcal < 450],
  schnell: ['Bis 20 Minuten', (w, g) => g.min > 0 && g.min <= 20]
});
const hat = (g, e) => { const w = werte(g); return w.bekannt && g.z.length > 0 && EIGENSCHAFTEN[e][1](w, g); };
function etiketten(g) {
  const w = werte(g);
  if (!g.z.length) return [];
  const a = [T(w.tier === 0 ? 'Vegan' : w.tier === 1 ? 'Vegetarisch' : w.tier === 2 ? 'Mit Fisch' : 'Mit Fleisch')];
  if (hat(g, 'laktosefrei')) a.push(T('Laktosefrei')); else if (w.lak <= 1) a.push(T('Laktosearm'));
  if (hat(g, 'glutenfrei')) a.push(T('Glutenfrei'));
  return a;
}

/* ---------- Wie gesund ist ein Gericht? ---------- */
const STUFEN = uebersetzt({ 3: 'Sehr gesund', 2: 'Ausgewogen', 1: 'Ab und zu', 0: 'Unbekannt' });
const RICHTIG = { k: 4000, ca: 1000, mg: 325, fe: 13, zn: 11, va: 775, b1: 1.1, b2: 1.2, b6: 1.5, fol: 300, b12: 4, vc: 100, ve: 8, vk: 65 };
const gesundCache = new WeakMap();
function gesundheit(g) {
  let r = gesundCache.get(g);
  if (r) return r;
  const w = werte(g), q = w.gr, plus = [], minus = [];
  if (!g.z.length) return { stufe: 0, punkte: 0, plus, minus };
  // hoechstens: ein deutlicher Minuspunkt laesst sich nicht mit Pluspunkten wegrechnen
  let p = 0, hoechstens = 3;
  const gut = (n, t) => { p += n; plus.push(t); }, schlecht = (n, t, max) => { p -= n; minus.push(t); hoechstens = Math.min(hoechstens, max || (n >= 3 ? 1 : n === 2 ? 2 : 3)); };
  const pflanze = (q.gem || 0) + (q.obst || 0), vielfalt = Object.entries(RICHTIG).filter(([s, z]) => stoffWert(w, s) >= z * .25).length;
  const rot = g.z.reduce((s, [k, m]) => s + (zutat(k).mk.includes('t') && zutat(k).gr === 'fleisch' ? m : 0), 0), oel = g.z.reduce((s, [k, m]) => s + (/oel$/.test(k) ? m : 0), 0);
  const omega = g.z.reduce((s, [k, m]) => s + (['nuss', 'oel'].includes(zutat(k).gr) && !['rapsoel', 'mayo'].includes(k) ? zutat(k).n[NI.ala] * m / 100 : 0), 0);
  if (pflanze >= 200) gut(2, 'viel Gemüse oder Obst'); else if (pflanze >= 90) gut(1, 'Gemüse oder Obst');
  if (w.bal >= 8 || w.bal >= 5 && w.bal / w.kcal >= .019) gut(2, 'viele Ballaststoffe'); else if (w.bal >= 5) gut(1, 'Ballaststoffe');
  if ((q.vk || 0) >= 30) gut(1, 'Vollkorn');
  if ((q.huel || 0) >= 30) gut(1, 'Hülsenfrüchte');
  if ((q.nuss || 0) >= 10) gut(1, 'Nüsse oder Samen');
  if (omega >= 1) gut(1, 'pflanzliches Omega-3');
  if (w.epa >= 1) gut(2, 'viel Omega-3 aus Fisch'); else if (w.epa >= .3) gut(1, 'Omega-3 aus Fisch');
  if (w.eiw >= 20 && w.eiw * 4 >= w.kcal * .22 && w.sfa <= 6) gut(1, 'mageres Eiweiß');
  if (vielfalt >= 6) gut(2, 'viele Vitamine und Mineralstoffe'); else if (vielfalt >= 3) gut(1, 'Vitamine und Mineralstoffe');
  if ((pflanze + (q.huel || 0) + (q.nuss || 0)) / w.gramm >= .8 && w.salz <= 1 && w.zfrei < 5) gut(4, 'fast nur frische, pflanzliche Zutaten');
  if (w.salz > 5) schlecht(5, 'sehr viel Salz'); else if (w.salz > 4) schlecht(3, 'sehr viel Salz'); else if (w.salz > 3) schlecht(2, 'viel Salz'); else if (w.salz > 2) schlecht(1, 'eher viel Salz', w.salz > 2.5 ? 2 : 3);
  if (w.sfa > 18) schlecht(3, 'sehr viele gesättigte Fette'); else if (w.sfa > 12) schlecht(2, 'viele gesättigte Fette'); else if (w.sfa > 7) schlecht(1, 'gesättigte Fette');
  if (w.zfrei > 30) schlecht(4, 'sehr viel Zucker'); else if (w.zfrei > 18) schlecht(3, 'viel Zucker'); else if (w.zfrei > 9) schlecht(1, 'zugesetzter Zucker', 2);
  if ((q.wurst || 0) >= 20) schlecht(2, 'Wurst oder gepökeltes Fleisch');
  if (rot >= 90) schlecht(1, 'viel rotes Fleisch', 2);
  if (g.z.some(([k, m]) => ['pommes', 'chips', 'fischstaebchen'].includes(k) && m >= 40)) schlecht(2, 'Frittiertes oder Paniertes'); else if (oel >= 18) schlecht(2, 'viel Bratfett');
  if (w.fett > 45) schlecht(1, 'viel Fett');
  if (w.kcal > 950) schlecht(1, 'sehr viele Kalorien');
  if (w.mk.includes('a') && (q.getr || 0) >= 150) schlecht(6, 'Alkohol');
  r = { punkte: p, stufe: Math.min(hoechstens, p >= 5 ? 3 : p >= 2 || (p >= 0 && !minus.length) ? 2 : 1), plus, minus };
  gesundCache.set(g, r);
  return r;
}

/* ---------- Wahrscheinliche Wirkung in Worten ---------- */
function wirkung(g) {
  const w = werte(g), gut = [], achtung = [];
  if (!g.z.length) return { gut, achtung };
  const t = (staerke, text) => gut.push([staerke, text]);
  const mengen = k => g.z.filter(x => k.includes(x[0])).reduce((s, x) => s + x[1], 0);
  if (w.bal >= 7) t(w.bal / 8, T('Viele Ballaststoffe ({n} g): machen lange satt, tun der Verdauung gut und lassen den Blutzucker langsamer steigen.', { n: zahl(w.bal) }));
  if (w.epa >= .25) t(1.6, T('Omega-3-Fettsäuren aus Fisch ({n} g): unterstützen eine normale Herzfunktion.', { n: zahl(w.epa, 1) }));
  if (w.ala >= 1) t(1.1, T('Pflanzliche Omega-3-Fettsäure ({n} g): hilft, den Cholesterinspiegel im Normbereich zu halten.', { n: zahl(w.ala, 1) }));
  if (w.kalium >= 900 && w.salz <= 2) t(1.3, T('Viel Kalium bei wenig Salz: günstig für einen normalen Blutdruck.'));
  if (w.eiw >= 25) t(w.eiw / 28, T('Viel Eiweiß ({n} g): sättigt gut und hilft, Muskeln zu erhalten.', { n: zahl(w.eiw) }));
  if (w.fe >= 3.5) t(w.fe / 3.6, T('Eisen ({n} mg): wichtig für die Blutbildung. Zu wenig Eisen macht müde.', { n: zahl(w.fe, 1) }) + (w.vc >= 30 && w.tier < 2 ? ' ' + T('Das Vitamin C im Gericht verbessert die Aufnahme.') : ''));
  if (w.fol >= 90) t(w.fol / 110, T('Folat ({n} µg): wichtig für Blutbildung und Zellteilung.', { n: zahl(w.fol) }));
  if (w.vc >= 35) t(Math.min(w.vc / 50, 1.5), T('Vitamin C ({n} mg): unterstützt das Immunsystem.', { n: zahl(w.vc) }));
  if (w.va >= 250) t(Math.min(w.va / 400, 1.4), T('Vitamin A ({n} µg): gut für Augen, Haut und Schleimhäute.', { n: zahl(w.va) }));
  if (w.ca >= 250) t(w.ca / 260, T('Calcium ({n} mg): hält Knochen und Zähne stabil.', { n: zahl(w.ca) }));
  if (w.mg >= 95) t(w.mg / 100, T('Magnesium ({n} mg): wichtig für Muskeln und Nerven.', { n: zahl(w.mg) }));
  if (w.zn >= 3.5) t(w.zn / 4, T('Zink ({n} mg): unterstützt Immunsystem, Haut und Wundheilung.', { n: zahl(w.zn, 1) }));
  if (w.b12 >= 1.2) t(Math.min(w.b12 / 1.6, 1.4), T('Vitamin B12 ({n} µg): wichtig für Nerven und Blutbildung.', { n: zahl(w.b12, 1) }));
  if (w.vd >= 3) t(1.3, T('Vitamin D ({n} µg): steckt nur in wenigen Lebensmitteln, wichtig für Knochen und Muskeln.', { n: zahl(w.vd, 1) }));
  if (w.ve >= 4) t(.8, T('Vitamin E ({n} mg): schützt die Zellen vor oxidativem Stress.', { n: zahl(w.ve, 1) }));
  if (mengen(['hafer', 'haferkleie', 'gerste']) >= 40) t(1.5, T('Beta-Glucan aus Hafer oder Gerste: kann helfen, den Cholesterinspiegel zu senken.'));
  const pflanze = (w.gr.gem || 0) + (w.gr.obst || 0);
  if (pflanze >= 150) t(1.25, T('Rund {n} g Gemüse und Obst: Das sind {p} % der empfohlenen Tagesmenge.', { n: zahl(Math.round(pflanze / 10) * 10), p: zahl(pflanze / 550 * 100) }));
  if ((w.gr.vk || 0) >= 40) t(1.05, T('Vollkorn: Wer es oft isst, hat ein geringeres Risiko für Herz-Kreislauf-Erkrankungen und Typ-2-Diabetes.'));
  if ((w.gr.nuss || 0) >= 15) t(1, T('Nüsse und Samen: Ihre ungesättigten Fette tun dem Cholesterinspiegel gut.'));
  if (!gut.length && pflanze >= 80) t(1, T('Wenig Kalorien, dafür Vitamine und Pflanzenstoffe: ein guter Ersatz für Süßes.'));
  if (w.salz > 2.4) achtung.push(T('Viel Salz ({n} g, empfohlen sind höchstens 6 g am Tag): kann auf Dauer den Blutdruck erhöhen.', { n: zahl(w.salz, 1) }));
  if (w.sfa > 10) achtung.push(T('Viele gesättigte Fettsäuren ({n} g): können auf Dauer das LDL-Cholesterin erhöhen.', { n: zahl(w.sfa) }));
  if (w.zfrei > 15) achtung.push(T('Viel zugesetzter Zucker ({n} g): lässt den Blutzucker schnell steigen und macht nur kurz satt.', { n: zahl(w.zfrei) }));
  if ((w.gr.wurst || 0) >= 20) achtung.push(T('Wurst und gepökeltes Fleisch: häufig gegessen steigt das Risiko für Darmkrebs und Herz-Kreislauf-Erkrankungen.'));
  if (w.mk.includes('a') && (w.gr.getr || 0) >= 150) achtung.push(T('Alkohol: Es gibt keine Menge, die sicher unbedenklich ist.'));
  if (w.kcal > 850) achtung.push(T('Sehr energiereich ({n} kcal): eher eine kleinere Portion nehmen.', { n: zahl(w.kcal) }));
  gut.sort((a, b) => b[0] - a[0]);
  return { gut: gut.slice(0, gesundheit(g).stufe === 1 ? 2 : 3).map(x => x[1]), achtung };
}

/* ---------- Persoenliche Zielwerte ---------- */
const alterVon = (p, jetzt = new Date()) => p.jahr >= 1900 && p.jahr <= jetzt.getFullYear() ? jetzt.getFullYear() - p.jahr : null;
function ziele(p = {}) {
  const alter = alterVon(p), a = alter ?? 40, m = p.sex === 'm', w = p.sex === 'w', wahl = (mw, ww) => m ? mw : w ? ww : (mw + ww) / 2;
  const kg = p.gewicht >= 30 && p.gewicht <= 300 ? +p.gewicht : null, cm = p.groesse >= 120 && p.groesse <= 230 ? +p.groesse : null;
  const bmi = kg && cm ? kg / (cm / 100) ** 2 : null, ps = p.sex === 'm' ? '' : p.ps || '', hinweise = [];
  let kcal, grund = null, berechnet = false;
  if (kg && cm && alter) {
    grund = 10 * kg + 6.25 * cm - 5 * a + wahl(5, -161);           // Mifflin-St.-Jeor
    kcal = grund * (+p.pal || 1.4); berechnet = true;
    let ziel = p.ziel || 'halten';
    if (ziel === 'ab' && bmi < 18.5) { ziel = 'halten'; hinweise.push(T('Dein Gewicht liegt unter dem Normalbereich. Abnehmen rechnet die App deshalb nicht ein. Sprich bitte mit deiner Ärztin oder deinem Arzt.')); }
    if (ziel === 'ab' && alter < 18) ziel = 'halten';
    if (ziel === 'ab' && ps) { ziel = 'halten'; hinweise.push(T('In Schwangerschaft und Stillzeit rechnet die App kein Kaloriendefizit.')); }
    if (ziel === 'ab') kcal = Math.max(kcal - Math.min(500, kcal * .2), grund, 1200);
    if (ziel === 'zu') kcal += 300;
  } else kcal = m ? 2300 : w ? 1800 : 2000;                         // DGE-Richtwerte bei wenig Bewegung
  kcal += { t2: 250, t3: 500, st: 500 }[ps] || 0;
  if (p.kcalEigen) {
    if (p.kcalEigen >= 1200) {
      if (grund && p.kcalEigen < grund + ({ t2: 250, t3: 500, st: 500 }[ps] || 0)) hinweise.push(T('Dein eigener Zielwert liegt unter dem, was dein Körper schon in Ruhe verbraucht. So wenig bitte nur mit ärztlicher Begleitung.'));
      kcal = +p.kcalEigen; berechnet = true;
    }
    else hinweise.push(T('Unter 1.200 kcal am Tag nur mit ärztlicher Begleitung. Die App rechnet deshalb mit ihrem eigenen Wert weiter.'));
  }
  if (alter !== null && alter < 18) hinweise.push(T('Für Kinder und Jugendliche gelten andere Werte. Die App rechnet nur für Erwachsene und plant unter 18 Jahren kein Abnehmen ein.'));
  kcal = Math.round(kcal / 10) * 10;
  const alt65 = a >= 65, alt51 = a >= 51, jung = a < 25, vegan = p.ernaehrung === 'vegan';
  const kgRef = kg ? (cm ? Math.min(kg, 25 * (cm / 100) ** 2) : kg) : wahl(70.7, 60);
  // Referenzwerte der Deutschen Gesellschaft fuer Ernaehrung (DGE), Stand 2025
  const min = {
    eiw: kgRef * (alt65 ? 1 : .8), bal: 30, k: 4000, ca: 1000, mg: wahl(350, 300), fe: wahl(11, alt51 ? 14 : 16),
    zn: vegan ? wahl(16, 10) : wahl(14, 8), va: wahl(alt65 ? 800 : 850, 700), b1: wahl(jung ? 1.3 : alt65 ? 1.1 : 1.2, 1), b2: wahl(alt51 ? 1.3 : 1.4, alt51 ? 1 : 1.1),
    b6: wahl(1.6, 1.4), fol: 300, b12: 4, vc: wahl(110, 95), vd: 20, ve: 8, vk: wahl(alt51 ? 80 : 70, alt51 ? 65 : 60), ala: kcal * .005 / 9, epa: .25
  };
  const extra = {
    t1: { fol: 550, fe: 27, b6: 1.5, zn: vegan ? 11 : 9, va: 800, b12: 4.5 },
    t2: { fol: 550, fe: 27, b6: 1.8, zn: vegan ? 13 : 11, va: 800, b12: 4.5, vc: 105, b1: 1.2, b2: 1.3, eiw: min.eiw + 7 },
    t3: { fol: 550, fe: 27, b6: 1.8, zn: vegan ? 13 : 11, va: 800, b12: 4.5, vc: 105, b1: 1.3, b2: 1.4, eiw: min.eiw + 21 },
    st: { fol: 450, fe: 16, b6: 1.6, zn: vegan ? 14 : 13, va: 1300, b12: 5.5, vc: 125, b1: 1.3, b2: 1.4, ve: 13, k: 4400, eiw: min.eiw + 23 }
  }[ps];
  if (extra) Object.assign(min, extra);
  return { kcal, grund, berechnet, bmi, alter, min, max: { salz: 6, sfa: kcal * .1 / 9, zfrei: kcal * .1 / 4 }, hinweise };
}

/* ---------- Passt das Gericht zu mir? ---------- */
// stufe 3 = lieber meiden, 2 = in Massen, 1 = passt gut
const MIT_WEICHEM_EI = new Set(['carbonara', 'spargel-schinken', 'ramen', 'caesar']);
const passtErnaehrung = (g, p) => { const t = werte(g).tier; return !(p.ernaehrung === 'vegan' && t > 0 || p.ernaehrung === 'vegetarisch' && t > 1 || p.ernaehrung === 'pesc' && t > 2 || p.ohneSchwein && werte(g).mk.includes('w')); };
function pruefe(g, p = {}) {
  const w = werte(g), aus = [];
  if (!g.z.length) return aus;
  const sag = (stufe, titel, text) => aus.push({ stufe, titel, text }), hatZ = c => g.z.map(x => zutat(x[0])).filter(z => z.mk.includes(c)), namen = zs => liste([...new Set(zs.map(z => z.name.replace(/ \(.*|,.*/g, '')))].slice(0, 4));
  const alkohol = w.mk.includes('a'), l = new Set(p.leiden || []), unv = new Set(p.unv || []);

  for (const c of p.al || []) if (w.al.includes(c)) sag(3, T('Enthält {was}', { was: ALLERGENE[c] }), T('Steckt in: {liste}. Du hast hier eine Allergie angegeben.', { liste: liste(g.z.map(x => zutat(x[0])).filter(z => z.al.includes(c)).map(z => z.name)) }));
  for (const k of p.meiden || []) if (g.z.some(x => x[0] === k)) sag(3, T('Enthält {was}', { was: zutat(k).name }), T('Steht auf deiner Liste der Zutaten, die du meidest.'));
  if (!passtErnaehrung(g, p)) sag(2, T('Passt nicht zu deiner Ernährungsweise'), T(w.mk.includes('w') && p.ohneSchwein ? 'Enthält Schweinefleisch.' : { vegan: 'Das Gericht ist nicht vegan.', vegetarisch: 'Das Gericht ist nicht vegetarisch.', pesc: 'Das Gericht enthält Fleisch.' }[p.ernaehrung]));
  if (unv.has('laktose') && w.lak > .1) sag(w.lak > 5 ? 3 : 2, T(w.lak > 5 ? 'Viel Laktose' : 'Etwas Laktose'), T('Etwa {n} g pro Portion.', { n: zahl(w.lak, 1) }) + ' ' + T(w.lak > 5 ? 'Nimm laktosefreie Produkte oder ein anderes Gericht.' : 'Kleine Mengen werden oft vertragen, das ist aber persönlich verschieden.'));
  if (unv.has('histamin')) { const h = hatZ('h'); if (h.length) sag(h.length > 2 ? 3 : 2, T('Histamin'), T('Kritische Zutaten: {liste}.', { liste: namen(h) })); }
  if (unv.has('fruktose') && w.fsaft > 3) sag(w.fsaft > 12 ? 3 : 2, T('Fruktose'), T('Fruktosereiche Zutaten: {liste}.', { liste: namen(hatZ('f')) }));

  if (l.has('hochdruck')) {
    const n = zahl(w.salz, 1), titel = T('Bluthochdruck');
    if (alkohol && (w.gr.getr || 0) >= 150) sag(3, titel, T('Alkohol erhöht den Blutdruck.'));
    else if (w.salz > 2.5) sag(3, titel, T('{n} g Salz in einer Portion. Das sind {p} % der Menge, die für einen ganzen Tag empfohlen wird.', { n, p: zahl(w.salz / 6 * 100) }));
    else if (w.salz > 1.6) sag(2, titel, T('{n} g Salz pro Portion. Geht, wenn du am Rest des Tages salzarm isst.', { n }));
    else if (w.kalium >= 700 && w.sfa <= 8) sag(1, titel, T('Wenig Salz ({n} g) und viel Kalium: passt gut.', { n }));
  }
  if (l.has('diabetes')) {
    const ke = ' ' + T('Rund {ke} KE ({kh} g Kohlenhydrate).', { ke: zahl(w.kh / 10, 1), kh: zahl(w.kh) }), titel = T('Diabetes');
    if (w.zfrei > 18) sag(3, titel, T('{n} g zugesetzter Zucker lassen den Blutzucker schnell steigen.', { n: zahl(w.zfrei) }) + ke);
    else if (w.zfrei > 8 || w.kh > 65 && w.bal < 7) sag(2, titel, (w.zfrei > 8 ? T('{n} g zugesetzter Zucker.', { n: zahl(w.zfrei) }) : T('Viele schnelle Kohlenhydrate bei wenig Ballaststoffen.')) + ' ' + T('Besser eine kleinere Portion mit Gemüse dazu.') + ke);
    else if (w.bal >= 7 && w.kh <= 80) sag(1, titel, T('Viele Ballaststoffe, kaum zugesetzter Zucker: Der Blutzucker steigt langsamer.') + ke);
  }
  if (l.has('cholesterin')) {
    const titel = T('Cholesterin'), n = zahl(w.sfa);
    if (w.sfa > 12) sag(3, titel, T('{n} g gesättigte Fettsäuren können das LDL-Cholesterin erhöhen.', { n }));
    else if (w.sfa > 7) sag(2, titel, T('{n} g gesättigte Fettsäuren: eher selten essen.', { n }));
    else if (w.sfa <= 5 && (w.bal >= 7 || w.epa >= .4 || w.ala >= 1)) sag(1, titel, T('Wenig gesättigte Fette, dazu Ballaststoffe oder Omega-3: passt gut.'));
  }
  if (l.has('gicht')) {
    const titel = T('Gicht');
    if (g.z.some(x => x[0] === 'bier') || w.mk.includes('l') && (w.gr.fleisch || 0) > 50 || w.pur > 320) sag(3, titel, T('Sehr purinreich oder mit Alkohol: kann die Harnsäure stark erhöhen.'));
    else if (alkohol && (w.gr.getr || 0) >= 150) sag(3, titel, T('Alkohol bremst den Abbau von Harnsäure.'));
    else if (w.pur > 140) sag(2, titel, T('Enthält Purine aus Fleisch oder Fisch: höchstens eine kleine Portion am Tag.'));
    else if (w.tier <= 1 && w.zfrei < 15) sag(1, titel, T('Ohne Fleisch und Fisch, damit arm an kritischen Purinen.'));
  }
  if (l.has('reflux')) {
    const a = [], titel = T('Sodbrennen');
    if (alkohol) a.push(T('Alkohol')); if (w.fett > 32) a.push(T('viel Fett')); if (w.mk.includes('s')) a.push(T('Schärfe')); if (w.mk.includes('k')) a.push(T('Koffein oder Schokolade'));
    if (g.z.some(([k, m]) => zutat(k).mk.includes('c') && m >= 40)) a.push(T('säurehaltige Zutaten'));
    if (a.length) sag(alkohol && (w.gr.getr || 0) >= 150 || a.length > 2 ? 3 : 2, titel, T('Mögliche Auslöser: {liste}. Abends besser meiden.', { liste: liste(a) }));
    else if (w.fett < 20) sag(1, titel, T('Fettarm und mild: meist gut verträglich.'));
  }
  if (l.has('reizdarm')) { const b = g.z.filter(([k, m]) => zutat(k).mk.includes('b') && m >= 20).map(x => zutat(x[0])); if (b.length) sag(b.length > 4 ? 3 : 2, T('Reizdarm'), T('Kann blähen: {liste}. Was du verträgst, zeigt am besten dein Tagebuch.', { liste: namen(b) })); else sag(1, T('Reizdarm'), T('Kaum blähende Zutaten.')); }
  if (l.has('eisen')) {
    if (w.mk.includes('k') && (w.gr.getr || 0) >= 50) sag(2, T('Eisenmangel'), T('Kaffee und Tee hemmen die Eisenaufnahme. Besser eine Stunde Abstand zum Essen.'));
    else if (w.fe >= 4) sag(1, T('Eisenmangel'), T(w.vc >= 30 ? '{n} mg Eisen und Vitamin C, das die Aufnahme verbessert: passt gut.' : '{n} mg Eisen: passt gut.', { n: zahl(w.fe, 1) }));
  }
  if (l.has('niere')) {
    const a = [];
    if (w.salz > 2) a.push(T('{n} g Salz', { n: zahl(w.salz, 1) })); if (w.kalium > 1000) a.push(T('{n} mg Kalium', { n: zahl(w.kalium) })); if (w.p > 500) a.push(T('{n} mg Phosphor', { n: zahl(w.p) })); if (w.eiw > 35) a.push(T('{n} g Eiweiß', { n: zahl(w.eiw) }));
    if (a.length) sag(a.length > 2 ? 3 : 2, T('Nierenerkrankung'), T('{liste} pro Portion. Was für dich gilt, hängt vom Stadium ab und gehört in ärztliche Hand.', { liste: liste(a) }));
  }
  if (l.has('marcumar') && w.vk > 100) sag(2, T('Blutverdünner'), T('Viel Vitamin K ({n} µg) kann die Wirkung abschwächen. Iss solche Gerichte möglichst gleichmäßig und sprich größere Änderungen ärztlich ab.', { n: zahl(w.vk) }));
  if (['t1', 't2', 't3'].includes(p.ps) && p.sex !== 'm') {
    const titel = T('Schwangerschaft');
    if (alkohol) sag(3, titel, T('Kein Alkohol in der Schwangerschaft, auch nicht im Essen.'));
    if (w.mk.includes('r')) sag(3, titel, T('Roh oder nur geräuchert: {liste}. Gefahr durch Listerien und Toxoplasmen.', { liste: namen(hatZ('r')) }));
    if (w.mk.includes('l')) sag(3, titel, T('Leber enthält sehr viel Vitamin A und wird vor allem am Anfang der Schwangerschaft nicht empfohlen.'));
    if (w.mk.includes('q')) sag(2, titel, T('Thunfisch kann Quecksilber enthalten: lieber andere Fische wählen.'));
    if (MIT_WEICHEM_EI.has(g.id)) sag(2, titel, T('Das Ei muss vollständig durchgegart sein.'));
    if (g.z.some(x => x[0] === 'camembert' || x[0] === 'blauschimmel')) sag(2, titel, T('Weichkäse nur aus pasteurisierter Milch und ohne Rinde, am besten durchgegart.'));
  }
  return aus.sort((a, b) => (b.stufe === 1 ? 0 : b.stufe) - (a.stufe === 1 ? 0 : a.stufe));
}
const schlimmste = hinweise => hinweise.reduce((m, h) => h.stufe > 1 ? Math.max(m, h.stufe) : m, 0);

/* ---------- So wird es gesuender ---------- */
const TAUSCH = [
  { von: 'nudel', nach: 'vollkornnudel', text: 'Vollkornnudeln statt heller Nudeln' }, { von: 'reis', nach: 'vollkornreis', text: 'Vollkornreis statt weißem Reis' },
  { von: 'risottoreis', nach: 'gerste', text: 'Graupen statt weißem Reis' }, { von: 'broetchen', nach: 'vollkornbroetchen', text: 'Vollkornbrötchen statt hellem Brötchen' },
  { von: 'roggenbrot', nach: 'vollkornbrot', text: 'Vollkornbrot statt Mischbrot' }, { von: 'toast', nach: 'vollkornbrot', text: 'Vollkornbrot statt Toast' },
  { von: 'weissbrot', nach: 'vollkornbrot', text: 'Vollkornbrot statt Weißbrot' }, { von: 'fladenbrot', nach: 'vollkornbrot', text: 'Vollkornbrot statt Fladenbrot' },
  { von: 'couscous', nach: 'bulgur', text: 'Bulgur statt Couscous' }, { von: 'mehl', ab: 30, nach: 'vollkornmehl', text: 'Vollkornmehl statt hellem Mehl' },
  { von: 'pizzateig', nach: 'vollkornmehl', f: .42, text: 'Pizzateig aus Vollkornmehl' }, { von: 'pommes', nach: 'kartoffel', f: 1.5, plus: ['rapsoel', 5], text: 'Ofenkartoffeln statt Pommes' },
  { von: 'kokosmilch', ab: 50, weg: .5, text: 'Nur halb so viel Kokosmilch, den Rest mit Wasser auffüllen' },
  { von: 'sahne', ab: 25, nach: 'milch15', text: 'Fettarme Milch statt Sahne' }, { von: 'mayo', ab: 10, nach: 'joghurt', text: 'Joghurt statt Mayonnaise' },
  { von: 'butter', ab: 10, nach: 'rapsoel', f: .8, text: 'Etwas Rapsöl statt Butter' }, { von: 'wiener', nach: 'tofu', text: 'Räuchertofu statt Würstchen' },
  { von: 'speck', ab: 15, nach: 'champignon', f: 2, text: 'Gebratene Pilze statt Speck' }, { von: 'salami', nach: 'champignon', f: 2, text: 'Pilze statt Salami' },
  { von: 'rinderhack', halb: true, nach: 'linserot', f: .4, text: 'Die Hälfte vom Hackfleisch durch rote Linsen ersetzen' }, { von: 'hackgemischt', halb: true, nach: 'linserot', f: .4, text: 'Die Hälfte vom Hackfleisch durch rote Linsen ersetzen' },
  { von: 'zucker', ab: 10, weg: .5, text: 'Nur halb so viel Zucker' }, { von: 'salz', ab: 1, wenn: w => w.salz > 2, weg: .5, text: 'Halb so viel Salz, dafür Kräuter und Zitrone' }, { von: 'bruehe', ab: 3, wenn: w => w.salz > 2, weg: .5, text: 'Salzarme Brühe verwenden' }
];
function gesuender(g, p = {}) {
  const w = werte(g), aus = [];
  for (const t of TAUSCH) {
    const i = g.z.findIndex(x => x[0] === t.von && x[1] >= (t.ab || 1));
    if (i < 0 || t.wenn && !t.wenn(w)) continue;
    if (t.nach && ((p.al || []).some(c => zutat(t.nach).al.includes(c)) || (p.meiden || []).includes(t.nach))) continue;
    const z = g.z.map(x => x.slice()), alt = z[i][1];
    if (t.weg) z[i][1] = Math.round(alt * t.weg * 10) / 10;
    else if (t.halb) { z[i][1] = Math.round(alt / 2); z.push([t.nach, Math.round(alt / 2 * t.f)]); }
    else z[i] = [t.nach, Math.round(alt * (t.f || 1)), ...z[i].slice(2)];
    if (t.plus) z.push(t.plus.slice());
    const neu = { ...g, z }, n = werte(neu), e = [];
    if (n.bal - w.bal >= 1.8) e.push(T('+{n} g Ballaststoffe', { n: zahl(n.bal - w.bal) }));
    if (w.sfa - n.sfa >= 2) e.push(T('−{n} g gesättigte Fette', { n: zahl(w.sfa - n.sfa) }));
    if (w.salz - n.salz >= .4) e.push(T('−{n} g Salz', { n: zahl(w.salz - n.salz, 1) }));
    if (w.zfrei - n.zfrei >= 4) e.push(T('−{n} g Zucker', { n: zahl(w.zfrei - n.zfrei) }));
    if (w.kcal - n.kcal >= 60) e.push(`−${zahl(w.kcal - n.kcal)} kcal`);
    if (e.length) aus.push({ text: T(t.text), effekt: e.slice(0, 3).join(', '), z, gewinn: (n.bal - w.bal) / 6 + (w.sfa - n.sfa) / 5 + (w.salz - n.salz) / 1 + (w.zfrei - n.zfrei) / 8 + (w.kcal - n.kcal) / 400 });
  }
  return aus.sort((a, b) => b.gewinn - a.gewinn).slice(0, 3);
}

/* ---------- Tagesbilanz und Zeitraum ---------- */
function tagSumme(eintraege, gerichtVon) {
  const s = { n: NAEHR.map(() => 0), zfrei: 0, salz: 0, gr: {}, pflanzen: new Set(), anzahl: 0, zutaten: {} };
  for (const e of eintraege) {
    const g = gerichtVon(e.g); if (!g) continue;
    const w = werte(g), p = e.p || 1;
    w.n.forEach((v, i) => { s.n[i] += v * p; });
    s.zfrei += w.zfrei * p; s.salz += w.salz * p; s.anzahl++;
    for (const [k, v] of Object.entries(w.gr)) s.gr[k] = (s.gr[k] || 0) + v * p;
    for (const [k, m] of g.z) { const z = zutat(k); s.zutaten[z.k] = (s.zutaten[z.k] || 0) + m * p; if (['gem', 'obst', 'huel', 'nuss', 'vk', 'kart'].includes(z.gr) && m >= 3) s.pflanzen.add(z.name.replace(/ \(.*|,.*/g, '')); }
  }
  s.kcal = s.n[0];
  return s;
}
const TROCKEN = new Set(['linse', 'linserot', 'kichererbsetrocken', 'erbsetrocken']);
const MILCHPORTION = { milch: 250, milch15: 250, buttermilch: 250, joghurt: 150, joghurtgriech: 150, skyr: 150, quarkmager: 150, quark: 150, huettenkaese: 100, ricotta: 60 };
function auswertung(tage, gerichtVon, p, bis, anzahl) {
  const z = ziele(p), reihe = [], sum = { n: NAEHR.map(() => 0), zfrei: 0, salz: 0, gr: {}, zutaten: {} }, pflanzen = new Set();
  let mit = 0, eintraege = 0;
  for (let i = anzahl - 1; i >= 0; i--) {
    const d = tagPlus(bis, -i), t = tagSumme(tage[d] || [], gerichtVon);
    reihe.push({ d, kcal: t.kcal, salz: t.salz, anzahl: t.anzahl });
    if (!t.anzahl || t.kcal < 1) continue;
    mit++; eintraege += t.anzahl;
    t.n.forEach((v, j) => { sum.n[j] += v; }); sum.zfrei += t.zfrei; sum.salz += t.salz;
    for (const k in t.gr) sum.gr[k] = (sum.gr[k] || 0) + t.gr[k];
    for (const k in t.zutaten) sum.zutaten[k] = (sum.zutaten[k] || 0) + t.zutaten[k];
    t.pflanzen.forEach(x => pflanzen.add(x));
  }
  const kcalMittel = mit ? sum.n[0] / mit : 0, genug = mit >= 3 && eintraege >= 6 && kcalMittel >= 300;
  const faktor = kcalMittel && kcalMittel < z.kcal * .85 ? z.kcal / kcalMittel : 1, proTag = v => mit ? v / mit * faktor : 0;
  const stoffe = STOFFE.map(s => ({ s, wert: proTag(sum.n[NI[s]]), ziel: z.min[s], anteil: proTag(sum.n[NI[s]]) / z.min[s], praeparat: (p.supp || []).includes(s) }));
  const grenzen = [['salz', 'Salz', 'g', 1, proTag(sum.salz), z.max.salz], ['sfa', 'Gesättigte Fette', 'g', 0, proTag(sum.n[NI.sfa]), z.max.sfa], ['zfrei', 'Zugesetzter Zucker', 'g', 0, proTag(sum.zfrei), z.max.zfrei]]
    .map(([s, name, einheit, d, wert, ziel]) => ({ s, name: T(name), einheit, d, wert, ziel, anteil: wert / ziel }));
  const zt = k => sum.zutaten[k] || 0, woche = v => proTag(v) * 7;
  let huel = 0, milch = 0;
  for (const k in sum.zutaten) { const x = ZUTATEN[k]; if (!x) continue; if (x.gr === 'huel') huel += zt(k) * (TROCKEN.has(k) ? 1.8 : 1); if (x.gr === 'milch' && !['sahne', 'saurerahm', 'frischkaese'].includes(k)) milch += zt(k) / (MILCHPORTION[k] || 30); }
  const getreide = (sum.gr.vk || 0) + (sum.gr.gk || 0);
  // Orientierungswerte aus dem DGE-Ernaehrungskreis
  const gruppen = [
    { name: T('Gemüse und Obst'), wert: proTag((sum.gr.gem || 0) + (sum.gr.obst || 0)), ziel: 550, einheit: T('g am Tag'), art: 'min' },
    { name: T('Vollkorn am Getreide'), wert: getreide ? (sum.gr.vk || 0) / getreide * 100 : 0, ziel: 33, einheit: '%', art: 'min' },
    { name: T('Hülsenfrüchte'), wert: woche(huel), ziel: 125, einheit: T('g pro Woche'), art: 'min' },
    { name: T('Nüsse und Samen'), wert: proTag(sum.gr.nuss || 0), ziel: 25, einheit: T('g am Tag'), art: 'min' },
    p.ernaehrung === 'vegan' ? null : { name: T('Milchprodukte'), wert: proTag(milch), ziel: 2, einheit: T('Portionen am Tag'), art: 'min', d: 1 },
    ['vegan', 'vegetarisch'].includes(p.ernaehrung) ? null : { name: T('Fisch'), wert: woche(sum.gr.fisch || 0), ziel: 120, einheit: T('g pro Woche'), art: 'min' },
    ['vegan', 'vegetarisch', 'pesc'].includes(p.ernaehrung) ? null : { name: T('Fleisch und Wurst'), wert: woche((sum.gr.fleisch || 0) + (sum.gr.wurst || 0)), ziel: 300, einheit: T('g pro Woche'), art: 'max' }
  ].filter(Boolean);
  return { reihe, tageMit: mit, eintraege, kcalMittel, genug, faktor, stoffe, grenzen, gruppen, pflanzen, ziele: z };
}
// Vitamin D entsteht vor allem durch Sonne; ueber Essen ist der Richtwert kaum erreichbar, deshalb zaehlt es nicht als Luecke.
// Gerundet wie in der Anzeige, damit "90 %" nicht zugleich als Luecke gilt
const luecken = (aw, grenze = 90) => aw.genug ? aw.stoffe.filter(x => Math.round(x.anteil * 100) < grenze && !x.praeparat && x.s !== 'vd').sort((a, b) => a.anteil - b.anteil) : [];
// Lebensmittel, die pro Portion nennenswert zum Bedarf beitragen; hoechstens zwei je Gruppe, solange es genug andere gibt
const KEINE_QUELLE = /pommes|chips|mayo|fischstaebchen|gnocchi|leber|teig|kloss|kloess|knoedel|spaetzle/;
function quellen(s, p, n = 5) {
  const ziel = ziele(p).min[s], aus = [], je = {}, passend = Object.values(ZUTATEN)
    .filter(z => !['wuerz', 'suess', 'getr', 'drink', 'wurst'].includes(z.gr) && z.std >= 8 && !KEINE_QUELLE.test(z.k) && (s !== 'epa' || z.gr === 'fisch') && z.tier <= ({ vegan: 0, vegetarisch: 1, pesc: 2 }[p.ernaehrung] ?? 3) && !(p.al || []).some(c => z.al.includes(c)) && !(p.meiden || []).includes(z.k) && !(p.ohneSchwein && z.mk.includes('w')) && !((p.unv || []).includes('laktose') && z.lak > .5))
    .map(z => [z.n[NI[s]] * Math.min(z.std, 200) / 100, z]).filter(x => x[0] >= ziel * .12).sort((a, b) => b[0] - a[0]);
  for (const jeGruppe of [2, 9]) for (const [, z] of passend) {
    const wort = z.name.replace(/ \(.*|,.*| zum .*| ohne .*|^Reh oder anderes /g, ''), klein = wort.toLowerCase();
    if (aus.length >= n || (je[z.gr] || 0) >= jeGruppe || aus.some(x => x.toLowerCase().includes(klein) || klein.includes(x.toLowerCase()))) continue;
    aus.push(wort); je[z.gr] = (je[z.gr] || 0) + 1;
  }
  return aus;
}
/* ---------- Geschmack und Vorschlaege ---------- */
const NEUTRAL = new Set('salz rapsoel olivenoel sonnenblumenoel zwiebel knoblauch bruehe pfeffer butter mehl petersilie schnittlauch essig weinessig balsamico zitronensaft limettensaft maisstaerke zucker thymian oregano rosmarin kreuzkuemmel kurkuma paprikapulver ingwer senf hefe tomatenmark koriander dill milch15 milch'.split(' '));
const merkCache = new WeakMap();
function merkmale(g) {
  let m = merkCache.get(g); if (m) return m;
  m = {}; let q = 0;
  for (const [k, gramm] of g.z) { const z = zutat(k); if (NEUTRAL.has(z.k)) continue; const v = Math.sqrt(gramm); m['z' + z.k] = v; q += v * v; }
  q = Math.sqrt(q) || 1; for (const k in m) m[k] /= q;
  if (g.kueche && g.kueche !== 'international') m['k' + g.kueche] = .45;
  if (g.kat && g.kat !== 'Eigene Gerichte') m['c' + g.kat] = .4;
  merkCache.set(g, m); return m;
}
const aehnlich = (a, b) => { let s = 0, x = 0, y = 0; for (const k in a) { x += a[k] ** 2; if (b[k]) s += a[k] * b[k]; } for (const k in b) y += b[k] ** 2; return s / (Math.sqrt(x * y) || 1); };
const hauptzutat = g => g.z.map(x => [zutat(x[0]), x[1]]).filter(([z]) => !NEUTRAL.has(z.k) && !['wuerz', 'oel', 'suess'].includes(z.gr)).sort((a, b) => b[1] * (['fleisch', 'fisch', 'huel', 'ei'].includes(b[0].gr) ? 2.5 : 1) - a[1] * (['fleisch', 'fisch', 'huel', 'ei'].includes(a[0].gr) ? 2.5 : 1))[0]?.[0].k || '';
const mahlzeitUm = h => h < 10.5 ? 'F' : h < 15 ? 'M' : h < 17 ? 'S' : 'A';
const streu = text => { let h = 2166136261; for (const c of text) h = Math.imul(h ^ c.charCodeAt(0), 16777619); return (h >>> 0) / 4294967296; };

function vorschlaege({ alle, favs, tage, gerichtVon, profil: p, heute, mz, lueckenListe = [], runde = 0, gezeigt = new Set() }) {
  const zuletzt = {}, oft = {}, neulich = new Set();
  for (const d in tage) for (const e of tage[d]) { if (d > heute) continue; oft[e.g] = (oft[e.g] || 0) + 1; if (!zuletzt[e.g] || d > zuletzt[e.g]) zuletzt[e.g] = d; if (tageZwischen(d, heute) < 3) { const g = gerichtVon(e.g); if (g) neulich.add(hauptzutat(g)); } }
  const her = id => zuletzt[id] ? tageZwischen(zuletzt[id], heute) : null, z = ziele(p), ohneFisch = ['vegan', 'vegetarisch'].includes(p.ernaehrung);
  // B12 und Fisch-Omega-3 lassen sich ohne tierische Lebensmittel nicht ueber Gerichte decken
  const top = lueckenListe.filter(l => !(l.s === 'b12' && p.ernaehrung === 'vegan') && !(l.s === 'epa' && ohneFisch)).slice(0, 4);
  const geschmack = [...favs.values()].map(f => ({ g: gerichtVon(f.id), gewicht: { 1: .5, 2: 1, 3: 1.6 }[f.sterne] || 1, f })).filter(x => x.g && x.g.z.length);
  const fuellt = g => { const w = werte(g); return top.map(l => ({ s: l.s, n: Math.min(stoffWert(w, l.s) / z.min[l.s], .6) * (1 - l.anteil) })).filter(x => x.n > .06).sort((a, b) => b.n - a.n); };
  const passtMz = g => !mz || !g.mz || g.mz.includes(mz);
  const basis = g => {
    if (!g.z.length || !passtMz(g) || (p.nicht || []).includes(g.id) || !passtErnaehrung(g, p)) return null;
    const h = pruefe(g, p), s = schlimmste(h); if (s >= 3) return null;
    return { g, h, f: fuellt(g), ges: gesundheit(g).stufe, gelb: h.filter(x => x.stufe === 2).length, gruen: h.filter(x => x.stufe === 1) };
  };
  const nenneStoffe = f => liste(f.slice(0, 2).map(x => STOFF[x.s][0]));
  const wieder = [], neu = [];
  for (const { g, f, gewicht } of geschmack) {
    const b = basis(g), d = her(g.id); if (!b || d !== null && d < 4) continue;
    if (b.ges === 1 && d !== null && d < 14) continue;
    const gruende = [d === null ? T('Das magst du') : T('Zuletzt vor {n} Tagen gegessen', { n: d })];
    if (b.f.length) gruende.push(T('Bringt dir {liste}', { liste: nenneStoffe(b.f) })); else if (b.gruen[0]) gruende.push(T('Passt zu: {was}', { was: b.gruen[0].titel }));
    wieder.push({ g, gruende, punkte: Math.min(d ?? 25, 45) / 15 + gewicht + b.ges * .5 + b.f.reduce((s, x) => s + x.n, 0) * 2 - b.gelb * .5 + streu(g.id + heute + runde) * (runde ? 2.5 : .4) - (gezeigt.has(g.id) ? 20 : 0) });
  }
  for (const g of alle) {
    if (favs.has(g.id) || g.kat === 'Getränke' || !g.eigen && !hatRezept(g)) continue;
    const b = basis(g), d = her(g.id); if (!b || b.ges < 2 || d !== null && d < 7) continue;
    let naechster = null, sim = 0, summe = 0;
    for (const x of geschmack) { const s = aehnlich(merkmale(g), merkmale(x.g)) * x.gewicht; summe += s; if (s > sim) { sim = s; naechster = x.g; } }
    const gruende = [];
    if (naechster && sim > .32) gruende.push(T('Ähnlich wie „{name}“', { name: naechster.name }));
    if (b.f.length) gruende.push(T('Bringt dir {liste}', { liste: nenneStoffe(b.f) }));
    if (b.gruen[0]) gruende.push(T('Passt zu: {was}', { was: b.gruen[0].titel }));
    const persoenlich = gruende.length > 0;
    if (!persoenlich) { const x = gesundheit(g).plus.slice(-2).map(y => T(y)).join(', '); gruende.push(x ? x[0].toLocaleUpperCase(LOKAL()) + x.slice(1) : T('Mal etwas anderes')); }
    neu.push({ g, persoenlich, gruende: gruende.slice(0, 2), punkte: Math.min(sim, 1) * 2.6 + summe / (geschmack.length || 1) * 1.5 + b.f.reduce((s, x) => s + x.n, 0) * 3 + b.ges * .8 + Math.min(b.gruen.length, 2) * .4 - b.gelb * .7 - (neulich.has(hauptzutat(g)) ? .8 : 0) + streu(g.id + heute + runde) * (runde ? 2.2 : .9) - (gezeigt.has(g.id) ? 20 : 0) });
  }
  // Abwechslung in der Auswahl: gleiche Hauptzutat oder Rubrik druecken die Punkte
  const mische = (a, n) => { const aus = [], rest = a.sort((x, y) => y.punkte - x.punkte).slice(0, 60); while (aus.length < n && rest.length) { let bi = 0, bp = -1e9; rest.forEach((x, i) => { const s = x.punkte - aus.filter(y => hauptzutat(y.g) === hauptzutat(x.g)).length * 1.6 - aus.filter(y => y.g.kat === x.g.kat).length * .5; if (s > bp) { bp = s; bi = i; } }); aus.push(rest.splice(bi, 1)[0]); } return aus; };
  return { wieder: mische(wieder, 3), neu: mische(neu, 6) };
}
// Gerichte, die eine bestimmte Luecke am besten schliessen
function fuerStoff(s, { alle, favs, profil: p }, n = 3) {
  const ziel = ziele(p).min[s];
  return alle.filter(g => g.z.length && g.kat !== 'Getränke' && !werte(g).mk.includes('l') && !(p.nicht || []).includes(g.id) && passtErnaehrung(g, p) && gesundheit(g).stufe >= 2 && schlimmste(pruefe(g, p)) < 3)
    .map(g => ({ g, anteil: stoffWert(werte(g), s) / ziel, fav: favs.has(g.id) })).filter(x => x.anteil >= .15).sort((a, b) => (b.anteil + (b.fav ? .15 : 0)) - (a.anteil + (a.fav ? .15 : 0)))
    .filter((x, i, a) => a.findIndex(y => hauptzutat(y.g) === hauptzutat(x.g)) === i).slice(0, n);
}

/* ---------- Vertraeglichkeit: Was haeuft sich vor Beschwerden? ---------- */
// Beschwerde: [Name, Stunden zurueck, Notfallzeichen]
const BESCHWERDEN = uebersetzt({
  haut: ['Ausschlag oder Juckreiz', 4], mund: ['Kribbeln im Mund', 3], schwellung: ['Schwellung an Lippen oder Gesicht', 4, true], atem: ['Atemnot', 4, true], kreislauf: ['Schwindel, Kreislauf', 4, true],
  bauch: ['Bauchschmerzen', 12], blaehung: ['Blähungen', 12], durchfall: ['Durchfall', 12], uebelkeit: ['Übelkeit', 12], sodbrennen: ['Sodbrennen', 6], kopf: ['Kopfschmerzen', 24], muede: ['Starke Müdigkeit', 8]
});
function faktoren(g) {
  const w = werte(g), f = new Map(), dazu = (id, name) => { if (!f.has(id)) f.set(id, name); };
  for (const c of w.al) if (c !== 'M') dazu('a' + c, ALLERGENE[c]);
  if (w.al.includes('M')) dazu('aM', T(w.lak > 1 ? 'Milchprodukte (Milcheiweiß oder Laktose)' : 'Milchprodukte (Milcheiweiß)'));
  if (w.lak > 3) dazu('laktose', T('Viel Laktose'));
  if (g.z.filter(([k, m]) => zutat(k).mk.includes('h') && m >= 8).length > 1) dazu('histamin', T('Histaminreiche Zutaten'));
  if (w.fsaft > 6) dazu('fruktose', T('Fruktosereiche Zutaten'));
  if (w.mk.includes('s')) dazu('scharf', T('Scharfe Gewürze'));
  if (w.fett > 35) dazu('fett', T('Sehr fettes Essen'));
  if (w.mk.includes('a')) dazu('alkohol', T('Alkohol'));
  if (w.mk.includes('k')) dazu('koffein', T('Koffein oder Schokolade'));
  for (const [k, m] of g.z) { const z = zutat(k); if (m >= (['suess', 'wuerz'].includes(z.gr) ? 5 : 8) && !['salz', 'bruehe', 'zucker', 'rapsoel', 'olivenoel', 'sonnenblumenoel'].includes(z.k)) dazu('z' + z.k, z.name.replace(/, (roh|trocken|gehackt|gekocht|ungesalzen).*| \(.*/g, '')); }
  return f;
}
function verdacht(tage, reaktionen, gerichtVon) {
  const mahl = [], namen = new Map();
  for (const d in tage) for (const e of tage[d]) { const g = gerichtVon(e.g); if (g && g.z.length) { const f = faktoren(g); f.forEach((n, id) => { if (!namen.has(id) || n.length > namen.get(id).length) namen.set(id, n); }); mahl.push({ id: e.id, ts: zeitpunkt(d, e.t), f, folge: false, g }); } }
  const r = reaktionen.filter(x => x.arten && x.arten.length);
  for (const x of r) {
    if (x.mahl) { const m = mahl.find(y => y.id === x.mahl); if (m) { m.folge = true; continue; } }
    const ts = zeitpunkt(x.d, x.t), h = Math.max(...x.arten.map(a => BESCHWERDEN[a]?.[1] || 12));
    for (const m of mahl) if (ts - m.ts >= -6e5 && ts - m.ts <= h * 36e5) m.folge = true;
  }
  const alle = mahl.length, folgen = mahl.filter(m => m.folge).length, aus = [];
  if (r.length >= 2 && alle >= 8) for (const [id, name] of namen) {
    let a = 0, b = 0; const wer = [];
    mahl.forEach((m, i) => { if (m.f.has(id)) { if (m.folge) a++; else b++; wer.push(i); } });
    const ohne = alle - a - b, c = folgen - a; if (a < 2 || ohne < 3) continue;
    const mitR = (a + .5) / (a + b + 1), ohneR = (c + .5) / (ohne + 1), v = mitR / ohneR;
    const stufe = a >= 3 && mitR >= .55 && v >= 2.5 ? 2 : mitR >= .4 && v >= 1.8 ? 1 : 0;
    if (stufe) aus.push({ id, name, a, n: a + b, c, m: ohne, mitR, ohneR, stufe, schluessel: wer.join(','), punkte: (mitR - ohneR) * Math.sqrt(a) + (id[0] !== 'z' ? .12 : 0) });
  }
  aus.sort((x, y) => y.punkte - x.punkte);
  // Was immer gemeinsam gegessen wurde, laesst sich nicht trennen: zusammenfassen
  const gruppen = []; for (const x of aus) { const g = gruppen.find(y => y.schluessel === x.schluessel); if (g) g.auch.push(x.name); else gruppen.push({ ...x, auch: [] }); }
  return { mahlzeiten: alle, reaktionen: r.length, folgen, liste: gruppen.slice(0, 5) };
}
