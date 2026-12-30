// Garaža: šta se u njoj kupuje, koliko košta i kako izgleda.
//
// Nova roba je jedan red na polici. Prva na svakoj polici je besplatna i stoji na
// autu dok se ne izabere druga. `id` se posle objave ne menja, jer se po njemu
// pamti šta je igrač kupio.
//
// Cene su u coins, a svakih 10 poena je jedan coin. Prosečan let ima oko 340 poena,
// pa cena od 80 znači oko tri leta, 250 oko osam, a 500 oko petnaest. Najjeftinija
// roba je skuplja od savršenog leta sa 7 pitanja (70), da se ne kupi već posle prvog.
//
// - auto: `id` je i ključ crteža u Sprites.cars, a `nick` ime za tekstove igre, u
//   muškom rodu, jer piše i „jugić je zakašljao”.
// - boja: `tones` su odsjaj, boja, senka, rub i, ako treba, sjaj preko vrata. Tri
//   takva spiska boje posebno školjku, vrata i prednji deo.
// - baloni: `shape` je oblik, `pattern` šara, a `color` stalna boja. Bez nje balon
//   ima boju kategorije iz koje je odgovor.
// - dim: `colors` idu redom, a `shape` može da bude bubble, flame ili spark.
const Garage = (() => {
  const SHELVES = [
    {
      id: 'car', name: 'Auto', items: [
        { id: 'jugo', name: 'Jugo', nick: 'jugić', price: 0, note: 'Staklo greje ruke dok ga guraš.' },
        { id: 'golf1', name: 'Golf 1', nick: 'golf', price: 250, note: 'Iz Nemačke, vozio ga penzioner.' },
      ],
    },
    {
      id: 'paint', name: 'Boja', items: [
        { id: 'crvena', name: 'Crvena', price: 0, note: 'Fabrička. Još se sjaji.', tones: ['#ff7560', '#e23a33', '#b2212f', '#8a1628'] },
        { id: 'bela', name: 'Bela', price: 80, note: 'Vidi se svaka mušica.', tones: ['#ffffff', '#eef1f7', '#c2cadd', '#8d97b4'] },
        { id: 'plava', name: 'Plava', price: 80, note: 'Na vedrom nebu te niko ne vidi.', tones: ['#7cc0ff', '#2f7be6', '#2258b6', '#183c82'] },
        { id: 'zelena', name: 'Zelena', price: 100, note: 'Kao u katalogu iz 1983.', tones: ['#d6e68f', '#a5c25c', '#7a994a', '#50693a'] },
        { id: 'crna', name: 'Crna', price: 150, note: 'Leti je unutra pedeset stepeni.', tones: ['#7d7995', '#45425a', '#312e42', '#211e2c'] },
        {
          id: 'otpad', name: 'S otpada', price: 200, note: 'Svaki deo je od drugog auta.',
          tones: [['#7fc4a4', '#3f9275', '#2c6d5c', '#1f4c44'], ['#ffd27a', '#f0a53a', '#c1742a', '#87481f'], ['#a9c3e8', '#6d92c9', '#4d6da3', '#33486f']],
        },
        { id: 'zlatna', name: 'Zlatna', price: 500, note: 'Komšija tvrdi da je to samo farba.', tones: ['#fff6b8', '#f5c93c', '#c98f22', '#8f5b18', '#fff1a0'] },
      ],
    },
    {
      id: 'balloons', name: 'Baloni', items: [
        { id: 'obicni', name: 'Obični', price: 0, note: 'Tri komada sa vašara.' },
        { id: 'srca', name: 'Srca', price: 100, note: 'Za romantične letove.', shape: 'heart' },
        { id: 'zvezde', name: 'Zvezde', price: 100, note: 'Noću se ne vidi razlika.', shape: 'star' },
        { id: 'smajlici', name: 'Smajlići', price: 120, note: 'Nasmejani i kad motor stane.', pattern: 'smile' },
        { id: 'lubenice', name: 'Lubenice', price: 150, note: 'Kucni pre poletanja.', pattern: 'melon', color: '#4fb85a' },
        { id: 'bubamare', name: 'Bubamare', price: 200, note: 'Šut do Meseca.', shape: 'ball', pattern: 'football', color: '#f7f5ff' },
        { id: 'disko', name: 'Disko kugle', price: 300, note: 'Fali još samo bend.', shape: 'ball', pattern: 'disco', color: '#b9c0d8' },
      ],
    },
    {
      id: 'smoke', name: 'Dim', items: [
        { id: 'obican', name: 'Običan', price: 0, note: 'Malo dima, malo pare.', colors: ['#f2eef6', '#cfc8dc'] },
        { id: 'dizel', name: 'Dizel', price: 80, note: 'Tehnički prošao. Jedva.', colors: ['#3a3544', '#57516a', '#2a2632'] },
        { id: 'ulje', name: 'Plavi dim', price: 80, note: 'Troši ulje. Puno ulja.', colors: ['#6f95e6', '#b6cdf7', '#8fb4f0'] },
        { id: 'mehurici', name: 'Mehurići', price: 100, note: 'Neko je sipao deterdžent.', shape: 'bubble', colors: ['#ffffff', '#bfeaff', '#ffd3f0'] },
        { id: 'plamen', name: 'Plamen', price: 120, note: 'To nije kvar, to je tuning.', shape: 'flame', colors: ['#fff3b0', '#ffc233', '#ff7a2e', '#d8362c', '#5b4a5a'] },
        { id: 'duga', name: 'Duga', price: 150, note: 'Kao bara kod pumpe.', colors: ['#ff5a5a', '#ff9f3d', '#ffe14a', '#5fd36b', '#4fb3ff', '#a77bff'] },
        { id: 'sljokice', name: 'Šljokice', price: 200, note: 'Čistiće se do penzije.', shape: 'spark', colors: ['#ffffff', '#ffe27a', '#ff9ad5', '#8fe3ff'] },
      ],
    },
  ];

  // Vraća koliko je let doneo.
  function earn(data, points) {
    const coins = Math.floor(points / 10);
    data.coins += coins;
    return coins;
  }

  // Nagrada za niz: na svakih 7 dnevnih letova dan za danom.
  const STREAK = { days: 7, coins: 20 };

  // Zove se jednom, kad niz poraste. Vraća koliko je nagrada donela.
  function earnStreak(data) {
    if (data.streak.days % STREAK.days) return 0;
    data.coins += STREAK.coins;
    return STREAK.coins;
  }

  // Koliko dana fali do sledeće nagrade.
  const untilReward = (days) => STREAK.days - (days % STREAK.days);

  const owns = (data, item) => !item.price || data.owned.includes(item.id);

  // Šta je sada na autu. Nepoznat ili nekupljen izbor se vraća na besplatan.
  function inUse(data, shelf) {
    const item = shelf.items.find(({ id }) => id === data.using[shelf.id]);
    return item && owns(data, item) ? item : shelf.items[0];
  }

  function use(data, shelf, item) {
    if (owns(data, item)) data.using[shelf.id] = item.id;
  }

  // Kupljeno odmah ide na auto. Vraća da li je kupovina uspela.
  function buy(data, shelf, item) {
    if (owns(data, item) || data.coins < item.price) return false;
    data.coins -= item.price;
    data.owned.push(item.id);
    use(data, shelf, item);
    return true;
  }

  // Izgled za scenu, po jedan komad sa svake police.
  const look = (data) => Object.fromEntries(SHELVES.map((shelf) => [shelf.id, inUse(data, shelf)]));

  // Umesto {auto} ili {Auto} u tekst upisuje ono što se vozi: jugić, golf...
  function withCar(data, text) {
    const { nick } = look(data).car;
    return text.replace('{auto}', nick).replace('{Auto}', nick[0].toUpperCase() + nick.slice(1));
  }

  return { SHELVES, STREAK, earn, earnStreak, untilReward, owns, inUse, use, buy, look, withCar };
})();
