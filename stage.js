// Renderer, camera, lights, floor and camera framing. THREE is the global from three.min.js.
export const PI = Math.PI;
// book dimensions: page W x H, cover CW x CH
export const W = 3, H = 4.2, CW = 3.1, CH = 4.34;
const MAX_SPREAD_PX = 1300; // largest open spread on big screens

export function createStage(canvas, invalidate) {
  const T = window.THREE;
  const R = new T.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
  R.toneMapping = T.ACESFilmicToneMapping; R.toneMappingExposure = 1.15; R.outputEncoding = T.sRGBEncoding;
  R.shadowMap.enabled = true; R.shadowMap.type = T.PCFSoftShadowMap;

  const scene = new T.Scene(), cam = new T.PerspectiveCamera(35, 1, .1, 100);
  scene.background = new T.Color('#0b0a0c');

  // reflections; rebuilt if the GPU context is lost (common on phones after backgrounding)
  const buildEnvironment = () => {
    const env = new T.Scene(), parts = [];
    for (const [x, y, z, c] of [[0, 8, 2, '#ffffff'], [-8, 1, 0, '#8a93a8'], [8, 2, -3, '#a8815c']]) {
      const m = new T.Mesh(new T.PlaneGeometry(6, 6), new T.MeshBasicMaterial({ color: c, side: T.DoubleSide }));
      m.position.set(x, y, z); m.lookAt(0, 0, 0); env.add(m); parts.push(m);
    }
    const pmrem = new T.PMREMGenerator(R);
    scene.environment = pmrem.fromScene(env, .04).texture;
    pmrem.dispose();
    parts.forEach(m => { m.geometry.dispose(); m.material.dispose(); });
  };
  buildEnvironment();
  canvas.addEventListener('webglcontextrestored', () => { buildEnvironment(); invalidate(); });

  const spot = new T.SpotLight('#ffe6c4', 1.45, 40, .6, .8, 1);
  spot.position.set(-4.5, 5, 8); spot.castShadow = true;
  spot.shadow.mapSize.set(2048, 2048); spot.shadow.bias = -.0002; spot.shadow.radius = 4;
  const rim = new T.DirectionalLight('#9fb6ff', 1.1);
  rim.position.set(4, 3, -4);
  scene.add(spot, rim, new T.AmbientLight('#fff', .22));

  const floor = new T.Mesh(new T.PlaneGeometry(60, 60), new T.MeshStandardMaterial({ color: '#121014', roughness: .95 }));
  floor.rotation.x = -PI / 2; floor.position.y = -2.9; floor.receiveShadow = true;
  scene.add(floor);

  // ----- viewport -----
  const probe = document.getElementById('safeArea');
  const view = { w: 1, h: 1, top: 0, right: 0, bottom: 0, left: 0 };
  const resize = () => {
    view.w = canvas.clientWidth || innerWidth; view.h = canvas.clientHeight || innerHeight;
    const s = getComputedStyle(probe);
    view.top = parseFloat(s.paddingTop) || 0; view.right = parseFloat(s.paddingRight) || 0;
    view.bottom = parseFloat(s.paddingBottom) || 0; view.left = parseFloat(s.paddingLeft) || 0;
    R.setPixelRatio(Math.min(devicePixelRatio, 2));
    R.setSize(view.w, view.h, false);
    cam.aspect = view.w / view.h; cam.updateProjectionMatrix();
    invalidate();
  };
  addEventListener('resize', resize);
  addEventListener('orientationchange', resize);
  if (window.ResizeObserver) new ResizeObserver(resize).observe(canvas);

  /**
   * Camera distance that shows the whole book (both pages when open, e = 1) inside the safe area.
   * Also shifts the picture so it stays centred in that area.
   */
  function frameDistance(e) {
    const { w, h, top, right, bottom, left } = view, tan = Math.tan(cam.fov * PI / 360);
    const fit = extraBottom => {
      const sw = w - left - right, sh = h - top - bottom - extraBottom;
      let d = Math.max((CH + 1.3) / 2 / tan * h / sh, (CW + e * CW + .7) / 2 / tan / (sw / h));
      if (w >= 1024) d = Math.max(d, CW * h / (tan * MAX_SPREAD_PX));
      return d;
    };
    let d = fit(0), lift = 0;
    // on short, wide screens keep the open book clear of the "Read Clearly" button
    if (e > 0) {
      const px = h / (2 * d * tan); // pixels per scene unit
      const bookLeft = (left + w - right) / 2 - CW * px, bookBottom = (top + h - bottom) / 2 + CH / 2 * px;
      const btnRight = Math.max(16, left) + 160, btnTop = h - bottom - 16 - 50; // button is about 160 x 50
      if (bookLeft < btnRight && bookBottom > btnTop - 4) { lift = 60 * e; d = fit(lift); }
    }
    const dx = (right - left) / 2, dy = (bottom + lift - top) / 2;
    if (dx || dy) cam.setViewOffset(w, h, dx, dy, w, h);
    else if (cam.view) cam.clearViewOffset();
    return d;
  }

  return { R, scene, cam, view, resize, frameDistance };
}
