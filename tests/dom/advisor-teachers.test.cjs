const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const { JSDOM, VirtualConsole } = require('jsdom');

// The advisor page (/student/advicer/) with the term's teachers read from the record book. Names are made up.
const read = name => fs.readFileSync('app/src/main/assets/' + name, 'utf8');
const row = cells => '<tr>' + cells.map(c => `<td>${c}</td>`).join('') + '</tr>';
const RECBOOK = '<html><body><table>' +
  row(['№', 'Наименование', 'Кол-во кредитов', 'РК, %', 'МТ', 'ФИО преподавателя', 'ПА, %', 'Дата', 'ФИО экзаменатора', 'Оценка']) +
  row(['1', '2', '3', '4', '5', '6', '7', '8', '9', '10', '11']) +
  '<tr><td colspan="11">1 Семестр</td></tr>' + row(['1', 'Старый предмет', '3', '90', '0', 'Прошлый П. П.', '90', '', '', '90', 'A-']) +
  '<tr><td colspan="11">2 Семестр</td></tr>' +
  row(['1', 'Социология', '2', '54', '0', 'Тестов А. А.', '0', '', '', '54', 'F']) +
  row(['2', 'Психология', '5', '44', '0', 'Иванова В. В.', '0', '', '', '44', 'F']) +
  row(['3', 'Философия', '5', '60', '0', 'Тестов А. А.', '0', '', '', '60', 'F']) +
  row(['4', 'Практика', '2', '', '', '', '', '', '', '', '']) +
  '</table></body></html>';
const ADVISOR = '<table class="mt"><tr id="group_list"><td class="tt"><div class="inner"><table class="inner">' +
  '<tr><td><li>Ф.И.О.</li></td><td><b>Тестова Анна Сергеевна</b></td><td><li>E-mail</li></td><td></td></tr>' +
  '<tr><td><li>Рабочий телефон</li></td><td></td><td></td><td></td></tr></table></div></td></tr></table>';

function page(answer) {
  const jsdom = new JSDOM('<table><tr id="l4"><td>' + ADVISOR + '</td></tr></table>',
    { url: 'https://univer.kaznu.kz/student/advicer/', runScripts: 'outside-only', virtualConsole: new VirtualConsole() });
  const w = jsdom.window, d = w.document, calls = [];
  Object.defineProperty(d, 'readyState', { value: 'complete', configurable: true });
  d.documentElement.className = 'univer-mobile';
  w.CSS = { supports: () => true }; w.CSSLayerBlockRule = function () {};
  w.fetch = (url, options) => { calls.push([url, options]); return Promise.resolve(answer); };
  w.eval(read('univer-dom.js')); w.eval(read('univer-screens.js'));
  const screens = w.__univerScreensV1;
  return { d, calls, all: s => Array.from(d.querySelectorAll(s)), apply: () => screens.apply('ru'), release: () => screens.release() };
}
const answer = (text, ok = true) => ({ ok, text: () => Promise.resolve(text) });
const settle = () => new Promise(resolve => setTimeout(resolve, 10));

test('the advisor page lists the latest term\'s teachers from one GET of the record book, each with their courses', async () => {
  const p = page(answer(RECBOOK));
  p.apply(); await settle(); p.apply();
  assert.equal(p.calls.length, 1);
  assert.equal(p.calls[0][0], '/student/recbook/');
  assert.equal(p.calls[0][1].redirect, 'error');
  const box = p.d.querySelector('.univer-scr-teachers');
  assert.ok(box.previousElementSibling.matches('.univer-scr-contact'), 'right under the advisor card');
  assert.equal(box.querySelector('.univer-scr-teachers-meta').textContent, '2 Семестр · По зачётной книжке');
  assert.deepEqual(p.all('.univer-scr-teacher-name').map(n => n.textContent), ['Тестов А. А.', 'Иванова В. В.']);
  assert.deepEqual(p.all('.univer-scr-teacher-courses').map(n => n.textContent), ['Социология, Философия', 'Психология']);
  assert.equal(p.all('.univer-scr-teachers').length, 1, 'a second pass keeps one block');
  p.release();
  assert.equal(p.all('.univer-scr-teachers').length, 0);
});

test('a sign-in page or a failed answer adds nothing and is not asked again', async () => {
  for (const reply of [answer('<form id="login_frm"></form>'), answer('', false)]) {
    const p = page(reply);
    p.apply(); await settle(); p.apply();
    assert.equal(p.calls.length, 1);
    assert.equal(p.all('.univer-scr-teachers').length, 0);
    assert.equal(p.all('.univer-scr-contact').length, 1, 'the advisor card stays');
  }
});
