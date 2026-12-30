// Statistika igrača: šta se pamti posle svakog leta i šta se iz toga vidi.
const Stats = (() => {
  const ENOUGH = 3; // toliko odgovora treba kategoriji da bi mogla da bude najbolja ili najslabija

  const fresh = () => ({
    flights: { daily: 0, classic: 0, endless: 0 },
    points: 0, // zbir iz letova od 7 pitanja; beskrajni let bi pokvario prosek
    tiers: Object.fromEntries(Rules.TIERS.map(({ points }) => [points, 0])), // koliko puta je dobijeno 100, 64...
    categories: {}, // id kategorije → { count, points }
    longest: 0, // najduži niz dana
  });

  const whole = (n) => (Number.isInteger(n) && n > 0 ? n : 0);

  // Prima i pokvaren zapis, i uvek vraća ispravan.
  function read(saved) {
    const stats = fresh();
    for (const mode of Object.keys(stats.flights)) stats.flights[mode] = whole(saved?.flights?.[mode]);
    for (const tier of Object.keys(stats.tiers)) stats.tiers[tier] = whole(saved?.tiers?.[tier]);
    for (const [id, category] of Object.entries(saved?.categories ?? {})) {
      const count = whole(category?.count);
      if (count) stats.categories[id] = { count, points: whole(category.points) };
    }
    stats.points = whole(saved?.points);
    stats.longest = whole(saved?.longest);
    return stats;
  }

  // Upisuje završen let. `categoryOf` za id pitanja daje id kategorije.
  function add(stats, { mode, points, answers }, categoryOf) {
    stats.flights[mode] += 1;
    if (mode !== 'endless') stats.points += points;
    for (const answer of answers) {
      stats.tiers[answer.points] += 1;
      const id = categoryOf(answer.id);
      if (!id) continue; // pitanja više nema u igri
      const category = (stats.categories[id] ??= { count: 0, points: 0 });
      category.count += 1;
      category.points += answer.points;
    }
  }

  // Svi poeni ikad osvojeni, i iz beskrajnih letova.
  const total = (stats) => Object.entries(stats.tiers).reduce((sum, [points, count]) => sum + points * count, 0);

  function summary(stats) {
    const { daily, classic, endless } = stats.flights;
    const ranked = Object.entries(stats.categories)
      .filter(([, { count }]) => count >= ENOUGH)
      .map(([id, { count, points }]) => ({ id, average: points / count }))
      .sort((a, b) => b.average - a.average);
    const differ = ranked.length > 1 && ranked[0].average > ranked.at(-1).average;
    return {
      flights: daily + classic + endless,
      average: daily + classic ? Math.round(stats.points / (daily + classic)) : null, // poena po letu od 7 pitanja
      best: differ ? ranked[0] : null,
      worst: differ ? ranked.at(-1) : null,
    };
  }

  return { fresh, read, add, total, summary };
})();
