// Spisak kategorija. Svaki fajl iz ovog foldera dodaje po jednu kategoriju,
// a redosled fajlova u index.html je i redosled kategorija u igri.
//
// Jedno pitanje izgleda ovako:
//
//   {
//     id: 'dorucak',                    // kratko ime, ne sme da se ponovi
//     text: 'Navedi nešto što se jede za doručak.',
//     top: [ 9 odgovora ],              // od najčešćeg ka ređem: 100, 64 (2–4), 32 (5–9)
//     mid: 'odgovor; odgovor',          // 16 poena
//     low: 'odgovor; odgovor',          // 8 poena
//     wrong: [['odgovor', 'razlog']],   // nije obavezno: odbija se uz objašnjenje
//   }
//
// Uspravna crta razdvaja različite nazive za isti odgovor: 'daljinski | daljinac'.
// Prvi naziv je onaj koji igrač vidi na tabli. Padeži, ćirilica i kvačice se
// rešavaju sami, pa ih ne treba dodavati.
//
// Redosled odgovora je procena autora, nije rezultat ankete.
// Posle svake izmene pokreni: node --test
const QUESTIONS = [];
