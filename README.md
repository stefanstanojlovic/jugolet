# Jugolet

Igra pogađanja na srpskom, u pregledaču. Jugić vezan za balone leti u visinu, a diže ga svaki odgovor: što bi ga više ljudi reklo, to je let viši. Uzor je [Skyclimb](https://skyclimb.io/), a kod, crteži, zvuk i pitanja su napravljeni od nule.

**Igraj: <https://stefanstanojlovic.github.io/jugolet/>**

Glavna verzija je za računar. Na telefonu i tabletu igra ima svoj raspored.

## Pravila

Dnevni i klasični let imaju 7 pitanja, iz 7 nasumično izabranih kategorija. U dnevnom su iste za sve. Za svako ima 25 sekundi i jedan odgovor.

| Odgovor | Poeni |
| --- | --- |
| 1. mesto na tabli | 100 |
| od 2. do 4. mesta | 64 |
| od 5. do 9. mesta | 32 |
| nije na tabli, ali se čuje | 16 |
| retko ko bi to rekao | 8 |
| nema ga na spisku, a igrač ga pošalje dvaput | 4 |
| bez odgovora | 0 |

Savršen let je 700 poena, odnosno 14 km.

- **Dnevni let** je isti za sve i menja se u ponoć po beogradskom vremenu.
- **Klasični let** se igra koliko god puta hoćeš, iz kategorija koje izabereš. Rekord se računa kad je uključeno bar 7 kategorija.
- **Beskrajni let** traje dok ne puknu tri balona ili dok jugić ne stigne do Meseca. Odgovor kojeg nema na spisku se tu ne prima.

Svakih 10 poena je jedan coin, a svakih 7 dnevnih letova dan za danom donosi još 20 coins. Za coins se u **garaži** otključavaju modeli auta, boje, baloni i dim iz auspuha. Početni auto je jugo, a prvi skin je Golf 1. Coins postoje samo u igri i ne kupuju se pravim novcem.

Table sa odgovorima su procena autora, a ne rezultat ankete. Tako piše i u igri.

## Pokretanje

Potreban je samo [Node.js](https://nodejs.org/), bez ikakvih dodatnih paketa.

```sh
node tools/server.js
```

Igra je onda na <http://localhost:4173>. Nema pripreme ni prevođenja koda: na server se postavljaju `index.html`, `css` i `js`, takvi kakvi su.

Javni link radi preko GitHub Pages i osvežava se sam posle svakog `git push` na granu `prva-verzija`, obično za minut ili dva.

Svaka objava ima broj. Dodaj nov red na vrh spiska u `IZMENE.md`, pa pokreni:

```sh
node tools/version.js
```

To upiše broj verzije koji piše dole levo u igri i osveži oznake fajlova u `index.html`, da igrači odmah dobiju nov kod umesto onog iz keša. Test ne prolazi ako se to zaboravi.

## Testovi

```sh
node --test
```

Proveravaju pitanja, prepoznavanje odgovora, pravila, tok leta, garažu i čuvanje rezultata.

## Doba dana i godine

Selo i nebo prate sat i datum na uređaju igrača (`js/season.js`). Pejzaž je u `js/world.js` nacrtan kao leto, a ostala godišnja doba mu menjaju boje. Za probu dodaj vreme u adresu, na primer `http://localhost:4173/?vreme=2026-12-31T22:00`. To radi samo lokalno.

## Nalog

Igrač može da se prijavi preko Google naloga, pa mu je napredak isti na svim uređajima. Prijavu i podatke drži Firebase, u kolekciji `igraci`, po jedan zapis za svakog. Bez prijave se sve čuva samo u pregledaču.

- `js/account.js` spaja napredak sa uređaja i sa servera. Na server ide samo razlika od poslednjeg slanja, pa se ništa ne sabira dvaput.
- `js/cloud.js` je veza sa Firebase. Podešavanja projekta su u `CONFIG`, a dok je tu `null`, igra ne nudi nalog.
- `js/challenge.js` su izazovi prijatelja: nadimak, link i tabla. Svaki izazov je zapis u kolekciji `izazovi`, a rezultati su u njegovoj potkolekciji `rezultati`. Igrači su prijavljeni anonimno, odvojeno od Google naloga, i svako upisuje samo svoj rezultat, i to jednom.
- `firestore.rules` su pravila pristupa. Posle svake izmene moraju ručno da se objave u Firebase konzoli.
- `privatnost.html` kaže igračima šta se čuva. Menja se kad se promeni i ono što se čuva.

## Dodavanje pitanja

Svaka kategorija je jedan fajl u `js/questions`, a oblik pitanja je opisan na vrhu fajla `js/questions/index.js`.

1. Dodaj pitanje na kraj kategorije. Na tabli mora da bude tačno 9 odgovora, od najčešćeg ka ređem.
2. Ostale odgovore koji imaju smisla upiši u `mid` (16 poena) ili `low` (8 poena). Padeži, ćirilica i kvačice se rešavaju sami, a drugačiji nazivi se dodaju posle uspravne crte: `daljinski | daljinac`.
3. Pokreni testove. Oni javljaju ako se neki odgovor ponavlja ili ako na tabli nije tačno 9 odgovora.

Dnevni let ide redom kroz spisak, pa nova pitanja mogu da promene i današnji let. Zato je izmene najbolje objaviti odmah posle ponoći.

Na kraju leta igrač može da označi odgovor koji igra nije prepoznala. Dugme „Treba da važi” kopira pitanje, odgovor i `id` pitanja, pa se iz te poruke odmah vidi šta i gde treba dodati. Igra ništa ne šalje sama.

## Dodavanje robe u garažu

Sve police su u `js/garage.js`, a oblik zapisa je opisan na vrhu tog fajla. Nova boja, balon ili dim je jedan red sa imenom, cenom i bojama. Boje nemaju policu u tabli, nego su kockice na postolju ispod auta, po sedam u redu.

- **Nov oblik ili šara balona** se crta u `SHAPES` ili `PATTERNS` u `js/sprites.js`.
- **Nov model auta** je red na prvoj polici i crtež pod istim `id` u `cars` u `js/sprites.js`: mere, felna i karoserija. Boje, police, let i tekstovi ga onda sami preuzmu.

`id` se posle objave ne menja, jer se po njemu pamti šta je igrač kupio.

Prosečan let donosi oko 34 coins, a savršen 70. Od toga se polazi za cene: sitnice su 80 do 100 (oko tri leta), prvi auto 250 (oko osam), a najskuplja boja 500 (oko petnaest). Prosek je izračunat na tablama iz igre, a ne izmeren na igračima. Test ne prolazi ako je nešto jeftinije od savršenog leta ili skuplje od petnaest prosečnih.

## Nivo vozača

Nivo se računa iz svih osvojenih poena u statistici. Drugi nivo traži 300 poena, a svaki sledeći za 300 više od prethodnog, pa prosečan igrač stiže do 10. nivoa za oko 40 letova. Titule su u `TITLES` u `js/levels.js`.

## Medalje kategorija

Za poene u svakoj kategoriji se dobijaju bronza (250), srebro (1.000) i zlato (2.500), a uz njih 5, 10 i 20 coins. Računaju se iz statistike, a pragovi su u `LIST` u `js/ranks.js`.

## Dnevni zadaci

Svakog dana su tri zadatka, isti za sve: lak, srednji i težak. Svaki donosi 5 coins, a sva tri još 10, pa je to najviše 25 dnevno, manje od jednog prosečnog leta. Računaju se svi završeni letovi. Spiskovi su u `POOLS` u `js/tasks.js`, a nov zadatak je jedan red.

## Dodavanje bedževa

Bedž je jedan red u `js/badges.js` i crtež od 12 x 12 slova pod istim `id` u `BADGES` u `js/sprites.js`. Bedževi ne donose coins, da ne bi poremetili cene u garaži.

## Gde je šta

| Fajl | Čemu služi |
| --- | --- |
| `js/questions/` | pitanja i odgovori, po kategorijama |
| `js/match.js` | prepoznaje ukucan odgovor |
| `js/rules.js` | poeni, visina, zone, izbor pitanja, tekst za deljenje |
| `js/session.js` | tok jednog leta |
| `js/stats.js` | statistika igrača: brojanje letova, odgovora i kategorija |
| `js/levels.js` | nivo vozača: poeni po nivou, titule i nagrada |
| `js/ranks.js` | medalje kategorija: pragovi, napredak i nagrade |
| `js/tasks.js` | dnevni zadaci: spisak, izbor za dan, napredak i nagrada |
| `js/badges.js` | bedževi: uslovi, imena i poruke |
| `js/garage.js` | roba u garaži, cene, zarada i kupovina |
| `js/store.js` | rezultati, niz dana i kupljena roba, sačuvani u pregledaču |
| `js/sprites.js`, `js/world.js`, `js/scene.js` | crtanje auta, balona, pejzaža, garaže i leta |
| `js/sound.js` | zvuk napravljen kodom: efekti i tihe pozadine za selo i let |
| `js/game.js` | spaja sve sa stranicom |
| `css/style.css` | izgled, prvo za računar, pa za telefone na dnu fajla |
