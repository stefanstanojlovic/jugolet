// Bedževi: šta se osvaja i kada. Crteži su pod istim id u js/sprites.js.
// `how` piše dok bedž nije osvojen, a `note` kad jeste. {auto} upisuje Garage.withCar.
// `won` dobija { data, flight }: sve sačuvano, i let koji se upravo završio.
// id se posle objave ne menja, jer se po njemu pamti šta je osvojeno.
const Badges = (() => {
  const MOON = 2500; // poena do Meseca, vidi ALTITUDE u js/rules.js
  const times = ({ answers }, points) => answers.filter((answer) => answer.points === points).length;

  const LIST = [
    { id: 'prvi-let', name: 'Prvi let', how: 'Završi prvi let.', note: 'Pojas vezan, prozori zatvoreni, {auto} u vazduhu.',
      won: () => true },
    { id: 'pun-rezervoar', name: 'Pun rezervoar', how: 'Osvoji 100 poena na 3 pitanja u jednom letu.', note: 'Do vrha, i račun molim.',
      won: ({ flight }) => times(flight, 100) >= 3 },
    { id: 'glas-naroda', name: 'Glas naroda', how: 'Osvoji 500 poena u letu od 7 pitanja.', note: 'Narod je rekao, ti samo prenosiš.',
      won: ({ data, flight }) => Math.max(data.best.daily, data.best.classic, flight.mode === 'endless' ? 0 : flight.points) >= 500 },
    { id: 'rucna-kocnica', name: 'Ručna kočnica', how: 'Završi let sa 0 poena.', note: 'Motor ugašen, ručna podignuta, živci mirni.',
      won: ({ flight }) => flight.points === 0 },
    { id: 'majstor', name: 'Sam svoj majstor', how: 'Pošalji 3 odgovora kojih nema na spisku u jednom letu.', note: 'Nema na spisku? Sad ima.',
      won: ({ flight }) => times(flight, 4) >= 3 },
    { id: 'redovan-putnik', name: 'Redovan putnik', how: 'Igraj dnevni let 7 dana zaredom.', note: 'Kondukter više i ne traži kartu.',
      won: ({ data }) => data.stats.longest >= 7 },
    { id: 'vozacka-dozvola', name: 'Vozačka dozvola', how: 'Igraj dnevni let 30 dana zaredom.', note: 'Slika je loša, ali dozvola važi.',
      won: ({ data }) => data.stats.longest >= 30 },
    { id: 'stari-vozac', name: 'Stari vozač', how: 'Završi 100 letova.', note: 'Sto letova i nijedna kazna za parking.',
      won: ({ data }) => Stats.summary(data.stats).flights >= 100 },
    { id: 'pun-krug', name: 'Pun krug', how: `Osvoji poene u svih ${QUESTIONS.length} kategorija.`, note: 'Od kuhinje do Jutjuba, svuda pomalo.',
      won: ({ data }) => QUESTIONS.every(({ id }) => data.stats.categories[id]?.points > 0) },
    { id: 'mesec', name: 'Sleteo na Mesec', how: 'Stigni do Meseca u beskrajnom letu.', note: 'Nema pumpe ni kafane, ali pogled vredi.',
      won: ({ data, flight }) => Math.max(data.best.endless, flight.mode === 'endless' ? flight.points : 0) >= MOON },
  ];

  // Zove se kad je let upisan u statistiku i niz. Vraća bedževe koje je doneo.
  function earn(data, flight) {
    const won = LIST.filter((badge) => !data.badges.includes(badge.id) && badge.won({ data, flight }));
    data.badges.push(...won.map(({ id }) => id));
    return won;
  }

  return { LIST, earn };
})();
