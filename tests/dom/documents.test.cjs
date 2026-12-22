const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const { JSDOM, VirtualConsole } = require('jsdom');

// Transcript (/student/transcript/) and individual study plan (/student/iup/…): print documents without #l4, shaped
// like the ones seen live on 22 Dec 2026. Names, numbers and scores are made up. The live transcript had no course
// rows yet (a first-year student); the filled rows here follow the table's own numbering 1–8.
const read = name => fs.readFileSync('app/src/main/assets/' + name, 'utf8');
const t = (cells, cls = 'transcript') => cells.map(c => `<td class="${cls}">${c}</td>`).join('');
const HALF = t(['№', 'Код дисциплины', 'Наименование дисциплины', 'Кол-во кредитов', 'ECTS']) + '<td class="transcript" colspan="3">Оценка</td>';
const grades = rows => '<table><tbody><tr>' + HALF + '<td rowspan="100">&nbsp;</td>' + HALF + '</tr><tr>' +
  t(['1', '2', '3', '4', '5', '6', '7', '8', '1', '2', '3', '4', '5', '6', '7', '8']) + '</tr>' + rows + '</tbody></table>';
const wide = text => `<td colspan="8" class="transcript">${text ? '<b>' + text + '</b>' : '&nbsp;'}</td>`;
const blank = '<td class="transcript">&nbsp;</td><td class="transcript" colspan="7">&nbsp;</td>';
const EMPTY_ROWS = '<tr>' + wide('(первый год обучения) 1-Семестр') + wide('') + '</tr><tr>' + wide('(первый год обучения) 2-Семестр') + wide('') + '</tr>' +
  '<tr><td class="transcript">&nbsp;</td><td colspan="7" class="transcript">Освоено кредитов за год - 0; &nbsp; GPA (за первый курc): 1,46</td>' + blank + '</tr><tr>' + blank + blank + '</tr>';
const FILLED_ROWS = '<tr>' + wide('(первый год обучения) 1-Семестр') + wide('(второй год обучения) 3-Семестр') + '</tr>' +
  '<tr>' + t(['1', 'Soc1101', 'Социология', '2', '2', '90', 'A-', '3,67']) + t(['1', 'Mat2101', 'Математика', '5', '5', '48', 'FX', '0,5']) + '</tr>' +
  '<tr>' + t(['2', 'Psy1102', 'Психология', '2', '2', '74', 'C+', '2,33']) + blank + '</tr>' +
  '<tr><td class="transcript">&nbsp;</td><td colspan="7" class="transcript">Освоено кредитов за год - 4; GPA (за первый курc): 3,0</td>' + blank + '</tr>';
const records = (title, head, rows) => `<tr><td colspan="2"><b>${title}</b></td></tr><tr><td colspan="2"><table><tbody>${head}${rows}</tbody></table></td></tr>`;
const PRACTICE_HEAD = '<tr><td rowspan="2" class="transcript">Виды профессиональных практик</td><td rowspan="2" class="transcript">Период прохождения практики</td>' +
  '<td rowspan="2" class="transcript">Кол. кредитов</td><td rowspan="2" class="transcript">ECTS</td><td colspan="3" class="transcript">Оценка</td></tr>' +
  '<tr>' + t(['В %', 'Букв.', 'Цифр. экв.']) + '</tr>';
const SCALE = '<table><tbody><tr><th class="line">Оценка по буквенной системе</th><th class="line">Цифровой эквивалент баллов</th><th class="line">%-ное содержание</th><th class="line">Оценка по традиционной системе</th></tr>' +
  '<tr>' + t(['A', '4,0', '95-100'], 'line') + '<td rowspan="2" class="line">Отлично</td></tr><tr>' + t(['A-', '3,67', '90-94'], 'line') + '</tr>' +
  '<tr>' + t(['B+', '3,33', '85-89', 'Хорошо'], 'line') + '</tr><tr><td colspan="4" class="line">Для языковых предметов ООД цикла</td></tr>' +
  '<tr>' + t(['F', '0', '0-49', 'Неудовлетворительно'], 'line') + '</tr></tbody></table>';
const transcript = (rows, practice = '<tr>' + t(['&nbsp;', '&nbsp;', '&nbsp;', '&nbsp;', '&nbsp;', '&nbsp;', '&nbsp;']) + '</tr>') =>
  '<div class="noprint"><br><a href="/student/" title="Назад">Назад</a> <a href="/student/transcript/1/">[kz]</a> <a href="/student/transcript/2/">[ru]</a> <a href="/student/transcript/6/">[en]</a></div>' +
  '<table><tbody><tr><td><img src="" alt=""></td><td>КАЗАХСКИЙ НАЦИОНАЛЬНЫЙ УНИВЕРСИТЕТ</td></tr><tr><td colspan="2">ТРАНСКРИПТ&nbsp;</td></tr>' +
  '<tr><td colspan="2"><table><tbody><tr><td>Ф.И.О.</td><td colspan="3"> Тестов Тест Тестович </td></tr>' +
  '<tr><td>Факультет</td><td>Информационных технологий</td><td>Ступень обучения</td><td>бакалавриат</td></tr>' +
  '<tr><td></td><td></td><td>Личное дело № </td><td>100001</td></tr></tbody></table></td></tr>' +
  '<tr><td colspan="2">' + grades(rows) + '</td></tr>' +
  records('Профессиональные практики', PRACTICE_HEAD, practice) +
  records('Нарушения', '<tr>' + t(['№', 'Категория нарушения', 'Вид нарушения']) + '</tr>', '<tr>' + t(['&nbsp;', '&nbsp;', '&nbsp;']) + '</tr>') +
  '<tr><td colspan="2">&nbsp;</td></tr><tr><td colspan="2"><b>GPA 1,46&nbsp;</b></td></tr><tr><td colspan="2"><b>IGPA 0,73</b></td></tr><tr><td colspan="2"><b>Средний балл: 0&nbsp;</b></td></tr>' +
  '<tr><td colspan="2">Сдано за весь период обучения в университете предметов</td></tr>' +
  '<tr><td>&nbsp;</td><td><table><tbody><tr><td rowspan="2" colspan="2">Всего предметов 0 Из них</td><td>0</td><td>Отлично</td></tr><tr><td>0</td><td>Хорошо</td></tr></tbody></table></td></tr>' +
  '<tr><td colspan="2"><b> Набрал за весь период обучения в университете 0 кредитов. Из них 240 обязательных. </b></td></tr>' +
  '<tr><td colspan="2"><b>Приказы по движению студентов:</b></td></tr><tr><td colspan="2"><table class="transcript"><tbody><tr>' + t(['Курс', '№ и дата приказа', 'Содержание приказа']) + '</tr>' +
  '<tr>' + t(['&nbsp;', '№ 1-б/а от "24" августа 2026', 'Приказ на зачисление']) + '</tr><tr>' + t(['&nbsp;', '&nbsp;', '&nbsp;']) + '</tr></tbody></table></td></tr>' +
  '<tr><td colspan="2"><b>Дипломную работу защитил(а) на тему: </b></td></tr>' +
  '<tr><td colspan="2"> Постановлением комиссии (Протокол № _________ от "___") присудить степень </td></tr>' +
  '<tr><td colspan="2"><div class="noprint" id="rectorSigne"><b>Ректор</b>__________</div><div class="noprint"><a href="javascript:void(0)">Вывести при печати</a></div></td></tr>' +
  '<tr><td colspan="2" class="signers"><div><div> Офис регистратор </div><div class="line">Пример Р. К.</div></div></td></tr>' +
  '<tr><td colspan="2">Примечание: Символом * помечаются дисциплины, изучаемые на английском языке</td></tr>' +
  '<tr><td colspan="2">' + SCALE + '</td></tr></tbody></table>';

const course = (n, name, credits, hours, people, control) => `<tr><td class="c">${n}</td><td> ${name} </td><td class="c">${credits}</td>` +
  hours.map(h => `<td class="c">${h}</td>`).join('') + `<td> ${people.join('<br> ')}<br>\n</td><td> ${control} </td></tr>`;
const TERM_HEAD = n => `<tr class="capt"><td colspan="8"> Семестр ${n} </td></tr><tr class="capt"><td rowspan="2"> № </td><td rowspan="2"> Наименование дисциплины </td><td rowspan="2"> Кол-во кредитов </td>` +
  '<td colspan="3"> Аудиторные занятия в неделю (в кредитах) </td><td rowspan="2"> ФИО преподавателя </td><td rowspan="2"> Тип контроля </td></tr><tr class="capt"><td>лек</td><td>сем</td><td>лаб</td></tr>';
const IUP = '<table><tbody><tr><td class="noprint" colspan="3"><div><a href="/student/" title="Назад">Назад</a><br><a href="/student/iup/1/1/" title="kz">kz</a> <a href="/student/iup/1/2/" title="ru">ru</a> <a href="/student/iup/1/6/" title="en">en</a><br>' +
  '<b>Согласовано</b><br> Семестр: <a href="/student/iup/1/2/" title="1 Семестр">1-2</a> <a href="/student/iup/3/2/" title="3 Семестр">3-4</a></div></td></tr>' +
  '<tr><td colspan="8"><h3> КАЗАХСКИЙ НАЦИОНАЛЬНЫЙ УНИВЕРСИТЕТ </h3></td></tr>' +
  '<tr class="head4"><td colspan="3"><table><tbody><tr><td> Декан <br> Утверждаю Примеров Т. С. <br><span> 07.10.2026 </span></td></tr></tbody></table></td></tr>' +
  '<tr><td rowspan="3" id="content"><img src="" id="qrimage"></td><td colspan="2" class="capt">ИНДИВИДУАЛЬНЫЙ УЧЕБНЫЙ ПЛАН СТУДЕНТА №2026-000001</td></tr>' +
  '<tr><td colspan="2" class="capt">2026 - 2027 уч. год</td></tr><tr><td colspan="3" class="capt">Тестов Тест Тестович</td></tr>' +
  '<tr><td colspan="3"><table><tbody><tr><td></td><td></td><td></td><td></td></tr><tr><td> Факультет: </td><td colspan="3" class="line"> Информационных технологий </td></tr>' +
  '<tr><td>Форма обучения</td><td class="line"> очная </td><td>Курс</td><td class="line">1</td></tr>' +
  '<tr><td>Ступень обучения:</td><td class="line">бакалавриат</td><td>Семестр:</td><td class="line">1, 2</td></tr></tbody></table></td></tr>' +
  '<tr><td colspan="3"><table><tbody>' + TERM_HEAD(1) + '<tr><td class="c" colspan="8">Модуль социально-политических знаний</td></tr>' +
  course(1, 'Социология', '2', ['1,50', '0,50', '0,00'], ['лек: Тестов А. В.', 'сем: Тестов А. В.', 'СРО/СРОП: Тестов А. В.'], '[РК1 + РК2 + Экз] (100)') +
  '<tr><td class="c" colspan="8">ООД.Обязательный компонентM-1:Модуль развития</td></tr>' +
  course(2, '([Э])История Казахстана', '5', ['1,70', '3,30', '0,00'], ['лек: Первый А. Қ.', 'сем: Вторая З. С.', 'СРО/СРОП: Первый А. Қ.'], '[РК1+РК2+ ГЭК] (100)') +
  TERM_HEAD(2) + course(1, 'Учебная', '2', ['0,00', '2,00', '0,00'], ['семинар: Третья К. Д.'], 'Защита практики') + '</tbody></table></td></tr>' +
  '<tr><td colspan="3"><table><tbody><tr class="signers"><td colspan="3"><div><div> Студент </div><div class="line"> ТестовТест </div><div class="underline"> Согласовано </div></div></td></tr>' +
  '<tr><td colspan="3" class="signers"><div><div> Эдвайзер </div><div class="line"> Пример С. М. &nbsp; </div><div class="underline"> Согласовано </div></div></td></tr></tbody></table></td></tr></tbody></table>';

function page(body, path, language = 'ru') {
  const jsdom = new JSDOM('<!doctype html><html><head></head><body>' + body + '</body></html>',
    { url: 'https://univer.kaznu.kz' + path, runScripts: 'outside-only', virtualConsole: new VirtualConsole() });
  const w = jsdom.window, d = w.document;
  Object.defineProperty(d, 'readyState', { value: 'complete', configurable: true });
  d.documentElement.className = 'univer-mobile univer-app-document';
  w.CSS = { supports: () => true }; w.CSSLayerBlockRule = function () {};
  w.eval(read('univer-dom.js')); w.eval(read('univer-screens.js'));
  const screens = w.__univerScreensV1;
  const all = s => Array.from(d.querySelectorAll(s));
  return { w, d, all, texts: s => all(s).map(n => n.textContent), apply: (l = language) => screens.apply(l), release: () => screens.release() };
}

test('a transcript without grades yet names the student, the figures and what is empty, in place of blank tables', () => {
  const p = page(transcript(EMPTY_ROWS), '/student/transcript/'), before = p.d.body.innerHTML;
  p.apply();
  assert.ok(p.d.documentElement.classList.contains('univer-scr-page-transcript'));
  assert.equal(p.d.querySelector('.univer-scr-doc-kind').textContent, 'Транскрипт');
  assert.equal(p.d.querySelector('.univer-scr-doc-person').textContent, 'Тестов Тест Тестович');
  assert.deepEqual(p.texts('.univer-scr-doc-stat'), ['GPA1,46', 'IGPA0,73', 'Средний балл0']);
  assert.deepEqual(p.texts('.univer-scr-doc-fact'), ['Набрал за весь период обучения в университете 0 кредитов. Из них 240 обязательных.']);
  assert.deepEqual(p.texts('.univer-scr-doc-pair'), ['ФакультетИнформационных технологий', 'Ступень обучениябакалавриат', 'Личное дело №100001']);
  const terms = p.all('.univer-scr-doc-term');
  assert.deepEqual(terms.slice(0, 2).map(s => s.querySelector('.univer-scr-doc-title').textContent), ['Семестр 1 · первый год обучения', 'Семестр 2 · первый год обучения']);
  assert.deepEqual(terms.slice(0, 2).map(s => s.querySelector('.univer-scr-doc-none').textContent), ['Оценок пока нет', 'Оценок пока нет']);
  assert.equal(terms[1].querySelector('.univer-scr-doc-note').textContent, 'Освоено кредитов за год - 0 · GPA (за первый курc): 1,46');
  // Tables with a heading and no record are one line, a count of courses that is 0 throughout is left out; the orders keep their rows.
  assert.equal(p.d.querySelector('.univer-scr-doc>p.univer-scr-doc-none').textContent, 'Нет записей: профессиональные практики, нарушения');
  assert.deepEqual(terms.slice(2).map(s => [s.querySelector('.univer-scr-doc-title').textContent].concat(Array.from(s.querySelectorAll('.univer-scr-doc-line'), n => n.textContent))), [
    ['Приказы по движению студентов', '№ и дата приказа№ 1-б/а от "24" августа 2026', 'Содержание приказаПриказ на зачисление']]);
  // The grade scale folds; a traditional grade spanning two letters stands by both.
  assert.equal(p.d.querySelector('details.univer-scr-doc-fold').open, false);
  assert.deepEqual(p.texts('.univer-scr-doc-scale>li'), ['A4,0 · 95-100Отлично', 'A-3,67 · 90-94Отлично', 'B+3,33 · 85-89Хорошо', 'Для языковых предметов ООД цикла', 'F0 · 0-49Неудовлетворительно']);
  // Lines left for a pen and the signatures are for the paper; the note about * stays.
  assert.deepEqual(p.texts('details .univer-scr-doc-note'), ['Примечание: Символом * помечаются дисциплины, изучаемые на английском языке']);
  assert.doesNotMatch(p.d.querySelector('.univer-scr-doc').textContent, /Ректор|Протокол|Дипломную|Назад/);
  assert.deepEqual(p.all('.univer-scr-doc-link').map(a => [a.textContent, a.getAttribute('href')]), [['KZ', '/student/transcript/1/'], ['RU', '/student/transcript/2/'], ['EN', '/student/transcript/6/']]);
  // The site's table and its link bar stay in the page, hidden on screen.
  assert.equal(p.all('.univer-scr-source').length, 2);
  const view = p.d.querySelector('.univer-scr-doc');
  p.apply();
  assert.equal(p.d.querySelector('.univer-scr-doc'), view, 'an unchanged document is not redrawn');
  p.release();
  assert.equal(p.d.body.innerHTML, before);
});

test('graded courses of both halves of the transcript become cards under their terms, coloured by the per cent', () => {
  const body = transcript(FILLED_ROWS, '<tr>' + t(['Учебная', '01.06–14.06', '2', '2', '95', 'A', '4,0']) + '</tr>').replace('Всего предметов 0 Из них</td><td>0</td>', 'Всего предметов 3 Из них</td><td>1</td>');
  const p = page(body, '/student/transcript/2/');
  p.apply();
  const terms = p.all('.univer-scr-doc-term');
  assert.deepEqual(terms.slice(0, 2).map(s => [s.querySelector('.univer-scr-doc-title').textContent, s.querySelector('.univer-scr-doc-sum').textContent]),
    [['Семестр 1 · первый год обучения', '2 дисциплины · 4 кредита'], ['Семестр 3 · второй год обучения', '1 дисциплина · 5 кредитов']]);
  const passed = terms.find(s => /^Сдано за весь период/.test(s.querySelector('.univer-scr-doc-title').textContent));
  assert.deepEqual(Array.from(passed.querySelectorAll('.univer-scr-doc-line'), n => n.textContent), ['Всего предметов 3 Из них', 'Отлично — 1', 'Хорошо — 0']);
  const cards = p.all('.univer-scr-doc-term .univer-scr-doc-course').slice(0, 3);
  assert.deepEqual(cards.map(c => [c.querySelector('.univer-scr-doc-name').textContent, c.querySelector('.univer-scr-doc-chip').textContent, c.querySelector('.univer-scr-doc-chip').dataset.band,
    c.querySelector('.univer-scr-doc-line').textContent]), [
    ['Социология', '90 · A- · 3,67', 'top', 'Soc1101 · 2 кредита · ECTS 2'],
    ['Психология', '74 · C+ · 2,33', 'good', 'Psy1102 · 2 кредита · ECTS 2'],
    ['Математика', '48 · FX · 0,5', 'low', 'Mat2101 · 5 кредитов · ECTS 5']]);
  // A practice with a record: each filled cell under its heading, the grade's three under «Оценка».
  const practice = terms.find(s => s.querySelector('.univer-scr-doc-title').textContent === 'Профессиональные практики');
  assert.deepEqual(Array.from(practice.querySelectorAll('.univer-scr-doc-line'), n => n.textContent),
    ['Виды профессиональных практикУчебная', 'Период прохождения практики01.06–14.06', 'Кол. кредитов2', 'ECTS2', 'Оценка В %95', 'Оценка Букв.A', 'Оценка Цифр. экв.4,0']);
  assert.equal(p.d.querySelector('.univer-scr-doc>p.univer-scr-doc-none').textContent, 'Нет записей: нарушения');
});

test('the individual study plan becomes terms of course cards with credits, weekly hours, teachers and control', () => {
  const p = page(IUP, '/student/iup/0'), before = p.d.body.innerHTML;
  p.apply();
  assert.ok(p.d.documentElement.classList.contains('univer-scr-page-iup'));
  assert.equal(p.d.querySelector('.univer-scr-doc-kind').textContent, 'Индивидуальный учебный план студента №2026-000001');
  assert.equal(p.d.querySelector('.univer-scr-doc-person').textContent, 'Тестов Тест Тестович');
  assert.deepEqual(Array.from(p.d.querySelector('.univer-scr-doc-meta').children, n => n.textContent), ['2026 - 2027 уч. год', 'Согласовано']);
  assert.deepEqual(p.texts('.univer-scr-doc-pair'), ['ФакультетИнформационных технологий', 'Форма обученияочная', 'Курс1', 'Ступень обучениябакалавриат', 'Семестр1, 2']);
  // The pairs of terms are links of the document itself; the pair on screen is marked.
  const [terms, languages] = p.all('.univer-scr-doc-links');
  assert.deepEqual(Array.from(terms.querySelectorAll('a'), a => [a.textContent, a.getAttribute('href'), a.getAttribute('aria-current')]),
    [['1-2', '/student/iup/1/2/', 'true'], ['3-4', '/student/iup/3/2/', null]]);
  assert.deepEqual(Array.from(languages.querySelectorAll('a'), a => a.textContent), ['KZ', 'RU', 'EN']);
  const sections = p.all('.univer-scr-doc-term');
  assert.deepEqual(sections.slice(0, 2).map(s => [s.querySelector('.univer-scr-doc-title').textContent, s.querySelector('.univer-scr-doc-sum').textContent]),
    [['Семестр 1', '2 дисциплины · 7 кредитов'], ['Семестр 2', '1 дисциплина · 2 кредита']]);
  assert.deepEqual(Array.from(sections[0].querySelectorAll('.univer-scr-doc-module'), n => n.textContent), ['Модуль социально-политических знаний', 'ООД. Обязательный компонент. M-1: Модуль развития']);
  const cards = p.all('.univer-scr-doc-term .univer-scr-doc-course').slice(0, 3).map(c => [c.querySelector('.univer-scr-doc-name').textContent,
    c.querySelector('.univer-scr-doc-chip').textContent].concat(Array.from(c.querySelectorAll('.univer-scr-doc-line'), n => n.textContent)));
  // One teacher for every class type is one line; hours of zero are left out; the control loses its brackets.
  assert.deepEqual(cards, [
    ['Социология', '2 кредита', 'лек 1,50 · сем 0,50', 'лек, сем, СРО/СРОПТестов А. В.', 'Тип контроляРК1 + РК2 + Экз'],
    ['История Казахстана', '5 кредитов', 'лек 1,70 · сем 3,30', 'лек, СРО/СРОППервый А. Қ.', 'семВторая З. С.', 'Тип контроляРК1+РК2+ ГЭК'],
    ['Учебная', '2 кредита', 'сем 2,00', 'семинарТретья К. Д.', 'Тип контроляЗащита практики']]);
  assert.deepEqual(Array.from(sections[2].querySelectorAll('.univer-scr-doc-line'), n => n.textContent),
    ['СтудентТестовТест · Согласовано', 'ЭдвайзерПример С. М. · Согласовано', 'Декан Утверждаю Примеров Т. С. 07.10.2026']);
  p.apply('en');
  assert.equal(p.d.querySelector('.univer-scr-doc-sum').textContent, '2 courses · 7 credits');
  assert.equal(p.all('.univer-scr-doc').length, 1);
  p.release();
  assert.equal(p.d.body.innerHTML, before);
});

test('a page of another shape is left as the site drew it', () => {
  const p = page('<table><tr><td>Документ</td></tr><tr><td><table><tr><td>1</td><td>2</td></tr></table></td></tr></table>', '/student/transcript/'), before = p.d.body.innerHTML;
  p.apply();
  assert.equal(p.all('.univer-scr-doc,.univer-scr-source').length, 0);
  p.release();
  assert.equal(p.d.body.innerHTML, before);
  const plan = page('<table><tr><td><table><tr class="capt"><td colspan="8">Семестр 1</td></tr></table></td></tr></table>', '/student/iup/1/2/');
  plan.apply();
  assert.equal(plan.all('.univer-scr-doc,.univer-scr-source').length, 0);
});
