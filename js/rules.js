// Pravila igre: poeni, visina, zone, dnevni let i tekst za deljenje.
// Ovde nema ničega vezanog za stranicu, pa se sve može proveriti testom.
const Rules = (() => {
  const SECONDS = 25;
  const PER_GAME = 7;
  const LIVES = 3;
  const TIME_ZONE = 'Europe/Belgrade';
  const FIRST_DAY = '2026-12-30'; // dnevni let #1

  // Što je odgovor češći, to je brzina veća.
  const TIERS = [
    { points: 100, gear: 'Peta brzina', about: '1. mesto na tabli', square: '🟩' },
    { points: 64, gear: 'Četvrta', about: 'od 2. do 4. mesta', square: '🟦' },
    { points: 32, gear: 'Treća', about: 'od 5. do 9. mesta', square: '🟨' },
    { points: 16, gear: 'Druga', about: 'nije na tabli, ali se čuje', square: '🟧' },
    { points: 8, gear: 'Prva', about: 'retko ko bi to rekao', square: '🟥' },
    { points: 4, gear: 'Ler', about: 'samo tvoj odgovor', square: '🟪' },
    { points: 0, gear: 'Ugasio se', about: 'bez odgovora', square: '⬜' },
  ];

  // Poeni → visina u metrima. Savršen let od 7 pitanja je 700 poena, 14 km.
  // Preko toga može samo beskrajni let.
  const ALTITUDE = [
    [0, 0], [100, 40], [200, 450], [300, 2000], [400, 5000], [500, 8500], [600, 11000], [700, 14000],
    [800, 20000], [1000, 50000], [1200, 100000], [1600, 400000], [2500, 384400000],
  ];

  // {auto} je ime onoga što se vozi, a upisuje ga Garage.withCar.
  const ZONES = [
    { from: 0, name: 'Seoski put', note: 'Rupa do rupe. Vreme je za poletanje.' },
    { from: 40, name: 'Iznad krošnji', note: 'Odavde se vidi čija je šljiva.' },
    { from: 300, name: 'Dolina', note: 'Reka, njive i nijedan semafor.' },
    { from: 900, name: 'Planina', note: 'Ovde {auto} obično prokuva.' },
    { from: 2000, name: 'Oblaci', note: 'Magla bez maglenki.' },
    { from: 4500, name: 'Oluja', note: 'Brisači rade. Jedan.' },
    { from: 7500, name: 'Krov sveta', note: 'Lanci su u gepeku.' },
    { from: 10000, name: 'Avionska linija', note: 'Putnici mašu sa prozora.' },
    { from: 13000, name: 'Stratosfera', note: 'Grejanje je na najjače.' },
    { from: 100000, name: 'Svemir', note: 'Registracija ovde ne važi.' },
    { from: 400000, name: 'Orbita', note: 'Jedan krug za devedeset minuta, bez pumpe.' },
    { from: 384400000, name: 'Mesec', note: 'Parking slobodan.' },
  ];

  const tierFor = (points) => TIERS.find((tier) => tier.points === points);

  function altitudeFor(points) {
    const next = ALTITUDE.findIndex(([p]) => p >= points);
    if (next === 0) return 0;
    if (next === -1) return ALTITUDE.at(-1)[1];
    const [p0, m0] = ALTITUDE[next - 1];
    const [p1, m1] = ALTITUDE[next];
    return Math.round(m0 + ((points - p0) / (p1 - p0)) * (m1 - m0));
  }

  const zoneIndexFor = (meters) => ZONES.findLastIndex((zone) => meters >= zone.from);

  // Hiljade se odvajaju tačkom. Ne oslanja se na jezik pregledača, jer ga neki nemaju.
  const withDots = (n) => String(Math.round(n)).replace(/\B(?=(\d{3})+(?!\d))/g, '.');

  const formatAltitude = (meters) =>
    meters < 100000 ? `${withDots(meters)} m` : `${withDots(meters / 1000)} km`;

  // 1 poen, 2 poena, 5 poena, 21 poen
  function plural(n, one, few, many) {
    const ones = n % 10;
    const tens = n % 100;
    if (ones === 1 && tens !== 11) return one;
    if (ones >= 2 && ones <= 4 && (tens < 12 || tens > 14)) return few;
    return many;
  }

  // Slučajni brojevi koji za isti broj na početku uvek daju isti niz,
  // da bi dnevni let bio isti za sve.
  function randomFrom(seed) {
    let state = seed >>> 0;
    return () => {
      state = (state + 0x6d2b79f5) >>> 0;
      let t = state;
      t = Math.imul(t ^ (t >>> 15), t | 1);
      t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  function shuffle(list, random = Math.random) {
    const copy = [...list];
    for (let i = copy.length - 1; i > 0; i--) {
      const j = Math.floor(random() * (i + 1));
      [copy[i], copy[j]] = [copy[j], copy[i]];
    }
    return copy;
  }

  // Datum i vreme u Beogradu, gde god da je igrač.
  function belgradeNow(date = new Date()) {
    const parts = Object.fromEntries(
      new Intl.DateTimeFormat('en-GB', {
        timeZone: TIME_ZONE,
        year: 'numeric', month: '2-digit', day: '2-digit',
        hour: '2-digit', minute: '2-digit', second: '2-digit',
        hourCycle: 'h23',
      }).formatToParts(date).map((part) => [part.type, part.value]),
    );
    return {
      day: `${parts.year}-${parts.month}-${parts.day}`,
      secondsToMidnight: 86400 - (Number(parts.hour) * 3600 + Number(parts.minute) * 60 + Number(parts.second)),
    };
  }

  const daysBetween = (from, to) => Math.round((Date.parse(`${to}T00:00:00Z`) - Date.parse(`${from}T00:00:00Z`)) / 86400000);

  const dailyNumber = (day) => daysBetween(FIRST_DAY, day) + 1;

  const withCategory = (category, question) => ({ category, question });

  // Sedam nasumičnih kategorija, iste za sve tog dana, i po jedno pitanje iz svake.
  // Pitanje zavisi od dana, pa se u jednom krugu ne ponavlja, a u sledećem krugu se
  // kategorije pomere, pa se ne ponavlja ni isti komplet.
  function dailySet(categories, number) {
    const turn = number - 1;
    const set = categories.map((category, i) => {
      const count = category.questions.length;
      const round = Math.floor(turn / count);
      const position = (((turn + round * (i + 1)) % count) + count) % count;
      return withCategory(category, category.questions[position]);
    });
    return shuffle(set, randomFrom(number * 7919)).slice(0, PER_GAME);
  }

  // Klasični let: po jedno pitanje iz nasumičnih kategorija. Kad ih je izabrano manje od
  // sedam, ide se u krug. Pitanja iz poslednjih letova dolaze na red tek kad nema drugih,
  // i to prvo ona najstarija.
  function classicSet(categories, recentIds = [], random = Math.random) {
    const age = (question) => recentIds.lastIndexOf(question.id); // -1 kad nije skoro bilo
    const decks = categories.map((category) => shuffle(category.questions, random).sort((a, b) => age(a) - age(b)).map((q) => withCategory(category, q)));
    return deal(decks, random).slice(0, PER_GAME);
  }

  // Deli krug po krug: iz svakog špila po jedno pitanje, izmešanim redom.
  function deal(decks, random) {
    const queue = [];
    for (let round = 0; decks.some((deck) => deck[round]); round++) {
      queue.push(...shuffle(decks.map((deck) => deck[round]).filter(Boolean), random));
    }
    return queue;
  }

  // Beskrajni let: krug po krug kroz sve kategorije, bez ponavljanja do kraja spiska.
  function endlessQueue(categories, random = Math.random) {
    const decks = categories.map((category) => shuffle(category.questions, random).map((q) => withCategory(category, q)));
    return deal(decks, random);
  }

  // Adresa igre za tekst koji se deli. Kad je igra na računaru ili ugrađena u
  // drugu stranicu, adresa ne bi vredela nikome drugom, pa se izostavlja.
  function publicLink({ hostname, origin, pathname }) {
    if (/(^|\.)jugolet\.(rs|com)$/.test(hostname)) return 'jugolet.rs';
    if (hostname.endsWith('.github.io')) return origin + pathname.replace(/\/(index\.html)?$/, '');
    return '';
  }

  function shareText({ mode, number, points, answers, link }) {
    const meters = altitudeFor(points);
    const title = mode === 'daily' ? `Jugolet #${number}` : mode === 'endless' ? 'Jugolet, beskrajni let' : 'Jugolet, klasični let';
    const count = answers.length;
    const result = mode === 'endless'
      ? `${formatAltitude(meters)}, ${count} ${plural(count, 'pitanje', 'pitanja', 'pitanja')}`
      : `${formatAltitude(meters)}, ${points}/700`;
    const squares = answers.slice(0, 28).map((answer) => tierFor(answer.points).square).join('');
    return [title, result, ZONES[zoneIndexFor(meters)].name, squares, link].filter(Boolean).join('\n');
  }

  // Poruka za autora igre: odgovori koje igra nije prepoznala, a igrač misli da treba.
  // Oznaka na kraju reda je id pitanja, da se lako nađe u js/questions.
  const reportText = (reports) =>
    ['Jugolet, ovo treba da važi:', ...reports.map(({ question, text }) => `- ${question.text} „${text}” [${question.id}]`)].join('\n');

  return {
    SECONDS, PER_GAME, LIVES, TIERS, ZONES, FIRST_DAY,
    tierFor, altitudeFor, zoneIndexFor, formatAltitude, withDots, plural,
    belgradeNow, daysBetween, dailyNumber, dailySet, classicSet, endlessQueue, publicLink, shareText, reportText, randomFrom, shuffle,
  };
})();
