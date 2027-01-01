// Small helpers for off-screen canvases.
export const cv = (w, h = w) => {
  const c = document.createElement('canvas');
  c.width = w; c.height = h;
  return [c, c.getContext('2d')];
};
/** Release the memory of a temporary canvas right away (matters on iOS). */
export const free = (...canvases) => canvases.forEach(c => { c.width = c.height = 0; });
export const rnd = (a, b) => a + Math.random() * (b - a);
