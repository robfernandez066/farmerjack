'use strict';
/* clockFix (04b_rules.js): a clock moved ahead and set right again. */
const test = require('node:test');
const assert = require('node:assert');
const { Simulation } = require('../lib/sim');
const { runPlayer } = require('../lib/player');
const { loadProfile } = require('../lib/config');
const { systemsFor } = require('../lib/systems');
const SAVE = require('../fixtures/saves/post-tutorial-played.json');

const START = Date.parse('2026-03-10T15:00:00Z'), D = 2 * 86400000, H = 3600000;
/* a farm with one of everything that waits, all started at the time t */
function farm(t) {
  const s = new Simulation({ seed: 1, start: START, save: SAVE.st || SAVE.save || SAVE }), a = s.api, st = a.G.st, now = s.now;
  st.toff = t; st.level = 30;
  const n = a.now(), P = st.plots[0]; Object.assign(P, { crop: 'wheat', w: true, t: n, f: false });
  st.mill = { ...a.freshMill(), built: true, first: false, q: [n + a.FLOUR_MS, n + 2 * a.FLOUR_MS] };
  st.kitch = { ...a.freshKitch(), built: true, q: [{ r: 'jam', e: n + a.RECIPES.jam.ms }, { r: 'preserve', e: n + a.RECIPES.jam.ms + a.RECIPES.preserve.ms }] };
  st.coop = { ...a.freshCoop(), built: true, hens: [n + a.EGG_MS, 0, 5] }; st.barn = { ...a.freshBarn(), built: true, cows: [n + a.MILK_MS, 0], sheep: [n + a.WOOL_MS] };
  st.lum.pig = { t: n, n: 0 };
  const put = (k, o) => { const x = { k, c: 0, r: 0, ...o }; st.deco.push(x); return x; };
  const hive = put('beehive', { h: 0, t: n }), tree = put('tree_apple', { p: n, f: n }), gh = put('greenhouse', { s: [{ k: 'coffee', t: n, m: 1 }, null] }), comp = put('compost', { cm: a.COMP_NEED, ct: n + a.COMP_MS });
  const bake = { k: 'bakery', c: 0, r: 0, q: [{ k: 'bread', s: n, t: n + a.RECIPES.bread.ms }, { k: 'bread', s: n + a.RECIPES.bread.ms, t: n + 2 * a.RECIPES.bread.ms }] }; st.store = [bake];
  st.order = null; st.nextOrder = n + 45000; st.ped = { t0: n, t1: n + a.PED_STAY, next: n + a.PED_STAY + a.PED_GAP[1], items: [] };
  st.hall = { cur: 0, end: n + a.HALL[0].days * 24 * H }; st.landmark = { id: 'clock', end: n + a.LANDMARKS[0].days * 24 * H, done: {}, g: {}, since: n };
  st.toff = 0; assert.equal(a.now(), now); return { s, a, st };
}
const CHECK = ['plots', 'mill', 'kitch', 'coop', 'barn', 'lum', 'deco', 'store', 'nextOrder', 'ped', 'hall', 'landmark'], pick = (st) => JSON.parse(JSON.stringify(Object.fromEntries(CHECK.map((k) => [k, st[k]]))));

test('everything started while the clock was 2 days ahead has its full normal time left, as if started now', () => {
  const late = farm(D), right = farm(0); assert.equal(late.a.plotStage(late.st.plots[0]) < 0, true); // a growth stage below 0 before the fix
  assert.equal(late.a.clockFix(), true); assert.deepEqual(pick(late.st), pick(right.st));
  assert.equal(late.a.clockFix(), false); assert.equal(late.a.plotStage(late.st.plots[0]), 0);
});

test('a clock that was right: nothing changes, just started or partly done', () => {
  for (const ago of [0, -1, -5 * 60000, -H, -30 * H]) { const { a, st } = farm(ago), was = JSON.stringify(st); assert.equal(a.clockFix(), false, String(ago)); assert.equal(JSON.stringify(st), was); }
});

test('never sooner: a batch from before the clock change keeps its time, those started after it wait their full time', () => {
  const { s, a, st } = farm(0), n = s.now, F = a.FLOUR_MS; st.mill.q = [n + 60000, n + D + F, n + D + 2 * F]; a.clockFix(); assert.deepEqual([...st.mill.q], [n + 60000, n + 2 * F, n + 3 * F]);
  st.ped = { t0: n - H / 2, t1: n + D, next: n + D + 5 * H, items: [] }; a.clockFix(); assert.deepEqual({ ...st.ped, items: [] }, { t0: n - H / 2, t1: n, next: n + 5 * H, items: [] }); // sent away while the clock was ahead
});

for (const id of ['optimizer', 'engaged-casual', 'idle-checker']) test(`${id}, 4 days with every approved system: clockFix never touches a farm whose clock is right`, () => {
  let n = 0; runPlayer({ seed: 2, profile: loadProfile(id), days: 4, systems: systemsFor(id, 'approved'), onAction: (rule, r, am, s) => { const was = JSON.stringify(s.st); n++; assert.equal(s.api.clockFix(), false, rule); assert.equal(JSON.stringify(s.st), was); if (n % 40 === 0) assert.ok(s.api.FarmSave.parse(was, true).farm, 'the save check takes this farm for a damaged one'); } });
  assert.ok(n > 50, String(n));
});
