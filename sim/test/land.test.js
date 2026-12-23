'use strict';
/* New land (Rob, Dec 22): 8 parcels round the first farm on a gold ladder, nothing on land that is not owned, saves never move. */
const test = require('node:test');
const assert = require('node:assert');
const { postTut } = require('./helpers');
const { Simulation } = require('../lib/sim');
const { runPlayer } = require('../lib/player');
const { loadProfile } = require('../lib/config');
const { systemsFor } = require('../lib/systems');

const refused = (s, why, ...call) => { s.sync(); const b = JSON.stringify(s.st), n = s.api.DECOR.length, r = s.do(...call); assert.strictEqual(r.ok, false, call.join()); assert.strictEqual(r.why, why); assert.strictEqual(JSON.stringify(s.st), b); assert.strictEqual(s.api.DECOR.length, n); };
function farm(gold = 2e6, level = 11) { const s = postTut(); Object.assign(s.st, { level, xp: s.api.xpFor(level), gold }); s.sync(); return s; }

test('the approved numbers: 60 x 64 tiles, 8 parcels, 955,000 gold', () => {
  const { WORLD: w, LAND, LAND_COST, FARM0: f } = farm().api, area = (b) => (b.c1 - b.c0 + 1) * (b.r1 - b.r0 + 1);
  assert.deepStrictEqual([w.c1 - w.c0 + 1, w.r1 - w.r0 + 1], [60, 64]);
  assert.deepStrictEqual([...LAND_COST], [5000, 10000, 20000, 40000, 80000, 150000, 250000, 400000]);
  assert.strictEqual(LAND_COST.reduce((a, b) => a + b), 955000);
  assert.strictEqual(LAND.reduce((a, p) => a + area(p), area(f)), area(w)); // the parcels and the first farm fill the world
});

test('buying: level, neighbour rule, ladder by number owned, each once', () => {
  const s = farm(2e6, 10), a = s.api;
  refused(s, 'level', 'actBuyLand', 'n');
  Object.assign(s.st, { level: a.LAND_LV, xp: a.xpFor(a.LAND_LV) });
  refused(s, 'unknown', 'actBuyLand', 'x');
  refused(s, 'order', 'actBuyLand', 'se');
  s.st.gold = 4999;
  refused(s, 'cost', 'actBuyLand', 'e');
  s.st.gold = 955000;
  ['e', 'se', 's', 'w', 'nw', 'n', 'ne', 'sw'].forEach((id, i) => {
    const g = s.st.gold, r = s.do('actBuyLand', id);
    assert.ok(r.ok, `${id}: ${r.why}`);
    assert.strictEqual(g - s.st.gold, a.LAND_COST[i]);
    refused(s, 'owned', 'actBuyLand', id);
  });
  assert.strictEqual(s.st.gold, 0);
  assert.deepStrictEqual(s.violations, []);
});

test('a tile is free only on owned land, off the rim next to forest; new land has room for pieces, plots and buildings', () => {
  const s = farm(), a = s.api, bare = { k: '_t', nonat: 1 }, n = (b) => { let k = 0; for (let r = b.r0; r <= b.r1; r++) for (let c = b.c0; c <= b.c1; c++) if (a.tileFree(c, r, bare)) k++; return k; };
  const N = a.LAND.find((p) => p.id === 'n');
  assert.strictEqual(n(N), 0);
  refused(s, 'blocked', 'actPlaceDeco', 'bench', 10, -5);
  const before = a.DECOR.map((d) => d.id), old = n(a.FARM0);
  s.do('actBuyLand', 'n');
  assert.deepStrictEqual(a.DECOR.map((d) => d.id).slice(0, before.length), before); // the first farm's scenery stays as it was
  assert.ok(a.DECOR.length > before.length && a.DECOR.slice(before.length).every((d) => d.y < 0));
  assert.strictEqual(n(N), 34 * 10); // one tile off each side, two off the top
  assert.ok(n(a.FARM0) > old); // rows 0 and 1 are no longer the rim
  const [c, r] = a.nearTile(10, -5, (x, y) => a.tileFree(x, y, a.decoOf('bench')));
  assert.ok(r < 0 && s.do('actPlaceDeco', 'bench', c, r).ok);
  const m = a.nearTile(20, -6, (x, y) => a.bFree('home', ...a.bAt('home', x, y)));
  assert.ok(m[1] < 0 && s.do('actMoveBuilding', 'home', ...m).ok);
  const p = a.nearTile(5, -6, (x, y) => a.tileFree(x, y, a.PLOT_D));
  assert.ok(p[1] < 0 && s.do('actMovePlot', s.st.plots[0], ...p).ok);
  assert.deepStrictEqual(s.violations, []);
});

test('asking about many tiles at once gives the same answers as asking one by one', () => {
  const s = farm(), a = s.api;
  for (const id of ['n', 'nw', 'w', 'e']) s.do('actBuyLand', id);
  s.st.deco.push({ k: 'bench', c: -3, r: -3 }, { k: 'path_stone', c: -4, r: -3 });
  const b = a.landBox(), D = ['bench', 'path_stone', 'path_dirt', 'farm_pond', 'koi_pond', 'greenhouse', 'sprinkler'].map(a.decoOf).concat(a.PLOT_D, bare());
  function bare() { return { k: '_b', nonat: 1 }; }
  const all = (d) => { const o = []; for (let r = b.r0 - 1; r <= b.r1 + 1; r++) for (let c = b.c0 - 1; c <= b.c1 + 1; c++) o.push(a.tileFree(c, r, d) ? 1 : 0); return o.join(''); };
  for (const d of D) { const one = all(d); assert.ok(d.sprk || one.includes('1'), d.k); assert.strictEqual(a.manyTiles(() => all(d)), one, d.k); }
});

test('the corner of the farm next to woods stays clear until the corner parcel is bought', () => {
  const s = farm(), a = s.api, bare = { k: '_b', nonat: 1 };
  s.do('actBuyLand', 'n'); s.do('actBuyLand', 'w');
  assert.strictEqual(a.tileFree(0, 0, bare), false);
  s.do('actBuyLand', 'nw');
  assert.strictEqual(a.tileFree(0, 0, bare), true);
});

test('save and load: the same scenery, cleared and moved pieces of new land stay so', () => {
  const s = farm(), a = s.api;
  s.do('actBuyLand', 'w'); s.do('actBuyLand', 'sw');
  const [x, y] = a.DECOR.filter((d) => d.x < 0 && d.k === 'rock');
  a.natClear([x.id]); a.dropCleared();
  const at = a.nearTile(-6, 20, (c, r) => a.natFree(y, c, r));
  assert.ok(s.do('actMoveNat', y, ...at).ok);
  const t = new Simulation({ seed: 7, start: s.now, save: JSON.stringify(s.st), strict: true });
  const list = (q) => [...q.api.DECOR].map((d) => [d.id, d.x, d.y].join()).sort();
  assert.deepStrictEqual(list(t), list(s));
  assert.ok(!t.api.DECOR.some((d) => d.id === x.id));
});

test('player: buys parcels in order from spare gold, books balance', () => {
  const r = runPlayer({ seed: 1, profile: loadProfile('optimizer'), days: 8, systems: systemsFor('optimizer', 'approved,land') });
  assert.deepStrictEqual(r.violations, []);
  assert.strictEqual(r.economy.unbooked, 0);
  assert.strictEqual(r.reload, true);
  assert.ok(r.metrics.landParcels >= 2, String(r.metrics.landParcels));
  assert.strictEqual(r.economy.spent['new land'], [5000, 10000, 20000, 40000, 80000, 150000, 250000, 400000].slice(0, r.metrics.landParcels).reduce((x, y) => x + y));
});
