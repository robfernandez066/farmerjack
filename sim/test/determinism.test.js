'use strict';
const test = require('node:test');
const assert = require('node:assert');
const { createStreams } = require('../lib/rng');
const { HOUR } = require('../lib/sim');
const { postTut } = require('./helpers');

/* A scripted run that uses many random rules; returns everything observable. */
function script(sim) {
  const a = sim.api, st = sim.st;
  st.level = 14; st.xp = a.xpFor(14); st.mill.built = true; st.items.wheat = 30;
  const out = [];
  for (let d = 0; d < 5; d++) {
    out.push(a.questDaily().list.map((q) => q.id + q.n).join());
    for (let i = 0; i < 10; i++) out.push(a.rollFish().sp, a.rollFell().logs, a.mineRoll());
    sim.act('mill', (x) => x.millAdd());
    sim.advance(12 * HOUR);
  }
  return { out, save: sim.exportSave(), events: sim.events, draws: sim.rng.gameplay.draws };
}

test('same seed -> identical run', () => {
  assert.deepStrictEqual(script(postTut({ seed: 42 })), script(postTut({ seed: 42 })));
});

test('different seeds -> different runs', () => {
  assert.notDeepStrictEqual(script(postTut({ seed: 42 })).out, script(postTut({ seed: 43 })).out);
});

test('interleaved runs in one process do not affect each other', () => {
  const solo = script(postTut({ seed: 7 }));
  const a = postTut({ seed: 7 }), b = postTut({ seed: 99 });
  b.api.rollFish(); b.api.rollFish(); // b draws in between a's setup and run
  const ra = script(a);
  script(b);
  assert.deepStrictEqual(ra, solo);
});

test('cosmetic draws never move gameplay rolls', () => {
  const s1 = createStreams('x'), s2 = createStreams('x');
  const g1 = [], g2 = [];
  for (let i = 0; i < 100; i++) { g1.push(s1.gameplay.random()); s2.cosmetic.random(); s2.cosmetic.random(); g2.push(s2.gameplay.random()); }
  assert.deepStrictEqual(g1, g2);
  assert.strictEqual(s2.cosmetic.draws, 200);
});
