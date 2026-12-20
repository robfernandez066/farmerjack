'use strict';
/* Phase 3A (Dec 20): Fish Monger boosts, journal claims, Town Board, town shop, wishing well.
   - the shared rules refuse what the scenes never allowed, and a refused call changes nothing
   - no reward can be collected twice (board once a day, each shop offer once a day, one wish a day, a journal tier once)
   - the well rolls on the seeded gameplay stream (never Math.random) with the old chances
   - each system is configured per profile and switched on separately; with none on, the player is the historical one */
const test = require('node:test');
const assert = require('node:assert');
const vm = require('vm');
const { postTut } = require('./helpers');
const { DAY } = require('../lib/sim');
const { runPlayer } = require('../lib/player');
const { loadProfile, listProfiles } = require('../lib/config');
const { SYSTEMS, parseSystems, loadSystems, systemsFor, checkSystems } = require('../lib/systems');

const at = (lv, more = {}) => { const s = postTut({ strict: true }); Object.assign(s.st, { level: lv, xp: s.api.xpFor(lv), ...more }); return s; };
function refused(s, why, rule, ...args) {
  s.sync();
  const before = JSON.stringify(s.st);
  const r = s.do(rule, ...args);
  assert.strictEqual(r && r.ok, false, `${rule} should be refused`);
  if (why) assert.strictEqual(r.why, why, `${rule} refused for the wrong reason (${r.why})`);
  assert.strictEqual(JSON.stringify(s.st), before, `${rule} (${r.why}) changed the state`);
  return r;
}
/* results made inside the game's own context have its Object/Array prototypes: compare as JSON */
const same = (x, y, m) => assert.strictEqual(JSON.stringify(x), JSON.stringify(y), m);
const town = (lv = 10, more = {}) => { const s = at(lv, more); s.do('townSt'); s.do('boardSt'); return s; };

test('Fish Monger boosts: locked before fishing, need tokens, stop at rank 5, deal price from the table', () => {
  refused(at(3, {}), 'locked', 'actBuyBoost', 'green');
  const s = at(6);
  s.st.fish.tok = 5;
  refused(s, 'tokens', 'actBuyBoost', 'green');
  refused(s, 'unknown', 'actBuyBoost', 'gold');
  s.st.fish.tok = 10000; s.st.fish.deal = 'green';
  const paid = [];
  for (let i = 0; i < 5; i++) { const r = s.do('actBuyBoost', 'green'); assert.ok(r.ok); paid.push(r.tok); }
  same(paid, s.api.BOOSTS.green.costs.map((c) => Math.round(c * s.api.DEAL)));
  refused(s, 'max', 'actBuyBoost', 'green');
  assert.ok(s.api.growMul('wheat') < 1, 'Green Thumb ranks make crops grow faster');
});

test('journal: a tier is claimed once, only after the catch count reaches it, and only then counts', () => {
  const s = at(6);
  s.st.fish.log = { perch: 2 }; s.st.fish.jc = { perch: 1 };
  refused(s, 'nothing', 'actClaimJournal', 'perch');
  refused(s, 'unknown', 'actClaimJournal', 'whale');
  s.st.fish.log.perch = 3;
  assert.strictEqual(s.api.jb('perch'), s.api.JOURNAL.perch.per, 'unclaimed tier does not count yet');
  same(s.do('actClaimJournal', 'perch'), { ok: true, k: 'perch', tier: 2 });
  assert.strictEqual(s.api.jb('perch'), 2 * s.api.JOURNAL.perch.per);
  refused(s, 'nothing', 'actClaimJournal', 'perch');
});

test('Town Board: locked before the town, partial deliveries add up, paid once, one request a day', () => {
  refused(at(8, {}), 'locked', 'actBoardGive');
  const s = town();
  const b = s.st.town.board;
  Object.assign(b, { k: 'wheat', n: 30, got: 0, done: 0 });
  s.st.items.wheat = 0;
  refused(s, 'none', 'actBoardGive');
  s.st.items.wheat = 12;
  same(s.do('actBoardGive'), { ok: true, k: 'wheat', n: 12, done: false });
  const p0 = s.st.lum.planks, R = s.api.boardPay(b);
  s.st.items.wheat = 50;
  const r = s.do('actBoardGive');
  assert.ok(r.ok && r.done && r.n === 18);
  assert.strictEqual(s.st.lum.planks - p0, R.planks);
  assert.strictEqual(s.st.items.wheat, 32);
  refused(s, 'done', 'actBoardGive');
  s.advance(DAY);
  s.do('boardSt');
  assert.ok(!s.st.town.board.done, 'a new request the next day');
});

test('town shop: each offer once a day, needs the gold; the wanted item sells up to the daily cap', () => {
  refused(at(8, {}), 'locked', 'actTownBuy', 'bait');
  const s = town(10, { gold: 0 });
  const id = s.api.townStock()[0].id;
  refused(s, 'gold', 'actTownBuy', id);
  refused(s, 'unknown', 'actTownBuy', 'castle');
  s.st.gold = 5000;
  assert.ok(s.do('actTownBuy', id).ok);
  refused(s, 'sold', 'actTownBuy', id);
  const w = s.api.townWant();
  s.st.items[w] = 0;
  refused(s, 'none', 'actTownSell');
  s.st.items[w] = 25;
  const r = s.do('actTownSell');
  assert.strictEqual(r.n, s.api.T_WANT_MAX);
  refused(s, 'full', 'actTownSell');
});

test('wishing well: one wish a day, rolled on the seeded gameplay stream with the old chances', () => {
  refused(at(8, {}), 'locked', 'actWish');
  // the rule never calls Math.random: make it throw inside the game
  const s = town();
  vm.runInContext('Math.random=()=>{throw new Error("Math.random in a gameplay rule")}', s.game.ctx);
  assert.ok(s.do('actWish').ok);
  refused(s, 'today', 'actWish');
  // same chances as before: <.05 scale (pet), <.45 gold 50-150, <.75 seeds, else XP
  const kind = (r, pet) => { const t = town(); t.st.pet.has = pet ? 1 : 0; t.G.rng = () => r; return t.do('actWish'); };
  assert.strictEqual(kind(0.01, true).kind, 'scale');
  assert.strictEqual(kind(0.01, false).kind, 'gold');
  assert.strictEqual(kind(0.3, true).kind, 'gold');
  assert.strictEqual(kind(0.3, true).gold, 50 + Math.floor(0.3 * 101));
  assert.strictEqual(kind(0.5, true).kind, 'seeds');
  assert.strictEqual(kind(0.9, true).kind, 'xp');
  // over many seeded days the shares match the thresholds
  const t = town(), n = { scale: 0, gold: 0, seeds: 0, xp: 0 };
  t.st.pet.has = 1;
  for (let i = 0; i < 4000; i++) { t.st.town.wish = ''; n[t.do('actWish').kind]++; }
  const share = (k) => n[k] / 4000;
  assert.ok(Math.abs(share('scale') - 0.05) < 0.015 && Math.abs(share('gold') - 0.40) < 0.03 && Math.abs(share('seeds') - 0.30) < 0.03 && Math.abs(share('xp') - 0.25) < 0.03, JSON.stringify(n));
});

test('systems config: one file per profile, every system, no game rules; switched on by name', () => {
  for (const id of listProfiles()) {
    const f = loadSystems(id);
    assert.deepStrictEqual(Object.keys(f.systems).sort(), SYSTEMS.slice().sort(), id);
  }
  assert.deepStrictEqual(parseSystems('none'), []);
  assert.deepStrictEqual(parseSystems(undefined), []);
  assert.deepStrictEqual(parseSystems('all'), SYSTEMS.slice().sort());
  assert.deepStrictEqual(parseSystems('well,board'), ['board', 'well']);
  assert.throws(() => parseSystems('mine'), /unknown system/);
  assert.deepStrictEqual(Object.keys(systemsFor('optimizer', 'board')), ['board']);
  const bad = JSON.parse(JSON.stringify(loadSystems('optimizer')));
  bad.systems.board.reward = 5;
  assert.throws(() => checkSystems(bad, 'x'), /looks like a game rule/);
  // profiles differ: not every player uses every system the same way
  const v = (id) => SYSTEMS.map((k) => loadSystems(id).systems[k].visitChance).join(',');
  assert.notStrictEqual(v('optimizer'), v('idle-checker'));
});

test('no system on = the historical player: no Phase 3A rule runs and no new metrics appear', () => {
  const P = loadProfile('engaged-casual');
  const used = new Set();
  const r = runPlayer({ seed: 3, profile: P, days: 3, systems: {}, onAction: (rule) => used.add(rule) });
  for (const k of ['actBuyBoost', 'actClaimJournal', 'actBoardGive', 'actTownBuy', 'actTownSell', 'actWish', 'townSt', 'boardSt', 'fishDaily']) assert.ok(!used.has(k), k);
  assert.deepStrictEqual(r.systems, []);
  assert.ok(!('boardsDone' in r.metrics));
  assert.strictEqual(r.time.activeMinByArea.town, 0);
});

test('systems on: deterministic, every system used, nothing collected twice, no violations', () => {
  const P = loadProfile('optimizer'), sys = systemsFor('optimizer', 'all');
  const a = runPlayer({ seed: 2, profile: P, days: 4, systems: sys });
  const b = runPlayer({ seed: 2, profile: P, days: 4, systems: sys });
  assert.strictEqual(JSON.stringify(a), JSON.stringify(b));
  assert.deepStrictEqual(a.violations, []);
  assert.ok(a.metrics.boostRanksAtEnd > 0 && a.metrics.journalTiersClaimed > 0 && a.metrics.boardsDone > 0 && a.metrics.wishes > 0 && a.metrics.townShopBuys > 0, JSON.stringify(a.metrics));
  assert.ok(a.metrics.boardsDone <= 4 && a.metrics.wishes <= 4, 'one board and one wish a day at most');
  assert.ok((a.resources.planks.BoardGive || 0) === a.metrics.boardsDone * 3, 'each finished request paid its planks once');
  // switching one system on changes only what that system touches: the others' rules never run
  const used = new Set();
  runPlayer({ seed: 2, profile: P, days: 2, systems: systemsFor('optimizer', 'well'), onAction: (rule) => used.add(rule) });
  assert.ok(used.has('actWish') && !used.has('actBoardGive') && !used.has('actBuyBoost') && !used.has('actTownBuy'));
});
