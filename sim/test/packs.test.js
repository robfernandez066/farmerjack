/* After-launch content, not in the game (src/js/04d_packs.js): off it changes nothing, on it follows the post-launch plan. */
'use strict';
const test = require('node:test');
const assert = require('node:assert');
const { Simulation } = require('../lib/sim');
const { runPlayer } = require('../lib/player');
const { loadProfile } = require('../lib/config');
const { systemsFor, parseSystems, PACKS } = require('../lib/systems');
const SAVE = require('../fixtures/saves/post-tutorial.json');

const copy = (x) => JSON.parse(JSON.stringify(x)), MIN = 60000;
function farm(on, level = 30, tune) {
  const s = new Simulation({ seed: 3, start: Date.parse(SAVE.start) + 3600000, save: Object.assign(copy(SAVE.save), { level, gold: 1e6 }), packs: on && { on, tune } });
  s.st.xp = s.api.xpFor(level); s.st.lum.planks = 500; s.st.nails = 200; s.sync();
  return s;
}
const place = (s, k) => { const sp = s.api.autoSpot(k, 25, 19), d = s.api.decoOf(k), r = s.do('actPlaceDeco', k, sp[0] - Math.round((d.w - 1) / 2), sp[1]); assert.ok(r.ok, `${k}: ${r.why}`); return s.st.deco.find((o) => o.k === k); };
const clean = (s) => { assert.deepStrictEqual(s.violations, []); assert.strictEqual(s.checkReload(), true); };
const wait = (s, min) => s.advance(min * MIN);

test('off: no new crop, good, piece or field, and the packs table is empty', () => {
  const a = farm(null).api;
  assert.deepStrictEqual(copy(a.PACK), { on: {}, ws: {}, can: {}, order: [] });
  assert.deepStrictEqual(copy(a.baseCrops()), Object.keys(a.CROPS));
  assert.strictEqual(a.EXPANSIONS.length, 6); assert.strictEqual(a.PLOT_MAX, 50);
  for (const k of ['tomato', 'sugarcane', 'sugar', 'trufbutter', 'trufloaf', 'sauce', 'choco']) assert.ok(!a.ITEM(k), k);
  assert.ok(!a.DECO.some((d) => d.pack)); assert.ok(!Object.keys(a.CREAM_R).includes('trufbutter'));
});

test('new content is never part of all or approved', () => {
  for (const k of PACKS) { assert.ok(!parseSystems('all').includes(k)); assert.ok(!parseSystems('approved').includes(k)); }
});

test('Pig Pen: whole feeds only, one truffle a pig, nothing dug while one waits, an upgrade leaves timers alone', () => {
  const s = farm(['pigs']), o = place(s, 'pigpen');
  assert.deepStrictEqual(copy(o.pigs), [0, 0]); assert.strictEqual(s.st.gold, 1e6);
  s.st.items.turnip = 5;
  assert.strictEqual(s.do('actPenFeed', o).n, 1); assert.strictEqual(s.st.items.turnip, 2);
  assert.strictEqual(s.do('actPenFeed', o).why, 'turnip');
  wait(s, 10); s.st.items.turnip = 100;
  assert.strictEqual(s.do('actPenFeed', o).n, 1);
  wait(s, 21); assert.strictEqual(s.api.penReady(o), 1);
  assert.strictEqual(s.do('actPenFeed', o).why, 'full'); // one waits, one digs
  const was = copy(o.pigs), g = s.st.gold, p = s.st.lum.planks, n = s.st.nails;
  assert.ok(s.do('actUpgrade', 'deco', o).ok);
  assert.deepStrictEqual(copy(o.pigs), [...was, 0]); assert.deepStrictEqual([g - s.st.gold, p - s.st.lum.planks, n - s.st.nails], [15000, 10, 0]);
  wait(s, 60 * 24); assert.strictEqual(s.api.penReady(o), 2);
  const xp = s.st.xp; assert.strictEqual(s.do('actPenCollect', o).n, 2); assert.strictEqual(s.st.items.truffle, 2); assert.strictEqual(s.st.xp - xp, 40);
  assert.strictEqual(s.do('actPenCollect', o).why, 'none');
  assert.ok(s.do('actUpgrade', 'deco', o).ok); assert.strictEqual(o.pigs.length, 4); assert.strictEqual(s.do('actUpgrade', 'deco', o).why, 'max');
  clean(s);
});

test('Truffle Butter and Loaf: only with the pen; raw truffles never in an order', () => {
  const s = farm(['pigs']), a = s.api; s.st.mill.built = true; s.st.barn.built = true; s.st.made.flour = 1; s.st.made.milk = 1;
  place(s, 'creamery'); place(s, 'bakery');
  assert.ok(!a.canMake('trufbutter') && !a.canMake('trufloaf'));
  place(s, 'pigpen');
  assert.ok(a.canMake('trufbutter') && a.canMake('trufloaf'));
  const seen = new Set(); for (let i = 0; i < 1500; i++) a.orderLines(a.makeOrder()).forEach((l) => seen.add(l.crop));
  assert.ok(seen.has('trufbutter') && seen.has('trufloaf')); assert.ok(!seen.has('truffle'));
  clean(s);
});

test('Field 3: 30,000 gold, 15 planks and 25 plots; reserves no tile before; past 75 plots nothing is trimmed on load', () => {
  const s = farm(['field3']), e = s.api.EXPANSIONS[6];
  while (s.st.exp < 6) assert.ok(s.do('actBuyExpansion', s.st.exp).ok);
  assert.ok(s.api.quietTile(e.c0, e.r1), 'an unbought optional field reserves its tiles');
  const g = s.st.gold, p = s.st.lum.planks, r = s.do('actBuyExpansion', 6);
  assert.ok(r.ok); assert.strictEqual(r.plots.length, 25); assert.deepStrictEqual([g - s.st.gold, p - s.st.lum.planks, s.st.nails], [30000, 15, 200]);
  assert.strictEqual(s.st.plots.length, 75); clean(s);
});

test('Field 3 is never scattered: one block beside the field, or all 25 plots wait in Build mode', () => {
  for (const full of [false, true]) {
    const s = farm(['field3']);
    while (s.st.exp < 6) assert.ok(s.do('actBuyExpansion', s.st.exp).ok);
    const e = s.api.EXPANSIONS[6];
    if (full) { for (let c = 0; c < 36; c += 3) for (let r = 0; r < 40; r += 3) if (s.api.tileFree(c, r, s.api.decoOf('birdbath'))) s.st.deco.push({ k: 'birdbath', c, r }); }
    else assert.ok(s.do('actPlaceDeco', 'birdbath', e.c0 + 2, e.r0 + 2).ok);
    const old = copy(s.st.plots.map((p) => [p.c, p.r])), r = s.do('actBuyExpansion', 6), T = r.plots.map((p) => [p.c, p.r]);
    if (full) { assert.strictEqual(T.length, 0); assert.strictEqual(s.st.plotStock, 25); }
    else {
      const x = T.map((t) => t[0]), y = T.map((t) => t[1]); assert.strictEqual(T.length, 25); assert.strictEqual(Math.max(...x) - Math.min(...x), 4); assert.strictEqual(Math.max(...y) - Math.min(...y), 4);
      assert.ok(T.some(([c, q]) => old.some(([a, b]) => Math.abs(a - c) + Math.abs(b - q) === 1)), 'the block does not touch the field');
      assert.ok(T.every(([c, q]) => !s.api.roadAt(c, q)));
    }
    assert.deepStrictEqual(s.violations.filter((v) => v.id !== 'land'), []);
  }
});

test('Cannery: two jobs in turn, a finished jar holds its slot, levels as planned', () => {
  const s = farm(['cannery']), o = place(s, 'cannery'); s.st.items.tomato = 30; s.st.items.peach = 30;
  assert.ok(s.do('actWsMake', o, 'sauce').ok); assert.ok(s.do('actWsMake', o, 'peachjar').ok); assert.ok(!s.do('actWsMake', o, 'sauce').ok);
  wait(s, 41); assert.ok(!s.do('actWsMake', o, 'sauce').ok); assert.strictEqual(s.do('actWsCollect', o).n, 1); assert.ok(s.do('actWsMake', o, 'sauce').ok);
  wait(s, 60); assert.strictEqual(s.do('actWsCollect', o).n, 1); wait(s, 60); s.do('actWsCollect', o);
  const at = [s.st.gold, s.st.lum.planks, s.st.nails]; for (let i = 0; i < 3; i++) assert.ok(s.do('actUpgrade', 'deco', o).ok);
  assert.deepStrictEqual([at[0] - s.st.gold, at[1] - s.st.lum.planks, at[2] - s.st.nails], [31000, 30, 15]);
  assert.strictEqual(s.api.wsUp(o).slots, 4); s.do('actWsMake', o, 'sauce'); assert.strictEqual(o.q[0].t - o.q[0].s, 24 * MIN);
  clean(s);
});

test('Sugar Mill frees its slot when done; the Sweet Shop needs the first sugar and follows the mill\'s level', () => {
  const s = farm(['sugar']), o = place(s, 'sugarmill'); s.st.items.sugarcane = 30;
  assert.strictEqual(s.do('actPlaceDeco', 'sweets', 5, 5).why, 'locked');
  s.do('actSugarMake', o); s.do('actSugarMake', o); assert.strictEqual(s.do('actSugarMake', o).why, 'full');
  wait(s, 31); assert.strictEqual(o.out, 3); assert.ok(s.do('actSugarMake', o).ok);
  const xp = s.st.xp; assert.strictEqual(s.do('actSugarCollect', o).n, 3); assert.strictEqual(s.st.xp - xp, 3);
  const w = place(s, 'sweets'); assert.strictEqual(s.do('actUpgrade', 'deco', w).ok, false);
  Object.assign(s.st.items, { sugar: 20, strawberry: 9, apple: 9, cocoa: 9 });
  assert.ok(s.do('actWsMake', w, 'candy').ok && s.do('actWsMake', w, 'caramel').ok && !s.do('actWsMake', w, 'choco').ok);
  assert.ok(s.do('actUpgrade', 'deco', o).ok); assert.ok(s.do('actWsMake', w, 'choco').ok);
  clean(s);
});

test('orders ask for a new crop only once it was grown or its building stands; never for sugar or a Chocolate Bar', () => {
  const s = farm(['cannery', 'sugar']), a = s.api, seen = () => { const S = new Set(); for (let i = 0; i < 1500; i++) a.orderLines(a.makeOrder()).forEach((l) => S.add(l.crop)); return S; };
  let S = seen(); for (const k of ['tomato', 'sugarcane', 'sauce', 'candy']) assert.ok(!S.has(k), k);
  place(s, 'cannery'); place(s, 'sugarmill'); s.st.made.sugar = 1; place(s, 'sweets');
  S = seen(); for (const k of ['tomato', 'sugarcane', 'sauce', 'candy']) assert.ok(S.has(k), k);
  for (const k of ['sugar', 'choco', 'peachjar', 'caramel']) assert.ok(!S.has(k), k); // no fruit trees, no greenhouse here
});

test('the new content stays out of the Ribbon Book, the Museum, Pete, offers and gifts', () => {
  const off = farm(null).api, on = farm([...PACKS]).api;
  assert.strictEqual(on.ribCount().of, off.ribCount().of);
  on.WINGS.forEach((w, i) => assert.deepStrictEqual(copy(w.l()), copy(off.WINGS[i].l())));
  assert.deepStrictEqual(copy(on.pedPool()), copy(off.pedPool())); assert.deepStrictEqual(copy(on.wagPool()), copy(off.wagPool()));
  assert.deepStrictEqual(copy(on.loginGift(0)), copy(off.loginGift(0)));
});

test('a changed test value reaches the rules, an unknown one fails', () => {
  const s = farm(['pigs'], 30, { pigs: { feed: 2 } }), o = place(s, 'pigpen'); s.st.items.turnip = 4;
  assert.strictEqual(s.do('actPenFeed', o).n, 2); clean(s);
  assert.throws(() => farm(['pigs'], 30, { pigs: { fed: 2 } }));
});

/* the regular player reaches level 27 on day 13 */
const play = (extra, o) => runPlayer({ seed: 2, profile: loadProfile('engaged-casual'), days: 14, systems: systemsFor('engaged-casual', `approved${extra}`), detail: true, ...o });
test('a player who ignores the new content has exactly the farm of today\'s game; one who uses it runs clean', { concurrency: true }, () => {
  const strip = (r) => { const x = copy(r); delete x.detail.packs; return x; };
  const base = play(''), ignores = play('', { packs: { on: [...PACKS] } }), uses = play(',pigs,field3,cannery,sugar');
  assert.ok(base.end.level >= 27); assert.deepStrictEqual(strip(ignores), strip(base));
  assert.deepStrictEqual([uses.violations, uses.reload, uses.deadlock, uses.economy.unbooked], [[], true, [], 0]);
  for (const k of ['pigpenBuilt', 'canneryBuilt', 'firstTruffle', 'sugarmillBuilt']) assert.ok(uses.milestones[k], k);
  assert.ok(uses.detail.truffle.trufbutter + uses.detail.truffle.trufloaf > 0);
});
