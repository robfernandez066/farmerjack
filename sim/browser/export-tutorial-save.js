'use strict';
/* Plays the real tutorial in the real game (taps where the pointer hand points, drags over the plots the current tool
   works on, presses popup buttons) and saves the farm the moment the tutorial ends, as a completed-tutorial starting
   save: fixtures/saves/post-tutorial-played.json. Unlike post-tutorial.json (UI.skipTutorial()), it has what the
   tutorial actually leaves behind (gold, XP, the first expansion, seeds, crops in the ground, the first order done).
   The clock only moves through the harness (__fjClock), so the run and the save repeat exactly.
   Usage: node browser/export-tutorial-save.js [--check]   (server on the repo root must be running; see README)
   --check: play it again and fail if the farm differs from the committed fixture (clock stamps aside). */
const fs = require('fs');
const path = require('path');
const { play } = require('./tutorial-play');

const START = Date.parse('2027-03-01T13:00:00Z');
const FILE = path.join(__dirname, '..', 'fixtures', 'saves', 'post-tutorial-played.json');

(async () => {
  const r = await play({ start: START });
  const st = JSON.parse(r.save);
  const doc = {
    src: r.src,
    note: 'Made by the live game: fresh farm, the tutorial PLAYED through (pointer-hand taps, plot drags, popup buttons) with the harness clock, saved when it ended. Regenerate with node browser/export-tutorial-save.js',
    start: new Date(r.clock).toISOString(), tutorialStartedAt: new Date(START).toISOString(), steps: r.steps.length, save: st,
  };
  /* The farm must match exactly. Clock stamps (when the save was taken, last seen, next order due) depend on how many
     frames each step took, so they may differ by a few seconds from run to run and are left out of the check. */
  const key = (d) => { const { seen, nextOrder, ...farm } = d.save; return JSON.stringify(farm); };
  if (process.argv.includes('--check')) {
    const old = JSON.parse(fs.readFileSync(FILE, 'utf8'));
    if (key(old) !== key(doc)) { console.error('post-tutorial-played.json differs from a fresh play of the tutorial'); process.exitCode = 1; return; }
    console.log('post-tutorial-played.json matches a fresh play of the tutorial');
    return;
  }
  fs.writeFileSync(FILE, JSON.stringify(doc, null, 1) + '\n');
  const items = Object.fromEntries(Object.entries(st.items).filter(([, v]) => v));
  const seeds = Object.fromEntries(Object.entries(st.seeds).filter(([, v]) => v));
  console.log(`post-tutorial-played.json: ${r.steps.length} steps, game time ${((r.clock - START) / 60000).toFixed(1)} min; level ${st.level}, xp ${st.xp}, gold ${st.gold}, expansions ${st.exp}, plots ${st.plots.length} (${st.plots.filter((p) => p.crop).length} planted), seeds ${JSON.stringify(seeds)}, items ${JSON.stringify(items)}`);
})().catch((e) => { console.error(e.message || e); process.exitCode = 1; });
