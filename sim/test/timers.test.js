'use strict';
/* Calmer timers (Rob, Dec 23): the values he playtested as "C2", and farms that had work running when the update arrived. */
const test = require('node:test');
const assert = require('node:assert');
const { Simulation } = require('../lib/sim');
const { postTut } = require('./helpers');

const MIN = 60000;
function farm() {
  const s = postTut(), a = s.api;
  Object.assign(s.st, { level: 20, xp: a.xpFor(20), gold: 1000 });
  Object.assign(s.st.items, { wheat: 60, milk: 20, strawberry: 20, flour: 20 });
  for (const k of ['coop', 'barn', 'mill', 'kitch']) { s.st[k].built = true; s.st[k].first = false; }
  s.sync();
  return s;
}
const plain = (x) => JSON.parse(JSON.stringify(x)); // the game's own arrays come from another realm
const clean = (s) => { assert.deepStrictEqual(s.violations, []); };

test('the approved times, in minutes', () => {
  const a = farm().api, min = (o) => Object.fromEntries(Object.entries(o).filter(([k]) => !a.EXO_R.includes(k)).map(([k, r]) => [k, r.ms / MIN]));
  assert.deepStrictEqual(min(a.RECIPES), { bread: 10, honeycake: 22.5, jam: 25, preserve: 15, custard: 20, cheese: 30, butter: 15, stew: 12.5, pie: 17.5, cornbread: 20, bpie: 30, muffin: 37.5, soap: 30 });
  assert.deepStrictEqual(min(a.CREAM_R), { cheese: 30, butter: 15 });
  assert.deepStrictEqual([a.EGG_MS, a.MILK_MS, a.FLOUR_MS].map((x) => x / MIN), [10, 15, 12.5]);
  // not part of the change
  assert.deepStrictEqual([min(a.LOOM_R), min(a.TAILOR_R)], [{ cloth: 20 }, { sweater: 30, rug: 45 }]);
  assert.deepStrictEqual(plain(a.EXO_R.map((k) => a.RECIPES[k].ms / MIN)), [10, 15, 15, 10]);
  assert.deepStrictEqual([a.WOOL_MS / MIN, a.FLOUR_FIRST_MS, a.BAKE_FIRST_MS], [20, 15000, 15000]);
});

test('a hen eats 2 and lays 2, a cow eats 4 and gives 2, the XP is per item', () => {
  const s = farm(), a = s.api, w = s.st.items.wheat, hens = s.st.coop.hens.length, cows = s.st.barn.cows.length;
  s.do('actFeedCoop'); assert.strictEqual(s.st.items.wheat, w - 2 * hens);
  s.do('actFeedBarn'); assert.strictEqual(s.st.items.wheat, w - 2 * hens - 4 * cows);
  s.advance(9 * MIN); assert.strictEqual(s.do('actCollectEggs').why, 'none');
  s.advance(6 * MIN + 1000);
  const e = s.do('actCollectEggs'), m = s.do('actCollectMilk');
  assert.strictEqual(e.n, 2 * hens); assert.strictEqual(e.xp, a.GOODS.egg.xp * 2 * hens); assert.strictEqual(m.milk, 2 * cows);
  clean(s);
});

test('too little wheat: nobody eats half a meal, and the menu, the Book and Make again agree', () => {
  const s = farm(), a = s.api;
  for (const [wheat, hens, cows] of [[0, 0, 0], [1, 0, 0], [2, 1, 0], [3, 1, 0], [5, 2, 1]]) {
    for (const [k, rule, n] of [['coop', 'actFeedCoop', hens], ['barn', 'actFeedBarn', cows]]) {
      const t = farm(); t.st.items.wheat = wheat; t.sync();
      assert.strictEqual(t.api.prodState(k).again.ok, n > 0, `${k} with ${wheat} wheat`);
      const r = t.do(rule); assert.deepStrictEqual(n ? r.n : r.why, n || 'wheat');
      clean(t);
    }
  }
  assert.ok(a.HEN_FEED > 1);
});

test('a farm with work running at the update: end times stay, nothing is lost, new batches take the new time', () => {
  const s = farm(), t0 = s.now, st = JSON.parse(JSON.stringify(s.st));
  // what the old game had started: 1-wheat hens (4 min), 2-wheat cows (6 min), flour (5 min), jam (10 min), and marks of the test version
  st.coop.hens = st.coop.hens.map(() => t0 + 2 * MIN); st.barn.cows = st.barn.cows.map(() => t0 + 3 * MIN);
  st.mill.q = [t0 + MIN, t0 + 6 * MIN]; st.kitch.q = [{ r: 'jam', e: t0 + 4 * MIN }, { r: 'jam', e: t0 + 14 * MIN }];
  st.coop.out = 1; st.calm = 1; st.coop.x2 = { 0: 1 }; st.barn.x2 = { 1: 1 };
  const u = new Simulation({ seed: 1, start: t0, save: st }), hens = st.coop.hens.length, cows = st.barn.cows.length;
  assert.deepStrictEqual(plain([u.st.coop.hens, u.st.barn.cows, u.st.mill.q, u.st.kitch.q]), [st.coop.hens, st.barn.cows, st.mill.q, st.kitch.q]);
  assert.ok(u.do('actBake').ok); assert.strictEqual(u.st.mill.q[2] - st.mill.q[1], 12.5 * MIN);
  u.advance(5 * MIN);
  assert.strictEqual(u.do('actCollectEggs').n, 1 + 2 * hens); assert.strictEqual(u.do('actCollectMilk').milk, 2 * cows);
  assert.strictEqual(u.st.mill.out, u.api.FLOUR_N); assert.strictEqual(u.st.kitch.out.jam, 1);
  u.advance(10 * MIN); assert.strictEqual(u.st.kitch.out.jam, 2); assert.strictEqual(u.st.mill.out, 2 * u.api.FLOUR_N);
  clean(u);
});

test('the Book counts goods, and the Recipe Book shows the time a batch really takes', () => {
  const s = farm(), a = s.api, sum = (k) => a.prodState(k).jobs.reduce((n, j) => n + (j[2] || 1), 0);
  s.st.kitch.lv = 3; s.sync();
  s.do('actFeedCoop'); s.do('actFeedBarn'); s.do('actBake'); s.do('actBake'); s.do('actCook', 'jam');
  const want = { coop: sum('coop'), barn: sum('barn'), mill: sum('mill') };
  assert.strictEqual(s.st.kitch.q[0].e - s.now, a.bookInfo(a.BOOK.find((e) => e.r === 'jam')).ms); assert.strictEqual(s.st.kitch.q[0].e - s.now, 15 * MIN);
  s.advance(60 * MIN);
  for (const k of Object.keys(want)) assert.strictEqual(plain(a.prodState(k).done).reduce((n, d) => n + d[1], 0), want[k], k);
  clean(s);
});

test('the welcome-back count matches what is collected', () => {
  const s = farm(), t0 = s.now; s.do('actFeedCoop'); s.do('actFeedBarn'); const save = JSON.parse(JSON.stringify(s.st));
  const t = new Simulation({ seed: 1, start: t0 + 90 * MIN, save }), rows = t.api.makeRecap(t0).rows, n = (i) => rows.find((x) => x.ico === i).n;
  const egg = n('item_egg'), milk = n('item_milk');
  assert.strictEqual(egg, 2 * save.coop.hens.length); assert.strictEqual(milk, 2 * save.barn.cows.length);
  assert.strictEqual(t.do('actCollectEggs').n, egg); assert.strictEqual(t.do('actCollectMilk').milk, milk);
});

test('welcome-back also lists finished bread, cheese, cloth and wool, and only what is finished', () => {
  const s = farm(), t0 = s.now, st = JSON.parse(JSON.stringify(s.st)), q = (k, m) => ({ k, s: t0, t: t0 + m * MIN });
  st.deco.push({ k: 'bakery', c: 3, r: 18, f1: 1, q: [q('bread', 10), q('bread', 20), q('pie', 200)] }, { k: 'creamery', c: 6, r: 18, q: [q('cheese', 30)] }, { k: 'loom', c: 9, r: 18, q: [q('cloth', 10)] }, { k: 'tailor', c: 12, r: 18, q: [q('rug', 10), q('sweater', 200)] });
  st.barn.sheep = [t0 + 10 * MIN, t0 + 200 * MIN]; st.barn.wool = 1;
  const t = new Simulation({ seed: 1, start: t0 + 60 * MIN, save: st }), got = Object.fromEntries(plain(t.api.makeRecap(t0).rows).map((r) => [r.ico, r.n]));
  assert.deepStrictEqual([got.item_bread, got.item_cheese, got.item_cloth, got.item_wool, got.item_rug, got.item_pie], [2, 1, 1, 1 + s.api.WOOL_N, 1, undefined]);
});
