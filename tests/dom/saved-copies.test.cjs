const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const { JSDOM, VirtualConsole } = require('jsdom');

// Saved copies (plan stage 7): the record book, the УМКД list and the teachers go to the app as parsed text with the
// account mark; the advisor page draws the kept teachers at once and reads them again. Names are made up.
const read = name => fs.readFileSync('app/src/main/assets/' + name, 'utf8');
const row = cells => '<tr>' + cells.map(c => `<td>${c}</td>`).join('') + '</tr>';
const RECBOOK = '<table>' +
  row(['№', 'Наименование', 'Кол-во кредитов', 'РК, %', 'МТ', 'ФИО преподавателя', 'ПА, %', 'Дата', 'ФИО экзаменатора', 'Оценка']) +
  row(['1', '2', '3', '4', '5', '6', '7', '8', '9', '10', '11']) +
  '<tr><td colspan="11">1 Семестр</td></tr>' + row(['1', 'Социология', '5', '90', '0', 'Тестов А. А.', '90', '', '', '90', 'A-']) +
  '</table>';
const ADVISOR = '<table class="mt"><tr id="group_list"><td class="tt"><div class="inner"><table class="inner">' +
  '<tr><td><li>Ф.И.О.</li></td><td><b>Тестова Анна Сергеевна</b></td><td><li>E-mail</li></td><td>anna@example.kz</td></tr>' +
  '</table></div></td></tr></table>';
const UMKD = '<table class="mt"><tr><td class="ct">Переводной GPА = 0</td></tr></table><table class="mt"><tr><td class="lt"></td><td class="ct"><a href="/student/umkd/0/2026/1">УМКД</a> \\</td></tr>' +
  '<tr><td class="lt"></td><td class="ts"><a href="/student/umkd/0/2025/2" class="lt">Перейти к 2025 году</a></td></tr>' +
  '<tr><td class="lt"></td><td class="ct">Текущий семестр</td></tr>' +
  '<tr><td class="lt"></td><td class="tt"><div class="inner"><table class="inner"><tr><th></th><th>Дисциплина</th><th>Тип дисциплины</th></tr>' +
  '<tr class="link" id="102514"><td><img></td><td>Социология</td><td> Обязательная <a class="univer-app-open">Открыть</a></td></tr>' +
  '<tr class="link" id="50"><td><img></td><td>Иностранный язык</td><td>Обязательная</td></tr></table></div></td></tr></table>';
const MARK = 'a18ae7593', KEY = 'univer.app.teachers.v1';

function page(path, body, { answer, storage = {}, mark = MARK } = {}) {
  const jsdom = new JSDOM('<table><tr id="l4"><td>' + body + '</td></tr></table>',
    { url: 'https://univer.kaznu.kz' + path, runScripts: 'outside-only', virtualConsole: new VirtualConsole() });
  const w = jsdom.window, d = w.document, sent = [];
  Object.defineProperty(d, 'readyState', { value: 'complete', configurable: true });
  d.documentElement.className = 'univer-mobile';
  w.CSS = { supports: () => true }; w.CSSLayerBlockRule = function () {};
  if (mark) w.localStorage.setItem('univer.app.account.v1', mark);
  Object.entries(storage).forEach(([k, v]) => w.localStorage.setItem(k, v));
  w.fetch = () => answer || new Promise(() => {});
  w.__univerNative = m => sent.push(m);
  w.eval(read('univer-dom.js')); w.eval(read('univer-screens.js'));
  const screens = w.__univerScreensV1;
  return { w, d, sent, copies: kind => sent.filter(m => m.startsWith('univer-sections:')).map(m => JSON.parse(m.slice(16))).filter(m => m.kind === kind),
    text: s => Array.from(d.querySelectorAll(s)).map(n => n.textContent), apply: (lang = 'ru') => screens.apply(lang), copy: () => screens.copy() };
}
const ok = text => Promise.resolve({ ok: true, text: () => Promise.resolve('<html><body>' + text + '</body></html>') });
const settle = () => new Promise(resolve => setTimeout(resolve, 10));
const kept = (over = {}) => JSON.stringify(Object.assign({ owner: MARK, language: 'ru', at: Date.now() - 3600000, term: '1 Семестр',
  list: [{ name: 'Старый П. П.', courses: ['История'] }] }, over));

test('the advisor page sends the teachers and the record book with the account mark, and keeps the teachers', async () => {
  const p = page('/student/advicer/', ADVISOR, { answer: ok(RECBOOK) });
  p.apply(); await settle(); p.apply();
  const [teachers] = p.copies('teachers'), [book] = p.copies('recbook');
  assert.equal(teachers.owner, MARK); assert.equal(teachers.lang, 'ru');
  assert.deepEqual(teachers.data, { advisor: { name: 'Тестова Анна Сергеевна', email: 'anna@example.kz', phone: '' }, term: '1 Семестр',
    list: [{ name: 'Тестов А. А.', courses: ['Социология'] }] });
  assert.deepEqual(book.data.terms[0].courses[0], { name: 'Социология', credits: '5', total: '90', letter: 'A-', teacher: 'Тестов А. А.' });
  assert.equal(p.copies('teachers').length, 1, 'the same copy is not sent twice');
  const stored = JSON.parse(p.w.localStorage.getItem(KEY));
  assert.equal(stored.owner, MARK); assert.equal(stored.language, 'ru');
  assert.deepEqual(stored.list, [{ name: 'Тестов А. А.', courses: ['Социология'] }]);
  assert.equal(p.text('.univer-scr-teachers-saved').length, 0, 'a fresh list carries no saved line');
});

test('the kept teachers show at once with their date, and a failed read keeps them and says so', async () => {
  const waiting = page('/student/advicer/', ADVISOR, { storage: { [KEY]: kept() } });
  waiting.apply();
  assert.deepEqual(waiting.text('.univer-scr-teacher-name'), ['Старый П. П.']);
  assert.match(waiting.text('.univer-scr-teachers-saved')[0], /^Сохранено .+, \d\d:\d\d$/);
  const failed = page('/student/advicer/', ADVISOR, { storage: { [KEY]: kept() }, answer: Promise.resolve({ ok: false, text: () => Promise.resolve('') }) });
  failed.apply(); await settle();
  assert.deepEqual(failed.text('.univer-scr-teacher-name'), ['Старый П. П.']);
  assert.match(failed.text('.univer-scr-teachers-saved')[0], /^Сохранено .+\. Обновить не удалось\.$/);
  const fresh = page('/student/advicer/', ADVISOR, { storage: { [KEY]: kept() }, answer: ok(RECBOOK) });
  fresh.apply(); await settle();
  assert.deepEqual(fresh.text('.univer-scr-teacher-name'), ['Тестов А. А.'], 'the new reading replaces the copy');
});

test('another account\'s copy is removed and another language\'s is not shown', () => {
  const other = page('/student/advicer/', ADVISOR, { storage: { [KEY]: kept({ owner: 'a00000001' }) } });
  other.apply();
  assert.equal(other.text('.univer-scr-teachers').length, 0);
  assert.equal(other.w.localStorage.getItem(KEY), null);
  const kazakh = page('/student/advicer/', ADVISOR, { storage: { [KEY]: kept() } });
  kazakh.apply('kz');
  assert.equal(kazakh.text('.univer-scr-teachers').length, 0);
  assert.ok(kazakh.w.localStorage.getItem(KEY), 'kept for its own language');
});

test('without the account mark nothing is sent, kept or drawn from storage', async () => {
  const p = page('/student/advicer/', ADVISOR, { mark: '', answer: ok(RECBOOK), storage: { [KEY]: kept() } });
  p.apply(); await settle();
  assert.equal(p.copies('teachers').length + p.copies('recbook').length, 0);
  assert.equal(JSON.parse(p.w.localStorage.getItem(KEY)).list[0].name, 'Старый П. П.', 'the old record is not overwritten');
  assert.deepEqual(p.text('.univer-scr-teacher-name'), ['Тестов А. А.'], 'the page itself still lists the fresh reading');
});

test('the УМКД list sends its term and courses, each with its number', () => {
  const p = page('/student/umkd/', UMKD);
  p.apply(); p.apply();
  const copies = p.copies('umkd');
  assert.equal(copies.length, 1);
  assert.deepEqual(copies[0].data, { year: '2026', term: '1', title: 'Текущий семестр',
    courses: [{ id: '102514', name: 'Социология', type: 'Обязательная' }, { id: '50', name: 'Иностранный язык', type: 'Обязательная' }] });
  const course = page('/student/umkd/102514/2026/1', UMKD);
  course.apply();
  assert.equal(course.copies('umkd').length, 0, 'only the list page itself');
});

test('the record book answers the document window with its copy', () => {
  const p = page('/student/recbook/', RECBOOK);
  p.apply();
  const answer = p.copy();
  assert.ok(answer.startsWith('univer-sections:'));
  const message = JSON.parse(answer.slice(16));
  assert.equal(message.kind, 'recbook'); assert.equal(message.owner, MARK);
  assert.equal(message.data.terms[0].title, '1 Семестр');
  assert.equal(page('/student/recbook/', RECBOOK, { mark: '' }).copy(), '');
});

test('the site\'s logout link forgets the kept teachers with the other personal records', () => {
  assert.match(read('univer-overview.js'), /var PERSONAL = \[[^\]]*'univer\.app\.teachers\.v1'/);
});
