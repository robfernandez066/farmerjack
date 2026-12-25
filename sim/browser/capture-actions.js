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
const { gameplayChanges } = require('../lib/invariants');
const { leafDiff } = require('../lib/diff');

const OUT = path.join(__dirname, '..', 'fixtures', 'actions');
const SAVE = require('../fixtures/saves/post-tutorial.json');
const START = Date.parse(SAVE.start) + 3600000;
const RAND = [0.001, 0.5, 0.999]; // constant rolls; a case with `seq` runs once with that scripted gameplay sequence instead

const { CASES, pinStart } = require('./cases');

/* Press a button by its label inside the open popup (the zero-width breaks the font needs inside 'ft' are ignored): runs the button's own onTap handler (what a tap triggers),
   skipping only the pointer plumbing, so captures do not depend on screen coordinates or tap timing. */
async function clickLabel(page, label, nth = 0) {
  const ok = await page.evaluate(([label, nth]) => {
    const hits = [];
    const walk = (o) => { if (!o || !o.list) return; o.list.forEach((ch) => { if (ch.label && ch.label.text.replace(/\u200c/g, '') === label && ch.visible !== false) hits.push(ch); walk(ch); }); };
    // the popup of whichever scene is in front (farm HUD, pond, woods or mine)
    walk(__G.ui.modal || (__G.fui && __G.fui.modal) || (__G.lui && __G.lui.modal) || (__G.mui && __G.mui.modal));
    const b = hits[nth]; if (!b || typeof b.onTap !== 'function') return false;
    b.onTap(); return true;
  }, [label, nth]);
  if (!ok) throw new Error(`no "${label}" button #${nth} in the open popup`);
}

/* Press the `label` button on the same row as the text containing `near` (e.g. the Cook button of one recipe). */
async function clickNear(page, label, near) {
  const ok = await page.evaluate(([label, near]) => {
    const btns = [], texts = [];
    const walk = (o) => { if (!o || !o.list) return; o.list.forEach((ch) => { if (ch.label && ch.label.text.replace(/\u200c/g, '') === label && ch.visible !== false) btns.push(ch); else if (typeof ch.text === 'string' && ch.text.toLowerCase().includes(near.toLowerCase())) texts.push(ch); walk(ch); }); };
    walk(__G.ui.modal);
    if (!btns.length || !texts.length) return false;
    const y = (o) => o.getWorldTransformMatrix().ty;
    const t = texts[0];
    const b = btns.slice().sort((p, q) => Math.abs(y(p) - y(t)) - Math.abs(y(q) - y(t)))[0];
    if (typeof b.onTap !== 'function') return false;
    b.onTap(); return true;
  }, [label, near]);
  if (!ok) throw new Error(`no "${label}" button next to "${near}" in the open popup`);
}

/* Press the button that shows `text` on it but has no label of its own (a crop with its count, a seed with its price). */
async function clickChild(page, text) {
  const ok = await page.evaluate((text) => {
    let b = null;
    const txt = (o) => (typeof o.text === 'string' ? o.text.replace(/\u200c/g, '') : o.list ? o.list.map(txt).join('') : ''); // numbers are containers of digit texts
    const walk = (o) => { if (!o || !o.list) return; o.list.forEach((ch) => { if (!b && typeof ch.onTap === 'function' && (ch.list || []).some((x) => txt(x) === text)) b = ch; walk(ch); }); };
    walk(__G.ui.modal);
    if (!b) return false;
    b.onTap(); return true;
  }, text);
  if (!ok) throw new Error(`no button showing "${text}" in the open popup`);
}

async function travel(page, scene) {
  const go = scene === 'fish' ? '__G.ui.goFishing()' : scene === 'mine' ? '__G.ui.goMine()' : '__G.ui.goLumber()';
  const ready = scene === 'fish' ? `__G.game.scene.isActive('fish')&&__G.fw&&__G.fui` : scene === 'mine' ? `__G.game.scene.isActive('mineui')&&__G.mw&&__G.mui` : `__G.game.scene.isActive('lum')&&__G.lw&&__G.lui`;
  await page.evaluate(`(()=>{if(__G.ui.modal)__G.ui.closeModal(true,true);${go}})()`);
  await page.waitForFunction(ready, null, { timeout: 15000 });
  await page.waitForTimeout(1500);
  await page.evaluate(`(()=>{for(const u of [__G.fui,__G.lui,__G.mui])if(u&&u.modal)u.closeModal(true,true)})()`);
}

async function capture(name, c, r) {
  let save = SAVE.save;
  save = JSON.parse(JSON.stringify(save));
  if (c.pre) c.pre(save);
  pinStart(save);
  const g = await openGame({ start: START, rand: { seed: 1 }, save });
  try {
    // Tatters comes by himself a few seconds after the farm opens and takes a tile: kept away (or sent off again if he was quicker), so no case depends on how long it runs
    await g.page.evaluate(`(()=>{const F=__G.farm,st=__G.st;F.tatDue=()=>false;if(!st.tatIn)return;F.tatGone();if(F.tatSpr)F.tatSpr.destroy();F.tatSpr=null;delete st.tatIn;delete st.bpos.tatters;if(!Object.keys(st.bpos).length)delete st.bpos})()`);
    // the same for Lark, and the list of seasons he keeps
    await g.page.evaluate(`(()=>{const F=__G.farm,st=__G.st;F.larkDue=()=>false;F.larkHear=()=>{};delete st.heard;if(!st.larkIn)return;F.larkGone();if(F.larkSpr)F.larkSpr.destroy();F.larkSpr=null;delete st.larkIn;delete st.bpos.lark;if(!Object.keys(st.bpos).length)delete st.bpos})()`);
    // and for Vivi
    await g.page.evaluate(`(()=>{const F=__G.farm,st=__G.st;F.viviDue=()=>false;if(!st.viviIn)return;F.viviGone();if(F.viviSpr){F.viviSpr.destroy();F.easelSpr.destroy()}F.viviSpr=F.easelSpr=null;delete st.viviIn;delete st.bpos.easel;if(!Object.keys(st.bpos).length)delete st.bpos})()`);
    // and for Quill, who comes with the Museum
    await g.page.evaluate(`(()=>{const F=__G.farm;F.quillDue=()=>false;if(F.quill)F.quillGone();delete __G.st.quillIn})()`);
    await g.page.evaluate(`(()=>{const st=__G.st;if(__G.ui.modal)__G.ui.closeModal(true,true);${c.setup || ''};})()`);
    if (c.scene) await travel(g.page, c.scene);
    // state the scene's own create() would reset (e.g. the bite on the line) is set once the scene is open
    if (c.sceneSetup) await g.page.evaluate(`(()=>{const st=__G.st;${c.sceneSetup};})()`);
    /* The farm ticks once a second, and the first tick after a setup fills in the day's quests, energy clocks and so on. The
       Build cases start at a level where that happens, so they wait for it: otherwise it lands in the capture on some runs. */
    await g.page.waitForTimeout(/st\.level=12;/.test(c.setup || '') ? 1200 : 300);
    const before = await g.page.evaluate('JSON.stringify(__G.st)');
    const d0 = await g.page.evaluate('__fjDraws()');
    // a number = constant roll for every random caller; {seq:[...]} = only the gameplay generator, scripted value by value
    await g.page.evaluate(`__fjRand(${typeof r === 'number' ? `{const:${r}}` : JSON.stringify({ seq: r.seq })})`);
    const steps = c.steps || [{ eval: c.run }];
    const stepErrors = [];
    for (const s of steps) {
      // a step that throws is recorded as an error of this run (and fails the run), the capture still finishes
      if (s.eval) await g.page.evaluate(`(()=>{const st=__G.st;${s.eval};})()`).catch((e) => stepErrors.push(`step threw: ${String(e.message).split('\n')[0]}`));
      else if (s.click) await clickLabel(g.page, s.click, s.nth);
      else if (s.clickNear) await clickNear(g.page, s.clickNear[0], s.clickNear[1]);
      else if (s.clickChild) await clickChild(g.page, s.clickChild);
      else if (s.wait) await g.page.waitForTimeout(s.wait);
    }
    await g.page.waitForTimeout(2500); // level-up checks and coin flights run on timers (still under the constant)
    const after = await g.page.evaluate('JSON.stringify(__G.st)');
    // optional: outcomes the scene holds outside the save (e.g. the fish on the line), recorded as `result`
    const result = c.probe ? JSON.parse(await g.page.evaluate(`JSON.stringify((()=>{const st=__G.st;return ${c.probe}})())`)) : undefined;
    const draws = (await g.page.evaluate('__fjDraws()')) - d0;
    const diff = leafDiff(JSON.parse(before), JSON.parse(after));
    const errors = [...g.errors, ...stepErrors];
    if (typeof r !== 'number') {
      const over = await g.page.evaluate('__fjSeqOver');
      if (over) errors.push(`scripted sequence too short: ${over} extra gameplay rolls`);
    }
    return { rand: r, diff, result, mathRandomCalls: draws, errors };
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
    for (const r of (c.seq ? [{ seq: c.seq }] : RAND)) runs.push(await capture(name, c, r));
    const doc = { case: name, src: SRC.srcHash, pre: c.pre ? String(c.pre) : undefined, setup: c.setup, sceneSetup: c.sceneSetup, run: c.run, steps: c.steps, scene: c.scene, start: new Date(START).toISOString(), save: 'fixtures/saves/post-tutorial.json', runs: runs.map(({ rand, diff, result, errors }) => ({ rand, diff, result, errors })) };
    const file = path.join(OUT, `${name}.json`);
    const summary = runs.map((x) => `rand ${JSON.stringify(x.rand)}: ${x.diff.length} fields changed, ${x.mathRandomCalls} Math.random calls${x.errors.length ? ', ERRORS ' + x.errors.join(' | ') : ''}`).join('; ');
    if (check) {
      const want = fs.existsSync(file) ? JSON.parse(fs.readFileSync(file, 'utf8')) : null;
      /* `seen` is the game's wall-clock "last here" stamp, written by a 5-second real-time interval (12_boot.js). Whether one
         tick lands inside a capture depends on machine load, not on the code, so it is left out of the comparison. */
      const norm = (runs) => JSON.stringify(runs.map((r) => ({ ...r, diff: r.diff.filter((d) => d.path !== 'seen') })));
      const same = want && norm(want.runs) === norm(doc.runs);
      if (!same) bad++;
      console.log(`${same ? 'SAME   ' : 'CHANGED'} ${name}  ${summary}`);
      if (!same && want) doc.runs.forEach((run, i) => {
        const w = new Map((want.runs[i] || { diff: [] }).diff.map((d) => [d.path, JSON.stringify(d.after)]));
        const n = new Map(run.diff.map((d) => [d.path, JSON.stringify(d.after)]));
        const ch = [...new Set([...w.keys(), ...n.keys()])].filter((p) => p !== 'seen' && w.get(p) !== n.get(p));
        console.log(`   rand ${JSON.stringify(run.rand)}: ${ch.map((p) => `${p} was ${w.has(p) ? w.get(p) : 'unchanged'}, now ${n.has(p) ? n.get(p) : 'unchanged'}`).join('; ')}`);
      });
    } else {
      fs.writeFileSync(file, JSON.stringify(doc, null, 1) + '\n');
      console.log(`wrote ${name}  ${summary}`);
    }
    if (runs.some((x) => x.errors.length)) bad++;
    if (/refused/.test(name)) for (const x of runs) {
      const real = gameplayChanges(x.diff);
      if (real.length) { bad++; console.log(`  REFUSED ACTION CHANGED GAMEPLAY at rand ${x.rand}: ${real.map((d) => d.path).join(', ')}`); }
    }
  }
  if (bad) process.exitCode = 1;
})();
