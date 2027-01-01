// The 3D book: wool covers, spine, page blocks and turning sheets.
import { cv, free } from './canvas.js';
import { createParchment, createWool, createGrooves } from './textures.js';
import { drawPage } from './page-art.js';
import { loadPhoto, readyPhoto, keepPhotos } from './pages.js';
import { PI, W, H, CW, CH } from './stage.js';

export const PZ = -.228, TH = .466; // page base: .025 above the back cover's top face; TH keeps pages under the front cover

export function createBook(stage, pageList, invalidate) {
  const T = window.THREE, { R, scene } = stage;

  const tex = (c, color) => { const t = new T.CanvasTexture(c); if (color) t.encoding = T.sRGBEncoding; t.anisotropy = 8; return t; };
  const linear = t => { t.minFilter = T.LinearFilter; t.generateMipmaps = false; return t; };
  const crisp = t => { t.anisotropy = R.capabilities.getMaxAnisotropy(); linear(t); t.needsUpdate = true; return t; };
  const std = o => new T.MeshStandardMaterial(Object.assign({ roughness: .9 }, o));

  const group = new T.Group();
  scene.add(group);
  const mesh = (g, m, parent = group) => { const o = new T.Mesh(g, m); o.castShadow = o.receiveShadow = true; parent.add(o); return o; };

  const parchment = createParchment();
  const blankTex = linear(tex(parchment, 1));
  // every page surface starts with the parchment as its map
  const pageMat = (map, side = T.DoubleSide) => std({ map, side, emissive: '#fff', emissiveMap: map, emissiveIntensity: .12, envMapIntensity: .3, polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -3 });

  // ----- cable-knit wool -----
  const fuzz = (m, color, power, amount) => {
    m.onBeforeCompile = sh => {
      sh.uniforms.fz = { value: new T.Color(color) };
      sh.fragmentShader = 'uniform vec3 fz;\n' + sh.fragmentShader.replace('#include <tonemapping_fragment>',
        `gl_FragColor.rgb+=fz*pow(1.-abs(dot(normal,normalize(vViewPosition))),${power.toFixed(1)})*${amount.toFixed(2)};\n#include <tonemapping_fragment>`);
    };
    m.customProgramCacheKey = () => 'fz' + power + amount;
    return m;
  };
  const maps = createWool();
  const repeat = t => { t.wrapS = t.wrapT = T.RepeatWrapping; t.repeat.set(1 / 2.1, 1 / 2.1); return t; };
  const knit = fuzz(std({
    map: repeat(tex(maps.map, 1)), normalMap: repeat(tex(maps.normal)), aoMap: repeat(tex(maps.ao)),
    normalScale: new T.Vector2(1.4, 1.4), roughness: .93, envMapIntensity: .55,
  }), '#8d93a3', 3, .16);
  const lining = std({ color: '#F3ECE0' });

  // ----- covers and spine -----
  function cover(parent, x, z) {
    const w = CW / 2 - .04, h = CH / 2 - .04, r = .1, s = new T.Shape();
    s.moveTo(-w + r, -h); s.lineTo(w - r, -h); s.quadraticCurveTo(w, -h, w, -h + r); s.lineTo(w, h - r); s.quadraticCurveTo(w, h, w - r, h);
    s.lineTo(-w + r, h); s.quadraticCurveTo(-w, h, -w, h - r); s.lineTo(-w, -h + r); s.quadraticCurveTo(-w, -h, -w + r, -h);
    const geo = new T.ExtrudeGeometry(s, { depth: .03, bevelEnabled: true, bevelThickness: .022, bevelSize: .04, bevelSegments: 5, curveSegments: 10 });
    geo.translate(0, 0, -.015); geo.setAttribute('uv2', geo.attributes.uv);
    mesh(geo, knit, parent).position.set(x, 0, z);
  }
  cover(group, CW / 2 - W / 2, -.29);
  const hinge = new T.Group();
  hinge.position.x = -W / 2; group.add(hinge);
  cover(hinge, CW / 2, .29);
  const inner = mesh(new T.PlaneGeometry(CW - .14, CH - .14), lining, hinge);
  inner.position.set(CW / 2, 0, .25); inner.rotation.y = PI;

  const sg = new T.CylinderGeometry(.325, .325, CH - .04, 32, 160, true, PI, PI);
  {
    const p = sg.attributes.position, u = sg.attributes.uv;
    for (let i = 0; i < p.count; i++) {
      const y = p.getY(i);
      let k = 1;
      for (const b of [-1.75, -1.2, 1.2, 1.75]) k += .11 * Math.exp(-((y - b) ** 2) / .0016); // raised bands
      p.setX(i, p.getX(i) * k); p.setZ(i, p.getZ(i) * k); u.setXY(i, u.getX(i) * .9, u.getY(i) * CH);
    }
    sg.computeVertexNormals(); sg.setAttribute('uv2', u);
  }
  const spine = mesh(sg, knit);
  spine.position.x = -W / 2; spine.scale.x = .55;

  // ----- page-edge stacks -----
  const grooves = vertical => { const t = tex(createGrooves(vertical), 1); return std({ map: t, bumpMap: t, bumpScale: .015 }); };
  const ev = grooves(true), eh = grooves(false);
  const stack = () => mesh(new T.BoxGeometry(W, H, 1), [ev, ev, eh, eh, lining, lining]);
  const left = stack(), right = stack(); // "right" = the turned-pages stack, shown on the left
  right.position.x = -W;

  // ----- endpapers -----
  const blank = mesh(new T.PlaneGeometry(W, H), pageMat(blankTex));
  const plainMat = pageMat(blankTex); // unsigned parchment for the closing sheets
  crisp(blankTex);
  {
    const [c, g] = cv(2048);
    g.drawImage(parchment, 0, 0);
    const q = g.createLinearGradient(2048, 0, 1688, 0);
    q.addColorStop(0, '#3A2210cc'); q.addColorStop(.3, '#3A221044'); q.addColorStop(1, '#3A221000');
    g.fillStyle = q; g.fillRect(0, 0, 2048, 2048);
    inner.geometry = new T.PlaneGeometry(W, H); inner.position.x = W / 2; inner.material = pageMat(crisp(tex(c, 1)));
  }
  right.material = right.material.slice();
  right.material[4] = inner.material; // same parchment as the endpaper

  // ----- turning sheets -----
  // at least 3 sheets (6 pages), always an even number of pages
  const N = Math.max(6, pageList.length + pageList.length % 2), S = N / 2, STEP = .36 / S;
  // two one-sided faces per sheet, so each side shows its own page
  const sheets = Array.from({ length: S }, () => {
    const geo = new T.PlaneGeometry(W, H, 36, 24);
    const ms = [0, 1].map(s => mesh(geo, pageMat(blankTex, s ? T.BackSide : T.FrontSide)));
    ms.forEach(m => { m.frustumCulled = false; m.visible = false; });
    return { geo, ms, p: 0, to: 0, drawn: -1, live: false };
  });

  function curl(s, p) {
    if (s.drawn === p) return;
    s.drawn = p;
    const e = p * p * (3 - 2 * p), bend = Math.sin(PI * e), a = s.geo.attributes.position, ds = W / 36;
    for (let iy = 0; iy <= 24; iy++) {
      let x = -W / 2, z = 0;
      const v = iy / 24;
      for (let d = 0; d <= 36; d++) {
        const u = d / 36, n = iy * 37 + d;
        if (d) {
          const q = Math.min(PI, Math.max(0, PI * e - bend * u * (1.1 - .35 * v) + bend * .12 * Math.sin(u * 7 - p * 6)));
          x += Math.cos(q) * ds; z += Math.sin(q) * ds;
        }
        a.setXYZ(n, x, H / 2 - v * H, z);
      }
    }
    a.needsUpdate = true;
    s.geo.computeVertexNormals();
    s.geo.boundingSphere = null; // keeps tap detection right after the page moves
  }

  const drawFace = (c, i) => drawPage(c, i, pageList[i], parchment);
  const urlsOf = (from, to) => {
    const urls = [];
    for (let i = Math.max(0, from * 2); i < Math.min(pageList.length, (to + 1) * 2); i++) if (pageList[i].photo) urls.push(pageList[i].photo);
    return urls;
  };

  function paintFace(sheet, side, index) {
    const m = sheet.ms[side];
    const [c] = cv(2048);
    try {
      drawFace(c, index);
      const t = crisp(tex(c, 1));
      if (side) { t.repeat.x = -1; t.offset.x = 1; }
      m.material.map = m.material.emissiveMap = t;
    } catch (e) {
      console.warn('page', index + 1, e.message);
      return;
    }
    const url = pageList[index]?.photo;
    if (url && !readyPhoto(url)) {
      const t = m.material.map;
      loadPhoto(url).then(img => {
        if (!img || m.material.map !== t) return; // the sheet was freed meanwhile
        drawFace(t.image, index); t.needsUpdate = true; invalidate();
      });
    }
  }

  /** Only the sheets around the open spread hold textures and are rendered; the others are freed. */
  function ensure(k) {
    keepPhotos(new Set(urlsOf(k - 3, k + 2)));
    urlsOf(k - 3, k + 2).forEach(loadPhoto); // fetch a little ahead
    sheets.forEach((sh, j) => {
      const near = j >= k - 2 && j <= k + 1;
      if (near === sh.live) return;
      sh.live = near;
      sh.ms.forEach((m, side) => {
        m.visible = near;
        if (near) { paintFace(sh, side, j * 2 + side); return; }
        const old = m.material.map;
        if (old !== blankTex) { old.dispose(); free(old.image); }
        m.material.map = m.material.emissiveMap = blankTex;
      });
    });
    invalidate();
  }

  /** Resolves when the photos of the first visible pages have arrived. */
  const firstPhotos = () => Promise.all(urlsOf(0, 1).map(loadPhoto));

  /** Redraw visible text, e.g. after a late web font. */
  function redraw() {
    sheets.forEach((s, j) => s.ms.forEach((m, side) => {
      const t = m.material.map;
      if (t !== blankTex) { drawFace(t.image, j * 2 + side); t.needsUpdate = true; }
    }));
    invalidate();
  }

  return {
    group, hinge, spine, left, right, blank, sheets, plainMat, S, N, STEP,
    mesh, std, tex, linear, crisp, pageMat, curl, ensure, drawFace, firstPhotos, redraw,
  };
}
