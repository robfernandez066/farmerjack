'use strict';
/* Phase 2A player model: plays through the game's own rules, plans for orders and Hazel, stays deterministic,
   and reports deadlocks instead of hiding them. */
const test = require('node:test');
const assert = require('node:assert');
const { runPlayer } = require('../lib/player');
const { loadProfile } = require('../lib/config');
const POST_TUT = require('../fixtures/saves/post-tutorial.json');

const EC = loadProfile('engaged-casual');

test('engaged casual, day 1: Mill built and Hazel served through the rules, no violations, deterministic', () => {
  let paid = 0;
  const a = runPlayer({ seed: 3, profile: EC, days: 1, onAction: (rule, r, am, s) => { if (rule === 'actHazel' && r.ok) paid = s.st.nails; } });
  const b = runPlayer({ seed: 3, profile: EC, days: 1 });
  assert.deepStrictEqual(a, b);
  assert.deepStrictEqual(a.violations, []);
  assert.deepStrictEqual(a.deadlock, []);
  assert.strictEqual(a.reload, true);
  assert.ok(a.milestones.millBuilt, 'Mill built');
  assert.ok(a.milestones.hazelAvailable && a.milestones.hazelDone, 'first Hazel request planned for and handed in');
  // nails right after Hand in (the default played-tutorial start goes on to spend them the same day)
  assert.ok(paid >= 2, 'Hazel paid nails');
  assert.ok(a.metrics.hazelWaitHours >= 0);
  // active minutes include the assumed tutorial
  assert.ok(a.metrics.millActiveMin > EC.sessions.tutorialMinutes);
});

test('profiles change how the game is played, never whether the states are valid', () => {
  const opt = loadProfile('optimizer');
  const a = runPlayer({ seed: 5, profile: EC, days: 1 });
  const b = runPlayer({ seed: 5, profile: opt, days: 1 });
  assert.notDeepStrictEqual(a.metrics, b.metrics);
  assert.deepStrictEqual(a.violations, []);
  assert.deepStrictEqual(b.violations, []);
});

test('a farm with nothing left to work with is reported as a deadlock', () => {
  const st = JSON.parse(typeof POST_TUT.save === 'string' ? POST_TUT.save : JSON.stringify(POST_TUT.save));
  st.gold = 0;
  for (const k in st.seeds) st.seeds[k] = 0;
  for (const k in st.items) st.items[k] = 0;
  for (const p of st.plots) Object.assign(p, { crop: null, w: false, t: 0 });
  const r = runPlayer({ seed: 1, profile: EC, days: 2, from: { start: POST_TUT.start, save: st } });
  assert.strictEqual(r.metrics.deadlocks, 1);
  assert.match(r.deadlock.join(' '), /hard: no crops, seeds, goods or gold/);
});

test('the Phase 1 progression demo (used by browser:saves-roundtrip) still reads the profile fields', () => {
  const { play } = require('../examples/progression');
  const r = play(2, false);
  assert.ok(r.level > 2 && r.playedMin > 0 && r.playedMin < 1000, `level ${r.level}, played ${r.playedMin}`);
  assert.deepStrictEqual(r.violations, []);
});

/* Phase 2B: the player USES the new systems through the rules, and the books balance. */
test('engaged casual, 4 days: builds and runs coop/barn, upgrades, claims gifts, quests and achievements; gold fully booked', () => {
  const r = runPlayer({ seed: 7, profile: EC, days: 4 });
  assert.deepStrictEqual(r.violations, []);
  assert.deepStrictEqual(r.deadlock, []);
  assert.strictEqual(r.reload, true);
  for (const k of ['coopBuilt', 'barnBuilt', 'firstEgg', 'firstMilk', 'firstDailyGift', 'firstQuestClaim', 'firstAchievement', 'firstUpgrade']) assert.ok(r.milestones[k], `${k} reached`);
  assert.ok(r.economy.earned['daily gift'] > 0 && r.economy.earned['daily quests'] > 0 && r.economy.earned.achievements > 0);
  assert.ok(r.economy.spent['building upgrades'] > 0); // Dec 21 design build: buildings cost no gold (spent.buildings is 0)
  assert.strictEqual(r.economy.unbooked, 0, 'every gold change is booked to a source or a sink');
  assert.ok(r.time.activeMinByArea.production > 0 && r.time.activeMinByArea.claims > 0);
  // milestones carry active AND calendar time
  assert.ok(r.milestones.millBuilt.activeMin > 0 && r.milestones.millBuilt.elapsedHours > 0);
  // upgrades record when they became possible, affordable and bought (in that order)
  const u = Object.values(r.upgrades).find((x) => x.bought);
  assert.ok(u && u.eligible.activeMin <= u.affordable.activeMin && u.affordable.activeMin <= u.bought.activeMin);
});

test('session budget: actions start only within the budget; only finishing steps (reel, falling tree) may run over', () => {
  const r = runPlayer({ seed: 11, profile: EC, days: 3 });
  const reelMax = Math.max(...EC.skill.reelSecondsByRarity) + EC.actionCost.tapSeconds + EC.actionCost.treeFellSeconds;
  assert.ok(r.sessions.maxOverrunSec <= reelMax, `overrun ${r.sessions.maxOverrunSec}s`);
  assert.ok(r.sessions.usedMin <= r.sessions.budgetMin + (r.sessions.count * reelMax) / 60);
});

test('profiles that skip a system never touch it', () => {
  const idle = loadProfile('idle-checker');
  const r = runPlayer({ seed: 7, profile: idle, days: 4 });
  assert.deepStrictEqual(r.violations, []);
  assert.ok(!r.milestones.kitchBuilt && !r.milestones.creameryBuilt && !r.milestones.firstQuestClaim && !r.milestones.firstToolUpgrade);
  assert.ok(!r.economy.spent.nails);
});

/* Rob, Dec 23: Hazel comes before the feed and the Mill, and the Mill leaves the hall its wheat. */
const { postTut } = require('./helpers');
const { systemsFor } = require('../lib/systems');
function millFarm(items) {
  const s = postTut(), S = s.st;
  Object.assign(S, { level: 14, xp: s.api.xpFor(14), gold: 5000 });
  S.mill.built = true;
  Object.assign(S.made, { flour: 1, carrot: 1 });
  for (const p of S.plots) Object.assign(p, { crop: null, w: false, t: 0 });
  for (const k in S.items) S.items[k] = 0;
  Object.assign(S.items, items);
  s.sync();
  return s;
}
const from = (s) => ({ start: new Date(s.now).toISOString(), save: JSON.parse(JSON.stringify(s.st)) });

test("Hazel's complete request is handed in before the Mill takes its wheat", () => {
  const s = millFarm({ wheat: 24, carrot: 20 }), seen = [];
  s.st.carp.req = { lines: [{ k: 'item', id: 'wheat', n: 20 }, { k: 'item', id: 'carrot', n: 20 }], gold: 120, xp: 200, nails: 2, day: s.api.dayKey() };
  runPlayer({ seed: 1, profile: loadProfile('idle-checker'), days: 1, from: from(s), onAction: (rule, r) => { if (r && r.ok && (rule === 'actHazel' || rule === 'actBake')) seen.push(rule); } });
  assert.strictEqual(seen[0], 'actHazel', seen.join(' '));
});

test('the Mill leaves the wheat the open hall room still takes, and grinds what is over', () => {
  const s = millFarm({ wheat: 120 }), low = [];
  s.st.made.jam = 1;
  assert.ok(s.do('actHallReveal').ok);
  let bakes = 0;
  const onAction = (rule, r, m, sim) => { if (rule !== 'actBake' || !r.ok) return; bakes++; const left = sim.api.hallNeed('wheat') - sim.api.hallGot('wheat'); if (sim.st.items.wheat < left) low.push([sim.st.items.wheat, left]); };
  const run = (got) => { s.st.hall.it.wheat = got; bakes = 0; runPlayer({ seed: 1, profile: loadProfile('idle-checker'), days: 1, systems: systemsFor('idle-checker', 'approved'), from: from(s), onAction }); return bakes; };
  run(0);
  assert.ok(run(290) > 0, 'grinds again once the room has nearly all of it');
  assert.deepStrictEqual(low, []);
});
