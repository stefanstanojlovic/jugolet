const { test } = require('node:test');
const assert = require('node:assert/strict');
const { Garage, Rules, Store, Sprites } = require('../tools/load.js');

const plain = (value) => JSON.parse(JSON.stringify(value));
const fresh = () => Store.read('');
const shelf = (id) => Garage.SHELVES.find((one) => one.id === id);
const ware = (id) => Garage.SHELVES.flatMap((one) => one.items).find((item) => item.id === id);

test('na svakoj polici je tačno jedan besplatan komad i stoji prvi, a cene rastu', () => {
  for (const { id, items } of Garage.SHELVES) {
    assert.deepEqual(plain(items.flatMap((item, i) => (item.price ? [] : [i]))), [0], id);
    for (let i = 1; i < items.length; i++) assert.ok(items[i].price >= items[i - 1].price, `${id}: ${items[i].name}`);
    for (const item of items) assert.ok(item.name && item.note && Number.isInteger(item.price), `${id}: ${item.id}`);
  }
});

test('id robe se ne ponavlja ni na različitim policama', () => {
  const ids = Garage.SHELVES.flatMap(({ items }) => items.map((item) => item.id));
  assert.equal(new Set(ids).size, ids.length);
});

test('svaki komad ima svoj crtež, različit od ostalih na polici', () => {
  for (const { id, items } of Garage.SHELVES) {
    const drawn = items.map((item) => Buffer.from(Sprites.icon(id, item).pixels).toString('base64'));
    assert.equal(new Set(drawn).size, items.length, id);
  }
  for (const { id, tones } of shelf('paint').items) assert.ok(Sprites.golf1.body(tones, false).pixels.some(Boolean), id);
  const bunch = shelf('balloons').items.map((item) => Buffer.from(Sprites.balloon('#3fb4ff', 7, item).canvas.pixels).toString('base64'));
  assert.equal(new Set(bunch).size, bunch.length);
});

test('svaki metar je dinar, ali jedan let donosi najviše 20.000', () => {
  const data = fresh();
  assert.equal(Garage.earn(data, 8800), 8800);
  assert.equal(Garage.earn(data, 0), 0);
  assert.equal(Garage.earn(data, Rules.altitudeFor(700)), 14000);
  assert.equal(Garage.earn(data, Rules.altitudeFor(9999)), 20000);
  assert.equal(data.money, 42800);
});

test('kupovina skida cenu jednom i odmah stavlja robu na auto', () => {
  const data = { ...fresh(), money: 7000 };
  assert.equal(Garage.buy(data, shelf('paint'), ware('zelena')), true);
  assert.equal(data.money, 1000);
  assert.equal(Garage.look(data).paint.id, 'zelena');
  assert.equal(Garage.buy(data, shelf('paint'), ware('zelena')), false, 'već kupljeno');
  assert.equal(data.money, 1000);
});

test('bez dovoljno dinara nema kupovine', () => {
  const data = { ...fresh(), money: 3999 };
  assert.equal(Garage.buy(data, shelf('paint'), ware('bela')), false);
  assert.equal(data.money, 3999);
  assert.deepEqual(plain(data.owned), []);
  Garage.use(data, shelf('paint'), ware('bela'));
  assert.equal(Garage.look(data).paint.id, 'crvena', 'nekupljeno ne može na auto');
});

test('na auto se vraća i ono što je besplatno', () => {
  const data = { ...fresh(), money: 5000 };
  Garage.buy(data, shelf('balloons'), ware('srca'));
  Garage.use(data, shelf('balloons'), ware('obicni'));
  assert.equal(Garage.look(data).balloons.id, 'obicni');
  assert.ok(Garage.owns(data, ware('srca')));
});

test('garaža preživi čuvanje i čitanje', () => {
  const data = { ...fresh(), money: 30000 };
  Garage.buy(data, shelf('smoke'), ware('duga'));
  const back = Store.read(JSON.stringify(data));
  assert.equal(back.money, 15000);
  assert.deepEqual(plain(back.owned), ['duga']);
  assert.equal(Garage.look(back).smoke.id, 'duga');
});

test('pokvaren zapis garaže ne obara igru', () => {
  for (const broken of [{ money: -5, owned: 'sve', using: 7 }, { money: 1.5, owned: [null, 3, 'bela', 'bela'], using: { paint: 'nema je', smoke: 5 } }]) {
    const data = Store.read(JSON.stringify(broken));
    assert.ok(Number.isInteger(data.money) && data.money >= 0);
    assert.ok(data.owned.length <= 1);
    assert.deepEqual(plain(Object.values(Garage.look(data)).map((item) => item.id)), ['crvena', 'obicni', 'obican']);
  }
});

test('ko je igrao pre garaže, dobija dinare za svoje rekorde, ali samo jednom', () => {
  const old = JSON.stringify({ best: { daily: 400, classic: 700, endless: 2500 }, recent: [], sound: true });
  const data = Store.read(old);
  assert.equal(data.money, 5000 + 14000 + 20000);
  data.money = 0; // sve je potrošio
  assert.equal(Store.read(JSON.stringify(data)).money, 0);
});
