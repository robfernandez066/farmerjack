'use strict';
/* tools/calibrate.js reads an exported playtest log (src/js/11b_playlog.js format). */
const test = require('node:test');
const assert = require('node:assert');
const { summarize } = require('../tools/calibrate');
const { Simulation } = require('../lib/sim');

const S = 1000;
function log(build) { const ev = []; const at = (sec, k, o = {}) => ev.push({ k, rt: 1e12 + sec * S, gt: 0, ...o }); build(at); return { kind: 'farmerjack-playlog', version: 1, build: 'x', events: ev }; }

test('calibration summary: tutorial length, level times, drag and reel timings', () => {
  const s = summarize(log((at) => {
    at(0, 'boot', { tut: 1 }); at(1, 'tut', { v: 1, tut: 1 });
    for (let x = 2; x < 300; x += 20) at(x, 'tap', { tut: 1 });
    at(300, 'tut', { v: 99, tut: 99 }); at(300, 'level', { to: 2, tut: 99 });
    at(310, 'act', { name: 'actPlant', a: [{ plot: [0, 0] }, 'wheat'], ok: true, tut: 99 });
    at(310.4, 'act', { name: 'actPlant', a: [{ plot: [1, 0] }, 'wheat'], ok: true, tut: 99 });
    at(310.8, 'act', { name: 'actPlant', a: [{ plot: [2, 0] }, 'wheat'], ok: true, tut: 99 });
    at(400, 'act', { name: 'actCast', ok: true, cur: { sp: 'minnow', r: 0 }, known: false, tut: 99 });
    at(412, 'act', { name: 'actLandFish', ok: true, tut: 99 });
    at(420, 'act', { name: 'actCast', ok: true, cur: { sp: 'perch', r: 1 }, known: false, tut: 99 });
    at(436, 'act', { name: 'actFishMiss', ok: true, tut: 99 });
    at(440, 'hide'); at(4000, 'show'); at(4010, 'level', { to: 3, tut: 99 });
  }));
  assert.strictEqual(s.fromFreshSave, true);
  assert.strictEqual(s.resetDetected, false);
  assert.ok(Math.abs(s.pacing.tutorialActiveMin - 299 / 60) < 0.02, `tutorial ${s.pacing.tutorialActiveMin}`);
  assert.ok(s.pacing.levels[3] < 8, 'the hidden hour does not count as active time');
  assert.strictEqual(s.measured.dragPerPlotSeconds, 0.4);
  assert.deepStrictEqual(s.measured.reelCastToResultSecondsByRarity, [12, 16, null, null]);
  assert.deepStrictEqual(s.measured.reelLandedShareByRarity, [1, 0, null, null]);
  assert.strictEqual(s.actions.actPlant, 3);
  assert.throws(() => summarize({ kind: 'other' }), /not a FarmerJack playtest log/);
});

/* The documented workflow (README "Calibration"): ?playlog=new on an EXISTING farm, play a bit, Settings > Start over,
   then the natural first hour. Calibration must start at the reset and ignore the existing-farm part. */
test('documented workflow: logging starts on an existing farm, Start over, then the first hour', () => {
  const s = summarize(log((at) => {
    at(0, 'boot', { tut: 99, lv: 12 }); at(1, 'tut', { v: 99, tut: 99, lv: 12 });
    for (let x = 2; x < 120; x += 2) at(x, 'act', { name: 'actPlant', a: [{ plot: [0, 0] }, 'corn'], ok: true, tut: 99, lv: 12 });
    at(130, 'act', { name: 'actCast', ok: true, cur: { sp: 'minnow', r: 0 }, known: true, tut: 99 });
    at(131, 'act', { name: 'actLandFish', ok: true, tut: 99 });
    at(140, 'level', { to: 13, tut: 99 });
    // Start over: the logger's poll writes 'reset' then 'tut'; a tap can land before the poll with the new tut field
    at(200, 'tap', { tut: 1, lv: 1 }); at(200.5, 'reset', { from: 99, to: 1, tut: 1, lv: 1 }); at(200.5, 'tut', { v: 1, tut: 1, lv: 1 });
    for (let x = 201; x < 560; x += 15) at(x, 'tap', { tut: 5, lv: 1 });
    at(560, 'tut', { v: 99, tut: 99 }); at(560, 'level', { to: 2, tut: 99 });
    at(900, 'level', { to: 3, tut: 99 }); at(1200, 'level', { to: 4, tut: 99 });
    at(1300, 'act', { name: 'actPlaceBuilding', a: ['mill', 0, 0], ok: true, tut: 99 });
  }));
  assert.strictEqual(s.resetDetected, true);
  assert.strictEqual(s.fromFreshSave, true);
  assert.ok(s.droppedBeforeReset >= 60, `dropped ${s.droppedBeforeReset}`);
  assert.strictEqual(s.actions.actPlant, undefined, 'pre-reset plantings are excluded');
  assert.strictEqual(s.actions.actCast, undefined, 'pre-reset fishing is excluded');
  assert.strictEqual(s.pacing.levels[13], undefined, 'pre-reset level-ups are excluded');
  assert.ok(Math.abs(s.pacing.tutorialActiveMin - 359.5 / 60) < 0.05, `tutorial ${s.pacing.tutorialActiveMin}`);
  assert.ok(s.pacing.millActiveMin > s.pacing.levels[4]);
});

test('older logs without a reset event: a drop back to step 1 is the reset; a mid-tutorial reload rewind is not', () => {
  const old = summarize(log((at) => {
    at(0, 'tut', { v: 99, tut: 99 }); at(5, 'act', { name: 'actPlant', a: [{}, 'wheat'], ok: true, tut: 99 });
    at(10, 'tut', { v: 1, tut: 1 }); at(100, 'tut', { v: 99, tut: 99 });
  }));
  assert.strictEqual(old.resetDetected, true);
  assert.strictEqual(old.actions.actPlant, undefined);
  assert.ok(Math.abs(old.pacing.tutorialActiveMin - 1) < 0.01);
  const rewind = summarize(log((at) => {
    at(0, 'tut', { v: 1, tut: 1 }); at(60, 'tut', { v: 14, tut: 14 }); at(61, 'boot', { tut: 12 }); at(62, 'tut', { v: 12, tut: 12 }); at(110, 'tap', { tut: 12 }); at(150, 'tut', { v: 99, tut: 99 });
  }));
  assert.strictEqual(rewind.resetDetected, false);
  assert.strictEqual(rewind.fromFreshSave, true);
  assert.ok(Math.abs(rewind.pacing.tutorialActiveMin - 150 / 60) < 0.02, 'the tutorial is timed from its real start');
});

test('known fish land without the minigame and are kept out of reel success and reel times', () => {
  const s = summarize(log((at) => {
    at(0, 'tut', { v: 1, tut: 1 }); at(1, 'tut', { v: 99, tut: 99 });
    // a real reel attempt that lands minnow, then minnow again (logged as known), then a missed real attempt
    at(10, 'act', { name: 'actCast', ok: true, cur: { sp: 'minnow', r: 0 }, known: false, tut: 99 }); at(25, 'act', { name: 'actLandFish', ok: true, tut: 99 });
    at(30, 'act', { name: 'actCast', ok: true, cur: { sp: 'minnow', r: 0 }, known: true, tut: 99 }); at(36, 'act', { name: 'actLandFish', ok: true, tut: 99 });
    at(40, 'act', { name: 'actCast', ok: true, cur: { sp: 'bass', r: 0 }, known: false, tut: 99 }); at(60, 'act', { name: 'actFishMiss', ok: true, tut: 99 });
    // older log format (no known flag): minnow was landed above, so it counts as known
    at(70, 'act', { name: 'actCast', ok: true, cur: { sp: 'minnow', r: 0 }, tut: 99 }); at(78, 'act', { name: 'actLandFish', ok: true, tut: 99 });
  }));
  assert.deepStrictEqual(s.measured.samples.reelAttempts, [2, 0, 0, 0]);
  assert.strictEqual(s.measured.samples.knownFishAutoLands, 2);
  assert.deepStrictEqual(s.measured.reelLandedShareByRarity, [0.5, null, null, null], 'auto-lands do not inflate success');
  assert.strictEqual(s.measured.reelCastToResultSecondsByRarity[0], 15);
  assert.strictEqual(s.measured.knownFishCastToLandSeconds, 6);
});

test('the reset step the calibration looks for is the tutorial step a new farm starts at', () => {
  const sim = new Simulation({});
  assert.strictEqual(sim.api.fresh().tut, 1);
});
