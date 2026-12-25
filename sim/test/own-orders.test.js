'use strict';
/* The new villagers order too (Rob, Dec 24): who asks and from when, Dash's mail before his orders, their likes and gifts, and who counts for the old goals.
   Dash's walk to the order stand is scene code (src/js/09b_mail.js), so it runs here on a small stubbed farm, as in dash-walk.test.js. */
const test = require('node:test');
const assert = require('node:assert');
const fs = require('fs');
const path = require('path');
const { postTut } = require('./helpers');

const farm = (level) => { const s = postTut(), a = s.api, st = a.G.st; st.tut = 99; st.level = level; st.order = null; return { s, a, st }; };
const askers = ({ a }, n = 400) => { const c = {}; for (let i = 0; i < n; i++) { const w = a.makeOrder().who; c[w] = (c[w] || 0) + 1; } return c; };

test('each orders from their level on, about as often as the others, and never twice running', () => {
  assert.deepStrictEqual(Object.keys(askers(farm(4))).sort(), ['florist', 'grandpa', 'granny', 'kid']);
  assert.ok(!askers(farm(5)).dash && askers(farm(5)).tatters);
  const f = farm(6), c = askers(f, 1400), L = f.a.VILLS.filter(f.a.vOn); assert.strictEqual(L.length, 7);
  for (const v of L) assert.ok(c[v.id] > 140 && c[v.id] < 260, `${v.id} ${c[v.id]}`);
  let last = null; for (let i = 0; i < 200; i++) { const w = f.a.makeOrder().who; assert.notStrictEqual(w, last); last = w; }
  assert.strictEqual(f.a.VILLS.find((v) => v.id === 'tatters').lv, f.a.SEASON_UNLOCK); // he arrives with the weather
  assert.ok(!askers(farm(9)).vivi && askers(farm(10)).vivi); assert.strictEqual(f.a.VILLS.find((v) => v.id === 'vivi').lv, f.a.VIVI_LV);
});

test('Lark orders once he has come; the simulated farm, where nobody arrives, has him from its second season', () => {
  const f = farm(12), lark = f.a.VILLS.find((v) => v.id === 'lark'), d = f.a.dayIdx(); delete f.st.larkIn;
  f.st.sd0 = d - f.a.SEASON_DAYS + 1; assert.ok(!f.a.vOn(lark)); f.st.sd0 = d - f.a.SEASON_DAYS; assert.ok(f.a.vOn(lark) && askers(f).lark);
  f.st.heard = ['spring']; assert.ok(!f.a.vOn(lark), 'a year later in the game, but he has not come yet');
  f.st.sd0 = d; f.st.larkIn = 1; assert.ok(f.a.vOn(lark)); f.st.level = 4; assert.ok(!f.a.vOn(lark));
});

test('Quill orders while the Museum is on the farm, and not while it is in storage', () => {
  const f = farm(24), quill = f.a.VILLS.find((v) => v.id === 'quill'); assert.ok(!f.a.vOn(quill) && !askers(f).quill);
  const o = { k: 'museum', c: 0, r: 0 }; f.st.deco.push(o); assert.ok(f.a.vOn(quill) && askers(f).quill);
  f.st.deco = f.st.deco.filter((x) => x !== o); assert.ok(!f.a.vOn(quill));
});

test('Dash does not order while a letter waits', () => {
  const f = farm(12); f.st.friend = { granny: 30 }; f.st.mail = [{ who: 'granny', h: 1 }]; assert.ok(!askers(f).dash);
  f.st.mail = []; assert.ok(askers(f).dash);
});

test('likes and gifts name real things, five gifts each, and they order for normal amounts and pay', () => {
  const { a } = farm(12);
  for (const v of a.VILLS) { assert.strictEqual(a.FR_GIFTS[v.id].length, 5, v.id); assert.ok(a.FR_THANKS[v.id], v.id); for (const k of v.likes) assert.ok(a.ITEM(k), `${v.id} ${k}`);
    for (const g of a.FR_GIFTS[v.id]) { assert.ok(g.t); Object.keys(g.seeds || {}).forEach((k) => assert.ok(a.CROPS[k], k)); Object.keys(g.items || {}).forEach((k) => assert.ok(a.ITEM(k), k)); } }
  for (const v of a.VILLS.filter((x) => x.own)) assert.deepStrictEqual([v.qty, v.gold, v.xp], [undefined, undefined, undefined], v.id);
});

test('a filled order earns hearts and a letter, but not the Best Friends achievement or a line in the Book', () => {
  const { s, a, st } = farm(12); st.items.wheat = 99; st.nextOrder = 9e15; st.friend = { dash: 395, tatters: 400 };
  st.order = { who: 'dash', crop: 'wheat', qty: 1, gold: 10, xp: 1 }; assert.ok(s.do('actFulfilOrder').ok);
  assert.strictEqual(a.hearts('dash'), 5); assert.strictEqual(st.mail[0].who, 'dash'); assert.strictEqual(a.achVal('friends'), 0);
  assert.strictEqual(a.RIB.find((r) => r.id === 'friends').l().length, 5);
  st.friend.granny = 400; assert.strictEqual(a.achVal('friends'), 1);
});

/* ---- 20 x 20 tiles; the farmhouse at 10,9 (he waits for mail at 9,10), the stand's front row at 14,5 and 15,5 ---- */
function world() {
  const w = { mail: 0, t: 0, walls: new Set(['14,4', '15,4', '14,5', '15,5']), gone: 0, vil: null };
  class Farm {} class UI {}
  const G = { st: { order: null }, ui: {} }; w.G = G;
  const env = { Farm, UI, G, T: 16, landIn: (c, r) => c >= 0 && r >= 0 && c < 20 && r < 20, mailN: () => w.mail, bCell: () => [10, 9], bTiles: () => [14, 4, 15, 5], manyTiles: (f) => f(), nearTile: () => null, HOME_X: 0, HOME_Y: 0, STAND_X: 240, STAND_Y: 78,
    artTop: () => 50, BUB_GAP: 1, Snd: { mail() {}, villager() {} }, haptic() {} };
  G.ev = { emit() {} };
  const read = (f) => fs.readFileSync(path.join(__dirname, '../../src/js', f), 'utf8');
  new Function(...Object.keys(env), read('09b_mail.js') + read('09e_own_orders.js'))(...Object.values(env));
  const bub = () => ({ setPosition(x, y) { this.x = x; this.y = y; }, destroy() {} });
  w.farm = Object.assign(new Farm(), { time: { get now() { return w.t; }, delayedCall() {} }, tweens: { killTweensOf() {} }, mailSpr: {}, mailCnt: 0, mailRt: 0, mailLook() {}, breathe() {}, standLook() {}, standSpr: { active: true }, emHeart: { explode() {} },
    fmTile: (c, r) => env.landIn(c, r) && !w.walls.has(`${c},${r}`), popBub: (x, y) => Object.assign(bub(), { x, y }),
    add: { container: () => ({ scene: 1, setPosition(x, y) { this.x = x; this.y = y; }, once() {}, destroy() { this.scene = null; } }), image: () => ({ setOrigin() {} }) },
    dashMake(x, y) { const spr = { texture: { key: 'dash48' }, setTexture(k) { this.texture.key = k; }, setFrame() {}, setScale() {} };
      const v = { x, y, alpha: 1, scene: 1, spr, dir: 0, rest: 0, ft: 0, setAlpha(a) { v.alpha = a; }, setDepth() {}, setPosition(a, b) { v.x = a; v.y = b; }, destroy() { v.scene = null; w.gone++; } }; return (this.dash = v); } });
  w.ask = (instant) => { G.st.order = { who: 'dash' }; w.farm.ownOrder(G.st.order, instant); };
  w.done = () => { G.st.order = null; w.farm.ownLeave(); };
  w.run = (ms) => { for (let i = 0; i < ms; i += 50) { w.t += 50; if ((w.t + (w.off || 0)) % 500 === 0) w.farm.mailTick(); w.farm.dashStep(50); w.farm.ownStep(); } };
  w.at = () => { const d = w.farm.dash; return d && [d.x, d.y, d.dir]; };
  return w;
}

test('Dash walks to the middle of the order stand, the bubble shows once he is there, and he leaves afterwards', () => {
  const w = world(); w.ask(); w.run(2000); assert.ok(w.at() && !w.farm.vil.ready && !w.farm.vil.bub, 'on his way: no bubble yet');
  w.run(8000); assert.deepStrictEqual(w.at(), [240, 91, 0]); assert.ok(w.farm.vil.ready && w.farm.vil.atStand && w.farm.vil.bub.y === 49);
  w.done(); w.run(12000); assert.ok(!w.at() && w.gone === 1);
});

test('his own heart letter: from the stand he goes straight to the mailbox, and back for the next order', () => {
  const w = world(); w.ask(); w.run(10000); w.mail = 1; w.done(); w.run(8000); assert.deepStrictEqual(w.at(), [152, 171, 0]); assert.strictEqual(w.gone, 0);
  w.mail = 0; w.run(2500); w.ask(); w.run(9000); assert.deepStrictEqual(w.at(), [240, 91, 0]); assert.strictEqual(w.gone, 0);
});

test('an order while he fades out between the trees: he finishes leaving and comes in anew, never stuck and never popping to full', () => {
  let faded = 0;
  // the farm ticks every half second: the ticks are shifted, so that one falls on every point of the fade
  for (let phase = 0; phase < 500; phase += 50) for (let wait = 0; wait < 4000; wait += 50) {
    const w = world(); w.mail = 1; w.run(10000); w.mail = 0; w.run(1500 + wait); const d = w.farm.dash; if (!d || d.alpha === 1) continue;
    faded++; w.off = phase; w.ask(); let a = d.alpha;
    for (let i = 0; i < 20 && w.farm.dash === d; i++) { w.run(50); if (w.farm.dash === d) { assert.ok(d.alpha <= a, `${wait}: ${a} to ${d.alpha}`); a = d.alpha; } }
    assert.strictEqual(w.gone, 1); w.run(12000); assert.deepStrictEqual(w.at(), [240, 91, 0]);
  }
  assert.ok(faded > 2, `${faded}`);
});

test('fenced off from the stand: the order can still be opened there', () => {
  const w = world(); for (const k of ['13,5', '16,5', '14,6', '15,6']) w.walls.add(k);
  w.ask(); w.run(3000); assert.ok(!w.at() && w.farm.vil.ready && w.farm.vil.atStand);
  w.done(); assert.strictEqual(w.farm.vil, null); w.run(3000); assert.ok(!w.at());
});

test('the farm opens with his order waiting: he is there already', () => {
  const w = world(); w.ask(true); w.farm.buildMail(); w.run(50); assert.deepStrictEqual(w.at(), [240, 91, 0]); assert.ok(w.farm.vil.ready);
});
