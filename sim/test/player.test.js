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
  const a = runPlayer({ seed: 3, profile: EC, days: 1 });
  const b = runPlayer({ seed: 3, profile: EC, days: 1 });
  assert.deepStrictEqual(a, b);
  assert.deepStrictEqual(a.violations, []);
  assert.deepStrictEqual(a.deadlock, []);
  assert.strictEqual(a.reload, true);
  assert.ok(a.milestones.millBuilt, 'Mill built');
  assert.ok(a.milestones.hazelAvailable && a.milestones.hazelDone, 'first Hazel request planned for and handed in');
  assert.ok(a.end.nails >= 2, 'Hazel paid nails');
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
