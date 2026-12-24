'use strict';
/* Tatters the scarecrow. The rules his post touches run on the game's own code; his hops (src/js/09c_tatters.js, with the way finding of 09b_mail.js) are
   scene code the simulator does not load, so they run here on a small stubbed farm: 20 x 20 tiles, his post at 9,9. */
const test = require('node:test');
const assert = require('node:assert');
const fs = require('fs');
const path = require('path');
const { postTut } = require('./helpers');

const farm = () => { const s = postTut(), a = s.api, st = a.G.st; st.tut = 99; st.level = 12; return { s, a, st }; };
const arrive = ({ a, st }) => { const at = a.autoSpot('tatters', ...a.bCell('tatters', ...a.BDEF.tatters)); st.tatIn = 1; st.bpos = { ...(st.bpos || {}), tatters: a.bAt('tatters', ...at) }; return at; };

test('weather: a day given is that day in its own season, and what is announced for tomorrow comes true', () => {
  const { a, st } = farm(); st.level = 5; const d0 = a.dayIdx(), seen = new Set();
  for (let i = 0; i < 60; i++) {
    st.sd0 = d0 - i - 1; const said = a.weather(d0 + 1), season = a.seasonIdx(d0 + 1);
    // the same calendar a day later: move the clock, not the save
    const s2 = farm(); s2.st.level = 5; s2.st.sd0 = st.sd0; s2.s.advance(864e5);
    assert.deepStrictEqual([s2.a.dayIdx(), s2.a.weather(), s2.a.seasonIdx()], [d0 + 1, said, season]);
    seen.add(`${season}`);
  }
  assert.strictEqual(seen.size, 4); // season changes included
  assert.strictEqual(a.weather(), a.weather(d0));
});

test('weather: the dev override for today leaves tomorrow alone, and the other way round', () => {
  const { a, st } = farm(); st.sd0 = a.dayIdx() - 3; const real = [a.weather(), a.weather(a.dayIdx() + 1)];
  st.dev = { ...(st.dev || {}), weather: 'snow' }; assert.deepStrictEqual([a.weather(), a.weather(a.dayIdx() + 1)], ['snow', real[1]]);
  st.dev = { ...st.dev, weather: null, tom: 'rain' }; assert.deepStrictEqual([a.weather(), a.tatLook()], [real[0], 1]);
  st.dev.tom = 'snow'; assert.strictEqual(a.tatLook(), 2); st.dev.tom = 'clear'; assert.strictEqual(a.tatLook(), 0);
});

test('his post: not there before he comes, then its tile is taken; it moves but never goes into storage', () => {
  const f = farm(), { s, a, st } = f; assert.ok(!a.bList().some((b) => b[0] === 'tatters'));
  const [c, r] = arrive(f); assert.ok(!a.tileFree(c, r, { k: '_v' }));
  const before = JSON.stringify(st); assert.deepStrictEqual(a.actStoreBuilding('tatters').why, 'stays'); assert.strictEqual(JSON.stringify(st), before);
  const n = a.typeN('all'); assert.ok(a.actRemoveType('all').ok); assert.ok(!st.away.tatters && a.tatOn() && a.bList().map((b) => b[0]).join() === 'tatters');
  assert.ok(n > 0 && !a.tileFree(c, r, a.PLOT_D)); const back = a.actPutBack(); assert.ok(back.ok && !back.left);
  const to = a.nearTile(c + 4, r, (x, y) => a.bFree('tatters', ...a.bAt('tatters', x, y))); assert.ok(s.do('actMoveBuilding', 'tatters', ...to).ok);
  assert.deepStrictEqual(a.bCell('tatters', ...st.bpos.tatters), to); assert.ok(a.tileFree(c, r, { k: '_v' }));
});

const read = (f) => fs.readFileSync(path.join(__dirname, '../../src/js', f), 'utf8');
function world(o = {}) {
  const w = { night: false, walls: new Set(), t: 0, both: 0, ...o }, inside = (c, r) => c >= 0 && r >= 0 && c < 20 && r < 20;
  class Farm {} class UI {}
  const G = { st: { tut: 99, level: 5, ...(o.st || {}) }, ui: {}, deco: null }; w.G = G; w.POST = [9, 9];
  const spr = () => { const s = { alpha: 1, visible: true, frame: { name: 0 }, scene: 1 }; ['setScale', 'setOrigin', 'setDepth', 'setInteractive', 'on', 'setAngle'].forEach((k) => { s[k] = () => s; });
    s.setAlpha = (a) => { s.alpha = a; return s; }; s.setVisible = (v) => { s.visible = v; return s; }; s.setPosition = (x, y) => { s.x = x; s.y = y; return s; }; s.setFrame = (n) => { s.frame.name = n; return s; };
    s.setTexture = (k, n) => { s.key = k; s.frame.name = n; return s; }; s.destroy = () => { s.scene = null; }; return s; };
  const env = { Farm, UI, G, T: 16, landIn: inside, mailN: () => 0, bCell: (k, x, y) => (k === 'tatters' ? [Math.floor(x / 16), Math.floor(y / 16)] : [2, 2]), bAt: (k, c, r) => [c * 16 + 8, r * 16 + 11], manyTiles: (f) => f(),
    nearTile: () => null, HOME_X: 0, HOME_Y: 0, BDEF: { tatters: [152, 155] }, SEASON_UNLOCK: 5, tatOn: () => !!G.st.tatIn, tatLook: () => 1, isNight: () => w.night, gIs: () => false, gEv() {}, save() {}, lightUp() {}, castShade() {},
    autoSpot: () => w.POST, Snd: {}, Phaser: { Geom: { Rectangle: class { static Contains() {} } } } };
  new Function(...Object.keys(env), read('09b_mail.js') + read('09c_tatters.js'))(...Object.values(env));
  const free = (c, r) => inside(c, r) && !w.walls.has(`${c},${r}`) && !(G.st.tatIn && c === 9 && r === 9);
  w.farm = Object.assign(new Farm(), { time: { get now() { return w.t; } }, tweens: { killTweensOf() {}, add(x) { if (x.onComplete) x.onComplete(); } }, add: { image: spr, ellipse: spr }, breathe() {}, fmCR: () => [0, 0], fmTile: free, fmRest: free, dashTile: () => [2, 2] });
  w.on = () => { w.farm.buildTat(); };
  w.redraw = () => { const f = w.farm; f.tatWas = f.tat; f.tat = f.tatSpr = null; f.buildTat(); };
  w.run = (ms, each) => { for (let i = 0; i < ms; i += 50) { w.t += 50; if (w.t % 250 === 0) w.farm.tatTick(); w.farm.tatStep(50); const v = w.farm.tat, p = w.farm.tatSpr; if (v && p && p.visible) w.both++; if (each) each(v); } };
  w.home = () => !w.farm.tat && !!w.farm.tatSpr && w.farm.tatSpr.visible;
  return w;
}

test('he hops in once from the edge of the land and stays', () => {
  const w = world(); w.on(); assert.ok(!w.G.st.tatIn); let first = null, jump = 0, last = null;
  w.run(20000, (v) => { if (!v) return; first = first || { x: v.x, y: v.y, a: v.spr.alpha }; if (last) jump = Math.max(jump, Math.hypot(v.x - last[0], v.y - last[1])); last = [v.x, v.y]; });
  assert.ok(first.a < 0.1 && (first.x < 0 || first.y < 0 || first.x > 320 || first.y > 320), JSON.stringify(first)); assert.ok(jump < 8, `${jump}`);
  assert.ok(w.home()); w.redraw(); assert.ok(w.home()); assert.strictEqual(w.both, 0);
});

test('fenced in on every side: he never fades in on the grass, he is simply there when the farm opens', () => {
  const w = world(); for (let c = 7; c <= 11; c++) for (let r = 7; r <= 11; r++) if (c === 7 || c === 11 || r === 7 || r === 11) w.walls.add(`${c},${r}`);
  w.farm.tatT0 = 0; w.run(20000); assert.ok(!w.G.st.tatIn && !w.farm.tat); w.on(); assert.ok(w.G.st.tatIn && w.home());
});

test('moving a building during the first walk does not send him back', () => {
  const w = world(); w.on(); w.run(5000); const { x, y } = w.farm.tat; w.redraw(); assert.deepStrictEqual([w.farm.tat.x, w.farm.tat.y, w.farm.tat.mode], [x, y, 'in']); w.run(20000); assert.ok(w.home());
});

test('out at dusk, only over free tiles and near his post, back at dawn; never seen twice', () => {
  const w = world({ st: { tatIn: 1 } }); w.on(); assert.ok(w.home()); w.walls.add('9,8').add('10,9'); w.night = true; let far = 0, moved = new Set();
  w.run(120000, (v) => { if (!v) return; const [c, r] = [Math.floor(v.x / 16), Math.floor((v.y - 1) / 16)]; moved.add(`${c},${r}`); assert.ok(!w.walls.has(`${c},${r}`)); far = Math.max(far, Math.hypot(c - 9, r - 9)); });
  assert.ok(moved.size > 10 && far <= 14, `${moved.size} ${far}`); w.night = false; w.run(15000); assert.ok(w.home()); assert.strictEqual(w.both, 0);
});

test('opened at night he is already out; Build mode calls him back and he leaves again after it', () => {
  const w = world({ st: { tatIn: 1 }, night: true }); w.on(); assert.strictEqual(w.farm.tat.mode, 'out'); w.run(9000); w.G.deco = {}; w.run(6000); assert.ok(w.home());
  w.G.deco = null; w.run(500); assert.strictEqual(w.farm.tat.mode, 'out'); assert.strictEqual(w.both, 0);
});

test('walled off from his post he fades out and is back on it by day', () => {
  const w = world({ st: { tatIn: 1 }, night: true }); w.on(); w.run(20000); const v = w.farm.tat, at = [Math.floor(v.x / 16), Math.floor((v.y - 1) / 16)];
  [[8, 9], [10, 9], [9, 8], [9, 10]].forEach(([c, r]) => { if (`${c},${r}` !== `${at}`) w.walls.add(`${c},${r}`); }); w.night = false; w.run(20000); assert.ok(w.home());
});
