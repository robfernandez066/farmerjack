'use strict';
/* Phase 3C (Dec 22): the Build-mode producers. Honey, fruit, compost, the greenhouse, sheep and the Loom through the
   shared rules, and sprinklers as the player model uses them.
   - the shared rules refuse what the scenes never allowed, and a refused call changes nothing
   - nothing is collected twice
   - each system is switched on separately and configured per profile; approved-only runs keep their exact shape */
const test = require('node:test');
const assert = require('node:assert');
const { postTut } = require('./helpers');
const { Simulation, MIN, HOUR } = require('../lib/sim');
const { runPlayer } = require('../lib/player');
const { loadProfile } = require('../lib/config');
const { systemsFor, loadSystems, checkSystems, SYSTEMS } = require('../lib/systems');

const inv = require('../lib/invariants');
const checkState = (s) => inv.runState({ api: s.api, st: s.st }).map((v) => v.id);

const NEW = ['sprk', 'comp', 'hive', 'fruit', 'gh', 'sheep'];
const at = (lv, more = {}) => { const s = postTut({ strict: true }); Object.assign(s.st, { level: lv, xp: s.api.xpFor(lv), gold: 5000, ...more }); s.st.lum.planks = 20; s.st.nails = 20; s.st.fish.jc = s.st.fish.jc || {}; return s; };
function refused(s, why, rule, ...args) {
  s.sync();
  const before = JSON.stringify(s.st);
  const r = s.do(rule, ...args);
  assert.strictEqual(r && r.ok, false, `${rule} should be refused`);
  assert.strictEqual(r.why, why, `${rule} refused for the wrong reason (${r.why})`);
  assert.strictEqual(JSON.stringify(s.st), before, `${rule} (${r.why}) changed the state`);
}
/* Place k where Build mode suggests, through the game's own rule. */
function place(s, k) {
  const sp = s.api.autoSpot(k, 10, 18), d = s.api.decoOf(k);
  const r = s.do('actPlaceDeco', k, sp[0] - (d.w ? Math.round((d.w - 1) / 2) : 0), sp[1]);
  assert.ok(r.ok, `${k}: ${r.why}`);
  s.sync();
  return s.st.deco[s.st.deco.length - 1];
}
const barn = (s) => { Object.assign(s.st.barn, { built: true, cows: [0, 0], out: 0, first: false }); return s; };

test('beehive: fills to its cap, is emptied by one collect, pays the table XP', () => {
  const s = at(9), a = s.api;
  const o = place(s, 'beehive');
  refused(s, 'none', 'actCollectHoney', o);
  refused(s, 'unbuilt', 'actCollectHoney', { ...o }); // a copy is not a placed hive
  refused(s, 'unbuilt', 'actPickFruit', o);
  s.advance(24 * HOUR);
  const x = s.st.xp, r = s.do('actCollectHoney', o);
  assert.ok(r.ok && r.n === a.HIVE_CAP && s.st.items.honey === a.HIVE_CAP && s.st.xp === x + a.GOODS.honey.xp * a.HIVE_CAP);
  refused(s, 'none', 'actCollectHoney', o);
  s.advance(a.hiveMs(o));
  assert.strictEqual(s.do('actCollectHoney', o).n, 1);
});

test('fruit tree: nothing until it is grown and the fruit is ready, then once per crop of fruit', () => {
  const s = at(10), a = s.api, o = place(s, 'tree_peach');
  refused(s, 'growing', 'actPickFruit', o);
  s.advance(a.FT_FULL + a.FT_MS - MIN);
  refused(s, 'growing', 'actPickFruit', o);
  s.advance(MIN);
  const r = s.do('actPickFruit', o);
  assert.ok(r.ok && r.k === 'peach' && s.st.items.peach === a.FT_N);
  refused(s, 'growing', 'actPickFruit', o);
  s.advance(a.FT_MS);
  assert.ok(s.do('actPickFruit', o).ok);
});

test('compost: 5 a tap up to the bin, ready after its time, halves what is left to grow, needs crops', () => {
  const s = at(9), a = s.api, o = place(s, 'compost');
  s.st.items.wheat = 7; s.st.items.carrot = 9;
  refused(s, 'unknown', 'actCompostAdd', o, 'bread');
  refused(s, 'none', 'actCompostAdd', o, 'turnip');
  refused(s, 'unready', 'actCompostSpread', o);
  assert.deepStrictEqual([s.do('actCompostAdd', o, 'wheat').n, s.do('actCompostAdd', o, 'wheat').n, s.do('actCompostAdd', o, 'carrot').n], [5, 2, 3]);
  refused(s, 'full', 'actCompostAdd', o, 'carrot');
  refused(s, 'unready', 'actCompostSpread', o);
  s.st.plots.forEach((p) => { p.crop = null; p.w = false; p.t = 0; });
  s.advance(a.COMP_MS);
  refused(s, 'none', 'actCompostSpread', o);
  s.st.seeds.wheat = 5;
  assert.ok(s.do('actPlant', s.st.plots[0], 'wheat').ok);
  assert.strictEqual(s.do('actCompostSpread', o).n, 1); // the ledger checks the halved time on every plot
  refused(s, 'unready', 'actCompostSpread', o);
  place(s, 'compost');
  const sp = a.autoSpot('compost', 10, 18);
  refused(s, 'max', 'actPlaceDeco', 'compost', sp[0], sp[1]);
});

test('greenhouse: one paid bed at a time, only exotics, each ripe bed collected once, free only once', () => {
  const s = at(18, { gold: 0 }), a = s.api, o = place(s, 'greenhouse');
  refused(s, 'gold', 'actGhPlant', o, 'coffee');
  refused(s, 'unknown', 'actGhPlant', o, 'wheat');
  refused(s, 'none', 'actGhCollect', o);
  s.st.gold = 10000;
  for (let i = 0; i < a.GH_SLOTS; i++) assert.ok(s.do('actGhPlant', o, a.EXO_K[i % 2]).ok);
  refused(s, 'full', 'actGhPlant', o, 'coffee');
  s.advance(a.ghMs('coffee', 1));
  const r = s.do('actGhCollect', o);
  assert.ok(r.ok && r.got.length === 2 && r.got.every(([k, n]) => k === 'coffee' && n === a.GH_YIELD));
  refused(s, 'none', 'actGhCollect', o);
  assert.ok(s.do('actUpgrade', 'deco', o).ok);
});

test('greenhouse: exotics only. An ordinary crop in a bed is an invalid state, and an old save with one gets the crop back', () => {
  const s = at(18), a = s.api, g = place(s, 'greenhouse');
  assert.ok(s.do('actGhPlant', g, 'orchid').ok);
  const save = JSON.parse(s.exportSave()), beds = save.deco.find((o) => o.k === 'greenhouse').s, turnips = save.items.turnip;
  beds[1] = { k: 'turnip', t: s.now, m: 1 };
  const b = new Simulation({ seed: 3, start: s.now, save: JSON.stringify(save) }), G = b.st.deco.find((o) => o.k === 'greenhouse');
  assert.strictEqual(b.st.items.turnip, turnips + a.GH_YIELD);
  assert.deepStrictEqual(JSON.parse(JSON.stringify(G.s)), [beds[0], null, null, null]); // the orchid is untouched
  assert.strictEqual(b.checkReload(), true); // handed over once
  assert.deepStrictEqual(checkState(b), []);
  G.s[1] = { k: 'turnip', t: s.now, m: 1 };
  assert.deepStrictEqual(checkState(b), ['phase3c-limits']);
});

test('sheep: L21, a barn, the full price, once; wool feeds the Loom', () => {
  refused(at(21), 'unbuilt', 'actBuySheep');
  refused(barn(at(20)), 'level', 'actBuySheep');
  const s = barn(at(21)), a = s.api;
  s.st.nails = a.SHEEP_COST.nails - 1;
  refused(s, 'cost', 'actBuySheep');
  s.st.nails = 5;
  assert.ok(s.do('actBuySheep').ok);
  refused(s, 'has', 'actBuySheep');
  const loom = place(s, 'loom');
  for (let i = 0; i < 2; i++) { s.st.items.wheat = 100; assert.ok(s.do('actFeedBarn').ok); s.advance(HOUR); assert.strictEqual(s.do('actCollectMilk').wool, a.BARN_UP[0].sheep * a.WOOL_N); }
  assert.ok(s.do('actWsMake', loom, 'cloth').ok);
  s.advance(HOUR);
  assert.deepStrictEqual(Array.from(s.do('actWsCollect', loom).got), ['cloth']);
});

test('sheep follow the Barn: 2, 2, 3 and 4; an upgrade keeps the running ones; a farm from before gets the others once', () => {
  const a = at(21).api, tops = Array.from(a.BARN_UP, (x) => x.sheep);
  assert.deepStrictEqual([tops, a.BARN_UP[3].cows], [[2, 2, 3, 4], 4]); // Rob, Dec 27
  tops.forEach((n, lv) => { const s = barn(at(21)); s.st.barn.lv = lv; s.st.barn.cows = Array(a.BARN_UP[lv].cows).fill(0); assert.strictEqual(s.do('actBuySheep').n, n); assert.strictEqual(s.st.barn.sheep.length, n); });
  const s = barn(at(21));
  Object.assign(s.st, { gold: 20000, nails: 50 }); s.st.lum.planks = 50; s.st.items.wheat = 1000;
  assert.ok(s.do('actUpgrade', 'barn').ok);
  assert.strictEqual(s.st.barn.sheep, undefined); // the upgrade alone brings no sheep
  s.do('actBuySheep'); s.do('actFeedBarn');
  const run = Array.from(s.st.barn.sheep);
  for (const add of [[0], [0, 0]]) { assert.ok(s.do('actUpgrade', 'barn').ok); assert.deepStrictEqual(Array.from(s.st.barn.sheep), [...run, ...add]); }
  const save = JSON.parse(s.exportSave());
  save.barn.sheep.length = 2; save.barn.wool = 3; // the same farm before the change
  const b = new Simulation({ seed: 3, start: s.now, save: JSON.stringify(save), strict: true });
  assert.deepStrictEqual([Array.from(b.st.barn.sheep), b.st.barn.wool, b.st.barn.cows.length], [[...run, 0, 0], 3, 4]);
  assert.strictEqual(b.checkReload(), true);
});

test('saves with 3C progress reload unchanged and stay collected', () => {
  const s = barn(at(21));
  s.do('actBuySheep');
  s.st.gold = 20000; // a hive, a tree and a bin are 1,500 each
  const h = place(s, 'beehive'); place(s, 'tree_apple'); const g = place(s, 'greenhouse'); place(s, 'compost');
  s.do('actGhPlant', g, 'cocoa');
  s.advance(3 * HOUR);
  s.do('actCollectHoney', h);
  assert.strictEqual(s.checkReload(), true);
  const b = new Simulation({ seed: 3, start: s.now, save: s.exportSave(), strict: true });
  refused(b, 'none', 'actCollectHoney', b.st.deco.find((o) => o.k === 'beehive'));
  refused(b, 'has', 'actBuySheep');
});

test('settings: every profile has valid 3C settings, bad ones are refused', () => {
  for (const id of ['engaged-casual', 'idle-checker', 'optimizer']) for (const k of NEW) assert.ok(loadSystems(id).systems[k], `${id} ${k}`);
  for (const [k, f, v] of [['sprk', 'max', -1], ['comp', 'useChance', 2], ['hive', 'flowers', 'yes'], ['fruit', 'peach', 1.5], ['gh', 'keepStock', null], ['sheep', 'usesLoom', 1]]) {
    const c = JSON.parse(JSON.stringify(loadSystems('optimizer')));
    c.systems[k][f] = v;
    assert.throws(() => checkSystems(c, 'optimizer'), new RegExp(`${k}.${f}`));
  }
  for (const k of NEW) assert.ok(SYSTEMS.includes(k));
});

const play = (sys, days, profile = 'optimizer', seed = 2) => runPlayer({ seed, profile: loadProfile(profile), days, systems: systemsFor(profile, sys) });

test('player: each system alone is clean, does only its own thing, and is deterministic', () => {
  const only = { sprk: 'sprinklers', comp: 'compostSpreads', hive: 'honeyCollected', fruit: 'fruitPicked' };
  for (const [k, metric] of Object.entries(only)) {
    const r = play(k, 4);
    assert.deepStrictEqual(r.violations, []);
    assert.strictEqual(r.economy.unbooked, 0);
    assert.strictEqual(r.reload, true);
    assert.ok(r.metrics[metric] > 0, `${k}: ${metric} ${r.metrics[metric]}`);
    for (const m of Object.values(only)) if (m !== metric) assert.strictEqual(r.metrics[m], 0, `${k} moved ${m}`);
  }
  assert.strictEqual(JSON.stringify(play('hive', 3)), JSON.stringify(play('hive', 3)));
});

test('player: all of them with the approved systems reach the greenhouse and the Loom; off = the old shape', () => {
  const r = play('approved', 9);
  assert.deepStrictEqual(r.violations, []);
  assert.strictEqual(r.economy.unbooked, 0);
  assert.ok(r.metrics.exoticsHarvested > 0 && r.metrics.sheepDay && r.metrics.loomGoods > 0, JSON.stringify(r.metrics));
  assert.ok(r.end.plots > 0 && r.metrics.sprinkledPlots > 0);
  const off = play('boosts,journal,board,shop,well,fest,pet,comm,ped', 2); // Phase 3A + 3B
  for (const k of ['sprinklers', 'honeyCollected', 'loomGoods']) assert.ok(!(k in off.metrics));
});
