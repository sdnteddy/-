// Book state, pointer/keyboard input and the render loop.
// The loop sleeps whenever nothing moves, to save battery.
import { PZ, TH } from './book.js';
import { startClosing } from './closing.js';
import { PI, W } from './stage.js';

export function createController(stage, book, { isReading, closeReader, showInReader, setReadButton }) {
  const T = window.THREE, { R, scene, cam, view, frameDistance } = stage;
  const { group, hinge, spine, left, right, blank, sheets, S } = book;

  const front = new T.Quaternion(), pose = new T.Quaternion().setFromEuler(new T.Euler(.04, .5, 0));
  const X = new T.Vector3(1, 0, 0), Y = new T.Vector3(0, 1, 0);
  group.quaternion.copy(pose);

  let state = 'closed', open = 0, vx = 0, vy = 0, down = null, lastTap = 0, run = null;
  let raf = 0, dirty = true, last = 0, dist = 0, seen = '';

  function invalidate() {
    dirty = true;
    if (!raf) { last = performance.now(); raf = requestAnimationFrame(frame); }
  }

  const flat = () => sheets.every(s => s.p === s.to);
  const count = () => sheets.filter(s => s.to).length;

  function startOpening() { state = 'align'; vx = vy = 0; invalidate(); }
  function closeBook() {
    if (state !== 'open') return;
    state = 'closing';
    setReadButton(false);
    run = startClosing(book, pose, open, count());
    invalidate();
  }
  function turn(dir) {
    if (state !== 'open' || open < 1 || !flat()) return;
    const k = count();
    if (dir > 0) {
      if (k >= sheets.length) { closeBook(); return; }
      book.ensure(k + 1); sheets[k].to = 1;
    } else if (k > 0) {
      book.ensure(k - 1); sheets[k - 1].to = 0;
    }
    invalidate();
  }

  // ----- pointer -----
  const ray = new T.Raycaster(), el = R.domElement;
  const shown = o => { for (; o; o = o.parent) if (!o.visible) return false; return true; };
  function hitTest(e) {
    const r = el.getBoundingClientRect();
    ray.setFromCamera({ x: (e.clientX - r.left) / r.width * 2 - 1, y: 1 - (e.clientY - r.top) / r.height * 2 }, cam);
    return ray.intersectObject(group, true).find(h => shown(h.object));
  }
  el.onpointerdown = e => {
    if (!e.isPrimary) { down = null; return; } // a second finger cancels the gesture
    if (e.pointerType === 'mouse' && e.button !== 0) return;
    down = { id: e.pointerId, x: e.clientX, y: e.clientY, lx: e.clientX, ly: e.clientY, far: 0, moved: 0 };
    vx = vy = 0;
    el.setPointerCapture(e.pointerId);
  };
  el.onpointermove = e => {
    if (!down || e.pointerId !== down.id) return;
    down.far = Math.max(down.far, Math.hypot(e.clientX - down.x, e.clientY - down.y));
    if (state === 'closed' && down.far > 6) {
      vy = (e.clientX - down.lx) * .008; vx = (e.clientY - down.ly) * .008;
      group.rotateOnWorldAxis(Y, vy); group.rotateOnWorldAxis(X, vx);
      down.moved = e.timeStamp;
      invalidate();
    }
    down.lx = e.clientX; down.ly = e.clientY;
  };
  el.onpointercancel = () => { down = null; invalidate(); };
  el.onpointerup = e => {
    if (!down || e.pointerId !== down.id) return;
    const dx = e.clientX - down.x, { far, moved } = down;
    down = null;
    if (e.timeStamp - moved > 100) vx = vy = 0; // held still before release: no spin
    invalidate();
    if (state === 'closed') { if (far <= 6 && hitTest(e)) startOpening(); return; }
    if (state !== 'open') return;
    if (far > 40) { turn(-Math.sign(dx)); return; }
    if (far > 6) return;
    const hit = hitTest(e);
    if (hit) { turn(hit.point.x > 0 ? 1 : -1); lastTap = 0; }
    else {
      if (Date.now() - lastTap < 350) closeBook();
      lastTap = Date.now();
    }
  };

  // ----- keyboard -----
  addEventListener('keydown', e => {
    if (e.ctrlKey || e.metaKey || e.altKey) return; // leave browser shortcuts alone
    if (e.key === 'Escape') { if (isReading()) closeReader(); else closeBook(); }
    else if (isReading()) { if (e.key === 'ArrowRight') showInReader(1); if (e.key === 'ArrowLeft') showInReader(-1); }
    else if (e.key === 'ArrowRight') turn(1);
    else if (e.key === 'ArrowLeft') turn(-1);
    else if (e.key === 'Enter' && state === 'closed') startOpening();
  });

  // ----- loop -----
  function frame(now) {
    raf = 0;
    const dt = Math.max(0, Math.min((now - last) / 1000, .05));
    last = now;
    const ease = 1 - Math.pow(.001, dt);

    if (state === 'closed' && !down && (vx || vy)) { // inertia, same speed on 60 and 120 Hz
      const keep = Math.pow(.94, dt * 60), travel = .94 * (1 - keep) / .06;
      group.rotateOnWorldAxis(Y, vy * travel); group.rotateOnWorldAxis(X, vx * travel);
      vx *= keep; vy *= keep;
      if (Math.abs(vx) + Math.abs(vy) < 1e-5) vx = vy = 0;
    }
    if (state === 'align') {
      group.quaternion.slerp(front, ease);
      if (group.quaternion.angleTo(front) < .02) { group.quaternion.copy(front); state = 'open'; }
    }
    if (state === 'open') open = Math.min(1, open + dt / 1.1);

    let closing = null;
    if (run) {
      closing = run(dt);
      open = closing.c;
      if (closing.done) {
        open = 0; vx = vy = 0; down = null; run = null; state = 'closed';
        book.ensure(0);
      }
    } else {
      const step = dt / .95;
      sheets.forEach(s => { s.p += Math.max(-step, Math.min(step, s.to - s.p)); });
    }

    const e = closing ? closing.c : open * open * (3 - 2 * open);
    const sum = sheets.reduce((a, s) => a + s.p, 0);
    const lt = closing ? closing.lt : TH - sum * book.STEP, rt = closing ? closing.rt : sum * book.STEP;
    hinge.rotation.y = -(closing ? closing.th : PI * e);
    group.position.x = W / 2 * e;
    spine.scale.z = 1 - .9 * e; spine.position.z = -.3 * e;
    left.scale.z = lt; left.position.z = PZ + lt / 2;
    right.visible = rt > .001; right.scale.z = rt || .001; right.position.z = PZ + rt / 2;
    sheets.forEach((s, j) => {
      book.curl(s, s.p);
      const a = PZ + lt + (S - j) * .009 / S, b = PZ + rt + (j + 1) * .009 / S;
      const m = Math.min(1, Math.sin(PI * s.p) * 5), rest = s.p < .5 ? a : b;
      const z = rest + (Math.max(a, b) + .035 - rest) * m;
      s.ms.forEach(o => { o.position.z = z; o.receiveShadow = !(s.p > 0 && s.p < 1); });
    });
    blank.position.z = PZ + lt + .0002;

    const need = frameDistance(e);
    dist = dist ? dist + (need - dist) * ease : need;
    if (Math.abs(need - dist) < 1e-3) dist = need;
    cam.position.set(0, .25 * (1 - e), dist); cam.lookAt(0, 0, 0);
    setReadButton(state === 'open' && open === 1);

    const now_ = [...group.quaternion.toArray(), group.position.x, group.position.y, hinge.rotation.y, dist, ...sheets.map(s => s.p)]
      .map(v => v.toFixed(4)).join();
    if (dirty || run || now_ !== seen) { seen = now_; dirty = false; R.render(scene, cam); }

    const moving = run || state === 'align' || (state === 'open' && open < 1) || !flat() || dist !== need || (state === 'closed' && !down && (vx || vy));
    if (moving && !raf) raf = requestAnimationFrame(frame);
  }

  return { invalidate, closeBook, count };
}
