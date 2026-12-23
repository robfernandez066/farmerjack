'use strict';
/* The weekly Harvest Drive (Rob, Dec 23): gold in tiers once a week for tokens; tokens buy nails, planks or Drive decor. */
const test = require('node:test');
const assert = require('node:assert');
const { postTut } = require('./helpers');
const { runPlayer } = require('../lib/player');
const { loadProfile } = require('../lib/config');
const { systemsFor, APPROVED } = require('../lib/systems');
const { startSave } = require('../lib/starts');

const DAY = 86400000;
const refused = (s, why, ...call) => { s.sync(); const b = JSON.stringify(s.st), r = s.do(...call); assert.strictEqual(r.ok, false, call[0]); assert.strictEqual(r.why, why); assert.strictEqual(JSON.stringify(s.st), b); };
const whole = (a) => ({ cur: a.HALL.length, g: 0, it: {}, end: 0, done: Object.fromEntries(a.HALL.map((r) => [r.id, 1])), claimed: 1 });
function farm(gold = 1000000, fest) {
  const s = postTut();
  Object.assign(s.st, { level: 24, xp: s.api.xpFor(24), gold });
  s.st.hall = whole(s.api);
  if (fest) s.st.hall.fest = s.api.now() + DAY;
  s.sync();
  return s;
}

test('the numbers Rob approved: 10k, 25k, 50k for 1, 2, 3 tokens, then 100k steps; a token is 2 nails or 2 planks', () => {
  const a = farm().api;
  assert.deepStrictEqual(Array.from(a.DRIVE, (r) => [r.gold, r.tok]), [[10000, 1], [25000, 2], [50000, 3]]);
  assert.strictEqual(a.DRIVE_EXTRA, 100000);
  assert.deepStrictEqual({ ...a.DRIVE_MAT }, { nails: 2, planks: 2 });
  for (const [k, n] of Object.entries(a.DRIVE_DECO)) { assert.ok(n >= 3 && n <= 10); const d = a.decoOf(k); assert.ok(d.fest && !d.set && !a.PRODUCTS[k], `${k} is never sold for money`); }
});

test('closed until the hall is whole and its Grand Reopening is over', () => {
  const s = farm(1000000, true);
  refused(s, 'locked', 'actDriveGive', 0);
  s.advance(DAY + 1000);
  assert.ok(s.do('actDriveGive', 0).ok);
  const t = farm(); t.st.hall = { cur: 4, g: 0, it: {}, end: 0, done: { rose: 1, pip: 1, walt: 1, fern: 1 } };
  for (const c of [['actDriveGive', 0], ['actDriveExtra'], ['actDriveBuy', 'nails']]) refused(t, 'locked', ...c);
});

test('tiers go in order, once a week; the extra step opens after them; a new week starts over and tokens stay', () => {
  const s = farm(), a = s.api, g = s.st.gold;
  refused(s, 'order', 'actDriveGive', 1);
  refused(s, 'order', 'actDriveExtra');
  for (const i of [0, 1, 2]) { assert.ok(s.do('actDriveGive', i).ok); refused(s, 'order', 'actDriveGive', i); }
  refused(s, 'order', 'actDriveGive', 3);
  assert.strictEqual(g - s.st.gold, 85000);
  assert.ok(s.do('actDriveExtra').ok && s.do('actDriveExtra').ok);
  assert.deepStrictEqual({ ...a.driveSt() }, { n: 3, tok: 6, dtok: 2 });
  const left = a.driveLeft(), wk = a.weekKey();
  assert.ok(left > 0 && left <= 7 * DAY);
  s.advance(left - 60000); assert.strictEqual(a.weekKey(), wk);
  s.advance(120000); assert.strictEqual(a.weekKey(), wk + 1);
  assert.deepStrictEqual({ ...a.driveSt() }, { n: 0, tok: 6, dtok: 2 });
  refused(s, 'order', 'actDriveExtra');
  assert.ok(s.do('actDriveGive', 0).ok);
  s.st.gold = 24999; refused(s, 'gold', 'actDriveGive', 1);
  assert.deepStrictEqual(s.violations, []);
});

test('tokens: materials take tier tokens only, decor takes the decor-only ones first, pieces can be placed', () => {
  const s = farm(), a = s.api;
  refused(s, 'tokens', 'actDriveBuy', 'nails');
  s.st.hall.drive = { wk: a.weekKey(), n: 3, tok: 0, dtok: 5 };
  refused(s, 'tokens', 'actDriveBuy', 'nails');
  refused(s, 'tokens', 'actDriveBuy', 'planks');
  for (const k of ['toString', 'vane', undefined]) refused(s, 'unknown', 'actDriveBuy', k);
  s.st.hall.drive.tok = 3; s.sync();
  assert.strictEqual(s.do('actDriveBuy', 'drive_can').dtok, 5);
  assert.deepStrictEqual({ ...a.driveSt() }, { n: 3, tok: 2, dtok: 0 });
  const n = s.st.nails, p = s.st.lum.planks;
  assert.ok(s.do('actDriveBuy', 'nails').ok && s.do('actDriveBuy', 'planks').ok);
  assert.deepStrictEqual([s.st.nails - n, s.st.lum.planks - p], [2, 2]);
  assert.ok(s.do('actPlaceDeco', 'drive_can', ...a.autoSpot('drive_can', 12, 20)).ok);
  refused(s, 'none', 'actPlaceDeco', 'drive_can', ...a.autoSpot('drive_can', 14, 20));
  assert.deepStrictEqual(s.violations, []);
});

test('player: uses the drive once it is open, books balance, and it changes nothing before that', () => {
  assert.ok(APPROVED.includes('drive')); // the approved baseline since Dec 23
  const from = JSON.parse(JSON.stringify(startSave())), a = farm().api, P = loadProfile('engaged-casual'), use = (x) => systemsFor('engaged-casual', x);
  Object.assign(from.save, { level: 24, xp: 0, gold: 600000, hall: whole(a) });
  const r = runPlayer({ seed: 1, profile: P, days: 9, from, systems: use('approved') });
  assert.deepStrictEqual(r.violations, []);
  assert.strictEqual(r.economy.unbooked, 0);
  assert.strictEqual(r.reload, true);
  assert.ok(r.metrics.driveTiers >= 3 && r.metrics.driveDeco + r.metrics.driveMaterials >= 1, JSON.stringify(r.drive));
  assert.strictEqual(r.metrics.driveGold, r.economy.spent['Harvest Drive']);
  const run = (sys) => { const { systems, drive, metrics, ...x } = runPlayer({ seed: 2, profile: P, days: 4, systems: use(sys) }); return JSON.stringify([x, Object.fromEntries(Object.entries(metrics).filter(([k]) => !k.startsWith('drive')))]); };
  assert.strictEqual(run('approved'), run(APPROVED.filter((k) => k !== 'drive')));
});
