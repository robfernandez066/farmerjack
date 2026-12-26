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

/* ---- Welcome back and the Book's grey button ---- */
const MIN = 60000;
function away(mins, more = {}, setup = () => {}) {
  const g = farm({ level: 13, ...more }), { api, st } = g, seen = api.now() - mins * MIN;
  st.plots.forEach((p) => Object.assign(p, { crop: null })); st.order = null; st.mill.built = true; Object.assign(st.mill, { q: [], out: 0 });
  st.fish.sta = 1e9; st.lum.en = 1e9; // full before leaving
  setup(st, api);
  return { ...g, seen };
}

test('Welcome back: not before 5 minutes, and not when nothing happened', () => {
  let g = away(4, {}, (st) => { st.mill.out = 6; }); assert.strictEqual(g.api.recapView(g.seen), null);
  g = away(6, {}, (st) => { st.mill.out = 6; }); assert.ok(g.api.recapView(g.seen));
  g = away(600); const r = g.api.recapView(g.seen), d = g.api.digSt();
  if (d && !d.done) assert.deepStrictEqual(J(r.todo.filter((x) => x.id !== 'next').map((x) => x.id)), ['dig']); else assert.strictEqual(r, null);
  assert.strictEqual(g.api.recapView(0), null, 'a farm opened for the first time');
});

test('Welcome back: the goods are exactly what Collect all gives, once', () => {
  const { api, st } = away(200, {}, (st, a) => { const n = a.now(); st.mill.q = [n - 1, n - 2, n + 1e7]; Object.assign(st.coop, { built: true, hens: [n - 1, n + 1e7, 0], out: 1 }); });
  const D = J(api.recapGoods()), before = J(st.items), got = {};
  assert.ok(D.n > 0);
  D.ks.forEach((k) => J(api.actProdCollect(k).got).forEach(([i, n]) => { got[i] = (got[i] || 0) + n; }));
  assert.deepStrictEqual(got, Object.fromEntries(D.list));
  for (const [i, n] of D.list) assert.strictEqual(st.items[i], (before[i] || 0) + n);
  assert.deepStrictEqual(J(api.recapGoods()), { ks: [], list: [], n: 0 });
});

test('Welcome back: ripe crops of every kind are one total; the next goal is not listed twice', () => {
  const g = away(60, {}, (st, a) => st.plots.slice(0, 5).forEach((p, i) => Object.assign(p, { crop: i < 2 ? 'wheat' : 'carrot', w: true, t: a.now() - 864e5 })));
  const r = J(g.api.recapView(g.seen));
  assert.deepStrictEqual(r.todo[0], { id: 'ripe', ic: 'item_carrot', t: '5 ripe crops' });
  assert.strictEqual(new Set(r.todo.map((x) => x.t)).size, r.todo.length);
});

test('the Book names what a batch is short of, and nothing when it can start or every slot is busy', () => {
  const { api, st } = away(10); const n = api.now();
  st.items.wheat = api.FLOUR_WHEAT - 1;
  assert.deepStrictEqual(J(api.againMiss('mill')), ['wheat', api.FLOUR_WHEAT - 1, api.FLOUR_WHEAT]);
  st.items.wheat = api.FLOUR_WHEAT; assert.strictEqual(api.againMiss('mill'), null);
  st.items.wheat = 0; st.mill.q = Array.from({ length: api.millSlots() }, () => n + 1e7); assert.strictEqual(api.againMiss('mill'), null);
});

test('the item box: the level an item opens at counts the animal, the recipe and everything it is made of', () => {
  const { api } = farm({ level: 1 }), lv = (o) => Object.fromEntries(Object.keys(o).map((k) => [k, api.itemLv(k)])), b = (k) => api.bItem(k).lv;
  const want = { wheat: 1, egg: b('coop'), milk: b('barn'), flour: b('mill'), wool: api.SHEEP_UNLOCK, truffle: api.PIG_UNLOCK, soap: 20, bpie: 16, ore_iron: api.MINE_UNLOCK, gem_ruby: api.MINE_UNLOCK };
  assert.deepStrictEqual(lv(want), want);
  assert.ok(api.itemLv('cocoacake') >= b('greenhouse') && api.itemLv('sweater') >= api.SHEEP_UNLOCK && api.itemLv('cheese') >= b('creamery'));
  for (const k of [...Object.keys(api.CROPS), ...Object.keys(api.GOODS)]) assert.ok(api.itemLv(k) >= 1, k);
});

test('a claimed quest keeps what it paid, also after a level up', () => {
  const { api, st } = farm({ level: 5 }), q = st.quest;
  q.list.forEach((x) => { x.p = x.n; });
  const a = api.actClaimQuest(0), rest = q.list.slice(1).map((x, i) => api.actClaimQuest(i + 1)), c = api.actClaimQuestChest();
  assert.ok(a.ok && c.ok && rest.every((r) => r.ok));
  st.level = 9;
  assert.deepStrictEqual(J(q.list[0].paid), { gold: a.gold, xp: a.xp });
  assert.deepStrictEqual(J(q.paid), { gold: c.gold, xp: c.xp });
  assert.ok(api.qReward().gold > a.gold);
});
