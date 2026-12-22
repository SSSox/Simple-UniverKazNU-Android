const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const { JSDOM, VirtualConsole } = require('jsdom');

// Study and record pages (assets/univer-pages.js) on synthetic pages shaped like the observed Univer markup with the
// classes the earlier modules leave on it. Names, dates and numbers are made up.
const dom = fs.readFileSync('app/src/main/assets/univer-dom.js', 'utf8');
const source = fs.readFileSync('app/src/main/assets/univer-pages.js', 'utf8');

function page(path, body, { capable = true, language = 'ru', before = '' } = {}) {
  const html = before + '<table class="wrappertable"><tr id="l4"><td>' + body + '</td></tr></table>';
  const jsdom = new JSDOM(html, { url: 'https://univer.kaznu.kz' + path, runScripts: 'outside-only', virtualConsole: new VirtualConsole() });
  const w = jsdom.window, d = w.document;
  Object.defineProperty(d, 'readyState', { value: 'complete', configurable: true });
  d.documentElement.className = 'univer-mobile';
  w.CSS = { supports: () => capable };
  w.CSSLayerBlockRule = function () {};
  w.eval(dom);
  w.eval(source);
  const pages = w.__univerPagesV1;
  return {
    w, d, q: s => d.querySelector(s), all: s => Array.from(d.querySelectorAll(s)), text: s => d.querySelector(s)?.textContent,
    apply: (lang = language) => pages.apply(lang), release: () => pages.release(), close: () => w.close(),
    html: () => d.documentElement.outerHTML
  };
}
const two = n => String(n).padStart(2, '0');
function at(days, time = '') {
  const date = new Date(); date.setDate(date.getDate() + days);
  return `${two(date.getDate())}.${two(date.getMonth() + 1)}.${date.getFullYear()}${time && ' ' + time}`;
}
const titled = (title, body) => `<table class="mt"><tbody><tr class="top"><td class="ct">${title}</td></tr><tr class="mid"><td class="tt">${body}</td></tr></tbody></table>`;
const none = '<table class="inner"><tbody><tr><th>Название</th></tr><tr class="empty"><td>Нет данных</td></tr></tbody></table>';

const headed = (...names) => `<tbody><tr>${names.map(n => `<th>${n}</th>`).join('')}</tr>`, line = (...cells) => `<tr>${cells.map(c => `<td>${c}</td>`).join('')}</tr>`;
// What a student reads in a list: the name, its state with the tone of the colour, the line of details, the facts.
const listed = p => p.all('.univer-pg-rec').map(row => {
  const said = cell => [cell.getAttribute('data-univer-pg'), cell.getAttribute('data-univer-pg-value') ?? cell.textContent].filter(Boolean).join(' ');
  const shown = as => Array.from(row.children).filter(c => c.classList.contains('univer-pg-rec-' + as) && !c.classList.contains('univer-pg-source'));
  return [...shown('title').map(said), ...shown('state').map(c => said(c) + '/' + c.dataset.univerPgTone), shown('meta').map(said).join(' '), ...shown('fact').map(said)].filter(Boolean);
});

const testRow = (name, kind, from, to, id, status = 'Доступен') => `<tr class="link"><td><div class="full-width"><div>${name}</div><div>${kind}</div><div>РК2 (100)</div>` +
  `<div>Тестов А. А.</div><div>${from} - ${to}</div><div>${status}</div><div><a href="/student/testlist/AttemptList/${id}">Попытки</a></div></div></td></tr>`;
const testList = rows => titled('Тесты', `<table class="inner"><thead><tr><th><div class="full-width"><div>Дисциплина</div></div></th></tr></thead><tbody>${rows}</tbody></table>`);

const event = (name, weeks, from, to) => `<tr><td>${name}</td><td>${weeks}</td><td>${from}</td><td>${to}</td></tr>`;
const semester = (n, events) => `<table class="mt"><tbody><tr class="top"><td class="ct"><a href="#sem_${n}">${n} семестр</a></td></tr><tr class="mid"><td>` +
  `<table class="inner"><tbody><tr><th>Период</th><th>Недели</th><th>Начало</th><th>Конец</th></tr>${events}</tbody></table></td></tr></tbody></table>`;
const fact = (name, value) => `<div class="up-fact"><span class="up-fact-label">${name}</span><span class="up-fact-value">${value}</span></div>`;

const order = (name, grade, cost, id) => `<tr><td><input type="radio" name="pick" value="${id}"></td><td>${name}</td><td>5</td><td>60</td><td>55</td><td>20</td><td>43</td><td>-</td>` +
  `<td>${grade}</td><td>0</td><td>1 (1)</td><td>${cost}</td></tr>`;
const orders = titled('Дисциплины', '<form id="order_add"><table class="inner"><tbody><tr>' +
  ['', 'Дисциплина', 'Кол-во кредитов', 'РК1', 'РК2', 'Экз.', 'Итог', 'Доп.', 'Букв.', 'Тип', 'Курс(сем.)', 'Стоимость'].map(h => `<th>${h}</th>`).join('') + '</tr>' +
  order('Первая дисциплина', 'F', '125000 тг.', 1) + order('Вторая дисциплина', 'C-', '99500', 2) +
  '<tr><td colspan="12">Стоимость за год обучения 1250000 тг.</td></tr><tr><td colspan="6">GPA- 1,46</td><td colspan="6">Освоено кредитов(за весь период обучения)- 14, обязательных. - 240</td></tr>' +
  '<tr><td colspan="12"><input type="submit" value="Отправить"></td></tr></tbody></table></form>');

const course = (name, credits, lectures, seminars, control) => `<tr class="univer-scr-course"><td>K 101</td><td>${name}</td><td>ОК</td><td>${credits}</td><td>${lectures}</td><td>${seminars}</td><td>0</td><td>0</td><td>${control}</td></tr>`;
const planned = (n, rows) => `<table class="mt"><tbody><tr class="top"><td class="ct">${n} семестр</td></tr><tr><td><table class="inner"><tbody>` +
  `<tr class="univer-app-card-section"><td colspan="9">ООД. М-1 Модуль Общие дисциплины</td></tr>${rows}</tbody></table></td></tr></tbody></table>`;

const field = (name, value) => `<tr><td><li>${name}</li></td><td>${value}</td></tr>`;
const section = (name, rows) => `<tr class="brk"><td>${name}</td></tr><tr class="mid"><td><table><tbody>${rows}</tbody></table></td></tr>`;
const record = '<table class="mt"><tbody><tr class="top"><td><div id="group_list"></div></td></tr>' +
  section('Обучение', field('Специальность', '6B00001 Тестовая программа') + field('Курс', '1') + field('Приказ_о_зачислении', 'не указано')) +
  section('Личные данные', '<tr><td rowspan="6"><img src="/photo.jpg"></td></tr>' + field('Логин', 'test_user') + field('Фамилия', 'Тестова') + field('Имя', 'Анна') +
    field('Отчество', '-') + field('Пол', 'Женский') + field('ИИН', '')) +
  section('Родители', '<tr><td>Имя:</td><td>Мария</td><td>Имя:</td><td>Иван</td></tr>') + section('Паспорт', field('Номер', '')) + '</tbody></table>';

const step = (name, result, extra) => `<div class="stepResult"><div class="stepId">1</div><div class="rowItem">${name}</div>` +
  (result ? `<div class="rowItem"><b>Результат</b>: <span>${result}</span></div><div class="rowItem"><b>Исполнитель</b>: Тестов А. А.</div>` : '') + (extra || '') + '</div>';
const statement = titled('Заявка - Справка об обучении (Маршрут: Справка об обучении)',
  `<div class="stepResult"><div class="rowItem">Дата: ${at(-3, '10:15')}</div><div class="rowItem">Статус: Завершена</div></div>` +
  step('Подача заявки', 'Отправлено', `<div class="rowItem"><b>Дата</b>: ${at(-3, '10:15')}</div>`) + step('Выдача справки', 'Выполнено') +
  '<table class="blocks"><tbody><tr><td class="blockTd1"></td><td><div class="field">Язык: Русский</div><div class="field">Файл: <a href="/ssc/FileGet/7">Справка.pdf</a></div></td></tr></tbody></table>');

// Every route: its address, its page and what the student must find on it.
const PAGES = {
  materials: ['/student/umkd/11/22/33', titled('Предмет', '<h4 data-univer-fold="files">Силлабус</h4><a data-univer-syllabus-link="own" href="/a">Силлабус</a>' +
    '<a data-univer-syllabus-link="" href="/b">Силлабус</a><a data-univer-syllabus-link="" href="/c">Силлабус</a>' +
    '<table class="univer-app-materials"><tbody><tr class="file"><td>1</td><td>Лекция</td><td>Файл</td><td>-</td></tr><tr class="file"><td>2</td><td>Лекция</td><td>Файл</td><td>Тестов А. А.</td></tr></tbody></table>'), p => {
    const more = p.q('button.univer-pg-others'), box = more.parentElement, authors = p.all('tr.file>td:nth-child(4)');
    assert.equal(more.textContent, 'Другие силлабусы · 2');
    assert.deepEqual(authors.map(c => c.classList.contains('univer-pg-source')), [true, false]);
    more.click(); assert.ok(box.classList.contains('univer-pg-all')); assert.equal(more.textContent, 'Скрыть другие силлабусы');
    more.click(); assert.ok(!box.classList.contains('univer-pg-all')); assert.equal(more.getAttribute('aria-expanded'), 'false');
  }],
  courses: ['/student/umkd/0/2025/2', '<a class="univer-app-term" href="/student/umkd/0/2025/2"><span class="univer-app-term-value"><span>2025</span></span></a>' +
    titled('УМКД', '<table class="inner univer-app-courses"><tbody><tr class="link" data-univer-course-kind="required"><td>Первая</td></tr></tbody></table>'), p => {
    assert.equal(p.q('.univer-app-term-value>span').getAttribute('data-univer-pg'), '2025–2026');
    assert.ok(p.q('table.univer-app-courses').classList.contains('univer-pg-one-kind'));
  }],
  schedule: ['/student/myschedule/', '<div class="univer-app-schedule-title"><a href="#">Расписание на осенний семестр 2026-2027 учебного года</a></div><div class="univer-app-schedule-controls"><select id="weekSelect">' +
    `<option value="1">Неделя 1. ${at(-16)} - ${at(-10)}</option><option value="2" selected>Неделя 2. ${at(-9)} - ${at(-3)}</option></select></div>`, p => {
    assert.equal(p.q('.univer-app-schedule-title>a').getAttribute('data-univer-pg'), 'Осенний семестр 2026–2027');
    assert.match(p.q('#weekSelect').options[1].getAttribute('label'), /^2 неделя · \d/);
    assert.match(p.text('.univer-pg-over .univer-pg-name'), /^Занятия закончились \d/);
    assert.equal(p.q('.univer-pg-over a').getAttribute('href'), '/student/myexam/schedule/');
    assert.equal(p.q('#weekSelect').value, '2');
  }],
  tests: ['/student/testlist/', testList(testRow('Прошедшая', 'Итоговый', at(-5, '09:00'), at(-5, '10:00'), 1) + testRow('Будущая', 'Итоговый', at(3, '09:00'), at(3, '10:30'), 2) +
    testRow('Идущая', 'Пробный', at(-1, '09:00'), at(1, '10:00'), 3)), p => {
    const cards = p.all('.univer-pg-test');
    assert.deepEqual(cards.map(c => [c.dataset.state, c.querySelector('h3').textContent, c.querySelector('.univer-pg-chip').textContent]),
      [['now', 'Идущая', 'Идёт сейчас'], ['next', 'Будущая', 'Через 3 дня']]);
    assert.ok(cards[1].querySelector('a').href.endsWith('/student/testlist/AttemptList/2'));
    // A finished test waits folded under the coming ones.
    const past = p.q('.univer-pg-fold'), head = past.querySelector('button');
    assert.equal(head.textContent, 'Завершённые1'); assert.ok(past.querySelector('ul').hidden);
    head.click(); assert.ok(!past.querySelector('ul').hidden); assert.match(past.querySelector('li').textContent, /^Прошедшая/); head.click();
  }],
  calendar: ['/student/academcalendar/', `<table class="mt"><tbody><tr class="top"><td class="ct">Академический календарь</td></tr><tr><td><a href="#sem_1">1</a>${fact('Год поступления:', '2026')}</td></tr></tbody></table>` +
    semester(1, event('Период', 18, at(-100), at(20)) + event('Теоретическое обучение', 15, at(-100), at(-5)) + event('Экзаменационная сессия', 3, at(-4), at(9)) + event('Каникулы', 2, at(10), at(20))) + semester(2, ''), p => {
    assert.equal(p.text('.univer-pg-now .univer-pg-eyebrow'), 'Сейчас');
    assert.equal(p.text('.univer-pg-now h3'), 'Экзаменационная сессия');
    assert.match(p.text('.univer-pg-now .univer-pg-when'), /ещё 9 дней$/);
    assert.match(p.text('.univer-pg-next'), /^ДальшеКаникулы.*через 10 дней$/);
    assert.deepEqual(p.all('.univer-pg-line-row').map(r => r.dataset.state), ['past', 'now', 'future']);
    assert.match(p.text('.univer-pg-note'), /^2 семестр: даты ещё не опубликованы$/);
  }],
  orders: ['/student/fail/', orders, p => {
    const rows = p.all('tr.univer-pg-order'), radios = p.all('input[type=radio]');
    assert.equal(rows.length, 2); assert.ok(rows[0].cells[8].classList.contains('univer-pg-bad')); assert.ok(!rows[1].cells[8].classList.contains('univer-pg-bad'));
    assert.equal(rows[0].cells[11].getAttribute('data-univer-pg-value'), '125\u00a0000 ₸');
    assert.equal(p.q('.univer-pg-order-cost>td').getAttribute('data-univer-pg'), 'Год обучения стоит 1\u00a0250\u00a0000 ₸');
    assert.deepEqual(p.all('.univer-pg-order-foot>td').map(c => c.getAttribute('data-univer-pg')), ['GPA 1,46', 'освоено 14 из 240 кредитов']);
    // The whole card chooses the course through the site's own radio; the form itself is not sent.
    rows[1].cells[1].click(); assert.deepEqual(radios.map(r => r.checked), [false, true]);
    assert.equal(radios[1].getAttribute('aria-label'), 'Выбрать: Вторая дисциплина'); radios[1].checked = false;
  }],
  plan: ['/student/educplan/', `<table class="mt"><tbody><tr class="top"><td class="ct">Учебный план</td></tr><tr><td>${fact('Год поступления:', String(new Date().getFullYear() - 1))}${fact('Программа:', '6B00001 Тестовая программа')}</td></tr></tbody></table>` +
    [1, 2, 3, 4].map(n => planned(n, course('Дисциплина ' + n, 5, 2, 3, 'Экзамен') + course('Итог ' + n, 3, 3, 0, 'ГЭК'))).join(''), p => {
    const heads = p.all('button.univer-pg-sem'), panels = p.all('table.univer-pg-plan');
    assert.equal(heads.length, 4); assert.equal(heads[0].textContent, '1 семестр2 дисциплины · 8 кредитов');
    assert.equal(heads.filter(h => h.getAttribute('aria-expanded') === 'true').length, 1);
    assert.equal(p.all('span[data-now]').length, 1);
    assert.deepEqual(p.all('.univer-pg-course').slice(0, 2).map(c => c.textContent), ['5 кредитов · лекции 2 · семинары 3', '3 кредита · лекции · госэкзамен']);
    assert.equal(p.q('.univer-pg-module').getAttribute('data-univer-pg'), 'Общие дисциплины');
    assert.equal(p.text('.univer-pg-lead .univer-pg-meta'), '4 семестра · 32 кредита');
    const shut = heads.findIndex(h => h.getAttribute('aria-expanded') === 'false');
    heads[shut].click(); assert.ok(!panels[shut].classList.contains('univer-pg-shut')); heads[shut].click(); assert.ok(panels[shut].classList.contains('univer-pg-shut'));
  }],
  profile: ['/student/profile/', record, p => {
    assert.equal(p.text('.univer-pg-person h3'), 'Тестова Анна');
    assert.deepEqual(p.all('.univer-pg-person-text>p').map(n => n.textContent), ['6B00001 Тестовая программа', '1 курс']);
    assert.deepEqual(p.all('.univer-pg-person dt').map(n => n.textContent), ['Логин', 'Пол']);
    assert.equal(p.text('.univer-pg-missing'), 'Не заполнено: Приказ о зачислении'); assert.equal(p.text('.univer-pg-note'), 'Без данных: Паспорт');
    // Two people side by side read as two lists.
    assert.equal(p.all('.univer-pg-fold')[1].querySelectorAll('dl').length, 2);
    assert.ok(p.q('table.mt').classList.contains('univer-pg-source'));
  }],
  mydata: ['/student/mydata/edit/', '<form id="save_frm"><table class="inner"><tbody><tr><td><ol id="list"><li>Фото 3×4</li></ol></td></tr></tbody></table><input name="phone" value="1"><input type="submit" value="Сохранить"></form>', p => {
    assert.ok(p.q('form table').classList.contains('univer-pg-rules')); assert.ok(p.q('input[type=submit]').classList.contains('univer-pg-primary'));
  }],
  password: ['/user/pass/', titled('Смена пароля', '<form id="change_pass_form"><label for="a">Новый пароль :</label><input id="a" type="password"><div><ul><li>Не короче 8 знаков</li></ul></div><input type="submit" value="Сменить"></form>'), p => {
    assert.equal(p.q('label').getAttribute('data-univer-pg'), 'Новый пароль'); assert.equal(p.q('label').textContent, 'Новый пароль :');
    assert.ok(p.q('form div').classList.contains('univer-pg-help'));
  }],
  eservices: ['/ssc/', titled('Услуги', '<div class="univer-app-credential">Логин</div>'), p => assert.equal(p.q('td.ct').getAttribute('data-univer-pg'), 'Wi-Fi и печать')],
  services: ['/ssc/UserServiceList', titled('Услуги', '<table class="inner univer-app-service-table"><tbody><tr><td>1</td><td>Справка</td><td><a class="univer-app-action-link" href="/ssc/Create/1">Подать</a></td></tr></tbody></table>'), p =>
    assert.equal(p.q('a.univer-app-action-link').getAttribute('aria-label'), 'Подать заявку: Справка')],
  requests: ['/ssc/StatementList', '<table class="mt"><tbody><tr class="top"><td class="ct">Заявки 1- 40 из 2</td></tr><tr><td><table class="inner" id="tableStatement"><tbody><tr><th>Услуга</th><th>Дата</th><th>Статус</th></tr>' +
    '<tr id="71"><td>Справка</td><td>03.02.2024 09:05</td><td>Отклонена</td></tr><tr id="72"><td>Транскрипт</td><td>05.02.2024 11:40</td><td>Завершена</td></tr></tbody></table></td></tr><tr><td><button id="openButton">Открыть</button></td></tr></tbody></table>', p => {
    assert.equal(p.q('td.ct').getAttribute('data-univer-pg'), 'Мои заявки · 2');
    assert.deepEqual(p.all('.univer-pg-row').map(r => [r.querySelector('b').textContent, r.querySelector('b+span').textContent, r.querySelector('.univer-pg-chip').dataset.tone, r.querySelector('a').getAttribute('href')]),
      [['Транскрипт', '5 февраля 2024, 11:40', 'done', '/ssc/StatementPage?statementId=72'], ['Справка', '3 февраля 2024, 09:05', 'fail', '/ssc/StatementPage?statementId=71']]);
    assert.ok(p.q('#openButton').closest('tr').classList.contains('univer-pg-source'));
  }],
  request: ['/ssc/StatementPage?statementId=72', statement, p => {
    assert.equal(p.q('td.ct').getAttribute('data-univer-pg'), 'Справка об обучении');
    assert.equal(p.text('.univer-pg-status .univer-pg-chip'), 'Завершена'); assert.equal(p.q('.univer-pg-status .univer-pg-chip').dataset.tone, 'done');
    assert.equal(p.text('.univer-pg-status a'), 'Скачать: Справка.pdf'); assert.equal(p.q('.univer-pg-status a').getAttribute('href'), 'https://univer.kaznu.kz/ssc/FileGet/7');
    assert.deepEqual(p.all('.univer-pg-line-text').map(n => n.textContent), ['Подача заявкиОтправлено · Тестов А. А.', 'Выдача справкиВыполнено · Тестов А. А.']);
    assert.deepEqual(p.all('dt').map(n => n.textContent), ['Язык']);
  }],
  practice: ['/student/practik/indexlist/', titled('Практика', '<div class="univer-app-terms"><a class="univer-app-term-prev" href="/student/practik/indexlist/2025/2">Назад</a><a class="univer-app-term-next" href="/student/practik/indexlist/2026/2">Вперёд</a></div>' + none), p => {
    assert.equal(p.text('.univer-pg-practice h3'), 'Практики в этом семестре нет'); assert.equal(p.text('.univer-pg-practice p'), 'Осенний семестр 2026–2027');
  }],
  contracts: ['/student/contract/list/', titled('Договоры', '<a id="prevSemButton">2025-2026</a><a id="nextSemButton">2027-2028</a>' + none), p => assert.match(p.text('.univer-pg-contracts h3'), /2026–2027/)],
  'advisor-files': ['/student/advfiles/', titled('Файлы', none), p => {
    assert.ok(p.text('.univer-pg-advisor-files h3')); assert.ok(p.q('table.inner').classList.contains('univer-pg-source')); assert.equal(p.q('td.ct').textContent, 'Файлы');
  }],
  surveys: ['/student/rating/', titled('Рейтинг', none), p => {
    assert.ok(p.text('.univer-pg-surveys h3')); assert.ok(p.d.documentElement.classList.contains('univer-pg-none'));
  }],
  advisor: ['/student/advicer/', '<table class="mt"><tbody><tr class="top"><td class="ct">Эдвайзер</td></tr><tr><td class="up-note">Памятка</td></tr><tr><td><div id="group_list">Группа</div></td></tr></tbody></table>', p => {
    assert.ok(p.q('table.mt').classList.contains('univer-pg-after')); assert.ok(p.q('td.up-note').parentElement.classList.contains('univer-pg-last'));
  }],
  messages: ['/my/messages/', titled('Фильтр', '<form id="frm"><select><option>Все</option></select></form>') + titled('Поиск', '<form id="mes_frm"><select id="who"><option value="-1">-</option></select></form>') +
    `<div id="inbox">${none}</div><div id="outbox">${none}</div><div id="users"><b>Нет данных</b><input type="checkbox"></div><textarea id="newMessage"></textarea>`, p => {
    assert.ok(p.text('.univer-pg-inbox h3')); assert.ok(p.text('.univer-pg-outbox h3'));
    assert.ok(p.q('#frm').closest('tr').classList.contains('univer-pg-source')); assert.equal(p.q('#newMessage').placeholder, 'Текст сообщения');
    assert.equal(p.q('#newMessage').value, '');
  }],
  appeals: ['/my/appeals/index/', titled('Обращения', `<table class="inner appeals-table">${headed('ID', 'Направление', 'Тип обращения', 'Статус', '')}` +
    `${line('1042', 'Учебный процесс', 'Предложение', 'На рассмотрении', '<a href="/my/appeals/1042">Открыть</a>')}${line('1007', 'Общежитие', 'Жалоба', 'Рассмотрено', '')}</tbody></table>`), p => {
    assert.deepEqual(listed(p), [['Учебный процесс', 'На рассмотрении/wait', '№ 1042 · Предложение'], ['Общежитие', 'Рассмотрено/done', '№ 1007 · Жалоба']]);
    assert.equal(p.q('.univer-pg-rec-act>a').getAttribute('href'), '/my/appeals/1042');
  }],
  papers: ['/my/docs/', titled('<span><a href="javascript:history.back()">Назад</a></span> / Документы', '<a href="/x.pdf">Правила</a>'), p => assert.equal(p.q('td.ct').getAttribute('data-univer-pg'), 'Документы')],
  ministry: ['/student/monrknews/', titled('Новости', '<table class="up-mon"><tbody><tr class="news"><td><span class="date">5 <b>02.2024</b></span><span>МНВО</span></td><td>Новость</td></tr></tbody></table>'), p =>
    assert.equal(p.q('tr.news>td').getAttribute('data-univer-pg'), '5 февраля 2024 · МНВО')],
  letters: ['/student/discussion/task/preview/5', titled('Переписка', '<table class="inner"><tbody><tr><th>Автор</th></tr><tr class="message"><td class="inf"><span class="capt" title="Student">Тестова А.</span><span class="date">05.02.2024 11:40</span></td><td>Ответ</td></tr></tbody></table>'), p => {
    assert.equal(p.q('tr.message').getAttribute('data-univer-pg-from'), 'student'); assert.equal(p.q('.date').getAttribute('data-univer-pg'), '5 февраля 2024, 11:40');
  }]
};

for (const [name, [path, body, check]] of Object.entries(PAGES)) {
  test(`${name}: reads as intended, a second pass changes nothing, release leaves no trace`, () => {
    const p = page(path, body);
    try {
      const site = p.html();
      p.apply();
      assert.ok(p.d.documentElement.classList.contains('univer-pg-page-' + name), 'the page has its own route');
      check(p);
      const drawn = p.html(); p.apply(); assert.equal(p.html(), drawn);
      p.release(); assert.equal(p.html(), site);
      p.apply(); check(p); p.release(); assert.equal(p.html(), site);
    } finally { p.close(); }
  });
}

test('every route has a page here', () => {
  const routes = Array.from(source.slice(source.indexOf('var ROUTES')).matchAll(/\/i, '([a-z-]+)',/g), m => m[1]);
  assert.deepEqual(routes.slice().sort(), Object.keys(PAGES).sort());
});

test('Kazakh and English pages have all their words, and a language change redraws them', () => {
  // These show only the site's own words, dates of any language or the student's data.
  const sameWords = ['password', 'papers', 'courses', 'appeals'];
  for (const [name, [path, body]] of Object.entries(PAGES)) {
    const p = page(path, body), said = lang => {
      p.apply(lang);
      return p.all('.univer-pg-view,.univer-pg-others,.univer-pg-sem,.univer-pg-how,.univer-pg-course').map(n => n.textContent)
        .concat(p.all('[data-univer-pg]').map(n => n.getAttribute('data-univer-pg') + (n.getAttribute('data-univer-pg-value') || ''))).join('|');
    };
    try {
      const ru = said('ru'), kz = said('kz'), en = said('en');
      for (const text of [ru, kz, en]) assert.doesNotMatch(text, /undefined|NaN|\[object|function/, name);
      if (ru && !sameWords.includes(name)) { assert.notEqual(kz, ru, name); assert.notEqual(en, ru, name); }
      assert.equal(said('ru'), ru, name);
    } finally { p.close(); }
  }
});

test('an unknown shape, another page and an old WebView keep the site as it is', () => {
  const same = (path, body, options) => {
    const p = page(path, body, options), site = p.d.body.innerHTML; p.apply();
    assert.equal(p.d.body.innerHTML, site, path); p.close();
  };
  for (const [path, body] of Object.values(PAGES)) same(path, body, { capable: false });
  same('/student/bachelor/', PAGES.orders[1]);
  // A test row without its times, a request without a number and a filled table are not guessed at.
  same('/student/testlist/', testList(testRow('Без даты', 'Итоговый', 'скоро', '', 1)));
  same('/ssc/StatementList', PAGES.requests[1].replace('id="71"', 'id="x71"'));
  same('/student/contract/list/', titled('Договоры', none.replace('</tbody>', '<tr><td>Договор</td></tr></tbody>')));
  same('/student/academcalendar/', semester(1, ''));
});

test('empty lists say what is missing and where to go', () => {
  const tests = page('/student/testlist/', testList('<tr class="empty"><td>Нет данных</td></tr>'));
  tests.apply(); assert.equal(tests.text('.univer-pg-empty h3'), 'Тестов в этом семестре нет'); tests.close();
  const done = page('/student/testlist/', testList(testRow('Прошедшая', 'Итоговый', at(-5, '09:00'), at(-5, '10:00'), 1)));
  done.apply(); assert.equal(done.text('.univer-pg-empty h3'), 'Предстоящих тестов нет'); assert.equal(done.all('.univer-pg-fold li').length, 1); done.close();
  const asked = page('/ssc/StatementList', '<table class="mt"><tbody><tr class="top"><td class="ct">Заявки</td></tr><tr><td><table class="inner" id="tableStatement"><tbody>' +
    '<tr><th>Услуга</th><th>Дата</th><th>Статус</th></tr><tr class="empty"><td>Нет данных</td></tr></tbody></table></td></tr></tbody></table>');
  asked.apply(); assert.equal(asked.text('.univer-pg-empty h3'), 'Заявок пока нет'); assert.equal(asked.q('.univer-pg-empty a').getAttribute('href'), '/ssc/UserServiceList'); asked.close();
});

test('a request still being filled in keeps the site form, its choices and values', () => {
  const p = page('/ssc/StatementPage?statementId=9', titled('Заявка - Справка', '<form id="form1"><div class="stepResult"><div class="stepId">1</div></div><table class="blocks"><tbody><tr><td class="blockTd1"></td>' +
    '<td><div class="field"><input type="checkbox" name="kz" checked> На казахском<br><input type="checkbox" name="ru"> На русском<br></div></td></tr></tbody></table><div id="buttons"><input type="button" class="successButton" value="Далее"></div></form>'),
    { before: '<b>Телефон:</b> 100<br>' });
  const site = p.html(); let pressed = 0; p.q('.successButton').addEventListener('click', () => pressed++);
  p.apply();
  assert.equal(p.q('.univer-pg-request'), null); assert.equal(p.text('.univer-pg-stray'), 'Телефон: 100');
  // A tap on the words is a tap on the box.
  const words = p.all('label.univer-pg-choice'); assert.equal(words.length, 2); words[1].click(); assert.ok(p.q('[name=ru]').checked); words[1].click();
  assert.ok(p.q('[name=kz]').checked); p.q('.successButton').click(); assert.equal(pressed, 1);
  p.release(); assert.equal(p.html(), site); p.close();
});

test('the tests list follows a late update and keeps an opened group open', () => {
  const p = page('/student/testlist/', testList(testRow('Прошедшая', 'Итоговый', at(-5, '09:00'), at(-5, '10:00'), 1)));
  p.apply(); p.q('.univer-pg-fold button').click();
  p.q('table.inner tbody').insertAdjacentHTML('beforeend', testRow('Новая', 'Итоговый', at(2, '09:00'), at(2, '10:00'), 2));
  p.apply();
  assert.equal(p.all('.univer-pg-tests').length, 1); assert.equal(p.text('.univer-pg-test h3'), 'Новая'); assert.ok(!p.q('.univer-pg-fold ul').hidden);
  p.close();
});

test('one other syllabus gets its button as well', () => {
  const p = page('/student/umkd/11/22/33', titled('Предмет', '<h4 data-univer-fold="files">Силлабус</h4><a data-univer-syllabus-link="own" href="/a">Силлабус</a><a data-univer-syllabus-link="" href="/b">Силлабус</a>'));
  const site = p.html(); p.apply();
  assert.equal(p.text('button.univer-pg-others'), 'Другие силлабусы · 1'); p.q('button.univer-pg-others').click();
  assert.ok(p.q('h4').parentElement.classList.contains('univer-pg-all'));
  p.release(); assert.equal(p.html(), site); p.close();
});

test('the other syllabi slide open and shut', () => {
  const p = page('/student/umkd/11/22/33', titled('Предмет', '<h4 data-univer-fold="files">Силлабус</h4><a data-univer-syllabus-link="own" href="/a">Силлабус</a><a data-univer-syllabus-link="" href="/b">Силлабус</a>'));
  p.apply(); const button = p.q('button.univer-pg-others'), moved = [];
  p.w.__univerMotionUI = { stop() {}, reveal() {}, resize: node => moved.push(node === button.parentElement) };
  for (const open of [true, false]) {
    button.dispatchEvent(new p.w.MouseEvent('click', { bubbles: true, detail: 1 })); assert.equal(button.getAttribute('aria-expanded'), String(open));
  }
  assert.deepEqual(moved, [true, true]); p.close();
});

test('a test the site calls finished is not offered as running, and its other words are shown', () => {
  const p = page('/student/testlist/', testList(testRow('Сданный', 'Итоговый', at(-1, '09:00'), at(1, '10:30'), 1, 'Завершен') +
    testRow('Идущий', 'Итоговый', at(-1, '09:00'), at(1, '10:30'), 2, 'Активный') + testRow('Особый', 'Итоговый', at(2, '09:00'), at(2, '10:30'), 3, 'Аннулирован')));
  p.apply();
  assert.deepEqual(p.all('.univer-pg-test').map(n => [n.querySelector('h3').textContent, n.dataset.state]), [['Идущий', 'now'], ['Особый', 'next']]);
  assert.deepEqual(p.all('.univer-pg-fold li b').map(n => n.textContent), ['Сданный']);
  assert.deepEqual(p.all('.univer-pg-test').map(n => /Активный|Аннулирован/.exec(n.textContent)?.[0]), [undefined, 'Аннулирован']);
  p.close();
  // A row that is neither a test nor the empty line is not dropped.
  const odd = page('/student/testlist/', testList(testRow('Идущий', 'Итоговый', at(-1, '09:00'), at(1, '10:30'), 2) + '<tr><td>Пересдача назначена</td></tr>')), site = odd.html();
  odd.apply(); assert.equal(odd.q('.univer-pg-tests'), null); assert.ok(!odd.q('table.inner').classList.contains('univer-pg-source')); odd.release(); assert.equal(odd.html(), site); odd.close();
});

const settled = (blocks, steps = '') => titled('Заявка - Справка', `<div class="stepResult"><div class="rowItem">Дата: ${at(-3, '10:15')}</div><div class="rowItem">Статус: Отклонена</div>` +
  `<div class="rowItem">Номер: 15</div></div>${steps}<table class="blocks"><tbody>${blocks}</tbody></table>`);

test('nothing a request says is lost: other words keep the block, captions name bare values, comments stay with their steps', () => {
  const kept = page('/ssc/StatementPage?statementId=3', settled('<tr><td class="blockTd1"><b>Решение</b></td><td><div class="field">Нужно новое фото</div><p>Придите в каб. 5</p></td></tr>'));
  kept.apply(); assert.ok(!kept.q('table.blocks').classList.contains('univer-pg-source')); assert.doesNotMatch(kept.text('.univer-pg-request'), /Нужно новое фото/); kept.close();
  const link = page('/ssc/StatementPage?statementId=4', settled('<tr><td class="blockTd1"></td><td><div class="field">Язык: Русский</div><div class="field"><a href="/files/result.pdf">Готовый файл</a></div></td></tr>'));
  link.apply(); assert.ok(!link.q('table.blocks').classList.contains('univer-pg-source')); link.close();
  const p = page('/ssc/StatementPage?statementId=5', settled('<tr><td class="blockTd1"><b>Причина отказа</b></td><td><div class="field">Нужно новое фото</div></td></tr>',
    step('Подача заявки', 'Отправлено', '<div class="rowItem">Комментарий: принято</div>') + step('Проверка', 'Отклонено', '<div class="rowItem">Фото нечёткое</div>')), { before: '<b>Телефон:</b> 100<br>' });
  const site = p.html(); p.apply();
  assert.ok(p.q('table.blocks').classList.contains('univer-pg-source'));
  assert.deepEqual(p.all('.univer-pg-facts>div').map(n => [n.querySelector('dt').textContent, n.querySelector('dd').textContent]), [['Номер', '15'], ['Телефон', '100'], ['Причина отказа', 'Нужно новое фото']]);
  assert.equal(p.text('.univer-pg-status .univer-pg-when'), 'Фото нечёткое'); assert.match(p.text('.univer-pg-line-text'), /принято$/);
  p.release(); assert.equal(p.html(), site); p.close();
});

test('a comment of a request keeps every word of it: a time, a line without a caption, words beside the file', () => {
  const field = caption => `<tr><td class="blockTd1">${caption}</td><td><div class="field">Подписано деканом <a href="/ssc/FileGet/7">Справка.pdf</a></div></td></tr>`;
  const html = blocks => settled(blocks, step('Проверка', 'Отклонено', '<div class="rowItem">Заберите в каб. 5 до 18:00</div><div class="rowItem">Причина: -</div>') + step('Выдача', 'Отклонено', '<div class="rowItem">Уведомление: Ждём вас</div>'))
    .replace('<div class="rowItem">Номер: 15</div>', '<div class="rowItem">Нужен оригинал</div>').replace('<div class="rowItem">Дата', '<div class="rowItem">Информация по заявке</div><div class="rowItem">Дата');
  const p = page('/ssc/StatementPage?statementId=7', html(field('<b>Ответ</b>')));
  const site = p.html(); p.apply();
  assert.deepEqual(p.all('.univer-pg-status .univer-pg-when').map(n => n.textContent), ['Нужен оригинал', 'Ждём вас']);
  assert.match(p.text('.univer-pg-line'), /Заберите в каб\. 5 до 18:00/);
  assert.deepEqual(p.all('.univer-pg-facts>div').map(n => [n.querySelector('dt').textContent, n.querySelector('dd').textContent]), [['Ответ', 'Подписано деканом']]);
  p.release(); assert.equal(p.html(), site); p.close();
  const bare = page('/ssc/StatementPage?statementId=8', html(field(''))); bare.apply();
  assert.ok(!bare.q('table.blocks').classList.contains('univer-pg-source')); bare.close();
});

test('a returned request shows what was written in its step above the form', () => {
  const p = page('/ssc/StatementPage?statementId=6', titled('Заявка - Справка', '<form id="form1"><div class="stepResult"><div class="stepId">1</div><div class="rowItem">Проверка</div>' +
    '<div class="rowItem">Комментарий: переделайте фото</div></div><div class="stepResult"><div class="stepId">2</div><div class="rowItem">Подача</div></div><input type="submit"></form>'), { before: '<b>Телефон:</b> 100<br>' });
  const site = p.html(); p.apply(); p.apply();
  assert.deepEqual(p.all('.stepResult').map(n => n.classList.contains('univer-pg-source')), [false, true]);
  assert.equal(p.all('.univer-pg-request-above').length, 1); assert.equal(p.text('.univer-pg-request-above dd'), '100');
  p.release(); assert.equal(p.html(), site); p.close();
});

test('a row of the letters that holds a reply field stays', () => {
  const p = page('/student/discussion/task/preview/5', titled('Письма', '<table><tbody><tr class="message"><td class="inf">Письмо</td><td>Текст</td></tr><tr><td colspan="2"><textarea></textarea><input type="submit"></td></tr><tr><td colspan="2"></td></tr></tbody></table>'));
  p.apply(); assert.deepEqual(p.all('table table table tr').map(r => r.classList.contains('univer-pg-source')), [false, false, true]); p.close();
});

test('the calendar keeps an event with one date and names only the semesters without dates', () => {
  const p = page('/student/academcalendar/', titled('Календарь', '<a href="#sem_1">1</a>') + semester(1, event('Обучение', 15, at(-10), at(10)) + event('Начало практики', 0, at(20), '')) + semester(2, '') + semester(3, event('Обучение', 15, at(200), at(300))) + semester(4, '') + semester(5, ''));
  p.apply();
  assert.ok(p.all('.univer-pg-line-row b').some(n => n.textContent === 'Начало практики'));
  assert.deepEqual(p.all('.univer-pg-note').map(n => n.textContent), ['2 семестр: даты ещё не опубликованы', '4–5 семестры: даты ещё не опубликованы']); p.close();
});

test('filled lists: the name first, its state beside it, dates in words, blanks left out; the site keeps its cells', () => {
  const year = new Date().getFullYear(), filled = (path, title, table) => { const p = page(path, titled(title, table)), site = p.html(); p.apply(); return [p, site]; };
  const over = ([p, site]) => { const drawn = p.html(); p.apply(); assert.equal(p.html(), drawn); p.release(); assert.equal(p.html(), site); p.close(); };
  let shown = filled('/student/rating/', 'Опросы', `<table class="inner">${headed('Название', 'Тип', 'Дата начала (дд/мм/гггг)', 'Дата окончания (дд/мм/гггг)')}${line('<a href="/student/rating/7">Условия обучения</a>', 'Анкета', `14/12/${year}`, `30/12/${year}`)}</tbody></table>`);
  assert.deepEqual(listed(shown[0]), [['Условия обучения', 'до 30 декабря/wait', 'Анкета · с 14 декабря']]); assert.ok(!shown[0].q('.univer-pg-empty')); over(shown);

  shown = filled('/student/practik/indexlist/', 'Практика', `<table class="inner">${headed('Номер группы', 'Тип практики', 'Период прохождения практики', 'Руководитель практики', 'Организация/Тип организации/Руководитель', 'Статус')}` +
    `${line('3', 'Учебная практика', `24.05.${year + 1} - 12.06.${year + 1}`, 'Тестов А. С.', 'ТОО Пример', 'Не утверждена')}</tbody></table>`);
  assert.deepEqual(listed(shown[0]), [['Учебная практика', 'Не утверждена/wait', 'Группа: 3', `Период: 24 мая ${year + 1} – 12 июня ${year + 1}`, 'Руководитель: Тестов А. С.', 'Организация: ТОО Пример']]); over(shown);

  shown = filled('/student/advfiles/', 'Файлы', `<table class="inner">${headed('', 'Название файла', 'Описание', 'Тип', 'Язык. гр.', 'Размер', 'Дата загрузки', 'Скачали')}` +
    `${line('1', '<a href="/student/advfiles/get/5">График.docx</a>', '', 'DOCX', 'рус', '48 Кб', `10.09.${year}`, '97')}</tbody></table>`);
  assert.deepEqual(listed(shown[0]), [['График.docx', 'DOCX · рус · 48 Кб · 10 сентября · Скачали 97']]); assert.equal(shown[0].q('.univer-pg-rec-title>a').getAttribute('href'), '/student/advfiles/get/5'); over(shown);

  const deal = (...cells) => `<tr><td><div class="full-width">${cells.map(c => `<div>${c}</div>`).join('')}</div></td></tr>`;
  shown = filled('/student/contract/list/', 'Договоры', '<table class="inner"><thead>' + deal('Название', 'Договор', 'Обязательно', 'Дата создания', 'Договор подписан', '').replace(/td>/g, 'th>') + '</thead><tbody>' +
    deal('Обучение', '<a href="/c/1">Скачать</a>', 'Да', `01.09.${year}`, 'Да', '') + deal('Общежитие', '<a href="/c/2">Скачать</a>', 'Нет', `14.09.${year}`, 'Нет', '<input type="button" value="Подписать">') + '</tbody></table>');
  assert.deepEqual(listed(shown[0]), [['Обучение', 'Подписан/done', 'Обязательный · 1 сентября'], ['Общежитие', 'Не подписан/wait', 'Необязательный · 14 сентября']]);
  // The site's own signing button stays in reach.
  assert.ok(shown[0].q('input[type=button]').parentElement.classList.contains('univer-pg-rec-act') && !shown[0].q('input[type=button]').closest('.univer-pg-source')); over(shown);

  const p = page('/student/fail/', orders + `<table class="inner univer-app-cards"><tbody><tr class="univer-app-card-section"><th colspan="8">Мои заявки</th></tr>${headed('№ заявки', 'Дисциплина', 'Стоимость', 'Дата подачи заявки', 'Статус', 'Заявление', 'Сумма', '').replace('<tbody>', '')}` +
    `${line('5012', 'Вторая дисциплина', '150000 тг.', `15.12.${year}`, 'оформлен договор', '<a href="/s/5012">Скачать</a>', '', '')}</tbody></table>`), site = p.html();
  p.apply(); assert.deepEqual(listed(p), [['Вторая дисциплина', 'оформлен договор/wait', 'Заявка № 5012 · 150\u00a0000 ₸ · подана 15 декабря', 'Заявление: Скачать']]); over([p, site]);
});

const surveys = rows => titled('Опросы', `<table class="inner">${headed('Название', 'Тип', 'Дата начала (дд/мм/гггг)', 'Дата окончания (дд/мм/гггг)')}${rows}</tbody></table>`);
test('a survey keeps one Open button under its card, whichever cell holds it, and its dates are still read', () => {
  const year = new Date().getFullYear(), rt = '<a class="rt" href="/student/rating/7" style="float:right">Открыть </a>', button = '<button class="up-open-row" type="button">Открыть</button>';
  const row = (a, b) => `<tr class="link" id="7"><td>Условия обучения${a}</td><td>Анкетирование <p style="color:red;">Обязательная</p></td><td>14.12.${year}</td><td>30.12.${year}${b}</td></tr>`;
  for (const [first, last] of [[rt, button], ['', rt], ['', button], [rt, '']]) {
    const p = page('/student/rating/', surveys(row(first, last))), site = p.html(); p.apply();
    const card = p.q('.univer-pg-rec'); assert.ok(card.classList.contains('univer-pg-rec-opens') && !card.classList.contains('univer-pg-rec-whole'));
    assert.equal(p.q('.univer-pg-rec-state').getAttribute('data-univer-pg-value'), 'до 30 декабря'); assert.ok(!p.q('a.rt,.up-open-row').closest('.univer-pg-source'));
    p.release(); assert.equal(p.html(), site); p.close();
  }
  const css = page('/student/rating/', surveys(row(rt, button))); css.apply(); const sheet = css.q('#univer-pages-style').textContent; css.close();
  assert.match(sheet, /\.univer-pg-rec-opens:has\(a\.rt\) \.up-open-row \{ display:none!important/); assert.match(sheet, /\.univer-pg-rec-title>a:not\(\.rt\)/);
  // No end date yet: the button stays, without an empty state behind it.
  const bare = page('/student/rating/', surveys(`<tr class="link" id="8"><td>Опрос</td><td></td><td></td><td>${button}</td></tr>`)); bare.apply();
  assert.ok(bare.q('.up-open-row').parentElement.classList.contains('univer-pg-rec-bare') && !bare.q('.up-open-row').closest('.univer-pg-source')); bare.close();
});

test('dates of a list: the American form of the English pages, times, periods, and a text that says more stays', () => {
  const year = new Date().getFullYear(), until = (text, lang) => { const p = page('/student/rating/', surveys(line('Survey', 'Form', '', text))); p.apply(lang); const v = p.q('.univer-pg-rec-state').getAttribute('data-univer-pg-value'); p.close(); return v; };
  assert.equal(until(`12/14/${year} 1:30:00 PM`, 'en'), 'until December 14, 13:30'); assert.equal(until(`12/10/${year} 12:00:00 AM`, 'en'), 'until December 10');
  assert.equal(until(`30/12/${year}`, 'en'), 'until December 30'); assert.equal(until(`30/12/${year} 18:00`, 'ru'), 'до 30 декабря, 18:00');
  for (const text of [`30/12/${year} (продлено)`, `31/02/${year}`, 'позже']) assert.equal(until(text, 'ru'), null);
  const period = text => { const p = page('/student/practik/indexlist/', titled('Практика', `<table class="inner">${headed('Группа', 'Тип', 'Период', 'Руководитель', 'Организация', 'Статус')}${line('3', 'Учебная', text, '', '', 'Утверждена')}</tbody></table>`)); p.apply(); const v = p.all('.univer-pg-rec-fact')[1].getAttribute('data-univer-pg-value'); p.close(); return v; };
  const next = `24 мая ${year + 1} – 12 июня ${year + 1}`;
  for (const text of [`24.05.${year + 1} - 12.06.${year + 1}`, `24.05.${year + 1} 0:00:00 - 12.06.${year + 1} 0:00:00`, `с 24.05.${year + 1} по 12.06.${year + 1}`, `5/24/${year + 1} - 6/12/${year + 1}`]) assert.equal(period(text), next, text);
  assert.equal(period(`с 24.05.${year + 1}, 4 недели`), null);
});

test('the English pages with slashes in their dates read like the ones with dots', () => {
  const american = html => html.replace(/(\d{2})\.(\d{2})\.(\d{4})(?: (\d{2}):(\d{2}))?/g, (_, d, m, y, h, i) => `${+m}/${+d}/${y} ${h ? `${h % 12 || 12}:${i}:00 ${h < 12 ? 'AM' : 'PM'}` : '12:00:00 AM'}`);
  const british = html => html.replace(/(\d{2})\.(\d{2})\.(\d{4})/g, '$1/$2/$3');
  const calendar = titled('Calendar', '<a href="#sem_1">1</a>') + semester(1, event('Classes', 15, at(-10), at(10)) + event('Midterm', 1, at(12), at(18)));
  const tests = testList(testRow('Algebra', 'Test', at(-1, '09:00'), at(1, '18:00'), 1) + testRow('Physics', 'Test', at(3, '13:30'), at(4, '18:00'), 2));
  for (const [path, body, view] of [['/student/academcalendar/', calendar, '.univer-pg-view'], ['/student/testlist/', tests, '.univer-pg-view']]) {
    const read = form => { const p = page(path, form(body)); p.apply('en'); const v = p.all(view).map(n => n.textContent); p.close(); return v; };
    const dots = read(html => html); assert.ok(dots.length && dots.join('').length > 40, path); assert.deepEqual(read(american), dots); assert.deepEqual(read(british), dots);
  }
});

test('a state is green only when the thing is done, in three languages', () => {
  const tone = text => { const p = page('/my/appeals/index/', titled('Обращения', `<table class="inner appeals-table">${headed('ID', 'Направление', 'Тип', 'Статус', '')}${line('1', 'Учёба', 'Жалоба', text, '')}</tbody></table>`)); p.apply(); const v = p.q('.univer-pg-rec-state').dataset.univerPgTone; p.close(); return v; };
  for (const text of ['Рассмотрено', 'Утверждена', 'Бекітілген', 'Қабылданды', 'Аяқталды', 'Completed', 'Approved']) assert.equal(tone(text), 'done', text);
  for (const text of ['Не утверждена', 'Будет рассмотрено', 'На рассмотрении', 'Бекітілмеген', 'Қабылданбады', 'Аяқталмаған', 'Incomplete', 'Not approved']) assert.equal(tone(text), 'wait', text);
  for (const text of ['Отклонено', 'Аннулирована, не оплачена', 'Rejected']) assert.equal(tone(text), 'fail', text);
});

test('a list that changes shape after an update goes back to the site\'s table whole; its links stay in reach', () => {
  const p = page('/student/rating/', surveys(line('Опрос', 'Анкета', '', '-'))), table = p.q('table.inner'), site = table.outerHTML; p.apply();
  assert.ok(p.q('.univer-pg-rec') && table.querySelector('tr').classList.contains('univer-pg-source'));
  const extra = table.ownerDocument.createElement('tr'); extra.innerHTML = '<td colspan="4">Страница 1</td>'; table.tBodies[0].appendChild(extra); p.apply();
  extra.remove(); assert.equal(table.outerHTML, site); p.close();
  const total = page('/student/rating/', titled('Опросы', `<table class="inner">${headed('Название', 'Тип', 'Начало', 'Конец')}${line('Опрос', 'Анкета', '', '')}</tbody><tfoot>${line('Итого', '1', '', '')}</tfoot></table>`)); total.apply(); assert.ok(!total.q('.univer-pg-rec')); total.close();
  const sorted = page('/student/rating/', titled('Опросы', `<table class="inner">${headed('<a href="?sort=1">Название</a>', 'Тип', 'Начало', 'Конец')}${line('Опрос', 'Анкета', '', '')}</tbody></table>`)); sorted.apply(); assert.ok(!sorted.q('.univer-pg-rec')); sorted.close();
  // The name's link covers the card only when it is the one thing to press.
  const file = (note, whole) => { const f = page('/student/advfiles/', titled('Файлы', `<table class="inner">${headed('', 'Файл', 'Описание', 'Тип', 'Язык', 'Размер', 'Дата', 'Скачали')}${line('1', '<a href="/f/5">График</a>', note, 'DOCX', '–', '—', '', '')}</tbody></table>`)); f.apply();
    assert.equal(f.q('.univer-pg-rec').classList.contains('univer-pg-rec-whole'), whole); assert.deepEqual(listed(f), [['График', 'DOCX']]); f.close(); };
  file('О сессии', true); file('Подробнее <a href="/about">здесь</a>', false);
});

test('a list with a field to fill in, a nameless row or another width stays as it was', () => {
  const heads = ['Название', 'Тип', 'Дата начала', 'Дата окончания'];
  for (const row of [line('<input type="text">Опрос', 'Анкета', '', ''), line('', 'Анкета', '', ''), line('Опрос', 'Анкета')]) {
    const p = page('/student/rating/', titled('Опросы', `<table class="inner">${headed(...heads)}${line('Опрос', 'Анкета', '', '')}${row}</tbody></table>`)); p.apply();
    assert.ok(!p.q('.univer-pg-recs,.univer-pg-rec')); p.close();
  }
});

test('letters of the inbox are cards, and the sender chosen by the site still hides the others', () => {
  const mail = (who, hidden) => `<tr class="message ${who}"${hidden ? ' style="display: none;"' : ''}><td><div class="inf"><span class="date">21.12.2020 9:05:10</span></div></td><td>Текст ${who}</td></tr>`;
  const p = page('/my/messages/index/', titled('Сообщения', `<div id="inbox"><table class="inner"><tbody>${mail(1)}${mail(2, true)}</tbody></table></div>`)), site = p.html(); p.apply();
  assert.ok(p.q('#inbox table').classList.contains('univer-pg-letters')); assert.equal(p.q('.date').getAttribute('data-univer-pg'), '21 декабря 2020, 09:05'); assert.ok(!p.q('.univer-pg-inbox'));
  assert.match(p.q('#univer-pages-style').textContent, /tr\.message:is\(\[style\*="display: none"\],\[style\*="display:none"\]\) \{ ?display:none!important/);
  p.release(); assert.equal(p.html(), site); p.close();
});

test('the message field shows its caption: the site leaves a line break in it, typed text is never touched', () => {
  const p = page('/my/messages/index/', '<table class="mt"><tbody><tr><td><textarea id="newMessage">\n      </textarea></td></tr></tbody></table>'), area = p.q('#newMessage'), blank = area.value;
  assert.ok(blank); p.apply(); assert.equal(area.value, ''); assert.equal(area.placeholder, 'Текст сообщения');
  area.value = '  '; p.apply(); assert.equal(area.value, '  ');
  area.value = ''; p.release(); assert.equal(area.value, blank); p.apply(); area.value = 'Здравствуйте'; p.apply(); p.release(); assert.equal(area.value, 'Здравствуйте'); p.close();
});

test('a new request opens on its form: the step without a word of its own goes, bold choices answer a tap on their words', () => {
  const step = extra => `<div class="stepResult"><div class="stepId">1</div><div class="rowItem"><b>Инициализация</b></div><div class="rowItem">Пользователь: <b>Синтетический С. (Студент)</b></div><div class="rowItem">Дата: <b>Невыполненный шаг</b></div>${extra}</div>`;
  const form = '<form id="form1"><table class="blocks"><tbody><tr><td class="blockTd1"><b>Данные</b></td><td><div class="field"><b>Вид</b><br><input type="radio" name="k" value="1"> <b>С выездом</b><br><input type="radio" name="k" value="2"> <b>Без выезда</b><br></div></td></tr></tbody></table></form>';
  const p = page('/ssc/StatementPage?serviceId=20', titled('Заявка - Мобильность', step('') + form)), site = p.html(); p.apply(); p.apply();
  assert.ok(p.q('.stepResult').classList.contains('univer-pg-source'));
  const words = p.all('label.univer-pg-choice'); assert.deepEqual(words.map(w => w.textContent.trim()), ['С выездом', 'Без выезда']); assert.equal(p.q('.field>b').textContent, 'Вид');
  words[1].click(); assert.ok(p.q('[value="2"]').checked); p.q('[value="2"]').checked = false;
  p.release(); assert.equal(p.html(), site); p.close();
  for (const note of ['<div class="rowItem">Комментарий: <b>переделайте фото</b></div>', '<div class="rowItem">Приложите оригинал</div>', '<div class="rowItem">Кабинет: <b>5</b></div>']) {
    const back = page('/ssc/StatementPage?statementId=6', titled('Заявка - Мобильность', step(note) + form)); back.apply();
    assert.ok(!back.q('.stepResult').classList.contains('univer-pg-source'), note); back.close();
  }
});
