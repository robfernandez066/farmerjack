'use strict';
/* Bankrupt farm below the daily gift (L4): not reachable through legitimate play (Rob, Dec 19 review).
   See tools/bankrupt.js for the full search (run with --runs 5000 for the report). */
const test = require('node:test');
const assert = require('node:assert');
const { fuzz } = require('../tools/bankrupt');
const { postTut } = require('./helpers');

test('below L4 every gold sink returns something plantable, and every crop sells for more than its seed', () => {
  const a = postTut().api;
  for (const k of Object.keys(a.CROPS).filter((x) => a.CROPS[x].unlock < a.LOGIN_UNLOCK)) assert.ok(a.CROPS[k].sell > a.CROPS[k].seedCost, `${k} sells for less than its seed`);
  for (const [i, e] of a.EXPANSIONS.entries()) if (e.lvl < a.LOGIN_UNLOCK) {
    const s = postTut({ strict: true });
    Object.assign(s.st, { level: 3, xp: a.xpFor(3), gold: e.cost, exp: i });
    const w0 = s.st.seeds.wheat, r = s.do('actBuyExpansion', i);
    assert.ok(r.ok && s.st.seeds.wheat > w0, `expansion ${i + 1} must come with seeds`);
  }
});

test('random and adversarial players from the real post-tutorial save never reach a bankrupt farm below L4', () => {
  const r = fuzz({ runs: 40, steps: 300, seed: 'bankrupt-ci' });
  assert.deepStrictEqual(r.bankrupt, []);
  assert.ok(r.actions > 5000);
});
