// Speicher fuer Profil, Lieblinge, Tagebuch, eigene Gerichte und Beschwerden.
// Angemeldet: Datenbank der Seite, im Bereich, den nur diese Person lesen kann. Sonst: dieser Browser.
//
// Ablage im Konto:  data/users/<id>/profil                       ein Dokument
//                   data/users/<id>/listen/lieblinge/<gericht>   { sterne, notiz, seit, um }
//                   data/users/<id>/listen/tage/<JJJJ-MM-TT>     { e: { <eintrag>: { g, p, mz, t } } }, geloescht = null
//                   data/users/<id>/listen/eigene/<gericht>      { name, mz, geschirr, z: ['kartoffel 250', …], kcal, rezept, weg }
//                   data/users/<id>/listen/reaktionen/<id>       { d, t, arten, staerke, mahl, notiz }

/* ---------- Pruefen, was aus Speicher oder Datei kommt ---------- */
const kennt = (o, k) => typeof k === 'string' && Object.hasOwn(o, k);
const Rein = (() => {
  const text = (x, n) => typeof x === 'string' ? x.slice(0, n) : '', ganz = (x, a, b) => Number.isFinite(+x) && x !== null && x !== '' && +x >= a && +x <= b ? +x : null;
  const auswahl = (a, erlaubt) => Array.isArray(a) ? [...new Set(a.filter(x => erlaubt(x)))] : [];
  const istId = x => typeof x === 'string' && /^[A-Za-z0-9_-]{1,80}$/.test(x), istTag = x => typeof x === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(x) && tagKey(tagDatum(x)) === x, istZeit = x => typeof x === 'string' && /^([01]\d|2[0-3]):[0-5]\d$/.test(x);
  const objekt = x => x && typeof x === 'object' && !Array.isArray(x);
  function profil(x) {
    if (!objekt(x)) x = {};
    const p = {}, nimm = (k, v) => { if (v !== null && v !== '') p[k] = v; };
    nimm('sex', ['m', 'w', 'd'].includes(x.sex) ? x.sex : null); nimm('jahr', ganz(x.jahr, 1900, 2100)); nimm('gewicht', ganz(x.gewicht, 20, 400)); nimm('groesse', ganz(x.groesse, 80, 250));
    nimm('pal', ganz(x.pal, 1, 3)); nimm('ziel', ['halten', 'ab', 'zu'].includes(x.ziel) ? x.ziel : null); nimm('kcalEigen', ganz(x.kcalEigen, 1, 9000));
    nimm('ernaehrung', ['alles', 'pesc', 'vegetarisch', 'vegan'].includes(x.ernaehrung) ? x.ernaehrung : null); nimm('ps', ['t1', 't2', 't3', 'st'].includes(x.ps) ? x.ps : null);
    nimm('sprache', ['de', 'tr'].includes(x.sprache) ? x.sprache : null); nimm('personen', ganz(x.personen, 1, 12));
    if (x.ohneSchwein === true) p.ohneSchwein = true;
    if (x.startFertig === true) p.startFertig = true;
    p.al = auswahl(x.al, k => kennt(ALLERGENE, k)); p.unv = auswahl(x.unv, k => kennt(UNVERTRAEGLICH, k)); p.leiden = auswahl(x.leiden, k => kennt(LEIDEN, k));
    p.meiden = auswahl(x.meiden, k => kennt(ZUTATEN, k)); p.supp = auswahl(x.supp, k => kennt(STOFF, k)); p.nicht = auswahl(x.nicht, istId);
    return p;
  }
  const liebling = x => objekt(x) ? { sterne: ganz(x.sterne, 1, 3) || 2, notiz: text(x.notiz, 600), seit: istTag(x.seit) ? x.seit : null, um: ganz(x.um, 0, 1e14) || 0 } : null;
  const eintrag = x => objekt(x) && istId(x.g) ? { g: x.g, p: ganz(x.p, .1, 10) || 1, mz: kennt(MAHLZEITEN, x.mz) ? x.mz : 'S', t: istZeit(x.t) ? x.t : '12:00' } : null;
  // Zutaten liegen im Speicher als Text ("kartoffel 250", "kartoffel^W 250"), in der App als [schluessel, gramm, form]
  const teil = y => {
    const [k, f, m] = typeof y === 'string' ? (/^([\w-]+)(?:\^([A-Za-z-]))? ([\d.]+)$/.exec(y) || []).slice(1) : Array.isArray(y) ? [y[0], y[2], y[1]] : [];
    return kennt(ZUTATEN, k) && ganz(m, .1, 3000) ? (/^[A-Za-z-]$/.test(f || '') ? [k, +m, f] : [k, +m]) : null;
  };
  const alsText = z => z.map(([k, m, f]) => `${k}${f ? '^' + f : ''} ${m}`);
  const eigenes = x => objekt(x) && text(x.name, 120).trim() ? {
    name: text(x.name, 120).trim(), mz: /^[FMAS]{1,4}$/.test(x.mz || '') ? x.mz : 'MA', geschirr: /^(Tr?|Pr?|Sr?|Br?|Ur?:[0-9a-f]{6}|Gr?:[0-9a-f]{6})$/i.test(x.geschirr || '') ? x.geschirr : 'T',
    z: Array.isArray(x.z) ? x.z.map(teil).filter(Boolean).slice(0, 40) : [],
    kcal: ganz(x.kcal, 0, 6000) || 0, min: ganz(x.min, 0, 900) || 0, kueche: text(x.kueche, 40), rezept: text(x.rezept, 4000), weg: x.weg === true
  } : null;
  const reaktion = x => objekt(x) && istTag(x.d) ? { d: x.d, t: istZeit(x.t) ? x.t : '12:00', arten: auswahl(x.arten, k => kennt(BESCHWERDEN, k)), staerke: ganz(x.staerke, 1, 3) || 1, mahl: istId(x.mahl) ? x.mahl : null, notiz: text(x.notiz, 600) } : null;
  const karte = (x, rein, schluessel = istId) => { const aus = {}; if (objekt(x)) for (const [k, v] of Object.entries(x)) { const r = schluessel(k) ? rein(v) : null; if (r) aus[k] = r; } return aus; };
  const tag = e => karte(e, eintrag);
  const alles = x => ({ profil: profil(x?.profil), lieblinge: karte(x?.lieblinge, liebling), tage: karte(x?.tage, tag, istTag), eigene: karte(x?.eigene, eigenes), reaktionen: karte(x?.reaktionen, reaktion) });
  return { profil, liebling, eintrag, eigenes, reaktion, karte, tag, alles, alsText };
})();

const Speicher = (() => {
  const ORT = 'lieblingsteller-v1', TEILE = ['profil', 'lieblinge', 'tage', 'eigene', 'reaktionen'];
  const leer = () => ({ profil: Rein.profil({}), lieblinge: {}, tage: {}, eigene: {}, reaktionen: {} });
  let stand = leer(), offen = [], sicht = stand;         // bestaetigter Stand, noch laufende eigene Aenderungen, beides zusammen
  let art = 'laden', langsam = false, getrennt = false, db = null, wurzel = '';
  const neuAufbau = new Set();                           // Listen, deren Verbindung gerade neu aufgebaut wird
  let melde = () => {}, meldeZustand = () => {}, meldeFehler = () => {};
  let profilDa = false, tagDa = new Set();
  const ketten = new Map(), geladen = new Set();
  const bestaetigt = Object.fromEntries(TEILE.map(k => { let fertig, ab; const p = new Promise((r, x) => { fertig = r; ab = x; }); p.catch(() => {}); return [k, { p, fertig, ab }]; }));
  const zustand = () => ({ art, bereit: geladen.size === TEILE.length, gestoert: langsam || neuAufbau.size > 0, getrennt, offen: offen.length });
  const warte = ms => new Promise(r => setTimeout(r, ms * (1 + Math.random())));
  const ENDGUELTIG = ['invalid_argument', 'quota_exceeded', 'revoked', 'not_granted', 'capability_disabled', 'capability_removed', 'transform_error'];

  // Eine Aenderung: { art, daten } fuers Profil, { art, id, daten|null } fuer Listen, { art: 'tage', tag, e: { id: eintrag|null } } oder { art: 'tage', tag, weg: true }
  function anwenden(s, o) {
    if (o.art === 'profil') s.profil = Rein.profil({ ...s.profil, ...o.daten });
    else if (o.art === 'tage') {
      const tage = { ...s.tage };
      if (o.weg) delete tage[o.tag];
      else { const t = { ...tage[o.tag] }; for (const [id, e] of Object.entries(o.e)) if (e) t[id] = e; else delete t[id]; tage[o.tag] = t; }
      s.tage = tage;
    } else { const m = { ...s[o.art] }; if (o.daten) m[o.id] = o.daten; else delete m[o.id]; s[o.art] = m; }
  }
  function neu() { const s = { ...stand }; for (const o of offen) anwenden(s, o); sicht = s; melde(s); meldeZustand(zustand()); }

  // Ergaenzt ein Dokument und legt es an, wenn es fehlt. Ein anderes Geraet kann es inzwischen angelegt oder geloescht haben.
  async function ergaenze(d, da, teil, ganz) {
    if (da || (await d.get()).exists) { try { return await d.update(teil); } catch (e) { if (e?.code !== 'invalid_argument' || (await d.get()).exists) throw e; } }
    if (ganz) await d.set(ganz);
  }
  async function schreibe(o) {
    if (art !== 'konto') { anwenden(stand, o); sichern(); return; }
    if (getrennt) throw { code: 'revoked' };
    const einmal = async () => {
      if (o.art === 'profil') { await ergaenze(db.doc(wurzel + '/profil'), profilDa, o.daten, { ...o.daten }); profilDa = true; return; }
      if (o.art === 'tage') {
        const d = db.doc(`${wurzel}/listen/tage/${o.tag}`);
        if (o.weg) { await d.delete(); tagDa.delete(o.tag); return; }
        const e = Object.fromEntries(Object.entries(o.e).filter(x => x[1])), neu = Object.keys(e).length > 0;
        await ergaenze(d, tagDa.has(o.tag), { e: o.e }, neu ? { e } : null); if (neu) tagDa.add(o.tag); return;
      }
      const d = db.doc(`${wurzel}/listen/${o.art}/${o.id}`);
      return !o.daten ? d.delete() : d.set(o.daten.z ? { ...o.daten, z: Rein.alsText(o.daten.z) } : o.daten);
    };
    for (const pause of [700, 2500, 0]) {
      try { return await einmal(); } catch (e) { if (!pause || ENDGUELTIG.includes(e?.code)) throw e; await warte(pause); }
    }
  }
  // Je Dokument laeuft immer nur ein Schreibvorgang, und keiner vor der ersten bestaetigten Antwort des Speichers.
  function aendere(o) {
    offen.push(o); neu();
    const ort = o.art === 'profil' ? 'profil' : `${o.art}/${o.tag || o.id}`, vorher = ketten.get(ort) || Promise.resolve();
    const lauf = vorher.then(() => bestaetigt[o.art].p).then(() => schreibe(o)).then(() => true, e => { meldeFehler(e, o); return false; }).then(ok => {
      offen = offen.filter(x => x !== o); if (ok && art === 'konto') anwenden(stand, o);
      if (ketten.get(ort) === lauf) ketten.delete(ort);
      neu(); return ok;
    });
    ketten.set(ort, lauf);
    return lauf;
  }

  /* ---------- dieser Browser ---------- */
  function sichern() { if (art !== 'browser') return; try { localStorage.setItem(ORT, JSON.stringify(stand)); } catch (e) { meldeFehler({ code: 'quota_exceeded' }); } }
  function browser() {
    art = 'browser';
    try {
      const lies = () => { const t = localStorage.getItem(ORT); if (t) stand = Rein.alles(JSON.parse(t)); };
      localStorage.setItem(ORT + '-test', '1'); localStorage.removeItem(ORT + '-test'); lies();
      addEventListener('storage', e => { if (e.key === ORT) { try { lies(); neu(); } catch { /* unlesbar: Stand behalten */ } } });
    } catch { art = 'sitzung'; }
    langsam = false;
    for (const k of TEILE) { geladen.add(k); bestaetigt[k].fertig(); }
    neu();
  }

  /* ---------- Konto ---------- */
  async function start(ruf) {
    ({ melde, meldeZustand, meldeFehler } = ruf);
    const c = window.claude;
    if (!c || typeof c.use !== 'function') return browser();
    const uhr = setTimeout(() => { if (geladen.size < TEILE.length && !getrennt) { langsam = true; meldeZustand(zustand()); } }, 10000);
    let nutzer = null, uid = null;
    // Wer die Seite nur ansehen darf, kann im Konto nichts speichern und bekommt den Browserspeicher
    try { [db, nutzer] = await Promise.all([c.use('db'), c.use('user')]); uid = db && nutzer && await nutzer.can?.('data.write') !== false ? await nutzer.id() : null; } catch { uid = null; }
    if (!db || !uid) { clearTimeout(uhr); return browser(); }
    art = 'konto'; wurzel = 'data/users/' + uid;
    // Meldet ein Abo einen Fehler, ist es beendet. Bei einer Stoerung hilft ein neues, sonst nur Neuladen.
    const abo = (ref, k, nimm, versuch = 0) => ref.onSnapshot(s => {
      nimm(s);
      if (!s.metadata.fromCache) {
        versuch = 0; neuAufbau.delete(k); bestaetigt[k].fertig(); geladen.add(k);
        if (geladen.size === TEILE.length) { clearTimeout(uhr); langsam = false; }
      }
      neu();
    }, e => {
      if (ENDGUELTIG.includes(e?.code) || versuch > 5) { clearTimeout(uhr); getrennt = true; bestaetigt[k].ab({ code: 'revoked' }); }
      else { neuAufbau.add(k); warte(Math.min(2000 * 2 ** versuch, 30000)).then(() => { if (!getrennt) abo(ref, k, nimm, versuch + 1); }); }
      meldeZustand(zustand());
    });
    abo(db.doc(wurzel + '/profil'), 'profil', s => { profilDa = s.exists; stand.profil = Rein.profil(s.exists ? s.data() : {}); });
    abo(db.collection(wurzel + '/listen/tage'), 'tage', s => { tagDa = new Set(s.docs.map(d => d.id)); stand.tage = Rein.karte(Object.fromEntries(s.docs.map(d => [d.id, d.data()?.e])), Rein.tag, k => /^\d{4}-\d{2}-\d{2}$/.test(k)); });
    for (const [k, rein] of [['lieblinge', Rein.liebling], ['eigene', Rein.eigenes], ['reaktionen', Rein.reaktion]])
      abo(db.collection(`${wurzel}/listen/${k}`), k, s => { stand[k] = Rein.karte(Object.fromEntries(s.docs.map(d => [d.id, d.data()])), rein); });
    meldeZustand(zustand());
  }

  // Sicherung einspielen: ergaenzt Vorhandenes, gleiche Eintraege werden ersetzt
  async function alleNacheinander(auftraege) { // bis zu fuenf Dokumente gleichzeitig, je Dokument weiter eines nach dem anderen
    let gut = 0, i = 0; const lauf = async () => { while (i < auftraege.length) if (await aendere(auftraege[i++])) gut++; };
    await Promise.all([1, 2, 3, 4, 5].map(lauf)); return { gut, gesamt: auftraege.length };
  }
  async function einspielen(roh) {
    const x = Rein.alles(roh), auftraege = [];
    if (Object.values(roh?.profil || {}).length) auftraege.push({ art: 'profil', daten: x.profil });
    for (const [id, daten] of Object.entries(x.lieblinge)) auftraege.push({ art: 'lieblinge', id, daten });
    for (const [id, daten] of Object.entries(x.eigene)) auftraege.push({ art: 'eigene', id, daten });
    for (const [id, daten] of Object.entries(x.reaktionen)) auftraege.push({ art: 'reaktionen', id, daten });
    for (const [tag, e] of Object.entries(x.tage)) if (Object.keys(e).length) auftraege.push({ art: 'tage', tag, e });
    return alleNacheinander(auftraege);
  }
  async function leeren() {
    const s = sicht, auftraege = [];
    for (const k of ['lieblinge', 'eigene', 'reaktionen']) for (const id of Object.keys(s[k])) auftraege.push({ art: k, id, daten: null });
    for (const tag of Object.keys(s.tage)) auftraege.push({ art: 'tage', tag, weg: true });
    auftraege.push({ art: 'profil', daten: { sex: null, jahr: null, gewicht: null, groesse: null, pal: null, ziel: null, kcalEigen: null, ernaehrung: null, ps: null, ohneSchwein: false, startFertig: false, personen: null, al: [], unv: [], leiden: [], meiden: [], supp: [], nicht: [] } });
    return alleNacheinander(auftraege);
  }
  return { start, aendere, einspielen, leeren, zustand, daten: () => sicht };
})();
