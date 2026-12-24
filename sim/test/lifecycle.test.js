'use strict';
/* Invalid action sequences must be refused by the rules themselves and change nothing (Phase 1 review, Rob Dec 19).
   Every sim here is strict: any invariant violation (incl. failed-action-is-noop and the action ledger) throws. */
const test = require('node:test');
const assert = require('node:assert');
const { postTut } = require('./helpers');

const at = (lv) => { const s = postTut({ strict: true }); Object.assign(s.st, { level: lv, xp: s.api.xpFor(lv) }); s.st.fish.tut = 5; s.st.lum.tut = 5; return s; };

test('woods: a tree falls only after its chops, and only once', () => {
  const s = at(7);
  assert.strictEqual(s.do('actFell').why, 'hits');
  s.do('actChop'); s.do('actChop');
  assert.strictEqual(s.do('actFell').why, 'hits');
  assert.ok(s.do('actChop').fell);
  const f = s.do('actFell');
  assert.ok(f.ok && f.logs > 0);
  assert.strictEqual(s.do('actFell').why, 'hits', 'the same tree cannot be felled twice');
});

test('fishing: a catch needs the bite from a cast and pays once', () => {
  const s = at(6);
  assert.strictEqual(s.do('actLandFish', { sp: 'perch', r: 0 }).why, 'nobite');
  assert.strictEqual(s.do('actFishMiss', { sp: 'perch', r: 0 }).why, 'nobite', 'no free stamina refund without a bite');
  const c = s.do('actCast');
  const other = c.cur.sp === 'perch' ? { sp: 'minnow', r: 0 } : { sp: 'perch', r: 0 };
  assert.strictEqual(s.do('actLandFish', other).why, 'nobite', 'only the fish that bit can be landed');
  assert.ok(s.do('actLandFish', c.cur).ok);
  assert.strictEqual(s.do('actLandFish', c.cur).why, 'nobite', 'the same catch cannot be landed twice');
  assert.strictEqual(s.do('actFishMiss', c.cur).why, 'nobite', 'a landed fish cannot also be lost for a refund');
});

test('fishing: a missed fish refunds once and bites again on the next cast', () => {
  const s = at(6);
  const c = s.do('actCast');
  assert.ok(s.do('actFishMiss', c.cur).ok);
  assert.strictEqual(s.do('actFishMiss', c.cur).why, 'nobite');
  const again = s.do('actCast');
  assert.deepStrictEqual({ sp: again.cur.sp, r: again.cur.r }, { sp: c.cur.sp, r: c.cur.r });
});

test('fishing: a chest needs a catch that rolled one, and opens once', () => {
  const s = at(6);
  assert.strictEqual(s.do('actChest').why, 'nochest');
  const c = s.do('actCast');
  s.G.rng = () => 0; // the catch rolls a chest
  const l = s.do('actLandFish', c.cur);
  assert.ok(l.chest);
  assert.ok(s.do('actChest').ok);
  assert.strictEqual(s.do('actChest').why, 'nochest');
});

test('land: bought in order, at its level, once', () => {
  const s = at(2);
  s.st.gold = 1e6; s.st.lum.planks = 100;
  const i = s.st.exp, e = s.api.EXPANSIONS;
  assert.strictEqual(s.do('actBuyExpansion', i + 1).why, 'order', 'cannot skip ahead to later land');
  Object.assign(s.st, { level: e[i].lvl - 1 > 0 ? e[i].lvl - 1 : 1 });
  s.st.xp = s.api.xpFor(s.st.level);
  if (s.st.level < e[i].lvl) assert.strictEqual(s.do('actBuyExpansion', i).why, 'level');
  Object.assign(s.st, { level: 30, xp: s.api.xpFor(30) });
  assert.ok(s.do('actBuyExpansion', i).ok);
  assert.strictEqual(s.do('actBuyExpansion', i).why, 'order', 'the same land cannot be bought twice');
});

test('buildings: unlock level, then one purchase only', () => {
  const s = at(2);
  s.st.gold = 1e5;
  const [x, y] = s.api.BDEF.mill;
  assert.strictEqual(s.do('actPlaceBuilding', 'mill', x, y).why, 'level');
  Object.assign(s.st, { level: s.api.MILL_UNLOCK, xp: s.api.xpFor(s.api.MILL_UNLOCK) });
  assert.ok(s.do('actPlaceBuilding', 'mill', x, y).ok);
  assert.strictEqual(s.do('actPlaceBuilding', 'mill', x, y).why, 'built');
  assert.strictEqual(s.do('actPlaceBuilding', 'nope', x, y).why, 'unknown');
});

test('crops: a locked crop cannot be planted or bought', () => {
  const s = at(2);
  const locked = Object.keys(s.api.CROPS).find((k) => s.api.CROPS[k].unlock > s.st.level);
  const p = s.st.plots.find((q) => !q.crop) || Object.assign(s.st.plots[0], { crop: null, w: false, t: 0 });
  s.st.gold = 1000;
  assert.strictEqual(s.do('actPlant', p, locked).why, 'locked');
  s.st.seeds[locked] = 3; // even with seeds in the bag (e.g. a gift)
  assert.strictEqual(s.do('actPlant', p, locked).why, 'locked');
  assert.strictEqual(s.do('actPlant', p, 'no-such-crop').why, 'locked');
});

test('2x-gold ad: only the ad multiplier, only while ads are left today', () => {
  const s = at(4);
  const give = () => { s.st.order = { crop: 'wheat', qty: 2, gold: 40, g0: 40, xp: 10, x0: 10, who: 'granny' }; s.st.items.wheat = 2; };
  give();
  assert.strictEqual(s.do('actFulfilOrder', 3).why, 'ads', 'no made-up multipliers');
  s.api.shopDaily(); s.st.shop.ads = s.api.AD_ORDER_MAX;
  assert.strictEqual(s.do('actFulfilOrder', s.api.AD_ORDER_MUL).why, 'ads', 'daily ad cap');
  s.st.shop.ads = s.api.AD_ORDER_MAX - 1;
  const r = s.do('actFulfilOrder', s.api.AD_ORDER_MUL);
  assert.ok(r.ok && r.gold === 80);
  assert.strictEqual(s.st.shop.ads, s.api.AD_ORDER_MAX);
});

test('saves from the old Mill panel (null planks) load repaired; valid saves unchanged', () => {
  const save = JSON.parse(JSON.stringify(require('../fixtures/saves/post-tutorial.json').save));
  save.lum.planks = null; save.nails = null;
  const s = postTut({ save });
  assert.strictEqual(s.st.lum.planks, 0);
  assert.strictEqual(s.st.nails, 0);
  assert.deepStrictEqual(s.violations, []);
  const ok = postTut();
  assert.strictEqual(ok.st.lum.planks, require('../fixtures/saves/post-tutorial.json').save.lum.planks);
});

test('fishing: no second cast while a line is in the water; reeling in refunds once', () => {
  const s = at(6);
  const c = s.do('actCast');
  assert.ok(c.ok);
  assert.strictEqual(s.do('actCast').why, 'busy', 'a second cast before the first is resolved');
  assert.ok(s.do('actCancelCast').ok, 'reel the line in (leaving the pond while waiting)');
  assert.strictEqual(s.do('actCancelCast').why, 'nobite', 'refund only once');
  assert.strictEqual(s.do('actLandFish', c.cur).why, 'nobite', 'a reeled-in fish cannot be landed');
  assert.ok(s.do('actCast').ok, 'a new cast after the line is in');
});

test('fishing: a species already caught lands by itself only with auto-fishing bought', () => {
  const s = at(6);
  s.st.fish.log.perch = 3;
  assert.strictEqual(s.api.fishLands('perch'), false, 'every cast is reeled in by hand without the purchase');
  s.st.shop.own.autoFish = true;
  assert.strictEqual(s.api.fishLands('perch'), true);
  assert.strictEqual(s.api.fishLands('koi'), false, 'a new species still needs the reel');
  s.st.fish.tut = 1;
  assert.strictEqual(s.api.fishLands('perch'), false, 'the first catch teaches the reel');
});
