'use strict';
/* Baseline captures of player actions that still live inside Phaser scene/menu methods.

   Why constant randomness: these methods also roll Math.random for particles and wobble, so with a seeded
   generator the gameplay rolls would shift whenever cosmetic code changes (or when Phase 1 moves cosmetic
   rolls to their own stream). Forcing Math.random() to one value makes every roll's OUTCOME independent of how
   many rolls happen. Running each case at a low, middle and high value covers both sides of every
   "Math.random() < chance" branch (e.g. a double harvest happens at 0.001 and not at 0.999).

   Each case: load the post-tutorial save made by the game, set up the state, call the real scene method,
   wait for its timers (level-up checks run on delays), and record which save fields changed.

   Usage: node browser/capture-actions.js           write fixtures/actions/*.json
          node browser/capture-actions.js --check   compare the live game against them (Phase 1 refactor gate) */
const fs = require('fs');
const path = require('path');
const { openGame, sourceInfo } = require('./harness');
const { isMetadata } = require('../lib/invariants');
const { leafDiff } = require('../lib/diff');

const OUT = path.join(__dirname, '..', 'fixtures', 'actions');
const SAVE = require('../fixtures/saves/post-tutorial.json');
const START = Date.parse(SAVE.start) + 3600000;
const RAND = [0.001, 0.5, 0.999];

/* setup(st) and run() are evaluated in the page. Keep each case small: one action. */
const CASES = {
  'plant-wheat': {
    setup: `st.seeds.wheat=5;Object.assign(st.plots[0],{crop:null,w:false,t:0})`,
    run: `__G.farm.touched=new Set();__G.farm.doPlot(st.plots[0],'dibber','wheat')`,
  },
  'plant-autobuy-seed': {
    setup: `st.seeds.wheat=0;st.gold=50;Object.assign(st.plots[0],{crop:null,w:false,t:0})`,
    run: `__G.farm.touched=new Set();__G.farm.doPlot(st.plots[0],'dibber','wheat')`,
  },
  'water': {
    setup: `Object.assign(st.plots[0],{crop:'wheat',w:false,t:0,f:false,g:0})`,
    run: `__G.farm.touched=new Set();__G.farm.doPlot(st.plots[0],'can')`,
  },
  'harvest-wheat': {
    setup: `Object.assign(st.plots[0],{crop:'wheat',w:true,t:Date.now()-864e5,f:false,g:0})`,
    run: `__G.farm.touched=new Set();__G.farm.doPlot(st.plots[0],'scythe')`,
  },
  'harvest-golden-levelup': {
    setup: `st.xp=119;Object.assign(st.plots[0],{crop:'carrot',w:true,t:Date.now()-864e5,f:false,g:1})`,
    run: `__G.farm.touched=new Set();__G.farm.doPlot(st.plots[0],'scythe')`,
  },
  'buy-expansion': {
    setup: `st.gold=100`,
    run: `__G.ui.buyExpansion(0)`,
  },
  'buy-expansion-refused': {
    setup: `st.gold=5`,
    run: `__G.ui.buyExpansion(0)`,
  },
};

async function capture(name, c, r) {
  const g = await openGame({ start: START, rand: { seed: 1 }, save: SAVE.save });
  try {
    await g.page.evaluate(`(()=>{const st=__G.st;if(__G.ui.modal)__G.ui.closeModal(true,true);${c.setup};})()`);
    await g.page.waitForTimeout(300);
    const before = await g.page.evaluate('JSON.stringify(__G.st)');
    const d0 = await g.page.evaluate('__fjDraws()');
    await g.page.evaluate(`(()=>{const st=__G.st;__fjRand({const:${r}});${c.run};})()`);
    await g.page.waitForTimeout(2500); // level-up checks and coin flights run on timers (still under the constant)
    const after = await g.page.evaluate('JSON.stringify(__G.st)');
    const draws = (await g.page.evaluate('__fjDraws()')) - d0;
    const diff = leafDiff(JSON.parse(before), JSON.parse(after));
    return { rand: r, diff, mathRandomCalls: draws, errors: g.errors };
  } finally { await g.close(); }
}

(async () => {
  const check = process.argv.includes('--check');
  const only = process.argv.filter((a) => !a.startsWith('--')).slice(2);
  const SRC = sourceInfo();
  console.log(`game code: ${SRC.mode}, src ${SRC.srcHash}; index.html on disk is ${SRC.diskFresh ? 'up to date' : 'STALE (not used)'}`);
  fs.mkdirSync(OUT, { recursive: true });
  let bad = 0;
  for (const [name, c] of Object.entries(CASES)) {
    if (only.length && !only.includes(name)) continue;
    const runs = [];
    for (const r of RAND) runs.push(await capture(name, c, r));
    const doc = { case: name, src: SRC.srcHash, setup: c.setup, run: c.run, start: new Date(START).toISOString(), save: 'fixtures/saves/post-tutorial.json', runs: runs.map(({ rand, diff, errors }) => ({ rand, diff, errors })) };
    const file = path.join(OUT, `${name}.json`);
    const summary = runs.map((x) => `rand ${x.rand}: ${x.diff.length} fields changed, ${x.mathRandomCalls} Math.random calls${x.errors.length ? ', ERRORS ' + x.errors.join(' | ') : ''}`).join('; ');
    if (check) {
      const want = fs.existsSync(file) ? JSON.parse(fs.readFileSync(file, 'utf8')) : null;
      const same = want && JSON.stringify(want.runs) === JSON.stringify(doc.runs);
      if (!same) bad++;
      console.log(`${same ? 'SAME   ' : 'CHANGED'} ${name}  ${summary}`);
    } else {
      fs.writeFileSync(file, JSON.stringify(doc, null, 1) + '\n');
      console.log(`wrote ${name}  ${summary}`);
    }
    if (runs.some((x) => x.errors.length)) bad++;
    if (/-refused$/.test(name)) for (const x of runs) {
      const real = x.diff.filter((d) => !isMetadata(d.path));
      if (real.length) { bad++; console.log(`  REFUSED ACTION CHANGED GAMEPLAY at rand ${x.rand}: ${real.map((d) => d.path).join(', ')}`); }
    }
  }
  if (bad) process.exitCode = 1;
})();
