'use strict';
/* Phase 3D (Dec 22): the Market Wagon, the mine and its picks, the Jeweler and the Museum through the shared rules.
   - the shared rules refuse what the scenes never allowed, and a refused call changes nothing
   - nothing is paid twice, also after a reload
   - each system is switched on separately and configured per profile; approved-only runs keep their exact shape */
const test = require('node:test');
const assert = require('node:assert');
const { postTut } = require('./helpers');
const { Simulation, HOUR, DAY } = require('../lib/sim');
const { runPlayer } = require('../lib/player');
const { loadProfile } = require('../lib/config');
const { systemsFor, loadSystems, checkSystems, SYSTEMS } = require('../lib/systems');
const inv = require('../lib/invariants');

const NEW = ['wagon', 'mine', 'jewel', 'museum'];
const at = (lv, more = {}) => { const s = postTut({ strict: true }); Object.assign(s.st, { level: lv, xp: s.api.xpFor(lv), gold: 5000, ...more }); s.st.fish.jc = s.st.fish.jc || {}; return s; };
function refused(s, why, rule, ...args) {
  s.sync();
  const before = JSON.stringify(s.st);
  const r = s.do(rule, ...args);
  assert.strictEqual(r && r.ok, false, `${rule} should be refused`);
  assert.strictEqual(r.why, why, `${rule} refused for the wrong reason (${r.why})`);
  assert.strictEqual(JSON.stringify(s.st), before, `${rule} (${r.why}) changed the state`);
}
const pack = (s) => { for (const c of s.st.wagon.cr) s.st.items[c.k] = 50; };
/* Break one rock with as many swings as the pick needs. */
function rock(s, k) {
  s.do('mineNextRock');
  if (k) s.st.mine.rock = k;
  let h;
  do { h = s.do('actMineHit'); assert.ok(h.ok, h.why); } while (!h.broke);
  return s.do('actMineBreak');
}

test('Market: from L19, each crate pays once, one swap a crate, sent only when full, new crates the next day ET', () => {
  const early = at(18);
  assert.strictEqual(early.do('wagHere'), false);
  refused(early, 'away', 'actWagFill', 0);
  refused(early, 'away', 'actWagSend');
  const s = at(19), a = s.api;
  assert.strictEqual(s.do('wagHere'), true);
  const w = s.st.wagon;
  assert.strictEqual(w.cr.length, 3);
  for (const c of w.cr) s.st.items[c.k] = 0;
  refused(s, 'short', 'actWagFill', 0);
  refused(s, 'away', 'actWagFill', 3);
  refused(s, 'unpacked', 'actWagSend');
  const other = JSON.stringify(w.cr.slice(1));
  assert.ok(s.do('actWagSwap', 0).ok);
  assert.strictEqual(JSON.stringify(w.cr.slice(1)), other);
  refused(s, 'swapped', 'actWagSwap', 0);
  pack(s);
  for (let i = 0; i < 3; i++) { assert.ok(s.do('actWagFill', i).ok); refused(s, 'done', 'actWagFill', i); refused(s, 'done', 'actWagSwap', i); }
  assert.ok(s.do('actWagSend').ok); // bonus, XP, seeds and the day are checked by the ledger
  refused(s, 'away', 'actWagSend');
  assert.strictEqual(s.do('wagHere'), false);
  const day = a.dayKey();
  while (a.dayKey() === day) { assert.strictEqual(s.do('wagHere'), false); s.advance(3600000); }
  assert.strictEqual(s.do('wagHere'), true);
});

test('Market: a quarter less gold, full XP, planks with every trip, and unsent crates stay past midnight', () => {
  const s = at(20), a = s.api, send = () => { s.do('wagHere'); pack(s); for (let i = 0; i < 3; i++) { const full = a.wagFull(s.st.wagon.cr[i]), r = s.do('actWagFill', i); assert.strictEqual(r.gold, Math.round(full * 0.75)); assert.strictEqual(r.xp, Math.round(full / 20)); } return s.do('actWagSend').planks; };
  assert.strictEqual(send(), 2);
  s.advance(86400000); assert.strictEqual(s.do('wagHere'), true);
  const kept = JSON.stringify(s.st.wagon.cr); s.advance(86400000); s.do('wagHere'); assert.strictEqual(JSON.stringify(s.st.wagon.cr), kept);
  assert.strictEqual(send(), 2);
  assert.strictEqual(s.do('wagHere'), false);
});

test('Market: a farm whose wagon was away under the old 90 minute rule has crates again the next day', () => {
  const s = at(20), a = s.api;
  s.st.wagon = { t: a.now() + 5400000, cr: null, n: 4, pd: a.dayKey() };
  assert.strictEqual(s.do('wagHere'), false);
  s.advance(86400000); assert.strictEqual(s.do('wagHere'), true);
});

test('mine: from L22, the first swing costs energy, a rock breaks after the pick\'s swings and pays once', () => {
  refused(at(21), 'locked', 'actMineHit');
  refused(at(22), 'norock', 'actMineHit');
  refused(at(22), 'norock', 'actMineBreak');
  const s = at(22), a = s.api;
  s.do('mineNextRock');
  const e = s.st.mine.en;
  assert.ok(s.do('actMineHit').ok);
  assert.strictEqual(s.st.mine.en, e - a.MEN_COST);
  refused(s, 'hits', 'actMineBreak');
  for (let i = 1; i < a.PICKS[0].hits; i++) assert.strictEqual(s.do('actMineHit').broke, i === a.PICKS[0].hits - 1);
  assert.strictEqual(s.st.mine.en, e - a.MEN_COST); // once a rock
  assert.ok(s.do('actMineBreak').ok);
  refused(s, 'norock', 'actMineBreak');
  for (const k of ['stone', 'copper', 'iron', 'gold', 'gem']) { s.st.mine.en = a.MEN_MAX; assert.strictEqual(rock(s, k).rock, k); }
  s.st.mine.en = 0;
  s.do('mineNextRock');
  refused(s, 'energy', 'actMineHit');
  s.st.mine.day = a.dayKey();
  assert.ok(s.do('actMineRefill').ok);
  assert.strictEqual(s.st.mine.en, a.MAD_EN);
  refused(s, 'today', 'actMineRefill');
  s.advance(DAY);
  assert.ok(s.do('actMineRefill').ok);
  assert.strictEqual(s.st.mine.en, a.MEN_MAX); // never above the maximum
});

test('Gemma: every upgrade in order for its full cost, a better pick needs fewer swings, the Lantern holds more energy', () => {
  refused(at(21), 'locked', 'actBuyMineUp', 'pick');
  const s = at(22), a = s.api;
  refused(s, 'unknown', 'actBuyMineUp', 'hat');
  for (const k of a.ORES) s.st.items[k] = 0;
  for (const [k, U] of Object.entries(a.MINE_UP)) {
    s.st.gold = 0; refused(s, 'cost', 'actBuyMineUp', k);
    for (let l = 1; U.cost(l); l++) {
      for (const [i, n] of Object.entries(U.cost(l))) { if (i === 'gold') s.st.gold = n; else s.st.items[i] = n; }
      assert.strictEqual(s.do('actBuyMineUp', k).lv, l); // the ledger checks that it took exactly the cost
      refused(s, U.cost(l + 1) ? 'cost' : 'max', 'actBuyMineUp', k);
      if (k !== 'pick') continue;
      s.do('mineNextRock');
      for (let i = 1; i <= a.PICKS[l].hits; i++) assert.strictEqual(s.do('actMineHit').broke, i === a.PICKS[l].hits);
      s.do('actMineBreak');
    }
  }
  s.advance(3 * DAY); a.mineEn();
  assert.strictEqual(s.st.mine.en, a.MEN_MAX + a.LAMP_EN * (a.LAMPS.length - 1));
});

test('Sifter: gem rocks turn up more often, the other rocks as before', () => {
  const share = (sift) => { const s = at(22), n = {}; s.do('mineNextRock'); s.st.mine.sift = sift; for (let i = 0; i < 20000; i++) { const k = s.api.mineRoll(); n[k] = (n[k] || 0) + 1; } return n; };
  const a = share(0), b = share(2);
  assert.ok(Math.abs(a.gem / 20000 - 0.03) < 0.006 && Math.abs(b.gem / 20000 - 5 / 102) < 0.007, `${a.gem} ${b.gem}`);
  assert.ok(Math.abs(b.gold / a.gold - 1) < 0.15);
});

test('Jeweler: L23, the table price, a reroll takes the piece\'s own gem and always changes the bonus', () => {
  refused(at(22), 'locked', 'actJewelMake', 'ring', 0);
  const s = at(23), a = s.api;
  refused(s, 'cost', 'actJewelMake', 'ring', 0);
  refused(s, 'unknown', 'actJewelMake', 'crown', 0);
  refused(s, 'unknown', 'actJewelMake', 'ring', 3);
  refused(s, 'none', 'actJewelReroll', 'ring');
  for (const [i, t] of a.JW_K.entries()) {
    const T = a.JW_T[t];
    Object.assign(s.st.items, { ore_gold: T.ore, [a.JW_G[i]]: T.gems }); s.st.gold = T.gold;
    assert.ok(s.do('actJewelMake', t, i).ok);
    refused(s, 'cost', 'actJewelMake', t, i);
    refused(s, 'gem', 'actJewelReroll', t);
  }
  s.st.items[a.JW_G[2]] = 30;
  for (let i = 0; i < 30; i++) { const k = s.st.jewel.eq.brooch.k; assert.notStrictEqual(s.do('actJewelReroll', 'brooch').piece.k, k); }
  refused(s, 'gem', 'actJewelReroll', 'brooch');
  s.st.items[a.JW_G[2]] = 1;
  refused(s, 'gem', 'actJewelReroll', 'ring'); // an amethyst ring does not take a ruby
});

test('Museum: a built Museum, an earned trophy, once; order gold uses it', () => {
  const s = at(13), a = s.api;
  s.st.stats = { ...s.st.stats, harvest: 1500 };
  refused(s, 'unbuilt', 'actPlaceTrophy', 'harvest');
  const sp = a.autoSpot('museum', 10, 18), d = a.decoOf('museum');
  assert.ok(s.do('actPlaceDeco', 'museum', sp[0] - Math.round((d.w - 1) / 2), sp[1]).ok);
  refused(s, 'unknown', 'actPlaceTrophy', 'nope');
  refused(s, 'unearned', 'actPlaceTrophy', 'fell');
  assert.ok(s.do('actPlaceTrophy', 'harvest').ok);
  refused(s, 'placed', 'actPlaceTrophy', 'harvest');
  assert.strictEqual(a.musCount(), 1);
});

test('limits: impossible wagon, mine, jewelry and trophy states are reported', () => {
  for (const break_ of [(st) => { st.wagon.cr[0].n = 0; }, (st) => { st.wagon.cr.pop(); }, (st) => { st.mine.pick = 9; }, (st) => { st.mine.lamp = 5; }, (st) => { st.mine.sift = -1; }, (st) => { st.mine.rock = 'cheese'; }, (st) => { st.mine.hits = -1; },
    (st) => { st.jewel = { eq: { ring: { g: 0, k: 'nope', t: 1 } } }; }, (st) => { st.jewel = { eq: { crown: null } }; }, (st) => { st.museum = { got: { fell: 1 } }; }]) {
    const s = at(23);
    s.do('wagHere'); s.do('mineNextRock');
    const ids = () => inv.runState({ api: s.api, st: s.st }).map((v) => v.id);
    assert.deepStrictEqual(ids(), []);
    break_(s.st);
    assert.deepStrictEqual([...new Set(ids())], ['phase3d-limits'], String(break_));
  }
  const s = at(18);
  s.st.wagon = { n: 0, cr: [0, 1, 2].map(() => ({ k: 'wheat', n: 4, done: 0, sw: 0 })) };
  s.st.jewel = { eq: { ring: { g: 0, k: 'grow', t: 1 } } };
  assert.deepStrictEqual(inv.runState({ api: s.api, st: s.st }).map((v) => v.id), ['unlock-gates', 'unlock-gates']);
});

test('saves with 3D progress reload unchanged and pay nothing twice', () => {
  const s = at(23), a = s.api;
  s.do('wagHere'); pack(s); s.do('actWagFill', 0); s.do('actWagSwap', 1);
  rock(s, 'gold'); s.do('mineNextRock'); s.do('actMineHit'); s.do('actMineRefill');
  Object.assign(s.st.items, { gem_emerald: 1, ore_gold: 2 }); s.do('actJewelMake', 'ring', 1);
  assert.strictEqual(s.checkReload(), true);
  const b = new Simulation({ seed: 3, start: s.now, save: s.exportSave(), strict: true });
  refused(b, 'done', 'actWagFill', 0);
  refused(b, 'swapped', 'actWagSwap', 1);
  refused(b, 'today', 'actMineRefill');
  const en = b.st.mine.en;
  assert.strictEqual(b.do('actMineHit').n, 2); // the rock keeps its swings, so no energy is paid again
  assert.strictEqual(b.st.mine.en, en);
  assert.strictEqual(b.api.jwB(b.st.jewel.eq.ring.k), a.jwB(s.st.jewel.eq.ring.k));
  pack(b);
  b.do('actWagFill', 1); b.do('actWagFill', 2); assert.ok(b.do('actWagSend').ok);
  const c = new Simulation({ seed: 4, start: b.now, save: b.exportSave(), strict: true });
  assert.strictEqual(c.do('wagHere'), false);
  refused(c, 'away', 'actWagSend');
});

test('sweep: every Phase 3D rule, random arguments, random farms: no refused call changes the state', () => {
  let no = 0, yes = 0;
  for (let run = 0; run < 40; run++) {
    const R = require('../lib/rng').createStreams(`3d-sweep:${run}`).gameplay.random, pick = (l) => l[Math.floor(R() * l.length)];
    const s = at(pick([12, 18, 19, 22, 23, 30]), { gold: pick([0, 700, 60000]) }), a = s.api;
    for (const k of [...a.ORES, ...Object.keys(a.CROPS), 'bread', 'egg', 'jam']) s.st.items[k] = pick([0, 3, 30]);
    if (R() < 0.7) { const sp = a.autoSpot('museum', 10, 18); s.do('actPlaceDeco', 'museum', sp[0] - 1, sp[1]); }
    s.st.stats = { ...s.st.stats, golden: pick([0, 10]), fell: pick([0, 250]) };
    const calls = [() => ['actWagFill', Math.floor(R() * 4)], () => ['actWagSwap', Math.floor(R() * 4)], () => ['actWagSend'], () => ['actMineHit'], () => ['actMineBreak'], () => ['actBuyMineUp', pick(['pick', 'lamp', 'sift', 'hat'])],
      () => ['actMineRefill'], () => ['actJewelMake', pick([...a.JW_K, 'crown']), Math.floor(R() * 4)], () => ['actJewelReroll', pick([...a.JW_K, 'crown'])], () => ['actPlaceTrophy', pick([...a.TROPHIES.map((t) => t.id), 'nope'])]];
    for (let i = 0; i < 80; i++) {
      const q = R();
      if (q < 0.05) { s.advance(Math.floor(R() * 3 * HOUR)); continue; }
      if (q < 0.2) { s.do('wagHere'); if (a.mineOpen()) s.do('mineNextRock'); continue; }
      const [rule, ...args] = pick(calls)();
      s.sync();
      const before = JSON.stringify(s.st), r = s.do(rule, ...args); // strict: a ledger or invariant violation throws here
      if (r.ok) yes++; else { no++; assert.strictEqual(JSON.stringify(s.st), before, `run ${run}: refused ${rule}(${r.why}) changed the state`); }
    }
  }
  assert.ok(no > 1000 && yes > 200, `${no} refusals, ${yes} accepted`);
});

test('settings: every profile has valid 3D settings, bad ones are refused', () => {
  for (const id of ['engaged-casual', 'idle-checker', 'optimizer']) for (const k of NEW) assert.ok(loadSystems(id).systems[k], `${id} ${k}`);
  for (const [k, f, v] of [['wagon', 'plansFor', 1], ['wagon', 'swaps', null], ['mine', 'minEnergy', -5], ['mine', 'rockSeconds', 'fast'], ['mine', 'buysPicks', 2], ['jewel', 'targetTier', 10], ['jewel', 'rerollsPerVisit', 0.5], ['museum', 'visitChance', 2]]) {
    const c = JSON.parse(JSON.stringify(loadSystems('optimizer')));
    c.systems[k][f] = v;
    assert.throws(() => checkSystems(c, 'optimizer'), new RegExp(`${k}.${f}`));
  }
  for (const k of NEW) assert.ok(SYSTEMS.includes(k));
});

const play = (sys, days, profile = 'optimizer', seed = 2) => runPlayer({ seed, profile: loadProfile(profile), days, systems: systemsFor(profile, sys) });
const clean = (r) => { assert.deepStrictEqual(r.violations, []); assert.strictEqual(r.economy.unbooked, 0); assert.strictEqual(r.reload, true); };

test('player: each system alone is clean and does only its own thing; the same seed plays the same', () => {
  const only = { wagon: 'wagonsSent', mine: 'rocksBroken', museum: 'trophiesPlaced' }, days = { wagon: 5, mine: 7, museum: 5 };
  for (const [k, metric] of Object.entries(only)) {
    const r = play(k, days[k]);
    clean(r);
    assert.ok(r.metrics[metric] > 0, `${k}: ${metric} ${r.metrics[metric]}`);
    for (const m of [...Object.values(only), 'jewelryWorn']) if (m !== metric) assert.strictEqual(r.metrics[m], 0, `${k} moved ${m}`);
  }
  clean(play('jewel', 3)); // without the mine there is no ore: nothing to make
  assert.strictEqual(JSON.stringify(play('wagon', 5)), JSON.stringify(play('wagon', 5)));
});

test('player: all of them with the approved systems reach a pick and jewelry; off = the old shape', () => {
  const r = play('approved', 9);
  clean(r);
  assert.ok(r.metrics.wagonsSent > 0 && r.metrics.pickAtEnd > 0 && r.metrics.jewelryWorn > 0 && r.metrics.trophiesPlaced > 0, JSON.stringify(r.metrics));
  const off = play('boosts,journal,board,shop,well,fest,pet,comm,ped,sprk,comp,hive,fruit,gh,sheep', 2); // Phase 3A + 3B + 3C
  for (const k of ['wagonsSent', 'rocksBroken', 'jewelryWorn', 'trophiesPlaced']) assert.ok(!(k in off.metrics));
  for (const k of ['wagon', 'mine', 'jeweler', 'museum']) assert.ok(!(k in off.time.activeMinByArea));
});
