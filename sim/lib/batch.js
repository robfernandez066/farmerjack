'use strict';
/* Batch runs: job lists, statistics, target checks, provenance and the report (JSON + Markdown).
   Everything here is a pure function of the run results and the inputs, so a report is byte-identical whatever the
   worker count or the order runs finished in. Only report.runtime (wall time, workers) varies, and it is kept out of
   resultsHash and printed apart. */
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const { execFileSync } = require('child_process');
const { loadProfile, loadTargets, targetsFor } = require('./config');

const ROOT = path.join(__dirname, '..', '..');
const SIM = path.join(__dirname, '..');
const sha = (s) => crypto.createHash('sha256').update(s).digest('hex');

/* Metrics each run reports (lib/player.js); lower is earlier/better for all of them except levelAtEnd. */
const METRICS = [
  { id: 'tutorialActiveMin', label: 'Tutorial done', unit: 'active min', assumed: true },
  { id: 'fishingActiveMin', label: 'Fishing unlocked (L4)', unit: 'active min' },
  { id: 'hazelAvailableActiveMin', label: "Hazel's first request appears", unit: 'active min' },
  { id: 'millActiveMin', label: 'Mill built', unit: 'active min' },
  { id: 'hazelWaitHours', label: "Hazel's first request done after it appeared", unit: 'hours' },
  { id: 'blacksmithDay', label: 'Blacksmith unlocked (L12)', unit: 'day' },
  { id: 'level19Day', label: 'Level 19', unit: 'day' },
  { id: 'levelAtEnd', label: 'Level at the end', unit: 'level', higher: true },
  { id: 'playedMinutes', label: 'Active minutes played', unit: 'min', higher: true },
];

function seedList(cfg) {
  if (Array.isArray(cfg.seeds)) return cfg.seeds.slice();
  const { from = 1, count } = cfg.seeds;
  return Array.from({ length: count }, (_, i) => from + i);
}

/* Every (profile, seed) pair, in report order. */
function jobs(cfg) {
  if (!Array.isArray(cfg.profiles)) throw new Error('batch config: profiles must be resolved to a list first');
  const seeds = seedList(cfg);
  return cfg.profiles.flatMap((profile) => seeds.map((seed) => ({ profile, seed, days: cfg.days })));
}

/* Nearest-rank quantile; runs that never got there sort last (Infinity) and are never dropped. */
function quantile(sorted, q) {
  if (!sorted.length) return null;
  return sorted[Math.max(0, Math.ceil(q * sorted.length) - 1)];
}
const missing = (v) => v == null;
const fin = (v) => (Number.isFinite(v) ? +v.toFixed(2) : null);

function dist(runs, id) {
  const vals = runs.map((r) => (missing(r.metrics[id]) ? Infinity : r.metrics[id])).sort((x, y) => x - y);
  const notReached = runs.filter((r) => missing(r.metrics[id])).map((r) => r.seed);
  const got = vals.filter(Number.isFinite);
  return {
    reached: got.length, runs: runs.length, notReachedSeeds: notReached,
    p10: fin(quantile(vals, 0.1)), p50: fin(quantile(vals, 0.5)), p90: fin(quantile(vals, 0.9)),
    min: got.length ? fin(got[0]) : null, max: got.length ? fin(got[got.length - 1]) : null,
  };
}

const within = (v, t) => !missing(v) && (t.min == null || v >= t.min) && (t.max == null || v <= t.max);

function evaluate(runs, t) {
  const outside = runs.filter((r) => !within(r.metrics[t.metric], t)).map((r) => r.seed);
  const share = runs.length ? (runs.length - outside.length) / runs.length : 0;
  let value, pass;
  if (t.stat === 'total') {
    value = runs.reduce((s, r) => s + (r.metrics[t.metric] || 0), 0);
    pass = (t.min == null || value >= t.min) && (t.max == null || value <= t.max);
  } else if (t.stat === 'median') {
    const vals = runs.map((r) => (missing(r.metrics[t.metric]) ? Infinity : r.metrics[t.metric])).sort((x, y) => x - y);
    value = quantile(vals, 0.5);
    pass = Number.isFinite(value) && (t.min == null || value >= t.min) && (t.max == null || value <= t.max);
    value = fin(value);
  } else {
    value = +share.toFixed(4);
    pass = share >= t.minShare;
  }
  const m = METRICS.find((x) => x.id === t.metric);
  return {
    id: t.id, metric: t.metric, stat: t.stat, min: t.min ?? null, max: t.max ?? null, minShare: t.minShare ?? null,
    value, shareWithin: +share.toFixed(4), seedsOutside: outside,
    result: m && m.assumed ? 'assumed' : pass ? 'pass' : 'fail',
    source: t.source,
  };
}

function summarize(runs, targets) {
  const byProfile = {};
  for (const r of runs) (byProfile[r.profile] = byProfile[r.profile] || []).push(r);
  const out = {};
  for (const [id, rs] of Object.entries(byProfile)) {
    const tg = targetsFor(targets, id);
    out[id] = {
      runs: rs.length,
      targetStatus: tg.status,
      targetNote: tg.note,
      metrics: Object.fromEntries(METRICS.map((m) => [m.id, dist(rs, m.id)])),
      targets: tg.targets.map((t) => evaluate(rs, t)),
      deadlocks: rs.filter((r) => r.deadlock.length).map((r) => ({ seed: r.seed, reasons: r.deadlock })),
      invalid: rs.filter((r) => r.violations.length).map((r) => ({ seed: r.seed, count: r.violations.length, first: r.violations.slice(0, 3) })),
      reloadFailed: rs.filter((r) => r.reload === false).map((r) => r.seed),
    };
  }
  return out;
}

/* ---- provenance ---- */
function hashDir(dir, filter) {
  const files = fs.readdirSync(dir).filter(filter).sort();
  const per = Object.fromEntries(files.map((f) => [f, sha(fs.readFileSync(path.join(dir, f))).slice(0, 16)]));
  return { combined: sha(files.map((f) => `${f}:${per[f]}`).join('\n')).slice(0, 16), files: per };
}
function git(args) { try { return execFileSync('git', args, { cwd: ROOT, encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] }).trim(); } catch { return null; } }

function provenance() {
  return {
    gameSource: hashDir(path.join(ROOT, 'src', 'js'), (f) => f.endsWith('.js')),
    simulator: hashDir(path.join(SIM, 'lib'), (f) => f.endsWith('.js')),
    gitCommit: git(['rev-parse', 'HEAD']),
    gitDirty: (() => { // tracked files only: build stamps and sim/out are not inputs (untracked src/js files are in the source hash anyway)
       const s = git(['status', '--porcelain', '--untracked-files=no', '--', 'src', 'sim']); return s == null ? null : s.length > 0; })(),
    node: process.version.split('.')[0],
    timezone: 'America/New_York',
  };
}

function buildReport({ cfg, runs, runtime }) {
  runs = runs.slice().sort((x, y) => (x.profile < y.profile ? -1 : x.profile > y.profile ? 1 : x.seed - y.seed));
  const targets = loadTargets();
  const slim = runs.map(({ log, ...r }) => r);
  const report = {
    kind: 'farmerjack-sim-batch',
    version: 1,
    batch: cfg,
    seeds: seedList(cfg),
    provenance: provenance(),
    profiles: Object.fromEntries(cfg.profiles.map((id) => [id, loadProfile(id)])),
    targets,
    caveats: [
      'Pacing targets are PROVISIONAL and the profiles are UNCALIBRATED (Rob, Dec 19). Do not change the economy from these numbers.',
      'The tutorial is scene code and is not simulated: tutorialActiveMin is the profile\'s assumed value, shown as "assumed".',
      'Not modelled yet: building upgrades, coop/barn/kitchen goods, quests and achievement claims, mine, town, festivals, pet. Orders for goods the player cannot make are declined, and gold has no late sinks, so late levels and gold are not comparable to real play.',
      'Runs that never reach a milestone stay in every statistic (counted as later than any value) and are listed by seed.',
    ],
    summary: summarize(slim, targets),
    runs: slim,
  };
  report.resultsHash = sha(JSON.stringify({ summary: report.summary, runs: report.runs })).slice(0, 16);
  report.runtime = runtime;
  return report;
}

/* ---- Markdown ---- */
function fmt(v, unit) { return v == null ? 'not reached' : `${v}${unit === 'day' ? '' : ''}`; }
function seedsText(s, max = 20) { return s.length ? s.slice(0, max).join(', ') + (s.length > max ? ` (+${s.length - max} more)` : '') : 'none'; }

function markdown(rep) {
  const L = [];
  const p = rep.provenance;
  L.push(`# FarmerJack simulation batch: ${rep.batch.name}`, '');
  L.push(`**Results hash ${rep.resultsHash}** (identical for any worker count or run order).`, '');
  for (const c of rep.caveats) L.push(`> ${c}`);
  L.push('', '## Inputs', '');
  L.push(`- Game source hash ${p.gameSource.combined} (src/js, per-file hashes in the JSON report); simulator hash ${p.simulator.combined}`);
  L.push(`- Git commit ${p.gitCommit || 'unknown'}${p.gitDirty ? ' (with uncommitted changes in src/ or sim/)' : ''}; Node ${p.node}; timezone ${p.timezone}`);
  L.push(`- Batch config: ${JSON.stringify(rep.batch)}`);
  L.push(`- Seeds (${rep.seeds.length} per profile): ${seedsText(rep.seeds, 30)}`);
  L.push(`- Profiles (full parameters in the JSON report): ${Object.values(rep.profiles).map((x) => `${x.id}${x.calibrated ? '' : ' (uncalibrated)'}`).join(', ')}`);
  for (const [id, s] of Object.entries(rep.summary)) {
    L.push('', `## ${rep.profiles[id].label || id} (${s.runs} runs, targets ${s.targetStatus})`, '');
    if (s.targetNote) L.push(`_${s.targetNote}_`, '');
    L.push('| Target | Bound | Result | Value | Share within | Seeds outside |', '|---|---|---|---|---|---|');
    for (const t of s.targets) {
      const bound = [t.min != null ? `>= ${t.min}` : '', t.max != null ? `<= ${t.max}` : ''].filter(Boolean).join(' and ') + (t.stat === 'share' ? ` for ${Math.round(t.minShare * 100)}% of runs` : ` (${t.stat})`);
      L.push(`| ${t.id} | ${bound} | ${t.result.toUpperCase()} | ${t.stat === 'share' ? Math.round(t.value * 1000) / 10 + '%' : fmt(t.value)} | ${Math.round(t.shareWithin * 1000) / 10}% | ${seedsText(t.seedsOutside)} |`);
    }
    L.push('', '| Milestone | Unit | Reached | p10 | median | p90 | Seeds not reached |', '|---|---|---|---|---|---|---|');
    for (const m of METRICS) {
      const d = s.metrics[m.id];
      L.push(`| ${m.label}${m.assumed ? ' (assumed)' : ''} | ${m.unit} | ${d.reached}/${d.runs} | ${fmt(d.p10)} | ${fmt(d.p50)} | ${fmt(d.p90)} | ${seedsText(d.notReachedSeeds)} |`);
    }
    L.push('', `Deadlocks: ${s.deadlocks.length ? s.deadlocks.map((x) => `seed ${x.seed} (${x.reasons.join('; ')})`).join(', ') : 'none'}.`);
    L.push(`Invalid states: ${s.invalid.length ? s.invalid.map((x) => `seed ${x.seed}: ${x.count} (${x.first.map((v) => v.id).join(', ')})`).join('; ') : 'none'}.`);
    L.push(`Save reload failures: ${s.reloadFailed.length ? s.reloadFailed.join(', ') : 'none'}.`);
  }
  L.push('', '## Runtime (not part of the results)', '', `${rep.runtime.runs} runs on ${rep.runtime.workers} worker(s) in ${(rep.runtime.wallMs / 1000).toFixed(1)} s.`, '');
  return L.join('\n');
}

module.exports = { jobs, seedList, summarize, evaluate, dist, quantile, buildReport, markdown, provenance, METRICS };
