// Closing sequence (1.6 s): pages fan back, the cover drops, the book lifts upright.
import { PZ, TH } from './book.js';
import { PI, W, H } from './stage.js';

const clamp = v => Math.max(0, Math.min(1, v)), smooth = v => v * v * (3 - 2 * v);

/** Returns step(dt) -> { th, c, lt, rt, done }. */
export function startClosing(book, pose, open, turnedCount) {
  const T = window.THREE, { group, sheets, plainMat, mesh, STEP } = book;
  const from = group.quaternion.clone(), a0 = smooth(open), n = turnedCount, lt0 = TH - n * STEP, rt0 = n * STEP;
  // five temporary parchment sheets carry the turned pages (and two blanks) back
  const turned = sheets.slice(0, n).reverse(), clones = [];
  const temps = n ? [0, 1, 2, 3, 4].map(i => {
    const src = i % 2 ? null : turned[i / 2];
    const geo = new T.PlaneGeometry(W, H, 36, 24);
    const ms = [0, 1].map(side => {
      let m;
      if (src) m = src.ms[side].material;
      else {
        m = plainMat.clone(); clones.push(m);
        m.side = side ? T.BackSide : T.FrontSide;
        m.polygonOffsetFactor = m.polygonOffsetUnits = -4;
      }
      const o = mesh(geo, m);
      o.frustumCulled = false; o.receiveShadow = false;
      return o;
    });
    return { geo, ms };
  }) : [];
  sheets.forEach((s, j) => { s.to = 0; s.p = 0; s.ms.forEach(m => { m.visible = s.live && j >= n; }); });

  let t = 0;
  const axis = new T.Vector3(0, 1, 0), sway = new T.Quaternion();
  return dt => {
    t += dt;
    // phase 2: heavy cover, 0.4 to 1.1 s, then the wool cushion
    const x = clamp((t - .4) / .7), tau = (t - 1.1) / .06;
    const th = tau > 0 ? -1.5 * PI / 180 * tau * Math.exp(1 - tau) : PI * a0 * (1 - x * x * (1.6 - .6 * x));
    const c = Math.max(0, th / PI), squash = th < 0 ? 3.1 * Math.sin(-th) : 0;
    // phase 1: stacks return to closed thickness while the sheets fan back
    const k = smooth(clamp(t / .6)), lt = lt0 + (TH - lt0) * k - squash, rt = rt0 * (1 - k);
    temps.forEach((s, i) => {
      const f = Math.max(0, Math.min(1 - smooth(clamp((t - .08 * i) / .45)), c - (.02 + .018 * (4 - i)) * Math.sin(PI * c))); // never past the cover
      const a = s.geo.attributes.position, base = PI * f;
      for (let iy = 0; iy <= 24; iy++) {
        let px = -W / 2, pz = 0;
        const v = iy / 24;
        for (let d = 0; d <= 36; d++) {
          if (d) { const q = Math.max(0, base - .75 * Math.sin(base) * (d / 36) * (1.1 - .35 * v)); px += Math.cos(q) * W / 36; pz += Math.sin(q) * W / 36; }
          a.setXYZ(iy * 37 + d, px, H / 2 - v * H, pz);
        }
      }
      a.needsUpdate = true; s.geo.computeVertexNormals();
      const za = PZ + lt + .0062 + .0007 * i, zb = PZ + rt + .0018 * (5 - i);
      s.ms.forEach(m => { m.position.z = za + (zb - za) * f; });
    });
    // phase 3: upright lift and sway, 1.0 to 1.6 s
    const y = clamp((t - 1) / .6), u = y * y * y * (y * (6 * y - 15) + 10), w = clamp((y - .5) * 2);
    group.quaternion.copy(from).slerp(pose, u);
    group.quaternion.premultiply(sway.setFromAxisAngle(axis, .09 * Math.sin(2 * PI * w) * (1 - w)));
    group.position.y = .34 * Math.sin(PI * y) ** 2;
    if (t < 1.6) return { th, c, lt, rt, done: false };

    temps.forEach(s => { s.ms.forEach(m => group.remove(m)); s.geo.dispose(); });
    clones.forEach(m => m.dispose());
    sheets.forEach(s => { s.drawn = -1; s.ms.forEach(m => { m.visible = s.live; }); });
    group.quaternion.copy(pose); group.position.y = 0;
    return { th: 0, c: 0, lt: TH, rt: 0, done: true };
  };
}
