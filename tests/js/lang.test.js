const test = require('node:test'), assert = require('node:assert'), { readFileSync } = require('node:fs'), { join } = require('node:path');
const read = (k) => readFileSync(join(__dirname, `../../public/js/${k}.js`), 'utf8');
const load = (lang) => new Function('localStorage', 'document', `${read('lang')}; return { FR, _, num };`)({ lang }, { documentElement: {} });

test('each text of the screens has a French text with the same values', () => {
  const { FR } = load('en'), used = ['app', 'wide', 'ui'].flatMap((k) => [...read(k).matchAll(/_\('((?:[^'\\]|\\.)*)'/g)].map((m) => m[1]));
  assert.ok(used.length > 150);
  assert.deepEqual([...new Set(used)].filter((x) => !(x in FR)), []);
  const values = (x) => (x.match(/\{\d\}/g) || []).sort().join();
  for (const [en, fr] of Object.entries(FR)) assert.equal(values(fr), values(en), en);
});

test('English is the default, and French has its own signs', () => {
  assert.equal(load(undefined)._('YOU#rating'), 'YOU'); assert.equal(load(undefined).num(4.5), '4.5');
  const { _, num } = load('fr'); assert.equal(_('THIS FILM?'), 'CE FILM\u00a0?'); assert.equal(num(4.5), '4,5');
  assert.equal(_('{0} gave it {1}', 'a{1}b', 3), 'a{1}b a mis 3');
});
