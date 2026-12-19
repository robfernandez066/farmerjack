'use strict';
/* Writes save fixtures made by the real game's own code, so simulations can start from authentic states
   without the simulator re-implementing the tutorial.
   Usage: node browser/export-saves.js   (server on the repo root must be running; see README) */
const fs = require('fs');
const path = require('path');
const { openGame } = require('./harness');

const START = Date.parse('2027-03-01T13:00:00Z');
const OUT = path.join(__dirname, '..', 'fixtures', 'saves');

(async () => {
  fs.mkdirSync(OUT, { recursive: true });
  const g = await openGame({ start: START, rand: { seed: 1 } });
  try {
    const save = await g.page.evaluate(() => { __G.ui.skipTutorial(); __G.ui.closeModal && __G.ui.closeModal(true, true); return JSON.stringify(__G.st); });
    const st = JSON.parse(save);
    const doc = { src: g.src.srcHash, note: 'Made by the live game: fresh farm, then UI.skipTutorial(), clock frozen at start. Regenerate with node browser/export-saves.js', start: new Date(START).toISOString(), save: st };
    fs.writeFileSync(path.join(OUT, 'post-tutorial.json'), JSON.stringify(doc, null, 1) + '\n');
    console.log(`post-tutorial.json: level ${st.level}, tut ${st.tut}, gold ${st.gold}, errors ${JSON.stringify(g.errors)}`);
    if (g.errors.length) process.exitCode = 1;
  } finally { await g.close(); }
})();
