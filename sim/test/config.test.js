'use strict';
const test = require('node:test');
const assert = require('node:assert');
const fs = require('fs');
const os = require('os');
const path = require('path');
const { loadTargets, targetsFor, loadProfile, listProfiles } = require('../lib/config');

test('balance targets load and contain no game rules', () => {
  const t = loadTargets();
  assert.strictEqual(t.version, 2);
  const ec = targetsFor(t, 'engaged-casual');
  assert.strictEqual(ec.status, 'provisional');
  for (const id of ['tutorial-6min', 'fishing-20min', 'mill-60min-90pct', 'hazel-24h', 'blacksmith-day3', 'level19-day5-9', 'no-deadlocks', 'no-invalid-states']) assert.ok(ec.targets.some((x) => x.id === id), id);
  // idle checker and optimizer get only the shared targets (Rob: report them separately)
  assert.deepStrictEqual(targetsFor(t, 'optimizer').targets.map((x) => x.id), ['no-deadlocks', 'no-invalid-states']);
});

test('targets with a game rule or a bad stat are rejected', () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'fjt-'));
  const f = path.join(dir, 't.json');
  fs.writeFileSync(f, JSON.stringify({ version: 2, allProfiles: { targets: [{ id: 'x', metric: 'm', stat: 'mean', max: 1, source: 's', cost: 3 }] } }));
  assert.throws(() => loadTargets(f), /stat must be one of[\s\S]*looks like a game rule/);
});

test('all three Phase 2A profiles load', () => {
  assert.deepStrictEqual(listProfiles(), ['engaged-casual', 'idle-checker', 'optimizer']);
  for (const id of listProfiles()) assert.strictEqual(loadProfile(id).id, id);
});
