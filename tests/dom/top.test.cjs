const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const { JSDOM } = require('jsdom');

const script = fs.readFileSync('app/src/main/assets/univer-top.js', 'utf8');
// A 1000×800 window; `controls` are rectangles (viewport coordinates) that elementsFromPoint reports as links.
function page(body, controls = []) {
  const dom = new JSDOM('<!doctype html><html><body>' + body + '</body></html>', { url: 'https://univer.kaznu.kz/news/', runScripts: 'outside-only', pretendToBeVisual: true });
  const w = dom.window, d = w.document;
  Object.defineProperty(w, 'innerWidth', { configurable: true, value: 1000 });
  Object.defineProperty(w, 'innerHeight', { configurable: true, value: 800 });
  let y = 0; Object.defineProperty(w, 'scrollY', { configurable: true, get: () => y });
  const scrolls = []; w.scrollTo = (options) => { scrolls.push(options); y = options.top; };
  const nodes = controls.map((rect, i) => {
    const node = d.createElement('a'); node.href = '/news/' + i; node.textContent = 'link ' + i; d.body.appendChild(node);
    node.getBoundingClientRect = () => ({ ...rect, right: rect.left + rect.width, bottom: rect.top + rect.height });
    return { node, rect };
  });
  d.elementsFromPoint = (x, py) => {
    const hit = nodes.filter(({ rect }) => x >= rect.left && x <= rect.left + rect.width && py >= rect.top && py <= rect.top + rect.height).map(({ node }) => node);
    return hit.concat([d.body, d.documentElement]);
  };
  w.eval(script);
  const top = w.__univerTopV1;
  const host = () => d.getElementById('univer-app-top');
  const button = () => host()?.shadowRoot.querySelector('button');
  return { w, d, top, host, button, scrolls, scroll(to) { y = to; }, nodes };
}
const site = '<div id="site"><p>Новости</p></div>';

test('the button waits until the page is well down, then shows at the bottom right with its label', () => {
  const p = page(site);
  p.top.configure(true, 'ru');
  assert.ok(p.host(), 'the host is added once reading mode is on');
  assert.equal(p.button().classList.contains('on'), false, 'not at the top of the page');
  p.scroll(900); p.top.refresh();
  assert.equal(p.button().classList.contains('on'), false, 'one screen down is not yet far');
  p.scroll(2000); p.top.refresh();
  const b = p.button();
  assert.equal(b.classList.contains('on'), true);
  assert.equal(b.textContent, 'Наверх');
  assert.equal(b.type, 'button');
  assert.equal(b.style.bottom, '24px'); assert.equal(b.style.right, '24px');
  p.scroll(600); p.top.refresh();
  assert.equal(b.classList.contains('on'), false, 'back near the top it hides');
  p.w.close();
});

test('labels follow the app language', () => {
  for (const [lang, words] of [['kz', 'Жоғарыға'], ['en', 'Back to top'], ['xx', 'Наверх']]) {
    const p = page(site); p.top.configure(true, lang); p.scroll(2000); p.top.refresh();
    assert.equal(p.button().textContent, words, lang); p.w.close();
  }
});

test('a link under the bottom right corner moves the button above it, not over it', () => {
  // A link row across the lower right: y 700…760.
  const p = page(site, [{ left: 600, top: 700, width: 380, height: 60 }]);
  p.top.configure(true, 'ru'); p.scroll(2000); p.top.refresh();
  const b = p.button(), lift = parseInt(b.style.bottom, 10);
  assert.equal(b.classList.contains('on'), true);
  assert.equal(b.style.right, '24px');
  // The button's bottom edge (800 - lift) stays above the link's top edge with room to spare.
  assert.ok(800 - lift <= 700 - 6, 'button bottom ' + (800 - lift) + ' must clear the link top 700');
  p.w.close();
});

test('with the whole right side taken it goes to the left; with both sides taken it hides', () => {
  const right = { left: 700, top: 380, width: 300, height: 420 };
  const p = page(site, [right]);
  p.top.configure(true, 'ru'); p.scroll(2000); p.top.refresh();
  assert.equal(p.button().classList.contains('on'), true);
  assert.equal(p.button().style.left, '24px'); assert.equal(p.button().style.bottom, '24px');
  p.w.close();
  const q = page(site, [right, { left: 0, top: 380, width: 300, height: 420 }]);
  q.top.configure(true, 'ru'); q.scroll(2000); q.top.refresh();
  assert.equal(q.button().classList.contains('on'), false, 'no free spot, no button');
  q.w.close();
});

test('a clickable panel bigger than a quarter of the window does not push the button away', () => {
  const p = page(site, [{ left: 0, top: 100, width: 1000, height: 700 }]);
  p.top.configure(true, 'ru'); p.scroll(2000); p.top.refresh();
  assert.equal(p.button().classList.contains('on'), true);
  assert.equal(p.button().style.bottom, '24px');
  p.w.close();
});

test('the scroll bar of a box that scrolls sideways (an attendance matrix) moves the button above it', () => {
  const run = (overflows) => {
    const p = page(site), box = p.d.createElement('div'), rect = { left: 0, top: 560, width: 1000, height: 200 };
    box.style.overflowX = 'auto'; p.d.body.appendChild(box);
    box.getBoundingClientRect = () => ({ ...rect, right: rect.left + rect.width, bottom: rect.top + rect.height });
    // A 17 px bar along the bottom: the content box ends at 560 + 183 = 743.
    const size = { clientTop: 0, clientLeft: 0, clientHeight: 183, clientWidth: 1000, scrollHeight: 183, scrollWidth: overflows ? 2400 : 1000 };
    for (const key in size) Object.defineProperty(box, key, { configurable: true, value: size[key] });
    const inside = (x, y) => x >= rect.left && x < rect.left + rect.width && y >= rect.top && y < rect.top + rect.height;
    p.d.elementsFromPoint = (x, y) => (inside(x, y) ? [box] : []).concat([p.d.body, p.d.documentElement]);
    p.top.configure(true, 'ru'); p.scroll(2000); p.top.refresh();
    const b = p.button(), state = { on: b.classList.contains('on'), right: b.style.right, lift: parseInt(b.style.bottom, 10) };
    p.w.close();
    return state;
  };
  const bar = run(true);
  assert.equal(bar.on, true); assert.equal(bar.right, '24px');
  assert.ok(800 - bar.lift <= 743 - 6, 'button bottom ' + (800 - bar.lift) + ' must clear the scroll bar top 743');
  // The same box with nothing to scroll has no bar: the button keeps its corner.
  const plain = run(false);
  assert.equal(plain.on, true); assert.equal(plain.lift, 24);
});

test('an open dialog hides the button until it closes', () => {
  const p = page(site + '<div id="simplemodal-container">Окно</div>');
  const dialog = p.d.getElementById('simplemodal-container');
  dialog.getClientRects = () => [{ width: 300, height: 200 }];
  p.top.configure(true, 'ru'); p.scroll(2000); p.top.refresh();
  assert.equal(p.button().classList.contains('on'), false);
  dialog.remove(); p.top.refresh();
  assert.equal(p.button().classList.contains('on'), true);
  p.w.close();
});

test('a click scrolls to the top smoothly, moves focus to the first control and hides the button', () => {
  const p = page('<header><a id="brand" href="/">Univer</a></header>' + site);
  const brand = p.d.getElementById('brand'); brand.getClientRects = () => [{ width: 80, height: 20 }];
  p.top.configure(true, 'ru'); p.scroll(2000); p.top.refresh();
  p.button().click();
  assert.equal(JSON.stringify(p.scrolls.at(-1)), JSON.stringify({ top: 0, left: 0, behavior: 'smooth' }));
  assert.equal(p.d.activeElement, brand);
  assert.equal(p.button().classList.contains('on'), false);
  p.w.close();
});

test('with motion turned off in the app the jump is instant', () => {
  const p = page(site);
  p.w.__univerMotion = false;
  p.top.configure(true, 'ru'); p.scroll(2000); p.top.refresh();
  p.button().click();
  assert.equal(p.scrolls.at(-1).behavior, 'auto');
  assert.equal(p.button().classList.contains('still'), true);
  p.w.close();
});

test('Original removes the button and leaves the site nodes as they were', () => {
  const p = page(site);
  const before = Array.from(p.d.body.childNodes);
  p.top.configure(true, 'ru'); p.scroll(2000); p.top.refresh();
  p.top.configure(false, 'ru');
  assert.equal(p.host(), null);
  assert.deepEqual(Array.from(p.d.body.childNodes), before);
  p.top.refresh(); assert.equal(p.host(), null, 'a late refresh adds nothing back');
  p.w.close();
});

test('a page that replaced its body gets the button back on the next check', () => {
  const p = page(site);
  p.top.configure(true, 'ru'); p.scroll(2000); p.top.refresh();
  p.d.body.innerHTML = '<p>new content</p>';
  assert.equal(p.host(), null);
  p.top.refresh();
  assert.ok(p.host()); assert.equal(p.button().classList.contains('on'), true);
  p.w.close();
});

test('the phone passes a larger size and edge gap for the thumb', () => {
  const p = page(site);
  p.top.configure(true, 'ru', { edge: 16, height: 48 }); p.scroll(2000); p.top.refresh();
  const b = p.button();
  assert.equal(b.style.height, '48px'); assert.equal(b.style.borderRadius, '24px');
  assert.equal(b.style.bottom, '16px'); assert.equal(b.style.right, '16px');
  p.w.close();
});

test('the phone keeps the button in its corner at every stop, even over a link, and still hides for a dialog', () => {
  // Full-width schedule rows put a link under the corner at most stops; the free-spot search moved the button each time.
  const p = page(site + '<div class="univer-app-add-layer" hidden></div>', [{ left: 0, top: 700, width: 1000, height: 30 }, { left: 600, top: 740, width: 400, height: 40 }]);
  p.top.configure(true, 'ru', { edge: 16, height: 48, anchored: true });
  const b = () => p.button();
  for (const to of [2000, 2600, 3300]) {
    p.scroll(to); p.top.refresh();
    assert.equal(b().classList.contains('on'), true, 'shown at ' + to);
    assert.equal(b().style.bottom, '16px'); assert.equal(b().style.right, '16px'); assert.notEqual(b().style.left, '16px');
  }
  const layer = p.d.querySelector('.univer-app-add-layer');
  layer.hidden = false; layer.getClientRects = () => [{ width: 1000, height: 800 }];
  p.top.refresh(); assert.equal(b().classList.contains('on'), false, 'an open sheet hides it');
  // Without the option (Windows) the same page still moves the button off the links.
  const free = page(site, [{ left: 0, top: 700, width: 1000, height: 30 }, { left: 600, top: 740, width: 400, height: 40 }]);
  free.top.configure(true, 'ru', { edge: 16, height: 48 }); free.scroll(2000); free.top.refresh();
  assert.notEqual(free.button().style.bottom, '16px');
  free.w.close(); p.w.close();
});

test('the phone keeps its button in place, rising into it while fading and taking no taps while hidden; still and reduced motion drop the movement', () => {
  const p = page(site);
  p.top.configure(true, 'ru', { edge: 16, lift: 28, height: 48, anchored: true }); p.scroll(2000); p.top.refresh();
  const b = p.button();
  assert.equal(b.style.bottom, '28px'); assert.equal(b.style.right, '16px');
  assert.equal(b.classList.contains('fixed'), true);
  const css = b.getRootNode().querySelector('style').textContent;
  const rule = css.match(/\.top\.fixed\{([^}]*)\}/)[1], on = css.match(/\.top\.fixed\.on\{([^}]*)\}/)[1];
  // Hidden: a little lower and smaller, no taps; shown: in place. Only opacity and transform move, never its position.
  assert.match(rule, /transform:translateY\(12px\)/); assert.match(rule, /pointer-events:none/);
  assert.match(on, /transform:none/); assert.match(on, /pointer-events:auto/);
  assert.doesNotMatch(rule + on, /bottom/);
  assert.match(css, /\.top\.fixed\.still,\.top\.fixed\.still\.on\{transition:none;transform:none\}/);
  assert.match(css, /prefers-reduced-motion:reduce\)\{[^}]*\.top\.fixed,\.top\.fixed\.on\{transform:none/);
  // Windows keeps the slide and the climb.
  const free = page(site);
  free.top.configure(true, 'ru', { edge: 16, height: 48 }); free.scroll(2000); free.top.refresh();
  assert.equal(free.button().classList.contains('fixed'), false);
  free.w.close(); p.w.close();
});

test('the phone button is a round arrow right above the site assistant button, on its vertical line, and returns to the corner while its window is open', () => {
  const p = page(site + '<button id="kc-launch"></button>');
  const chat = p.d.getElementById('kc-launch');
  // 58 px round button 14 px from the right and bottom edges of the 1000×800 window.
  chat.getBoundingClientRect = () => ({ left: 928, top: 728, width: 58, height: 58, right: 986, bottom: 786 });
  p.top.configure(true, 'ru', { edge: 16, lift: 28, height: 48, anchored: true }); p.scroll(2000); p.top.refresh();
  const b = p.button();
  assert.equal(b.style.width, '48px', 'as wide as it is tall: a circle'); assert.equal(b.style.borderRadius, '24px');
  assert.equal(b.getAttribute('aria-label'), 'Наверх', 'the word stays its accessible name');
  assert.equal(b.style.right, '19px', 'centred on the assistant: 14 + (58 - 48) / 2'); assert.ok(!/px$/.test(b.style.left), 'not pinned to the left');
  assert.equal(b.style.bottom, '84px', 'above it: 800 - 728 + 12');
  const css = p.host().shadowRoot.querySelector('style').textContent;
  assert.match(css, /\.top\.fixed span\{position:absolute;width:1px;height:1px;overflow:hidden/, 'the word is not drawn');
  chat.classList.add('is-hidden'); p.top.refresh();
  assert.equal(b.style.right, '16px'); assert.equal(b.style.bottom, '28px');
  // Windows keeps its pill with the word.
  const free = page(site);
  free.top.configure(true, 'ru', { edge: 16, height: 48 }); free.scroll(2000); free.top.refresh();
  assert.equal(free.button().style.width, ''); assert.equal(free.button().hasAttribute('aria-label'), false);
  free.w.close(); p.w.close();
});
