const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const { JSDOM, VirtualConsole } = require('jsdom');

// News authors paint words themselves. A colour too pale for the white card is replaced by a readable one of the same
// meaning; a readable colour, a coloured background and the site's own markup in the original layout stay as written.
const kotlin = fs.readFileSync('app/src/main/java/com/univerflow/kaznu/web/MobilePageAdapter.kt', 'utf8');
const scripts = JSON.parse('[' + kotlin.match(/val SCRIPTS = listOf\(([^)]*)\)/)[1] + ']');
const ARTICLE = '<p><strong id="red" style="margin: 0px; color: #ed5c57 !important;">Срок до 30 ноября</strong> <span id="yellow" style="color:#ffcc00">важно</span> ' +
  '<span id="deep" style="color:#8a1f11">читается</span> <span id="plate" style="color:#ffffff;background-color:#1b5fa6">на плашке</span> ' +
  '<span style="background:#224466"><b id="inside" style="color:#ffffff">внутри плашки</b></span> <a id="link" href="/news/1" style="color:#ffcc00">ссылка</a></p>';

function page() {
  const jsdom = new JSDOM('<html><head></head><body><table class="wrappertable"><tr id="l4"><td class="center"><table class="inner"><tr><th>Дата</th><th>Новость</th></tr>' +
    '<tr class="news"><td><div class="date"><div class="day">10</div>11.2026</div></td><td>' + ARTICLE + '</td></tr></table></td></tr></table></body></html>',
  { url: 'https://univer.kaznu.kz/news/student/1', runScripts: 'outside-only', virtualConsole: new VirtualConsole(), pretendToBeVisual: true });
  const w = jsdom.window;
  Object.defineProperty(w.document, 'readyState', { value: 'complete', configurable: true });
  w.CSS = { supports: () => true }; w.CSSLayerBlockRule = function () {};
  w.matchMedia = () => ({ matches: false, addListener() {}, removeListener() {}, addEventListener() {}, removeEventListener() {} });
  w.fetch = () => new Promise(() => {});
  scripts.forEach(name => w.eval(fs.readFileSync('app/src/main/assets/' + name, 'utf8')));
  return w;
}

test('pale author colours in news get a readable role and come back in the original layout', () => {
  const w = page(), style = id => w.document.getElementById(id).getAttribute('style');
  const before = w.document.querySelector('tr.news').cells[1].innerHTML;
  w.__univerMobileV1.setEnabled(true, 'ru'); w.__univerStyleV1.apply(true);
  assert.equal(style('red'), 'margin: 0px; color: #ed5c57 !important;color:var(--u-danger)!important', 'last and as strong as the author\'s');
  assert.equal(style('yellow'), 'color:#ffcc00;color:var(--u-text)!important');
  ['deep', 'plate', 'inside', 'link'].forEach(id => assert.doesNotMatch(style(id), /var/, id));
  w.__univerMobileV1.setEnabled(false, 'ru'); w.__univerStyleV1.apply(false);
  assert.equal(w.document.querySelector('tr.news').cells[1].innerHTML, before);
  w.close();
});
