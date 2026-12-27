'use strict';
/* The Blacksmith's paid pouch (2 a week, once the day's forged nails are bought) and daily ad nail (monetization plan, Dec 22). */
const test = require('node:test');
const assert = require('node:assert');
const { Simulation } = require('../lib/sim');
const { runPlayer } = require('../lib/player');
const { loadProfile } = require('../lib/config');
const { systemsFor, loadSystems, checkSystems, parseSystems, PAYER } = require('../lib/systems');
const DAY = 86400000;

const at = (start, level = 12) => { const s = new Simulation({ seed: 1, start }); Object.assign(s.st, { tut: 99, level }); return s; };
const refused = (s, why, k, ...args) => { s.sync(); const b = JSON.stringify(s.st), r = s.do(k, ...args); assert.ok(!r.ok); assert.strictEqual(r.why, why); assert.strictEqual(JSON.stringify(s.st), b); };

test('pouch: from the Blacksmith level, 2 a week, new ones on Monday midnight ET', () => {
  refused(at('2027-03-03T17:00:00Z', 11), 'level', 'actBuyPouch');
  const s = at('2027-03-07T17:00:00Z'), forge = () => { s.st.gold = 1e5; while (s.api.nailsLeft()) assert.ok(s.do('actBuyNail').ok); }; // a Sunday
  s.st.gold = 1e5; for (let i = 0; i < 6; i++) { refused(s, 'forged', 'actBuyPouch'); assert.ok(s.do('actBuyNail').ok); }
  const n = s.st.nails;
  assert.ok(s.do('actBuyPouch').ok && s.do('actBuyPouch').ok);
  assert.strictEqual(s.st.nails, n + 10);
  refused(s, 'week', 'actBuyPouch');
  s.advance(Date.parse('2027-03-08T04:59:00Z') - s.now); // 11:59 pm ET, still Sunday
  refused(s, 'week', 'actBuyPouch');
  s.advance(2 * 60000);
  assert.strictEqual(s.api.pouchesLeft(), 2);
  refused(s, 'forged', 'actBuyPouch'); // a new day, new forged nails
  forge();
  for (let i = 0; i < 2; i++) assert.ok(s.do('actBuyPouch').ok);
  for (let d = 1; d < 7; d++) { s.advance(DAY); refused(s, 'week', 'actBuyPouch'); } // Tuesday to Sunday
  s.advance(DAY); forge();
  assert.ok(s.do('actBuyPouch').ok);
});

test('pouch paid for in the app: always given, once per receipt, counted for the week', () => {
  const s = at('2027-03-03T17:00:00Z'), n = s.st.nails;
  assert.ok(s.do('actPaidPouch', '1001').ok); // forged nails are left and the test store would refuse: the money is already paid
  refused(s, 'had', 'actPaidPouch', '1001');
  refused(s, 'had', 'actPaidPouch');
  assert.strictEqual(s.api.pouchesLeft(), 1);
  assert.ok(s.do('actPaidPouch', '1002').ok && s.do('actPaidPouch', '1003').ok);
  assert.strictEqual(s.st.nails, n + 15);
  assert.strictEqual(s.api.pouchesLeft(), 0);
  assert.strictEqual(s.api.pouchNo(), 'week');
});

test('ad nail: one a day, back at midnight ET', () => {
  refused(at('2027-03-03T17:00:00Z', 11), 'level', 'actNailAd');
  const s = at('2027-03-03T17:00:00Z'), n = s.st.nails;
  assert.ok(s.do('actNailAd').ok);
  refused(s, 'today', 'actNailAd');
  s.advance(DAY);
  assert.ok(s.do('actNailAd').ok);
  assert.strictEqual(s.st.nails, n + 2);
});

test('player: the ad nail and the pouch are used, booked and capped; a pouch is never part of approved or all', () => {
  for (const k of PAYER) assert.ok(!parseSystems('all').includes(k) && !parseSystems('approved').includes(k));
  const run = (sys) => runPlayer({ seed: 2, profile: loadProfile('optimizer'), days: 9, systems: systemsFor('optimizer', sys) });
  const r = run('nailAd,pouch'), off = run('none');
  assert.deepStrictEqual(r.violations, []); assert.strictEqual(r.economy.unbooked, 0); assert.strictEqual(r.reload, true);
  assert.ok(r.metrics.nailAds >= 5 && r.metrics.nailAds <= 9, r.metrics.nailAds);
  assert.ok(r.metrics.nailPouches >= 2 && r.metrics.nailPouches <= 6, r.metrics.nailPouches);
  assert.ok(!('nailAds' in off.metrics) && !('nailPouches' in off.metrics));
  for (const [path, v] of [['nailAd', 'x'], ['pouch', 2]]) {
    const c = JSON.parse(JSON.stringify(loadSystems('optimizer')));
    if (path === 'pouch') c.payer.pouch.visitChance = v; else c.systems.nailAd.adSeconds = v;
    assert.throws(() => checkSystems(c, 'optimizer'), new RegExp(path));
  }
});

test('test store: a pouch refused at the last moment gives nothing and says so', () => {
  const s = at('2027-03-03T17:00:00Z'), n = s.st.nails;
  assert.strictEqual(s.api.grantProduct('nails'), false);
  assert.strictEqual(s.st.nails, n);
});

test('top bar gold: full up to a million, then rounded down', () => {
  const { goldStr } = at('2027-03-03T17:00:00Z').api;
  assert.deepStrictEqual([999999, 1000000, 1499999, 14999999, 999999999, 1e9, 2345678901].map((x) => goldStr(x)), ['999999', '1.00M', '1.49M', '14.9M', '999M', '1.00B', '2.34B']);
});
