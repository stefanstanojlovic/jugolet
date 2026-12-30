// Izazovi: prijatelj preko linka igra istih 7 pitanja, a svi vide zajedničku tablu.
// Ovde je samo ono što ne zna za server ni stranicu. Server je u js/cloud.js.
const Challenge = (() => {
  const NAME = 16; // najduži nadimak
  const KEEP = 20; // toliko poslednjih izazova igra pamti
  const TOP = 50; // toliko mesta ima tabla
  const LETTERS = 'ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz23456789'; // bez sličnih: I, l, 1, O, 0
  const ID = /^[A-Za-z0-9]{10}$/;

  const makeId = () => [...crypto.getRandomValues(new Uint8Array(10))].map((n) => LETTERS[n % LETTERS.length]).join('');

  function idFrom(search) {
    const id = new URLSearchParams(search).get('izazov');
    return ID.test(id ?? '') ? id : null;
  }

  const cleanName = (text) => [...String(text ?? '').replace(/\s+/g, ' ').trim()].slice(0, NAME).join('').trim();

  // Pitanja po id. Vraća null ako nekog nema, jer onda igra nije ista za sve.
  function itemsFor(ids) {
    const items = (Array.isArray(ids) ? ids : []).map((id) => {
      const category = QUESTIONS.find(({ questions }) => questions.some((question) => question.id === id));
      return category && { category, question: category.questions.find((question) => question.id === id) };
    });
    return items.length === Rules.PER_GAME && items.every(Boolean) ? items : null;
  }

  // Zapis o odigranom izazovu za čuvanje na uređaju.
  const entry = (id, session, day) => ({ id, day, points: session.points, answers: session.answers.map(({ points }) => points), sent: false });

  // Prima i pokvaren spisak, i uvek vraća ispravan.
  function read(saved) {
    const list = (Array.isArray(saved) ? saved : []).filter((one) => ID.test(one?.id) && Number.isFinite(one.points) && Number.isInteger(one.day)
      && Array.isArray(one.answers) && one.answers.every(Number.isFinite));
    return list.map(({ id, day, points, answers, sent }) => ({ id, day, points, answers, sent: Boolean(sent) })).slice(-KEEP);
  }

  function add(list, one) {
    return [...list.filter(({ id }) => id !== one.id), one].slice(-KEEP);
  }

  function merge(a, b) {
    const all = [...a, ...b.filter(({ id }) => !a.some((one) => one.id === id))];
    return all.map((one) => ({ ...one, sent: one.sent || b.some(({ id, sent }) => sent && id === one.id) })).sort((x, y) => x.day - y.day).slice(-KEEP);
  }

  // Tabla od zapisa sa servera: viši let je prvi, a kod istih onaj ko je ranije leteo.
  // Isti broj poena je isto mesto.
  function board(results, me) {
    const rows = results.filter(({ name, points }) => cleanName(name) && Number.isFinite(points))
      .map(({ uid, name, points, answers, at }) => ({ name: cleanName(name), points, answers: (answers ?? []).filter(Number.isFinite), at: at ?? 0, own: uid === me }))
      .sort((a, b) => b.points - a.points || a.at - b.at);
    return rows.map((row) => ({ ...row, place: rows.findIndex(({ points }) => points === row.points) + 1 }));
  }

  const inviteText = (height, link) => `Moj let u Jugoletu: ${height}. Možeš li više? Čeka te istih 7 pitanja:\n${link}`;

  return { NAME, TOP, makeId, idFrom, cleanName, itemsFor, entry, read, add, merge, board, inviteText };
})();
