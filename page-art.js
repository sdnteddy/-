// 2D drawing of a page face and of the taped photo.
import { cv, free } from './canvas.js';
import { readyPhoto } from './pages.js';

// static photo window inside the frame (cover-fit)
function picture(g, img) {
  const iw = img.naturalWidth, ih = img.naturalHeight, k = Math.max(736 / iw, 680 / ih), w = 736 / k, h = 680 / k;
  g.drawImage(img, (iw - w) / 2, (ih - h) / 2, w, h, 72, 92, 736, 680);
  g.strokeStyle = 'rgba(42,26,14,.18)'; g.lineWidth = 3; g.strokeRect(72, 92, 736, 680);
}

// matte tape with torn, serrated ends
function tape(g) {
  g.save(); g.translate(440, 60); g.rotate(.035);
  g.beginPath(); g.moveTo(-150, -42); g.lineTo(150, -42);
  for (let y = -30, i = 0; y <= 42; y += 12, i++) g.lineTo(150 + (i % 2 ? -3 : 9) + 2 * Math.sin(i * 5), y);
  g.lineTo(-150, 42);
  for (let y = 30, i = 0; y >= -42; y -= 12, i++) g.lineTo(-150 + (i % 2 ? 3 : -9) + 2 * Math.sin(i * 7), y);
  g.closePath();
  g.shadowColor = 'rgba(42,26,14,.18)'; g.shadowBlur = 8; g.shadowOffsetY = 3; g.fillStyle = 'rgba(235,225,200,.65)'; g.fill();
  g.shadowColor = 'transparent'; g.clip();
  for (let i = 0; i < 700; i++) {
    const x = (i * 137.5) % 320 - 160, y = (i * 71.3) % 90 - 45;
    g.fillStyle = i % 2 ? 'rgba(120,100,70,.12)' : 'rgba(255,252,240,.22)';
    g.fillRect(x, y, 2 + i % 5, 2);
  }
  const q = g.createLinearGradient(-90, -60, 90, 60);
  q.addColorStop(.25, 'rgba(255,255,255,0)'); q.addColorStop(.5, 'rgba(255,255,255,.3)'); q.addColorStop(.75, 'rgba(255,255,255,0)');
  g.fillStyle = q; g.fillRect(-165, -45, 330, 90);
  g.restore();
}

export function polaroid(img) {
  const [c, g] = cv(880, 980);
  // warm photo paper with a tight contact shadow
  g.save(); g.shadowColor = 'rgba(42,26,14,.28)'; g.shadowBlur = 36; g.shadowOffsetY = 12; g.fillStyle = '#F7F2E7'; g.fillRect(40, 60, 800, 860); g.restore();
  picture(g, img);
  tape(g);
  return c;
}

/** Paint face number `i` on a 2048px canvas. `entry` is undefined for a blank page. */
export function drawPage(c, i, entry, parchment) {
  const g = c.getContext('2d');
  g.setTransform(1, 0, 0, 1, 0, 0); g.globalAlpha = 1; g.globalCompositeOperation = 'source-over';
  g.save();
  if (i % 2) { g.translate(2048, 0); g.scale(-1, 1); }
  g.drawImage(parchment, 0, 0);
  g.restore();
  g.setTransform(2048 / 1448, 0, 0, 1, 0, 0);
  // curved gutter shadow and binding stitches
  const x = i % 2 ? 1448 : 0, dir = i % 2 ? -1 : 1, q = g.createLinearGradient(x, 0, x + dir * 250, 0);
  for (const [o, col] of [[0, '#3A2210f2'], [.07, '#3A2210b0'], [.22, '#3A221055'], [.5, '#3A221020'], [1, '#3A221000']]) q.addColorStop(o, col);
  g.fillStyle = q; g.fillRect(0, 0, 1448, 2048);
  for (let y = 250; y < 1900; y += 310) {
    g.strokeStyle = '#d8bd8c'; g.lineWidth = 7; g.lineCap = 'round';
    g.beginPath(); g.moveTo(x + dir * 9, y); g.lineTo(x + dir * 9, y + 55); g.stroke();
    g.fillStyle = '#1d1006';
    for (const e of [0, 55]) { g.beginPath(); g.arc(x + dir * 9, y + e, 8, 0, 7); g.fill(); }
  }
  if (!entry) return;
  const put = (t, y) => { g.direction = /[\u0590-\u08FF]/.test(t) ? 'rtl' : 'ltr'; g.fillText(t, 724, y, 1220); };
  g.textAlign = 'center'; g.fillStyle = '#2A1A0E';
  g.font = '700 105px "Aref Ruqaa",serif'; entry.title.forEach((l, n) => put(l, 225 + n * 120));
  g.font = '68px "Aref Ruqaa",serif'; entry.lines.forEach((l, n) => put(l, entry.start + n * 105));
  g.font = '42px "IBM Plex Sans Arabic",sans-serif'; g.fillText(String(i + 1), 724, 1975);
  const img = entry.photo && readyPhoto(entry.photo);
  if (img) {
    g.save();
    try {
      g.translate(724, 1420); g.rotate(-2.5 * Math.PI / 180);
      const f = polaroid(img);
      g.drawImage(f, -440, -490);
      free(f);
    } catch (e) {
      console.warn('photo:', entry.photo, e.message);
    }
    g.restore();
  }
}
