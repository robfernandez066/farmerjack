'use strict';
/* The simulated players and the town landmarks (`landmark` in lib/systems.js: a trial, only in runs that name it). The farm starts with its big projects done. */
const test = require('node:test');
const assert = require('node:assert');
const { postTut } = require('./helpers');
const { runPlayer } = require('../lib/player');
const { loadProfile } = require('../lib/config');
const { SYSTEMS, APPROVED, TRIAL, parseSystems, loadSystems, systemsFor, checkSystems } = require('../lib/systems');

const DAY = 864e5;
function grown(land) {
  const s = postTut(), a = s.api;
  Object.assign(s.st, { level: 26, xp: a.xpFor(26), gold: 900000, nails: 100, made: { jam: 1 }, land: a.LAND.slice(0, land).map((p) => p.id), study: { n: Object.fromEntries(Object.entries(a.STUDY).map(([k, R]) => [k, R.gold.length])) },
    hall: { cur: 5, g: 0, it: {}, end: 0, done: { rose: 1, pip: 1, walt: 1, fern: 1, bruno: 1 }, fest: s.now - 7 * DAY, claimed: 1 }, home: { tier: a.HOME_TIERS.length - 1 } });
  s.st.lum.planks = 200; Object.assign(s.st.items, { ore_copper: 200, ore_iron: 200, cloth: 60 });
  s.sync();
  return { start: new Date(s.now).toISOString(), save: JSON.stringify(s.st) };
}
const play = (days, land, set) => {
  const systems = systemsFor('engaged-casual', ['approved', 'landmark']);
  systems.landmark = { ...systems.landmark, visitChance: 1, ...set };
  return runPlayer({ seed: 1, profile: loadProfile('engaged-casual'), days, systems, from: grown(land) });
};
const sound = (r) => { assert.deepStrictEqual(r.violations, []); assert.ok(r.reload); assert.strictEqual(r.economy.unbooked, 0); };

test('landmarks are a trial: named runs only, never in all or approved, settings checked', () => {
  assert.deepStrictEqual(TRIAL, ['landmark', 'travel', 'pigs', 'field3', 'cannery', 'sugar']); assert.ok(TRIAL.every((k) => !SYSTEMS.includes(k) && !APPROVED.includes(k)));
  assert.ok(!parseSystems('all,approved').includes('landmark')); assert.ok(parseSystems('approved,landmark').includes('landmark'));
  const f = loadSystems('engaged-casual'), bad = (x) => () => checkSystems({ ...f, trial: { landmark: { ...f.trial.landmark, ...x } } }, 'engaged-casual');
  assert.throws(bad({ visitChance: 2 }), /landmark\.visitChance/); assert.throws(bad({ early: 1 }), /landmark\.early/); assert.throws(bad({ goldReserve: -1 }), /landmark\.goldReserve/);
});

test('all the land: hears the Mayor, builds the Clock Tower, welcomes it, and the next one waits a week', () => {
  const r = play(12, 8), x = r.landmarks.each.clock;
  sound(r);
  assert.ok(x.told <= x.start && x.start <= x.funded && x.done - x.funded >= 3, JSON.stringify(x));
  assert.strictEqual(r.metrics.landmarksDone, 1);
  assert.strictEqual(r.economy.spent.landmarks >= 200000, true);
  if (r.landmarks.each.band) assert.ok(r.landmarks.each.band.offered - x.done >= 7);
});

test('six parcels: the quiet offer is left alone, unless this player starts early', () => {
  const quiet = play(2, 6), early = play(2, 6, { early: true });
  sound(quiet); sound(early);
  assert.ok(quiet.landmarks.each.clock.offered >= 0 && quiet.landmarks.each.clock.start == null); assert.strictEqual(quiet.metrics.landmarkGold, 0);
  assert.ok(early.landmarks.each.clock.start != null && early.landmarks.each.clock.told == null); assert.ok(early.metrics.landmarkGold >= 200000);
});
