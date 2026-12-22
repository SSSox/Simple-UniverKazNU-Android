const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const { JSDOM } = require('jsdom');

// The dark text of an adapter stylesheet is worked out once per app session, not on every page.
const palette = fs.readFileSync('app/src/main/assets/univer-palette.js', 'utf8');
const CSS = '.a{color:#1b5fa6;background:#ffffff}.b{border-color:#d7e0ea}';
function page(saved = {}) {
  const w = new JSDOM('<html><head></head><body></body></html>', { url: 'https://univer.kaznu.kz/news/student', runScripts: 'outside-only' }).window;
  Object.entries(saved).forEach(([key, value]) => w.sessionStorage.setItem(key, value));
  w.eval(palette); w.__univerDark = true;
  return w;
}
const fill = (w, css) => { const style = w.document.createElement('style'); w.__univerPaletteV1.fill(style, css); return style.textContent; };
const kept = w => Object.fromEntries(Object.keys(w.sessionStorage).map(key => [key, w.sessionStorage.getItem(key)]));

test('a stylesheet darkened on one page is taken from the session on the next; a changed one is darkened anew', () => {
  const first = page(), dark = fill(first, CSS);
  assert.notEqual(dark, CSS);
  assert.equal(dark, first.__univerPaletteV1.darken(CSS));
  const saved = kept(first), key = Object.keys(saved).find(name => name.startsWith('univer.app.dark.v1:'));
  assert.equal(saved[key], dark);
  first.close();
  // The next page reads the stored text (marked here to tell it from a fresh one) instead of darkening again.
  const next = page({ ...saved, [key]: dark + '/*kept*/' });
  assert.equal(fill(next, CSS), dark + '/*kept*/');
  const changed = CSS.replace('#d7e0ea', '#e6ecf3');
  assert.equal(fill(next, changed), next.__univerPaletteV1.darken(changed));
  assert.equal(JSON.parse(next.sessionStorage.getItem('univer.app.dark-index.v1')).length, 2);
  // Light pages store nothing.
  next.__univerDark = false;
  assert.equal(fill(next, '.c{color:#000}'), '.c{color:#000}');
  assert.equal(JSON.parse(next.sessionStorage.getItem('univer.app.dark-index.v1')).length, 2);
  next.close();
});

test('in the dark an icon drawn through a mask takes the light ink of the text, a button keeps the deep fill', () => {
  const w = page(), dark = w.__univerPaletteV1.darken;
  assert.equal(dark('.a::before{background:var(--u-brand); mask:url(x) center/contain no-repeat}'), '.a::before{background:var(--u-brand); mask:url(x) center/contain no-repeat}');
  assert.equal(dark('.a::before{background:#fff; -webkit-mask:var(--i)}'), '.a::before{background:#fff; -webkit-mask:var(--i)}');
  assert.equal(dark('.b{background:var(--u-brand); color:#fff}'), '.b{background:var(--u-brand-fill); color:#fff}');
  assert.equal(dark('.b{background:var(--u-brand); mask:none}'), '.b{background:var(--u-brand-fill); mask:none}');
  w.close();
});

test('without storage the stylesheet is still darkened', () => {
  const w = page();
  Object.defineProperty(w, 'sessionStorage', { get() { throw new Error('denied'); } });
  assert.equal(fill(w, CSS), w.__univerPaletteV1.darken(CSS));
  w.close();
});

test('in the dark the printed syllabus control rows and headings take dark counterparts of their inline pink and grey', () => {
  const w = page();
  w.document.body.innerHTML = '<table><thead style="background-color: #d5d5d5;"><tr><th>Неделя</th></tr></thead><tbody><tr style="background-color: #f0d1d1;"><td>Рубежный контроль 1</td></tr></tbody></table>';
  w.__univerPaletteV1.sync(w.document, true);
  const css = w.document.getElementById('univer-app-site-dark').textContent;
  assert.match(css, /\[style\*="background-color: #f0d1d1" i\][^{]*\{background-color:#3a2528!important/);
  assert.match(css, /\[style\*="background-color: #d5d5d5" i\][^{]*\{background-color:#2a3441!important/);
  w.close();
});

test('in the dark a notice the news editor wrote in #ff0000, #008000 or rgb() is as light as one written by name', () => {
  const w = page();
  w.document.body.innerHTML = ['color:red', 'color:#ff0000', 'color: #FF0000;', 'color: rgb(255, 0, 0)', 'color:#008000', 'color: #0000ff', 'color:#ff0000;background:#ffff00'].map(s => `<p style="${s}">Внимание</p>`).join('');
  w.__univerPaletteV1.sync(w.document, true);
  const sheet = w.document.getElementById('univer-app-site-dark');
  const shade = node => Array.from(sheet.textContent.matchAll(/:root\.univer-app-dark body (:is\([^{}]*?\)(?::not\([^{}]*?\))?)\{color:(#[0-9a-f]{6})!important\}/g)).filter(m => node.matches(m[1])).map(m => m[2])[0];
  assert.deepEqual(Array.from(w.document.querySelectorAll('p'), shade), ['#ff8c82', '#ff8c82', '#ff8c82', '#ff8c82', '#7fd6a2', '#8ebbf0', undefined]);
  w.close();
});
