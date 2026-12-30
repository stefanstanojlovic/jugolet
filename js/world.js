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

  // --- Godišnja doba ------------------------------------------------------------
  //
  // Pejzaž je nacrtan kao leto, a ostala doba mu samo menjaju boje.

  const clamp = (v) => Math.min(1, Math.max(0, v));
  const rgb = (hex) => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16));
  const light = ([r, g, b]) => (r * 0.3 + g * 0.59 + b * 0.11) / 255;
  const isGreen = ([r, g, b]) => g >= r * 0.98 && g > b * 1.03;
  const isCrop = ([r, g, b]) => r > b * 1.12 && r < g * 1.6; // žito, zemlja i pesak, ali ne crveni krovovi

  // `top` je najsvetlija boja snega: što je dalje, to je plavlji, da se brda razlikuju.
  const snow = (top) => (hex) => {
    const c = rgb(hex);
    return isGreen(c) || isCrop(c) ? mix('#7490b6', top, clamp((light(c) - 0.36) / 0.4)) : hex;
  };
  const rust = (strength) => (hex) => {
    const c = rgb(hex);
    if (!isGreen(c)) return hex;
    const l = light(c);
    return mix(hex, l < 0.55 ? mix('#7d4a2a', '#cf8436', clamp((l - 0.3) / 0.25)) : mix('#cf8436', '#ecd273', clamp((l - 0.55) / 0.25)), strength);
  };
  const fresh = (hex) => {
    const c = rgb(hex);
    if (isGreen(c)) return mix(hex, '#b4ee62', 0.22);
    return isCrop(c) && c[1] > c[0] * 0.75 && c[2] < 130 ? mix('#5fae45', '#b4e86e', clamp((light(c) - 0.5) / 0.35)) : hex; // žito je još zeleno
  };
  const same = (hex) => hex;

  const LOOKS = {
    summer: { grass: same, fields: same, woods: same, leaves: [['#a6dd5e', '#5fae45', '#38803f'], ['#bfe368', '#7cbb48', '#4d8f40'], ['#7fcf6a', '#3f9a50', '#2a7046']], poplar: ['#8fd05a', '#4f9f48', '#2f7443'] },
    spring: { grass: fresh, fields: fresh, woods: fresh, leaves: [['#fff4f8', '#f9bcd4', '#d98aae'], ['#d2f07a', '#8fcf52', '#5a9f46'], ['#ffffff', '#f6dfe6', '#cfaebc']], poplar: ['#c2ec70', '#7fc24e', '#4a8f45'] },
    autumn: { grass: rust(0.5), fields: rust(0.7), woods: rust(0.6), leaves: [['#ffd45e', '#e89a35', '#b5652b'], ['#ff9f55', '#d9612f', '#9c3d2a'], ['#e6d75c', '#b7a53d', '#7d7230']], poplar: ['#ffe06a', '#e3ac3a', '#a8742c'] },
    winter: { grass: snow('#ffffff'), fields: snow('#e3ecf7'), woods: snow('#d3e0f0'), leaves: [['#ffffff', '#d3e0f0', '#8fa7c6'], ['#f6faff', '#c2d2e7', '#7f98ba'], ['#ffffff', '#dbe6f3', '#98aecb']], poplar: ['#ffffff', '#c8d7ea', '#839cbd'] },
  };

  // --- Nebo -------------------------------------------------------------------

  const SKY = [
    [-200, '#ffdc9e'], [30, '#ffeec4'], [150, '#d3efdf'], [300, '#93dbe6'], [700, '#55b7e6'], [1150, '#3d95d9'],
    [1500, '#74b4df'], [1760, '#8c9fc6'], [1950, '#4b4a7a'], [2340, '#5a4479'], [2410, '#ffb35c'], [2520, '#ff9a5e'],
    [2680, '#f5728a'], [2900, '#a558b0'], [3130, '#5a4bab'], [3400, '#2f3a8c'], [3700, '#191f55'], [3950, '#0c1033'],
    [4300, '#080a20'], [5700, '#05050f'],
  ];
  const SKY_TOP = 5700;

  // Do oluje nebo prati doba dana. Iznad oblaka je uvek isto: zalazak, pa svemir.
  const LOW = 1760;
  const LOW_SKY = {
    dawn: [[-200, '#ffc9a0'], [30, '#ffdcb8'], [150, '#ffc9c4'], [300, '#d9b7de'], [700, '#8fb4e6'], [1150, '#5f9cda'], [1500, '#7eaedb'], [1760, '#8c9fc6']],
    dusk: [[-200, '#ffa45c'], [30, '#ffbd70'], [150, '#ff9c7c'], [300, '#dd7a9a'], [700, '#8a62ab'], [1150, '#5a5299'], [1500, '#5f5c98'], [1760, '#6a6699']],
    night: [[-200, '#3a4a86'], [30, '#33427e'], [150, '#27346c'], [300, '#1c275a'], [700, '#141d48'], [1150, '#111940'], [1500, '#1c2350'], [1760, '#343763']],
  };

  function sky({ season, part } = { season: 'summer', part: 'day' }) {
    const pale = season === 'winter' && part === 'day' ? 0.35 : 0;
    const low = (LOW_SKY[part] ?? SKY.filter(([at]) => at <= LOW)).map(([at, tone]) => [at, pale ? mix(tone, '#dbe6f2', pale * clamp(1 - at / 1500)) : tone]);
    const color = shades([...low, ...SKY.filter(([at]) => at > LOW)], 16);
    const s = surface(4, SKY_TOP + 400);
    for (let y = 0; y < s.height; y++) for (let x = 0; x < 4; x++) s.dot(x, y, color(SKY_TOP - y, x, y));
    return { canvas: s.done(), top: SKY_TOP };
  }

  // --- Put i selo ---------------------------------------------------------------

  function road(random, season = 'summer') {
    const width = 384;
    const rise = 9;
    const s = surface(width, 170, { wrap: true });
    const grass = shades([[0, '#8fd052'], [26, '#6fbb45'], [70, '#4d9a3e'], [160, '#3a7d39']], 10);
    for (let x = 0; x < width; x++) for (let y = 0; y < s.height; y++) s.dot(x, y, grass(y, x, y));

    // vlati duž ivice
    for (let x = 0; x < width; x++) if (random() < 0.45) s.dot(x, 0, '#a9e066').dot(x, 1, '#8fd052');
    for (let x = 0; x < width; x += 1) if (random() < 0.4) s.clear(x, 0, 1, 1);

    const { grass: tone } = LOOKS[season];
    s.recolor(tone);

    // asfalt sa ivicama, isprekidanom linijom i ponekom rupom
    const top = rise - 6;
    for (let x = 0; x < width; x++) {
      s.dot(x, top, tone('#4d9a3e')).dot(x, top + 1, '#a5a0b4');
      for (let y = 2; y < 17; y++) s.dot(x, top + y, y < 4 ? '#8d889e' : (x * 7 + y * 13) % 31 === 0 ? '#8d889e' : '#767189');
      s.dot(x, top + 17, '#5d5870').dot(x, top + 18, '#4a4560').dot(x, top + 19, tone('#38803a'));
      if (x % 48 < 26) s.rect(x, top + 13, 1, 2, '#fff6dc');
    }
    for (const x of [92, 214, 331]) s.disc(x, top + 9, 2, '#5d5870').row(top + 9, x - 5, x + 5, '#5d5870').row(top + 8, x - 3, x + 3, '#4a4560');

    // bulke, bele rade i busenje, a u jesen opalo lišće
    for (let i = 0; i < (season === 'winter' ? 0 : 46); i++) {
      const x = Math.floor(random() * width);
      const y = rise + 18 + Math.floor(random() * 60);
      const kind = random();
      if (season === 'autumn') s.rect(x, y, 2, 1, ['#e8742f', '#f2b53c', '#b5502c'][i % 3]).dot(x + 1, y + 1, '#8a4a2a');
      else if (kind < 0.35) s.rect(x, y, 2, 2, '#ff4b3a').dot(x, y + 2, '#2f7434');
      else if (kind < 0.6) s.dot(x, y, '#ffffff').dot(x - 1, y + 1, '#ffffff').dot(x + 1, y + 1, '#ffffff').dot(x, y + 1, '#ffd23f').dot(x, y + 2, '#ffffff');
      else s.line(x, y + 3, x - 1, y, '#a9e066').line(x + 1, y + 3, x + 2, y, '#a9e066').dot(x, y + 3, '#2f7434');
    }
    return { canvas: s.done(), rise };
  }

  function village(random, season = 'summer') {
    const { grass, leaves, poplar } = LOOKS[season];
    const winter = season === 'winter';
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
    const canvas = s.recolor(grass).done();
    const g = canvas.getContext('2d');
    const lamps = surface(width, rise + 110, { wrap: true }); // osvetljeni prozori, za noć
    const put = (sprite, x, sink = 1) => g.drawImage(sprite, Math.round(x - sprite.width / 2), ground(x) - sprite.height + sink);

    const tree = (size) => Sprites.roundTree(size, leaves[Math.floor(random() * leaves.length)], random);
    for (const [x, size] of [[14, 24], [96, 28], [122, 20], [248, 26], [330, 30], [352, 22], [470, 27], [494, 20]]) put(tree(size), x, 3);
    for (const [x, height] of [[186, 58], [199, 66], [212, 54]]) put(Sprites.poplar(height, poplar, random), x, 3);
    for (const [x, wall, roof] of [[56, '#fff3dc', '#d9573c'], [290, '#ffe9c2', '#c8493a'], [428, '#eaf4f2', '#e0693f']]) {
      const house = Sprites.house(wall, roof, random, winter);
      put(house, x, 3);
      for (const [wx, wy] of Sprites.windows) {
        const [left, top] = [x - house.width / 2 + wx, ground(x) - house.height + 3 + wy];
        lamps.rect(left, top, 5, 6, '#ffd978').rect(left, top, 5, 2, '#fff2b8').rect(left + 2, top, 1, 6, '#c98a3a');
      }
    }
    put(Sprites.stork(season === 'spring' || season === 'summer'), 154, 2);
    for (const x of [226, 382, 396]) put(Sprites.haystack(winter), x, 2);
    for (const x of [344, 362, 372, 132]) put(Sprites.sheep(), x, 9);
    return { canvas, rise, lamps: lamps.done() };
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

  function fields(random, season = 'summer') {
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
    s.recolor(LOOKS[season].fields);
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

  function mountains(random, season = 'summer') {
    const lower = season === 'winter' ? 45 : 0; // zimi sneg silazi niže
    const width = 640;
    const rise = 176;
    const s = surface(width, rise + 210, { wrap: true });
    const far = { lit: '#a9c5e2', shade: '#8aa7d2', dark: '#7793c4', snowLit: '#ffffff', snowShade: '#cbdcf2' };
    const near = { lit: '#86acc4', shade: '#648cb0', dark: '#527a9f', snowLit: '#fbfdff', snowShade: '#b9cee8' };
    Sprites.range(s, [
      [60, 124, 88, 96], [18, 82, 52, 60], [196, 170, 112, 118], [150, 112, 60, 48], [252, 126, 58, 70],
      [338, 118, 84, 80], [462, 158, 104, 98], [512, 118, 48, 62], [414, 104, 50, 44], [580, 116, 78, 74],
    ], rise + 6, rise - 100 + lower, far, random);
    Sprites.range(s, [
      [122, 78, 74, 70], [92, 54, 40, 44], [274, 92, 82, 86], [318, 66, 44, 50], [398, 74, 66, 62], [530, 96, 86, 82], [566, 70, 44, 52], [634, 76, 70, 74],
    ], rise + 6, rise - 66 + lower, near, random);

    // šume na padinama
    const slopes = [
      { y: rise - 42, line: wave(width, [[2, 11, 1], [5, 5, 3], [9, 2, 0]]), a: '#74ad98', b: '#5d9886' },
      { y: rise - 14, line: wave(width, [[3, 9, 4], [4, 6, 1], [11, 2, 2]]), a: '#5b9d7c', b: '#46866c' },
      { y: rise + 22, line: wave(width, [[2, 10, 5], [5, 5, 0.5]]), a: '#4c9166', b: '#38775a' },
      { y: rise + 70, line: wave(width, [[3, 9, 2], [6, 4, 3]]), a: '#4a9258', b: '#33704c' },
    ];
    const { woods } = LOOKS[season];
    slopes.forEach(({ y: base, line, ...tones }, i) => {
      const [a, b] = [woods(tones.a), woods(tones.b)];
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

  // More oblaka koje posle oluje ostaje ispod auta.
  const cloudSea = (random) => cloudBank(512, 330, (d) => (d < 90 ? blend(SUNSET, ['#ffc9a8', '#ec94a0', '#b56fa5'], d / 90)
    : blend(['#ffc9a8', '#ec94a0', '#b56fa5'], ['#b07abf', '#8a5caf', '#67479a'], (d - 90) / 160)), 7, random);

  // --- Garaža iznutra ---------------------------------------------------------------

  const WALL = shades([[0, '#f1e8d2'], [80, '#e2d6bd'], [170, '#c4b59f'], [300, '#8d8079']], 16);
  const OIL_PAINT = shades([[0, '#9dbfa6'], [90, '#86a993'], [180, '#6a8c7b'], [300, '#4a6660']], 16);
  const CONCRETE = shades([[0, '#aaa5b2'], [90, '#938e9e'], [190, '#767186'], [320, '#565168']], 16);

  // Cela slika odjednom: `floor` je linija na kojoj stoje točkovi, a `centre` sredina auta.
  function garage(width, height, floor, centre) {
    const s = surface(width, height);
    const edge = floor - 9; // gde se zid spaja sa podom
    const lamp = centre + 8;
    for (let y = 0; y < height; y++) {
      for (let x = 0; x < width; x++) {
        const far = Math.hypot((x - lamp) * 0.85, y - 18);
        s.dot(x, y, (y >= edge ? CONCRETE : y > edge - 50 ? OIL_PAINT : WALL)(far, x, y));
      }
    }
    // masna farba do pola zida, lajsna uz pod i spojevi u betonu
    s.rect(0, edge - 50, width, 1, '#4d6a5e').rect(0, edge - 3, width, 2, '#5b5470').rect(0, edge - 1, width, 1, '#3c3650');
    for (const y of [floor + 14, floor + 38]) s.rect(0, y, width, 1, '#6d687c');
    for (let y = -2; y <= 2; y++) s.row(floor + 3 + y, centre - 30 + y * y * 2, centre + 26 - y * y * 3, '#5a556a'); // fleka od ulja

    // lampa na kablu
    s.rect(lamp, 0, 1, 12, '#3c3650').rect(lamp - 2, 11, 5, 2, '#2c5a47');
    for (let y = 0; y < 6; y++) s.row(13 + y, lamp - 4 - y * 2, lamp + 4 + y * 2, y < 2 ? '#4f8d70' : '#3a7358');
    s.row(19, lamp - 14, lamp + 14, '#24493a').rect(lamp - 5, 20, 11, 2, '#fff6cf').row(22, lamp - 3, lamp + 3, '#ffe89a');

    // tabla sa alatom, levo
    const board = { x: centre - 110, y: floor - 116 };
    s.rect(board.x - 2, board.y - 2, 70, 46, '#6f4a30').rect(board.x, board.y, 66, 42, '#c08c55').rect(board.x, board.y + 40, 66, 2, '#a06f41');
    for (let y = 4; y < 40; y += 6) for (let x = 4; x < 66; x += 6) s.dot(board.x + x, board.y + y, '#8f6239');
    const tool = (x, y, w, h, color) => s.rect(board.x + x, board.y + y, w, h, color);
    [22, 18, 14].forEach((h, i) => { // viljuškasti ključevi
      const x = 6 + i * 7;
      tool(x, 8, 2, h, '#dfe3ec');
      tool(x + 1, 8, 1, h, '#8f97ad');
      for (const y of [5, 7 + h]) tool(x - 1, y, 4, 4, '#dfe3ec');
      tool(x, 5, 2, 2, '#c08c55');
      tool(x, 9 + h, 2, 2, '#c08c55');
    });
    tool(30, 12, 2, 24, '#7a4a2a'); // čekić
    tool(26, 7, 10, 5, '#8f97ad');
    tool(26, 7, 10, 1, '#dfe3ec');
    [['#e2413a', 40], ['#f3c13a', 46]].forEach(([color, x]) => { // odvrtke
      tool(x, 6, 3, 9, color);
      tool(x + 1, 15, 1, 11, '#dfe3ec');
    });
    for (let i = 0; i < 9; i++) tool(53 + Math.round(i * 0.5), 8 + i * 3, 8 - Math.floor(i / 2), 3, '#dfe3ec'); // testera
    tool(52, 6, 10, 4, '#7a4a2a');
    for (let i = 0; i < 9; i++) tool(52 + Math.round(i * 0.5), 10 + i * 3, 1, 1, '#8f97ad');

    // gume, naslagane za zimu
    for (let i = 0; i < 3; i++) {
      const [x, y] = [centre - 112 + (i % 2) * 2, floor - 14 - i * 9];
      s.rect(x + 1, y, 34, 9, '#262231').rect(x, y + 1, 36, 7, '#35313f').rect(x + 2, y + 1, 32, 1, '#5b5670');
      for (let t = 2; t < 34; t += 3) s.rect(x + t, y + 4, 1, 3, '#1d1927');
    }

    // police sa zimnicom i limenkama, desno
    const shelf = (y, count) => {
      s.rect(centre + 46, y, 104, 3, '#9a653c').rect(centre + 46, y + 3, 104, 1, '#5f3b25');
      for (const x of [54, 138]) s.rect(centre + x, y + 4, 2, 6, '#5f3b25');
      return (item) => { for (let i = 0; i < count; i++) item(centre + 50 + i * 12, y, i); };
    };
    shelf(floor - 96, 8)((x, y, i) => { // tegle: ajvar, krastavčići, džem, paprika
      const [color, light] = [['#c93a2a', '#ea6b4c'], ['#7d9f3f', '#a9c565'], ['#5f2f5c', '#8b4f86'], ['#e0a32e', '#f7cd68']][[0, 0, 1, 2, 0, 3, 1, 2][i]];
      s.rect(x, y - 11, 9, 11, color).rect(x + 1, y - 9, 2, 7, light).rect(x, y - 13, 9, 3, i % 3 ? '#d9dde8' : '#d8524a').rect(x + 3, y - 7, 5, 4, '#fff6dc');
    });
    shelf(floor - 66, 5)((x, y, i) => { // limenke farbe i kanta ulja
      if (i > 3) return;
      const color = ['#3f8fd2', '#e2413a', '#f3c13a', '#58b368'][i];
      s.rect(x, y - 10, 10, 10, '#b9bfce').rect(x + 7, y - 10, 3, 10, '#8f97ad').rect(x, y - 11, 10, 2, color).rect(x + 2, y - 9, 2, 3 + ((i * 5) % 4), color);
    });
    s.rect(centre + 102, floor - 82, 26, 16, '#7a4a2a').rect(centre + 103, floor - 81, 24, 14, '#a86a3c'); // tranzistor
    s.rect(centre + 105, floor - 79, 11, 10, '#3c3650').rect(centre + 118, floor - 79, 7, 3, '#fff6dc').rect(centre + 118, floor - 74, 3, 3, '#e8c25a').rect(centre + 123, floor - 74, 2, 3, '#e8c25a');
    for (let y = 0; y < 10; y += 2) for (let x = (y / 2) % 2; x < 11; x += 2) s.dot(centre + 105 + x, floor - 79 + y, '#7a739a');
    s.line(centre + 126, floor - 83, centre + 136, floor - 95, '#dfe3ec');

    // gajba, kanister i metla
    const crate = { x: centre + 58, y: floor - 21 };
    for (let i = 0; i < 4; i++) s.rect(crate.x + 4 + i * 7, crate.y - 6, 3, 7, '#2f7a4c').rect(crate.x + 4 + i * 7, crate.y - 7, 3, 2, '#e8c25a');
    s.rect(crate.x, crate.y, 32, 17, '#e39a35').rect(crate.x, crate.y + 14, 32, 3, '#b06f23').rect(crate.x, crate.y, 32, 1, '#ffc667');
    for (const y of [4, 9]) s.rect(crate.x + 3, crate.y + y, 26, 2, '#8a521c');
    s.rect(centre + 100, floor - 23, 16, 20, '#b32f2b').rect(centre + 100, floor - 23, 13, 18, '#dc4a3d').rect(centre + 103, floor - 26, 8, 3, '#b32f2b').rect(centre + 105, floor - 25, 4, 2, '#8f8a99');
    s.line(centre + 102, floor - 20, centre + 110, floor - 8, '#b32f2b').line(centre + 110, floor - 20, centre + 102, floor - 8, '#b32f2b');
    s.line(centre + 130, floor - 10, centre + 138, floor - 58, '#9a653c').line(centre + 131, floor - 10, centre + 139, floor - 58, '#5f3b25');
    for (let i = 0; i < 9; i++) s.rect(centre + 125 + i, floor - 12 + (i % 2), 1, 9, i % 3 ? '#e3bd62' : '#b98f3c');
    s.rect(centre + 125, floor - 12, 9, 2, '#c8372d');
    return s.done();
  }

  return { sky, road, village, fields, mountains, snowPeaks, storm, cloudSea, garage, wave };
})();
