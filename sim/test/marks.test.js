'use strict';
/* The red dot on a building (Rob, Dec 23) shows exactly when it takes something the player has: the checks behind it agree with the rules. */
const test = require('node:test');
const assert = require('node:assert');
const { postTut } = require('./helpers');

const farm = (level) => { const s = postTut(), a = s.api; Object.assign(s.st, { level, xp: a.xpFor(level), gold: 0 }); for (const k of Object.keys(s.st.items)) s.st.items[k] = 0; s.sync(); return s; };

test('Museum wings: a dot while a slot can be filled or a keepsake claimed', () => {
  const s = farm(28), a = s.api, w = a.wingOf('pantry'), f = a.wingOf('fish');
  s.st.gold = 1e6; s.st.lum.planks = s.st.nails = 999; s.sync(); assert.ok(s.do('actPlaceDeco', 'museum', ...a.nearTile(12, 28, (c, r) => a.tileFree(c, r, a.decoOf('museum')))).ok);
  assert.ok(!a.wingGives(w) && !a.wingTodo(w));
  s.st.items.wheat = 5; assert.ok(!a.wingGives(w), 'not a slot of this wing');
  s.st.items.jam = 2; assert.ok(a.wingGives(w)); assert.ok(s.do('actWingGive', 'pantry', 'jam').ok); assert.ok(!a.wingGives(w), 'one more jam has no slot');
  s.st.fish.bag = { koi: 1 }; assert.ok(a.wingGives(f)); assert.ok(s.do('actWingGive', 'fish', 'koi').ok); assert.ok(!a.wingGives(f));
  const m = a.wingOf('mine'); s.st.items.ore_gold = 1; assert.ok(!a.wingGives(m), 'closed until its level');
  for (const k of w.l()) { s.st.items[k] = 1; if (!a.wingHas(w, k)) assert.ok(s.do('actWingGive', 'pantry', k).ok); }
  assert.ok(!a.wingGives(w) && a.wingTodo(w)); assert.ok(s.do('actWingClaim', 'pantry').ok); assert.ok(!a.wingTodo(w));
});

test('Grange Hall: a dot while the open room or the next Drive tier can be given to', () => {
  const s = farm(12), a = s.api, R = a.HALL[0]; assert.ok(!a.hallTakes(), 'no hall yet');
  s.st.hall = { cur: 0, g: 0, it: {}, end: 0, done: {} }; s.sync(); assert.ok(!a.hallTakes());
  s.st.gold = R.gold / 10 - 1; assert.ok(!a.hallTakes()); s.st.gold = R.gold; assert.strictEqual(a.hallGives('gold'), R.gold / 10);
  while (a.hallGives('gold')) assert.ok(s.do('actHallGive', 'gold', a.hallGives('gold')).ok);
  assert.strictEqual(s.st.gold, 0); s.st.gold = 1e5; assert.ok(!a.hallTakes(), 'the gold is all given');
  for (const k of Object.keys(R.goods)) { s.st.items[k] = 9999; assert.ok(a.hallTakes()); assert.ok(s.do('actHallGive', k, a.hallGives(k)).ok); }
  assert.ok(s.st.hall.end && !a.hallTakes(), 'nothing to give while it is being built');
  s.st.hall = { cur: a.HALL.length, g: 0, it: {}, end: 0, done: Object.fromEntries(a.HALL.map((r) => [r.id, 1])) }; s.st.gold = 1e6; s.sync();
  a.DRIVE.forEach((t, i) => { assert.ok(a.hallTakes()); assert.ok(s.do('actDriveGive', i).ok); });
  assert.ok(s.st.gold >= a.DRIVE_EXTRA && !a.hallTakes(), 'the repeating step has no dot');
});

test('Town request: a dot for any of its items, not only enough to finish it', () => {
  const s = farm(12), a = s.api; s.st.town = { day: '', bought: {}, sold: 0, wish: '' }; assert.ok(!a.boardGives());
  const b = a.boardSt(); assert.ok(!a.boardGives()); s.st.items[b.k] = 1; assert.ok(a.boardGives()); assert.ok(!a.boardReady());
  s.st.items[b.k] = b.n; assert.ok(s.do('actBoardGive').done); s.st.items[b.k] = 5; assert.ok(!a.boardGives());
});
