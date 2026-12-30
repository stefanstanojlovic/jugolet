const { test } = require('node:test');
const assert = require('node:assert/strict');
const { Tasks, Store, QUESTIONS } = require('../tools/load.js');

const flight = (mode, ...points) => ({ mode, points: points.reduce((a, b) => a + b, 0), answers: points.map((p) => ({ id: 'x', points: p })) });
const none = () => null;
const days = Array.from({ length: 800 }, (_, i) => i + 1);
// Prvi dan kad je zadatak na redu
const dayWith = (id) => days.find((day) => Tasks.forDay(day).some((task) => task.id === id));

test('svakog dana su tri zadatka različite vrste, i nijedan od juče', () => {
  for (const day of days) {
    const tasks = Tasks.forDay(day);
    assert.equal(tasks.length, 3);
    assert.equal(new Set(tasks.map(({ kind }) => kind)).size, 3, `dan ${day}`);
    const before = new Set(Tasks.forDay(day + 1).map(({ id }) => id));
    assert.ok(tasks.every(({ id }) => !before.has(id)), `dani ${day} i ${day + 1}`);
  }
});

test('svaki zadatak dođe na red, i svaka kategorija', () => {
  const seen = new Set(days.flatMap((day) => [...Tasks.forDay(day)].map(({ id }) => id)));
  for (const task of Tasks.POOLS.flat()) if (task.id) assert.ok(seen.has(task.id), task.id);
  for (const { id } of QUESTIONS) assert.ok(seen.has(`kategorija-${id}`), id);
});

test('letovi se sabiraju, a nagrada stiže samo jednom', () => {
  const data = Store.read(null);
  const day = dayWith('dva-leta');
  const empty = flight('classic', 0);
  assert.equal(Tasks.earn(data, day, empty, none).coins, 0);
  assert.equal(Tasks.list(data, day)[0].value, 1);
  const second = Tasks.earn(data, day, empty, none);
  assert.equal(second.coins, Tasks.COINS);
  assert.equal(second.moved[0].before, 1);
  assert.equal(Tasks.earn(data, day, empty, none).moved.length, 0);
  assert.equal(data.coins, Tasks.COINS);
});

test('zadatak za jedan let pamti najbolji let i ne sabira', () => {
  const data = Store.read(null);
  const day = dayWith('let-400');
  const value = () => Tasks.list(data, day).find(({ task }) => task.id === 'let-400').value;
  Tasks.earn(data, day, flight('classic', 100, 100, 64), none);
  Tasks.earn(data, day, flight('classic', 100), none);
  assert.equal(value(), 264);
  Tasks.earn(data, day, flight('endless', 100, 100, 100, 100, 100), none);
  assert.equal(value(), 264);
  Tasks.earn(data, day, flight('daily', 100, 100, 100, 100, 100), none);
  assert.equal(value(), 400);
});

test('prva mesta zaredom i kategorija broje samo ono što treba', () => {
  const row = Tasks.POOLS.flat().find(({ id }) => id === 'prva-zaredom');
  assert.equal(row.count(flight('classic', 100, 64, 100, 100, 0)), 2);
  const task = days.flatMap((day) => [...Tasks.forDay(day)]).find(({ kind }) => kind === 'category');
  const played = { answers: [{ id: 'a', points: 64 }, { id: 'b', points: 100 }] };
  assert.equal(task.count(played, (id) => (id === 'a' ? task.id.replace('kategorija-', '') : 'druga')), 64);
});

test('sva tri zadatka donose još coins, a sutra se kreće ispočetka', () => {
  const data = Store.read(null);
  const day = 3;
  data.tasks = { day, values: Object.fromEntries(Tasks.forDay(day).map(({ id, goal }, i) => [id, i ? goal : 0])) };
  const [easy] = Tasks.forDay(day);
  let last;
  for (let i = 0; i < easy.goal && !last?.all; i++) last = Tasks.earn(data, day, flight('daily', 100, 100, 100, 100, 100, 100, 100), () => null);
  assert.equal(last.all, true);
  assert.equal(data.coins, Tasks.COINS + Tasks.ALL);
  assert.ok(Tasks.list(data, day + 1).every(({ value }) => value === 0));
});

test('napredak preživi čuvanje, a pokvaren zapis ne smeta', () => {
  const data = Store.read(null);
  Tasks.earn(data, 5, flight('daily', 100, 64), none);
  const again = Store.read(JSON.stringify(data));
  assert.equal(JSON.stringify(Tasks.list(again, 5)), JSON.stringify(Tasks.list(data, 5)));
  for (const tasks of [null, 7, { day: 'x' }, { day: 5, values: { 'dva-leta': 'mnogo' } }]) {
    assert.ok(Tasks.list(Store.read(JSON.stringify({ tasks })), 5).every(({ value }) => value === 0));
  }
});
