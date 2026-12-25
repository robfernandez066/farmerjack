'use strict';
/* Mounted fish (Rob, Dec 24): farm decor of the kinds already caught, bought from Gus with tokens, as many as the player likes. Looks only. */
const test = require('node:test');
const assert = require('node:assert');
const { postTut } = require('./helpers');
const { runPlayer } = require('../lib/player');
const { loadProfile } = require('../lib/config');
const { systemsFor } = require('../lib/systems');

const J = (x) => JSON.parse(JSON.stringify(x)); // results from the game's own context have its prototypes
const farm = (tok, kinds, more = {}) => { const s = postTut({ strict: true }); Object.assign(s.st, { level: 16, xp: s.api.xpFor(16), deco: [], ...more }); s.st.fish.tok = tok; s.st.fish.log = Object.fromEntries(kinds.map((k) => [k, 1])); return s; };
function refused(s, why, rule, ...args) {
  s.sync();
  const before = JSON.stringify(s.st), r = s.do(rule, ...args);
  assert.strictEqual(r.ok, false); assert.strictEqual(r.why, why);
  assert.strictEqual(JSON.stringify(s.st), before, `${rule} (${why}) changed the state`);
}
const spot = (s, k) => { const d = s.api.decoOf(k); for (let r = 20; r < 50; r++) for (let c = 5; c < 50; c++) if (s.api.tileFree(c, r, d)) return [c, r]; throw new Error('no free tile'); };

test('one piece of decor for every kind of fish; one of each costs 4,960 tokens', () => {
  const a = postTut().api, ks = Object.keys(a.FISH);
  assert.deepStrictEqual(J(a.MOUNT_COST), [40, 120, 300, 800]);
  assert.strictEqual(ks.reduce((t, k) => t + a.mountCost(k), 0), 4960);
  ks.forEach((k, i) => { const d = a.decoOf('mount_' + k); assert.strictEqual(d.f, i); assert.strictEqual(d.name, a.FISH[k].name); assert.ok(d.fest && !d.cost && !d.set); });
});

test('buying: only a caught kind, for exactly its price, again and again at the same price; the fish in the bucket stay', () => {
  const s = farm(159, ['perch', 'koi']);
  s.st.fish.bag = { perch: 2 };
  refused(s, 'uncaught', 'actBuyMount', 'minnow'); refused(s, 'unknown', 'actBuyMount', 'whale'); refused(s, 'unknown', 'actBuyMount', 'constructor');
  for (const tok of [119, 79, 39]) { assert.deepStrictEqual(J(s.do('actBuyMount', 'perch')), { ok: true, k: 'mount_perch', tok: 40 }); assert.strictEqual(s.st.fish.tok, tok); }
  refused(s, 'tokens', 'actBuyMount', 'perch'); refused(s, 'tokens', 'actBuyMount', 'koi');
  assert.strictEqual(s.st.festOwn.mount_perch, 3); assert.strictEqual(s.api.mountN('perch'), 3); assert.strictEqual(s.st.fish.bag.perch, 2);
  refused(farm(5000, [], { level: 3, xp: postTut().api.xpFor(3) }), 'locked', 'actBuyMount', 'perch');
});

test('placing, undoing and putting away never make or lose one, and never pay anything back', () => {
  const s = farm(80, ['perch']), id = 'mount_perch', gold = s.st.gold;
  refused(s, 'none', 'actPlaceDeco', id, ...spot(s, id));
  s.do('actBuyMount', 'perch'); s.do('actBuyMount', 'perch');
  const p = s.do('actPlaceDeco', id, ...spot(s, id)); assert.ok(p.ok); assert.ok(s.do('actPlaceDeco', id, ...spot(s, id)).ok);
  refused(s, 'none', 'actPlaceDeco', id, ...spot(s, id));
  assert.strictEqual(s.api.mountN('perch'), 2); assert.strictEqual(s.checkReload(), true);
  assert.ok(s.do('actUnplaceDeco', p).ok); assert.strictEqual(s.st.festOwn[id], 1);
  assert.ok(s.do('actRemoveDeco', s.st.deco.find((o) => o.k === id)).ok);
  assert.strictEqual(s.st.festOwn[id], 2); assert.strictEqual(s.api.mountN('perch'), 2); assert.strictEqual(s.st.gold, gold); assert.strictEqual(s.st.fish.tok, 0);
});

test('mounted fish count towards no reward: the Decorator achievement stays where it was', () => {
  const s = farm(400, ['perch']), a = s.api, id = 'mount_perch', before = a.achVal('deco');
  for (let i = 0; i < 10; i++) { assert.ok(s.do('actBuyMount', 'perch').ok); assert.ok(s.do('actPlaceDeco', id, ...spot(s, id)).ok); }
  assert.strictEqual(a.mountN('perch'), 10); assert.strictEqual(a.achVal('deco'), before);
  s.st.gold += 1000; assert.ok(s.do('actPlaceDeco', 'barrel_planter', ...spot(s, 'barrel_planter')).ok); assert.strictEqual(a.achVal('deco'), before + 1);
});

test('the simulated players buy them with the pond system, once every caught kind swims', () => {
  const rich = farm(3000, ['perch', 'koi', 'trout']), from = { start: new Date(rich.now).toISOString(), save: JSON.stringify(rich.st) };
  const systems = systemsFor('engaged-casual', ['approved', 'pond']); Object.assign(systems.pond, { visitChance: 1, afterGear: false, kindsPerVisit: 5, mountsPerVisit: 1 });
  const r = runPlayer({ seed: 1, profile: loadProfile('engaged-casual'), days: 2, systems, from });
  assert.ok(r.metrics.mounts > 0); assert.ok(r.metrics.mountTokens >= 40);
  assert.deepStrictEqual(r.violations, []); assert.ok(r.reload); assert.strictEqual(r.economy.unbooked, 0);
});
