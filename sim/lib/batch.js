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
  // Phase 2B: calendar time beside active time, the production buildings, upgrades, economy, shortages, sessions
  { id: 'millElapsedHours', label: 'Mill built', unit: 'calendar hours' },
  { id: 'blacksmithActiveMin', label: 'Blacksmith unlocked (L12)', unit: 'active min' },
  { id: 'blacksmithElapsedHours', label: 'Blacksmith unlocked (L12)', unit: 'calendar hours' },
  { id: 'level19ActiveMin', label: 'Level 19', unit: 'active min' },
  { id: 'level19ElapsedHours', label: 'Level 19', unit: 'calendar hours' },
  { id: 'coopDay', label: 'Chicken Coop built', unit: 'day' },
  { id: 'barnDay', label: 'Dairy Barn built', unit: 'day' },
  { id: 'kitchenDay', label: 'Jam Kitchen built', unit: 'day' },
  { id: 'creameryDay', label: 'Creamery placed', unit: 'day' },
  { id: 'firstUpgradeDay', label: 'First building upgrade', unit: 'day' },
  { id: 'firstToolUpgradeDay', label: 'First tool upgrade', unit: 'day' },
  { id: 'farmhouseTier2Day', label: 'Farmhouse tier 2 (Farmhouse)', unit: 'day' },
  { id: 'farmhouseTierAtEnd', label: 'Farmhouse tier at the end', unit: 'tier', higher: true },
  { id: 'goldEarned', label: 'Gold earned', unit: 'gold', higher: true },
  { id: 'goldSpent', label: 'Gold spent', unit: 'gold', higher: true },
  { id: 'goldAtEnd', label: 'Gold at the end', unit: 'gold', higher: true },
  { id: 'shortGoldMin', label: 'Length of the sessions that ran short of gold (whole sessions, not waiting time)', unit: 'min' },
  { id: 'shortPlanksMin', label: 'Length of the sessions that ran short of planks (whole sessions, not waiting time)', unit: 'min' },
  { id: 'shortNailsMin', label: 'Length of the sessions that ran short of nails (whole sessions, not waiting time)', unit: 'min' },
  { id: 'sessionOverrunMaxSec', label: 'Longest session overrun (finishing a reel or tree)', unit: 's' },
];

/* Medians of a per-run map (e.g. gold earned by source), over ALL runs of the profile (a run without the key counts 0). */
function medianMap(runs, get) {
  const keys = [...new Set(runs.flatMap((r) => Object.keys(get(r) || {})))].sort();
  return Object.fromEntries(keys.map((k) => [k, fin(quantile(runs.map((r) => (get(r) || {})[k] || 0).sort((x, y) => x - y), 0.5))]));
}
/* Upgrade affordability: per target, how many runs saw it unlocked / affordable / bought, and the median delays
   (active minutes and calendar hours) from unlocked to affordable and from affordable to bought. */
function upgradeSummary(runs) {
  const ids = [...new Set(runs.flatMap((r) => Object.keys(r.upgrades || {})))];
  const med = (v) => fin(quantile(v.slice().sort((x, y) => x - y), 0.5));
  const out = {};
  for (const id of ids) {
    const us = runs.map((r) => (r.upgrades || {})[id]).filter(Boolean);
    const aff = us.filter((u) => u.eligible && u.affordable), bot = us.filter((u) => u.affordable && u.bought);
    out[id] = {
      eligible: us.filter((u) => u.eligible).length, affordable: aff.length, bought: bot.length,
      medianDay: med(us.filter((u) => u.eligible).map((u) => u.eligible.day)),
      waitToAffordActiveMin: med(aff.map((u) => u.affordable.activeMin - u.eligible.activeMin)),
      waitToAffordHours: med(aff.map((u) => u.affordable.elapsedHours - u.eligible.elapsedHours)),
      affordToBuyActiveMin: med(bot.map((u) => u.bought.activeMin - u.affordable.activeMin)),
    };
  }
  return Object.fromEntries(Object.entries(out).sort(([, x], [, y]) => (x.medianDay ?? 99) - (y.medianDay ?? 99) || 0));
}

/* Per resource: how many purchases it held up (unlocked, but short of it), and for how long (calendar hours, active
   minutes from one look to the next). One purchase can be held up by two resources at once. */
function delaySummary(runs) {
  const by = {};
  for (const r of runs) for (const [id, u] of Object.entries(r.upgrades || {})) for (const [k, d] of Object.entries(u.delay || {})) {
    const b = (by[k] = by[k] || { h: [], m: [], ids: {} });
    b.h.push(d.hours); b.m.push(d.activeMin); b.ids[id] = (b.ids[id] || 0) + 1;
  }
  const med = (v) => fin(quantile(v.slice().sort((x, y) => x - y), 0.5));
  return Object.fromEntries(Object.keys(by).sort().map((k) => [k, { purchasesPerRun: +(by[k].h.length / runs.length).toFixed(1), medianHours: med(by[k].h), medianActiveMin: med(by[k].m),
    top: Object.entries(by[k].ids).sort(([x, m], [y, n]) => n - m || (x < y ? -1 : 1)).slice(0, 4).map(([id]) => id) }]));
}

function seedList(cfg) {
  if (Array.isArray(cfg.seeds)) return cfg.seeds.slice();
  const { from = 1, count } = cfg.seeds;
  return Array.from({ length: count }, (_, i) => from + i);
}

/* Every (profile, seed) pair, in report order. */
function jobs(cfg) {
  if (!Array.isArray(cfg.profiles)) throw new Error('batch config: profiles must be resolved to a list first');
  const seeds = seedList(cfg);
  return cfg.profiles.flatMap((profile) => seeds.map((seed) => ({ profile, seed, days: cfg.days, start: cfg.start || require('./starts').DEFAULT_START, systems: cfg.systems || [], ...(cfg.build ? { build: cfg.build } : {}), ...(cfg.record ? { record: true } : {}), ...(cfg.packs ? { packs: cfg.packs } : {}), ...(cfg.detail ? { detail: true } : {}) })));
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
      economy: rs[0].economy ? { medianEarned: medianMap(rs, (r) => r.economy.earned), medianSpent: medianMap(rs, (r) => r.economy.spent), unbookedRuns: rs.filter((r) => r.economy.unbooked).map((r) => r.seed) } : null,
      shortages: rs[0].shortages ? { medianMinutes: medianMap(rs, (r) => r.shortages.minutes), medianSessions: medianMap(rs, (r) => r.shortages.sessions), ...(rs[0].shortages.playMinutes ? { medianPlayMinutes: medianMap(rs, (r) => r.shortages.playMinutes), delays: delaySummary(rs) } : {}) } : null,
      upgrades: rs[0].upgrades ? upgradeSummary(rs) : null,
      time: rs[0].time ? { medianActiveMinByArea: medianMap(rs, (r) => r.time.activeMinByArea), medianSessions: fin(quantile(rs.map((r) => r.sessions.count).sort((x, y) => x - y), 0.5)), medianBudgetUsedShare: fin(quantile(rs.map((r) => r.sessions.usedMin / r.sessions.budgetMin).sort((x, y) => x - y), 0.5)) } : null,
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

function buildReport({ cfg, runs, runtime, safety = null }) {
  runs = runs.slice().sort((x, y) => (x.profile < y.profile ? -1 : x.profile > y.profile ? 1 : x.seed - y.seed));
  const targets = loadTargets();
  const slim = runs.map(({ log, ...r }) => r);
  const report = {
    kind: 'farmerjack-sim-batch',
    version: 2,
    batch: cfg,
    seeds: seedList(cfg),
    provenance: provenance(),
    profiles: Object.fromEntries(cfg.profiles.map((id) => [id, loadProfile(id)])),
    systems: Object.fromEntries(cfg.profiles.map((id) => [id, require('./systems').systemsFor(id, cfg.systems)])), // Phase 3A settings used (empty = none)
    targets,
    caveats: [
      'Pacing targets are PROVISIONAL and the profiles are UNCALIBRATED (Rob, Dec 19). Do not change the economy from these numbers.',
      'The tutorial is scene code and is not simulated: tutorialActiveMin is the profile\'s assumed value, shown as "assumed".',
      'Phase 2B models production (coop, barn, Mill, Jam Kitchen, Creamery), building and farmhouse upgrades, the Blacksmith (nails, tools) and quest/achievement/daily-gift claims. Phases 3A to 3D add, only when the batch lists them (batch.systems), Fish Monger boosts, journal claims, the Town Board, the town shop, the wishing well, festival giving, the pet, commissions, the Peddler, sprinklers, compost, beehives, fruit trees, the greenhouse, sheep and the Loom, the Market Wagon, the mine, the Jeweler and the Museum. Not modelled: town restoration, shooting stars, decor. Orders for goods the player cannot make are declined.',
      'Deadlocks: "detected" = a simulated run got stuck. Safety probes (lib/safety.js) start from chosen broke states; they are evidence, not a proof that progression can never deadlock.',
      'Runs that never reach a milestone stay in every statistic (counted as later than any value) and are listed by seed.',
    ],
    summary: summarize(slim, targets),
    safety,
    runs: slim,
  };
  report.resultsHash = sha(JSON.stringify({ summary: report.summary, safety: report.safety, runs: report.runs })).slice(0, 16);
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
    const kv = (o) => Object.entries(o || {}).filter(([, v]) => v).map(([k, v]) => `${k} ${v}`).join(', ') || 'none';
    if (s.economy) {
      L.push('', '**Gold by source (median per run over the horizon):** ' + kv(s.economy.medianEarned) + '.');
      L.push('', '**Gold by sink (median per run):** ' + kv(s.economy.medianSpent) + '.');
      if (s.economy.unbookedRuns.length) L.push('', `Gold changes not booked to a source: seeds ${seedsText(s.economy.unbookedRuns)}.`);
    }
    if (s.time) L.push('', `**Active minutes by activity (median per run):** ${kv(s.time.medianActiveMinByArea)}. Sessions per run ${s.time.medianSessions}, budget used ${Math.round((s.time.medianBudgetUsedShare || 0) * 100)}% (median).`);
    if (s.shortages) L.push('', `**Shortages of the next purchase (median per run).** Sessions that met one: ${kv(s.shortages.medianSessions)} (their whole length: ${kv(s.shortages.medianMinutes)} min). None of this is waiting time: the player keeps playing while a purchase is out of reach.${s.shortages.medianPlayMinutes ? ` Active min played with the shortage open: ${kv(s.shortages.medianPlayMinutes)}.` : ''}`);
    if (s.shortages && s.shortages.delays) {
      L.push('', '| Real delay by resource | Purchases it held up per run | Median delay of those (hours) | Median delay (active min) | Held up most often |', '|---|---|---|---|---|');
      for (const [k, d] of Object.entries(s.shortages.delays)) L.push(`| ${k} | ${d.purchasesPerRun} | ${d.medianHours} | ${d.medianActiveMin} | ${d.top.join(', ')} |`);
    }
    if (s.upgrades) {
      L.push('', '| Purchase | Unlocked (runs) | Affordable | Bought | Median day unlocked | Wait to afford (active min) | Wait to afford (hours) | Afford to buy (active min) |', '|---|---|---|---|---|---|---|---|');
      for (const [id, u] of Object.entries(s.upgrades)) L.push(`| ${id} | ${u.eligible} | ${u.affordable} | ${u.bought} | ${fmt(u.medianDay)} | ${fmt(u.waitToAffordActiveMin)} | ${fmt(u.waitToAffordHours)} | ${fmt(u.affordToBuyActiveMin)} |`);
    }
  }
  if (rep.safety) {
    const sf = rep.safety;
    L.push('', '## Progression safety probes (not a proof)', '', `_${sf.caveat}_`, '', `Profile ${sf.profile}, seeds ${sf.seeds.join(', ')}, ${sf.days} days each.`, '');
    L.push('| Probe | Start | Recovered | Income sources used | Levels at the end |', '|---|---|---|---|---|');
    for (const p of sf.probes) L.push(`| ${p.id} | ${p.why} | ${p.recovered}/${p.runs} | ${p.sources.join(', ') || 'none'} | ${p.detail.map((d) => d.levelAtEnd).join(', ')} |`);
  }
  L.push('', '## Runtime (not part of the results)', '', `${rep.runtime.runs} runs on ${rep.runtime.workers} worker(s) in ${(rep.runtime.wallMs / 1000).toFixed(1)} s.`, '');
  return L.join('\n');
}

module.exports = { delaySummary, jobs, seedList, summarize, evaluate, dist, quantile, buildReport, markdown, provenance, METRICS };
