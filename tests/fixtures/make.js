// Makes players.json: four invented players with 40 to 80 films each. Run: node tests/fixtures/make.js
// Invented titles, with commas, quotes, accents, a film without a year and two films with the same title.
const fs = require('fs');
let a = 20261223;
const rnd = () => { a = a + 0x6D2B79F5 | 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; };
const pick = (l) => l[Math.floor(rnd() * l.length)];
const A = ['The Polite', 'A Nervous', 'My Uncle\'s', 'The Last', 'Goodnight,', 'Seven', 'Karate', 'The Invisible', 'Grandma\'s', 'Un Été', 'Señor', 'The Loud'];
const B = ['Shark', 'Toaster', 'Submarine', 'Librarian', 'Pigeon', 'Cactus', 'Café', 'Umbrella', 'Volcano', 'Banana', 'Robot', 'Suitcase'];
const films = [['Attack of the "Very" Small Woman', 1958], ['Yes, No, Maybe', 1971], ['Yes, No, Maybe', 2004], ['Amélie\'s Déjà Vu', 2001], ['300 Spoons', 2006], ['Untitled Cheese Project', null],
  ['The Polite Shark 2: How I Learned to Stop Swimming and Love the Swimming Pool', 1991]];
for (const x of A) for (const y of B) if (films.length < 110) films.push([`${x} ${y}`, 1930 + Math.floor(rnd() * 95)]);
const players = [['lea_regarde', 72], ['tomtom77', 55], ['paulo', 41], ['captain_popcorn', 80]].map(([name, size]) => {
  const mine = films.map((f, i) => [f, rnd() - (i < 60 ? .6 : 0)]).sort((x, y) => x[1] - y[1]).slice(0, size).map(([f]) => f);
  return { name, films: mine.map(([title, year]) => {
    const rating = rnd() < .85 ? Math.ceil(rnd() * 10) : null, entries = rnd() < .5 ? 0 : rnd() < .8 ? 1 : 2;
    return { title, year, rating, heart: rnd() < .25, entries, flag: entries === 1 && rnd() < .15 };   // entries: diary entries, flag: "Rewatch" is Yes
  }) };
});
fs.writeFileSync(__dirname + '/players.json', '[\n' + players.map((p) => `{"name":${JSON.stringify(p.name)},"films":[\n${p.films.map((f) => JSON.stringify(f)).join(',\n')}\n]}`).join(',\n') + '\n]\n');
