const {test} = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const {JSDOM} = require('jsdom');
const read = name => fs.readFileSync('app/src/main/assets/' + name, 'utf8');

// The first-paint script (assets/univer-page-start.js): how a page arrives.
function page({motion = true, reduced = false} = {}) {
  const dom = new JSDOM('<html class="univer-mobile"><body></body></html>', {url: 'https://univer.kaznu.kz/student/attestation/', runScripts: 'outside-only'}), w = dom.window, timers = [];
  w.matchMedia = () => ({matches: reduced}); w.__univerMotion = motion;
  w.setTimeout = (run, ms) => { timers.push({run, ms}); return timers.length; };
  w.eval(read('univer-page-start.js'));
  return {w, root: w.document.documentElement, pass: ms => timers.filter(t => t.ms <= ms).forEach(t => t.run())};
}

test('a page rises once as it is shown and its score bars grow for a moment, then nothing is left on the page', () => {
  const p = page();
  assert.ok(!p.root.hasAttribute('data-univer-app-grow'), 'nothing moves under the cover');
  p.w.__univerPresentationV1.release();
  assert.ok(p.root.hasAttribute('data-univer-app-enter')); assert.ok(p.root.hasAttribute('data-univer-app-grow'));
  p.pass(900);
  assert.deepEqual(p.root.getAttributeNames().filter(n => n.startsWith('data-')), []);
  p.w.__univerPresentationV1.release(); assert.ok(!p.root.hasAttribute('data-univer-app-grow'), 'a second release repeats nothing');
  // The bars finish inside that moment.
  const [, length, delay] = read('univer-style.js').match(/animation:univer-bar-in (\d+)ms (\d+)ms/);
  assert.ok(+length + +delay < 900);
});

test('without motion a page and its bars are there at once', () => {
  for (const options of [{motion: false}, {reduced: true}]) {
    const p = page(options); p.w.__univerPresentationV1.release();
    assert.ok(!p.root.hasAttribute('data-univer-app-enter')); assert.ok(!p.root.hasAttribute('data-univer-app-grow'));
  }
});
