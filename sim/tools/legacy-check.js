'use strict';
/* Historical regression check: every value a baseline batch report recorded must be identical in a newer report of
   the same batch (same profiles, seeds, days, start), run by run. Fields the newer simulator added (for example the
   Phase 3A resource sources, or a new time area that stays 0) are allowed; any baseline value that moved is not.
   Use it when a change adds outputs (so the results hash moves) but must not change what the player did.
   Usage: node tools/legacy-check.js BASELINE.json NEW.json [--subset]   (exit 1 on any difference)
          --subset: NEW ran only some of the baseline's seeds (e.g. --seeds 20); compare those. */
const fs = require('fs');

function leaves(o, p = '', out = new Map()) {
  if (o && typeof o === 'object') { for (const [k, v] of Object.entries(o)) leaves(v, p ? `${p}.${k}` : k, out); }
  else out.set(p, o);
  return out;
}
/* Baseline run leaves that differ in the new run (missing counts as different). */
function diffRun(a, b) {
  const A = leaves(a), B = leaves(b), bad = [];
  for (const [p, v] of A) if (!B.has(p) || B.get(p) !== v) bad.push({ path: p, was: v, now: B.has(p) ? B.get(p) : '<missing>' });
  return bad;
}
function legacyCheck(base, now) {
  const key = (r) => `${r.profile}#${r.seed}`;
  const nb = new Map(now.runs.map((r) => [key(r), r]));
  const problems = [];
  let compared = 0;
  for (const r of base.runs) {
    const n = nb.get(key(r));
    if (!n) { problems.push(`${key(r)}: missing from the new report`); continue; }
    compared++;
    for (const d of diffRun(r, n).slice(0, 5)) problems.push(`${key(r)} ${d.path}: was ${JSON.stringify(d.was)}, now ${JSON.stringify(d.now)}`);
  }
  return { compared, problems };
}
module.exports = { legacyCheck, diffRun };

if (require.main === module) {
  const [a, b] = process.argv.slice(2).filter((x) => !x.startsWith('--'));
  const subset = process.argv.includes('--subset');
  if (!a || !b) { console.error('usage: node tools/legacy-check.js BASELINE.json NEW.json'); process.exit(2); }
  const base = JSON.parse(fs.readFileSync(a, 'utf8')), now = JSON.parse(fs.readFileSync(b, 'utf8'));
  if (subset) base.runs = base.runs.filter((r) => now.runs.some((x) => x.profile === r.profile && x.seed === r.seed));
  const { compared, problems } = legacyCheck(base, now);
  console.log(`${compared} runs compared (baseline ${base.resultsHash}, new ${now.resultsHash}): ${problems.length ? `${problems.length} DIFFERENCES` : 'every baseline value identical'}`);
  for (const p of problems.slice(0, 40)) console.log(`  ${p}`);
  process.exit(problems.length ? 1 : 0);
}
