'use strict';
/* EXPERIMENTAL: calibrate the Optimizer profile against Rob's recorded expert playtest, and measure what explains the gap.

   node tools/optimizer-calibration.js [--seeds N] [--out DIR] [--workers N]

   Rob (Dec 20): keep the recording as the expert benchmark; calibrate only the Optimizer (Engaged Casual and Idle Checker
   stay as they are until more playtests come in); sensitivity tests for drag speed, tutorial length, fishing speed and
   player decisions; drag measured as whole gestures; compare milestones AND activity counts; no game rule or economy
   change. config/calibration/optimizer-expert.json lists each factor as profile overrides measured from the recording;
   profiles/optimizer.json itself is not changed.

   What it runs (first session only: the recording is one 40-minute session from a fresh farm):
   - every combination of the factors (2^n), the same seeds for each, so each factor's share of the gap is its Shapley
     value (its average effect over every order of switching the factors on), plus one-at-a-time and leave-one-out;
   - the fully calibrated Optimizer (all factors) compared with Rob's milestones and his rule-call counts over his
     active minutes.
   Gap = mean over shared milestones of ln(model active minutes / Rob's): 0 = same pace, 0.5 = about 1.65x slower. */
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const os = require('os');
const { Worker, isMainThread, parentPort, workerData } = require('worker_threads');
const { loadProfile, checkProfile } = require('../lib/config');
const { summarize } = require('./calibrate');

const ROOT = path.join(__dirname, '..');
const CAL_FILE = path.join(ROOT, 'config', 'calibration', 'optimizer-expert.json');
/* Milestones compared (Rob reached all of them; L2 and the first expansion happen inside his tutorial). */
const MILES = ['L3', 'L4', 'L5', 'L6', 'L7', 'L8', 'L9', 'L10', 'L11', 'expansion2', 'expansion3', 'expansion4', 'firstFish', 'hazelAvailable', 'millBuilt', 'firstPlank', 'hazelDone', 'farmhouseTier1', 'coopBuilt', 'firstEgg', 'barnBuilt'];
/* Logger names that differ from the sim's rule names. */
const RENAME = { millAdd: 'actBake' };
const COUNT_RULES = ['actPlant', 'actWater', 'actHarvest', 'actFulfilOrder', 'actDeclineOrder', 'actSellBin', 'actBuyExpansion', 'actCast', 'actLandFish', 'actChop', 'actFell', 'actTrade', 'actBake', 'actCollectBread', 'actFeedCoop', 'actCollectEggs', 'actFeedBarn', 'actCollectMilk', 'actPlaceBuilding', 'actUpgradeHome', 'actUpgrade', 'actClaimQuest', 'actClaimAch', 'actClaimAllAch', 'actClaimLogin'];

const merge = (a, b) => {
  const o = Array.isArray(a) ? a.slice() : { ...a };
  for (const [k, v] of Object.entries(b || {})) o[k] = v && typeof v === 'object' && !Array.isArray(v) && a && typeof a[k] === 'object' ? merge(a[k], v) : v;
  return o;
};
const med = (v) => { v = v.filter(Number.isFinite).sort((x, y) => x - y); if (!v.length) return null; const m = v.length >> 1; return +(v.length % 2 ? v[m] : (v[m - 1] + v[m]) / 2).toFixed(2); };

function loadCal(file = CAL_FILE) { return JSON.parse(fs.readFileSync(file, 'utf8')); }

/* The base profile with the chosen factors' overrides; validated like a profile file. */
function profileFor(cal, names) {
  let p = loadProfile(cal.base);
  for (const n of names) if (cal.factors[n].profile) p = merge(p, cal.factors[n].profile);
  p = { ...p, label: `${p.label} (${names.length ? names.join('+') : 'as is'})`, calibrated: false };
  return checkProfile(p, `${cal.base}+${names.join('+') || 'none'}`);
}

/* Start save: the post-tutorial fixture (made with Skip tutorial), or with startState the farm as Rob's tutorial left it.
   The expansion is bought with the game's own rule, so plots and starter seeds come from the game. */
function startFor(cal, names) {
  const { Simulation } = require('../lib/sim');
  const POST_TUT = require('../fixtures/saves/post-tutorial.json');
  const f = names.map((n) => cal.factors[n].start).find(Boolean);
  if (!f) return POST_TUT;
  const s = new Simulation({ seed: 0, start: POST_TUT.start, save: POST_TUT.save });
  for (let i = 0; i < f.expansions; i++) {
    s.st.gold += s.api.EXPANSIONS[i].cost;
    const r = s.do('actBuyExpansion', i);
    if (!r.ok) throw new Error(`startState: expansion ${i} refused (${r.why})`);
  }
  s.st.gold = f.goldAfterExpansion;
  s.st.xp = f.xp;
  return { start: POST_TUT.start, save: s.exportSave() };
}

/* One run: milestones (active min) and rule counts within the benchmark's active minutes. */
function runOne(cal, names, seed, minutes) {
  const { runPlayer } = require('../lib/player');
  const P = profileFor(cal, names);
  const counts = {};
  const r = runPlayer({ seed, profile: P, days: 1, from: startFor(cal, names), onAction: (rule, res, am) => { if (am <= minutes && res && res.ok !== false && rule !== 'levelUps') counts[rule] = (counts[rule] || 0) + 1; } });
  const mile = Object.fromEntries(Object.entries(r.milestones).map(([k, v]) => [k, v.activeMin]));
  return { mile, counts, violations: r.violations.length, played: r.metrics.playedMinutes, session: P.sessions.firstSessionMinutes };
}

function aggregate(runs) {
  const mile = {}, counts = {};
  for (const k of MILES) { const v = runs.map((r) => r.mile[k]); mile[k] = { median: med(v), reached: v.filter((x) => x != null).length }; }
  for (const k of COUNT_RULES) counts[k] = med(runs.map((r) => r.counts[k] || 0));
  return { mile, counts, violations: runs.reduce((a, r) => a + r.violations, 0), runs: runs.length };
}

/* ln ratio per milestone; a milestone not reached by the median run counts at the session's length (flagged). */
function gap(agg, bench, session) {
  const per = {};
  let sum = 0, n = 0;
  for (const k of MILES) {
    const rob = bench.milestones[k];
    if (rob == null) continue;
    const m = agg.mile[k].median ?? session;
    per[k] = +Math.log(m / rob).toFixed(3);
    sum += per[k]; n++;
  }
  return { mean: +(sum / n).toFixed(3), per };
}

/* Successful rule calls after the last reset (the same start summarize() uses). */
function okCounts(log) {
  const ev = log.events.slice().sort((x, y) => x.rt - y.rt);
  let r = 0;
  ev.forEach((e, i) => { if (e.k === 'reset') r = i; });
  const c = {};
  for (const e of ev.slice(r)) if (e.k === 'act' && e.ok) { const k = RENAME[e.name] || e.name; c[k] = (c[k] || 0) + 1; }
  return c;
}

function subsets(names) {
  const all = [];
  for (let m = 0; m < 1 << names.length; m++) all.push(names.filter((_, i) => m & (1 << i)));
  return all;
}

async function main() {
  const args = process.argv.slice(2);
  const opt = (k, d) => { const i = args.indexOf(k); return i >= 0 ? args[i + 1] : d; };
  const cal = loadCal();
  const names = Object.keys(cal.factors);
  const seeds = Array.from({ length: +opt('--seeds', cal.seeds.count) }, (_, i) => cal.seeds.from + i);
  const workers = +opt('--workers', Math.max(1, os.cpus().length));
  const outDir = path.resolve(opt('--out', path.join(ROOT, 'out', 'calibration')));
  const bench = summarize(JSON.parse(fs.readFileSync(path.join(ROOT, cal.benchmark), 'utf8')));
  // Rob's rule calls that succeeded (the model counts only successful ones; refused waters on wet plots are common)
  const robCounts = okCounts(JSON.parse(fs.readFileSync(path.join(ROOT, cal.benchmark), 'utf8')));
  const minutes = bench.activeMinutes;
  const combos = subsets(names);
  const t0 = Date.now();
  process.stderr.write(`${combos.length} factor combinations x ${seeds.length} seeds on ${workers} workers\n`);
  // seeds are tagged by index so results land in seed order whatever the worker timing
  const raw = await runAllIndexed(cal, combos, seeds, minutes, workers);
  const session = loadProfile(cal.base).sessions.firstSessionMinutes;
  const res = {};
  for (const c of combos) { const key = c.join('+'); const agg = aggregate(raw.get(key)); res[key] = { factors: c, ...agg, gap: gap(agg, bench, session) }; }
  const G = (c) => res[c.join('+')].gap.mean;
  // Shapley value of each factor on the mean gap, and on each milestone
  const fact = (n) => (n <= 1 ? 1 : n * fact(n - 1));
  const N = names.length;
  const shap = {}, shapMile = {};
  for (const f of names) {
    let v = 0;
    const per = {};
    for (const S of combos) {
      if (S.includes(f)) continue;
      const w = (fact(S.length) * fact(N - S.length - 1)) / fact(N);
      const withF = names.filter((n) => S.includes(n) || n === f);
      v += w * (G(S) - G(withF));
      for (const k of Object.keys(res[''].gap.per)) per[k] = (per[k] || 0) + w * (res[S.join('+')].gap.per[k] - res[withF.join('+')].gap.per[k]);
    }
    shap[f] = +v.toFixed(3);
    shapMile[f] = Object.fromEntries(Object.entries(per).map(([k, x]) => [k, +x.toFixed(3)]));
  }
  const base = res[''], full = res[names.join('+')];
  const report = {
    kind: 'optimizer-calibration', experimental: true,
    source: sourceInfo(), config: path.relative(ROOT, CAL_FILE), configHash: hash(fs.readFileSync(CAL_FILE)),
    benchmark: { file: cal.benchmark, hash: hash(fs.readFileSync(path.join(ROOT, cal.benchmark))), activeMinutes: minutes, milestones: bench.milestones, counts: robCounts, drag: bench.measured.drag },
    seeds, days: 1, runsPerCombination: seeds.length, combinations: combos.length, seconds: Math.round((Date.now() - t0) / 1000),
    factors: Object.fromEntries(names.map((n) => [n, { label: cal.factors[n].label, source: cal.factors[n].source, overrides: cal.factors[n].profile || cal.factors[n].start }])),
    baseline: base, calibrated: full,
    oneAtATime: Object.fromEntries(names.map((n) => [n, G([n])])),
    leaveOneOut: Object.fromEntries(names.map((n) => [n, G(names.filter((x) => x !== n))])),
    shapley: shap, shapleyByMilestone: shapMile,
    resultsHash: hash(JSON.stringify(Object.values(res).map((r) => [r.factors, r.mile, r.counts, r.gap]))),
    all: res,
  };
  fs.mkdirSync(outDir, { recursive: true });
  fs.writeFileSync(path.join(outDir, 'optimizer-calibration.json'), JSON.stringify(report, null, 1));
  fs.writeFileSync(path.join(outDir, 'optimizer-calibration.md'), markdown(report, names));
  console.log(`baseline gap ${base.gap.mean}, calibrated gap ${full.gap.mean}; shapley ${JSON.stringify(shap)}; results ${report.resultsHash}; ${report.seconds} s -> ${outDir}`);
}

async function runAllIndexed(cal, combos, seeds, minutes, workers) {
  const jobs = [];
  for (const c of combos) seeds.forEach((sd, i) => jobs.push({ c, sd, i }));
  const out = new Map(combos.map((c) => [c.join('+'), new Array(seeds.length)]));
  let next = 0, done = 0;
  await new Promise((resolve, reject) => {
    const n = Math.min(workers, jobs.length);
    let live = n;
    for (let w = 0; w < n; w++) {
      const wk = new Worker(__filename, { workerData: { calFile: CAL_FILE, minutes } });
      const feed = () => { if (next < jobs.length) wk.postMessage(jobs[next++]); else wk.terminate().then(() => { if (--live === 0) resolve(); }); };
      wk.on('message', (m) => { out.get(m.c.join('+'))[m.i] = m.r; done++; if (done % 250 === 0) process.stderr.write(`  ${done}/${jobs.length} runs\n`); feed(); });
      wk.on('error', reject);
      feed();
    }
  });
  return out;
}

const hash = (b) => crypto.createHash('sha256').update(b).digest('hex').slice(0, 16);
const sourceInfo = () => require('../lib/batch').provenance();

function markdown(r, names) {
  const L = [];
  const x = (v) => (v == null ? 'not reached' : v);
  const ratio = (m, rob) => (m == null ? '' : `${(m / rob).toFixed(2)}x`);
  L.push('# Optimizer calibration against Rob\'s expert playtest (EXPERIMENTAL)', '');
  L.push(`Benchmark: \`${r.benchmark.file}\` (${r.benchmark.activeMinutes} active minutes from a fresh farm, hash ${r.benchmark.hash}). Model: the Optimizer profile, first session only, ${r.runsPerCombination} seeds per variant, ${r.combinations} factor combinations. Results hash ${r.resultsHash}. No game rule, economy value, Engaged Casual or Idle Checker setting was changed.`, '');
  L.push('Gap = mean over the milestones of ln(model / Rob): 0 is the same pace; 0.5 is about 1.65x slower.', '');
  L.push(`**Baseline Optimizer gap ${r.baseline.gap.mean} (about ${Math.exp(r.baseline.gap.mean).toFixed(2)}x Rob's times). Calibrated gap ${r.calibrated.gap.mean} (about ${Math.exp(r.calibrated.gap.mean).toFixed(2)}x).**`, '');
  L.push('## Where the gap comes from', '', '| Factor | Share of the gap (Shapley) | Alone | Everything except this |', '|---|---|---|---|');
  const tot = r.baseline.gap.mean - r.calibrated.gap.mean;
  for (const n of names) L.push(`| ${r.factors[n].label} | ${r.shapley[n]} (${tot ? Math.round((100 * r.shapley[n]) / tot) : 0}%) | ${r.oneAtATime[n]} | ${r.leaveOneOut[n]} |`);
  L.push(`| Left over (calibrated vs Rob) | ${r.calibrated.gap.mean} | | |`, '');
  L.push('"Share" is how much of the baseline gap each factor closes, averaged over every order of switching the factors on (they add up to baseline minus calibrated). "Alone" = gap with only that factor on; "everything except" = gap with all the others on.', '');
  L.push('## Milestones (active minutes, median)', '', '| Milestone | Rob | Optimizer as is | Calibrated Optimizer | Calibrated / Rob |', '|---|---|---|---|---|');
  for (const k of MILES) { const rob = r.benchmark.milestones[k]; const b = r.baseline.mile[k], c = r.calibrated.mile[k]; L.push(`| ${k} | ${rob} | ${x(b.median)} | ${x(c.median)}${c.reached < r.runsPerCombination ? ` (${c.reached}/${r.runsPerCombination} runs)` : ''} | ${ratio(c.median, rob)} |`); }
  L.push('', `## Activity in the first ${r.benchmark.activeMinutes} active minutes (rule calls that succeeded; model = median run)`, '', '| Rule | Rob | Optimizer as is | Calibrated |', '|---|---|---|---|');
  for (const k of COUNT_RULES) { const rob = r.benchmark.counts[k] || 0; if (!rob && !r.baseline.counts[k] && !r.calibrated.counts[k]) continue; L.push(`| ${k} | ${rob} | ${r.baseline.counts[k]} | ${r.calibrated.counts[k]} |`); }
  L.push('', 'Rob\'s counts include the tutorial; the model\'s start after it (the tutorial is not simulated).', '');
  L.push('## Factors (overrides on profiles/optimizer.json; measured from the recording)', '');
  for (const n of names) L.push(`- **${r.factors[n].label}** \`${JSON.stringify(r.factors[n].overrides)}\`: ${r.factors[n].source}`);
  const d = r.benchmark.drag;
  L.push('', `Drag measurement: ${d.drags} drags, ${d.plotsPerDragMedian} plots per drag (median, mean ${d.plotsPerDragMean}); farming runs (${d.runs}) took ${d.effectivePerPlotSeconds} s per plot overall, fit ${d.gestureSeconds} s per drag (finger down, tool or seed switch, ${d.otherTapsPerDrag} other taps per drag) + ${d.perPlotSeconds} s per plot. The 0.03 s between plots inside one drag is only part of it.`);
  L.push('', `Invariant violations in all runs: ${Object.values(r.all).reduce((a, v) => a + v.violations, 0)}.`);
  return L.join('\n') + '\n';
}

if (!isMainThread) {
  const cal = loadCal(workerData.calFile);
  parentPort.on('message', (j) => parentPort.postMessage({ c: j.c, i: j.i, r: runOne(cal, j.c, j.sd, workerData.minutes) }));
} else if (require.main === module) {
  main().catch((e) => { console.error(e.stack || e); process.exitCode = 1; });
}
module.exports = { profileFor, startFor, runOne, loadCal, gap, MILES };
