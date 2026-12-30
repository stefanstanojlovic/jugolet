const { test } = require('node:test');
const assert = require('node:assert/strict');
const { Levels, Stats, Store } = require('../tools/load.js');

test('nivo raste tačno na pragu, a svaki sledeći traži više', () => {
  assert.deepEqual([1, 2, 3, 4, 5].map(Levels.pointsFor), [0, 300, 900, 1800, 3000]);
  assert.equal(Levels.at(0).level, 1);
  assert.equal(Levels.at(299).level, 1);
  assert.equal(Levels.at(300).level, 2);
  assert.equal(Levels.at(300).part, 0);
  assert.equal(Levels.at(600).part, 0.5);
  assert.equal(Levels.at(600).left, 300);
});

test('titule idu redom, različite su i važe i posle poslednje', () => {
  const list = [...Levels.TITLES];
  assert.equal(list[0].from, 1);
  assert.ok(list.every((one, i) => !i || one.from > list[i - 1].from));
  assert.equal(new Set(list.map(({ title }) => title)).size, list.length);
  assert.ok(list.every(({ note }) => note));
  assert.equal(Levels.at(Levels.pointsFor(7)).title, 'Dostavljač');
  assert.equal(Levels.at(Levels.pointsFor(7)).fresh, false);
  assert.equal(Levels.at(Levels.pointsFor(8)).fresh, true);
  assert.equal(Levels.at(Levels.pointsFor(75)).title, list.at(-1).title);
});

test('svaki nov nivo donosi coins, i kad ih jedan let preskoči više', () => {
  const data = Store.read(null);
  assert.equal(Levels.earn(data, 0, 299), 0);
  assert.equal(Levels.earn(data, 299, 300), 10);
  assert.equal(Levels.earn(data, 300, 1800), 20);
  assert.equal(data.coins, 30);
});

test('zbir poena se slaže sa odigranim letovima, i sa beskrajnim', () => {
  const { stats } = Store.read(null);
  assert.equal(Stats.total(stats), 0);
  const answers = [100, 64, 4, 0].map((points) => ({ id: 'x', points }));
  Stats.add(stats, { mode: 'classic', points: 168, answers }, () => null);
  Stats.add(stats, { mode: 'endless', points: 168, answers }, () => null);
  assert.equal(Stats.total(stats), 336);
});
