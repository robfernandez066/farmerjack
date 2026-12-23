'use strict';
/* The "Calmer timers" test switch (Dec 23, for Rob's playtest; not approved): off = today, on = variant C2 of the timer study. */
const test = require('node:test');
const assert = require('node:assert');
const { Simulation } = require('../lib/sim');
const { postTut } = require('./helpers');
const { SYSTEMS, VARIANTS, parseSystems, systemsFor } = require('../lib/systems');
const { runPlayer } = require('../lib/player');
const { loadProfile } = require('../lib/config');

const MIN = 60000;
function farm(calm) {
  const s = postTut(), a = s.api;
  Object.assign(s.st, { level: 20, xp: a.xpFor(20), gold: 1000 });
  Object.assign(s.st.items, { wheat: 60, milk: 20, strawberry: 20, flour: 20 });
  for (const k of ['coop', 'barn', 'mill', 'kitch']) { s.st[k].built = true; s.st[k].first = false; }
  s.sync();
  if (calm) assert.ok(s.do('actCalm', true).ok);
  return s;
}
const clean = (s) => { assert.deepStrictEqual(s.violations, []); };

test('off by default, a test version only, saved with the farm', () => {
  assert.ok(!('calm' in farm().st));
  for (const k of VARIANTS) assert.ok(!SYSTEMS.includes(k) && !parseSystems('all').includes(k) && !parseSystems('approved').includes(k));
  const s = farm(true); assert.strictEqual(s.do('actCalm', true).why, 'same');
  const t = new Simulation({ seed: 1, start: s.now, save: JSON.parse(JSON.stringify(s.st)) });
  assert.ok(t.api.calmOn()); assert.ok(t.do('actCalm', false).ok); assert.ok(!('calm' in t.st));
});

test('on: 2.5 times longer for eggs, milk, flour and the 13 recipes; the rest as today', () => {
  const s = farm(), a = s.api, T = () => ({ mill: a.millMs(), rec: Object.fromEntries([...Object.entries(a.RECIPES), ...Object.entries(a.CREAM_R), ...Object.entries(a.LOOM_R)].map(([k, r]) => [k, a.recMs(k, r)])) });
  const off = T(); for (const [k, r] of Object.entries(a.RECIPES)) assert.strictEqual(off.rec[k], r.ms);
  s.do('actCalm', true); const on = T();
  assert.strictEqual(on.mill, off.mill * 2.5);
  const same = Object.keys(on.rec).filter((k) => on.rec[k] === off.rec[k]).sort();
  assert.deepStrictEqual(same, [...a.EXO_R, ...Object.keys(a.LOOM_R)].sort());
  for (const k of Object.keys(on.rec)) if (!same.includes(k)) assert.strictEqual(on.rec[k], off.rec[k] * 2.5);
  assert.strictEqual(Object.keys(on.rec).length - same.length, 13);
  clean(s);
});

test('on: a hen eats 2 and lays 2, a cow eats 4 and gives 2, the XP is per item', () => {
  const s = farm(true), a = s.api, w = s.st.items.wheat, hens = s.st.coop.hens.length, cows = s.st.barn.cows.length;
  s.do('actFeedCoop'); assert.strictEqual(s.st.items.wheat, w - 2 * hens);
  s.do('actFeedBarn'); assert.strictEqual(s.st.items.wheat, w - 2 * hens - 4 * cows);
  s.advance(9 * MIN); assert.strictEqual(s.do('actCollectEggs').why, 'none');
  s.advance(6 * MIN + 1000);
  const e = s.do('actCollectEggs'), m = s.do('actCollectMilk');
  assert.strictEqual(e.n, 2 * hens); assert.strictEqual(e.xp, a.GOODS.egg.xp * 2 * hens); assert.strictEqual(m.milk, 2 * cows);
  s.st.items.wheat = 1; s.sync(); assert.strictEqual(s.do('actFeedCoop').why, 'wheat');
  clean(s);
});

test('flipping it mid-cycle: every animal gives what it was fed for, and running work keeps its end time', () => {
  for (const first of [false, true]) {
    const s = farm(first), n = s.st.coop.hens.length, c = s.st.barn.cows.length, per = first ? 2 : 1;
    s.do('actFeedCoop'); s.do('actFeedBarn'); s.do('actBake'); s.do('actCook', 'jam');
    const before = JSON.stringify([s.st.coop, s.st.barn, s.st.mill, s.st.kitch, s.st.items]);
    assert.ok(s.do('actCalm', !first).ok);
    assert.strictEqual(JSON.stringify([s.st.coop, s.st.barn, s.st.mill, s.st.kitch, s.st.items]), before);
    s.advance(60 * MIN);
    assert.strictEqual(s.do('actCollectEggs').n, n * per); assert.strictEqual(s.do('actCollectMilk').milk, c * per);
    assert.strictEqual(s.st.mill.out, s.api.FLOUR_N);
    s.do('actFeedCoop'); s.advance(60 * MIN); assert.strictEqual(s.do('actCollectEggs').n, n * (3 - per));
    clean(s);
  }
});

test('the welcome-back count matches what is collected', () => {
  const s = farm(true), t0 = s.now; s.do('actFeedCoop'); const save = JSON.parse(JSON.stringify(s.st));
  const t = new Simulation({ seed: 1, start: t0 + 90 * MIN, save }), r = t.api.makeRecap(t0);
  const egg = r.rows.find((x) => x.ico === 'item_egg').n; assert.strictEqual(egg, 2 * save.coop.hens.length);
});

test('a player on the calmer timers runs clean', () => {
  const r = runPlayer({ seed: 1, profile: loadProfile('engaged-casual'), days: 4, systems: systemsFor('engaged-casual', 'approved,calm') });
  assert.deepStrictEqual(r.violations, []); assert.strictEqual(r.economy.unbooked, 0); assert.strictEqual(r.reload, true);
});
