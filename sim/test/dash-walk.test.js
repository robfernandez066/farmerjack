'use strict';
/* Dash's walk (src/js/09b_mail.js). It is scene code the simulator does not load, so the file runs here on a small stubbed farm:
   20 x 20 tiles of the player's land, a wall where a test puts one, and the farmhouse at 10,9 (Dash waits at 9,10, right of its mailbox). */
const test = require('node:test');
const assert = require('node:assert');
const fs = require('fs');
const path = require('path');
const SRC = fs.readFileSync(path.join(__dirname, '../../src/js/09b_mail.js'), 'utf8');

const near = (c0, r0, ok, max) => { for (let d = 0; d < max; d++) for (let r = r0 - d; r <= r0 + d; r++) for (let c = c0 - d; c <= c0 + d; c++) if (Math.max(Math.abs(c - c0), Math.abs(r - r0)) === d && ok(c, r)) return [c, r]; return null; };
function world() {
  const w = { mail: 1, home: [10, 9], walls: new Set(), t: 0, gone: [] };
  class Farm {} class UI {}
  const G = { st: {}, ui: {} };
  new Function('Farm', 'UI', 'G', 'T', 'landIn', 'mailN', 'bCell', 'manyTiles', 'nearTile', 'HOME_X', 'HOME_Y', 'Snd', SRC)(
    Farm, UI, G, 16, (c, r) => c >= 0 && r >= 0 && c < 20 && r < 20, () => w.mail, () => w.home, (f) => f(), near, 0, 0, { mail() {} });
  const make = (f) => Object.assign(f, {
    time: { get now() { return w.t; } }, tweens: { killTweensOf() {} }, mailSpr: {}, mailCnt: 1, mailRt: 0,
    fmTile: (c, r) => c >= 0 && r >= 0 && c < 20 && r < 20 && !w.walls.has(`${c},${r}`), mailLook() {}, breathe() {},
    dashMake(x, y) {
      const spr = { texture: { key: 'dash48' }, setTexture(k) { this.texture.key = k; }, setFrame() {}, setScale() {} };
      const v = { x, y, alpha: 1, scene: 1, spr, dir: 0, rest: 0, ft: 0, setAlpha(a) { v.alpha = a; }, setDepth() {}, setPosition(a, b) { v.x = a; v.y = b; }, destroy() { v.scene = null; w.gone.push([v.x, v.y]); } };
      return (this.dash = v);
    },
  });
  w.farm = make(new Farm());
  w.redraw = () => { const o = w.farm.dash; w.farm.dash = null; w.farm.dashBack(o); }; // what moving a building does
  w.run = (ms, each) => { for (let i = 0; i < ms; i += 50) { w.t += 50; if (w.t % 500 === 0) w.farm.mailTick(); w.farm.dashStep(50); if (each) each(w.farm.dash); } };
  w.tile = () => [Math.floor(w.farm.dash.x / 16), Math.floor((w.farm.dash.y - 1) / 16)];
  return w;
}
const inside = ([x, y]) => x > 0 && y > 0 && x < 320 && y < 320;

test('he walks in from the edge, waits, and is taken away only off the land', () => {
  const w = world(); w.run(12000);
  assert.deepStrictEqual([w.tile(), w.farm.dash.dir, w.farm.dash.alpha], [[9, 10], 0, 1]);
  w.mail = 0; w.run(15000);
  assert.strictEqual(w.farm.dash, null);
  assert.ok(w.gone.length === 1 && !inside(w.gone[0]), `gone at ${w.gone}`);
});

test('a building moved while he leaves or comes in: he goes on from the same place', () => {
  const w = world(); w.run(12000); w.mail = 0; w.run(3000);
  for (const dir of [1, -1]) {
    if (dir < 0) { w.mail = 1; w.run(600); }
    const v = w.farm.dash, was = [v.x, v.y, dir];
    assert.strictEqual(v.dir, dir);
    w.redraw();
    assert.deepStrictEqual([w.farm.dash.x, w.farm.dash.y, w.farm.dash.dir], was);
    w.run(200);
  }
  w.run(12000); assert.deepStrictEqual(w.tile(), [9, 10]);
});

test('the farmhouse moved while he comes in: he walks on to its new place', () => {
  const w = world(); w.run(2500); const v = w.farm.dash, was = [v.x, v.y];
  w.home = [15, 13]; w.redraw();
  assert.deepStrictEqual([w.farm.dash.x, w.farm.dash.y], was);
  w.run(20000);
  assert.deepStrictEqual([w.tile(), w.farm.dash.dir], [[14, 14], 0]);
});

test('sent round a wall on the way in he never fades, and with the letters taken he still leaves by the edge', () => {
  for (const take of [false, true]) {
    const w = world(); w.run(2500);
    const v = w.farm.dash, n = v.way[v.j - 1]; w.walls.add(`${n.c},${n.r}`); // the tile after his next one
    w.run(1000); assert.ok(!v.way.edge && v.dir === -1, 'he has a new way');
    if (take) w.mail = 0;
    w.run(20000, (d) => { if (d && inside([d.x, d.y]) && d.x > 24 && d.y > 24 && d.x < 296 && d.y < 296) assert.strictEqual(d.alpha, 1); });
    if (take) { assert.strictEqual(w.farm.dash, null); assert.ok(!inside(w.gone[0]), `gone at ${w.gone}`); } else assert.deepStrictEqual(w.tile(), [9, 10]);
  }
});

test('walled in with no way out he stays until the farm is off screen', () => {
  const w = world(); w.run(12000);
  for (const k of ['8,10', '10,10', '9,9', '9,11']) w.walls.add(k);
  w.mail = 0; w.run(10000);
  assert.ok(w.farm.dash && !w.gone.length);
  w.farm.mailAway(); assert.strictEqual(w.farm.dash, null);
});

test('something put on his tile: he steps to the other side of the mailbox', () => {
  const w = world(); w.run(12000); w.walls.add('9,10'); w.run(6000);
  assert.deepStrictEqual([w.tile(), w.farm.dash.dir], [[7, 10], 0]);
});

test('the mailbox is known for every farmhouse tier', () => {
  const tiers = fs.readFileSync(path.join(__dirname, '../../src/js/04_systems.js'), 'utf8').match(/const HOME_TIERS=[\s\S]*?const homeTier=/)[0].match(/\{name:/g).length;
  assert.strictEqual(JSON.parse(SRC.match(/MAILBOX=(\[\[.*?\]\])/)[1]).length, tiers);
});

test('fenced in all round before he comes: he never appears in view, and is there once the farm was off screen', () => {
  const w = world(); for (let i = 5; i <= 13; i++) for (const k of [`5,${i}`, `13,${i}`, `${i},6`, `${i},14`]) w.walls.add(k);
  w.run(10000, (d) => assert.ok(!d));
  w.farm.mailAway(); assert.deepStrictEqual(w.tile(), [9, 10]);
});
