// "Read Clearly": an HTML view of the pages.
import { free } from './canvas.js';
import { loadPhoto } from './pages.js';
import { polaroid } from './page-art.js';

export function createReader() {
  const $ = id => document.getElementById(id);
  const modal = $('readerModal'), readBtn = $('readClearlyBtn'), body = $('body');
  let pages = [], page = 0, ticket = 0;

  const isReading = () => modal.classList.contains('is-visible');
  const clear = () => { body.querySelectorAll('canvas').forEach(c => free(c)); body.textContent = ''; };

  function show(i) {
    const len = pages.length;
    page = Math.max(0, Math.min(len - 1, i));
    const p = pages[page] || { title: '', text: '' };
    const node = (tag, text, cls) => {
      const x = document.createElement(tag);
      if (text) { x.textContent = text; x.dir = 'auto'; }
      if (cls) x.className = cls;
      return x;
    };
    clear();
    const heading = node('h2', p.date || (len ? 'Page ' + (page + 1) + ' of ' + len : ''));
    heading.append(node('b', p.title));
    body.append(heading, node('div', '❖', 'orn'), node('p', p.text));
    body.scrollTop = 0;
    $('prev').disabled = page === 0;
    $('next').disabled = page >= len - 1;
    const mine = ++ticket;
    if (p.hasPhoto) loadPhoto(p.image).then(img => {
      if (!img || mine !== ticket) return;
      try { const c = polaroid(img); c.className = 'snap'; body.append(c); }
      catch (e) { console.warn('photo:', p.image, e.message); }
    });
  }

  function close() {
    if (!isReading()) return;
    modal.classList.remove('is-visible');
    ticket++;
    clear();
    readBtn.inert = false;
    if (readBtn.classList.contains('is-visible')) readBtn.focus({ preventScroll: true });
  }

  /** index() gives the page to start from. */
  function init(list, index) {
    pages = list;
    readBtn.onclick = () => {
      modal.classList.add('is-visible');
      readBtn.inert = true;
      show(index());
      $('x').focus();
    };
    $('next').onclick = () => show(page + 1);
    $('prev').onclick = () => show(page - 1);
    $('x').onclick = close;
    modal.onclick = e => { if (e.target === modal) close(); };
  }

  return {
    init, isReading, close,
    step: d => show(page + d),
    setButton: on => readBtn.classList.toggle('is-visible', on),
  };
}
