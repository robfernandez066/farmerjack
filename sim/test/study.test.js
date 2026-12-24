'use strict';
/* The research desk (Rob, Dec 24): 18 studies for gold alone, one at a time; with 2 Monger ranks they reach the old 5 ranks. */
const test = require('node:test');
const assert = require('node:assert');
const { Simulation } = require('../lib/sim');
const { postTut } = require('./helpers');

const HOUR = 36e5, ROWS = ['crops', 'harvest', 'orders'];
const json = (x) => JSON.parse(JSON.stringify(x));
const refused = (s, why, ...call) => { s.sync(); const b = JSON.stringify(s.st), r = s.do(...call); assert.strictEqual(r.ok, false, call[0]); assert.strictEqual(r.why, why); assert.strictEqual(JSON.stringify(s.st), b); };
function farm({ gold = 200000, museum = true } = {}) {
  const s = postTut(), a = s.api;
  Object.assign(s.st, { level: 13, xp: a.xpFor(13), gold });
  if (museum) { const at = a.nearTile(12, 28, (c, r) => a.tileFree(c, r, a.decoOf('museum'))); assert.ok(s.do('actPlaceDeco', 'museum', ...at).ok); }
  s.sync();
  return s;
}
const reload = (s) => { s.sync(); return new Simulation({ seed: 1, start: s.now, save: json(s.st) }); };
const study = (s, row) => { const r = s.do('actStartStudy', row); assert.ok(r.ok, r.why); s.advance(r.end - s.now); assert.ok(s.do('actCollectStudy').ok); return r; };
/* the three boosts as the rules use them */
const power = (s) => { s.sync(); const a = s.api; return [a.growMul(), a.fb('lucky'), a.fb('friendly')]; };

test('the table: three rows of six, 8 to 24 hours, each worth half a rank up to the old maximum', () => {
  const a = farm().api;
  assert.deepStrictEqual(Object.keys(a.STUDY), ROWS);
  for (const R of Object.values(a.STUDY)) {
    assert.deepStrictEqual(json(R.hrs), [8, 8, 16, 16, 24, 24]); assert.deepStrictEqual(json(R.gold), [1000, 2000, 3000, 4000, 5000, 6000]);
    assert.strictEqual(a.BOOSTS[R.boost].costs.length + R.gold.length / 2, 5);
  }
  assert.strictEqual(a.BOOSTS.quick.costs.length, 5, 'Quick Hands is not researched');
});

test('all 18 studies with no fishing: gold is the only cost, and nothing is left to buy', () => {
  const s = farm(), a = s.api, st = s.st, base = power(s)[0], price = Object.values(a.STUDY).flatMap((R) => Array.from(R.gold)).reduce((x, y) => x + y, 0);
  const keep = () => json([st.fish.tok, st.fish.log, st.fish.bag, st.fish.boost, st.nails, st.lum.planks, st.lum.logs, st.items]), was = keep(), g0 = st.gold;
  for (let i = 0; i < 6; i++) for (const row of ROWS) assert.strictEqual(study(s, row).rank, i + 1);
  assert.deepStrictEqual(json(st.study), { n: { crops: 6, harvest: 6, orders: 6 }, run: null });
  assert.strictEqual(g0 - st.gold, price); assert.deepStrictEqual(keep(), was);
  assert.ok(Math.abs(base - power(s)[0] - 0.12) < 1e-9); assert.deepStrictEqual(power(s).slice(1), [3, 3]);
  for (const row of ROWS) refused(s, 'max', 'actStartStudy', row);
  assert.deepStrictEqual(s.violations, []);
});

test('refusals change nothing: no Museum, unknown row, short of gold, one at a time', () => {
  refused(farm({ museum: false }), 'unbuilt', 'actStartStudy', 'crops'); refused(farm({ museum: false }), 'unbuilt', 'actCollectStudy');
  const s = farm({ gold: 0 }), P = s.api.STUDY.crops.gold[0];
  refused(s, 'unknown', 'actStartStudy', 'fish'); refused(s, 'none', 'actCollectStudy');
  s.st.gold = P - 1; refused(s, 'gold', 'actStartStudy', 'crops');
  s.st.gold = P * 9; assert.ok(s.do('actStartStudy', 'crops').ok); assert.strictEqual(s.st.gold, P * 8);
  for (const row of ROWS) refused(s, 'busy', 'actStartStudy', row);
  refused(s, 'wait', 'actCollectStudy');
});

test('the bonus counts from collecting; it finishes while away, waits, and is collected once', () => {
  const s = farm(), a = s.api, r = s.do('actStartStudy', 'orders');
  assert.strictEqual(r.end, s.now + 8 * HOUR);
  s.advance(8 * HOUR - 1000); refused(s, 'wait', 'actCollectStudy');
  s.advance(30 * 24 * HOUR); assert.strictEqual(a.fb('friendly'), 0); refused(s, 'busy', 'actStartStudy', 'crops');
  assert.deepStrictEqual({ ...s.do('actCollectStudy') }, { ok: true, row: 'orders', rank: 1 });
  assert.strictEqual(a.fb('friendly'), 0.5); refused(s, 'none', 'actCollectStudy');
  assert.strictEqual(a.studyNext('orders').gold, a.STUDY.orders.gold[1]); assert.strictEqual(a.studyNext('crops').rank, 1);
});

test('save and load in the middle of a study and after it; putting the Museum away keeps everything', () => {
  let s = farm(); study(s, 'harvest'); s.do('actStartStudy', 'harvest'); s.advance(HOUR);
  const was = json(s.st.study); s = reload(s); assert.deepStrictEqual(json(s.st.study), was); refused(s, 'wait', 'actCollectStudy');
  const m = s.st.deco.find((o) => o.k === 'museum'); s.st.deco = s.st.deco.filter((o) => o !== m); s.advance(8 * HOUR);
  assert.strictEqual(s.api.fb('lucky'), 0.5); refused(s, 'unbuilt', 'actCollectStudy');
  s.st.deco.push(m); s = reload(s); assert.ok(s.do('actCollectStudy').ok); s = reload(s);
  refused(s, 'none', 'actCollectStudy'); assert.strictEqual(s.api.fb('lucky'), 1);
  assert.deepStrictEqual(s.violations, []);
});

test('2 Monger ranks and 6 studies are worth exactly the old 5 ranks', () => {
  const s = farm(); s.st.fish.tok = 9999;
  for (const k of ['green', 'lucky', 'friendly']) { for (let i = 0; i < 2; i++) assert.ok(s.do('actBuyBoost', k).ok); refused(s, 'max', 'actBuyBoost', k); }
  for (const row of ROWS) for (let i = 0; i < 6; i++) study(s, row);
  for (const k of ['green', 'lucky', 'friendly']) assert.strictEqual(s.api.fb(k), 5);
});

/* PLAYTEST SAVES ONLY: goes when studyFromRanks (03_state.js) goes */
test('old farms: ranks over 2 become studies once, with the same bonuses and no refund', () => {
  for (const [boost, n] of [[{ green: 5, lucky: 5, friendly: 5, quick: 5 }, { crops: 6, harvest: 6, orders: 6 }], [{ green: 3, lucky: 2, friendly: 4, quick: 3 }, { crops: 2, orders: 4 }]]) {
    const s = farm({ museum: false }); Object.assign(s.st.fish.boost, boost); const gold = s.st.gold, tok = s.st.fish.tok;
    let t = reload(s);
    for (let i = 0; i < 2; i++, t = reload(t)) {
      assert.deepStrictEqual(json(t.st.study), { n, run: null });
      for (const k of Object.keys(boost)) assert.strictEqual(t.api.fb(k), boost[k], k);
      assert.deepStrictEqual([t.st.fish.boost.green, t.st.fish.boost.quick], [2, boost.quick]);
      assert.deepStrictEqual([t.st.gold, t.st.fish.tok], [gold, tok]); assert.deepStrictEqual(t.violations, []);
    }
  }
  const s = farm({ museum: false }); Object.assign(s.st.fish.boost, { green: 2, lucky: 1 }); const t = reload(s);
  assert.strictEqual(t.st.study, undefined, 'nothing to carry over'); assert.strictEqual(t.st.fish.boost.lucky, 1);
});

test('old farms: a row the carry-over fills lets go of its running study; other rows keep theirs', () => {
  const s = farm(); assert.ok(s.do('actStartStudy', 'crops').ok); s.st.fish.boost.green = 5;
  const t = reload(s); assert.deepStrictEqual(json(t.st.study), { n: { crops: 6 }, run: null }); assert.strictEqual(t.api.fb('green'), 5); assert.ok(t.do('actStartStudy', 'orders').ok);
  const o = farm(); assert.ok(o.do('actStartStudy', 'orders').ok); o.st.fish.boost.green = 5; o.st.fish.boost.friendly = 3;
  const p = reload(o); assert.deepStrictEqual(json(p.st.study), { n: { crops: 6, orders: 2 }, run: json(o.st.study.run) });
  p.advance(24 * HOUR); assert.strictEqual(p.do('actCollectStudy').rank, 3); assert.deepStrictEqual([...t.violations, ...p.violations], []);
});

test('with the clock moved back a study never has longer to go than its own hours', () => {
  const s = farm(); s.do('actStartStudy', 'crops'); s.st.study.run.end += 30 * 24 * HOUR;
  assert.strictEqual(s.api.studyRun().end, s.now + 8 * HOUR); s.advance(8 * HOUR); assert.ok(s.do('actCollectStudy').ok);
});

test('a broken research save is caught', () => {
  for (const bad of [{ n: { crops: 7 }, run: null }, { n: { crops: 1.5 }, run: null }, { n: { fish: 1 }, run: null }, { n: { crops: 6 }, run: { row: 'crops', end: 0 } }, { n: {}, run: { row: 'crops', end: 9e15 } }]) {
    const s = farm(); s.st.study = bad; s.advance(1000); assert.ok(s.violations.some((v) => v.id === 'research'), JSON.stringify(bad));
  }
});
