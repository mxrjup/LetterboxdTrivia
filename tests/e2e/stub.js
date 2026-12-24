// An invented TMDB and an invented Letterboxd feed. The tests never use the real ones.
const { players } = require('../fixtures/zip.js');
const films = [...new Map(players.flatMap((p) => p.films).map((f) => [`${f.title}|${f.year}`, f])).values()];
const item = (title, year, day, rating, at = new Date(day)) => `<item><pubDate>${at.toUTCString()}</pubDate><letterboxd:watchedDate>${day}</letterboxd:watchedDate><letterboxd:rewatch>No</letterboxd:rewatch><letterboxd:filmTitle>${title}</letterboxd:filmTitle><letterboxd:filmYear>${year}</letterboxd:filmYear><letterboxd:memberRating>${rating}</letterboxd:memberRating><letterboxd:memberLike>Yes</letterboxd:memberLike></item>`;

require('http').createServer((req, res) => {
  const url = new URL(req.url, 'http://x'), send = (type, body) => { res.writeHead(200, { 'Content-Type': type }); res.end(body); };
  if (url.pathname === '/3/search/movie') {   // each fourth film has no poster
    const i = films.findIndex((f) => f.title === url.searchParams.get('query') && (!url.searchParams.get('year') || f.year === +url.searchParams.get('year')));
    return send('application/json', JSON.stringify({ results: i < 0 || i % 4 === 0 ? [] : [{ id: i, title: films[i].title, original_title: films[i].title, release_date: `${films[i].year}-05-01`, poster_path: `/${i}.svg` }] }));
  }
  if (url.pathname.startsWith('/img/')) return send('image/svg+xml', `<svg xmlns="http://www.w3.org/2000/svg" width="500" height="750"><rect width="500" height="750" fill="hsl(${parseInt(url.pathname.slice(5)) * 37 % 360} 45% 40%)"/><circle cx="250" cy="330" r="150" fill="#fff"/></svg>`);
  if (url.pathname.endsWith('/rss/')) return send('application/rss+xml', `<?xml version="1.0" encoding="utf-8"?><rss version="2.0" xmlns:letterboxd="https://letterboxd.com"><channel>${item('A Brand New Film', 2026, '2026-11-20', '4.5', new Date())}${item('Older Than The Export', 2026, '2026-11-01', '1.0')}</channel></rss>`);
  res.writeHead(url.pathname === '/' ? 200 : 404); res.end();
}).listen(+process.env.STUB || 8777);
