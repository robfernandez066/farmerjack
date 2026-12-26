'use strict';
/* Welcome back and the spot Build mode suggests: the parts shared with the game's scenes. */
const test = require('node:test');
const assert = require('node:assert');
const { Simulation } = require('../lib/sim');
const SAVE = require('../fixtures/saves/post-tutorial.json');

const farm = () => { const s = new Simulation({ seed: 3, start: Date.parse(SAVE.start) + 3600000, save: JSON.parse(JSON.stringify(SAVE.save)) }); s.sync(); return s; };

test('welcome back: the number beside a crop counts that crop alone', () => {
  const s = farm(), a = s.api, n = a.now();
  s.st.plots.forEach((p, i) => Object.assign(p, { crop: i < 3 ? 'wheat' : i < 5 ? 'carrot' : 'turnip', w: true, t: n - 864e5 }));
  const r = a.makeRecap(n - 36e5), row = r.rows.find((x) => x.ico === 'item_wheat');
  assert.strictEqual(row.n, 3); assert.strictEqual(r.ripe, s.st.plots.length);
});

test('suggested spot: one where the picture hides nothing first, the usual one when there is none, unchanged without that check', () => {
  const s = farm(), a = s.api, usual = a.autoSpot('mill', 25, 19);
  assert.deepStrictEqual(a.autoSpot('mill', 25, 19, () => true), usual);
  assert.deepStrictEqual(a.autoSpot('mill', 25, 19, () => false), usual);
  const at = a.autoSpot('mill', 25, 19, (c) => c !== usual[0]); assert.ok(at[0] !== usual[0] && a.bFree('mill', ...a.bAt('mill', ...at)));
});
