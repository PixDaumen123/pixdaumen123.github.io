// Druckdateien schreiben: PDF (300 dpi, optional 3 mm Beschnitt) und ZIP mit JPG-Seiten
(function () {
  const KW = window.KW, enc = new TextEncoder(), PT = 72 / 25.4;
  const MASS = { a4: [210, 297], a3: [297, 420] };
  const alsJpg = cv => new Promise((ok, nein) => cv.toBlob(async b => b ? ok(new Uint8Array(await b.arrayBuffer())) : nein(new Error('Bild konnte nicht erzeugt werden')), 'image/jpeg', .92));
  const pause = () => new Promise(r => setTimeout(r, 0));
  // Rendert eine Seite in Streifen (große Flächen überfordern sonst Handys)
  async function streifen(o, i, format, beschnitt, anzahl) {
    const [bm, hm] = MASS[format], mm = bm / KW.W, dpi = o.dpi || 300, px = mm / 25.4 * dpi, B = beschnitt / mm;
    const w = Math.round((bm + 2 * beschnitt) / 25.4 * dpi), h = Math.round((hm + 2 * beschnitt) / 25.4 * dpi), r = [], sh = Math.ceil(h / anzahl), M = o.zustand.monate[i];
    const quellen = {}; for (const b of M.bilder) quellen[b.id] = await o.laden(b.id);
    KW.bildspeicher.clear();
    for (let y = 0; y < h; y += sh) {
      const cv = document.createElement('canvas'); cv.width = w; cv.height = Math.min(sh, h - y); const c = cv.getContext('2d');
      c.setTransform(px, 0, 0, px * (h / (px * (KW.H + 2 * B))), B * px, B * px - y);
      KW.seite({ c, zustand: o.zustand, monat: i, eintraege: o.eintraege, bilder: id => quellen[id], px: Math.min(px, 3.2), beschnitt: B });
      const daten = await alsJpg(cv); if (daten[6] === 74 && daten[7] === 70) { daten[13] = 1; daten[14] = daten[16] = dpi >> 8; daten[15] = daten[17] = dpi & 255; } // Auflösung in der Datei vermerken
      r.push({ w, h: cv.height, daten }); cv.width = cv.height = 0; await pause();
    }
    KW.bildspeicher.clear(); Object.values(quellen).forEach(q => q && q.close && q.close());
    return { w, h, teile: r };
  }
  async function pdf(o, format, beschnitt, melden) {
    const teile = [], pos = []; let len = 0, nr = 0;
    const roh = d => { const b = typeof d === 'string' ? enc.encode(d) : d; teile.push(b); len += b.length; };
    const obj = (n, kopf, strom) => { pos[n] = len; roh(n + ' 0 obj\n'); if (strom) { roh('<<' + kopf + '/Length ' + strom.length + '>>\nstream\n'); roh(strom); roh('\nendstream\nendobj\n'); } else roh(kopf + '\nendobj\n'); };
    roh('%PDF-1.4\n'); roh(new Uint8Array([37, 226, 227, 207, 211, 10])); nr = 3;
    const [bm, hm] = MASS[format], bw = (bm + 2 * beschnitt) * PT, bh = (hm + 2 * beschnitt) * PT, t = beschnitt * PT, f = x => x.toFixed(3), seiten = [];
    for (let i = 0; i < 12; i++) {
      melden(i); await pause();
      const s = await streifen(o, i, format, beschnitt, format === 'a3' ? 2 : 1), ids = []; let y = 0, inhalt = '';
      for (const q of s.teile) { const n = ++nr; ids.push(n); obj(n, '/Type/XObject/Subtype/Image/Width ' + q.w + '/Height ' + q.h + '/ColorSpace/DeviceRGB/BitsPerComponent 8/Filter/DCTDecode', q.daten); const hh = q.h / s.h * bh; y += hh; inhalt += 'q ' + f(bw) + ' 0 0 ' + f(hh) + ' 0 ' + f(bh - y) + ' cm /B' + n + ' Do Q\n'; }
      const ci = ++nr; obj(ci, '', enc.encode(inhalt)); const p = ++nr; seiten.push(p);
      obj(p, '<</Type/Page/Parent 2 0 R/MediaBox[0 0 ' + f(bw) + ' ' + f(bh) + ']/BleedBox[0 0 ' + f(bw) + ' ' + f(bh) + ']/TrimBox[' + [t, t, bw - t, bh - t].map(f).join(' ') + ']/Resources<</XObject<<' + ids.map(n => '/B' + n + ' ' + n + ' 0 R').join('') + '>>>>/Contents ' + ci + ' 0 R>>');
    }
    obj(1, '<</Type/Catalog/Pages 2 0 R>>'); obj(2, '<</Type/Pages/Count 12/Kids[' + seiten.map(p => p + ' 0 R').join(' ') + ']>>'); obj(3, '<</Title(Kalender)/Creator(Kalender-Werkstatt)>>');
    const x = len; let tab = 'xref\n0 ' + (nr + 1) + '\n0000000000 65535 f \n'; for (let n = 1; n <= nr; n++) tab += String(pos[n]).padStart(10, '0') + ' 00000 n \n';
    roh(tab + 'trailer\n<</Size ' + (nr + 1) + '/Root 1 0 R/Info 3 0 R>>\nstartxref\n' + x + '\n%%EOF'); return new Blob(teile, { type: 'application/pdf' });
  }
  const CRC = Uint32Array.from({ length: 256 }, (_, n) => { for (let k = 0; k < 8; k++) n = n & 1 ? 0xEDB88320 ^ (n >>> 1) : n >>> 1; return n >>> 0; });
  const crc = d => { let c = -1; for (let i = 0; i < d.length; i++) c = CRC[(c ^ d[i]) & 255] ^ (c >>> 8); return (c ^ -1) >>> 0; };
  async function zip(o, melden) {
    const teile = [], ende = []; let pos = 0, el = 0; const mo = KW.monatsliste(o.zustand);
    for (let i = 0; i < 12; i++) {
      melden(i); await pause(); const d = (await streifen(o, i, 'a4', 0, 1)).teile[0].daten, n = enc.encode(String(i + 1).padStart(2, '0') + '-' + KW.MONATE[mo[i].monat - 1].replace('ä', 'ae') + '-' + mo[i].jahr + '.jpg'), s = crc(d);
      const k = (z) => { const v = new DataView(new ArrayBuffer(z ? 46 : 30)); let a = 0; const u4 = x => { v.setUint32(a, x, true); a += 4; }, u2 = x => { v.setUint16(a, x, true); a += 2; };
        u4(z ? 0x02014b50 : 0x04034b50); if (z) u2(20); u2(20); u2(0); u2(0); u2(0); u2(0x5C21); u4(s); u4(d.length); u4(d.length); u2(n.length); u2(0); if (z) { u2(0); u2(0); u2(0); u4(0); u4(pos); } return new Uint8Array(v.buffer); };
      ende.push(k(true), n); el += 46 + n.length; teile.push(k(false), n, d); pos += 30 + n.length + d.length;
    }
    const v = new DataView(new ArrayBuffer(22)); v.setUint32(0, 0x06054b50, true); v.setUint16(8, 12, true); v.setUint16(10, 12, true); v.setUint32(12, el, true); v.setUint32(16, pos, true);
    return new Blob([...teile, ...ende, v.buffer], { type: 'application/zip' });
  }
  window.KW = Object.assign(KW, { pdf, zip, MASS });
})();
