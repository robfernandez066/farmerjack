'use strict';
/* The simulated players at the research desk (`study` in lib/systems.js): one study at a time, paid from spare gold. */
const test = require('node:test');
const assert = require('node:assert');
const { postTut } = require('./helpers');
const { runPlayer } = require('../lib/player');
const { loadProfile } = require('../lib/config');
const { APPROVED, loadSystems, systemsFor, checkSystems } = require('../lib/systems');

/* a level-13 farm with a Museum and gold to spare: the desk is open from the first visit */
function richFarm() {
  const s = postTut(), a = s.api;
  Object.assign(s.st, { level: 13, xp: a.xpFor(13), gold: 200000 });
  assert.ok(s.do('actPlaceDeco', 'museum', ...a.nearTile(12, 28, (c, r) => a.tileFree(c, r, a.decoOf('museum')))).ok); s.sync();
  return { start: new Date(s.now).toISOString(), save: JSON.stringify(s.st) };
}
const play = (days, set) => {
  const systems = systemsFor('optimizer', ['approved', 'study']);
  systems.study = { ...systems.study, ...set };
  return runPlayer({ seed: 1, profile: loadProfile('optimizer'), days, systems, from: richFarm() });
};
const collected = (r) => Object.keys(r.milestones).filter((k) => k.startsWith('study_')).sort((a, b) => r.milestones[a].elapsedHours - r.milestones[b].elapsedHours).map((k) => k.slice(6));

test('research is not in the approved set until its prices are approved, and its settings are checked', () => {
  assert.ok(!APPROVED.includes('study'));
  const f = loadSystems('engaged-casual'), withStudy = (x) => checkSystems({ ...f, systems: { ...f.systems, study: { ...f.systems.study, ...x } } }, 'engaged-casual');
  assert.doesNotThrow(() => withStudy({ pick: 'row' }));
  assert.throws(() => withStudy({ pick: 'dearest' }), /^Error: systems engaged-casual: study\.pick must be cheapest or row$/);
  assert.throws(() => withStudy({ order: ['crops'] }), /^Error: systems engaged-casual: study\.order must list crops, harvest, orders$/);
});

test('cheapest first goes round the rows, one row first finishes it; the gold is booked and the farm survives a save', () => {
  const [round, row] = [{}, { pick: 'row' }].map((x) => play(3, x));
  assert.deepStrictEqual(collected(round).slice(0, 3), ['orders1', 'harvest1', 'crops1']);
  assert.deepStrictEqual(collected(row).slice(0, 3), ['orders1', 'orders2', 'orders3']);
  for (const r of [round, row]) {
    assert.deepStrictEqual(r.violations, []); assert.ok(r.reload); assert.strictEqual(r.economy.unbooked, 0);
    assert.ok(r.metrics.studiesDone >= 3); assert.ok(r.metrics.studyGold >= 6000);
  }
});
