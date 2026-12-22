const {test} = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const {JSDOM} = require('jsdom');

// The journal (/student/attendance/full/) before and after a course's exam: the exam, the site's total and letter come
// from Текущая аттестация through Бакалавр's reader. Course names and scores are made up.
const read = name => fs.readFileSync(path.join(__dirname, '..', '..', 'app', 'src', 'main', 'assets', name), 'utf8');
const lesson = id => `<tr class="mid"><td class="ts"><a class="lt" href="/student/attendance/show/${id}/2026/1">лекция - Teacher ${id}</a></td></tr>` +
  `<tr><td><table class="inner"><tr><th rowspan="2">РК1 (100)</th><th>01.09</th><th>Сумма</th></tr><tr><td title="лекция 1">5</td><td>5</td></tr></table></td></tr>`;
const course = (name, totals, id) => `<tr class="top"><td class="ct">${name} ([РК1 + РК2 + Экз] (100)) 01.09.2026 - 12.12.2026</td></tr>` +
  `<tr class="mid"><td class="ct"><b>${totals}</b></td></tr>` + lesson(id);
const journal = totals => '<table class="wrappertable"><tr id="l4"><td class="center"><table class="mt">' +
  course('Политология', totals, 1) + course('Социология', 'РК1 (100): 70 РК2 (100): 0', 2) + '</table></td></tr></table>';
const attestation = (exam, total, letter) => `<html><body><div id="l4"><table class="inner">
<tr><th>Дисциплина</th><th>Кред.</th><th>РК1</th><th>РК2</th><th>ПА*</th><th>Сумма</th><th>GPA</th><th>Букв.</th><th>Значение</th></tr>
<tr><td>Политология</td><td>5</td><td>87</td><td>60</td><td>${exam}</td><td>${total}</td><td>3,33</td><td>${letter}</td><td>Хорошо</td></tr>
<tr><td>Социология</td><td>5</td><td>70</td><td>0</td><td>0</td><td>21</td><td>0</td><td>F</td><td>Неуд.</td></tr></table></div></body></html>`;

async function page(totals, pages, language = 'ru') {
  const dom = new JSDOM('<!doctype html><html><body>' + journal(totals) + '</body></html>', {url: 'https://univer.kaznu.kz/student/attendance/full/', runScripts: 'outside-only', pretendToBeVisual: true});
  const w = dom.window, calls = [];
  if (w.document.readyState === 'loading') await new Promise(done => w.document.addEventListener('DOMContentLoaded', done));
  w.localStorage.setItem('univer.app.account.v1', 'a1');
  w.fetch = async url => {
    calls.push(String(url));
    if (!(url in pages)) throw new Error('offline');
    return {status: 200, url: 'https://univer.kaznu.kz' + url, text: async () => pages[url]};
  };
  w.eval(read('univer-dom.js')); w.eval(read('univer-lesson.js')); w.eval(read('univer-overview.js')); w.eval(read('univer-attendance.js'));
  w.__univerOverviewV1.apply(language);
  w.__univerAttendanceV1.apply(language);
  for (let i = 0; i < 20; i++) await new Promise(resolve => setImmediate(resolve));
  // One summary per course, in the journal's order.
  const summary = name => w.document.querySelectorAll('.univer-app-attendance-summary')[name === 'Политология' ? 0 : 1];
  const bars = name => Array.from(summary(name).querySelectorAll('.univer-app-progress'), bar => bar.getAttribute('aria-label').split('. ')[0]);
  const row = name => Array.from(w.document.querySelectorAll('.univer-app-attendance-overview-list>li')).find(li => li.textContent.includes(name));
  return {w, calls, summary, bars, row};
}

test('before the exam the journal keeps the midterms and the exam plan, as before', async () => {
  const p = await page('РК1 (100): 87 РК2 (100): 60', {'/student/attestation/': attestation('0', '44', 'F')});
  try {
    assert.ok(p.calls.includes('/student/attestation/'), 'both midterms are in: the attestation is asked once');
    assert.deepEqual(p.bars('Политология'), ['РК1: 87 из 100', 'РК2: 60 из 100']);
    assert.ok(p.summary('Политология').querySelector('.univer-app-exam'), 'the exam plan stays');
    assert.equal(p.w.document.querySelector('.univer-app-progress-letter, .univer-app-overview-score-total, .univer-app-attendance-overview-parts'), null);
  } finally { p.w.close(); }
});

test('no course with both midterms asks nothing', async () => {
  const p = await page('РК1 (100): 87 РК2 (100): 0', {});
  try { assert.ok(!p.calls.includes('/student/attestation/')); } finally { p.w.close(); }
});

test('after the exam the course card shows the exam and the course total with the letter, and the plan goes', async () => {
  for (const [language, exam, total, short] of [['ru', 'Экзамен', 'Итог по предмету', 'Итог'], ['kz', 'Емтихан', 'Пән бойынша жиыны', 'Жиыны'], ['en', 'Exam', 'Course total', 'Total']]) {
    const p = await page('РК1 (100): 87 РК2 (100): 60', {'/student/attestation/': attestation('86', '78', 'B+')}, language);
    try {
      const of = language === 'en' ? 'of' : language === 'kz' ? '/' : 'из';
      assert.deepEqual(p.bars('Политология'), [total + ': 78 ' + of + ' 100', 'РК1: 87 ' + of + ' 100', 'РК2: 60 ' + of + ' 100', exam + ': 86 ' + of + ' 100'], language);
      const final = p.summary('Политология').querySelector('.univer-app-progress-final');
      assert.equal(final.querySelector('.univer-app-progress-letter').textContent, 'B+');
      assert.equal(final.dataset.band, 'good');
      assert.equal(p.summary('Политология').querySelectorAll('.univer-app-progress-next').length, 0, 'once the course is closed no bar promises points');
      assert.equal(p.summary('Политология').querySelector('.univer-app-exam'), null, 'no «сколько нужно» after the exam');
      // The course list reads like Бакалавр: the parts under the name, one total chip with the letter.
      const row = p.row('Политология');
      assert.equal(row.querySelector('.univer-app-attendance-overview-parts').textContent, 'РК1 87 · РК2 60 · ' + exam + ' 86');
      assert.equal(row.querySelectorAll('.univer-app-overview-score').length, 1);
      assert.match(row.querySelector('.univer-app-overview-score-total').getAttribute('aria-label'), new RegExp('^' + short + ': 78 .*B\\+$'));
      // The other course is untouched.
      assert.equal(p.row('Социология').querySelector('.univer-app-overview-score-total'), null);
      assert.ok(p.calls.filter(c => c === '/student/attestation/').length === 1);
    } finally { p.w.close(); }
  }
});

test('a failed course says «Не сдано» in the low colour, and the journal\'s zero midterm gives way to the attestation\'s', async () => {
  const page = attestation('45', '56', 'FX').replace('<td>70</td><td>0</td><td>0</td><td>21</td><td>0</td><td>F</td>', '<td>70</td><td>80</td><td>73</td><td>74</td><td>2,33</td><td>B-</td>');
  for (const [language, word] of [['ru', 'Не сдано'], ['kz', 'Тапсырылмады'], ['en', 'Not passed']]) {
    const p = await page_(page, language);
    try {
      const final = p.summary('Политология').querySelector('.univer-app-progress-final');
      assert.equal(final.dataset.band, 'low');
      assert.equal(final.querySelector('.univer-app-progress-band').textContent, word);
      assert.ok(final.getAttribute('aria-label').includes(word));
      assert.equal(p.row('Политология').querySelector('.univer-app-overview-score-total').dataset.band, 'low');
      assert.match(p.row('Социология').querySelector('.univer-app-attendance-overview-parts').textContent, /РК1 70 · РК2 80 · /);
      assert.ok(p.bars('Социология').some(label => /^РК2: 80 /.test(label)));
    } finally { p.w.close(); }
  }
});
const page_ = (answer, language) => page('РК1 (100): 87 РК2 (100): 60', {'/student/attestation/': answer}, language);
