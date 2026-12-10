const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const { JSDOM } = require('jsdom');

const script = fs.readFileSync('app/src/main/assets/univer-assistant.js', 'utf8');
const BODY = '<header class="hero"><div class="brand"><div id="roleText" class="brand-subtitle">UNIVER бойынша студент көмекшісі · Помощник студента</div>' +
    '<button id="reset" class="reset" title="Жаңа диалог / Новый диалог">Жаңа диалог</button></div></header>' +
    '<div id="chat"><div class="message bot"><div class="bubble welcome">Сәлеметсіз бе! UNIVER жүйесі бойынша көмектесемін.<br><br>Здравствуйте! Помогу с вопросами по UNIVER.</div></div>' +
    '<div class="message user"><div class="bubble">Жіберу / Спасибо / Рахмет! / Спасибо!</div></div></div>' +
    '<form><textarea id="q" placeholder="Сұрағыңызды жазыңыз / Напишите вопрос..."></textarea><button id="send">Жіберу</button></form>';

async function frame(lang, url = 'https://aichatbot.kaznu.kz/student?embed=1') {
  const dom = new JSDOM('<!doctype html><html><body>' + BODY + '</body></html>', { url, runScripts: 'outside-only', pretendToBeVisual: true });
  dom.window.eval(script.replace("var LANG = 'ru';", "var LANG = '" + lang + "';"));
  dom.window.document.dispatchEvent(new dom.window.Event('DOMContentLoaded'));
  await new Promise((r) => setTimeout(r, 30));
  return dom.window.document;
}
const text = (d, sel) => d.querySelector(sel).textContent.trim();

test('Russian app: every fixed label is Russian, one language per label', async () => {
  const d = await frame('ru');
  assert.equal(text(d, '#reset'), 'Новый диалог');
  assert.equal(text(d, '#send'), 'Отправить');
  assert.equal(text(d, '#roleText'), 'Помощник студента');
  assert.equal(d.querySelector('#q').placeholder, 'Напишите вопрос…');
  assert.equal(d.querySelector('#reset').title, 'Новый диалог');
  assert.equal(text(d, '.welcome'), 'Здравствуйте! Помогу с вопросами по UNIVER.');
});

test('Kazakh and English app', async () => {
  const kk = await frame('kk');
  assert.equal(text(kk, '#send'), 'Жіберу');
  assert.equal(kk.querySelector('#q').placeholder, 'Сұрағыңызды жазыңыз…');
  assert.ok(text(kk, '.welcome').startsWith('Сәлеметсіз бе!') && !/Здравствуйте/.test(text(kk, '.welcome')));
  const en = await frame('en');
  assert.equal(text(en, '#send'), 'Send');
  assert.equal(en.querySelector('#q').placeholder, 'Ask a question…');
  assert.equal(text(en, '#roleText'), 'Student assistant');
  assert.ok(text(en, '.welcome').startsWith('Hello!'));
});

test('what the student wrote stays as written', async () => {
  const d = await frame('en');
  assert.equal(text(d, '.message.user .bubble'), 'Жіберу / Спасибо / Рахмет! / Спасибо!');
});

test('late notices are translated; other hosts and the plain window are left alone', async () => {
  const dom = new JSDOM('<!doctype html><html><body>' + BODY + '</body></html>', { url: 'https://aichatbot.kaznu.kz/student?embed=1', runScripts: 'outside-only', pretendToBeVisual: true });
  dom.window.eval(script.replace("var LANG = 'ru';", "var LANG = 'ru';"));
  dom.window.document.dispatchEvent(new dom.window.Event('DOMContentLoaded'));
  const d = dom.window.document, note = d.createElement('span');
  note.className = 'error'; note.textContent = 'Қате / Ошибка: 500'; d.getElementById('chat').appendChild(note);
  await new Promise((r) => setTimeout(r, 50));
  assert.equal(note.textContent, 'Ошибка: 500');
  const other = await frame('ru', 'https://example.com/student?embed=1');
  assert.equal(text(other, '#send'), 'Жіберу');
  const full = await frame('ru', 'https://aichatbot.kaznu.kz/student');
  assert.equal(text(full, '#send'), 'Жіберу');
});
