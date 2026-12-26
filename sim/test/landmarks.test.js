'use strict';
/* Town landmarks (Rob, Dec 24): the Clock Tower and the three after it. Only for looks, one at a time, a week of rest between them.
   Prices, building times and the week of rest: Rob, Dec 25. */
const test = require('node:test');
const assert = require('node:assert');
const { Simulation } = require('../lib/sim');
const { postTut } = require('./helpers');

const DAY = 864e5;
const json = (x) => JSON.parse(JSON.stringify(x));
const refused = (s, why, ...call) => { s.sync(); const b = JSON.stringify(s.st), r = s.do(...call); assert.strictEqual(r.ok, false, call[0]); assert.strictEqual(r.why, why); assert.strictEqual(JSON.stringify(s.st), b); };
/* a farm that meets every condition; `land` parcels are bought */
function farm({ land = 8 } = {}) {
  const s = postTut(), a = s.api;
  Object.assign(s.st, { level: 26, xp: a.xpFor(26), gold: 3000000, nails: 300, made: { jam: 1 }, land: a.LAND.slice(0, land).map((p) => p.id), study: { n: Object.fromEntries(Object.entries(a.STUDY).map(([k, R]) => [k, R.gold.length])) },
    hall: { cur: 5, g: 0, it: {}, end: 0, done: { rose: 1, pip: 1, walt: 1, fern: 1, bruno: 1 }, fest: s.now - 7 * DAY, claimed: 1 } });
  s.st.home = { tier: a.HOME_TIERS.length - 1 }; s.st.lum.planks = 300;
  Object.assign(s.st.items, { ore_copper: 200, ore_iron: 200, cloth: 100 });
  s.sync();
  return s;
}
const offer = (s) => { const L = s.api.lmOffer(); return L && L.id; };
const spot = (s, k) => { const a = s.api, at = a.nearTile(16, 28, (c, r) => a.tileFree(c, r, a.decoOf(k))); assert.ok(at, 'room for ' + k); return at; };
const start = (s) => { const k = s.api.lmOffer().k, r = s.do('actPlaceDeco', k, ...spot(s, k)); assert.ok(r.ok, r.why); return r; };
const fill = (s, but) => { for (const [k, n] of Object.entries(json(s.st.landmark.need))) if (k !== but) { const left = n - (s.st.landmark.g[k] || 0); if (left) assert.ok(s.do('actLandmarkGive', k, left).ok, k); } };
const build = (s) => { start(s); fill(s); s.advance(s.st.landmark.end - s.now); assert.ok(s.do('actLandmarkDone').ok); };
const reload = (s) => { s.sync(); return new Simulation({ seed: 1, start: s.now, save: json(s.st) }); };

test('the table: order, prices and days as Rob approved them', () => {
  const L = json(farm().api.LANDMARKS);
  assert.deepStrictEqual(L.map((x) => [x.id, x.gold, x.planks, x.nails, x.days]), [['clock', 200000, 30, 20, 3], ['band', 350000, 40, 25, 4], ['observ', 500000, 50, 30, 5], ['carousel', 600000, 60, 40, 7]]);
  assert.deepStrictEqual(L.map((x) => x.goods), [{ ore_copper: 20, ore_iron: 10 }, { cloth: 15 }, { ore_copper: 50, ore_iron: 40 }, { cloth: 25 }]);
});

test('one that is not released is never seen, and an amount that is not set never counts as zero', () => {
  const s = farm(), a = s.api, clock = a.LANDMARKS[0];
  assert.deepStrictEqual(json(a.lmWaits()), [], 'the farm itself is ready');
  assert.strictEqual(offer(s), 'clock');
  clock.live = 0; assert.strictEqual(offer(s), null); assert.strictEqual(a.lmNews(), false); refused(s, 'locked', 'actPlaceDeco', 'lm_clock', ...spot(s, 'lm_clock'));
  clock.live = 1;
  for (const n of [null, 0]) { clock.goods.ore_copper = n; assert.strictEqual(offer(s), null); assert.strictEqual(a.lmNews(), false); }
});

/* the Mayor says nothing: no news, and telling is refused */
const quiet = (s, why) => { s.sync(); assert.strictEqual(s.api.lmNews(), false, why); refused(s, 'none', 'actLandmarkTold'); assert.ok(!s.st.landmark || !s.st.landmark.told); };
test('every condition holds the offer and the Mayor back on its own, and nothing else does', () => {
  const s = farm(), a = s.api, waits = (id, set, back) => { set(); s.sync(); assert.deepStrictEqual(json(a.lmWaits()), [id]); assert.strictEqual(offer(s), null); quiet(s, id); refused(s, 'locked', 'actPlaceDeco', 'lm_clock', ...spot(s, 'lm_clock')); back(); s.sync(); assert.strictEqual(offer(s), 'clock'); };
  waits('level', () => { s.st.level = 24; }, () => { s.st.level = 26; });
  waits('manor', () => { s.st.home.tier--; }, () => { s.st.home.tier++; });
  for (const row of Object.keys(a.STUDY)) waits('study', () => { s.st.study.n[row]--; }, () => { s.st.study.n[row]++; });
  const land = s.st.land;
  waits('land', () => { s.st.land = land.slice(0, 5); }, () => { s.st.land = land; });
  const h = json(s.st.hall);
  s.st.hall = { ...h, cur: 4, done: { rose: 1, pip: 1, walt: 1, fern: 1 }, fest: 0 }; assert.strictEqual(offer(s), null); quiet(s, 'hall');
  s.st.hall = { ...h, fest: s.now + 1000 }; assert.deepStrictEqual(json(a.lmWaits()), ['hall', 'rest']); quiet(s, 'the reopening'); // the Grand Reopening day itself
  s.st.hall = { ...h, fest: s.now - 7 * DAY + 1000 }; assert.deepStrictEqual(json(a.lmWaits()), ['rest']); quiet(s, 'rest');
  s.st.hall = h; assert.strictEqual(offer(s), 'clock', 'exactly a week after it ended'); assert.strictEqual(a.lmNews(), true);
  // small upgrades, the Museum and the Book are the player's own choice
  assert.ok(!(s.st.museum && s.st.museum.w) && !s.st.rib && !s.st.deco.some((o) => o.k === 'museum'));
});

test('land: 5 parcels nothing, 6 and 7 a quiet offer, 8 the Mayor says it once', () => {
  assert.strictEqual(offer(farm({ land: 5 })), null);
  for (const land of [6, 7]) { const s = farm({ land }); assert.strictEqual(offer(s), 'clock'); assert.strictEqual(s.api.lmNews(), false); refused(s, 'none', 'actLandmarkTold'); }
  const s = farm();
  assert.strictEqual(s.api.lmNews(), true);
  assert.ok(s.do('actLandmarkTold').ok);
  assert.strictEqual(s.api.lmNews(), false); refused(s, 'none', 'actLandmarkTold');
  s.advance(60 * DAY);
  assert.strictEqual(offer(s), 'clock', 'it waits as long as the player likes'); assert.strictEqual(s.api.lmNews(), false);
  assert.strictEqual(reload(s).api.lmNews(), false);
});

test('gifts: capped, whole, kept, only for a site that stands; the last one starts the clock once', () => {
  const s = farm(), a = s.api;
  refused(s, 'locked', 'actLandmarkGive', 'gold', 1);
  const gold = s.st.gold; start(s);
  assert.strictEqual(s.st.gold, gold, 'a site costs nothing');
  assert.strictEqual(a.lmGives('gold'), 20000);
  for (const n of [0, -5, 0.5, NaN, 200001, '5']) refused(s, 'short', 'actLandmarkGive', 'gold', n);
  refused(s, 'unknown', 'actLandmarkGive', 'cloth', 1); refused(s, 'unknown', 'actLandmarkGive', 'constructor', 1);
  s.st.nails = 7; s.sync(); assert.strictEqual(a.lmGives('nails'), 7); refused(s, 'short', 'actLandmarkGive', 'nails', 8);
  assert.ok(s.do('actLandmarkGive', 'nails', 7).ok); s.st.nails = 100; s.sync(); assert.strictEqual(a.lmGives('nails'), 13);
  for (let i = 0; i < 10; i++) assert.ok(s.do('actLandmarkGive', 'gold', a.lmGives('gold')).ok);
  refused(s, 'full', 'actLandmarkGive', 'gold', 1);
  assert.strictEqual(s.st.gold, gold - 200000);
  fill(s, 'ore_iron'); assert.strictEqual(a.lmStage(), 'fund'); assert.strictEqual(s.st.landmark.end, 0);
  const site = s.st.deco.find((o) => o.k === 'lm_clock');
  assert.ok(s.do('actRemoveDeco', site).ok); refused(s, 'unplaced', 'actLandmarkGive', 'ore_iron', 10); assert.strictEqual(a.lmGives('ore_iron'), 0);
  assert.strictEqual(a.mustN(), 1, 'it has to stand again before Build mode closes');
  const back = s.do('actPlaceDeco', 'lm_clock', ...spot(s, 'lm_clock')); assert.ok(back.ok && back.from && !back.start);
  const r = s.do('actLandmarkGive', 'ore_iron', 10); assert.ok(r.ok && r.full);
  assert.strictEqual(s.st.landmark.end, s.now + 3 * DAY);
  refused(s, 'busy', 'actLandmarkGive', 'gold', 1);
});

test('away and reload: it finishes on time by itself, waits for its welcome, and the rest starts there', () => {
  let s = farm(); start(s); fill(s); const end = s.st.landmark.end;
  s.advance(DAY); s = reload(s); assert.strictEqual(s.st.landmark.end, end); assert.strictEqual(s.api.lmStage(), 'build'); refused(s, 'wait', 'actLandmarkDone');
  s.advance(end - s.now - 1000); assert.strictEqual(s.api.lmStage(), 'build'); s.advance(1000); assert.strictEqual(s.api.lmStage(), 'ready');
  s.advance(20 * DAY); s = reload(s); assert.strictEqual(s.api.lmStage(), 'ready'); assert.strictEqual(offer(s), null, 'no new one before the welcome');
  const before = json(s.st); assert.ok(s.do('actLandmarkDone').ok); refused(s, 'none', 'actLandmarkDone');
  for (const k of ['gold', 'xp', 'nails', 'items', 'level']) assert.deepStrictEqual(json(s.st[k]), before[k], k + ' does not change');
  const t0 = s.now; assert.strictEqual(s.api.lmRest(), t0 + 7 * DAY);
  s.advance(3 * DAY); s = reload(s); const o = s.st.deco.find((x) => x.k === 'lm_clock'); assert.ok(s.do('actMoveDeco', o, ...s.api.nearTile(o.c + 6, o.r, (c, r) => s.api.tileFree(c, r, s.api.decoOf('lm_clock')))).ok);
  assert.strictEqual(s.api.lmRest(), t0 + 7 * DAY, 'reloading and moving do not start it again');
  s.advance(4 * DAY - 1000); assert.strictEqual(offer(s), null); s.advance(1000); assert.strictEqual(offer(s), 'band');
});

test('one at a time and one of each: no second site, no second building, stored ones go down again for free', () => {
  const s = farm(), a = s.api; start(s);
  refused(s, 'locked', 'actPlaceDeco', 'lm_band', ...spot(s, 'lm_band'));
  assert.strictEqual(s.do('actPlaceDeco', 'lm_clock', ...spot(s, 'lm_clock')).ok, false);
  fill(s); s.advance(3 * DAY); assert.ok(s.do('actLandmarkDone').ok); s.advance(7 * DAY);
  refused(s, 'locked', 'actPlaceDeco', 'lm_clock', ...spot(s, 'lm_clock'));
  assert.ok(s.do('actRemoveDeco', s.st.deco.find((o) => o.k === 'lm_clock')).ok);
  assert.strictEqual(a.mustN(), 0, 'a finished one may stay in storage'); assert.strictEqual(offer(s), 'band'); assert.ok(a.lmDone(a.LANDMARKS[0]));
  const g = s.st.gold; assert.ok(s.do('actPlaceDeco', 'lm_clock', ...spot(s, 'lm_clock')).ok); assert.strictEqual(s.st.gold, g);
  assert.strictEqual(s.st.landmark.id, null, 'putting it back starts nothing');
});

test('Undo takes a site back only while nothing was given', () => {
  const s = farm(), r = start(s);
  assert.ok(s.do('actUnplaceDeco', r).ok); assert.strictEqual(s.st.landmark.id, null); assert.strictEqual(offer(s), 'clock');
  const r2 = start(s); assert.ok(s.do('actLandmarkGive', 'planks', 1).ok); refused(s, 'none', 'actUnplaceDeco', r2);
});

test('Remove takes an untouched site back, and its Undo brings it again; with a gift in it, it is stored', () => {
  const s = farm(), a = s.api; start(s); const site = s.st.deco.find((o) => o.k === 'lm_clock');
  const rc = s.do('actRemoveDeco', site); assert.ok(rc.ok); assert.strictEqual(rc.to, '');
  assert.strictEqual(s.st.landmark.id, null); assert.strictEqual(a.storedN('lm_clock'), 0); assert.strictEqual(a.mustN(), 0); assert.strictEqual(offer(s), 'clock');
  assert.ok(s.do('actRestoreDeco', rc).ok); assert.strictEqual(s.st.landmark.id, 'clock'); assert.deepStrictEqual(json(s.st.landmark.need), { gold: 200000, planks: 30, nails: 20, ore_copper: 20, ore_iron: 10 });
  const again = s.do('actRemoveDeco', site); start(s); refused(s, 'none', 'actRestoreDeco', again); // a new site stands already
  assert.ok(s.do('actLandmarkGive', 'gold', 20000).ok); assert.strictEqual(s.do('actRemoveDeco', s.st.deco.find((o) => o.k === 'lm_clock')).to, 'store'); assert.strictEqual(a.mustN(), 1); assert.strictEqual(s.st.landmark.g.gold, 20000);
});

test('a started one is never held up: later conditions and later prices do not touch it', () => {
  const s = farm(); start(s);
  s.st.level = 20; s.st.home.tier = 0; s.st.study.n.crops = 0; Object.assign(s.api.LANDMARKS[0], { gold: 9, goods: { ore_copper: 99, ore_iron: 99 }, live: 0 }); s.sync();
  assert.deepStrictEqual(json(s.st.landmark.need), { gold: 200000, planks: 30, nails: 20, ore_copper: 20, ore_iron: 10 });
  fill(s); s.advance(3 * DAY); assert.ok(s.do('actLandmarkDone').ok);
});

test('all four in order; the next in line that is not released stops the series, and releasing it later goes on from there', () => {
  const s = farm(), a = s.api;
  a.LANDMARKS[1].live = 0; build(s); s.advance(30 * DAY);
  assert.strictEqual(offer(s), null, 'the Bandstand is not released'); assert.strictEqual(a.lmNews(), false);
  a.LANDMARKS[1].live = 1; const days = [];
  for (const id of ['band', 'observ', 'carousel']) { assert.strictEqual(offer(s), id); start(s); fill(s); days.push((s.st.landmark.end - s.now) / DAY); s.advance(s.st.landmark.end - s.now); assert.ok(s.do('actLandmarkDone').ok); s.advance(7 * DAY); }
  assert.deepStrictEqual(days, [4, 5, 7]); assert.strictEqual(offer(s), null); assert.strictEqual(a.lmNews(), false);
  assert.strictEqual(s.st.gold, 3000000 - 1650000);
  assert.deepStrictEqual(json(reload(s).st.landmark), json(s.st.landmark));
});

test('only for looks: no farm number, Book page or decor count moves', () => {
  const s = farm(), a = s.api, look = () => { s.sync(); return json([a.growMul(), a.achVal('deco'), Object.values(a.RIB || {}).map((R) => (R && R.l ? R.l().length : 0)), ['gold', 'xp', 'growth'].map((k) => a.hallPerk(k))]); };
  const before = look(); build(s); assert.deepStrictEqual(look(), before);
});

/* the Mayor over a whole series: never while one is being built or in the week after, and each one once */
test('the Mayor: between two landmarks she waits for the welcome, the week of rest and every condition again', () => {
  const s = farm(), a = s.api; assert.ok(s.do('actLandmarkTold').ok);
  const still = (why) => { s.sync(); assert.strictEqual(a.lmNews(), false, why); refused(s, 'none', 'actLandmarkTold'); };
  start(s); still('collecting'); fill(s); still('building'); s.advance(10 * DAY); still('waiting for its welcome');
  assert.ok(s.do('actLandmarkDone').ok); still('welcomed'); s.advance(7 * DAY - 1000); still('the week of rest');
  s.st.study.n.crops--; s.advance(1000); still('a new study came with an update'); s.st.study.n.crops++; s.sync();
  assert.strictEqual(a.lmNews(), true); assert.strictEqual(s.do('actLandmarkTold').id, 'band'); still('said once');
});

/* new content (a later line in LM_GATES) and what a farm already has: Rob, Dec 25 */
test('once available it stays available: a later condition holds back only what the farm has not reached', () => {
  const later = (s) => { s.api.LM_GATES.push(['new', () => false]); s.sync(); };
  const s = farm({ land: 6 }), a = s.api;
  assert.strictEqual(s.do('actLandmarkOpen').id, 'clock'); refused(s, 'none', 'actLandmarkOpen');
  assert.deepStrictEqual(json(s.st.landmark), { id: null, need: null, g: {}, end: 0, done: {}, open: 'clock' });
  later(s); assert.strictEqual(offer(s), 'clock');
  s.st.land = a.LAND.map((p) => p.id); s.sync(); quiet(s, 'on offer in her panel, but she does not announce it while something waits');
  const t = reload(s); later(t); assert.strictEqual(offer(t), 'clock', 'after a reload too');
  // taken back untouched: still available. Finished: the next one was never available, so it waits
  const r = start(s); assert.ok(s.do('actUnplaceDeco', r).ok); assert.strictEqual(offer(s), 'clock');
  build(s); s.advance(30 * DAY); assert.strictEqual(offer(s), null); refused(s, 'none', 'actLandmarkOpen'); refused(s, 'locked', 'actPlaceDeco', 'lm_band', ...spot(s, 'lm_band'));
  a.LM_GATES.pop(); assert.strictEqual(offer(s), 'band');
  // a farm that was not there yet when the condition came
  const u = farm({ land: 5 }); refused(u, 'none', 'actLandmarkOpen'); later(u); u.st.land = a.LAND.map((p) => p.id); u.sync(); assert.strictEqual(offer(u), null);
});

test('available does not skip the rest, nor a second one at a time', () => {
  const s = farm(), a = s.api; assert.ok(s.do('actLandmarkOpen').ok); build(s);
  assert.strictEqual(offer(s), null); refused(s, 'none', 'actLandmarkOpen'); s.advance(7 * DAY - 1000); refused(s, 'none', 'actLandmarkOpen'); s.advance(1000);
  assert.strictEqual(s.do('actLandmarkOpen').id, 'band'); s.st.landmark.since = s.now; s.sync(); assert.deepStrictEqual(json(a.lmWaits()), ['rest']); assert.strictEqual(offer(s), null);
  s.advance(7 * DAY); start(s); assert.strictEqual(offer(s), null); refused(s, 'none', 'actLandmarkOpen');
});

test('farms from before this was remembered: one the Mayor announced counts as available, the others are remembered on opening', () => {
  const s = farm(); assert.ok(s.do('actLandmarkTold').ok); assert.ok(!('open' in s.st.landmark)); s.api.LM_GATES.push(['new', () => false]); s.sync();
  assert.strictEqual(offer(s), 'clock'); assert.strictEqual(s.do('actLandmarkOpen').id, 'clock'); assert.strictEqual(s.st.landmark.told, 'clock');
  // under way, or done: nothing about it changes
  const t = farm(); start(t); fill(t, 'gold'); const m = json(t.st.landmark); assert.ok(!('open' in m)); refused(t, 'none', 'actLandmarkOpen'); assert.deepStrictEqual(json(reload(t).st.landmark), m);
  fill(t); t.advance(3 * DAY); assert.ok(t.do('actLandmarkDone').ok); t.advance(7 * DAY); assert.strictEqual(t.do('actLandmarkOpen').id, 'band'); assert.ok(t.st.landmark.done.clock);
});
