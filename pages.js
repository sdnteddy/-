// pages.json, page photos and pagination.

const TIMEOUT = 10000;

const withTimeout = async (url, options) => {
  const ac = new AbortController(), t = setTimeout(() => ac.abort(), TIMEOUT);
  try {
    const response = await fetch(url, { ...options, signal: ac.signal });
    const body = options.method === 'HEAD' || !response.ok ? null : await response.json();
    return { response, body };
  } finally {
    clearTimeout(t);
  }
};

// Is there a file behind this address? Checked without downloading the photo.
async function photoExists(url) {
  if (/^(data|blob):/i.test(url)) return true;
  try {
    const { response } = await withTimeout(url, { method: 'HEAD' });
    if (response.status === 405 || response.status === 501) return !!(await loadPhoto(url));
    return response.ok;
  } catch {
    return false;
  }
}

/** pages come only from ./pages.json; keys such as "_guide" are ignored */
export async function loadPages() {
  let pages = [], problem = '';
  try {
    const { response, body } = await withTimeout('./pages.json', { cache: 'no-cache' });
    if (!response.ok) throw new Error('file not found (' + response.status + ')');
    const list = Array.isArray(body) ? body : body && body.pages;
    if (!Array.isArray(list)) throw new Error('it must be a list [ ... ]');
    pages = list.filter(p => p && (p.title || p.text || p.image))
      .map(p => ({ title: String(p.title || ''), text: String(p.text || ''), image: String(p.image || ''), date: p.date }));
    if (!pages.length) problem = 'pages.json has no pages yet.';
  } catch (e) {
    problem = 'pages.json could not be read: ' + e.message;
  }
  await Promise.all(pages.map(async p => { p.hasPhoto = !!p.image && await photoExists(p.image); }));
  return { pages, problem };
}

// ----- photos: loaded only near the open spread, dropped afterwards -----
const photos = new Map(); // url -> { img, promise }

export function loadPhoto(url) {
  let entry = photos.get(url);
  if (entry) return entry.promise;
  entry = { img: null };
  photos.set(url, entry);
  entry.promise = new Promise(resolve => {
    const img = new Image();
    const finish = ok => {
      clearTimeout(t);
      if (ok && img.naturalWidth) entry.img = img;
      else photos.delete(url); // allow another try later
      resolve(entry.img);
    };
    const t = setTimeout(() => finish(false), TIMEOUT);
    img.crossOrigin = 'anonymous';
    img.onload = () => finish(true);
    img.onerror = () => { console.warn('photo not loaded:', url); finish(false); };
    img.src = url;
  });
  return entry.promise;
}
export const readyPhoto = url => photos.get(url)?.img || null;
export function keepPhotos(urls) {
  for (const url of photos.keys()) if (!urls.has(url)) photos.delete(url);
}

// ----- fonts -----
const delay = ms => new Promise(r => setTimeout(r, ms));

/** Fonts first, so that measuring the text is right. */
export async function fontsReady() {
  if (!document.fonts) return;
  const link = document.getElementById('fonts');
  if (link && link.media !== 'all') {
    await Promise.race([new Promise(r => { link.addEventListener('load', r); link.addEventListener('error', r); }), delay(6000)]);
  }
  await Promise.race([
    Promise.all(['400 68px "Aref Ruqaa"', '700 105px "Aref Ruqaa"'].map(f => document.fonts.load(f, 'ابت Abc'))).catch(() => {}),
    delay(4000),
  ]);
}

// ----- pagination: wrap long lines and continue overflow on the next page -----
const LINE_WIDTH = 1220;

const graphemes = word => window.Intl && Intl.Segmenter
  ? Array.from(new Intl.Segmenter().segment(word), s => s.segment)
  : Array.from(word);

export function paginate(pages) {
  const g = document.createElement('canvas').getContext('2d');
  const wrap = (text, font) => {
    g.font = font;
    const out = [], fits = t => g.measureText(t).width <= LINE_WIDTH;
    for (const para of text.split(/\r\n?|\n/)) {
      let line = '';
      for (const word of para.split(' ')) {
        const next = line ? line + ' ' + word : word;
        if (fits(next)) { line = next; continue; }
        if (line) out.push(line);
        line = '';
        if (fits(word)) { line = word; continue; }
        for (const ch of graphemes(word)) { // a single word wider than the page
          if (line && !fits(line + ch)) { out.push(line); line = ''; }
          line += ch;
        }
      }
      out.push(line);
    }
    return out;
  };

  const book = [];
  pages.forEach((p, src) => {
    let title = p.title ? wrap(p.title, '700 105px "Aref Ruqaa",serif') : [];
    const lines = wrap(p.text, '68px "Aref Ruqaa",serif');
    if (title.length > 4) { lines.unshift(...title.slice(4)); title = title.slice(0, 4); }
    let first = true;
    do {
      if (!first) while (lines.length && !lines[0].trim()) lines.shift();
      const start = first ? 412 + Math.max(0, title.length - 1) * 120 : 225;
      const photo = first && p.hasPhoto ? p.image : null;
      const room = Math.max(0, Math.floor(((photo ? 840 : 1870) - start) / 105) + 1);
      book.push({ src, title: first ? title : [], lines: lines.splice(0, room), start, photo });
      first = false;
    } while (lines.some(l => l.trim()));
  });
  return book;
}
