const { test } = require('node:test');
const assert = require('node:assert/strict');
const { QUESTIONS, Rules } = require('../tools/load.js');

const plain = (value) => JSON.parse(JSON.stringify(value));

test('savršen let je 14 km, a visina uvek raste sa poenima', () => {
  assert.equal(Rules.altitudeFor(0), 0);
  assert.equal(Rules.altitudeFor(700), 14000);
  for (let points = 4; points <= 3000; points += 4) {
    assert.ok(Rules.altitudeFor(points) >= Rules.altitudeFor(points - 4), `${points} poena`);
  }
  assert.equal(Rules.altitudeFor(9999), 384400000);
});

test('zone idu redom i pokrivaju svaku visinu', () => {
  assert.equal(Rules.ZONES[Rules.zoneIndexFor(0)].name, 'Seoski put');
  assert.equal(Rules.ZONES[Rules.zoneIndexFor(8849)].name, 'Krov sveta');
  assert.equal(Rules.ZONES[Rules.zoneIndexFor(14000)].name, 'Stratosfera');
  const starts = plain(Rules.ZONES.map((zone) => zone.from));
  assert.deepEqual(starts, [...starts].sort((a, b) => a - b));
});

test('ispis visine', () => {
  assert.equal(Rules.formatAltitude(40), '40 m');
  assert.equal(Rules.formatAltitude(9888), '9.888 m');
  assert.equal(Rules.formatAltitude(14000), '14.000 m');
  assert.equal(Rules.formatAltitude(384400000), '384.400 km');
});

test('oblici reči uz broj', () => {
  assert.equal(Rules.plural(1, 'poen', 'poena', 'poena'), 'poen');
  assert.equal(Rules.plural(3, 'dan', 'dana', 'dana'), 'dana');
  assert.equal(Rules.plural(11, 'balon', 'balona', 'balona'), 'balona');
  assert.equal(Rules.plural(21, 'poen', 'poena', 'poena'), 'poen');
});

test('dnevni let: isti za sve, sedam pitanja iz sedam kategorija', () => {
  const set = Rules.dailySet(QUESTIONS, 1);
  assert.equal(set.length, 7);
  assert.equal(new Set(set.map((item) => item.category.id)).size, 7);
  assert.deepEqual(set.map((i) => i.question.id), Rules.dailySet(QUESTIONS, 1).map((i) => i.question.id));
});

test('dnevni let: deset dana bez ponavljanja, a ni posle isti komplet', () => {
  const ids = [];
  const sets = new Set();
  for (let day = 1; day <= 10; day++) ids.push(...Rules.dailySet(QUESTIONS, day).map((item) => item.question.id));
  assert.equal(new Set(ids).size, 70);
  for (let day = 1; day <= 70; day++) sets.add([...Rules.dailySet(QUESTIONS, day).map((item) => item.question.id)].sort().join());
  assert.equal(sets.size, 70);
});

test('kad ima više od sedam kategorija, let bira sedam, a na red dođu sve', () => {
  const many = Array.from({ length: 12 }, (_, c) => ({
    id: `k${c}`,
    questions: Array.from({ length: 10 }, (_, q) => ({ id: `k${c}-${q}` })),
  }));
  const seen = new Set();
  const asked = [];
  for (let day = 1; day <= 10; day++) {
    const set = Rules.dailySet(many, day);
    assert.equal(set.length, 7);
    assert.equal(new Set(set.map((item) => item.category.id)).size, 7);
    assert.deepEqual(plain(set), plain(Rules.dailySet(many, day)));
    for (const { category, question } of set) {
      seen.add(category.id);
      asked.push(question.id);
    }
  }
  assert.equal(seen.size, 12);
  assert.equal(new Set(asked).size, 70);

  const classic = Rules.classicSet(many);
  assert.equal(classic.length, 7);
  assert.equal(new Set(classic.map((item) => item.category.id)).size, 7);
});

test('broj dnevnog leta prati datum u Beogradu', () => {
  assert.equal(Rules.dailyNumber('2026-12-30'), 1);
  assert.equal(Rules.dailyNumber('2027-01-01'), 3);
  assert.equal(Rules.dailyNumber('2027-03-29'), 90); // preko letnjeg računanja vremena
  // 23:30 po Griniču je već sutra u Beogradu
  const late = Rules.belgradeNow(new Date('2026-12-30T23:30:00Z'));
  assert.equal(late.day, '2026-12-31');
  assert.equal(late.secondsToMidnight, 23.5 * 3600);
});

test('klasični let preskače nedavna pitanja', () => {
  const recent = QUESTIONS.flatMap((category) => category.questions.slice(0, 9).map((q) => q.id));
  const set = Rules.classicSet(QUESTIONS, recent);
  assert.equal(set.length, 7);
  assert.ok(set.every((item) => !recent.includes(item.question.id)));
});

test('klasični let sa malo kategorija ide u krug i ne ponavlja pitanja', () => {
  for (const count of [1, 2, 3, 6]) {
    const set = Rules.classicSet(QUESTIONS.slice(0, count));
    assert.equal(set.length, 7);
    assert.equal(new Set(set.map((item) => item.question.id)).size, 7);
    const uses = QUESTIONS.slice(0, count).map(({ id }) => set.filter((item) => item.category.id === id).length);
    assert.ok(Math.max(...uses) - Math.min(...uses) <= 1, `${count}: ${uses}`);
  }
});

test('kad u kategoriji nema dovoljno novih pitanja, vraćaju se najstarija', () => {
  const category = { ...QUESTIONS[0], questions: QUESTIONS[0].questions.slice(0, 10) };
  const ids = [...category.questions.map(({ id }) => id)];
  const set = Rules.classicSet([category], ids.slice(0, 7)).map((item) => item.question.id);
  assert.deepEqual([...set.slice(0, 3)].sort(), ids.slice(7, 10).sort());
  assert.deepEqual([...set.slice(3)], ids.slice(0, 4));
});

test('beskrajni let prođe kroz sva pitanja bez ponavljanja', () => {
  const queue = Rules.endlessQueue(QUESTIONS);
  const total = QUESTIONS.flatMap((category) => category.questions).length;
  assert.equal(queue.length, total);
  assert.equal(new Set(queue.map((item) => item.question.id)).size, total);
  assert.equal(new Set(queue.slice(0, 7).map((item) => item.category.id)).size, 7);
});

test('tekst za deljenje ne otkriva odgovore', () => {
  const answers = [100, 64, 32, 16, 8, 4, 0].map((points) => ({ points, label: 'tajna' }));
  const text = Rules.shareText({ mode: 'daily', number: 3, points: 224, answers, link: 'jugolet.rs' });
  assert.equal(text, 'Jugolet #3\n822 m, 224/700\nDolina\n🟩🟦🟨🟧🟥🟪⬜\njugolet.rs');
  assert.ok(!text.includes('tajna'));
});

test('prijava odgovora nosi pitanje, odgovor i id', () => {
  const question = { id: 'more', text: 'Navedi nešto što se nosi na more.' };
  assert.equal(Rules.reportText([{ question, text: 'ležaljka' }]),
    'Jugolet, ovo treba da važi:\n- Navedi nešto što se nosi na more. „ležaljka” [more]');
});

test('adresa se deli samo sa javnog linka', () => {
  const link = (address) => Rules.publicLink(new URL(address));
  assert.equal(link('https://jugolet.rs/'), 'jugolet.rs');
  assert.equal(link('https://www.jugolet.com/index.html'), 'jugolet.rs');
  assert.equal(link('https://neko.github.io/jugolet/'), 'https://neko.github.io/jugolet');
  assert.equal(link('https://neko.github.io/jugolet/index.html'), 'https://neko.github.io/jugolet');
  assert.equal(link('http://localhost:4173/'), '');
  assert.equal(link('https://nijejugolet.rs.example.com/'), '');
});
