// The second way to get the films, for when the import by username does not work: reads a Letterboxd export in the browser.
// The ZIP file never leaves the computer. Only the username and the title, year, rating and heart of each film are given back.
(() => {
  const node = typeof module !== 'undefined';
  const { unzipSync, strFromU8 } = node ? require('../vendor/fflate.js') : fflate;
  const csv = node ? require('../vendor/papaparse.min.js') : Papa;
  const MINIMUM = 20;
  const FILES = { profile: 'profile.csv', watched: 'watched.csv', ratings: 'ratings.csv', hearts: 'likes/films.csv' };

  // Two entries are the same film when this key is the same. app/Library.php has the same rule.
  const words = (title) => title.trim().toLowerCase().normalize('NFKD').replace(/\p{Mn}+/gu, '').replace(/[^\p{L}\p{N}]+/gu, ' ').trim() || title.trim().toLowerCase();
  const key = (row) => `${words(row.Name)}|${row.Year}`;

  function table(bytes, columns) {   // the rows of a CSV file, or null if the file or a column is missing
    if (!bytes) return null;
    const { data, meta } = csv.parse(strFromU8(bytes).replace(/^\ufeff/, ''), { header: true, skipEmptyLines: true });
    if (!columns.every((c) => meta.fields?.includes(c))) return null;
    return columns.includes('Name') ? data.filter((r) => r.Name?.trim()).map((r) => ({ ...r, Year: /^\d{4}$/.test(r.Year) ? r.Year : '' })) : data;
  }

  // The export time is in the file name, in UTC. If the name has changed, the start of the newest day in the file is used.
  function exportTime(fileName, tables) {
    const m = /(\d{4}-\d\d-\d\d)-(\d\d)-(\d\d)-utc/.exec(fileName);
    const days = tables.flatMap((t) => (t || []).map((r) => r.Date)).filter((d) => /^\d{4}-\d\d-\d\d$/.test(d)).sort();
    return m ? `${m[1]}T${m[2]}:${m[3]}:00Z` : days.length ? `${days.at(-1)}T00:00:00Z` : new Date().toISOString();
  }

  function readExport(bytes, fileName) {
    let zip;
    try { zip = unzipSync(bytes, { filter: (f) => Object.values(FILES).includes(f.name) }); } catch { return { state: 'invalid' }; }
    const name = table(zip[FILES.profile], ['Username'])?.[0]?.Username?.trim();
    const film = ['Date', 'Name', 'Year'], watched = table(zip[FILES.watched], film), ratings = table(zip[FILES.ratings], [...film, 'Rating']), hearts = table(zip[FILES.hearts], film);
    if (!/^\w{2,15}$/.test(name || '') || !watched || !ratings) return { state: 'invalid' };

    const films = new Map();
    for (const r of [...watched, ...ratings]) if (!films.has(key(r))) films.set(key(r), { title: r.Name.trim(), year: +r.Year || null, rating: null, heart: false });
    for (const r of ratings) { const v = +r.Rating * 2; if (Number.isInteger(v) && v >= 1 && v <= 10) films.get(key(r)).rating = v; }   // half stars
    for (const r of hearts || []) if (films.has(key(r))) films.get(key(r)).heart = true;   // a heart on a film that was not watched is not used

    const all = [...films.values()], count = (f) => all.filter(f).length, rated = count((f) => f.rating);
    return { state: rated < MINIMUM ? 'few' : 'complete', name, films: all, exported: exportTime(fileName, [watched, ratings, hearts]), counts: { films: all.length, ratings: rated, hearts: count((f) => f.heart) } };
  }

  const api = { readExport, words, MINIMUM };
  if (node) module.exports = api; else window.Import = api;
})();
