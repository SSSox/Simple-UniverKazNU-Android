const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const { JSDOM, VirtualConsole } = require('jsdom');

// A wide table fits the phone's width by default (down to 40 %), a clearly shrunk one gets an icon-only «Развернуть»,
// and two fingers zoom it in place; the chosen zoom survives the adapter's next pass.
const kotlin = fs.readFileSync('app/src/main/java/com/univerflow/kaznu/web/MobilePageAdapter.kt', 'utf8');
const scripts = JSON.parse('[' + kotlin.match(/val SCRIPTS = listOf\(([^)]*)\)/)[1] + ']');

function page() {
  const table = (id, width) => '<table class="inner" id="' + id + '" data-w="' + width + '"><tr><th>Место</th><th>Номинация</th></tr><tr><td>I</td><td>Синтетика</td></tr></table>';
  const html = '<html><head></head><body><table class="wrappertable"><tr id="l4"><td class="center">' +
    table('slight', 400) + table('wide', 720) + table('huge', 3600) + '</td></tr></table></body></html>';
  const w = new JSDOM(html, { url: 'https://univer.kaznu.kz/student/attendance/full/', runScripts: 'outside-only', virtualConsole: new VirtualConsole(), pretendToBeVisual: true }).window;
  w.CSS = { supports: () => true };
  w.CSSLayerBlockRule = function () {};
  w.matchMedia = () => ({ matches: false, addListener() {}, removeListener() {}, addEventListener() {}, removeEventListener() {} });
  w.HTMLElement.prototype.getClientRects = function () { return [{ width: 100, height: 30 }]; };
  w.scrollBy = () => {};
  // No page module reads the network here.
  w.fetch = () => new Promise(() => {});
  // Frames as timers: jsdom's own frames still run after close().
  w.requestAnimationFrame = callback => w.setTimeout(() => callback(Date.now()), 16);
  w.cancelAnimationFrame = id => w.clearTimeout(id);
  Object.defineProperty(w.HTMLElement.prototype, 'clientWidth', { configurable: true, get() { return 360; } });
  Object.defineProperty(w.HTMLElement.prototype, 'scrollWidth', { configurable: true, get() {
    const table = this.querySelector('table[data-w]');
    return table ? Number(table.dataset.w) : 360;
  } });
  scripts.forEach(name => w.eval(fs.readFileSync('app/src/main/assets/' + name, 'utf8')));
  w.__univerMobileV1.setEnabled(true, 'ru');
  return w;
}

const hintOf = (w, id) => w.document.getElementById(id).parentElement.previousElementSibling;
const shown = hint => !!hint && hint.matches('.univer-app-scroll-hint:not([hidden])');

function touch(w, box, type, points, target = box) {
  const event = new w.Event(type, { bubbles: true, cancelable: true });
  const list = points.map(([x, y]) => ({ clientX: x, clientY: y }));
  Object.defineProperty(event, 'touches', { value: type === 'touchend' ? [] : list });
  Object.defineProperty(event, 'changedTouches', { value: list });
  target.dispatchEvent(event);
  return event;
}
const wait = ms => new Promise(resolve => setTimeout(resolve, ms));

test('wide tables fit the screen; only clearly shrunk ones offer the expand icon', () => {
  const w = page(), doc = w.document;
  assert.equal(doc.getElementById('slight').style.zoom, '0.9');
  assert.equal(doc.getElementById('wide').style.zoom, '0.5');
  // Wider than 40 % allows: drawn at 40 % and still scrolls sideways.
  assert.equal(doc.getElementById('huge').style.zoom, '0.4');
  assert.equal(shown(hintOf(w, 'slight')), false);
  for (const id of ['wide', 'huge']) {
    const open = hintOf(w, id).querySelector('.univer-app-table-open');
    assert.ok(shown(hintOf(w, id)), id + ' offers the full-screen view');
    assert.equal(open.textContent, '', 'the button is an icon, without a word');
    assert.equal(open.getAttribute('aria-label'), 'Развернуть');
  }
  w.__univerMobileV1.setEnabled(false, 'ru');
  assert.ok(!doc.getElementById('wide').style.zoom, 'the table gets its own zoom back');
  w.close();
});

test('two fingers zoom a fitted table in place and the zoom stays through the next pass', async () => {
  const w = page(), doc = w.document, table = doc.getElementById('wide'), box = table.parentElement;
  const frame = () => new Promise(resolve => w.requestAnimationFrame(() => resolve()));
  assert.ok(touch(w, box, 'touchstart', [[100, 100], [140, 100]]).defaultPrevented, 'the page does not zoom instead');
  touch(w, box, 'touchmove', [[80, 100], [160, 100]]);
  await frame(); await frame();
  assert.equal(table.style.zoom, '1');
  touch(w, box, 'touchend', []);
  // A later pass (a resize, a late AJAX row) keeps what the student chose.
  w.__univerTablesV1.fit();
  assert.equal(table.style.zoom, '1');
  // Pinching back below the fit stops at the fit, and the table follows the width again.
  touch(w, box, 'touchstart', [[60, 100], [180, 100]]);
  touch(w, box, 'touchmove', [[110, 100], [130, 100]]);
  await frame(); await frame();
  touch(w, box, 'touchend', []);
  assert.equal(table.style.zoom, '0.5');
  // One finger scrolls the table as before.
  assert.equal(touch(w, box, 'touchstart', [[100, 100]]).defaultPrevented, false);
  w.close();
});

test('a double tap on a fitted table opens it; a tap on a link does not', async () => {
  const w = page(), doc = w.document, table = doc.getElementById('wide'), box = table.parentElement, cell = table.querySelector('td');
  const tapAt = (target, x) => { touch(w, box, 'touchstart', [[x, 100]], target); return touch(w, box, 'touchend', [[x, 100]], target); };
  const link = doc.createElement('a'); link.href = '#'; link.textContent = 'ссылка'; cell.appendChild(link);
  tapAt(link, 100); tapAt(link, 100);
  assert.equal(w.__univerTablesV1.isOpen(), false, 'taps on the site\'s own link stay the link\'s');
  tapAt(cell, 100);
  assert.ok(tapAt(cell, 104).defaultPrevented, 'the second tap neither zooms the page nor clicks');
  assert.equal(w.__univerTablesV1.isOpen(), true);
  assert.equal(doc.querySelector('.univer-app-table-viewer-stage>table'), table);
  w.__univerTablesV1.close();
  assert.equal(w.__univerTablesV1.isOpen(), false, 'Back is answered at once');
  await wait(1500);
  assert.equal(table.parentElement, box, 'the table is home once the view has flown back');
  assert.ok(!doc.querySelector('.univer-app-table-viewer'));
  assert.equal(box.style.minHeight, '', 'the box no longer holds the table\'s height');
  w.close();
});

test('pulling the open table down far enough closes it; a short pull springs back', async () => {
  const w = page(), doc = w.document, table = doc.getElementById('wide'), box = table.parentElement;
  assert.equal(w.__univerTablesV1.open(table), true);
  await wait(1200);
  const overlay = doc.querySelector('.univer-app-table-viewer'), scroller = overlay.querySelector('.univer-app-table-viewer-scroll');
  assert.equal(overlay.querySelector('.univer-app-table-viewer-backdrop').style.opacity, '1', 'fully open');
  // A finger moving at a calm pace: one move a frame.
  const pull = async (to, steps) => {
    touch(w, overlay, 'touchstart', [[100, 100]], scroller);
    for (let i = 1; i <= steps; i++) { touch(w, overlay, 'touchmove', [[100, 100 + to * i / steps]], scroller); await wait(40); }
    touch(w, overlay, 'touchend', [[100, 100 + to]], scroller);
  };
  await pull(60, 6);
  assert.equal(w.__univerTablesV1.isOpen(), true, 'a short pull keeps it open');
  await wait(1200);
  assert.match(scroller.style.transform, /translate\(0\.00px,0\.00px\) scale\(1\.0000\)/, 'and springs back');
  await pull(300, 10);
  assert.equal(w.__univerTablesV1.isOpen(), false, 'a long pull closes it');
  await wait(1500);
  assert.equal(table.parentElement, box);
  assert.ok(!doc.querySelector('.univer-app-table-viewer'));
  w.close();
});

test('Original during the flight back puts the table home at once', () => {
  const w = page(), doc = w.document, table = doc.getElementById('wide'), box = table.parentElement;
  w.__univerTablesV1.open(table);
  w.__univerTablesV1.close();
  w.__univerMobileV1.setEnabled(false, 'ru');
  assert.ok(!doc.querySelector('.univer-app-table-viewer'));
  assert.ok(table.isConnected && !table.closest('.univer-app-table-viewer'));
  w.close();
});

test('a pull that catches the opening flight, or turns into a pinch, still ends fully open', async () => {
  const w = page(), doc = w.document, table = doc.getElementById('wide');
  w.__univerTablesV1.open(table);
  const overlay = doc.querySelector('.univer-app-table-viewer'), scroller = overlay.querySelector('.univer-app-table-viewer-scroll');
  const backdrop = overlay.querySelector('.univer-app-table-viewer-backdrop');
  await wait(50);
  assert.ok(Number(backdrop.style.opacity) < 1, 'still flying open');
  touch(w, overlay, 'touchstart', [[100, 100]], scroller);
  for (let i = 1; i <= 3; i++) { touch(w, overlay, 'touchmove', [[100, 100 + 15 * i]], scroller); await wait(40); }
  touch(w, overlay, 'touchend', [[100, 145]], scroller);
  await wait(1200);
  assert.equal(backdrop.style.opacity, '1', 'the opening goes on after the short pull');
  touch(w, overlay, 'touchstart', [[100, 100]], scroller);
  for (let i = 1; i <= 3; i++) { touch(w, overlay, 'touchmove', [[100, 100 + 15 * i]], scroller); await wait(40); }
  touch(w, scroller, 'touchstart', [[100, 145], [160, 145]]);
  await wait(1200);
  assert.match(scroller.style.transform, /translate\(0\.00px,0\.00px\) scale\(1\.0000\)/, 'a second finger lets the pull settle back');
  assert.ok(!overlay.classList.contains('univer-app-table-viewer-pulling'));
  assert.equal(w.__univerTablesV1.isOpen(), true);
  w.close();
});

test('the view opens at the page zoom and the page takes back the zoom chosen in the view', async () => {
  const w = page(), doc = w.document, table = doc.getElementById('wide'), box = table.parentElement;
  assert.equal(table.style.zoom, '0.5');
  w.__univerTablesV1.open(table);
  const stage = doc.querySelector('.univer-app-table-viewer-stage');
  assert.equal(stage.style.zoom, '0.5', 'the same size as on the page: only the frame grows');
  doc.querySelector('.univer-app-table-viewer-bigger').click();
  assert.equal(stage.style.zoom, '0.625');
  w.__univerTablesV1.close();
  await wait(1500);
  assert.equal(table.parentElement, box);
  assert.equal(table.style.zoom, '0.625', 'lands at the zoom chosen in the view');
  w.__univerTablesV1.fit();
  assert.equal(table.style.zoom, '0.625', 'and keeps it through the next pass');
  w.close();
});
