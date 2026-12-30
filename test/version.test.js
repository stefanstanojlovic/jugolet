const { test } = require('node:test');
const assert = require('node:assert/strict');
const { readFileSync } = require('node:fs');
const { join } = require('node:path');
const { page, stamp } = require('../tools/version.js');

test('index.html ima oznake za poslednje izmene', () => {
  const html = readFileSync(page, 'utf8');
  assert.ok(html.includes('js/game.js?v='));
  assert.ok(html === stamp(html), 'Pokreni: node tools/version.js');
});

test('brojevi u spisku izmena idu redom, bez rupa', () => {
  const list = readFileSync(join(__dirname, '..', 'IZMENE.md'), 'utf8');
  const numbers = [...list.matchAll(/^- \*\*(\d+)\.(\d+)\*\* \S/gm)].map(([, major, minor]) => [Number(major), Number(minor)]);
  assert.deepEqual(numbers.at(-1), [0, 0]);
  numbers.slice(1).forEach(([major, minor], i) => {
    const [nextMajor, nextMinor] = numbers[i];
    assert.ok(nextMajor === major ? nextMinor === minor + 1 : nextMajor === major + 1 && nextMinor === 0, `posle ${major}.${minor}`);
  });
});
