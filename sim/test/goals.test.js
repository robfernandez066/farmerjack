'use strict';
/* The Goals panel's list (src/js/04c_goals.js, release plan R07): it follows the farm's real state, and reading it changes nothing. */
const test = require('node:test');
const assert = require('node:assert');
const { HEADLESS_FILES } = require('../lib/loader');
const { postTut } = require('./helpers');

const J = (x) => JSON.parse(JSON.stringify(x));
/* the simulator does not load the goal file: a game of its own with it, on the tutorial's farm */
function farm(more = {}) {
  const s = postTut({ files: [...HEADLESS_FILES, '04c_goals.js'] }), api = s.api, st = s.st;
  Object.assign(st, more);
  st.xp = api.xpFor(st.level);
  api.questDaily(); // today's quests are drawn here, as the game does on load
  let n = 0; const roll = api.G.rng; api.G.rng = () => { n++; return roll(); };
  return { api, st, rolls: () => n };
}
const ids = (a) => J(a.goalList().map((g) => g.id));

test('a new farm sees the next level first', () => {
  const { api, st } = farm({ level: 1 });
  assert.strictEqual(api.goalNext().id, 'level');
  assert.ok(!ids(api).includes('home'));
  st.level = api.HOME_UNLOCK; st.xp = api.xpFor(st.level);
  assert.ok(ids(api).includes('home') && !ids(api).includes('level'));
});

test('the house leads once every step on its list is open at this level; before that, something that can be finished', () => {
  const { api, st } = farm({ level: 3, gold: 0, home: { tier: 0 }, exp: 1 }), nx = api.homeNext();
  st.mill.built = false;
  assert.ok(nx.goals.some((g) => api.homeGoalLv(g)), 'the first house needs a building that is still locked');
  assert.strictEqual(api.goalNext().id, 'plots');
  api.questDaily().list.forEach((q) => { q.p = q.n; });
  assert.strictEqual(api.goalNext().id, 'quest', 'the one that is ready goes first');
  assert.ok(ids(api).indexOf('home') > 0);
  for (let l = 3; l < 30; l++) {
    st.level = l; st.xp = api.xpFor(l);
    const open = nx.goals.every((g) => !api.homeGoalLv(g) && (g.k || g.v() >= g.n));
    assert.strictEqual(api.goalNext().id === 'home', open, `level ${l}`);
  }
});

test('reading the goals changes nothing on the farm and rolls nothing', () => {
  for (const level of [1, 5, 9, 14, 24, 41]) {
    const { api, st, rolls } = farm({ level, gold: 1e6, nails: 99 });
    const before = JSON.stringify(st), r = rolls();
    api.goalList(); api.goalNext(); api.goalBig(); api.goalLevels(5); api.homeSteps(); api.matAlso('nails', 3); api.matAlso('planks', 3, true);
    assert.strictEqual(JSON.stringify(st), before, `level ${level}`);
    assert.strictEqual(rolls(), r);
  }
});

test('the house: its own list, its own costs, and the level a locked line waits for', () => {
  const { api, st } = farm({ level: 8, home: { tier: 1 } });
  const nx = api.homeNext(), g = api.goalOf('home');
  assert.strictEqual(g.needs.length, nx.goals.length + (nx.pl ? 1 : 0) + (nx.nl ? 1 : 0));
  assert.strictEqual(g.needs.find((n) => n.ic === 'inails').n, nx.nl);
  const coop = nx.goals.find((x) => x.k === 'coop');
  assert.strictEqual(api.homeGoalLv(coop), api.bItem('coop').lv);
  st.level = api.bItem('coop').lv;
  assert.strictEqual(api.homeGoalLv(coop), 0);
});

test('planks and nails that two projects want: named only while there are not enough for both', () => {
  const { api, st } = farm({ level: 8, home: { tier: 1 }, nails: 2 });
  st.mill.built = true; st.mill.lv = 0; st.lum.planks = 2;
  const nx = api.homeNext(), c = api.UPG.mill.t[1];
  assert.strictEqual(api.matAlso('nails', c.nails), `house needs ${nx.nl}`);
  assert.strictEqual(api.matAlso('nails', nx.nl, true), `Mill needs ${c.nails}`);
  st.nails = c.nails + nx.nl;
  assert.strictEqual(api.matAlso('nails', c.nails), '');
  assert.strictEqual(api.matAlso('nails', nx.nl, true), '');
});

test('a finished thing leaves the list, a locked one is not on it', () => {
  const { api, st } = farm({ level: 3 });
  assert.ok(!ids(api).includes('land') && !ids(api).includes('wings') && !ids(api).includes('drive'));
  st.level = 41; st.home = { tier: api.HOME_TIERS.length - 1 };
  assert.ok(!ids(api).includes('home'));
  assert.ok(ids(api).includes('land'));
  st.land = api.LAND.map((l) => l.id || l.k);
  assert.ok(!ids(api).includes('land'));
  assert.strictEqual(new Set(ids(api)).size, ids(api).length, 'each goal once');
});

test('Later: the next levels that open something, and nothing already open', () => {
  const { api, st } = farm({ level: 9 });
  const L = J(api.goalLevels(5));
  assert.strictEqual(L.length, 5);
  assert.ok(L.every(([l, its]) => l > st.level && its.length));
  st.level = 60;
  assert.deepStrictEqual(J(api.goalLevels(5)), []);
});
