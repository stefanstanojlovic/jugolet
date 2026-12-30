const { test } = require('node:test');
const assert = require('node:assert/strict');
const { Badges, QUESTIONS, Rules, Sprites, Store } = require('../tools/load.js');

const flight = (mode, ...points) => ({ mode, points: points.reduce((a, b) => a + b, 0), answers: points.map((p) => ({ id: 'x', points: p })) });
const earned = (data, one) => [...Badges.earn(data, one)].map(({ id }) => id);
// Bedževi koje let donosi nekome ko prvi već ima.
const from = (one, change = () => {}) => {
  const data = Store.read(null);
  data.badges.push('prvi-let');
  change(data);
  return earned(data, one);
};

test('svaki bedž ima svoj id, ime, tekstove i crtež', () => {
  const drawings = Badges.LIST.map(({ id }) => Buffer.from(Sprites.badge(id).pixels).toString('base64'));
  assert.equal(new Set(drawings).size, Badges.LIST.length);
  for (const key of ['id', 'name', 'how', 'note']) {
    assert.ok(Badges.LIST.every((badge) => badge[key]));
    assert.equal(new Set(Badges.LIST.map((badge) => badge[key])).size, Badges.LIST.length, key);
  }
});

test('bedž se osvaja jednom i preživi čuvanje', () => {
  const data = Store.read(null);
  assert.deepEqual(earned(data, flight('classic', 8)), ['prvi-let']);
  assert.deepEqual(earned(data, flight('classic', 8)), []);
  assert.deepEqual([...Store.read(JSON.stringify(data)).badges], ['prvi-let']);
  assert.deepEqual([...Store.read('{"badges":[5,null,"mesec","mesec"]}').badges], ['mesec']);
  assert.deepEqual([...Store.read('{"badges":"sve"}').badges], []);
});

test('bedževi iz jednog leta', () => {
  assert.deepEqual(from(flight('classic', 100, 100, 64)), []);
  assert.deepEqual(from(flight('classic', 100, 100, 100)), ['pun-rezervoar']);
  assert.deepEqual(from(flight('daily', 64, 64, 64, 64, 64, 64, 64)), []);
  assert.deepEqual(from(flight('daily', 100, 100, 64, 64, 64, 64, 64)), ['glas-naroda']);
  assert.deepEqual(from(flight('endless', 100, 100, 64, 64, 64, 64, 64)), []);
  assert.deepEqual(from(flight('classic', 0, 0)), ['rucna-kocnica']);
  assert.deepEqual(from(flight('classic', 4, 4, 8)), []);
  assert.deepEqual(from(flight('classic', 4, 4, 4)), ['majstor']);
});

test('do Meseca se stiže tačno kad i u igri', () => {
  const moon = Rules.altitudeFor(Infinity);
  assert.equal(Rules.altitudeFor(2500), moon);
  assert.ok(Rules.altitudeFor(2499) < moon);
  assert.ok(from({ mode: 'endless', points: 2500, answers: [] }).includes('mesec'));
  assert.ok(!from({ mode: 'endless', points: 2499, answers: [] }).includes('mesec'));
});

test('bedževi iz svega sačuvanog, i za ono osvojeno pre bedževa', () => {
  const plain = flight('classic', 8);
  assert.deepEqual(from(plain, (data) => { data.stats.longest = 6; }), []);
  assert.deepEqual(from(plain, (data) => { data.stats.longest = 7; }), ['redovan-putnik']);
  assert.deepEqual(from(plain, (data) => { data.stats.longest = 30; }), ['redovan-putnik', 'vozacka-dozvola']);
  assert.deepEqual(from(plain, (data) => { data.stats.flights.classic = 99; }), []);
  assert.deepEqual(from(plain, (data) => { data.stats.flights.classic = 100; }), ['stari-vozac']);
  assert.deepEqual(from(plain, (data) => { data.best.classic = 500; data.best.endless = 2500; }), ['glas-naroda', 'mesec']);
});

test('pun krug traži poene u svakoj kategoriji', () => {
  const visit = (points) => (data) => QUESTIONS.forEach(({ id }, i) => { data.stats.categories[id] = { count: 1, points: i ? 8 : points }; });
  assert.deepEqual(from(flight('classic', 8), visit(0)), []);
  assert.deepEqual(from(flight('classic', 8), visit(4)), ['pun-krug']);
});
