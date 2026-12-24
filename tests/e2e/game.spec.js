const { test, expect } = require('@playwright/test');
const { phone, cast, lobby, importFilms, RUN } = require('./phones.js');

// The correct answer and the points, calculated a second time from the invented players, without the code of the app.
const did = (p, film) => p.films.find((f) => f.title === film.title && f.year === film.year);
function truth(g, people, ids) {
  const facts = people.map((p) => did(p, g.film)), who = (f) => ids.filter((_, i) => facts[i] && f(facts[i]));
  return { 1: () => who((f) => f.rating === g.v), 2: () => who(() => true), 6: () => who((f) => f.heart), 4: () => facts[ids.indexOf(g.who)].rating,
    5: () => { const [a, b] = g.pair, r = (x) => facts[ids.indexOf(x)].rating; expect(Math.abs(r(a) - r(b))).toBeGreaterThanOrEqual(4); return r(a) > r(b) ? a : b; } }[g.type]();
}
const sorted = (x) => Array.isArray(x) ? [...x].sort((a, b) => a - b) : x;
function points(g, answer, votes) {
  const near = Object.entries(votes).filter(([i, v]) => +i !== g.who && v !== null).map(([, v]) => Math.abs(v - answer)), best = Math.min(...near);
  return Object.fromEntries(Object.entries(votes).map(([i, v]) => [i, v === null ? 0 : g.type === 5 ? (v === answer ? 3 : -1) : g.type === 4 ? (+i === g.who ? (v === answer ? 3 : 0) : Math.abs(v - answer) === best && (near.length > 1 || best <= 1) ? 3 : 0) : v.reduce((s, x) => s + (answer.includes(x) ? 3 : -2), 0)]));
}

const PC = { computer: true }, FR = { lang: 'fr' };
for (const [k, [title, kinds]] of [['four phones', []], ['four computers', [PC, PC, PC, PC]], ['phones and computers, in English and in French', [PC, FR, { ...PC, ...FR }, {}]]].entries()) test(`a full game with ${title}, from the import to the final ranking`, async ({ browser }) => {
  const { phones, people, code } = await lobby(browser, 'agh'[k], 4, kinds);
  const ids = (await phones[0].state()).players.map((p) => p.id), names = (await phones[0].state()).players.map((p) => p.name);
  expect(code).toMatch(/^[A-Z]{6}$/);
  people.sort((a, b) => names.indexOf(a.name) - names.indexOf(b.name));
  const mine = await Promise.all(phones.map(async (p) => (await p.state()).me));

  // Each player selects a character that no other player has.
  await phones[1].tap('[data-a=next]');
  await expect.poll(async () => { const all = await Promise.all(phones.map(async (p) => (await p.state()).players.map((x) => x.head).join())); return new Set(all).size === 1 && new Set(all[0].split(',')).size === 4; }).toBe(true);
  await phones[0].tap('[data-a=start]');

  const scores = Object.fromEntries(ids.map((i) => [i, 0])), films = new Set(); let posters = 0;
  for (let i = 0; i < 10; i++) {
    await Promise.all(phones.map((p) => p.until((i) => R.game?.i === i && R.game.phase === 'question', i)));
    const views = await Promise.all(phones.map((p) => p.state())), g = views[0].game;
    for (const v of views) expect([v.game.film, v.game.type, v.game.v, v.game.who, v.game.pair]).toEqual([g.film, g.type, g.v, g.who, g.pair]);
    films.add(`${g.film.title}|${g.film.year}`);
    if (g.film.poster) { posters++; await phones[3].until(() => document.querySelector('#app img')?.naturalWidth > 0); } else await expect(phones[3].page.locator('#app img')).toHaveCount(0);
    await phones[2].sees(g.film.title);

    const answer = truth(g, people, ids), votes = {};
    for (const [k, p] of phones.entries()) {
      if (g.type === 5 && g.pair.includes(mine[k])) { await p.sees('You do not vote on this one'); continue; }
      // Phone 0 is always correct, phone 1 always votes for player 0, phone 2 is different each time, phone 3 does not vote on question 3.
      const some = [ids[(i + k) % 4], ids[(i + k + 1) % 4]].sort((a, b) => a - b), v = g.type === 4 ? [answer, 1 + i, 10 - i, 5][k] : g.type === 5 ? (k ? g.pair[i % 2] : answer) : k === 0 ? answer : k === 1 ? [ids[0]] : some;
      votes[mine[k]] = k === 3 && i === 2 ? null : v; if (votes[mine[k]] === null) continue;
      const at = (id) => p.page.evaluate((id) => L.findIndex((x) => x.id === id), id);
      if (g.type === 4) await p.tap(`[data-a="rate:${v}"]`); else for (const id of [].concat(v)) await p.tap(`[data-a="${g.type === 5 ? 'duo' : 'pick'}:${await at(id)}"]`);
    }

    if (i === 1) {   // one phone reloads during the question: same question, same selection, same score
      const p = phones[1], before = await p.state();
      await p.until(() => !sending); await p.page.reload(); await p.until(() => R?.game);
      const after = await p.state(); expect([after.game.i, after.sel, after.conf, after.names]).toEqual([before.game.i, before.sel, before.conf, before.names]);
    }

    // Nothing that a phone received until now contains the answer or a vote of a different player.
    await Promise.all(phones.map((p) => p.until(() => !sending)));
    for (const [k, p] of phones.entries()) for (const m of p.messages.splice(0)) {
      const game = m && JSON.parse(m).game; if (!game || game.i !== i || game.phase !== 'question') continue;
      expect(Object.keys(game).filter((x) => /answer|vote[ds]|points|ratings|unrated|ranking|before/.test(x))).toEqual([]);
      if (game.selected !== null) expect([].concat(game.selected).every((x) => [].concat(votes[mine[k]]).includes(x))).toBe(true);
    }

    for (const p of phones) if (await p.page.locator('[data-a=confirm]').count()) await p.tap('[data-a=confirm]');
    await Promise.all(phones.map((p) => p.until((i) => R.game.i === i && R.game.phase === 'reveal', i)));
    const won = points(g, answer, votes); for (const [id, x] of Object.entries(won)) scores[id] += x;
    const end = (await phones[2].state()).game;
    expect(sorted(end.answer)).toEqual(sorted(answer)); expect(Object.fromEntries(Object.entries(end.votes).map(([id, v]) => [id, sorted(v)]))).toEqual(Object.fromEntries(Object.entries(votes).map(([id, v]) => [id, sorted(v)]))); expect(end.points).toEqual(won);
    expect(Object.fromEntries(end.ranking.map((x) => [x.id, x.total]))).toEqual(scores);
    await Promise.all(phones.map((p) => p.tap('[data-a=continue]')));
  }
  expect(films.size).toBe(10); expect(posters).toBeGreaterThan(0);

  await Promise.all(phones.map((p) => p.until(() => R.screen === 'end')));
  const best = Math.max(...Object.values(scores)), winners = names.filter((_, k) => scores[ids[k]] === best);
  for (const [k, p] of phones.entries()) {
    const list = await p.page.locator('#app ol li').allInnerTexts(); expect(list).toHaveLength(4);
    for (const [j, id] of ids.entries()) expect(list.find((x) => x.includes(names[j])).replace('\u2212', '-')).toMatch(new RegExp(`${scores[id]}$`));
    await p.sees(winners.length > 1 ? `${['Two', 'Three', 'Four'][winners.length - 2]} winners` : scores[mine[k]] === best ? 'You win!' : 'The winner is');
    expect(p.errors).toEqual([]);
  }

  // Play again with new films, and one player goes back to the lobby first.
  await phones[1].tap('[data-a=relobby]'); await phones[1].until(() => R.screen === 'lobby'); await phones[0].tap('[data-a=again]');
  await Promise.all(phones.map((p) => p.until(() => R.game?.i === 0)));
  const { film } = (await phones[1].state()).game; expect(films.has(`${film.title}|${film.year}`)).toBe(false);
});

test('a computer: import, copy the link, change the size of the window; and the language', async ({ browser }) => {
  const [player, other] = cast('i'), a = await phone(browser, 0, PC);
  await a.context.grantPermissions(['clipboard-read', 'clipboard-write']);
  await a.page.goto('/'); await expect(a.page.locator('html')).toHaveAttribute('lang', 'en');
  await a.tap('[data-a="lang:fr"]'); await expect(a.page.locator('[data-a=create]')).toHaveText('Créer une partie'); await expect(a.page.locator('html')).toHaveAttribute('lang', 'fr');
  await a.page.reload(); await expect(a.page.locator('[data-a=create]')).toHaveText('Créer une partie');
  await a.tap('[data-a="lang:en"]'); await expect(a.page.locator('[data-a=create]')).toHaveText('Create a game');
  await a.tap('[data-a=create]'); await a.type(player.name); await a.sees('To play on your phone, type this username there.'); await a.tap('[data-a=mine]');
  await a.until(() => R?.screen === 'lobby'); await a.tap('[data-a=share]'); await a.sees('Link copied. Send it to your friends');
  const link = await a.page.evaluate(() => navigator.clipboard.readText()), { code } = await a.state(); expect(new URL(link).pathname).toBe(`/${code}`);

  // The same player continues on a phone with the username only, in French. The computer and two friends are in the same room.
  const friends = [await phone(browser, 1, FR), await phone(browser, 2)], people = [other, cast('i')[2]];
  for (const [k, p] of friends.entries()) { await p.page.goto(link); await p.tap('[data-a=join]'); await p.importFilms(people[k]); await p.until(() => R?.screen === 'lobby'); }
  const mine = await phone(browser, 3, FR); await mine.page.goto(link); await mine.tap('[data-a=name]'); await mine.importFilms(player); await mine.until(() => R?.screen === 'lobby');
  expect((await mine.state()).me).toBe((await a.state()).me);
  await a.until(() => R.players.length === 3); await a.tap('[data-a=start]'); await friends[0].until(() => R.game?.phase === 'question');

  // The window becomes narrow and wide again during a question: the same selection.
  const p = friends[1]; await p.until(() => R.game); const select = await p.page.evaluate(() => mayVote()); if (select) await p.tap('[data-a^="pick:"], [data-a^="duo:"], [data-a^="rate:6"]');
  const sel = (await p.state()).sel; await p.page.setViewportSize({ width: 1280, height: 700 }); await expect(p.page.locator('.pg')).toHaveCount(1); expect((await p.state()).sel).toEqual(sel);
  await p.page.setViewportSize({ width: 390, height: 664 }); await expect(p.page.locator('.pg')).toHaveCount(0); expect((await p.state()).sel).toEqual(sel);
  for (const q of [a, mine, ...friends]) expect(q.errors).toEqual([]);
});

test('a phone loses the network, comes back, and the game waits only for connected players', async ({ browser }) => {
  const { phones } = await lobby(browser, 'b', 3), [a, b, c] = phones;
  await a.tap('[data-a=start]'); await Promise.all(phones.map((p) => p.until(() => R.game?.phase === 'question')));
  await c.context.setOffline(true);
  await expect(c.page.locator('#net')).toBeVisible({ timeout: 10_000 }); await expect(c.page.locator('#net')).toContainText('No connection');
  await a.until(() => R.game.absent.length === 1, null, 15_000);
  await c.context.setOffline(false); await c.tap('[data-a=retry]').catch(() => {});
  await expect(c.page.locator('#net')).toBeHidden({ timeout: 10_000 }); await a.until(() => R.game.absent.length === 0);

  // Two phones close: the game is paused. One comes back: it continues, and the time did not run.
  const url = c.page.url(); await b.page.goto('about:blank'); await c.page.goto('about:blank');
  await a.sees('The game is paused', 20_000); const left = await a.page.evaluate(() => G.paused); await a.page.waitForTimeout(2500);
  expect(await a.page.evaluate(() => G.paused)).toBe(left);
  await c.page.goto(url); await a.until(() => R.game.paused === null, null, 10_000); await c.until(() => R?.game);
  expect(await a.page.evaluate(() => left())).toBeGreaterThan(left - 3000);

  // The front page brings a player back to the running game. A fourth person waits.
  await b.page.goto('/'); await b.until(() => R?.game);
  const d = await phone(browser, 3); await d.page.goto('/'); await d.tap('[data-a=join]'); await d.sees('Type the 6 letters');
  await d.page.locator('#code').fill(url.slice(-6).toLowerCase()); await d.tap('[data-a=join]'); await d.importFilms(cast('b')[3]); await d.sees('The game started without you');
  for (const p of [...phones, d]) expect(p.errors).toEqual([]);
});

test('profile, library, update, second phone and delete', async ({ browser }) => {
  const { phones, people, code } = await lobby(browser, 'c', 3), [a, b] = phones, [me] = people;
  const second = await phone(browser, 2); await second.page.goto('/'); await second.tap('[data-a=name]');
  await second.type('nobody_here'); await second.sees('No Letterboxd member has this name');
  await second.importFilms({ name: me.name.toUpperCase() }); await second.tap('[data-a=profile]');
  await second.sees(`${me.films.length} films, ${me.films.filter((f) => f.rating).length} ratings`); await second.sees('You can do this again tomorrow at'); await expect(second.page.locator('[data-a=update]')).toBeDisabled();
  // The server also refuses it: the profile stays.
  await second.page.evaluate(() => DO.update()); await second.page.waitForTimeout(500); await second.sees('You can do this again tomorrow at');

  await second.tap('[data-a=library]'); await expect(second.page.locator('#app li')).toHaveCount(me.films.length);
  await expect(second.page.locator('#app li', { hasText: 'Not rated' })).toHaveCount(me.films.filter((f) => !f.rating).length);
  await second.page.goBack(); await second.tap('[data-a=library]');

  await a.tap('[data-a=start]'); await b.until(() => R.game);
  await second.tap('[data-a=profile]'); await second.sees('when your game has ended'); await second.tap('[data-a=library]'); await second.sees('Your library shows the answers');
  await second.tap('[data-a=togame]'); await second.until(() => R?.game); expect((await second.state()).code).toBe(code);

  // A player who is not in a game deletes everything.
  const d = await phone(browser, 1), gone = { ...cast('c')[3], name: 'goodbye_c' }; await d.page.goto('/'); await d.tap('[data-a=name]'); await d.importFilms(gone);
  await d.tap('[data-a=profile]'); await d.tap('[data-a=delete]'); await d.tap('[data-a=wipe]'); await expect(d.page.locator('[data-a=name]')).toBeVisible();
  await d.page.reload(); await expect(d.page.locator('[data-a=name]')).toBeVisible(); expect((await d.context.request.get('/api/imports/goodbye_c')).status()).toBe(404);
  for (const p of [...phones, second, d]) expect(p.errors).toEqual([]);
});

test('the import: wrong names, few ratings, a reload, cancel, and a different person', async ({ browser }) => {
  const { phones, code } = await lobby(browser, 'd', 3), d = await phone(browser, 1), late = cast('d')[3], slow = `slow_d${test.info().repeatEachIndex}`;
  await d.page.goto(`/${code}`); await expect(d.page.locator('#code')).toHaveValue(code); await d.tap('[data-a=join]');
  await d.type('<img src=x onerror=alert(1)>'); await d.sees('No Letterboxd member has this name'); await expect(d.page.locator('#app img')).toHaveCount(0); await expect(d.page.locator('#user')).toHaveValue('<img src=x onerror=alert(1)>');
  await d.type('few_d'); await d.sees('You need 20 rated films'); await d.sees('12 of 20'); await d.sees('8 more films');
  await d.tap('[data-a=home]'); await d.tap('[data-a=join]');

  await d.type(slow); await d.sees('We get the films of'); await d.sees('2 of 5'); await d.page.reload(); await d.sees('3 of 5');   // the import continued
  await d.tap('[data-a=cancel]'); await expect(d.page.locator('#user')).toHaveValue(slow);
  await d.tap('[data-a=films]'); await d.sees('These are the films of', 30_000); await d.page.reload(); await d.sees('These are the films of');
  await d.tap('[data-a=notme]'); await expect(d.page.locator('#user')).toHaveValue(''); expect(await d.page.evaluate(() => ME)).toBe(null);
  await d.importFilms(late); await d.until(() => R?.screen === 'lobby'); expect((await d.state()).code).toBe(code); expect((await d.state()).names[0]).toBe(late.name);
  await d.tap('[data-a=leave]'); await phones[0].until(() => R.players.length === 3, null, 5000);
  for (const p of [...phones, d]) expect(p.errors).toEqual([]);
});

test('Letterboxd does not answer: the file is the second way, on a computer only', async ({ browser }) => {
  const { zip, fileName } = require('../fixtures/zip.js'), name = `down_${RUN}${test.info().repeatEachIndex}`, player = { ...cast('j')[0], name };
  const p = await phone(browser, 0); await p.page.goto('/'); await p.tap('[data-a=create]');
  await p.type('nobody_here'); await p.sees('No Letterboxd member has this name'); await expect(p.page.locator('#app')).not.toContainText('Letterboxd file');
  await p.type(name); await p.sees('Try again in 5 minutes.'); await p.sees('You must do this on a computer'); await expect(p.page.locator('[data-a=file]')).toHaveCount(0);

  const a = await phone(browser, 0, PC), select = (file, buffer) => a.page.locator('#file').setInputFiles({ name: file, mimeType: 'application/zip', buffer: Buffer.from(buffer) });
  await a.page.goto('/'); await a.tap('[data-a=create]'); await a.type(name); await a.tap('[data-a=file]'); await a.sees('Drop your ZIP file here'); await a.sees('Or try the normal import again in 5 minutes');
  await expect(a.page.locator('#app a')).toHaveAttribute('href', 'https://letterboxd.com/settings/data/');
  await select('photos.zip', 'hello'); await a.sees('This is not a Letterboxd export');
  await select('few.zip', zip({ ...player, films: player.films.map((f, i) => ({ ...f, rating: i < 12 ? 5 : null })) })); await a.sees('Your file has 12 of 20');
  await a.page.evaluate(([file, bytes]) => { const d = new DataTransfer(); d.items.add(new File([new Uint8Array(bytes)], file)); document.dispatchEvent(new DragEvent('drop', { dataTransfer: d, bubbles: true, cancelable: true })); }, [fileName(name), [...zip(player)]]);
  await a.sees('These are the films of'); expect((await a.context.request.get(`/api/imports/${name}`).then((r) => r.json())).state).toBe('failed');   // nothing is saved before "Continue"
  await a.tap('[data-a=mine]'); await a.until(() => R?.screen === 'lobby');

  await p.tap('[data-a=films]'); await p.sees('These are the films of'); await p.tap('[data-a=mine]'); await p.until(() => R?.screen === 'lobby');
  expect((await p.state()).me).toBe((await a.state()).me); expect(await p.page.evaluate(async () => { await account('GET', 'me'); return ME.films; })).toBe(player.films.length + 1);   // the RSS feed added the film that is newer than the file
  for (const q of [a, p]) expect(q.errors).toEqual([]);
});

test('the host leaves and comes back, and a full room', async ({ browser }) => {
  const { phones, code } = await lobby(browser, 'e', 3), [a, b, c] = phones;
  const hostName = async (p) => { const s = await p.state(); return s.players.find((x) => x.id === s.host).name; };
  await a.tap('label:has-text("15")'); await b.sees('15 questions');
  const next = (await a.state()).players[1].name;   // the player who joined first after the host
  await a.tap('[data-a=leave]'); await b.until(() => R.players.length === 2); await c.until(() => R.players.length === 2); expect(await hostName(b)).toBe(next); expect(await hostName(c)).toBe(next);
  await a.page.goto(`/${code}`); await a.until(() => R?.screen === 'lobby'); expect(await hostName(a)).toBe(next); await a.sees('to start the game');

  // Five more players, then a ninth person. The names are enough for them: no phone is necessary.
  const players = [...Array(6)].map((_, i) => ({ ...cast('e')[3], name: `extra${i}_e${test.info().repeatEachIndex}` }));
  const asks = async (p) => { const x = await browser.newContext({ baseURL: test.info().project.use.baseURL }); await importFilms(x.request, p.name); return (await x.request.post(`/api/rooms/${code}/join`, { data: {} })).status(); };
  for (const p of players.slice(0, 5)) expect(await asks(p)).toBe(200);
  expect(await asks(players[5])).toBe(409);
  await b.until(() => R.players.length === 8); await b.sees('All 8 characters are in use');
  const late = await phone(browser, 3); await late.page.goto(`/${code}`); await late.tap('[data-a=name]'); await late.importFilms(players[5]); await late.sees('This room is full');
  for (const p of [...phones, late]) expect(p.errors).toEqual([]);
});

test('eight phones write at the same moment', async ({ browser }) => {
  const all = await Promise.all([...Array(8)].map(async (_, i) => ({ http: (await browser.newContext({ baseURL: test.info().project.use.baseURL })).request, player: { ...cast('f')[i % 4], name: `same${i}_f${test.info().repeatEachIndex}` } }))), status = [];
  const post = async (x, path, data = {}) => { const r = await x.http.post(`/api/${path}`, { data }); status.push(r.status()); return r.json(); };
  await Promise.all(all.map((x) => importFilms(x.http, x.player.name)));
  const { code } = await post(all[0], 'rooms');
  await Promise.all(all.slice(1).map((x) => post(x, `rooms/${code}/join`)));
  for (let k = 0; k < 10; k++) await Promise.all(all.map((x, i) => post(x, `rooms/${code}/head`, { head: (i + k) % 8 })));
  const { players } = await post(all[0], `rooms/${code}/count`, { count: 15 });
  expect(new Set(players.map((p) => p.head)).size).toBe(8); expect(new Set(status)).toEqual(new Set([200]));
});
