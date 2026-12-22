const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const { JSDOM, VirtualConsole } = require('jsdom');

// Record book (/student/recbook/): a print document without #l4, its grade table shaped like the one seen live on
// 13 Dec 2026. Names, teachers and scores are made up.
const read = name => fs.readFileSync('app/src/main/assets/' + name, 'utf8');
const row = cells => '<tr>' + cells.map(c => `<td class="transcript">${c}</td>`).join('') + '</tr>';
const TABLE = '<table style="width:100%"><tbody>' +
  '<tr><td class="transcript">№</td><td class="transcript">Наименование дисциплины</td><td class="transcript">Кол-во кредитов</td><td class="transcript">РК, %</td>' +
  '<td class="transcript">МТ</td><td class="transcript">ФИО преподавателя</td><td class="transcript">ПА, %</td><td class="transcript">Дата</td>' +
  '<td class="transcript">ФИО экзаменатора</td><td class="transcript" colspan="2">Оценка</td></tr>' +
  row(['1', '2', '3', '4', '5', '6', '7', '8', '9', '10', '11']) +
  '<tr><td colspan="11" class="transcript">1 Семестр</td></tr>' +
  row(['1', 'Социология', '2', '54', '0', 'Тестов А. А.', '36', '10.01.2027', 'Пример Б. Б.', '90', 'A-']) +
  row(['2', 'Психология', '5', '44', '0', 'Иванова В. В.', '0', '', '', '44', 'F']) +
  '<tr><td colspan="11" class="transcript">2 Семестр</td></tr>' +
  row(['1', 'Культурология', '3', '', '', '', '', '', '', '', '']) +
  '</tbody></table>';

function page(body = TABLE, language = 'ru') {
  const jsdom = new JSDOM('<!doctype html><html><head></head><body><div class="noprint"><a href="/student/recbook/2/">[ru]</a></div>' +
    '<table><tr><td>Ф.И.О.</td><td>Студент</td></tr></table>' + body + '</body></html>',
    { url: 'https://univer.kaznu.kz/student/recbook/', runScripts: 'outside-only', virtualConsole: new VirtualConsole() });
  const w = jsdom.window, d = w.document;
  Object.defineProperty(d, 'readyState', { value: 'complete', configurable: true });
  d.documentElement.className = 'univer-mobile univer-app-document';
  w.CSS = { supports: () => true }; w.CSSLayerBlockRule = function () {};
  w.eval(read('univer-dom.js')); w.eval(read('univer-screens.js'));
  const screens = w.__univerScreensV1;
  return { w, d, all: s => Array.from(d.querySelectorAll(s)), apply: () => screens.apply(language), release: () => screens.release() };
}

test('each term of the record book becomes a heading with its counts and each course a card with total, parts and people', () => {
  const p = page(); p.apply();
  const terms = p.all('.univer-scr-recbook-term');
  assert.equal(terms.length, 2);
  assert.deepEqual(terms.map(t => t.querySelector('.univer-scr-recbook-title').textContent), ['1 Семестр', '2 Семестр']);
  assert.equal(terms[0].querySelector('.univer-scr-recbook-sum').textContent, '2 дисциплины · 7 кредитов');
  const [first, second] = terms[0].querySelectorAll('.univer-scr-recbook-course');
  assert.equal(first.querySelector('.univer-scr-recbook-name').textContent, 'Социология');
  assert.equal(first.querySelector('.univer-scr-recbook-grade').textContent, '90 · A-');
  assert.equal(first.querySelector('.univer-scr-recbook-grade').dataset.band, 'top');
  assert.equal(first.querySelector('.univer-scr-recbook-parts').textContent, '2 кредита · РК 54 · МТ 0 · ПА 36');
  assert.deepEqual(Array.from(first.querySelectorAll('.univer-scr-recbook-person'), n => n.textContent), ['ПреподавательТестов А. А.', 'ЭкзаменаторПример Б. Б., 10.01.2027']);
  assert.equal(second.querySelector('.univer-scr-recbook-grade').dataset.band, 'low');
  assert.equal(second.querySelectorAll('.univer-scr-recbook-person').length, 1, 'not examined yet: no examiner line');
  // A course with nothing filled in yet keeps its name and credits only.
  const empty = terms[1].querySelector('.univer-scr-recbook-course');
  assert.equal(empty.querySelector('.univer-scr-recbook-grade'), null);
  assert.equal(empty.querySelector('.univer-scr-recbook-parts').textContent, '3 кредита');
  assert.ok(p.d.documentElement.classList.contains('univer-scr-page-recbook'));
  p.w.close();
});

test('the site table stays in the page, hidden, a second pass changes nothing and release brings it back', () => {
  const p = page(); p.apply();
  const table = p.all('table').find(t => /Наименование дисциплины/.test(t.textContent));
  assert.ok(table.classList.contains('univer-scr-source'));
  const view = p.d.querySelector('.univer-scr-recbook');
  assert.equal(view.nextElementSibling, table);
  p.apply();
  assert.equal(p.d.querySelector('.univer-scr-recbook'), view, 'same data: the view is kept');
  p.release();
  assert.equal(p.all('.univer-scr-recbook').length, 0);
  assert.equal(table.getAttribute('class'), null);
  assert.equal(p.d.documentElement.className, 'univer-mobile univer-app-document');
  p.w.close();
});

test('another table shape or another language leaves the page alone or follows the language', () => {
  const p = page(TABLE.replace(row(['1', '2', '3', '4', '5', '6', '7', '8', '9', '10', '11']), ''));
  p.apply();
  assert.equal(p.all('.univer-scr-recbook').length, 0, 'without the numbered row the table is not recognised');
  p.w.close();
  const en = page(TABLE, 'en'); en.apply();
  assert.equal(en.all('.univer-scr-recbook-sum')[0].textContent, '2 courses · 7 credits');
  assert.match(en.all('.univer-scr-recbook-person')[0].textContent, /^Teacher/);
  en.w.close();
});

test('a record book without a single grade says so instead of showing an empty table and a zero average', () => {
  const blank = TABLE.replace(/<tr><td colspan="11"[\s\S]*<\/tbody>/, '</tbody>');
  const document = '<table class="paper"><tbody><tr><td>ЗАЧЕТНАЯ КНИЖКА</td></tr><tr><td><table><tbody><tr><td>Ф.И.О.</td><td>Тестова Анна</td></tr><tr><td>Факультет</td><td>Тестовый</td></tr></tbody></table></td></tr>' +
    '<tr><td>' + blank + '</td></tr><tr><td>GPA 3,33</td></tr></tbody></table>';
  const p = page(document), site = p.d.documentElement.outerHTML; p.apply();
  assert.equal(p.d.querySelector('.univer-scr-doc-person').textContent, 'Тестова Анна');
  assert.equal(p.d.querySelector('.univer-scr-doc-none').textContent, 'Оценок пока нет');
  assert.equal(p.d.querySelector('.univer-scr-doc-stats'), null);
  assert.ok(p.d.querySelector('table.paper').classList.contains('univer-scr-source'));
  p.release(); assert.equal(p.d.documentElement.outerHTML, site); p.w.close();
  // With grades the average stands under the name.
  const graded = page(document.replace(blank, TABLE)); graded.apply();
  assert.equal(graded.d.querySelector('.univer-scr-doc-stat').textContent, 'GPA3,33');
  assert.equal(graded.all('.univer-scr-recbook-term').length, 2); assert.equal(graded.d.querySelector('.univer-scr-doc-none'), null); graded.w.close();
});

test('a course row of another shape keeps the whole document as the site drew it, never "no grades"', () => {
  const odd = TABLE.replace('</tbody>', '<tr>' + '<td>Курс</td>'.repeat(12) + '</tr></tbody>');
  const line = TABLE.replace('</tbody>', '<tr><td colspan="6">Пересдача назначена</td></tr></tbody>');
  for (const table of [odd, line, odd.replace(/<tr><td colspan="11"[\s\S]*?(?=<tr>(?:<td>Курс<\/td>){12})/, '')]) {
    const p = page('<table class="paper"><tbody><tr><td>ЗАЧЕТНАЯ КНИЖКА</td></tr><tr><td>' + table + '</td></tr></tbody></table>'); p.apply();
    assert.equal(p.d.querySelector('.univer-scr-doc-none'), null); assert.equal(p.all('.univer-scr-recbook').length, 0);
    assert.ok(!p.d.querySelector('table.paper').classList.contains('univer-scr-source')); p.w.close();
  }
});
