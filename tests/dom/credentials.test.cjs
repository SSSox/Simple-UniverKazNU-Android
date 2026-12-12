const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const { JSDOM } = require('jsdom');

// The sign-in block of Бакалавр: a Wi-Fi title row, then a cell with the Wi-Fi pair and an Office 365 pair, shaped like
// the live page's structure (13 Dec 2026, values not read). Every login and password here is made up.
const script = ['univer-dom.js', 'univer-shortcuts.js'].map(name => fs.readFileSync('app/src/main/assets/' + name, 'utf8')).join('\n');
const BLOCK = '<table class="mt"><tr class="top"><td class="lt"></td><td class="ct">Личные данные</td><td class="rt"></td></tr>' +
  '<tr><td class="lt"></td><td class="ct">Здравствуйте, Тестовый студент.</td><td class="rt"></td></tr>' +
  '<tr class="brk"><td class="lt"></td><td class="ct">Логин и пароль для системы print.kaznu.kz и WiFi-сети КазНУ</td><td class="rt"></td></tr>' +
  '<tr><td class="lt"></td><td class="tt"><div class="inner"><table class="inner"><tr><td>Логин: fixture_wifi<br>Пароль: fixture-pass1</td></tr>' +
  '<tr><td>Логин для Office 365: fixture@example.org<br>Пароль: fixture-pass2</td></tr></table></div></td><td class="rt"></td></tr></table>';

function page(body = BLOCK) {
  const dom = new JSDOM('<table class="wrappertable"><tr id="l4"><td class="center">' + body + '</td></tr></table>',
    { url: 'https://univer.kaznu.kz/student/bachelor/', runScripts: 'outside-only', pretendToBeVisual: true });
  const w = dom.window, d = w.document;
  d.documentElement.className = 'univer-mobile';
  w.eval(script);
  w.__univerShortcutsV1.apply('ru');
  return { w, d, all: s => Array.from(d.querySelectorAll(s)) };
}

test('the Wi-Fi and the Office 365 accounts each get a login and a password, both hidden until shown', () => {
  const p = page();
  const rows = p.all('.univer-app-credentials .univer-app-credential');
  assert.equal(rows.length, 4);
  assert.deepEqual(p.all('.univer-app-credential-account').map(n => n.textContent), ['Office 365']);
  assert.ok(rows.every(row => row.querySelector('.univer-app-credential-value').textContent === '••••••••'), 'nothing shows before a tap');
  assert.ok(!p.d.querySelector('.univer-app-credentials').textContent.includes('fixture'), 'no value in the panel\'s text');
  rows[2].querySelector('.univer-app-credential-show').click();
  assert.equal(rows[2].querySelector('.univer-app-credential-value').textContent, 'fixture@example.org');
  rows[3].querySelector('.univer-app-credential-show').click();
  assert.equal(rows[3].querySelector('.univer-app-credential-value').textContent, 'fixture-pass2');
  assert.equal(rows[0].querySelector('.univer-app-credential-value').textContent, '••••••••', 'another row stays hidden');
});

test('one pair alone still makes the two rows, and nothing is written to storage', () => {
  const p = page(BLOCK.replace(/<tr><td>Логин для Office 365:.*?<\/td><\/tr>/, ''));
  assert.equal(p.all('.univer-app-credentials .univer-app-credential').length, 2);
  assert.equal(p.all('.univer-app-credential-account').length, 0);
  const kept = JSON.stringify(Object.assign({}, p.w.localStorage)) + JSON.stringify(Object.assign({}, p.w.sessionStorage));
  assert.ok(!/fixture/.test(kept));
});

test('a label longer than «Логин:» keeps every value out of the panel name', () => {
  const p = page(BLOCK.replace('Логин: fixture_wifi<br>Пароль: fixture-pass1',
    'Доступ к Wi-Fi, print.kaznu.kz и Office 365. Логин для Wi-Fi: fixture_wifi Пароль: fixture-pass1'));
  const panel = p.d.querySelector('.univer-app-credentials');
  assert.ok(panel, 'the panel is drawn');
  const named = (panel.getAttribute('aria-label') || '') + ' ' + Array.from(panel.querySelectorAll('h3')).map(n => n.textContent).join(' ');
  assert.doesNotMatch(named, /fixture/, 'no login or password before a tap');
  assert.deepEqual(p.all('.univer-app-credential-account').map(n => n.textContent), ['Office 365'], 'the Wi-Fi pair is not taken for Office');
  p.w.close();
});
