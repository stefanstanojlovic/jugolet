// Napredak na nalogu: spajanje dva zapisa i slanje na server.
// Server poznaje samo js/cloud.js, pa ovo može da se testira i bez njega.
//
// Zapis u pregledaču uz napredak pamti i `cloud`:
// - uid: čiji je napredak
// - base: stanje posle poslednjeg slanja. Šalje se samo razlika od njega, pa se ništa ne sabira dvaput.
// - pending: slanje za koje se ne zna da li je stiglo { op, before }
const Account = (() => {
  const OPS = 20; // koliko poslednjih slanja server pamti

  const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);
  const union = (a, b) => [...new Set([...a, ...b])];
  const dayRank = (daily) => (daily ? [daily.number, Number(daily.finished), daily.answers.length] : [-1, 0, 0]);

  function laterDaily(a, b) {
    const [x, y] = [dayRank(a), dayRank(b)];
    const i = x.findIndex((value, at) => value !== y[at]);
    return i >= 0 && y[i] > x[i] ? b : a;
  }

  // Dva niza koji se dodiruju ili preklapaju su jedan niz.
  function joinStreaks(a, b) {
    const [late, early] = a.last >= b.last ? [a, b] : [b, a];
    if (!late.days || !early.days) return late.days ? late : early;
    const [lateStart, earlyStart] = [late, early].map(({ days, last }) => last - days + 1);
    return early.last >= lateStart - 1 ? { days: late.last - Math.min(lateStart, earlyStart) + 1, last: late.last } : late;
  }

  // `base` je poslednje zajedničko stanje, ili null ako ga nema.
  // Brojevi koji rastu se sabiraju po razlici, a kod izbora važi ono što je menjano na ovom uređaju.
  function merge(base, remote, local) {
    const from = base ?? Store.read(null);
    const add = (r = 0, l = 0, b = 0) => Math.max(0, r + l - b);
    const choose = (r, l, b) => (base && !same(l, b) ? l : r);
    const out = Store.read(JSON.stringify(remote));

    for (const mode of Object.keys(out.best)) out.best[mode] = Math.max(remote.best[mode], local.best[mode]);
    out.coins = add(remote.coins, local.coins, from.coins);
    out.owned = union(remote.owned, local.owned);
    out.badges = union(remote.badges, local.badges);
    out.recent = choose(remote.recent, local.recent, from.recent);
    out.skipped = choose(remote.skipped, local.skipped, from.skipped);
    out.name = choose(remote.name, local.name, from.name) || local.name;
    out.challenges = Challenge.merge(remote.challenges, local.challenges);
    out.sound = local.sound; // zvuk je stvar uređaja
    for (const { id } of Garage.SHELVES) {
      const item = choose(remote.using[id], local.using[id], from.using[id]) ?? local.using[id];
      if (item) out.using[id] = item;
    }

    out.daily = laterDaily(remote.daily, local.daily);
    out.streak = joinStreaks(remote.streak, local.streak);
    // Veći napredak po zadatku, a ne zbir: zbir bi ispunio zadatak, a nagrada ne bi stigla.
    out.tasks = remote.tasks.day >= local.tasks.day ? out.tasks : local.tasks;
    if (remote.tasks.day === local.tasks.day) {
      for (const [id, value] of Object.entries(local.tasks.values)) out.tasks.values[id] = Math.max(value, out.tasks.values[id] ?? 0);
    }

    const { stats } = out;
    for (const part of ['flights', 'tiers']) {
      for (const key of Object.keys(stats[part])) stats[part][key] = add(remote.stats[part][key], local.stats[part][key], from.stats[part][key]);
    }
    stats.points = add(remote.stats.points, local.stats.points, from.stats.points);
    for (const id of union(Object.keys(remote.stats.categories), Object.keys(local.stats.categories))) {
      const [r, l, b] = [remote, local, from].map((one) => one.stats.categories[id]);
      stats.categories[id] = { count: add(r?.count, l?.count, b?.count), points: add(r?.points, l?.points, b?.points) };
    }
    stats.longest = Math.max(remote.stats.longest, local.stats.longest, out.streak.days);
    return Store.read(JSON.stringify(out));
  }

  // Napredak bez podataka o nalogu
  const text = (data) => JSON.stringify({ ...data, cloud: null });

  // `data` je živi zapis igre i menja se na licu mesta. `changed` se zove kad treba ponovo crtati.
  function create({ data, cloud, save, changed, delay = 4000 }) {
    let user = null;
    let state = 'off'; // off, loading, out, saving, saved, error
    let running = null;
    let dirty = false;
    let timer = 0;
    let loading = null;
    let closing = false; // odjava ili brisanje u toku

    const setState = (next) => { state = next; changed(); };
    const replace = (next, link) => { Object.assign(data, next, { cloud: link }); save(); };

    function open() {
      if (loading) return loading;
      setState('loading');
      loading = cloud.load((next) => {
        user = next;
        if (closing) return;
        if (user) sync();
        else setState('out');
      }).catch(() => {
        loading = null;
        setState('error');
      });
      return loading;
    }

    async function send() {
      const { uid } = user;
      // Na uređaju je ostao tuđi napredak, kome je prijava istekla. On ne prelazi na ovaj nalog.
      if (data.cloud && data.cloud.uid !== uid) replace(Store.read(JSON.stringify({ coins: 0, sound: data.sound })), null);
      const before = Store.read(text(data));
      const link = data.cloud ?? { uid, base: null, pending: null };
      const op = Math.random().toString(36).slice(2);
      let result = null;

      await cloud.sync(uid, (saved) => {
        const landed = link.pending && saved?.ops.includes(link.pending.op);
        const base = landed ? link.pending.before : link.base;
        result = null;
        if (!saved && link.base) return null; // nalog je obrisan na drugom uređaju
        const remote = saved && Store.read(saved.data);
        result = remote ? merge(base, remote, before) : before;
        if (remote && same({ ...result, sound: 0 }, { ...remote, sound: 0 })) return null;
        data.cloud = { ...link, pending: { op, before } };
        save(); // pre slanja, za slučaj da se stranica zatvori pre odgovora
        return { data: text(result), ops: [...(saved?.ops ?? []), op].slice(-OPS) };
      });

      if (!result) {
        data.cloud = null;
        save();
        await cloud.signOut();
        return;
      }
      // Dok se čekalo na server, igra je možda išla dalje.
      const now = Store.read(text(data));
      if (!same(now, before)) dirty = true;
      replace(merge(before, result, now), { uid, base: result, pending: null });
    }

    // Vraća da li je sve sačuvano.
    function sync() {
      clearTimeout(timer);
      if (!user) return Promise.resolve(false);
      if (running) {
        dirty = true;
        return running;
      }
      dirty = false;
      setState('saving');
      running = send().then(() => true, () => false).then((ok) => {
        running = null;
        if (!ok) dirty = true;
        else if (dirty) timer = setTimeout(sync, delay);
        setState(!user ? 'out' : ok ? 'saved' : 'error');
        return ok;
      });
      return running;
    }

    // Zove se posle svakog čuvanja u pregledaču. Više izmena zaredom ide u jednom slanju.
    function touch() {
      if (!user) return;
      dirty = true;
      clearTimeout(timer);
      timer = setTimeout(sync, delay);
    }

    async function all() {
      for (let i = 0; i < 3; i++) {
        if (!(await sync())) return false;
        if (!dirty) return true;
      }
      return !dirty;
    }

    // Napredak ostaje na nalogu, a uređaj kreće od nule. Bez toga bi sledeći nalog dobio tuđe.
    async function signOut() {
      if (!user) return true;
      if (!(await all())) return false;
      closing = true;
      try {
        await cloud.signOut();
        user = null;
        replace(Store.read(JSON.stringify({ coins: 0, sound: data.sound })), null);
        return true;
      } finally {
        closing = false;
        setState(user ? 'error' : 'out');
      }
    }

    // Briše nalog sa servera. Napredak ostaje na ovom uređaju.
    async function remove() {
      clearTimeout(timer);
      closing = true;
      try {
        await cloud.confirm(); // Google traži svežu prijavu pre brisanja
        if (running) await running;
        clearTimeout(timer);
        await cloud.remove(user.uid);
        user = null;
        data.cloud = null;
        save();
      } finally {
        closing = false;
        setState(user ? 'saved' : 'out');
      }
    }

    return {
      open, sync, touch, signOut, remove,
      signIn: () => cloud.signIn(),
      get user() { return user; },
      get state() { return state; },
      get dirty() { return dirty; },
    };
  }

  return { merge, create };
})();
