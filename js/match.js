// Prepoznavanje odgovora.
//
// Igrač kuca slobodno: ćirilicom ili latinicom, sa kvačicama ili bez njih,
// u bilo kom padežu, sa omaškom ili sa rečju viška. Ovde se to svodi na isti
// oblik i traži na spisku odgovora za to pitanje, od najstrože provere ka
// najblažoj. Prva provera koja nešto nađe odlučuje.
const Matcher = (() => {
  const CYRILLIC = {
    а: 'a', б: 'b', в: 'v', г: 'g', д: 'd', ђ: 'd', е: 'e', ж: 'z', з: 'z', и: 'i',
    ј: 'j', к: 'k', л: 'l', љ: 'lj', м: 'm', н: 'n', њ: 'nj', о: 'o', п: 'p', р: 'r',
    с: 's', т: 't', ћ: 'c', у: 'u', ф: 'f', х: 'h', ц: 'c', ч: 'c', џ: 'dz', ш: 's',
  };

  // Rečce i predlozi koji ne menjaju značenje odgovora.
  const STOP_WORDS = new Set([
    'i', 'a', 'u', 'na', 'o', 'od', 'do', 'za', 'sa', 's', 'iz', 'po', 'pri', 'kod',
    'se', 'je', 'su', 'sam', 'si', 'da', 'te', 'ili', 'the', 'of', 'and',
    'neki', 'neka', 'neko', 'moj', 'moja', 'moje', 'svoj', 'svoje',
  ]);

  const NOUN_ENDINGS = ['ovima', 'evima', 'ovi', 'evi', 'ova', 'eva', 'ove', 'eve', 'om', 'em', 'a', 'e', 'i', 'o', 'u'];
  const VERB_ENDINGS = [
    'anje', 'enje', 'ati', 'iti', 'eti', 'uti', 'aju', 'uju', 'iju', 'amo', 'imo', 'emo',
    'ala', 'ali', 'ila', 'ili', 'ao', 'io', 'am', 'im', 'em', 'as', 'is', 'es', 'ju',
    'a', 'e', 'i', 'o', 'u',
  ];

  function normalize(text) {
    return String(text)
      .toLowerCase()
      .normalize('NFC')
      .replace(/[а-џ]/g, (letter) => CYRILLIC[letter] ?? letter)
      .replace(/đ/g, 'd')
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '') // č, ć, š, ž → c, c, s, z
      .replace(/dj/g, 'd') // „djurdjevak” je isto što i „đurđevak”
      .replace(/w/g, 'v')
      .replace(/x/g, 'ks')
      .replace(/y/g, 'j')
      .replace(/q/g, 'k')
      .replace(/([a-z])\1+/g, '$1') // „pizza” i „piza”
      .replace(/([a-z])(\d)/g, '$1 $2')
      .replace(/(\d)([a-z])/g, '$1 $2')
      .replace(/[’'`]/g, '')
      .replace(/[^a-z0-9]+/g, ' ')
      .trim();
  }

  function words(normalized) {
    const all = normalized.split(' ').filter(Boolean);
    const kept = all.filter((word) => !STOP_WORDS.has(word));
    return kept.length ? kept : all;
  }

  function cut(word, endings) {
    if (word.length < 3 || /\d/.test(word)) return word;
    const shortest = word.length === 3 ? 2 : 3; // „osa” i „osu” → „os”
    const ending = endings.find((e) => word.endsWith(e) && word.length - e.length >= shortest);
    return ending ? word.slice(0, -ending.length) : word;
  }

  // Osnova reči: „ključevi” → „kljuk”, „policajci” i „policajac” → „policajk”.
  // Ne mora da liči na pravu reč, važno je da svi oblici daju isto.
  function stem(word) {
    let base = cut(word, NOUN_ENDINGS);
    if (base.length > 3) base = cut(base, NOUN_ENDINGS); // „parfem” i „parfemom”
    if (base.length >= 4) base = base.replace(/([^aeiou])a([cklmnrv])$/, '$1$2'); // nepostojano a
    if (base.length >= 3) base = base.replace(/c$/, 'k').replace(/h$/, 's'); // vojnik/vojnici, orah/orasi
    return base;
  }

  // Koren glagola: „spavaju”, „spavanje” i „spavati” → „spav”.
  const verbRoot = (word) => cut(word, VERB_ENDINGS);

  // „mlijeko” → „mleko”, „pjesma” → „pesma”
  const toEkavian = (word) => word.replace(/ije/g, 'e').replace(/je/g, 'e');

  const asKey = (list) => [...new Set(list)].sort().join(' ');

  function analyse(text) {
    const list = words(normalize(text));
    const stems = list.map(stem);
    return {
      exact: list.join(''),
      count: list.length,
      stems,
      stemKey: asKey(stems),
      ekavianKey: asKey(list.map((word) => stem(toEkavian(word)))),
      rootKey: asKey(list.map(verbRoot)),
    };
  }

  // Rastojanje između dve reči: broj ubačenih, izbačenih, zamenjenih
  // ili ispremeštanih slova.
  function distance(a, b, limit) {
    if (Math.abs(a.length - b.length) > limit) return limit + 1;
    let before = [];
    let previous = Array.from({ length: b.length + 1 }, (_, i) => i);
    for (let i = 1; i <= a.length; i++) {
      const row = [i];
      for (let j = 1; j <= b.length; j++) {
        const cost = a[i - 1] === b[j - 1] ? 0 : 1;
        row[j] = Math.min(previous[j] + 1, row[j - 1] + 1, previous[j - 1] + cost);
        if (i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) {
          row[j] = Math.min(row[j], before[j - 2] + 1);
        }
      }
      if (Math.min(...row) > limit) return limit + 1;
      before = previous;
      previous = row;
    }
    return previous[b.length];
  }

  function allowedTypos(length) {
    if (length < 5) return 0;
    return length < 9 ? 1 : 2;
  }

  // Sve što se zna o odgovorima jednog pitanja, izračunato jednom.
  const cache = new WeakMap();

  function answersOf(question) {
    if (!cache.has(question)) cache.set(question, buildAnswers(question));
    return cache.get(question);
  }

  function buildAnswers(question) {
    const answers = [];
    const add = (text, points, place) => {
      const names = text.split('|').map((name) => name.trim()).filter(Boolean);
      answers.push({ label: names[0], names, points, place });
    };
    question.top.forEach((text, i) => add(text, i === 0 ? 100 : i < 4 ? 64 : 32, i + 1));
    for (const [field, points] of [['mid', 16], ['low', 8]]) {
      for (const text of (question[field] ?? '').split(';')) if (text.trim()) add(text, points, null);
    }

    const entries = answers.flatMap((answer) => answer.names.map((name) => ({ answer, ...analyse(name) })));
    for (const [names, reason] of question.wrong ?? []) {
      for (const name of names.split('|')) entries.push({ reason, answer: null, ...analyse(name) });
    }
    return { answers, entries };
  }

  // Od više pogodaka bira se onaj koji igraču donosi najviše.
  function best(entries) {
    if (!entries.length) return null;
    const top = entries.reduce((a, b) => ((b.answer?.points ?? 0) > (a.answer?.points ?? 0) ? b : a));
    return top.answer ? { type: 'answer', answer: top.answer } : { type: 'wrong', reason: top.reason };
  }

  // Omaška u kucanju: „pačinke” → „palačinke”.
  function findTypo(entries, guess) {
    let closest = [];
    let closestDistance = Infinity;
    for (const entry of entries) {
      const limit = allowedTypos(Math.min(entry.exact.length, guess.exact.length));
      if (!limit || (limit === 1 && entry.exact[0] !== guess.exact[0])) continue;
      const d = distance(entry.exact, guess.exact, limit);
      if (d > limit || d > closestDistance) continue;
      if (d < closestDistance) closest = [];
      closestDistance = d;
      closest.push(entry);
    }
    return best(closest);
  }

  // Sve reči iz svih pitanja. „Salata” je poznata reč, pa kod pitanja o doručku
  // ne sme da prođe kao pogrešno otkucana „salama”.
  let known = null;

  function learnWords(categories) {
    known = new Set();
    for (const { questions } of categories) {
      for (const { top, mid, low, wrong = [] } of questions) {
        const all = [...top, mid, low, ...wrong.map(([names]) => names)].join(';');
        for (const name of all.split(/[;|]/)) known.add(words(normalize(name)).join(''));
      }
    }
  }

  // Vraća jedno od:
  //   { type: 'answer', answer }  odgovor je na spisku
  //   { type: 'wrong', reason }   odgovor ne ide uz pitanje, uz objašnjenje
  //   { type: 'vague' }           može da bude više različitih odgovora
  //   { type: 'unknown' }         nema ga na spisku
  //   { type: 'empty' }           ništa nije ukucano
  function find(question, input) {
    const guess = analyse(input);
    if (!guess.exact) return { type: 'empty' };
    const { entries } = answersOf(question);

    // 1. Isti odgovor, bez obzira na pismo, kvačice, padež i narečje.
    for (const key of ['exact', 'stemKey', 'ekavianKey', 'rootKey']) {
      const hit = best(entries.filter((entry) => entry[key] === guess[key]));
      if (hit) return hit;
    }

    // 2. Omaška u izrazu od više reči: „veš mšaina” → „veš mašina”.
    if (guess.count > 1) {
      const hit = findTypo(entries.filter((entry) => entry.count > 1), guess);
      if (hit) return hit;
    }

    // 3. Deo naziva: „beli mačor” → „Crna mačka, beli mačor”.
    const real = entries.filter((entry) => entry.answer);
    const partial = guess.stems.some((s) => s.length >= 3)
      ? real.filter((entry) => guess.stems.every((s) => entry.stems.includes(s)))
      : [];
    if (new Set(partial.map((entry) => entry.answer)).size === 1) return best(partial);

    // 4. Reč viška: „hladna limunada sa ledom” → „limunada”.
    //    Ako ih je više, računa se onaj koji je prvi napisan.
    const inside = entries.filter((entry) => entry.stems.every((s) => guess.stems.includes(s)));
    if (inside.length) {
      const startOf = (entry) => Math.min(...entry.stems.map((s) => guess.stems.indexOf(s)));
      const first = Math.min(...inside.map(startOf));
      const fromStart = inside.filter((entry) => startOf(entry) === first);
      const longest = Math.max(...fromStart.map((entry) => entry.stems.length));
      return best(fromStart.filter((entry) => entry.stems.length === longest));
    }
    if (partial.length) return { type: 'vague' };

    // 5. Omaška u jednoj reči, ako to nije neka druga poznata reč.
    if (known?.has(guess.exact)) return { type: 'unknown' };
    return findTypo(entries, guess) ?? { type: 'unknown' };
  }

  // Devet odgovora sa table, za prikaz na kraju.
  const board = (question) => answersOf(question).answers.filter((answer) => answer.place);

  return { find, learnWords, board, answersOf, normalize, analyse };
})();
