const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const { JSDOM, VirtualConsole } = require('jsdom');

// Current attestation (assets/univer-attestation.js): the site's nine-column table as cards. Courses and scores are made up.
const read = name => fs.readFileSync('app/src/main/assets/' + name, 'utf8');
const row = cells => '<tr>' + cells.map(c => `<td>${c}</td>`).join('') + '</tr>';
const HEAD = ['Дисциплина', 'Кред.', 'РК1', 'РК2', 'ПА*', 'Сумма', 'GPA', 'Букв.', 'Значение'];
// An academic year whose autumn exams are still ahead whatever day the test runs on, and one long over.
const now = new Date(), RUNNING = `осенний семестр ${now.getFullYear() + 1}-${now.getFullYear() + 2} уч. год`, PAST = 'осенний семестр 2020-2021 уч. год';

function page(term, rows, language = 'ru') {
  const jsdom = new JSDOM(`<table><tr id="l4"><td><table class="mt"><tbody><tr class="top"><td class="ct">Аттестация студента. ${term}</td></tr><tr><td><table class="inner"><tbody><tr>` +
    HEAD.map(h => `<th>${h}</th>`).join('') + '</tr>' + rows.map(row).join('') + '<tr><th colspan="9">GPA(2026-2027 уч. год)- 1,33</th></tr></tbody></table></td></tr></tbody></table></td></tr></table>',
    { url: 'https://univer.kaznu.kz/student/attestation/', runScripts: 'outside-only', virtualConsole: new VirtualConsole() });
  const w = jsdom.window, d = w.document;
  Object.defineProperty(d, 'readyState', { value: 'complete', configurable: true });
  w.eval(read('univer-dom.js')); w.eval(read('univer-attestation.js'));
  return { d, q: s => d.querySelector(s), all: s => Array.from(d.querySelectorAll(s)), html: () => d.documentElement.outerHTML,
    apply: (lang = language) => w.__univerAttestationV1.apply(lang), release: () => w.__univerAttestationV1.release(), close: () => w.close() };
}
const tiles = card => Array.from(card.querySelectorAll('.univer-app-score'), t => [t.querySelector('.univer-app-score-label').textContent, t.querySelector('.univer-app-score-value').textContent, t.dataset.band || '']);

test('a course still waiting for its exam shows what is scored so far, not a failed mark', () => {
  const p = page(RUNNING, [['Первая', '5', '80', '90', '0', '51', '1', 'D', 'Удовл.'], ['Вторая', '3', '95', '92', '95', '94', '3,67', 'A-', 'Отлично']]), site = p.html();
  p.apply();
  const [waits, graded] = p.all('.univer-app-attestation-course');
  assert.equal(waits.querySelector('.univer-app-attestation-letter'), null);
  assert.deepEqual(tiles(waits), [['РК1', '80', 'good'], ['РК2', '90', 'top'], ['Экзамен*', '—', ''], ['Набрано', '51', '']]);
  assert.equal(waits.querySelector('.univer-app-attestation-meta').textContent, '5 кредитов · без экзамена: D');
  assert.equal(graded.querySelector('.univer-app-attestation-letter').dataset.band, 'top');
  assert.deepEqual(tiles(graded).slice(2), [['Экзамен*', '95', 'top'], ['Итог', '94', 'top']]);
  // Why the GPA is low, what to do about a missed or lost score, and where to work the GPA out.
  assert.equal(p.q('.univer-app-attestation-low-text').textContent, 'По 1 дисциплине нет оценки за экзамен. Univer считает её за 0, поэтому GPA ниже. Если экзамен уже прошёл, а оценки всё нет, спросите эдвайзера.');
  assert.equal(p.q('.univer-app-attestation-low a').getAttribute('href'), '/my/calculatorgpa/');
  p.release(); assert.equal(p.html(), site); p.close();
});

test('in a finished semester a zero exam is a mark: the course is failed and leads to the debts', () => {
  const p = page(PAST, [['Первая', '5', '80', '90', '0', '51', '0', 'F', 'Неудовл.'], ['Вторая', '3', '89', '60', '28', '56', '0', 'FX', 'Неудовл.']]), site = p.html();
  p.apply();
  const cards = p.all('.univer-app-attestation-course');
  assert.equal(p.q('.univer-app-attestation-low'), null);
  assert.deepEqual(tiles(cards[0])[2], ['Экзамен*', '0', 'low']);
  // The letter decides: an F or FX is red even when the total alone would not be.
  assert.deepEqual(cards.map(c => tiles(c)[3][2]), ['low', 'low']);
  assert.deepEqual(cards.map(c => c.querySelector('.univer-app-attestation-letter').dataset.band), ['low', 'low']);
  assert.deepEqual(cards.map(c => c.querySelector('.univer-app-attestation-foot a').getAttribute('href')), ['/student/fail/', '/student/fail/']);
  p.release(); assert.equal(p.html(), site); p.close();
});

test('the waiting line counts its courses in every language', () => {
  const waiting = n => Array.from({ length: n }, (_, i) => ['Курс ' + i, '3', '70', '70', '0', '42', '0', 'F', '-']);
  const said = (n, lang) => { const p = page(RUNNING, waiting(n), lang); p.apply(); const text = p.q('.univer-app-attestation-low-text').textContent; p.close(); return text; };
  assert.match(said(3, 'ru'), /^По 3 дисциплинам нет оценки/); assert.match(said(11, 'ru'), /^По 11 дисциплинам/);
  assert.match(said(1, 'en'), /^1 course has no exam score\./); assert.match(said(2, 'en'), /^2 courses have/); assert.match(said(2, 'kz'), /^2 пәннің емтихан бағасы жоқ/);
});
