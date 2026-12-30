// Čuva spisak pitanja od omaški. Pokreni posle svake izmene: node --test
const { test } = require('node:test');
const assert = require('node:assert/strict');
const { QUESTIONS, Matcher } = require('../tools/load.js');

const all = QUESTIONS.flatMap((category) => category.questions);

test('bar sedam kategorija, u svakoj bar deset pitanja', () => {
  assert.ok(QUESTIONS.length >= 7);
  for (const category of QUESTIONS) {
    assert.ok(category.name && /^#[0-9a-f]{6}$/.test(category.color), `${category.id}: ime i boja`);
    assert.ok(category.questions.length >= 10, `${category.id}: ${category.questions.length} pitanja`);
  }
});

test('id i tekst pitanja se ne ponavljaju', () => {
  assert.equal(new Set(all.map((q) => q.id)).size, all.length);
  assert.equal(new Set(all.map((q) => q.text)).size, all.length);
});

for (const question of all) {
  test(`pitanje „${question.id}”`, () => {
    assert.match(question.text, /^Navedi .+\.$/);
    assert.equal(question.top.length, 9, 'na tabli mora da bude tačno 9 odgovora');

    const raw = [question.text, ...question.top, question.mid, question.low, ...(question.wrong ?? []).flat()].join(' ');
    assert.doesNotMatch(raw, /[\u0400-\u04FF]/, 'zalutalo ćirilično slovo');
    assert.doesNotMatch(raw, /\.\.|\|\s*[|;]|;\s*;/, 'višak tačaka ili praznih odgovora');

    // Isti naziv ne sme da stoji kod dva različita odgovora.
    const owners = new Map();
    for (const entry of Matcher.answersOf(question).entries) {
      const owner = entry.answer?.label ?? `odbija se: ${entry.reason}`;
      assert.ok(!owners.has(entry.exact) || owners.get(entry.exact) === owner,
        `„${entry.exact}” stoji i kod „${owners.get(entry.exact)}” i kod „${owner}”`);
      owners.set(entry.exact, owner);
    }
  });
}
