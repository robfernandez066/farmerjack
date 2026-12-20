'use strict';
/* Rob's expert playtest is the fixed benchmark for the EXPERIMENTAL Optimizer calibration (tools/optimizer-calibration.js).
   The recording must stay byte-for-byte as exported, the new player-model options must be off unless a profile sets
   them (Engaged Casual, Idle Checker and the Optimizer file itself unchanged), and the calibrated variant must be a
   valid profile that plays without invariant violations. */
const test = require('node:test');
const assert = require('node:assert');
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const { summarize, gestures } = require('../tools/calibrate');
const { loadProfile, checkProfile, listProfiles } = require('../lib/config');
const { runPlayer } = require('../lib/player');
const C = require('../tools/optimizer-calibration');

const ROOT = path.join(__dirname, '..');
const cal = C.loadCal();
const benchFile = path.join(ROOT, cal.benchmark);
const bench = JSON.parse(fs.readFileSync(benchFile, 'utf8'));

test('benchmark: Rob\'s recording is kept unchanged and still summarizes the same', () => {
  const h = crypto.createHash('sha256').update(fs.readFileSync(benchFile)).digest('hex').slice(0, 16);
  assert.strictEqual(h, '9697ec3a9be3229c', 'the benchmark recording changed');
  const s = summarize(bench);
  assert.strictEqual(s.resetDetected, true);
  assert.strictEqual(s.activeMinutes, 40.12);
  assert.strictEqual(s.pacing.tutorialActiveMin, 1.2);
  assert.deepStrictEqual([s.milestones.L7, s.milestones.millBuilt, s.milestones.coopBuilt, s.milestones.L11], [11.26, 11.48, 16.98, 33.77]);
});

test('drag is measured as whole gestures, not only the gap between plots inside one drag', () => {
  const d = summarize(bench).measured.drag;
  assert.strictEqual(d.drags, 132);
  assert.ok(d.gestureSeconds > 0.9 && d.gestureSeconds < 1.2, `per drag ${d.gestureSeconds}`);
  assert.ok(d.perPlotSeconds > 0.05 && d.perPlotSeconds < 0.09, `per plot ${d.perPlotSeconds}`);
  assert.ok(d.effectivePerPlotSeconds > 4 * 0.03, 'whole-run cost per plot is well above the in-drag gap');
  // two drags of 5 plots, 1 s apart, with a tool switch tap between them
  const ev = []; const at = (s, k, o = {}) => ev.push({ k, rt: s * 1000, sc: 'farm,ui', ...o });
  at(0, 'tap'); for (let i = 0; i < 5; i++) at(0.1 + i * 0.05, 'act', { name: 'actPlant', ok: true });
  at(0.6, 'tap'); at(1.0, 'tap'); for (let i = 0; i < 5; i++) at(1.1 + i * 0.05, 'act', { name: 'actWater', ok: true });
  const g = gestures(ev);
  assert.strictEqual(g.drags, 2); assert.strictEqual(g.runs, 1); assert.strictEqual(g.otherTapsPerDrag, 0.5);
});

test('new player-model options are off by default: profile files unchanged, same results with them unset or zero', () => {
  for (const id of listProfiles()) {
    const p = loadProfile(id);
    for (const k of ['dragGestureSeconds', 'plotsPerGesture']) assert.ok(!(k in p.actionCost), `${id} sets ${k}`);
    for (const k of ['declineOrderWaitSeconds', 'keepForOrders']) assert.ok(!(k in p.decisions), `${id} sets ${k}`);
  }
  const P = loadProfile('engaged-casual');
  const zero = { ...P, actionCost: { ...P.actionCost, dragGestureSeconds: 0 }, decisions: { ...P.decisions, keepForOrders: 0 } };
  const a = runPlayer({ seed: 3, profile: P, days: 2 }), b = runPlayer({ seed: 3, profile: zero, days: 2 });
  assert.deepStrictEqual(b.metrics, a.metrics);
  assert.strictEqual(b.draws, a.draws);
});

test('calibrated Optimizer: valid profile, Rob\'s tutorial-end farm via the game\'s own rules, no violations', () => {
  const names = Object.keys(cal.factors);
  const P = C.profileFor(cal, names);
  assert.doesNotThrow(() => checkProfile(P));
  assert.strictEqual(P.actionCost.dragGestureSeconds, 1.05);
  assert.strictEqual(loadProfile('optimizer').actionCost.dragPerPlotSeconds, 0.25, 'profiles/optimizer.json itself unchanged');
  const from = C.startFor(cal, names), st = JSON.parse(from.save);
  assert.deepStrictEqual([st.level, st.xp, st.gold, st.exp], [2, 52, 48, 1]);
  assert.ok(st.plots.length > 6, 'the expansion added plots');
  const r = C.runOne(cal, names, 1, 40.12);
  assert.strictEqual(r.violations, 0);
  assert.ok(r.mile.L7 > 0 && r.counts.actFulfilOrder > 0);
  assert.throws(() => checkProfile({ ...P, decisions: { ...P.decisions, keepForOrders: -1 } }), /keepForOrders/);
});
