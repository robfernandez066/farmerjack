'use strict';
/* Free placement (Rob, Dec 21): any tile, sprinklers on plots with rising prices, moving and storing plots, and
   nothing in Build mode that can earn gold or lose a plot. Every call goes through Simulation#do, so the ledger and
   the invariants (free-placement, plots-kept) check each step too. */
const test = require('node:test');
const assert = require('node:assert');
const { Simulation } = require('../lib/sim');
const { createStreams } = require('../lib/rng');
const { leafDiff } = require('../lib/diff');
const SAVE = require('../fixtures/saves/post-tutorial.json');

const COSTS = [1500, 3000, 6000, 12000, 20000]; // Rob, Dec 21
const copy = (x) => JSON.parse(JSON.stringify(x));
function farm(set = {}, land = 6) {
  const save = Object.assign(copy(SAVE.save), { level: 20, gold: 200000, grass: 1 }, set);
  const s = new Simulation({ seed: 3, start: Date.parse(SAVE.start) + 3600000, save });
  s.st.xp = Math.max(s.st.xp, s.api.xpFor(s.st.level));
  for (let i = s.st.exp; i < land; i++) s.api.expandLand();
  s.sync();
  return s;
}
const near = (o, p, R) => Math.abs(o.c - p.c) <= R && Math.abs(o.r - p.r) <= R;
const refused = (s, why, ...call) => { s.sync(); const b = JSON.stringify(s.st), r = s.do(...call); assert.strictEqual(r.ok, false, call[0]); assert.strictEqual(r.why, why); assert.strictEqual(JSON.stringify(s.st), b); };

test('sprinklers: price steps, no planks, no max, and 4 water the whole farm where Build mode suggests them', () => {
  const s = farm(), a = s.api;
  s.st.lum.planks = 0;
  assert.strictEqual(s.st.plots.length, 50);
  for (let i = 0; i < 7; i++) {
    if (i === 4) {
      const sp = s.st.deco.filter((o) => o.k === 'sprinkler');
      assert.strictEqual(s.st.plots.filter((p) => !sp.some((o) => near(o, p, a.SPRK_R))).length, 0, 'plots left dry by 4 sprinklers');
    }
    const g = s.st.gold, [c, r] = a.autoSpot('sprinkler', 18, 20);
    assert.ok(s.do('actPlaceDeco', 'sprinkler', c, r).ok);
    assert.strictEqual(g - s.st.gold, COSTS[Math.min(i, 4)]);
  }
});

test('sprinklers: plots only, one each, 5x5, the crop under it is lost and the plot cannot be planted', () => {
  const s = farm(), a = s.api;
  refused(s, 'blocked', 'actPlaceDeco', 'sprinkler', 18, 22);
  s.st.seeds.wheat = 60;
  for (const p of s.st.plots) s.do('actPlant', p, 'wheat');
  const seeds = s.st.seeds.wheat, p = s.st.plots.find((q) => q.c === 18 && q.r === 18);
  assert.strictEqual(s.do('actPlaceDeco', 'sprinkler', 18, 18).lost, 'wheat');
  assert.strictEqual(p.crop, null);
  assert.strictEqual(s.st.seeds.wheat, seeds, 'the seed must not come back');
  refused(s, 'busy', 'actPlant', p, 'wheat');
  refused(s, 'blocked', 'actPlaceDeco', 'sprinkler', 18, 18);
  s.do('actSprinkle');
  for (const q of s.st.plots) if (q !== p) assert.strictEqual(q.w, near(q, p, 2), `plot ${q.c},${q.r}`);
  assert.strictEqual(a.plotMode(p), null);
});

test('prices: beehives and fruit trees each have their own rising ladder, compost is flat, none takes planks', () => {
  const s = farm({ level: 20 }); // farm() leaves plenty of gold
  s.st.lum.planks = 0;
  const buy = (k) => { const [c, r] = s.api.autoSpot(k, 18, 22), g = s.st.gold; assert.ok(s.do('actPlaceDeco', k, c, r).ok); return g - s.st.gold; };
  assert.deepStrictEqual([1, 2, 3, 4, 5, 6].map(() => buy('beehive')), [...COSTS, 20000]);
  assert.deepStrictEqual(['tree_apple', 'tree_peach', 'tree_peach', 'tree_apple', 'tree_peach', 'tree_apple'].map(buy), [...COSTS, 20000]);
  assert.deepStrictEqual(['compost', 'compost'].map(buy), [1500, 1500]);
  assert.strictEqual(s.api.decoCost(s.api.decoOf('sprinkler')), 1500);
  assert.ok(s.do('actRemoveDeco', s.st.deco.find((o) => o.k === 'beehive')).ok);
  assert.strictEqual(s.api.decoCost(s.api.decoOf('beehive')), 20000, 'one in storage still counts');
  assert.strictEqual(buy('beehive'), 0);
});

test('buying, storing, placing, moving and undoing in any order: gold only comes back for what was really paid', () => {
  const KS = ['beehive', 'tree_apple', 'tree_peach', 'compost', 'sprinkler', 'bench', 'path_gravel'];
  for (let run = 0; run < 60; run++) {
    const R = createStreams(`ladders:${run}`).gameplay.random, s = farm({ level: 20, deco: [{ k: 'beehive', c: 14, r: 22 }] }), g0 = s.st.gold, p0 = s.st.lum.planks, undo = [], paid = new Map();
    for (let i = 0; i < 80; i++) {
      const dc = s.st.deco, x = R();
      if (x < 0.45) { const k = KS[Math.floor(R() * KS.length)], at = s.api.autoSpot(k, 18, 22), r = at && s.do('actPlaceDeco', k, ...at); if (r && r.ok) { undo.push(['actUnplaceDeco', r]); if (!r.from) paid.set(r.o, r.cost); } }
      else if (x < 0.7 && dc.length) undo.push(['actRestoreDeco', s.do('actRemoveDeco', dc[Math.floor(R() * dc.length)])]);
      else if (x < 0.8 && dc.length) { const at = s.api.autoSpot('bench', 18, 28); if (at) s.do('actMoveDeco', dc[Math.floor(R() * dc.length)], ...at); }
      else if (undo.length) { const u = undo.splice(R() < 0.5 ? undo.length - 1 : Math.floor(R() * undo.length), 1)[0], r = s.do(...u); if (r.ok && u[0] === 'actUnplaceDeco' && !u[1].from) paid.delete(u[1].o); }
      assert.strictEqual(s.st.gold, g0 - [...paid.values()].reduce((a, b) => a + b, 0), `run ${run}, step ${i}`);
      assert.deepStrictEqual(new Set(s.st.deco.concat(s.st.store || [])).size, paid.size + 1);
    }
    assert.strictEqual(s.st.lum.planks, p0);
  }
});

test('nothing stops in storage: a hive fills, a tree grows, greenhouse beds and plots ripen, the Mill grinds', () => {
  const s = farm(), a = s.api, st = s.st, hive = { k: 'beehive', c: 14, r: 26, h: 1, t: a.now() }, tree = { k: 'tree_apple', c: 16, r: 26, p: a.now(), f: a.now() }, p = st.plots[0];
  const spot = a.autoSpot('greenhouse', 4, 30), gh = { k: 'greenhouse', c: spot[0], r: spot[1], s: [{ k: 'coffee', t: a.now(), m: 1 }, null, null] };
  hive.c = 18; tree.c = 20; hive.r = tree.r = 22;
  st.deco = [hive, tree, gh]; st.level = 20; st.seeds.wheat = 1;
  Object.assign(st.mill, { built: true, q: [a.now() + 60000], out: 0 });
  s.sync();
  assert.ok(s.do('actPlant', p, 'wheat').ok); s.do('actWater', p);
  const all = s.do('actRemoveType', 'all');
  assert.ok(all.ok);
  assert.deepStrictEqual([st.deco.length, st.plots.length, a.bList().length], [0, 0, 0]);
  s.advance(100 * 3600000);
  assert.ok(s.do('actPutBack').ok);
  a.hiveSync();
  assert.strictEqual(hive.h, a.HIVE_CAP);
  assert.strictEqual(a.ftStage(tree), 3);
  assert.strictEqual(a.ghReady(gh), 1);
  assert.strictEqual(a.plotStage(p, a.now()), 3);
  assert.deepStrictEqual([hive.c, hive.r, tree.c, gh.c, gh.r, p.crop, st.mill.q.length, st.mill.out > 0], [18, 22, 20, ...copy(spot), 'wheat', 0, true]);
});

test('old saves: what old pieces cost is forgotten, and loading changes nothing else', () => {
  const s = farm({ oldPaid: { sprk: [500] }, sprkLg: 1, deco: [{ k: 'sprinkler', c: 16, r: 17 }] }, 0);
  assert.ok(!('oldPaid' in s.st) && !('sprkLg' in s.st));
  assert.strictEqual(s.st.lum.planks, SAVE.save.lum.planks);
});

/* Leaving Build mode and Put back (Rob, Dec 23): "you cant leave the build mode or layout mode until all mandatory buildings have been placed... Everything except decorations and roads" */
const where = (s) => copy([s.api.bList().sort(), s.st.plots.map((p) => [p.c, p.r]).sort(), s.st.deco.filter((o) => s.api.isBuild(s.api.decoOf(o.k))).map((o) => [o.k, o.c, o.r]).sort()]);
test('Build mode closes with decorations and roads in storage, but not with anything else', () => {
  for (const [k, must] of [['bench', 0], ['path_gravel', 0], ['beehive', 1], ['tree_apple', 1], ['compost', 1]]) {
    const s = farm({ deco: [{ k, c: 18, r: 22 }] }), rc = s.do('actRemoveDeco', s.st.deco[0]);
    if (!must) { assert.ok(s.do('actBuildDone').ok, k); continue; }
    refused(s, 'waiting', 'actBuildDone');
    assert.ok(s.do('actRestoreDeco', rc).ok);
    assert.ok(s.do('actBuildDone').ok);
    assert.ok(!('lay0' in s.st) && !s.st.plots.some((p) => 'at0' in p) && !s.st.deco.some((o) => 'at0' in o), 'the noted layout is gone');
  }
  const s = farm({ deco: [] }), a = s.api;
  s.do('actStorePlot', s.st.plots[0]);
  refused(s, 'waiting', 'actBuildDone');
  assert.ok(s.do('actPlacePlot', 18, 22).ok);
  for (const [k, x, y] of a.bList().slice()) {
    const rc = s.do('actStoreBuilding', k);
    assert.ok(rc.ok, k);
    refused(s, 'waiting', 'actBuildDone');
    refused(s, 'unbuilt', 'actStoreBuilding', k);
    refused(s, 'unbuilt', 'actMoveBuilding', k, 5, 5);
    const back = s.do('actPlaceBuilding', k, x, y);
    assert.ok(back.ok, `${k} ${back.why}`);
    assert.ok(s.do('actUnplaceBuilding', back).ok);
    assert.ok(s.do('actPlaceBuilding', k, x, y).ok);
    assert.ok(s.do('actBuildDone').ok);
  }
  refused(s, 'built', 'actPlaceBuilding', 'home', 100, 100);
});

test('Put back: every piece returns to its own tile, or the nearest free one when something stands there', () => {
  const s = farm({ deco: [{ k: 'beehive', c: 18, r: 22 }, { k: 'bench', c: 20, r: 22 }] }), a = s.api;
  s.st.mill.built = true; s.sync();
  const was = where(s), all = s.do('actRemoveType', 'all');
  const back = s.do('actPutBack');
  assert.deepStrictEqual([back.how, back.left], ['own', 0]);
  assert.deepStrictEqual(where(s), was);
  assert.ok(s.do('actLayBack', back.snap).ok); // Undo of Put back, then of the removal
  assert.strictEqual(s.st.plots.length, 0);
  assert.ok(s.do('actLayBack', all.snap).ok);
  assert.deepStrictEqual(where(s), was);
  assert.strictEqual(s.st.deco.length, 2);
  refused(s, 'none', 'actLayBack', all.snap);
  refused(s, 'none', 'actPutBack');
  const hive = s.st.deco[0];
  assert.ok(s.do('actRemoveDeco', hive).ok);
  assert.ok(s.do('actPlaceDeco', 'bench', 18, 22).ok);
  assert.strictEqual(s.do('actPutBack').how, 'near');
  assert.ok(a.decoOf(hive.k) && (hive.c !== 18 || hive.r !== 22));
});

test('Put back never fails: a farm covered in roads and decorations, moved trees, plots laid across the old places, and pieces bought since', () => {
  const how = {};
  for (let run = 0; run < 40; run++) {
    const R = createStreams(`putback:${run}`).gameplay.random, s = farm({ gold: 5000000, level: 24 }, 6), a = s.api, st = s.st, pick = (l) => l[Math.floor(R() * l.length)], xy = () => [Math.floor(R() * 36), Math.floor(R() * 40)];
    a.planDecor();
    st.town = st.town || {}; for (const k of ['mill', 'coop', 'barn', 'kitch']) { const at = a.autoSpot(k, ...xy()); if (at) s.do('actPlaceBuilding', k, ...a.bAt(k, ...at)); }
    for (const k of ['greenhouse', 'museum', 'loom', 'creamery', 'beehive', 'tree_apple', 'compost', 'sprinkler', 'sprinkler']) { const at = a.autoSpot(k, ...xy()), w = a.decoOf(k).w; if (at) s.do('actPlaceDeco', k, at[0] - (w ? Math.round((w - 1) / 2) : 0), at[1]); }
    s.st.seeds.wheat = 50; st.plots.slice(0, 20).forEach((p) => s.do('actPlant', p, 'wheat'));
    const t = pick(['all', 'bld', 'plot', 'farm']), gone = s.do('actRemoveType', t);
    assert.ok(gone.ok);
    /* fill the room they left */
    for (let i = 0; i < 25; i++) {
      const x = R();
      if (x < 0.3) s.do('actPlaceDeco', pick(['beehive', 'compost', 'farm_pond', 'bench', 'loom']), ...xy());
      else if (x < 0.5 && (st.bag || []).length) s.do('actPlacePlot', ...xy());
      else if (x < 0.7) { const k = pick(Object.keys(st.away || {}).concat('mill')); s.do('actPlaceBuilding', k, ...a.bAt(k, ...xy())); }
      else if (x < 0.8) s.do('actMoveNat', pick(a.DECOR), ...xy());
      else { const [c, r] = xy(); s.do('actPaint', pick(['fence_h', 'path_gravel', 'path_dirt', 'flowerbed_red']), Array.from({ length: 30 }, (_, j) => [c + (j % 6), r + Math.floor(j / 6)])); }
    }
    if (run % 2) { const T = []; for (let r = 0; r < 40; r++) for (let c = 0; c < 36; c++) T.push([c, r]); s.do('actPaint', 'fence_h', T); } // every last free tile
    if (!a.mustN()) continue;
    const r = s.do('actPutBack');
    assert.ok(r.ok && r.left === 0, `run ${run}: ${r.left} left (${r.how})`);
    how[r.how] = (how[r.how] || 0) + 1;
    const after = where(s);
    assert.ok(s.do('actLayBack', r.snap).ok);
    assert.ok(s.do('actPutBack').ok);
    assert.deepStrictEqual(where(s), after, 'undone and done again: the same');
    assert.ok(s.do('actBuildDone').ok);
  }
  assert.ok(how.near && how.way, JSON.stringify(how));
  if (process.env.SHOW) console.log(how);
});

test('Put back at the very last: with no other way everything stands where it stood, also after the game was closed in between', () => {
  const s = farm({ level: 20, gold: 90000000, deco: [{ k: 'beehive', c: 18, r: 22 }] }), spot = s.api.autoSpot('greenhouse', 4, 30);
  s.st.deco.push({ k: 'greenhouse', c: spot[0], r: spot[1] });
  const was = where(s);
  assert.ok(s.do('actRemoveType', 'farm').ok);
  assert.ok(s.do('actRemoveType', 'bld').ok);
  const b = farm(copy(s.st)), a = b.api; // a new visit: only the save is left
  assert.strictEqual(a.mustN(), s.api.mustN());
  /* every free tile taken by things that never make way */
  const MAX = a.decoOf('compost').max;
  a.decoOf('compost').max = 9999;
  for (let r = -20; r < 60; r++) for (let c = -20; c < 60; c++) if (a.tileFree(c, r, a.decoOf('compost'))) b.do('actPlaceDeco', 'compost', c, r);
  a.decoOf('compost').max = MAX;
  const n = b.st.deco.length, r = b.do('actPutBack');
  assert.deepStrictEqual([r.how, r.left], ['back', 0]);
  const now = where(b);
  assert.deepStrictEqual([now[0], now[1]], [was[0], was[1]]);
  assert.deepStrictEqual(now[2].filter((x) => x[0] !== 'compost'), was[2]);
  const wait = b.st.store.length;
  assert.ok(wait > 0 && b.st.deco.length + wait === n + 2, 'compost bought since that has no room waits, and the player may leave');
  assert.ok(b.do('actBuildDone').ok);
  /* placed later, such a piece counts like any other: put away again, it must be placed again */
  for (const o of b.st.deco.filter((x) => x.k === 'compost').slice(0, 2)) assert.ok(b.do('actRemoveDeco', o).ok);
  const opt = b.st.store.find((o) => o.opt), spots = [];
  b.st.store = [opt];
  b.sync();
  for (let y = -20; y < 60 && spots.length < 1; y++) for (let x = -20; x < 60 && spots.length < 1; x++) if (a.tileFree(x, y, a.decoOf('compost'))) spots.push([x, y]);
  assert.strictEqual(b.do('actPlaceDeco', 'compost', ...spots[0]).o, opt);
  assert.ok(b.do('actRemoveDeco', opt).ok);
  refused(b, 'waiting', 'actBuildDone');
});

test('storage: sprinklers, decorations and roads may stay stored (Rob, Dec 23): Build mode closes, a stored sprinkler rests, keeps its price step and comes back free', () => {
  const s = farm({ level: 20, gold: 90000, seeds: { wheat: 9 } }, 0), a = s.api, st = s.st, d = a.decoOf('sprinkler'), p = st.plots[0];
  assert.ok(s.do('actPlaceDeco', 'sprinkler', p.c, p.r).ok);
  assert.ok(s.do('actPlaceDeco', 'bench', 20, 24).ok);
  assert.ok(s.do('actPlaceDeco', 'path_gravel', 21, 24).ok);
  const price = a.decoCost(d), gold = st.gold;
  for (const k of ['sprinkler', 'bench', 'path_gravel']) assert.ok(s.do('actRemoveDeco', st.deco.find((o) => o.k === k)).ok);
  assert.deepStrictEqual([a.mustN(), st.store.length, a.decoCost(d), st.gold], [0, 3, price, gold]);
  refused(s, 'none', 'actPutBack');
  assert.ok(s.do('actBuildDone').ok);
  assert.ok(s.do('actPlant', st.plots[1], 'wheat').ok);
  refused(s, 'none', 'actSprinkle'); // a stored sprinkler waters nothing
  assert.strictEqual(st.plots[1].w, false);
  /* Put back returns the buildings and plots, and leaves these where they are */
  assert.ok(s.do('actRemoveType', 'all').ok);
  assert.ok(s.do('actPutBack').ok);
  assert.deepStrictEqual(copy(st.store.map((o) => o.k)).sort(), ['bench', 'path_gravel', 'sprinkler']);
  assert.ok(s.do('actBuildDone').ok);
  const r = s.do('actPlaceDeco', 'sprinkler', p.c, p.r);
  assert.deepStrictEqual([r.ok, r.cost, st.gold, a.decoCost(d)], [true, 0, gold, price]);
  assert.strictEqual(s.do('actSprinkle').plots.length, 1);
});

test('Put back at the very last keeps the sprinklers on the farm on their plots', () => {
  const s = farm({ level: 20, gold: 90000000, deco: [] }), a = s.api, st = s.st, sp = () => copy(st.deco.filter((o) => o.k === 'sprinkler').map((o) => [o.c, o.r])).sort();
  for (const i of [0, 4]) assert.ok(s.do('actPlaceDeco', 'sprinkler', st.plots[i].c, st.plots[i].r).ok);
  const at = sp();
  assert.ok(s.do('actRemoveType', 'bld').ok);
  const c = a.decoOf('compost'), MAX = c.max;
  c.max = 9999;
  for (let y = -20; y < 60; y++) for (let x = -20; x < 60; x++) if (a.tileFree(x, y, c)) s.do('actPlaceDeco', 'compost', x, y);
  c.max = MAX;
  const r = s.do('actPutBack');
  assert.deepStrictEqual([r.how, r.left], ['back', 0]);
  assert.deepStrictEqual(sp(), at);
  assert.ok(s.do('actBuildDone').ok);
});

test('plots: move with crop, water and timer; a sprinkler rides along; stored with what grows on them; free to set down again', () => {
  const s = farm();
  s.st.seeds.wheat = 5;
  const p = s.st.plots[0], q = s.st.plots[1];
  s.do('actPlant', p, 'wheat'); s.do('actWater', p);
  const t = p.t;
  assert.ok(s.do('actMovePlot', p, 18, 22).ok); // the old villager road
  assert.deepStrictEqual([p.c, p.r, p.crop, p.w, p.t], [18, 22, 'wheat', true, t]);
  refused(s, 'blocked', 'actMovePlot', p, q.c, q.r);
  s.do('actPlaceDeco', 'sprinkler', q.c, q.r);
  refused(s, 'sprinkler', 'actStorePlot', q);
  assert.ok(s.do('actMovePlot', q, 19, 22).ok);
  assert.deepStrictEqual([s.st.deco[0].c, s.st.deco[0].r], [19, 22]);
  const n = s.st.plots.length;
  assert.ok(s.do('actStorePlot', s.st.plots[5]).ok);
  assert.ok(s.do('actStorePlot', p).ok);
  assert.deepStrictEqual([s.st.bag.length, s.st.plotStock || 0], [2, 0]);
  assert.strictEqual(s.do('actPlacePlot', 20, 22).p, p, 'the planted one goes down first');
  assert.deepStrictEqual([p.c, p.r, p.crop, p.w, p.t], [20, 22, 'wheat', true, t]);
  assert.ok(s.do('actPlacePlot', 18, 22).ok);
  assert.strictEqual(s.st.plots.length, n);
  refused(s, 'none', 'actPlacePlot', 21, 22);
  refused(farm({ tut: 5 }, 0), 'locked', 'actMovePlot', null, 1, 1);
});

test('buildings: the farmhouse, bin, board and Mill move anywhere free, keep the save field, and never overlap', () => {
  const s = farm({ deco: [{ k: 'farm_pond', c: 22, r: 30 }] });
  s.st.mill.built = true;
  for (const [k, c, r] of [['home', 18, 23], ['bin', 12, 21], ['board', 11, 13], ['mill', 12, 18]]) {
    const res = s.do('actMoveBuilding', k, c, r);
    assert.ok(res.ok, `${k} ${res.why}`);
    assert.deepStrictEqual(copy(s.api.bCell(k, res.x, res.y)), [c, r]);
  }
  refused(s, 'blocked', 'actMoveBuilding', 'mill', 18, 23);
  refused(s, 'unbuilt', 'actMoveBuilding', 'coop', 5, 30);
  refused(s, 'blocked', 'actMoveBuilding', 'home', 18, 18); // on the plots
  refused(s, 'blocked', 'actMoveBuilding', 'bin', 26, 28); // the pond
});

test('a hold-move outside Build mode never clears scenery; Build mode still does', () => {
  const s = farm(), a = s.api;
  s.st.mill.built = true;
  a.planDecor(); // trees and rocks, as the game has them
  const under = a.bNatUnder('mill', ...a.bAt('mill', 24, 17));
  assert.ok(under.length > 0, 'this spot has scenery on it');
  refused(s, 'blocked', 'actMoveBuilding', 'mill', 24, 17, true);
  assert.ok(s.do('actMoveBuilding', 'mill', 24, 17).ok);
  assert.ok(under.every((id) => s.st.cleared.includes(id)));
  const n = s.st.cleared.length; // a cleared spot takes a hold-move, and that clears nothing more
  assert.ok(s.do('actMoveBuilding', 'mill', 25, 19).ok);
  const m = s.st.cleared.length;
  assert.ok(m >= n);
  assert.ok(s.do('actMoveBuilding', 'mill', 24, 17, true).ok);
  assert.strictEqual(s.st.cleared.length, m);
});

test('the order stand is there from the start, moves, and steps aside on farms with something on its spot', () => {
  const s = farm({ level: 3 }), a = s.api, at = () => copy(a.bCell('stand', ...a.bList().find(([k]) => k === 'stand').slice(1)));
  assert.deepStrictEqual(copy(a.bAt('stand', ...a.bCell('stand', ...a.BDEF.stand))), copy(a.BDEF.stand), 'the default spot must not shift');
  assert.strictEqual(at()[1], 14);
  refused(s, 'blocked', 'actPlaceDeco', 'fence_h', 18, 14);
  assert.ok(s.do('actMoveBuilding', 'stand', 9, 22).ok);
  assert.deepStrictEqual(at(), [9, 22]);
  assert.ok(s.do('actPlaceDeco', 'fence_h', 18, 14).ok);
  refused(s, 'blocked', 'actPlaceDeco', 'fence_h', 9, 23); // the row in front, where the villager waits
  const save = Object.assign(copy(s.st), { level: 20 }); delete save.bpos.stand; // a farm from before the stand
  const old = farm(save, 0);
  old.api.spotsSettle(); old.sync(); // what opening the farm does
  assert.ok(old.st.bpos.stand);
  assert.ok(old.do('actClaimLogin').ok); // every invariant on the settled farm
});

test('a stand moved before it had its own front row steps aside only when something stands there', () => {
  const s = farm({ level: 8 }), a = s.api;
  assert.ok(s.do('actPlaceDeco', 'fence_h', 9, 23).ok);
  const load = (c, r) => { const o = farm(Object.assign(copy(s.st), { bpos: { stand: [(c + 0.5) * 16, (r + 0.6) * 16] } }), 0); o.api.spotsSettle(); o.sync(); return o; }; // saved when it was 3 wide
  const at = (o) => copy(o.api.bCell('stand', ...o.st.bpos.stand));
  const free = load(10, 25), cell = at(free);
  free.api.spotsSettle();
  assert.deepStrictEqual(at(free), cell, 'it settles once');
  assert.deepStrictEqual(cell, [10, 25], 'nothing in front: it keeps its right side');
  const hit = load(9, 22);
  assert.notDeepStrictEqual(at(hit), [9, 22]);
  assert.ok(hit.do('actClaimLogin').ok); // every invariant on the settled farm
});

test('the pet bed and the town pieces move, never vanish, and step aside when their usual spot is built on', () => {
  const s = farm(), a = s.api;
  for (const [k, c, r] of [['pet', 3, 22], ['stall', 8, 25], ['well', 14, 22], ['mayor', 13, 11]]) {
    assert.deepStrictEqual(copy(a.bAt(k, ...a.bCell(k, ...a.BDEF[k]))), copy(a.BDEF[k]), 'the default spot must not shift');
    const res = s.do('actMoveBuilding', k, c, r);
    assert.ok(res.ok, `${k} ${res.why}`);
    assert.deepStrictEqual(copy(a.bCell(k, res.x, res.y)), [c, r]);
  }
  refused(s, 'blocked', 'actMoveBuilding', 'well', 4, 22); // the bowl's tile
  refused(s, 'blocked', 'actPlaceDeco', 'bench', 3, 22);
  const t = farm({ level: 8 }), b = t.api;
  t.st.xp = b.xpFor(8);
  refused(t, 'unbuilt', 'actMoveBuilding', 'pet', 3, 22);
  for (const k of a.TOWN_K) refused(t, 'unbuilt', 'actMoveBuilding', k, 5, 22);
  for (const [c, r] of [[6, 20], [10, 23]]) assert.ok(t.do('actPlaceDeco', 'bench', c, r).ok);
  t.st.xp = b.xpFor(10); b.levelUps();
  assert.ok(t.st.bpos.pet && t.st.bpos.stall && !t.st.bpos.well, 'only the ones that were built on step aside');
  t.sync();
  assert.ok(t.do('actClaimLogin').ok); // every invariant on the settled farm
});

test("the Mayor's house clears the trees on its spot when it appears, for free, and only once", () => {
  const s = farm({ level: 8 }), a = s.api;
  a.planDecor();
  const under = a.bNatUnder('mayor', ...a.BDEF.mayor), gold = s.st.gold;
  assert.ok(under.length > 0, 'trees stand there on a new farm');
  s.st.xp = a.xpFor(9); a.levelUps();
  assert.ok(under.every((id) => s.st.cleared.includes(id)));
  assert.strictEqual(s.st.gold, gold);
  const n = s.st.cleared.length;
  a.spotsSettle();
  assert.strictEqual(s.st.cleared.length, n);
});

test('Mayor Maple: greeted once, from the town level on; a farm that already had the town finds her house built', () => {
  const s = farm({ level: 8 });
  refused(s, 'locked', 'actMeetMayor');
  const t = farm({ level: 9 });
  assert.strictEqual(t.api.mayorHome(), false);
  assert.ok(t.do('actMeetMayor').first);
  assert.ok(t.api.mayorHome());
  refused(t, 'done', 'actMeetMayor');
  const o = farm({ level: 12 });
  assert.ok(o.api.mayorHome() && !o.api.mayorMet());
  assert.strictEqual(o.do('actMeetMayor').first, false);
});

test('a stand the player moved keeps its spot when the town pieces arrive on it', () => {
  const s = farm({ level: 8 }), a = s.api;
  assert.ok(s.do('actMoveBuilding', 'stand', 9, 22).ok);
  s.st.xp = a.xpFor(9); a.levelUps();
  assert.deepStrictEqual(copy(a.bCell('stand', ...s.st.bpos.stand)), [9, 22]);
  assert.ok(s.st.bpos.stall && s.do('actClaimLogin').ok);
});

test('land: plots land on their usual tiles, or on the nearest free ones when something was built there', () => {
  const s = farm({ gold: 1e6 }, 0);
  s.st.lum.planks = 50;
  assert.ok(s.do('actPlaceDeco', 'bench', 16, 19).ok);
  assert.ok(s.do('actMoveBuilding', 'home', 21, 18).ok);
  while (s.st.exp < 6) assert.ok(s.do('actBuyExpansion', s.st.exp).ok);
  assert.strictEqual(s.st.plots.length, 50);
  assert.strictEqual(new Set(s.st.plots.map((p) => `${p.c},${p.r}`)).size, 50);
});

test('the Blacksmith opens on the nearest free spot when his usual one is built on', () => {
  const s = farm({ level: 11 }), a = s.api;
  s.st.xp = a.xpFor(11);
  assert.ok(s.do('actPlaceDeco', 'bench', 30, 19).ok);
  s.st.xp = a.xpFor(12); a.levelUps();
  assert.strictEqual(s.st.level, 12);
  assert.ok(s.st.bpos.forge);
  s.sync();
  assert.ok(s.do('actClaimLogin').ok); // runs every invariant on the settled farm
});

/* Drag to place (Rob, Dec 23): "placing of roads should be easier. Like a drag to place" */
test('stroke: lays each free tile, skips blocked ones, stops when the gold runs out, and one undo takes it all back', () => {
  const s = farm({ deco: [{ k: 'bench', c: 6, r: 26 }, { k: 'path_stone', c: 7, r: 26 }], gold: 22 }), a = s.api, row = (n, c = 5, r = 26) => Array.from({ length: n }, (_, i) => [c + i, r]);
  assert.strictEqual(a.decoOf('path_gravel').cost, 5);
  const one = s.do('actPaint', 'path_gravel', row(4)); // 7 has a path already; a path fits under the bench
  assert.deepStrictEqual([one.n, one.gold, one.out], [3, 15, null]);
  const two = s.do('actPaint', 'path_gravel', row(4, 9), one.rc);
  assert.deepStrictEqual([two.n, two.gold, two.out, s.st.gold], [1, 5, 'gold', 2]);
  assert.strictEqual(two.rc, one.rc, 'the same stroke');
  refused(s, 'gold', 'actPaint', 'path_gravel', row(3, 12), one.rc);
  assert.deepStrictEqual(copy(s.st.deco.filter((o) => o.k === 'path_gravel').map((o) => o.c)), [5, 6, 8, 9]);
  assert.ok(s.do('actUnpaint', one.rc).ok);
  assert.deepStrictEqual([s.st.gold, s.st.deco.length], [22, 2]);
  refused(s, 'none', 'actUnpaint', one.rc);
  const free = s.do('actPaint', 'path_dirt', row(3)); // free, and lies under paths
  assert.deepStrictEqual([free.n, free.gold], [3, 0]);
  s.st.deco.splice(s.st.deco.indexOf(free.made[1]), 1);
  refused(s, 'none', 'actUnpaint', free.rc); // one of them is gone: nothing changes
});

/* Storage (Rob, Dec 23): "when removing it goes to storage and doesnt refund it", "if you dont have enough road in storage it can auto reduce gold just like crops" */
test('storage: a removed piece is kept without a refund, goes down again for free, and only then does the next one cost', () => {
  const s = farm({ deco: [], gold: 100 }), a = s.api, d = a.decoOf('bench'), st = s.st, n = () => [st.gold, st.deco.length, (st.store || []).length];
  st.lum.planks = 10;
  s.sync();
  st.gold = d.cost;
  const [A, B, C] = Array.from({ length: 30 }, (_, i) => [2 * i, 26]).filter(([c, r]) => a.tileFree(c, r, d));
  s.sync();
  const buy = s.do('actPlaceDeco', 'bench', ...A), o = st.deco[0];
  assert.deepStrictEqual(n(), [0, 1, 0]);
  const rm = s.do('actRemoveDeco', o);
  assert.deepStrictEqual(n(), [0, 0, 1]);
  assert.deepStrictEqual([a.bItem('bench').cost, a.bItem('bench').own], [0, 1]);
  const again = s.do('actPlaceDeco', 'bench', ...B); // no gold left: it is free
  assert.strictEqual(st.deco[0], o, 'the very same piece');
  assert.deepStrictEqual(n(), [0, 1, 0]);
  refused(s, 'gold', 'actPlaceDeco', 'bench', ...C);
  /* undo, step by step */
  assert.ok(s.do('actUnplaceDeco', again).ok);
  assert.deepStrictEqual([...n(), o.c], [0, 0, 1, A[0]]);
  assert.ok(s.do('actRestoreDeco', rm).ok);
  assert.deepStrictEqual([...n(), o.c, o.r], [0, 1, 0, ...A]);
  assert.ok(s.do('actUnplaceDeco', buy).ok);
  assert.deepStrictEqual(n(), [d.cost, 0, 0]);
  for (const x of [buy, again]) refused(s, 'none', 'actUnplaceDeco', x);
  refused(s, 'none', 'actRestoreDeco', rm);
});

test('storage: a stroke lays stored road first and buys the rest; undo puts each back where it came from', () => {
  const s = farm({ deco: [5, 6, 7].map((c) => ({ k: 'path_gravel', c, r: 26 })), gold: 12 }), st = s.st, all = st.deco.slice(), row = (n, c, r) => Array.from({ length: n }, (_, i) => [c + i, r]);
  const rm = s.do('actRemoveMany', all);
  assert.deepStrictEqual([rm.n, st.gold, st.store.length], [3, 12, 3]);
  const p = s.do('actPaint', 'path_gravel', row(8, 5, 28));
  assert.deepStrictEqual([p.n, p.own, p.gold, p.out, st.gold, st.store.length], [5, 3, 10, 'gold', 2, 0]);
  refused(s, 'none', 'actRestoreMany', rm); // they are on the farm again
  assert.ok(s.do('actUnpaint', p.rc).ok);
  assert.deepStrictEqual([st.gold, st.store.length, st.deco.length], [12, 3, 0]);
  const block = s.do('actPlaceDeco', 'path_gravel', 6, 26);
  refused(s, 'none', 'actRestoreMany', rm);
  assert.ok(s.do('actUnplaceDeco', block).ok);
  assert.ok(s.do('actRestoreMany', rm).ok);
  assert.deepStrictEqual(copy(st.deco.map((o) => o.c)).sort(), [5, 6, 7]);
  assert.strictEqual(st.store.length, 0);
});

test('storage: free pieces and prizes are not kept in it, and a saved game keeps what is', () => {
  const s = farm({ deco: [{ k: 'path_dirt', c: 5, r: 26 }, { k: 'path_gravel', c: 6, r: 26 }], gold: 0 });
  assert.ok(s.do('actRemoveDeco', s.st.deco[0]).ok);
  assert.strictEqual((s.st.store || []).length, 0);
  assert.ok(s.do('actRemoveDeco', s.st.deco[0]).ok);
  const b = new Simulation({ seed: 3, start: s.clock ? s.clock.now() : Date.parse(SAVE.start) + 7200000, save: copy(s.st) });
  assert.deepStrictEqual(copy(b.st.store), [{ k: 'path_gravel', c: 6, r: 26 }]);
  assert.strictEqual(b.do('actPlaceDeco', 'path_gravel', 9, 26).cost, 0);
});

test('stroke: plots come out of what was put away; pieces with a rising price, a limit or a size are not for a drag', () => {
  const s = farm({ deco: [], plotStock: 2 }), a = s.api, spot = a.nearTile(18, 30, (c, r) => [0, 1, 2].every((i) => a.tileFree(c + i, r, a.PLOT_D))), n = s.st.plots.length;
  const r = s.do('actPaint', 'plot', [0, 1, 2].map((i) => [spot[0] + i, spot[1]]));
  assert.deepStrictEqual([r.n, r.out, s.st.plotStock, s.st.plots.length], [2, 'none', 0, n + 2]);
  /* one of them put away and brought back by Undo is still a plot of this stroke (QA, Dec 23) */
  const back = r.made[1], at = [back.c, back.r];
  assert.ok(s.do('actStorePlot', back).ok);
  assert.strictEqual(s.do('actPlacePlot', ...at, back).p, back);
  assert.ok(s.do('actUnpaint', r.rc).ok);
  assert.deepStrictEqual([s.st.plotStock, s.st.plots.length], [2, n]);
  Object.assign(r, s.do('actPaint', 'plot', [0, 1, 2].map((i) => [spot[0] + i, spot[1]])));
  s.st.seeds.wheat = 1;
  s.sync();
  assert.ok(s.do('actPlant', r.made[0], 'wheat').ok);
  refused(s, 'none', 'actUnpaint', r.rc);
  assert.deepStrictEqual([...a.DECO.filter((d) => a.canPaint(d)).map((d) => d.k)].filter((k) => { const d = a.decoOf(k); return d.lad || d.max || d.fest || d.pl || d.w > 1 || d.rows > 1 || a.decoCost(d) >= 300; }), []);
  for (const k of ['path_dirt', 'path_stone', 'fence_h', 'flowerbed_red', 'lamppost']) assert.ok(a.canPaint(a.decoOf(k)), k);
  for (const k of ['sprinkler', 'beehive', 'tree_apple', 'greenhouse', 'farm_pond']) refused(s, 'unknown', 'actPaint', k, [[5, 26]]);
});

test('sweep: random Build-mode calls: refusals change nothing, accepted ones keep every invariant', () => {
  let ok = 0, no = 0;
  for (let run = 0; run < 40; run++) {
    const R = createStreams(`place:${run}`).gameplay.random, pick = (l) => l[Math.floor(R() * l.length)], s = farm({}, Math.floor(R() * 7)), a = s.api;
    s.st.lum.planks = 60; s.st.seeds.wheat = 200; a.planDecor();
    const xy = () => [Math.floor(R() * 36), Math.floor(R() * 40)], plot = () => pick(s.st.plots) || { c: 1, r: 1 }, rcs = [], snaps = [], downs = [], strokes = [], puts = [], gone = [];
    const group = () => { const o = R() < 0.7 && pick(s.st.deco); return o ? s.st.deco.filter((x) => x.k === o.k) : s.st.plots.slice(); };
    for (let i = 0; i < 120; i++) {
      const c = pick([
        () => ['actPlaceDeco', pick(a.DECO.map((d) => d.k)), ...(R() < 0.4 ? [plot().c, plot().r] : xy())],
        () => ['actMoveDeco', pick(s.st.deco.concat([{ k: 'bench', c: 1, r: 1 }])), ...xy()],
        () => ['actRemoveDeco', pick(s.st.deco.concat([{ k: 'bench', c: 1, r: 1 }]))],
        () => ['actMoveBuilding', pick(Object.keys(a.BDEF)), ...xy()], () => ['actPlaceBuilding', 'mill', ...a.bAt('mill', ...xy())],
        () => ['actStoreBuilding', pick(Object.keys(a.BDEF))], () => ['actPlaceBuilding', ...(([k, w]) => [k, ...(R() < 0.5 && w ? w : a.bAt(k, ...xy()))])(pick(Object.entries(s.st.away || {}).concat([['coop', null]])))], () => ['actUnplaceBuilding', pick(downs)],
        () => ['actMovePlot', plot(), ...xy()], () => ['actStorePlot', plot()], () => ['actPlacePlot', ...xy()], () => ['actUnplacePlot', pick(downs)],
        () => (R() < 0.15 ? ['actRemoveType', pick(['bld', 'farm', 'deco', 'plot', 'all', 'x'])] : ['actBuildDone']), () => (R() < 0.4 ? ['actPutBack'] : ['actBuildDone']), () => ['actLayBack', pick(snaps)],
        () => ['actMoveMany', group(), Math.floor(R() * 5) - 2, Math.floor(R() * 5) - 2], () => ['actRemoveMany', R() < 0.8 ? group().slice(0, 3) : []],
        () => ['actRestoreMany', pick(rcs)],
        () => { const [x, y] = xy(); return ['actPaint', pick(['plot', ...a.DECO.map((d) => d.k)]), Array.from({ length: 6 }, (_, j) => [x + j, y])]; }, () => ['actUnpaint', pick(strokes)],
        () => ['actUnplaceDeco', pick(puts)], () => ['actRestoreDeco', pick(gone)],
        () => ['actPlant', plot(), 'wheat'], () => ['actBuyExpansion', s.st.exp],
      ])();
      s.sync();
      const b = copy(s.st), r = s.do(...c);
      if (r.ok && c[0] === 'actRemoveMany') rcs.push(r);
      if (r.ok && r.snap) snaps.push(r.snap);
      if (r.ok && (c[0] === 'actPlaceBuilding' || c[0] === 'actPlacePlot')) downs.push(r);
      if (c[0] === 'actPutBack' && r.ok) assert.strictEqual(r.left, 0);
      if (r.ok && c[0] === 'actPaint') strokes.push(r.rc);
      if (r.ok && c[0] === 'actPlaceDeco') puts.push(r);
      if (r.ok && c[0] === 'actRemoveDeco') gone.push(r);
      if (r.ok) ok++; else { no++; assert.deepStrictEqual(leafDiff(b, copy(s.st)), [], `run ${run}: refused ${c[0]} (${r.why}) changed the state`); }
    }
  }
  assert.ok(ok > 500 && no > 500, `${ok} accepted, ${no} refused`);
});

test('removing a greenhouse keeps every bed as it is, and undo brings it back', () => {
  const s = farm();
  s.st.level = 19;
  const d = s.api.decoOf('greenhouse'), spot = [];
  for (let r = 0; r < 60 && !spot.length; r++) for (let c = 0; c < 60 && !spot.length; c++) if (s.api.tileFree(c, r, d)) spot.push(c, r);
  const gh = { k: 'greenhouse', c: spot[0], r: spot[1], s: [{ k: 'coffee', t: s.api.now(), m: 1 }, { k: 'orchid', t: 0, m: 1 }, null] };
  s.st.deco = [gh];
  assert.strictEqual(s.api.ghGrowing(gh).length, 1, 'one bed still growing: the game asks first');
  const seeds = JSON.stringify(s.st.seeds), gold = s.st.gold, orchids = s.st.items.orchid || 0;
  const rc = s.do('actRemoveDeco', gh);
  assert.ok(rc.ok);
  assert.strictEqual(s.st.items.orchid || 0, orchids);
  assert.strictEqual(JSON.stringify(s.st.seeds), seeds);
  assert.strictEqual(s.st.gold, gold);
  assert.ok(s.do('actRestoreDeco', rc).ok);
  assert.deepStrictEqual([s.api.ghGrowing(gh).length, s.api.ghReady(gh)], [1, 1]);
});

test('paid set pieces: refused until the set is owned, then free, 3x3 and only one (Rob, Dec 22); removing it gives nothing back', () => {
  const s = farm({ gold: 50 }), a = s.api, d = a.decoOf('koi_pond'), at = () => { const [c, r] = a.autoSpot('koi_pond', 18, 26); return [c - 1, r]; }; // Build mode centres a wide piece on the tile
  refused(s, 'set', 'actPlaceDeco', 'koi_pond', ...at());
  s.st.shop.own[d.set] = true;
  s.sync();
  assert.strictEqual(d.max, 1);
  assert.strictEqual(s.do('actPlaceDeco', 'koi_pond', ...at()).cost, 0);
  refused(s, 'max', 'actPlaceDeco', 'koi_pond', ...at());
  const o = s.st.deco.find((x) => x.k === 'koi_pond');
  for (let i = 0; i < 9; i++) assert.ok(!a.tileFree(o.c + (i % 3), o.r - Math.floor(i / 3), a.decoOf('bench')), 'a bench fits on the pond');
  const rc = s.do('actRemoveDeco', o);
  assert.ok(rc.ok && s.do('actRestoreDeco', rc).ok);
  assert.strictEqual(s.st.gold, 50);
});

test('the Moonlit Garden is sold whole (Rob, Dec 23): every piece is refused until the set is owned, then all are free, and all but the pond repeat', () => {
  const s = farm({ gold: 50 }), a = s.api, id = 'cottage', P = a.PRODUCTS[id], set = a.DECO.filter((d) => d.set === id);
  assert.deepStrictEqual([...P.set.flat()].sort(), [...set.map((d) => d.k)].sort(), 'the store shows every piece of the set, once');
  assert.strictEqual(set.length, 7);
  for (const d of set) assert.ok(!a.PRODUCTS[d.k], d.k + ' has a price of its own');
  const put = (k) => ['actPlaceDeco', k, ...a.nearTile(18, 26, (c, r) => a.tileFree(c, r, a.decoOf(k)))];
  for (const d of set) refused(s, 'set', ...put(d.k));
  assert.ok(a.grantProduct(id));
  s.sync();
  for (const d of set) assert.strictEqual(s.do(...put(d.k)).cost, 0, d.k);
  for (const d of set) if (d.max) refused(s, 'max', ...put(d.k)); else assert.ok(s.do(...put(d.k)).ok, d.k + ' again');
  assert.strictEqual(a.achVal('deco'), s.st.deco.filter((x) => !a.decoOf(x.k).set && !a.decoOf(x.k).own).length, 'paid pieces earn no Decorator reward');
  for (const o of s.st.deco.filter((x) => a.decoOf(x.k).set === id)) assert.ok(s.do('actRemoveDeco', o).ok);
  assert.strictEqual(s.st.gold, 50, 'nothing in the set gives gold back');
});

test('a farm that bought the koi pond when it was alone in its set owns the whole Moonlit Garden and keeps its pond', () => {
  const s = farm({ gold: 50, shop: { ...farm().st.shop, own: { cottage: true } }, deco: [{ k: 'koi_pond', c: 3, r: 20 }] }), a = s.api;
  assert.deepStrictEqual(copy(s.st.deco.find((o) => o.k === 'koi_pond')), { k: 'koi_pond', c: 3, r: 20 });
  refused(s, 'max', 'actPlaceDeco', 'koi_pond', ...a.nearTile(18, 26, (c, r) => a.tileFree(c, r, a.decoOf('koi_pond'))));
  for (const d of a.DECO.filter((x) => x.set === 'cottage' && !x.max)) assert.ok(s.do('actPlaceDeco', d.k, ...a.nearTile(18, 26, (c, r) => a.tileFree(c, r, d))).ok, d.k);
  assert.strictEqual(s.st.gold, 50);
});

test('the Bakery needs a built Mill', () => {
  const s = farm();
  s.st.mill.built = false;
  refused(s, 'locked', 'actPlaceDeco', 'bakery', ...s.api.autoSpot('bakery', 18, 26));
});

/* The grass field (Rob, Dec 22): the road and the pond that were painted into the ground are pieces, and scenery moves. */
const kinds = (s, k) => s.st.deco.filter((o) => o.k === k).length;
test('grass field: old saves get the old road and pond once, and what the player had stays', () => {
  const bench = { k: 'bench', c: 5, r: 22 }, old = farm({ grass: undefined, deco: [bench], cleared: ['rock@25,590'] });
  assert.strictEqual(kinds(old, 'path_dirt'), 34 * 3 + 3 * 7);
  assert.strictEqual(kinds(old, 'farm_pond'), 1);
  assert.deepStrictEqual(copy(old.st.deco.find((o) => o.k === 'bench')), bench);
  assert.deepStrictEqual(copy(old.st.cleared), ['rock@25,590']);
  assert.strictEqual(old.st.gold, 200000);
  // loaded again, or with the road taken away, nothing comes back
  assert.strictEqual(kinds(farm(copy(old.st)), 'path_dirt'), 34 * 3 + 3 * 7);
  assert.strictEqual(farm(Object.assign(copy(old.st), { deco: [] })).st.deco.length, 0);
  // the walk to the door is only laid where the door still is
  assert.strictEqual(kinds(farm({ grass: undefined, deco: [], bpos: { home: [200, 300] } }), 'path_dirt'), 34 * 3);
});

test('grass field: road is free, lies under plots, buildings and paths, one to a tile, and never on the pond', () => {
  const s = farm({ deco: [{ k: 'farm_pond', c: 22, r: 30 }] }), p = s.st.plots[0], g = s.st.gold;
  refused(s, 'blocked', 'actPlaceDeco', 'path_dirt', p.c, p.r);
  assert.ok(s.do('actPlaceDeco', 'path_dirt', 8, 21).ok);
  assert.strictEqual(s.st.gold, g);
  refused(s, 'blocked', 'actPlaceDeco', 'path_dirt', 8, 21);
  assert.ok(s.do('actPlaceDeco', 'path_stone', 8, 21).ok);
  assert.ok(s.do('actPlaceDeco', 'bench', 8, 21).ok);
  refused(s, 'blocked', 'actPlaceDeco', 'path_dirt', 25, 28);
  assert.ok(s.do('actPlaceDeco', 'path_dirt', 22, 30).ok, 'the corner of the pond is grass');
  assert.ok(s.do('actPlaceDeco', 'path_dirt', 9, 24).ok);
  assert.ok(s.do('actMovePlot', p, 9, 24).ok);
  s.sync();
  assert.ok(s.do('actRemoveDeco', s.st.deco.find((o) => o.k === 'path_dirt')).ok);
});

test('grass field: the one pond moves, is put away and comes back for free', () => {
  const s = farm({ deco: [{ k: 'farm_pond', c: 22, r: 30 }] }, 0), g = s.st.gold;
  refused(s, 'max', 'actPlaceDeco', 'farm_pond', 14, 24);
  assert.ok(s.do('actMoveDeco', s.st.deco[0], 23, 29).ok);
  assert.ok(s.do('actRemoveDeco', s.st.deco[0]).ok);
  assert.ok(s.do('actPlaceDeco', 'farm_pond', 22, 30).ok);
  assert.strictEqual(s.st.gold, g);
});

test('grass field: scenery moves only to free tiles, stays moved after a load, and clearing forgets it', () => {
  const s = farm({ deco: [] }), a = s.api;
  const rock = a.DECOR.find((d) => d.k === 'rock'), p = s.st.plots[0], at = [Math.floor(rock.x / 16), Math.floor(rock.y / 16)];
  refused(s, 'blocked', 'actMoveNat', rock, p.c, p.r);
  refused(s, 'same', 'actMoveNat', rock, ...at);
  refused(s, 'blocked', 'actPlaceDeco', 'path_stone', ...at);
  assert.ok(s.do('actMoveNat', rock, 12, 11).ok);
  refused(s, 'blocked', 'actPlaceDeco', 'bench', 12, 11);
  assert.ok(s.do('actPlaceDeco', 'path_stone', ...at).ok, 'the tile it left is free');
  const again = farm(copy(s.st));
  const r2 = again.api.DECOR.find((d) => d.id === rock.id);
  assert.deepStrictEqual([Math.floor(r2.x / 16), Math.floor(r2.y / 16)], [12, 11]);
  a.natClear([rock.id]);
  assert.ok(!s.st.moved[rock.id] && s.st.cleared.includes(rock.id));
  refused(farm({ tut: 5 }, 0), 'locked', 'actMoveNat', rock, 1, 1);
});

/* Build mode's "All" (Rob, Dec 22): every piece of a kind moves or goes at once. */
test('group: all of a road moves together or not at all, and the undo is the same move back', () => {
  const road = [[5, 26], [6, 26], [7, 26], [7, 27]].map(([c, r]) => ({ k: 'path_dirt', c, r })), s = farm({ deco: [...road, { k: 'farm_pond', c: 22, r: 30 }] }), L = s.st.deco.filter((o) => o.k === 'path_dirt');
  const at = () => copy(L.map((o) => [o.c, o.r]));
  assert.ok(s.do('actMoveMany', L, 1, 0).ok, 'onto its own old tiles');
  assert.deepStrictEqual(at(), [[6, 26], [7, 26], [8, 26], [8, 27]]);
  refused(s, 'blocked', 'actMoveMany', L, 17, 2); // one tile of the four would lie on the pond
  assert.deepStrictEqual([...s.api.groupFits(L, -6, 0)], [false, true, true, true]);
  refused(s, 'blocked', 'actMoveMany', L, -6, 0);
  refused(s, 'same', 'actMoveMany', L, 0, 0);
  refused(s, 'unknown', 'actMoveMany', [...L, { k: 'path_dirt', c: 1, r: 1 }], 1, 0);
  refused(s, 'unknown', 'actMoveMany', [L[0], L[0]], 1, 0);
  refused(s, 'unknown', 'actMoveMany', [], 1, 0);
  const mixed = [L[0], s.st.deco.find((o) => o.k === 'farm_pond')]; // one kind at a time
  refused(s, 'unknown', 'actMoveMany', mixed, 1, 0);
  refused(s, 'unknown', 'actRemoveMany', mixed);
  refused(s, 'unknown', 'actRemoveMany', [L[0], { ...L[1] }]); // one bad piece: none of them go
  assert.ok(s.do('actMoveMany', L, -1, 0).ok);
  assert.deepStrictEqual(at(), road.map((o) => [o.c, o.r]));
});

test('group: plots move as one block with crops, water and their sprinkler', () => {
  const s = farm({ deco: [] }), P = s.st.plots, p = P[0], q = P[1];
  s.st.seeds.wheat = 5;
  assert.ok(s.do('actPlaceDeco', 'sprinkler', p.c, p.r).ok);
  assert.ok(s.do('actPlant', q, 'wheat').ok);
  const was = P.map((x) => [x.c, x.r]);
  let d = null;
  for (let r = -20; r < 20 && !d; r++) for (let c = -20; c < 20 && !d; c++) if ((c || r) && s.api.groupFits(P, c, r).every((x) => x)) d = [c, r];
  assert.ok(d, 'the block fits somewhere');
  assert.ok(s.do('actMoveMany', P.slice(), ...d).ok);
  assert.deepStrictEqual(copy(P.map((x) => [x.c, x.r])), copy(was).map(([c, r]) => [c + d[0], r + d[1]]));
  assert.deepStrictEqual([s.st.deco[0].c, s.st.deco[0].r], [p.c, p.r]);
  assert.strictEqual(q.crop, 'wheat');
});

test('group: a removal gives no gold, and its undo brings all back or nothing', () => {
  const ps = [[4, 24], [7, 24], [10, 24]], s = farm({ deco: ps.map(([c, r]) => ({ k: 'beehive', c, r, h: 3, t: 1 })), gold: 1000 });
  const rc = s.do('actRemoveMany', s.st.deco.slice());
  assert.deepStrictEqual([rc.n, s.st.gold, s.st.deco.length, s.st.store.length], [3, 1000, 0, 3]);
  assert.ok(s.do('actPlaceDeco', 'bench', ...ps[1]).ok);
  refused(s, 'blocked', 'actRestoreMany', rc);
  assert.ok(s.do('actRemoveDeco', s.st.deco[0]).ok);
  assert.ok(s.do('actRestoreMany', rc).ok);
  assert.deepStrictEqual([...s.st.deco].map((o) => [o.c, o.r, o.h]).sort((x, y) => x[0] - y[0]), ps.map(([c, r]) => [c, r, 3]));
  refused(s, 'none', 'actRestoreMany', rc);
});

test('group: plots are put away with what grows on them; those under a sprinkler stay', () => {
  const s = farm({ deco: [] }), P = s.st.plots, n = P.length;
  s.st.seeds.wheat = 60;
  assert.ok(s.do('actPlant', P[0], 'wheat').ok);
  assert.ok(s.do('actPlaceDeco', 'sprinkler', P[1].c, P[1].r).ok);
  const keep = [P[1]], rc = s.do('actRemoveMany', P.slice());
  assert.strictEqual(rc.n, n - 1);
  assert.deepStrictEqual([...s.st.plots], keep);
  refused(s, 'sprinkler', 'actRemoveMany', keep);
  assert.ok(s.do('actRestoreMany', rc).ok);
  assert.strictEqual(s.st.plots.length, n);
  assert.strictEqual(s.st.plotStock || 0, 0);
});

test('storage: a stored building that opens with a first good keeps its card, even if that good was never recorded', () => {
  const s = farm({ deco: [{ k: 'bakery', c: 18, r: 26 }], made: {} });
  assert.ok(s.api.chainOpen('bakery'));
  assert.ok(s.do('actRemoveDeco', s.st.deco[0]).ok);
  assert.deepStrictEqual([s.st.deco.length, s.st.store.length, s.api.chainOpen('bakery')], [0, 1, true]);
  assert.ok(!s.api.chainOpen('loom'));
});
