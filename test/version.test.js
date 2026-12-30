const { test } = require('node:test');
const assert = require('node:assert/strict');
const { readFileSync } = require('node:fs');
const { page, stamp } = require('../tools/version.js');

test('index.html ima oznake za poslednje izmene', () => {
  const html = readFileSync(page, 'utf8');
  assert.ok(html.includes('js/game.js?v='));
  assert.ok(html === stamp(html), 'Pokreni: node tools/version.js');
});
