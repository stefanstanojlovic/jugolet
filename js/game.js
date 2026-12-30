// Spaja pravila, scenu i stranicu: ko šta vidi i kada.
(() => {
  const $ = (id) => document.getElementById(id);
  const app = $('app');
  const input = $('answer');

  // Adresa ide u tekst za deljenje tek kad igra stoji na svom domenu.
  const SITE = /(^|\.)jugolet\.(rs|com)$/.test(location.hostname) ? 'jugolet.rs' : '';
  const COUNTDOWN = 3;
  const FLIGHT_SECONDS = { 100: 3.2, 64: 2.7, 32: 2.3, 16: 1.8, 8: 1.4, 4: 1.2 };

  // Mesto ručice menjača za svaku vrstu odgovora, u odnosu na sredinu.
  const GEARS = {
    100: { x: 22, y: -22, sign: '5' }, 64: { x: 0, y: 22, sign: '4' }, 32: { x: 0, y: -22, sign: '3' },
    16: { x: -22, y: 22, sign: '2' }, 8: { x: -22, y: -22, sign: '1' }, 4: { x: 0, y: 0, sign: 'L' }, 0: { x: 0, y: 0, sign: '–' },
  };

  const COMMENTS = {
    100: ['Prvo što svima padne na pamet.', 'Gas do daske!', 'Pun pogodak, bolje ne može.', 'Baloni su oduševljeni.'],
    64: ['Odličan odgovor, jugić vuče.', 'Malo fali do pete.', 'Skoro na samom vrhu table.'],
    32: ['Na tabli je, ide se dalje.', 'Solidno, motor prede.', 'Može i brže, ali leti se.'],
    16: ['Nije na tabli, ali ima smisla.', 'Baloni vuku, motor se nećka.', 'Čulo se i to, ali ređe.'],
    8: ['Retko ko bi se toga setio.', 'Originalno. Malo previše.', 'Jugić se jedva pomerio.'],
    4: ['Hrabro, ali usamljeno.', 'Ovo je samo tvoje.'],
    0: ['Motor je stao, baloni čekaju.', 'Jugić je zakašljao i stao.'],
  };

  const data = Store.load();
  const questionById = new Map(
    QUESTIONS.flatMap((category) => category.questions.map((question) => [question.id, { category, question }])),
  );

  let session = null;
  let flight = 0; // broj leta; sve što još čeka za neki raniji let se odbacuje
  let clock = null; // { ready, end } dok sat radi, inače null
  let zone = 0; // do koje zone je jugić stigao u ovom letu
  let shownAt = 0; // kad je prikazan sadašnji deo stranice

  const pick = (list) => list[Math.floor(Math.random() * list.length)];
  const wait = (ms) => new Promise((done) => setTimeout(done, ms));
  const points = (n) => `${n} ${Rules.plural(n, 'poen', 'poena', 'poena')}`;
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

  // --- Koji deo stranice se vidi ------------------------------------------------

  function show(view) {
    if (app.dataset.view !== view) shownAt = performance.now();
    app.dataset.view = view;
    for (const id of ['home', 'question', 'verdict', 'result']) $(id).hidden = id !== view;
    $('tag').hidden = view !== 'flight';
    if (view !== 'flight' && view !== 'verdict') $('zone').hidden = true;
    const playing = view === 'question' || view === 'flight' || view === 'verdict';
    for (const id of ['odometer', 'pips', 'quit']) $(id).hidden = !playing;
    $('how').hidden = view !== 'home';
    $('streak').hidden = view !== 'home' || !Store.streakOn(data, today());
    Scene.setStage(playing ? 'play' : view);
    Scene.setRuler(playing);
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
      $(`${mode}-far`).textContent = best ? Rules.formatAltitude(Rules.altitudeFor(best)) : '';
    }
    const days = Store.streakOn(data, number);
    $('streak').textContent = `Niz: ${days} ${Rules.plural(days, 'dan', 'dana', 'dana')}`;
  }

  // Stub putokaza se spušta tačno do trave.
  function plantSigns() {
    const { y, scale } = Scene.carSpot;
    $('ways').style.setProperty('--pole', `${Math.max(0, y - 3 * scale - $('ways').getBoundingClientRect().top)}px`);
  }

  function goHome() {
    flight++;
    session = null;
    stopClock();
    show('home');
    drawHome();
    Scene.setBalloons(Scene.startColors);
    Scene.fall();
    requestAnimationFrame(plantSigns);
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

  // --- Pitanje ----------------------------------------------------------------------

  function start(mode) {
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
        items: mode === 'classic' ? Rules.classicSet(QUESTIONS, data.recent) : Rules.endlessQueue(QUESTIONS),
      });
    }

    const earned = session.answers.filter((answer) => answer.points && questionById.has(answer.id)).map((answer) => questionById.get(answer.id).category.color);
    Scene.setBalloons([...Scene.startColors, ...earned]);
    Scene.setBest(Rules.altitudeFor(data.best[mode]));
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
    const { accept, refuse } = Session.judge(session, input.value);
    if (accept) return settle(accept);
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
    if (session.mode === 'daily') {
      Store.saveDaily(data, session.number, session.answers, outcome.over);
      Store.save(data);
    }

    input.blur();
    drawPips();
    $('tag-answer').textContent = outcome.label ?? 'Bez odgovora';
    $('tag-points').textContent = outcome.points ? `+${outcome.points}` : '';
    app.style.setProperty('--car', `${Scene.playSpot + 14}px`);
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
    $('zone-note').textContent = Rules.ZONES[now].note;
    $('zone').hidden = false;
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
    $('verdict-zone-note').textContent = Rules.ZONES[reached].note;
    zone = reached;

    const height = Rules.formatAltitude(outcome.to);
    const balloons = session.lives === 1 ? 'Ostao je još 1 balon.' : `Ostala su još ${session.lives} balona.`;
    $('verdict-gear').textContent = gear;
    $('verdict-answer').textContent = outcome.label ?? 'Bez odgovora';
    $('verdict-points').textContent = outcome.points ? `+${outcome.points}` : '';
    $('verdict-note').textContent = outcome.popped ? (session.lives ? `Pukao je balon. ${balloons}` : 'Pukao je i poslednji balon.')
      : outcome.restored ? 'Peta brzina vraća balon!' : pick(COMMENTS[outcome.points]);
    $('next').textContent = outcome.over ? 'Kraj leta' : 'Dalje';
    $('zone').hidden = true;
    show('verdict');
    $('next').focus({ preventScroll: true });
    Sound.play(outcome.points);
    $('live').textContent = `${gear}, ${points(outcome.points)}. Jugić je na ${height}.`;
  }

  function next() {
    if (tooSoon()) return;
    if (Session.isOver(session)) finish();
    else ask();
  }

  // --- Kraj ----------------------------------------------------------------------------

  function finish() {
    const record = Store.saveBest(data, session.mode, session.points);
    if (session.mode === 'classic') Store.saveRecent(data, session.answers.map((answer) => answer.id));
    Store.save(data);
    showResult(record);
    if (record) Sound.play('record');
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
    item.append(row);
    return item;
  }

  function showResult(record = false) {
    const { mode, number, answers } = session;
    const meters = Rules.altitudeFor(session.points);
    const known = answers.filter((answer) => questionById.has(answer.id));
    const place = Rules.ZONES[Rules.zoneIndexFor(meters)].name;
    $('result-title').textContent = mode === 'daily' ? `Dnevni let #${number}` : mode === 'classic' ? 'Klasični let' : 'Beskrajni let';
    $('result-height').textContent = Rules.formatAltitude(meters);
    $('result-zone').textContent = mode === 'endless'
      ? `${place}, ${answers.length} ${Rules.plural(answers.length, 'pitanje', 'pitanja', 'pitanja')}`
      : `${place}, ${session.points} od 700 poena`;
    $('result-record').hidden = !record;
    $('again').textContent = mode === 'daily' ? 'Klasični let' : 'Još jedan let';
    $('share-status').textContent = '';
    $('answers').replaceChildren(...known.map(answerRow));
    show('result');
    $('result').scrollTop = 0;
    if (mode === 'daily' && !Scene.moving) Scene.jumpTo(meters);
    $('again').focus({ preventScroll: true });
    $('live').textContent = `Kraj leta. Jugić je stigao do ${Rules.formatAltitude(meters)}.`;
  }

  async function share() {
    Sound.play('click');
    const text = Rules.shareText({ ...session, link: SITE });
    const framed = window.self !== window.top;
    if (navigator.share && !framed && matchMedia('(pointer: coarse)').matches) {
      try {
        await navigator.share({ text });
        return;
      } catch (error) {
        if (error.name === 'AbortError') return;
      }
    }
    try {
      await navigator.clipboard.writeText(text);
      $('share-status').textContent = 'Kopirano! Nalepi gde hoćeš.';
    } catch {
      const area = make('textarea', '', text);
      area.readOnly = true;
      area.setAttribute('aria-label', 'Rezultat za deljenje');
      $('share-status').replaceChildren('Kopiraj rezultat odavde:', area);
      area.select();
    }
  }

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
    $('leave-note').textContent = `Jugić je na ${Rules.formatAltitude(Rules.altitudeFor(session.points))}. Ovaj let neće biti sačuvan.`;
    $('leave').returnValue = 'no';
    $('leave').showModal();
    $('stay').focus();
  }

  $('ways').addEventListener('click', (event) => {
    const way = event.target.closest('[data-mode]');
    if (way) start(way.dataset.mode);
  });
  $('question').addEventListener('submit', submit);
  $('pass').addEventListener('click', () => clock && settle(null));
  $('next').addEventListener('click', next);
  $('again').addEventListener('click', () => tooSoon() || start(session.mode === 'daily' ? 'classic' : session.mode));
  $('share').addEventListener('click', share);
  $('menu').addEventListener('click', goHome);
  $('quit').addEventListener('click', leave);
  $('leave').addEventListener('close', () => $('leave').returnValue === 'yes' && goHome());
  $('how').addEventListener('click', () => {
    $('help').showModal();
    $('help').scrollTop = 0; // fokus je na dugmetu, pa bi se na telefonu otvorilo na dnu
  });
  $('sound').addEventListener('click', () => {
    setSound(!Sound.enabled);
    data.sound = Sound.enabled;
    Store.save(data);
    Sound.play('click');
  });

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
    else if (key === 'Escape' && session) {
      event.preventDefault(); // inače bi isti pritisak odmah i zatvorio prozor
      if (view === 'result') goHome();
      else leave();
    }
  });

  $('gears').replaceChildren(...Rules.TIERS.map(({ points: value, gear, about }) => {
    const line = make('li');
    line.append(badge(value), make('span', '', `${gear}: ${about}`));
    return line;
  }));

  // --- Početak -----------------------------------------------------------------------------

  Matcher.learnWords(QUESTIONS);
  setSound(data.sound);
  buildOdometer();
  drawHome();
  show('home');
  setInterval(() => !$('home').hidden && drawHome(), 1000);
  addEventListener('resize', () => requestAnimationFrame(plantSigns));

  // Prvo se prikažu putokazi, pa se crta pejzaž.
  requestAnimationFrame(() => setTimeout(() => {
    Scene.start($('scene'), { calm: matchMedia('(prefers-reduced-motion: reduce)').matches, onTick: follow });
    plantSigns();
  }));
  document.fonts?.ready.then(plantSigns);
})();
