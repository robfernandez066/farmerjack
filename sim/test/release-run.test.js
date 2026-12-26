'use strict';
/* What the release economy run needs: the public build's rules (no ads, no purchases), the other fishing spots, and a daily record that changes nothing. */
const test = require('node:test');
const assert = require('node:assert');
const { postTut, POST_TUT } = require('./helpers');
const { stripDev } = require('../lib/loader');
const { runPlayer } = require('../lib/player');
const { loadProfile } = require('../lib/config');
const { systemsFor, loadSystems, checkSystems } = require('../lib/systems');
const { jobs } = require('../lib/batch');

const J = (x) => JSON.parse(JSON.stringify(x));
const run = (id, days, systems, o = {}) => J(runPlayer({ seed: 3, profile: loadProfile(id), days, systems: systemsFor(id, systems), ...o }));

test('stripDev cuts what build.py cuts, and refuses marks that do not pair up', () => {
  assert.strictEqual(stripDev('a/*@dev*/b/*@/dev*/c/*@dev*/\nd\n/*@/dev*/e'), 'ace');
  for (const bad of ['a/*@dev*/b', 'a/*@/dev*/b', '/*@dev*/a/*@dev*/b/*@/dev*/c/*@/dev*/']) assert.throws(() => stripDev(bad), /pair up/);
});

test('the public build has no ads and no purchases, and its farms load', () => {
  const s = postTut({ build: 'public', strict: true }), a = s.api;
  assert.strictEqual(a.TEST_STORE, false); assert.strictEqual(a.DEV_BUILD, false); assert.strictEqual(a.KEY, 'farmerjack.public');
  s.st.level = 15; s.st.shop.own = { adSkip: true, autoFish: true, autoChop: true, autoMine: true };
  assert.deepStrictEqual([a.adsLeft(), a.spdLeft(), a.pouchesLeft(), a.nailAdLeft(), a.ownSkip(), a.ownAuto('autoFish')], [0, 0, 0, false, false, false]);
  assert.strictEqual(postTut().api.TEST_STORE, true, 'the default stays the development build');
  assert.throws(() => postTut({ build: 'beta' }), /unknown build/);
});

test('a player of the public build never gets ad money or an ad nail', () => {
  const dev = run('optimizer', 3, 'approved'), pub = run('optimizer', 3, 'approved', { build: 'public' });
  assert.ok(dev.economy.earned['order ad bonus'] > 0 && dev.metrics.nailAds > 0, 'the same player uses both where they exist');
  assert.strictEqual(pub.economy.earned['order ad bonus'], undefined); assert.strictEqual(pub.metrics.nailAds, 0);
  assert.deepStrictEqual(pub.violations, []); assert.strictEqual(pub.reload, true);
});

test('record adds the days and nothing else', () => {
  const plain = run('engaged-casual', 8, 'approved'), { daily, reloads, ...rest } = run('engaged-casual', 8, 'approved', { record: true });
  assert.deepStrictEqual(rest, plain);
  assert.strictEqual(plain.daily, undefined);
  const last = daily.at(-1);
  assert.ok(daily.length >= 7 && daily.every((d, i) => !i || d.day > daily[i - 1].day));
  assert.strictEqual(last.gold, plain.end.gold); assert.strictEqual(last.earned, plain.economy.earnedTotal); assert.strictEqual(last.level, plain.end.level);
  for (const k of Object.keys(last.stock)) assert.strictEqual((last.goodsIn[k] || 0) - (last.goodsOut[k] || 0), last.stock[k] - (POST_TUT.save.items[k] || 0), k);
  assert.deepStrictEqual(reloads, [{ day: 7, ok: true }]);
});

test('travel: off without its system; with it the player fishes the river once it opens', () => {
  const off = run('optimizer', 6, 'approved'), on = run('optimizer', 6, 'approved,travel');
  assert.strictEqual(off.milestones.travel_river, undefined); assert.strictEqual(off.metrics.riverDay, undefined);
  assert.ok(on.metrics.riverDay >= 1); assert.ok(on.metrics.fishKinds > 8, 'more kinds than the Lily Pond has');
  assert.deepStrictEqual(on.violations, []); assert.strictEqual(on.reload, true);
  const f = loadSystems('optimizer');
  assert.throws(() => checkSystems({ ...f, trial: { ...f.trial, travel: { visitChance: 2 } } }, 'optimizer'), /travel.visitChance/);
});

test('a batch without the two options keeps its job list as it was', () => {
  const c = { profiles: ['optimizer'], seeds: [1], days: 2 };
  assert.deepStrictEqual(Object.keys(jobs(c)[0]), ['profile', 'seed', 'days', 'start', 'systems']);
  assert.deepStrictEqual(jobs({ ...c, build: 'public', record: true })[0], { ...jobs(c)[0], build: 'public', record: true });
});
