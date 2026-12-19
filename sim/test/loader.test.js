'use strict';
const test = require('node:test');
const assert = require('node:assert');
const fs = require('fs');
const path = require('path');
const { execFileSync } = require('child_process');
const { loadGame, buildOrder, HEADLESS_FILES, REPO } = require('../lib/loader');
const { VirtualClock } = require('../lib/clock');
const { createStreams } = require('../lib/rng');
const { Simulation } = require('../lib/sim');

const boot = () => loadGame({ clock: new VirtualClock(Date.parse('2027-03-01T13:00:00Z')), rng: createStreams(1), log: [] });

test('loads the real rule files without Phaser or a browser', () => {
  const g = boot();
  for (const name of ['G', 'loadState', 'fresh', 'now', 'xpFor', 'CROPS', 'LEVELS', 'RODS', 'AXES', 'EXPANSIONS', 'rollFish', 'rollFell', 'millAdd', 'millSync', 'makeRecap', 'questDaily', 'pay', 'canPay'])
    assert.ok(name in g.api, `missing export ${name}`);
  assert.deepStrictEqual(g.files, HEADLESS_FILES);
});

test('file order matches build.py', () => {
  const py = execFileSync('python3', ['-c', 'import glob,os;print("\\n".join(os.path.basename(f) for f in sorted(glob.glob("src/js/*.js"))))'], { cwd: REPO }).toString().trim().split('\n');
  assert.deepStrictEqual(buildOrder(), py);
});

test('tables come from src/js, not from a copy', () => {
  const g = boot();
  const src = fs.readFileSync(path.join(REPO, 'src', 'js', '00_config.js'), 'utf8');
  const m = /const LEVELS=\[([^\]]*)\]/.exec(src);
  assert.deepStrictEqual(Array.from(g.api.LEVELS), m[1].split(',').map(Number));
});

test('each Simulation has its own copy of the game', () => {
  const a = new Simulation({ seed: 1 }), b = new Simulation({ seed: 1 });
  a.api.CROPS.wheat.sell = 999;
  a.st.gold = 123;
  assert.notStrictEqual(b.api.CROPS.wheat.sell, 999);
  assert.strictEqual(b.st.gold, 0);
});

test('time comes only from the virtual clock', () => {
  const s = new Simulation({ start: '2030-06-15T16:00:00Z' });
  assert.strictEqual(s.api.now(), Date.parse('2030-06-15T16:00:00Z'));
  assert.strictEqual(s.api.dayKey(), '2030-06-15');
  s.advance(86400000);
  assert.strictEqual(s.api.dayKey(), '2030-06-16');
  assert.throws(() => s.clock.advance(-1));
});
