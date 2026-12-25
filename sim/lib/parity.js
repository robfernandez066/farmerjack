'use strict';
/* Browser vs headless parity: replays a browser capture case (browser/cases.js + fixtures/actions/<case>.json)
   through the shared rules in Node and compares the state changes field by field.
   Fields only the scene/UI layer writes (presentation, hint and guide state, things created by menus) are listed in
   UI_ONLY with the reason; everything else must match exactly. */
const fs = require('fs');
const path = require('path');
const { Simulation } = require('./sim');
const { leafDiff } = require('./diff');
const { isLazyInit } = require('./invariants');

const ROOT = path.join(__dirname, '..');
const SAVE = require('../fixtures/saves/post-tutorial.json');

/* path prefix -> why the headless rule call does not write it */
const UI_ONLY = {
  seen: 'last-seen timestamp, written by the scene save timer (metadata)',
  seedBuyTip: 'one-time hint flag set by the seed tray',
  achSeen: 'achievement red-dot map (HUD)',
  'mill.tut': 'Mill guide step (scene guide state)',
  'lum.woodsHint': 'woods hint flag (scene guide state)',
  tatIn: 'Tatters has arrived (scene, only for show)',
  'bpos.tatters': 'where Tatters put his post when he arrived (scene)',
  larkIn: 'Lark has arrived (scene, only for show)',
  'bpos.lark': 'where Lark put his stump when he arrived (scene)',
  heard: 'seasons whose songs Lark offers (scene)',
  song: 'the song picked with Lark (scene)',
  viviIn: 'Vivi has arrived (scene, only for show)',
  'bpos.easel': 'where Vivi put her easel when she arrived (scene)',
  hints: 'hint queue (UI)',
  hintQ: 'hint queue (UI)',
  guide: 'guide state (UI)',
  gdone: 'guides already shown (UI)',
};
/* The HUD creates today's quest board the moment the board unlocks (a level-up to QUEST_UNLOCK). Only that creation is
   UI-side; every quest progress, claim and chest change is compared (cases start from a pinned board, browser/cases.js). */
const boardCreated = (d) => d.path === 'quest' && d.before === undefined;
const uiOnly = (d) => isLazyInit(d) || boardCreated(d) || uiPath(d.path);
const uiPath = (p) => Object.keys(UI_ONLY).some((k) => (k.endsWith('.') ? p.startsWith(k) : p === k || p.startsWith(k + '.')));

const loadCapture = (name) => {
  const f = path.join(ROOT, 'fixtures', 'actions', `${name}.json`);
  return fs.existsSync(f) ? JSON.parse(fs.readFileSync(f, 'utf8')) : null;
};

/* Rebuild the case's starting state headless, run its `node` action under gameplay roll `r`: a constant, or {seq:[...]}. */
function replay(c, r) {
  let save = SAVE.save;
  save = JSON.parse(JSON.stringify(save));
  if (c.pre) c.pre(save);
  require('../browser/cases').pinStart(save);
  const sim = new Simulation({ seed: 1, start: Date.parse(SAVE.start) + 3600000, save });
  const ctx = sim.game.ctx;
  ctx.__G = sim.G;
  require('vm').runInContext(`(()=>{const st=__G.st;${c.setup || ''};})()`, ctx);
  // travelling there runs the scene's enter(): fishDaily() / lumDaily() (10_fishing.js, 11_lumber_mine.js)
  if (c.scene === 'fish') sim.api.fishDaily();
  if (c.scene === 'woods') sim.api.lumDaily();
  if (c.scene === 'mine') { sim.api.mineSt(); sim.api.mineDaily(); sim.api.mineNextRock(); } // MineUI.enter, MineWorld.setRock
  if (c.sceneSetup) require('vm').runInContext(`(()=>{const st=__G.st;${c.sceneSetup};})()`, ctx); // after travel, as in the browser
  sim.sync();
  const before = sim.snapshot();
  let over = 0;
  if (typeof r === 'number') sim.G.rng = () => r;
  else { const q = r.seq.slice(); let last = q[q.length - 1]; sim.G.rng = () => { if (q.length) return (last = q.shift()); over++; return last; }; }
  const res = c.node(sim.api, sim.st);
  const after = sim.snapshot();
  if (over) throw new Error(`scripted sequence too short: ${over} extra gameplay rolls`);
  return { diff: leafDiff(before, after), res, sim };
}

const key = (d) => JSON.stringify(d.after === undefined ? '<deleted>' : d.after);

/* Compare one run. Returns {missing (browser changed, Node did not), extra (Node changed, browser did not), differ}. */
function compare(browserDiff, nodeDiff) {
  const b = new Map(browserDiff.filter((d) => !uiOnly(d)).map((d) => [d.path, d]));
  const n = new Map(nodeDiff.filter((d) => !uiOnly(d)).map((d) => [d.path, d]));
  const out = { missing: [], extra: [], differ: [] };
  for (const [p, d] of b) {
    if (!n.has(p)) out.missing.push(d);
    else if (key(d) !== key(n.get(p))) out.differ.push({ path: p, browser: d.after, node: n.get(p).after });
  }
  for (const [p, d] of n) if (!b.has(p)) out.extra.push(d);
  return out;
}

module.exports = { UI_ONLY, uiOnly, loadCapture, replay, compare };
