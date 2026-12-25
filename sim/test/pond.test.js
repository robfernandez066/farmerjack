'use strict';
/* The stocked farm pond (Rob, Dec 24): Gus sells every kind of fish already caught once, for tokens only, and at most 6 swim at a time. Looks only. */
const test = require('node:test');
const assert = require('node:assert');
const { postTut } = require('./helpers');
const { runPlayer } = require('../lib/player');
const { loadProfile } = require('../lib/config');
const { APPROVED, systemsFor } = require('../lib/systems');

const J = (x) => JSON.parse(JSON.stringify(x)); // results from the game's own context have its prototypes
const farm = (tok, kinds, more = {}) => { const s = postTut({ strict: true }); Object.assign(s.st, { level: 16, xp: s.api.xpFor(16), ...more }); s.st.fish.tok = tok; s.st.fish.log = Object.fromEntries(kinds.map((k) => [k, 1])); return s; };
const all = () => Object.keys(postTut().api.FISH);
function refused(s, why, rule, ...args) {
  s.sync();
  const before = JSON.stringify(s.st), r = s.do(rule, ...args);
  assert.strictEqual(r.ok, false); assert.strictEqual(r.why, why);
  assert.strictEqual(JSON.stringify(s.st), before, `${rule} (${why}) changed the state`);
}

test('prices follow rarity, and the whole collection costs 6,350 tokens', () => {
  const a = postTut().api, F = Object.values(a.FISH), n = [0, 1, 2, 3].map((r) => F.filter((f) => f.r === r).length);
  assert.deepStrictEqual(J(a.POND_COST), [50, 150, 400, 1000]);
  assert.deepStrictEqual(n, [7, 4, 6, 3]);
  assert.strictEqual(F.reduce((t, f) => t + a.POND_COST[f.r], 0), 6350);
});

test('stocking: only a caught kind, once, for exactly its price; the bucket and the rest of the farm are untouched', () => {
  const s = farm(60, ['perch', 'koi']);
  s.st.fish.bag = { perch: 2 };
  refused(s, 'uncaught', 'actStockFish', 'minnow'); refused(s, 'unknown', 'actStockFish', 'whale'); refused(s, 'unknown', 'actStockFish', 'constructor'); refused(s, 'tokens', 'actStockFish', 'koi');
  assert.strictEqual(s.st.pondFish, undefined, 'a farm without pond fish has nothing in its save');
  assert.deepStrictEqual(J(s.do('actStockFish', 'perch')), { ok: true, k: 'perch', tok: 50 });
  assert.strictEqual(s.st.fish.tok, 10); assert.strictEqual(s.st.fish.bag.perch, 2);
  s.st.fish.tok = 5000; refused(s, 'owned', 'actStockFish', 'perch');
  refused(farm(5000, [], { level: 3, xp: postTut().api.xpFor(3) }), 'locked', 'actStockFish', 'perch');
});

test('exactly the price is enough, one token less is not', () => {
  const s = farm(1000, ['sun_koi']); assert.ok(s.do('actStockFish', 'sun_koi').ok); assert.strictEqual(s.st.fish.tok, 0);
  refused(farm(999, ['sun_koi']), 'tokens', 'actStockFish', 'sun_koi');
});

test('Auto: at most 6, never one that is not stocked, Legendaries always there, everyone gets a turn, one change a minute', () => {
  const ks = all(), s = farm(6350, ks), a = s.api, shown = (i) => J(a.pondShown(i * a.POND_TURN));
  assert.deepStrictEqual(shown(0), []);
  for (const k of ks) { assert.ok(s.do('actStockFish', k).ok); assert.strictEqual(shown(3).length, Math.min(6, a.pondOwn().length)); assert.ok(shown(3).every((x) => a.pondOwn().includes(x))); }
  assert.strictEqual(s.st.fish.tok, 0);
  const seen = new Set();
  for (let i = 0; i < 20; i++) {
    const L = shown(i), next = shown(i + 1); L.forEach((k) => seen.add(k));
    assert.strictEqual(new Set(L).size, 6);
    assert.strictEqual(L.filter((k) => a.FISH[k].r === 3).length, 3);
    assert.strictEqual(next.filter((k) => !L.includes(k)).length, 1);
  }
  assert.strictEqual(seen.size, ks.length);
});

test('Pick fish: starts with the fish that swim now, holds 6 stocked kinds, and is kept while Auto is on', () => {
  const ks = all().slice(0, 7), s = farm(9999, ks), a = s.api;
  refused(s, 'none', 'actPondMode', 'custom');
  ks.forEach((k) => s.do('actStockFish', k));
  refused(s, 'auto', 'actPondPick', ks[0], false); refused(s, 'same', 'actPondMode', 'auto'); refused(s, 'unknown', 'actPondMode', 'all');
  const now = J(a.pondShown());
  assert.ok(s.do('actPondMode', 'custom').ok); assert.deepStrictEqual(J(a.pondShown()), now);
  const out = ks.find((k) => !now.includes(k));
  refused(s, 'full', 'actPondPick', out, true); refused(s, 'same', 'actPondPick', now[0], true); refused(s, 'unowned', 'actPondPick', 'old_misty', true);
  assert.ok(s.do('actPondPick', now[0], false).ok); assert.ok(s.do('actPondPick', out, true).ok);
  const mine = [...now.slice(1), out];
  assert.deepStrictEqual(J(a.pondShown()), mine);
  assert.ok(s.do('actPondMode', 'auto').ok); assert.ok(s.do('actPondMode', 'custom').ok); assert.deepStrictEqual(J(a.pondShown()), mine);
  assert.strictEqual(s.checkReload(), true);
});

test('a fish stocked while the player picks joins them if there is room; an emptied pond stays empty', () => {
  const s = farm(9999, ['perch', 'koi', 'trout']), a = s.api;
  s.do('actStockFish', 'perch'); s.do('actPondMode', 'custom'); s.do('actStockFish', 'koi');
  assert.deepStrictEqual(J(a.pondShown()), ['perch', 'koi']);
  s.do('actPondPick', 'perch', false); s.do('actPondPick', 'koi', false);
  assert.deepStrictEqual(J(a.pondShown()), []);
});

test('fish can be stocked with the pond put away, and both survive it', () => {
  const s = farm(500, ['perch', 'koi'], { deco: [{ k: 'farm_pond', c: 22, r: 30 }] });
  s.do('actStockFish', 'perch');
  assert.ok(s.do('actRemoveDeco', s.st.deco[0]).ok);
  assert.ok(s.do('actStockFish', 'koi').ok);
  assert.ok(s.do('actPlaceDeco', 'farm_pond', 22, 30).ok);
  assert.deepStrictEqual(J(s.api.pondShown()), ['perch', 'koi']);
});

test('the simulated players buy pond fish only when asked to, and with tokens alone', () => {
  assert.ok(!APPROVED.includes('pond'));
  const rich = farm(3000, ['perch', 'koi', 'trout']), from = { start: new Date(rich.now).toISOString(), save: JSON.stringify(rich.st) };
  const run = (set) => { const systems = systemsFor('engaged-casual', ['approved', 'pond']); if (set) Object.assign(systems.pond, { visitChance: 1, ...set }); else delete systems.pond; return runPlayer({ seed: 1, profile: loadProfile('engaged-casual'), days: 1, systems, from }); };
  const [off, after, first] = [null, {}, { afterGear: false }].map(run);
  assert.strictEqual(off.metrics.pondKinds, undefined);
  assert.strictEqual(after.metrics.pondKinds, 0, 'rods and boosts come first');
  assert.ok(first.metrics.pondKinds > 0); assert.ok(first.metrics.pondTokens >= 50);
  for (const r of [after, first]) { assert.deepStrictEqual(r.violations, []); assert.ok(r.reload); assert.strictEqual(r.economy.unbooked, 0); }
});
