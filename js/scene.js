// Kamera, jugić i sve što se na nebu pomera.
//
// Visina se na ekranu ne meri u metrima nego u koracima: svaka zona dobije
// otprilike jedan ekran. Inače bi selo trajalo tri piksela, a svemir večno.
const Scene = (() => {
  const { CAR_SIZE } = Sprites;
  const STEPS = [
    [0, 0], [40, 260], [300, 620], [900, 1000], [2000, 1400], [4500, 1900], [7500, 2400],
    [10000, 2900], [13000, 3400], [100000, 3950], [400000, 4500], [384400000, 5200],
  ];
  const DECK = 2400; // vrh olujnog oblaka
  const START_COLORS = ['#ff4f46', '#ffd23f', '#3fb4ff'];

  const clamp = (v, from = 0, to = 1) => Math.min(to, Math.max(from, v));
  const smooth = (from, to, v) => {
    const t = clamp((v - from) / (to - from));
    return t * t * (3 - 2 * t);
  };

  function convert(value, from, to) {
    const next = STEPS.findIndex((pair) => pair[from] >= value);
    if (next <= 0) return next === 0 ? 0 : STEPS.at(-1)[to];
    const [a, b] = [STEPS[next - 1], STEPS[next]];
    return a[to] + ((value - a[from]) / (b[from] - a[from])) * (b[to] - a[to]);
  }
  const stepFor = (meters) => convert(meters, 0, 1);
  const MOON = stepFor(Rules.altitudeFor(Infinity)); // kraj puta
  const metersFor = (step) => convert(step, 1, 0);

  // --- Stanje ---------------------------------------------------------------

  let canvas;
  let g;
  let W = 195;
  let H = 422;
  let scale = 2;
  let calm = false; // korisnik je u sistemu tražio manje animacija
  let layers;
  let art;

  let step = 0;
  let drift = 0; // koliko je jugić odmakao udesno
  let time = 0;
  let stage = 'home';
  let centre = 0.5; // gde je jugić po širini ekrana; zadaje ga --car-x u css/style.css
  let anchor = 0.86; // gde su točkovi po visini ekrana, od 0 (vrh) do 1
  let tilt = 0;
  let shake = 0;
  let trip = null; // let u toku
  let speed = 0;
  let best = 0;
  let showRuler = false;
  let balloons = [];
  let puffs = [];
  let bolt = null;
  let nextBolt = 2;

  // --- Priprema crteža --------------------------------------------------------

  function prepare() {
    let seed = 20260;
    const random = Rules.randomFrom(seed);
    const night = (list) => list.map((c) => Sprites.mix(c, '#2a2350', 0.25));
    const DAY = ['#ffffff', '#e8f4fb', '#bcd8ec'];
    const GRAY = ['#a7a9cf', '#8385b3', '#636494'];
    const PINK = ['#fff0d2', '#ffc3a0', '#e08fa6'];

    // Svaki sloj ima svoje slučajne brojeve, pa ne zavisi od toga kad je napravljen.
    layers = {};
    const later = (name, make) => {
      const own = Rules.randomFrom((seed += 101));
      Object.defineProperty(layers, name, {
        configurable: true,
        get() {
          const value = make(own);
          Object.defineProperty(layers, name, { value });
          return value;
        },
      });
    };
    for (const name of ['road', 'village', 'fields', 'mountains', 'storm']) later(name, World[name]);
    later('peaks', World.snowPeaks);
    later('sea', World.cloudSea);
    later('moon', (own) => Sprites.moon(64, own));
    layers.sky = World.sky();
    layers.sky.pattern = g.createPattern(layers.sky.canvas, 'repeat-x');

    // oblaci razbacani po visini: [od, do, koliko, veličina, brzina, boje]
    const clouds = [];
    const scatter = (from, to, count, [small, large], depth, tones) => {
      for (let i = 0; i < count; i++) {
        const width = Math.round(small + random() * (large - small));
        clouds.push({
          step: from + ((i + random() * 0.8) / count) * (to - from),
          x: random(), depth, drift: 2 + random() * 3,
          canvas: Sprites.cloud(width, Math.round(width * (0.34 + random() * 0.12)), random, tones),
        });
      }
    };
    scatter(300, 1350, 7, [34, 60], 0.45, DAY);
    scatter(1150, 1850, 13, [50, 96], 0.6, DAY);
    scatter(1300, 1900, 9, [70, 120], 0.85, DAY);
    scatter(1650, 2300, 9, [70, 120], 0.9, GRAY);
    scatter(1380, 1850, 4, [60, 90], 1.3, DAY);
    scatter(1950, 2330, 5, [70, 110], 1.35, night(GRAY));
    scatter(2480, 3050, 7, [40, 80], 0.5, PINK);
    scatter(3000, 3500, 5, [46, 90], 0.35, ['#d9b6e6', '#a98bd0', '#7f6bb8']);

    const stars = Array.from({ length: 170 }, (_, i) => ({
      x: random(), y: random(), from: 3150 + (i / 170) * 750, phase: random() * 9,
      color: ['#ffffff', '#ffffff', '#cfe0ff', '#ffe9b8'][i % 4], big: i % 17 === 0,
    }));

    art = {
      clouds, stars,
      car: { off: Sprites.carBody(false), on: Sprites.carBody(true) },
      wheels: [Sprites.wheel(false), Sprites.wheel(true)],
      birds: [Sprites.bird(true), Sprites.bird(false)],
      paraglider: Sprites.paraglider(),
      hotAir: Sprites.hotAirBalloon(),
      plane: Sprites.plane(),
      yeti: Sprites.yeti(),
      satellite: Sprites.satellite(),
      station: Sprites.station(),
      parking: Sprites.parkingSign(),
      probe: Sprites.balloon('#f4f1ff', 13).canvas,
      labels: new Map(),
      inflated: new Map(),
      noise: Uint8Array.from({ length: 256 * 64 }, () => random() * 255),
    };
    art.carCanvas = document.createElement('canvas');
    art.carCanvas.width = CAR_SIZE.width;
    art.carCanvas.height = CAR_SIZE.height + 4;
    art.land = continents(random);
  }

  // Kopno i more za pogled na Zemlju: zaglađen šum koji se ponavlja u krug.
  function continents(random) {
    const [w, h] = [256, 96];
    const field = new Float32Array(w * h);
    for (const [cells, weight] of [[8, 1], [16, 0.55], [40, 0.3]]) {
      const rows = Math.ceil((cells * h) / w) + 2;
      const grid = Array.from({ length: rows * cells }, () => random());
      for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
        const [fx, fy] = [(x / w) * cells, (y / w) * cells];
        const [ix, iy] = [Math.floor(fx), Math.floor(fy)];
        const [tx, ty] = [smooth(0, 1, fx - ix), smooth(0, 1, fy - iy)];
        const at = (dx, dy) => grid[(iy + dy) * cells + ((ix + dx) % cells)];
        field[y * w + x] += weight * ((at(0, 0) * (1 - tx) + at(1, 0) * tx) * (1 - ty) + (at(0, 1) * (1 - tx) + at(1, 1) * tx) * ty);
      }
    }
    return field.map((v) => v / 1.85);
  }

  // --- Platno -------------------------------------------------------------------

  function resize() {
    const vw = Math.max(1, canvas.clientWidth);
    const vh = Math.max(1, canvas.clientHeight);
    const ratio = window.devicePixelRatio || 1;
    centre = Number(getComputedStyle(canvas).getPropertyValue('--car-x')) || 0.5;
    const wanted = Math.max(2, Math.round(isWide() ? vh / 250 : Math.min(vw / 190, vh / 300)));
    scale = Math.max(1, Math.round(wanted * ratio)) / ratio; // ceo broj pravih piksela ekrana
    const width = Math.ceil(vw / scale);
    const height = Math.ceil(vh / scale);
    if (width === W && height === H && canvas.width === W) return;
    [W, H] = [width, height];
    canvas.width = W;
    canvas.height = H;
    canvas.style.backgroundSize = `${W * scale}px ${H * scale}px`;
    g.imageSmoothingEnabled = false;
  }

  const carX = () => Math.round(W * centre);
  const carY = () => Math.round(H * anchor);
  const isWide = () => centre > 0.5; // računar: table su levo, a jugić desno

  // Gde su točkovi, mereno od vrha. Na telefonu su table iznad jugića, pa na
  // početnoj stoji uz samo dno, da mu putokazi ne pokriju balone.
  function wheelsAt(name) {
    if (name === 'home') return H - Math.round(isWide() ? H * 0.13 : clamp(22 + (H - 320) / 3, 20, H * 0.13));
    return Math.round(H * (isWide() ? 0.72 : name === 'play' ? 0.78 : 0.9));
  }

  // --- Crtanje --------------------------------------------------------------------

  function tile(canvasTile, x, y) {
    if (y > H || y + canvasTile.height < 0) return;
    const from = -(((Math.round(x) % canvasTile.width) + canvasTile.width) % canvasTile.width);
    for (let at = from; at < W; at += canvasTile.width) g.drawImage(canvasTile, at, Math.round(y));
  }

  // sloj koji je na zemlji bio `lift` piksela iznad puta
  const layer = ({ canvas: c, rise }, depth, lift, from = 0) =>
    tile(c, drift * depth, carY() - lift - rise + (step - from) * depth);

  function drawSky() {
    const { pattern, top } = layers.sky;
    const offset = Math.round(carY() - (top - step));
    g.save();
    g.translate(0, offset);
    g.fillStyle = pattern;
    g.fillRect(0, -offset, W, H);
    g.restore();
  }

  function drawStars() {
    if (step < 3150) return;
    for (const star of art.stars) {
      if (step < star.from) continue;
      const x = Math.round((((star.x * W - drift * 0.03) % W) + W) % W);
      const y = Math.round((star.y * H * 1.1 + step * 0.05) % H);
      const dim = !calm && Math.sin(time * 1.7 + star.phase) < -0.75;
      g.fillStyle = dim ? '#5f6596' : star.color;
      g.fillRect(x, y, 1, 1);
      if (star.big && !dim) {
        g.fillRect(x - 1, y, 3, 1);
        g.fillRect(x, y - 1, 1, 3);
      }
    }
  }

  function drawSun() {
    const y = Math.round(carY() - 34 + (step - 2560) * 0.13);
    if (step < 2000 || y - 40 > H) return;
    const x = Math.round(W * (isWide() ? 0.46 : 0.3));
    for (const [r, color] of [[30, '#ffc07a'], [25, '#ffd98a'], [20, '#fff3c4']]) {
      g.fillStyle = color;
      for (let dy = -r; dy <= r; dy++) {
        const half = Math.floor(Math.sqrt(r * r - dy * dy));
        g.fillRect(x - half, y + dy, half * 2 + 1, 1);
      }
    }
  }

  function drawClouds(from, to) {
    for (const cloud of art.clouds) {
      if (cloud.depth < from || cloud.depth >= to) continue;
      const y = carY() - (cloud.step - step) * cloud.depth - cloud.canvas.height / 2;
      if (y > H || y + cloud.canvas.height < 0) continue;
      const lane = W + cloud.canvas.width + 40;
      const x = (((cloud.x * lane - (drift + time * cloud.drift) * cloud.depth) % lane) + lane) % lane - cloud.canvas.width - 10;
      g.drawImage(cloud.canvas, Math.round(x), Math.round(y));
    }
  }

  // Usputni prizori: na kojoj su visini i kako izgledaju.
  function drawSights() {
    const at = (where, depth) => Math.round(carY() - (where - step) * depth);
    const seen = (y, size) => y > -size && y < H + size;

    let y = at(345, 0.7);
    if (seen(y, 40)) {
      for (let i = 0; i < 5; i++) {
        const x = W * 0.85 - ((time * 9 + i * 13) % (W + 90)) + 40;
        const bird = art.birds[Math.floor(time * 4 + i * 0.7) % 2];
        g.drawImage(bird, Math.round(x), y + Math.abs(i - 2) * 6 - i);
      }
    }
    y = at(760, 0.75);
    if (seen(y, 40)) g.drawImage(art.paraglider, Math.round(W * 0.16 + Math.sin(time * 0.4) * 10), y - 30 + Math.round(Math.sin(time * 0.7) * 3));
    y = at(1130, 0.62);
    if (seen(y, 60)) g.drawImage(art.hotAir, Math.round(W * (isWide() ? 0.4 : 0.74) + Math.sin(time * 0.25) * 6), y - 30 + Math.round(Math.sin(time * 0.5) * 2));

    y = at(3130, 0.85);
    if (seen(y, 40)) {
      const x = Math.round(((time * 11 + W * 0.45) % (W + 260)) - 130);
      g.fillStyle = '#f3e3f7';
      for (let dx = 6; dx < 120; dx += 2) if ((dx * 7) % 5 < 5 - dx / 28) g.fillRect(x - dx, y + 13 + (dx % 3), 2, 1);
      g.drawImage(art.plane, x, y);
    }
    y = at(3660, 0.7);
    if (seen(y, 60)) {
      const x = Math.round(W * 0.2 + Math.sin(time * 0.3) * 4);
      g.drawImage(art.probe, x, y - 30);
      g.fillStyle = '#c9c2da';
      g.fillRect(x + 15, y + 1, 1, 14);
      g.fillStyle = '#ff8a3d';
      g.fillRect(x + 12, y + 15, 7, 5);
      g.fillStyle = '#fff6dc';
      g.fillRect(x + 13, y + 16, 3, 2);
    }
    y = at(4210, 0.7);
    if (seen(y, 30)) g.drawImage(art.satellite, Math.round(((time * 5 + W * 0.7) % (W + 80)) - 40), y);
    y = at(4640, 0.6);
    if (seen(y, 60)) g.drawImage(art.station, Math.round(W * (isWide() ? 0.36 : 0.5) + Math.sin(time * 0.12) * W * 0.12) - 48, y - 60);
    // Mesec: na telefonu je iznad jugića, a na računaru iza njega, da stane ceo sa znakom
    y = isWide() ? Math.round(28 - (MOON - step) * 0.8) : at(5366, 0.8) - 90;
    if (seen(y, 160)) {
      const x = carX() - 66;
      g.drawImage(layers.moon, x, y);
      g.drawImage(art.parking, x + 88, y - 23);
    }
  }

  // Zemlja iz svemira: luk koji se sve više krivi što je jugić dalje. Računa se
  // piksel po piksel, pa se slika čuva i menja samo kad se nešto pomeri.
  const EARTH_COLORS = ['#2f7fd0', '#2467b8', '#58b368', '#3f9455', '#e2cd8b', '#ffffff', '#d5e6fa', '#8fd3ff', '#4d9ce6'].map(Sprites.pack);
  const earth = { canvas: null, key: '' };

  function drawEarth() {
    if (step < 3560) return;
    const leaving = smooth(4500, 5200, step); // na putu ka Mesecu postaje kuglica
    const radius = 1500 * Math.exp(-(Math.max(step, 3600) - 3600) / 440) * (1 - leaving * 0.2);
    const rise = step < 4000 ? -14 + (step - 3560) * 0.17 : 61 + (step - 4000) * 0.075 - leaving * 40;
    const top = Math.round(H - rise);
    const height = Math.min(H - top + 4, Math.ceil(radius * 2) + 8);
    if (height < 1) return;
    const spin = Math.floor((time * 1.6 + drift * 0.02) * 3) / 3;
    const key = [step, spin, W, H].join();
    if (key !== earth.key) {
      earth.key = key;
      paintEarth({ cx: W * (0.5 - (isWide() ? 0 : 0.3) * leaving), cy: radius + 4, radius, height, spin });
    }
    g.drawImage(earth.canvas, 0, top - 4);
  }

  function paintEarth({ cx, cy, radius, height, spin }) {
    earth.canvas ??= document.createElement('canvas');
    earth.canvas.width = W;
    earth.canvas.height = height;
    const context = earth.canvas.getContext('2d');
    const image = context.createImageData(W, height);
    const px = new Uint32Array(image.data.buffer);
    for (let y = 0; y < height; y++) {
      const dy = y - cy;
      for (let x = 0; x < W; x++) {
        const dx = x - cx;
        const away = Math.sqrt(dx * dx + dy * dy) - radius;
        if (away > 3) continue;
        if (away > 0) {
          if (Sprites.dither(x, y) > away / 3) px[y * W + x] = EARTH_COLORS[away > 1.4 ? 8 : 7];
          continue;
        }
        const depth = -away;
        const across = Math.asin(clamp(dx / Math.max(1, Math.sqrt(Math.max(1, radius * radius - dy * dy))), -1, 1)) * clamp(radius, 110, 260);
        const u = ((Math.floor(across * 0.55 + spin) % 256) + 256) % 256;
        const v = Math.min(95, Math.floor(Math.sqrt(depth * Math.max(1, 90 / radius)) * 6.4));
        const land = art.land[v * 256 + u];
        const cloud = art.land[(95 - v) * 256 + ((u * 2 + 90 + Math.floor(spin * 0.4)) % 256)];
        const dark = Sprites.dither(x, y) < clamp((dx / radius) * 0.9 + depth / 260);
        let color = land > 0.56 ? (land > 0.66 ? 4 : dark ? 3 : 2) : dark ? 1 : 0;
        if (cloud > 0.6) color = dark ? 6 : 5;
        if (depth < 1.5) color = 7;
        px[y * W + x] = EARTH_COLORS[color];
      }
    }
    context.putImageData(image, 0, 0);
  }

  function drawRain() {
    const force = smooth(1840, 2010, step) * (1 - smooth(2290, 2400, step));
    if (force <= 0) return;
    g.fillStyle = '#b9c6ec';
    const count = Math.round((W * H * force) / 520);
    for (let i = 0; i < count; i++) {
      const fall = 210 + (i % 5) * 34;
      const y = ((i * 97 + time * fall + step * 1.2) % (H + 20)) - 10;
      const x = ((((i * 53 - time * 46 - y * 0.24) % W) + W) % W);
      g.fillRect(Math.round(x), Math.round(y), 1, 4);
      g.fillRect(Math.round(x) - 1, Math.round(y) + 3, 1, 3);
    }
  }

  function drawBolt() {
    if (!bolt) return;
    if (bolt.age < 0.07) {
      g.fillStyle = 'rgba(235, 232, 255, 0.35)';
      g.fillRect(0, 0, W, H);
    }
    g.fillStyle = bolt.age < 0.16 ? '#ffffff' : '#ffe27a';
    for (const [x, y, w, h] of bolt.parts) g.fillRect(x, y, w, h);
  }

  function strike() {
    const parts = [];
    let x;
    do x = Math.round(W * (0.1 + Math.random() * 0.8)); while (Math.abs(x - carX()) < 45); // pored jugića, ne kroz njega
    let y = 0;
    const end = H * (0.35 + Math.random() * 0.25);
    while (y < end) {
      const dy = 5 + Math.floor(Math.random() * 9);
      const dx = Math.round((Math.random() - 0.5) * 16);
      const steps = Math.max(dy, Math.abs(dx));
      for (let i = 0; i <= steps; i++) parts.push([Math.round(x + (dx * i) / steps), Math.round(y + (dy * i) / steps), y < end * 0.6 ? 2 : 1, 1]);
      x += dx;
      y += dy;
    }
    bolt = { parts, age: 0 };
  }

  // --- Jugić i baloni ----------------------------------------------------------------

  // Mesta u buketu: od prva tri pa naviše, tako da svaki broj balona izgleda uredno.
  const SPOTS = [
    [-10, -31], [10, -32], [0, -44], [-20, -45], [20, -46], [-10, -58], [11, -59], [0, -71], [-23, -61], [24, -62], [-12, -74], [13, -75],
  ];

  function balloonSprite(color, radius) {
    const key = color + radius;
    if (!art.inflated.has(key)) art.inflated.set(key, Sprites.balloon(color, radius));
    return art.inflated.get(key);
  }

  function drawBalloons(roofX, roofY) {
    const flying = step > 1 || trip;
    const strings = [];
    const drawn = [];
    balloons.forEach((balloon, i) => {
      const [dx, dy] = SPOTS[Math.min(i, SPOTS.length - 1)];
      balloon.x += (dx - balloon.x) * 0.12;
      balloon.y += (dy - balloon.y) * 0.12;
      const sway = calm ? 0 : 1;
      const lean = clamp(speed / 260, -1, 1);
      const x = Math.round(roofX + balloon.x + Math.sin(time * 1.4 + i * 1.7) * 1.4 * sway - (flying ? 2 : 0));
      const y = Math.round(roofY + balloon.y + Math.cos(time * 1.1 + i * 2.3) * 1.2 * sway + (lean < 0 ? lean * 4 : 0));
      const radius = Math.max(2, Math.round(7 * Math.min(1, balloon.age * 2.2)));
      if (balloon.pop !== undefined) {
        g.fillStyle = balloon.color;
        const r = 5 + balloon.pop * 34;
        for (let a = 0; a < 8; a++) g.fillRect(Math.round(x + Math.cos(a * 0.785) * r), Math.round(y + Math.sin(a * 0.785) * r), 2, 2);
        return;
      }
      const sprite = balloonSprite(balloon.color, radius);
      strings.push([x, y - sprite.knotX + sprite.knotY]);
      drawn.push([sprite, x - sprite.knotX, y - sprite.knotX, y]);
    });
    g.fillStyle = step > 5000 ? '#8f86ad' : step > 3300 || (step > 1900 && step < 2400) ? '#d8d2ea' : '#453a55';
    for (const [x, y] of strings) {
      const steps = Math.max(1, roofY - y);
      for (let i = 0; i <= steps; i++) {
        const t = i / steps;
        g.fillRect(Math.round(x + (roofX - x) * (t * t * 0.45 + t * 0.55)), y + i, 1, 1);
      }
    }
    drawn.sort((a, b) => a[3] - b[3]);
    for (const [sprite, x, y] of drawn) g.drawImage(sprite.canvas, x, y);
  }

  const inAir = () => clamp(step / 14);

  function drawCar() {
    const air = inAir();
    const bob = calm ? 0 : Math.sin(time * 1.9) * 2 * air;
    const jitter = shake > 0 ? Math.round(Math.sin(time * 70) * 1.2) : 0;
    const x = carX() - CAR_SIZE.width / 2 + jitter;
    const y = Math.round(carY() - CAR_SIZE.bottom + bob);
    const lampsOn = step > 1880 && (step < 2420 || step > 3250);

    // farovi osvetljavaju mrak ispred, sve slabije što je dalje
    if (lampsOn) {
      g.fillStyle = '#ffe9a0';
      for (let i = 0; i < 44; i += 1) {
        const half = 1 + i * 0.2;
        for (let dy = -Math.floor(half); dy <= half; dy++) {
          const [px, py] = [x + 58 + i, Math.round(y + 20 + i * 0.12 + dy)];
          if (Sprites.dither(px, py) < 0.62 * (1 - i / 44)) g.fillRect(px, py, 1, 1);
        }
      }
    }

    drawBalloons(x + CAR_SIZE.roofX, y + CAR_SIZE.roofY);

    // školjka i točkovi se prvo sklope, pa se nagnu kolonu po kolonu
    const c = art.carCanvas.getContext('2d');
    c.clearRect(0, 0, art.carCanvas.width, art.carCanvas.height);
    const hang = Math.round(air * 2); // u vazduhu točkovi malo vise
    const wheel = art.wheels[Math.floor(drift * 0.35 + (trip ? time * 14 : 0)) % 2];
    for (const at of CAR_SIZE.wheels) c.drawImage(wheel, at, 20 + hang);
    c.drawImage(lampsOn ? art.car.on : art.car.off, 0, 0);
    for (let i = 0; i < CAR_SIZE.width; i += 5) {
      const dy = Math.round(((i - 28) / 28) * -tilt);
      g.drawImage(art.carCanvas, i, 0, 5, art.carCanvas.height, x + i, y + dy, 5, art.carCanvas.height);
    }
    if (step < 4 && !trip) return;
    // senka na putu dok je još blizu
    const height = Math.round(step);
    if (height < 60) {
      g.fillStyle = 'rgba(40, 25, 50, 0.28)';
      const half = Math.round(24 - height * 0.2);
      g.fillRect(carX() - half, carY() + height, half * 2, 2);
    }
  }

  function addPuff(x, y, vx, vy, life, size, color) {
    if (puffs.length < 90) puffs.push({ x, y, vx, vy, life, age: 0, size, color });
  }

  function drawPuffs() {
    for (const p of puffs) {
      const t = p.age / p.life;
      const r = p.size * (0.5 + t * 0.9) * (t > 0.7 ? (1 - t) / 0.3 : 1);
      g.fillStyle = p.color;
      const [x, y] = [Math.round(carX() + p.x), Math.round(carY() + p.y)];
      if (r < 1.2) g.fillRect(x, y, 1, 1);
      else for (let dy = -Math.floor(r); dy <= r; dy++) {
        const half = Math.floor(Math.sqrt(r * r - dy * dy));
        g.fillRect(x - half, y + dy, half * 2 + 1, 1);
      }
    }
  }

  // Crtice pored jugića kad se brzo penje.
  function drawSpeedLines() {
    const fast = clamp((Math.abs(speed) - 90) / 260);
    if (fast <= 0 || calm) return;
    g.fillStyle = 'rgba(255, 255, 255, 0.65)';
    for (let i = 0; i < 12 * fast; i++) {
      const x = (i * 61 + 17) % W;
      if (Math.abs(x - carX()) < 34) continue;
      const y = (((i * 89 + step * 2.4) % (H + 40)) + H + 40) % (H + 40) - 20;
      g.fillRect(x, Math.round(y), 1, Math.round(6 + fast * 12));
    }
  }

  // --- Visinomer sa strane --------------------------------------------------------------

  const MARKS = (() => {
    const list = [10, 20, 30, 40, 100, 200, 300, 400, 500, 700, 900, 1200, 1500, 2000, 2500, 3000, 3500, 4000, 4500];
    for (let m = 5000; m <= 13000; m += 500) list.push(m);
    for (let m = 20000; m <= 100000; m += 10000) list.push(m);
    for (let m = 150000; m <= 400000; m += 50000) list.push(m);
    for (let m = 50000000; m <= 350000000; m += 50000000) list.push(m);
    return list.map((m) => ({ m, step: stepFor(m) }));
  })();

  function label(text, color) {
    const key = text + color;
    if (!art.labels.has(key)) art.labels.set(key, Sprites.text(text, color));
    return art.labels.get(key);
  }

  function drawRuler() {
    if (!showRuler) return;
    let previous = 0;
    for (const { m, step: at } of MARKS) {
      const y = Math.round(carY() - (at - step));
      if (y > -20 && y < H + 100) {
        g.fillStyle = '#1d1430';
        g.fillRect(W - 8, y - 1, 8, 3);
        g.fillStyle = '#ffffff';
        g.fillRect(W - 7, y, 7, 1);
        const sprite = label(Rules.formatAltitude(m), '#ffffff');
        g.drawImage(sprite, W - 10 - sprite.width, y - 4);
        for (let i = 1; i < 5; i++) {
          const between = Math.round(y + ((at - previous) * i) / 5);
          g.fillStyle = 'rgba(29, 20, 48, 0.55)';
          g.fillRect(W - 4, between, 4, 1);
        }
      }
      previous = at;
    }
    if (best > 0) {
      const y = Math.round(carY() - (stepFor(best) - step));
      if (y > -20 && y < H + 20) {
        const wave = calm ? 0 : Math.floor(time * 3) % 2;
        g.fillStyle = '#1d1430';
        g.fillRect(W - 21, y - 14, 1, 15);
        g.fillRect(W - 33, y - 15 + wave, 13, 8);
        g.fillStyle = '#ffcf2e';
        g.fillRect(W - 32, y - 14 + wave, 11, 6);
        g.fillStyle = '#d8262c';
        g.fillRect(W - 32, y - 12 + wave, 11, 2);
      }
    }
  }

  function draw() {
    drawSky();
    drawStars();
    const deckTop = carY() - (DECK - step);
    if (deckTop <= 0) {
      layer(layers.mountains, 0.13, 6);
      drawClouds(0, 0.5);
      if (step < 1500) layer(layers.fields, 0.22, -2);
      if (step < 620) layer(layers.village, 0.6, 4);
      if (step < 460) layer(layers.road, 1, 0);
    } else {
      drawSun();
      drawClouds(0, 0.4);
      if (step < 3500) {
        layer(layers.peaks, 0.2, -8, 2600);
        const sit = carY() + 8 - 144 + (step - 2600) * 0.2;
        const lane = ((((196 - drift * 0.2) % 640) + 640) % 640);
        if (lane < W + 20) g.drawImage(art.yeti, Math.round(lane) - 8, Math.round(sit) - 14);
        layer(layers.sea, 0.27, 0, DECK + 40);
      }
      drawClouds(0.4, 0.55);
    }
    drawEarth();
    drawClouds(0.55, 0.7);
    drawSights();
    if (step > 1300 && step < 3000) tile(layers.storm.canvas, drift, deckTop - layers.storm.rise);
    drawClouds(0.7, 1);
    drawSpeedLines();
    drawPuffs();
    drawCar();
    g.globalAlpha = 0.5; // oblaci ispred jugića ne smeju da ga sakriju
    drawClouds(1, 2);
    g.globalAlpha = 1;
    drawRain();
    drawBolt();
    drawRuler();
  }

  // --- Vreme ---------------------------------------------------------------------------

  const EASE = {
    fly: (t) => (t < 0.5 ? 4 * t * t * t : 1 - (-2 * t + 2) ** 3 / 2),
    fall: (t) => 1 - (1 - t) ** 3,
  };

  function update(dt) {
    time += dt;
    const before = step;
    if (trip) {
      trip.elapsed += dt * trip.rate;
      const t = clamp(trip.elapsed / trip.seconds);
      step = trip.from + (trip.to - trip.from) * EASE[trip.kind](t);
      if (t >= 1) {
        const { done } = trip;
        step = trip.to;
        trip = null;
        done();
      }
    }
    speed = dt ? (step - before) / dt : 0;
    const cruise = trip ? 46 : step > 4 ? 9 : 0;
    drift += dt * cruise * (calm ? 0.3 : 1);
    tilt += (clamp(speed / 110, -2.5, 3.2) - tilt) * Math.min(1, dt * 7);
    anchor += (wheelsAt(stage) / H - anchor) * Math.min(1, dt * 6);
    shake = Math.max(0, shake - dt);

    for (const balloon of balloons) {
      balloon.age += dt;
      if (balloon.pop !== undefined) balloon.pop += dt;
    }
    balloons = balloons.filter((balloon) => !(balloon.pop > 0.35));
    for (const p of puffs) {
      p.age += dt;
      p.x += p.vx * dt;
      p.y += p.vy * dt;
    }
    puffs = puffs.filter((p) => p.age < p.life);

    if (!calm) {
      // dim iz auspuha kad vuče, para iz haube na planini
      if (trip?.kind === 'fly' && speed > 20 && Math.random() < dt * 22) addPuff(CAR_SIZE.tail, -5, -26 - Math.random() * 16, 6 + speed * 0.12, 0.7, 2.6, Math.random() < 0.5 ? '#f2eef6' : '#cfc8dc');
      if (step > 900 && step < 1400 && Math.random() < dt * 9) addPuff(CAR_SIZE.hood + Math.random() * 5, -17, -8 - Math.random() * 8, -20 - Math.random() * 8, 1, 2.8, '#ffffff');
      if (shake > 0 && Math.random() < dt * 26) addPuff(CAR_SIZE.tail, -5, -20 - Math.random() * 14, -5 - Math.random() * 8, 0.9, 3.2, '#8f879c');
    }

    if (bolt && (bolt.age += dt) > 0.3) bolt = null;
    if (step > 1880 && step < 2300 && !calm) {
      nextBolt -= dt;
      if (nextBolt <= 0) {
        strike();
        nextBolt = 2.2 + Math.random() * 3;
      }
    }
  }

  // --- Šta scena nudi ostatku igre --------------------------------------------------------

  let last = 0;
  function frame(now) {
    const dt = clamp((now - last) / 1000, 0, 0.05);
    last = now;
    tick(dt);
    requestAnimationFrame(frame);
  }

  let onTick = () => {};
  function tick(dt) {
    update(dt);
    draw();
    onTick();
  }

  function start(element, options = {}) {
    canvas = element;
    g = canvas.getContext('2d', { alpha: false });
    calm = Boolean(options.calm);
    onTick = options.onTick ?? onTick;
    resize();
    prepare();
    anchor = wheelsAt(stage) / H;
    setBalloons(START_COLORS);
    for (const balloon of balloons) balloon.age = 1;
    window.addEventListener('resize', resize);
    // ostali slojevi se prave polako, u pauzama, dok je jugić još blizu zemlje
    const rest = ['storm', 'sea', 'peaks', 'moon'];
    const idle = window.requestIdleCallback ?? ((run) => setTimeout(run, 400));
    const makeNext = () => {
      if (!rest.length) return;
      void layers[rest.shift()];
      idle(makeNext);
    };
    setTimeout(() => idle(makeNext), 1200);
    requestAnimationFrame((now) => {
      last = now;
      frame(now);
    });
  }

  // Let do zadate visine. Obećanje se ispuni kad jugić stigne.
  function travel(meters, seconds, kind) {
    trip?.done();
    return new Promise((done) => {
      trip = { from: step, to: stepFor(meters), seconds: calm ? Math.min(0.5, seconds) : seconds, elapsed: 0, rate: 1, kind, done };
    });
  }

  const newBalloon = (color, x = 0, y = -12) => ({ color, x, y, age: 0 });

  function setBalloons(colors) {
    balloons = colors.map((color, i) => newBalloon(color, SPOTS[i][0], SPOTS[i][1]));
  }

  return {
    start, tick,
    fly: (meters, seconds) => travel(meters, seconds, 'fly'),
    fall: (seconds = 1.1) => (step < 1 ? Promise.resolve() : travel(0, seconds, 'fall')),
    hurry: () => trip && (trip.rate = 5),
    stall: () => { shake = 1.1; },
    // gde jugić stoji: na početnoj nisko, u igri više da ga tastatura ne sakrije
    setStage: (name) => { stage = name; },
    setBalloons, startColors: START_COLORS,
    addBalloon: (color) => { if (balloons.length < SPOTS.length) balloons.push(newBalloon(color)); },
    popBalloon: () => {
      const alive = balloons.filter((balloon) => balloon.pop === undefined);
      if (alive.length) alive.at(-1).pop = 0;
    },
    setBest: (meters) => { best = meters; },
    setRuler: (on) => { showRuler = on; },
    jumpTo: (meters) => { trip = null; step = stepFor(meters); speed = 0; },
    get altitude() { return metersFor(step); },
    get moving() { return Boolean(trip); },
    // gde su točkovi na početnoj, a gde u letu, u CSS pikselima
    get carSpot() { return { y: wheelsAt('home') * scale, scale }; },
    get playSpot() { return wheelsAt('play') * scale; },
  };
})();
