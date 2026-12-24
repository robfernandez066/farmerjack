/* Where an expansion's plots land when something stands on their usual tiles (Rob, Dec 23): the whole block together beside the field, never scattered. */
'use strict';
const test = require('node:test');
const assert = require('node:assert');
const { Simulation } = require('../lib/sim');
const SAVE = require('../fixtures/saves/post-tutorial.json');

const copy = (x) => JSON.parse(JSON.stringify(x));
/* a young farm with its road, at level 20 so every expansion can be bought */
function farm() {
  const s = new Simulation({ seed: 3, start: Date.parse(SAVE.start) + 3600000, save: Object.assign(copy(SAVE.save), { level: 20, gold: 1e6, grass: 0 }) });
  s.st.xp = s.api.xpFor(20); s.st.lum.planks = 50; s.api.applyBpos(); s.sync();
  return s;
}
/* buys up to `to` expansions; each one must land where the plan (the weeds and the sign) said */
function buy(s, to) {
  const got = [];
  while (s.st.exp < to) {
    const plan = copy(s.api.landPlan()), r = s.do('actBuyExpansion', s.st.exp);
    assert.ok(r.ok);
    assert.deepStrictEqual(copy(r.plots.map((p) => [p.c, p.r])), plan[0].tiles);
    if (got.next) assert.deepStrictEqual(plan[0], got.next, 'the plan for a later expansion changed after buying the one before');
    got.next = plan[1]; got.push(plan[0].tiles);
  }
  return got;
}
const box = (L) => [Math.min(...L.map((t) => t[0])), Math.min(...L.map((t) => t[1])), Math.max(...L.map((t) => t[0])), Math.max(...L.map((t) => t[1]))];
const usual = (e) => [e.c0, e.r0, e.c1, e.r1];
const done = (s) => { assert.strictEqual(s.st.plots.length + (s.st.plotStock || 0), s.api.PLOT_MAX); assert.deepStrictEqual(s.violations, []); assert.strictEqual(s.checkReload(), true); };

test('nothing in the way: every expansion lands on its usual tiles', () => {
  const s = farm(), from = s.st.exp, got = buy(s, 6);
  got.forEach((L, i) => assert.deepStrictEqual(box(L), copy(usual(s.api.EXPANSIONS[from + i]))));
  done(s);
});

test('the order stand on the left tiles (Rob\'s farm): the block goes to the other side, and the field stays one rectangle', () => {
  const s = farm();
  buy(s, 2);
  assert.ok(s.do('actMoveBuilding', 'stand', 14, 17).ok);
  const got = buy(s, 6);
  assert.deepStrictEqual(got.slice(0, 2).map(box), [[21, 17, 22, 20], [23, 17, 24, 20]]);
  assert.deepStrictEqual(got.slice(2).map(box), copy(s.api.EXPANSIONS.slice(4).map(usual)));
  got.flat().forEach(([c, r]) => assert.ok(!s.api.roadAt(c, r)));
  done(s);
});

test('the plan follows what the player moves, and changes nothing on the farm', () => {
  const s = farm(), a = s.api;
  buy(s, 2);
  const b = JSON.stringify(s.st), first = () => box(copy(a.landPlan()[0].tiles));
  assert.deepStrictEqual(first(), [14, 17, 15, 20]);
  assert.strictEqual(JSON.stringify(s.st), b);
  const put = s.do('actPlaceDeco', 'bench', 14, 20);
  assert.ok(put.ok, put.why);
  assert.deepStrictEqual(first(), [21, 17, 22, 20]);
  assert.ok(s.do('actRemoveDeco', s.st.deco.find((o) => o.k === 'bench')).ok);
  assert.deepStrictEqual(first(), [14, 17, 15, 20]);
});

test('a crowded farm with no room for a whole block: no plot is lost, and they join the field where they can', () => {
  const s = farm(), a = s.api;
  buy(s, 2);
  for (let r = 0; r < 40; r++) for (let c = 0; c < 36; c++) if ((c + r * 2) % 5 === 0 || c % 3 === 0) s.do('actPlaceDeco', 'bench', c, r);
  buy(s, 6);
  assert.strictEqual(new Set(s.st.plots.map((p) => `${p.c},${p.r}`)).size, a.PLOT_MAX);
  done(s);
});

test('no free tile at all: the plots wait in Build mode', () => {
  const s = farm(), a = s.api;
  buy(s, 2);
  for (let r = 0; r < 40; r++) for (let c = 0; c < 36; c++) if (a.tileFree(c, r, a.PLOT_D)) s.st.deco.push({ k: 'bench', c, r });
  s.sync(); s.violations.length = 0;
  const n = s.st.plots.length, r = s.do('actBuyExpansion', 2);
  assert.deepStrictEqual([r.ok, r.plots.length, s.st.plots.length, s.st.plotStock], [true, 0, n, 8]);
});
