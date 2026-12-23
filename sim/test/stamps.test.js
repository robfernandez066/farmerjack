'use strict';
/* Decor stamps on the order ad (monetization plan, Dec 22): 20 stamps = one decor piece, looks only. */
const test = require('node:test');
const assert = require('node:assert');
const { Simulation } = require('../lib/sim');

const farm = () => { const s = new Simulation({ seed: 1, start: '2027-03-03T17:00:00Z' }); Object.assign(s.st, { tut: 99, level: 15 }); s.st.items.wheat = 999; return s; };
const order = (s, mul) => { s.st.order = { who: 'granny', crop: 'wheat', qty: 1, gold: 10, xp: 1 }; return s.do('actFulfilOrder', mul); };

test('an order gives a stamp only with the ad', () => {
  const s = farm();
  assert.ok(order(s, 1).ok); assert.strictEqual(s.api.stamps(), 0);
  assert.ok(order(s, 2).ok); assert.strictEqual(s.api.stamps(), 1);
});

test('the six pieces come in order, then the player picks; extra stamps start the next card', () => {
  const s = farm(), a = s.api, own = () => ({ ...s.st.festOwn });
  s.st.shop.stamps = 19;
  assert.strictEqual(s.do('actStampCard').why, 'stamps');
  for (const k of a.STAMP_DECO) {
    s.st.shop.stamps = 21;
    assert.strictEqual(s.do('actStampCard', 'stamp_cat').k, k);
    assert.strictEqual(a.stamps(), 1);
  }
  assert.deepStrictEqual(own(), Object.fromEntries([...a.STAMP_DECO].map((k) => [k, 1])));
  s.st.shop.stamps = 20;
  assert.strictEqual(s.do('actStampCard').why, 'pick');
  assert.strictEqual(s.do('actStampCard', 'vane').why, 'pick');
  assert.ok(s.do('actStampCard', 'stamp_birdhouse').ok);
  assert.strictEqual(own().stamp_birdhouse, 2);
});

test('stamp pieces cost nothing, do nothing and can be placed only when earned', () => {
  const s = farm(), a = s.api;
  const at = () => a.nearTile(5, 28, (c, r) => a.tileFree(c, r, a.decoOf('stamp_gnome')));
  assert.strictEqual(s.do('actPlaceDeco', 'stamp_gnome', ...at()).why, 'none');
  s.st.shop.stamps = 20; s.do('actStampCard');
  assert.ok(s.do('actPlaceDeco', 'stamp_gnome', ...at()).ok);
  for (const k of a.STAMP_DECO) { const d = a.decoOf(k); assert.ok(d.fest && !d.cost && !/^flowerbed/.test(k)); }
});
