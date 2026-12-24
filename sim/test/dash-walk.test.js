'use strict';
/* Dash's walk (src/js/09b_mail.js). It is scene code the simulator does not load, so the file runs here on a small stubbed farm:
   20 x 20 tiles of the player's land, a wall where a test puts one, and the mailbox at 10,10 (Dash waits at 9,10). */
const test = require('node:test');
const assert = require('node:assert');
const fs = require('fs');
const path = require('path');
const SRC = fs.readFileSync(path.join(__dirname, '../../src/js/09b_mail.js'), 'utf8');

function world() {
  const w = { mail: 1, box: [10, 10], walls: new Set(), t: 0, gone: [] };
  class Farm {} class UI {}
  const G = { st: {}, ui: {} };
  new Function('Farm', 'UI', 'G', 'T', 'landIn', 'mailN', 'mailOn', 'mailAt', 'bCell', 'manyTiles', 'MAIL_X', 'MAIL_Y', 'Snd', 'spotsSettle', SRC)(
    Farm, UI, G, 16, (c, r) => c >= 0 && r >= 0 && c < 20 && r < 20, () => w.mail, () => true, () => true, () => w.box, (f) => f(), 0, 0, { mail() {} }, () => {});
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

test('the mailbox moved while he comes in: he walks on to its new place', () => {
  const w = world(); w.run(2500); const v = w.farm.dash, was = [v.x, v.y];
  w.box = [15, 14]; w.redraw();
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
