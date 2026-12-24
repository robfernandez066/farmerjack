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
  'inventory-nonneg (string count)': (st) => { st.items.wheat = '5'; },
  'inventory-nonneg (string seeds)': (st) => { st.seeds.carrot = '2'; },
  'inventory-nonneg (null fish)': (st) => { st.fish.bag.minnow = null; },
  'inventory-nonneg (string planks)': (st) => { st.lum.planks = '3'; },
  'inventory-nonneg (boolean nails)': (st) => { st.nails = true; },
  'inventory-nonneg (object count)': (st) => { st.items.egg = { n: 1 }; },
  'gold-nonneg (string gold)': (st) => { st.gold = '100'; },
  'stamina-cap': (st, a) => { st.fish.sta = a.fishMax() + 20; },
  'level-matches-xp': (st) => { st.level = 9; },
  'unlock-gates': (st) => { st.mill.built = true; },
  'claims-within-earned': (st, a) => { st.achC = { [a.ACH[0].id]: 3 }; },
  'free-placement (two plots on a tile)': (st) => { Object.assign(st.plots[1], { c: st.plots[0].c, r: st.plots[0].r }); },
  'free-placement (decor on a plot)': (st) => { st.deco = [{ k: 'bench', c: st.plots[0].c, r: st.plots[0].r }]; },
  'free-placement (crop under a sprinkler)': (st) => { st.deco = [{ k: 'sprinkler', c: st.plots[0].c, r: st.plots[0].r }]; st.plots[0].crop = 'wheat'; },
  'free-placement (bad plot stock)': (st) => { st.plotStock = -1; },
  'free-placement (a free road piece in storage)': (st) => { st.store = [{ k: 'path_dirt', c: 1, r: 1 }]; },
  'free-placement (an unknown building in storage)': (st) => { st.away = { shed: [1, 1] }; },
  'nail-cap': (st) => { st.smith.bought = 7; },
  'valid-save': (st) => { st.gold2 = Infinity; },
};
for (const [name, breakIt] of Object.entries(BAD)) {
  const id = name.split(' ')[0];
  test(`detects ${name}`, () => {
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

test('a refused action may update metadata (last-seen time) but nothing else', () => {
  const s = postTut();
  s.act('refused, heartbeat ran', (a, st) => { st.seen = s.now; return false; });
  assert.deepStrictEqual(s.violations, []);
  s.act('refused, gold moved', (a, st) => { st.seen = s.now + 1; st.gold += 5; return false; });
  assert.deepStrictEqual(ids(s.violations), ['failed-action-is-noop']);
  assert.match(s.violations[0].msg, /gold/);
  assert.doesNotMatch(s.violations[0].msg, /seen/);
});

test('the refused-expansion browser capture changes only metadata', () => {
  const cap = require('../fixtures/actions/buy-expansion-refused.json');
  for (const r of cap.runs) assert.deepStrictEqual(r.diff.filter((d) => !inv.isMetadata(d.path)), [], `rand ${r.rand}`);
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

test('daily rollover on a refused action is not gameplay, but only alongside its own day stamp', () => {
  const { gameplayChanges } = require('../lib/invariants');
  assert.strictEqual(gameplayChanges([{ path: 'shop.day', before: '', after: '2027-03-01' }, { path: 'shop.spd', after: 0 }, { path: 'seen', after: 1 }]).length, 0);
  assert.deepStrictEqual(gameplayChanges([{ path: 'shop.spd', before: 2, after: 0 }]).map((d) => d.path), ['shop.spd']);
  assert.deepStrictEqual(gameplayChanges([{ path: 'gold', before: 2, after: 0 }, { path: 'lum.day', before: 'a', after: 'b' }]).map((d) => d.path), ['gold']);
});

test('detects a plot that vanished or came from nowhere', () => {
  const s = postTut(), prev = JSON.parse(JSON.stringify(s.st));
  const run = () => ids(inv.runTransition({ api: s.api, st: s.st, prev, step: { kind: 'action', label: 'x', result: true } }));
  s.st.plots.pop();
  assert.ok(run().includes('plots-kept'));
  s.st.plotStock = 1; // put away, not lost
  assert.ok(!run().includes('plots-kept'));
});
