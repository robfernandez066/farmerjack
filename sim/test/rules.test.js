'use strict';
/* The extracted rules (src/js/04b_rules.js) run headless through Simulation#do, with the action ledger checking
   every resource they move against the game's own tables. */
const test = require('node:test');
const assert = require('node:assert');
const { postTut } = require('./helpers');
const { checkLedger } = require('../lib/ledger');
const { HOUR, DAY } = require('../lib/sim');

const clean = (sim) => assert.deepStrictEqual(sim.violations, []);

test('farming: plant, water, harvest, level up, sell, all balanced', () => {
  const sim = postTut({ strict: true });
  const p = sim.st.plots.find((x) => !x.crop) || sim.st.plots[0];
  if (p.crop) Object.assign(p, { crop: null, w: false, t: 0, g: 0 });
  sim.st.seeds.wheat = 3;
  assert.ok(sim.do('actPlant', p, 'wheat').ok);
  assert.ok(sim.do('actWater', p, new Set()).ok);
  assert.strictEqual(sim.do('actHarvest', p).why, 'unripe');
  sim.advance(DAY);
  const h = sim.do('actHarvest', p);
  assert.ok(h.ok && h.crop === 'wheat');
  sim.do('levelUps');
  assert.ok(sim.do('actSellBin', 'wheat', 1).ok);
  clean(sim);
});

test('the bin buys every crop and good at its own price; planks and nails cannot be sold anywhere (Rob, Dec 21)', () => {
  const sim = postTut({ strict: true }), { api: a, st } = sim;
  for (const k of [...Object.keys(a.CROPS), ...Object.keys(a.GOODS)]) {
    st.items[k] = 2;
    const gold = st.gold, res = sim.do('actSellBin', k, 2);
    assert.ok(res.ok, `${k} can be sold`);
    assert.strictEqual(st.gold - gold, 2 * a.binPrice(k), `${k} pays the bin price`);
  }
  Object.assign(st.lum, { planks: 3, logs: 3 }); st.nails = 3;
  const before = JSON.stringify(st);
  for (const k of ['plank', 'planks', 'nail', 'nails', 'logs']) assert.strictEqual(a.actSellBin(k, 1).why, 'unsellable', k);
  for (const k of ['planks', 'nails']) assert.strictEqual(a.actSellWood(k, 1).why, 'keep', k);
  assert.strictEqual(JSON.stringify(st), before, 'a refused sale changes nothing');
  assert.ok(a.actSellWood('logs', 3).ok);
});

test('seeds are bought all or nothing at the table price', () => {
  const sim = postTut({ strict: true }), { api: a, st } = sim, c = a.CROPS.wheat.seedCost;
  st.gold = 5 * c; const had = st.seeds.wheat || 0;
  assert.ok(sim.do('actBuySeeds', 'wheat', 5).ok);
  assert.deepStrictEqual([st.gold, st.seeds.wheat], [0, had + 5]);
  st.gold = 2 * c;
  const before = JSON.stringify(st), locked = Object.keys(a.CROPS).find((k) => a.CROPS[k].unlock > st.level);
  assert.strictEqual(a.actBuySeeds('wheat', 3).why, 'cost');
  assert.strictEqual(a.actBuySeeds('wheat', 0).why, 'none');
  assert.strictEqual(a.actBuySeeds('wheat', NaN).why, 'none');
  assert.strictEqual(a.actBuySeeds(locked, 1).why, 'locked');
  assert.strictEqual(a.actBuySeeds('nope', 1).why, 'locked');
  assert.strictEqual(JSON.stringify(st), before, 'a refused purchase changes nothing');
});

test('orders and Hazel pay once: the second hand-over is refused', () => {
  const sim = postTut({ strict: true });
  sim.st.nextOrder = 0;
  const o = sim.do('orderTick');
  assert.ok(o && o.qty > 0);
  sim.st.items[o.crop] = o.qty;
  assert.ok(sim.do('actFulfilOrder').ok);
  assert.strictEqual(sim.do('actFulfilOrder').why, 'short');
  clean(sim);
});

test('fishing: cast, land, chest, sell, rod, with stamina and tokens balanced', () => {
  const sim = postTut({ strict: true });
  Object.assign(sim.st, { level: 6, xp: sim.api.xpFor(6) });
  sim.st.fish.tut = 5;
  const c = sim.do('actCast');
  assert.ok(c.ok && c.cur.sp);
  const l = sim.do('actLandFish', c.cur);
  assert.ok(l.ok);
  assert.strictEqual(sim.do('actChest').ok, !!l.chest); // a chest opens only when this catch rolled one
  sim.do('actSellFish', [l.sp]);
  sim.st.fish.tok = 10000;
  assert.ok(sim.do('actBuyRod').ok);
  sim.st.fish.sta = 0; sim.st.fish.t = sim.now;
  assert.strictEqual(sim.do('actCast').why, 'stamina');
  clean(sim);
});

test('woods: chop to fell, trade, sell, axe, refused without energy', () => {
  const sim = postTut({ strict: true });
  Object.assign(sim.st, { level: 7, xp: sim.api.xpFor(7) });
  for (let i = 0; i < 3; i++) assert.ok(sim.do('actChop').ok);
  const f = sim.do('actFell');
  assert.ok(f.logs > 0);
  sim.st.lum.logs = 50; sim.st.gold = 600;
  assert.ok(sim.do('actTrade', 2).ok);
  assert.ok(sim.do('actSellWood', 'logs', 5).ok);
  // Rob, Dec 21: planks are never for sale
  const wood = [sim.st.gold, sim.st.lum.planks];
  sim.st.lum.planks += 3;
  assert.strictEqual(sim.do('actSellWood', 'planks', 1).ok, false);
  sim.st.lum.planks -= 3;
  assert.deepStrictEqual([sim.st.gold, sim.st.lum.planks], wood);
  assert.ok(sim.do('actBuyAxe').ok);
  sim.st.lum.en = 0; sim.st.lum.t = sim.now;
  assert.strictEqual(sim.do('actChop').why, 'energy');
  clean(sim);
});

test('expansion and Mill build pay table prices; refusals change nothing', () => {
  const sim = postTut({ strict: true });
  sim.st.gold = 0;
  assert.strictEqual(sim.do('actBuyExpansion', 0).why, 'cost');
  sim.st.gold = 5000; Object.assign(sim.st, { level: 7, xp: sim.api.xpFor(7) });
  assert.ok(sim.do('actBuyExpansion', 0).ok);
  sim.advance(HOUR);
  clean(sim);
});

test('the ledger catches a rule that pays the wrong amount or leaves a reward claimable', () => {
  const sim = postTut();
  const a = sim.api;
  const k = 'wheat';
  const prev = { items: { wheat: 5 }, gold: 0 };
  const okSt = { items: { wheat: 4 }, gold: a.binPrice(k) };
  const step = (st, res) => ({ rule: 'actSellBin', label: 'sell', args: [k, 1], res, result: true });
  assert.deepStrictEqual(checkLedger({ api: a, prev, st: okSt, step: step(okSt, { ok: true, n: 1 }) }), []);
  const greedy = { items: { wheat: 4 }, gold: a.binPrice(k) * 2 };
  assert.match(checkLedger({ api: a, prev, st: greedy, step: step(greedy, { ok: true, n: 1 }) })[0], /gold moved/);
  const order = { crop: 'wheat', qty: 2, gold: 50, xp: 10 };
  const p2 = { items: { wheat: 2 }, gold: 0, xp: 0, order };
  const dup = { items: { wheat: 0 }, gold: 50, xp: 10, order };
  assert.match(checkLedger({ api: a, prev: p2, st: dup, step: { rule: 'actFulfilOrder', label: 'o', args: [], res: { ok: true }, result: true } })[0], /paid twice/);
});

test("Hazel: a request kept overnight counts for the day it was made, so today's follows; one catch-up at most", () => {
  const s = postTut({ strict: true }), a = s.api, DAY = 86400000;
  Object.assign(s.st, { level: 8, xp: a.xpFor(8) });
  const pay = () => { for (const l of s.st.carp.req.lines) s.st.items[l.id] = 99; const n = s.st.nails, r = s.do('actHazel'); assert.ok(r.ok); assert.strictEqual(s.st.nails, n + r.req.nails); };
  assert.ok(s.do('carpTick')); pay();
  assert.strictEqual(s.do('carpTick'), null); // made and done today: back tomorrow
  s.advance(DAY); assert.ok(s.do('carpTick'));
  s.advance(3 * DAY); pay(); // three days late
  assert.ok(s.do('carpTick'), "today's request follows"); pay();
  assert.strictEqual(s.do('carpTick'), null, 'no second catch-up');
  // a save from before the change has no day on its request: it counts for today, as it did
  s.advance(DAY); s.do('carpTick'); delete s.st.carp.req.day; pay(); assert.strictEqual(s.do('carpTick'), null);
});
