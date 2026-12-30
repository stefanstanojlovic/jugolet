const { test } = require('node:test');
const assert = require('node:assert/strict');
const { Season, Sprites } = require('../tools/load.js');

const at = (month, hour, minute = 0) => { const { season, part } = Season.at(new Date(2026, month - 1, 15, hour, minute)); return `${season} ${part}`; };

test('godišnje doba ide po mesecu', () => {
  const seasons = Array.from({ length: 12 }, (_, i) => at(i + 1, 12).split(' ')[0]);
  assert.deepEqual(seasons, ['winter', 'winter', 'spring', 'spring', 'spring', 'summer', 'summer', 'summer', 'autumn', 'autumn', 'autumn', 'winter']);
});

test('zimi se smrkava ranije nego leti', () => {
  assert.equal(at(12, 17), 'winter night');
  assert.equal(at(7, 17), 'summer day');
  assert.equal(at(12, 16), 'winter dusk');
  assert.equal(at(7, 20, 30), 'summer dusk');
  assert.equal(at(7, 5), 'summer dawn');
  assert.equal(at(12, 5), 'winter night');
});

test('svaki dan ima redom noć, zoru, dan, sumrak i noć', () => {
  for (let month = 1; month <= 12; month++) {
    const parts = Array.from({ length: 24 * 12 }, (_, i) => at(month, Math.floor(i / 12), (i % 12) * 5).split(' ')[1]);
    assert.deepEqual(parts.filter((part, i) => part !== parts[i - 1]), ['night', 'dawn', 'day', 'dusk', 'night'], `mesec ${month}`);
  }
});

test('probno vreme iz adrese važi samo na računaru na kom se igra pravi', () => {
  const search = '?vreme=2026-07-01T22:00';
  assert.equal(Season.clock({ hostname: 'localhost', search })().getMonth(), 6);
  for (const place of [{ hostname: 'stefanstanojlovic.github.io', search }, { hostname: 'localhost', search: '?vreme=glupost' }, { hostname: 'localhost', search: '' }]) {
    assert.ok(Math.abs(Season.clock(place)() - Date.now()) < 5000);
  }
});

test('prebojavanje menja samo ono što je nacrtano', () => {
  const canvas = Sprites.surface(3, 1).dot(0, 0, '#102030').dot(1, 0, '#405060').recolor((hex) => (hex === '#102030' ? '#ffffff' : hex)).done();
  assert.deepEqual([...canvas.pixels], [255, 255, 255, 255, 64, 80, 96, 255, 0, 0, 0, 0]);
});
