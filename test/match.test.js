const { test } = require('node:test');
const assert = require('node:assert/strict');
const { QUESTIONS, Matcher } = require('../tools/load.js');

Matcher.learnWords(QUESTIONS);

const all = QUESTIONS.flatMap((category) => category.questions);
const byId = Object.fromEntries(all.map((question) => [question.id, question]));

const CYRILLIC = {
  lj: 'љ', nj: 'њ', dž: 'џ', a: 'а', b: 'б', v: 'в', g: 'г', d: 'д', đ: 'ђ', e: 'е', ž: 'ж', z: 'з', i: 'и', j: 'ј',
  k: 'к', l: 'л', m: 'м', n: 'н', o: 'о', p: 'п', r: 'р', s: 'с', t: 'т', ć: 'ћ', u: 'у', f: 'ф', h: 'х', c: 'ц', č: 'ч', š: 'ш',
};
const toCyrillic = (text) => text.toLowerCase().replace(/lj|nj|dž|[a-zčćđšž]/g, (letter) => CYRILLIC[letter] ?? letter);
const withoutMarks = (text) => text.replace(/đ/g, 'dj').replace(/Đ/g, 'Dj').normalize('NFD').replace(/[\u0300-\u036f]/g, '');

function expectAnswer(id, typed, label) {
  const result = Matcher.find(byId[id], typed);
  assert.equal(result.type, 'answer', `„${typed}” nije prepoznato (${result.type})`);
  assert.equal(result.answer.label, label, `„${typed}”`);
}

test('svaki odgovor se prepoznaje latinicom, ćirilicom, velikim slovima i bez kvačica', () => {
  for (const question of all) {
    for (const answer of Matcher.answersOf(question).answers) {
      for (const name of answer.names) {
        const ways = [name, name.toUpperCase(), withoutMarks(name), `  ${name}! `];
        if (!/[wxyq0-9&]/i.test(name)) ways.push(toCyrillic(name));
        for (const typed of ways) {
          const result = Matcher.find(question, typed);
          assert.equal(result.answer, answer, `${question.id}: „${typed}”`);
        }
      }
    }
  }
});

test('padeži, množina i umanjenice iste reči', () => {
  expectAnswer('gubi-se', 'ključeve', 'ključevi');
  expectAnswer('gubi-se', 'čarapu', 'čarape');
  expectAnswer('uniforma', 'policajci', 'policajac');
  expectAnswer('uniforma', 'vojnici', 'vojnik');
  expectAnswer('voce', 'jabuke', 'jabuka');
  expectAnswer('sto-leti', 'ptice', 'ptica');
  expectAnswer('strah', 'osu', 'osa');
});

test('glagoli u različitim oblicima', () => {
  expectAnswer('kucni-posao', 'peglati', 'peglanje');
  expectAnswer('kucni-posao', 'usisavam', 'usisavanje');
  expectAnswer('sef-nije-tu', 'spavati', 'spavaju');
  expectAnswer('kad-izgube', 'psuje', 'psuju');
});

test('ijekavica', () => {
  expectAnswer('dorucak', 'mlijeko', 'mleko');
  expectAnswer('pada-s-neba', 'snijeg', 'sneg');
  expectAnswer('sumska-zivotinja', 'medvjed', 'medved');
  expectAnswer('domaci-bend', 'belo dugme', 'Bijelo dugme');
});

test('omaške u kucanju', () => {
  expectAnswer('uz-film', 'kokcie', 'kokice');
  expectAnswer('pekara', 'krosan', 'kroasan');
  expectAnswer('kupatilo', 'veš mšaina', 'veš mašina');
  expectAnswer('marka-auta', 'mercdes', 'Mercedes');
});

test('poznata reč se ne tumači kao omaška', () => {
  assert.equal(Matcher.find(byId.dorucak, 'salata').type, 'unknown'); // nije „salama”
  assert.equal(Matcher.find(byId.letovanje, 'Grocka').type, 'unknown'); // nije „Grčka”
});

test('deo naziva i reč viška', () => {
  expectAnswer('domaci-film', 'beli mačor', 'Crna mačka, beli mačor');
  expectAnswer('domaci-film', 'ko to tamo', 'Ko to tamo peva');
  expectAnswer('drustvena-igra', 'čoveče ne ljuti se', 'Ne ljuti se, čoveče');
  expectAnswer('uz-film', 'velike kokice sa puterom', 'kokice');
  expectAnswer('stajanje-na-putu', 'da popijemo kafu', 'kafa');
});

test('nabrajanje ne pomaže: računa se prvi odgovor', () => {
  expectAnswer('voce', 'dunja jabuka šljiva', 'dunja');
  expectAnswer('riba', 'mrena, šaran, som', 'mrena');
});

test('ono što ne ide uz pitanje odbija se uz objašnjenje', () => {
  for (const [id, typed] of [['riba', 'kitovi'], ['letovanje', 'halkidiki'], ['glavni-grad', 'milano'], ['superheroj', 'džoker'], ['voce', 'banane']]) {
    const result = Matcher.find(byId[id], typed);
    assert.equal(result.type, 'wrong', `${id}: „${typed}”`);
    assert.ok(result.reason.endsWith('.'));
  }
});

test('nejasno, nepoznato i prazno', () => {
  assert.equal(Matcher.find(byId['domaci-film'], 'otpisani povratak').type, 'answer');
  assert.equal(Matcher.find(byId.dorucak, 'asdfgh').type, 'unknown');
  assert.equal(Matcher.find(byId.dorucak, '   ').type, 'empty');
  assert.equal(Matcher.find(byId.dorucak, '!?').type, 'empty');
});
