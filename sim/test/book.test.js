'use strict';
/* The Book (Rob, Dec 23): collecting and Make again from its cards do exactly what the buildings' own menus do, and refuse without changing anything. */
const test = require('node:test');
const assert = require('node:assert');
const { postTut } = require('./helpers');

const copy = (x) => JSON.parse(JSON.stringify(x));
const PLACES = { bakery: [2, 30], creamery: [8, 30], loom: [14, 30], tailor: [14, 36], greenhouse: [2, 36], beehive: [20, 30], tree_apple: [24, 34] };
function farm(set) {
  const s = postTut(), st = s.st, n = s.api.now();
  Object.assign(st, { level: 28, xp: s.api.xpFor(28), gold: 5000 });
  for (const k of ['mill', 'coop', 'barn', 'kitch']) st[k].built = true;
  st.barn.sheep = [0, 0];
  for (const [k, [c, r]] of Object.entries(PLACES)) st.deco.push({ k, c, r, ...(['bakery', 'creamery', 'loom', 'tailor'].includes(k) ? { q: [] } : {}) });
  Object.assign(st.items, { wheat: 60, flour: 30, milk: 20, wool: 20, cloth: 20, strawberry: 20 });
  if (set) set(st, n, (k) => st.deco.find((o) => o.k === k));
  s.sync();
  return s;
}
const full = () => farm((st, n, at) => {
  st.mill.out = 6; st.coop.out = 2; st.barn.out = 1; st.barn.wool = 2; st.kitch.out.jam = 2;
  at('bakery').q = [{ k: 'bread', s: 1, t: 2 }, { k: 'pie', s: n, t: n + 9e5 }]; at('creamery').q = [{ k: 'cheese', s: 1, t: 2 }]; at('loom').q = [{ k: 'cloth', s: 1, t: 2 }]; at('tailor').q = [{ k: 'rug', s: 1, t: 2 }];
  at('greenhouse').s = [{ k: 'cocoa', t: 1, m: 1 }, null, null, null]; Object.assign(at('beehive'), { h: 2, t: n }); Object.assign(at('tree_apple'), { p: n - 9e7, f: n - 9e7 });
});
const OWN = {
  mill: ['actCollectFlour'], coop: ['actCollectEggs'], barn: ['actCollectMilk'], kitch: ['actCollectKitchen'], bakery: ['actWsCollect', 'bakery'], creamery: ['actWsCollect', 'creamery'],
  loom: ['actWsCollect', 'loom'], tailor: ['actWsCollect', 'tailor'], greenhouse: ['actGhCollect', 'greenhouse'], beehive: ['actCollectHoney', 'beehive'], fruit: ['actPickFruit', 'tree_apple'],
};
const piece = (s, k) => (k ? [s.st.deco.find((o) => o.k === k)] : []);

test('collecting from the Book equals collecting at each building', () => {
  for (const [k, [rule, on]] of Object.entries(OWN)) {
    const a = full(), b = full();
    assert.ok(a.do('actProdCollect', k).ok, k); assert.ok(b.do(rule, ...piece(b, on)).ok, k);
    assert.deepStrictEqual(copy(a.st), copy(b.st), k);
    assert.strictEqual(a.do('actProdCollect', k).why, 'none', k + ' twice');
  }
});

test('Make again equals starting the same recipe in the menu', () => {
  const last = { kitch: 'jam', bakery: 'bread', creamery: 'cheese', loom: 'cloth', tailor: 'sweater', greenhouse: 'coffee' };
  const own = { mill: ['actBake'], coop: ['actFeedCoop'], barn: ['actFeedBarn'], kitch: ['actCook', 'jam'] };
  for (const k of ['mill', 'coop', 'barn', ...Object.keys(last)]) {
    const mk = () => farm((st) => { st.last = copy(last); }), a = mk(), b = mk();
    assert.ok(a.do('actRedo', k).ok, k);
    const [rule, ...args] = own[k] || [k === 'greenhouse' ? 'actGhPlant' : 'actWsMake', ...piece(b, k), last[k]];
    assert.ok(b.do(rule, ...args).ok, k);
    assert.deepStrictEqual(copy(a.st), copy(b.st), k);
  }
});

test('the last recipe is remembered with the save; grey means the rule refuses and nothing changes', () => {
  const s = farm(), no = (k, why) => { s.sync(); const was = JSON.stringify(s.st), r = s.do('actRedo', k); assert.deepStrictEqual([r.ok, r.why], [false, why], k); assert.strictEqual(JSON.stringify(s.st), was, k); };
  for (const k of ['kitch', 'bakery', 'greenhouse', 'beehive', 'fruit']) { assert.ok(!(s.api.prodState(k).again || {}).ok); no(k, 'none'); }
  assert.ok(s.do('actWsMake', ...piece(s, 'bakery'), 'bread').ok); assert.ok(s.do('actCook', 'jam').ok);
  assert.deepStrictEqual(copy(s.st.last), { bakery: 'bread', kitch: 'jam' });
  while (s.api.prodState('bakery').again.ok) assert.ok(s.do('actRedo', 'bakery').ok);
  no('bakery', 'cant'); // every slot is busy, or no flour
  s.st.items.wheat = 0; for (const k of ['mill', 'coop', 'barn']) { assert.strictEqual(s.api.prodState(k).again.ok, false); no(k, 'cant'); }
  s.st.items.strawberry = 0; no('kitch', 'cant');
  no('nothing', 'unbuilt');
});

test('the Barn feeds whoever the wheat is enough for', () => {
  const s = farm((st) => { st.barn.cows = [9e15, 9e15]; }), a = s.api;
  assert.deepStrictEqual(copy(a.prodState('barn').again), { k: 'wool', ok: true });
  s.st.barn.cows = [0, 9e15]; assert.strictEqual(a.prodState('barn').again.k, a.BARN_FEED <= 60 ? 'milk' : 'wool');
  s.st.items.wheat = Math.min(a.BARN_FEED, a.SHEEP_FEED) - 1; assert.strictEqual(a.prodState('barn').again.ok, false);
});

test('Restart all and Make again fill every free slot, sharing what is short round by round', () => {
  const s = full(), a = s.api, st = s.st; for (const k of a.PRODS) s.do('actProdCollect', k);
  st.mill.q = []; st.coop.hens = st.coop.hens.map(() => 0); st.barn.cows = st.barn.cows.map(() => 0); st.barn.sheep = [0, 0]; st.last = { bakery: 'bread', kitch: 'jam', greenhouse: 'orchid' };
  st.items.wheat = 9999; st.items.flour = 9999; st.items.strawberry = 9999; st.gold = 9999;
  const g = st.gold, at = (k) => st.deco.find((o) => o.k === k), beds = a.GH_SLOTS - at('greenhouse').s.filter(Boolean).length;
  const cost = a.redoGold();
  a.redoMax(a.PRODS);
  s.sync();
  assert.deepStrictEqual([st.mill.q.length, st.coop.hens.includes(0), st.barn.cows.includes(0), st.barn.sheep.includes(0), at('greenhouse').s.filter(Boolean).length], [a.millSlots(), false, false, false, a.GH_SLOTS]);
  assert.strictEqual(g - st.gold, beds * a.EXO.orchid.seed, 'only the Greenhouse costs gold');
  assert.deepStrictEqual([cost, a.redoGold()], [g - st.gold, 0], 'the price on Restart all is what it spends');
  for (const k of a.PRODS) assert.ok(!((a.prodState(k) || {}).again || {}).ok, `${k} could still start`);
  /* wheat for one round only: the Mill does not take it all */
  st.mill.q = []; st.coop.hens = st.coop.hens.map(() => 0); st.items.wheat = a.FLOUR_WHEAT + a.HEN_FEED;
  const L = a.redoMax(['mill', 'coop']);
  s.sync();
  assert.deepStrictEqual(copy(L.map((r) => r.k)), ['mill', 'coop']);
  assert.deepStrictEqual([st.mill.q.length, st.items.wheat], [1, 0]);
  /* one card alone takes what there is */
  st.mill.q = []; st.items.wheat = a.FLOUR_WHEAT * 2 + 1;
  assert.strictEqual(a.redoMax(['mill']).length, Math.min(2, a.millSlots()));
  s.sync();
  assert.ok(!a.PRODS.includes('compost'), 'compost has no card (Rob, Dec 23)');
});

test('Restart all names the exact gold it will spend, and looking changes nothing', () => {
  const seed = farm().api.EXO.orchid.seed, busy = (n) => [0, 1, 2, 3].map((i) => (i < n ? { k: 'orchid', t: 9e14, m: 1 } : null));
  for (const [gold, beds, want] of [[5000, undefined, 4], [5000, busy(0), 4], [5000, busy(3), 1], [5000, busy(4), 0], [seed * 2 + 5, busy(0), 2], [seed, busy(1), 1], [seed - 1, busy(0), 0]]) {
    const s = farm((st, n, at) => { st.gold = gold; st.last = { greenhouse: 'orchid', bakery: 'bread' }; if (beds) at('greenhouse').s = beds; }), a = s.api, was = JSON.stringify(s.st);
    assert.strictEqual(a.redoGold(), want * seed); assert.strictEqual(JSON.stringify(s.st), was);
    a.redoMax(a.PRODS); s.sync(); assert.strictEqual(gold - s.st.gold, want * seed);
  }
  const s = farm((st) => { st.last = { greenhouse: 'orchid' }; });
  assert.ok(s.do('actRemoveDeco', ...piece(s, 'greenhouse')).ok); assert.strictEqual(s.api.redoGold(), 0, 'stored');
  assert.strictEqual(farm().api.redoGold(), 0, 'nothing planted yet'); assert.strictEqual(postTut().api.redoGold(), 0, 'no Greenhouse');
});

test('a building in storage shows as stored: no collecting, no Make again', () => {
  const s = full();
  assert.ok(s.do('actStoreBuilding', 'mill').ok); assert.ok(s.do('actRemoveDeco', ...piece(s, 'bakery')).ok);
  for (const k of ['mill', 'bakery']) { assert.strictEqual(s.api.prodState(k).away, true); assert.strictEqual(s.do('actProdCollect', k).why, 'stored'); assert.strictEqual(s.do('actRedo', k).why, 'stored'); }
  const t = postTut(); assert.strictEqual(t.api.prodState('mill'), null); assert.strictEqual(t.api.prodState('beehive'), null);
});

test('jobs are listed soonest first with the time of the next one', () => {
  const s = farm((st, n, at) => { at('bakery').q = [{ k: 'pie', s: n, t: n + 9e5 }, { k: 'bread', s: n, t: n + 6e4 }]; Object.assign(at('beehive'), { h: 1, t: n }); }), a = s.api;
  assert.deepStrictEqual(copy(a.prodState('bakery').jobs.map((j) => j[0])), ['bread', 'pie']);
  assert.strictEqual(a.prodState('beehive').jobs[0][1], a.now() + a.hiveMs(piece(s, 'beehive')[0]));
});

test('the dot on the Book button shows exactly while the Book has something to collect', () => {
  const same = (s, on, why) => {
    const a = s.api, before = copy(s.st), got = a.PRODS.map((k) => a.prodReady(k));
    assert.deepStrictEqual(copy(s.st), before, 'looking changes nothing');
    const want = a.PRODS.map((k) => { const p = a.prodState(k); return !!p && !p.away && p.done.length > 0; });
    assert.deepStrictEqual([...got], [...want], why); assert.strictEqual(got.some(Boolean), on, why);
  };
  const s = full(); same(s, true, 'everything is ready');
  for (const k of s.api.PRODS) { assert.ok(s.do('actProdCollect', k).ok, k); assert.strictEqual(s.api.prodReady(k), false, k); }
  same(s, false, 'all collected');
  // each building alone: off while it works, on once its time has passed, also when the game was closed meanwhile
  const soon = {
    mill: (st, t) => { st.mill.q = [t]; }, coop: (st, t) => { st.coop.hens[0] = t; }, barn: (st, t) => { st.barn.cows[0] = t; }, kitch: (st, t) => { st.kitch.q = [{ r: 'jam', e: t }]; },
    bakery: (st, t, at, n) => { at('bakery').q = [{ k: 'bread', s: n, t }]; }, loom: (st, t, at, n) => { at('loom').q = [{ k: 'cloth', s: n, t }]; }, tailor: (st, t, at, n) => { at('tailor').q = [{ k: 'rug', s: n, t }]; },
    beehive: (st, t, at, n) => { Object.assign(at('beehive'), { h: 0, t: n }); }, greenhouse: (st, t, at, n) => { at('greenhouse').s = [{ k: 'cocoa', t: n, m: 1 }, null, null, null]; },
  };
  const idle = (st, n, at) => { st.mill.q = []; st.mill.out = 0; Object.assign(at('beehive'), { h: 0, t: n }); Object.assign(at('tree_apple'), { p: n, f: n }); };
  for (const [k, set] of Object.entries(soon)) {
    const w = farm((st, n, at) => { idle(st, n, at); set(st, n + 6e4, at, n); });
    same(w, false, k + ' still working');
    w.clock.advance(2 * 864e5); assert.strictEqual(w.api.prodReady(k), true, k); same(w, true, k + ' finished');
  }
  // compost and buildings in storage never count
  const c = farm((st, n, at) => { idle(st, n, at); st.mill.out = 5; st.deco.push({ k: 'compost', c: 28, r: 30, ct: 1 }); });
  assert.ok(c.do('actStoreBuilding', 'mill').ok); same(c, false, 'stored mill and compost');
});
