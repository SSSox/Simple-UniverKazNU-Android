const {test} = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const {JSDOM} = require('jsdom');

// Бакалавр's grades panel before and after a course's exam. All pages are synthetic.
const read = name => fs.readFileSync(path.join(__dirname, '..', '..', 'app', 'src', 'main', 'assets', name), 'utf8');
const KEY = 'univer.app.overview.v2', MARK = 'univer.app.account.v1';

const journal = (totals, formula = '([РК1 + РК2 + Экз] (100)) ') => `<html><body><div id="l4"><table>
<tr><td class="ct">Политология ${formula}01.09.2026 - 15.12.2026</td></tr><tr><td class="ct"><b>${totals}</b></td></tr>
<tr><td class="ct">Социология ([РК1 + РК2 + Экз] (100)) 01.09.2026 - 15.12.2026</td></tr><tr><td class="ct"><b>РК1 (100): 70 РК2 (100): 0</b></td></tr>
</table></div></body></html>`;
// The attestation's header as observed: Дисциплина, Кред., РК1, РК2, ПА*, Сумма, GPA, Букв., Значение.
const attestation = (exam, total, letter) => `<html><body><div id="l4"><table class="inner">
<tr><th>Дисциплина</th><th>Кред.</th><th>РК1</th><th>РК2</th><th>ПА*</th><th>Сумма</th><th>GPA</th><th>Букв.</th><th>Значение</th></tr>
<tr><td>Политология</td><td>5</td><td>87</td><td>60</td><td>${exam}</td><td>${total}</td><td>3,33</td><td>${letter}</td><td>Хорошо</td></tr>
<tr><td>Социология</td><td>5</td><td>70</td><td>0</td><td>0</td><td>21</td><td>0</td><td>F</td><td>Неуд.</td></tr>
<tr><th colspan="9">GPA - 0</th></tr></table></div></body></html>`;

function visit(pages, options = {}) {
  const o = Object.assign({language: 'ru', storage: null}, options);
  const dom = new JSDOM('<body><div id="l4"><table class="mt"><tr><td>x</td></tr></table></div></body>', {url: 'https://univer.kaznu.kz/student/bachelor/', runScripts: 'outside-only', pretendToBeVisual: true});
  const w = dom.window, calls = [];
  w.localStorage.setItem(MARK, 'a1');
  if (o.storage) w.localStorage.setItem(KEY, o.storage);
  w.fetch = async url => {
    calls.push(String(url));
    if (!(url in pages)) throw new Error('offline');
    return {status: 200, url: 'https://univer.kaznu.kz' + url, text: async () => pages[url]};
  };
  w.eval(read('univer-dom.js')); w.eval(read('univer-lesson.js')); w.eval(read('univer-overview.js'));
  w.__univerOverviewV1.apply(o.language);
  const settle = async () => { for (let i = 0; i < 16; i++) await new Promise(resolve => setImmediate(resolve)); };
  const row = name => Array.from(w.document.querySelectorAll('.univer-app-overview-grades .univer-app-overview-courses>li')).find(li => li.textContent.includes(name));
  const chips = name => Array.from(row(name).querySelectorAll('.univer-app-overview-score'), chip => chip.getAttribute('aria-label'));
  const parts = name => row(name).querySelector('.univer-app-overview-course-parts')?.textContent ?? null;
  return {w, calls, settle, row, chips, parts, stored: () => w.localStorage.getItem(KEY), close: () => w.close()};
}

test('before the exam a course shows its midterms only, as before', async () => {
  const p = visit({'/student/attendance/full/': journal('РК1 (100): 87 РК2 (100): 60'), '/student/attestation/': attestation('0', '44', 'F')});
  try {
    await p.settle();
    assert.deepEqual(p.chips('Политология'), ['РК1: 87 / 100', 'РК2: 60 / 100']);
    assert.equal(p.row('Политология').querySelector('.univer-app-overview-course-parts, .univer-app-overview-score-total, .univer-app-overview-score-letter'), null);
    assert.ok(!JSON.parse(p.stored()).grades.list.some(c => c.final), 'nothing about an exam is kept');
  } finally { p.close(); }
});

test('a midterm still at 0 everywhere asks nothing of the attestation', async () => {
  const p = visit({'/student/attendance/full/': journal('РК1 (100): 87 РК2 (100): 0')});
  try {
    await p.settle();
    assert.ok(!p.calls.includes('/student/attestation/'));
    assert.deepEqual(p.chips('Политология'), ['РК1: 87 / 100', 'РК2: 0 / 100']);
  } finally { p.close(); }
});

test('after the exam the course shows the exam, the site\'s total and its letter, in every language', async () => {
  const pages = {'/student/attendance/full/': journal('РК1 (100): 87 РК2 (100): 60'), '/student/attestation/': attestation('80', '76', 'B+')};
  const p = visit(pages);
  try {
    await p.settle();
    assert.deepEqual(p.chips('Политология'), ['Итог: 76 из 100, оценка B+'], 'the total takes the midterms\' place');
    assert.equal(p.parts('Политология'), 'РК1 87 · РК2 60 · Экзамен 80');
    assert.equal(p.row('Политология').querySelector('.univer-app-overview-score-total .univer-app-overview-score-letter').textContent, 'B+');
    assert.equal(p.row('Политология').querySelector('.univer-app-overview-score-total').dataset.band, 'good');
    assert.deepEqual(p.chips('Социология'), ['РК1: 70 / 100', 'РК2: 0 / 100'], 'a course without its exam is unchanged');
    const kept = JSON.parse(p.stored()).grades.list.find(c => c.name === 'Политология');
    assert.deepEqual(kept.final, {exam: '80', total: '76', letter: 'B+'});
    assert.ok(!/[<>]/.test(p.stored()));
  } finally { p.close(); }
  for (const [language, parts, total] of [['kz', 'РК1 87 · РК2 60 · Емтихан 80', 'Жиыны: 76 100-ден, баға B+'], ['en', 'РК1 87 · РК2 60 · Exam 80', 'Total: 76 of 100, grade B+']]) {
    const other = visit(pages, {language});
    try { await other.settle(); assert.deepEqual(other.chips('Политология'), [total]); assert.equal(other.parts('Политология'), parts); } finally { other.close(); }
  }
});

test('the next visit draws the exam and total at once, and keeps them when the attestation cannot be read', async () => {
  const first = visit({'/student/attendance/full/': journal('РК1 (100): 87 РК2 (100): 60'), '/student/attestation/': attestation('80', '76', 'B+')});
  await first.settle(); const storage = first.stored(); first.close();
  const p = visit({'/student/attendance/full/': journal('РК1 (100): 87 РК2 (100): 60')}, {storage});
  try {
    assert.ok(p.row('Политология').querySelector('.univer-app-overview-score-total'), 'drawn from the last visit before the site answers');
    await p.settle();
    assert.deepEqual(p.chips('Политология'), ['Итог: 76 из 100, оценка B+']);
    assert.equal(p.parts('Политология'), 'РК1 87 · РК2 60 · Экзамен 80');
  } finally { p.close(); }
});

test('without the attestation, an exam score the journal lists gets the site\'s formula total and no letter', async () => {
  const p = visit({'/student/attendance/full/': journal('РК1 (100): 87 РК2 (100): 60 Экз (100): 81')});
  try {
    await p.settle();
    // round(0.3·87 + 0.3·60 + 0.4·81) = round(76.5) = 77; the journal's own «Экз» tile gives way to the pair.
    assert.deepEqual(p.chips('Политология'), ['Итог: 77 из 100']);
    assert.equal(p.parts('Политология'), 'РК1 87 · РК2 60 · Экзамен 81', 'the journal\'s own «Экз» tile gives way');
    assert.equal(p.row('Политология').querySelector('.univer-app-overview-score-letter'), null);
  } finally { p.close(); }
  const other = visit({'/student/attendance/full/': journal('РК1 (100): 87 РК2 (100): 60 Экз (100): 81', '')});
  try {
    await other.settle();
    assert.equal(other.row('Политология').querySelector('.univer-app-overview-score-total'), null, 'no formula in the heading, no computed total');
  } finally { other.close(); }
});

test('another course whose name holds this one lends it no exam unless its midterms agree', async () => {
  const other = attestation('80', '76', 'B+').replace('<td>Политология</td>', '<td>Политология и право</td>');
  const p = visit({'/student/attendance/full/': journal('РК1 (100): 90 РК2 (100): 61'), '/student/attestation/': other});
  try {
    await p.settle();
    assert.equal(p.row('Политология').querySelector('.univer-app-overview-score-total'), null);
  } finally { p.close(); }
  const same = visit({'/student/attendance/full/': journal('РК1 (100): 87 РК2 (100): 60'), '/student/attestation/': other});
  try {
    await same.settle();
    assert.deepEqual(same.chips('Политология'), ['Итог: 76 из 100, оценка B+']);
  } finally { same.close(); }
});

test('the totals Бакалавр hands to the app carry the graded exam, so the offline screen can show it', async () => {
  const dom = new JSDOM('<body><div id="l4"><table class="mt"><tr><td>x</td></tr></table></div></body>', {url: 'https://univer.kaznu.kz/student/bachelor/', runScripts: 'outside-only', pretendToBeVisual: true});
  const w = dom.window, sent = [];
  const pages = {'/student/attendance/full/': journal('РК1 (100): 87 РК2 (100): 60'), '/student/attestation/': attestation('80', '76', 'B+')};
  w.fetch = async url => { if (!(url in pages)) throw new Error('offline'); return {status: 200, url: 'https://univer.kaznu.kz' + url, text: async () => pages[url]}; };
  w.__univerNative = message => sent.push(message);
  try {
    w.eval(read('univer-dom.js')); w.eval(read('univer-lesson.js'));
    w.eval(read('univer-attendance.js').split('\n})();')[0] + '\n})();');
    w.eval(read('univer-overview.js'));
    w.__univerOverviewV1.apply('ru');
    for (let i = 0; i < 16; i++) await new Promise(resolve => setImmediate(resolve));
    assert.equal(sent.length, 2, 'the totals at once, then again with the exam');
    assert.ok(JSON.parse(sent[0].slice('univer-grades:'.length)).courses.every(c => c.final === undefined));
    const totals = JSON.parse(sent[1].slice('univer-grades:'.length));
    assert.deepEqual(totals.courses.find(c => c.name === 'Политология').final, {exam: '80', total: '76', letter: 'B+'});
    assert.equal(totals.courses.find(c => c.name === 'Социология').final, undefined, 'a course before its exam sends none');
  } finally { w.close(); }
});

test('a midterm the journal still lists as 0 takes the attestation\'s figure once the course is graded, and FX is never «удовлетворительно»', async () => {
  const page = attestation('45', '56', 'FX').replace('<td>70</td><td>0</td><td>0</td><td>21</td><td>0</td><td>F</td>', '<td>70</td><td>80</td><td>73</td><td>74</td><td>2,33</td><td>B-</td>');
  const p = visit({'/student/attendance/full/': journal('РК1 (100): 87 РК2 (100): 60'), '/student/attestation/': page});
  try {
    await p.settle();
    assert.equal(p.parts('Социология'), 'РК1 70 · РК2 80 · Экзамен 73');
    const failed = p.row('Политология').querySelector('.univer-app-overview-score-total');
    assert.equal(failed.dataset.band, 'low');
    assert.equal(failed.querySelector('.univer-app-overview-score-bar').dataset.band, 'low');
    assert.equal(p.row('Социология').querySelector('.univer-app-overview-score-total').dataset.band, 'good');
  } finally { p.close(); }
});
