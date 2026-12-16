const {test} = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const {JSDOM} = require('jsdom');

// «Сколько нужно на экзамене»: the formula line of a course heading (seen live 13 Dec 2026 in ru, kk and en) and the
// exam score each mark needs. Course names and scores are made up; the markup follows /student/attendance/full/.
const read = name => fs.readFileSync('app/src/main/assets/' + name, 'utf8');
const lesson = id => `<tr class="mid"><td class="ts"><a class="lt" href="/student/attendance/show/${id}/2026/1">лекция - Teacher ${id}</a></td></tr>` +
  `<tr><td><table class="inner"><tr><th rowspan="2">РК1 (100)</th><th>01.09</th><th>Сумма</th></tr><tr><td title="лекция 1">5</td><td>5</td></tr></table></td></tr>`;
const course = (name, formula, totals, id) => `<tr class="top"><td class="ct">${name} (${formula}) 01.09.2026 - 12.12.2026</td></tr>` +
  `<tr class="mid"><td class="ct"><b>${totals}</b></td></tr>` + lesson(id);
const JOURNAL = '<table class="wrappertable"><tr id="l4"><td class="center"><table class="mt">' +
  course('Социология', '[РК1 + РК2 + Экз] (100)', 'РК1 (100): 87 РК2 (100): 50', 1) +
  course('Психология', '[РК1 + РК2 + Экз] (100)', 'РК1 (100): 90 РК2 (100): 0', 2) +
  course('История Казахстана', '[РК1+РК2+ ГЭК] (100)', 'РК1 (100): 89 РК2 (100): 60', 3) +
  '</table></td></tr></table>';

function reader() {
  const w = new JSDOM('', {url: 'https://univer.kaznu.kz/', runScripts: 'outside-only'}).window;
  w.eval(read('univer-dom.js')); w.eval(read('univer-attendance.js'));
  return w;
}

async function page(language = 'ru', local = {}) {
  const dom = new JSDOM('<!doctype html><html><body>' + JOURNAL + '</body></html>', {url: 'https://univer.kaznu.kz/student/attendance/full/', runScripts: 'outside-only'});
  const w = dom.window;
  if (w.document.readyState === 'loading') await new Promise(done => w.document.addEventListener('DOMContentLoaded', done));
  Object.entries(local).forEach(([key, value]) => w.localStorage.setItem(key, value));
  w.eval(read('univer-dom.js')); w.eval(read('univer-attendance.js'));
  w.__univerAttendanceV1.apply(language);
  return {w, all: s => Array.from(w.document.querySelectorAll(s))};
}

// The total as the site counts it, in ten-thousandths: 0.3·РК1 + 0.3·РК2 + 0.4·экзамен.
const total = (a, b, exam) => Math.round(3000 * a + 3000 * b) + 4000 * exam;

test('the exam score is the least whole score that brings the total to the mark, for any midterms', () => {
  const w = reader(), needs = w.__univerGradeReadV1.examNeeds;
  // Every whole pair, then decimals the journal can show («87,5»), as text in both spellings.
  const pairs = [];
  for (let a = 1; a <= 100; a++) for (let b = 1; b <= 100; b++) pairs.push([a, b]);
  let seed = 7;
  const random = () => (seed = (seed * 48271) % 2147483647) / 2147483647;
  for (let i = 0; i < 3000; i++) pairs.push([Math.round((0.01 + random() * 99.99) * 100) / 100, Math.round((0.1 + random() * 99.9) * 10) / 10]);
  pairs.forEach(([a, b], index) => {
    const plan = needs(index % 2 ? String(a).replace('.', ',') : String(a), String(b));
    assert.ok(plan, `${a}/${b}`);
    assert.deepEqual(Array.from(plan.needs, n => n.at), [50, 70, 90]);
    plan.needs.forEach(({at, need, state}) => {
      const goal = 10000 * at;
      if (state === 'out') { assert.ok(total(a, b, 100) < goal, `${a}/${b} cannot reach ${at}`); return; }
      // Whatever the midterms give, the answer is a whole score from the exam's floor of 50 to its maximum of 100.
      assert.ok(Number.isInteger(need) && need >= 50 && need <= 100, `${a}/${b} → ${need}`);
      assert.ok(total(a, b, need) >= goal, `${need} brings ${a}/${b} to ${at}`);
      if (state === 'floor') { assert.equal(need, 50); assert.ok(total(a, b, 49) >= goal, `${a}/${b} reaches ${at} with less than 50`); return; }
      assert.equal(state, 'need');
      assert.ok(total(a, b, need) >= goal, `${need} brings ${a}/${b} to ${at}`);
      assert.ok(total(a, b, need - 1) < goal, `${need - 1} is not enough for ${a}/${b} → ${at}`);
    });
  });
  // A midterm not set yet (0 or empty), above 100 or not a number gives no plan.
  for (const [a, b] of [['0', '50'], ['50', '0'], ['', '50'], ['50', ''], ['101', '50'], ['50', 'н'], ['1e2', '50'], ['0x10', '50'], [undefined, '50'], ['-5', '60']])
    assert.equal(needs(a, b), null, `${a}/${b}`);
  w.close();
});

test('only the site formula of midterms plus exam out of 100 is recognised, in ru, kk and en', () => {
  const w = reader(), formula = w.__univerGradeReadV1.examFormula;
  ['Социология ([РК1 + РК2 + Экз] (100)) 01.09.2026 - 12.12.2026', 'Әлеуметтану ([АБ1 + АБ2 + Емтих] (100)) 01.09.2026 - 12.12.2026',
    'Sociology ([RK1 + RK2 + Exam] (100)) 01.09.2026 - 12.12.2026', 'Курс ([РК1+РК2+Экз](100))',
    // A state exam in the exam's place counts the same 30/30/40 (seen live 17 Dec 2026).
    'История ([РК1+РК2+ ГЭК] (100)) 01.09.2026', 'Тарих ([АБ1+ АБ2+ МЕК] (100))', 'History ([RK1+RK2+ GAK] (100))']
    .forEach(source => assert.equal(formula(source), true, source));
  ['Курс ([РК1 + РК2 + Экз] (90))', 'Курс ([РК1 + РК2 + Курсовая] (100))', 'Курс ([РК1 + Экз] (100))', 'Курс 01.09.2026 - 12.12.2026']
    .forEach(source => assert.equal(formula(source), false, source));
  w.close();
});

test('a course card shows what the exam needs for 50, 70 and 90; unset midterms and other formulas show nothing', async () => {
  const p = await page();
  const plans = p.all('.univer-app-exam');
  assert.equal(plans.length, 2, 'Социология and История (state exam); Психология has РК2 at 0');
  const plan = plans[0];
  // История Казахстана 89/60: 44,7 without the exam, so 50 → 50 (floor), 70 → 64, 90 → 114 (out).
  const state = Array.from(plans[1].querySelectorAll('.univer-app-exam-row'), row => [row.dataset.state, row.querySelector('.univer-app-exam-value').textContent]);
  assert.deepEqual(state, [['floor', '50 из 100'], ['need', '64 из 100'], ['out', 'Недостижимо']]);
  assert.equal(plan.querySelector('.univer-app-exam-title').textContent, 'Сколько нужно на экзамене');
  assert.equal(plan.querySelector('.univer-app-exam-rule').textContent, 'РК1 и РК2 дают по 30% итога, экзамен — 40%. Без экзамена: 41,1 из 100');
  const rows = Array.from(plan.querySelectorAll('.univer-app-exam-row'), row => [row.dataset.state, row.querySelector('.univer-app-exam-at').textContent, row.querySelector('.univer-app-exam-value').textContent]);
  assert.deepEqual(rows, [['floor', 'На 50 · Удовлетворительно', '50 из 100'], ['need', 'На 70 · Хорошо', '73 из 100'], ['out', 'На 90 · Отлично', 'Недостижимо']]);
  assert.equal(plan.querySelectorAll('.univer-app-exam-rule')[1].textContent, 'На самом экзамене нужно не меньше 50 из 100.', 'the floor is said once');
  assert.equal(p.all('[data-univer-goal]').length, 0, 'no goal chosen');
  p.w.close();
});

test('the chosen goal outlines its row and other languages read in their own words', async () => {
  const p = await page('en');
  p.w.__univerDomV1.setGoal('good');
  const goal = p.all('.univer-app-exam-row[data-univer-goal]');
  assert.equal(goal.length, 2, 'one row in each course card'); assert.ok(goal.every(row => row.dataset.band === 'good'));
  assert.equal(p.all('.univer-app-exam-rule')[0].textContent, 'РК1 and РК2 count 30% of the total each, the exam 40%. Without the exam: 41.1 of 100');
  assert.equal(p.all('.univer-app-exam-at')[0].textContent, 'For 50 · Satisfactory');
  p.w.close();
  const kz = await page('kz');
  assert.equal(kz.all('.univer-app-exam-title')[0].textContent, 'Емтиханда қанша балл керек');
  kz.w.close();
});
