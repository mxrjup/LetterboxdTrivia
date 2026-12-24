// A phone for the tests: touch only, portrait, and it remembers each answer of the server. Or a computer with a mouse.
const { test, expect } = require('@playwright/test');
const { zip, fileName, players } = require('../fixtures/zip.js');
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
  me.choose = async (button, name, buffer) => { const [chooser] = await Promise.all([page.waitForEvent('filechooser'), me.tap(button)]); await chooser.setFiles({ name, mimeType: 'application/zip', buffer: Buffer.from(buffer) }); };
  me.importZip = async (player) => { await me.choose('[data-a=select]', fileName(player.name).replace(/\d{4}-.*-utc/, `${new Date().toISOString().slice(0, 16).replace(/[T:]/g, '-')}-utc`), zip(player)); await me.tap('[data-a=saved]'); };
  return me;
}

/** Each test and each run has its own copies of the invented players, because all tests use the same database. */
const RUN = Date.now().toString(36).slice(-4);
const cast = (mark) => players.map((p) => ({ ...p, name: `${p.name.slice(0, 7)}_${mark}${test.info().repeatEachIndex}${RUN}` }));

/** Four phones in one lobby. */
async function lobby(browser, mark, count = 4, kinds = []) {
  const people = cast(mark).slice(0, count), phones = await Promise.all(people.map((_, k) => phone(browser, k, kinds[k])));
  await phones[0].page.goto('/'); await phones[0].tap('[data-a=create]'); await phones[0].importZip(people[0]);
  await phones[0].until(() => R?.screen === 'lobby'); const { code } = await phones[0].state();
  await Promise.all(phones.slice(1).map(async (p, k) => { await p.page.goto(`/${code}`); await p.tap('[data-a=join]'); await p.importZip(people[k + 1]); await p.until(() => R?.screen === 'lobby'); }));
  await phones[0].until((n) => R.players.length === n, count);
  return { phones, people, code };
}
module.exports = { phone, cast, lobby, players };
