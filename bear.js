// Photo teddy: a sculpted relief generated from a transparent cut-out.
import { cv, free } from './canvas.js';
import { CW } from './stage.js';

function buildBear(bearImg, book, invalidate) {
  const T = window.THREE;
  const W0 = bearImg.width, H0 = bearImg.height, w = W0 >> 1, h = H0 >> 1, [ac, ag] = cv(w, h);
  ag.drawImage(bearImg, 0, 0, w, h);
  const al = ag.getImageData(0, 0, w, h).data, d = new Float32Array(w * h);
  free(ac);
  // distance from the edge of the cut-out
  for (let i = 0; i < w * h; i++) d[i] = al[i * 4 + 3] > 128 ? 1e4 : 0;
  const relax = (i, j, c) => { if (d[j] + c < d[i]) d[i] = d[j] + c; };
  for (let y = 1; y < h - 1; y++) for (let x = 1; x < w - 1; x++) { const i = y * w + x; relax(i, i - 1, 1); relax(i, i - w, 1); relax(i, i - w - 1, 1.41); relax(i, i - w + 1, 1.41); }
  for (let y = h - 2; y > 0; y--) for (let x = w - 2; x > 0; x--) { const i = y * w + x; relax(i, i + 1, 1); relax(i, i + w, 1); relax(i, i + w + 1, 1.41); relax(i, i + w - 1, 1.41); }
  // extra volume (photo coordinates): head, muzzle, belly, legs
  const domes = [[350, 175, 200, 170, .35], [352, 275, 110, 90, .3], [350, 545, 165, 170, .2], [240, 725, 100, 115, .35], [477, 725, 100, 115, .35]];
  let hm = Float32Array.from(d, (v, i) => {
    const t = Math.min(1, v / 48), X = i % w * 2, Y = (i / w | 0) * 2;
    let z = Math.sqrt(1 - (1 - t) * (1 - t));
    for (const [cx, cy, rx, ry, a] of domes) { const q = 1 - ((X - cx) / rx) ** 2 - ((Y - cy) / ry) ** 2; if (q > 0) z += a * Math.sqrt(q) * t; }
    return z / 1.65;
  });
  for (let n = 0; n < 6; n++) { // blur
    const s = hm, o = new Float32Array(w * h), step = n % 2 ? w : 1;
    for (let i = 0; i < w * h; i++) { let t = 0; for (let k = -4; k <= 4; k++) t += s[i + k * step] || 0; o[i] = t / 9; }
    hm = o;
  }
  const [hc, hg] = cv(w, h), hd = hg.createImageData(w, h);
  for (let i = 0; i < hm.length; i++) { const c = Math.min(255, hm[i] * 255), j = i * 4; hd.data[j] = hd.data[j + 1] = hd.data[j + 2] = c; hd.data[j + 3] = 255; }
  hg.putImageData(hd, 0, 0);
  const read = c => { const [a, g] = cv(W0, H0); g.drawImage(c, 0, 0, W0, H0); const data = g.getImageData(0, 0, W0, H0).data; free(a); return data; };
  const P = read(bearImg), F = read(hc), lum = new Float32Array(W0 * H0);
  for (let i = 0; i < lum.length; i++) lum[i] = P[i * 4 + 3] > 20 ? (P[i * 4] * .3 + P[i * 4 + 1] * .59 + P[i * 4 + 2] * .11) / 255 : .5;
  const [nc, ng] = cv(W0, H0), nd = ng.createImageData(W0, H0), out = nd.data;
  for (let i = 0; i < lum.length; i++) {
    const l = i % W0 ? i - 1 : i, r = (i + 1) % W0 ? i + 1 : i, u = i >= W0 ? i - W0 : i, n = i + W0 < lum.length ? i + W0 : i;
    const x = (F[l * 4] - F[r * 4]) / 255 * 14 + (lum[l] - lum[r]) * 1.6, y = (F[n * 4] - F[u * 4]) / 255 * 14 + (lum[n] - lum[u]) * 1.6, m = Math.hypot(x, y, 1), j = i * 4;
    out[j] = 128 + 127 * x / m; out[j + 1] = 128 + 127 * y / m; out[j + 2] = 128 + 127 / m; out[j + 3] = 255;
  }
  ng.putImageData(nd, 0, 0);

  const smooth = t => { t.magFilter = T.LinearFilter; return book.linear(t); };
  const photoTex = smooth(book.tex(bearImg, 1));
  const BH = 3.1, BW = BH * W0 / H0;
  const relief = new T.Mesh(new T.PlaneGeometry(BW, BH, 96, 96), new T.MeshStandardMaterial({
    map: photoTex, color: '#8c8c8c', emissive: '#ffffff', emissiveMap: photoTex, emissiveIntensity: .36,
    transparent: true, alphaTest: .08, toneMapped: false, roughness: .88, envMapIntensity: .2,
    displacementMap: smooth(book.tex(hc)), displacementScale: .045, normalMap: smooth(book.tex(nc)),
  }));
  relief.position.set(CW / 2, 0, .335);
  const [sc, sg] = cv(W0 + 120, H0 + 120); // soft contact shadow
  sg.shadowColor = '#000'; sg.shadowBlur = 28; sg.shadowOffsetX = 3000; sg.drawImage(bearImg, 60 - 3000, 60);
  const shadow = new T.Mesh(new T.PlaneGeometry(BW * (W0 + 120) / W0, BH * (H0 + 120) / H0), new T.MeshBasicMaterial({ map: book.tex(sc), transparent: true, opacity: .45, depthWrite: false }));
  shadow.position.set(CW / 2 + .045, -.055, .329);
  book.hinge.add(shadow, relief);
  invalidate();
}

/** ./teddy.webp first; the small copy in assets/ if it is missing or unreadable. */
export function loadBear(book, invalidate, sources = ['./teddy.webp', './assets/teddy-fallback.webp']) {
  const [src, ...rest] = sources;
  if (!src) return;
  const next = () => loadBear(book, invalidate, rest);
  const img = new Image();
  img.onload = () => {
    const [c, g] = cv(709, 849), k = Math.min(709 / img.width, 849 / img.height), w = img.width * k, h = img.height * k;
    g.drawImage(img, (709 - w) / 2, (849 - h) / 2, w, h);
    try { g.getImageData(0, 0, 1, 1); } catch { next(); return; }
    buildBear(c, book, invalidate);
  };
  img.onerror = next;
  img.src = src;
}
