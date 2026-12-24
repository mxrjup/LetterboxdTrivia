// A phone for the tests: touch only, portrait, and it remembers each answer of the server. Or a computer with a mouse.
const { test, expect } = require('@playwright/test');
const players = require('../fixtures/players.json');
const SIZES = [[390, 664], [375, 553], [412, 785], [360, 640]];   // iPhone 14, iPhone SE, Pixel 7, small Android
const COMPUTERS = [[1440, 780], [1280, 595], [1920, 950], [1024, 640]];

async function phone(browser, k = 0, { computer = false, lang } = {}) {
  const [width, height] = (computer ? COMPUTERS : SIZES)[k % 4], context = await browser.newContext({ viewport: { width, height }, hasTouch: !computer, isMobile: !computer, deviceScaleFactor: 1 });
  if (lang) await context.addInitScript((x) => { localStorage.lang = x; }, lang);
  const page = await context.newPage(), me = { page, context, messages: [], errors: [] };
  page.on('pageerror', (e) => me.errors.push(e.message));
  page.on('response', async (r) => { if (r.url().includes('/api/')) me.messages.push(await r.text().catch(() => '')); });
  me.tap = (s) => page.locator(s).first()[computer ? 'click' : 'tap']({ timeout: 15_000 });
  me.sees = async (text, timeout = 15_000) => expect(page.locator('#app')).toContainText(await page.evaluate((x) => _(x), text), { timeout });   // in the language of this phone
  me.state = () => page.evaluate(() => R && { ...R, sel: G?.sel, conf: G?.conf, names: L.map((p) => p.name) });
  me.until = (f, arg, timeout = 45_000) => page.waitForFunction(f, arg, { timeout, polling: 50 });
  me.type = async (name) => { await page.locator('#user').fill(name); await me.tap('[data-a=films]'); };
  me.importFilms = async ({ name }) => { await me.type(name); await me.tap('[data-a=mine]'); };   // the worker is in stub.js
  return me;
}

/** Each test and each run has its own copies of the invented players, because all tests use the same database. */
const RUN = Date.now().toString(36).slice(-4);
const cast = (mark) => players.map((p) => ({ ...p, name: `${p.name.slice(0, 7)}_${mark}${test.info().repeatEachIndex}${RUN}` }));

/** The same import without a screen: http is the request object of a browser context. */
async function importFilms(http, name) {
  await http.post('/api/imports', { data: { name } });
  await expect.poll(async () => (await (await http.get(`/api/imports/${name}`)).json()).state, { timeout: 30_000 }).toBe('done');
  await http.post('/api/login', { data: { name } });
}

/** Four phones in one lobby. */
async function lobby(browser, mark, count = 4, kinds = []) {
  const people = cast(mark).slice(0, count), phones = await Promise.all(people.map((_, k) => phone(browser, k, kinds[k])));
  await phones[0].page.goto('/'); await phones[0].tap('[data-a=create]'); await phones[0].importFilms(people[0]);
  await phones[0].until(() => R?.screen === 'lobby'); const { code } = await phones[0].state();
  await Promise.all(phones.slice(1).map(async (p, k) => { await p.page.goto(`/${code}`); await p.tap('[data-a=join]'); await p.importFilms(people[k + 1]); await p.until(() => R?.screen === 'lobby'); }));
  await phones[0].until((n) => R.players.length === n, count);
  return { phones, people, code };
}
module.exports = { phone, cast, lobby, importFilms, RUN };
