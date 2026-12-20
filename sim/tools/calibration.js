'use strict';
/* EXPERIMENTAL: calibrate a player profile against one or more recorded playtests, scoring behaviour (what the player
   does) as well as speed (when milestones happen).

   node tools/calibration.js [--config config/calibration/optimizer.json] [--seeds N] [--workers N] [--out DIR] [--quick]

   Rob (Dec 20): keep the Optimizer calibration experimental; make the simulated player's behaviour accurate (crop
   choice, stock, order priorities, selling); try a completed-tutorial start; compare activity counts alongside
   milestones; support several independent recordings; avoid overfitting to one player. Standard profiles, game rules
   and economy unchanged.

   How it works:
   - Every recording is summarized (tools/calibrate.js). The settings it can measure (drag gestures, taps, tutorial
     length, fishing times, ads) come from it; with several recordings, the median of those that have the data.
     Nothing is fitted to the milestones: measured inputs + generic behaviour rules, then compared.
   - Factors (switched on and off together for the sensitivity test): the measured groups, the completed-tutorial
     start, and the behaviour rules. Every combination runs on the same seeds; each factor's share of the gap is its
     Shapley value (its average effect over every order of switching the factors on).
   - Scores per recording: milestones (mean |ln(model / player)| and the signed mean) and activity (mean
     |ln((model + 1) / (player + 1))| over the listed rule counts within the player's active minutes). Pooled = mean
     over recordings.
   - Overfitting checks: robustness (each behaviour setting moved alone), hold-out (one recording: measure from its
     first part, score the rest; several of one player type: leave one out), and a 14-day run of the calibrated profile
     next to the profile as is (no violations or deadlocks, where it ends up). */
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const os = require('os');
const { Worker, isMainThread, parentPort, workerData } = require('worker_threads');
const { loadProfile, checkProfile } = require('../lib/config');
const { summarize, profileInputs } = require('./calibrate');

const ROOT = path.join(__dirname, '..');
const DEF_CONFIG = path.join(ROOT, 'config', 'calibration', 'optimizer.json');
const MILES = ['L3', 'L4', 'L5', 'L6', 'L7', 'L8', 'L9', 'L10', 'L11', 'L12', 'L13', 'expansion2', 'expansion3', 'expansion4', 'firstFish', 'hazelAvailable', 'millBuilt', 'firstPlank', 'hazelDone', 'farmhouseTier1', 'coopBuilt', 'firstEgg', 'barnBuilt', 'creameryBuilt'];
const RENAME = { millAdd: 'actBake' }; // logger name -> simulator rule name

const med = (v) => { v = v.filter(Number.isFinite).sort((x, y) => x - y); if (!v.length) return null; const m = v.length >> 1; return +(v.length % 2 ? v[m] : (v[m - 1] + v[m]) / 2).toFixed(3); };
const hash = (b) => crypto.createHash('sha256').update(b).digest('hex').slice(0, 16);
const getPath = (o, p) => p.split('.').reduce((x, k) => (x == null ? x : x[k]), o);
const setPath = (o, p, v) => { const ks = p.split('.'); let x = o; ks.slice(0, -1).forEach((k) => { x[k] = { ...(x[k] || {}) }; x = x[k]; }); x[ks[ks.length - 1]] = v; };
const merge = (a, b) => { const o = { ...a }; for (const [k, v] of Object.entries(b || {})) o[k] = v && typeof v === 'object' && !Array.isArray(v) && a && typeof a[k] === 'object' ? merge(a[k], v) : v; return o; };

function loadCal(file = DEF_CONFIG) { const c = JSON.parse(fs.readFileSync(file, 'utf8')); c._file = file; return c; }
/* Factors switched on and off together. The start is not one: every variant starts from the primary baseline
   (lib/starts.js DEFAULT_START, the played tutorial) unless the config names another start. */
function factorNames(cal) { return [...Object.keys(cal.measured), 'behavior']; }

/* Recordings: summary, measured inputs, successful rule counts (simulator names). opts.untilActiveMin: only the start. */
function loadRecording(cal, r, base, opts = {}) {
  const log = JSON.parse(fs.readFileSync(path.join(ROOT, r.file), 'utf8'));
  const s = summarize(log, opts);
  /* Activity is compared over the same post-tutorial period: the player's rule calls after their tutorial ended, and
     the model's in as many active minutes after its (simulated) start. null = not comparable (no tutorial end). */
  const pt = s.postTutorial;
  const counts = pt ? Object.fromEntries(Object.entries(pt.okActions).map(([k, v]) => [RENAME[k] || k, v])) : null;
  return { ...r, summary: s, inputs: profileInputs(s, base), counts, window: pt ? pt.minutes : null, minutes: s.activeMinutes, milestones: s.milestones, fileHash: hash(fs.readFileSync(path.join(ROOT, r.file))) };
}

/* Measured setting values: median over ONLY the recordings that measured each one (arrays element by element: a
   recording with no epic reel says nothing about epic reels). Unmeasured values stay null and the profile's own value
   is used (profileFor), so a missing measurement never pulls the pooled value toward a default. */
function measuredValues(recs) {
  const keys = new Set(recs.flatMap((r) => Object.keys(r.inputs)));
  const out = {};
  for (const k of keys) {
    const vs = recs.map((r) => r.inputs[k]).filter((v) => v != null);
    if (!vs.length) continue;
    if (Array.isArray(vs[0])) { const a = vs[0].map((_, i) => med(vs.map((v) => v[i]).filter((x) => x != null))); if (a.some((x) => x != null)) out[k] = a; }
    else if (typeof vs[0] === 'boolean') out[k] = vs.filter(Boolean).length * 2 > vs.length;
    else out[k] = k.endsWith('plotsPerGesture') ? Math.round(med(vs)) : med(vs);
  }
  return out;
}

/* The profile with the chosen factors on; extra = {path: value} on top (robustness). */
function profileFor(cal, factors, values, extra = {}) {
  let p = loadProfile(cal.profile);
  // arrays: measured elements replace the profile's, unmeasured (null) elements keep it
  const put = (k) => { const v = values[k]; if (v == null) return; setPath(p, k, Array.isArray(v) ? v.map((x, i) => (x == null ? getPath(p, k)[i] : x)) : v); };
  for (const f of factors) {
    if (cal.measured[f]) cal.measured[f].forEach(put);
    if (f === 'behavior') {
      p = merge(p, cal.behavior.profile);
      (cal.behavior.measured || []).forEach(put);
    }
  }
  for (const [k, v] of Object.entries(extra)) setPath(p, k, v);
  p.label = `${p.label} (${factors.length ? factors.join('+') : 'as is'})`;
  p.calibrated = false;
  return checkProfile(p, `${cal.profile}+${factors.join('+') || 'none'}`);
}

function startFor(cal) { return require('../lib/starts').startSave(cal.start || undefined); }

/* One run: milestones (active min from the start of the tutorial, like the recordings) and successful rule counts in
   each post-tutorial window (cutoffs = minutes after the tutorial; the model's active time includes the profile's
   tutorialMinutes before its first action). limit = the profile's first session: a milestone the run never reached
   counts at that time when scoring. */
function runOne(cal, job) {
  const { runPlayer } = require('../lib/player');
  const P = profileFor(cal, job.factors, job.values, job.extra);
  const cut = job.cutoffs.slice().sort((x, y) => x - y);
  const counts = cut.map(() => ({}));
  const tut = P.sessions.tutorialMinutes;
  const r = runPlayer({
    seed: job.seed, profile: P, days: job.days || 1, from: startFor(cal),
    onAction: (rule, res, am) => { if (!res || res.ok === false || rule === 'levelUps') return; cut.forEach((c, i) => { if (am - tut <= c) counts[i][rule] = (counts[i][rule] || 0) + 1; }); },
  });
  return {
    mile: Object.fromEntries(Object.entries(r.milestones).map(([k, v]) => [k, v.activeMin])),
    counts: Object.fromEntries(cut.map((c, i) => [c, counts[i]])),
    limit: P.sessions.firstSessionMinutes,
    violations: r.violations.length, deadlocks: r.deadlock.length, level: r.end.level,
    l19Day: r.metrics.level19Day, blacksmithDay: r.metrics.blacksmithDay, millMin: r.metrics.millActiveMin,
  };
}

/* Milestone medians over ALL runs: a run that never reached a milestone counts at its profile's first-session length
   (censored), so one success out of four gives the session limit as the median, not that one run's time. */
function aggregate(runs, cutoffs) {
  const mile = {};
  const limit = Math.max(...runs.map((r) => r.limit));
  for (const k of MILES) {
    const v = runs.map((r) => r.mile[k]);
    const reached = v.filter((x) => x != null).length;
    const m = med(v.map((x, i) => (x == null ? runs[i].limit : x)));
    mile[k] = { median: reached * 2 > runs.length ? m : null, censored: m, reached };
  }
  const counts = {};
  for (const c of cutoffs) { counts[c] = {}; const rules = new Set(runs.flatMap((r) => Object.keys(r.counts[c] || {}))); for (const k of rules) counts[c][k] = med(runs.map((r) => (r.counts[c] || {})[k] || 0)); }
  return { mile, counts, limit, runs: runs.length, violations: runs.reduce((a, r) => a + r.violations, 0), deadlocks: runs.reduce((a, r) => a + r.deadlocks, 0) };
}

/* Score one aggregated variant against one recording. after: only milestones the player reached after that minute.
   Milestones use the censored median (runs that missed one count at the profile's session limit). A recording with no
   comparable milestone (or no tutorial end, for activity) gets null for that part, never NaN. */
function score(cal, agg, rec, after = null) {
  const per = {};
  let abs = 0, signed = 0, n = 0;
  for (const k of MILES) {
    const t = rec.milestones[k];
    if (t == null || !(t > 0) || (after != null && t <= after)) continue;
    const l = Math.log(agg.mile[k].censored / t);
    per[k] = +l.toFixed(3); abs += Math.abs(l); signed += l; n++;
  }
  const milestones = n ? { abs: +(abs / n).toFixed(3), signed: +(signed / n).toFixed(3), n, per } : null;
  let activity = null;
  if (rec.counts && rec.window != null && agg.counts[rec.window]) {
    const act = {};
    let aAbs = 0;
    const cnt = agg.counts[rec.window];
    for (const k of cal.activity) { const l = Math.log(((cnt[k] || 0) + 1) / ((rec.counts[k] || 0) + 1)); act[k] = +l.toFixed(3); aAbs += Math.abs(l); }
    activity = { abs: +(aAbs / cal.activity.length).toFixed(3), window: rec.window, per: act };
  }
  return { milestones, activity };
}
/* Mean over the recordings that HAVE each score (null where none does). */
function pooled(scores) {
  const mean = (xs) => (xs.length ? +(xs.reduce((a, b) => a + b, 0) / xs.length).toFixed(3) : null);
  const ms = scores.map((s) => s.milestones).filter(Boolean), ac = scores.map((s) => s.activity).filter(Boolean);
  return { milestones: { abs: mean(ms.map((m) => m.abs)), signed: mean(ms.map((m) => m.signed)), recordings: ms.length }, activity: { abs: mean(ac.map((a) => a.abs)), recordings: ac.length } };
}

async function runJobs(cal, jobs, workers) {
  const out = new Array(jobs.length);
  let next = 0, done = 0;
  await new Promise((resolve, reject) => {
    const n = Math.min(workers, jobs.length);
    let live = n;
    for (let w = 0; w < n; w++) {
      const wk = new Worker(__filename, { workerData: { calFile: cal._file } });
      const feed = () => { if (next < jobs.length) { const i = next++; wk.postMessage({ i, job: jobs[i] }); } else wk.terminate().then(() => { if (--live === 0) resolve(); }); };
      wk.on('message', (m) => { out[m.i] = m.r; if (++done % 250 === 0) process.stderr.write(`  ${done}/${jobs.length} runs\n`); feed(); });
      wk.on('error', reject);
      feed();
    }
  });
  return out; // in job order, whatever the worker timing
}

/* A batch of variants (each = factors + values + extra) over the seeds; returns aggregated results in variant order. */
async function runVariants(cal, variants, seeds, cutoffs, workers, days = 1) {
  const jobs = [];
  variants.forEach((v, vi) => seeds.forEach((seed) => jobs.push({ vi, factors: v.factors, values: v.values, extra: v.extra || {}, seed, cutoffs, days })));
  const res = await runJobs(cal, jobs, workers);
  return variants.map((_, vi) => res.filter((__, j) => jobs[j].vi === vi));
}

function subsets(names) { const all = []; for (let m = 0; m < 1 << names.length; m++) all.push(names.filter((_, i) => m & (1 << i))); return all; }
const fact = (n) => (n <= 1 ? 1 : n * fact(n - 1));
function shapley(names, combos, val) {
  const N = names.length, out = {};
  for (const f of names) {
    let v = 0;
    for (const S of combos) {
      if (S.includes(f)) continue;
      const w = (fact(S.length) * fact(N - S.length - 1)) / fact(N);
      v += w * (val(S) - val(names.filter((n) => S.includes(n) || n === f)));
    }
    out[f] = +v.toFixed(3);
  }
  return out;
}

async function main() {
  const args = process.argv.slice(2);
  const opt = (k, d) => { const i = args.indexOf(k); return i >= 0 ? args[i + 1] : d; };
  const cal = loadCal(path.resolve(opt('--config', DEF_CONFIG)));
  const quick = args.includes('--quick');
  const base = loadProfile(cal.profile);
  const recs = cal.recordings.map((r) => loadRecording(cal, r, base));
  const values = measuredValues(recs);
  const names = factorNames(cal);
  const seeds = Array.from({ length: +opt('--seeds', quick ? 6 : cal.seeds.count) }, (_, i) => cal.seeds.from + i);
  const workers = +opt('--workers', Math.max(1, os.cpus().length));
  const outDir = path.resolve(opt('--out', path.join(ROOT, 'out', 'calibration')));
  const cutoffs = [...new Set(recs.map((r) => r.window).filter((w) => w != null))];
  const t0 = Date.now();
  const sc = (agg) => recs.map((r) => score(cal, agg, r));
  const key = (c) => c.join('+');

  // 1. every combination of the factors
  const combos = quick ? [[], names] : subsets(names);
  process.stderr.write(`${combos.length} factor combinations x ${seeds.length} seeds on ${workers} workers\n`);
  const comboRuns = await runVariants(cal, combos.map((c) => ({ factors: c, values })), seeds, cutoffs, workers);
  const res = {};
  combos.forEach((c, i) => { const agg = aggregate(comboRuns[i], cutoffs); const s = sc(agg); res[key(c)] = { factors: c, ...agg, scores: s, pooled: pooled(s) }; });
  const baseline = res[''], full = res[key(names)];
  const sh = quick ? null : {
    milestonesSigned: shapley(names, combos, (S) => res[key(S)].pooled.milestones.signed),
    milestonesAbs: shapley(names, combos, (S) => res[key(S)].pooled.milestones.abs),
    activityAbs: shapley(names, combos, (S) => res[key(S)].pooled.activity.abs),
  };

  // 2. robustness: each behaviour setting moved alone, everything else calibrated
  const rob = [];
  if (!quick) for (const [k, vals] of Object.entries(cal.robustness || {})) for (const v of vals) rob.push({ key: k, value: v, factors: names, values, extra: { [k]: v } });
  const robRuns = quick ? [] : await runVariants(cal, rob, seeds, cutoffs, workers);
  const robustness = rob.map((r, i) => { const agg = aggregate(robRuns[i], cutoffs); return { key: r.key, value: r.value, pooled: pooled(sc(agg)) }; });

  // 3. hold-out
  const holdOut = [];
  const groups = {};
  recs.forEach((r) => { (groups[r.player] = groups[r.player] || []).push(r); });
  for (const [g, rs] of Object.entries(groups)) {
    if (rs.length >= 2) {
      for (const r of rs) {
        const others = rs.filter((x) => x !== r);
        const [runs] = await runVariants(cal, [{ factors: names, values: measuredValues(others) }], seeds, cutoffs, workers);
        holdOut.push({ kind: 'leave-one-out', group: g, recording: r.id, measuredFrom: others.map((x) => x.id), score: score(cal, aggregate(runs, cutoffs), r) });
      }
    } else {
      const r = rs[0], fit = cal.holdOut.fitMinutes;
      const early = loadRecording(cal, r, base, { untilActiveMin: fit });
      const [runs] = await runVariants(cal, [{ factors: names, values: measuredValues([early]) }], seeds, cutoffs, workers);
      holdOut.push({ kind: 'split', group: g, recording: r.id, fitMinutes: fit, measuredFrom: `${r.id} first ${fit} active min`, values: measuredValues([early]), scoreAfter: score(cal, aggregate(runs, cutoffs), r, fit), fullFitScoreAfter: score(cal, full, r, fit) });
    }
  }

  // 4. 14 days: the profile as is vs calibrated (sanity, not a target)
  const longSeeds = seeds.slice(0, quick ? 2 : 8);
  const [asIs14, cal14] = await runVariants(cal, [{ factors: [], values }, { factors: names, values }], longSeeds, [], workers, 14);
  const long = (runs) => ({ runs: runs.length, violations: runs.reduce((a, r) => a + r.violations, 0), deadlocks: runs.reduce((a, r) => a + r.deadlocks, 0), levelDay14: med(runs.map((r) => r.level)), l19Day: med(runs.map((r) => r.l19Day)), blacksmithDay: med(runs.map((r) => r.blacksmithDay)) });

  const report = {
    kind: 'calibration', experimental: true, profile: cal.profile, config: path.relative(ROOT, cal._file), configHash: hash(fs.readFileSync(cal._file)),
    source: require('../lib/batch').provenance(), seeds, quick, seconds: 0,
    recordings: recs.map((r) => ({ id: r.id, player: r.player, note: r.note, file: r.file, fileHash: r.fileHash, minutes: r.minutes, milestones: r.milestones, counts: r.counts, inputs: r.inputs })),
    values, factors: names, baseline: slim(baseline), calibrated: slim(full), shapley: sh,
    oneAtATime: quick ? null : Object.fromEntries(names.map((n) => [n, res[n].pooled])),
    leaveOneOut: quick ? null : Object.fromEntries(names.map((n) => [n, res[key(names.filter((x) => x !== n))].pooled])),
    robustness, holdOut, days14: { asIs: long(asIs14), calibrated: long(cal14) },
  };
  report.resultsHash = hash(JSON.stringify([Object.values(res).map((r) => [r.factors, r.mile, r.counts]), robustness, holdOut, report.days14]));
  report.seconds = Math.round((Date.now() - t0) / 1000);
  fs.mkdirSync(outDir, { recursive: true });
  const stem = `calibration-${cal.profile}`;
  fs.writeFileSync(path.join(outDir, `${stem}.json`), JSON.stringify({ ...report, all: quick ? res : undefined }, null, 1));
  fs.writeFileSync(path.join(outDir, `${stem}.md`), markdown(cal, report, recs));
  console.log(`milestones |gap| ${baseline.pooled.milestones.abs} -> ${full.pooled.milestones.abs}, activity |gap| ${baseline.pooled.activity.abs} -> ${full.pooled.activity.abs}; results ${report.resultsHash}; ${report.seconds} s -> ${outDir}`);
}
const slim = (r) => ({ factors: r.factors, mile: r.mile, counts: r.counts, violations: r.violations, deadlocks: r.deadlocks, scores: r.scores, pooled: r.pooled });

function markdown(cal, r, recs) {
  const L = [];
  const x = (v) => (v == null ? 'not reached' : v);
  const times = (l) => `${Math.exp(Math.abs(l)).toFixed(2)}x`;
  const label = (n) => (cal.measured[n] ? `Measured: ${n}` : cal.behavior.label);
  const f = (v) => (v == null || Number.isNaN(v) ? 'n/a' : v);
  L.push(`# ${cal.profile} calibration against recorded playtests (EXPERIMENTAL)`, '');
  L.push(`Recordings: ${r.recordings.map((x) => `\`${x.id}\` (${x.player}, ${x.minutes} active min)`).join(', ')}. ${r.seeds.length} seeds per variant, first session only. Results hash ${r.resultsHash}. No game rule, economy value or profile file changed; the calibrated settings exist only in \`${r.config}\`.`, '');
  L.push('Scores: **milestones** = mean |ln(model / player)| over the milestones the player reached (0 = same times; 0.2 is about 1.22x off either way). The model time is the median over ALL runs, a run that missed the milestone counting at the profile\'s first-session length. **Activity** = mean |ln((model + 1) / (player + 1))| over the rule counts below, over the same number of active minutes after the tutorial. Lower is better. Every variant starts from the completed-tutorial save.', '');
  L.push('| | Milestones (signed) | Milestones |gap| | Activity |gap| |', '|---|---|---|---|');
  L.push(`| ${cal.profile} as is | ${r.baseline.pooled.milestones.signed} (${times(r.baseline.pooled.milestones.signed)} ${r.baseline.pooled.milestones.signed > 0 ? 'slower' : 'faster'}) | ${r.baseline.pooled.milestones.abs} | ${r.baseline.pooled.activity.abs} |`);
  L.push(`| Calibrated | ${r.calibrated.pooled.milestones.signed} (${times(r.calibrated.pooled.milestones.signed)} ${r.calibrated.pooled.milestones.signed > 0 ? 'slower' : 'faster'}) | ${r.calibrated.pooled.milestones.abs} | ${r.calibrated.pooled.activity.abs} |`, '');
  if (r.shapley) {
    L.push('## What explains the difference (Shapley shares)', '', 'How much of the as-is to calibrated change each factor accounts for, averaged over every order of switching the factors on. Negative = that factor alone moves the score the wrong way.', '');
    L.push('| Factor | Milestones (signed) | Milestones |gap| | Activity |gap| | Alone: milestones / activity | All but this: milestones / activity |', '|---|---|---|---|---|---|');
    for (const n of r.factors) L.push(`| ${label(n)} | ${r.shapley.milestonesSigned[n]} | ${r.shapley.milestonesAbs[n]} | ${r.shapley.activityAbs[n]} | ${r.oneAtATime[n].milestones.abs} / ${r.oneAtATime[n].activity.abs} | ${r.leaveOneOut[n].milestones.abs} / ${r.leaveOneOut[n].activity.abs} |`);
    L.push('');
  }
  for (const rec of recs) {
    const b = r.baseline, c = r.calibrated;
    L.push(`## ${rec.id}: milestones (active minutes, median run)`, '', `| Milestone | ${rec.id} | As is | Calibrated | Calibrated / player |`, '|---|---|---|---|---|');
    const cell = (m) => `${m.median == null ? `not reached by most runs (scored at ${m.censored})` : m.median}${m.reached < r.seeds.length ? ` (${m.reached}/${r.seeds.length} runs)` : ''}`;
    for (const k of MILES) { const t = rec.milestones[k]; if (t == null) continue; const cm = c.mile[k]; L.push(`| ${k} | ${t} | ${cell(b.mile[k])} | ${cell(cm)} | ${(cm.censored / t).toFixed(2)}x |`); }
    if (rec.counts) {
      L.push('', `## ${rec.id}: activity in the ${rec.window} active minutes after the tutorial (successful rule calls; model = median run over the same minutes after its start)`, '', `| Rule | ${rec.id} | As is | Calibrated |`, '|---|---|---|---|');
      for (const k of cal.activity) L.push(`| ${k} | ${rec.counts[k] || 0} | ${(b.counts[rec.window] || {})[k] || 0} | ${(c.counts[rec.window] || {})[k] || 0} |`);
      L.push('');
    } else L.push('', `${rec.id}: no tutorial end in the log, so its activity is not compared.`, '');
  }
  L.push('## Overfitting checks', '');
  if (r.robustness.length) {
    L.push('Robustness: each behaviour setting moved alone, everything else calibrated (pooled scores).', '', '| Setting | Value | Milestones signed | Milestones |gap| | Activity |gap| |', '|---|---|---|---|---|');
    for (const x2 of r.robustness) L.push(`| ${x2.key} | ${x2.value} | ${x2.pooled.milestones.signed} | ${x2.pooled.milestones.abs} | ${x2.pooled.activity.abs} |`);
    L.push('');
  }
  for (const h of r.holdOut) {
    if (h.kind === 'split') L.push(h.scoreAfter.milestones ? `Hold-out (${h.recording}): settings measured from the first ${h.fitMinutes} active minutes only, scored on the ${h.scoreAfter.milestones.n} milestones reached after that: |gap| ${h.scoreAfter.milestones.abs} (signed ${h.scoreAfter.milestones.signed}), vs ${h.fullFitScoreAfter.milestones.abs} with settings measured from the whole recording.` : `Hold-out (${h.recording}): no milestones after ${h.fitMinutes} minutes to score.`);
    else L.push(`Leave one out (${h.group}): ${h.recording} scored with settings from ${h.measuredFrom.join(', ')}: milestones |gap| ${f(h.score.milestones && h.score.milestones.abs)}, activity |gap| ${f(h.score.activity && h.score.activity.abs)}.`);
  }
  const d = r.days14;
  L.push('', `14 days (${d.asIs.runs} seeds, sanity only): as is ends level ${d.asIs.levelDay14}, L19 day ${x(d.asIs.l19Day)}, Blacksmith day ${x(d.asIs.blacksmithDay)}; calibrated ends level ${d.calibrated.levelDay14}, L19 day ${x(d.calibrated.l19Day)}, Blacksmith day ${x(d.calibrated.blacksmithDay)}. Violations ${d.asIs.violations} / ${d.calibrated.violations}, deadlocks ${d.asIs.deadlocks} / ${d.calibrated.deadlocks}.`, '');
  if (d.calibrated.l19Day != null && (d.asIs.l19Day == null || d.calibrated.l19Day < d.asIs.l19Day)) {
    L.push('## Future balance investigation (not acted on)', '', `Level 19 comes much earlier with the calibrated behaviour (day ${d.calibrated.l19Day} vs ${x(d.asIs.l19Day)}; level ${d.calibrated.levelDay14} vs ${d.asIs.levelDay14} by day 14). Order-first play (stock every crop, fill every order) is far stronger than the XP curve assumes. Documented in sim/README.md "Future balance investigations"; no balance change until reviewed.`, '');
  }
  L.push('## Settings used', '', '| Setting | Value | From |', '|---|---|---|');
  for (const [k, v] of Object.entries(r.values)) L.push(`| ${k} | ${JSON.stringify(v)} | measured (median of ${r.recordings.length} recording${r.recordings.length > 1 ? 's' : ''}) |`);
  for (const [k, v] of Object.entries(cal.behavior.profile.decisions || {})) L.push(`| decisions.${k} | ${JSON.stringify(v)} | behaviour rule (not fitted) |`);
  L.push(`| start | ${cal.start || require('../lib/starts').DEFAULT_START} | primary baseline (lib/starts.js) for every variant |`, '');
  return L.join('\n') + '\n';
}

if (!isMainThread) {
  const cal = loadCal(workerData.calFile);
  parentPort.on('message', (m) => parentPort.postMessage({ i: m.i, r: runOne(cal, m.job) }));
} else if (require.main === module && process.argv[2] === '--markdown') {
  // re-render the .md from a saved .json report: node tools/calibration.js --markdown <report.json>
  const rep = JSON.parse(fs.readFileSync(process.argv[3], 'utf8'));
  const cal = loadCal(path.join(ROOT, rep.config));
  const base = loadProfile(cal.profile);
  process.stdout.write(markdown(cal, rep, cal.recordings.map((r) => loadRecording(cal, r, base))));
} else if (require.main === module) {
  main().catch((e) => { console.error(e.stack || e); process.exitCode = 1; });
}
module.exports = { loadCal, loadRecording, measuredValues, profileFor, startFor, runOne, aggregate, score, pooled, factorNames, MILES };
