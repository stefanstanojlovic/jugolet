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
    record: () => notes([523, 659, 784, 1047, 784, 1047, 1319], 0.1, { length: 0.22, loud: 0.42 }),
  };

  function play(name, ...details) {
    if (wake()) effects[name](...details);
  }

  return {
    play,
    get enabled() { return enabled; },
    set enabled(value) {
      enabled = value;
      if (output) output.gain.value = value ? VOLUME : 0; // utiša i ono što već svira
    },
  };
})();
