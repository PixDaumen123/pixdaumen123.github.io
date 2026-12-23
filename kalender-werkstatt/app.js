(function () {
  const KW = window.KW, $ = id => document.getElementById(id), alle = (s, w) => [...(w || document).querySelectorAll(s)];
  const FRAGEN = ['Was habt ihr euch fürs neue Jahr vorgenommen?','Wer lässt sich bei Kälte nicht vor die Tür kriegen?','Was ist in diesem Monat bei euch immer los?','Welcher Satz fällt bei euch ständig?','Wo wart ihr zusammen, als das Foto entstand?','Wer hat hier Unsinn gemacht?','Was ging im Urlaub schief und ist heute lustig?','Was gab es an dem Tag zu essen?','Worüber lacht ihr noch immer?','Was würde die Person auf dem Bild jetzt sagen?','Wer kam wieder zu spät?','Welcher Moment des Jahres soll bleiben?'];
  const neu = () => ({ stil: 'heft', startMonat: 1, startJahr: 2027, land: 'HE', mond: 0, gruppen: { gesetz: true, christ: false, islam: false, jued: false, orth: false, alev: false, mehr: true }, aus: [], personen: [], termine: [], monate: Array.from({ length: 12 }, () => ({ titel: '', bilder: [] })) });
  let z = neu(), akt = 0, wahl = null, E = {}; const klein = new Map(); // verkleinerte Bilder für die Vorschau
  const esc = s => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

  // ---- Speicher (IndexedDB), fällt auf Arbeitsspeicher zurück ----
  const ersatz = new Map(); let db = null;
  const oeffnen = () => new Promise(ok => { try { const r = indexedDB.open('kalender-werkstatt', 1); r.onupgradeneeded = () => r.result.createObjectStore('ablage'); r.onsuccess = () => ok(db = r.result); r.onerror = () => ok(null); } catch (e) { ok(null); } });
  const akt_db = (art, f) => new Promise((ok, nein) => { const t = db.transaction('ablage', art), r = f(t.objectStore('ablage')); t.oncomplete = () => ok(r.result); t.onerror = t.onabort = () => nein(t.error); });
  const lies = k => db ? akt_db('readonly', s => s.get(k)) : Promise.resolve(ersatz.get(k));
  const leg = (k, v) => db ? akt_db('readwrite', s => s.put(v, k)) : Promise.resolve(ersatz.set(k, v));
  const weg = k => db ? akt_db('readwrite', s => s.delete(k)) : Promise.resolve(ersatz.delete(k));
  let uhr; const status = t => { $('gespeichert').textContent = t; };
  function sichern() { clearTimeout(uhr); uhr = setTimeout(async () => { try { await leg('zustand', JSON.parse(JSON.stringify(z))); status(db ? 'Auf diesem Gerät gespeichert' : 'Speichern ist hier nicht möglich. Bitte lade den Kalender herunter, bevor du die Seite schließt.'); } catch (e) { status('Der Speicher dieses Browsers ist voll. Bitte lade den Kalender herunter, bevor du die Seite schließt.'); } }, 350); }

  // ---- Bilder einlesen ----
  const skript = q => new Promise((ok, nein) => { const s = document.createElement('script'); s.src = q; s.onload = ok; s.onerror = nein; document.head.append(s); });
  async function bitmap(blob) {
    try { return await createImageBitmap(blob, { imageOrientation: 'from-image' }); } catch (e) {
      const u = URL.createObjectURL(blob); try { const i = new Image(); i.src = u; await i.decode(); return await createImageBitmap(i); } finally { URL.revokeObjectURL(u); } }
  }
  function kleiner(q, faktor) { const cv = document.createElement('canvas'); cv.width = Math.max(1, Math.round(q.width * faktor)); cv.height = Math.max(1, Math.round(q.height * faktor)); const c = cv.getContext('2d'); c.fillStyle = '#fff'; c.fillRect(0, 0, cv.width, cv.height); c.imageSmoothingQuality = 'high'; c.drawImage(q, 0, 0, cv.width, cv.height); return cv; }
  async function einlesen(datei) {
    let blob = datei, q;
    const heic = /hei[cf]/i.test(datei.type) || /\.hei[cf]$/i.test(datei.name);
    try { q = await bitmap(blob); } catch (e) {
      if (!heic) throw e;
      if (!window.HeicTo) await skript('lib/heic-to.js');
      const f = typeof window.HeicTo === 'function' ? window.HeicTo : window.HeicTo.heicTo; blob = await f({ blob: datei, type: 'image/jpeg', quality: .93 }); q = await bitmap(blob);
    }
    const id = 'b' + Date.now().toString(36) + Math.random().toString(36).slice(2, 7), w = q.width, h = q.height, max = Math.min(1, 5200 / Math.max(w, h), Math.sqrt(16e6 / (w * h)));
    let bw = w, bh = h;
    if (max < 1 || heic) { const cv = kleiner(q, max); bw = cv.width; bh = cv.height; blob = await new Promise(r => cv.toBlob(r, 'image/jpeg', .93)); cv.width = 0; }
    await leg(id, blob instanceof File ? new Blob([await blob.arrayBuffer()], { type: blob.type }) : blob);
    klein.set(id, kleiner(q, Math.min(1, 1500 / Math.max(w, h)))); q.close && q.close();
    return { id, w: bw, h: bh, zoom: 1, dx: 0, dy: 0, dreh: 0, hell: 0, effekt: false, text: '', form: 'kasten', ort: 'ul' };
  }
  async function hole(id) { const b = await lies(id); return b ? bitmap(b) : null; }
  async function vorschaubild(id) { if (klein.has(id)) return; const q = await hole(id).catch(() => null); if (q) { klein.set(id, kleiner(q, Math.min(1, 1500 / Math.max(q.width, q.height)))); q.close && q.close(); } }

  async function aufnehmen(liste, verteilen) {
    let dateien = [...liste].filter(f => /^image\//.test(f.type) || /\.hei[cf]$/i.test(f.name)); if (!dateien.length) { if (liste.length) melde('Das sind keine Bilddateien. Möglich sind JPG, PNG, WebP und HEIC.'); return; }
    if (verteilen) dateien.sort((a, b) => a.name.localeCompare(b.name, 'de', { numeric: true }));
    const fehler = []; let n = 0, uebrig = 0, erster = -1;
    for (const f of dateien) {
      const ziel = verteilen ? z.monate.findIndex(m => !m.bilder.length) : z.monate[akt].bilder.length < 4 ? akt : -1;
      if (ziel < 0) { uebrig++; continue; }
      melde('Bild ' + (n + fehler.length + 1) + ' von ' + dateien.length + ' wird vorbereitet');
      try { const b = await einlesen(f); if (z.monate[ziel].bilder.length) b.ort = 'ur'; z.monate[ziel].bilder.push(b); if (erster < 0) { erster = ziel; akt = ziel; } if (ziel === akt) wahl = b.id; n++; alles(); } catch (e) { console.warn('Bild nicht lesbar', e); fehler.push(f.name); }
    }
    melde([n === 1 ? '1 Bild eingefügt.' : n + ' Bilder eingefügt.', uebrig ? uebrig + (verteilen ? ' übrig, weil alle Monate schon ein Bild haben. Du kannst sie einzeln in einen Monat laden.' : ' nicht eingefügt, mehr als vier passen nicht auf eine Seite.') : '', fehler.length ? 'Nicht lesbar: ' + fehler.join(', ') + '. Speichere das Bild als JPG und versuche es noch einmal.' : ''].filter(Boolean).join(' '));
    if (navigator.storage && navigator.storage.persist) navigator.storage.persist().catch(() => {});
    sichern();
  }
  const melde = t => { $('lade-meldung').textContent = t; };

  // ---- Zeichnen ----
  let bild_an = 0;
  function zeichne() { cancelAnimationFrame(bild_an); bild_an = requestAnimationFrame(() => {
    const cv = $('seite'), b = cv.clientWidth; if (!b) return; const w = Math.round(Math.min(1200, b * Math.min(2, devicePixelRatio || 1))), px = w / KW.W;
    if (cv.width !== w) { cv.width = w; cv.height = Math.round(w * KW.H / KW.W); } const c = cv.getContext('2d'); c.setTransform(px, 0, 0, px, 0, 0);
    KW.seite({ c, zustand: z, monat: akt, eintraege: E, bilder: id => klein.get(id), px, hinweis: true }); buehne();
  }); }
  const gewaehlt = () => z.monate[akt].bilder.find(b => b.id === wahl);
  function flaeche(b, m) { const mo = KW.monatsliste(z)[m], e = KW.wtag(KW.key(mo.jahr, mo.monat, 1)), t = new Date(Date.UTC(mo.jahr, mo.monat, 0)).getUTCDate(), L = z.monate[m].bilder; return KW.kasten(KW.flaechen(z.stil, L.length, Math.ceil((e + t) / 7), 0)[L.indexOf(b)]); }
  function dpi(b, m) { const k = flaeche(b, m), q = b.dreh % 180 !== 0, bw = q ? b.h : b.w, bh = q ? b.w : b.h, s = Math.max(k.w / bw, k.h / bh) * b.zoom; return 1 / s * KW.W / (210 / 25.4); }
  function buehne() {
    const b = gewaehlt(), cv = $('buehne'); if (!b || !klein.get(b.id) || !cv.clientWidth) return; const k = flaeche(b, akt), w = Math.min(900, Math.round(cv.clientWidth * Math.min(2, devicePixelRatio || 1))), px = w / k.w;
    const a = KW.ausschnitt(klein.get(b.id), Object.assign({}, b, { effekt: false }), k, z.stil, px, null); cv.width = a.width; cv.height = a.height; cv.style.aspectRatio = a.width + '/' + a.height; cv.getContext('2d').drawImage(a, 0, 0);
    const d = dpi(b, akt), t = d < 100 ? 'Dieser Ausschnitt ist zu klein für den Druck und wird auf A4 unscharf. Verkleinere ihn oder nimm ein größeres Bild.' : d < 150 ? 'Auf A4 wird das Bild leicht unscharf.' : d < 212 ? 'Für A4 reicht die Auflösung, für A3 ist das Bild zu klein.' : '';
    $('dpi').textContent = t; $('dpi').hidden = !t;
  }

  // ---- Oberfläche auffrischen ----
  const mname = i => { const m = KW.monatsliste(z)[i]; return KW.MONATE[m.monat - 1] + ' ' + m.jahr; };
  function alles() {
    E = KW.eintraege(z); const mo = KW.monatsliste(z), M = z.monate[akt]; if (!gewaehlt()) wahl = M.bilder[0] ? M.bilder[0].id : null;
    $('monatsname').textContent = mname(akt); alle('.mname').forEach(e => e.textContent = mname(akt));
    $('leiste').innerHTML = mo.map((m, i) => `<button data-m="${i}" class="${z.monate[i].bilder.length ? 'voll' : ''}" ${i === akt ? 'aria-current="true"' : ''} aria-label="${mname(i)}${z.monate[i].bilder.length ? ', mit Bild' : ', noch ohne Bild'}">${KW.MONATE[m.monat - 1].slice(0, 1)}</button>`).join('');
    $('vor-zurueck').disabled = akt === 0; $('vor-vor').disabled = akt === 11;
    alle('[name=stil]').forEach(r => r.checked = r.value === z.stil); $('startmonat').value = z.startMonat; $('startjahr').value = z.startJahr; $('land').value = z.land;
    if (document.activeElement !== $('mtitel')) $('mtitel').value = M.titel; $('mtitel').placeholder = 'zum Beispiel: Der erste Kaffee';
    const li = $('bildliste'); li.innerHTML = ''; M.bilder.forEach((b, i) => { const k = document.createElement('button'); k.setAttribute('aria-pressed', b.id === wahl); k.setAttribute('aria-label', 'Bild ' + (i + 1) + ' bearbeiten'); const q = klein.get(b.id); if (q) { if (!q.mini) q.mini = kleiner(q, Math.min(1, 240 / Math.min(q.width, q.height))).toDataURL('image/jpeg', .8); const im = new Image(); im.alt = ''; im.src = q.mini; k.append(im); } k.onclick = () => { wahl = b.id; alles(); }; li.append(k); });
    const b = gewaehlt(); $('bild-editor').hidden = !b;
    if (b) { $('zoom').value = b.zoom; $('hell').value = b.hell; $('effekt').checked = b.effekt; if (document.activeElement !== $('btext')) $('btext').value = b.text; $('btext').placeholder = FRAGEN[mo[akt].monat - 1]; $('form').value = b.form; $('ort').value = b.ort; $('heft-optionen').hidden = z.stil !== 'heft'; $('frueher').disabled = M.bilder[0] === b; $('umzug').innerHTML = '<option value="">Monat wählen</option>' + mo.map((m, i) => i === akt || z.monate[i].bilder.length > 3 ? '' : `<option value="${i}">${mname(i)}</option>`).join(''); }
    zeichne();
  }
  const datum = k => k.slice(8) + '.' + k.slice(5, 7) + '.' + k.slice(0, 4);
  function listen() {
    const p = [...z.personen].sort((a, b) => a.monat - b.monat || a.tag - b.tag);
    $('personen').innerHTML = p.map(a => `<li><span>${esc(a.name)}, ${a.tag}. ${KW.MONATE[a.monat - 1]}${a.jahr ? ' ' + a.jahr : ''}</span><button class="knopf klein" data-p="${a.id}" aria-label="Geburtstag von ${esc(a.name)} löschen">Löschen</button></li>`).join('');
    $('termine').innerHTML = [...z.termine].sort((a, b) => a.datum < b.datum ? -1 : 1).map(a => `<li><span>${datum(a.datum)} ${esc(a.text)}</span><button class="knopf klein" data-t="${a.id}" aria-label="${esc(a.text)} löschen">Löschen</button></li>`).join('');
    const offen = new Set(alle('#gruppen details[open]').map(d => d.dataset.g)), mo = KW.monatsliste(z), im = new Set(mo.map(m => KW.key(m.jahr, m.monat, 1).slice(0, 7))), jahre = [...new Set(mo.map(m => m.jahr))];
    $('gruppen').innerHTML = KW.GRUPPEN.map(g => { const t = jahre.flatMap(y => KW.tage(g.id, y, z.land, z.mond)).filter(a => im.has(a[0].slice(0, 7))).sort((a, b) => a[0] < b[0] ? -1 : 1);
      return `<div class="gruppe"><label class="haken"><input type="checkbox" data-gruppe="${g.id}" ${z.gruppen[g.id] ? 'checked' : ''}><span>${g.name}</span></label>${z.gruppen[g.id] ? `<details data-g="${g.id}" ${offen.has(g.id) ? 'open' : ''}><summary>Einzelne Tage</summary><div class="tage">${g.id === 'islam' ? `<label>Alle Tage verschieben<select id="mond"><option value="-1">1 Tag früher</option><option value="0">nicht verschieben</option><option value="1">1 Tag später</option></select></label>` : ''}${t.map(a => { const s = g.id + ':' + a[1]; return `<label><input type="checkbox" data-tag="${esc(s)}" ${z.aus.includes(s) ? '' : 'checked'}><span>${esc(a[1])}</span><span>${datum(a[0])}</span></label>`; }).join('')}</div></details>` : ''}</div>`; }).join('');
    if ($('mond')) $('mond').value = z.mond;
  }
  function pruefung() {
    const ohne = z.monate.map((m, i) => m.bilder.length ? '' : mname(i)).filter(Boolean), a3 = document.querySelector('[name=format]:checked').value === 'a3', matt = z.monate.map((m, i) => m.bilder.some(b => dpi(b, i) / (a3 ? Math.SQRT2 : 1) < 150) ? mname(i) : '').filter(Boolean);
    $('pruefung').innerHTML = [ohne.length ? `<p class="warnung">Noch ohne Bild: ${ohne.length === 12 ? 'alle Monate' : ohne.join(', ')}. Dort wird eine Farbfläche gedruckt.</p>` : '', matt.length ? `<p class="warnung">Zu klein für ${a3 ? 'A3' : 'A4'}, wird unscharf: ${matt.join(', ')}.</p>` : ''].join('') || '<p class="meldung">Alle zwölf Monate haben ein Bild in ausreichender Auflösung.</p>';
    $('pruefung').style.display = 'grid'; $('pruefung').style.gap = '10px';
  }
  function schritt(s) { alle('[data-feld]').forEach(e => e.hidden = e.dataset.feld !== s); alle('[data-schritt]').forEach(b => { if (b.dataset.schritt === s) { b.setAttribute('aria-current', 'step'); b.scrollIntoView({ block: 'nearest', inline: 'center' }); } else b.removeAttribute('aria-current'); }); if (s === 'tage') listen(); if (s === 'druck') pruefung(); alles(); }
  function werkstatt(s) { $('start').hidden = true; $('werkstatt').hidden = false; scrollTo(0, 0); schritt(s || 'stil'); }
  const geaendert = () => { alles(); sichern(); };
  function geheZu(i) { akt = Math.max(0, Math.min(11, i)); wahl = null; melde(''); alles(); }

  // ---- Bedienung ----
  function verbinde() {
    $('startmonat').innerHTML = $('p-monat').innerHTML = KW.MONATE.map((m, i) => `<option value="${i + 1}">${m}</option>`).join('');
    $('land').innerHTML = Object.entries(KW.LAENDER).map(([k, n]) => `<option value="${k}">${n}</option>`).join('');
    $('leer').onclick = () => werkstatt('stil'); $('weiter').onclick = () => werkstatt('bilder');
    $('zum-start').onclick = e => { e.preventDefault(); $('werkstatt').hidden = true; $('start').hidden = false; startknoepfe(); scrollTo(0, 0); };
    const datei = (id, v, vor) => { $(id).onchange = async e => { const f = [...e.target.files]; e.target.value = ''; if (!f.length) return; if (vor) werkstatt('bilder'); await aufnehmen(f, v); }; }; datei('viele-start', true, true); datei('viele', true); datei('dieser', false);
    alle('[data-schritt]').forEach(b => b.onclick = () => schritt(b.dataset.schritt)); alle('[data-weiter]').forEach(b => b.onclick = () => { schritt(b.dataset.weiter); scrollTo(0, 0); });
    $('vor-zurueck').onclick = () => geheZu(akt - 1); $('vor-vor').onclick = () => geheZu(akt + 1); $('leiste').onclick = e => { const b = e.target.closest('[data-m]'); if (b) geheZu(+b.dataset.m); };
    alle('[name=stil]').forEach(r => r.onchange = () => { z.stil = r.value; geaendert(); });
    $('startmonat').onchange = e => { z.startMonat = +e.target.value; geaendert(); }; $('startjahr').onchange = e => { z.startJahr = +e.target.value; geaendert(); };
    $('mtitel').oninput = e => { z.monate[akt].titel = e.target.value; zeichne(); sichern(); };
    const feld = (id, f, ev) => { $(id)[ev || 'oninput'] = e => { const b = gewaehlt(); if (b) { f(b, e.target); zeichne(); sichern(); } }; };
    feld('zoom', (b, t) => b.zoom = +t.value); feld('hell', (b, t) => b.hell = +t.value); feld('effekt', (b, t) => b.effekt = t.checked, 'onchange'); feld('btext', (b, t) => b.text = t.value); feld('form', (b, t) => b.form = t.value, 'onchange'); feld('ort', (b, t) => b.ort = t.value, 'onchange');
    $('drehen').onclick = () => { const b = gewaehlt(); b.dreh = (b.dreh + 90) % 360; b.dx = b.dy = 0; geaendert(); };
    $('frueher').onclick = () => { const L = z.monate[akt].bilder, i = L.indexOf(gewaehlt()); if (i > 0) { [L[i - 1], L[i]] = [L[i], L[i - 1]]; geaendert(); } };
    $('entfernen').onclick = () => { const L = z.monate[akt].bilder, b = gewaehlt(); L.splice(L.indexOf(b), 1); klein.delete(b.id); weg(b.id); geaendert(); };
    $('umzug').onchange = e => { if (e.target.value === '') return; const n = +e.target.value, b = gewaehlt(), L = z.monate[akt].bilder; L.splice(L.indexOf(b), 1); z.monate[n].bilder.push(b); akt = n; wahl = b.id; geaendert(); };
    // Ausschnitt ziehen, mit zwei Fingern vergrößern
    const B = $('buehne'), finger = new Map(); let abst = 0;
    const schieb = (x, y) => { const b = gewaehlt(), k = flaeche(b, akt), q = b.dreh % 180 !== 0, bw = q ? b.h : b.w, bh = q ? b.w : b.h, s = Math.max(k.w / bw, k.h / bh) * b.zoom, f = k.w / B.clientWidth, mx = (bw * s - k.w) / 2, my = (bh * s - k.h) / 2, g = v => Math.max(-1, Math.min(1, v)); if (mx > .5) b.dx = g(b.dx + x * f / mx); if (my > .5) b.dy = g(b.dy + y * f / my); zeichne(); sichern(); };
    const zoome = f => { const b = gewaehlt(); b.zoom = Math.max(1, Math.min(4, b.zoom * f)); $('zoom').value = b.zoom; zeichne(); sichern(); };
    B.onpointerdown = e => { B.setPointerCapture(e.pointerId); finger.set(e.pointerId, [e.clientX, e.clientY]); abst = 0; };
    B.onpointermove = e => { const v = finger.get(e.pointerId); if (!v) return; const n = [e.clientX, e.clientY]; finger.set(e.pointerId, n); if (finger.size === 1) schieb(n[0] - v[0], n[1] - v[1]); else { const [a, b] = [...finger.values()], d = Math.hypot(a[0] - b[0], a[1] - b[1]); if (abst) zoome(d / abst); abst = d; } };
    B.onpointerup = B.onpointercancel = e => { finger.delete(e.pointerId); abst = 0; };
    B.onkeydown = e => { const r = { ArrowLeft: [-12, 0], ArrowRight: [12, 0], ArrowUp: [0, -12], ArrowDown: [0, 12] }[e.key]; if (r) { e.preventDefault(); schieb(...r); } };
    // Tage
    const fehler = (id, t) => { $(id).textContent = t; $(id).hidden = !t; };
    $('person-form').onsubmit = e => { e.preventDefault(); const name = $('p-name').value.trim(), tag = +$('p-tag').value, monat = +$('p-monat').value, jahr = +$('p-jahr').value || 0; const max = [31, 29, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31][monat - 1]; if (!name) return fehler('p-fehler', 'Trage einen Namen ein.'); if (tag < 1 || tag > max) return fehler('p-fehler', KW.MONATE[monat - 1] + ' hat nur ' + max + ' Tage.'); fehler('p-fehler', '');
      z.personen.push({ id: Date.now(), name, tag, monat, jahr }); $('p-name').value = $('p-tag').value = $('p-jahr').value = ''; $('p-name').focus(); akt = KW.monatsliste(z).findIndex(m => m.monat === monat); listen(); geaendert(); };
    $('termin-form').onsubmit = e => { e.preventDefault(); const d = $('t-datum').value, t = $('t-text').value.trim(), i = KW.monatsliste(z).findIndex(m => d.startsWith(KW.key(m.jahr, m.monat, 1).slice(0, 7))); if (i < 0) return fehler('t-fehler', 'Dieses Datum liegt nicht im Kalender. Er geht von ' + mname(0) + ' bis ' + mname(11) + '.'); if (!t) return fehler('t-fehler', 'Schreib dazu, was an dem Tag ist.'); fehler('t-fehler', ''); z.termine.push({ id: Date.now(), datum: d, text: t }); $('t-text').value = ''; akt = i; listen(); geaendert(); };
    $('personen').onclick = e => { const b = e.target.closest('[data-p]'); if (b) { z.personen = z.personen.filter(p => String(p.id) !== b.dataset.p); listen(); geaendert(); } };
    $('termine').onclick = e => { const b = e.target.closest('[data-t]'); if (b) { z.termine = z.termine.filter(p => String(p.id) !== b.dataset.t); listen(); geaendert(); } };
    $('land').onchange = e => { z.land = e.target.value; listen(); geaendert(); };
    $('gruppen').onchange = e => { const t = e.target; if (t.dataset.gruppe) { z.gruppen[t.dataset.gruppe] = t.checked; const g = t.dataset.gruppe; listen(); document.querySelector(`[data-gruppe="${g}"]`).focus(); } else if (t.dataset.tag) z.aus = t.checked ? z.aus.filter(a => a !== t.dataset.tag) : [...z.aus, t.dataset.tag]; else if (t.id === 'mond') { z.mond = +t.value; listen(); } geaendert(); };
    // Drucken
    alle('[name=format]').forEach(r => r.onchange = pruefung);
    const ausgabe = async (art) => { const k = [$('pdf'), $('jpg')]; k.forEach(b => b.disabled = true); $('balken').hidden = false; const m = i => { $('balken').value = i; $('druck-meldung').textContent = 'Seite ' + (i + 1) + ' von 12 wird gesetzt'; }, f = document.querySelector('[name=format]:checked').value, bs = $('beschnitt').checked ? 3 : 0;
      try { const o = { zustand: JSON.parse(JSON.stringify(z)), eintraege: E, laden: hole }, blob = art === 'pdf' ? await KW.pdf(o, f, bs, m) : await KW.zip(o, m), a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = 'Kalender-' + z.startJahr + (art === 'pdf' ? '-' + f.toUpperCase() + (bs ? '-Beschnitt' : '') + '.pdf' : '-Seiten.zip'); document.body.append(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(a.href), 60000); $('druck-meldung').textContent = 'Fertig. Die Datei liegt in deinen Downloads (' + (blob.size / 1048576).toFixed(1).replace('.', ',') + ' MB).'; }
      catch (e) { console.error(e); $('druck-meldung').textContent = 'Die Datei konnte nicht erstellt werden. Schließe andere Tabs und versuche es noch einmal, oder wähle A4.'; } finally { k.forEach(b => b.disabled = false); $('balken').hidden = true; zeichne(); } };
    $('pdf').onclick = () => ausgabe('pdf'); $('jpg').onclick = () => ausgabe('zip');
    let sicher = 0; $('loeschen').onclick = async e => { if (!sicher) { e.target.textContent = 'Wirklich alles löschen? Noch einmal drücken'; sicher = setTimeout(() => { sicher = 0; e.target.textContent = 'Diesen Kalender löschen'; }, 5000); return; } clearTimeout(sicher); sicher = 0; e.target.textContent = 'Diesen Kalender löschen'; clearTimeout(uhr); for (const m of z.monate) for (const b of m.bilder) await weg(b.id); await weg('zustand'); klein.clear(); z = neu(); akt = 0; wahl = null; status('Kalender gelöscht'); melde(''); werkstatt('stil'); };
    // Dateien auf die Seite ziehen
    let tief = 0; const hat = e => e.dataTransfer && [...e.dataTransfer.types].includes('Files');
    addEventListener('dragenter', e => { if (hat(e)) { tief++; document.body.classList.add('zieht'); } }); addEventListener('dragleave', e => { if (hat(e) && --tief <= 0) { tief = 0; document.body.classList.remove('zieht'); } }); addEventListener('dragover', e => { if (hat(e)) e.preventDefault(); });
    addEventListener('drop', e => { if (!hat(e)) return; e.preventDefault(); tief = 0; document.body.classList.remove('zieht'); const f = [...e.dataTransfer.files], s = $('werkstatt').hidden; werkstatt('bilder'); aufnehmen(f, s || f.length > 1); });
    let gr; addEventListener('resize', () => { clearTimeout(gr); gr = setTimeout(zeichne, 150); });
    // Beispielkalender
    let bi = 2; const ruhig = matchMedia('(prefers-reduced-motion: reduce)'); const zeig = async n => { const im = $('bsp-bild'), vor = n > bi; bi = (n + 12) % 12; const q = 'beispiel/' + String(bi + 1).padStart(2, '0') + '.webp', p = new Image(); p.src = q; try { await p.decode(); } catch (e) {} if (!ruhig.matches && im.animate) { const alt = im.cloneNode(); alt.removeAttribute('id'); alt.alt = ''; alt.style.cssText = 'position:absolute;inset:0;backface-visibility:hidden'; im.after(alt); im.src = q; const a = alt.animate(vor ? [{ transform: 'none' }, { transform: 'rotateX(95deg)' }] : [{ opacity: 1 }, { opacity: 0 }], { duration: vor ? 480 : 200, easing: 'ease-in' }); a.onfinish = () => alt.remove(); } else im.src = q; im.alt = 'Beispielkalender, Seite ' + KW.MONATE[bi]; $('bsp-name').textContent = 'Beispiel: ' + KW.MONATE[bi]; };
    $('bsp-vor').onclick = () => zeig(bi + 1); $('bsp-zurueck').onclick = () => zeig(bi - 1); $('bsp-bild').onclick = () => zeig(bi + 1);
  }
  function startknoepfe() { const da = z.monate.some(m => m.bilder.length || m.titel) || z.personen.length || z.termine.length; $('weiter').hidden = !da; alle('[for=viele-start], #leer').forEach(e => e.hidden = !!da); }
  (async () => {
    verbinde(); await oeffnen(); const alt = await lies('zustand').catch(() => null); if (alt && alt.monate && alt.monate.length === 12) { z = Object.assign(neu(), alt); z.gruppen = Object.assign(neu().gruppen, alt.gruppen); }
    startknoepfe(); await KW.schriften().catch(() => {});
    for (const m of z.monate) for (const b of m.bilder) await vorschaubild(b.id);
    alles();
    window.KWApp = { einlesen, hole, klein, stand: () => z, setze: n => { z = n; akt = 0; alles(); } };
  })();
})();
