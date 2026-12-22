const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const { JSDOM } = require('jsdom');

const script = fs.readFileSync('app/src/main/assets/univer-dock.js', 'utf8');
const style = fs.readFileSync('app/src/main/assets/univer-style.js', 'utf8');
const rect = (top, bottom) => ({ top, bottom, left: 16, right: 360, width: 344, height: bottom - top, x: 16, y: top });

// An 800 px tall window with Бакалавр's grades panel open below the sticky header and one news article open further on.
function page({ mobile = true } = {}) {
  const dom = new JSDOM(`<!doctype html><html class="${mobile ? 'univer-mobile' : ''}"><body>
    <div id="l1"><div class="header">Univer</div></div>
    <div id="l4">
      <section class="univer-app-overview"><div class="univer-app-overview-head"><h2>Успеваемость</h2></div>
        <div class="univer-app-overview-body"><ul id="grades"><li>Социология</li><li>Психология</li></ul>
          <button type="button" class="univer-app-overview-more" aria-expanded="true">Свернуть</button></div></section>
      <table class="univer-app-news"><tr class="news"><td></td><td><div class="univer-app-news-body" id="article">Конкурс</div>
        <button type="button" class="univer-app-news-toggle" aria-expanded="false">Показать полностью</button></td></tr></table>
    </div></body></html>`, { url: 'https://univer.kaznu.kz/student/bachelor/', runScripts: 'outside-only', pretendToBeVisual: true });
  const w = dom.window, d = w.document;
  Object.defineProperty(w, 'innerHeight', { configurable: true, value: 800 });
  let y = 2000; Object.defineProperty(w, 'scrollY', { configurable: true, get: () => y });
  const scrolls = []; w.scrollTo = (options) => { scrolls.push(options); y = options.top; };
  const boxes = new Map();
  const place = (node, top, bottom) => { boxes.set(node, rect(top, bottom)); node.getBoundingClientRect = () => boxes.get(node); node.getClientRects = () => [boxes.get(node)]; };
  const $ = (s) => d.querySelector(s);
  place($('#l1 .header'), 0, 52);
  place($('.univer-app-overview'), -400, 1500);
  place($('#grades'), -300, 1400);
  // Sticky draws the riding button 16 px above the window's bottom edge.
  place($('.univer-app-overview-more'), 740, 784);
  place($('#article'), 900, 2600);
  place($('.univer-app-news-toggle'), 2608, 2652);
  w.eval(script);
  return { w, d, $, place, scrolls, dock: w.__univerDockV1, docked: (s) => $(s).getAttribute('data-univer-docked') };
}

test('an open list\'s collapse rides the bottom edge while the list goes on below the screen', () => {
  const p = page();
  p.dock.refresh();
  assert.equal(p.docked('.univer-app-overview-more'), 'true', 'the list ends at 1400, below the 800 px window: the button floats over it');
  assert.equal(p.$('.univer-app-news-toggle').hasAttribute('data-univer-docked'), false, 'a folded article\'s button is not a collapse and is left alone');
});

test('it stands back in its place once the list\'s real end is on screen', () => {
  const p = page();
  p.dock.refresh();
  // Scrolled on: the list ends at 640 and the button stands in the page 8 px under it.
  p.place(p.$('#grades'), -1060, 640);
  p.place(p.$('.univer-app-overview-more'), 648, 692);
  p.dock.refresh();
  assert.equal(p.docked('.univer-app-overview-more'), 'false');
  // Scrolled back up: it rides again.
  p.place(p.$('#grades'), -100, 1600);
  p.place(p.$('.univer-app-overview-more'), 740, 784);
  p.dock.refresh();
  assert.equal(p.docked('.univer-app-overview-more'), 'true');
});

test('an opened news article\'s collapse rides the same way, and a closed one loses the mark', () => {
  const p = page();
  const toggle = p.$('.univer-app-news-toggle');
  toggle.setAttribute('aria-expanded', 'true');
  p.place(p.$('#article'), 100, 2600);
  p.place(toggle, 740, 784);
  p.dock.refresh();
  assert.equal(p.docked('.univer-app-news-toggle'), 'true');
  toggle.setAttribute('aria-expanded', 'false');
  p.dock.refresh();
  assert.equal(toggle.hasAttribute('data-univer-docked'), false, 'folded again: no floating look left behind');
});

test('riding, it fills the row up to the assistant\'s column, and its fade spans the card', () => {
  const p = page();
  const chat = p.d.createElement('button'); chat.id = 'kc-launch'; p.d.body.appendChild(chat);
  // The 360 px window: the assistant's 58 px button 14 px from the right; the card 16..344, its body padded 16 px.
  p.place(chat, 538, 596); chat.getBoundingClientRect = () => ({ ...rect(538, 596), left: 288, right: 346, width: 58 });
  const body = p.$('.univer-app-overview-body');
  body.style.padding = '0 16px';
  body.getBoundingClientRect = () => ({ ...rect(-300, 1450), left: 16, right: 344, width: 328 });
  p.$('.univer-app-overview').getBoundingClientRect = () => ({ ...rect(-400, 1500), left: 16, right: 344, width: 328 });
  p.dock.refresh();
  const button = p.$('.univer-app-overview-more');
  assert.equal(button.style.getPropertyValue('--univer-dock-room'), '52px', 'content ends at 328, the assistant starts at 288: 40 + 12');
  assert.equal(button.style.getPropertyValue('--univer-dock-left'), '16px');
  assert.equal(button.style.getPropertyValue('--univer-dock-right'), '16px');
  chat.classList.add('is-hidden'); p.dock.refresh();
  assert.equal(button.style.getPropertyValue('--univer-dock-room'), '0px', 'no assistant and no «Наверх»: the whole row');
  // Without the assistant the round «Наверх» keeps the corner while it shows.
  const host = p.d.createElement('div'); host.id = 'univer-app-top'; p.d.body.appendChild(host);
  const arrow = p.d.createElement('button'); arrow.className = 'top on'; host.attachShadow({ mode: 'open' }).appendChild(arrow);
  arrow.getBoundingClientRect = () => ({ ...rect(534, 582), left: 296, right: 344, width: 48 });
  p.dock.refresh();
  assert.equal(button.style.getPropertyValue('--univer-dock-room'), '44px', 'content ends at 328, «Наверх» starts at 296: 32 + 12');
});

test('Original layout marks nothing', () => {
  const p = page({ mobile: false });
  p.dock.refresh();
  assert.equal(p.$('.univer-app-overview-more').hasAttribute('data-univer-docked'), false);
});

test('a collapse pressed from below brings the card back, its heading just under the sticky header', async () => {
  const p = page();
  const button = p.$('.univer-app-overview-more');
  button.addEventListener('click', () => button.setAttribute('aria-expanded', 'false'));
  button.click();
  await new Promise((resolve) => setTimeout(resolve, 5));
  assert.deepEqual(JSON.parse(JSON.stringify(p.scrolls)), [{ top: 2000 - 400 - 60, behavior: 'instant' }], 'card top -400 goes to 60: the 52 px header plus 8');
  p.scrolls.length = 0;
  p.place(p.$('.univer-app-overview'), 200, 600);
  button.setAttribute('aria-expanded', 'true');
  button.click();
  await new Promise((resolve) => setTimeout(resolve, 5));
  assert.deepEqual(p.scrolls, [], 'a heading already on screen does not move');
});

test('the style sheet gives every collapse the module watches a sticky place, with motion behind the still switch', () => {
  for (const cls of ['univer-app-overview-more', 'univer-app-news-toggle', 'univer-app-task-more', 'univer-scr-more']) {
    assert.ok(script.includes('button.' + cls + '[aria-expanded="true"]'), cls + ' is watched');
  }
  const sticky = style.match(/[^\n]*\[aria-expanded=true\]:not\(\[hidden\]\) \{ position:sticky!important; bottom:16px;[^\n]*/);
  assert.ok(sticky, 'the open collapse is sticky at the bottom edge');
  for (const cls of ['univer-app-overview-more', 'univer-app-news-toggle', 'univer-app-task-more', 'univer-scr-more']) assert.ok(sticky[0].includes('button.' + cls), cls + ' is sticky');
  assert.match(style, /@media \(prefers-reduced-motion:no-preference\) \{\n html:root:root:root\.univer-mobile:not\(\.univer-app-still\) #l4 :is\(button\.univer-app-overview-more[^\n]*transition:/);
});
