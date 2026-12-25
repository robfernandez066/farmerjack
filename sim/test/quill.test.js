'use strict';
/* Quill the keeper of records. His walks (src/js/09f_quill.js, with the way finding of 09b_mail.js) are scene code the simulator does not load, so they run here on stubs:
   a farm of 20 x 20 tiles with the Museum on 8..10,8, so his place is 9,9. */
const test = require('node:test');
const assert = require('node:assert');
const fs = require('fs');
const path = require('path');

const read = (f) => fs.readFileSync(path.join(__dirname, '../../src/js', f), 'utf8');

function world(o = {}) {
  const own = {}, w = { walls: new Set(), t: 0, own, ...o }, inside = (c, r) => c >= 0 && r >= 0 && c < 20 && r < 20;
  class Farm {} class UI {}
  const G = { st: { tut: 99, level: 13, deco: [{ k: 'museum', c: 8, r: 8 }], ...(o.st || {}) }, ui: {}, deco: null }; w.G = G;
  const spr = () => { const s = { alpha: 1, frame: { name: 0 }, texture: { key: '' } }; ['setScale', 'setOrigin', 'setDepth', 'setInteractive'].forEach((k) => { s[k] = () => s; }); s.on = (e, f) => { s.tap = f; return s; };
    s.setAlpha = (a) => { s.alpha = a; return s; }; s.setPosition = (x, y) => { s.x = x; s.y = y; return s; }; s.setFrame = (n) => { s.frame.name = n; return s; }; s.setTexture = (k, n) => { s.texture.key = k; s.frame.name = n; return s; }; s.destroy = () => {}; return s; };
  const env = { Farm, UI, G, T: 16, landIn: inside, mailN: () => 0, bCell: () => [2, 2], manyTiles: (f) => f(), HOME_X: 0, HOME_Y: 0, hasMuseum: () => G.st.deco.some((d) => d.k === 'museum'), gIs: () => false, gEv: (e) => { w.ev = e; }, save() {}, haptic() {},
    nearTile: (c, r, ok, max) => { for (let d = 0; d < max; d++) for (let y = -d; y <= d; y++) for (let x = -d; x <= d; x++) if (Math.max(Math.abs(x), Math.abs(y)) === d && ok(c + x, r + y)) return [c + x, r + y]; return null; },
    OWN_SPOT: { quill: own }, Snd: { tap() {}, chime() {} }, Phaser: { Geom: { Rectangle: class { static Contains() {} } } } };
  new Function(...Object.keys(env), read('09b_mail.js') + read('09f_quill.js'))(...Object.values(env));
  const solid = (c, r) => w.walls.has(`${c},${r}`) || G.st.deco.some((d) => r === d.r && c >= d.c && c < d.c + 3);
  const F = w.farm = Object.assign(new Farm(), { vSpots: {}, time: { get now() { return w.t; } }, tweens: { killTweensOf() {}, add(x) { if (x.onComplete) x.onComplete(); } }, add: { image: spr, ellipse: spr }, breathe() {}, sys: { isActive: () => true }, fmCR: () => [0, 0],
    fmTile: (c, r) => inside(c, r) && !solid(c, r) && !Object.values(F.vSpots).some((s) => s.c === c && s.r === r), fmRest: (c, r) => F.fmTile(c, r), dashTile: () => [2, 2] });
  w.on = () => F.buildQuill();
  w.redraw = () => { F.quillWas = F.quill; F.quill = null; F.vSpots = {}; F.buildQuill(); };
  w.run = (ms, each) => { for (let i = 0; i < ms; i += 50) { w.t += 50; if (w.t % 250 === 0) F.quillTick(); F.quillStep(50); if (each) each(F.quill); } };
  w.at = () => F.quill && F.quillCell(F.quill).join();
  w.jump = (ms) => { let last = null, most = 0; w.run(ms, (v) => { if (v && last && last[2] === v) most = Math.max(most, Math.hypot(v.x - last[0], v.y - last[1])); last = v && [v.x, v.y, v]; }); return most; };
  return w;
}

test('no Museum or still in the tutorial: nobody comes', () => {
  for (const st of [{ deco: [] }, { tut: 5 }]) { const w = world({ st }); w.on(); w.run(10000); assert.ok(!w.farm.quill && !w.G.st.quillIn); }
});

test('the first time he walks in from the edge of the land; after that the farm opens with him there', () => {
  const w = world(); w.on(); assert.ok(!w.farm.quill); let first = null;
  w.run(5000, (v) => { if (v && !first) first = { x: v.x, y: v.y, a: v.spr.alpha }; });
  assert.ok(first.a < 0.2 && (first.x < 0 || first.y < 0 || first.x > 320 || first.y > 320), JSON.stringify(first)); assert.ok(w.jump(1000) < 3);
  let home = false; w.run(25000, (v) => { if (v.mode === 'idle' && !home) { home = true; assert.strictEqual(w.at(), '9,9'); assert.strictEqual(v.spr.alpha, 1); } }); assert.ok(home && w.G.st.quillIn);
  w.farm.quillOpen(); assert.strictEqual(w.at(), '9,9'); assert.ok(w.farm.quillReady());
});

test('he walks a few steps around it and always comes back, uses both idle poses, and never stands on anything', () => {
  const w = world({ st: { quillIn: 1 } }), spots = new Set(), poses = new Set(); w.on(); let away = 0, back = 0, last = '9,9';
  w.run(300000, (v) => { const [c, r] = w.at().split(',').map(Number); assert.ok(!(r === 8 && c >= 8 && c <= 10)); assert.ok(Math.abs(c - 9) + Math.abs(r - 9) <= 9, w.at());
    if (v.pose) poses.add(v.spr.frame.name); if (!v.path.length && w.farm.vSpots.quill) { assert.strictEqual(Object.values(w.farm.vSpots.quill).slice(0, 2).join(), w.at()); spots.add(w.at()); if (w.at() !== last) { if (w.at() === '9,9') back++; else away++; last = w.at(); } } });
  assert.ok(spots.size > 3 && away > 3 && Math.abs(away - back) <= 1, `${spots.size} ${away} ${back}`); assert.deepStrictEqual([...poses].sort(), [0, 1]);
});

test('with an order of his own open, or in Build mode, he stays where he is', () => {
  for (const set of [(w) => { w.farm.vil = { own: w.own }; }, (w) => { w.G.deco = {}; }]) { const w = world({ st: { quillIn: 1 } }); w.on(); set(w); w.run(60000, () => assert.strictEqual(w.at(), '9,9')); }
});

test('the Museum is moved: he walks over; something on his tile: he steps aside', () => {
  const w = world({ st: { quillIn: 1 } }); w.on(); w.run(3000); Object.assign(w.G.st.deco[0], { c: 2, r: 14 }); assert.ok(w.jump(30000) < 3); assert.strictEqual(w.farm.quill.home.c, 3); assert.strictEqual(w.farm.quill.home.r, 15);
  w.farm.quillOpen(); w.walls.add('3,15'); w.run(8000); assert.notStrictEqual(w.at(), '3,15'); assert.notDeepStrictEqual([w.farm.quill.home.c, w.farm.quill.home.r], [3, 15]);
});

test('the Museum is moved while his order is open or Build is: he sets off within seconds, and at once when it covers him', () => {
  const sets = [(w) => { w.farm.vil = { own: w.own }; }, (w) => { w.G.deco = {}; }];
  for (const set of sets) for (let i = 0; i < 12; i++) {
    const w = world({ st: { quillIn: 1 } }); w.on(); set(w); w.run(3000 + i * 700); Object.assign(w.G.st.deco[0], { c: 2, r: 14 }); let t = 0; while (!w.farm.quill.path.length && t < 60000) { w.run(50); t += 50; } assert.ok(t <= 5200, `${t}`);
    const q = world({ st: { quillIn: 1 } }); q.on(); set(q); q.run(3000 + i * 700); q.walls.add('9,9'); t = 0; while (!q.farm.quill.path.length && t < 60000) { q.run(50); t += 50; } assert.ok(t <= 1500, `covered ${t}`);
  }
});

test('the Museum goes into storage: he walks off the land; placed again, he walks back in', () => {
  const w = world({ st: { quillIn: 1 } }); w.on(); w.run(3000); const d = w.G.st.deco; w.G.st.deco = []; let a = 1; w.run(40000, (v) => { if (v) a = v.spr.alpha; }); assert.ok(!w.farm.quill && a < 0.3, `${a}`); assert.ok(!w.farm.vSpots.quill);
  w.G.st.deco = d; w.run(250); assert.ok(w.farm.quill && w.farm.quill.spr.alpha < 0.5); w.run(30000); assert.ok(w.farm.quill.mode === 'idle');
  w.G.st.deco = []; w.run(1500); assert.strictEqual(w.farm.quill.mode, 'out'); w.G.st.deco = d; assert.ok(w.jump(30000) < 3); assert.strictEqual(w.farm.quill.mode, 'idle');
});

test('Build mode puts the Museum away and back, with the farm drawn again each time: he never leaves his spot', () => {
  const w = world({ st: { quillIn: 1 } }); w.on(); w.run(1000); const d = w.G.st.deco, same = () => { assert.strictEqual(w.at(), '9,9'); assert.strictEqual(w.farm.quill.spr.alpha, 1); }; w.G.deco = {};
  w.G.st.deco = []; w.redraw(); w.run(5000, same); w.redraw(); w.run(5000, same); w.G.st.deco = d; w.redraw(); w.run(5000, same); w.G.deco = null; w.run(500, same);
  w.G.deco = {}; w.G.st.deco = []; w.redraw(); w.G.deco = null; w.run(3000); assert.strictEqual(w.farm.quill.mode, 'out'); w.redraw(); assert.strictEqual(w.farm.quill.mode, 'out'); w.run(40000); assert.ok(!w.farm.quill);
  w.G.st.deco = d; w.run(30000); w.G.deco = {}; w.G.st.deco = []; w.redraw(); w.G.st.deco = [{ k: 'museum', c: 2, r: 14 }]; w.redraw(); const x = w.farm.quill.x; w.run(100); assert.ok(Math.abs(w.farm.quill.x - x) < 16); w.run(20000); assert.strictEqual(w.farm.quill.home.r, 15);
});

test('fenced in or walled off he still gets to his place, and a redraw leaves him where he is', () => {
  const ring = (w) => { for (let c = 5; c <= 13; c++) for (let r = 5; r <= 12; r++) if (c === 5 || c === 13 || r === 5 || r === 12) w.walls.add(`${c},${r}`); };
  const w = world(); ring(w); w.on(); assert.strictEqual(w.at(), '9,9'); assert.ok(w.G.st.quillIn);
  const q = world(); q.on(); q.run(5000); const { x, y } = q.farm.quill; q.redraw(); assert.deepStrictEqual([q.farm.quill.x, q.farm.quill.y], [x, y]); ring(q); q.run(20000); assert.strictEqual(q.farm.quill.mode, 'idle');
});

test('a tap: ledger or glasses, then he goes on; he can hand over a ribbon only when he is in full view', () => {
  const w = world(); w.on(); assert.ok(!w.farm.quillCan()); w.run(3000); assert.ok(!w.farm.quillCan(), 'still between the trees'); w.run(30000); assert.ok(w.farm.quillCan());
  const v = w.farm.quill; w.run(9000, () => {}); while (!v.pose) w.run(50); /* also in the middle of an idle pose */ v.spr.tap({ downTime: 1 }); assert.strictEqual(w.ev, 'quill'); assert.strictEqual(v.spr.texture.key, 'quillR52'); w.run(1300); assert.strictEqual(v.spr.texture.key, 'quill52');
  w.G.deco = {}; assert.ok(!w.farm.quillCan());
});
