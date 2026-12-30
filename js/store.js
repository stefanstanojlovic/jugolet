// Rezultati, niz dana, garaža i podešavanja, sačuvani u pregledaču.
// Kad čuvanje nije dozvoljeno, sve radi dok je stranica otvorena.
const Store = (() => {
  const KEY = 'jugolet:v1';
  const RECENT = 42; // pitanja iz poslednjih šest klasičnih letova se ne ponavljaju

  const fresh = () => ({
    best: { daily: 0, classic: 0, endless: 0 }, // u poenima
    daily: null, // { number, answers, finished }
    streak: { days: 0, last: 0 }, // poslednji završen dnevni let, po broju
    recent: [],
    skipped: [], // kategorije isključene za klasični let; nova kategorija je zato uvek uključena
    sound: true,
    coins: 0,
    owned: [], // id svega što je kupljeno u garaži
    using: {}, // šta je na autu, po polici
    stats: Stats.fresh(),
    badges: [], // id osvojenih bedževa
    tasks: { day: 0, values: {} }, // napredak u zadacima tog dana, po id zadatka
    name: '', // nadimak na tabli izazova
    challenges: [], // odigrani izazovi, vidi js/challenge.js
    cloud: null, // veza sa nalogom, vidi js/account.js
  });

  // Prima i pokvaren ili nepotpun zapis, i uvek vraća ispravan.
  function read(text) {
    const data = fresh();
    let saved;
    try {
      saved = JSON.parse(text);
    } catch {
      return data;
    }
    if (!saved || typeof saved !== 'object') return data;
    for (const mode of Object.keys(data.best)) {
      if (Number.isFinite(saved.best?.[mode])) data.best[mode] = saved.best[mode];
    }
    const { daily, streak, recent, sound } = saved;
    if (Number.isInteger(daily?.number) && Array.isArray(daily.answers) && daily.answers.every((a) => a?.id && Number.isFinite(a.points))) {
      data.daily = { number: daily.number, answers: daily.answers, finished: Boolean(daily.finished) };
    }
    if (Number.isInteger(streak?.days) && Number.isInteger(streak?.last)) data.streak = { days: streak.days, last: streak.last };
    data.stats = Stats.read(saved.stats);
    data.stats.longest = Math.max(data.stats.longest, data.streak.days); // niz je stariji od statistike
    if (Array.isArray(recent)) data.recent = recent.filter((id) => typeof id === 'string').slice(-RECENT);
    if (Array.isArray(saved.skipped)) data.skipped = [...new Set(saved.skipped.filter((id) => typeof id === 'string'))];
    if (typeof sound === 'boolean') data.sound = sound;

    if (Number.isInteger(saved.tasks?.day)) {
      const values = Object.entries(saved.tasks.values ?? {}).filter(([, value]) => Number.isFinite(value) && value > 0);
      data.tasks = { day: saved.tasks.day, values: Object.fromEntries(values) };
    }

    data.name = Challenge.cleanName(saved.name);
    data.challenges = Challenge.read(saved.challenges);

    if (typeof saved.cloud?.uid === 'string') {
      const { uid, base, pending } = saved.cloud;
      const plain = (one) => read(JSON.stringify({ ...one, cloud: null }));
      data.cloud = { uid, base: base ? plain(base) : null, pending: pending?.op && pending.before ? { op: pending.op, before: plain(pending.before) } : null };
    }

    const { coins, money, owned, using, badges } = saved;
    if (Array.isArray(badges)) data.badges = [...new Set(badges.filter((id) => typeof id === 'string'))];
    if (Array.isArray(owned)) data.owned = [...new Set(owned.filter((id) => typeof id === 'string'))];
    for (const { id } of Garage.SHELVES) if (typeof using?.[id] === 'string') data.using[id] = using[id];
    if (Number.isFinite(coins)) data.coins = Math.max(0, Math.floor(coins));
    // prvog dana se plaćalo dinarima, pa se stara ušteđevina menja: 100 dinara za jedan coin
    else if (Number.isFinite(money)) data.coins = Math.max(0, Math.floor(money / 100));
    // ko je igrao pre nego što je garaža otvorena, dobija coins za svoje rekorde
    else for (const points of Object.values(data.best)) Garage.earn(data, points);
    return data;
  }

  // --- Izmene. Svaka radi nad podacima i ništa ne čuva sama. ---

  // Vraća koliko je coins doneo niz, a to je skoro uvek nula.
  function saveDaily(data, number, answers, finished) {
    data.daily = { number, answers, finished };
    if (!finished || data.streak.last === number) return 0;
    data.streak = { days: data.streak.last === number - 1 ? data.streak.days + 1 : 1, last: number };
    data.stats.longest = Math.max(data.stats.longest, data.streak.days);
    return Garage.earnStreak(data);
  }

  // Niz važi i danas i sutradan, dok ne prođe ceo dan bez leta.
  const streakOn = (data, number) => (data.streak.last >= number - 1 ? data.streak.days : 0);

  function saveBest(data, mode, points) {
    if (points <= data.best[mode]) return false;
    data.best[mode] = points;
    return true;
  }

  function saveRecent(data, ids) {
    data.recent = [...data.recent, ...ids].slice(-RECENT);
  }

  // --- Pregledač ---

  function load() {
    try {
      return read(localStorage.getItem(KEY));
    } catch {
      return fresh();
    }
  }

  function save(data) {
    try {
      localStorage.setItem(KEY, JSON.stringify(data));
    } catch {
      // privatni prozor ili pun disk: igra se nastavlja bez čuvanja
    }
  }

  return { read, load, save, saveDaily, streakOn, saveBest, saveRecent };
})();
