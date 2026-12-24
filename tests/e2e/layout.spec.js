// The longest cases must fit on each phone: 8 players, 15-character names, a long title. The pictures are in test-results/.
const { test, expect } = require('@playwright/test');
const SIZES = [[320, 500], [344, 740], [360, 560], [375, 553], [390, 700], [430, 800], [768, 950]], COMPUTERS = [[900, 1000], [1024, 640], [1280, 595], [1440, 780], [1920, 950]];
const speak = (context, lang) => context.addInitScript((x) => { localStorage.lang = x; }, lang);

/** Runs on the phone: the states as the server sends them. Player 1 is this phone. */
function states() {
  const NAMES = ['wim_wenders_fan', 'mmwwmmwwmmwwmmw', 'cinema_paradiso', 'the_big_lebowsk', 'agnes_varda_xxx', 'bong_joon_hoooo', 'claire_denis_75', 'max_von_sydow_9'], ALL = [1, 2, 3, 4, 5, 6, 7, 8];
  const LONG = "Dr. Strangelove or: How I Learned to Stop Worrying and Love the Bomb", list = {};
  const room = (n, x) => ({ code: 'WMWMWM', now: Date.now(), me: 1, host: 1, hostName: NAMES[1], count: 20, players: NAMES.slice(0, n).map((name, i) => ({ id: i + 1, name, head: i })), ...x });
  const lobby = (name, n, x) => { list[name] = room(n, { screen: 'lobby', possible: 20, ...x }); };
  lobby('lobby 8 host', 8); lobby('lobby 8 guest', 8, { host: 2 }); lobby('lobby alone', 1); lobby('lobby not possible', 3, { possible: 0 }); lobby('lobby 1 question', 3, { possible: 1 }); lobby('lobby starting', 4, { starting: true });
  list['started 8'] = room(8, { screen: 'started', host: 2, i: 18, total: 20 });
  const rank = (t) => ALL.map((id) => ({ id, total: t[id - 1] })).sort((a, b) => b.total - a.total).map((x, k, l) => ({ ...x, place: l.findIndex((y) => y.total === x.total) + 1 }));
  for (const [n, t] of Object.entries({ 'one winner': [41, 38, 30, 22, 22, 9, 0, -14], 'two winners': [41, 41, 30, 22, 22, 9, 0, -14], '8 winners': ALL.map(() => 7) })) list[`end ${n}`] = room(8, { screen: 'end', ranking: rank(t) });
  list['end guest'] = room(8, { screen: 'end', host: 2, ranking: rank([1, 41, 30, 22, 22, 9, 0, -14]) });

  const POSTER = `data:image/svg+xml,${encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" width="500" height="750"><rect width="500" height="750" fill="#246"/></svg>')}`;
  const vote = { 1: [1, 2, 3, 4, 5, 6, 7, 8], 2: [2, 3], 4: 7, 5: 1, 6: [1, 2, 3, 4, 5] }, right = { 1: [1, 2], 2: [2, 3, 4, 5, 6, 7], 4: 7, 5: 1, 6: [3, 4, 5] };
  const game = (name, type, phase, x = {}, r = {}) => {
    const voters = type === 5 ? ALL.slice(2) : ALL, base = { i: 18, total: 20, phase, ends: Date.now() + 14_000, paused: null, film: { title: LONG, year: 1964, poster: POSTER }, type, absent: [], ...(type === 1 ? { v: 9 } : type === 4 ? { who: 2 } : type === 5 ? { pair: [1, 2] } : {}) };
    const votes = Object.fromEntries(voters.map((id) => [id, id === 8 ? null : vote[type]]));
    const more = phase === 'question' ? { voters, confirmed: [2, 3], selected: null, done: false } : { answer: right[type], unrated: type === 1 ? [7, 8] : undefined, ratings: type === 5 ? { 1: 9, 2: 2 } : {}, votes, points: Object.fromEntries(voters.map((id, k) => [id, [3, -13, 0][k % 3]])), here: ALL, continued: [2], before: ALL, ranking: rank([41, 38, 30, 22, 22, 9, 0, -14]) };
    list[name] = room(8, { screen: 'game', ...r, game: { ...base, ...more, ...x } });
  };
  for (const type of [1, 2, 4, 5, 6]) { game(`question ${type}`, type, 'question'); game(`reveal ${type}`, type, 'reveal'); }
  const plain = { film: { title: LONG, year: null, poster: null } };
  game('question no poster', 6, 'question', plain); game('reveal no poster', 1, 'reveal', plain); game('question confirmed', 1, 'question', { selected: [2], done: true });
  game('question paused', 1, 'question', { paused: 12_000, absent: [1, 2, 3, 4, 5, 6, 7].map((x) => x + 1) }); game('question paused 5', 5, 'question', { paused: 12_000, absent: [3, 4, 5, 6, 7, 8] }); game('reveal paused', 2, 'reveal', { paused: 9_000, absent: [2, 3, 4, 5, 6, 7, 8] });
  return list;
}

/** Runs on the phone: what is wrong with this page? */
function problems() {
  const box = (e) => e.getBoundingClientRect(), W = document.documentElement.clientWidth, bad = [];
  const walk = document.createTreeWalker(document.querySelector('#app'), NodeFilter.SHOW_TEXT);
  while (walk.nextNode()) {
    const t = walk.currentNode, e = t.parentElement; if (!t.data.trim() || e.closest('svg') || !box(e).width) continue;
    const g = document.createRange(); g.selectNodeContents(t); const b = g.getBoundingClientRect(); if (b.width < 2) continue;
    if (b.left < -1 || b.right > W + 1) bad.push(`off the screen: ${t.data}`);
    for (let q = e; q && q.id !== 'app'; q = q.parentElement) if (getComputedStyle(q).clipPath !== 'none') { const c = box(q); if (b.right > c.right + 1 || b.bottom > c.bottom + 1 || b.left < c.left - 1 || b.top < c.top - 1) bad.push(`out of its paper: ${t.data}`); break; }
  }
  // not the two halves of a star: they touch, and the star is turned a little
  const buttons = [...document.querySelectorAll('#app button:not([data-v]), #app a, #app input:not([type=radio])')].filter((e) => box(e).width);
  buttons.forEach((a, i) => buttons.slice(i + 1).forEach((b) => { const x = box(a), y = box(b); if (!a.contains(b) && !b.contains(a) && Math.min(x.right, y.right) - Math.max(x.left, y.left) > 3 && Math.min(x.bottom, y.bottom) - Math.max(x.top, y.top) > 3) bad.push(`buttons on top of each other: ${a.textContent} / ${b.textContent}`); }));
  for (const e of document.querySelectorAll('#app svg, #app img')) if (box(e).left < -1 || box(e).right > W + 1) bad.push(`picture off the screen: ${e.closest('[aria-label]')?.getAttribute('aria-label') || e.parentElement.outerHTML.slice(0, 80)}`);
  if (document.documentElement.scrollWidth > W) bad.push('scrolls to the side');
  // the computer layout has fixed heights: no part may go out of its column, or over the next part
  const z = +getComputedStyle(document.documentElement).getPropertyValue('--z');
  for (const p of document.querySelectorAll('.pg, .col, .top, .slot, .act:not(.lob)')) [...p.children].filter((e) => !e.matches('[aria-hidden], .shrink') && getComputedStyle(e).position !== 'absolute').forEach((e, i, all) => {
    const b = box(e), before = all[i - 1] && box(all[i - 1]), column = getComputedStyle(p).flexDirection === 'column';
    if (b.bottom > box(p).bottom + 3 * z) bad.push(`too tall for .${p.className}: ${e.textContent.slice(0, 40)}`);
    if (before && column && !e.matches('.down') && b.top < before.bottom - 3 * z || before && column && e.matches('.down, .act') && b.top < before.bottom - 1) bad.push(`over the part before it: ${e.textContent.slice(0, 40)}`);
    if (before && !column && innerWidth >= 900 && b.left < before.right - 1) bad.push(`over the part beside it: ${e.textContent.slice(0, 40)}`);
  });
  if (R?.screen === 'game' && document.documentElement.scrollHeight > innerHeight) bad.push('a timed page scrolls');
  return bad;
}

/** Runs on the phone or computer: the pages outside a room, with the longest cases. */
function pages() {
  const name = 'mmwwmmwwmmwwmmw', me = { name, films: 12345, ratings: 10234, hearts: 2345, updatedAt: Date.parse('2026-09-23T10:00:00Z'), refreshAt: 1 };
  const job = (x) => ({ typed: name, job: { state: 'running', name, page: 123, pages: 145, films: 12345, rated: 19, ratings: 10234, hearts: 2345, ahead: 0, ...x } }), failed = (error, x) => job({ state: 'failed', error, ...x });
  const films = [["Dr. Strangelove or: How I Learned to Stop Worrying and Love the Bomb", 1964, 9, true], ['Donaudampfschifffahrtsgesellschaft', null, null, false], ['Night of the Day of the Dawn of the Son of the Bride of the Return of the Revenge of the Terror of the Attack of the Evil, Mutant, Hellbound, Flesh-Eating Living Dead', 1991, 1, true]];
  return { home: [null, {}], 'home with a profile': [me, { note: 'No room has this code', code: 'WMWMWM' }], name: [null, {}], getting: [null, job()], 'getting at the start': [null, { typed: name, job: null }], 'getting next': [null, job({ state: 'queued', ahead: 1 })], 'getting queue': [null, job({ state: 'queued', ahead: 19 })],
    ready: [null, job({ state: 'done' })], 'failed not found': [null, failed('not_found')], 'failed ratings': [null, failed('ratings')], 'failed empty': [null, failed('empty', { films: 0, rated: 0 })], 'failed blocked': [null, failed('blocked')], 'failed update': [me, { ...failed('timeout'), after: 'profile' }],
    file: [null, failed('blocked')], 'file wrong': [null, { ...failed('blocked'), bad: { state: 'invalid' } }], 'file few': [null, { ...failed('blocked'), bad: { state: 'few', counts: { ratings: 19 } } }],
    profile: [me, {}], 'profile after an update': [{ ...me, playing: true, refreshAt: Date.now() + 80_000_000 }, {}], delete: [me, {}], library: [me, { films }], closed: [me, {}], credits: [null, {}], missing: [null, {}] };
}
const quiet = (page) => page.evaluate(() => { window.missing = []; if (FRENCH) Object.setPrototypeOf(FR, new Proxy({}, { get: (_, k) => { window.missing.push(k); } })); });

for (const lang of ['en', 'fr']) for (const [width, height] of [...SIZES, ...COMPUTERS]) test(`the longest cases fit on ${width}x${height}, ${lang}`, async ({ browser }, info) => {
  const computer = width >= 900, context = await browser.newContext({ viewport: { width, height }, hasTouch: !computer, isMobile: !computer, deviceScaleFactor: 1 }); await speak(context, lang);
  const page = await context.newPage(), wrong = [];
  page.on('pageerror', (e) => wrong.push(e.message));
  await page.goto('/'); await quiet(page);
  const look = async (name) => {
    wrong.push(...(await page.evaluate(problems)).map((x) => `${name}: ${x}`));
    await page.evaluate(() => document.getAnimations().forEach((a) => { if (a.effect.getTiming().iterations !== Infinity) a.finish(); }));
    await page.screenshot({ path: info.outputPath(`${name.replace(/\W+/g, '-')}.png`), fullPage: true });
  };
  for (const name of await page.evaluate(`Object.keys((${pages})())`)) {
    await page.evaluate(`(() => { const [me, x] = (${pages})()[${JSON.stringify(name)}]; ME = me; Object.assign(S, { code: '', note: '', typed: '', job: null, bad: null, after: '', screen: ${JSON.stringify(name.split(' ')[0])} }, x); draw(true); })()`);
    await page.waitForTimeout(40); await look(name);
  }
  for (const name of await page.evaluate(`Object.keys((${states})())`)) {
    await page.evaluate(`(() => { const v = (${states})()[${JSON.stringify(name)}]; ME = { name: 'wim_wenders_fan' }; S.code = v.code; S.screen = 'room'; R = null; S.fresh = ''; take(v); })()`);
    await page.waitForTimeout(name.startsWith('reveal') ? 250 : 60); await look(name);
  }
  await page.evaluate(() => { el('net').hidden = false; }); await look('no connection');
  wrong.push(...(await page.evaluate(() => window.missing)).filter((x) => typeof x === 'string').map((x) => `no French for: ${x}`));
  expect([...new Set(wrong)]).toEqual([]);
});

for (const [width, height, lang] of [[390, 664, 'en'], [390, 664, 'fr'], [1280, 700, 'en'], [1280, 700, 'fr']]) test(`a button that stays on the page moves nothing, ${width}, ${lang}`, async ({ browser }) => {
  const context = await browser.newContext({ viewport: { width, height }, hasTouch: true, isMobile: width < 900, deviceScaleFactor: 1 }); await speak(context, lang); const page = await context.newPage(), moved = [];
  const show = (name) => page.evaluate(`(() => { const v = (${states})()[${JSON.stringify(name)}]; ME = { name: 'wim_wenders_fan' }; S.code = v.code; S.live = false; S.screen = 'room'; R = null; S.fresh = ''; take(v); document.getAnimations().forEach((a) => { if (a.effect.getTiming().iterations !== Infinity) a.finish(); }); })()`);
  const places = () => page.evaluate(() => [...document.querySelectorAll('#app h1, #app h2, #app p, #app button, #app img, #app li, #app label')].filter((e) => !e.closest('.act, .slot')).map((e) => { const b = e.getBoundingClientRect(); return [e.tagName, ...[b.left, b.top, b.width, b.height].map(Math.round)].join(); }).join('\n') + scrollY + document.documentElement.scrollHeight);
  const still = async (name, f) => { const before = await places(); await f(); await page.waitForTimeout(80); const after = (await places()).split('\n'); before.split('\n').forEach((x, i) => { if (x !== after[i]) moved.push(`${name}: ${x} > ${after[i]}`); }); };
  const tap = (s) => () => page.locator(s).first().tap();
  await page.goto('/');
  await still('no code', tap('[data-a=join]'));
  await show('lobby 1 question');
  await still('other character', () => page.evaluate(() => { const v = structuredClone(R); v.players[0].head = 5; take(v); }));
  await still('other number of questions', () => page.evaluate(() => { const v = structuredClone(R); v.count = 10; v.possible = 10; take(v); }));
  for (const [name, s] of [['question 1', 'pick:1'], ['question no poster', 'pick:2'], ['question 4', 'rate:7']]) {
    await show(name); await still(`${name}: select`, tap(`[data-a="${s}"]`)); await still(`${name}: confirm`, tap('[data-a=confirm]'));
  }
  await show('question 1');
  await still('the game is paused', () => page.evaluate(() => { const v = structuredClone(R); v.game.paused = 9000; take(v); }));
  await show('reveal 1'); await still('continue', tap('[data-a=continue]'));
  await show('end one winner'); await still('play again', () => page.evaluate(() => { const v = structuredClone(R); v.starting = true; take(v); }));
  expect(moved).toEqual([]);
});

test('the stars follow the finger, and a vote can change until it is confirmed', async ({ browser }) => {
  const page = await (await browser.newContext({ viewport: { width: 390, height: 664 }, hasTouch: true, isMobile: true, deviceScaleFactor: 1 })).newPage(), touch = await page.context().newCDPSession(page);
  const show = (name) => page.evaluate(`(() => { const v = (${states})()[${JSON.stringify(name)}]; ME = { name: 'wim_wenders_fan' }; S.code = v.code; S.live = false; S.screen = 'room'; R = null; S.fresh = ''; take(v); })()`);
  const middle = async (v) => { const b = await page.locator(`[data-v="${v}"]`).boundingBox(); return { x: b.x + b.width / 2, y: b.y + b.height / 2 }; };
  const selected = () => page.evaluate(() => G.sel.join());
  await page.goto('/'); await show('question 4');
  const seen = [], places = {}; for (let v = 1; v <= 10; v++) places[v] = await middle(v);
  await touch.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [places[2]] });
  for (const v of [3, 5, 8, 9, 6]) { await touch.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [places[v]] }); await page.waitForTimeout(50); seen.push(await selected()); }
  await touch.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
  expect(seen).toEqual(['3', '5', '8', '9', '6']);

  await show('question 1');
  for (const [i, want] of [[3, '3'], [5, '3,5'], [3, '5'], [5, '']]) { await page.locator(`[data-a="pick:${i}"]`).tap(); expect(await selected()).toBe(want); }
  await expect(page.locator('[data-a=confirm]')).toHaveText('Confirm no vote');
  await page.locator('[data-a="pick:0"]').tap(); await page.locator('[data-a=confirm]').tap();
  await expect(page.locator('[data-a="pick:3"]')).toBeDisabled(); expect(await selected()).toBe('0');
});

for (const lang of ['en', 'fr']) for (const [width, height] of [...SIZES, ...COMPUTERS]) test(`the help opens and closes on ${width}x${height}, ${lang}`, async ({ browser }, info) => {
  const computer = width >= 900, context = await browser.newContext({ viewport: { width, height }, hasTouch: !computer, isMobile: !computer, deviceScaleFactor: 1 }); await speak(context, lang);
  const page = await context.newPage(), help = page.locator('#help'), cross = help.locator('button'), open = () => page.locator('#dot')[computer ? 'click' : 'tap']();
  await page.goto('/'); await quiet(page); await open(); await expect(help).toBeVisible();
  await page.screenshot({ path: info.outputPath('help.png') });
  const inside = () => page.evaluate(() => {                       // the sheet and the cross are on the screen, and no text goes out of the sheet at the side
    const box = (e) => e.getBoundingClientRect(), sheet = box(document.querySelector('.sheet')), c = box(document.querySelector('#help button')), bad = [];
    if (sheet.left < 0 || sheet.right > innerWidth || sheet.top < 0 || sheet.bottom > innerHeight + 1) bad.push('the sheet is off the screen');
    if (c.top < sheet.top || c.right > sheet.right || c.width < 36) bad.push('the cross is off the sheet');
    for (const e of document.querySelectorAll('.sheet h2 svg, .sheet h3, .sheet p, .sheet li')) if (box(e).left < sheet.left || box(e).right > sheet.right) bad.push(e.textContent);
    if (box(document.querySelector('#help-title svg')).right > c.left) bad.push('the title is under the cross');
    return bad;
  });
  expect(await inside()).toEqual([]);
  await page.evaluate(() => { const s = document.querySelector('.sheet'); s.scrollTop = s.scrollHeight; });   // the cross stays when the text scrolls
  expect(await inside()).toEqual([]);
  await cross[computer ? 'click' : 'tap'](); await expect(help).toBeHidden();
  await open(); await page.keyboard.press('Escape'); await expect(help).toBeHidden();
});

test('a wrong address shows the 404 page, and its button opens the home page', async ({ page }) => {
  for (const path of ['/wrong', '/some/lost/page']) {
    expect((await page.goto(path)).status()).toBe(404); await expect(page.locator('h1')).toHaveAttribute('aria-label', '404');
  }
  await page.locator('#app a').click(); await expect(page.locator('#dot')).toBeVisible(); expect(new URL(page.url()).pathname).toBe('/');
});

test('the blue character moves during the import, and news from the server does not stop it', async ({ page }) => {
  await page.goto('/');
  const news = (film) => page.evaluate((n) => { Object.assign(S, { screen: 'getting', typed: 'invented', job: { state: 'running', page: 1, pages: 5, films: n } }); draw(n === 0); }, film);
  await news(0); await page.evaluate(() => { window.blue = document.querySelector('.live'); });
  const pose = () => page.evaluate(() => blue.isConnected && blue.style.transform), seen = new Set();
  for (let i = 1; i < 12; i++) { await news(i); seen.add(await pose()); await page.waitForTimeout(500); }
  expect(seen.has(false)).toBe(false); expect(seen.size).toBeGreaterThan(2);
});
