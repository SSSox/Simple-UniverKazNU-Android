const {test} = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const {JSDOM} = require('jsdom');

const read = name => fs.readFileSync('app/src/main/assets/' + name, 'utf8');
// Monday 9:00-10:00 and Friday 9:00-10:00; the rest of the week is free.
const row = (time, cells) => '<tr><td>' + time + '</td>' + cells.map(c => '<td>' + c + '</td>').join('') + '</tr>';
const SCHEDULE = '<html><body><select id="weekSelect"></select><table class="schedule"><tr><th></th><th>Пн</th><th>Вт</th><th>Ср</th><th>Чт</th><th>Пт</th><th>Сб</th></tr>' +
    row('09:00 - 10:00', ['<p>Политология</p>', '', '', '', '<p>Культурология</p>', '']) + '</table></body></html>';

// A schedule page on a chosen day (2026-11-09 is a Monday) and a minute of that day.
async function bachelor(day, hour, language = 'ru', schedule = SCHEDULE, lessonCards = false, pages = {}) {
  const dom = new JSDOM('<body><div id="l4"><table class="mt"></table></div></body>', {url: 'https://univer.kaznu.kz/student/bachelor/', runScripts: 'outside-only', pretendToBeVisual: true});
  const w = dom.window, RealDate = w.Date;
  w.Date = class extends RealDate { constructor(...args) { super(...(args.length ? args : [2026, 10, day, hour, 30])); } };
  w.TextDecoder = TextDecoder;
  w.fetch = async url => ({status: 200, url: 'https://univer.kaznu.kz' + url, text: async () => (pages[url] || (/myschedule/.test(url) ? schedule : '<html><body></body></html>'))});
  w.eval(read('univer-dom.js')); if (lessonCards) w.eval(read('univer-lesson.js')); w.eval(read('univer-overview.js')); if (Object.keys(pages).length) w.eval(read('univer-screens.js'));
  w.__univerOverviewV1.apply(language);
  const body = () => w.document.querySelector('.univer-app-overview-today .univer-app-overview-body');
  for (let i = 0; i < 200 && !body().querySelector('.univer-app-overview-caption'); i++) await new Promise(resolve => setTimeout(resolve, 5));
  return {w, body, close: () => { w.__univerOverviewV1.release(); w.close(); }};
}
const lines = b => Array.from(b.querySelectorAll('p')).map(p => p.textContent);

test('after the last class of the day the panel says so with the date, then names the next classes', async () => {
  const p = await bachelor(9, 18);
  try {
    assert.deepEqual(lines(p.body()), ['Сегодня, понедельник, 9 ноября', 'Сегодняшние пары закончились', 'Ближайшие пары · Пятница, 13 ноября']);
    assert.equal(p.body().querySelectorAll('.univer-app-overview-lesson').length, 1);
    // Today sits apart in its own plate; the next day's heading and classes are outside it.
    const past = p.body().querySelector('.univer-app-overview-past');
    assert.deepEqual(Array.from(past.children, n => n.textContent), ['Сегодня, понедельник, 9 ноября', 'Сегодняшние пары закончились']);
    assert.equal(past.contains(p.body().querySelector('.univer-app-overview-next-day')), false);
    assert.equal(past.contains(p.body().querySelector('.univer-app-overview-lesson')), false);
  } finally { p.close(); }
});

test('the date is written in the chosen language', async () => {
  for (const [language, caption] of [['kz', 'Бүгін, дүйсенбі, 9 қараша'], ['en', 'Today, Monday, 9 November']]) {
    const p = await bachelor(9, 8, language);
    try { assert.equal(lines(p.body())[0], caption); } finally { p.close(); }
  }
});

test('a day without classes says there are none, with the date', async () => {
  const p = await bachelor(10, 12);
  try {
    assert.equal(lines(p.body())[0], 'Сегодня, вторник, 10 ноября');
    assert.equal(lines(p.body())[1], 'Сегодня пар нет');
  } finally { p.close(); }
});

test('while a class is still ahead the panel shows today with its date and no finished line', async () => {
  const p = await bachelor(9, 8);
  try {
    assert.deepEqual(lines(p.body()), ['Сегодня, понедельник, 9 ноября']);
    assert.equal(p.body().querySelector('.univer-app-overview-past'), null);
    assert.equal(p.body().querySelectorAll('.univer-app-overview-lesson').length, 1);
  } finally { p.close(); }
});

const upnext = b => { const n = b.querySelector('.univer-app-overview-upnext'); return n ? [n.dataset.state, n.querySelector('b').textContent, n.querySelector('span').textContent] : null; };

// The line above the list is the one place that counts down: the class's row is highlighted, never a second plaque.
const counted = b => Array.from(b.querySelectorAll('.univer-app-overview-lessons *')).filter(n => /через|ещё/.test(n.textContent) && !n.children.length).map(n => n.textContent);

test('before the first class one line says when it starts and its row does not repeat it', async () => {
  const p = await bachelor(9, 8);
  try {
    assert.deepEqual(upnext(p.body()), ['next', 'Следующая пара через 30 мин', 'Политология · 09:00–10:00']);
    assert.equal(p.body().querySelectorAll('.univer-app-overview-state').length, 0);
    assert.deepEqual(counted(p.body()), []);
    assert.ok(p.body().querySelector('.univer-app-overview-lesson.univer-app-overview-next'));
  } finally { p.close(); }
});

test('during a class one line says how long is left and that it is the last one, and the row stays highlighted', async () => {
  const p = await bachelor(9, 9);
  try {
    assert.deepEqual(upnext(p.body()), ['now', 'Идёт пара · ещё 30 мин', 'Это последняя пара сегодня']);
    assert.equal(p.body().querySelectorAll('.univer-app-overview-state').length, 0);
    assert.deepEqual(counted(p.body()), []);
    assert.ok(p.body().querySelector('.univer-app-overview-lesson.univer-app-overview-now'));
  } finally { p.close(); }
});

test('after the day is over the card counts down to the next classes on their day', async () => {
  const p = await bachelor(9, 18);
  try {
    assert.deepEqual(upnext(p.body()), ['next', 'Следующая пара через 3 д 14 ч', 'Культурология · 09:00–10:00']);
  } finally { p.close(); }
});

test('a class already over today is greyed as a whole card, the one ahead is not', async () => {
  const two = SCHEDULE.replace('</table>', row('11:00 - 12:00', ['<p>Философия</p>', '', '', '', '', '']) + '</table>');
  const p = await bachelor(9, 10, 'ru', two, true);
  try {
    const cards = Array.from(p.body().querySelectorAll('.univer-app-overview-lesson .univer-app-lesson'));
    assert.equal(cards.length, 2);
    assert.deepEqual(cards.map(c => c.classList.contains('univer-app-lesson-done')), [true, false]);
    assert.equal(p.body().querySelector('.univer-app-overview-past'), null);
  } finally { p.close(); }
});

/* Once the last week is over the site opens the first one again, so its classes are not today's. 22 December is Tuesday
   (November 52nd for the fixture's clock). */
const DECEMBER = day => 30 + day;
const week = (from, to, chosen) => `<option value="/student/myschedule/2026/1/${from}/${to}"${chosen ? ' selected' : ''}>${from} - ${to}</option>`;
const OVER = SCHEDULE.replace('<select id="weekSelect"></select>', '<select id="weekSelect">' + week('31.08.2026', '06.09.2026', true) + week('07.12.2026', '13.12.2026') + '</select>')
  .replace('<td></td><td></td><td></td><td><p>Культурология</p></td>', '<td><p>Философия</p></td><td></td><td></td><td><p>Культурология</p></td>');
const slot = (id, name, kind, place) => `<tr><th colspan="7">${id}</th></tr><tr class="link" id="${id}:00"><td>${name}</td><td>Тестов А. А.</td><td>${kind}</td><td>${place}</td><td>лек</td><td></td><td></td></tr>`;
const EXAMS = rows => '<html><body><div id="l4"><table class="mt"><tr><td><table class="inner"><tr><th>Дисциплина</th><th>Преподаватель</th><th>Тип</th><th>Аудитория</th><th>Группа</th><th>Ссылки</th><th></th></tr></table>' +
  `<table class="inner" id="scheduleList">${rows}</table></td></tr></table></div></body></html>`;
async function session(rows, language, options = {}) {
  const p = await bachelor(DECEMBER(22), options.hour || 12, language, OVER, false, {'/student/myexam/schedule/': EXAMS(rows)});
  for (let i = 0; i < 20; i++) await new Promise(resolve => setImmediate(resolve));
  const head = p.w.document.querySelector('.univer-app-overview-today .univer-app-overview-head');
  return Object.assign(p, {title: () => head.querySelector('h2').textContent, link: () => head.querySelector('a').getAttribute('href')});
}
const AHEAD = slot('21.12.2026 10:00', 'Прошедшая', 'Экзамен', '') + slot('23.12.2026 09:00', 'История', 'Консультация', 'Корп: ФИТ | Ауд.: 309') + slot('24.12.2026 10:00', 'История', 'Экзамен', 'Корп: ФИТ | Ауд.: 309');

test('after the last week the panel shows the exams ahead, not the classes of the week the site opens', async () => {
  for (const [language, over, title, next, kinds] of [
    ['ru', 'Занятия закончились', 'Сессия', 'Ближайший экзамен через 1 д 21 ч', ['Консультация', 'Экзамен']],
    ['kz', 'Сабақтар аяқталды', 'Сессия', 'Жақын емтихан 1 күн 21 сағ кейін', ['Кеңес', 'Емтихан']],
    ['en', 'Classes are over', 'Exam session', 'Next exam in 1 d 21 h', ['Consultation', 'Exam']]]) {
    const p = await session(AHEAD, language);
    try {
      assert.equal(lines(p.body())[1], over);
      assert.equal(p.title(), title); assert.equal(p.link(), '/student/myexam/schedule/');
      assert.equal(p.body().querySelector('.univer-app-overview-upnext>b').textContent, next);
      const rows = Array.from(p.body().querySelectorAll('.univer-app-overview-exam'));
      assert.deepEqual(rows.map(li => li.querySelector('.univer-app-overview-lesson-main>span').textContent), kinds.map(kind => kind + ' · ФИТ · 309'));
      assert.ok(!/Политология|Философия|Прошедшая/.test(p.body().textContent));
    } finally { p.close(); }
  }
});

test('with no exam ahead the panel says there are no classes until the next semester', async () => {
  const p = await session('');
  try {
    assert.equal(lines(p.body())[1], 'Пар нет до следующего семестра');
    assert.equal(p.title(), 'Расписание'); assert.equal(p.link(), '/student/myschedule/');
    assert.equal(p.body().querySelectorAll('li').length, 0);
  } finally { p.close(); }
});

test('an exam under way stays for three hours after its start', async () => {
  const p = await session(slot('22.12.2026 11:00', 'История', 'Экзамен', ''), 'ru');
  try {
    assert.equal(p.body().querySelector('.univer-app-overview-upnext').dataset.state, 'now');
    assert.equal(p.body().querySelector('.univer-app-overview-upnext>b').textContent, 'Идёт экзамен');
  } finally { p.close(); }
  const later = await session(slot('22.12.2026 09:00', 'История', 'Экзамен', ''), 'ru', {hour: 13});
  try { assert.equal(lines(later.body())[1], 'Пар нет до следующего семестра'); } finally { later.close(); }
});
