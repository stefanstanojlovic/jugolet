// Dnevni zadaci: svakog dana po jedan lak, srednji i težak, isti za sve.
// `count` kaže koliko je let doneo. Obično se letovi sabiraju, a uz `single` važi najbolji let tog dana.
// Zadaci iste vrste (`kind`) ne idu istog dana. id se posle objave ne menja, jer se po njemu pamti napredak.
const Tasks = (() => {
  const COINS = 5; // za svaki urađen zadatak
  const ALL = 10; // i još toliko kad su urađena sva tri

  const answered = ({ answers }) => answers.filter(({ points }) => points > 0).length;
  const first = ({ answers }) => answers.filter(({ points }) => points === 100).length;
  const onBoard = ({ answers }) => answers.filter(({ points }) => points >= 32).length;
  const points = (flight) => flight.points;
  const only = (fits, count) => (flight) => (fits(flight) ? count(flight) : 0);
  const seven = ({ mode }) => mode !== 'endless';
  const endless = ({ mode }) => mode === 'endless';

  function firstInRow({ answers }) {
    let [run, most] = [0, 0];
    for (const answer of answers) most = Math.max(most, (run = answer.points === 100 ? run + 1 : 0));
    return most;
  }

  // Menja se iz dana u dan. Uvek može da se uradi, jer klasični let prima i samo jednu kategoriju.
  function inCategory(day) {
    const { id, name } = QUESTIONS[(day * 5) % QUESTIONS.length];
    return {
      id: `kategorija-${id}`, kind: 'category', goal: 100, text: `Osvoji 100 poena u kategoriji „${name}”.`,
      count: ({ answers }, categoryOf) => answers.reduce((sum, answer) => sum + (categoryOf(answer.id) === id ? answer.points : 0), 0),
    };
  }

  const POOLS = [
    [
      { id: 'dva-leta', kind: 'flights', goal: 2, text: 'Završi 2 leta.', count: () => 1 },
      { id: 'tabla-5', kind: 'board', goal: 5, text: 'Daj 5 odgovora sa table.', count: onBoard },
      { id: 'dnevni', kind: 'flights', goal: 1, text: 'Završi dnevni let.', count: ({ mode }) => (mode === 'daily' ? 1 : 0) },
      { id: 'poeni-300', kind: 'points', goal: 300, text: 'Osvoji ukupno 300 poena.', count: points },
      { id: 'bez-praznog', kind: 'answered', goal: 7, single: true, text: 'Odgovori na svih 7 pitanja u jednom letu.', count: only(seven, answered) },
    ],
    [
      { id: 'prva-3', kind: 'first', goal: 3, text: 'Pogodi 3 prva mesta.', count: first },
      inCategory,
      { id: 'poeni-600', kind: 'points', goal: 600, text: 'Osvoji ukupno 600 poena.', count: points },
      { id: 'beskrajni-8', kind: 'endless', goal: 8, single: true, text: 'Odgovori na 8 pitanja u jednom beskrajnom letu.', count: only(endless, answered) },
      { id: 'tabla-10', kind: 'board', goal: 10, text: 'Daj 10 odgovora sa table.', count: onBoard },
      inCategory,
    ],
    [
      { id: 'let-400', kind: 'flight', goal: 400, single: true, text: 'Osvoji 400 poena u jednom letu od 7 pitanja.', count: only(seven, points) },
      { id: 'prva-zaredom', kind: 'first', goal: 2, single: true, text: 'Pogodi 2 prva mesta zaredom.', count: firstInRow },
      { id: 'poeni-1200', kind: 'points', goal: 1200, text: 'Osvoji ukupno 1.200 poena.', count: points },
      { id: 'tabla-7', kind: 'board', goal: 7, single: true, text: 'Daj svih 7 odgovora sa table u jednom letu.', count: only(seven, onBoard) },
      { id: 'beskrajni-600', kind: 'endless', goal: 600, single: true, text: 'Osvoji 600 poena u jednom beskrajnom letu.', count: only(endless, points) },
      { id: 'prva-6', kind: 'first', goal: 6, text: 'Pogodi 6 prvih mesta.', count: first },
      { id: 'let-450', kind: 'flight', goal: 450, single: true, text: 'Osvoji 450 poena u jednom letu od 7 pitanja.', count: only(seven, points) },
    ],
  ];

  const chosen = [[]]; // zadaci po danima, da se ne računaju svaki put

  // Tri zadatka za dan, po broju dnevnog leta. Kad se vrsta ponovi ili je zadatak bio juče,
  // uzima se sledeći sa spiska, pa se dani biraju redom od prvog.
  function forDay(number) {
    const last = Math.max(1, number);
    for (let day = chosen.length; day <= last; day++) {
      const kinds = new Set();
      const old = new Set(chosen[day - 1].map(({ id }) => id));
      chosen.push(POOLS.map((pool) => {
        const tasks = pool.map((_, step) => pool[(day + step) % pool.length]).map((one) => (typeof one === 'function' ? one(day) : one));
        const task = tasks.find(({ id, kind }) => !kinds.has(kind) && !old.has(id));
        kinds.add(task.kind);
        return task;
      }));
    }
    return chosen[last];
  }

  // Zadaci sa napretkom: { task, value, done }.
  function list(data, day) {
    const saved = data.tasks.day === day ? data.tasks.values : {};
    return forDay(day).map((task) => {
      const value = Math.min(task.goal, saved[task.id] ?? 0);
      return { task, value, done: value >= task.goal };
    });
  }

  // Zove se kad se let završi. Vraća zadatke koje je let pomerio i coins koje su doneli.
  function earn(data, day, flight, categoryOf) {
    const before = list(data, day);
    const values = Object.fromEntries(before.map(({ task, value }) => {
      const got = task.count(flight, categoryOf);
      return [task.id, Math.min(task.goal, task.single ? Math.max(value, got) : value + got)];
    }));
    data.tasks = { day, values };
    const after = list(data, day);
    const moved = after.filter(({ value }, i) => value > before[i].value).map((one) => ({ ...one, before: before.find(({ task }) => task.id === one.task.id).value }));
    const fresh = moved.filter(({ done }) => done).length;
    const all = fresh > 0 && after.every(({ done }) => done);
    const coins = fresh * COINS + (all ? ALL : 0);
    data.coins += coins;
    return { moved, all, coins };
  }

  return { COINS, ALL, POOLS, forDay, list, earn };
})();
