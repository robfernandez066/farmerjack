'use strict';
/* Invalid actions are refused by the shared rules and change NOTHING (Rob, Dec 19 Phase 2B review).

   Every case runs on a strict Simulation (any invariant or ledger violation throws), syncs the game's time catch-up first,
   then compares the whole saved state before and after the refused call, byte for byte. The last test sweeps every
   Phase 2B rule with random arguments over random farms and checks that no refused call ever changed the state. */
const test = require('node:test');
const assert = require('node:assert');
const { postTut } = require('./helpers');
const { HOUR, DAY } = require('../lib/sim');
const { createStreams } = require('../lib/rng');

const at = (lv, more = {}) => { const s = postTut({ strict: true }); Object.assign(s.st, { level: lv, xp: s.api.xpFor(lv), ...more }); return s; };
const spot = (s, k) => { const a = s.api, [x, y] = a.BDEF[k], sp = a.autoSpot(k, Math.floor(x / a.T), Math.floor(y / a.T)); return [(sp[0] + 0.5) * a.T, (sp[1] + 0.6) * a.T]; };
const decoSpot = (s, k) => { const a = s.api, d = a.decoOf(k), [x, y] = a.BDEF.mill, sp = a.autoSpot(k, Math.floor(x / a.T), Math.floor(y / a.T)); return [sp[0] - (d.w ? Math.round((d.w - 1) / 2) : 0), sp[1]]; };

/* Refused with `why`, and the saved state is identical. */
function refused(s, why, rule, ...args) {
  s.sync();
  const before = JSON.stringify(s.st);
  const r = s.do(rule, ...args);
  assert.strictEqual(r && r.ok, false, `${rule} should be refused`);
  if (why) assert.strictEqual(r.why, why, `${rule} refused for the wrong reason`);
  assert.strictEqual(JSON.stringify(s.st), before, `${rule} (${r.why}) changed the state`);
  return r;
}

test('Rob repro 1: the Creamery cannot be placed below its unlock level (11)', () => {
  const s = at(7, { gold: 5000 });
  const [c, r] = decoSpot(s, 'creamery');
  refused(s, 'level', 'actPlaceDeco', 'creamery', c, r);
  Object.assign(s.st, { level: 11, xp: s.api.xpFor(11) });
  assert.ok(s.do('actPlaceDeco', 'creamery', c, r).ok, 'allowed at level 11');
});

test('every decor item keeps its own unlock level, and nothing is placed during the tutorial', () => {
  const s = at(2, { gold: 50000 });
  s.st.lum.planks = 50;
  for (const d of s.api.DECO.filter((x) => x.lv > 2 && !x.fest)) { const [c, r] = decoSpot(s, d.k); refused(s, 'level', 'actPlaceDeco', d.k, c, r); }
  const t = at(20, { gold: 5000, tut: 5 });
  refused(t, 'locked', 'actPlaceDeco', 'bench', ...decoSpot(t, 'bench'));
});

test('Rob repro 2: ordinary decor (a bench) cannot take a building upgrade', () => {
  const s = at(20, { gold: 50000, nails: 20 });
  s.st.lum.planks = 50;
  const [c, r] = decoSpot(s, 'bench');
  const o = s.do('actPlaceDeco', 'bench', c, r).o;
  refused(s, 'unknown', 'actUpgrade', 'deco', o);
  for (const k of ['sprinkler', 'beehive', 'compost']) {
    const sp = decoSpot(s, k), p = s.do('actPlaceDeco', k, sp[0], sp[1]);
    if (p.ok) refused(s, 'unknown', 'actUpgrade', 'deco', p.o);
  }
  refused(s, 'unbuilt', 'actUpgrade', 'deco', { k: 'creamery', c: 1, r: 1 }); // not on the farm
  refused(s, 'unknown', 'actUpgrade', 'shed');
});

test('workshops only: make/collect refuse ordinary decor and change nothing (no lazy queue)', () => {
  const s = at(20, { gold: 50000 });
  const [c, r] = decoSpot(s, 'bench');
  const o = s.do('actPlaceDeco', 'bench', c, r).o;
  refused(s, 'unbuilt', 'actWsMake', o, 'cheese');
  refused(s, 'unbuilt', 'actWsCollect', o);
  const [cc, cr] = decoSpot(s, 'creamery');
  const cream = s.do('actPlaceDeco', 'creamery', cc, cr).o;
  s.st.items.milk = 0;
  refused(s, 'cant', 'actWsMake', cream, 'cheese'); // no milk, and no queue created on the way
  refused(s, 'none', 'actWsCollect', cream);
  refused(s, 'cant', 'actWsMake', cream, 'wool-sweater');
});

test('production buildings: unbuilt, empty, full, missing goods are all refused with no change', () => {
  const s = at(13, { gold: 5000 });
  for (const r of ['actFeedCoop', 'actFeedBarn', 'actBake', 'actCollectEggs', 'actCollectMilk', 'actCollectKitchen']) refused(s, 'unbuilt', r);
  refused(s, 'unbuilt', 'actCook', 'jam');
  for (const k of ['coop', 'barn', 'kitch']) assert.ok(s.do('actPlaceBuilding', k, ...spot(s, k)).ok);
  s.st.items.wheat = 0;
  refused(s, 'wheat', 'actFeedCoop');
  refused(s, 'wheat', 'actFeedBarn');
  refused(s, 'none', 'actCollectEggs');
  refused(s, 'none', 'actCollectMilk');
  refused(s, 'none', 'actCollectKitchen');
  refused(s, 'unknown', 'actCook', 'nope');
  refused(s, 'locked', 'actCook', 'cheese'); // dairy is the Creamery's
  refused(s, 'cant', 'actCook', 'jam');
  s.st.items.wheat = 20;
  assert.ok(s.do('actFeedCoop').ok);
  refused(s, 'full', 'actFeedCoop');
});

test('upgrades: unbuilt, level-gated, unaffordable and maxed upgrades change nothing', () => {
  const s = at(7, { gold: 0, nails: 0 });
  refused(s, 'unbuilt', 'actUpgrade', 'mill');
  refused(s, 'goals', 'actUpgradeHome'); // Cozy Cottage needs the Mill
  s.st.gold = 1000;
  assert.ok(s.do('actPlaceBuilding', 'mill', ...spot(s, 'mill')).ok);
  refused(s, 'level', 'actUpgrade', 'mill'); // Mill Lv 2 needs level 8
  Object.assign(s.st, { level: 20, xp: s.api.xpFor(20) });
  refused(s, 'cost', 'actUpgrade', 'mill');
  Object.assign(s.st, { gold: 1e6, nails: 100 }); s.st.lum.planks = 100;
  while (s.do('actUpgrade', 'mill').ok);
  refused(s, 'max', 'actUpgrade', 'mill');
});

test('Blacksmith: level, daily cap and gold refusals change nothing, even across a day change', () => {
  const s = at(11, { gold: 5000 });
  refused(s, 'level', 'actBuyNail');
  refused(s, 'level', 'actUpgradeTool', 'can');
  Object.assign(s.st, { level: 12, xp: s.api.xpFor(12) });
  while (s.do('actBuyNail').ok);
  refused(s, 'today', 'actBuyNail');
  s.advance(DAY);
  s.st.gold = 0;
  refused(s, 'gold', 'actBuyNail'); // the new day's reset happens with the purchase, not with a refusal
  refused(s, 'unknown', 'actUpgradeTool', 'hammer');
  refused(s, 'cost', 'actUpgradeTool', 'can');
});

test('claims: locked, stale, unfinished, already claimed: nothing changes, and a refused claim never rolls a board', () => {
  const s = at(2, { gold: 0 });
  refused(s, 'locked', 'actClaimQuest', 0);
  refused(s, 'locked', 'actClaimQuestChest');
  refused(s, 'locked', 'actClaimLogin');
  Object.assign(s.st, { level: 5, xp: s.api.xpFor(5) });
  delete s.st.quest;
  refused(s, 'stale', 'actClaimQuest', 0);
  refused(s, 'stale', 'actClaimQuestChest');
  assert.ok(s.do('actOpenQuests').ok);
  refused(s, 'unfinished', 'actClaimQuest', 0);
  refused(s, 'none', 'actClaimQuest', 7);
  refused(s, 'unfinished', 'actClaimQuestChest');
  s.st.quest.list[0].p = s.st.quest.list[0].n;
  assert.ok(s.do('actClaimQuest', 0).ok);
  refused(s, 'claimed', 'actClaimQuest', 0);
  s.advance(DAY); // yesterday's board is stale now
  refused(s, 'stale', 'actClaimQuest', 1);
  delete s.st.achC;
  refused(s, 'unknown', 'actClaimAch', 'nope');
  refused(s, 'none', 'actClaimAch', 'harvest');
  refused(s, 'none', 'actClaimAllAch');
  refused(s, 'none', 'actOpenLetter');
  assert.ok(s.do('actClaimLogin').ok);
  refused(s, 'today', 'actClaimLogin');
  const t = at(5, { tut: 5 });
  refused(t, 'locked', 'actClaimAch', 'harvest');
  refused(t, 'locked', 'actClaimAllAch');
});

test('sweep: every Phase 2B rule, random arguments, random farms: no refused call changes the state', () => {
  const RULES = (a, st, pick, R) => {
    const placed = () => pick((st.deco || []).concat([{ k: 'creamery', c: 1, r: 1 }]));
    return [
      () => { const k = pick(['mill', 'coop', 'barn', 'kitch']); const [x, y] = a.BDEF[k]; return ['actPlaceBuilding', k, x, y]; },
      () => ['actPlaceDeco', pick(a.DECO.map((d) => d.k).concat('nope')), Math.floor(R() * 32), Math.floor(R() * 32)],
      () => ['actFeedCoop'], () => ['actFeedBarn'], () => ['actBake'], () => ['actCook', pick(Object.keys(a.RECIPES).concat('nope'))],
      () => ['actWsMake', placed(), pick(['cheese', 'butter', 'cloth', 'nope'])], () => ['actWsCollect', placed()],
      () => ['actCollectEggs'], () => ['actCollectMilk'], () => ['actCollectKitchen'],
      () => ['actUpgrade', pick(['mill', 'coop', 'barn', 'kitch', 'nope'])], () => ['actUpgrade', 'deco', placed()], () => ['actUpgradeHome'],
      () => ['actStampCard', pick([undefined, 'stamp_cat', 'nope'])], () => ['actBuyNail'], () => ['actBuyPouch'], () => ['actPaidPouch', pick([undefined, 't1', 't2'])], () => ['actNailAd'], () => ['actUpgradeTool', pick(['can', 'scythe', 'dibber', 'nope'])],
      () => ['actOpenQuests'], () => ['actClaimQuest', Math.floor(R() * 4)], () => ['actClaimQuestChest'],
      () => ['actClaimAch', pick(a.ACH.map((x) => x.id).concat('nope'))], () => ['actClaimAllAch'], () => ['actClaimLogin'], () => ['actOpenLetter'],
    ];
  };
  let refusedN = 0;
  for (let run = 0; run < 120; run++) {
    const R = createStreams(`refusal-sweep:${run}`).gameplay.random, pick = (l) => l[Math.floor(R() * l.length)];
    const L = pick([2, 3, 5, 7, 9, 11, 12, 13, 17, 21]);
    const s = at(L, { gold: pick([0, 40, 700, 5000, 60000]), nails: pick([0, 2, 12]) });
    s.st.lum.planks = pick([0, 3, 40]);
    for (const k of Object.keys(s.api.CROPS)) s.st.items[k] = pick([0, 3, 12]);
    for (const k of ['milk', 'egg', 'wool']) s.st.items[k] = pick([0, 6]);
    const list = RULES(s.api, s.st, pick, R);
    for (let i = 0; i < 80; i++) {
      if (R() < 0.1) { s.advance(Math.floor(R() * 6 * HOUR)); continue; }
      const [rule, ...args] = pick(list)();
      s.sync();
      const before = JSON.stringify(s.st);
      const r = s.do(rule, ...args); // strict: a ledger or invariant violation throws here
      if (r && r.ok === false) { refusedN++; assert.strictEqual(JSON.stringify(s.st), before, `run ${run}: refused ${rule}(${r.why}) changed the state`); }
    }
  }
  assert.ok(refusedN > 1000, `only ${refusedN} refusals exercised`);
});
