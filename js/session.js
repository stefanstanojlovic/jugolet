// Jedan let: pitanja, poeni i baloni. Ne zna ništa o stranici, pa se lako testira.
const Session = (() => {
  const MOON = 2500; // toliko poena ima do Meseca
  const OWN = 4; // odgovor kojeg nema na spisku, a igrač ostaje pri njemu
  const MISSED = 3; // toliko neprepoznatih odgovora se pamti po pitanju

  // `answers` su već dati odgovori, kad se nastavlja prekinut dnevni let.
  function create({ mode, items, number = null, answers = [] }) {
    const session = { mode, items, number, answers: [], points: 0, lives: Rules.LIVES, doubt: '', missed: [] };
    for (const answer of answers) record(session, answer);
    return session;
  }

  function isOver({ mode, items, answers, lives, points }) {
    return answers.length >= items.length || (mode === 'endless' && (lives < 1 || points >= MOON));
  }

  const current = (session) => (isOver(session) ? null : session.items[session.answers.length]);

  function record(session, entry) {
    session.answers.push(entry);
    session.points += entry.points;
    session.doubt = '';
    session.missed = [];
    if (session.mode !== 'endless') return;
    if (entry.points === 0) session.lives -= 1;
    else if (entry.points === 100) session.lives = Math.min(Rules.LIVES, session.lives + 1);
  }

  // Presuda za ukucan tekst: { accept } se računa, a { refuse } traži nešto drugo.
  // Uz odbijen odgovor kog nema na spisku stoji i { unknown }.
  function judge(session, typed) {
    const result = Matcher.find(current(session).question, typed);
    if (result.type === 'answer') {
      const { label, points, place } = result.answer;
      return { accept: { label, points, place } };
    }
    if (result.type === 'empty') return { refuse: 'Upiši odgovor ili preskoči pitanje.' };
    if (result.type === 'wrong') return { refuse: result.reason };
    if (result.type === 'vague') return { refuse: 'Može li malo preciznije?' };
    if (session.mode === 'endless') return { refuse: 'Toga nema na spisku. Probaj nešto drugo.', unknown: true };

    const text = Matcher.normalize(typed);
    if (session.doubt === text) return { accept: { label: typed.trim(), points: OWN, place: null } };
    session.doubt = text;
    return { refuse: `Toga nema na spisku. Pošalji još jednom i vredi ${OWN} poena.`, unknown: true };
  }

  // Pamti odgovor kog nema na spisku, da bi igrač na kraju leta mogao da ga prijavi.
  function remember(session, typed) {
    session.missed = distinct([...session.missed, typed.trim()]).slice(-MISSED);
  }

  function distinct(texts) {
    const seen = new Set();
    return texts.filter((text) => {
      const key = Matcher.normalize(text);
      return key && !seen.has(key) && seen.add(key);
    });
  }

  // Sve što igra nije prepoznala na jednom pitanju. Zapis može da bude i iz starije verzije.
  function unrecognized({ points, label, missed }) {
    const texts = Array.isArray(missed) ? missed.filter((text) => typeof text === 'string') : [];
    return distinct(points === OWN && label ? [...texts, label] : texts);
  }

  // Upisuje odgovor. Bez `accepted` je pitanje preskočeno ili je isteklo vreme.
  function answer(session, accepted = null) {
    const { question } = current(session);
    const before = { points: session.points, lives: session.lives };
    record(session, {
      id: question.id,
      points: accepted?.points ?? 0,
      label: accepted?.label ?? null,
      place: accepted?.place ?? null,
      ...(session.missed.length && { missed: session.missed }),
    });
    return {
      ...session.answers.at(-1),
      from: Rules.altitudeFor(before.points),
      to: Rules.altitudeFor(session.points),
      popped: session.lives < before.lives,
      restored: session.lives > before.lives,
      over: isOver(session),
    };
  }

  return { create, current, isOver, judge, remember, unrecognized, answer };
})();
