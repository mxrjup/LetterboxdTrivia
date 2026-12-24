// Makes the ZIP file of an invented player, with the same structure as a real Letterboxd export (checked 2026-12-23).
const { zipSync, strToU8 } = require('../../public/vendor/fflate.js');
const Papa = require('../../public/vendor/papaparse.min.js');
const file = (fields, data) => strToU8(Papa.unparse({ fields, data }, { newline: '\r\n' }) + '\r\n');
const uri = (i) => `https://boxd.it/${i.toString(36)}`;

function files({ name, films }) {
  const row = (f, i) => ['2026-11-05', f.title, f.year ?? '', uri(i + 1000)], film = ['Date', 'Name', 'Year', 'Letterboxd URI'];
  const head = [...film, 'Rating', 'Rewatch', 'Tags', 'Watched Date'], diary = films.map((f, i) => ['2026-11-01', f.title, f.year ?? '', uri(i + 90000), f.rating ? 0.5 : '', '', 'secret tag', '2026-10-01']);   // the ratings of the diary must not be used
  return {
    'profile.csv': file(['Date Joined', 'Username', 'Given Name', 'Family Name', 'Email Address', 'Location', 'Website', 'Bio', 'Pronoun', 'Favorite Films'], [['2020-01-01', name, '', '', 'secret@example.com', '', '', 'secret, "bio"', 'They / their', '']]),
    'watched.csv': file(film, films.map(row)),
    'ratings.csv': file([...film, 'Rating'], films.map((f, i) => [...row(f, i), f.rating / 2]).filter((r) => r[4])),
    'diary.csv': file(head, diary),
    'reviews.csv': file([...film, 'Rating', 'Rewatch', 'Review', 'Tags', 'Watched Date'], [[...row(films[0], 0), 1, '', 'secret review\nwith two lines', '', '2026-10-01']]),
    'watchlist.csv': file(film, [['2026-11-05', 'Secret Watchlist Film', 2020, uri(5)]]),
    'comments.csv': file(['Date', 'Content', 'Comment'], [['2026-11-05', 'secret comment', 'x']]),
    // Entries that the person deleted: they must not count.
    'deleted/ratings.csv': file([...film, 'Rating'], films.map((f, i) => [...row(f, i), 0.5])),
    'deleted/diary.csv': file(head, films.slice(0, 8).flatMap((f, i) => [['2026-11-01', f.title, f.year ?? '', uri(i), 1, 'Yes', '', '2026-10-01']])),
    'orphaned/diary.csv': file(head, []),
    'likes/films.csv': file(film, films.map((f, i) => f.heart && row(f, i)).filter(Boolean)),
    'likes/reviews.csv': file(film, []),
  };
}
const zip = (player, change = (f) => f) => zipSync(change(files(player)));
const fileName = (name) => `letterboxd-${name}-2026-11-06-10-15-utc.zip`;
module.exports = { files, zip, fileName, file, players: require('./players.json') };
