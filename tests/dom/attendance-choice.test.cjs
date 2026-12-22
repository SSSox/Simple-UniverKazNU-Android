const {test} = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const {JSDOM} = require('jsdom');

const read = name => fs.readFileSync('app/src/main/assets/' + name, 'utf8');
const lesson = (id, sum) => `<tr class="mid"><td class="ts"><a class="lt" href="/student/attendance/show/${id}/2026/1">лекция - Teacher ${id}</a></td></tr>` +
  `<tr><td><table class="inner"><tr><th rowspan="2">РК1</th><th>01.09</th><th>Сумма</th></tr><tr><td>${sum}</td><td>${sum}</td></tr></table></td></tr>`;
const JOURNAL = '<table class="wrappertable"><tr id="l4"><td class="center"><table class="mt">' +
  '<tr class="top"><td class="ct">Социология ([РК1 + РК2 + Экз] (100)) 01.09.2026 - 12.12.2026</td></tr>' + lesson(1, 5) +
  '<tr class="top"><td class="ct">Психология ([РК1 + РК2 + Экз] (100)) 01.09.2026 - 12.12.2026</td></tr>' + lesson(3, 3) +
  '</table></td></tr></table>';
const KEY = 'univer.mobile.attendance-course.v1:/student/attendance/full/';

// Each visit is a new document: the session storage of the tab carries over, like a reload in the app.
async function visit(storage) {
  const dom = new JSDOM('<!doctype html><html><body>' + JOURNAL + '</body></html>', {url: 'https://univer.kaznu.kz/student/attendance/full/', runScripts: 'outside-only'});
  const w = dom.window;
  for (const [k, v] of Object.entries(storage)) w.sessionStorage.setItem(k, v);
  if (w.document.readyState === 'loading') await new Promise(done => w.document.addEventListener('DOMContentLoaded', done));
  w.eval(read('univer-dom.js')); w.eval(read('univer-attendance.js'));
  w.__univerAttendanceV1.apply('ru');
  const pressed = () => w.document.querySelector('.univer-app-attendance-courses button[aria-pressed=true]');
  const kept = () => Object.fromEntries(Array.from({length: w.sessionStorage.length}, (_, i) => [w.sessionStorage.key(i), w.sessionStorage.getItem(w.sessionStorage.key(i))]));
  return {w, d: w.document, pressed, kept};
}

test('a course or class type the student picks is not kept: the next visit shows every course and type', async () => {
  const p = await visit({});
  assert.equal(p.pressed().dataset.course, 'all');
  Array.from(p.d.querySelectorAll('.univer-app-attendance-courses button')).find(b => b.textContent === 'Психология').click();
  assert.equal(p.pressed().textContent, 'Психология');
  p.d.querySelector('.univer-app-attendance-filters button[data-kind=lecture]').click();
  const left = p.kept();
  p.w.close();
  assert.deepEqual(left, {}, 'nothing about the choice is stored');
  const again = await visit(left);
  assert.equal(again.pressed().dataset.course, 'all');
  assert.equal(again.d.querySelector('.univer-app-attendance-filters button[aria-pressed=true]')?.dataset.kind ?? 'all', 'all');
  again.w.close();
});

test('a course handed over from another page opens once and is gone on the next visit', async () => {
  const p = await visit({[KEY]: 'name:психология', 'univer.mobile.attendance-course.v1:/student/attendance/full': 'name:социология',
    'univer.mobile.attendance-kind.v1': 'seminar'});
  assert.equal(p.pressed().textContent, 'Психология', 'the hand-off for this address wins');
  const left = p.kept();
  p.w.close();
  assert.deepEqual(left, {}, 'both spellings of the address and the old class type are removed');
  const again = await visit(left);
  assert.equal(again.pressed().dataset.course, 'all');
  again.w.close();
});

test('a course handed over from another page is centred however late the row starts to scroll, and only once', async () => {
  const dom = new JSDOM('<!doctype html><html><body>' + JOURNAL + '</body></html>', {url: 'https://univer.kaznu.kz/student/attendance/full/', runScripts: 'outside-only'});
  const w = dom.window;
  w.sessionStorage.setItem(KEY, 'name:психология');
  if (w.document.readyState === 'loading') await new Promise(done => w.document.addEventListener('DOMContentLoaded', done));
  // The row is wrapped (nothing to scroll) until the app style makes it one line; the browser reports that as a resize.
  let scrolls = false;
  const watching = new Set();
  w.ResizeObserver = class { constructor(run) { this.run = run; } observe() { watching.add(this); } disconnect() { watching.delete(this); } };
  const inRow = node => node.closest?.('.univer-app-attendance-course-list');
  Object.defineProperty(w.HTMLElement.prototype, 'offsetWidth', {configurable: true, get() { return inRow(this) ? 100 : 0; }});
  Object.defineProperty(w.HTMLElement.prototype, 'offsetLeft', {configurable: true, get() { return inRow(this) ? 600 : 0; }});
  Object.defineProperty(w.Element.prototype, 'clientWidth', {configurable: true, get() { return 300; }});
  Object.defineProperty(w.Element.prototype, 'scrollWidth', {configurable: true, get() { return scrolls && inRow(this) ? 900 : 300; }});
  w.eval(read('univer-dom.js')); w.eval(read('univer-attendance.js'));
  w.__univerAttendanceV1.apply('ru');
  const list = w.document.querySelector('.univer-app-attendance-course-list');
  await new Promise(done => setTimeout(done, 250));
  assert.equal(list.scrollLeft, 0, 'a wrapped row has nothing to scroll');
  scrolls = true;
  Array.from(watching).forEach(observer => observer.run());
  assert.equal(list.scrollLeft, 500, 'the course is brought to the middle of the row');
  assert.equal(watching.size, 0, 'the row is not watched any more');
  list.scrollLeft = 40;
  w.__univerAttendanceV1.apply('ru');
  await new Promise(done => setTimeout(done, 250));
  assert.equal(list.scrollLeft, 40, 'a row the student moved stays where it is');
  w.close();
});

// The row is 360 wide with «Все предметы» (142) pinned after a 12 px edge: everything left of 160 is under the button.
for (const [name, at, width, expected] of [
  ['the first course stays clear of the pinned button', 160, 100, 0],
  ['a far course is centred in the free part of the row', 700, 100, 490],
  ['a course wider than the free part starts right after the button', 700, 260, 540],
]) test('a chosen course is never under the pinned «Все предметы»: ' + name, async () => {
  const dom = new JSDOM('<!doctype html><html><head><style>.univer-app-attendance-course-list { padding:0 12px; }' +
    '.univer-app-attendance-course-list>button[data-course=all] { position:sticky; }</style></head><body>' + JOURNAL + '</body></html>',
    {url: 'https://univer.kaznu.kz/student/attendance/full/', runScripts: 'outside-only'});
  const w = dom.window;
  w.sessionStorage.setItem(KEY, 'name:социология');
  if (w.document.readyState === 'loading') await new Promise(done => w.document.addEventListener('DOMContentLoaded', done));
  const pinned = node => node.dataset.course === 'all';
  const inRow = node => node.closest('.univer-app-attendance-course-list');
  Object.defineProperty(w.HTMLElement.prototype, 'offsetWidth', {configurable: true, get() { return !inRow(this) ? 0 : pinned(this) ? 142 : width; }});
  Object.defineProperty(w.HTMLElement.prototype, 'offsetLeft', {configurable: true, get() { return !inRow(this) ? 0 : pinned(this) ? 12 : at; }});
  Object.defineProperty(w.Element.prototype, 'clientWidth', {configurable: true, get() { return 360; }});
  Object.defineProperty(w.Element.prototype, 'scrollWidth', {configurable: true, get() { return inRow(this) ? 1200 : 360; }});
  w.eval(read('univer-dom.js')); w.eval(read('univer-attendance.js'));
  w.__univerAttendanceV1.apply('ru');
  await new Promise(done => setTimeout(done, 250));
  assert.equal(w.document.querySelector('.univer-app-attendance-course-list').scrollLeft, expected);
  w.close();
});
