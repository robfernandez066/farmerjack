'use strict';
/* Gus's Tackle Box: looks for the bobber, the rod and the dock, bought once with tokens, changed for free. They never change fishing. */
const test = require('node:test');
const assert = require('node:assert');
const { postTut } = require('./helpers');
const { VirtualClock } = require('../lib/clock');
const { createStreams } = require('../lib/rng');
const { loadGame } = require('../lib/loader');

const J = (x) => JSON.parse(JSON.stringify(x)); // results from the game's own context have its prototypes
const farm = (tok, more = {}) => { const s = postTut({ strict: true }); Object.assign(s.st, { level: 16, xp: s.api.xpFor(16), ...more }); s.st.fish.tok = tok; return s; };
function refused(s, why, rule, ...args) {
  s.sync();
  const before = JSON.stringify(s.st), r = s.do(rule, ...args);
  assert.strictEqual(r.ok, false); assert.strictEqual(r.why, why);
  assert.strictEqual(JSON.stringify(s.st), before, `${rule} (${why}) changed the state`);
}

test('6 bobbers, 4 rods, 4 dock props, 100 to 800 tokens each, 4,000 in all', () => {
  const T = J(postTut().api.TACKLE), n = (s) => Object.keys(T).filter((k) => k.startsWith(s + '_')).length, c = Object.values(T).map((t) => t.cost);
  assert.deepStrictEqual([n('bob'), n('rod'), n('dock')], [6, 4, 4]);
  assert.ok(c.every((x) => x >= 100 && x <= 800)); assert.strictEqual(c.reduce((x, y) => x + y), 4000);
});

test('buying: once, for its price, and it is put on; another of the same slot replaces it, other slots stay', () => {
  const s = farm(700), a = s.api;
  refused(s, 'unknown', 'actBuyTackle', 'bob_gold'); refused(s, 'unknown', 'actBuyTackle', 'constructor'); refused(s, 'tokens', 'actBuyTackle', 'rod_celestial'); refused(s, 'unowned', 'actWearTackle', 'bob_bee', true);
  assert.strictEqual(s.st.tackle, undefined, 'a player without looks has nothing in the save');
  assert.deepStrictEqual(J(s.do('actBuyTackle', 'bob_bee')), { ok: true, k: 'bob_bee', tok: 200 });
  assert.ok(s.do('actBuyTackle', 'rod_bamboo').ok); assert.ok(s.do('actBuyTackle', 'bob_acorn').ok);
  assert.strictEqual(s.st.fish.tok, 200); refused(s, 'owned', 'actBuyTackle', 'bob_bee');
  assert.deepStrictEqual([a.tackleOn('bob'), a.tackleOn('rod'), a.tackleOn('dock')], ['bob_acorn', 'rod_bamboo', null]);
  refused(farm(5000, { level: 3, xp: postTut().api.xpFor(3) }), 'locked', 'actBuyTackle', 'bob_bee');
});

test('changing looks is free, the plain look is always there, and it is all kept over a reload', () => {
  const s = farm(300), a = s.api;
  s.do('actBuyTackle', 'bob_bee'); s.do('actBuyTackle', 'bob_acorn');
  assert.ok(s.do('actWearTackle', 'bob_bee', true).ok); refused(s, 'same', 'actWearTackle', 'bob_bee', true); refused(s, 'same', 'actWearTackle', 'bob_acorn', false);
  assert.strictEqual(a.tackleOn('bob'), 'bob_bee'); assert.strictEqual(s.checkReload(), true);
  assert.ok(s.do('actWearTackle', 'bob_bee', false).ok); assert.strictEqual(a.tackleOn('bob'), null);
  assert.strictEqual(s.st.fish.tok, 0);
});

test('looks never change fishing: the same casts give the same fish, bites and stamina with every look on', () => {
  const run = (dress) => { const s = farm(4000); if (dress) Object.keys(s.api.TACKLE).forEach((k) => assert.ok(s.do('actBuyTackle', k).ok)); const out = []; for (let i = 0; i < 12; i++) { const r = s.do('actCast'); if (!r.ok) break; const l = s.do('actLandFish', r.cur); out.push(J([r.cur, l.ok, s.api.fishSta(), s.api.fishLands(r.cur.sp)])); } return out; };
  const plain = run(false); assert.ok(plain.length > 5); assert.deepStrictEqual(run(true), plain);
});

test('a look that Rob\'s art replaced turns into the look in its place, owned and still worn, for nothing', () => {
  const s = farm(50), a = s.api, was = J(a.TACKLE_WAS);
  Object.values(was).forEach((k) => assert.ok(a.TACKLE[k], k)); Object.keys(was).forEach((k) => assert.ok(!a.TACKLE[k], k));
  s.st.tackle = { own: { bob_duck: true, bob_acorn: true, dock_flowers: true }, on: { bob: 'bob_duck', dock: 'dock_flowers' } };
  const load = () => {
    const g = loadGame({ clock: new VirtualClock(s.now), rng: createStreams('1:tackle'), log: [] });
    g.storage.setItem(g.api.KEY, s.exportSave());
    return g.api.loadState();
  };
  const back = load();
  assert.deepStrictEqual(J(back.tackle), { own: { bob_bee: true, bob_acorn: true, dock_chest: true }, on: { bob: 'bob_bee', dock: 'dock_chest' } });
  assert.strictEqual(back.fish.tok, 50);
  s.st.tackle = {}; assert.deepStrictEqual(J(load().tackle), { own: {}, on: {} }, 'a save with half of it still loads');
  s.st.tackle = { own: { bob_duck: true } }; assert.deepStrictEqual(J(load().tackle), { own: { bob_bee: true }, on: {} });
  s.st.tackle = { on: { bob: 'bob_duck' } }; assert.deepStrictEqual(J(load().tackle), { own: {}, on: { bob: 'bob_bee' } });
  delete s.st.tackle; assert.strictEqual(load().tackle, undefined);
});
