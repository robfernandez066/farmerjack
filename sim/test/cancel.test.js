'use strict';
/* Cancel one batch (Rob, Dec 23): everything it cost comes back, a finished one stays, and starting and cancelling gains nothing. */
const test = require('node:test');
const assert = require('node:assert');
const { postTut } = require('./helpers');

const copy = (x) => JSON.parse(JSON.stringify(x));
const PLACES = { bakery: [2, 30], creamery: [8, 30], loom: [14, 30], tailor: [14, 36], greenhouse: [2, 36] };
function farm(set) {
  const s = postTut(), st = s.st;
  Object.assign(st, { level: 28, xp: s.api.xpFor(28), gold: 5000 });
  for (const k of ['mill', 'coop', 'barn', 'kitch']) { st[k].built = true; st[k].first = false; }
  st.barn.sheep = [0, 0]; st.mill.lv = 2;
  for (const [k, [c, r]] of Object.entries(PLACES)) st.deco.push({ k, c, r, ...(k === 'greenhouse' ? {} : { q: [], f1: 1 }) });
  Object.assign(st.items, { wheat: 90, flour: 30, milk: 30, wool: 30, cloth: 30, strawberry: 30 });
  if (set) set(st, (k) => st.deco.find((o) => o.k === k));
  s.sync();
  return s;
}
const piece = (s, k) => s.st.deco.find((o) => o.k === k);
/* [start it, the building, the item, where its end times are] */
const RUN = {
  mill: (s) => [['actBake'], (st) => st.mill.q], kitch: (s) => [['actCook', 'jam'], (st) => st.kitch.q.map((x) => x.e)],
  bakery: (s) => [['actWsMake', piece(s, 'bakery'), 'bread'], () => piece(s, 'bakery').q.map((x) => x.t)], creamery: (s) => [['actWsMake', piece(s, 'creamery'), 'cheese'], () => piece(s, 'creamery').q.map((x) => x.t)],
  loom: (s) => [['actWsMake', piece(s, 'loom'), 'cloth'], () => piece(s, 'loom').q.map((x) => x.t)],
  tailor: (s) => [['actWsMake', piece(s, 'tailor'), 'rug'], () => piece(s, 'tailor').q.map((x) => x.t)],
  greenhouse: (s) => [['actGhPlant', piece(s, 'greenhouse'), 'orchid'], () => piece(s, 'greenhouse').s.map((x) => x && x.t + s.api.ghMs(x.k, x.m))],
  coop: () => [['actFeedCoop'], (st) => st.coop.hens], barn: () => [['actFeedBarn'], (st) => st.barn.cows], sheep: () => [['actFeedBarn'], (st) => st.barn.sheep],
};
const PEN = ['coop', 'barn', 'sheep'];
const wallet = (s) => copy({ items: s.st.items, gold: s.st.gold, xp: s.st.xp, planks: s.st.lum.planks, nails: s.st.nails, stats: s.st.stats, quests: s.st.quests, ach: s.st.ach, spd: s.st.shop.spd, made: s.st.made });
const refused = (s, why, ...args) => { s.sync(); const was = JSON.stringify(s.st), r = s.do('actProdCancel', ...args); assert.deepStrictEqual([r.ok, r.why], [false, why]); assert.ok(JSON.stringify(s.st) === was, 'nothing changed'); };

test('start and cancel: the player has exactly what they had, in every building', () => {
  for (const [k, f] of Object.entries(RUN)) {
    const s = farm(), o = piece(s, k), was = wallet(s), [start, ends] = f(s);
    assert.ok(s.do(...start).ok, k);
    s.clock.advance(5000);
    if (k === 'barn' || k === 'sheep') { ['barn', 'sheep'].forEach((p) => RUN[p](s)[1](s.st).slice().forEach((e, i) => assert.ok(s.do('actProdCancel', p, e, o, i).ok))); }
    else ends(s.st).slice().forEach((e, i) => { if (e) assert.ok(s.do('actProdCancel', k, e, o, i).ok, k); });
    assert.deepStrictEqual(wallet(s), was, k);
    assert.ok(ends(s.st).every((x) => !x), k + ' is empty');
  }
});

test('a finished batch, a batch that is gone and a building in storage are refused with no change', () => {
  for (const [k, f] of Object.entries(RUN)) {
    const s = farm(), o = piece(s, k), [start, ends] = f(s); s.do(...start);
    const e = ends(s.st)[0];
    refused(s, 'none', k, e + 1, o, 0);
    s.clock.advanceTo(e); refused(s, 'done', k, e, o, 0); // it ended while the question was open: still there to collect
    assert.strictEqual(s.api.prodReady(k === 'sheep' ? 'barn' : k), true, k);
  }
  const t = farm(); t.do('actBake'); const e = t.st.mill.q[0];
  assert.ok(t.do('actProdCancel', 'mill', e).ok); refused(t, 'none', 'mill', e);
  t.do('actBake'); assert.ok(t.do('actStoreBuilding', 'mill').ok); refused(t, 'stored', 'mill', t.st.mill.q[0]);
  refused(t, 'unbuilt', 'bakery', t.api.now() + 9e5, { k: 'bakery', q: [] }, 0);
  refused(t, 'unbuilt', 'beehive', t.api.now() + 9e5, undefined, 0);
});

test('batches behind a cancelled one move up and keep their own length', () => {
  for (const k of ['mill', 'kitch', 'bakery']) for (const n of [0, 1, 2]) {
    const s = farm(k === 'kitch' ? (st) => { st.kitch.lv = 2; } : null), o = piece(s, k), [start, ends] = RUN[k](s);
    for (let i = 0; i < 3; i++) assert.ok(s.do(...start).ok, k);
    s.clock.advance(60000);
    const E = ends(s.st).slice(), tn = s.api.now(), len = E.map((e, i) => e - (i ? E[i - 1] : tn));
    assert.ok(s.do('actProdCancel', k, E[n], o).ok);
    const left = len.filter((x, i) => i !== n), F = ends(s.st);
    assert.deepStrictEqual(F.map((e, i) => e - (i ? F[i - 1] : tn)), left, `${k} ${n}`);
    s.clock.advanceTo(F[1]); s.sync(); assert.strictEqual(s.api.prodReady(k), true);
  }
});

test('with a finished loaf waiting, cancelling the next one leaves the loaf', () => {
  const s = farm(), o = piece(s, 'bakery'); for (let i = 0; i < 3; i++) s.do('actWsMake', o, 'bread');
  const E = o.q.map((x) => x.t); s.clock.advanceTo(E[0] + 1000);
  assert.ok(s.do('actProdCancel', 'bakery', E[1], o).ok);
  assert.deepStrictEqual(o.q.map((x) => x.t), [E[0], s.api.now() + E[2] - E[1]]);
  assert.strictEqual(s.do('actWsCollect', o).n, 1);
});

test('the quick first flour and first loaf are not used up by cancelling, and are never given twice', () => {
  const s = farm((st, at) => { st.mill.first = true; delete at('bakery').f1; }), a = s.api, o = piece(s, 'bakery');
  for (let i = 0; i < 2; i++) { s.do('actBake'); assert.strictEqual(s.st.mill.q[0], a.now() + a.FLOUR_FIRST_MS); assert.ok(s.do('actProdCancel', 'mill', s.st.mill.q[0]).ok); }
  for (let i = 0; i < 2; i++) { s.do('actWsMake', o, 'bread'); assert.strictEqual(o.q[0].t, a.now() + a.BAKE_FIRST_MS); assert.ok(s.do('actProdCancel', 'bakery', o.q[0].t, o).ok); }
  s.do('actBake'); s.do('actBake'); s.do('actProdCancel', 'mill', s.st.mill.q[1]); s.do('actBake');
  assert.strictEqual(s.st.mill.q[1] - s.st.mill.q[0], a.millMs(), 'only the batch that was quick frees it');
});

test('after an ad finished the running batch, cancelling the rest gives back their cost only', () => {
  const s = farm(), was = wallet(s); for (let i = 0; i < 3; i++) s.do('actBake');
  assert.ok(s.api.prodSkip('mill')); assert.strictEqual(s.st.mill.out, s.api.FLOUR_N);
  while (s.st.mill.q.length) assert.ok(s.do('actProdCancel', 'mill', s.st.mill.q[0]).ok);
  assert.strictEqual(s.st.items.wheat, was.items.wheat - s.api.FLOUR_WHEAT); assert.strictEqual(s.st.mill.out, s.api.FLOUR_N);
});
