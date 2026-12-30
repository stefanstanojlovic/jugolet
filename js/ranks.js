// Medalje kategorija: bronza, srebro i zlato za poene osvojene u svakoj kategoriji.
// Računaju se iz statistike, pa ništa novo ne mora da se čuva.
const Ranks = (() => {
  const LIST = [
    { id: 'bronza', name: 'Bronza', to: 'bronze', from: 250, coins: 5 },
    { id: 'srebro', name: 'Srebro', to: 'srebra', from: 1000, coins: 10 },
    { id: 'zlato', name: 'Zlato', to: 'zlata', from: 2500, coins: 20 },
  ];

  // Dokle je kategorija stigla: { points, rank, next, part }. Na početku nema `rank`, a posle zlata nema `next`.
  function at(points) {
    const rank = LIST.findLast(({ from }) => points >= from) ?? null;
    const next = LIST.find(({ from }) => points < from) ?? null;
    const start = rank?.from ?? 0;
    return { points, rank, next, part: next ? (points - start) / (next.from - start) : 1 };
  }

  const pointsIn = (stats, id) => stats.categories[id]?.points ?? 0;

  // Sve kategorije redom kojim su u igri.
  const list = (stats) => QUESTIONS.map((category) => ({ category, ...at(pointsIn(stats, category.id)) }));

  const count = (stats) => list(stats).reduce((sum, { rank }) => sum + LIST.indexOf(rank) + 1, 0);

  // Zove se kad se let završi, sa stanjem `list` od pre leta. Vraća nove medalje, a coins upisuje.
  function earn(data, before) {
    const won = list(data.stats).flatMap(({ category, points }, i) => LIST
      .filter(({ from }) => before[i].points < from && points >= from)
      .map((rank) => ({ category, rank })));
    data.coins += won.reduce((sum, { rank }) => sum + rank.coins, 0);
    return won;
  }

  return { LIST, at, list, count, earn };
})();
