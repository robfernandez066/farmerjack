'use strict';
/* Configurable batch runner.

   node tools/batch.js [--config smoke|standard|<file.json>] [--workers N] [--seeds N] [--days N]
                       [--profiles a,b] [--start skip|played] [--systems none|approved|all|approved,<ids>|boosts,journal,board,shop,well] [--out DIR] [--strict]
                       [--build public] [--record] [--detail] [--packs pigs,field3,cannery,sugar] [--tune '{"pigs":{"feed":2}}']

   Runs every (profile, seed) pair of the batch config through lib/player.js on N worker threads and writes
   <out>/<name>.json (everything: provenance, config, profiles, seeds, per-run results) and <name>.md (summary).
   Results are sorted by (profile, seed) before any statistic, so the report is the same for any worker count.

   --build public plays the game as players get it (no ads, no purchases); --record adds every day's farm to each run and
   reloads its save once a week. Neither is on by default, so baselines keep their hash.

   --packs switches after-launch content on (src/js/04d_packs.js) that the players then ignore; the systems pigs, field3, cannery and
   sugar switch it on and use it. --tune changes test values for the run. --detail adds what those tests compare (work, orders, truffles).

   Exit code 1 when any run has an invalid state, a deadlock or a save that does not reload. Pacing targets are
   provisional, so missing them is reported but only fails the run with --strict. */
const os = require('os');
const fs = require('fs');
const path = require('path');
process.env.TZ = 'America/New_York'; // before any Date use; worker threads share the process timezone
const { Worker, isMainThread, parentPort, workerData } = require('worker_threads');

const SIM = path.join(__dirname, '..');

if (!isMainThread) {
  const { runPlayer } = require('../lib/player');
  const { loadProfile } = require('../lib/config');
  if (Intl.DateTimeFormat().resolvedOptions().timeZone !== 'America/New_York') throw new Error('worker timezone is not America/New_York');
  const cache = {};
  /* start (lib/starts.js): 'played' (default: the farm as the real tutorial leaves it) or 'skip' (the Skip tutorial
     save, for historical regression comparisons with the Phase 2A/2B reports). */
  const { startSave } = require('../lib/starts');
  const { systemsFor } = require('../lib/systems');
  for (const j of workerData.jobs) {
    const profile = (cache[j.profile] = cache[j.profile] || loadProfile(j.profile));
    parentPort.postMessage(runPlayer({ seed: j.seed, profile, days: j.days, from: startSave(j.start), systems: systemsFor(j.profile, j.systems), build: j.build, record: j.record, packs: j.packs, detail: j.detail }));
  }
  return;
}

const { jobs, buildReport, markdown } = require('../lib/batch');
const { listProfiles } = require('../lib/config');
const { DEFAULT_START, startSave } = require('../lib/starts');

function parseArgs(argv) {
  const o = {};
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (!a.startsWith('--')) throw new Error(`unknown argument ${a}`);
    const k = a.slice(2);
    if (k === 'strict' || k === 'record' || k === 'detail') o[k] = true;
    else o[k] = argv[++i];
  }
  return o;
}

function loadBatch(name) {
  const file = name.endsWith('.json') ? path.resolve(name) : path.join(SIM, 'config', 'batches', `${name}.json`);
  const cfg = JSON.parse(fs.readFileSync(file, 'utf8'));
  delete cfg._about;
  return cfg;
}

/* Run jobs on `workers` threads (jobs dealt round-robin); returns results in any order. */
function runJobs(list, workers) {
  workers = Math.max(1, Math.min(workers, list.length));
  const parts = Array.from({ length: workers }, () => []);
  list.forEach((j, i) => parts[i % workers].push(j));
  const results = [];
  return Promise.all(parts.map((part) => new Promise((resolve, reject) => {
    const w = new Worker(__filename, { workerData: { jobs: part } });
    w.on('message', (r) => { results.push(r); if (process.stderr.isTTY) process.stderr.write(`\r${results.length}/${list.length} runs`); });
    w.on('error', reject);
    w.on('exit', (c) => (c ? reject(new Error(`worker exited ${c}`)) : resolve()));
  }))).then(() => results);
}

async function runBatch(cfg, { workers = os.availableParallelism ? os.availableParallelism() : os.cpus().length } = {}) {
  const t = Date.now();
  const list = jobs(cfg);
  const runs = await runJobs(list, workers);
  if (runs.length !== list.length) throw new Error(`expected ${list.length} runs, got ${runs.length}`);
  // worst-case probes (lib/safety.js), apart from the runs: a separate question from detected deadlocks
  const safety = cfg.safety ? require('../lib/safety').runSafety({ profile: require('../lib/config').loadProfile(cfg.safety.profile), seeds: cfg.safety.seeds, days: cfg.safety.days }) : null;
  return buildReport({ cfg, runs, safety, runtime: { wallMs: Date.now() - t, workers: Math.max(1, Math.min(workers, list.length)), runs: list.length } });
}

async function main() {
  const o = parseArgs(process.argv.slice(2));
  const cfg = loadBatch(o.config || 'smoke');
  if (o.seeds) cfg.seeds = { from: 1, count: +o.seeds };
  if (o.days) cfg.days = +o.days;
  if (o.start && o.start !== (cfg.start || DEFAULT_START)) cfg.name = `${cfg.name}-${o.start}`;
  cfg.start = o.start || cfg.start || DEFAULT_START; // recorded in the report's batch config
  /* Phase 3A systems: --systems none|all|board,well (default none = the historical player). Recorded in the config. */
  const { parseSystems } = require('../lib/systems');
  if (o.systems != null) cfg.systems = parseSystems(o.systems);
  cfg.systems = parseSystems(cfg.systems);
  if (cfg.systems.length && o.systems != null) cfg.name = `${cfg.name}-${String(o.systems).replace(/,/g, '+')}`;
  if (o.build && o.build !== 'dev') { if (o.build !== 'public') throw new Error(`unknown build ${o.build} (dev | public)`); cfg.build = o.build; cfg.name = `${cfg.name}-${o.build}`; }
  if (o.record) cfg.record = true;
  if (o.detail) cfg.detail = true;
  if (o.packs || o.tune) { const { PACKS } = require('../lib/systems'); cfg.packs = { on: [...new Set([...(o.packs || '').split(',').filter(Boolean), ...PACKS.filter((k) => cfg.systems.includes(k))])], tune: o.tune ? JSON.parse(o.tune) : null }; if (o.packs) cfg.name = `${cfg.name}-packs`; }
  if (o.profiles) cfg.profiles = o.profiles.split(',');
  if (!cfg.profiles || cfg.profiles === 'all') cfg.profiles = listProfiles();
  startSave(cfg.start); // unknown names fail here, before any run
  const rep = await runBatch(cfg, { workers: o.workers ? +o.workers : undefined });
  if (process.stderr.isTTY) process.stderr.write('\n');
  const out = path.resolve(o.out || path.join(SIM, 'out'));
  fs.mkdirSync(out, { recursive: true });
  fs.writeFileSync(path.join(out, `${cfg.name}.json`), JSON.stringify(rep, null, 1));
  const md = markdown(rep);
  fs.writeFileSync(path.join(out, `${cfg.name}.md`), md);
  console.log(md);
  console.log(`Wrote ${path.join(out, cfg.name)}.json and .md`);
  const hard = Object.values(rep.summary).some((s) => s.deadlocks.length || s.invalid.length || s.reloadFailed.length);
  // a probe that does not recover is a finding for review, not a failed batch (probes start from states players may never reach)
  const missed = Object.values(rep.summary).some((s) => s.targets.some((t) => t.result === 'fail'));
  if (hard) { console.error('FAIL: invalid states, deadlocks or save reload failures (see report).'); process.exitCode = 1; }
  else if (missed && o.strict) { console.error('FAIL (--strict): some targets missed.'); process.exitCode = 1; }
}

if (require.main === module) main().catch((e) => { console.error(e); process.exitCode = 1; });
module.exports = { runBatch, loadBatch, runJobs };
