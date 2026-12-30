const { test } = require('node:test');
const assert = require('node:assert/strict');
const { QUESTIONS, Matcher, Rules, Session, Store } = require('../tools/load.js');

const best = (session) => Matcher.board(Session.current(session).question)[0].label;
const daily = (answers) => Session.create({ mode: 'daily', number: 1, items: Rules.dailySet(QUESTIONS, 1), answers });
const endless = () => Session.create({ mode: 'endless', items: Rules.endlessQueue(QUESTIONS) });

test('savršen dnevni let: sedam puta 100 poena i 14 km', () => {
  const session = daily();
  let outcome;
  for (let i = 0; i < 7; i++) {
    const { accept } = Session.judge(session, best(session));
    assert.equal(accept.points, 100);
    outcome = Session.answer(session, accept);
    assert.equal(outcome.over, i === 6);
  }
  assert.equal(session.points, 700);
  assert.equal(outcome.to, 14000);
  assert.equal(Session.current(session), null);
});

test('prekinut dnevni let se nastavlja od istog pitanja', () => {
  const first = daily();
  Session.answer(first, Session.judge(first, best(first)).accept);
  Session.answer(first);
  const second = daily(JSON.parse(JSON.stringify(first.answers)));
  assert.equal(second.points, 100);
  assert.equal(Session.current(second).question.id, Session.current(first).question.id);
});

test('nepoznat odgovor se prvo odbije, a ponovljen vredi 4 poena', () => {
  const session = daily();
  assert.match(Session.judge(session, 'qwertyuiop').refuse, /nema na spisku/);
  assert.match(Session.judge(session, 'zxcvbnm').refuse, /nema na spisku/); // drugi tekst, ispočetka
  const { accept } = Session.judge(session, ' ZXCVBNM ');
  assert.equal(accept.points, 4);
  assert.equal(accept.label, 'ZXCVBNM');
  Session.answer(session, accept);
  assert.ok(Session.judge(session, 'zxcvbnm').refuse); // na novom pitanju opet pita
});

test('u beskrajnom letu nepoznat odgovor ne prolazi ni iz drugog puta', () => {
  const session = endless();
  assert.ok(Session.judge(session, 'qwertyuiop').refuse);
  assert.ok(Session.judge(session, 'qwertyuiop').refuse);
});

test('neprepoznati odgovori se pamte za prijavu, bez ponavljanja', () => {
  const session = daily();
  assert.equal(Session.judge(session, 'qwertyuiop').unknown, true);
  for (const text of ['qwertyuiop', ' zxcvbnm ', 'ZXCVBNM']) Session.remember(session, text);
  Session.answer(session, { label: 'zxcvbnm', points: 4, place: null });
  assert.deepEqual([...Session.unrecognized(session.answers[0])], ['qwertyuiop', 'zxcvbnm']);

  Session.answer(session, { label: 'x', points: 64, place: 2 }); // novo pitanje kreće od nule
  assert.equal('missed' in session.answers[1], false);
  assert.equal(Session.unrecognized(session.answers[1]).length, 0);

  // prežive čuvanje, a pokvaren zapis ne smeta
  const again = daily(JSON.parse(JSON.stringify(session.answers)));
  assert.equal(Session.unrecognized(again.answers[0]).length, 2);
  assert.equal(Session.unrecognized({ id: 'x', points: 0, missed: 'abc' }).length, 0);
  assert.equal(Session.unrecognized({ id: 'x', points: 0, missed: [null, 5] }).length, 0);
});

test('prazno polje traži odgovor', () => {
  assert.match(Session.judge(daily(), '  ').refuse, /preskoči/);
});

test('beskrajni let: promašaj buši balon, 100 poena ga vraća, treći promašaj je kraj', () => {
  const session = endless();
  assert.equal(Session.answer(session).popped, true);
  assert.equal(session.lives, 2);
  assert.equal(Session.answer(session, { label: 'x', points: 64, place: 2 }).restored, false);
  assert.equal(Session.answer(session, { label: 'x', points: 100, place: 1 }).restored, true);
  assert.equal(session.lives, 3);
  assert.equal(Session.answer(session, { label: 'x', points: 100, place: 1 }).restored, false); // više od tri ne može
  Session.answer(session);
  Session.answer(session);
  assert.equal(Session.answer(session).over, true);
});

test('beskrajni let se završava na Mesecu', () => {
  const session = endless();
  let outcome;
  for (let i = 0; i < 25; i++) outcome = Session.answer(session, { label: 'x', points: 100, place: 1 });
  assert.equal(outcome.over, true);
  assert.equal(outcome.to, 384400000);
});

test('u dnevnom letu promašaj ne buši balone', () => {
  assert.equal(Session.answer(daily()).popped, false);
});

test('niz raste dan za danom, a prekida se kad se dan preskoči', () => {
  const data = Store.read(null);
  Store.saveDaily(data, 5, [], false);
  assert.equal(Store.streakOn(data, 5), 0); // nezavršen let se ne računa
  Store.saveDaily(data, 5, [], true);
  Store.saveDaily(data, 5, [], true);
  assert.equal(Store.streakOn(data, 5), 1);
  Store.saveDaily(data, 6, [], true);
  assert.equal(Store.streakOn(data, 6), 2);
  assert.equal(Store.streakOn(data, 7), 2); // sutradan još može da se nastavi
  assert.equal(Store.streakOn(data, 8), 0);
  Store.saveDaily(data, 8, [], true);
  assert.equal(Store.streakOn(data, 8), 1);
});

test('rekord se menja samo kad je bolji', () => {
  const data = Store.read(null);
  assert.equal(Store.saveBest(data, 'classic', 300), true);
  assert.equal(Store.saveBest(data, 'classic', 300), false);
  assert.equal(Store.saveBest(data, 'classic', 200), false);
  assert.equal(data.best.classic, 300);
});

test('pokvaren zapis ne obara igru', () => {
  for (const text of [null, '', 'nije json', '5', '[]', '{"best":{"daily":"x"},"daily":{"number":1,"answers":[{}]},"recent":7,"streak":null}']) {
    const data = Store.read(text);
    assert.equal(data.best.daily, 0);
    assert.equal(data.daily, null);
    assert.equal(data.recent.length, 0);
    assert.equal(data.sound, true);
  }
});

test('najduži niz ostaje i kad se niz prekine', () => {
  const data = Store.read('{"streak":{"days":4,"last":4}}'); // zapis stariji od statistike
  assert.equal(data.stats.longest, 4);
  Store.saveDaily(data, 5, [], true);
  Store.saveDaily(data, 9, [], true);
  assert.equal(data.streak.days, 1);
  assert.equal(data.stats.longest, 5);
});

test('isključene kategorije se pamte, a pokvaren spisak ne smeta', () => {
  assert.deepEqual([...Store.read('{"skipped":["sport",5,"sport",null]}').skipped], ['sport']);
  assert.deepEqual([...Store.read('{"skipped":"sve"}').skipped], []);
});

test('zapis preživi čuvanje i čitanje', () => {
  const data = Store.read(null);
  Store.saveBest(data, 'endless', 900);
  Store.saveDaily(data, 3, [{ id: 'dorucak', points: 100, label: 'jaja', place: 1 }], true);
  Store.saveRecent(data, ['dorucak', 'voce']);
  assert.deepEqual(JSON.parse(JSON.stringify(Store.read(JSON.stringify(data)))), JSON.parse(JSON.stringify(data)));
});
