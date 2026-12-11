const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const { JSDOM, VirtualConsole } = require('jsdom');
const jsdomUtils = require('jsdom/lib/jsdom/living/generated/utils');
function trustedClick(w, node) {
  const event = new w.MouseEvent('click', { bubbles: true, cancelable: true });
  const impl = jsdomUtils.implForWrapper(event); impl.isTrusted = true;
  jsdomUtils.implForWrapper(node)._dispatch(impl);
}
// The pull-to-refresh check as the app runs it (PageScripts.REFRESH_GUARD): "edited" keeps the page from reloading.
const refreshGuard = (() => {
  const kt = fs.readFileSync('app/src/main/java/com/univerflow/kaznu/web/PageScripts.kt', 'utf8');
  return kt.match(/val REFRESH_GUARD = """([\s\S]*?)"""/)[1].replace('${SitePolicy.ORIGIN}', 'https://univer.kaznu.kz');
})();
const read = name => fs.readFileSync('app/src/main/assets/' + name, 'utf8');
const scripts = ['univer-dom.js', 'univer-screens.js', 'univer-gpa.js'].map(read);

// /my/calculatorgpa/ as seen live on 10 Dec 2026: the select's weights and the scale beside it, synthetic otherwise.
const options = '<option value="" data-gpa="0" selected>--</option>' + [['4', 'A'], ['3,67', 'A-'], ['3,33', 'B+'], ['3', 'B'], ['2,67', 'B-'], ['2,33', 'C+'], ['2', 'C'], ['1,67', 'C-'], ['1,33', 'D+'], ['1', 'D'], ['0', 'F']]
  .map(([v, l]) => `<option value="${v}" data-gpa="${v}">${v} (${l})</option>`).join('');
const calcRow = '<tr><td colspan="2"><input style="width:100%;" type="text"></td><td colspan="2"><input class="credit-input" type="number"></td><td colspan="2"><select class="mark-select">' + options + '</select></td></tr>';
const scaleRows = [['A', '4,0', '95-100'], ['A-', '3,67', '90-94'], ['B+', '3,33', '85-89'], ['B', '3,0', '80-84'], ['B-', '2,67', '75-79'], ['C+', '2,33', '70-74'], ['C', '2,0', '65-69'], ['C-', '1,67', '60-64'],
  ['D+', '1,33', '55-59'], ['D', '1,0', '50-54'], ['FX', '0,5', '25-49'], ['F', '0', '0-24'], ['Атт.', '-', '30-60 50-100']].map(r => '<tr><td>' + r.join('</td><td>') + '</td><td>-</td></tr>').join('');
const calculator = '<table class="mt"><tr><td class="ct">Калькулятор GPA</td></tr><tr><td><table><tr><td style="width:50%"><table id="gpa-table" class="inner"><tr><th colspan="2">Дисциплина</th><th colspan="2">Количество кредитов</th><th colspan="2">Оценка</th></tr>' +
  calcRow.repeat(6) + '</table><div class="result"><b>Общий GPA:</b> <span id="resultCell">0.00</span></div></td><td style="width:50%"><table id="scale" class="inner"><tr><th>Оценка по буквенной системе</th><th>Цифровой эквивалент баллов</th><th>%-ное содержание</th><th>Оценка по традиционной системе</th></tr>' +
  scaleRows + '</table></td></tr></table></td></tr></table>';
// The site's calculateGPA, as served: credits > 0 and a weight > 0 count; everything else is skipped.
function siteCalculator(w) {
  const table = w.document.getElementById('gpa-table'), result = w.document.getElementById('resultCell');
  const num = v => { let s = String(v ?? '').trim(); if (!s) return NaN; s = s.replace(',', '.').replace(/[^0-9.\-]/g, ''); return s === '' ? NaN : Number(s); };
  function calculate() {
    let weighted = 0, credits = 0;
    table.querySelectorAll('tr').forEach(row => {
      const c = row.querySelector('.credit-input'), s = row.querySelector('.mark-select'); if (!c || !s) return;
      const k = num(c.value); if (!isFinite(k) || k <= 0) return;
      const o = s.options[s.selectedIndex], g = num(o ? (o.getAttribute('data-gpa') ?? o.value) : ''); if (!isFinite(g) || g <= 0) return;
      weighted += g * k; credits += k;
    });
    result.textContent = (credits > 0 ? weighted / credits : 0).toFixed(2);
  }
  table.querySelectorAll('.credit-input, .mark-select').forEach(el => { el.addEventListener('input', calculate); el.addEventListener('change', calculate); });
  calculate();
}
const attestation = rows => '<table class="mt"><tr><td class="ct">Аттестация студента</td></tr><tr><td><table class="inner"><tr><th>Дисциплина</th><th>Кред.</th><th>РК1</th><th>РК2</th><th>ПА*</th><th>Сумма</th><th>GPA</th><th>Букв.</th><th>Значение</th></tr>' +
  rows + '<tr><td>GPA(2026-2027 уч. год)- 2.71</td><td colspan="8">Освоено кредитов - 15</td></tr></table></td></tr></table>';
const done = '<tr><td>Алгоритмы</td><td>5</td><td>98</td><td>96</td><td>92</td><td>94</td><td>4</td><td>A</td><td>отл.</td></tr>' +
  '<tr><td>Дискретная математика</td><td>4</td><td>88</td><td>84</td><td>76*</td><td>86</td><td>3.33</td><td>B+</td><td>хор.</td></tr>' +
  '<tr><td>Психология</td><td>3</td><td>60</td><td>0</td><td>—</td><td>18</td><td>0</td><td>F</td><td>неуд.</td></tr>' +
  '<tr><td>Философия</td><td>2</td><td>0</td><td>0</td><td>0</td><td>0</td><td>0</td><td>F</td><td>неуд.</td></tr>';

function page(answer) {
  const html = '<table class="wrappertable"><tr id="l1"><td class="header">КазНУ</td></tr><tr id="l4"><td>' + calculator + '</td></tr></table>';
  const dom = new JSDOM(html, { url: 'https://univer.kaznu.kz/my/calculatorgpa/', runScripts: 'outside-only', virtualConsole: new VirtualConsole() });
  const w = dom.window;
  Object.defineProperty(w.document, 'readyState', { value: 'complete', configurable: true });
  w.document.documentElement.className = 'univer-mobile';
  w.CSS = { supports: () => true };
  w.CSSLayerBlockRule = function () {};
  // The adapter's quiet(): changes made inside it start no pass.
  const p = { w, d: w.document, asked: [], quiet: 0, loud: 0, close: () => w.close() };
  // Only the calculator's own nodes are watched: the site rewrites its total by itself.
  let observer = null;
  const mine = list => list.filter(r => (r.target.nodeType === 1 ? r.target : r.target.parentElement)?.closest('.univer-app-gpa-extra,.univer-app-gpa-tools,.univer-app-gpa-name,.univer-app-gpa-add,#gpa-table tr')).length;
  w.__univerMobileV1 = { quiet(action) { p.quiet++; if (observer) p.loud += mine(observer.takeRecords()); action(); if (observer) observer.takeRecords(); } };
  p.watch = () => {
    observer = new w.MutationObserver(list => { p.loud += mine(list); });
    observer.observe(w.document.getElementById('l4'), { childList: true, subtree: true, characterData: true, attributes: true });
  };
  w.fetch = async (url, options) => { p.asked.push([url, options]); const a = typeof answer === 'function' ? answer() : answer; return { ok: true, status: 200, text: async () => a }; };
  siteCalculator(w);
  scripts.forEach(script => w.eval(script));
  return p;
}
// The adapter's order: the screens first, then the calculator.
const apply = (p, language = 'ru') => { p.w.__univerScreensV1.apply(language); p.w.__univerGpaV1.apply(language); };
const release = p => { p.w.__univerScreensV1.release(); p.w.__univerGpaV1.release(); };
const tick = () => new Promise(resolve => setTimeout(resolve, 0));
const records = p => Array.from(p.d.querySelectorAll('#gpa-table tr')).filter(r => r.querySelector('.credit-input'));
const notes = p => records(p).map(r => r.querySelector('.univer-app-gpa-note').textContent);
const meta = p => p.d.querySelector('.univer-scr-gpa-meta').textContent;
const type = (p, node, value, kind = 'input') => { node.value = value; node.dispatchEvent(new p.w.Event(kind, { bubbles: true })); return tick(); };
const settle = async () => { for (let i = 0; i < 5; i++) await tick(); };
async function fill(p) { trustedClick(p.w, p.d.querySelector('.univer-app-gpa-fill')); await settle(); }
const shownRows = p => records(p).filter(r => !r.hasAttribute('data-univer-gpa-off'));
const hints = p => records(p).map(r => r.querySelector('.univer-app-gpa-hint').textContent);
const status = p => p.d.querySelector('.univer-app-gpa-status').textContent;
const values = r => [r.querySelector('input[type=text]').value, r.querySelector('.credit-input').value, r.querySelector('.mark-select').value];

test('opening the page reads the attestation by itself: courses, credits and final letters; the site counts the total', async () => {
  const p = page(attestation(done)); apply(p);
  await settle();
  assert.equal(p.asked.length, 1);
  assert.equal(p.asked[0][0], '/student/attestation/');
  assert.equal(p.asked[0][1].redirect, 'error');
  assert.equal(p.asked[0][1].method, undefined);
  const rows = records(p);
  assert.deepEqual(rows.slice(0, 5).map(values), [['Алгоритмы', '5', '4'], ['Дискретная математика', '4', '3,33'], ['Психология', '3', '1,67'], ['Философия', '2', ''], ['', '', '']]);
  // A course without a final mark takes the letter of the midterm set so far, and says where it came from.
  assert.equal(rows[2].querySelector('.univer-app-gpa-score').value, '60');
  assert.equal(notes(p)[2], 'C- · вклад 1,67 × 3 = 5,01');
  assert.equal(hints(p)[2], 'По текущим баллам (РК1 60), итога ещё нет');
  assert.equal(hints(p)[0], '');
  // No final mark and no scores: the row waits with «--» and the reason.
  assert.match(notes(p)[3], /^Ни итога, ни баллов ещё нет/);
  assert.equal(rows[3].querySelector('.univer-app-gpa-note').dataset.state, 'wait');
  // The site's own handler counted the three rows with a letter.
  assert.equal(p.d.getElementById('resultCell').textContent, ((4 * 5 + 3.33 * 4 + 1.67 * 3) / 12).toFixed(2));
  assert.equal(meta(p), '3 дисциплины · 12 кредитов');
  assert.equal(status(p), 'Из текущей аттестации: 4 дисциплины. У 1 итога ещё нет: буква стоит по текущим баллам. У 1 нет ни итога, ни баллов: выберите букву или введите балл.');
  // A card per course, the name as text, no empty cards; the button reads the attestation again.
  assert.equal(shownRows(p).length, 4);
  assert.equal(rows[0].querySelector('.univer-app-gpa-name').textContent, 'Алгоритмы');
  assert.equal(rows[0].querySelector('.univer-app-gpa-name').hidden, false);
  assert.equal(p.d.querySelector('.univer-app-gpa-fill').textContent, 'Обновить из аттестации');
  // Another pass asks nothing again.
  apply(p); await settle();
  assert.equal(p.asked.length, 1);
  p.close();
});

test('two midterms give their mean; a changed letter drops the «current scores» note', async () => {
  const p = page(attestation('<tr><td>Физика</td><td>5</td><td>77</td><td>70</td><td>0</td><td>44</td><td>0</td><td>F</td><td>неуд.</td></tr>')); apply(p);
  await settle();
  const row = records(p)[0];
  assert.equal(row.querySelector('.univer-app-gpa-score').value, '74');
  assert.equal(row.querySelector('.mark-select').value, '2,33');
  assert.equal(hints(p)[0], 'По текущим баллам (РК1 77, РК2 70), итога ещё нет');
  await type(p, row.querySelector('.mark-select'), '4', 'change');
  assert.equal(hints(p)[0], '');
  assert.equal(row.querySelector('.univer-app-gpa-score').value, '');
  p.close();
});

test('what the student entered first is not overwritten by the page’s own read; the button still reads', async () => {
  let release;
  const p = page(() => attestation(done));
  const fetchNow = p.w.fetch; p.w.fetch = (...args) => new Promise(resolve => { release = () => resolve(fetchNow(...args)); });
  apply(p);
  const first = records(p)[0];
  trustedClick(p.w, p.d.querySelector('.univer-app-gpa-add')); await tick();
  await type(p, first.querySelector('input[type=text]'), 'Моя');
  await type(p, first.querySelector('.credit-input'), '6');
  release(); await settle();
  assert.deepEqual(values(first), ['Моя', '6', '']);
  assert.equal(status(p), '');
  p.w.fetch = fetchNow;
  await fill(p);
  assert.equal(values(records(p)[0])[0], 'Алгоритмы');
  p.close();
});

test('an untrusted click reads nothing, and a sign-in page is said, not filled', async () => {
  const p = page('<form id="login_frm"></form>'); apply(p);
  await settle();
  assert.equal(p.asked.length, 1);
  assert.match(status(p), /войдите на сайт заново/);
  assert.equal(p.d.querySelector('.univer-app-gpa-status').dataset.state, 'error');
  p.d.querySelector('.univer-app-gpa-fill').click(); await settle();
  assert.equal(p.asked.length, 1);
  await fill(p);
  assert.equal(p.asked.length, 2);
  assert.equal(records(p)[0].querySelector('input[type=text]').value, '');
  assert.equal(shownRows(p).length, 0);
  p.close();
});

test('more courses than rows: the rest is named, nothing is lost silently', async () => {
  const many = Array.from({ length: 8 }, (_, i) => `<tr><td>Курс ${i + 1}</td><td>5</td><td>90</td><td>90</td><td>90</td><td>90</td><td>3.67</td><td>A-</td><td>отл.</td></tr>`).join('');
  const p = page(attestation(many)); apply(p);
  await settle();
  assert.equal(records(p)[5].querySelector('input[type=text]').value, 'Курс 6');
  assert.equal(status(p), 'Из текущей аттестации: 6 дисциплин. Не поместилось: 2 (в калькуляторе 6 строк).');
  assert.equal(p.d.querySelector('.univer-app-gpa-add').hidden, true);
  p.close();
});

test('no empty cards: «Добавить дисциплину» opens one; a 0–100 score picks the letter from the page scale', async () => {
  const p = page(''); apply(p);
  await settle();
  assert.equal(shownRows(p).length, 0);
  assert.equal(status(p), 'В текущей аттестации нет дисциплин.');
  const add = p.d.querySelector('.univer-app-gpa-add');
  assert.equal(add.textContent, 'Добавить дисциплину');
  trustedClick(p.w, add); trustedClick(p.w, add); await tick();
  assert.equal(shownRows(p).length, 2);
  const [first, second] = records(p);
  assert.equal(p.d.activeElement, second.querySelector('input[type=text]'));
  // A row added by hand keeps the name as a field.
  assert.equal(first.querySelector('.univer-app-gpa-name').hidden, true);
  assert.equal(first.querySelector('input[type=text]').placeholder, 'Название дисциплины');
  await type(p, first.querySelector('.credit-input'), '5');
  const score = first.querySelector('.univer-app-gpa-score');
  await type(p, score, '91');
  assert.equal(first.querySelector('.mark-select').value, '3,67');
  assert.equal(p.d.getElementById('resultCell').textContent, '3.67');
  assert.equal(meta(p), '1 дисциплина · 5 кредитов');
  await type(p, score, '40');
  assert.equal(first.querySelector('.mark-select').value, '');
  assert.equal(notes(p)[0], 'FX (0,5) нет в списке сайта: строка не считается');
  await type(p, score, '101');
  assert.equal(notes(p)[0], 'Балл — целое число от 0 до 100');
  // A letter chosen by hand drops a score that says otherwise.
  await type(p, score, '96');
  const select = first.querySelector('.mark-select');
  await type(p, select, '2', 'change');
  assert.equal(score.value, '');
  assert.equal(notes(p)[0], 'C · вклад 2 × 5 = 10');
  await type(p, second.querySelector('input[type=text]'), 'Без кредитов');
  assert.equal(notes(p)[1], 'Не считается: укажите кредиты');
  await type(p, second.querySelector('.credit-input'), '3');
  assert.equal(notes(p)[1], 'Не считается: выберите оценку или введите балл');
  await type(p, second.querySelector('.mark-select'), '0', 'change');
  assert.equal(notes(p)[1], 'Калькулятор сайта не считает F (0)');
  // The F row is in neither the site's total nor the credits beside it.
  assert.equal(p.d.getElementById('resultCell').textContent, '2.00');
  assert.equal(meta(p), '1 дисциплина · 5 кредитов');
  // A blank choice drops a score that would say otherwise.
  await type(p, score, '90');
  select.selectedIndex = 0; select.dispatchEvent(new p.w.Event('change', { bubbles: true })); await tick();
  assert.equal(score.value, '');
  p.close();
});

test('the calculator starts no adapter pass: typing, a read, an added and a removed row are all quiet', async () => {
  const p = page(attestation(done)); apply(p);
  p.watch();
  await settle();
  const first = records(p)[0];
  await type(p, first.querySelector('.credit-input'), '5');
  await type(p, first.querySelector('.univer-app-gpa-score'), '91');
  trustedClick(p.w, p.d.querySelector('.univer-app-gpa-add')); await tick();
  trustedClick(p.w, first.querySelector('.univer-app-gpa-remove')); await tick();
  await fill(p); await tick();
  assert.ok(p.quiet > 0);
  assert.equal(p.loud, 0);
  p.close();
});

test('«Убрать» moves the rows below up and the site counts again; release removes every addition', async () => {
  const p = page(attestation(done)); apply(p);
  await settle();
  const remove = records(p)[0].querySelector('.univer-app-gpa-remove');
  assert.equal(remove.getAttribute('aria-label'), 'Убрать строку: Алгоритмы');
  trustedClick(p.w, remove); await tick();
  assert.deepEqual(records(p).slice(0, 4).map(r => r.querySelector('input[type=text]').value), ['Дискретная математика', 'Психология', 'Философия', '']);
  assert.equal(p.d.getElementById('resultCell').textContent, ((3.33 * 4 + 1.67 * 3) / 7).toFixed(2));
  assert.equal(meta(p), '2 дисциплины · 7 кредитов');
  assert.equal(shownRows(p).length, 3);
  assert.equal(hints(p)[1], 'По текущим баллам (РК1 60), итога ещё нет');
  // The scale is the screens' folded one; the calculator still reads the site's table behind it.
  assert.ok(p.d.querySelector('.univer-scr-grades') && p.d.getElementById('scale').closest('.univer-scr-source'));
  release(p);
  assert.equal(p.d.querySelectorAll('[class*=univer-app-gpa],#univer-gpa-style,[data-univer-gpa-off],#gpa-table [placeholder]').length, 0);
  assert.equal(records(p)[0].querySelector('input[type=text]').value, 'Дискретная математика');
  // A new width releases and applies again: nothing is read anew, the cards and their notes are back.
  apply(p); await settle();
  assert.equal(p.asked.length, 1);
  assert.equal(shownRows(p).length, 3);
  assert.equal(records(p)[0].querySelector('.univer-app-gpa-name').textContent, 'Дискретная математика');
  assert.equal(hints(p)[1], 'По текущим баллам (РК1 60), итога ещё нет');
  assert.match(notes(p)[2], /^Ни итога, ни баллов ещё нет/);
  await type(p, records(p)[0].querySelector('.univer-app-gpa-score'), '77');
  release(p); apply(p);
  assert.equal(records(p)[0].querySelector('.univer-app-gpa-score').value, '77');
  assert.equal(notes(p)[0], 'B- · вклад 2,67 × 4 = 10,68');
  p.close();
});

test('Kazakh and English words', async () => {
  const p = page(attestation(done)); apply(p, 'kz');
  assert.equal(p.d.querySelector('.univer-app-gpa-fill').textContent, 'Аттестациядан жаңарту');
  await settle();
  assert.equal(notes(p)[0], 'A · үлесі 4 × 5 = 20');
  assert.match(p.d.getElementById('univer-gpa-style').textContent, /content:"Кредит"/);
  apply(p, 'en');
  assert.equal(p.d.querySelector('.univer-app-gpa-fill').textContent, 'Refresh from attestation');
  assert.equal(p.d.querySelector('.univer-app-gpa-add').textContent, 'Add a course');
  assert.equal(notes(p)[1], 'B+ · share 3.33 × 4 = 13.32');
  assert.equal(hints(p)[2], 'From the current scores (РК1 60), no final grade yet');
  assert.match(p.d.getElementById('univer-gpa-style').textContent, /content:"Credits"/);
  p.close();
});

test('courses the page read by itself are not taken for typed data: a pull still refreshes; the student\'s own change is kept', async () => {
  const p = page(attestation(done)); apply(p);
  await settle();
  assert.equal(records(p)[0].querySelector('.credit-input').value, '5');
  assert.equal(p.w.eval(refreshGuard), 'ok');
  const select = records(p)[1].querySelector('.mark-select');
  select.selectedIndex = 1; select.dispatchEvent(new p.w.Event('change', { bubbles: true }));
  assert.equal(p.w.eval(refreshGuard), 'edited');
  release(p); p.close();
});
