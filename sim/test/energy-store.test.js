/* Twice the energy storage (Rob is trying it, Dec 23): only the maximum changes. Refill per minute, costs, ad refills and a new farm's first fill stay. */
'use strict';
const test = require('node:test');
const assert = require('node:assert');
const { Simulation } = require('../lib/sim');
const SAVE = require('../fixtures/saves/post-tutorial.json');

const HOUR = 3600000;
const farm = (set) => new Simulation({ seed: 3, start: SAVE.start, save: Object.assign(JSON.parse(JSON.stringify(SAVE.save)), { level: 25 }, set) });
const near = (x, y) => assert.ok(Math.abs(x - y) < 1e-6, `${x}, expected ${y}`);

test('storage: twice as much for every rod, the woods, and the mine with every Lantern', () => {
  const s = farm(), a = s.api;
  assert.deepStrictEqual([...a.RODS].map((r) => r.max), [200, 200, 220, 220, 240]);
  assert.deepStrictEqual([a.RODS[2].perk, a.RODS[4].perk], ['Max stamina 220', 'Max stamina 240']);
  assert.strictEqual(a.EN_MAX, 200);
  a.mineSt();
  assert.deepStrictEqual([0, 1, 2, 3, 4].map((l) => { s.st.mine.lamp = l; return a.menMax(); }), [200, 220, 240, 260, 280]);
  assert.strictEqual(a.MINE_UP.lamp.eff(2), '240 energy');
});

test('costs, refill speed and ad refills are as before', () => {
  const a = farm().api;
  assert.deepStrictEqual([a.STA_COST, a.EN_COST, a.MEN_COST], [10, 10, 10]);
  assert.deepStrictEqual([a.STA_REGEN_MS, a.EN_REGEN_MS, a.MEN_MS], [288000, 288000, 288000]);
  assert.deepStrictEqual([a.AD_STA, a.AD_EN, a.MAD_EN], [30, 30, 30]);
});

test('a new store starts with 100; an existing farm keeps its energy and fills on to the new maximum', () => {
  const n = new Simulation({ seed: 1 });
  assert.deepStrictEqual([n.st.fish.sta, n.st.lum.en, n.api.mineSt().en], [100, 100, 100]);
  const s = farm(), a = s.api, t = s.now;
  Object.assign(s.st.fish, { sta: 100, t }); Object.assign(s.st.lum, { en: 40, t }); a.mineSt(); Object.assign(s.st.mine, { en: 100, t });
  assert.strictEqual(s.checkReload(), true);
  assert.deepStrictEqual([a.fishSta(), a.lumEn(), a.mineEn()], [100, 40, 100]);
  s.clock.advance ? s.clock.advance(4 * HOUR) : s.advance(4 * HOUR);
  near(a.fishSta(), 150); near(a.lumEn(), 90); near(a.mineEn(), 150);
  s.clock.advance ? s.clock.advance(20 * HOUR) : s.advance(20 * HOUR);
  assert.deepStrictEqual([a.fishSta(), a.lumEn(), a.mineEn()], [200, 200, 200]);
});
