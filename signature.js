// "tayara" signature: embroidered on the spine and debossed on the last page.
import { cv, free } from './canvas.js';
import { PI, W, H } from './stage.js';

// ink mask cropped to the strokes (works with a transparent or a white background)
function inkMask(img) {
  const w = 1024, h = Math.round(w * img.height / img.width), [c, g] = cv(w, h);
  g.drawImage(img, 0, 0, w, h);
  const d = g.getImageData(0, 0, w, h), p = d.data;
  let x0 = w, y0 = h, x1 = 0, y1 = 0;
  for (let i = 0; i < w * h; i++) {
    const j = i * 4, lum = p[j] * .3 + p[j + 1] * .59 + p[j + 2] * .11;
    let a = p[j + 3] * Math.min(1, (255 - lum) / 120);
    if (a < 30) a = 0;
    p[j] = p[j + 1] = p[j + 2] = 255; p[j + 3] = a;
    if (a) { const x = i % w, y = i / w | 0; x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = Math.max(y1, y); }
  }
  if (x1 <= x0 || y1 <= y0) throw new Error('signature has no visible strokes');
  g.putImageData(d, 0, 0);
  const [o, og] = cv(x1 - x0 + 1, y1 - y0 + 1);
  og.drawImage(c, x0, y0, o.width, o.height, 0, 0, o.width, o.height);
  free(c);
  return o;
}
const tint = (m, color) => {
  const [c, g] = cv(m.width, m.height);
  g.drawImage(m, 0, 0); g.globalCompositeOperation = 'source-in'; g.fillStyle = color; g.fillRect(0, 0, c.width, c.height);
  return c;
};
const soften = (c, n) => {
  let a = c;
  for (const k of [n, n / 2]) {
    const [b, g] = cv(c.width, c.height);
    g.globalAlpha = 1 / 9; g.globalCompositeOperation = 'lighter';
    for (let x = -1; x < 2; x++) for (let y = -1; y < 2; y++) g.drawImage(a, x * k, y * k);
    if (a !== c) free(a);
    a = b;
  }
  return a;
};
// normal map from a greyscale height canvas
const normals = (c, strength) => {
  const w = c.width, h = c.height, p = c.getContext('2d').getImageData(0, 0, w, h).data, [o, g] = cv(w, h), d = g.createImageData(w, h), out = d.data;
  const at = (x, y) => p[(Math.max(0, Math.min(h - 1, y)) * w + Math.max(0, Math.min(w - 1, x))) * 4] / 255;
  for (let y = 0, j = 0; y < h; y++) for (let x = 0; x < w; x++, j += 4) {
    const nx = (at(x - 1, y) - at(x + 1, y)) * strength, ny = (at(x, y + 1) - at(x, y - 1)) * strength, l = Math.hypot(nx, ny, 1);
    out[j] = 128 + 127 * nx / l; out[j + 1] = 128 + 127 * ny / l; out[j + 2] = 128 + 127 / l; out[j + 3] = 255;
  }
  g.putImageData(d, 0, 0);
  return o;
};

export function addSignature(book, invalidate) {
  const T = window.THREE;
  const { mesh, std, tex, linear, crisp, pageMat } = book;

  // 1. spine: a thin curved patch just above the knit, reading top to bottom
  const EW = 512, EH = 1152, [yc, yg] = cv(EW, EH), [hc, hg] = cv(EW, EH), [nc, ng] = cv(EW, EH);
  const yarnTex = linear(tex(yc, 1)), normTex = linear(tex(nc));
  const ZM = .305, RAD = .332, SPAN = 1.22, LEN = ZM * 2 * EH / EW;
  const patch = new T.CylinderGeometry(RAD, RAD, LEN, 48, 2, true, PI * 1.5 - SPAN, SPAN * 2);
  {
    const q = patch.attributes.position, u = patch.attributes.uv;
    for (let i = 0; i < q.count; i++) u.setX(i, (q.getZ(i) / ZM + 1) / 2); // undistorted when seen side-on
  }
  const thread = mesh(patch, std({ map: yarnTex, normalMap: normTex, normalScale: new T.Vector2(1.5, 1.5), transparent: true, depthWrite: false, alphaTest: .03, roughness: .55, metalness: .25, emissive: '#fff', emissiveMap: yarnTex, emissiveIntensity: .12 }), book.spine);
  thread.castShadow = false; thread.visible = false;

  function stitch(mask) {
    const [m, g] = cv(EW, EH), k = Math.min((EH - 40) / mask.width, (EW - 40) / mask.height), w = mask.width * k, h = mask.height * k;
    g.translate(EW / 2, EH / 2); g.rotate(PI / 2);
    for (let a = 0; a < 12; a++) g.drawImage(mask, -w / 2 + 6 * Math.cos(a * PI / 6), -h / 2 + 6 * Math.sin(a * PI / 6), w, h); // thicken to yarn width
    g.drawImage(mask, -w / 2, -h / 2, w, h);
    const stripes = (x, light, dark) => {
      x.save(); x.globalCompositeOperation = 'source-atop'; x.lineWidth = 2.5;
      for (let i = -EH; i < EW + EH; i += 7) for (const [o, col] of [[0, light], [3.5, dark]]) {
        x.strokeStyle = col; x.beginPath(); x.moveTo(i + o, 0); x.lineTo(i + o + EH, EH); x.stroke();
      }
      x.restore();
    };
    const yarn = tint(m, '#B8B4AC');
    stripes(yarn.getContext('2d'), 'rgba(255,255,250,.55)', 'rgba(50,46,42,.5)');
    yg.clearRect(0, 0, EW, EH); yg.save(); yg.shadowColor = 'rgba(0,0,0,.85)'; yg.shadowBlur = 9; yg.shadowOffsetY = 4; yg.drawImage(yarn, 0, 0); yg.restore();
    const top = tint(m, '#fff'), soft = soften(m, 6);
    stripes(top.getContext('2d'), '#fff', '#777');
    hg.fillStyle = '#000'; hg.fillRect(0, 0, EW, EH); hg.globalAlpha = .6; hg.drawImage(soft, 0, 0); hg.globalAlpha = .4; hg.drawImage(top, 0, 0); hg.globalAlpha = 1;
    const n = normals(hc, 4);
    ng.drawImage(n, 0, 0);
    free(m, yarn, top, soft, n);
    yarnTex.needsUpdate = normTex.needsUpdate = true; thread.visible = true;
  }

  // 2. end of book: seal pressed into the last parchment, lower third
  function deboss(mask) {
    const [ec] = cv(2048), [dh, dg] = cv(1024), [dn, dng] = cv(1024);
    book.drawFace(ec, book.N); // full parchment first
    const g = ec.getContext('2d'), w = 780, h = Math.round(w * mask.height / mask.width), [m, mg] = cv(w, h);
    for (let a = 0; a < 8; a++) mg.drawImage(mask, 3 * Math.cos(a * PI / 4), 3 * Math.sin(a * PI / 4), w, h); // slightly wider cut
    const dark = tint(m, '#120802'), light = tint(m, '#FFF6DC'), ink = tint(m, '#2C1A0E'), black = tint(m, '#000');
    const [rim, rx] = cv(w, h);
    rx.drawImage(dark, 0, 0); rx.globalCompositeOperation = 'destination-out'; rx.drawImage(m, 0, 7);
    g.save(); g.setTransform(2048 / 1448, 0, 0, 1, 0, 0);
    const x = 724 - w / 2, y = 1620 - h / 2;
    g.globalAlpha = .9; g.drawImage(light, x, y + 6); // light catching the lower lip
    g.globalAlpha = .75; g.drawImage(ink, x, y);
    g.globalAlpha = .8; g.drawImage(rim, x, y); // inner shadow under the upper edge
    g.restore();
    const soft = soften(black, 5);
    dg.fillStyle = '#fff'; dg.fillRect(0, 0, 1024, 1024); dg.save(); dg.setTransform(1024 / 1448, 0, 0, .5, 0, 0); dg.drawImage(soft, x, y); dg.restore();
    const n = normals(dh, 3);
    dng.drawImage(n, 0, 0);
    free(m, dark, light, ink, black, rim, soft, n, dh);
    book.blank.material = Object.assign(pageMat(crisp(tex(ec, 1))), { normalMap: linear(tex(dn)), bumpScale: .03 });
  }

  /** ./signature.webp first; the small copy in assets/ if it is missing or unreadable. */
  const load = ([src, ...rest]) => {
    if (!src) return;
    const img = new Image();
    const fail = reason => { console.warn('signature not loaded:', src, reason || ''); load(rest); };
    img.onload = () => {
      try {
        const m = inkMask(img);
        stitch(m); deboss(m); free(m);
        invalidate();
      } catch (e) {
        fail(e.message);
      }
    };
    img.onerror = () => fail();
    img.src = src;
  };
  load(['./signature.webp', './assets/signature-fallback.png']);
}
