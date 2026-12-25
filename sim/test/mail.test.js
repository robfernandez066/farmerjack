'use strict';
/* Dash and the mailbox (Rob, Dec 23): a new heart puts a letter in the mailbox, and its gift is paid once, when the letter is opened. */
const test = require('node:test');
const assert = require('node:assert');
const { Simulation } = require('../lib/sim');
const { checkLedger } = require('../lib/ledger');
const { runState } = require('../lib/invariants');

const copy = (x) => JSON.parse(JSON.stringify(x));
const farm = (more) => { const s = new Simulation({ seed: 1, start: '2027-03-03T17:00:00Z', strict: true }); Object.assign(s.st, { tut: 99, level: 15, xp: s.api.xpFor(15) }, more); s.st.items.wheat = 999; s.st.nextOrder = 9e15; return s; };
const order = (s, who) => { s.st.order = { who, crop: 'wheat', qty: 1, gold: 10, xp: 1 }; return s.do('actFulfilOrder'); };

test('the order pays only itself; the gift waits in a letter and is paid once', () => {
  const s = farm({ friend: { baker: 25 } }), a = s.api, g = a.FR_GIFTS.baker[0];
  const gold = s.st.gold, xp = s.st.xp;
  assert.deepStrictEqual(copy(order(s, 'baker').fr.ups), [1]);
  assert.deepStrictEqual([s.st.gold - gold, s.st.xp - xp], [10, 1]);
  assert.deepStrictEqual(copy(s.st.mail), [{ who: 'baker', h: 1 }]);
  const before = copy(s.st), r = s.do('actOpenLetter');
  assert.deepStrictEqual([r.ok, r.who, r.h], [true, 'baker', 1]);
  const kinds = ['items', 'seeds'].flatMap((m) => Object.entries(g[m] || {}).map(([k, n]) => [m, k, n]));
  for (const [m, k, n] of kinds) assert.strictEqual((s.st[m][k] || 0) - (before[m][k] || 0), n, k);
  assert.strictEqual(s.st.gold - before.gold, g.gold || 0);
  assert.strictEqual(s.do('actOpenLetter').why, 'none');
});

test('letters open oldest first, and every gift in the table can be opened', () => {
  const s = farm(), a = s.api, all = a.VILLS.flatMap((v) => a.FR_GIFTS[v.id].map((_, i) => ({ who: v.id, h: i + 1 }))).reverse();
  s.st.friend = Object.fromEntries(a.VILLS.map((v) => [v.id, 400]));
  s.st.mail = copy(all);
  for (const m of all) { const r = s.do('actOpenLetter'); assert.deepStrictEqual([r.who, r.h], [m.who, m.h]); }
  assert.strictEqual(a.mailN(), 0);
});

test('an old farm with hearts gets no letters for gifts it already had', () => {
  const s = farm({ friend: { granny: 100 } });
  s.api.spotsSettle(); s.sync();
  assert.strictEqual(s.do('actOpenLetter').why, 'none');
});

test('the checks catch a letter without its heart, a letter twice, and a gift paid without using the letter up', () => {
  const s = farm({ friend: { baker: 30 } }), a = s.api, bad = (mail) => JSON.stringify(runState({ api: a, st: Object.assign(copy(s.st), { mail }) }));
  assert.match(bad([{ who: 'baker', h: 2 }]), /without its heart/);
  assert.match(bad([{ who: 'baker', h: 1 }, { who: 'baker', h: 1 }]), /twice/);
  s.st.mail = [{ who: 'baker', h: 1 }];
  const prev = copy(s.st), st = copy(s.st);
  assert.match(checkLedger({ api: a, prev, st, step: { rule: 'actOpenLetter', label: 'l', args: [], res: { ok: true }, result: true } }).join(), /still in the mailbox/);
});

/* Goods from friends at max hearts (Rob, Dec 24) */
test('every 400 points past the last heart bring one letter with goods, paid once when it is opened', () => {
  const s = farm({ friend: { granny: 780 } }), a = s.api;
  s.st.mill.built = true;
  assert.strictEqual(order(s, 'granny').fr.gift, undefined, '790 or 795: not yet');
  const { gift } = order(s, 'granny').fr;
  assert.ok(a.canMake(gift.k)); assert.strictEqual(gift.n, a.ITEM(gift.k).sell >= 500 ? 2 : 3);
  assert.deepStrictEqual(copy(s.st.mail), [{ who: 'granny', ...gift }]);
  assert.strictEqual(order(s, 'granny').fr.gift, undefined, 'the next is 400 points on');
  const before = copy(s.st), r = s.do('actOpenLetter');
  assert.deepStrictEqual([r.k, (s.st.items[r.k] || 0) - (before.items[r.k] || 0), s.st.gold, s.st.xp], [gift.k, gift.n, before.gold, before.xp]);
  assert.strictEqual(s.do('actOpenLetter').why, 'none');
  s.st.friend.granny = 1195; assert.ok(order(s, 'granny').fr.gift, 'again at 1200');
});

test('no goods the player cannot make, Greenhouse crops only with a Greenhouse, crops while there is nothing else', () => {
  const s = farm(), a = s.api;
  s.st.kitch.built = false; s.st.mill.built = false;
  assert.ok(a.giftGoods().length && a.giftGoods().every((k) => a.CROPS[k] && a.canMake(k)));
  s.st.deco.push({ k: 'greenhouse', c: 0, r: 0, s: [] });
  assert.ok(Object.keys(a.EXO).every((k) => a.giftGoods().includes(k)));
  s.st.mill.built = true;
  s.st.barn.built = true; s.st.kitch.built = true; s.st.deco.push({ k: 'creamery', c: 0, r: 0 });
  assert.ok(a.giftGoods().includes('cheese'));
  assert.strictEqual(new Set(a.giftGoods()).size, a.giftGoods().length, 'each good once, so all are equally likely');
  for (const k of ['flour', 'egg', 'milk', 'wool', 'wheat']) assert.ok(!a.giftGoods().includes(k), k);
});

test('an old farm with points saved up gets one letter, once, and keeps what counts toward the next', () => {
  const s = farm({ friend: { granny: 1500, kid: 5190, baker: 900 } }), a = s.api;
  a.giftCatchUp(); a.giftCatchUp();
  assert.strictEqual(a.mailN(), 1); assert.strictEqual(s.st.mail[0].who, 'kid');
  s.sync(); assert.ok(order(s, 'kid').fr.gift, '12 x 400 past the last heart');
  const none = farm({ friend: { granny: 799 } }); none.api.giftCatchUp(); assert.strictEqual(none.api.mailN(), 0);
});

test('the checks catch goods from a friend below max hearts and a wrong amount', () => {
  const s = farm({ friend: { baker: 400, kid: 30 } }), a = s.api, bad = (mail) => JSON.stringify(runState({ api: a, st: Object.assign(copy(s.st), { mail }) }));
  assert.match(bad([{ who: 'kid', k: 'jam', n: 3 }]), /not at max hearts/);
  assert.match(bad([{ who: 'baker', k: 'rug', n: 3 }]), /3 rug in a letter/);
});
