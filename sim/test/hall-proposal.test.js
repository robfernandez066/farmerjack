'use strict';
/* The PROPOSED Grange Hall (config/proposals/grange-hall.json): a sim-only pacing model until the game has the feature.
   Never part of 'all' or 'approved'; gifts are partial and kept, each room pays its thank-you once, one room at a time. */
const test = require('node:test');
const assert = require('node:assert');
const { postTut } = require('./helpers');
const { runPlayer } = require('../lib/player');
const { loadProfile } = require('../lib/config');
const { systemsFor, loadSystems, checkSystems, parseSystems, SYSTEMS, APPROVED, PROPOSED } = require('../lib/systems');
const HALL = require('../config/proposals/grange-hall.json');

test('the proposal only runs when a batch names it, and uses real goods and perks', () => {
  for (const k of PROPOSED) assert.ok(!SYSTEMS.includes(k) && !APPROVED.includes(k) && !parseSystems('all').includes(k));
  assert.deepStrictEqual(parseSystems('hall'), ['hall']);
  const a = postTut().api;
  assert.strictEqual(a.HALL, undefined, 'the game now has HALL: delete the proposal and use the game\'s tables');
  assert.strictEqual(HALL.rooms.reduce((n, r) => n + r.gold, 0), 450000);
  for (const r of HALL.rooms) {
    for (const [k, n] of Object.entries(r.goods)) assert.ok((a.CROPS[k] || a.GOODS[k]) && n > 0, `${r.id}: ${k}`);
    if (r.perk) assert.ok(a.HALL_PERK[r.perk], r.perk);
  }
});

test('settings: bad ones are refused', () => {
  for (const [f, v] of [['plotShare', 2], ['plansGoods', 1], ['goldReserve', -1], ['minGiftShare', null]]) {
    const c = JSON.parse(JSON.stringify(loadSystems('optimizer')));
    c.proposed.hall[f] = v;
    assert.throws(() => checkSystems(c, 'optimizer'), new RegExp(`hall.${f}`));
  }
});

test('player: rooms finish in order after their wait, books balance, each thank-you once', () => {
  const r = runPlayer({ seed: 1, profile: loadProfile('optimizer'), days: 10, systems: systemsFor('optimizer', 'approved,hall') });
  assert.deepStrictEqual(r.violations, []);
  assert.strictEqual(r.economy.unbooked, 0);
  assert.strictEqual(r.reload, true);
  const done = r.hall.rooms.filter((x) => r.metrics[`hall${x.id}Day`] != null);
  assert.ok(done.length >= 1, JSON.stringify(r.hall));
  assert.strictEqual(r.resources.planks.GrangeHall, done.length * HALL.thanks.planks);
  assert.strictEqual(r.resources.nails.GrangeHall, done.length * HALL.thanks.nails);
  r.hall.rooms.forEach((x, i) => {
    const R = HALL.rooms[i];
    assert.strictEqual(x.id, R.id);
    if (i) assert.strictEqual(x.openedDay, r.hall.rooms[i - 1].doneDay); // one at a time, opened when the wait ended
    if (x.fundedDay) { assert.ok(Math.abs(x.doneDay - x.fundedDay - R.buildDays) < 0.02); assert.deepStrictEqual(Object.keys(x.lineDays).sort(), ['gold', ...Object.keys(R.goods)].sort()); }
  });
  const given = r.hall.rooms.filter((x) => x.fundedDay).reduce((n, x) => n + HALL.rooms.find((q) => q.id === x.id).gold, 0);
  assert.strictEqual(r.metrics.hallGoldGiven, given + (r.hall.open && !(r.hall.rooms.find((x) => x.id === r.hall.open.id) || {}).fundedDay ? r.hall.open.gold : 0));
});
