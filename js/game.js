// Spaja pravila, scenu i stranicu: ko šta vidi i kada.
(() => {
  const $ = (id) => document.getElementById(id);
  const app = $('app');
  const input = $('answer');

  const COUNTDOWN = 3;
  const FLIGHT_SECONDS = { 100: 3.2, 64: 2.7, 32: 2.3, 16: 1.8, 8: 1.4, 4: 1.2 };

  // Mesto ručice menjača za svaku vrstu odgovora, u odnosu na sredinu.
  const GEARS = {
    100: { x: 22, y: -22, sign: '5' }, 64: { x: 0, y: 22, sign: '4' }, 32: { x: 0, y: -22, sign: '3' },
    16: { x: -22, y: 22, sign: '2' }, 8: { x: -22, y: -22, sign: '1' }, 4: { x: 0, y: 0, sign: 'L' }, 0: { x: 0, y: 0, sign: '–' },
  };

  // {auto} je ime onoga što se vozi, jugić ili neki drugi model iz garaže.
  const COMMENTS = {
    100: ['Prvo što svima padne na pamet.', 'Gas do daske!', 'Pun pogodak, bolje ne može.', 'Baloni su oduševljeni.'],
    64: ['Odličan odgovor, {auto} vuče.', 'Malo fali do pete.', 'Skoro na samom vrhu table.'],
    32: ['Na tabli je, ide se dalje.', 'Solidno, motor prede.', 'Može i brže, ali leti se.'],
    16: ['Nije na tabli, ali ima smisla.', 'Baloni vuku, motor se nećka.', 'Čulo se i to, ali ređe.'],
    8: ['Retko ko bi se toga setio.', 'Originalno. Malo previše.', '{Auto} se jedva pomerio.'],
    4: ['Hrabro, ali usamljeno.', 'Ovo je samo tvoje.'],
    0: ['Motor je stao, baloni čekaju.', '{Auto} je zakašljao i stao.'],
  };

  const data = Store.load();
  const account = Account.create({ data, cloud: Cloud, save: () => Store.save(data), changed: drawAccount });

  // Čuva u pregledaču, a prijavljenom igraču malo kasnije i na nalogu.
  function save() {
    Store.save(data);
    account.touch();
  }

  const questionById = new Map(
    QUESTIONS.flatMap((category) => category.questions.map((question) => [question.id, { category, question }])),
  );

  let session = null;
  let flight = 0; // broj leta; sve što još čeka za neki raniji let se odbacuje
  let clock = null; // { ready, end } dok sat radi, inače null
  let zone = 0; // do koje zone je auto stigao u ovom letu
  let shownAt = 0; // kad je prikazan sadašnji deo stranice

  let reports = []; // odgovori koje je igrač označio da treba da važe
  const reportStatus = make('p', 'slip__copy report__status');

  const pick = (list) => list[Math.floor(Math.random() * list.length)];
  const wait = (ms) => new Promise((done) => setTimeout(done, ms));
  const daysText = (n) => `${n} ${Rules.plural(n, 'dan', 'dana', 'dana')}`;
  const coins = (n) => `${Rules.withDots(n)} ${n === 1 ? 'coin' : 'coins'}`;
  const withCar = (text) => Garage.withCar(data, text);
  const points = (n) => `${Rules.withDots(n)} ${Rules.plural(n, 'poen', 'poena', 'poena')}`;
  const today = () => Rules.dailyNumber(Rules.belgradeNow().day);

  function make(tag, className, text) {
    const element = document.createElement(tag);
    if (className) element.className = className;
    if (text !== undefined) element.textContent = text;
    return element;
  }

  function badge(value) {
    const element = make('span', 'points', value);
    element.dataset.points = value;
    return element;
  }

  // Bedž sa crtežom, imenom i tekstom ispod.
  function medal({ id, name }, text, own = true, image = Sprites.badge(id)) {
    const item = make('li', own ? 'medal' : 'medal is-locked');
    const words = make('div');
    words.append(make('strong', '', name), make('span', '', withCar(text)));
    item.append(image, words);
    return item;
  }

  // Nivo, titula i traka do sledećeg nivoa. Sa `before` se traka puni od stanja pre leta.
  function drawLevel(box, total, { before = total, note } = {}) {
    const now = Levels.at(total);
    const past = Levels.at(before);
    const bar = make('span', 'level__bar');
    const fill = make('span', 'level__fill');
    bar.append(fill);
    fill.style.setProperty('--part', past.level < now.level ? 0 : past.part);
    box.replaceChildren(make('strong', 'level__name', `Nivo ${now.level}: ${now.title}`), bar, make('span', 'level__note', note ?? `Još ${points(now.left)} do nivoa ${now.level + 1}`));
    void fill.offsetWidth; // da pregledač zapamti početak, pa da se traka puni pred igračem
    fill.style.setProperty('--part', now.part);
  }

  // Red sa zadatkom: tekst, traka i dokle se stiglo. Sa `before` se traka puni od stanja pre leta.
  function taskRow({ task, value, done, before = value }) {
    const row = make('li', done ? 'task is-done' : 'task');
    const bar = make('span', 'level__bar');
    const fill = make('span', 'level__fill');
    bar.append(fill);
    fill.style.setProperty('--part', before / task.goal);
    row.append(make('span', 'task__text', task.text), make('span', 'task__prize', `+${coins(Tasks.COINS)}`), bar,
      make('span', 'task__count', done ? 'Urađeno!' : `${Rules.withDots(value)} od ${Rules.withDots(task.goal)}`));
    return row;
  }

  function drawTasks(list, tasks) {
    list.replaceChildren(...tasks.map(taskRow));
    void list.offsetWidth; // kao kod nivoa: prvo stanje pre leta, pa se traka puni
    list.querySelectorAll('.level__fill').forEach((fill, i) => fill.style.setProperty('--part', tasks[i].value / tasks[i].task.goal));
  }

  // --- Koji deo stranice se vidi ------------------------------------------------

  function show(view) {
    if (app.dataset.view !== view) shownAt = performance.now();
    app.dataset.view = view;
    for (const id of ['home', 'pick', 'tasks', 'stats', 'account', 'challenge', 'garage', 'question', 'verdict', 'result']) $(id).hidden = id !== view;
    $('tag').hidden = view !== 'flight';
    if (view !== 'flight' && view !== 'verdict') $('zone').hidden = true;
    const playing = view === 'question' || view === 'flight' || view === 'verdict';
    for (const id of ['odometer', 'pips', 'quit']) $(id).hidden = !playing;
    $('how').hidden = $('stats-open').hidden = view !== 'home';
    $('account-open').hidden = view !== 'home' || !Cloud.ready;
    $('version').hidden = view !== 'home';
    Scene.setStage(playing ? 'play' : ['stats', 'pick', 'tasks', 'account', 'challenge'].includes(view) ? 'home' : view);
    Scene.setRuler(playing);
    Sound.background(playing ? 'sky' : ['home', 'pick', 'tasks', 'stats', 'account', 'challenge'].includes(view) ? 'village' : null);
  }

  // Brz dupli Enter ne sme da preskoči presudu ili rezultat.
  const tooSoon = () => performance.now() - shownAt < 300;

  // --- Početna --------------------------------------------------------------------

  const time = (seconds) => [seconds / 3600, (seconds / 60) % 60, seconds % 60].map((n) => String(Math.floor(n)).padStart(2, '0')).join(':');

  function drawHome() {
    const number = today();
    const daily = data.daily?.number === number ? data.daily : null;
    const total = daily?.answers.reduce((sum, answer) => sum + answer.points, 0) ?? 0;
    $('daily-far').textContent = daily?.finished ? Rules.formatAltitude(Rules.altitudeFor(total)) : `#${number}`;
    $('daily-note').textContent = !daily ? '7 pitanja, danas ista za sve'
      : daily.finished ? `Novi let za ${time(Rules.belgradeNow().secondsToMidnight)}`
        : `Nastavi od ${daily.answers.length + 1}. pitanja`;
    for (const mode of ['classic', 'endless']) {
      const best = data.best[mode];
      $(`${mode}-far`).replaceChildren(...(best ? [make('small', '', 'Rekord '), Rules.formatAltitude(Rules.altitudeFor(best))] : []));
    }
    $('garage-sum').textContent = data.coins ? coins(data.coins) : 'Doteraj auto';
    drawToday(number);
  }

  // Tabla sa napretkom: nivo, niz i zadaci za danas.
  function drawToday(number) {
    const now = Levels.at(Stats.total(data.stats));
    $('level-now').textContent = `Nivo ${now.level}`;
    $('level-title').textContent = `: ${now.title}`;
    $('level-left').textContent = `još ${Rules.withDots(now.left)}`;
    $('level-part').style.setProperty('--part', now.part);

    const days = Store.streakOn(data, number);
    const left = Garage.untilReward(days);
    $('streak').replaceChildren(`Niz: ${daysText(days)}`, make('span', 'today__next', `, još ${left} do nagrade`));
    $('streak-days').replaceChildren(...Array.from({ length: Garage.STREAK.days }, (_, i) => make('i', i < Garage.STREAK.days - left ? 'is-on' : '')));
    $('streak-count').textContent = daysText(days);

    const tasks = Tasks.list(data, number);
    const ready = tasks.filter(({ done }) => done).length;
    const all = ready === tasks.length;
    $('tasks-count').textContent = `${ready}/${tasks.length}`;
    $('tasks-prize').textContent = all ? 'Sva tri, svaka čast!' : `${coins(Tasks.COINS)} svaki, +${Tasks.ALL} za sva tri`;
    $('tasks-today').replaceChildren(...tasks.map(({ task, value, done }) => {
      const row = make('span', done ? 'today__task is-done' : 'today__task');
      row.append(make('i'), make('span', '', task.text.replace('u kategoriji', 'u')), make('b', '', done ? 'Urađeno!' : `${Rules.withDots(value)}/${Rules.withDots(task.goal)}`));
      return row;
    }));
    $('tasks-open').classList.toggle('is-done', all);
    $('tasks-open').setAttribute('aria-label', `Dnevni zadaci: urađeno ${ready} od ${tasks.length}`);
  }

  // Ono što CSS ne može sam da izmeri: dokle je trava, a dokle auto u letu i u
  // garaži, i koliki je piksel scene. Stubovi putokaza se spuštaju do trave, tabla sa
  // odgovorom staje ispod auta, a postolje u garaži tačno pod točkove.
  function measure() {
    const grass = Scene.wheelsAt('home') - 3 * Scene.scale;
    const sizes = { grass, pole: Math.max(0, grass - $('ways').getBoundingClientRect().top), car: Scene.wheelsAt('play') + 14, floor: Scene.wheelsAt('garage'), pixel: Scene.scale };
    for (const [name, size] of Object.entries(sizes)) app.style.setProperty(`--${name}`, `${size}px`);
  }

  function goHome() {
    flight++;
    session = null;
    dare = null;
    if (Challenge.idFrom(location.search)) history.replaceState(null, '', location.pathname); // osvežavanje ne vraća na izazov
    stopClock();
    show('home');
    drawHome();
    Scene.setBalloons(Scene.startColors);
    Scene.fall();
    requestAnimationFrame(measure);
  }

  // --- Brojač visine i kockice za pitanja -------------------------------------------

  const reels = [];

  function buildOdometer() {
    for (let i = 0; i < 6; i++) {
      const cell = make('span', 'odometer__cell');
      const reel = make('span', 'odometer__reel');
      for (const digit of '01234567890') reel.append(make('span', '', digit));
      cell.append(reel);
      $('odometer').append(cell);
      reels.unshift({ cell, reel, shown: null });
    }
    $('odometer').append(make('span', 'odometer__unit', 'm'));
  }

  // Cifre se okreću kao na pravom brojaču: desna stalno, ostale kad ona pređe devet.
  function turnOdometer(meters) {
    const far = meters >= 100000;
    const exact = far ? meters / 1000 : meters;
    const value = Scene.moving ? exact : Math.round(exact);
    let turn = value % 1;
    $('odometer').lastElementChild.textContent = far ? 'km' : 'm';
    reels.forEach((item, i) => {
      const digit = Math.floor(value / 10 ** i) % 10;
      const next = `translateY(calc(var(--digit) * ${-(digit + turn)}))`;
      if (item.shown !== next) item.reel.style.transform = item.shown = next;
      if (i === 5) item.cell.hidden = value < 10 ** i;
      turn = Math.max(0, digit + turn - 9);
    });
  }

  function drawPips() {
    const { answers, items, mode, lives } = session;
    const pips = mode === 'endless'
      ? Array.from({ length: Rules.LIVES }, (_, i) => make('li', `life${i < lives ? '' : ' is-gone'}`))
      : items.map((_, i) => {
        const pip = make('li', `pip${i === answers.length ? ' pip--now' : ''}`);
        if (answers[i]) pip.dataset.points = answers[i].points;
        return pip;
      });
    $('pips').replaceChildren(...pips);
    $('pips').setAttribute('aria-label', mode === 'endless' ? `Baloni: ${lives} od ${Rules.LIVES}` : `Odgovoreno ${answers.length} od ${items.length}`);
  }

  // --- Izbor kategorija za klasični let ----------------------------------------------

  let picked = new Set(); // id uključenih kategorija dok je tabla otvorena

  // Kategorije za klasični let. Prazan izbor ne može da se sačuva, ali zapis može da bude pokvaren.
  function chosen() {
    const list = QUESTIONS.filter(({ id }) => !data.skipped.includes(id));
    return list.length ? list : QUESTIONS;
  }

  function buildPick() {
    $('pick-list').replaceChildren(...QUESTIONS.map(({ id, name, color }) => {
      const button = make('button', 'pick__one', name);
      button.type = 'button';
      button.dataset.category = id;
      button.style.setProperty('--category', color);
      button.addEventListener('click', () => {
        Sound.play('click');
        if (!picked.delete(id)) picked.add(id);
        drawPick();
      });
      const item = make('li');
      item.append(button);
      return item;
    }));
  }

  function drawPick() {
    const count = picked.size;
    for (const button of $('pick-list').querySelectorAll('button')) button.setAttribute('aria-pressed', picked.has(button.dataset.category));
    $('pick-all').textContent = count ? 'Isključi sve' : 'Uključi sve';
    $('pick-go').disabled = !count;
    $('pick-note').textContent = !count ? 'Uključi bar jednu kategoriju.'
      : `Uključeno: ${count} od ${QUESTIONS.length}.${count < Rules.PER_GAME ? ` Rekord se računa od ${Rules.PER_GAME} kategorija.` : ''}`;
  }

  function openPick() {
    Sound.play('click');
    picked = new Set(chosen().map(({ id }) => id));
    drawPick();
    $('pick-challenges').hidden = !Cloud.ready || !data.challenges.length;
    show('pick');
    $('pick').scrollTop = 0;
    $('pick-go').focus({ preventScroll: true });
  }

  function closePick() {
    Sound.play('click');
    goHome();
    document.querySelector('[data-mode="classic"]').focus({ preventScroll: true });
  }

  function takePicked() {
    data.skipped = QUESTIONS.map(({ id }) => id).filter((id) => !picked.has(id));
    save();
    start('classic');
  }

  // --- Pitanje ----------------------------------------------------------------------

  // `items` su pitanja iz izazova. Bez njih let dobija svoja.
  function start(mode, items = null) {
    flight++;
    Sound.play('click');
    if (mode === 'daily') {
      const number = today();
      const saved = data.daily?.number === number ? data.daily : null;
      session = Session.create({ mode, number, items: Rules.dailySet(QUESTIONS, number), answers: saved?.answers });
      if (saved?.finished) return finish();
    } else {
      session = Session.create({
        mode,
        items: items ?? (mode === 'classic' ? Rules.classicSet(chosen(), data.recent) : Rules.endlessQueue(QUESTIONS)),
      });
    }
    // sa samo nekoliko omiljenih kategorija rekord bi bio prelak
    session.ranked = mode !== 'classic' || (items ? new Set(items.map(({ category }) => category.id)).size : chosen().length) >= Rules.PER_GAME;

    const earned = session.answers.filter((answer) => answer.points && questionById.has(answer.id)).map((answer) => questionById.get(answer.id).category.color);
    Scene.setBalloons([...Scene.startColors, ...earned]);
    Scene.setBest(session.ranked ? Rules.altitudeFor(data.best[mode]) : 0);
    if (session.points) Scene.jumpTo(Rules.altitudeFor(session.points));
    else Scene.fall(0.9);
    zone = Rules.zoneIndexFor(Rules.altitudeFor(session.points));
    ask();
  }

  // Polje dobija fokus odmah posle klika, jer telefon samo tada diže tastaturu.
  function ask() {
    const { category, question } = Session.current(session);
    const number = session.answers.length + 1;
    $('category').textContent = category.name;
    $('category').style.setProperty('--category', category.color);
    $('progress').textContent = session.mode === 'endless' ? `${number}. pitanje` : `${number} od ${session.items.length}`;
    $('prompt').textContent = question.text;
    input.value = '';
    hint(''); // poruka o odbijenom odgovoru ne sme da pređe na sledeće pitanje
    $('question').classList.remove('is-shaking');
    drawPips();
    show('question');
    input.focus({ preventScroll: true });
    startClock();
  }

  function hint(text, refused = false) {
    if ($('hint').textContent !== text) $('hint').textContent = text;
    $('hint').classList.toggle('is-refused', refused);
  }

  function startClock() {
    stopClock();
    const ready = performance.now() + COUNTDOWN * 1000;
    clock = { ready, end: ready + Rules.SECONDS * 1000, timer: setInterval(tickClock, 100), shown: null, running: false };
    $('clock').classList.remove('is-late');
    tickClock();
  }

  function stopClock() {
    if (clock) clearInterval(clock.timer);
    clock = null;
  }

  function tickClock() {
    const now = performance.now();
    if (now < clock.ready) {
      $('seconds').textContent = Rules.SECONDS;
      $('clock').style.setProperty('--part', 1);
      if (!$('hint').classList.contains('is-refused')) hint(`Sat kreće za ${Math.ceil((clock.ready - now) / 1000)}.`);
      return;
    }
    if (!clock.running) {
      clock.running = true;
      if (!$('hint').classList.contains('is-refused')) hint('Šta bi reklo najviše ljudi?');
    }
    const left = Math.max(0, (clock.end - now) / 1000);
    const seconds = Math.ceil(left);
    $('clock').style.setProperty('--part', left / Rules.SECONDS);
    if (seconds !== clock.shown) {
      clock.shown = seconds;
      $('seconds').textContent = seconds;
      $('clock').classList.toggle('is-late', seconds <= 5);
      if (seconds <= 5 && seconds > 0) Sound.play('tick');
    }
    if (left <= 0) timeUp();
  }

  // Kad vreme istekne, važi ono što je ukucano, ako ga ima na spisku.
  function timeUp() {
    $('leave').close();
    settle(Session.judge(session, input.value).accept);
  }

  function submit(event) {
    event.preventDefault();
    if (!clock) return;
    const { accept, refuse, unknown } = Session.judge(session, input.value);
    if (accept) return settle(accept);
    if (unknown) Session.remember(session, input.value);
    Sound.play('refuse');
    hint(refuse, true);
    input.focus({ preventScroll: true });
    input.select();
    $('question').classList.remove('is-shaking');
    void $('question').offsetWidth; // da animacija krene ispočetka
    $('question').classList.add('is-shaking');
  }

  // --- Let ---------------------------------------------------------------------------

  async function settle(accepted) {
    const id = flight;
    const { category } = Session.current(session);
    stopClock();
    const outcome = Session.answer(session, accepted);
    // coins i dnevni let se pamte odmah, pa se ne gube ni ako se stranica zatvori pre rezultata
    if (outcome.over) {
      session.earned = Garage.earn(data, session.points);
      const before = Stats.total(data.stats);
      const categoryOf = (question) => questionById.get(question)?.category.id;
      const ranks = Ranks.list(data.stats);
      Stats.add(data.stats, session, categoryOf);
      session.ranks = Ranks.earn(data, ranks);
      session.tasks = Tasks.earn(data, today(), session, categoryOf);
      session.climb = { before, coins: Levels.earn(data, before, Stats.total(data.stats)) };
    }
    if (session.mode === 'daily') session.reward = Store.saveDaily(data, session.number, session.answers, outcome.over);
    if (outcome.over) session.badges = Badges.earn(data, session);
    if (outcome.over || session.mode === 'daily') save();

    input.blur();
    drawPips();
    $('tag-answer').textContent = outcome.label ?? 'Bez odgovora';
    $('tag-points').textContent = outcome.points ? `+${outcome.points}` : '';
    show('flight');

    if (outcome.points) {
      const seconds = FLIGHT_SECONDS[outcome.points];
      if (session.mode !== 'endless' || outcome.restored) {
        Scene.addBalloon(category.color);
        Sound.play('inflate');
      }
      Sound.play('fly', seconds);
      await Scene.fly(outcome.to, seconds);
      if (outcome.to === Rules.altitudeFor(Infinity)) await wait(1800); // da se Mesec i vidi, pre nego što ga tabla pokrije
    } else {
      Scene.stall();
      Sound.play('stall');
      await wait(700);
      if (id === flight && outcome.popped) {
        Scene.popBalloon();
        Sound.play('pop');
      }
      await wait(600);
    }
    if (id === flight) judge(outcome);
  }

  // Na svakom kadru: brojač i tabla kad se uđe u novu zonu.
  function follow() {
    if ($('odometer').hidden) return;
    const meters = Scene.altitude;
    turnOdometer(meters);
    const now = Rules.zoneIndexFor(meters + 0.5);
    if (now <= zone || app.dataset.view !== 'flight') return;
    zone = now;
    $('zone-name').textContent = Rules.ZONES[now].name;
    $('zone-note').textContent = withCar(Rules.ZONES[now].note);
    $('zone').hidden = false;
    Sound.play(now === Rules.ZONES.length - 1 ? 'moon' : 'zone');
  }

  function judge(outcome) {
    const { gear } = Rules.tierFor(outcome.points);
    const { x, y, sign } = GEARS[outcome.points];
    const shifter = document.querySelector('.shifter');
    shifter.dataset.points = outcome.points;
    shifter.style.setProperty('--gx', `${x}px`);
    shifter.style.setProperty('--gy', `${y}px`);
    $('knob-text').textContent = sign;

    // nova zona se vidi i ovde, jer u letu često promakne
    const reached = Rules.zoneIndexFor(outcome.to);
    $('verdict-zone').hidden = reached <= Rules.zoneIndexFor(outcome.from);
    $('verdict-zone-name').textContent = Rules.ZONES[reached].name;
    $('verdict-zone-note').textContent = withCar(Rules.ZONES[reached].note);
    zone = reached;

    const height = Rules.formatAltitude(outcome.to);
    const balloons = session.lives === 1 ? 'Ostao je još 1 balon.' : `Ostala su još ${session.lives} balona.`;
    $('verdict-gear').textContent = gear;
    $('verdict-answer').textContent = outcome.label ?? 'Bez odgovora';
    $('verdict-points').textContent = outcome.points ? `+${outcome.points}` : '';
    $('verdict-note').textContent = outcome.popped ? (session.lives ? `Pukao je balon. ${balloons}` : 'Pukao je i poslednji balon.')
      : outcome.restored ? 'Peta brzina vraća balon!' : withCar(pick(COMMENTS[outcome.points]));
    $('next').textContent = outcome.over ? 'Kraj leta' : 'Dalje';
    $('zone').hidden = true;
    show('verdict');
    $('next').focus({ preventScroll: true });
    Sound.play(outcome.points);
    $('live').textContent = withCar(`${gear}, ${points(outcome.points)}. {Auto} je na ${height}.`);
  }

  function next() {
    if (tooSoon()) return;
    if (Session.isOver(session)) finish();
    else ask();
  }

  // --- Kraj ----------------------------------------------------------------------------

  function finish() {
    const record = session.ranked && Store.saveBest(data, session.mode, session.points);
    if (session.mode === 'classic') Store.saveRecent(data, session.answers.map((answer) => answer.id));
    if (session.challenge) data.challenges = Challenge.add(data.challenges, Challenge.entry(session.challenge, session, today()));
    save();
    if (session.challenge) sendDare(session.challenge).catch(() => {}); // ako ne uspe, šalje se kad se tabla otvori
    showResult(record);
    playResult([
      record && ['record', 1],
      session.earned && ['coins', 0.7],
      session.climb?.coins && ['level', 1],
      session.tasks?.coins && ['task', 0.8],
      (session.ranks?.length || session.badges?.length) && ['medal', 1],
    ]);
  }

  // Zvuci na kraju leta idu jedan za drugim: [ime, koliko sekundi čeka sledeći].
  function playResult(sounds) {
    let at = 0;
    for (const [name, seconds] of sounds.filter(Boolean)) {
      setTimeout(() => app.dataset.view === 'result' && Sound.play(name), at * 1000);
      at += seconds;
    }
  }

  function answerRow(answer) {
    const { question } = questionById.get(answer.id);
    const row = make('details', 'answer');
    const summary = make('summary');
    const text = make('span', 'answer__text');
    text.append(make('span', '', question.text), make('strong', '', answer.label ?? 'bez odgovora'));
    summary.append(badge(answer.points), text);

    const table = make('ol', 'table');
    for (const { place, label, points: worth } of Matcher.board(question)) {
      const line = make('li', place === answer.place ? 'is-own' : '');
      line.append(make('span', '', `${place}.`), make('span', '', label), make('span', '', worth));
      table.append(line);
    }
    row.append(summary, table);
    if (answer.label && !answer.place) row.append(make('p', 'table__own', `Tvoj odgovor nije na tabli: ${answer.label}, ${points(answer.points)}.`));
    const item = make('li');
    item.append(row, ...Session.unrecognized(answer).map((text) => reportRow(question, text)));
    return item;
  }

  // Red ispod pitanja: odgovor koji igra nije prepoznala i dugme da se prijavi.
  function reportRow(question, text) {
    const row = make('div', 'report');
    const button = make('button', 'report__button', 'Treba da važi');
    const report = { question, text };
    button.type = 'button';
    button.setAttribute('aria-pressed', false);
    button.setAttribute('aria-label', `Treba da važi: ${text}`);
    button.addEventListener('click', () => {
      const on = !reports.includes(report);
      reports = on ? [...reports, report] : reports.filter((other) => other !== report);
      button.setAttribute('aria-pressed', on);
      row.after(reportStatus);
      sendReports();
    });
    row.append(make('span', '', `Nije prepoznato: ${text}`), button);
    return row;
  }

  // Svaki klik kopira sve što je do tada označeno, pa je na kraju dovoljna jedna poruka.
  async function sendReports() {
    Sound.play('click');
    reportStatus.textContent = '';
    if (!reports.length) return;
    const count = reports.length;
    const copied = count === 1 ? 'Kopirano! Pošalji poruku autoru igre.'
      : `${Rules.plural(count, 'Kopiran je', 'Kopirana su', 'Kopirano je')} ${count} ${Rules.plural(count, 'odgovor', 'odgovora', 'odgovora')}. Pošalji poruku autoru igre.`;
    await copy(Rules.reportText(reports), reportStatus, copied, 'Prijava odgovora');
    $('live').textContent = reportStatus.textContent;
  }

  function showResult(record = false) {
    const { mode, number, answers } = session;
    const meters = Rules.altitudeFor(session.points);
    const known = answers.filter((answer) => questionById.has(answer.id));
    const place = Rules.ZONES[Rules.zoneIndexFor(meters)].name;
    $('result-title').textContent = mode === 'daily' ? `Dnevni let #${number}` : session.challenge ? 'Izazov' : mode === 'classic' ? 'Klasični let' : 'Beskrajni let';
    $('result-challenge').hidden = mode !== 'classic' || !Cloud.ready;
    $('result-challenge').textContent = session.challenge ? 'Tabla izazova' : 'Izazovi prijatelje';
    $('result-height').textContent = Rules.formatAltitude(meters);
    $('result-zone').textContent = mode === 'endless'
      ? `${place}, ${answers.length} ${Rules.plural(answers.length, 'pitanje', 'pitanja', 'pitanja')}`
      : `${place}, ${session.points} od 700 poena`;
    $('result-record').hidden = !record;
    $('result-pay').hidden = !session.earned; // kad se gotov dnevni let ponovo otvori, coins su već u garaži
    $('result-pay').textContent = `+${coins(session.earned ?? 0)}`;
    $('result-reward').hidden = !session.reward;
    $('result-reward').textContent = `+${coins(session.reward ?? 0)} za niz od ${daysText(data.streak.days)}!`;
    const tasks = session.tasks ?? { moved: [] };
    $('result-tasks').hidden = !tasks.moved.length;
    $('result-tasks-all').hidden = !tasks.all;
    $('result-tasks-all').textContent = `Sva tri zadatka! +${coins(Tasks.ALL)}`;
    const won = session.badges ?? [];
    const ranks = session.ranks ?? [];
    $('result-badges').hidden = !won.length && !ranks.length;
    $('result-badges').replaceChildren(...ranks.map(({ category, rank }) =>
      medal({ name: `${rank.name}: ${category.name}` }, `${points(rank.from)} u kategoriji. +${coins(rank.coins)}`, true, Sprites.rank(rank.id))), ...won.map((one) => medal({ ...one, name: `Novi bedž: ${one.name}` }, one.note)));
    $('again').textContent = mode === 'daily' ? 'Klasični let' : 'Još jedan let';
    $('share-status').textContent = '';
    reports = [];
    reportStatus.textContent = '';
    $('answers').replaceChildren(...known.map(answerRow));
    show('result');
    const level = drawResultLevel();
    drawTasks($('result-tasks-list'), tasks.moved);
    $('result').scrollTop = 0;
    if (mode === 'daily' && !Scene.moving) Scene.jumpTo(meters);
    $('again').focus({ preventScroll: true });
    $('live').textContent = withCar(`Kraj leta. {Auto} je stigao do ${Rules.formatAltitude(meters)}.${session.earned ? ` Zarada je ${coins(session.earned)}.` : ''}${tasks.coins ? ` Zadaci su doneli ${coins(tasks.coins)}.` : ''}${session.reward ? ` Nagrada za niz je ${coins(session.reward)}.` : ''}${level}${ranks.map(({ category, rank }) => ` ${rank.name}: ${category.name}, +${coins(rank.coins)}.`).join('')}${won.map(({ name }) => ` Novi bedž: ${name}.`).join('')}`);
  }

  // Vraća rečenicu za čitač ekrana kad je dostignut nov nivo.
  function drawResultLevel() {
    const total = Stats.total(data.stats);
    const { before = total, coins: prize = 0 } = session.climb ?? {}; // gotov dnevni let ponovo otvoren
    const now = Levels.at(total);
    const text = prize ? `Nov nivo! +${coins(prize)}. ${now.fresh ? withCar(now.note) : ''}`.trim() : undefined;
    $('result-level').classList.toggle('is-new', prize > 0);
    drawLevel($('result-level'), total, { before, note: text });
    return prize ? ` Nov nivo ${now.level}: ${now.title}, +${coins(prize)}.` : '';
  }

  function share() {
    Sound.play('click');
    return deliver(Rules.shareText({ ...session, link: Rules.publicLink(location) }), $('share-status'), 'Rezultat za deljenje');
  }

  // Na telefonu otvara deljenje, a na računaru kopira.
  async function deliver(text, status, label) {
    const framed = window.self !== window.top;
    if (navigator.share && !framed && matchMedia('(pointer: coarse)').matches) {
      try {
        await navigator.share({ text });
        return;
      } catch (error) {
        if (error.name === 'AbortError') return;
      }
    }
    await copy(text, status, 'Kopirano! Nalepi gde hoćeš.', label);
  }

  // Kad pregledač ne da da se kopira, tekst se prikaže da ga igrač kopira sam.
  async function copy(text, status, done, label) {
    try {
      await navigator.clipboard.writeText(text);
      status.textContent = done;
    } catch {
      const area = make('textarea', '', text);
      area.readOnly = true;
      area.setAttribute('aria-label', label);
      status.replaceChildren('Kopiraj odavde:', area);
      area.select();
    }
  }

  // --- Garaža ----------------------------------------------------------------------------

  const wares = []; // { shelf, item, button, price } za sve na policama i na postolju
  let tried = null; // komad koji se gleda na autu
  let enteredFrom = 'home';

  function buildShelves() {
    for (const shelf of Garage.SHELVES) {
      const list = make('ul', `shelf shelf--${shelf.id}`);
      for (const item of shelf.items) {
        const button = make('button', 'ware');
        const price = make('span', 'ware__price');
        button.type = 'button';
        button.append(make('canvas'), price);
        if (shelf.id === 'car') price.before(make('span', 'ware__name', item.name));
        button.addEventListener('click', () => tryOn(ware));
        const ware = { shelf, item, button, price };
        wares.push(ware);
        const place = make('li');
        place.append(button);
        list.append(place);
      }
      if (shelf.id === 'paint') $('stand').append(list); // boje su kockice na postolju ispod auta
      else $('shelves').append(make('h3', 'shelf__name', shelf.name), list);
    }
  }

  // Izgled auta u garaži: sve što je izabrano, a preko toga komad koji se gleda.
  const triedLook = () => ({ ...Garage.look(data), [tried.shelf.id]: tried.item });

  function drawGarage() {
    const look = triedLook();
    for (const { shelf, item, button, price } of wares) {
      const own = Garage.owns(data, item);
      const used = item === Garage.inUse(data, shelf);
      button.firstChild.replaceWith(Sprites.icon(shelf.id, item, look));
      price.textContent = !own ? Rules.withDots(item.price) : !used ? 'tvoje' : shelf.id === 'car' ? 'voziš' : 'na autu';
      button.setAttribute('aria-label', `${item.name}, ${own ? price.textContent : coins(item.price)}`);
      button.setAttribute('aria-pressed', item === (shelf.id === 'paint' ? look.paint : tried.item));
      button.classList.toggle('is-locked', !own);
      button.classList.toggle('is-used', used);
    }
    const { item } = tried;
    const missing = item.price - data.coins;
    $('garage-money').textContent = coins(data.coins);
    $('ware-name').textContent = item.name;
    $('ware-note').textContent = item.note;
    $('buy').hidden = Garage.owns(data, item);
    $('buy').disabled = missing > 0;
    $('buy').textContent = missing > 0 ? `Fali još ${coins(missing)}` : `Kupi za ${coins(item.price)}`;
  }

  // Klik na robu: svoje odmah ide na auto, a tuđe se samo isproba.
  function tryOn(ware) {
    tried = ware;
    if (Garage.owns(data, ware.item)) {
      Garage.use(data, ware.shelf, ware.item);
      save();
    }
    Scene.setLook(triedLook(), true);
    Sound.play('click');
    drawGarage();
  }

  function buy() {
    if (!Garage.buy(data, tried.shelf, tried.item)) return;
    save();
    Sound.play('buy');
    drawGarage();
    tried.button.focus({ preventScroll: true }); // dugme za kupovinu je upravo nestalo
    $('live').textContent = `Kupljeno: ${tried.item.name}. Imaš još ${coins(data.coins)}.`;
  }

  function openGarage() {
    Sound.play('click');
    enteredFrom = app.dataset.view;
    tried = wares.find(({ shelf, item }) => item === Garage.inUse(data, shelf));
    show('garage');
    drawGarage();
    $('shelves').scrollTop = 0;
    tried.button.focus({ preventScroll: true });
  }

  function closeGarage() {
    Sound.play('click');
    Scene.setLook(Garage.look(data)); // što nije kupljeno, ostaje na polici
    if (enteredFrom === 'result') {
      show('result');
      $('result-garage').focus({ preventScroll: true });
    } else {
      goHome();
      $('garage-open').focus({ preventScroll: true });
    }
  }

  // --- Dnevni zadaci ---------------------------------------------------------------------

  let tasksDay = 0; // dan koji je na tabli, da se u ponoć pokažu novi zadaci

  function tickTasks() {
    $('tasks-time').textContent = time(Rules.belgradeNow().secondsToMidnight);
    if (tasksDay === today()) return;
    tasksDay = today();
    const tasks = Tasks.list(data, tasksDay);
    const all = tasks.every(({ done }) => done);
    drawTasks($('tasks-list'), tasks);
    $('tasks-all').classList.toggle('is-done', all);
    $('tasks-all').textContent = all ? 'Sve je urađeno za danas. Svaka čast!' : `Za sva tri dobijaš još ${coins(Tasks.ALL)}.`;
  }

  function openTasks() {
    Sound.play('click');
    tasksDay = 0;
    tickTasks();
    show('tasks');
    $('tasks').scrollTop = 0;
    $('tasks-close').focus({ preventScroll: true });
  }

  function closeTasks() {
    Sound.play('click');
    goHome();
    $('tasks-open').focus({ preventScroll: true });
  }

  // --- Statistika ------------------------------------------------------------------------

  function drawStats() {
    const { stats, best } = data;
    const { flights, average } = Stats.summary(stats);
    const streak = Store.streakOn(data, today());
    const height = (total) => Rules.formatAltitude(Rules.altitudeFor(total));
    const fact = (name, value, note) => {
      const box = make('div');
      box.append(make('dt', '', name), make('dd', 'stats__value', value));
      if (note) box.append(make('dd', 'stats__note', note));
      return box;
    };

    const { daily, classic, endless } = stats.flights;
    $('stats-numbers').replaceChildren(
      fact('Letovi', Rules.withDots(flights), `dnevni ${daily}, klasični ${classic}, beskrajni ${endless}`),
      fact('Najviši let', height(Math.max(...Object.values(best)))),
      fact('Prosečan let', average === null ? '–' : height(average), average === null ? '' : `${points(average)}, bez beskrajnih`),
      fact('Niz', daysText(streak), `najduži: ${stats.longest}, još ${Garage.untilReward(streak)} do nagrade`),
    );
    drawLevel($('stats-level'), Stats.total(stats));
    $('stats-empty').hidden = flights > 0;
    $('stats-more').hidden = !flights;

    const most = Math.max(1, ...Object.values(stats.tiers));
    $('stats-tiers').replaceChildren(...Rules.TIERS.map(({ points: value }) => {
      const count = stats.tiers[value];
      const line = make('li');
      const bar = make('span', 'stats__bar');
      bar.dataset.points = value;
      bar.style.setProperty('--part', count / most);
      line.append(badge(value), bar, make('span', 'stats__count', `${Rules.withDots(count)}×`));
      return line;
    }));

    $('ranks-count').textContent = `${Ranks.count(stats)} od ${QUESTIONS.length * Ranks.LIST.length} medalja`;
    $('ranks').replaceChildren(...Ranks.list(stats).map(rankRow));

    const has = ({ id }) => data.badges.includes(id);
    $('badges-count').textContent = `${Badges.LIST.filter(has).length} od ${Badges.LIST.length}`;
    $('badges').replaceChildren(...Badges.LIST.map((one) => medal(one, has(one) ? one.note : one.how, has(one))));
  }

  // Red za kategoriju: medalja, ime i koliko poena fali do sledeće.
  function rankRow({ category, points: value, rank, next, part }) {
    const row = make('li', 'rank');
    const image = Sprites.rank(rank?.id);
    image.setAttribute('role', 'img');
    image.setAttribute('aria-label', rank?.name ?? 'Bez medalje');
    const name = make('span', 'tab', category.name);
    name.style.setProperty('--category', category.color);
    const bar = make('span', 'level__bar');
    const fill = make('span', 'level__fill');
    fill.style.setProperty('--part', part);
    bar.append(fill);
    row.append(image, name, make('span', 'rank__note', next ? `još ${Rules.withDots(next.from - value)} do ${next.to}` : points(value)), bar);
    return row;
  }

  function openStats() {
    Sound.play('click');
    drawStats();
    show('stats');
    $('stats').scrollTop = 0;
    $('stats-close').focus({ preventScroll: true });
  }

  function closeStats() {
    Sound.play('click');
    goHome();
    $('stats-open').focus({ preventScroll: true });
  }

  // --- Izazovi ---------------------------------------------------------------------------

  // Šta je na tabli izazova: { step, id, from, results, items, note }
  // step: list, loading, new, invite, board, error
  let dare = null;

  const played = (id) => data.challenges.find((one) => one.id === id);
  const heightOf = (total) => Rules.formatAltitude(Rules.altitudeFor(total));
  const dareLink = (id) => `${location.origin}${location.pathname}?izazov=${id}`;

  function squares(answers) {
    const box = make('span', 'dare__squares');
    box.setAttribute('aria-hidden', true);
    box.append(...answers.map((value) => {
      const one = make('i', 'pip');
      one.dataset.points = value;
      return one;
    }));
    return box;
  }

  function drawDare() {
    if (!dare) return;
    const { step, results = [], note = '' } = dare;
    const best = results[0];
    const own = results.find((row) => row.own);
    $('challenge-title').textContent = step === 'list' ? 'Moji izazovi' : 'Izazov';
    $('challenge-text').textContent = {
      list: 'Otvori izazov da vidiš ko je leteo i pošalješ link još nekom.',
      new: `Tvoj let: ${session ? heightOf(session.points) : ''}. Napravi izazov i pošalji link, a prijatelji igraju istih 7 pitanja.`,
      invite: best ? `${best.name} vodi sa ${heightOf(best.points)}${results.length > 1 ? `, a igralo je ${results.length}` : ''}. Možeš li više? Čeka te istih 7 pitanja.` : 'Čeka te 7 pitanja, istih za sve koji imaju link.',
      board: !results.length ? 'Na tabli trenutno nema nikoga.' : own && results.length < 2 ? 'Za sada si ovde samo ti. Pošalji link prijateljima!' : '',
    }[step] ?? '';
    $('challenge-text').hidden = !$('challenge-text').textContent;
    $('challenge-form').hidden = step !== 'new' && step !== 'invite';
    $('challenge-go').textContent = step === 'new' ? 'Napravi izazov' : 'Prihvati izazov';
    $('challenge-go').disabled = Boolean(dare.busy);
    $('challenge-board').hidden = step !== 'board' && step !== 'list';
    $('challenge-status').textContent = step === 'loading' ? 'Učitavam izazov…' : note;
    $('challenge-buttons').hidden = step !== 'board' && step !== 'error';
    $('challenge-send').hidden = step !== 'board';
    $('challenge-refresh').textContent = step === 'error' ? 'Probaj ponovo' : 'Osveži tablu';
    $('challenge-refresh').hidden = Boolean(dare.gone);
    $('challenge-remove').hidden = step !== 'board' || !own;
    $('challenge-note').textContent = step === 'new' || step === 'invite' ? 'Nadimak i rezultat vidi svako ko ima link. Ne upisuj puno ime i prezime.' : '';
    if (step === 'board') {
      $('challenge-board').replaceChildren(...results.map((row) => {
        const line = make('li', row.own ? 'dare__row is-own' : 'dare__row');
        line.append(make('span', 'dare__place', `${row.place}.`), make('strong', 'dare__name', row.own ? `${row.name} (ti)` : row.name), make('span', 'dare__far', heightOf(row.points)), squares(row.answers));
        return line;
      }));
    } else if (step === 'list') {
      $('challenge-board').replaceChildren(...[...data.challenges].reverse().map((one) => {
        const line = make('li');
        const button = make('button', 'dare__row dare__open');
        const ago = today() - one.day;
        button.type = 'button';
        button.append(make('strong', 'dare__name', ago < 1 ? 'Danas' : ago === 1 ? 'Juče' : `Pre ${daysText(ago)}`), make('span', 'dare__far', heightOf(one.points)), squares(one.answers));
        button.addEventListener('click', () => { Sound.play('click'); openDare(one.id, 'list'); });
        line.append(button);
        return line;
      }));
    }
  }

  // Menja tablu samo ako je igrač još na istom izazovu.
  function setDare(mine, changes) {
    if (dare !== mine) return false;
    Object.assign(dare, changes);
    drawDare();
    return true;
  }

  async function sendDare(id) {
    const one = played(id);
    if (!one || one.sent) return;
    await Cloud.sendResult(id, { name: data.name, points: one.points, answers: one.answers });
    data.challenges = data.challenges.map((other) => (other.id === id ? { ...other, sent: true } : other));
    save();
  }

  function showDare(next) {
    dare = next;
    $('challenge-name').value = data.name;
    show('challenge');
    drawDare();
    $('challenge').scrollTop = 0;
  }

  // Tabla za onoga ko je već igrao, a poziv za onoga ko nije.
  async function openDare(id, from) {
    showDare({ step: 'loading', id, from });
    $('challenge-close').focus({ preventScroll: true });
    const mine = dare;
    try {
      let unsent = false;
      await sendDare(id).catch(() => { unsent = true; });
      const found = await Cloud.getChallenge(id);
      if (!found) {
        setDare(mine, { step: 'error', gone: true, note: 'Ovog izazova nema. Proveri da li je link ceo.' });
        return;
      }
      const results = Challenge.board(found.results, found.me);
      if (played(id) || results.some(({ own }) => own)) {
        setDare(mine, { step: 'board', results, note: unsent ? 'Tvoj rezultat još nije poslat. Probaj „Osveži tablu”.' : '' });
        return;
      }
      const items = Challenge.itemsFor(found.questions);
      if (!items) setDare(mine, { step: 'error', note: 'Izazov je iz druge verzije igre. Osveži stranicu, pa probaj ponovo.' });
      else if (setDare(mine, { step: 'invite', results, items })) $(data.name ? 'challenge-go' : 'challenge-name').focus({ preventScroll: true });
    } catch {
      setDare(mine, { step: 'error', note: 'Izazov ne može da se učita. Proveri internet, pa probaj ponovo.' });
    }
  }

  async function makeDare() {
    const mine = dare;
    const { answers } = session;
    const id = Challenge.makeId();
    const one = { ...Challenge.entry(id, session, today()), sent: true };
    const flown = session;
    setDare(mine, { busy: true, note: 'Pravim izazov…' });
    try {
      await Cloud.createChallenge(id, answers.map((answer) => answer.id), { name: data.name, points: one.points, answers: one.answers });
      flown.challenge = id;
      data.challenges = Challenge.add(data.challenges, one);
      save();
      if (dare === mine) openDare(id, 'result');
    } catch {
      setDare(mine, { busy: false, note: 'Izazov nije napravljen. Proveri internet, pa probaj ponovo.' });
    }
  }

  function submitDare(event) {
    event.preventDefault();
    if (!dare || dare.busy) return;
    Sound.play('click');
    const name = Challenge.cleanName($('challenge-name').value);
    if (!name) {
      setDare(dare, { note: 'Upiši nadimak, da te prijatelji prepoznaju.' });
      $('challenge-name').focus();
      return;
    }
    data.name = name;
    save();
    if (dare.step === 'new') makeDare();
    else {
      const { id, items } = dare;
      start('classic', items);
      session.challenge = id;
    }
  }

  function closeDare() {
    Sound.play('click');
    const { from } = dare;
    if (from === 'list') showDare({ step: 'list', from: 'pick' });
    else if (from === 'pick') { dare = null; openPick(); }
    else if (from === 'result' && session) {
      dare = null;
      show('result');
      $('result-challenge').textContent = session.challenge ? 'Tabla izazova' : 'Izazovi prijatelje';
      $('result-challenge').focus({ preventScroll: true });
    } else goHome();
  }

  $('result-challenge').addEventListener('click', () => {
    if (tooSoon()) return;
    Sound.play('click');
    if (session.challenge) openDare(session.challenge, 'result');
    else {
      showDare({ step: 'new', from: 'result' });
      $(data.name ? 'challenge-go' : 'challenge-name').focus({ preventScroll: true });
    }
  });
  $('pick-challenges').addEventListener('click', () => {
    Sound.play('click');
    showDare({ step: 'list', from: 'pick' });
    $('challenge-close').focus({ preventScroll: true });
  });
  $('challenge-form').addEventListener('submit', submitDare);
  $('challenge-close').addEventListener('click', closeDare);
  $('challenge-refresh').addEventListener('click', () => { Sound.play('click'); openDare(dare.id, dare.from); });
  $('challenge-send').addEventListener('click', () => {
    Sound.play('click');
    const height = heightOf(played(dare.id)?.points ?? dare.results.find(({ own }) => own).points);
    deliver(Challenge.inviteText(height, dareLink(dare.id)), $('challenge-status'), 'Link za izazov');
  });
  $('challenge-remove').addEventListener('click', async () => {
    Sound.play('click');
    const mine = dare;
    setDare(mine, { note: 'Brišem…' });
    try {
      await Cloud.removeResult(mine.id);
      if (dare !== mine) return;
      await openDare(mine.id, mine.from); // ostali se pomeraju za mesto
      if (dare?.id === mine.id) setDare(dare, { note: 'Tvoj rezultat je obrisan sa table.' });
    } catch {
      setDare(mine, { note: 'Nije obrisano. Proveri internet, pa probaj ponovo.' });
    }
  });

  // --- Nalog -----------------------------------------------------------------------------

  let accountNote = ''; // poruka o poslednjem kliku, dok se stanje ne promeni

  // Zove se i kad sa naloga stigne nov napredak, pa crta i deo koji se upravo vidi.
  function drawAccount() {
    if (!account) return;
    const { user, state } = account;
    const { view } = app.dataset;
    const lost = !user && state === 'out' && data.cloud; // prijava je istekla
    $('account-label').textContent = user ? 'Nalog' : 'Sačuvaj napredak';
    $('account-text').textContent = user ? `Prijavljen nalog: ${user.name}. Napredak je isti na svakom uređaju na kom se prijaviš.`
      : lost ? 'Prijava je istekla. Prijavi se ponovo da se napredak i dalje čuva.'
        : 'Prijavi se i nastavi na bilo kom uređaju. Sve što imaš ovde prelazi na nalog, a igra radi i bez prijave.';
    $('account-status').textContent = accountNote || {
      loading: 'Učitavam prijavu…', saving: 'Čuvam…', saved: 'Sve je sačuvano.',
      error: user ? 'Nije sačuvano na nalogu. Proveri internet, pa probaj ponovo.' : 'Prijava ne može da se učita. Proveri internet, pa probaj ponovo.',
    }[state] || '';
    $('account-in').hidden = Boolean(user);
    $('account-in').disabled = state === 'loading';
    $('account-in').textContent = !user && state === 'error' ? 'Probaj ponovo' : 'Prijavi se preko Google naloga';
    $('account-sync').hidden = !user || state !== 'error';
    $('account-out').hidden = $('account-delete').hidden = !user;
    if (view === 'home') drawHome();
    if (view === 'home' || view === 'account') Scene.setLook(Garage.look(data));
    if (view === 'garage') drawGarage();
    if (view === 'stats' && state === 'saved') drawStats();
    if (view === 'tasks' && state === 'saved') tasksDay = 0; // sledeći otkucaj crta nove brojke
  }

  function openAccount() {
    Sound.play('click');
    accountNote = '';
    show('account');
    account.open(); // unapred, jer prozor za prijavu mora da se otvori odmah na klik
    drawAccount();
    $('account-close').focus({ preventScroll: true });
  }

  function closeAccount() {
    Sound.play('click');
    goHome();
    $('account-open').focus({ preventScroll: true });
  }

  const ACCOUNT_ERRORS = {
    'auth/popup-closed-by-user': '', 'auth/cancelled-popup-request': '', 'auth/user-cancelled': '',
    'auth/popup-blocked': 'Pregledač je blokirao prozor za prijavu. Dozvoli iskačuće prozore, pa probaj ponovo.',
    'auth/user-mismatch': 'Izabran je drugi Google nalog, pa ništa nije obrisano.',
    'auth/network-request-failed': 'Nema veze sa internetom. Probaj ponovo.',
  };

  async function accountStep(work) {
    accountNote = '';
    try {
      accountNote = (await work()) || '';
    } catch (error) {
      accountNote = ACCOUNT_ERRORS[error.code] ?? 'Nije uspelo. Ako si igru otvorio iz druge aplikacije, probaj u običnom pregledaču.';
    }
    drawAccount();
  }

  $('account-open').addEventListener('click', openAccount);
  $('account-close').addEventListener('click', closeAccount);
  $('account-in').addEventListener('click', () => (account.state === 'error' ? account.open() : accountStep(async () => { await account.signIn(); })));
  $('account-sync').addEventListener('click', () => accountStep(async () => { await account.sync(); }));
  $('account-out').addEventListener('click', () => accountStep(async () => (await account.signOut()
    ? 'Odjava je uspela. Napredak te čeka na nalogu.' : 'Odjava nije uspela, jer poslednji napredak još nije sačuvan. Proveri internet.')));
  $('account-delete').addEventListener('click', () => $('erase').showModal());
  $('erase-no').addEventListener('click', () => $('erase').close());
  $('erase-yes').addEventListener('click', () => {
    $('erase').close();
    accountStep(async () => { await account.remove(); return 'Nalog je obrisan. Napredak je ostao na ovom uređaju.'; });
  });

  let synced = 0; // kad je igrač poslednji put otišao ili se vratio
  document.addEventListener('visibilitychange', () => {
    if (!account.user) return;
    if (document.hidden ? account.dirty : performance.now() - synced > 60000) account.sync();
    synced = performance.now();
  });
  addEventListener('online', () => account.dirty && account.sync());

  // --- Dugmad ----------------------------------------------------------------------------

  function setSound(on) {
    Sound.enabled = on;
    $('sound').setAttribute('aria-pressed', on);
  }

  function leave() {
    if (Session.isOver(session)) { // gotov let nema šta da se prekine, ide pravo na rezultat
      flight++;
      return finish();
    }
    if (session.mode === 'daily') return goHome(); // dnevni let je sačuvan i nastavlja se
    $('leave-note').textContent = withCar(`{Auto} je na ${Rules.formatAltitude(Rules.altitudeFor(session.points))}. Ovaj let neće biti sačuvan.`);
    $('leave').returnValue = 'no';
    $('leave').showModal();
    $('stay').focus();
  }

  $('ways').addEventListener('click', (event) => {
    const way = event.target.closest('[data-mode]');
    if (way?.dataset.mode === 'classic') openPick();
    else if (way) start(way.dataset.mode);
  });
  $('question').addEventListener('submit', submit);
  $('pass').addEventListener('click', () => clock && settle(null));
  $('next').addEventListener('click', next);
  $('again').addEventListener('click', () => tooSoon() || (session.mode === 'daily' ? openPick() : start(session.mode)));
  $('pick-go').addEventListener('click', takePicked);
  $('pick-close').addEventListener('click', closePick);
  $('pick-all').addEventListener('click', () => {
    Sound.play('click');
    picked = new Set(picked.size ? [] : QUESTIONS.map(({ id }) => id));
    drawPick();
  });
  $('share').addEventListener('click', share);
  $('menu').addEventListener('click', goHome);
  $('garage-open').addEventListener('click', openGarage);
  $('result-garage').addEventListener('click', openGarage);
  $('garage-close').addEventListener('click', closeGarage);
  $('tasks-open').addEventListener('click', openTasks);
  $('tasks-close').addEventListener('click', closeTasks);
  $('stats-open').addEventListener('click', openStats);
  $('home-level').addEventListener('click', openStats);
  $('stats-close').addEventListener('click', closeStats);
  $('buy').addEventListener('click', buy);
  $('quit').addEventListener('click', leave);
  $('leave').addEventListener('close', () => $('leave').returnValue === 'yes' && goHome());
  $('how').addEventListener('click', () => {
    $('help').showModal();
    $('help').scrollTop = 0; // fokus je na dugmetu, pa bi se na telefonu otvorilo na dnu
  });
  $('sound').addEventListener('click', () => {
    setSound(!Sound.enabled);
    data.sound = Sound.enabled;
    save();
    Sound.play('click');
  });

  for (const event of ['click', 'keydown']) document.addEventListener(event, Sound.unlock, { once: true });
  document.addEventListener('visibilitychange', Sound.refresh);

  // Klik, dodir, Enter ili razmak ubrzavaju let.
  document.addEventListener('pointerdown', (event) => {
    if (app.dataset.view === 'flight' && !event.target.closest('.hud')) Scene.hurry();
  });
  document.addEventListener('keydown', (event) => {
    const { key, repeat, ctrlKey, altKey, metaKey } = event;
    const { view } = app.dataset;
    if (repeat || ctrlKey || altKey || metaKey || document.querySelector('dialog[open]')) return;
    if (view === 'flight' && (key === 'Enter' || key === ' ')) Scene.hurry();
    // kucanje uvek ide u polje, i kad je pre toga kliknuto negde sa strane
    else if (view === 'question' && key.length === 1 && key !== ' ' && document.activeElement !== input) input.focus();
    // Enter kreće i kad je poslednji klik bio na kategoriju; nju razmak i dalje uključuje
    else if (view === 'pick' && key === 'Enter' && !event.target.closest('#pick header, #pick-all, #pick-go')) {
      event.preventDefault();
      if (picked.size) takePicked();
    } else if (key === 'Escape' && (session || view === 'garage' || view === 'stats' || view === 'pick' || view === 'tasks' || view === 'account' || view === 'challenge')) {
      event.preventDefault(); // inače bi isti pritisak odmah i zatvorio prozor
      if (view === 'garage') closeGarage();
      else if (view === 'stats') closeStats();
      else if (view === 'pick') closePick();
      else if (view === 'tasks') closeTasks();
      else if (view === 'account') closeAccount();
      else if (view === 'challenge') closeDare();
      else if (view === 'result') goHome();
      else leave();
    }
  });

  $('gears').replaceChildren(...Rules.TIERS.map(({ points: value, gear, about }) => {
    const line = make('li');
    line.append(badge(value), make('span', '', `${gear}: ${about}`));
    return line;
  }));

  // --- Početak -----------------------------------------------------------------------------

  setSound(data.sound);
  buildOdometer();
  buildShelves();
  buildPick();
  $('ranks-note').textContent = `${Ranks.LIST.map(({ name, from, coins: prize }) => `${name}: ${points(from)}, +${coins(prize)}`).join('. ')}.`;
  drawHome();
  show('home');
  if (Cloud.ready && data.cloud) account.open();
  if (Cloud.ready && Challenge.idFrom(location.search)) openDare(Challenge.idFrom(location.search), 'home');
  setInterval(() => {
    if (!$('home').hidden) drawHome();
    if (!$('tasks').hidden) tickTasks();
  }, 1000);
  // Spisak svih reči traži oko pola sekunde, pa čeka da se početni ekran prikaže.
  (window.requestIdleCallback ?? setTimeout)(() => Matcher.learnWords(QUESTIONS), { timeout: 1500 });
  addEventListener('resize', () => requestAnimationFrame(measure));

  // Prvo se prikažu putokazi, pa se crta pejzaž.
  requestAnimationFrame(() => setTimeout(() => {
    Scene.start($('scene'), { calm: matchMedia('(prefers-reduced-motion: reduce)').matches, onTick: follow, look: Garage.look(data) });
    measure();
  }));
  document.fonts?.ready.then(measure);
})();
