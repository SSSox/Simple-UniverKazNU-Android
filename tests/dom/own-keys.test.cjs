'use strict';
// Plain-object lookups take only own keys: a page value such as 'constructor' must not pass for a goal.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { JSDOM } = require('jsdom');

const dom = fs.readFileSync(path.join(__dirname, '../../app/src/main/assets/univer-dom.js'), 'utf8');

function load(kept) {
  const w = new JSDOM('<!doctype html><body></body>', { url: 'https://univer.kaznu.kz/student/attendance/full/', runScripts: 'outside-only' }).window;
  if (kept !== undefined) w.localStorage.setItem('univer.app.grade-goal.v1', kept);
  w.eval(dom);
  return w;
}

test('a stored or chosen goal named after an Object.prototype member is no goal', () => {
  for (const name of ['constructor', 'toString', '__proto__', 'hasOwnProperty']) {
    const w = load(name);
    assert.equal(w.__univerDomV1.goal(), null, name);
    w.__univerDomV1.setGoal(name);
    assert.equal(w.__univerDomV1.goal(), null, name);
    assert.equal(w.localStorage.getItem('univer.app.grade-goal.v1'), name, 'a refused choice writes nothing');
    const band = w.__univerDomV1.scoreBand(40, 100, name);
    assert.equal(band.next, 50, 'the ordinary marks apply');
    w.close();
  }
});

test('a real goal still works', () => {
  const w = load('good');
  assert.equal(w.__univerDomV1.goal(), 'good');
  assert.equal(w.__univerDomV1.scoreBand(60, 100, 'good').next, 70);
  w.close();
});
