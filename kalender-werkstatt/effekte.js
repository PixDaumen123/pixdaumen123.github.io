// Druckeffekte: Vierfarbraster, Zweifarben-Linolschnitt, Holzstich. Rein rechnerisch auf dem Gerät.
(function () {
  function weich(src, w, h, s) { // dreifacher Kastenfilter, nähert Gauß an
    let r = Math.max(1, Math.round(Math.sqrt(s * s * 4 + 1) / 2)), a = src, b = new Float32Array(w * h);
    if (s < .8) return src.slice();
    a = src.slice();
    for (let n = 0; n < 3; n++) {
      const k = 1 / (2 * r + 1);
      for (let y = 0; y < h; y++) { const o = y * w; let t = a[o] * r; for (let i = 0; i < r; i++) t += a[o + Math.min(i, w - 1)];
        for (let x = 0; x < w; x++) { t += a[o + Math.min(x + r, w - 1)] ; b[o + x] = t * k; t -= a[o + Math.max(x - r, 0)]; } }
      for (let x = 0; x < w; x++) { let t = b[x] * r; for (let i = 0; i < r; i++) t += b[Math.min(i, h - 1) * w + x];
        for (let y = 0; y < h; y++) { t += b[Math.min(y + r, h - 1) * w + x]; a[y * w + x] = t * k; t -= b[Math.max(y - r, 0) * w + x]; } }
    }
    return a;
  }
  const kl = v => v < 0 ? 0 : v > 1 ? 1 : v;
  function grau(d, n, gamma) {
    const g = new Float32Array(n), hist = new Uint32Array(256);
    for (let i = 0; i < n; i++) { const v = (d[i*4] * .299 + d[i*4+1] * .587 + d[i*4+2] * .114); g[i] = v; hist[v | 0]++; }
    let lo = 0, hi = 255, t = 0; while (lo < 100 && (t += hist[lo]) < n * .01) lo++; t = 0; while (hi > 150 && (t += hist[hi]) < n * .01) hi--;
    for (let i = 0; i < n; i++) g[i] = Math.pow(kl((g[i] - lo) / (hi - lo)), gamma);
    return g;
  }
  function kontur(g, w, h, s, p, eps) { // Linien: 1 = Druckfarbe
    const a = weich(g, w, h, s), b = weich(g, w, h, s * 1.6), n = w * h; let r = new Float32Array(n);
    for (let i = 0; i < n; i++) { const d = (1 + p) * a[i] - p * b[i]; r[i] = d >= eps ? 0 : kl(-Math.tanh(14 * (d - eps))); }
    r = weich(r, w, h, Math.max(.8, s * .35)); for (let i = 0; i < n; i++) r[i] = kl((r[i] - .5) * 3 + .5);
    return r;
  }
  function kanaele(d, n, w, h, s) { const c = [0,1,2].map(k => { const a = new Float32Array(n); for (let i = 0; i < n; i++) a[i] = d[i*4+k] / 255; return weich(a, w, h, s); }); return c; }
  function punkt(t, x, y, p, cos, sin) { // Rasterpunkt mit Deckung t
    if (t < .04) return 0; if (t > .9) return 1;
    let u = (x * cos + y * sin) / p, v = (y * cos - x * sin) / p; u -= Math.round(u); v -= Math.round(v);
    return kl(Math.sqrt(t / Math.PI) * p - Math.sqrt(u * u + v * v) * p + .5);
  }
  const stufe = t => t < .12 ? 0 : t < .36 ? .25 : t < .7 ? .5 : 1;
  function zufall(seed) { return () => (seed = (seed * 16807) % 2147483647) / 2147483647; }
  function druck(img, art, m) { // m = Pixel pro Layouteinheit
    const w = img.width, h = img.height, n = w * h, d = img.data;
    const farbe = (i, r, g, b) => { d[i*4] = r * 255; d[i*4+1] = g * 255; d[i*4+2] = b * 255; };
    if (art === 'heft') {
      const L = kontur(grau(d, n, .72), w, h, 1.25 * m, 20, .38), [R, G, B] = kanaele(d, n, w, h, 1.4 * m), p = 5 * m;
      const w1 = [1, 0], w2 = [Math.cos(1.309), Math.sin(1.309)], w3 = [Math.cos(.262), Math.sin(.262)];
      for (let y = 0, i = 0; y < h; y++) for (let x = 0; x < w; x++, i++) {
        const mx = Math.max(R[i], G[i], B[i]), mn = Math.min(R[i], G[i], B[i]), sat = mx > 0 ? (mx - mn) / mx : 0;
        const V = Math.min(1, mx * 1.35 + .1), S = Math.min(1, sat * 1.6), f = c => 1 - V * (1 - S * (mx > mn ? (mx - c) / (mx - mn) : 0));
        let c = f(R[i]), a = f(G[i]), e = f(B[i]);
        if (sat < .22 && mx < .8) c = Math.max(c, .3 + (.8 - mx) * .5); // neutrale Schatten kühl drucken
        const C = punkt(stufe(c), x, y, p, w3[0], w3[1]), M = punkt(stufe(a), x - m, y, p, w2[0], w2[1]), Y = punkt(stufe(e), x, y, p, w1[0], w1[1]), k = L[i];
        farbe(i, .98 * (1 - C) * (1 - M * .09) * (1 - k * .91), .973 * (1 - Y * .13) * (1 - M * .92) * (1 - C * .41) * (1 - k * .92), .94 * (1 - Y) * (1 - M * .65) * (1 - C * .2) * (1 - k * .9));
      }
    } else if (art === 'plakat') {
      const g = grau(d, n, .8), r = zufall(7), a = new Float32Array(n), W = w, l = Math.round(10 * m);
      for (let y = 0; y < h; y++) { const z = Float32Array.from({ length: Math.ceil(w / l) + 3 }, () => r() - .5), of = r() * l;
        for (let x = 0; x < w; x++) { const q = (x + of) / l, j = q | 0, f = q - j; a[y * w + x] = z[j] * (1 - f) + z[j + 1] * f; } }
      const spur = weich(a, w, h, .8 * m); let mx = 0; for (let i = 0; i < n; i += 97) mx = Math.max(mx, Math.abs(spur[i])); mx = mx || 1;
      const gg = new Float32Array(n), gy = weich(g, w, h, 2.2 * m); for (let i = 0; i < n; i++) gg[i] = kl(g[i] + spur[i] / mx * .07);
      const K = kontur(gg, w, h, 1.7 * m, 14, .40); let T = new Float32Array(n);
      for (let i = 0; i < n; i++) T[i] = gy[i] + spur[i] / mx * .13 < .66 ? 1 : 0; T = weich(T, w, h, .8 * m);
      const vx = Math.round(2.5 * m), vy = Math.round(1.8 * m);
      for (let y = 0, i = 0; y < h; y++) for (let x = 0; x < w; x++, i++) {
        let t = kl((T[Math.min(h - 1, y + vy) * w + Math.max(0, x - vx)] - .5) * 3 + .5), k = K[i]; const q = r(); if (q > .985) t *= .35; if (q < .006) k *= .4;
        farbe(i, .953 * (1 - k), .953 * (1 - t * .64) * (1 - k * .74), .933 * (1 - t * .776) * (1 - k * .75));
      }
    } else if (art === 'bogen') {
      const g = grau(d, n, .8), L = kontur(g, w, h, .9 * m, 18, .30), gs = weich(g, w, h, 1.1 * m), form = weich(g, w, h, 8 * m), [R, G, B] = kanaele(d, n, w, h, 3 * m), p = 3 * m;
      const v = Math.round(1.6 * m);
      for (let y = 0, i = 0; y < h; y++) for (let x = 0; x < w; x++, i++) {
        const dk = kl((.84 - gs[i]) * 1.1); let k = 0;
        if (dk > .05) { let f = (y + form[i] * 30 * m + x * .18) / p; f = Math.abs(f - Math.round(f)) * 2; k = kl((Math.min(dk, .97) - f) * p / 2 + .5); }
        const d2 = Math.min(.8, (.3 - gs[i]) * 2.4); if (d2 > 0) { let f = (y - x * .8 + form[i] * 14 * m) / p; f = Math.abs(f - Math.round(f)) * 2; k = Math.max(k, kl((d2 - f) * p / 2 + .5)); }
        k = Math.max(k, L[i]);
        const j = Math.max(0, y - v) * w + Math.max(0, x - v); let a = R[j], b = G[j], c = B[j];
        const mx = Math.max(a, b, c, .01), l = .42 + .58 * Math.pow(mx, .5), z = q => { q = q / mx; const s = kl(1 - (1 - q) * 1.15); return l * s; }; // helle Lasur in der Fotofarbe
        farbe(i, .945 * (.25 + .75 * z(a)) * (1 - k * .85), .945 * (.25 + .75 * z(b)) * (1 - k * .87), .915 * (.25 + .75 * z(c)) * (1 - k * .84));
      }
    }
    return img;
  }
  window.KW = Object.assign(window.KW || {}, { druck });
})();
