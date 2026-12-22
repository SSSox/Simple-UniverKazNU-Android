const {test} = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const {JSDOM} = require('jsdom');

const read = name => fs.readFileSync('app/src/main/assets/' + name, 'utf8');
const panel = (title, body) => '<table class="mt"><tr><td class="lt"></td><td class="ct">' + title + '</td><td class="rt"></td></tr>' +
  '<tr><td class="lt"></td><td class="' + body[0] + '">' + body[1] + '</td><td class="rt"></td></tr></table>';
const pair = (label, value) => '<td><li>' + label + '</li></td><td>' + value + '</td>';
// Бакалавр as the site builds it (synthetic student): the GPA line, the bulletin, the personal panel with the name in
// bold beside the photo, and «Обучение» with its label/value cells, two pairs to a row.
const PERSONAL = '<img src="/p.png"><b>Синтетический Иван Иванович</b><br><ul><li><a href="/doc">Руководство</a></li></ul>';
const STUDY = '<div class="inner"><table class="inner"><tr>' + pair('Форма обучения:', 'Очная') + pair('Уровень обучения:', 'Бакалавриат') + '</tr>' +
  '<tr>' + pair('Факультет:', 'Синтетический факультет') + pair('Специальность:', '6B00000 - Синтетическая программа') + '</tr></table></div>';
function page(personal, study, menu, gpa, notice) {
  return '<body>' + (menu || '') + '<table><tr id="l4"><td class="center">' +
    panel('', ['ct message', gpa || '<ul><li>GPA = 3,5</li><li>Годовой GPA = 3,7</li></ul>']) +
    panel('Информационный бюллетень', ['ct', notice || '<ol><li><b>Уважаемые студенты!</b> Текст.</li></ol>']) +
    panel('Личные данные', ['ct', personal]) + panel('Обучение', ['tt', study]) + '</td></tr></table></body>';
}
// 2026-11-09 is a Monday; the week list names week 11 for 09.11–15.11 unless [options] says otherwise.
const WEEK = '<option value="/student/myschedule/2026/1/09.11.2026/15.11.2026/" selected>Неделя 11. 09.11.2026 - 15.11.2026</option>';
const row = (time, cells) => '<tr><td>' + time + '</td>' + cells.map(c => '<td>' + c + '</td>').join('') + '</tr>';
const schedule = options => '<html><body><select id="weekSelect">' + options + '</select><table class="schedule"><tr><th></th><th>Пн</th><th>Вт</th><th>Ср</th><th>Чт</th><th>Пт</th><th>Сб</th></tr>' +
  row('09:00 - 10:00', ['<p>Политология</p>', '', '', '', '', '']) + row('10:00 - 11:00', ['<p>Культурология</p>', '', '', '', '', '']) + '</table></body></html>';

async function bachelor({personal = PERSONAL, study = STUDY, options = WEEK, language = 'ru', menu = '', scripts = [], gpa = '', notice = ''} = {}) {
  const dom = new JSDOM(page(personal, study, menu, gpa, notice), {url: 'https://univer.kaznu.kz/student/bachelor/', runScripts: 'outside-only', pretendToBeVisual: true});
  const w = dom.window, RealDate = w.Date;
  w.Date = class extends RealDate { constructor(...args) { super(...(args.length ? args : [2026, 10, 9, 8, 30])); } };
  w.TextDecoder = TextDecoder;
  w.fetch = async url => ({status: 200, url: 'https://univer.kaznu.kz' + url, text: async () => (/myschedule/.test(url) ? schedule(options) : '<html><body></body></html>')});
  w.eval(read('univer-dom.js')); w.eval(read('univer-overview.js')); scripts.forEach(name => w.eval(read(name)));
  const d = w.document, one = selector => d.querySelector(selector), value = selector => one(selector) ? one(selector).textContent : null;
  if (scripts.length) w.__univerShortcutsV1.apply(language); else w.__univerOverviewV1.apply(language);
  for (let i = 0; i < 200 && !one('.univer-app-overview-today .univer-app-overview-caption'); i++) await new Promise(resolve => setTimeout(resolve, 5));
  return {w, d, one, value, close: () => { w.__univerOverviewV1.release(); w.close(); }};
}

test('the card shows the name and programme from the page and counts the day, above everything else', async () => {
  const p = await bachelor();
  try {
    const card = p.one('.univer-app-overview-card');
    assert.ok(card, 'card drawn');
    assert.equal(p.value('.univer-app-overview-card-name'), 'Синтетический Иван Иванович');
    assert.equal(p.value('.univer-app-overview-card-programme'), '6B00000 - Синтетическая программа');
    assert.equal(p.value('.univer-app-overview-card-count'), 'Пар сегодня: 2');
    assert.equal(card.parentElement.firstElementChild, card, 'first block of the page content');
    const order = Array.from(card.parentElement.children).map(n => n.className.split(' ').pop() || n.tagName);
    assert.deepEqual(order.slice(0, 3), ['univer-app-overview-card', 'univer-app-overview-grid', 'univer-app-overview-recent']);
  } finally { p.close(); }
});

test('the study week is the number the site gives the week that holds today, in each language', async () => {
  for (const [language, expected] of [['ru', 'Учебная неделя: 11'], ['kz', 'Оқу аптасы: 11'], ['en', 'Study week: 11']]) {
    const p = await bachelor({language});
    try { assert.equal(p.value('.univer-app-overview-card-week'), expected); } finally { p.close(); }
  }
});

test('no week is shown when the site does not number it or lists another week', async () => {
  const unnumbered = '<option value="/student/myschedule/2026/1/09.11.2026/15.11.2026/" selected>09.11.2026 - 15.11.2026</option>';
  const other = '<option value="/student/myschedule/2026/1/26.10.2026/01.11.2026/" selected>Неделя 09. 26.10.2026 - 01.11.2026</option>';
  const year = '<option value="/student/myschedule/2026/1/09.11.2026/15.11.2026/" selected>2026-2027 09.11.2026 - 15.11.2026</option>';
  for (const options of [unnumbered, other, year, '']) {
    const p = await bachelor({options});
    try { assert.equal(p.value('.univer-app-overview-card-week'), '', options); } finally { p.close(); }
  }
});

test('nothing on the page to read means no card, and odd values are refused', async () => {
  const plain = '<div class="inner"><table class="inner"><tr>' + pair('Форма обучения:', 'Очная') + pair('Курс:', '2') + '</tr></table></div>';
  let p = await bachelor({personal: '<ul><li>Руководство</li></ul>', study: plain});
  try { assert.equal(p.one('.univer-app-overview-card'), null); } finally { p.close(); }
  // A bold line that is not a name (digits, markup) and an overlong programme are not shown; the bulletin's bold is not a name.
  const long = '<div class="inner"><table class="inner"><tr>' + pair('Специальность:', 'А'.repeat(200)) + '</tr></table></div>';
  p = await bachelor({personal: '<img src="/p.png"><b>Баланс: 1200 тг</b>', study: long});
  try { assert.equal(p.one('.univer-app-overview-card'), null); } finally { p.close(); }
});

test('the card keeps nothing: no storage is written with the name or programme', async () => {
  const p = await bachelor();
  try {
    p.w.localStorage.setItem('univer.app.account.v1', 'synthetic');
    p.w.__univerOverviewV1.release(); p.w.__univerOverviewV1.apply('ru');
    await new Promise(resolve => setTimeout(resolve, 50));
    const kept = JSON.stringify(Object.entries(p.w.localStorage)) + JSON.stringify(Object.entries(p.w.sessionStorage));
    assert.ok(!/Синтетический|Синтетическая программа|6B00000/.test(kept), kept);
    assert.equal(p.d.querySelectorAll('.univer-app-overview-card').length, 1, 'one card after a second pass');
  } finally { p.close(); }
});

test('the sections bar sits right under the student card on Бакалавр and release takes the card away', async () => {
  const menu = '<details class="univer-app-menu"><summary>Все разделы</summary><div id="tools"><ul>' +
    '<li><a href="/student/myschedule/">Расписание</a></li><li><a href="/student/attendance/full/">Журнал</a></li></ul></div></details>';
  const p = await bachelor({menu, scripts: ['univer-shortcuts-css.js', 'univer-shortcuts.js']});
  try {
    const quick = p.one('.univer-app-quick');
    assert.ok(quick, 'sections bar drawn');
    assert.equal(quick.previousElementSibling, p.one('.univer-app-overview-card'));
    const order = Array.from(quick.parentElement.children).map(n => n.className.split(' ')[0]);
    assert.deepEqual(order.slice(0, 5), ['univer-app-overview-card', 'univer-app-quick', 'univer-app-gpa', 'univer-app-overview-grid', 'univer-app-overview']);
    // Another pass leaves the bar where it is.
    p.w.__univerShortcutsV1.apply('ru');
    assert.equal(p.one('.univer-app-quick'), quick); assert.equal(quick.previousElementSibling, p.one('.univer-app-overview-card'));
    p.w.__univerShortcutsV1.release();
    assert.equal(p.one('.univer-app-overview-card'), null); assert.equal(p.one('.univer-app-quick'), null);
  } finally { p.close(); }
});

test('the Kazakh GPA line, with its words between GPA and the figure, still becomes the two tiles', async () => {
  const menu = '<details class="univer-app-menu"><summary>Барлық бөлімдер</summary><div id="tools"><ul><li><a href="/student/myschedule/">Кесте</a></li></ul></div></details>';
  const p = await bachelor({menu, language: 'kz', scripts: ['univer-shortcuts-css.js', 'univer-shortcuts.js'], gpa: '<ul><li>GPA ауысу балы = 3,5</li><li>Жалпы GPA = 3,7</li></ul>'});
  try {
    assert.deepEqual(Array.from(p.d.querySelectorAll('.univer-app-gpa b')).map(b => b.textContent), ['3,5', '3,7']);
    assert.deepEqual(Array.from(p.d.querySelectorAll('.univer-app-gpa span')).map(b => b.textContent), ['GPA ауысу балы', 'Жалпы GPA']);
  } finally { p.close(); }
});

test('summaries built again after the site removed them leave one card', async () => {
  const p = await bachelor();
  try {
    p.one('.univer-app-overview-grid').remove(); p.one('.univer-app-overview-recent').remove();
    p.w.__univerOverviewV1.apply('ru');
    assert.equal(p.d.querySelectorAll('.univer-app-overview-card').length, 1);
    assert.ok(p.one('.univer-app-overview-grid'));
  } finally { p.close(); }
});

test('a two-line notice that mentions GPA with a colon is not drawn as GPA tiles', async () => {
  const menu = '<details class="univer-app-menu"><summary>Все разделы</summary><div id="tools"><ul><li><a href="/student/myschedule/">Расписание</a></li></ul></div></details>';
  const p = await bachelor({menu, scripts: ['univer-shortcuts-css.js', 'univer-shortcuts.js'], gpa: '<ul><li>Пересчёт GPA будет выполнен: завтра</li><li>Просмотр GPA доступен: онлайн</li></ul>'});
  try { assert.equal(p.one('.univer-app-gpa'), null); } finally { p.close(); }
});

test('a break inside a notice keeps its two lines apart; only the one that ends it goes', async () => {
  const p = await bachelor({scripts: ['univer-shortcuts-css.js', 'univer-shortcuts.js'], notice: '<ol class="univer-app-list"><li><b>Уважаемые студенты!</b><br>Перед регистрацией</li><li>Второе<br> </li></ol>'});
  try {
    p.d.documentElement.classList.add('univer-mobile');
    const [inside, end] = Array.from(p.d.querySelectorAll('.univer-app-panel-body ol br'));
    assert.notEqual(p.w.getComputedStyle(inside).display, 'none'); assert.equal(p.w.getComputedStyle(end).display, 'none');
    p.w.__univerShortcutsV1.release(); assert.equal(end.className, '');
  } finally { p.close(); }
});
