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
