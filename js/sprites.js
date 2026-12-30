// Pixel grafika. Nema nijedne slike: svaki crtež nastaje ovde, piksel po piksel,
// na malom platnu koje scena posle uveća.
const Sprites = (() => {
  // --- Pomoćne stvari -------------------------------------------------------

  const toRgb = (hex) => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16));
  const toHex = (rgb) => `#${rgb.map((v) => Math.round(v).toString(16).padStart(2, '0')).join('')}`;
  const mix = (a, b, t) => {
    const [from, to] = [toRgb(a), toRgb(b)];
    return toHex(from.map((v, i) => v + (to[i] - v) * t));
  };

  // Raspored za šrafiranje dve boje (dithering).
  const BAYER = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5];
  const dither = (x, y) => (BAYER[(y & 3) * 4 + (x & 3)] + 0.5) / 16;

  // Boja kao jedan 32-bitni broj, onako kako je čuva ImageData. Crtanje prima i
  // tekst i broj; broj je brži, pa ga koriste veliki slojevi.
  const packed = new Map();
  function pack(hex) {
    if (typeof hex === 'number') return hex;
    let value = packed.get(hex);
    if (value === undefined) {
      const [r, g, b] = toRgb(hex);
      value = ((255 << 24) | (b << 16) | (g << 8) | r) >>> 0;
      packed.set(hex, value);
    }
    return value;
  }

  // Podloga za crtanje. Sa `wrap` se ono što izađe desno pojavi levo, pa pločica
  // pejzaža može da se ponavlja bez vidljivog spoja.
  function surface(width, height, { wrap = false } = {}) {
    const image = new ImageData(width, height);
    const px = new Uint32Array(image.data.buffer);

    function at(x, y) {
      x = Math.floor(x + 0.5);
      y = Math.floor(y + 0.5);
      if (y < 0 || y >= height) return -1;
      if (x < 0 || x >= width) {
        if (!wrap) return -1;
        x = ((x % width) + width) % width;
      }
      return y * width + x;
    }

    const s = {
      width, height,
      dot(x, y, color) {
        const i = at(x, y);
        if (i >= 0) px[i] = pack(color);
        return s;
      },
      rect(x, y, w, h, color) {
        for (let dy = 0; dy < h; dy++) for (let dx = 0; dx < w; dx++) s.dot(x + dx, y + dy, color);
        return s;
      },
      clear(x, y, w, h) {
        for (let dy = 0; dy < h; dy++) for (let dx = 0; dx < w; dx++) {
          const i = at(x + dx, y + dy);
          if (i >= 0) px[i] = 0;
        }
        return s;
      },
      // red piksela od x0 do x1, uključujući oba kraja
      row(y, x0, x1, color) {
        for (let x = Math.round(x0); x <= Math.round(x1); x++) s.dot(x, y, color);
        return s;
      },
      line(x0, y0, x1, y1, color) {
        const steps = Math.max(Math.abs(x1 - x0), Math.abs(y1 - y0), 1);
        for (let i = 0; i <= steps; i++) s.dot(x0 + ((x1 - x0) * i) / steps, y0 + ((y1 - y0) * i) / steps, color);
        return s;
      },
      disc(cx, cy, r, color) {
        for (let y = -Math.floor(r); y <= r; y++) {
          const half = Math.floor(Math.sqrt(r * r - y * y));
          s.row(cy + y, cx - half, cx + half, color);
        }
        return s;
      },
      // tanka kontura oko svega što je nacrtano
      outline(color) {
        const solid = Uint8Array.from(px, (value) => (value ? 1 : 0));
        const has = (x, y) => x >= 0 && y >= 0 && x < width && y < height && solid[y * width + x];
        for (let y = 0; y < height; y++) {
          for (let x = 0; x < width; x++) {
            if (!has(x, y) && (has(x - 1, y) || has(x + 1, y) || has(x, y - 1) || has(x, y + 1))) s.dot(x, y, color);
          }
        }
        return s;
      },
      // menja boje svega što je do sada nacrtano, na primer u sneg
      recolor(change) {
        const known = new Map([[0, 0]]);
        for (let i = 0; i < px.length; i++) {
          const old = px[i];
          if (!known.has(old)) known.set(old, pack(change(toHex([old & 255, (old >> 8) & 255, (old >> 16) & 255]))));
          px[i] = known.get(old);
        }
        return s;
      },
      done() {
        const canvas = document.createElement('canvas');
        canvas.width = width;
        canvas.height = height;
        canvas.getContext('2d').putImageData(image, 0, 0);
        return canvas;
      },
    };
    return s;
  }

  // Pramen oblaka: kugla osvetljena odozgo, u tri tona.
  function puff(s, cx, cy, r, tones) {
    const [light, body, shade] = tones.map(pack);
    for (let y = -Math.floor(r); y <= r; y++) {
      for (let x = -Math.floor(r); x <= r; x++) {
        if (x * x + y * y > r * r) continue;
        const v = (-y * 0.95 - x * 0.35) / r + (dither(cx + x, cy + y) - 0.5) * 0.45;
        s.dot(cx + x, cy + y, v > 0.42 ? light : v > -0.35 ? body : shade);
      }
    }
  }

  // --- Auta -----------------------------------------------------------------

  const TRIM = {
    line: '#2a1022', glass: '#bfeaf2', glassDark: '#6fb7d1', shine: '#f4feff', black: '#2f2b3a', gray: '#5f5a73',
    lamp: '#fff0a8', lampOff: '#f3ecd2', orange: '#ffa02e', tail: '#e2312c', steel: '#cdd2e0', steelDark: '#7a7f97',
  };

  // Nijanse iz kojih je sastavljena svaka boja u garaži, tim redom.
  const [LIGHT, BODY, DARK, DEEP, GLOSS] = [0, 1, 2, 3, 4];

  // Četkica za lim. Boja sa tri spiska nijansi posebno boji školjku, vrata i prednji
  // deo, a `doors` kaže gde vrata počinju i gde se završavaju.
  function brush(s, doors, tones) {
    const parts = Array.isArray(tones[0]) ? tones : [tones, tones, tones];
    return (y, x0, x1, shade) => {
      for (let x = x0; x <= x1; x++) {
        const color = parts[y < 16 || x < doors[0] ? 0 : x < doors[1] ? 1 : 2][shade];
        if (color) s.dot(x, y, color); // sjaj nemaju sve boje
      }
    };
  }

  // Svaki model je jedan ovakav objekat: mere u pikselima, felna i karoserija. Ključ
  // je `id` sa police u js/garage.js. Ostatak igre ne mora da zna šta se vozi.
  const cars = {
    jugo: {
      width: 62, height: 34,
      bottom: 31, // dno točkova
      wheels: [[9, 21], [41, 21]], // gornji levi ugao svakog točka
      doors: [23, 40],
      roof: [24, 4], // tačka na nosaču za koju su vezani kanapi
      exhaust: [4, 27],
      hood: [48, 15],
      lamp: [58, 20],

      // čelična felna sa rupama
      rim(s, x, y, turned) {
        s.disc(x, y, 2.4, TRIM.steelDark).rect(x - 1, y - 1, 3, 3, TRIM.steel);
        for (const [dx, dy] of turned ? [[-1, -1], [1, -1], [-1, 1], [1, 1]] : [[0, -2], [-2, 0], [2, 0], [0, 2]]) s.dot(x + dx, y + dy, TRIM.black);
        s.dot(x, y, TRIM.steelDark);
      },

      draw(s, paint, lampOn) {
        // kabina: ravan krov, kosa vrata gepeka i vetrobran
        const left = (y) => [13, 12, 11, 10, 9, 9, 8, 7, 6][y - 7];
        const right = (y) => [35, 37, 38, 39, 40, 41, 42, 43, 44][y - 7];
        for (let y = 7; y < 16; y++) paint(y, left(y), right(y), BODY);
        paint(7, 13, 35, LIGHT);
        paint(8, 12, 27, LIGHT);
        for (let y = 9; y < 15; y++) {
          const glass = y < 11 ? TRIM.glass : TRIM.glassDark;
          s.row(y, left(y) + 4 + (y > 10), 21, glass).row(y, 24, y + 24, glass);
          s.row(y, right(y) - 1, right(y), y < 11 ? TRIM.shine : TRIM.glass); // vetrobran iz profila
          s.dot(left(y), y, TRIM.glassDark); // zadnje staklo iz profila
        }
        s.line(17, 14, 21, 10, TRIM.shine).line(26, 14, 30, 10, TRIM.shine).line(28, 14, 31, 11, TRIM.shine);
        s.dot(35, 12, '#2f9e55').row(13, 34, 36, '#2f9e55'); // jelkica na retrovizoru
        s.rect(32, 9, 1, 6, TRIM.black); // trouglić u prozoru vrata
        paint(15, 7, 12, DEEP); // žljeb ispod zadnjeg stuba

        // karoserija: hauba koja blago pada, okomit nos i rep
        for (let y = 16; y < 26; y++) paint(y, 5, y === 16 ? 47 : y === 17 ? 53 : 56, y < 21 ? BODY : y < 25 ? DARK : DEEP);
        paint(16, 6, 47, LIGHT);
        paint(17, 46, 53, LIGHT);
        paint(18, 52, 55, LIGHT);
        for (let y = 16; y < 25; y++) for (const x of [34, 35, 37]) paint(y, x + 16 - y, x + 16 - y, GLOSS);
        for (const x of [23, 40]) for (let y = 16; y < 25; y++) paint(y, x, x, DEEP); // ivice vrata
        s.row(21, 8, 53, TRIM.black); // lajsna u visini branika
        s.row(18, 25, 27, TRIM.black); // kvaka
        for (const y of [18, 19]) paint(y, 19, 20, DEEP); // čep rezervoara
        s.rect(38, 13, 3, 3, TRIM.black); // retrovizor
        s.row(16, 47, 48, TRIM.black); // usisnik na haubi
        s.rect(42, 18, 2, 1, TRIM.orange); // migavac na blatobranu

        // lukovi u boji auta; točkovi se crtaju preko njih
        for (const x of [14, 46]) {
          for (let y = 20; y < 26; y++) {
            const half = Math.floor(Math.sqrt(6.6 ** 2 - (26 - y) ** 2));
            paint(y, x - half, x + half, DEEP);
          }
          s.disc(x, 26, 5.7, TRIM.line);
        }
        s.clear(0, 26, 62, 8);

        // svetla, branici, auspuh
        s.rect(4, 17, 2, 4, TRIM.tail).row(17, 4, 5, TRIM.orange);
        s.rect(53, 18, 1, 3, TRIM.black).rect(54, 18, 3, 3, lampOn ? TRIM.lamp : TRIM.lampOff).dot(54, 18, TRIM.shine);
        s.rect(3, 21, 6, 3, TRIM.black).row(21, 3, 8, TRIM.gray);
        s.rect(52, 21, 7, 3, TRIM.black).row(21, 52, 58, TRIM.gray);
        s.rect(5, 26, 4, 1, TRIM.steelDark);

        // krovni nosač za koji su vezani baloni
        s.row(5, 16, 32, TRIM.steel);
        for (const x of [17, 31]) s.dot(x, 6, TRIM.steelDark);
      },
    },

    golf1: {
      width: 64, height: 34,
      bottom: 31,
      wheels: [[9, 21], [44, 21]],
      doors: [24, 44],
      roof: [27, 4],
      exhaust: [2, 27],
      hood: [51, 15],
      lamp: [60, 20],

      rim(s, x, y, turned) {
        s.disc(x, y, 2.4, TRIM.steel);
        for (const [dx, dy] of turned ? [[-1, -1], [1, -1], [-1, 1], [1, 1]] : [[0, -1], [-1, 0], [1, 0], [0, 1]]) s.dot(x + dx, y + dy, TRIM.steelDark);
        s.dot(x, y, TRIM.black);
      },

      draw(s, paint, lampOn) {
        // kabina: dug ravan krov, kos vetrobran i široka kosa stranica pozadi
        const left = (y) => [13, 11, 10, 9, 8, 8, 7, 6, 5][y - 7];
        const right = (y) => [37, 39, 40, 41, 42, 43, 44, 45, 46][y - 7];
        for (let y = 7; y < 16; y++) paint(y, left(y), right(y), BODY);
        paint(7, 13, 37, LIGHT);
        paint(8, 12, 28, LIGHT);
        for (let y = 9; y < 15; y++) {
          const glass = y < 11 ? TRIM.glass : TRIM.glassDark;
          s.row(y, [19, 18, 18, 17, 17, 16][y - 9], 24, glass).row(y, 27, y + 27, glass);
          s.row(y, right(y) - 1, right(y), y < 11 ? TRIM.shine : TRIM.glass); // vetrobran iz profila
          s.row(y, left(y), left(y) + 1, glass); // zadnje staklo iz profila
        }
        s.line(19, 14, 22, 11, TRIM.shine).line(29, 14, 33, 10, TRIM.shine).line(31, 14, 34, 11, TRIM.shine);
        s.dot(38, 12, '#2f9e55').row(13, 37, 39, '#2f9e55'); // jelkica na retrovizoru

        // karoserija: kratka hauba, okomit nos i rep
        for (let y = 16; y < 26; y++) paint(y, 4, y === 16 ? 48 : y === 17 ? 55 : 58, y < 21 ? BODY : y < 25 ? DARK : DEEP);
        paint(16, 5, 48, LIGHT);
        paint(17, 47, 55, LIGHT);
        paint(18, 54, 57, LIGHT);
        for (let y = 16; y < 25; y++) for (const x of [38, 39, 41]) paint(y, x + 16 - y, x + 16 - y, GLOSS);
        s.row(19, 5, 57, TRIM.black); // lajsna celom dužinom
        for (const x of [24, 44]) for (let y = 16; y < 25; y++) if (y !== 19) paint(y, x, x, DEEP); // ivice vrata
        s.row(17, 27, 29, TRIM.black); // kvaka
        s.rect(9, 17, 2, 2, TRIM.black); // čep rezervoara
        s.rect(42, 13, 3, 3, TRIM.black); // retrovizor

        // lukovi sa crnim rubom
        for (const x of [14, 49]) s.disc(x, 26, 6.6, TRIM.black).disc(x, 26, 5.7, TRIM.line);
        s.clear(0, 26, 64, 8);

        // okrugla svetla, branici, auspuh
        s.rect(3, 17, 2, 4, TRIM.tail).row(17, 3, 4, TRIM.orange);
        s.rect(55, 18, 4, 3, TRIM.black);
        s.rect(56, 17, 2, 4, lampOn ? TRIM.lamp : TRIM.lampOff).rect(55, 18, 4, 2, lampOn ? TRIM.lamp : TRIM.lampOff).dot(56, 18, TRIM.shine);
        s.rect(1, 21, 6, 3, TRIM.black).row(21, 1, 6, TRIM.gray);
        s.rect(56, 21, 5, 3, TRIM.black).row(21, 56, 60, TRIM.gray).row(22, 58, 59, TRIM.orange);
        s.rect(3, 26, 4, 1, TRIM.steelDark);

        // krovni nosač za koji su vezani baloni
        s.row(5, 20, 34, TRIM.steel);
        for (const x of [21, 33]) s.dot(x, 6, TRIM.steelDark);
      },
    },
  };

  function drawBody(car, tones, lampOn) {
    const s = surface(car.width, car.height);
    car.draw(s, brush(s, car.doors, tones), lampOn);
    return s.outline(TRIM.line);
  }

  function drawWheel(s, car, x, y, turned) {
    s.disc(x, y, 5.5, TRIM.line).disc(x, y, 4.5, TRIM.black);
    car.rim(s, x, y, turned);
    return s;
  }

  const carBody = (car, tones, lampOn) => drawBody(car, tones, lampOn).done();
  const carWheel = (car, turned) => drawWheel(surface(11, 11), car, 5, 5, turned).done();

  // Ceo auto na jednoj sličici, za policu sa modelima.
  function carPicture(car, tones) {
    const s = drawBody(car, tones, false);
    for (const [x, y] of car.wheels) drawWheel(s, car, x + 5, y + 5, false);
    return s.done();
  }

  // --- Baloni ---------------------------------------------------------------

  // Obris balona: da li je tačka unutra kad je poluprečnik 1, a y raste nadole.
  const SHAPES = {
    round: (x, y) => x * x + (y * y) / 1.25 <= 1,
    ball: (x, y) => x * x + y * y <= 1,
    heart: (x, y) => {
      const [u, v] = [x * 1.02, 0.12 - y * 0.98];
      return (u * u + v * v - 1) ** 3 <= u * u * v ** 3;
    },
    star: (x, y) => {
      const turn = Math.PI / 5;
      const angle = Math.abs((((Math.atan2(x, -y) + turn) % (2 * turn)) + 2 * turn) % (2 * turn) - turn);
      const away = Math.hypot(x, y - 0.08);
      const [tip, dent] = [1.24, 0.66]; // vrh kraka i udubljenje između dva kraka
      const [px, py] = [away * Math.cos(angle), away * Math.sin(angle)];
      const [qx, qy] = [dent * Math.cos(turn), dent * Math.sin(turn)];
      return (tip - qx) * (py - qy) + qy * (px - qx) <= 0;
    },
  };

  // Šare preko balona, u pikselima od sredine. Vraćaju boju ili ništa.
  const PATTERNS = {
    smile: (x, y) => ((Math.abs(x) === 2 && (y === -2 || y === -1)) || (y === 2 && Math.abs(x) === 3) || (y === 3 && Math.abs(x) < 3) ? '#2a1022' : null),
    melon: (x, y, r) => {
      const across = Math.asin(Math.max(-1, Math.min(1, x / Math.sqrt(Math.max(1, (r + 0.5) ** 2 - y * y * 0.8)))));
      return (((across * 2.3 + (Math.floor(y / 2) % 2 ? 0.16 : 0) + 9.75) % 1) + 1) % 1 < 0.36 ? '#1c6b35' : null;
    },
    football: (x, y, r) => {
      if (Math.abs(x) <= [1, 2, 2, 1][y + 1] || (y === -2 && x === 0)) return '#2f2b3a';
      for (let i = 0; i < 5; i++) {
        const angle = (i * 2 * Math.PI) / 5 - Math.PI / 2;
        if (Math.hypot(x - Math.cos(angle) * r, y - Math.sin(angle) * r) < r * 0.34) return '#2f2b3a';
      }
      return null;
    },
    disco: (x, y, r, color) => {
      const [col, row] = [Math.floor((x + 20) / 2), Math.floor((y + 20) / 2)];
      const lit = (col * 7 + row * 13 + col * row * 5) % 11;
      const tone = lit < 2 ? '#ffffff' : lit < 4 ? mix(color, '#ffffff', 0.35) : lit < 8 ? '#b9c0d8' : '#8088a8';
      return x + y > r * 0.75 ? mix(tone, '#3a3558', 0.42) : tone;
    },
  };

  // `skin` je izgled iz garaže: oblik, šara i stalna boja, ako je ima. Dok se balon
  // naduvava, mali je i okrugao, pa se šara vidi tek pred kraj.
  function balloon(own, radius, skin = {}) {
    const color = skin.color ?? own;
    const small = radius < 5;
    const shape = SHAPES[(!small && skin.shape) || 'round'];
    const pattern = small ? null : PATTERNS[skin.pattern];
    const size = radius * 2 + 7;
    const s = surface(size, size + 3);
    const c = radius + 3;
    const dark = mix(color, '#3a1040', 0.38);
    const light = mix(color, '#ffffff', 0.45);
    let bottom = c;
    for (let y = 0; y < size + 2; y++) {
      for (let x = 0; x < size; x++) {
        const [nx, ny] = [(x - c) / (radius + 0.3), (y - c) / (radius + 0.3)];
        if (!shape(nx, ny)) continue;
        const shade = nx * 0.75 + ny * 0.72 + (dither(x, y) - 0.5) * 0.35;
        s.dot(x, y, pattern?.(x - c, y - c, radius, own) ?? (shade > 0.62 ? dark : shade < -0.72 ? light : color));
        if (x === c) bottom = Math.max(bottom, y);
      }
    }
    if (!small && !skin.pattern) s.rect(c - Math.round(radius * 0.5), c - Math.round(radius * 0.55), Math.max(1, radius >> 2), Math.max(2, radius >> 1), '#ffffff');
    if (skin.pattern === 'melon' && !small) s.rect(c - 3, c - 4, 1, 2, '#d8ffc4');
    const knot = bottom + 1;
    s.dot(c, knot, dark).row(knot + 1, c - 1, c + 1, dark);
    s.outline(mix(color, '#1d0a24', 0.68));
    return { canvas: s.done(), knotX: c, knotY: knot + 1, radius };
  }

  // --- Dim i sličice za garažu ------------------------------------------------

  // Jedan oblačić dima. `fill` boji pravougaonik, pa isti crtež radi i na sceni i
  // na sličici u garaži.
  function puffOfSmoke(fill, shape, x, y, r, color) {
    if (r < 1.2) return fill(x, y, 1, 1, color);
    if (shape === 'spark') {
      const arm = r > 2.4 ? 2 : 1;
      fill(x - arm, y, arm * 2 + 1, 1, color);
      fill(x, y - arm, 1, arm * 2 + 1, color);
      return;
    }
    for (let dy = -Math.floor(r); dy <= r; dy++) {
      const half = Math.floor(Math.sqrt(r * r - dy * dy));
      const hole = shape === 'bubble' && Math.abs(dy) <= r - 1 ? Math.floor(Math.sqrt((r - 1) ** 2 - dy * dy)) : -1;
      if (hole < 0) fill(x - half, y + dy, half * 2 + 1, 1, color);
      else {
        fill(x - half, y + dy, half - hole, 1, color);
        fill(x + hole + 1, y + dy, half - hole, 1, color);
      }
    }
    if (shape === 'bubble') fill(x - Math.floor(r / 2), y - Math.floor(r / 2), 1, 1, '#ffffff');
  }

  // Kockica farbe. Boja sa tri spiska nijansi se vidi kao tri pruge.
  function paintCube({ tones }) {
    const parts = Array.isArray(tones[0]) ? tones : [tones];
    const s = surface(15, 15);
    for (let y = 1; y < 14; y++) {
      for (let x = 1; x < 14; x++) {
        const list = parts[Math.floor(((x - 1) * parts.length) / 13)];
        const shade = y > 11 || x === 13 ? DARK : y === 1 || x === 1 ? LIGHT : BODY;
        s.dot(x, y, list[GLOSS] && [13, 15, 16].includes(x + y) ? list[GLOSS] : list[shade]);
      }
    }
    s.rect(3, 3, 3, 1, '#ffffff').rect(3, 4, 1, 2, '#ffffff');
    return s.outline(TRIM.line).done();
  }

  function smokeIcon({ shape, colors }) {
    const s = surface(17, 18);
    if (shape === 'bubble') {
      for (const [x, y, r] of [[5, 12, 4.4], [12, 7, 3.4], [5, 3, 2.3]]) {
        s.disc(x, y, r, '#d3f1ff');
        puffOfSmoke(s.rect, shape, x, y, r, '#4a86b8');
      }
      return s.done();
    }
    if (shape === 'spark') {
      s.rect(7, 4, 1, 11, colors[1]).rect(2, 9, 11, 1, colors[1]).rect(6, 8, 3, 3, colors[1]).dot(7, 9, colors[0]);
      puffOfSmoke(s.rect, shape, 13, 4, 2, colors[2]);
      puffOfSmoke(s.rect, shape, 13, 14, 2, colors[3]);
    } else {
      // oblak iz auspuha, koji viri dole desno
      const cloud = [[10, 5, 3.4], [5, 11, 3.4], [4, 6, 3.4], [9, 9, 3.4], [11, 13, 2.4], [13, 9, 1.5]];
      cloud.forEach(([x, y, r], i) => puffOfSmoke(s.rect, shape, x, y, r, colors[(colors.length > 4 ? cloud.length - 1 - i : i) % colors.length]));
      s.rect(13, 14, 3, 2, TRIM.steelDark);
    }
    return s.outline(TRIM.line).done();
  }

  // Sličica robe u garaži. Modeli su u boji koja je sada na autu, pa se vidi kakav
  // će auto biti kad se izabere.
  function icon(shelf, item, look) {
    if (shelf === 'car') return carPicture(cars[item.id], look.paint.tones);
    if (shelf === 'paint') return paintCube(item);
    if (shelf === 'smoke') return smokeIcon(item);
    return balloon(item.shape === 'star' || item.pattern === 'smile' ? '#ffd23f' : '#ff4f46', 5, item).canvas;
  }

  // --- Priroda i selo -------------------------------------------------------

  // Oblak od nekoliko krugova sa ravnim dnom i tri tona.
  function cloud(width, height, random, [light, body, shade]) {
    const s = surface(width + 2, height + 2);
    const puffs = [];
    const count = Math.max(3, Math.round(width / 11));
    for (let i = 0; i < count; i++) {
      const t = (i + 0.5) / count;
      const arch = Math.sin(Math.PI * t);
      const r = Math.max(3, height * (0.24 + 0.3 * arch) * (0.8 + random() * 0.4));
      puffs.push({ x: Math.round(r + t * (width - 2 * r)), y: Math.round(Math.max(r, height - r * (0.7 + 0.5 * arch * random()))), r });
    }
    for (let y = 0; y < height; y++) {
      for (let x = 0; x < width; x++) {
        let glow = -9;
        for (const puff of puffs) {
          const dx = (x - puff.x) / puff.r;
          const dy = (y - puff.y) / puff.r;
          if (dx * dx + dy * dy <= 1) glow = Math.max(glow, -dy - dx * 0.35);
        }
        const edge = Math.min(x, width - 1 - x);
        if (glow === -9 || y > height - 1 - Math.max(0, 7 - edge) ** 2 / 9) continue;
        const depth = glow - (y / height) * 0.75 + (dither(x, y) - 0.5) * 0.3;
        s.dot(x + 1, y + 1, depth > 0.12 ? light : depth > -0.55 ? body : shade);
      }
    }
    return s.done();
  }

  // Planinski venac: svaki vrh ima osvetljenu i senovitu stranu, a sneg svuda
  // počinje na istoj visini.
  function range(s, peaks, base, snowLine, tones, random) {
    const rough = Array.from({ length: 97 }, () => random());
    const noise = (v) => {
      const i = Math.floor(v);
      const at = (n) => rough[((n % 97) + 97) % 97];
      return at(i) + (at(i + 1) - at(i)) * (v - i);
    };
    for (const [x, height, left, right] of peaks) {
      for (let y = 0; y <= height; y++) {
        const t = y / height;
        const py = Math.round(base - height + y);
        const wide = t ** 1.12;
        const from = x - left * wide - noise(py / 4 + x) * 6 * Math.min(1, t * 4);
        const to = x + right * wide + noise(py / 4 + x * 3 + 40) * 6 * Math.min(1, t * 4);
        const ridge = x + (noise(py / 13 + x) - 0.45) * right * 0.75 * t;
        for (let px = Math.round(from); px <= to; px++) {
          const lit = px <= ridge + (dither(px, py) - 0.5) * 2;
          const crack = lit ? noise((px + py * 0.8) / 5 + x) : noise((px - py * 0.9) / 5 + x);
          const limit = snowLine + noise(px / 3 + 11) * 20 + noise(px / 11) * 16 - 18;
          const snowy = py < limit || (py < limit + 16 && crack > 0.8);
          let color = snowy ? (lit ? tones.snowLit : tones.snowShade) : lit ? tones.lit : tones.shade;
          if (!snowy && crack < 0.24) color = lit ? tones.shade : tones.dark;
          if (snowy && lit && crack < 0.16) color = tones.snowShade;
          s.dot(px, py, color);
        }
      }
    }
  }

  function roundTree(size, [light, body, shade], random) {
    const height = Math.round(size * 1.5);
    const s = surface(size + 4, height + 2);
    const mid = (size >> 1) + 2;
    s.rect(mid - 1, height - Math.round(size * 0.55), 3, Math.round(size * 0.55) + 1, '#6b4430').rect(mid + 1, height - Math.round(size * 0.5), 1, Math.round(size * 0.5), '#4d2f25');
    const crown = Array.from({ length: 6 }, (_, i) => ({
      x: mid + Math.round((random() - 0.5) * size * 0.5),
      y: Math.round(size * (0.32 + 0.1 * i * 0.9)),
      r: size * (0.3 + random() * 0.1),
    }));
    for (let y = 0; y < height; y++) {
      for (let x = 0; x < size + 4; x++) {
        let glow = -9;
        for (const c of crown) {
          const dx = (x - c.x) / c.r;
          const dy = (y - c.y) / c.r;
          if (dx * dx + dy * dy <= 1) glow = Math.max(glow, -dy * 0.8 - dx * 0.6);
        }
        if (glow === -9) continue;
        const v = glow - (y / size) * 0.5 + (dither(x, y) - 0.5) * 0.5;
        s.dot(x, y, v > 0.3 ? light : v > -0.45 ? body : shade);
      }
    }
    return s.done();
  }

  function poplar(height, [light, body, shade], random) {
    const width = Math.round(height * 0.26);
    const s = surface(width + 2, height);
    const mid = (width >> 1) + 1;
    s.rect(mid - 1, height - 7, 2, 7, '#5f3d2d');
    for (let y = 0; y < height - 4; y++) {
      const t = y / (height - 4);
      const half = (width / 2) * Math.sin(Math.PI * Math.pow(t, 0.75)) * (0.85 + random() * 0.25);
      for (let x = Math.round(mid - half); x <= mid + half; x++) {
        const v = (mid - x) / (half + 0.1) + (dither(x, y) - 0.5) * 0.8;
        s.dot(x, y, v > 0.45 ? light : v > -0.35 ? body : shade);
      }
    }
    return s.done();
  }

  function house(wall, roof, random, snow = false) {
    const s = surface(40, 34);
    const dark = mix(roof, '#2a1022', 0.35);
    s.rect(4, 17, 32, 16, wall).rect(29, 17, 7, 16, mix(wall, '#7a5a78', 0.3));
    for (let i = 0; i < 12; i++) {
      s.row(6 + i, 11 - i + 1, 28 + Math.round(i * 0.9), roof);
      if (i % 2) for (let x = 13 - i; x < 28 + i * 0.9; x += 3) s.dot(x, 6 + i, dark);
    }
    if (snow) for (let i = 0; i < 9; i++) s.row(6 + i, 12 - i, 28 + Math.round(i * 0.9), i > 6 ? '#c9d9ec' : '#ffffff');
    s.row(17, 1, 38, dark);
    s.rect(24, 1, 4, 8, '#b9674b').row(1, 23, 28, snow ? '#ffffff' : '#7d3f33');
    const shutter = random() > 0.5 ? '#3f7f5c' : '#3d6e94';
    for (const x of [8, 22]) s.rect(x, 21, 5, 6, '#5a86a0').row(21, x, x + 4, '#a7d3df').rect(x - 2, 21, 1, 6, shutter).rect(x + 6, 21, 1, 6, shutter);
    s.rect(15, 23, 5, 10, '#7a4a33').dot(18, 28, '#f1c55b');
    return s.done();
  }

  // Prozori kuće, na istom mestu kao gore, za noć kad u njima gori svetlo.
  const WINDOWS = [[8, 21], [22, 21]];

  function haystack(snow = false) {
    const s = surface(16, 18);
    for (let y = 0; y < 17; y++) {
      const half = y < 3 ? 1 : Math.min(7, 1 + Math.round((y - 2) * 0.75));
      for (let x = 8 - half; x <= 7 + half; x++) s.dot(x, y + 1, snow && y < 7 ? (y > 5 ? '#c9d9ec' : '#ffffff') : (x * 5 + y * 3) % 7 === 0 ? '#a9762b' : x < 7 ? '#f0c766' : '#d5a142');
    }
    s.rect(7, 0, 1, 3, '#6b4430');
    return s.done();
  }

  // Rode su tu od proleća do kraja leta. Posle ostaje prazno gnezdo.
  function stork(home = true) {
    const s = surface(18, 62);
    s.rect(8, 16, 2, 46, '#6d5140').rect(9, 16, 1, 46, '#4e382f');
    for (let x = 2; x < 16; x++) s.dot(x, 14 + (x % 2), '#8a6a46').dot(x, 15, '#6d4f35');
    s.row(16, 4, 13, '#59402c');
    if (!home) return s.done();
    s.rect(6, 6, 7, 4, '#ffffff').rect(5, 7, 3, 3, '#2f2b3a').rect(12, 2, 2, 5, '#ffffff').rect(12, 1, 3, 2, '#ffffff');
    s.row(3, 15, 17, '#ff6b3d').rect(8, 10, 1, 4, '#ff6b3d').rect(10, 10, 1, 4, '#ff6b3d').dot(13, 2, '#2f2b3a');
    return s.done();
  }

  function sheep() {
    const s = surface(12, 9);
    s.rect(1, 1, 8, 5, '#fff7ea').row(0, 2, 7, '#ffffff').row(6, 2, 8, '#d9cdc4').rect(8, 1, 3, 3, '#43394a').rect(2, 6, 1, 3, '#43394a').rect(7, 6, 1, 3, '#43394a');
    return s.done();
  }

  // --- Šta se sve sreće na nebu ---------------------------------------------

  function bird(up) {
    const s = surface(11, 6);
    if (up) s.line(1, 0, 5, 3, '#3a3550').line(5, 3, 9, 0, '#3a3550');
    else s.line(1, 4, 5, 2, '#3a3550').line(5, 2, 9, 4, '#3a3550');
    return s.done();
  }

  function paraglider() {
    const s = surface(30, 28);
    for (let x = 0; x < 28; x++) {
      const y = Math.round(Math.pow((x - 13.5) / 13.5, 2) * 6);
      s.rect(x + 1, y, 1, 4, ['#ffb52e', '#ff6b4a', '#ffffff'][Math.floor(x / 5) % 3]);
    }
    s.line(2, 9, 14, 21, '#5d5872').line(27, 9, 15, 21, '#5d5872').line(9, 4, 14, 21, '#5d5872').line(20, 4, 15, 21, '#5d5872');
    s.rect(13, 21, 4, 5, '#2f4f8f').rect(14, 19, 2, 2, '#ffd9b0');
    return s.done();
  }

  function hotAirBalloon() {
    const s = surface(34, 50);
    for (let y = 0; y < 34; y++) {
      const half = y < 22 ? Math.sqrt(Math.max(0, 1 - Math.pow((y - 16) / 16.5, 2))) * 15 : 14 - (y - 21) * 0.75;
      for (let x = Math.round(16 - half); x <= 16 + half; x++) {
        const band = Math.floor(((x - 16) / (half + 1)) * 2.6 + 9) % 2;
        s.dot(x, y + 1, band ? (x > 22 ? '#2c6fb0' : '#3f8fd2') : x > 22 ? '#d9cdbc' : '#fff3da');
      }
    }
    s.line(12, 34, 13, 41, '#5d4a3a').line(20, 34, 19, 41, '#5d4a3a').rect(12, 41, 9, 6, '#a86a3c').row(41, 12, 20, '#7a4a2a');
    return s.done();
  }

  function plane() {
    const s = surface(66, 26);
    s.rect(8, 10, 46, 7, '#f7f9ff').rect(8, 15, 46, 2, '#c3cbe4').row(9, 12, 50, '#ffffff');
    s.rect(54, 11, 4, 6, '#f7f9ff').rect(58, 12, 3, 4, '#e3e9f8').rect(55, 11, 3, 2, '#5a86a0');
    for (let x = 14; x < 50; x += 4) s.rect(x, 12, 2, 2, '#5a86a0');
    for (let i = 0; i < 9; i++) s.row(1 + i, 5 + Math.round(i * 0.5), 9 + i, '#ff8a3d');
    for (let i = 0; i < 8; i++) s.row(16 + i, 24 - i * 1.5, 36 - i * 1.5, '#9aa6c8');
    s.rect(27, 18, 8, 3, '#e3e9f8').rect(34, 18, 1, 3, '#5d5872').row(13, 3, 9, '#9aa6c8');
    return s.done();
  }

  function yeti() {
    const s = surface(16, 18);
    s.rect(4, 1, 8, 6, '#f4f8ff').rect(3, 6, 10, 8, '#ffffff').rect(4, 14, 3, 3, '#dfe6f6').rect(9, 14, 3, 3, '#dfe6f6');
    s.rect(6, 3, 5, 3, '#8fb0d8').dot(7, 4, '#1e2440').dot(9, 4, '#1e2440').rect(1, 1, 2, 7, '#ffffff').rect(13, 7, 2, 6, '#ffffff');
    return s.done();
  }

  function satellite() {
    const s = surface(40, 16);
    s.rect(15, 4, 10, 8, '#d9b45a').rect(15, 9, 10, 3, '#a37f35').rect(18, 1, 4, 3, '#dfe3ea');
    for (const x of [1, 27]) {
      s.rect(x, 4, 12, 8, '#2f58a8');
      for (let i = 0; i < 12; i += 4) s.rect(x + i, 4, 1, 8, '#7fa8ea');
      s.row(8, x, x + 11, '#7fa8ea');
    }
    s.row(8, 13, 14, '#dfe3ea').row(8, 25, 26, '#dfe3ea');
    return s.done();
  }

  function station() {
    const s = surface(96, 44);
    s.rect(6, 20, 84, 2, '#8f97ad');
    for (const x of [4, 18, 66, 80]) {
      for (const y of [1, 25]) {
        s.rect(x, y, 11, 17, '#33549c');
        for (let i = 2; i < 17; i += 4) s.row(y + i, x, x + 10, '#6f97dd');
        s.rect(x + 5, y, 1, 17, '#6f97dd');
      }
    }
    s.rect(34, 16, 28, 9, '#e9edf6').rect(34, 22, 28, 3, '#b4bcd1').rect(44, 6, 8, 32, '#dfe4f0').rect(50, 6, 2, 32, '#b4bcd1');
    for (const x of [37, 41, 55, 59]) s.rect(x, 18, 2, 2, '#ffd86b');
    return s.done();
  }

  function moon(radius, random) {
    const s = surface(radius * 2 + 2, radius * 2 + 2);
    const craters = Array.from({ length: 16 }, () => {
      const angle = random() * Math.PI * 2;
      const away = Math.sqrt(random()) * radius * 0.88;
      return { x: radius + Math.cos(angle) * away, y: radius + Math.sin(angle) * away, r: 2.5 + random() * radius * 0.13 };
    });
    for (let y = 0; y <= radius * 2; y++) {
      for (let x = 0; x <= radius * 2; x++) {
        const nx = (x - radius) / radius;
        const ny = (y - radius) / radius;
        if (nx * nx + ny * ny > 1) continue;
        let v = -nx * 0.55 - ny * 0.6 + (dither(x, y) - 0.5) * 0.35;
        for (const c of craters) {
          const d = Math.hypot(x - c.x, y - c.y) / c.r;
          if (d < 1) v += (x - c.x + (y - c.y)) / c.r > 0 ? 0.3 : -0.55;
        }
        s.dot(x, y, v > 0.35 ? '#fffbe8' : v > -0.25 ? '#e2ddc8' : v > -0.7 ? '#b9b3a6' : '#8b8693');
      }
    }
    return s.done();
  }

  function parkingSign() {
    const s = surface(18, 34);
    s.rect(8, 16, 2, 18, '#a9aec2').rect(1, 1, 16, 16, '#1f63c7').rect(2, 2, 14, 14, '#2f7be6');
    s.rect(6, 4, 2, 10, '#ffffff').rect(8, 4, 3, 2, '#ffffff').rect(8, 8, 3, 2, '#ffffff').rect(11, 5, 1, 4, '#ffffff');
    return s.done();
  }

  // Cifre za visinomer sa strane, 4 × 7 piksela: svaki znak je jedan red.
  const GLYPHS = {
    0: '6999996', 1: '2622227', 2: '691248f', 3: 'e11611e', 4: '1359f11', 5: 'f8e1196',
    6: '688e996', 7: 'f122444', 8: '6996996', 9: '6997116', k: '889aca9',
  };

  function text(value, color) {
    const chars = [...String(value)];
    const widthOf = (c) => (c === '.' ? 2 : c === ' ' ? 2 : c === 'm' ? 6 : 5);
    const s = surface(chars.reduce((sum, c) => sum + widthOf(c), 0) + 1, 9);
    let x = 1;
    for (const c of chars) {
      if (c === '.') s.dot(x, 7, color);
      else if (c === 'm') for (const dx of [0, 2, 4]) s.rect(x + dx, dx ? 4 : 3, 1, dx ? 4 : 5, color).row(3, x, x + 3, color);
      else if (GLYPHS[c]) [...GLYPHS[c]].forEach((bits, y) => {
        for (let dx = 0; dx < 4; dx++) if (parseInt(bits, 16) & (8 >> dx)) s.dot(x + dx, y + 1, color);
      });
      x += widthOf(c);
    }
    return s.outline('#1d1430').done();
  }

  // --- Bedževi: 12 x 12 piksela, slovo je boja ---

  const BADGE_COLORS = { k: '#1d1430', w: '#fffaf0', r: '#e0383e', y: '#ffcf2e', g: '#2fa84f', b: '#3f8fe8', o: '#f0b98a', s: '#9aa3b5', n: '#7a4a2a', p: '#f7a8bd' };
  const BADGES = {
    'prvi-let': [
      '....rrrr....',
      '...rwwrrr...',
      '..rwrrrrrr..',
      '..rwrrrrrr..',
      '..rrrrrrrr..',
      '..rrrrrrrr..',
      '...rrrrrr...',
      '....rrrr....',
      '.....rr.....',
      '.....k......',
      '......k.....',
      '.....k......',
    ],
    'pun-rezervoar': [
      '.rrrrrr.....',
      '.rwwwwr.kk..',
      '.rwwwwr..kk.',
      '.rwwwwr...k.',
      '.rrrrrr...k.',
      '.rryyrrkk.k.',
      '.rryyrr.k.k.',
      '.rrrrrr.k.k.',
      '.rrrrrr.k.k.',
      '.rrrrrr.kkk.',
      '.rrrrrr.....',
      'kkkkkkkk....',
    ],
    'glas-naroda': [
      '........y...',
      '.......yy..r',
      '.....yyyy.r.',
      'rryyyyyyy...',
      'rryyyyyyy.rr',
      'rryyyyyyy.rr',
      'rryyyyyyy...',
      '.....yyyy.r.',
      '..ss...yy..r',
      '..ss....y...',
      '..ss........',
      '............',
    ],
    'rucna-kocnica': [
      '...rrrrrr...',
      '..rrrrrrrr..',
      '.rrwwwwwrrr.',
      'rrrwwrrwwrrr',
      'rrrwwrrwwrrr',
      'rrrwwwwwrrrr',
      'rrrwwrrrrrrr',
      'rrrwwrrrrrrr',
      '.rrwwrrrrrr.',
      '..rrrrrrrr..',
      '...rrrrrr...',
      '............',
    ],
    'majstor': [
      '......sss...',
      '.....sss....',
      '.....ss...s.',
      '.....ss..ss.',
      '.....ssssss.',
      '....ssssss..',
      '...ssss.....',
      '..ssss......',
      '.ssss.......',
      'ssss........',
      'sks.........',
      '.s..........',
    ],
    'redovan-putnik': [
      '.rrrrrrrrrr.',
      '.rkrrrrrrkr.',
      '.rrrrrrrrrr.',
      '.wwwwwwwwww.',
      '.wwkkkkkkww.',
      '.wwwwwwkkww.',
      '.wwwwwkkwww.',
      '.wwwwwkkwww.',
      '.wwwwkkwwww.',
      '.wwwwkkwwww.',
      '.wwwwwwwwww.',
      '............',
    ],
    'vozacka-dozvola': [
      '............',
      'pppppppppppp',
      'pwwwwppppppp',
      'pwnnwpkkkkkp',
      'pwoowppppppp',
      'pwoowpkkkkpp',
      'pwbbwppppppp',
      'pbbbbpkkkkkp',
      'pppppppppppp',
      'pppppppppppp',
      '............',
      '............',
    ],
    'stari-vozac': [
      '...nnnnnn...',
      '..nnwwwwnn..',
      '.nnwwwwwwnn.',
      'nnwwwwwwwwnn',
      'nnwwkkkkwwnn',
      'nnkkkyykkknn',
      'nnkkkyykkknn',
      'nnwwwkkwwwnn',
      '.nnwwkkwwnn.',
      '..nnwkkwnn..',
      '...nnnnnn...',
      '............',
    ],
    'pun-krug': [
      '...gggbbb...',
      '..ggggbbbb..',
      '.gggggbbbbb.',
      'ggggggbbbbbb',
      'ggggwwwwbbbb',
      'ggggwwwwbbbb',
      'yyyywwwwrrrr',
      'yyyywwwwrrrr',
      'yyyyyyrrrrrr',
      '.yyyyyrrrrr.',
      '..yyyyrrrr..',
      '...yyyrrr...',
    ],
    'mesec': [
      '......krrr..',
      '......krrrr.',
      '......krr...',
      '...wwwkww...',
      '..wwwwkwww..',
      '.wwsswwwwww.',
      'wwwsswwwwwww',
      'wwwwwwwsswww',
      'wwwwwwwsswww',
      '.wwswwwwwww.',
      '..wwwwwwww..',
      '...wwwwww...',
    ],
  };

  function badge(id) {
    const s = surface(14, 14);
    BADGES[id].forEach((row, y) => [...row].forEach((c, x) => c !== '.' && s.dot(x + 1, y + 1, BADGE_COLORS[c])));
    return s.outline('#1d1430').done();
  }

  // Medalja kategorije na traci: l je odsjaj, m boja, d senka. Bez `id` je siva, još neosvojena.
  const RANK = [
    '.rr......bb.',
    '.rrr....bbb.',
    '..rrr..bbb..',
    '...rrrbbb...',
    '....mmmm....',
    '...mllmmm...',
    '..mllmmmmd..',
    '..mlmmmmmd..',
    '..mmmmmmdd..',
    '..mmmmmmdd..',
    '...mmmddd...',
    '....dddd....',
  ];
  const RANK_COLORS = {
    bronza: { l: '#f2b98a', m: '#cd7f3f', d: '#945425' },
    srebro: { l: '#ffffff', m: '#c3ccd8', d: '#8791a3' },
    zlato: { l: '#fff3a8', m: '#ffc928', d: '#d18b12' },
  };

  function rank(id) {
    const s = surface(14, 14);
    const colors = id ? { r: '#e8413a', b: '#1f5fbf', ...RANK_COLORS[id] } : { r: '#cfc8bb', b: '#bdb5a6', l: '#e4ddd0', m: '#d3cbbd', d: '#bdb5a6' };
    RANK.forEach((row, y) => [...row].forEach((c, x) => c !== '.' && s.dot(x + 1, y + 1, colors[c])));
    return s.outline(id ? '#1d1430' : '#8f8676').done();
  }

  return {
    mix, dither, surface, puff, pack,
    cars, carBody, carWheel, balloon, puffOfSmoke, icon, cloud, range, roundTree, poplar, house, windows: WINDOWS, haystack, stork, sheep,
    bird, paraglider, hotAirBalloon, plane, yeti, satellite, station, moon, parkingSign, text, badge, rank,
  };
})();
