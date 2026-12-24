// The rules of the ZIP import. Run: node --test tests/js
const { test } = require('node:test'), assert = require('node:assert/strict');
const { readExport, words } = require('../../public/js/import.js');
const { files, zip, fileName, file, players } = require('../fixtures/zip.js');
const { zipSync, strToU8 } = require('../../public/vendor/fflate.js');
const FILM = ['Date', 'Name', 'Year', 'Letterboxd URI'];
const read = (p, change, name = fileName(p.name)) => readExport(zip(p, change), name);
const find = (r, title, year) => r.films.find((f) => f.title === title && f.year === year);

for (const p of players) test(`${p.name}: all films, ratings and hearts`, () => {
  const r = read(p);
  assert.equal(r.state, 'complete'); assert.equal(r.name, p.name); assert.equal(r.exported, '2026-11-06T10:15:00Z');
  assert.deepEqual(r.films, p.films.map((f) => ({ title: f.title, year: f.year, rating: f.rating, heart: f.heart })));
  assert.deepEqual(r.counts, { films: p.films.length, ratings: p.films.filter((f) => f.rating).length, hearts: p.films.filter((f) => f.heart).length });
});

test('nothing private is in the result', () => assert.doesNotMatch(JSON.stringify(read(players[0])), /secret|@|boxd\.it/i));

test('same film: title and year, not the address, the case, the accents or the punctuation', () => {
  assert.equal(words('Amélie’s  Déjà-Vu!'), words("amelie's deja vu")); assert.equal(words('…'), '…'); assert.equal(words('千と千尋'), '千と千尋');
  const r = read(players[0], (f) => ({ ...f, 'watched.csv': file(FILM, [['', 'Café, Olé', 1990, 'a'], ['', 'Café, Olé', 1991, 'b'], ['', 'No Year', '', 'c']]), 'ratings.csv': file([...FILM, 'Rating'], [...Array(20)].map((_, i) => ['', 'Film ' + i, 2000, i, 3]).concat([['', 'CAFE OLE', 1990, 'z', 4.5]])) }));
  assert.equal(r.films.length, 23); assert.equal(find(r, 'Café, Olé', 1990).rating, 9); assert.equal(find(r, 'Café, Olé', 1991).rating, null); assert.equal(find(r, 'No Year', null).rating, null);
});

test('columns are found by name, in any order, with or without a BOM', () => {
  const ratings = 'Rating,Letterboxd URI,Year,Name,New column,Date\r\n' + [...Array(20)].map((_, i) => `3.5,x,2000,"A ""quoted"", film ${i}",y,2026-01-01`).join('\r\n');
  const r = read(players[0], (f) => ({ ...f, 'ratings.csv': strToU8('\ufeff' + ratings) }));
  assert.equal(find(r, 'A "quoted", film 3', 2000).rating, 7);
});

test('a missing file or a missing column is not an export, and hearts are not necessary', () => {
  const without = (n) => read(players[0], (f) => { delete f[n]; return f; }).state;
  assert.deepEqual(['profile.csv', 'watched.csv', 'ratings.csv', 'likes/films.csv', 'diary.csv'].map(without), ['invalid', 'invalid', 'invalid', 'complete', 'complete']);
  assert.equal(read(players[0], (f) => ({ ...f, 'ratings.csv': strToU8('Date,Name,Year\r\n') })).state, 'invalid');
});

test('20 rated films are necessary', () => {
  const rated = (n) => read({ name: 'x_1', films: players[0].films.map((f, i) => ({ ...f, rating: i < n ? 5 : null })) });
  assert.equal(rated(19).state, 'few'); assert.equal(rated(19).counts.ratings, 19); assert.equal(rated(20).state, 'complete');
});

test('not a Letterboxd export', () => {
  assert.equal(readExport(strToU8('hello'), 'a.zip').state, 'invalid'); assert.equal(readExport(new Uint8Array(0), 'a.zip').state, 'invalid');
  assert.equal(readExport(zipSync({ 'photo.jpg': strToU8('x') }), 'holiday.zip').state, 'invalid');
  assert.equal(readExport(zipSync({ folder: files(players[0]) }), 'again.zip').state, 'invalid');   // a folder that was zipped again
  assert.equal(read({ ...players[0], name: '<b>x</b>' }).state, 'invalid');
});

test('the export time without the original file name is the newest day in the file', () => assert.equal(read(players[0], undefined, 'export (1).zip').exported, '2026-11-05T00:00:00Z'));
