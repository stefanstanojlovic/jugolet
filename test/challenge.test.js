const { test } = require('node:test');
const assert = require('node:assert/strict');
const { Challenge, Account, Store, Rules, QUESTIONS } = require('../tools/load.js');

const one = (id, changes = {}) => ({ id: id.padEnd(10, 'x'), day: 5, points: 164, answers: [100, 64, 0, 0, 0, 0, 0], sent: false, ...changes });

test('id iz linka se prepoznaje, a sve drugo odbija', () => {
  const id = Challenge.makeId();
  assert.equal(Challenge.idFrom(`?v=1&izazov=${id}`), id);
  assert.notEqual(Challenge.makeId(), id);
  for (const bad of ['', '?izazov=', '?izazov=abc', '?izazov=../../igraci', '?izazov=aaaaaaaaaaa']) assert.equal(Challenge.idFrom(bad), null, bad);
});

test('pitanja se nalaze po id, i svako od njih prolazi pravila baze', () => {
  const items = Rules.classicSet(QUESTIONS);
  const ids = [...items].map(({ question }) => question.id);
  assert.deepEqual([...Challenge.itemsFor(ids)].map(({ question, category }) => [question.id, category.id]), [...items].map(({ question, category }) => [question.id, category.id]));
  assert.equal(Challenge.itemsFor(ids.slice(1)), null);
  assert.equal(Challenge.itemsFor([...ids.slice(1), 'nema-ga']), null);
  assert.equal(Challenge.itemsFor('pokvareno'), null);
  const all = QUESTIONS.flatMap(({ questions }) => questions.map(({ id }) => id));
  for (const id of all) assert.match(id, /^[a-z0-9-]+$/);
  assert.ok(Math.max(...all.map((id) => id.length)) * 7 + 6 < 500);
});

test('nadimak je kratak i bez viška razmaka', () => {
  assert.equal(Challenge.cleanName('  Pera   Detlić '), 'Pera Detlić');
  assert.equal(Challenge.cleanName('a'.repeat(40)).length, 16);
  assert.equal(Challenge.cleanName(' \n '), '');
  assert.equal(Challenge.cleanName(undefined), '');
});

test('tabla ide od najvišeg leta, a isti poeni su isto mesto', () => {
  const rows = Challenge.board([
    { uid: 'a', name: 'Ana', points: 300, answers: [100], at: 9 },
    { uid: 'b', name: 'Beka', points: 500, answers: [], at: 3 },
    { uid: 'c', name: 'Ceca', points: 300, answers: [], at: 2 },
    { uid: 'd', name: '', points: 700, answers: [], at: 1 },
    { uid: 'e', name: 'Ena', points: 16, answers: null, at: 1 },
  ], 'a');
  assert.deepEqual([...rows].map(({ name, place, own }) => [name, place, own]), [['Beka', 1, false], ['Ceca', 2, false], ['Ana', 2, true], ['Ena', 4, false]]);
});

test('odigrani izazovi prežive čuvanje, a pokvareni se odbacuju', () => {
  const data = Store.read(JSON.stringify({ coins: 0, name: ' Ana  B ', challenges: [one('a'), { id: 'x' }, null, one('b', { sent: true })] }));
  assert.equal(data.name, 'Ana B');
  assert.deepEqual([...data.challenges].map(({ id, sent }) => [id[0], sent]), [['a', false], ['b', true]]);
  assert.equal(Store.read('{"coins":0,"challenges":5}').challenges.length, 0);
});

test('izazovi sa dva uređaja se spajaju', () => {
  const player = (challenges, name = '') => Store.read(JSON.stringify({ coins: 0, name, challenges }));
  const out = Account.merge(null, player([one('a'), one('b')], 'Ana'), player([one('a', { sent: true }), one('c', { day: 6 })]));
  assert.deepEqual([...out.challenges].map(({ id, sent }) => [id[0], sent]), [['a', true], ['b', false], ['c', false]]);
  assert.equal(out.name, 'Ana');
});
