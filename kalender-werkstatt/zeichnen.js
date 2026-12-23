// Zeichnet eine Kalenderseite. Vorschau und Druckdatei nutzen denselben Code.
(function () {
  const KW = window.KW, W = 794, H = 1123;
  const F = {
    bowlby: "'Bowlby One', 'Arial Black', sans-serif", shantell: "'Shantell Sans', 'Comic Sans MS', sans-serif", dela: "'Dela Gothic One', 'Arial Black', sans-serif",
    grotesk: "'Familjen Grotesk', Arial, sans-serif", fell: "'IM Fell Double Pica', Georgia, serif", fellgp: "'IM Fell Great Primer', Georgia, serif" };
  const FONTS = ['20px "Bowlby One"', '700 20px "Shantell Sans"', '20px "Dela Gothic One"', '700 20px "Familjen Grotesk"', '400 20px "Familjen Grotesk"', '20px "IM Fell Double Pica"', 'italic 20px "IM Fell Double Pica"', '20px "IM Fell Great Primer"'];
  const schriften = () => Promise.all(FONTS.map(f => document.fonts.load(f, 'März ğışİ')));
  const papier = { heft: '#E2E1DB', plakat: '#F3F3EE', bogen: '#F0F0E8' };

  function umbruch(c, text, breite) {
    const r = [];
    for (const abs of String(text).split('\n')) {
      let z = '';
      for (let wort of abs.split(/[ \t]+/).filter(Boolean)) {
        while (c.measureText(wort).width > breite && wort.length > 3) { // sehr lange Wörter trennen
          if (z) { r.push(z); z = ''; }
          let n = wort.length - 1; while (n > 2 && c.measureText(wort.slice(0, n) + '-').width > breite) n--;
          r.push(wort.slice(0, n) + '-'); wort = wort.slice(n);
        }
        const p = z ? z + ' ' + wort : wort;
        if (c.measureText(p).width <= breite) z = p; else { r.push(z); z = wort; }
      }
      r.push(z);
    }
    return r;
  }
  // Größte Schrift, mit der der Text in die Fläche passt; Zeilenumbruch nur zwischen Wörtern, solange möglich
  function einpassen(c, text, schrift, max, min, breite, hoehe, zh) {
    text = String(text).replace(/(\d\.) (?=Weihn|Tag|Advent)/g, '$1\u00a0'); // „1. Weihnachtstag“ zusammenhalten
    for (let s = max; ; s -= .5) {
      c.font = schrift.replace('#', s);
      const l = umbruch(c, text, breite), getrennt = l.some((z, i) => z.endsWith('-') && i < l.length - 1 && !String(text).includes(z));
      if ((l.length * s * zh <= hoehe && !getrennt) || s <= min) return { s, l: l.slice(0, Math.max(1, Math.floor(hoehe / (s * zh) + .01))) };
    }
  }
  function zeilen(c, l, x, y, lh) { l.forEach((z, i) => c.fillText(z, x, y + i * lh)); }

  // Bildflächen je Stil und Anzahl. Koordinaten in Layouteinheiten.
  function flaechen(stil, n, reihen, beschnitt) {
    const R = (x, y, w, h) => [[x, y], [x + w, y], [x + w, y + h], [x, y + h]];
    if (stil === 'heft') {
      const x = 34, y = 142, w = 726, h = reihen === 6 ? 490 : 534, g = 12;
      if (n <= 1) return [R(x, y, w, h)];
      if (n === 2) { const a = h * .5; return [[[x, y], [x + w, y], [x + w, y + a - 26], [x, y + a + 14]], [[x, y + a + 14 + g], [x + w, y + a - 26 + g], [x + w, y + h], [x, y + h]]]; }
      const a = n === 3 ? h * .562 : (h - g) / 2, o = [[[x, y], [x + 322, y], [x + 282, y + a], [x, y + a]], [[x + 334, y], [x + w, y], [x + w, y + a], [x + 294, y + a]]], u = y + a + g;
      if (n === 3) return [...o, R(x, u, w, h - a - g)];
      return [...o, [[x, u], [x + 432, u], [x + 392, y + h], [x, y + h]], [[x + 444, u], [x + w, u], [x + w, y + h], [x + 404, y + h]]];
    }
    if (stil === 'plakat') {
      const h = reihen === 6 ? 484 : 524, b = beschnitt, g = 5, w = W + 2 * b, t = h + b;
      if (n <= 1) return [R(-b, -b, w, t)];
      if (n === 2) return [R(-b, -b, w / 2 - g / 2, t), R(W / 2 + g / 2, -b, w / 2 - g / 2, t)];
      if (n === 3) return [R(-b, -b, w * .62, t), R(-b + w * .62 + g, -b, w * .38 - g, t / 2 - g / 2), R(-b + w * .62 + g, -b + t / 2 + g / 2, w * .38 - g, t / 2 - g / 2)];
      return [0, 1, 2, 3].map(i => R(-b + (i % 2) * (w / 2 + g / 2), -b + (i >> 1) * (t / 2 + g / 2), w / 2 - g / 2, t / 2 - g / 2));
    }
    const x = 44, w = 706, hw = 345;
    if (n <= 1) return [R(x, 138, w, 480)];
    if (n === 2) return [R(x, 138, hw, 478), R(x + 361, 138, hw, 478)];
    if (n === 3) return [R(x, 138, w, 206), R(x, 410, hw, 206), R(x + 361, 410, hw, 206)];
    return [R(x, 138, hw, 206), R(x + 361, 138, hw, 206), R(x, 410, hw, 206), R(x + 361, 410, hw, 206)];
  }
  const kasten = p => { const X = p.map(q => q[0]), Y = p.map(q => q[1]), x = Math.min(...X), y = Math.min(...Y); return { x, y, w: Math.max(...X) - x, h: Math.max(...Y) - y }; };
  const pfad = (c, p) => { c.beginPath(); p.forEach((q, i) => i ? c.lineTo(q[0], q[1]) : c.moveTo(q[0], q[1])); c.closePath(); };

  // Ausschnitt eines Fotos rechnen: b = { zoom, dx, dy, dreh, hell, effekt }
  const speicher = new Map();
  function ausschnitt(quelle, b, k, stil, px, schluessel) {
    const w = Math.max(2, Math.round(k.w * px)), h = Math.max(2, Math.round(k.h * px));
    const id = schluessel && [schluessel, w, h, b.zoom, b.dx, b.dy, b.dreh, b.hell, b.effekt ? stil : ''].join('|');
    if (id && speicher.has(id)) { const v = speicher.get(id); speicher.delete(id); speicher.set(id, v); return v; }
    const cv = document.createElement('canvas'); cv.width = w; cv.height = h;
    const c = cv.getContext('2d', { willReadFrequently: true }), quer = b.dreh % 180 !== 0, bw = quer ? quelle.height : quelle.width, bh = quer ? quelle.width : quelle.height;
    const s = Math.max(w / bw, h / bh) * b.zoom, mx = (bw * s - w) / 2, my = (bh * s - h) / 2;
    c.imageSmoothingQuality = 'high'; c.fillStyle = '#fff'; c.fillRect(0, 0, w, h);
    c.save(); c.translate(w / 2 + b.dx * mx, h / 2 + b.dy * my); c.rotate(b.dreh * Math.PI / 180); c.scale(s, s); c.drawImage(quelle, -quelle.width / 2, -quelle.height / 2); c.restore();
    if (b.hell || b.effekt) {
      const im = c.getImageData(0, 0, w, h);
      if (b.hell) { const g = Math.pow(2, -b.hell / 60), t = new Uint8ClampedArray(256).map((_, i) => 255 * Math.pow(i / 255, g)), d = im.data; for (let i = 0; i < d.length; i += 4) { d[i] = t[d[i]]; d[i+1] = t[d[i+1]]; d[i+2] = t[d[i+2]]; } }
      if (b.effekt) KW.druck(im, stil, px);
      c.putImageData(im, 0, 0);
    }
    if (id) { speicher.set(id, cv); while (speicher.size > 40) speicher.delete(speicher.keys().next().value); }
    return cv;
  }

  // Textkasten und Sprechblase im Comicstil
  function beschriftung(c, b, k, seite) {
    const blase = b.form === 'blase', max = Math.min(300, k.w * .74), fs = '700 #px ' + F.shantell;
    let { s, l } = einpassen(c, b.text, fs, 20, 11, max - (blase ? 40 : 24), Math.min(150, k.h * .55), 1.24);
    c.font = fs.replace('#', s); const tw = Math.max(...l.map(z => c.measureText(z).width)), th = l.length * s * 1.24;
    const w = blase ? tw * 1.2 + 44 : tw + 26, h = blase ? th * 1.3 + 26 : th + 16, ort = b.ort || (blase ? 'ur' : 'ul');
    let x = ort[1] === 'l' ? k.x - 8 : k.x + k.w - w + 8, y = ort[0] === 'o' ? k.y + (blase ? 10 : -9) : k.y + k.h - h + (blase ? -12 : 9);
    x = Math.max(18, Math.min(W - 18 - w, x)); if (seite.unten) y = Math.min(y, seite.unten - h);
    c.lineWidth = blase ? 4 : 3; c.strokeStyle = '#18141A'; c.lineJoin = 'round';
    if (blase) {
      const mx = x + w / 2, my = y + h / 2, r = ort[1] === 'r' ? -1 : 1, u = ort[0] === 'o' ? 1 : -1;
      const sx = mx + r * w * .30, tx = mx + r * (w * .42 + 14), ty = my + (u > 0 ? 1 : .55) * (h / 2 + (u > 0 ? 24 : 12)) ;
      const form = () => { c.beginPath(); const e = 3.2; for (let i = 0; i <= 72; i++) { const t = i / 72 * 2 * Math.PI, co = Math.cos(t), si = Math.sin(t); c.lineTo(mx + w / 2 * Math.sign(co) * Math.pow(Math.abs(co), 2 / e * 1.25), my + h / 2 * Math.sign(si) * Math.pow(Math.abs(si), 2 / e * 1.25)); } c.closePath(); };
      const zipfel = () => { c.beginPath(); c.moveTo(sx - 13, my + h * .28); c.quadraticCurveTo(sx + r * 6, ty - 8, tx, ty); c.quadraticCurveTo(sx + r * 30, ty - 14, sx + 13, my + h * .28); c.closePath(); };
      c.fillStyle = '#fff'; form(); c.stroke(); zipfel(); c.stroke(); form(); c.fill(); zipfel(); c.fill();
      c.fillStyle = '#18141A'; c.textAlign = 'center'; zeilen(c, l, mx, my - th / 2 + s * .92, s * 1.24); c.textAlign = 'left';
    } else {
      c.fillStyle = '#FFDE00'; c.beginPath(); c.rect(x, y, w, h); c.fill(); c.stroke();
      c.fillStyle = '#18141A'; zeilen(c, l, x + 13, y + 8 + s * .92, s * 1.24);
    }
  }
  function leer(c, p, k, stil, text) { // leere Bildfläche
    c.save(); pfad(c, p); c.clip(); c.fillStyle = stil === 'heft' ? '#FFDE00' : stil === 'plakat' ? '#FF5C39' : '#D9DAD0'; c.fillRect(k.x, k.y, k.w, k.h);
    if (stil !== 'bogen') { c.fillStyle = stil === 'heft' ? 'rgba(232,20,90,.35)' : 'rgba(0,66,64,.22)'; c.beginPath(); for (let j = 0, y = k.y; y < k.y + k.h + 9; y += 9, j++) for (let x = k.x + (j % 2) * 9; x < k.x + k.w + 9; x += 18) { c.moveTo(x + 3, y); c.arc(x, y, 3, 0, 7); } c.fill(); }
    if (text) { c.font = '700 21px ' + F.grotesk; c.textAlign = 'center'; const t = c.measureText(text).width; c.fillStyle = '#fff'; c.fillRect(k.x + k.w / 2 - t / 2 - 16, k.y + k.h / 2 - 22, t + 32, 44); c.fillStyle = '#18141A'; c.fillText(text, k.x + k.w / 2, k.y + k.h / 2 + 7); c.textAlign = 'left'; }
    c.restore();
  }

  /* o: { c, zustand, monat (Index 0-11), eintraege, bilder: id => Bildquelle, px, beschnitt, hinweis, cache } – c ist bereits auf Layouteinheiten skaliert */
  function seite(o) {
    const { c, zustand: z, monat: i, eintraege: E, px, beschnitt: B = 0 } = o, { jahr, monat } = KW.monatsliste(z)[i], M = z.monate[i], stil = z.stil;
    const erster = KW.wtag(KW.key(jahr, monat, 1)), tage = new Date(Date.UTC(jahr, monat, 0)).getUTCDate(), reihen = Math.ceil((erster + tage) / 7), name = KW.MONATE[monat - 1];
    const L = M.bilder.filter(b => o.bilder(b.id)).slice(0, 4), P = flaechen(stil, L.length, reihen, B), kaesten = P.map(kasten);
    c.fillStyle = papier[stil]; c.fillRect(-B, -B, W + 2 * B, H + 2 * B); c.textBaseline = 'alphabetic'; c.textAlign = 'left';
    P.forEach((p, n) => {
      const k = kaesten[n], b = L[n];
      if (!b) return leer(c, p, k, stil, o.hinweis ? 'Hier kommt dein Bild hin' : '');
      c.save(); pfad(c, p); c.clip(); c.imageSmoothingQuality = 'high'; c.drawImage(ausschnitt(o.bilder(b.id), b, k, stil, px, o.cache !== false && b.id), k.x, k.y, k.w, k.h); c.restore();
    });
    const rot = d => (erster + d - 1) % 7 === 6 || (E[KW.key(jahr, monat, d)] || []).some(e => e.art === 'frei');
    ({ heft, plakat, bogen })[stil]();

    function heft() {
      const K = '#18141A', RO = '#C40F48';
      P.forEach(p => { pfad(c, p); c.strokeStyle = K; c.lineWidth = 5; c.lineJoin = 'miter'; c.stroke(); });
      const titel = (M.titel || '').trim(); c.font = '106px ' + F.bowlby; const g = Math.min(106, 106 * (titel ? 400 : 560) / c.measureText(name).width);
      c.save(); c.translate(38, 123); c.rotate(-2 * Math.PI / 180); c.font = g + 'px ' + F.bowlby; c.lineJoin = 'round'; c.lineWidth = 10;
      c.fillStyle = c.strokeStyle = '#E8145A'; c.strokeText(name, 6, 6); c.fillText(name, 6, 6); c.strokeStyle = K; c.strokeText(name, 0, 0); c.fillStyle = '#FFDE00'; c.fillText(name, 0, 0); c.restore();
      c.fillStyle = K; c.textAlign = 'right';
      if (titel) { const t = einpassen(c, titel, '#px ' + (/[\u0100-\u024f]/.test(titel) ? F.dela : F.bowlby), 30, 13, 290, 70, 1.16), y0 = t.l.length > 1 ? 50 : 72; zeilen(c, t.l, 760, y0, t.s * 1.16); c.font = '700 19px ' + F.shantell; c.fillText(String(jahr), 760, y0 + (t.l.length - 1) * t.s * 1.16 + 29); }
      else { c.font = '40px ' + F.bowlby; c.fillText(String(jahr), 760, 108); }
      c.textAlign = 'left';
      L.forEach((b, n) => { if ((b.text || '').trim()) beschriftung(c, b, kaesten[n], { unten: (reihen === 6 ? 632 : 676) + 19 }); });
      const x0 = 34, cw = 726 / 7, y0 = reihen === 6 ? 696 : 740, ch = Math.min(82, (1083 - y0) / reihen);
      ['Montag','Dienstag','Mittwoch','Donnerstag','Freitag','Samstag','Sonntag'].forEach((t, n) => { c.font = '700 16.5px ' + F.shantell; c.textAlign = 'center'; c.fillStyle = n === 6 ? RO : K; c.fillText(t, x0 + (n + .5) * cw, y0 - 12); }); c.textAlign = 'left';
      for (let d = 1; d <= tage; d++) {
        const q = erster + d - 1, x = x0 + (q % 7) * cw, y = y0 + Math.floor(q / 7) * ch, e = E[KW.key(jahr, monat, d)] || [], eigen = e.some(a => a.art === 'eigen'), frei = e.some(a => a.art === 'frei'), voll = frei && !eigen;
        c.fillStyle = eigen ? '#FFDE00' : frei ? '#E8145A' : e.length ? '#BFE3EE' : '#FBFAF5'; c.fillRect(x, y, cw, ch); c.strokeStyle = K; c.lineWidth = 3; c.strokeRect(x, y, cw, ch);
        c.fillStyle = voll ? '#fff' : rot(d) ? RO : K; c.font = '24px ' + F.bowlby; c.fillText(String(d), x + 6, y + 25);
        if (e.length) { c.fillStyle = voll ? '#fff' : K; const t = einpassen(c, e.map(a => a.text).join('\n'), '700 #px ' + F.shantell, 13.5, 7.5, cw - 11, ch - 31, 1.08); zeilen(c, t.l, x + 6, y + 29 + t.s * .95, t.s * 1.08); }
      }
    }
    function plakat() {
      const G = '#004240', O = '#FF5C39', bh = reihen === 6 ? 484 : 524;
      if (L.length < 2) { // unregelmäßige Unterkante des Druckstocks
        c.fillStyle = papier.plakat; c.beginPath(); c.moveTo(-B, bh + 2); [[0,-4],[60,-3],[160,-6],[300,-3],[455,-7],[610,-2],[690,-5],[794,-1]].forEach(q => c.lineTo(q[0], bh + q[1])); c.lineTo(W + B, bh + 2); c.fill(); }
      const y1 = bh + 196; c.font = '236px ' + F.dela; const mb = c.measureText(name), hoch = mb.actualBoundingBoxAscent, tief = Math.max(0, mb.actualBoundingBoxDescent - 10);
      const f = Math.min(1, 716 / (mb.actualBoundingBoxLeft + mb.actualBoundingBoxRight), 192 / (hoch + tief)); c.font = 236 * f + 'px ' + F.dela; c.fillStyle = O;
      c.fillText(name, 40 + mb.actualBoundingBoxLeft * f, y1 + 8 - tief * f - (192 - (hoch + tief) * f) / 2);
      c.fillStyle = G; c.textAlign = 'right'; c.font = '31px ' + F.dela; c.fillText(String(jahr), 754, y1 + 50); c.textAlign = 'left';
      const text = L.map(b => (b.text || '').trim()).filter(Boolean).join('  '), titel = (M.titel || '').trim();
      if (titel || text) { const gr = titel || text, t = einpassen(c, gr, '700 #px ' + F.grotesk, 31, 15, 545, titel && text ? 36 : 72, 1.1); zeilen(c, t.l, 40, y1 + 48, t.s * 1.1);
        if (titel && text) { const u = einpassen(c, text, '400 #px ' + F.grotesk, 18, 10, 545, 42, 1.16); zeilen(c, u.l, 40, y1 + 48 + 24, u.s * 1.16); } }
      const y0 = y1 + 122, rh = (1098 - y0) / reihen, cw = 714 / 7;
      ['Mo','Di','Mi','Do','Fr','Sa','So'].forEach((t, n) => { c.font = '700 16px ' + F.grotesk; c.fillStyle = G; c.fillText(t, 40 + n * cw, y0 - 8); });
      for (let d = 1; d <= tage; d++) {
        const q = erster + d - 1, x = 40 + (q % 7) * cw, y = y0 + Math.floor(q / 7) * rh, e = E[KW.key(jahr, monat, d)] || [];
        c.font = '26px ' + F.dela; c.fillStyle = rot(d) ? O : G; c.fillText(String(d), x - 1, y + 21);
        if (e.length) { c.fillStyle = G; const t = einpassen(c, e.map(a => a.text).join('\n'), '700 #px ' + F.grotesk, 12.5, 7.5, cw - 8, rh - 27, 1.02); zeilen(c, t.l, x, y + 23.5 + t.s * .9, t.s * 1.02); }
      }
    }
    function bogen() {
      const T = '#26222A', RO = '#A32A24';
      kaesten.forEach(k => { c.strokeStyle = T; c.lineWidth = 2; c.strokeRect(k.x + 1, k.y + 1, k.w - 2, k.h - 2); });
      c.font = '98px ' + F.fellgp; c.fillStyle = RO; c.fillText(name, 44, 108); const nb = c.measureText(name).width;
      c.fillStyle = T; c.textAlign = 'right'; const titel = (M.titel || '').trim();
      if (titel) { const t = einpassen(c, titel, '#px ' + F.fell, 27, 14, 706 - nb - 30, 62, 1.12), y0 = t.l.length > 1 ? 52 : 73; zeilen(c, t.l, 750, y0, t.s * 1.12); c.font = '20px ' + F.fell; c.fillText(String(jahr), 750, y0 + (t.l.length - 1) * t.s * 1.12 + 32); }
      else { c.font = '40px ' + F.fell; c.fillText(String(jahr), 750, 106); }
      c.textAlign = 'left';
      L.forEach((b, n) => { const k = kaesten[n]; if ((b.text || '').trim()) { const t = einpassen(c, b.text.trim(), '#px ' + F.fell, 20, 11, k.w, 48, 1.16); c.fillStyle = T; zeilen(c, t.l, k.x, k.y + k.h + 6 + t.s * .9, t.s * 1.16); } });
      const y0 = 686, rh = 25.2, tn = ['Montag','Dienstag','Mittwoch','Donnerstag','Freitag','Samstag','Sonntag'];
      for (let d = 1; d <= tage; d++) {
        const s = d > 16, x = s ? 405 : 44, y = y0 + (s ? d - 17 : d - 1) * rh, w = (erster + d - 1) % 7, e = E[KW.key(jahr, monat, d)] || [];
        c.strokeStyle = w === 6 ? T : '#A9A79F'; c.lineWidth = 1; c.beginPath(); c.moveTo(x, y + rh); c.lineTo(x + 345, y + rh); c.stroke();
        c.fillStyle = rot(d) ? RO : T; c.textAlign = 'right'; c.font = '21px ' + F.fell; c.fillText(String(d), x + 31, y + 18.5); c.textAlign = 'left'; c.font = '17px ' + F.fell; c.fillText(tn[w], x + 43, y + 18.5);
        if (e.length) { const t = einpassen(c, e.map(a => a.text).join(', '), 'italic #px ' + F.fell, 18, 8, 208, 24, 1.05); zeilen(c, t.l, x + 137, y + (t.l.length > 1 ? 4 + t.s * .8 : 18.5), t.s * 1.05); }
      }
    }
  }
  window.KW = Object.assign(KW, { W, H, seite, flaechen, kasten, ausschnitt, schriften, papier, bildspeicher: speicher });
})();
