'use strict';
/* Experimental profile calibration (tools/calibration.js) and the player behaviour options it uses.
   Rob (Dec 20): his recording is the expert benchmark and stays unchanged; standard profiles, game rules and economy
   unchanged; behaviour scored as well as speed; several recordings supported; no overfitting to one player. */
const test = require('node:test');
const assert = require('node:assert');
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const { summarize, gestures, profileInputs } = require('../tools/calibrate');
const { loadProfile, checkProfile, listProfiles } = require('../lib/config');
const { runPlayer } = require('../lib/player');
const C = require('../tools/calibration');

const ROOT = path.join(__dirname, '..');
const cal = C.loadCal();
const benchFile = path.join(ROOT, cal.recordings[0].file);
const bench = JSON.parse(fs.readFileSync(benchFile, 'utf8'));
const NEW_DEC = ['declineOrderWaitSeconds', 'keepForOrders', 'stockForOrders', 'stockDefault', 'stockMultiplier', 'binOnlyToBuy', 'cashFloor'];

test('benchmark: Rob\'s recording is kept unchanged and still summarizes the same', () => {
  const h = crypto.createHash('sha256').update(fs.readFileSync(benchFile)).digest('hex').slice(0, 16);
  assert.strictEqual(h, '9697ec3a9be3229c', 'the benchmark recording changed');
  const s = summarize(bench);
  assert.strictEqual(s.resetDetected, true);
  assert.strictEqual(s.activeMinutes, 40.12);
  assert.strictEqual(s.pacing.tutorialActiveMin, 1.2);
  assert.deepStrictEqual([s.milestones.L7, s.milestones.millBuilt, s.milestones.coopBuilt, s.milestones.L11], [11.26, 11.48, 16.98, 33.77]);
  assert.deepStrictEqual([s.okActions.actPlant, s.okActions.actHarvest, s.okActions.actFulfilOrder, s.okActions.actSellBin], [439, 403, 26, 3]);
});

test('drag is measured as whole gestures, not only the gap between plots inside one drag', () => {
  const d = summarize(bench).measured.drag;
  assert.strictEqual(d.drags, 132);
  assert.ok(d.gestureSeconds > 0.9 && d.gestureSeconds < 1.2, `per drag ${d.gestureSeconds}`);
  assert.ok(d.perPlotSeconds > 0.05 && d.perPlotSeconds < 0.09, `per plot ${d.perPlotSeconds}`);
  const ev = []; const at = (s, k, o = {}) => ev.push({ k, rt: s * 1000, sc: 'farm,ui', ...o });
  at(0, 'tap'); for (let i = 0; i < 5; i++) at(0.1 + i * 0.05, 'act', { name: 'actPlant', ok: true });
  at(0.6, 'tap'); at(1.0, 'tap'); for (let i = 0; i < 5; i++) at(1.1 + i * 0.05, 'act', { name: 'actWater', ok: true });
  const g = gestures(ev);
  assert.strictEqual(g.drags, 2); assert.strictEqual(g.runs, 1); assert.strictEqual(g.otherTapsPerDrag, 0.5);
});

test('measured inputs come from the recording; a part of it can be summarized alone (hold-out)', () => {
  const base = loadProfile('optimizer');
  const all = profileInputs(summarize(bench), base), early = profileInputs(summarize(bench, { untilActiveMin: 20 }), base);
  assert.strictEqual(all['sessions.tutorialMinutes'], 1.2);
  assert.strictEqual(all['monetization.watchesBonusAds'], false);
  assert.ok(Math.abs(all['actionCost.fishingCastSeconds'] - (5.14 - base.skill.knownFishSeconds)) < 0.01);
  assert.ok(summarize(bench, { untilActiveMin: 20 }).activeMinutes <= 20);
  assert.ok(early['actionCost.dragGestureSeconds'] > 0);
});

test('several recordings: measured settings are the median of those that have the data', () => {
  const r = (v, b) => ({ inputs: { 'actionCost.tapSeconds': v, 'skill.reelSecondsByRarity': [v, v * 2, 3, 4], 'monetization.watchesBonusAds': b, 'actionCost.plotsPerGesture': v * 10 } });
  const m = C.measuredValues([r(1, false), r(3, true), r(2, true), { inputs: { 'actionCost.tapSeconds': null } }]);
  assert.strictEqual(m['actionCost.tapSeconds'], 2);
  assert.deepStrictEqual(m['skill.reelSecondsByRarity'], [2, 4, 3, 4]);
  assert.strictEqual(m['monetization.watchesBonusAds'], true);
  assert.strictEqual(m['actionCost.plotsPerGesture'], 20);
});

test('new player options are off by default: profile files unchanged, same results with them unset or zero', () => {
  for (const id of listProfiles()) {
    const p = loadProfile(id);
    for (const k of ['dragGestureSeconds', 'plotsPerGesture']) assert.ok(!(k in p.actionCost), `${id} sets ${k}`);
    for (const k of NEW_DEC) assert.ok(!(k in p.decisions), `${id} sets ${k}`);
  }
  const P = loadProfile('engaged-casual');
  const zero = { ...P, actionCost: { ...P.actionCost, dragGestureSeconds: 0 }, decisions: { ...P.decisions, keepForOrders: 0, stockForOrders: false, binOnlyToBuy: false } };
  const a = runPlayer({ seed: 3, profile: P, days: 2 }), b = runPlayer({ seed: 3, profile: zero, days: 2 });
  assert.deepStrictEqual(b.metrics, a.metrics);
  assert.strictEqual(b.draws, a.draws);
  assert.throws(() => checkProfile({ ...P, decisions: { ...P.decisions, stockMultiplier: -1 } }), /stockMultiplier/);
  assert.throws(() => checkProfile({ ...P, decisions: { ...P.decisions, binOnlyToBuy: 'yes' } }), /binOnlyToBuy/);
});

test('completed-tutorial start: the farm the real tutorial leaves, made by the game', () => {
  const doc = require('../lib/starts').STARTS.played;
  const st = doc.save;
  assert.match(doc.note, /PLAYED/);
  assert.deepStrictEqual([st.tut, st.level, st.xp, st.gold, st.exp], [99, 2, 52, 48, 1]);
  assert.ok(st.plots.length > 6);
  const s = summarize(bench);
  // Rob's farm when his tutorial ended had the same level, XP and gold (tut 99 event)
  const end = bench.events.slice().sort((x, y) => x.rt - y.rt).filter((e) => e.k === 'tut' && e.v === 99).pop();
  assert.deepStrictEqual([end.lv, end.xp, end.gold], [st.level, st.xp, st.gold]);
  assert.ok(s.fromFreshSave);
});

test('calibrated variant: valid profile, behaviour rules change what the player does, no violations', () => {
  const base = loadProfile(cal.profile);
  const recs = cal.recordings.map((r) => C.loadRecording(cal, r, base));
  const values = C.measuredValues(recs);
  const names = C.factorNames(cal);
  const P = C.profileFor(cal, names, values);
  assert.strictEqual(P.decisions.stockForOrders, true);
  assert.strictEqual(P.actionCost.tapSeconds, 0.82);
  assert.strictEqual(loadProfile('optimizer').actionCost.dragPerPlotSeconds, 0.25, 'profiles/optimizer.json itself unchanged');
  const w = recs[0].window;
  const job = (factors) => C.runOne(cal, { factors, values, extra: {}, seed: 1, cutoffs: [w] });
  const asIs = job([]), full = job(names);
  assert.strictEqual(full.violations, 0);
  const c0 = asIs.counts[w], c1 = full.counts[w];
  assert.ok((c1.actSellBin || 0) < (c0.actSellBin || 0) / 10, 'bin only to finish a purchase');
  assert.ok(c1.actFulfilOrder > c0.actFulfilOrder, 'stock for orders fills more orders');
  assert.ok(c1.actPlant < c0.actPlant, 'longer crops for stock: fewer plantings');
  const agg = C.aggregate([full], [w]);
  const sc = C.score(cal, agg, recs[0]);
  assert.ok(sc.milestones.n >= 15 && sc.activity.abs >= 0);
});

/* ---------- scoring corrections (Rob, Dec 20 review of PR 7) ---------- */
const rec = (milestones, extra = {}) => ({ id: 'r', milestones, counts: null, window: null, ...extra });
const run = (mile, limit = 90) => ({ mile, counts: {}, limit, violations: 0, deadlocks: 0 });

test('scoring: runs that never reach a milestone count (one success out of four is not a perfect score)', () => {
  const player = rec({ L5: 6.41 });
  const oneOfFour = C.aggregate([run({ L5: 6.41 }), run({}), run({}), run({})], []);
  assert.strictEqual(oneOfFour.mile.L5.reached, 1);
  assert.strictEqual(oneOfFour.mile.L5.median, null, 'most runs missed it: no plain median');
  assert.strictEqual(oneOfFour.mile.L5.censored, 90);
  const sc = C.score(cal, oneOfFour, player);
  assert.ok(sc.milestones.abs > 2, `score ${sc.milestones.abs} must be far from perfect`);
  const allFour = C.aggregate([run({ L5: 6.41 }), run({ L5: 6.41 }), run({ L5: 6.41 }), run({ L5: 6.41 })], []);
  assert.strictEqual(C.score(cal, allFour, player).milestones.abs, 0);
  const threeOfFour = C.aggregate([run({ L5: 6 }), run({ L5: 7 }), run({ L5: 8 }), run({})], []);
  assert.strictEqual(threeOfFour.mile.L5.censored, 7.5, 'the miss sorts last at the limit');
});

test('scoring: the miss limit is the profile\'s first session, not a fixed 90 minutes', () => {
  const base = loadProfile(cal.profile);
  const values = C.measuredValues(cal.recordings.map((r) => C.loadRecording(cal, r, base)));
  const r = C.runOne(cal, { factors: [], values, extra: { 'sessions.firstSessionMinutes': 30 }, seed: 1, cutoffs: [] });
  assert.strictEqual(r.limit, 30);
  assert.ok(!('L19' in r.mile));
  const agg = C.aggregate([r], []);
  assert.strictEqual(agg.mile.L19 ? agg.mile.L19.censored : agg.limit, 30);
  assert.strictEqual(C.aggregate([run({}, 45), run({}, 45)], []).mile.L9.censored, 45);
});

test('activity is compared over the same post-tutorial minutes', () => {
  const base = loadProfile(cal.profile);
  const r0 = C.loadRecording(cal, cal.recordings[0], base);
  assert.strictEqual(r0.window, 38.92, 'minutes after the tutorial ended');
  assert.strictEqual(r0.counts.actPlant, 427, 'the 12 tutorial plantings are left out');
  // the model's window starts after its tutorial minutes: a long tutorial must not eat the window
  const values = C.measuredValues([r0]);
  const short = C.runOne(cal, { factors: [], values, extra: { 'sessions.tutorialMinutes': 1 }, seed: 1, cutoffs: [5] });
  const long = C.runOne(cal, { factors: [], values, extra: { 'sessions.tutorialMinutes': 30 }, seed: 1, cutoffs: [5] });
  assert.ok(long.counts[5].actPlant > 0 && long.counts[5].actPlant === short.counts[5].actPlant, 'same first 5 post-tutorial minutes');
});

test('pooling: a missing measurement never pulls a value toward a default', () => {
  const m = C.measuredValues([
    { inputs: { 'skill.reelSecondsByRarity': [5, null, null, null], 'actionCost.tapSeconds': null } },
    { inputs: { 'skill.reelSecondsByRarity': [7, 9, null, null], 'actionCost.tapSeconds': 0.9 } },
  ]);
  assert.deepStrictEqual(m['skill.reelSecondsByRarity'], [6, 9, null, null]);
  assert.strictEqual(m['actionCost.tapSeconds'], 0.9);
  const P = C.profileFor(cal, ['fishing', 'taps'], m);
  const base = loadProfile(cal.profile);
  assert.deepStrictEqual(P.skill.reelSecondsByRarity, [6, 9, base.skill.reelSecondsByRarity[2], base.skill.reelSecondsByRarity[3]]);
  assert.strictEqual(profileInputs(summarize(bench), base)['skill.reelSecondsByRarity'][2], null, 'no epic reel in the recording: not measured');
});

test('a recording with no comparable milestones or activity is handled safely', () => {
  const agg = C.aggregate([run({ L5: 7 })], []);
  const empty = C.score(cal, agg, rec({}));
  assert.deepStrictEqual(empty, { milestones: null, activity: null });
  const late = C.score(cal, agg, rec({ L5: 6 }), 10);
  assert.strictEqual(late.milestones, null, 'nothing after the hold-out point');
  const p = C.pooled([empty, C.score(cal, agg, rec({ L5: 7 }))]);
  assert.strictEqual(p.milestones.abs, 0);
  assert.strictEqual(p.milestones.recordings, 1);
  assert.deepStrictEqual(C.pooled([empty]), { milestones: { abs: null, signed: null, recordings: 0 }, activity: { abs: null, recordings: 0 } });
});

test('the completed-tutorial save is the default start; the skipped-tutorial save stays available', () => {
  const { STARTS, DEFAULT_START, startSave } = require('../lib/starts');
  assert.strictEqual(DEFAULT_START, 'played');
  const P = loadProfile('engaged-casual');
  const a = runPlayer({ seed: 2, profile: P, days: 1 }), b = runPlayer({ seed: 2, profile: P, days: 1, from: STARTS.played });
  assert.deepStrictEqual(a.metrics, b.metrics);
  assert.strictEqual(startSave('skip').save.gold, 0);
  assert.throws(() => startSave('nope'), /unknown start/);
});
