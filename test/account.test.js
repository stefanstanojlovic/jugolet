const { test } = require('node:test');
const assert = require('node:assert/strict');
const { Account, Store } = require('../tools/load.js');

const plain = (value) => JSON.parse(JSON.stringify(value));
const player = (changes = {}) => Store.read(JSON.stringify({ ...plain(Store.read(null)), ...changes }));
const later = (ms = 0) => new Promise((done) => setTimeout(done, ms));

// Server u memoriji, za jednog igrača
function server() {
  return { saved: null, writes: 0 };
}

function device(shared, data = player(), uid = 'ana') {
  const one = { data, disk: null, fail: null, during: null };
  let tell;
  one.account = Account.create({
    data, delay: 1, changed: () => {},
    save: () => { one.disk = JSON.stringify(data); },
    cloud: {
      load: async (onUser) => { tell = onUser; tell(null); },
      signIn: async () => tell({ uid, name: uid }),
      signOut: async () => tell(null),
      confirm: async () => {},
      remove: async () => { shared.saved = null; tell(null); },
      sync: async (_, step) => {
        if (one.fail === 'before') throw new Error('nema veze');
        let next;
        for (let seen = -1; seen !== shared.writes;) { // kao Firebase: ako je neko drugi upisao, kreće iznova
          seen = shared.writes;
          next = step(plain(shared.saved));
          await later();
        }
        one.during?.();
        if (next) { shared.saved = plain(next); shared.writes++; }
        if (one.fail === 'after') throw new Error('odgovor nije stigao');
      },
    },
  });
  one.login = async () => { await one.account.open(); await one.account.signIn(); return one.account.sync(); };
  // Sačeka i slanje koje je već krenulo, pa pošalje i ono što je stiglo posle
  one.settle = async () => { do await one.account.sync(); while (one.account.dirty); };
  return one;
}
const onServer = (shared) => Store.read(shared.saved.data);

test('prva prijava prenosi napredak na nalog', async () => {
  const shared = server();
  const one = device(shared, player({ coins: 120, owned: ['plava'], best: { daily: 300, classic: 400, endless: 0 } }));
  await one.login();
  assert.equal(onServer(shared).coins, 120);
  assert.deepEqual([...onServer(shared).owned], ['plava']);
  assert.equal(one.data.coins, 120);
  assert.equal(one.account.state, 'saved');
});

test('ponovljeno slanje ništa ne sabira i ne piše', async () => {
  const shared = server();
  const one = device(shared, player({ coins: 120 }));
  await one.login();
  const { writes } = shared;
  for (let i = 0; i < 3; i++) await one.account.sync();
  assert.equal(one.data.coins, 120);
  assert.equal(shared.writes, writes);
});

test('dva uređaja se sabiraju, i svaki vidi isto', async () => {
  const shared = server();
  const one = device(shared, player({ coins: 100 }));
  const two = device(shared, player({ coins: 30 }));
  await one.login();
  await two.login();
  assert.equal(two.data.coins, 130);
  one.data.coins += 10;
  two.data.coins -= 80;
  two.data.owned.push('plava');
  await one.settle();
  await two.settle();
  await one.settle();
  assert.equal(one.data.coins, 60);
  assert.equal(two.data.coins, 60);
  assert.deepEqual([...one.data.owned], ['plava']);
});

test('dva uređaja mogu da šalju u istom trenutku', async () => {
  const shared = server();
  const [one, two] = [device(shared), device(shared)];
  await one.login();
  await two.login();
  one.data.coins += 10;
  two.data.coins += 5;
  await Promise.all([one.settle(), two.settle()]);
  await Promise.all([one.settle(), two.settle()]);
  assert.equal(onServer(shared).coins, 15);
  assert.equal(one.data.coins, 15);
  assert.equal(two.data.coins, 15);
});

test('kad upis stigne a odgovor ne, ništa se ne sabira dvaput', async () => {
  const shared = server();
  const one = device(shared, player({ coins: 100 }));
  await one.login();
  one.data.coins += 50;
  one.fail = 'after';
  assert.equal(await one.account.sync(), false);
  assert.equal(onServer(shared).coins, 150);
  one.data.coins += 5;

  // stranica je zatvorena i otvorena ponovo
  const again = device(shared, Store.read(JSON.stringify(one.data)));
  await again.login();
  assert.equal(again.data.coins, 155);
  assert.equal(onServer(shared).coins, 155);
});

test('isto važi i za prvo slanje', async () => {
  const shared = server();
  const one = device(shared, player({ coins: 100 }));
  one.fail = 'after';
  await one.login();
  one.fail = null;
  await one.account.sync();
  assert.equal(one.data.coins, 100);
  assert.equal(onServer(shared).coins, 100);
});

test('ono što se osvoji dok slanje traje ne nestaje', async () => {
  const shared = server();
  const one = device(shared, player({ coins: 100 }));
  one.during = () => { one.data.coins += 7; one.during = null; };
  await one.login();
  assert.equal(one.data.coins, 107);
  for (let i = 0; i < 300 && onServer(shared).coins !== 107; i++) await later(10); // drugo slanje kreće samo
  assert.equal(onServer(shared).coins, 107);
});

test('odjava prvo sačuva sve, a bez veze se ne odjavljuje', async () => {
  const shared = server();
  const one = device(shared, player({ coins: 100 }));
  await one.login();
  one.data.coins += 20;
  one.fail = 'before';
  assert.equal(await one.account.signOut(), false);
  assert.equal(one.data.coins, 120);
  one.fail = null;
  assert.equal(await one.account.signOut(), true);
  assert.equal(one.data.coins, 0);
  assert.equal(onServer(shared).coins, 120);
  await one.login();
  assert.equal(one.data.coins, 120);
});

test('napredak jednog naloga ne prelazi na drugi', async () => {
  const [hers, his] = [server(), server()];
  const one = device(hers, player({ coins: 100 }));
  await one.login();
  const two = device(his, Store.read(JSON.stringify(one.data)), 'marko');
  await two.login();
  assert.equal(two.data.coins, 0);
});

test('posle brisanja napredak ostaje na uređaju, a drugi uređaj ga ne vraća na server', async () => {
  const shared = server();
  const [one, two] = [device(shared, player({ coins: 100 })), device(shared)];
  await one.login();
  await two.login();
  await one.account.remove();
  assert.equal(shared.saved, null);
  assert.equal(one.data.coins, 100);
  await two.account.sync();
  assert.equal(shared.saved, null);
  assert.equal(two.account.state, 'out');
  assert.equal(two.data.coins, 100);
});

test('spaja rekorde, niz, dnevni let, zadatke i statistiku', () => {
  const stats = (count) => ({ ...plain(Store.read(null)).stats, flights: { daily: 0, classic: count, endless: 0 }, categories: { hrana: { count, points: count * 10 } } });
  const base = player({ stats: stats(2) });
  const remote = player({ best: { daily: 1, classic: 9, endless: 0 }, streak: { days: 5, last: 10 }, stats: stats(5), tasks: { day: 11, values: { a: 3, b: 1 } }, daily: { number: 11, answers: [{ id: 'x', points: 4 }], finished: false }, using: { paint: 'plava' } });
  const local = player({ best: { daily: 4, classic: 2, endless: 0 }, streak: { days: 1, last: 11 }, stats: stats(3), tasks: { day: 11, values: { a: 3, b: 2 } }, daily: { number: 11, answers: [], finished: true } });
  const out = plain(Account.merge(base, remote, local));
  assert.deepEqual(out.best, { daily: 4, classic: 9, endless: 0 });
  assert.deepEqual(out.streak, { days: 6, last: 11 });
  assert.equal(out.stats.longest, 6);
  assert.equal(out.stats.flights.classic, 6);
  assert.deepEqual(out.stats.categories.hrana, { count: 6, points: 60 });
  assert.deepEqual(out.tasks.values, { a: 3, b: 2 });
  assert.equal(out.daily.finished, true);
  assert.equal(out.using.paint, 'plava');
});

test('zapis o nalogu preživi čuvanje, a pokvaren se odbacuje', () => {
  const link = { uid: 'ana', base: player({ coins: 5 }), pending: { op: 'x', before: player({ coins: 6 }) } };
  const data = Store.read(JSON.stringify({ ...player(), cloud: link }));
  assert.equal(data.cloud.base.coins, 5);
  assert.equal(data.cloud.pending.before.coins, 6);
  assert.equal(Store.read('{"coins":1,"cloud":{"uid":5}}').cloud, null);
});
