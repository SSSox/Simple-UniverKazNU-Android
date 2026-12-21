const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const { JSDOM, VirtualConsole } = require('jsdom');

// The bottom bar hides and shows while the news scroll, so the WebView's height (and the window's resize) changes
// over and over. Measuring every article on each of them made the news page stutter: with ResizeObserver the folds
// follow the articles' own size, and the window's resize is only the fallback for WebViews without it.
const kotlin = fs.readFileSync('app/src/main/java/com/univerflow/kaznu/web/MobilePageAdapter.kt', 'utf8');
const scripts = JSON.parse('[' + kotlin.match(/val SCRIPTS = listOf\(([^)]*)\)/)[1] + ']');
const article = n => '<tr class="news"><td><div class="date"><div class="day">10</div>01.2026</div></td><td><p>Синтетическая новость ' + n + '</p></td></tr>';
const body = '<table class="wrappertable"><tr id="l4"><td class="center"><table class="inner"><tr><th>Дата</th><th>Новость</th></tr>' +
  article(1) + article(2) + '</table><table><tr><td class="tb">Страница 1</td></tr></table></td></tr></table>';

function page(observer) {
  const jsdom = new JSDOM('<html><head></head><body>' + body + '</body></html>', { url: 'https://univer.kaznu.kz/news/student', runScripts: 'outside-only', virtualConsole: new VirtualConsole(), pretendToBeVisual: true });
  const w = jsdom.window;
  Object.defineProperty(w.document, 'readyState', { value: 'complete', configurable: true });
  w.CSS = { supports: () => true };
  w.CSSLayerBlockRule = function () {};
  w.matchMedia = () => ({ matches: false, addListener() {}, removeListener() {}, addEventListener() {}, removeEventListener() {} });
  w.fetch = () => new Promise(() => {});
  if (observer) w.ResizeObserver = class { observe() {} unobserve() {} disconnect() {} };
  else delete w.ResizeObserver;
  const measured = { count: 0 }, rect = w.Element.prototype.getBoundingClientRect;
  w.Element.prototype.getBoundingClientRect = function () {
    if (this.classList.contains('univer-app-news-body')) measured.count++;
    return rect.call(this);
  };
  scripts.forEach(name => w.eval(fs.readFileSync('app/src/main/assets/' + name, 'utf8')));
  w.__univerMobileV1.setEnabled(true, 'ru'); w.__univerStyleV1.apply(true);
  return { w, measured };
}
const wait = ms => new Promise(resolve => setTimeout(resolve, ms));

test('a window resize (the bottom bar sliding) does not measure the news articles again when ResizeObserver exists', async () => {
  const p = page(true);
  await wait(50);
  assert.ok(p.w.document.querySelector('.univer-app-news-body'), 'the articles were not folded');
  const before = p.measured.count;
  for (let i = 0; i < 5; i++) { p.w.dispatchEvent(new p.w.Event('resize')); await wait(5); }
  await wait(50);
  assert.equal(p.measured.count, before);
});

test('without ResizeObserver the window resize still refreshes the folds', async () => {
  const p = page(false);
  await wait(50);
  const before = p.measured.count;
  p.w.dispatchEvent(new p.w.Event('resize'));
  await wait(50);
  assert.ok(p.measured.count > before);
});
