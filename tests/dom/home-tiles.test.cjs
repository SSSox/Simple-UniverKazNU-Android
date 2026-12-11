const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const { JSDOM } = require('jsdom');

const script = ['univer-dom.js', 'univer-shortcuts.js'].map(name => fs.readFileSync('app/src/main/assets/' + name, 'utf8')).join('\n');
// Whether the tiles script treats the address as the home page (the root class it sets before drawing the tiles).
function isHome(url) {
  const dom = new JSDOM('<!doctype html><html><body></body></html>', { url, runScripts: 'outside-only' });
  const w = dom.window;
  try {
    w.eval(script);
    w.__univerShortcutsV1.apply('ru');
    return w.document.documentElement.classList.contains('univer-app-home');
  } finally { w.close(); }
}

// After sign-in the site lands on /news/student/1/ (seen on the live cabinet, 15 Nov 2026): that is still the home page.
test('the news page the site opens after sign-in is the home page, a later news page is not', () => {
  assert.equal(isHome('https://univer.kaznu.kz/news/student/1/'), true);
  assert.equal(isHome('https://univer.kaznu.kz/news/student/1'), true);
  assert.equal(isHome('https://univer.kaznu.kz/news/student'), true);
  assert.equal(isHome('https://univer.kaznu.kz/student/bachelor/'), true);
  assert.equal(isHome('https://univer.kaznu.kz/news/student/2/'), false);
  assert.equal(isHome('https://univer.kaznu.kz/news/student/12/'), false);
});

test('menu pin buttons follow the pins and the menu links, and an unchanged menu is not redrawn', () => {
  const menu = '<details class="univer-app-menu"><summary>Все разделы</summary><div id="tools"><ul>' +
    '<li><a href="/student/rating/">Анкетирование</a></li><li><a href="/student/schedule/exam/">Экзамены</a></li></ul></div></details>';
  const w = new JSDOM('<!doctype html><html><body>' + menu + '</body></html>', { url: 'https://univer.kaznu.kz/student/bachelor/', runScripts: 'outside-only' }).window;
  try {
    w.eval(script);
    const shortcuts = w.__univerShortcutsV1, d = w.document, buttons = () => Array.from(d.querySelectorAll('#tools .univer-app-pin'));
    shortcuts.apply('ru');
    assert.equal(buttons().length, 2);
    assert.deepEqual(buttons().map(b => b.getAttribute('aria-pressed')), ['false', 'false']);
    shortcuts.configure([{ title: 'Анкетирование', url: 'https://univer.kaznu.kz/student/rating/' }]);
    assert.deepEqual(buttons().map(b => b.getAttribute('aria-pressed')), ['true', 'false']);
    // Another pass over the same menu leaves it as it is, even a label the page changed meanwhile.
    const first = buttons()[0]; first.setAttribute('aria-label', 'changed');
    shortcuts.apply('ru');
    assert.equal(buttons()[0], first); assert.equal(first.getAttribute('aria-label'), 'changed');
    // A link the site adds gets its button on the next pass; a language change relabels all of them.
    const li = d.createElement('li'); li.innerHTML = '<a href="/student/umkd/">УМКД</a>'; d.querySelector('#tools ul').appendChild(li);
    shortcuts.apply('ru');
    assert.equal(buttons().length, 3);
    shortcuts.apply('en');
    assert.ok(buttons()[0].getAttribute('aria-label').startsWith('Unpin'), buttons()[0].getAttribute('aria-label'));
    shortcuts.release();
    assert.equal(buttons().length, 0);
  } finally { w.close(); }
});

test('a tap on a menu pin shows as pinned at once, before the app sends the list back', () => {
  const w = new JSDOM('<!doctype html><html><body><details class="univer-app-menu"><div id="tools"><ul><li><a href="/student/rating/">Анкетирование</a></li></ul></div></details></body></html>',
    { url: 'https://univer.kaznu.kz/student/bachelor/', runScripts: 'outside-only' }).window;
  try {
    // jsdom cannot make a trusted event, so the trusted-tap guard is lifted for this page only.
    const untrusted = script.replace('!event.isTrusted || window', 'window');
    assert.notEqual(untrusted, script);
    w.eval(untrusted);
    w.__univerShortcutsV1.apply('ru');
    const button = w.document.querySelector('#tools .univer-app-pin');
    assert.equal(button.getAttribute('aria-pressed'), 'false');
    button.dispatchEvent(new w.MouseEvent('click', { bubbles: true, cancelable: true }));
    assert.equal(w.document.querySelector('#tools .univer-app-pin').getAttribute('aria-pressed'), 'true');
  } finally { w.close(); }
});

// The owner's default set (11 Dec 2026) for everyone who never changed the tiles; the six older tiles stay for a student
// who did, so her pins (an attestation pin, say) keep their place.
test('untouched tiles are the eleven study sections in order; a student who changed hers keeps the older six', () => {
  const page = '<table><tr id="l4"><td class="center"><details class="univer-app-menu"><summary>Все разделы</summary><div id="tools"><ul>' +
    '<li><a href="/student/myschedule/">Расписание</a></li></ul></div></details></td></tr></table>';
  const w = new JSDOM('<!doctype html><html><body>' + page + '</body></html>', { url: 'https://univer.kaznu.kz/news/student/1/', runScripts: 'outside-only' }).window;
  try {
    w.eval(script);
    const shortcuts = w.__univerShortcutsV1, labels = () => Array.from(w.document.querySelectorAll('.univer-app-quick .univer-app-tile-label')).map(n => n.textContent);
    const paths = () => Array.from(w.document.querySelectorAll('.univer-app-quick .univer-app-tile a')).map(a => new w.URL(a.href).pathname);
    shortcuts.apply('ru');
    shortcuts.configure([], [], [], 'study');
    assert.deepEqual(labels(), ['Расписание', 'Расписание экзаменов', 'УМКД', 'СДО Moodle', 'Успеваемость', 'Текущая аттестация', 'IGPA',
      'Калькулятор GPA', 'Учебный план', 'Дистан\u00adционные курсы', 'Тестирование']);
    assert.equal(paths()[1], '/student/myexam/schedule/');
    // A removed study tile stays out.
    shortcuts.configure([], [], ['https://univer.kaznu.kz/student/testlist'], 'study');
    assert.equal(labels().length, 10); assert.ok(!labels().includes('Тестирование'));
    // The older set, with an attestation pin that is an ordinary pin there.
    shortcuts.configure([{ title: 'Аттестация', url: 'https://univer.kaznu.kz/student/attestation/' }], [], [], 'classic');
    assert.deepEqual(labels(), ['Расписание', 'Успеваемость', 'Транскрипт', 'УМКД', 'СДО Moodle', 'Е-услуги', 'Аттестация']);
    shortcuts.apply('kz');
    assert.equal(labels()[0], 'Сабақ кестесі');
  } finally { w.close(); }
});

// The site's assistant window is titled in English only; the app draws its title in the app language and gives it back.
test('the assistant window title follows the app language and release restores the site\'s own', () => {
  const page = '<div id="kc-root"><div class="kc-box"><div class="kc-header"><div class="kc-title">KazNU AI Assistant</div></div></div></div>' +
    '<table><tr id="l3"><td class="center"><a href="/news/student/1/"><div class="center">Главная</div></a><a href="/student/bachelor/"><div class="center">Бакалавр</div></a></td></tr></table>';
  const w = new JSDOM('<!doctype html><html><body>' + page + '</body></html>', { url: 'https://univer.kaznu.kz/student/myschedule/', runScripts: 'outside-only' }).window;
  try {
    w.eval(script);
    const title = w.document.querySelector('.kc-title'), news = w.document.querySelector('#l3 a');
    w.__univerShortcutsV1.apply('kz');
    assert.equal(title.getAttribute('data-univer-label'), 'ҚазҰУ ЖИ-көмекшісі');
    assert.equal(news.getAttribute('data-univer-label'), 'Жаңалықтар', 'the site\'s «Главная» tab reads «Новости»');
    assert.equal(news.getAttribute('aria-label'), 'Жаңалықтар');
    w.__univerShortcutsV1.apply('ru');
    assert.equal(title.getAttribute('aria-label'), 'ИИ-ассистент КазНУ');
    w.__univerShortcutsV1.release();
    assert.equal(title.textContent, 'KazNU AI Assistant');
    assert.equal(title.hasAttribute('data-univer-label') || title.hasAttribute('aria-label') || news.hasAttribute('aria-label'), false);
  } finally { w.close(); }
});

test('the study tiles list the same pages, in the same order, as Shortcuts.STUDY_TILES', () => {
  const js = fs.readFileSync('app/src/main/assets/univer-shortcuts.js', 'utf8').match(/var STUDY = (\[[\s\S]*?\]\]);/)[1];
  const kt = fs.readFileSync('app/src/main/java/com/univerflow/kaznu/domain/Shortcuts.kt', 'utf8').match(/val STUDY_TILES = listOf\(([\s\S]*?)\)/)[1];
  const trim = p => p.replace(/\/$/, '');
  const fromJs = [...js.matchAll(/\['[a-z]+', '([^']+)'\]/g)].map(m => trim(m[1]));
  const fromKt = [...kt.matchAll(/"([^"]+)"/g)].map(m => trim(m[1]));
  assert.equal(fromJs.length, 11);
  assert.deepEqual(fromJs, fromKt);
});
