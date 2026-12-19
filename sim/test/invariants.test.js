'use strict';
const test = require('node:test');
const assert = require('node:assert');
const { Simulation, HOUR } = require('../lib/sim');
const inv = require('../lib/invariants');
const { postTut } = require('./helpers');

const ids = (v) => v.map((x) => x.id);
const stateIds = (s) => ids(inv.runState({ api: s.api, st: s.st }));

test('a new farm and the post-tutorial save pass every check', () => {
  assert.deepStrictEqual(stateIds(new Simulation()), []);
  const s = postTut();
  assert.deepStrictEqual(stateIds(s), []);
  for (let i = 0; i < 30; i++) s.advance(4 * HOUR);
  assert.deepStrictEqual(s.violations, []);
  assert.strictEqual(s.checkReload(), true);
});

const BAD = {
  'gold-nonneg': (st) => { st.gold = -5; },
  'inventory-nonneg': (st) => { st.items.wheat = NaN; },
  'stamina-cap': (st) => { st.fish.sta = 140; },
  'level-matches-xp': (st) => { st.level = 9; },
  'unlock-gates': (st) => { st.mill.built = true; },
  'claims-within-earned': (st, a) => { st.achC = { [a.ACH[0].id]: 3 }; },
  'valid-save': (st) => { st.gold2 = Infinity; },
};
for (const [id, breakIt] of Object.entries(BAD)) {
  test(`detects ${id}`, () => {
    const s = postTut();
    breakIt(s.st, s.api);
    assert.ok(stateIds(s).includes(id), `expected ${id}, got ${stateIds(s)}`);
  });
}

test('detects a refused action that still changed something (partial purchase)', () => {
  const s = postTut();
  s.act('buggy buy', (a, st) => { st.gold += 0; st.seeds.wheat -= 1; return false; });
  assert.ok(ids(s.violations).includes('failed-action-is-noop'));
});

test('game pay() refuses cleanly when short', () => {
  const s = postTut();
  s.st.gold = 10;
  assert.strictEqual(s.act('pay 50', (a) => a.pay({ gold: 50 })), false);
  assert.deepStrictEqual(s.violations, []);
});

test('detects a reward that becomes claimable again', () => {
  const s = postTut();
  const prev = s.snapshot();
  prev.quest = { day: 'd', list: [{ id: 'ship', claimed: true }], chest: true };
  s.st.quest = { day: 'd', list: [{ id: 'ship', claimed: false }], chest: false };
  const v = ids(inv.runTransition({ api: s.api, st: s.st, prev, step: { kind: 'action', label: 'x', result: true } }));
  assert.ok(v.includes('no-duplicate-rewards'));
});

test('detects passive time that takes gold or changes level', () => {
  const s = postTut();
  const prev = s.snapshot();
  s.st.gold = prev.gold - 1 < 0 ? 0 : prev.gold - 1; prev.gold = s.st.gold + 1;
  s.st.level = prev.level + 1;
  const v = ids(inv.runTransition({ api: s.api, st: s.st, prev, step: { kind: 'time' } }));
  assert.ok(v.includes('passive-time-takes-nothing'));
});

test('strict mode stops at the first violation', () => {
  const s = postTut({ strict: true });
  assert.throws(() => s.act('break', (a, st) => { st.gold = -1; return true; }), /gold-nonneg/);
});
