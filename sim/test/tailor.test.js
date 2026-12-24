'use strict';
/* The wool chain in two steps (Rob, Dec 23): sheep -> Loom (cloth) -> Tailor (sweaters, rugs), and the one-time step for farms whose Loom still made everything. */
const test = require('node:test');
const assert = require('node:assert');
const { postTut } = require('./helpers');

const MIN = 60000, copy = (x) => JSON.parse(JSON.stringify(x));
function farm(set) {
  const s = postTut(), st = s.st;
  Object.assign(st, { level: 28, xp: s.api.xpFor(28), gold: 5000 });
  st.barn.built = true; st.barn.first = false; st.barn.sheep = [0, 0];
  if (set) set(st, s);
  s.sync();
  return s;
}
const piece = (s, k) => s.st.deco.find((o) => o.k === k), stored = (s, k) => (s.st.store || []).find((o) => o.k === k);
const place = (s, k) => { const [c, r] = s.api.autoSpot(k, 18, 26), x = s.do('actPlaceDeco', k, c - 1, r); assert.ok(x.ok, `${k} ${x.why}`); return piece(s, k); };
/* a farm as it was before the Tailor: its Loom has no version yet */
const oldFarm = (q, more = {}) => farm((st, s) => {
  const n = s.api.now(), [c, r] = s.api.autoSpot('loom', 18, 26);
  st.deco.push({ k: 'loom', c: c - 1, r, lv: 1, q: q.map(([k, a, b]) => ({ k, s: n + a * MIN, t: n + b * MIN })) });
  Object.assign(st.items, { wool: 5, cloth: 2, sweater: 1, rug: 3 });
  Object.assign(st, more);
});

test('the numbers Rob gets to see: every one of them comes from WOOL', () => {
  const a = farm().api, row = (k, R) => [R[k].need, R[k].ms / MIN, a.GOODS[k].sell, a.GOODS[k].xp];
  assert.deepStrictEqual(copy([a.WOOL_N, a.WOOL_MS / MIN, a.SHEEP_FEED, a.GOODS.wool.sell]), [2, 20, 4, 70]);
  assert.deepStrictEqual(copy([Object.keys(a.LOOM_R), row('cloth', a.LOOM_R)]), [['cloth'], [{ wool: 4 }, 20, 340, 40]]);
  assert.deepStrictEqual(copy([Object.keys(a.TAILOR_R), row('sweater', a.TAILOR_R), row('rug', a.TAILOR_R)]), [['sweater', 'rug'], [{ cloth: 2 }, 30, 840, 65], [{ cloth: 3 }, 45, 1360, 140]]);
});

test('from sheep to rug: the Tailor opens with the first cloth, sews cloth only, and has the slots and speed of the Loom', () => {
  const s = farm((st) => { st.items.wheat = 100; st.items.wool = 0; }), a = s.api, tn = a.now();
  assert.ok(!a.chainOpen('tailor')); assert.strictEqual(s.do('actPlaceDeco', 'tailor', 18, 26).why, 'locked', 'not without a Loom');
  assert.ok(s.do('actFeedBarn').ok); s.clock.advance(20 * MIN); assert.strictEqual(s.do('actCollectMilk').wool, 4);
  const loom = place(s, 'loom'); assert.ok(!a.canMake('rug') && a.canMake('cloth'));
  assert.strictEqual(s.do('actWsMake', loom, 'sweater').ok, false, 'the Loom only makes cloth');
  assert.ok(s.do('actWsMake', loom, 'cloth').ok); s.clock.advance(20 * MIN); assert.ok(s.do('actWsCollect', loom).ok);
  assert.ok(a.chainOpen('tailor')); assert.strictEqual(a.decoCost(a.decoOf('tailor')), 0);
  const t = place(s, 'tailor'); assert.ok(a.canMake('rug') && a.canMake('sweater'));
  s.st.items.cloth = 20; s.sync();
  assert.strictEqual(s.do('actWsMake', t, 'cloth').ok, false);
  assert.strictEqual(s.do('actUpgrade', 'deco', t).why, 'unknown', 'no levels of its own');
  for (const lv of [0, 1, 2, 3]) {
    loom.lv = lv; t.q = []; s.sync(); assert.deepStrictEqual(copy(a.wsUp(t)), copy(a.WS_UP[lv]));
    for (let i = 0; i < a.WS_UP[lv].slots; i++) assert.ok(s.do('actWsMake', t, 'sweater').ok);
    assert.strictEqual(s.do('actWsMake', t, 'sweater').ok, false); assert.strictEqual(t.q[0].t - a.now(), Math.round(30 * MIN * a.WS_UP[lv].mul));
    s.st.items.cloth = 20; s.sync();
  }
  // while Build mode holds the Loom, the Tailor keeps its slots
  assert.ok(s.do('actRemoveDeco', loom).ok); assert.strictEqual(a.wsUp(t).slots, 4);
  assert.ok(a.now() > tn);
});

test('orders ask for fewer wool goods: cloth x 3/4, sweaters x 5/8, rugs x 1/2, never none', () => {
  const s = farm(), a = s.api, V = a.VILLS;
  for (const [k, f] of [['cloth', 3 / 4], ['sweater', 5 / 8], ['rug', 1 / 2], ['cheese', 1]]) for (const v of V) for (const r of [0, 0.999]) {
    const L = Math.max(0, s.st.level - 1), full = Math.max(1, Math.round((1 + Math.floor(r * 2)) * (v.qty || 1) * (1 + 0.6 * (1 - Math.exp(-L / 12)))));
    const rng = a.G.rng; a.G.rng = () => r; const l = a.orderLine(k, v, 1, 1); a.G.rng = rng;
    assert.strictEqual(l.qty, Math.max(1, Math.round(full * f)), `${v.id} ${k}`);
    assert.strictEqual(l.gold, l.qty * a.GOODS[k].sell * a.BREAD_ORDER_MUL);
  }
});

/* every good on the farm, wherever it is, so nothing is lost or doubled */
const goods = (s) => { const o = {}, add = (k) => { o[k] = (o[k] || 0) + 1; }; for (const k of ['wool', 'cloth', 'sweater', 'rug']) for (let i = 0; i < s.st.items[k]; i++) add(k); for (const p of [...s.st.deco, ...(s.st.store || [])]) if (['loom', 'tailor'].includes(p.k)) (p.q || []).forEach((x) => add(x.k)); return o; };

test('old farm, full Loom: a sweater to collect, a rug on the way, cloth behind it. All keep their times', () => {
  const s = oldFarm([['sweater', -30, -5], ['rug', -5, 15], ['cloth', 15, 25]], { last: { loom: 'rug', bakery: 'bread' }, order: null }), a = s.api, was = goods(s), items = copy(s.st.items), q = copy(piece(s, 'loom').q);
  assert.strictEqual(a.tailorMigrate(), true);
  const l = piece(s, 'loom'), t = piece(s, 'tailor');
  assert.deepStrictEqual(goods(s), was); assert.deepStrictEqual(copy(s.st.items), items);
  assert.deepStrictEqual(copy(t.q).map(({ k, s: b, t: e }) => [k, b, e]), [q[0], q[1]].map((x) => [x.k, x.s, x.t])); assert.deepStrictEqual(copy(l.q).map((x) => [x.k, x.t]), [['cloth', q[2].t]]);
  assert.deepStrictEqual(copy(s.st.last), { loom: 'cloth', tailor: 'rug', bakery: 'bread' });
  assert.ok(Math.max(Math.abs(t.c - l.c), Math.abs(t.r - l.r)) <= 6, 'close by');
  s.sync(); assert.strictEqual(a.prodReady('tailor'), true); assert.deepStrictEqual(copy(s.do('actProdCollect', 'tailor').got), [['sweater', 1]]);
  s.clock.advance(15 * MIN); assert.deepStrictEqual(copy(s.do('actWsCollect', t).got), ['rug']);
  s.clock.advance(10 * MIN); assert.deepStrictEqual(copy(s.do('actWsCollect', l).got), ['cloth']);
  // once: not again at the next start, nor after a farm code (the save as text)
  const now = JSON.stringify(s.st); assert.strictEqual(a.tailorMigrate(), false); assert.strictEqual(JSON.stringify(s.st), now);
  s.st.deco.splice(s.st.deco.indexOf(t), 1); assert.strictEqual(a.tailorMigrate(), false);
});

test('no room, or the Loom in storage: the Tailor waits in storage with its batches, and nothing makes the player place it', () => {
  const paved = oldFarm([['sweater', -5, 10]]), a = paved.api;
  for (let c = -12; c <= 47; c++) for (let r = -12; r <= 51; r++) paved.st.deco.push({ k: 'path_dirt', c, r });
  const away = oldFarm([['sweater', -5, 10]]);
  { const l = piece(away, 'loom'); assert.ok(away.do('actRemoveDeco', l).ok); }
  for (const s of [paved, away]) {
    const n0 = s.api.mustN(); assert.strictEqual(s.api.tailorMigrate(), true); assert.ok(!piece(s, 'tailor'));
    const t = stored(s, 'tailor'); assert.strictEqual(t.q.length, 1); assert.strictEqual(s.api.mustN(), n0, 'Build mode still closes');
    assert.ok(s.api.chainOpen('tailor')); assert.strictEqual(s.api.prodState('tailor').away, true); assert.strictEqual(s.api.prodReady('tailor'), false);
  }
  assert.ok(away.do('actPutBack').ok); assert.ok(piece(away, 'loom'));
  away.sync(); const [c, r] = away.api.autoSpot('tailor', 18, 26); assert.ok(away.do('actPlaceDeco', 'tailor', c - 1, r).ok);
  away.clock.advance(15 * MIN); assert.deepStrictEqual(copy(away.do('actWsCollect', piece(away, 'tailor')).got), ['sweater']);
  assert.ok(a);
});

test('farms without a Loom, and Looms built from now on, get nothing by themselves', () => {
  const s = farm((st) => { st.items.wool = 9; st.made = { wool: 1 }; }), a = s.api; assert.strictEqual(a.tailorMigrate(), false);
  place(s, 'loom'); assert.strictEqual(a.tailorMigrate(), false); assert.ok(!piece(s, 'tailor'));
});

test('a Loom that never ran, and one without a queue, also get their Tailor', () => {
  for (const q of [[], undefined]) { const s = oldFarm([]); if (!q) delete piece(s, 'loom').q; assert.strictEqual(s.api.tailorMigrate(), true); assert.deepStrictEqual(copy(piece(s, 'tailor').q), []); s.sync(); }
});

test('Restart all fills both buildings from what they have', () => {
  const s = farm((st) => { Object.assign(st.items, { wool: 9, cloth: 5, wheat: 0 }); st.last = { loom: 'cloth', tailor: 'sweater' }; }); place(s, 'loom'); place(s, 'tailor');
  const L = s.api.redoMax(['loom', 'tailor']); s.sync();
  assert.deepStrictEqual([L.length, piece(s, 'loom').q.length, piece(s, 'tailor').q.length, s.st.items.wool, s.st.items.cloth], [4, 2, 2, 1, 1]);
});

test('cancelling a batch from before the change gives back what it cost then, a new one what it costs now', () => {
  const s = oldFarm([['sweater', -5, 10], ['cloth', 10, 20]]), a = s.api; a.tailorMigrate(); s.sync();
  const l = piece(s, 'loom'), t = piece(s, 'tailor'), was = copy(s.st.items), diff = () => Object.fromEntries(Object.keys(was).map((k) => [k, s.st.items[k] - was[k]]).filter((x) => x[1]));
  assert.ok(s.do('actProdCancel', 'tailor', t.q[0].t, t).ok); assert.deepStrictEqual(diff(), { wool: 2, cloth: 1 });
  assert.ok(s.do('actProdCancel', 'loom', l.q[0].t, l).ok); assert.deepStrictEqual(diff(), { wool: 5, cloth: 1 });
  assert.ok(s.do('actWsMake', l, 'cloth').ok); assert.ok(s.do('actProdCancel', 'loom', l.q[0].t, l).ok); assert.deepStrictEqual(diff(), { wool: 5, cloth: 1 });
});
