/* The farm tops out at 50 plots (Rob, Dec 23): the last expansion gives 4, and a farm that has 52 gives 2 back when it loads. */
'use strict';
const test = require('node:test');
const assert = require('node:assert');
const { Simulation } = require('../lib/sim');
const SAVE = require('../fixtures/saves/post-tutorial.json');

const copy = (x) => JSON.parse(JSON.stringify(x));
const START = Date.parse(SAVE.start) + 3600000;
const plot = (c, r, set) => Object.assign({ c, r, crop: null, w: false, t: 0 }, set);
const block = (c0, r0, c1, r1) => { const L = []; for (let r = r0; r <= r1; r++) for (let c = c0; c <= c1; c++) L.push(plot(c, r)); return L; };
/* every plot of the farm as it was with 6 plots in the last expansion */
const old52 = () => [...block(14, 17, 22, 20), ...block(14, 24, 21, 25)];
const load = (set) => new Simulation({ seed: 3, start: START, save: Object.assign(copy(SAVE.save), { level: 20, gold: 5000, grass: 1, exp: 6 }, set) });
const at = (L) => copy(L).map((p) => `${p.c},${p.r}`).sort();
const total = (st) => st.plots.length + (st.bag || []).length + (st.plotStock || 0);
const clean = (s) => { s.sync(); assert.deepStrictEqual(s.violations, []); assert.strictEqual(s.checkReload(), true); };
/* two 5x5 fields with a sprinkler in the middle of each */
const fields = () => [...block(14, 17, 18, 21), ...block(20, 17, 24, 21)];
const two = [{ k: 'sprinkler', c: 16, r: 19 }, { k: 'sprinkler', c: 22, r: 19 }];

test('every expansion bought gives 50 plots, two sprinkler fields', () => {
  const s = new Simulation({ seed: 3, start: START, save: Object.assign(copy(SAVE.save), { level: 20, gold: 1e6, grass: 1 }) }), a = s.api;
  s.st.xp = a.xpFor(20); s.st.lum.planks = 50; s.sync();
  assert.strictEqual(a.PLOT_MAX, 2 * (2 * a.SPRK_R + 1) ** 2);
  let r; while (s.st.exp < a.EXPANSIONS.length) { const g = s.st.gold; r = s.do('actBuyExpansion', s.st.exp); assert.ok(r.ok); assert.strictEqual(g - s.st.gold, a.EXPANSIONS[r.i].cost); }
  assert.deepStrictEqual([r.plots.length, r.seeds, r.cost, r.planks, s.st.plots.length], [4, 4, 1000, 8, a.PLOT_MAX]);
  clean(s);
});

test('two lined-up sprinklers: exactly the 2 plots left over go, wherever they stand in the list', () => {
  for (const spare of [[plot(26, 28), plot(30, 30)], [plot(19, 17), plot(19, 18)]]) {
    for (const L of [[...spare, ...fields()], [...fields(), ...spare]]) {
      const s = load({ plots: copy(L), deco: copy(two) });
      assert.deepStrictEqual(at(s.st.plots), at(fields()));
      clean(s);
    }
  }
});

test('no sprinkler: the end of the last field goes, as on a new farm; nothing else moves', () => {
  const s = load({ plots: old52(), deco: [] });
  assert.deepStrictEqual(copy(s.st.plots), old52().filter((p) => !(p.c === 21 && p.r > 20)));
  clean(s);
});

test('a crop on a removed plot is kept: ripe to the inventory, golden pays, unripe gives the seed back', () => {
  const sp = [plot(26, 28, { crop: 'carrot', w: true, t: START - 864e5, g: 1 }), plot(30, 30, { crop: 'wheat', w: true, t: START - 1000 })];
  const save = copy(SAVE.save), s = load({ plots: [...fields(), ...sp], deco: copy(two) });
  assert.strictEqual(s.st.items.carrot, (save.items.carrot || 0) + 1);
  assert.strictEqual(s.st.seeds.wheat, (save.seeds.wheat || 0) + 1);
  assert.strictEqual(s.st.items.wheat, save.items.wheat || 0);
  assert.strictEqual(s.st.gold, 5000 + s.api.goldenPay('carrot'));
  clean(s);
});

test('stored plots go after the loose ones and before the covered ones, empty ones first', () => {
  let s = load({ plots: fields(), deco: copy(two), plotStock: 2 });
  assert.deepStrictEqual([s.st.plots.length, s.st.plotStock], [50, 0]); clean(s);
  s = load({ plots: fields(), deco: copy(two), bag: [plot(1, 1, { crop: 'wheat', w: true, t: START - 1000 }), plot(2, 1), plot(3, 1)], });
  assert.strictEqual(total(s.st), 50);
  assert.deepStrictEqual([s.st.plots.length, s.st.bag.length], [50, 0]);
  s = load({ plots: [...fields().slice(0, 49), plot(30, 30)], deco: copy(two), bag: [plot(1, 1, { crop: 'wheat', w: true, t: START - 1000 }), plot(2, 1)] });
  assert.deepStrictEqual([s.st.plots.length, copy(s.st.bag).map((p) => p.crop)], [49, ['wheat']]);
});

test('every plot covered: empty ones go before planted ones, never one under a sprinkler', () => {
  const four = [[16, 19], [20, 19], [16, 24], [20, 24]].map(([c, r]) => ({ k: 'sprinkler', c, r }));
  const L = old52().map((p) => (four.some((o) => o.c === p.c && o.r === p.r) || (p.c === 14 && p.r < 19) ? p : Object.assign(p, { crop: 'wheat', w: true, t: START - 1000 })));
  const s = load({ plots: L, deco: copy(four) });
  assert.deepStrictEqual(at(s.st.plots), at(L.filter((p) => !(p.c === 14 && p.r < 19))));
  assert.strictEqual(s.st.plots.filter((p) => p.crop).length, 46);
  clean(s);
});

test('a farm still growing, or at 50, loads unchanged', () => {
  for (const set of [{ plots: old52().slice(0, 50) }, { plots: old52().slice(0, 46), exp: 5 }]) { const s = load({ deco: [], ...set }); assert.deepStrictEqual(copy(s.st.plots), set.plots); }
});
