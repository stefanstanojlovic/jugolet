// Slojevi pejzaža, od puta do oblaka iznad oluje. Svaki se nacrta jednom, pa se
// ponavlja ulevo i udesno. `rise` je koliko sloj viri iznad svoje osnovne linije.
const World = (() => {
  const { surface, mix, dither, puff, pack } = Sprites;
  const FULL = Math.PI * 2;

  // Talasasta linija koja se na krajevima pločice tačno uklapa.
  const wave = (width, parts) => (x) =>
    parts.reduce((sum, [times, height, shift]) => sum + Math.sin((x / width) * FULL * times + shift) * height, 0);

  // Prelaz između boja zadatih po visini, šrafiran da ostane u pikselima.
  function shades(stops, size = 18) {
    const cache = new Map();
    const exact = (band) => {
      if (!cache.has(band)) {
        const at = band * size;
        const next = stops.findIndex(([v]) => v >= at);
        if (next === 0) cache.set(band, pack(stops[0][1]));
        else if (next < 0) cache.set(band, pack(stops.at(-1)[1]));
        else {
          const [[v0, c0], [v1, c1]] = [stops[next - 1], stops[next]];
          cache.set(band, pack(mix(c0, c1, (at - v0) / (v1 - v0))));
        }
      }
      return cache.get(band);
    };
    return (value, x, y) => {
      const band = Math.floor(value / size);
      return exact(value / size - band > dither(x, y) ? band + 1 : band);
    };
  }

  // --- Nebo -------------------------------------------------------------------

  const SKY = [
    [-200, '#ffdc9e'], [30, '#ffeec4'], [150, '#d3efdf'], [300, '#93dbe6'], [700, '#55b7e6'], [1150, '#3d95d9'],
    [1500, '#74b4df'], [1760, '#8c9fc6'], [1950, '#4b4a7a'], [2340, '#5a4479'], [2410, '#ffb35c'], [2520, '#ff9a5e'],
    [2680, '#f5728a'], [2900, '#a558b0'], [3130, '#5a4bab'], [3400, '#2f3a8c'], [3700, '#191f55'], [3950, '#0c1033'],
    [4300, '#080a20'], [5700, '#05050f'],
  ];
  const SKY_TOP = 5700;

  function sky() {
    const color = shades(SKY, 16);
    const s = surface(4, SKY_TOP + 400);
    for (let y = 0; y < s.height; y++) for (let x = 0; x < 4; x++) s.dot(x, y, color(SKY_TOP - y, x, y));
    return { canvas: s.done(), top: SKY_TOP };
  }

  // --- Put i selo ---------------------------------------------------------------

  function road(random) {
    const width = 384;
    const rise = 9;
    const s = surface(width, 170, { wrap: true });
    const grass = shades([[0, '#8fd052'], [26, '#6fbb45'], [70, '#4d9a3e'], [160, '#3a7d39']], 10);
    for (let x = 0; x < width; x++) for (let y = 0; y < s.height; y++) s.dot(x, y, grass(y, x, y));

    // vlati duž ivice
    for (let x = 0; x < width; x++) if (random() < 0.45) s.dot(x, 0, '#a9e066').dot(x, 1, '#8fd052');
    for (let x = 0; x < width; x += 1) if (random() < 0.4) s.clear(x, 0, 1, 1);

    // asfalt sa ivicama, isprekidanom linijom i ponekom rupom
    const top = rise - 6;
    for (let x = 0; x < width; x++) {
      s.dot(x, top, '#4d9a3e').dot(x, top + 1, '#a5a0b4');
      for (let y = 2; y < 17; y++) s.dot(x, top + y, y < 4 ? '#8d889e' : (x * 7 + y * 13) % 31 === 0 ? '#8d889e' : '#767189');
      s.dot(x, top + 17, '#5d5870').dot(x, top + 18, '#4a4560').dot(x, top + 19, '#38803a');
      if (x % 48 < 26) s.rect(x, top + 13, 1, 2, '#fff6dc');
    }
    for (const x of [92, 214, 331]) s.disc(x, top + 9, 2, '#5d5870').row(top + 9, x - 5, x + 5, '#5d5870').row(top + 8, x - 3, x + 3, '#4a4560');

    // bulke, bele rade i busenje
    for (let i = 0; i < 46; i++) {
      const x = Math.floor(random() * width);
      const y = rise + 18 + Math.floor(random() * 60);
      const kind = random();
      if (kind < 0.35) s.rect(x, y, 2, 2, '#ff4b3a').dot(x, y + 2, '#2f7434');
      else if (kind < 0.6) s.dot(x, y, '#ffffff').dot(x - 1, y + 1, '#ffffff').dot(x + 1, y + 1, '#ffffff').dot(x, y + 1, '#ffd23f').dot(x, y + 2, '#ffffff');
      else s.line(x, y + 3, x - 1, y, '#a9e066').line(x + 1, y + 3, x + 2, y, '#a9e066').dot(x, y + 3, '#2f7434');
    }
    return { canvas: s.done(), rise };
  }

  function village(random) {
    const width = 512;
    const rise = 74;
    const s = surface(width, rise + 110, { wrap: true });
    const roll = wave(width, [[2, 3, 0.6], [5, 1.5, 2]]);
    const meadow = shades([[0, '#a5dc62'], [30, '#83ca50'], [100, '#62b047']], 9);
    for (let x = 0; x < width; x++) {
      const top = Math.round(rise - 8 + roll(x));
      for (let y = top; y < s.height; y++) s.dot(x, y, y === top ? '#c4ea7c' : meadow(y - top, x, y));
    }
    const ground = (x) => Math.round(rise - 8 + roll(x));
    const canvas = s.done();
    const g = canvas.getContext('2d');
    const put = (sprite, x, sink = 1) => g.drawImage(sprite, Math.round(x - sprite.width / 2), ground(x) - sprite.height + sink);

    const leaves = [['#a6dd5e', '#5fae45', '#38803f'], ['#bfe368', '#7cbb48', '#4d8f40'], ['#7fcf6a', '#3f9a50', '#2a7046']];
    const tree = (size) => Sprites.roundTree(size, leaves[Math.floor(random() * leaves.length)], random);
    for (const [x, size] of [[14, 24], [96, 28], [122, 20], [248, 26], [330, 30], [352, 22], [470, 27], [494, 20]]) put(tree(size), x, 3);
    for (const [x, height] of [[186, 58], [199, 66], [212, 54]]) put(Sprites.poplar(height, ['#8fd05a', '#4f9f48', '#2f7443'], random), x, 3);
    put(Sprites.house('#fff3dc', '#d9573c', random), 56, 3);
    put(Sprites.house('#ffe9c2', '#c8493a', random), 290, 3);
    put(Sprites.house('#eaf4f2', '#e0693f', random), 428, 3);
    put(Sprites.stork(), 154, 2);
    for (const x of [226, 382, 396]) put(Sprites.haystack(), x, 2);
    for (const x of [344, 362, 372, 132]) put(Sprites.sheep(), x, 9);
    return { canvas, rise };
  }

  // --- Njive i reka -------------------------------------------------------------

  const CROPS = [
    { a: '#f4cf66', b: '#e2b047', on: (x, y) => y % 3 === 0 }, // pšenica
    { a: '#7cc950', b: '#5fae45', on: (x, y) => (x + y * 2) % 6 < 2 }, // kukuruz
    { a: '#62a840', b: '#ffcf3a', on: (x, y) => y % 3 === 0 && (x + (y % 2) * 2) % 4 === 0 }, // suncokret
    { a: '#c4966a', b: '#ab7d55', on: (x, y) => (x - y + 999) % 5 < 2 }, // oranje
    { a: '#a3da63', b: '#8fcd57', on: (x, y) => dither(x, y) < 0.4 }, // livada
    { a: '#d9e06a', b: '#c2cb55', on: (x, y) => (x + y) % 4 === 0 }, // uljana repica
  ];

  function fields(random) {
    const width = 512;
    const rise = 88;
    const s = surface(width, rise + 330, { wrap: true });

    const ridges = [
      { y: 14, line: wave(width, [[1, 9, 0.4], [3, 5, 2.1], [7, 1.5, 1]]), tones: [[0, '#a8dba4'], [70, '#7fc48e']] },
      { y: 38, line: wave(width, [[2, 8, 2.6], [3, 4, 0.2], [6, 1.5, 4]]), tones: [[0, '#93d47c'], [60, '#66b765']] },
    ];
    for (const { y: base, line, tones } of ridges) {
      const color = shades(tones, 9);
      for (let x = 0; x < width; x++) {
        const top = Math.round(base + line(x));
        for (let y = top; y < rise + 40; y++) s.dot(x, y, y === top ? mix(tones[0][1], '#ffffff', 0.35) : color(y - top, x, y));
      }
      // šumarci
      for (let i = 0; i < 26; i++) {
        const x = Math.floor(random() * width);
        const y = base + line(x) + random() * 14;
        s.disc(x, y, 2 + Math.floor(random() * 2), mix(tones[1][1], '#1f5c3f', 0.45)).dot(x - 1, y - 2, mix(tones[1][1], '#ffffff', 0.2));
      }
    }

    // parcele: što bliže, to veće
    const rows = [0, 11, 26, 46, 74, 112, 160, 220, 300, 400];
    const layout = rows.slice(1).map((_, i) => {
      const count = [16, 13, 11, 9, 8, 6, 5, 4, 3][i];
      const edges = Array.from({ length: count }, (_, c) => ((c + 0.2 + random() * 0.5) / count) * width);
      let last = -1;
      const crops = edges.map(() => {
        let pick = Math.floor(random() * CROPS.length);
        if (pick === last) pick = (pick + 1) % CROPS.length;
        last = pick;
        return pick;
      });
      // za svaku kolonu unapred: koja je parcela i koliko je međa daleko
      const cell = new Uint8Array(width);
      const gap = new Float32Array(width);
      for (let x = 0; x < width; x++) {
        const at = edges.findLastIndex((edge) => x >= edge);
        cell[x] = at < 0 ? count - 1 : at;
        gap[x] = Math.min(...edges.map((edge) => Math.abs(edge - x)));
      }
      return { crops, cell, gap, skew: (random() - 0.5) * 1.1 };
    });
    const roll = wave(width, [[1, 6, 4], [4, 3, 1]]);
    const river = (depth) => 250 + Math.sin(depth / 42 + 0.6) * 64 + Math.sin(depth / 17) * 12;

    const [HEDGE, SHINE, DEEP, WATER, SAND] = ['#4f9a48', '#d4f5f4', '#3f9fc9', '#5fc1e2', '#f3e2ab'].map(pack);
    const crops = CROPS.map(({ a, b, on }) => ({ a: pack(a), b: pack(b), on }));
    for (let x = 0; x < width; x++) {
      const top = rise - 26 + roll(x);
      let row = 0;
      for (let y = Math.round(top); y < s.height; y++) {
        const depth = y - top;
        while (depth >= rows[row + 1]) row++;
        if (row >= layout.length) break;
        const { crops: planted, cell, gap, skew } = layout[row];
        const px = Math.floor((((x + (depth - rows[row]) * skew) % width) + width) % width);
        const crop = crops[planted[cell[px]]];
        const hedge = depth - rows[row] < 1 || gap[px] < 0.7 + row * 0.12;

        const half = 1.6 + depth * 0.05;
        const away = Math.abs(x - river(depth));
        let color = hedge ? HEDGE : crop.on(x, y) ? crop.b : crop.a;
        if (away < half) color = (x * 3 + y * 11) % 29 < 2 ? SHINE : away > half - 1.5 ? DEEP : WATER;
        else if (away < half + 1.6) color = SAND;
        s.dot(x, y, color);
      }
    }
    // drveće uz međe i kućice
    for (let i = 0; i < 150; i++) {
      const row = 1 + Math.floor(random() * 7);
      const x = Math.floor(random() * width);
      const depth = rows[row] + random() * 3;
      const r = 1 + row * 0.55;
      if (Math.abs(x - river(depth)) < 8 + depth * 0.06) continue;
      const y = rise - 26 + roll(x) + depth;
      s.disc(x, y, r, '#3c8745').disc(x - 0.4 * r, y - 0.5 * r, r * 0.45, '#6dbb57');
    }
    for (const [cx, depth, count] of [[110, 34, 7], [400, 58, 8], [170, 120, 6], [440, 190, 6]]) {
      const size = 2 + depth / 45;
      for (let i = 0; i < count; i++) {
        const x = cx + (random() - 0.5) * size * 16;
        const y = rise - 26 + roll(x) + depth + (random() - 0.5) * size * 5;
        s.rect(x, y, size * 1.7, size, '#fff3dc').rect(x - 1, y - size * 0.8, size * 1.7 + 2, size * 0.9, random() < 0.5 ? '#e0593c' : '#c8493a');
      }
    }
    return { canvas: s.done(), rise };
  }

  // --- Planine -------------------------------------------------------------------

  function mountains(random) {
    const width = 640;
    const rise = 176;
    const s = surface(width, rise + 210, { wrap: true });
    const far = { lit: '#a9c5e2', shade: '#8aa7d2', dark: '#7793c4', snowLit: '#ffffff', snowShade: '#cbdcf2' };
    const near = { lit: '#86acc4', shade: '#648cb0', dark: '#527a9f', snowLit: '#fbfdff', snowShade: '#b9cee8' };
    Sprites.range(s, [
      [60, 124, 88, 96], [18, 82, 52, 60], [196, 170, 112, 118], [150, 112, 60, 48], [252, 126, 58, 70],
      [338, 118, 84, 80], [462, 158, 104, 98], [512, 118, 48, 62], [414, 104, 50, 44], [580, 116, 78, 74],
    ], rise + 6, rise - 100, far, random);
    Sprites.range(s, [
      [122, 78, 74, 70], [92, 54, 40, 44], [274, 92, 82, 86], [318, 66, 44, 50], [398, 74, 66, 62], [530, 96, 86, 82], [566, 70, 44, 52], [634, 76, 70, 74],
    ], rise + 6, rise - 66, near, random);

    // šume na padinama
    const slopes = [
      { y: rise - 42, line: wave(width, [[2, 11, 1], [5, 5, 3], [9, 2, 0]]), a: '#74ad98', b: '#5d9886' },
      { y: rise - 14, line: wave(width, [[3, 9, 4], [4, 6, 1], [11, 2, 2]]), a: '#5b9d7c', b: '#46866c' },
      { y: rise + 22, line: wave(width, [[2, 10, 5], [5, 5, 0.5]]), a: '#4c9166', b: '#38775a' },
      { y: rise + 70, line: wave(width, [[3, 9, 2], [6, 4, 3]]), a: '#4a9258', b: '#33704c' },
    ];
    slopes.forEach(({ y: base, line, a, b }, i) => {
      const size = 5 + i * 2;
      for (let x = 0; x < width; x++) {
        const inTree = Math.abs((x % size) - (size >> 1));
        const top = Math.round(base + line(Math.floor(x / size) * size) + inTree * 1.7);
        for (let y = top; y < s.height; y++) {
          const shadow = (y - top + Math.floor(x / size) * 3) % (size + 2) > size - inTree;
          s.dot(x, y, shadow || dither(x, y) > 0.86 ? b : a);
        }
      }
    });
    return { canvas: s.done(), rise };
  }

  function snowPeaks(random) {
    const width = 640;
    const rise = 150;
    const s = surface(width, rise + 60, { wrap: true });
    const back = { lit: '#f2a093', shade: '#c17ba6', dark: '#a9699f', snowLit: '#ffd3ba', snowShade: '#d797bd' };
    const front = { lit: '#c77f98', shade: '#6f579c', dark: '#5b4689', snowLit: '#fff1dc', snowShade: '#a593d6' };
    Sprites.range(s, [[100, 150, 120, 116], [150, 104, 60, 70], [304, 158, 118, 124], [262, 118, 64, 56], [500, 148, 124, 112], [548, 112, 56, 62]], rise + 50, rise - 8, back, random);
    Sprites.range(s, [
      [30, 122, 92, 104], [74, 88, 50, 58], [196, 196, 138, 150], [152, 138, 66, 58], [244, 146, 58, 76],
      [398, 138, 104, 98], [440, 100, 50, 60], [570, 174, 126, 122], [532, 124, 58, 50], [612, 130, 54, 66],
    ], rise + 50, rise + 14, front, random);
    return { canvas: s.done(), rise };
  }

  // --- Oblaci ---------------------------------------------------------------------

  // Gust oblačni sloj: pramenovi od gore ka dole, svaki bliži prekriva prethodni.
  function cloudBank(width, height, tonesAt, density, random) {
    const s = surface(width, height, { wrap: true });
    const top = 30;
    const cache = new Map();
    const tones = (depth) => {
      const key = Math.round(depth / 14);
      if (!cache.has(key)) cache.set(key, tonesAt(key * 14).map(pack));
      return cache.get(key);
    };
    for (let y = top + 14; y < height - 40; y++) for (let x = 0; x < width; x++) s.dot(x, y, tones(y - top)[1]);
    const count = Math.round((width * height * density) / 1000);
    const spots = Array.from({ length: count }, (_, i) => ({
      x: random() * width,
      y: Math.min(height - 26, top + (i / count) * (height - top - 22) + (random() - 0.5) * 14),
      r: 9 + random() * 15,
    }));
    for (let x = 0; x < width; x += 17) spots.push({ x: x + random() * 9, y: top + 8 + random() * 7, r: 11 + random() * 8 });
    spots.sort((a, b) => a.y - b.y);
    for (const { x, y, r } of spots) puff(s, Math.round(x), Math.round(y), r, tones(y - top));
    return { canvas: s.done(), rise: top };
  }

  const blend = (a, b, t) => a.map((color, i) => mix(color, b[i], Math.min(1, Math.max(0, t))));
  const SUNSET = ['#fff3cf', '#ffc79b', '#ee8f94'];
  const STORM = ['#625d92', '#4a4678', '#38345f'];

  // Olujni sloj: gore ga greje zalazak, a unutra je mrak i sipa kiša.
  const storm = (random) => cloudBank(512, 640, (d) => (d < 60 ? blend(SUNSET, ['#c98db0', '#9a6da0', '#6d5188'], d / 60)
    : d < 150 ? blend(['#c98db0', '#9a6da0', '#6d5188'], STORM, (d - 60) / 90)
      : blend(STORM, ['#8d8cb8', '#7473a4', '#5b5a8a'], (d - 430) / 180)), 6.2, random);

  // More oblaka koje posle oluje ostaje ispod jugića.
  const cloudSea = (random) => cloudBank(512, 330, (d) => (d < 90 ? blend(SUNSET, ['#ffc9a8', '#ec94a0', '#b56fa5'], d / 90)
    : blend(['#ffc9a8', '#ec94a0', '#b56fa5'], ['#b07abf', '#8a5caf', '#67479a'], (d - 90) / 160)), 7, random);

  return { sky, road, village, fields, mountains, snowPeaks, storm, cloudSea, wave };
})();
