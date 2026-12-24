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
  assert.ok(!a.mailOn());
  const gold = s.st.gold, xp = s.st.xp;
  assert.deepStrictEqual(copy(order(s, 'baker').fr.ups), [1]);
  assert.deepStrictEqual([s.st.gold - gold, s.st.xp - xp], [10, 1]);
  assert.deepStrictEqual(copy(s.st.mail), [{ who: 'baker', h: 1 }]);
  assert.ok(a.mailOn() && s.st.bpos.mail, 'the first heart brings the mailbox');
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

test('an old farm with hearts gets an empty mailbox and no letters for gifts it already had', () => {
  const s = farm({ friend: { granny: 100 } });
  s.api.spotsSettle(); s.sync();
  assert.ok(s.st.bpos.mail);
  assert.strictEqual(s.do('actOpenLetter').why, 'none');
});

test('the mailbox moves but is never stored, and nothing is built on its two tiles', () => {
  const s = farm({ friend: { granny: 100 }, grass: 1 }), a = s.api, at = () => copy(a.bCell('mail', ...a.bList().find(([k]) => k === 'mail').slice(1)));
  a.spotsSettle(); s.sync();
  assert.strictEqual(s.do('actStoreBuilding', 'mail').why, 'fixed');
  const spot = a.nearTile(9, 22, (c, r) => [0, -1].every((d) => a.tileFree(c + d, r, a.decoOf('fence_h'))));
  assert.ok(s.do('actMoveBuilding', 'mail', ...spot).ok);
  assert.deepStrictEqual(at(), copy(spot));
  for (const dc of [0, -1]) assert.strictEqual(s.do('actPlaceDeco', 'fence_h', spot[0] + dc, spot[1]).why, 'blocked');
});

test('the checks catch a letter without its heart, a letter twice, and a gift paid without using the letter up', () => {
  const s = farm({ friend: { baker: 30 } }), a = s.api, bad = (mail) => JSON.stringify(runState({ api: a, st: Object.assign(copy(s.st), { mail }) }));
  assert.match(bad([{ who: 'baker', h: 2 }]), /without its heart/);
  assert.match(bad([{ who: 'baker', h: 1 }, { who: 'baker', h: 1 }]), /twice/);
  s.st.mail = [{ who: 'baker', h: 1 }];
  const prev = copy(s.st), st = copy(s.st);
  assert.match(checkLedger({ api: a, prev, st, step: { rule: 'actOpenLetter', label: 'l', args: [], res: { ok: true }, result: true } }).join(), /still in the mailbox/);
});

test('the mailbox gives way: a stand where it would go keeps its place, also before the mailbox was ever placed', () => {
  for (const c of [11, 12, 13]) {
    const s = farm({ grass: 1 }), a = s.api;
    s.st.bpos = { ...(s.st.bpos || {}), stand: copy(a.bAt('stand', c, 15)) };
    a.applyBpos(); a.spotsSettle();
    const stand = copy(s.st.bpos.stand);
    s.st.friend = { granny: 100 }; // the first heart
    a.applyBpos(); a.spotsSettle();
    assert.deepStrictEqual(copy(s.st.bpos.stand), stand, `stand at ${c}`);
    const at = a.bCell('mail', ...s.st.bpos.mail), t = a.bTiles('mail', ...s.st.bpos.mail), u = a.bTiles('stand', ...stand);
    assert.ok(t[2] < u[0] || t[0] > u[2] || t[3] < u[1] || t[1] > u[3], `mailbox at ${at} overlaps the stand`);
  }
});
