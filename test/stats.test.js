const { test } = require('node:test');
const assert = require('node:assert/strict');
const { Stats, Store } = require('../tools/load.js');

const plain = (value) => JSON.parse(JSON.stringify(value));
const categoryOf = (id) => ({ a: 'hrana', b: 'sport' })[id];
const flight = (mode, ...answers) => ({
  mode,
  points: answers.reduce((sum, [, points]) => sum + points, 0),
  answers: answers.map(([id, points]) => ({ id, points })),
});

test('bez letova nema proseka', () => {
  assert.deepEqual(plain(Stats.summary(Stats.fresh())), { flights: 0, average: null });
});

test('let se upisuje, a beskrajni ne ulazi u prosek', () => {
  const stats = Stats.fresh();
  Stats.add(stats, flight('daily', ['a', 100], ['b', 0]), categoryOf);
  Stats.add(stats, flight('classic', ['a', 64], ['b', 4]), categoryOf);
  Stats.add(stats, flight('endless', ['a', 100], ['b', 8], ['obrisano', 32]), categoryOf);
  assert.deepEqual(plain(stats.flights), { daily: 1, classic: 1, endless: 1 });
  assert.deepEqual(plain(stats.tiers), { 100: 2, 64: 1, 32: 1, 16: 0, 8: 1, 4: 1, 0: 1 });
  assert.deepEqual(plain(stats.categories), { hrana: { count: 3, points: 264 }, sport: { count: 3, points: 12 } });
  const { flights, average } = Stats.summary(stats);
  assert.equal(flights, 3);
  assert.equal(average, 84);
});

test('statistika preživi čuvanje, a pokvaren zapis ne smeta', () => {
  const data = Store.read(null);
  Stats.add(data.stats, flight('classic', ['a', 100]), categoryOf);
  assert.deepEqual(plain(Store.read(JSON.stringify(data)).stats), plain(data.stats));
  for (const stats of [null, 5, 'x', [], { flights: 3, tiers: null, categories: { a: null, b: { count: -1 } }, points: 'x' }]) {
    assert.deepEqual(plain(Store.read(JSON.stringify({ stats })).stats), plain(Stats.fresh()));
  }
});
