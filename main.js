// Entry point.
import { loadPages, fontsReady, paginate } from './pages.js';
import { createStage } from './stage.js';
import { createBook } from './book.js';
import { loadBear } from './bear.js';
import { addSignature } from './signature.js';
import { createController } from './controller.js';
import { createReader } from './reader.js';

const say = message => { document.getElementById('status').textContent = message; };

// the local copy first, public copies only if it fails
const THREE_SOURCES = [
  './three.min.js',
  'https://cdnjs.cloudflare.com/ajax/libs/three.js/r128/three.min.js',
  'https://unpkg.com/three@0.128.0/build/three.min.js',
  'https://cdn.jsdelivr.net/npm/three@0.128.0/build/three.min.js',
];

async function loadThree() {
  for (const src of THREE_SOURCES) {
    if (window.THREE) break;
    await new Promise(done => {
      const s = document.createElement('script'), t = setTimeout(done, 8000);
      s.src = src;
      s.onload = s.onerror = () => { clearTimeout(t); done(); };
      document.head.append(s);
    });
  }
  return !!window.THREE;
}

async function start() {
  ['contextmenu', 'copy', 'cut', 'selectstart', 'dragstart'].forEach(n => document.addEventListener(n, e => e.preventDefault()));

  const data = loadPages(); // runs while three.js arrives
  if (!await loadThree()) { say('The book could not load. Check your connection and refresh.'); return; }
  const { pages, problem } = await data;
  await fontsReady();
  const pageList = paginate(pages);

  let controller = null;
  const invalidate = () => controller && controller.invalidate();
  const stage = createStage(document.getElementById('c'), invalidate);
  const book = createBook(stage, pageList, invalidate);
  const reader = createReader();
  controller = createController(stage, book, {
    isReading: reader.isReading, closeReader: reader.close, showInReader: reader.step, setReadButton: reader.setButton,
  });
  reader.init(pages, () => {
    const i = Math.max(0, 2 * controller.count() - 1);
    return pageList[i] ? pageList[i].src : pages.length - 1;
  });

  loadBear(book, invalidate);
  addSignature(book, invalidate);
  book.ensure(0);
  stage.resize();
  await book.firstPhotos();
  say(problem);
  if (document.fonts) document.fonts.addEventListener('loadingdone', book.redraw);
}

start().catch(e => {
  console.error(e);
  say('The book could not start on this device. Try refreshing the page.');
});
