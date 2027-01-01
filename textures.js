// Procedural materials: parchment, cable-knit wool and page-edge grooves.
import { cv, free, rnd } from './canvas.js';

export function createParchment() {
  const N = 2048, [c, g] = cv(N), gr = g.createLinearGradient(0, 0, N, N);
  gr.addColorStop(0, '#ECDAB8'); gr.addColorStop(.5, '#E8D4B0'); gr.addColorStop(1, '#E2CCA4');
  g.fillStyle = gr; g.fillRect(0, 0, N, N);
  // fractal mottling
  for (const [n, alpha] of [[5, .22], [11, .16], [24, .11], [60, .08], [160, .06], [512, .05]]) {
    const [a, x] = cv(n), d = x.createImageData(n, n);
    for (let i = 0; i < n * n; i++) {
      const v = Math.random(), j = i * 4;
      d.data[j] = v * 255; d.data[j + 1] = v * 215; d.data[j + 2] = v * 160; d.data[j + 3] = 255;
    }
    x.putImageData(d, 0, 0);
    g.globalAlpha = alpha; g.globalCompositeOperation = 'multiply'; g.drawImage(a, 0, 0, N, N);
    free(a);
  }
  g.globalAlpha = 1; g.globalCompositeOperation = 'source-over';
  const blot = (x, y, r, col) => {
    const q = g.createRadialGradient(x, y, 0, x, y, r);
    q.addColorStop(0, col); q.addColorStop(1, col.replace(/[\d.]+\)$/, '0)'));
    g.fillStyle = q; g.fillRect(x - r, y - r, r * 2, r * 2);
  };
  for (let i = 0; i < 34; i++) blot(rnd(0, N), rnd(0, N), rnd(40, 260), 'rgba(155,105,55,0.14)');
  for (let i = 0; i < 16000; i++) {
    g.strokeStyle = `rgba(${rnd(90, 140) | 0},${rnd(60, 90) | 0},35,${rnd(.08, .3)})`;
    g.lineWidth = rnd(.6, 1.8);
    const x = rnd(0, N), y = rnd(0, N);
    g.beginPath(); g.moveTo(x, y); g.lineTo(x + rnd(-12, 12), y + rnd(-5, 5)); g.stroke();
  }
  // tea-stained, uneven borders
  for (const [side, w] of [[0, 230], [1, 270], [2, 190], [3, 210]]) {
    g.save(); g.translate(N / 2, N / 2); g.rotate(side * Math.PI / 2);
    const q = g.createLinearGradient(0, -N / 2, 0, -N / 2 + w);
    q.addColorStop(0, 'rgba(140,88,40,.92)'); q.addColorStop(.25, 'rgba(182,130,76,.55)'); q.addColorStop(1, 'rgba(182,130,76,0)');
    g.fillStyle = q; g.fillRect(-N / 2, -N / 2, N, w);
    for (let i = 0; i < 110; i++) blot(rnd(-N / 2, N / 2), -N / 2 + rnd(-15, 45), rnd(18, 85), 'rgba(140,88,40,0.3)');
    g.restore();
  }
  return c;
}

/** Colour, normal and occlusion canvases derived from a grey height canvas, tiled to `size`. */
function woolMaps(src, size) {
  const n = src.width, h = src.getContext('2d').getImageData(0, 0, n, n).data;
  const at = (x, y) => h[(((y + n) % n) * n + (x + n) % n) * 4];
  const make = write => {
    const [a, g] = cv(n), d = g.createImageData(n, n), out = d.data;
    for (let y = 0, i = 0; y < n; y++) for (let x = 0; x < n; x++, i += 4) {
      write(out, i, x, y, h[i] / 255);
      out[i + 3] = 255;
    }
    g.putImageData(d, 0, 0);
    const [b, k] = cv(size);
    k.fillStyle = k.createPattern(a, 'repeat'); k.fillRect(0, 0, size, size);
    free(a);
    return b;
  };
  return {
    map: make((o, i, x, y, v) => { o[i] = o[i + 1] = 8 + v * 30; o[i + 2] = 11 + v * 32; }),
    normal: make((o, i, x, y) => {
      const a = (at(x - 2, y) - at(x + 2, y)) / 60, b = (at(x, y + 2) - at(x, y - 2)) / 60, l = Math.hypot(a, b, 1);
      o[i] = 128 + 127 * a / l; o[i + 1] = 128 + 127 * b / l; o[i + 2] = 128 + 127 / l;
    }),
    ao: make((o, i, x, y, v) => { o[i] = o[i + 1] = o[i + 2] = 90 + 165 * v; }),
  };
}

export function createWool() {
  const [c, g] = cv(1024);
  g.fillStyle = '#181818'; g.fillRect(0, 0, 1024, 1024); g.lineCap = 'round';
  const yarn = (pts, w) => {
    for (let k = 0; k < 9; k++) {
      const v = 45 + k * 23;
      g.strokeStyle = `rgb(${v},${v},${v})`; g.lineWidth = w * (1 - k * .1); g.beginPath();
      pts.forEach((p, i) => (i ? g.lineTo(...p) : g.moveTo(...p)));
      g.stroke();
    }
  };
  for (let col = 0; col < 1024; col += 512) {
    for (const rx of [col + 40, col + 100, col + 412, col + 472])
      for (let y = -64; y < 1088; y += 64)
        for (const d of [-1, 1]) yarn([[rx + d * 24, y], [rx + d * 5, y + 52]], 30);
    for (let k = 0; k <= 8; k++) {
      const seg = d => Array.from({ length: 17 }, (_, i) => {
        const y = k * 128 - 64 + i * 8;
        return [col + 256 + d * 62 * Math.sin(y * Math.PI / 128), y];
      });
      const d = k % 2 ? 1 : -1;
      yarn(seg(d), 88); yarn(seg(-d), 88);
    }
  }
  g.lineWidth = 2;
  for (let i = 0; i < 9000; i++) {
    const x = rnd(0, 1024), y = rnd(0, 1024), v = rnd(60, 235) | 0;
    g.strokeStyle = `rgba(${v},${v},${v},.3)`;
    g.beginPath(); g.moveTo(x, y); g.lineTo(x + rnd(-9, 9), y + rnd(-9, 9)); g.stroke();
  }
  const maps = woolMaps(c, 2048);
  free(c);
  return maps;
}

export function createGrooves(vertical) {
  const [c, g] = cv(256);
  g.fillStyle = '#C9A679'; g.fillRect(0, 0, 256, 256);
  for (let i = 0; i < 256; i += 3) {
    g.fillStyle = Math.random() < .5 ? '#e2c89c66' : '#9a744866';
    vertical ? g.fillRect(i, 0, 2, 256) : g.fillRect(0, i, 256, 2);
  }
  g.fillStyle = '#6E4724';
  for (let i = 0; i < 256; i += 8) vertical ? g.fillRect(i, 0, 2, 256) : g.fillRect(0, i, 256, 2);
  return c;
}
