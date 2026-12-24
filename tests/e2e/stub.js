// An invented TMDB, an invented Letterboxd feed, and an invented import worker. The tests never use the real ones.
const players = require('../fixtures/players.json');
const films = [...new Map(players.flatMap((p) => p.films).map((f) => [`${f.title}|${f.year}`, f])).values()];
const item = (title, year, day, rating, at = new Date(day)) => `<item><pubDate>${at.toUTCString()}</pubDate><letterboxd:filmTitle>${title}</letterboxd:filmTitle><letterboxd:filmYear>${year}</letterboxd:filmYear><letterboxd:memberRating>${rating}</letterboxd:memberRating><letterboxd:memberLike>Yes</letterboxd:memberLike></item>`;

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

// The worker: it asks the app for a username, as the real one on the VM. The start of the name decides the answer.
const ask = async (path, body = {}) => { const r = await fetch(`${process.env.APP}/api/worker/${path}`, { method: 'POST', headers: { 'Content-Type': 'application/json', Accept: 'application/json', Authorization: `Bearer ${process.env.WORKER_KEY}` }, body: JSON.stringify(body) }); return r.status === 200 ? r.json() : null; };
const sleep = (ms) => new Promise((ok) => setTimeout(ok, ms));
async function work() {
  const job = await ask('next'); if (!job) return sleep(100);
  const { name } = job, say = (x) => ask(`imports/${name}`, x), few = name.startsWith('few'), p = players.find((x) => name.startsWith(x.name.slice(0, 7))) || players[3];
  if (name.startsWith('nobody')) return say({ state: 'failed', error: 'not_found' });
  if (name.startsWith('down')) return say({ state: 'failed', error: 'timeout' });   // not 'blocked': that stops the imports of all tests
  if (name.startsWith('slow')) for (const page of [1, 2, 3, 4]) { await say({ state: 'running', page, pages: 5, count: page * 72 }); await sleep(1500); }
  await say({ state: 'done', name, films: p.films.map((f, i) => [f.title, f.year, few ? (i < 12 ? 6 : null) : f.rating, f.heart]) });
}
(async () => { for (;;) await work().catch(() => sleep(300)); })();
