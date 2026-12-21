'use strict';
/* Speed-only changes must not change any result (Rob, Dec 21: faster without losing accuracy or determinism). */
const test = require('node:test');
const assert = require('node:assert');
const { jsonClone } = require('../lib/sim');
const { postTut } = require('./helpers');
const { runPlayer } = require('../lib/player');
const { loadProfile } = require('../lib/config');

test('jsonClone equals the JSON round trip it replaces', () => {
  const odd = { a: 1, n: NaN, i: -Infinity, z: -0, u: undefined, f() {}, s: 'x', b: false, nil: null, arr: [1, undefined, NaN, () => 1, { k: [] }], 2: 'int key', 1: 'first', d: new Date(0), m: new Map([[1, 2]]), set: new Set([1]) };
  assert.strictEqual(JSON.stringify(jsonClone(odd)), JSON.stringify(JSON.parse(JSON.stringify(odd))));
  assert.deepStrictEqual(jsonClone(odd), JSON.parse(JSON.stringify(odd)));
  const s = postTut();
  assert.deepStrictEqual(jsonClone(s.st), JSON.parse(JSON.stringify(s.st)));
  // after a played run, with every kind of state the player creates
  const r = runPlayer({ seed: 5, profile: loadProfile('engaged-casual'), days: 2, onAction: (rule, res, m, sim) => { if (rule === 'actFulfilOrder') assert.strictEqual(JSON.stringify(sim.snapshot()), JSON.stringify(sim.st)); } });
  assert.deepStrictEqual(r.violations, []);
});

test('the cached day formatter gives the real Intl text at every hour, across DST changes', () => {
  const s = postTut();
  const real = new Intl.DateTimeFormat('en-CA', { timeZone: 'America/New_York', year: 'numeric', month: '2-digit', day: '2-digit' });
  const f = new s.game.ctx.Intl.DateTimeFormat('en-CA', { timeZone: 'America/New_York', year: 'numeric', month: '2-digit', day: '2-digit' });
  for (let t = Date.UTC(2027, 0, 1); t < Date.UTC(2028, 0, 1); t += 1800000 + 61000) assert.strictEqual(f.format(new Date(t)), real.format(new Date(t)), new Date(t).toISOString());
});
