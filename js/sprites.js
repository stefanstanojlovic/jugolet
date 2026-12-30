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

  // --- Jugić ----------------------------------------------------------------

  const CAR = {
    line: '#2a1022', red: '#e23a33', light: '#ff7560', dark: '#b2212f', deep: '#8a1628',
    glass: '#bfeaf2', glassDark: '#6fb7d1', shine: '#f4feff', black: '#2f2b3a', gray: '#57526a',
    lamp: '#fff0a8', lampOff: '#d9c58a', orange: '#ffa02e', tail: '#ff5a3c', steel: '#a9aec2', steelDark: '#7a7f97',
  };

  // Tačka na krovu za koju su vezani kanapi, i dno točkova, u odnosu na crtež.
  const CAR_SIZE = { width: 60, height: 34, roofX: 25, roofY: 4, bottom: 32, wheels: [9, 40], tail: -27, hood: 20 };

  function wheel(turned) {
    const s = surface(13, 13);
    s.disc(6, 6, 5, CAR.black).disc(6, 6, 3, CAR.steelDark).disc(6, 6, 2, CAR.steel);
    const holes = turned ? [[4, 4], [8, 4], [4, 8], [8, 8]] : [[6, 3], [6, 9], [3, 6], [9, 6]];
    for (const [x, y] of holes) s.dot(x, y, CAR.black);
    s.dot(6, 6, CAR.black);
    return s.outline(CAR.line).done();
  }

  function carBody(lampOn) {
    const s = surface(CAR_SIZE.width, CAR_SIZE.height);

    // kabina: ravan krov, kos zadnji prozor i vetrobran
    const left = (y) => [15, 13, 12, 11, 10, 9, 8, 7, 6][y - 7];
    const right = (y) => [34, 36, 37, 38, 39, 40, 41, 42, 43][y - 7];
    for (let y = 7; y < 16; y++) s.row(y, left(y), right(y), CAR.red);
    s.row(7, 15, 34, CAR.light).row(8, 13, 26, CAR.light);
    for (let y = 9; y < 15; y++) {
      const glass = y < 11 ? CAR.glass : CAR.glassDark;
      s.row(y, left(y) + 6, 23, glass).row(y, 27, right(y) - 4, glass);
      s.row(y, right(y) - 1, right(y), y < 11 ? CAR.shine : CAR.glass); // vetrobran iz profila
      s.dot(left(y), y, CAR.glassDark); // zadnji prozor iz profila
    }
    s.line(18, 14, 22, 10, CAR.shine).line(30, 14, 34, 10, CAR.shine).line(32, 14, 35, 11, CAR.shine);
    for (const y of [11, 13]) s.row(y, left(y) + 2, left(y) + 4, CAR.black); // rešetke iza stakla
    s.dot(36, 12, '#2f9e55').row(13, 35, 37, '#2f9e55'); // jelkica na retrovizoru

    // karoserija: duga hauba, okomit rep
    s.row(16, 6, 48, CAR.light).row(17, 5, 54, CAR.light);
    for (let y = 17; y < 26; y++) s.row(y, 5, y === 25 ? 54 : 55, y < 22 ? CAR.red : CAR.dark);
    s.row(16, 6, 30, CAR.red).row(17, 44, 54, CAR.light).row(16, 44, 48, CAR.light);
    s.row(21, 8, 53, CAR.black); // bočna lajsna
    s.line(25, 16, 25, 24, CAR.dark).line(43, 17, 43, 24, CAR.dark); // vrata
    s.row(18, 27, 30, CAR.black); // kvaka
    s.rect(11, 18, 2, 2, CAR.dark); // čep rezervoara
    s.rect(39, 14, 4, 2, CAR.black); // retrovizor

    // točkovi se vide kroz lukove
    for (const x of [15, 46]) s.disc(x, 26, 7, CAR.deep).disc(x, 26, 6, CAR.line);
    s.clear(0, 26, CAR_SIZE.width, 8);

    // branici, svetla, auspuh
    s.rect(2, 22, 6, 3, CAR.black).row(22, 2, 7, CAR.gray);
    s.rect(53, 22, 5, 3, CAR.black).row(22, 53, 57, CAR.gray);
    s.rect(5, 18, 2, 3, CAR.tail).dot(5, 20, CAR.orange);
    s.rect(53, 18, 3, 3, lampOn ? CAR.lamp : CAR.lampOff).dot(52, 19, CAR.orange);
    s.rect(3, 26, 4, 1, CAR.steel);

    // krovni nosač za koji su vezani baloni
    s.row(5, 15, 35, CAR.steel);
    for (const x of [16, 25, 34]) s.dot(x, 6, CAR.steelDark);
    return s.outline(CAR.line).done();
  }

  // --- Baloni ---------------------------------------------------------------

  function balloon(color, radius) {
    const size = radius * 2 + 5;
    const s = surface(size, size + 4);
    const c = radius + 2;
    const tall = radius * 1.12;
    const dark = mix(color, '#3a1040', 0.38);
    const light = mix(color, '#ffffff', 0.45);
    for (let y = 0; y < size + 2; y++) {
      for (let x = 0; x < size; x++) {
        const nx = (x - c) / (radius + 0.3);
        const ny = (y - c) / (tall + 0.3);
        if (nx * nx + ny * ny > 1) continue;
        const shade = nx * 0.75 + ny * 0.8 + (dither(x, y) - 0.5) * 0.35;
        s.dot(x, y, shade > 0.62 ? dark : shade < -0.72 ? light : color);
      }
    }
    if (radius > 4) s.rect(c - Math.round(radius * 0.5), c - Math.round(radius * 0.55), Math.max(1, radius >> 2), Math.max(2, radius >> 1), '#ffffff');
    const knot = c + Math.round(tall) + 1;
    s.dot(c, knot, dark).row(knot + 1, c - 1, c + 1, dark);
    s.outline(mix(color, '#1d0a24', 0.68));
    return { canvas: s.done(), knotX: c, knotY: knot + 1, radius };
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

  function house(wall, roof, random) {
    const s = surface(40, 34);
    const dark = mix(roof, '#2a1022', 0.35);
    s.rect(4, 17, 32, 16, wall).rect(29, 17, 7, 16, mix(wall, '#7a5a78', 0.3));
    for (let i = 0; i < 12; i++) {
      s.row(6 + i, 11 - i + 1, 28 + Math.round(i * 0.9), roof);
      if (i % 2) for (let x = 13 - i; x < 28 + i * 0.9; x += 3) s.dot(x, 6 + i, dark);
    }
    s.row(17, 1, 38, dark);
    s.rect(24, 1, 4, 8, '#b9674b').row(1, 23, 28, '#7d3f33');
    const shutter = random() > 0.5 ? '#3f7f5c' : '#3d6e94';
    for (const x of [8, 22]) s.rect(x, 21, 5, 6, '#5a86a0').row(21, x, x + 4, '#a7d3df').rect(x - 2, 21, 1, 6, shutter).rect(x + 6, 21, 1, 6, shutter);
    s.rect(15, 23, 5, 10, '#7a4a33').dot(18, 28, '#f1c55b');
    return s.done();
  }

  function haystack() {
    const s = surface(16, 18);
    for (let y = 0; y < 17; y++) {
      const half = y < 3 ? 1 : Math.min(7, 1 + Math.round((y - 2) * 0.75));
      for (let x = 8 - half; x <= 7 + half; x++) s.dot(x, y + 1, (x * 5 + y * 3) % 7 === 0 ? '#a9762b' : x < 7 ? '#f0c766' : '#d5a142');
    }
    s.rect(7, 0, 1, 3, '#6b4430');
    return s.done();
  }

  function stork() {
    const s = surface(18, 62);
    s.rect(8, 16, 2, 46, '#6d5140').rect(9, 16, 1, 46, '#4e382f');
    for (let x = 2; x < 16; x++) s.dot(x, 14 + (x % 2), '#8a6a46').dot(x, 15, '#6d4f35');
    s.row(16, 4, 13, '#59402c');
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

  return {
    mix, dither, surface, puff, pack, CAR_SIZE,
    wheel, carBody, balloon, cloud, range, roundTree, poplar, house, haystack, stork, sheep,
    bird, paraglider, hotAirBalloon, plane, yeti, satellite, station, moon, parkingSign, text,
  };
})();
