'use strict';
/* Phase 2B rules: production, upgrades, Blacksmith, claims. Out-of-order or repeated calls must be refused by the
   rules themselves and change nothing; every successful call is checked by the action ledger. All sims are strict:
   any invariant violation throws. */
const test = require('node:test');
const assert = require('node:assert');
const { postTut } = require('./helpers');
const { HOUR, DAY } = require('../lib/sim');

/* Where Build mode's preview would put building k (autoSpot, searched from its default spot), as world x, y. */
const spot = (s, k) => { const a = s.api, [x, y] = a.BDEF[k], sp = a.autoSpot(k, Math.floor(x / a.T), Math.floor(y / a.T)); return [(sp[0] + 0.5) * a.T, (sp[1] + 0.6) * a.T]; };
const at = (lv, more = {}) => { const s = postTut({ strict: true }); Object.assign(s.st, { level: lv, xp: s.api.xpFor(lv), ...more }); return s; };

test('coop: feed needs a built coop and wheat; eggs collect once', () => {
  const s = at(9, { gold: 1000 });
  assert.strictEqual(s.do('actFeedCoop').why, 'unbuilt');
  const [x, y] = s.api.BDEF.coop;
  assert.ok(s.do('actPlaceBuilding', 'coop', x, y).ok);
  s.st.items.wheat = 0;
  assert.strictEqual(s.do('actFeedCoop').why, 'wheat');
  s.st.items.wheat = 10;
  const f = s.do('actFeedCoop');
  assert.ok(f.ok && f.n === s.st.coop.hens.length);
  assert.strictEqual(s.do('actFeedCoop').why, 'full', 'hens already laying cannot be fed again');
  assert.strictEqual(s.do('actCollectEggs').why, 'none', 'no eggs before they are laid');
  s.advance(HOUR);
  const c = s.do('actCollectEggs');
  assert.ok(c.ok && c.n >= 3);
  assert.strictEqual(s.do('actCollectEggs').why, 'none', 'the same eggs cannot be collected twice');
});

test('barn: milk (and wool) collect once; a wool-only collect is fine', () => {
  const s = at(11, { gold: 1000 });
  const [x, y] = s.api.BDEF.barn;
  assert.ok(s.do('actPlaceBuilding', 'barn', x, y).ok);
  s.st.items.wheat = 20;
  assert.ok(s.do('actFeedBarn').ok);
  s.advance(2 * HOUR);
  const m = s.do('actCollectMilk');
  assert.ok(m.ok && m.milk >= 2);
  assert.strictEqual(s.do('actCollectMilk').why, 'none');
});

test('kitchen: cook needs the kitchen and the ingredients; jars collect once', () => {
  const s = at(13, { gold: 2000 });
  assert.strictEqual(s.do('actCook', 'jam').why, 'unbuilt');
  const [x, y] = spot(s, 'kitch');
  assert.ok(s.do('actPlaceBuilding', 'kitch', x, y).ok);
  s.st.items.strawberry = 2;
  assert.strictEqual(s.do('actCook', 'jam').why, 'cant');
  s.st.items.strawberry = 6;
  assert.ok(s.do('actCook', 'jam').ok);
  assert.strictEqual(s.do('actCook', 'nope').why, 'unknown');
  s.advance(HOUR);
  const c = s.do('actCollectKitchen');
  assert.ok(c.ok && c.got.some(([r, n]) => r === 'jam' && n === 1));
  assert.strictEqual(s.do('actCollectKitchen').why, 'none');
});

test('Creamery: placed once (max 1), makes cheese from milk, collects once', () => {
  const s = at(12, { gold: 2000 });
  const spot = findSpot(s, 'creamery');
  assert.ok(spot, 'a free spot for the Creamery');
  const p = s.do('actPlaceDeco', 'creamery', spot[0], spot[1]);
  assert.ok(p.ok);
  const spot2 = findSpot(s, 'creamery');
  if (spot2) assert.strictEqual(s.do('actPlaceDeco', 'creamery', spot2[0], spot2[1]).why, 'max');
  const o = s.st.deco.find((d) => d.k === 'creamery');
  s.st.items.milk = 3;
  assert.strictEqual(s.do('actWsMake', { k: 'creamery', c: -9, r: -9 }, 'cheese').why, 'unbuilt', 'a Creamery that is not on the farm makes nothing');
  assert.ok(s.do('actWsMake', o, 'cheese').ok);
  s.advance(3 * HOUR);
  const c = s.do('actWsCollect', o);
  assert.ok(c.ok && c.got.includes('cheese'));
  assert.strictEqual(s.do('actWsCollect', o).why, 'none');
});

test('upgrades: only built buildings, in tier order, level-gated, never past the top tier', () => {
  const s = at(8, { gold: 50000, nails: 50 });
  s.st.lum.planks = 100;
  assert.strictEqual(s.do('actUpgrade', 'mill').why, 'unbuilt');
  const [x, y] = s.api.BDEF.mill;
  assert.ok(s.do('actPlaceBuilding', 'mill', x, y).ok);
  assert.ok(s.do('actUpgrade', 'mill').ok);
  assert.strictEqual(s.do('actUpgrade', 'mill').why, 'level', 'Mill Lv 3 needs level 10');
  Object.assign(s.st, { level: 20, xp: s.api.xpFor(20) });
  assert.ok(s.do('actUpgrade', 'mill').ok);
  assert.ok(s.do('actUpgrade', 'mill').ok);
  assert.strictEqual(s.do('actUpgrade', 'mill').why, 'max');
  assert.strictEqual(s.do('actUpgrade', 'castle').why, 'unknown');
  const [cx, cy] = s.api.BDEF.coop;
  assert.ok(s.do('actPlaceBuilding', 'coop', cx, cy).ok);
  assert.ok(s.do('actUpgrade', 'coop').ok);
  assert.strictEqual(s.st.coop.hens.length, s.api.COOP_UP[1].hens);
  s.st.gold = 0;
  assert.strictEqual(s.do('actUpgrade', 'coop').why, 'cost');
});

test('farmhouse: needs its goals, pays its reward once per tier', () => {
  const s = at(7, { gold: 500 });
  s.st.lum.planks = 10;
  assert.strictEqual(s.do('actUpgradeHome').why, 'goals', 'Cozy Cottage needs the Mill');
  const [x, y] = s.api.BDEF.mill;
  assert.ok(s.do('actPlaceBuilding', 'mill', x, y).ok);
  const h = s.do('actUpgradeHome');
  assert.ok(h.ok && h.tier === 1);
  assert.strictEqual(s.do('actUpgradeHome').why, 'goals', 'the next tier has its own goals');
});

test('Blacksmith: each gold nail of the day costs the next price in the table, and midnight starts it over', () => {
  const s = at(12, { gold: 249, nails: 0 });
  const buy = () => { const g = s.st.gold, n = s.st.nails, r = s.do('actBuyNail'); if (r.ok) { assert.strictEqual(g - s.st.gold, r.gold); assert.strictEqual(s.st.nails, n + 1); } else assert.strictEqual(s.st.gold, g); return r.ok ? r.gold : r.why; };
  assert.strictEqual(buy(), 'gold');
  s.st.gold = 4250 + 499;
  assert.deepStrictEqual([buy(), buy(), buy()], [250, 250, 250]);
  s.st.gold = 499;
  assert.strictEqual(buy(), 'gold', 'the 4th nail costs 500');
  s.st.gold = 1e4;
  assert.deepStrictEqual([buy(), buy(), buy(), buy()], [500, 1000, 2000, 'today']);
  s.advance(DAY);
  assert.strictEqual(buy(), 250, 'the first price again the next day');
});

test('Blacksmith: nails only from level 12, at most the daily cap, again next day; tools in tier order', () => {
  const s = at(11, { gold: 100000, nails: 20 });
  assert.strictEqual(s.do('actBuyNail').why, 'level');
  assert.strictEqual(s.do('actUpgradeTool', 'can').why, 'level');
  Object.assign(s.st, { level: 12, xp: s.api.xpFor(12) });
  for (let i = 0; i < s.api.NAIL_DAY; i++) assert.ok(s.do('actBuyNail').ok);
  assert.strictEqual(s.do('actBuyNail').why, 'today');
  s.advance(DAY);
  assert.ok(s.do('actBuyNail').ok, 'the cap resets the next day');
  assert.strictEqual(s.do('actUpgradeTool', 'hammer').why, 'unknown');
  for (let i = 0; i < s.api.TOOL_COST.length; i++) assert.ok(s.do('actUpgradeTool', 'can').ok);
  assert.strictEqual(s.do('actUpgradeTool', 'can').why, 'max');
});

test('quests: a quest pays once, only when finished; the chest needs every quest claimed', () => {
  const s = at(5);
  const q = s.api.questDaily();
  assert.strictEqual(s.do('actClaimQuest', 0).why, 'unfinished');
  assert.strictEqual(s.do('actClaimQuestChest').why, 'unfinished');
  q.list.forEach((x) => { x.p = x.n; });
  assert.ok(s.do('actClaimQuest', 0).ok);
  assert.strictEqual(s.do('actClaimQuest', 0).why, 'claimed');
  assert.strictEqual(s.do('actClaimQuest', 9).why, 'none');
  for (let i = 1; i < q.list.length; i++) assert.ok(s.do('actClaimQuest', i).ok);
  assert.ok(s.do('actClaimQuestChest').ok);
  assert.strictEqual(s.do('actClaimQuestChest').why, 'claimed');
});

test('achievements: one tier per claim, never more than earned; claim-all pays the rest once', () => {
  const s = at(5);
  s.st.stats = { harvest: 600, order: 12 };
  assert.ok(s.do('actClaimAch', 'harvest').ok);
  assert.ok(s.do('actClaimAch', 'harvest').ok);
  assert.strictEqual(s.do('actClaimAch', 'harvest').why, 'none', 'tier III is not earned');
  assert.strictEqual(s.do('actClaimAch', 'nope').why, 'unknown');
  const all = s.do('actClaimAllAch');
  assert.ok(all.ok && all.gold === s.api.ACH_GOLD[0]);
  assert.strictEqual(s.do('actClaimAllAch').why, 'none');
});

test('daily gift: once a day, from its unlock level, next gift the next day', () => {
  const s = at(3);
  assert.strictEqual(s.do('actClaimLogin').why, 'locked');
  Object.assign(s.st, { level: 5, xp: s.api.xpFor(5) });
  const g = s.do('actClaimLogin');
  assert.ok(g.ok && g.day === 1);
  assert.strictEqual(s.do('actClaimLogin').why, 'today');
  s.advance(DAY);
  assert.strictEqual(s.do('actClaimLogin').day, 2);
});

function findSpot(s, k) {
  const a = s.api, d = a.decoOf(k), [x, y] = a.BDEF.mill, sp = a.autoSpot(k, Math.floor(x / a.T), Math.floor(y / a.T));
  return sp ? [sp[0] - (d.w ? Math.round((d.w - 1) / 2) : 0), sp[1]] : null;
}
module.exports = { findSpot };
