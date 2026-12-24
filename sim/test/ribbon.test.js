'use strict';
/* The Blue Ribbon Book (Dec 23): every finishable thing once, from level 24; four decor prizes at 25, 50, 75 and 100%. */
const test = require('node:test');
const assert = require('node:assert');
const { postTut } = require('./helpers');

function farm(level = 24) { const s = postTut(); Object.assign(s.st, { level, xp: s.api.xpFor(level), gold: 1000000 }); s.st.made = {}; s.sync(); return s; }
const refused = (s, why, ...call) => { s.sync(); const b = JSON.stringify(s.st), r = s.do(...call); assert.strictEqual(r.ok, false, call[0]); assert.strictEqual(r.why, why); assert.strictEqual(JSON.stringify(s.st), b); };
const group = (a, id) => a.RIB.find((g) => g.id === id).l();
const isDone = (a, g, id) => group(a, g).find((l) => l[0] === id)[3];
/* everything the Book asks for, straight into the save */
function fill(s) {
  const { st, api: a } = s;
  for (const id of ['fields', 'pantry']) for (const l of group(a, id)) st.made[l[0]] = 1;
  for (const k of Object.keys(a.FISH)) st.fish.log[k] = 1;
  st.friend = Object.fromEntries(a.VILLS.map((v) => [v.id, a.HEART_PTS[4]]));
  for (const k of ['mill', 'coop', 'barn', 'kitch']) Object.assign(st[k], { built: true, lv: a.bTopLv(k) - 1 });
  st.bTop = Object.fromEntries(['bakery', 'creamery', 'loom', 'tailor', 'greenhouse', 'museum'].map((k) => [k, a.bTopLv(k)]));
  st.home = { tier: a.HOME_TIERS.length - 1 };
  st.hall = { cur: a.HALL.length, g: 0, it: {}, end: 0, done: Object.fromEntries(a.HALL.map((r) => [r.id, 1])), claimed: 1 };
  for (const w of a.WINGS) for (const k of w.l()) { const f = w.auto ? 'gold' : 'w'; (a.musSt()[f] = a.musSt()[f] || {})[k] = 1; }
  st.level = Math.max(st.level, 40); st.xp = Math.max(st.xp, a.xpFor(40));
  st.stats = Object.assign(st.stats || {}, Object.fromEntries(a.TROPHIES.map((t) => [t.id, t.n])));
  st.land = a.LAND.map((p) => p.id);
  Object.assign(a.mineSt(), { pick: 2, lamp: 4, sift: 2 });
  st.fish.rod = a.RODS.length - 1; st.lum.axe = a.AXES.length - 1; st.smith.tools = { can: 3, scythe: 3, dibber: 3 };
  Object.assign(a.petSt(), { has: 1, lv: a.PET_MAX }); a.jwSt().eq = Object.fromEntries(a.JW_K.map((k) => [k, { g: 0, k: 'grow', t: 0 }]));
  a.musSt().got = Object.fromEntries(a.TROPHIES.map((t) => [t.id, 1]));
}

test('the lines come from the tables, once each', () => {
  const a = farm().api, n = Object.fromEntries(Array.from(a.RIB, (g) => [g.id, g.l().length]));
  assert.deepStrictEqual(n, { fields: 15, pantry: 26, angler: 20, friends: 5, builder: 10, home: 10, work: 12, show: 11 });
  for (const g of a.RIB) { const ids = Array.from(g.l(), (l) => l[0]); assert.strictEqual(new Set(ids).size, ids.length, g.id); }
  const all = Array.from(a.RIB).flatMap((g) => (g.id === 'fields' || g.id === 'pantry' ? Array.from(g.l(), (l) => l[0]) : [])).sort();
  assert.deepStrictEqual(all, Array.from(new Set([...Object.keys(a.CROPS), ...Object.keys(a.GOODS)])).filter((k) => !a.ORES.includes(k)).sort(), 'every crop and good but ore and gems');
});

test('top levels are the last step of every upgrade table', () => {
  const s = farm(), a = s.api;
  fill(s);
  for (const g of a.RIB) for (const l of g.l()) assert.ok(l[3], `${g.id} ${l[0]} is done`);
  assert.strictEqual(a.ribPct(), 100);
  for (const k of ['mill', 'coop', 'barn', 'kitch']) { assert.strictEqual(s.do('actUpgrade', k).why, 'max'); s.st[k].lv--; assert.ok(!isDone(a, 'builder', k)); s.st[k].lv++; }
  for (const k of ['pick', 'lamp', 'sift']) { assert.strictEqual(s.do('actBuyMineUp', k).why, 'max'); s.st.mine[k]--; assert.ok(!isDone(a, 'work', k)); s.st.mine[k]++; }
  for (const k of ['can', 'scythe', 'dibber']) assert.strictEqual(s.do('actUpgradeTool', k).why, 'max');
  assert.strictEqual(s.do('actBuyRod').why, 'max'); assert.strictEqual(s.do('actBuyAxe').why, 'max'); assert.strictEqual(s.do('actPetLevel').why, 'max'); assert.strictEqual(s.do('actUpgradeHome').why, 'max');
  s.st.made.wheat = 0;
  assert.strictEqual(a.ribPct(), 99, 'rounded down: 100 is everything');
});

test('prizes: from level 24, at their mark, once, and claimed stays claimed', () => {
  const low = farm(23); fill(low); Object.assign(low.st, { level: 23, xp: low.api.xpFor(23) }); Object.assign(low.st.museum, { w: {}, gold: {} }); refused(low, 'locked', 'actRibClaim', 0);
  const s = farm(), a = s.api;
  refused(s, 'percent', 'actRibClaim', 0); refused(s, 'unknown', 'actRibClaim', 4);
  fill(s); s.sync();
  assert.deepStrictEqual(Array.from(a.ribReady()), [0, 1, 2, 3]);
  for (let i = 0; i < 4; i++) { assert.strictEqual(s.do('actRibClaim', i).k, a.RIB_PRIZES[i].k); refused(s, 'claimed', 'actRibClaim', i); }
  assert.deepStrictEqual({ ...s.st.festOwn }, { rib_post: 1, rib_scarecrow: 1, rib_arch: 1, rib_statue: 1 });
  s.st.made = {}; s.st.friend = {}; s.st.bTop = {}; s.sync();
  assert.ok(a.ribPct() < 75); refused(s, 'claimed', 'actRibClaim', 3);
  for (const p of a.RIB_PRIZES) { const d = a.decoOf(p.k), at = a.nearTile(12, 28, (c, r) => a.tileFree(c, r, d)); assert.ok(d.fest && !d.set && !d.cost); assert.ok(s.do('actPlaceDeco', p.k, ...at).ok, p.k); }
  assert.deepStrictEqual(s.violations, []);
});

test('putting a building away does not undo its line', () => {
  const s = farm(), a = s.api;
  s.st.lum.planks = s.st.nails = 99;
  const place = () => { const at = a.nearTile(12, 28, (c, r) => a.tileFree(c, r, a.decoOf('creamery'))); return s.do('actPlaceDeco', 'creamery', ...at).o; };
  s.st.made.milk = 1; s.sync();
  let o = place();
  assert.ok(!isDone(a, 'builder', 'creamery'));
  for (let i = 0; i < 3; i++) assert.ok(s.do('actUpgrade', 'deco', o).ok);
  assert.ok(isDone(a, 'builder', 'creamery'));
  const rc = s.do('actRemoveDeco', o);
  assert.ok(isDone(a, 'builder', 'creamery'), 'gone from the farm, still done');
  assert.ok(s.do('actRestoreDeco', rc).ok); s.do('actRemoveDeco', o);
  o = place(); s.do('actRemoveDeco', o);
  assert.strictEqual(s.st.bTop.creamery, a.bTopLv('creamery'), 'a new, lower one does not lower it');
  assert.deepStrictEqual(s.violations, []);
});
