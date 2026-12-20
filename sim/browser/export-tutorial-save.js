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
const { openGame } = require('./harness');

const START = Date.parse('2027-03-01T13:00:00Z');
const FILE = path.join(__dirname, '..', 'fixtures', 'saves', 'post-tutorial-played.json');
const MAX_STEPS = +(process.env.FJ_STEPS || 400);

const STATE = `(()=>{const G=__G,u=G.ui,st=G.st;let tg=null;try{tg=u.pointerTarget&&u.pointerTarget()}catch(e){}
const findBtn=(root,re)=>{let r=null;const walk=o=>{if(r||!o||!o.list)return;o.list.forEach(ch=>{if(r)return;if(ch.label&&re.test(String(ch.label.text).replace(/\\u200c/g,''))&&ch.visible!==false&&ch.alpha>.6){const m=ch.getWorldTransformMatrix();r=[Math.round(m.tx),Math.round(m.ty),ch.label.text]}else walk(ch)})};walk(root);return r};
const mb=u.modal?findBtn(u.modal,/^(Continue|Done|Got it|OK|Give|Nice|Collect|Harvest all|Awesome|Yay|Close|Build|Bake|Buy|Expand|Sell all|Plant )/):(u.tutBox&&u.tutBox.visible?findBtn(u.tutBox,/^(Got it|Let)/):null);
const drag=(()=>{if(!G.tool)return null;const ps=st.plots.filter(p=>plotMode(p)===G.tool);if(!ps.length)return null;return ps.map(p=>{const q=G.farm.toScreen(p.c*16+8,p.r*16+8);return [Math.round(q.x),Math.round(q.y)]})})();
return {tut:st.tut,lv:st.level,gold:st.gold,tg:tg?[Math.round(tg.x),Math.round(tg.y)]:null,modal:!!u.modal,binb:!!G.farm.binBub,mb,drag,scale:G.game.scale.displayScale?[G.game.scale.displayScale.x,G.game.scale.displayScale.y]:[1,1]}})()`;

async function play() {
  const g = await openGame({ start: START, rand: { seed: 1 } });
  const { page } = g;
  const tick = async (ms) => { for (let t = 0; t < ms; t += 50) { await page.evaluate('__fjClock.add(50)'); await page.waitForTimeout(12); } };
  const xy = (p, s) => [p[0] * s.scale[0], p[1] * s.scale[1]];
  // a press the game sees: finger down, held for some real frames, finger up (an instant click lands inside one frame)
  const press = async ([x, y]) => { await page.mouse.move(x, y); await page.mouse.down(); await page.waitForTimeout(150); await page.mouse.up(); };
  const steps = [];
  try {
    await tick(1500); // let the character creator finish opening (a press during its open tween sticks)
    for (let i = 0; i < MAX_STEPS; i++) {
      const s = await page.evaluate(STATE);
      if (s.tut >= 99 && !s.modal) break;
      let did;
      if (s.mb && !s.tg) { await press(xy(s.mb, s)); did = `button ${s.mb[2]}`; }
      else if (s.tg) { await press(xy(s.tg, s)); did = 'pointer'; }
      else if (s.drag) {
        const pts = s.drag.map((p) => xy(p, s));
        await page.mouse.move(...pts[0]); await page.mouse.down();
        await page.waitForTimeout(100);
        for (let k = 1; k < pts.length; k++) { await page.mouse.move(...pts[k], { steps: 6 }); await page.waitForTimeout(60); }
        await page.waitForTimeout(100);
        await page.mouse.up(); did = `drag ${pts.length}`;
      } else if (s.modal) { await press([20, 400]); did = 'outside'; }
      else if (s.binb) { await page.evaluate('__G.ui.openBin()'); did = 'bin'; }
      else { await page.evaluate('__fjClock.add(15000)'); did = 'wait 15 s'; }
      steps.push(`${s.tut} ${did}`);
      if (process.env.FJ_VERBOSE) console.log(i, s.tut, did, s.modal, JSON.stringify(s.tg || s.mb || ""));
      await tick(1300);
    }
    const out = await page.evaluate(() => ({ tut: __G.st.tut, save: JSON.stringify(__G.st), clock: __fjClock.get() }));
    if (out.tut < 99) throw new Error(`tutorial not finished after ${MAX_STEPS} steps (tut ${out.tut}); last: ${steps.slice(-8).join(' | ')}`);
    if (g.errors.length) throw new Error('page errors: ' + g.errors.join(' | '));
    return { ...out, steps, src: g.src.srcHash };
  } finally { await g.close(); }
}

(async () => {
  const r = await play();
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
