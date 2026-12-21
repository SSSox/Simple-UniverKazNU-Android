const {test} = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const {JSDOM} = require('jsdom');
const read = name => fs.readFileSync('app/src/main/assets/' + name, 'utf8');

// Grades by date: every course's graded cells of the journal by the date above them, newest first. Synthetic markup
// shaped like the journal seen live (journal-works.test.cjs); course names and scores are made up.
const matrix = (period, columns) => `<div class="inner"><table class="inner"><tr><th rowspan="2" title="${period}">${period}</th>` +
  columns.map(c => `<th>${c[0]}</th>`).join('') + '<th></th><th>Сумма</th></tr><tr>' + columns.map(c => `<td title="${c[1]}">${c[2]}</td>`).join('') + '<td title=""></td><td>0</td></tr></table></div>';
const lesson = (name, tables) => `<tr><td class="lt"></td><td class="ts"><a class="lt" href="/student/attendance/show/1/2026/1">${name} - Преподаватель (Русский)</a></td><td class="rt"></td></tr><tr><td colspan="3">${tables}</td></tr>`;
const course = (name, lessons, totals) => `<tr><td class="ct">${name} ([РК1 + РК2 + Экз] (100)) 01.09.2026 - 12.12.2026</td></tr>` + lessons + `<tr><td class="ct">${totals}</td></tr>`;
const journal = (more = []) => '<table><tr id="l4"><td><table class="mt"><tr><td class="ct">Журнал посещений и успеваемости</td></tr>' +
  course('История', lesson('семинар', matrix('РК1 (100)', [['19.10', 'семинар 2', '20'], ['23.10', 'семинар 9', '7'], ['30.10', 'семинар 3', 'н']])) +
    lesson('СРО/СРОП', matrix('РК2 (100)', [['05.11', 'СРО/СРОП 8', '19']])), '<b>РК1 (100): </b>27 <b>РК2 (100): </b>19') +
  course('Философия', lesson('семинар', matrix('РК2 (100)', [['05.11', 'семинар 4', '15'], ['01.09', '', '']].concat(more))), '<b>РК1 (100): </b>0 <b>РК2 (100): </b>15') +
  '</table></td></tr></table>';
const JOURNAL = journal();
const MANY = journal([['06.11', 'семинар 5', '9'], ['07.11', 'семинар 6', '8'], ['08.11', 'семинар 7', '6']]);

function page(html = JOURNAL, hash = '') {
  const dom = new JSDOM(html, {url: 'https://univer.kaznu.kz/student/attendance/full/2026/1' + hash, runScripts: 'outside-only'});
  const w = dom.window;
  Object.defineProperty(w.document, 'readyState', {value: 'complete', configurable: true});
  w.HTMLElement.prototype.scrollIntoView = function () { w.scrolledTo = this; };
  w.eval(read('univer-dom.js')); w.eval(read('univer-attendance.js'));
  w.__univerAttendanceV1.apply('ru');
  const all = s => Array.from(w.document.querySelectorAll(s));
  return {w, all, box: w.document.querySelector('.univer-app-grade-dates')};
}
const days = p => p.all('.univer-app-grade-day').map(day => [day.querySelector('.univer-app-grade-day-date').textContent,
  Array.from(day.querySelectorAll('.univer-app-grade-day-item'), li => li.textContent)]);

test('every course\'s grades stand under the day they were given, newest first, without absences or empty cells', () => {
  const p = page();
  assert.equal(p.box.hidden, false);
  assert.equal(p.box.querySelector('.univer-app-grade-dates-name').textContent, 'Оценки по датам');
  // One folded row until asked for: the summary stays the page's first screen.
  const fold = () => p.w.document.querySelector('.univer-app-grade-dates-fold');
  assert.equal(fold().getAttribute('aria-expanded'), 'false');
  assert.deepEqual(days(p), []);
  fold().click();
  assert.equal(fold().getAttribute('aria-expanded'), 'true');
  assert.deepEqual(days(p), [
    ['05.11', ['ИсторияСРО/СРОП 819', 'ФилософияСеминар 415']],
    ['23.10', ['ИсторияСеминар 97']],
    ['19.10', ['ИсторияСеминар 220']]]);
  assert.equal(p.all('.univer-app-grade-dates-more').length, 0, 'three days need no button');
});

test('five days show first and the rest open on request; a class type or one course hides the block', () => {
  const p = page(MANY);
  p.box.querySelector('.univer-app-grade-dates-fold').click();
  assert.equal(days(p).length, 5);
  const more = p.w.document.querySelector('.univer-app-grade-dates-more');
  assert.equal(more.textContent, 'Все дни (6)');
  more.click();
  assert.equal(days(p).length, 6);
  assert.equal(p.w.document.querySelector('.univer-app-grade-dates-more').textContent, 'Свернуть');
  p.all('.univer-app-attendance-overview-list>li')[0].click();
  assert.equal(p.w.document.querySelector('.univer-app-grade-dates').hidden, true);
  p.all('.univer-app-attendance-filters button').find(b => b.dataset.kind === 'seminar').click();
  assert.equal(p.w.document.querySelector('.univer-app-grade-dates').hidden, true);
});

test('the drawer\'s address opens every day and brings the block on screen once', () => {
  const p = page(MANY, '#grade-dates');
  assert.equal(days(p).length, 6);
  assert.equal(p.w.scrolledTo, p.w.document.querySelector('.univer-app-grade-dates'));
  assert.equal(p.w.location.hash, '', 'a reload does not open every day again');
  p.w.__univerAttendanceV1.release();
  assert.equal(p.all('.univer-app-grade-dates').length, 0);
});

// Summary first (22 Dec 2026): with two or more courses the page is the summary; a row opens its course, the course
// chips and class types show only then, and Android Back returns to the summary.
test('the journal opens as the summary alone; a row opens its course and Back returns to the summary', () => {
  const p = page(), doc = p.w.document, api = p.w.__univerAttendanceV1;
  const shown = s => p.all(s).filter(n => !n.closest('[hidden]'));
  const tools = () => ({courses: doc.querySelector('.univer-app-attendance-courses').hidden, types: doc.querySelector('.univer-app-attendance-filters').hidden,
    summary: doc.querySelector('.univer-app-attendance-overview').hidden});
  assert.deepEqual(tools(), {courses: true, types: true, summary: false});
  assert.equal(shown('.univer-app-attendance-summary').length, 0, 'no course card under the summary');
  assert.equal(shown('table.inner').length, 0, 'no class log under the summary');
  assert.equal(api.close(), false, 'nothing to close on the summary');
  p.all('.univer-app-attendance-overview-list>li')[1].click();
  assert.deepEqual(tools(), {courses: false, types: false, summary: true});
  assert.equal(shown('.univer-app-attendance-summary').length, 1);
  assert.equal(doc.querySelector('.univer-app-attendance-courses button[aria-pressed=true]').textContent, 'Философия');
  // A class type chosen inside the course does not outlive it.
  p.all('.univer-app-attendance-filters button').find(b => b.dataset.kind === 'seminar').click();
  assert.equal(api.close(), true);
  assert.deepEqual(tools(), {courses: true, types: true, summary: false});
  assert.equal(doc.querySelector('.univer-app-attendance-filters button[aria-pressed=true]').dataset.kind, 'all');
  assert.equal(api.close(), false);
  // «Все предметы» in the chip row is the same way back.
  p.all('.univer-app-attendance-overview-list>li')[0].click();
  doc.querySelector('.univer-app-attendance-courses button[data-course=all]').click();
  assert.deepEqual(tools(), {courses: true, types: true, summary: false});
});
