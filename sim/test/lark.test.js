'use strict';
/* Lark the fiddler. His stump uses the game's own Build mode rules; his walk (src/js/09d_lark.js, with the way finding of 09b_mail.js) and the choice of
   song (src/js/02_sound.js) are scene code the simulator does not load, so they run here on stubs: a farm of 20 x 20 tiles with his stump at 9,9. */
const test = require('node:test');
const assert = require('node:assert');
const fs = require('fs');
const path = require('path');
const { postTut } = require('./helpers');

const read = (f) => fs.readFileSync(path.join(__dirname, '../../src/js', f), 'utf8');
const SEASONS = ['spring', 'summer', 'fall', 'winter'];

test('his stump: not there before he comes, then its tile is taken; it moves but never goes into storage', () => {
  const s = postTut(), a = s.api, st = a.G.st; st.tut = 99; st.level = 12; assert.ok(!a.bList().some((b) => b[0] === 'lark'));
  const [c, r] = a.autoSpot('lark', ...a.bCell('lark', ...a.BDEF.lark)); st.larkIn = 1; st.bpos = { ...(st.bpos || {}), lark: a.bAt('lark', c, r) }; assert.ok(!a.tileFree(c, r, { k: '_v' }));
  const before = JSON.stringify(st); assert.strictEqual(a.actStoreBuilding('lark').why, 'stays'); assert.strictEqual(JSON.stringify(st), before);
  assert.ok(a.actRemoveType('all').ok); assert.deepStrictEqual([...a.bList().map((b) => b[0])], ['lark']); assert.ok(a.actPutBack().ok);
  const to = a.nearTile(c, r + 4, (x, y) => a.bFree('lark', ...a.bAt('lark', x, y))); assert.ok(s.do('actMoveBuilding', 'lark', ...to).ok);
  assert.deepStrictEqual(a.bCell('lark', ...st.bpos.lark), to); assert.ok(a.tileFree(c, r, { k: '_v' }));
});

function world(o = {}) {
  const w = { walls: new Set(), t: 0, season: 0, day: 100, music: true, ...o }, inside = (c, r) => c >= 0 && r >= 0 && c < 20 && r < 20;
  class Farm {} class UI {}
  const G = { st: { tut: 99, level: 5, sd0: 100, ...(o.st || {}) }, ui: {}, deco: null }; w.G = G;
  const spr = (x, y) => { const s = { x, y, active: true, alpha: 1, frame: { name: 0 } }; ['setScale', 'setOrigin', 'setDepth', 'setInteractive', 'on'].forEach((k) => { s[k] = () => s; });
    s.setAlpha = (a) => { s.alpha = a; return s; }; s.setPosition = (x, y) => { s.x = x; s.y = y; return s; }; s.setFrame = (n) => { s.frame.name = n; return s; }; s.destroy = () => {}; return s; };
  const env = { Farm, UI, G, T: 16, SEASONS, landIn: inside, mailN: () => 0, bCell: (k, x, y) => (k === 'lark' ? [Math.floor(x / 16), Math.floor(y / 16)] : [2, 2]), bAt: (k, c, r) => [c * 16 + 8, r * 16 + 11], manyTiles: (f) => f(),
    nearTile: () => null, HOME_X: 0, HOME_Y: 0, BDEF: { lark: [152, 155] }, SEASON_UNLOCK: 5, larkOn: () => !!G.st.larkIn, SEASON_DAYS: 7, dayIdx: () => w.day, sdIdx: () => w.day - G.st.sd0, seasonIdx: (d = w.day) => (w.season + Math.floor((d - w.day) / 7) + 4) % 4, gEv() {}, save() {}, castShade() {}, autoSpot: () => [9, 9],
    Snd: { playing: () => w.music }, Phaser: { Geom: { Rectangle: class { static Contains() {} } } } };
  new Function(...Object.keys(env), read('09b_mail.js') + read('09d_lark.js'))(...Object.values(env));
  const free = (c, r) => inside(c, r) && !w.walls.has(`${c},${r}`) && !(G.st.larkIn && c === 9 && r === 9);
  w.farm = Object.assign(new Farm(), { time: { get now() { return w.t; } }, tweens: { add(x) { if (x.onComplete) x.onComplete(); } }, add: { image: spr, ellipse: spr }, fmCR: () => [0, 0], fmTile: free, dashTile: () => [2, 2], lmStageAt: () => w.stage || null });
  w.on = () => w.farm.buildLark();
  w.redraw = () => { const f = w.farm; f.larkWas = f.lark; f.lark = f.larkSpr = null; f.buildLark(); };
  w.run = (ms, each) => { for (let i = 0; i < ms; i += 50) { w.t += 50; if (w.t % 250 === 0) w.farm.larkTick(); w.farm.larkStep(50); assert.ok(!(w.farm.lark && w.farm.larkSpr)); if (each) each(w.farm.lark); } };
  w.sits = () => !w.farm.lark && !!w.farm.larkSpr;
  return w;
}

test('he comes with the second season, walks in from the edge and stays; the first season alone brings nobody', () => {
  const w = world({ season: 2 }); w.on(); w.run(10000); assert.ok(!w.G.st.larkIn && !w.farm.lark); assert.deepStrictEqual(w.G.st.heard, ['fall']);
  w.season = 3; let first = null, jump = 0, last = null;
  w.run(30000, (v) => { if (!v) return; first = first || { x: v.x, y: v.y, a: v.spr.alpha }; if (last) jump = Math.max(jump, Math.hypot(v.x - last[0], v.y - last[1])); last = [v.x, v.y]; });
  assert.ok(first.a < 0.15 && (first.x < 0 || first.y < 0 || first.x > 320 || first.y > 320), JSON.stringify(first)); assert.ok(jump < 4, `${jump}`);
  assert.ok(w.sits()); assert.deepStrictEqual(w.G.st.heard, ['fall', 'winter']); w.redraw(); assert.ok(w.sits());
  w.season = 2; w.run(1000); assert.strictEqual(w.G.st.heard.length, 2); // each season once
});

test('a farm older than Lark has the seasons it went through, so he comes at once', () => {
  const heard = (o) => { const w = world(o); w.on(); w.run(500); return w.G.st.heard; };
  assert.deepStrictEqual(heard({ season: 0, st: { sd0: 94 } }), ['spring']); assert.deepStrictEqual(heard({ season: 1, st: { sd0: 93 } }), ['spring', 'summer']);
  assert.deepStrictEqual(heard({ season: 3, st: { sd0: 20 } }), ['spring', 'summer', 'fall', 'winter']); assert.deepStrictEqual(heard({ st: { sd0: 200 } }), ['spring']);
  assert.deepStrictEqual(heard({ season: 0, st: { sd0: null } }), ['winter', 'spring']); // no first day stored: started before Dec 17
  assert.deepStrictEqual(heard({ season: 0, st: { sd0: null, tut: 5 } }), undefined);
  const w = world({ season: 1, st: { sd0: 93 } }); w.on(); w.run(30000); assert.ok(w.G.st.larkIn && w.sits());
});

test('not before weather starts, nor in the tutorial', () => {
  for (const st of [{ level: 4, heard: ['spring', 'summer'] }, { tut: 5, heard: ['spring', 'summer'] }]) { const w = world({ st }); w.on(); w.run(10000); assert.ok(!w.G.st.larkIn); }
});

test('fenced in: he never fades in on the grass, he is there when the farm opens; walled off on his way he still gets to his stump', () => {
  const st = { heard: ['spring', 'summer'] }, ring = (w) => { for (let c = 7; c <= 11; c++) for (let r = 7; r <= 11; r++) if (c === 7 || c === 11 || r === 7 || r === 11) w.walls.add(`${c},${r}`); };
  const w = world({ st: { ...st } }); ring(w); w.farm.larkT0 = 0; w.run(10000); assert.ok(!w.G.st.larkIn); w.on(); assert.ok(w.G.st.larkIn && w.sits());
  const q = world({ st: { ...st } }); q.on(); q.run(5000); assert.ok(q.farm.lark); ring(q); q.run(20000); assert.ok(q.sits());
});

test('a building moved during his walk leaves him where he is', () => {
  const w = world({ st: { heard: ['spring', 'summer'] } }); w.on(); w.run(5000); const { x, y } = w.farm.lark; w.redraw(); assert.deepStrictEqual([w.farm.lark.x, w.farm.lark.y], [x, y]); w.run(20000); assert.ok(w.sits());
});

test('he bows while music plays, all four pictures in turn, and rests on the first without it', () => {
  const w = world({ st: { larkIn: 1 } }), seen = () => { const S = new Set(); w.run(30000, () => S.add(w.farm.larkSpr.frame.name)); return [...S].sort(); };
  w.on(); assert.deepStrictEqual(seen(), [0, 1, 2, 3]); w.music = false; assert.deepStrictEqual(seen(), [0]);
});

/* ---- which song ---- */
function sound(st, season = 0) {
  const w = { season }, G = { st }, src = read('02_sound.js');
  const Snd = new Function('G', 'SEASONS', 'seasonIdx', 'document', 'window', `${src}\nreturn Snd;`)(G, SEASONS, () => w.season, { addEventListener() {} }, {});
  w.S = Snd; return w;
}

test('the song follows the season until one is picked; the mine keeps its own; an unknown pick is ignored', () => {
  const st = {}, w = sound(st); for (let i = 0; i < 4; i++) { w.season = i; assert.deepStrictEqual([w.S.musSlot(), w.S.synth()], [`farm_${SEASONS[i]}`, i]); }
  st.song = 'summer'; assert.deepStrictEqual([w.S.musSlot(), w.S.synth()], ['farm_summer', 1]); w.S.track = 'mine'; assert.deepStrictEqual([w.S.musSlot(), w.S.synth()], ['mine', 0]);
  w.S.track = 'farm'; st.song = 'monsoon'; assert.strictEqual(w.S.musSlot(), 'farm_winter');
  assert.strictEqual(new Set(w.S.SYNTH.map((s) => s[0])).size, 4); w.S.SYNTH.forEach(([f]) => assert.strictEqual(typeof w.S[f], 'function'));
});

test('with music files: a pick without a file gives way to the season that has one', () => {
  const st = { song: 'fall' }, w = sound(st, 1); w.S.musMan = { farm_summer: 'a.ogg' }; assert.strictEqual(w.S.musSlot(), 'farm_summer');
  w.S.musMan.farm_fall = 'b.ogg'; assert.strictEqual(w.S.musSlot(), 'farm_fall'); w.S.musBufs = { farm_fall: false }; assert.strictEqual(w.S.musSlot(), 'farm_summer');
});

test('with a finished Bandstand he plays there in the evening and goes back to his stump', () => {
  const w = world({ st: { larkIn: 1 } }), at = () => [w.farm.larkSpr.x, w.farm.larkSpr.y, w.farm.larkSpr.alpha]; w.on(); assert.deepStrictEqual(at(), [152, 155, 1]);
  w.stage = [40, 60, 61]; w.run(1000); assert.deepStrictEqual(at(), [40, 60, 1]); w.redraw(); assert.deepStrictEqual(at(), [40, 60, 1]);
  w.stage = null; w.run(1000); assert.deepStrictEqual(at(), [152, 155, 1]);
});
