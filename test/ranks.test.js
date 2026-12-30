const { test } = require('node:test');
const assert = require('node:assert/strict');
const { Ranks, Stats, Store, Sprites, QUESTIONS } = require('../tools/load.js');

const [first, second] = QUESTIONS;
const set = (data, id, points) => { data.stats.categories[id] = { count: 1, points }; };

test('medalja stiže tačno na pragu', () => {
  assert.equal(Ranks.at(0).rank, null);
  assert.equal(Ranks.at(249).rank, null);
  assert.equal(Ranks.at(250).rank.id, 'bronza');
  assert.equal(Ranks.at(250).part, 0);
  assert.equal(Ranks.at(625).part, 0.5);
  assert.equal(Ranks.at(1000).rank.id, 'srebro');
  assert.equal(Ranks.at(2500).rank.id, 'zlato');
  assert.equal(Ranks.at(9000).next, null);
  assert.equal(Ranks.at(9000).part, 1);
});

test('nova medalja donosi coins samo jednom', () => {
  const data = Store.read(null);
  const before = Ranks.list(data.stats);
  set(data, first.id, 260);
  const won = Ranks.earn(data, before);
  assert.equal(won.length, 1);
  assert.equal(won[0].category.id, first.id);
  assert.equal(data.coins, 5);
  assert.equal(Ranks.earn(data, Ranks.list(data.stats)).length, 0);
  assert.equal(data.coins, 5);
});

test('jedan let može da donese više medalja', () => {
  const data = Store.read(null);
  const before = Ranks.list(data.stats);
  set(data, first.id, 1000);
  set(data, second.id, 300);
  assert.equal([...Ranks.earn(data, before)].map(({ rank }) => rank.id).join(), 'bronza,srebro,bronza');
  assert.equal(data.coins, 20);
  assert.equal(Ranks.count(data.stats), 3);
});

test('stanje od pre leta se ne menja kad se let upiše', () => {
  const data = Store.read(null);
  const before = Ranks.list(data.stats);
  Stats.add(data.stats, { mode: 'classic', points: 300, answers: [100, 100, 100].map((points) => ({ id: 'x', points })) }, () => first.id);
  assert.equal(Ranks.earn(data, before).length, 1);
});

test('svaka medalja ima svoj crtež, i kad nije osvojena', () => {
  const looks = [null, ...Ranks.LIST].map((rank) => String(Sprites.rank(rank?.id).pixels));
  assert.equal(new Set(looks).size, 4);
});
