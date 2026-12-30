// Koje je doba dana i godine kod igrača. Gleda sat na njegovom uređaju, a zora i
// mrak dolaze kad i u Srbiji: zimi se smrkava već oko četiri.
const Season = (() => {
  const SEASONS = ['winter', 'winter', 'spring', 'spring', 'spring', 'summer', 'summer', 'summer', 'autumn', 'autumn', 'autumn', 'winter'];
  // izlazak i zalazak sunca po mesecima, u satima
  const SUN = [
    [7.2, 16.4], [6.7, 17.1], [5.9, 17.8], [6, 19.4], [5.2, 20.1], [4.9, 20.4],
    [5.1, 20.4], [5.6, 19.8], [6.3, 18.9], [6.9, 18], [6.6, 16.3], [7.1, 16],
  ];

  function at(date = new Date()) {
    const month = date.getMonth();
    const hour = date.getHours() + date.getMinutes() / 60;
    const [rise, set] = SUN[month];
    const part = hour < rise - 0.5 || hour >= set + 0.5 ? 'night' : hour < rise + 0.75 ? 'dawn' : hour < set - 0.75 ? 'day' : 'dusk';
    return { season: SEASONS[month], part };
  }

  // Za probu: ?vreme=2026-07-01T22:00 u adresi, i to samo na računaru na kom se igra pravi.
  function clock({ hostname, search }) {
    const wanted = ['localhost', '127.0.0.1'].includes(hostname) ? new Date(new URLSearchParams(search).get('vreme') ?? NaN) : null;
    return () => (wanted && !Number.isNaN(wanted.getTime()) ? wanted : new Date());
  }

  return { at, clock };
})();
