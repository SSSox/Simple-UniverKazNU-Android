const {test} = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const {JSDOM} = require('jsdom');
const read = name => fs.readFileSync('app/src/main/assets/' + name, 'utf8');

// The task page of a distance course (assets/univer-discussion.js): a long description opens and closes smoothly.
test('the whole text of a task slides open, and stays until the edge has closed over it', () => {
  const text = 'Текст задания. '.repeat(40);
  const dom = new JSDOM('<table><tr id="l4"><td><table><tr class="message"><td class="inf"><span class="title">Название задания:</span> Тема</td>' +
    '<td><span class="header">Описание:</span> ' + text + '</td></tr></table></td></tr></table>', {url: 'https://univer.kaznu.kz/student/discussion/task/preview/1/2/3', runScripts: 'outside-only'});
  const w = dom.window, calls = [];
  Object.defineProperty(w.document, 'readyState', {value: 'complete', configurable: true});
  w.document.documentElement.className = 'univer-mobile';
  w.eval(read('univer-dom.js')); w.eval(read('univer-discussion.js')); w.__univerDiscussionV1.apply('ru');
  w.__univerMotionUI = {stop() {}, resize: () => calls.push(['resize']), shut: (node, target, done) => { calls.push(['shut', done]); return true; }};
  const more = w.document.querySelector('.univer-app-task-more'), details = more.previousElementSibling;
  details.getBoundingClientRect = () => ({height: details.dataset.folded === 'true' ? 120 : 600});
  const tap = () => more.dispatchEvent(new w.MouseEvent('click', {bubbles: true, detail: 1})), state = () => [details.dataset.folded, more.getAttribute('aria-expanded'), more.textContent];
  tap(); assert.deepEqual(state(), ['false', 'true', 'Свернуть']); assert.equal(calls[0][0], 'resize');
  tap(); assert.deepEqual(state(), ['false', 'false', 'Показать полностью']);
  // Turned back on the way: the end of the first run folds nothing.
  tap(); calls[1][1](); assert.deepEqual(state(), ['false', 'true', 'Свернуть']);
  tap(); calls[calls.length - 1][1](); assert.deepEqual(state(), ['true', 'false', 'Показать полностью']);
  // A key press needs no motion.
  const count = calls.length; more.click(); more.click(); assert.equal(calls.length, count); assert.equal(details.dataset.folded, 'true');
});
