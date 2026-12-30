const { test } = require('node:test');
const assert = require('node:assert/strict');
const { Garage, Rules, Store, Sprites } = require('../tools/load.js');

const plain = (value) => JSON.parse(JSON.stringify(value));
const fresh = () => Store.read('');
const shelf = (id) => Garage.SHELVES.find((one) => one.id === id);
const ware = (id) => Garage.SHELVES.flatMap((one) => one.items).find((item) => item.id === id);
const drawing = (canvas) => Buffer.from(canvas.pixels).toString('base64');
const allDifferent = (list) => new Set(list).size === list.length;
const colors = ({ pixels }) => new Set(Buffer.from(pixels).toString('hex').match(/.{8}/g).map((pixel) => `#${pixel.slice(0, 6)}`));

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

test('kockica farbe pokazuje svaku boju koju auto dobije', () => {
  for (const item of shelf('paint').items) {
    const cube = colors(Sprites.icon('paint', item));
    for (const [, body] of Array.isArray(item.tones[0]) ? item.tones : [item.tones]) assert.ok(cube.has(body), `${item.id}: ${body}`);
    if (item.tones[4]) assert.ok(cube.has(item.tones[4]), `${item.id}: sjaj`);
  }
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
  const data = { ...fresh(), coins: ware('golf1').price };
  assert.equal(Garage.look(data).car.id, 'jugo');
  assert.equal(shelf('car').items[1].id, 'golf1');
  assert.equal(Garage.buy(data, shelf('car'), ware('golf1')), true);
  assert.equal(Garage.look(data).car.id, 'golf1');
  assert.equal(data.coins, 0);
  Garage.use(data, shelf('car'), ware('jugo'));
  assert.equal(Garage.look(data).car.id, 'jugo', 'na jugića se uvek može nazad');
});

test('tekstovi pominju auto koji se vozi', () => {
  const data = { ...fresh(), coins: ware('golf1').price };
  assert.equal(Garage.withCar(data, 'Ovde {auto} obično prokuva.'), 'Ovde jugić obično prokuva.');
  assert.equal(Garage.withCar(data, '{Auto} je zakašljao i stao.'), 'Jugić je zakašljao i stao.');
  Garage.buy(data, shelf('car'), ware('golf1'));
  assert.equal(Garage.withCar(data, '{Auto} je zakašljao i stao.'), 'Golf je zakašljao i stao.');
  for (const { name, note } of Rules.ZONES) assert.doesNotMatch(Garage.withCar(data, note), /[{}]/, name);
  for (const { id, nick } of shelf('car').items) assert.match(nick, /^\p{Ll}/u, id);
});

test('svakih 10 poena je jedan coin', () => {
  const data = fresh();
  assert.equal(Garage.earn(data, 0), 0);
  assert.equal(Garage.earn(data, 9), 0);
  assert.equal(Garage.earn(data, 448), 44);
  assert.equal(Garage.earn(data, 700), 70);
  assert.equal(data.coins, 114);
});

test('svaki sedmi dan niza donosi nagradu, i to samo jednom', () => {
  const data = fresh();
  for (let day = 1; day <= 14; day++) {
    assert.equal(Store.saveDaily(data, day, [], false), 0); // nezavršen let
    assert.equal(Store.saveDaily(data, day, [], true), day % 7 ? 0 : 20, `dan ${day}`);
    assert.equal(Store.saveDaily(data, day, [], true), 0);
  }
  assert.equal(data.coins, 40);
  for (let day = 16; day <= 21; day++) Store.saveDaily(data, day, [], true); // preskočen dan vraća na početak
  assert.equal(data.coins, 40);
  Store.saveDaily(data, 22, [], true);
  assert.equal(data.coins, 60);
});

test('do nagrade se odbrojava od 7 do 1', () => {
  assert.deepEqual([0, 1, 6, 7, 8, 13].map(Garage.untilReward), [7, 6, 1, 7, 6, 1]);
});

test('cene: ništa se ne kupi posle jednog leta, a ni najskuplje ne traži previše', () => {
  const flight = Garage.earn(fresh(), 340); // toliko poena ima prosečan let
  const paid = Garage.SHELVES.flatMap(({ items }) => items.filter((item) => item.price));
  for (const { name, price } of paid) {
    assert.ok(price > Garage.earn(fresh(), 700), `${name}: dovoljan je jedan savršen let`);
    assert.ok(price / flight <= 15, `${name}: traži više od 15 prosečnih letova`);
    assert.equal(price % 10, 0, `${name}: cena nije okrugla`);
  }
});

test('kupovina skida cenu jednom i odmah stavlja robu na auto', () => {
  const data = { ...fresh(), coins: 230 };
  assert.equal(Garage.buy(data, shelf('paint'), ware('zelena')), true);
  assert.equal(data.coins, 130);
  assert.equal(Garage.look(data).paint.id, 'zelena');
  assert.equal(Garage.buy(data, shelf('paint'), ware('zelena')), false, 'već kupljeno');
  assert.equal(data.coins, 130);
});

test('bez dovoljno coins nema kupovine', () => {
  const data = { ...fresh(), coins: ware('bela').price - 1 };
  assert.equal(Garage.buy(data, shelf('paint'), ware('bela')), false);
  assert.equal(data.coins, ware('bela').price - 1);
  assert.deepEqual(plain(data.owned), []);
  Garage.use(data, shelf('paint'), ware('bela'));
  assert.equal(Garage.look(data).paint.id, 'crvena', 'nekupljeno ne može na auto');
});

test('na auto se vraća i ono što je besplatno', () => {
  const data = { ...fresh(), coins: ware('srca').price };
  Garage.buy(data, shelf('balloons'), ware('srca'));
  Garage.use(data, shelf('balloons'), ware('obicni'));
  assert.equal(Garage.look(data).balloons.id, 'obicni');
  assert.ok(Garage.owns(data, ware('srca')));
});

test('garaža preživi čuvanje i čitanje', () => {
  const data = { ...fresh(), coins: 1000 };
  Garage.buy(data, shelf('smoke'), ware('duga'));
  const back = Store.read(JSON.stringify(data));
  assert.equal(back.coins, 1000 - ware('duga').price);
  assert.deepEqual(plain(back.owned), ['duga']);
  assert.equal(Garage.look(back).smoke.id, 'duga');
});

test('pokvaren zapis garaže ne obara igru', () => {
  for (const broken of [{ coins: -5, owned: 'sve', using: 7 }, { coins: 'mnogo', money: -300 }, { coins: 1.5, owned: [null, 3, 'bela', 'bela'], using: { paint: 'nema je', smoke: 5 } }]) {
    const data = Store.read(JSON.stringify(broken));
    assert.ok(Number.isInteger(data.coins) && data.coins >= 0);
    assert.ok(data.owned.length <= 1);
    assert.deepEqual(plain(Object.values(Garage.look(data)).map((item) => item.id)), ['jugo', 'crvena', 'obicni', 'obican']);
  }
});

test('stari dinari postaju coins, a kupljeno ostaje kupljeno', () => {
  const data = Store.read(JSON.stringify({ best: { daily: 0, classic: 700, endless: 0 }, money: 21050, owned: ['plava'], using: { paint: 'plava' } }));
  assert.equal(data.coins, 210);
  assert.equal(Garage.look(data).paint.id, 'plava');
  const again = Store.read(JSON.stringify(data));
  assert.equal(again.coins, 210, 'menja se samo jednom');
  assert.ok(!('money' in again));
});

test('ko je igrao pre garaže, dobija coins za svoje rekorde, ali samo jednom', () => {
  const old = JSON.stringify({ best: { daily: 400, classic: 700, endless: 2500 }, recent: [], sound: true });
  const data = Store.read(old);
  assert.equal(data.coins, 40 + 70 + 250);
  data.coins = 0; // sve je potrošio
  assert.equal(Store.read(JSON.stringify(data)).coins, 0);
});
