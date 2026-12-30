const { test } = require('node:test');
const assert = require('node:assert/strict');
const { Garage, Rules, Store, Sprites } = require('../tools/load.js');

const plain = (value) => JSON.parse(JSON.stringify(value));
const fresh = () => Store.read('');
const shelf = (id) => Garage.SHELVES.find((one) => one.id === id);
const ware = (id) => Garage.SHELVES.flatMap((one) => one.items).find((item) => item.id === id);
const drawing = (canvas) => Buffer.from(canvas.pixels).toString('base64');
const allDifferent = (list) => new Set(list).size === list.length;

test('na svakoj polici je tačno jedan besplatan komad i stoji prvi, a cene rastu', () => {
  for (const { id, items } of Garage.SHELVES) {
    assert.deepEqual(plain(items.flatMap((item, i) => (item.price ? [] : [i]))), [0], id);
    for (let i = 1; i < items.length; i++) assert.ok(items[i].price >= items[i - 1].price, `${id}: ${items[i].name}`);
    for (const item of items) assert.ok(item.name && item.note && Number.isInteger(item.price), `${id}: ${item.id}`);
    for (const item of items) assert.ok(item.note.length <= 34, `${id}: poruka „${item.note}” ne staje u jedan red na malom telefonu`);
  }
});

test('id robe se ne ponavlja ni na različitim policama', () => {
  const ids = Garage.SHELVES.flatMap(({ items }) => items.map((item) => item.id));
  assert.equal(new Set(ids).size, ids.length);
});

test('svaki komad ima svoj crtež, različit od ostalih na polici', () => {
  const look = Garage.look(fresh());
  for (const { id, items } of Garage.SHELVES) assert.ok(allDifferent(items.map((item) => drawing(Sprites.icon(id, item, look)))), id);
  assert.ok(allDifferent(shelf('balloons').items.map((item) => drawing(Sprites.balloon('#3fb4ff', 7, item).canvas))));
});

test('svaki model je nacrtan, stoji na točkovima i može da se ofarba u svaku boju', () => {
  assert.deepEqual(Object.keys(Sprites.cars).sort(), plain(shelf('car').items.map(({ id }) => id)).sort());
  for (const [id, car] of Object.entries(Sprites.cars)) {
    for (const [x, y] of car.wheels) assert.ok(x >= 0 && x + 11 <= car.width && y + 10 === car.bottom, `${id}: točkovi`);
    for (const point of ['roof', 'exhaust', 'hood', 'lamp']) {
      const [x, y] = car[point];
      assert.ok(x >= 0 && x < car.width && y >= 0 && y < car.height, `${id}: ${point}`);
    }
    assert.ok(allDifferent(shelf('paint').items.map(({ tones }) => drawing(Sprites.carBody(car, tones, false)))), id);
  }
});

test('početni auto je jugo, a prvi skin je Golf 1', () => {
  const data = { ...fresh(), money: ware('golf1').price };
  assert.equal(Garage.look(data).car.id, 'jugo');
  assert.equal(shelf('car').items[1].id, 'golf1');
  assert.equal(Garage.buy(data, shelf('car'), ware('golf1')), true);
  assert.equal(Garage.look(data).car.id, 'golf1');
  assert.equal(data.money, 0);
  Garage.use(data, shelf('car'), ware('jugo'));
  assert.equal(Garage.look(data).car.id, 'jugo', 'na jugića se uvek može nazad');
});

test('tekstovi pominju auto koji se vozi', () => {
  const data = { ...fresh(), money: ware('golf1').price };
  assert.equal(Garage.withCar(data, 'Ovde {auto} obično prokuva.'), 'Ovde jugić obično prokuva.');
  assert.equal(Garage.withCar(data, '{Auto} je zakašljao i stao.'), 'Jugić je zakašljao i stao.');
  Garage.buy(data, shelf('car'), ware('golf1'));
  assert.equal(Garage.withCar(data, '{Auto} je zakašljao i stao.'), 'Golf je zakašljao i stao.');
  for (const { name, note } of Rules.ZONES) assert.doesNotMatch(Garage.withCar(data, note), /[{}]/, name);
  for (const { id, nick } of shelf('car').items) assert.match(nick, /^\p{Ll}/u, id);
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
    assert.deepEqual(plain(Object.values(Garage.look(data)).map((item) => item.id)), ['jugo', 'crvena', 'obicni', 'obican']);
  }
});

test('ko je igrao pre garaže, dobija dinare za svoje rekorde, ali samo jednom', () => {
  const old = JSON.stringify({ best: { daily: 400, classic: 700, endless: 2500 }, recent: [], sound: true });
  const data = Store.read(old);
  assert.equal(data.money, 5000 + 14000 + 20000);
  data.money = 0; // sve je potrošio
  assert.equal(Store.read(JSON.stringify(data)).money, 0);
});
