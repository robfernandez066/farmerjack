'use strict';
/* The Museum's wings (Rob, Dec 23): five collections from level 26 to 40, one of each item, a keepsake for a full one. */
const test = require('node:test');
const assert = require('node:assert');
const { Simulation } = require('../lib/sim');
const { postTut } = require('./helpers');

const refused = (s, why, ...call) => { s.sync(); const b = JSON.stringify(s.st), r = s.do(...call); assert.strictEqual(r.ok, false, call[0]); assert.strictEqual(r.why, why); assert.strictEqual(JSON.stringify(s.st), b); };
function farm(level = 40, museum = true) {
  const s = postTut(), a = s.api;
  Object.assign(s.st, { level, xp: a.xpFor(level), gold: 1000 });
  if (museum) { const at = a.nearTile(12, 28, (c, r) => a.tileFree(c, r, a.decoOf('museum'))); assert.ok(s.do('actPlaceDeco', 'museum', ...at).ok); }
  s.sync();
  return s;
}
const golden = (s, crop) => { const p = s.st.plots[0]; Object.assign(p, { crop, w: true, t: 1, g: 1, f: false }); return s.do('actHarvest', p); };

test('five wings: their levels and slots', () => {
  const a = farm().api;
  assert.deepStrictEqual(Array.from(a.WINGS, (w) => [w.id, w.lv, w.l().length]), [['pantry', 26, 16], ['fish', 28, 20], ['mine', 32, 6], ['greenhouse', 36, 8], ['golden', 40, 9]]);
  const all = Array.from(a.WINGS).filter((w) => !w.auto).flatMap((w) => Array.from(w.l()));
  assert.strictEqual(new Set(all).size, all.length, 'no item is in two wings: slots are saved by item');
  for (const w of a.WINGS) { const d = a.decoOf(w.keep); assert.ok(d.fest && !d.set && !d.cost && !a.PRODUCTS[w.keep]); }
});

test('giving: a built Museum, the level, the right wing, one in hand, once', () => {
  const none = farm(40, false); none.st.items.jam = 1; refused(none, 'unbuilt', 'actWingGive', 'pantry', 'jam'); refused(none, 'unbuilt', 'actWingClaim', 'pantry');
  const low = farm(25); low.st.items.jam = 1; refused(low, 'level', 'actWingGive', 'pantry', 'jam');
  const s = farm(28); s.st.items.jam = 2; s.st.items.wheat = 9; s.st.items.ore_gold = 1;
  refused(s, 'unknown', 'actWingGive', 'attic', 'jam'); refused(s, 'slot', 'actWingGive', 'pantry', 'wheat'); refused(s, 'none', 'actWingGive', 'pantry', 'rug'); refused(s, 'level', 'actWingGive', 'mine', 'ore_gold');
  assert.ok(s.do('actWingGive', 'pantry', 'jam').ok); assert.strictEqual(s.st.items.jam, 1);
  refused(s, 'given', 'actWingGive', 'pantry', 'jam'); refused(s, 'slots', 'actWingClaim', 'pantry');
  assert.deepStrictEqual(s.violations, []);
});

test('the Fish wing takes a fish from the bag; past catches do not count', () => {
  const s = farm(28); s.st.fish.log = { minnow: 40 }; s.st.fish.bag = {};
  assert.strictEqual(s.api.wingN(s.api.wingOf('fish')), 0); refused(s, 'none', 'actWingGive', 'fish', 'minnow');
  s.st.fish.bag.minnow = 1; assert.ok(s.do('actWingGive', 'fish', 'minnow').ok);
  assert.strictEqual(s.st.fish.bag.minnow, 0); assert.strictEqual(s.st.fish.log.minnow, 40);
});

test('the Golden wing fills by itself from the day it opens, and the harvest pays the same', () => {
  const at = (level, museum) => { const s = farm(level, museum); return [golden(s, 'wheat'), s]; };
  const [r39, s39] = at(39, true), [r40, s40] = at(40, true), [, bare] = at(40, false);
  assert.deepStrictEqual({ ...r39 }, { ...r40 });
  assert.strictEqual(s39.api.wingN(s39.api.wingOf('golden')), 0); assert.strictEqual(bare.api.wingN(bare.api.wingOf('golden')), 0);
  assert.deepStrictEqual({ ...s40.st.museum.gold }, { wheat: 1 });
  s40.st.items.carrot = 1; refused(s40, 'slot', 'actWingGive', 'golden', 'carrot');
  for (const k of Object.keys(s40.api.CROPS)) golden(s40, k);
  assert.strictEqual(s40.do('actWingClaim', 'golden').k, 'keep_golden_sheaf');
  assert.deepStrictEqual(s40.violations, []);
});

test('a full wing gives its keepsake once, joins the Blue Ribbon Book, and survives a save', () => {
  const s = farm(40), a = s.api, line = (x) => x.RIB.find((g) => g.id === 'show').l().find((l) => l[0] === 'wing_mine')[3];
  for (const k of a.ORES) s.st.items[k] = 1;
  for (const k of a.ORES) { assert.ok(!line(a)); assert.strictEqual(s.do('actWingGive', 'mine', k).full, k === a.ORES[a.ORES.length - 1]); }
  assert.ok(line(a)); assert.ok(a.wingNews());
  assert.strictEqual(s.do('actWingClaim', 'mine').k, 'keep_crystal_geode'); refused(s, 'claimed', 'actWingClaim', 'mine');
  assert.strictEqual(s.st.festOwn.keep_crystal_geode, 1);
  s.sync();
  const t = new Simulation({ seed: 1, start: s.now, save: JSON.parse(JSON.stringify(s.st)) });
  assert.deepStrictEqual(JSON.parse(JSON.stringify(t.st.museum)), JSON.parse(JSON.stringify(s.st.museum)));
  assert.ok(line(t.api)); assert.strictEqual(t.do('actWingClaim', 'mine').why, 'claimed');
  s.st.museum.w.jam = 2; s.sync(); assert.ok(s.violations.some((v) => v.id === 'museum-wings') || (s.advance(1000), s.violations.some((v) => v.id === 'museum-wings')), 'a bad slot is caught');
});

test('Get on a recipe not learned yet: the Recipe Book page that says how', () => {
  const s = farm(28), a = s.api, page = (k) => Math.floor(a.BOOK.findIndex((e) => e.r === k) / 4);
  s.st.friend = {}; s.st.made = {}; s.st.kitch.built = false; s.st.mill.built = true;
  for (const k of ['stew', 'pie', 'honeycake']) assert.strictEqual(a.bookPage(k), -1, `${k}: its building comes first`);
  s.st.kitch.built = true; s.st.deco.push({ k: 'bakery', c: 0, r: 40, q: [] });
  for (const k of ['stew', 'pie', 'honeycake']) assert.strictEqual(a.bookPage(k), page(k), k);
  for (const k of ['jam', 'bread', 'cheese', 'cloth', 'ore_iron', 'wheat']) assert.strictEqual(a.bookPage(k), -1, `${k}: nothing to learn`);
  s.st.friend = { granny: 9999, baker: 9999 }; s.st.made = { honey: 1 };
  for (const k of ['stew', 'pie', 'honeycake']) assert.strictEqual(a.bookPage(k), -1, `${k}: learned`);
});
