'use strict';
/* Compare two batch reports (e.g. Phase 2B against the Phase 2A baseline).

   node tools/compare.js <baseline.json> <new.json> [--out DIR] [--name compare]

   Refuses to compare reports whose seeds, horizon or profile set differ (the comparison would be meaningless).
   Lists every profile parameter that differs (added / removed / changed, by path), so a reader sees exactly which
   player-behaviour knobs moved between the two runs; game rules are not in profiles, so game changes show up only as
   different source hashes. Then, per profile: each milestone both reports have (median, p10, p90, runs reached) and
   each target result, side by side with the change. Output: <name>.json and <name>.md. Deterministic. */
const fs = require('fs');
const path = require('path');

function flat(o, pre = '', out = {}) {
  if (o && typeof o === 'object' && !Array.isArray(o)) { for (const k of Object.keys(o)) if (k !== '_about') flat(o[k], pre ? `${pre}.${k}` : k, out); }
  else out[pre] = o;
  return out;
}
function paramDiff(a, b) {
  const A = flat(a), B = flat(b), out = [];
  for (const k of [...new Set([...Object.keys(A), ...Object.keys(B)])].sort()) {
    if (!(k in A)) out.push({ path: k, change: 'added', now: B[k] });
    else if (!(k in B)) out.push({ path: k, change: 'removed', was: A[k] });
    else if (JSON.stringify(A[k]) !== JSON.stringify(B[k])) out.push({ path: k, change: 'changed', was: A[k], now: B[k] });
  }
  return out;
}
const delta = (x, y) => (x == null || y == null ? null : +(y - x).toFixed(2));

function compare(base, next) {
  const errs = [];
  if (JSON.stringify(base.seeds) !== JSON.stringify(next.seeds)) errs.push('seed lists differ');
  if (base.batch.days !== next.batch.days) errs.push(`horizon differs (${base.batch.days} vs ${next.batch.days} days)`);
  const pa = Object.keys(base.profiles).sort(), pb = Object.keys(next.profiles).sort();
  if (JSON.stringify(pa) !== JSON.stringify(pb)) errs.push(`profile sets differ (${pa} vs ${pb})`);
  if (errs.length) throw new Error(`reports are not comparable: ${errs.join('; ')}`);
  const out = {
    kind: 'farmerjack-sim-compare',
    baseline: { name: base.batch.name, resultsHash: base.resultsHash, gitCommit: base.provenance.gitCommit, gameSource: base.provenance.gameSource.combined, simulator: base.provenance.simulator.combined },
    next: { name: next.batch.name, resultsHash: next.resultsHash, gitCommit: next.provenance.gitCommit, gameSource: next.provenance.gameSource.combined, simulator: next.provenance.simulator.combined },
    seeds: { identical: true, count: next.seeds.length, first: next.seeds[0], last: next.seeds[next.seeds.length - 1] },
    days: next.batch.days,
    profiles: {},
  };
  for (const id of pb) {
    const A = base.summary[id], B = next.summary[id];
    const metrics = {};
    for (const m of Object.keys(A.metrics)) {
      if (!B.metrics[m]) continue;
      const x = A.metrics[m], y = B.metrics[m];
      metrics[m] = { baseline: { p10: x.p10, p50: x.p50, p90: x.p90, reached: x.reached }, next: { p10: y.p10, p50: y.p50, p90: y.p90, reached: y.reached }, medianChange: delta(x.p50, y.p50), runs: y.runs };
    }
    const targets = B.targets.map((t) => { const o = A.targets.find((x) => x.id === t.id); return { id: t.id, baseline: o ? { result: o.result, value: o.value } : null, next: { result: t.result, value: t.value } }; });
    out.profiles[id] = {
      paramChanges: paramDiff(base.profiles[id], next.profiles[id]),
      metrics, targets,
      newMetrics: Object.keys(B.metrics).filter((m) => !A.metrics[m]),
      deadlocks: { baseline: A.deadlocks.length, next: B.deadlocks.length },
      invalid: { baseline: A.invalid.length, next: B.invalid.length },
    };
  }
  return out;
}

function markdown(c, labels) {
  const L = [];
  L.push(`# Simulation comparison: ${c.next.name} vs baseline ${c.baseline.name}`, '');
  L.push(`- Baseline: results ${c.baseline.resultsHash}, commit ${c.baseline.gitCommit}, game source ${c.baseline.gameSource}, simulator ${c.baseline.simulator}`);
  L.push(`- New: results ${c.next.resultsHash}, commit ${c.next.gitCommit}, game source ${c.next.gameSource}, simulator ${c.next.simulator}`);
  L.push(`- Identical seeds (${c.seeds.count} per profile, ${c.seeds.first}..${c.seeds.last}) and horizon (${c.days} days).`);
  for (const [id, p] of Object.entries(c.profiles)) {
    L.push('', `## ${labels[id] || id}`, '');
    const changed = p.paramChanges.filter((x) => x.change !== 'added');
    L.push(`Profile parameters: ${p.paramChanges.filter((x) => x.change === 'added').length} added (Phase 2B decisions), ${changed.length} changed or removed${changed.length ? ': ' + changed.map((x) => `${x.path} ${JSON.stringify(x.was)} -> ${JSON.stringify(x.now)}`).join('; ') : ''}.`);
    const added = p.paramChanges.filter((x) => x.change === 'added');
    if (added.length) L.push('', 'Added: ' + added.map((x) => `${x.path}=${JSON.stringify(x.now)}`).join(', ') + '.');
    L.push('', '| Milestone | Baseline median | New median | Change | Baseline reached | New reached | New p10 / p90 |', '|---|---|---|---|---|---|---|');
    for (const [m, x] of Object.entries(p.metrics)) L.push(`| ${m} | ${x.baseline.p50 ?? 'not reached'} | ${x.next.p50 ?? 'not reached'} | ${x.medianChange == null ? 'n/a' : (x.medianChange > 0 ? '+' : '') + x.medianChange} | ${x.baseline.reached}/${x.runs} | ${x.next.reached}/${x.runs} | ${x.next.p10 ?? '-'} / ${x.next.p90 ?? '-'} |`);
    if (p.targets.length) {
      L.push('', '| Target | Baseline | New |', '|---|---|---|');
      for (const t of p.targets) L.push(`| ${t.id} | ${t.baseline ? `${t.baseline.result.toUpperCase()} (${t.baseline.value})` : '-'} | ${t.next.result.toUpperCase()} (${t.next.value}) |`);
    }
    L.push('', `Detected deadlocks: ${p.deadlocks.baseline} -> ${p.deadlocks.next} runs. Invalid states: ${p.invalid.baseline} -> ${p.invalid.next} runs. New metrics only in the new report: ${p.newMetrics.join(', ') || 'none'}.`);
  }
  L.push('');
  return L.join('\n');
}

if (require.main === module) {
  const args = process.argv.slice(2);
  const opt = (k, d) => { const i = args.indexOf(`--${k}`); return i >= 0 ? args.splice(i, 2)[1] : d; };
  const out = path.resolve(opt('out', path.join(__dirname, '..', 'out')));
  const name = opt('name', 'compare');
  const [a, b] = args;
  if (!a || !b) { console.error('usage: node tools/compare.js <baseline.json> <new.json> [--out DIR] [--name compare]'); process.exit(2); }
  const base = JSON.parse(fs.readFileSync(a, 'utf8')), next = JSON.parse(fs.readFileSync(b, 'utf8'));
  const c = compare(base, next);
  const labels = Object.fromEntries(Object.entries(next.profiles).map(([k, v]) => [k, v.label]));
  fs.mkdirSync(out, { recursive: true });
  fs.writeFileSync(path.join(out, `${name}.json`), JSON.stringify(c, null, 1));
  const md = markdown(c, labels);
  fs.writeFileSync(path.join(out, `${name}.md`), md);
  console.log(md);
}

module.exports = { compare, paramDiff, markdown };
