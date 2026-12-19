'use strict';
/* tools/calibrate.js reads an exported playtest log (src/js/11b_playlog.js format). */
const test = require('node:test');
const assert = require('node:assert');
const { summarize } = require('../tools/calibrate');

test('calibration summary: tutorial length, level times, drag and reel timings', () => {
  const S = 1000, ev = [];
  const at = (sec, k, o = {}) => ev.push({ k, rt: 1e12 + sec * S, gt: 0, ...o });
  at(0, 'boot'); at(1, 'tut', { v: 0 });
  for (let s = 2; s < 300; s += 20) at(s, 'tap', {});
  at(300, 'tut', { v: 99 }); at(300, 'level', { to: 2 });
  at(310, 'act', { name: 'actPlant', a: [{ plot: [0, 0] }, 'wheat'], ok: true });
  at(310.4, 'act', { name: 'actPlant', a: [{ plot: [1, 0] }, 'wheat'], ok: true });
  at(310.8, 'act', { name: 'actPlant', a: [{ plot: [2, 0] }, 'wheat'], ok: true });
  at(400, 'act', { name: 'actCast', ok: true, cur: { sp: 'minnow', r: 0 } });
  at(412, 'act', { name: 'actLandFish', ok: true });
  at(420, 'act', { name: 'actCast', ok: true, cur: { sp: 'perch', r: 1 } });
  at(436, 'act', { name: 'actFishMiss', ok: true });
  at(440, 'hide'); at(4000, 'show'); at(4010, 'level', { to: 3 });
  const s = summarize({ kind: 'farmerjack-playlog', version: 1, build: 'x', events: ev });
  assert.strictEqual(s.fromFreshSave, true);
  assert.ok(Math.abs(s.pacing.tutorialActiveMin - 299 / 60) < 0.02, `tutorial ${s.pacing.tutorialActiveMin}`);
  assert.ok(s.pacing.levels[3] < 8, 'the hidden hour does not count as active time');
  assert.strictEqual(s.measured.dragPerPlotSeconds, 0.4);
  assert.deepStrictEqual(s.measured.castToResultSecondsByRarity, [12, 16, null, null]);
  assert.deepStrictEqual(s.measured.landedShareByRarity, [1, 0, null, null]);
  assert.strictEqual(s.actions.actPlant, 3);
  assert.throws(() => summarize({ kind: 'other' }), /not a FarmerJack playtest log/);
});
