// Zvuk napravljen kodom, bez ijednog snimka. Pregledač ga dozvoljava tek posle
// prvog klika, pa se motor zvuka pali tada.
const Sound = (() => {
  let context = null;
  let output = null;
  let enabled = true;
  const VOLUME = 0.22;

  function wake() {
    if (!enabled) return null;
    try {
      if (!context) {
        context = new (window.AudioContext || window.webkitAudioContext)();
        output = context.createGain();
        output.gain.value = VOLUME;
        output.connect(context.destination);
      }
      if (context.state === 'suspended') context.resume().catch(() => {});
      return context;
    } catch {
      return null; // pregledač bez zvuka
    }
  }

  // Jedan ton: od visine do visine, uz kratak početak i postepeno gašenje.
  function tone({ from, to = from, at = 0, length = 0.12, type = 'square', loud = 0.5 }) {
    const start = context.currentTime + at;
    const oscillator = context.createOscillator();
    const gain = context.createGain();
    oscillator.type = type;
    oscillator.frequency.setValueAtTime(from, start);
    oscillator.frequency.exponentialRampToValueAtTime(to, start + length);
    gain.gain.setValueAtTime(0.0001, start);
    gain.gain.exponentialRampToValueAtTime(loud, start + 0.012);
    gain.gain.exponentialRampToValueAtTime(0.0001, start + length);
    oscillator.connect(gain).connect(output);
    oscillator.start(start);
    oscillator.stop(start + length + 0.03);
  }

  // Šum kroz filter: vetar, izduvavanje, pucanje balona.
  function noise({ from, to = from, at = 0, length = 0.3, loud = 0.4, sharp = 1 }) {
    const start = context.currentTime + at;
    const size = Math.ceil(context.sampleRate * length);
    const buffer = context.createBuffer(1, size, context.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < size; i++) data[i] = Math.random() * 2 - 1;
    const source = context.createBufferSource();
    const filter = context.createBiquadFilter();
    const gain = context.createGain();
    source.buffer = buffer;
    filter.type = 'bandpass';
    filter.Q.value = sharp;
    filter.frequency.setValueAtTime(from, start);
    filter.frequency.exponentialRampToValueAtTime(to, start + length);
    gain.gain.setValueAtTime(0.0001, start);
    gain.gain.exponentialRampToValueAtTime(loud, start + Math.min(0.08, length / 4));
    gain.gain.exponentialRampToValueAtTime(0.0001, start + length);
    source.connect(filter).connect(gain).connect(output);
    source.start(start);
  }

  // Motor vergla: niz kratkih, dubokih udaraca koji se ubrzavaju.
  function engine(seconds, from, to) {
    let at = 0;
    while (at < seconds) {
      const progress = at / seconds;
      const pitch = from + (to - from) * progress;
      tone({ from: pitch, to: pitch * 0.72, at, length: 0.07, type: 'sawtooth', loud: 0.26 * (1 - progress * 0.55) });
      at += 0.075 - progress * 0.035;
    }
  }

  const notes = (list, gap, { at = 0, ...options }) => list.forEach((from, i) => tone({ from, at: at + i * gap, ...options }));

  const effects = {
    click: () => tone({ from: 420, to: 620, length: 0.06, loud: 0.3 }),
    tick: () => tone({ from: 1100, length: 0.035, loud: 0.22 }),
    refuse: () => notes([210, 170], 0.09, { length: 0.1, loud: 0.35 }),
    fly: (seconds) => {
      engine(Math.min(1.5, seconds * 0.6), 62, 128);
      noise({ from: 260, to: 1500, length: seconds, loud: 0.3, sharp: 0.8 });
    },
    inflate: () => noise({ from: 700, to: 2600, length: 0.4, loud: 0.25, sharp: 4 }),
    pop: () => {
      noise({ from: 2400, to: 500, length: 0.12, loud: 1.2, sharp: 0.7 });
      tone({ from: 320, to: 90, length: 0.12, loud: 0.5 });
    },
    stall: () => {
      engine(0.55, 88, 46);
      tone({ from: 70, to: 34, at: 0.62, length: 0.3, type: 'sawtooth', loud: 0.3 });
    },
    zone: () => {
      noise({ from: 900, to: 4200, length: 0.6, loud: 0.5, sharp: 1.5 });
      notes([659, 988], 0.16, { at: 0.12, length: 0.55, type: 'triangle', loud: 0.55 });
    },
    moon: () => { // spuštanje, dodir sa prašinom i dva mirna tona
      tone({ from: 1175, to: 294, length: 0.85, type: 'sine', loud: 0.5 });
      tone({ from: 120, to: 42, at: 0.85, length: 0.28, type: 'triangle', loud: 0.9 });
      noise({ from: 900, to: 260, at: 0.86, length: 0.5, loud: 0.6, sharp: 0.7 });
      for (const from of [784, 1175]) tone({ from, at: 1.25, length: 0.9, type: 'triangle', loud: 0.34 });
    },
    100: () => notes([523, 659, 784, 1047], 0.08, { length: 0.2, loud: 0.42 }),
    64: () => notes([523, 659, 784], 0.08, { length: 0.17, loud: 0.38 }),
    32: () => notes([440, 554], 0.09, { length: 0.16, loud: 0.34 }),
    16: () => notes([392, 440], 0.1, { length: 0.14, loud: 0.3 }),
    8: () => tone({ from: 330, length: 0.18, loud: 0.3 }),
    4: () => notes([294, 277], 0.12, { length: 0.16, loud: 0.3 }),
    0: () => notes([247, 208, 165], 0.13, { length: 0.2, loud: 0.3 }),
    buy: () => {
      noise({ from: 5200, to: 3200, length: 0.07, loud: 0.5, sharp: 2 });
      notes([1175, 1568, 1976], 0.055, { at: 0.05, length: 0.24, type: 'triangle', loud: 0.5 });
    },
    coins: () => [2794, 3322, 2489, 3729, 2960, 3520].forEach((from, i) => {
      const at = [0, 0.07, 0.16, 0.21, 0.31, 0.44][i]; // neravnomerno, kao pravi novčići
      tone({ from, at, length: 0.16, type: 'triangle', loud: 0.42 - i * 0.03 });
      noise({ from: 6500, at, length: 0.03, loud: 0.5, sharp: 3 });
    }),
    level: () => { // auto-sirena dvaput, pa akord
      for (const at of [0, 0.16]) for (const from of [392, 494]) tone({ from, at, length: 0.12, loud: 0.22 });
      for (const from of [587, 784, 988]) tone({ from, at: 0.36, length: 0.6, type: 'triangle', loud: 0.36 });
    },
    task: () => { // olovka povuče kvačicu, pa zvonce
      noise({ from: 2600, to: 1700, length: 0.09, loud: 0.8, sharp: 1.2 });
      noise({ from: 1900, to: 4200, at: 0.12, length: 0.17, loud: 0.9, sharp: 1.2 });
      tone({ from: 1568, at: 0.32, length: 0.5, type: 'triangle', loud: 0.55 });
    },
    medal: () => {
      notes([392, 392, 392], 0.11, { length: 0.09, loud: 0.3 });
      for (const from of [523, 659]) tone({ from, at: 0.34, length: 0.55, loud: 0.24 });
    },
    record: () => notes([523, 659, 784, 1047, 784, 1047, 1319], 0.1, { length: 0.22, loud: 0.42 }),
  };

  function play(name, ...details) {
    if (wake()) effects[name](...details);
  }

  // --- Pozadina ---------------------------------------------------------------------

  const between = (from, to) => from + Math.random() * (to - from);

  function sparrow() {
    const pitch = between(2900, 4100);
    const loud = between(0.05, 0.13);
    const count = Math.round(between(2, 5));
    for (let i = 0; i < count; i++) tone({ from: pitch * between(0.94, 1.06), to: pitch * between(1.1, 1.3), at: 0.3 + i * between(0.1, 0.13), length: 0.07, type: 'sine', loud });
  }

  // Klepetuša negde na brdu.
  function sheepBell() {
    const loud = between(0.05, 0.1);
    const count = Math.round(between(2, 4));
    let at = 0.4;
    for (let i = 0; i < count; i++) {
      for (const [from, part] of [[587, 1], [893, 0.6], [1420, 0.3]]) tone({ from, at, length: 0.4, type: 'triangle', loud: loud * part });
      at += between(0.18, 0.5);
    }
  }

  // Baloni se očešu i zacvile.
  const balloons = () => notes([540, 610], 0.13, { length: 0.1, type: 'sine', loud: between(0.05, 0.09) });

  // `wind` su slojevi šuma koji se stalno čuju i polako talasaju, a `voices` se
  // javljaju nasumično, na svakih `from` do `to` sekundi.
  const BACKGROUNDS = {
    village: {
      wind: [{ loud: 0.1, type: 'lowpass', pitch: 520, sway: 0.11 }],
      voices: [{ sing: sheepBell, from: 3.5, to: 9 }, { sing: sparrow, from: 2.5, to: 7 }],
    },
    sky: {
      wind: [{ loud: 0.15, type: 'lowpass', pitch: 400, sway: 0.08 }],
      voices: [{ sing: balloons, from: 4, to: 10 }],
    },
  };
  let wanted = null; // pozadina za deo igre koji se vidi
  let unlocked = false; // pregledač ne da zvuk pre prvog klika
  let playing = null;

  function startBackground(name) {
    const { wind, voices = [] } = BACKGROUNDS[name];
    const start = context.currentTime;
    const buffer = context.createBuffer(1, context.sampleRate * 5, context.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;
    const fade = context.createGain();
    fade.gain.setValueAtTime(0, start);
    fade.gain.linearRampToValueAtTime(1, start + 1.5);
    fade.connect(output);
    const sources = wind.flatMap(({ loud, type, pitch, sharp = 1, sway }) => {
      const source = context.createBufferSource();
      const filter = context.createBiquadFilter();
      const gain = context.createGain();
      const wave = context.createOscillator();
      const depth = context.createGain();
      source.buffer = buffer;
      source.loop = true;
      filter.type = type;
      filter.frequency.value = pitch;
      filter.Q.value = sharp;
      gain.gain.value = loud;
      wave.frequency.value = sway;
      depth.gain.value = loud * 0.45;
      wave.connect(depth).connect(gain.gain);
      source.connect(filter).connect(gain).connect(fade);
      source.start(start);
      wave.start(start);
      return [source, wave];
    });
    const own = playing = { name, fade, sources, timers: [] };
    voices.forEach(({ sing, from, to }, i) => {
      const next = () => {
        sing();
        own.timers[i] = setTimeout(next, between(from, to) * 1000);
      };
      own.timers[i] = setTimeout(next, between(0.5, from) * 1000);
    });
  }

  function stopBackground() {
    const { fade, sources, timers } = playing;
    const now = context.currentTime;
    timers.forEach(clearTimeout);
    fade.gain.cancelScheduledValues(now);
    fade.gain.setTargetAtTime(0, now, 0.15);
    for (const source of sources) source.stop(now + 1);
    playing = null;
  }

  // Pušta ono što sada treba da se čuje: ništa kad je zvuk isključen ili stranica sakrivena.
  function refresh() {
    const name = enabled && unlocked && !document.hidden ? wanted : null;
    if (name === (playing?.name ?? null)) return;
    if (playing) stopBackground();
    if (name && wake()) startBackground(name);
  }

  function background(name) {
    wanted = name;
    refresh();
  }

  function unlock() {
    unlocked = true;
    refresh();
  }

  return {
    play,
    background,
    unlock,
    refresh,
    get enabled() { return enabled; },
    set enabled(value) {
      enabled = value;
      if (output) output.gain.value = value ? VOLUME : 0; // utiša i ono što već svira
      refresh();
    },
  };
})();
