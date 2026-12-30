// Nivo vozača: svi osvojeni poeni iz svih letova se sabiraju, i nikad se ne gube.
// Zbir se računa iz statistike, pa ništa novo ne mora da se čuva.
const Levels = (() => {
  const COINS = 10; // nagrada za svaki nov nivo
  const STEP = 300; // poena do drugog nivoa, a svaki sledeći traži za toliko više

  // Titula važi od svog nivoa do sledeće na spisku. Posle poslednje nivoi idu dalje bez kraja.
  // {auto} upisuje Garage.withCar.
  const TITLES = [
    { from: 1, title: 'Pešak', note: 'Svi smo odavde krenuli.' },
    { from: 2, title: 'Suvozač', note: 'Biraš muziku i držiš mapu naopako.' },
    { from: 3, title: 'Učenik vožnje', note: 'Instruktor se samo malo prekrstio.' },
    { from: 4, title: 'Vozač početnik', note: 'Gasi se samo na uzbrdici.' },
    { from: 5, title: 'Nedeljni vozač', note: 'Do pijace i nazad, četrdeset na sat.' },
    { from: 6, title: 'Dostavljač', note: 'Hladno je, ali je stiglo.' },
    { from: 8, title: 'Taksista', note: 'Zna prečicu i ima mišljenje o svemu.' },
    { from: 10, title: 'Vozač autobusa', note: 'Pomerite se malo ka sredini!' },
    { from: 12, title: 'Kamiondžija', note: 'Zna gde je najbolja čorba na autoputu.' },
    { from: 15, title: 'Reli vozač', note: 'Bočno u krivinu, i to na pijačnom parkingu.' },
    { from: 18, title: 'Padobranac', note: '{Auto} ima balone, ti imaš rezervni plan.' },
    { from: 21, title: 'Pilot', note: 'Molimo vežite se, polećemo iz dvorišta.' },
    { from: 25, title: 'Kapetan leta', note: 'Putnici tapšu kad sletiš.' },
    { from: 30, title: 'Kosmonaut', note: 'Odavde se kuća vidi, ali ne i ko je ostavio svetlo.' },
    { from: 40, title: 'Gazda Meseca', note: 'Naplaćuje parking i zemljanima.' },
  ];

  // Koliko ukupno poena treba za nivo: 0, 300, 900, 1800, 3000...
  const pointsFor = (level) => (STEP * level * (level - 1)) / 2;

  function at(total) {
    let level = 1;
    while (total >= pointsFor(level + 1)) level++;
    const { title, note, from } = TITLES.findLast((one) => level >= one.from);
    const [start, end] = [pointsFor(level), pointsFor(level + 1)];
    return { level, title, note, fresh: level === from, part: (total - start) / (end - start), left: end - total };
  }

  // Zove se kad se let završi, sa zbirom pre i posle njega. Vraća coins za nove nivoe.
  function earn(data, before, after) {
    const coins = (at(after).level - at(before).level) * COINS;
    data.coins += coins;
    return coins;
  }

  return { TITLES, COINS, pointsFor, at, earn };
})();
