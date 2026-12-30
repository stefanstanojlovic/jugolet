// Rezultati, niz dana i podešavanja, sačuvani u pregledaču.
// Kad čuvanje nije dozvoljeno, sve radi dok je stranica otvorena.
const Store = (() => {
  const KEY = 'jugolet:v1';
  const RECENT = 42; // pitanja iz poslednjih šest klasičnih letova se ne ponavljaju

  const fresh = () => ({
    best: { daily: 0, classic: 0, endless: 0 }, // u poenima
    daily: null, // { number, answers, finished }
    streak: { days: 0, last: 0 }, // poslednji završen dnevni let, po broju
    recent: [],
    sound: true,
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
    if (Array.isArray(recent)) data.recent = recent.filter((id) => typeof id === 'string').slice(-RECENT);
    if (typeof sound === 'boolean') data.sound = sound;
    return data;
  }

  // --- Izmene. Svaka radi nad podacima i ništa ne čuva sama. ---

  function saveDaily(data, number, answers, finished) {
    data.daily = { number, answers, finished };
    if (!finished || data.streak.last === number) return;
    data.streak = { days: data.streak.last === number - 1 ? data.streak.days + 1 : 1, last: number };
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
