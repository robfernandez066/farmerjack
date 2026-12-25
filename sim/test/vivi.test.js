'use strict';
/* Vivi the painter. Her place uses the game's own Build mode rules; her walk (src/js/09g_vivi.js, with the way finding of 09b_mail.js) and what picture mode
   hides are scene code the simulator does not load, so they run here on stubs: a farm of 20 x 20 tiles with her on 9,9 and the easel on 10,9. */
const test = require('node:test');
const assert = require('node:assert');
const fs = require('fs');
const path = require('path');
const { postTut } = require('./helpers');

const read = (f) => fs.readFileSync(path.join(__dirname, '../../src/js', f), 'utf8');

test('her place: not there before she comes, then two tiles are taken; it moves but never goes into storage', () => {
  const s = postTut(), a = s.api, st = a.G.st; st.tut = 99; st.level = 12; assert.ok(!a.bList().some((b) => b[0] === 'easel'));
  const [c, r] = a.autoSpot('easel', ...a.bCell('easel', ...a.BDEF.easel)); st.viviIn = 1; st.bpos = { ...(st.bpos || {}), easel: a.bAt('easel', c, r) };
  assert.deepStrictEqual([...a.bCell('easel', ...st.bpos.easel)], [c, r]); for (const x of [c, c + 1]) assert.ok(!a.tileFree(x, r, { k: '_v' }));
  const before = JSON.stringify(st); assert.strictEqual(a.actStoreBuilding('easel').why, 'stays'); assert.strictEqual(JSON.stringify(st), before);
  assert.ok(a.actRemoveType('all').ok); assert.deepStrictEqual([...a.bList().map((b) => b[0])], ['easel']); assert.ok(a.actPutBack().ok);
  const to = a.nearTile(c, r + 4, (x, y) => a.bFree('easel', ...a.bAt('easel', x, y))); assert.ok(s.do('actMoveBuilding', 'easel', ...to).ok);
  assert.deepStrictEqual([...a.bCell('easel', ...st.bpos.easel)], [...to]); for (const x of [c, c + 1]) assert.ok(a.tileFree(x, r, { k: '_v' }));
});

function world(o = {}) {
  const w = { walls: new Set(), t: 0 }, inside = (c, r) => c >= 0 && r >= 0 && c < 20 && r < 20;
  class Farm {} class UI {}
  const G = { st: { tut: 99, level: 10, ...(o.st || {}) }, ui: { picOpen() { w.opened = (w.opened || 0) + 1; } }, deco: null }; w.G = G;
  const spr = (x, y, key, f = 0) => { const s = { x, y, alpha: 1, texture: { key }, frame: { name: f } }; ['setScale', 'setOrigin', 'setDepth', 'setInteractive', 'on'].forEach((k) => { s[k] = () => s; });
    s.setAlpha = (a) => { s.alpha = a; return s; }; s.setPosition = (a, b) => { s.x = a; s.y = b; return s; }; s.setFrame = (n) => { s.frame.name = n; return s; }; s.setTexture = (k, n) => { s.texture.key = k; s.frame.name = n; return s; }; s.destroy = () => {}; return s; };
  const env = { Farm, UI, G, T: 16, VIVI_LV: 10, landIn: inside, mailN: () => 0, bCell: (k, x, y) => (k === 'easel' ? [Math.round(x / 16) - 1, Math.floor(y / 16)] : [2, 2]), bAt: (k, c, r) => [(c + 1) * 16, r * 16 + 11], manyTiles: (f) => f(),
    nearTile: () => null, HOME_X: 0, HOME_Y: 0, BDEF: { easel: [160, 155] }, viviOn: () => !!G.st.viviIn, gEv() {}, save() {}, haptic() {}, castShade() {}, autoSpot: () => [9, 9],
    Snd: { tap() {} }, Phaser: { Geom: { Rectangle: class { static Contains() {} } } } };
  new Function(...Object.keys(env), read('09b_mail.js') + read('09g_vivi.js'))(...Object.values(env));
  const free = (c, r) => inside(c, r) && !w.walls.has(`${c},${r}`) && !(G.st.viviIn && r === 9 && (c === 9 || c === 10));
  w.farm = Object.assign(new Farm(), { time: { get now() { return w.t; }, delayedCall: (ms, f) => f() }, sys: { isActive: () => true }, tweens: { add(x) { if (x.onComplete) x.onComplete(); } }, add: { image: spr, ellipse: spr }, fmCR: () => [0, 0], fmTile: free, dashTile: () => [2, 2] });
  w.on = () => w.farm.buildVivi();
  w.redraw = () => { const f = w.farm; f.viviWas = f.vivi; f.vivi = f.viviSpr = f.easelSpr = null; f.buildVivi(); };
  w.run = (ms, each) => { for (let i = 0; i < ms; i += 50) { w.t += 50; if (w.t % 250 === 0) w.farm.viviTick(); w.farm.viviStep(50); assert.ok(!(w.farm.vivi && w.farm.viviSpr)); assert.strictEqual(!!w.farm.viviSpr, !!w.farm.easelSpr); if (each) each(w.farm.vivi); } };
  w.works = () => !w.farm.vivi && !!w.farm.viviSpr;
  return w;
}

test('she comes at level 10, walks in from the edge without a jump, sets up her easel and stays', () => {
  const w = world({ st: { level: 9 } }); w.on(); w.run(10000); assert.ok(!w.G.st.viviIn && !w.farm.vivi);
  w.G.st.level = 10; let first = null, jump = 0, last = null;
  w.run(30000, (v) => { if (!v) return; first = first || { x: v.x, y: v.y, a: v.spr.alpha }; if (last) jump = Math.max(jump, Math.hypot(v.x - last[0], v.y - last[1])); last = [v.x, v.y]; });
  assert.ok(first.a < 0.15 && (first.x < 0 || first.y < 0 || first.x > 320 || first.y > 320), JSON.stringify(first)); assert.ok(jump < 4, `${jump}`);
  assert.ok(w.works()); assert.ok(Math.hypot(w.farm.viviSpr.x - last[0], w.farm.viviSpr.y - last[1]) < 6); w.redraw(); assert.ok(w.works());
});

test('not in the tutorial; fenced in she is there when the farm opens; walled off on her way she still gets to her easel', () => {
  const t = world({ st: { tut: 5 } }); t.on(); t.run(10000); assert.ok(!t.G.st.viviIn);
  const ring = (w) => { for (let c = 7; c <= 12; c++) for (let r = 7; r <= 11; r++) if (c === 7 || c === 12 || r === 7 || r === 11) w.walls.add(`${c},${r}`); };
  const w = world(); ring(w); w.farm.viviT0 = 0; w.run(10000); assert.ok(!w.G.st.viviIn); w.on(); assert.ok(w.G.st.viviIn && w.works());
  const q = world(); q.on(); q.run(5000); assert.ok(q.farm.vivi); ring(q); q.run(20000); assert.ok(q.works());
});

test('a building moved during her walk leaves her where she is', () => {
  const w = world(); w.on(); w.run(5000); const { x, y } = w.farm.vivi; w.redraw(); assert.deepStrictEqual([w.farm.vivi.x, w.farm.vivi.y], [x, y]); w.run(20000); assert.ok(w.works());
});

test('she paints with both strokes, squints and studies her palette; tapped, she frames the view and picture mode opens', () => {
  const w = world({ st: { viviIn: 1 } }), S = new Set(); w.on(); w.run(60000, () => S.add(`${w.farm.viviSpr.texture.key}:${w.farm.viviSpr.frame.name}`));
  assert.deepStrictEqual([...S].sort(), ['viviP53:0', 'viviP53:1', 'viviR53:1', 'viviR53:2']);
  w.farm.viviTap(); assert.strictEqual(`${w.farm.viviSpr.texture.key}:${w.farm.viviSpr.frame.name}`, 'viviR53:0'); assert.strictEqual(w.opened, 1); w.run(3000); assert.ok(!w.farm.viviSpr.pose);
});

test('picture mode hides bubbles and markers, keeps what flies and what stands on the farm, and puts every one back', () => {
  const w = world(), o = (depth, key, f = 0) => ({ depth, cameraFilter: f, texture: key && { key } }), bub = o(0, 'bubble');
  const L = { house: o(200, 'farmhouse23'), night: o(8500), bird: o(9000, 'bird23'), fly: o(9000, 'px'), bubble: o(9001), drop: o(9000, 'pDrop'), layout: o(9001, 'x', 1) };
  Object.assign(w.farm, { cameras: { main: { id: 1 } }, children: { list: Object.values(L) }, vil: { bub }, carp: null, ped: null, mayor: null });
  w.farm.picHide(); w.farm.picHide(); const f = () => Object.fromEntries(Object.entries(L).map(([k, v]) => [k, v.cameraFilter]));
  assert.deepStrictEqual(f(), { house: 0, night: 0, bird: 0, fly: 0, bubble: 1, drop: 1, layout: 1 }); assert.strictEqual(bub.cameraFilter, 1);
  w.farm.picShow(); assert.deepStrictEqual(f(), { house: 0, night: 0, bird: 0, fly: 0, bubble: 0, drop: 0, layout: 1 }); assert.strictEqual(bub.cameraFilter, 0); w.farm.picShow();
});
