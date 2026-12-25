'use strict';
/* Save compatibility, both directions, on the current game code:
   saves written by the headless simulator (after days of play through the shared rules) are loaded by the real game
   in Chromium. The game must boot without errors and hold the same gameplay state after loading (only metadata such
   as `seen`, empty maps created on first read and a new day's counters may differ), and the game's own save must load
   back headless unchanged.
   Usage: node browser/save-roundtrip.js [seeds=3]   (needs the static server, see README) */
const { openGame, sourceInfo } = require('./harness');
const { play } = require('../examples/progression');
const { leafDiff } = require('../lib/diff');
const { gameplayChanges } = require('../lib/invariants');
const { Simulation } = require('../lib/sim');

/* What opening the game itself writes (scene code on boot, not a load/save problem): */
const BOOT = {
  giftV: 'the one-time look at points saved up past the last heart (giftCatchUp), done when the farm opens',
  camX: 'camera position remembered by the farm view', camY: 'camera position', zoom: 'camera zoom',
  login: 'daily login gift: opening the game on a new day records it (12_boot / welcome flow)',
  'ped.next': "Produce Peddler's next visit, scheduled by the farm scene when it opens",
};
const isBoot = (p) => Object.keys(BOOT).some((k) => p === k || p.startsWith(k + '.'));

(async () => {
  const n = +(process.argv[2] || 3);
  const SRC = sourceInfo();
  console.log(`game code: ${SRC.mode}, src ${SRC.srcHash}`);
  let bad = 0;
  for (let seed = 1; seed <= n; seed++) {
    const r = play(seed, false);
    const g = await openGame({ start: r.now, rand: { seed }, save: r.save });
    try {
      await g.page.waitForTimeout(1500);
      const back = await g.page.evaluate('JSON.stringify(__G.st)');
      const all = gameplayChanges(leafDiff(JSON.parse(r.save), JSON.parse(back)));
      const boot = all.filter((d) => isBoot(d.path)), diff = all.filter((d) => !isBoot(d.path));
      // and back: the game's save loads headless unchanged
      const sim = new Simulation({ seed, start: r.now, save: back });
      const again = gameplayChanges(leafDiff(JSON.parse(back), sim.snapshot()));
      const ok = !diff.length && !again.length && !g.errors.length;
      if (!ok) bad++;
      console.log(`${ok ? 'OK  ' : 'FAIL'} seed ${seed}: level ${r.level}, ${r.plots} plots, mill ${r.mill}; browser load changed ${diff.length} gameplay fields (+${boot.length} written by opening the game: ${boot.map((d) => d.path).join(', ')})${diff.length ? ' (' + diff.slice(0, 5).map((d) => d.path).join(', ') + ')' : ''}; headless reload changed ${again.length}; page errors ${g.errors.length}${g.errors.length ? ': ' + g.errors.slice(0, 2).join(' | ') : ''}`);
    } finally { await g.close(); }
  }
  if (bad) process.exitCode = 1;
})();
