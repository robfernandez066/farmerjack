'use strict';
/* Phase 2A batch runner: deterministic for any worker count / run order; unreached milestones are never dropped. */
const test = require('node:test');
const assert = require('node:assert');
const { runBatch } = require('../tools/batch');
const { buildReport, dist, evaluate } = require('../lib/batch');

const CFG = { name: 'det-test', profiles: ['engaged-casual', 'idle-checker'], seeds: { from: 7, count: 2 }, days: 2 };

test('batch results are identical on 1 and 3 workers and in any run order', async () => {
  const one = await runBatch(CFG, { workers: 1 });
  const three = await runBatch(CFG, { workers: 3 });
  assert.strictEqual(one.resultsHash, three.resultsHash);
  const strip = ({ runtime, ...r }) => JSON.stringify(r);
  assert.strictEqual(strip(one), strip(three));
  // same runs handed over reversed: same report
  const rev = buildReport({ cfg: CFG, runs: one.runs.slice().reverse().map((r) => ({ ...r, log: [] })), runtime: {} });
  assert.strictEqual(rev.resultsHash, one.resultsHash);
  // provenance is recorded in every report
  assert.match(one.provenance.gameSource.combined, /^[0-9a-f]{16}$/);
  assert.ok(one.provenance.gameSource.files['04b_rules.js']);
  assert.deepStrictEqual(one.seeds, [7, 8]);
  assert.strictEqual(one.profiles['engaged-casual'].id, 'engaged-casual');
  assert.ok(one.targets.version === 2);
});

test('runs that miss a milestone stay in the statistics and are listed', () => {
  const runs = [1, 2, 3, 4].map((seed) => ({ seed, metrics: { millActiveMin: seed <= 2 ? 30 : null } }));
  const d = dist(runs, 'millActiveMin');
  assert.strictEqual(d.reached, 2);
  assert.strictEqual(d.runs, 4);
  assert.deepStrictEqual(d.notReachedSeeds, [3, 4]);
  assert.strictEqual(d.p90, null, 'p90 falls on a run that never got there');
  const share = evaluate(runs, { id: 'm', metric: 'millActiveMin', stat: 'share', max: 60, minShare: 0.9, source: 't' });
  assert.strictEqual(share.result, 'fail');
  assert.strictEqual(share.value, 0.5);
  assert.deepStrictEqual(share.seedsOutside, [3, 4]);
  const med = evaluate(runs, { id: 'm', metric: 'millActiveMin', stat: 'median', max: 60, source: 't' });
  assert.strictEqual(med.result, 'pass'); // median of [30,30,inf,inf] by nearest rank is 30
  const med3 = evaluate(runs.slice(0, 3).concat({ seed: 5, metrics: { millActiveMin: null } }, { seed: 6, metrics: {} }), { id: 'm', metric: 'millActiveMin', stat: 'median', max: 60, source: 't' });
  assert.strictEqual(med3.result, 'fail');
});

test('compare: refuses different seeds, lists added profile parameters, reports median changes', () => {
  const { compare, paramDiff } = require('../tools/compare');
  const mk = (seeds, p50, extra) => ({
    batch: { name: 'x', days: 14 }, seeds, resultsHash: 'h', provenance: { gitCommit: 'c', gameSource: { combined: 'g' }, simulator: { combined: 's' } },
    profiles: { a: { id: 'a', decisions: { mistakeRate: 0.1, ...extra } } },
    summary: { a: { metrics: { level19Day: { p10: 1, p50, p90: 9, reached: 2, runs: 2 } }, targets: [], deadlocks: [], invalid: [] } },
  });
  assert.throws(() => compare(mk([1, 2], 6), mk([1, 3], 6)), /seed lists differ/);
  const c = compare(mk([1, 2], 6), mk([1, 2], 8, { usesCoop: true }));
  assert.strictEqual(c.profiles.a.metrics.level19Day.medianChange, 2);
  assert.deepStrictEqual(c.profiles.a.paramChanges, [{ path: 'decisions.usesCoop', change: 'added', now: true }]);
  assert.deepStrictEqual(paramDiff({ a: 1, _about: 'x' }, { a: 2 }), [{ path: 'a', change: 'changed', was: 1, now: 2 }]);
});
