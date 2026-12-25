'use strict';
/* Systems impact report (Phase 3A on): a baseline (the historical player, or the approved systems) against each new system alone and all together, on the
   same seeds, horizon, start and profiles. Medians over every run (a run that never reaches a milestone counts as
   later than any run that did; the share that reached it is shown).

   node tools/systems-impact.js <none.json> <system.json>... [--out DIR] [--name systems-impact]

   Reads only the batch reports. Deterministic. Output: <name>.json and <name>.md. */
const fs = require('fs');
const path = require('path');

const q = (xs, p) => { if (!xs.length) return null; const s = xs.slice().sort((a, b) => a - b); return s[Math.min(s.length - 1, Math.floor(p * s.length))]; };
/* median with misses (null) counted as later than every value; null when most runs missed */
function med(vals) {
  const hit = vals.filter((v) => v != null), miss = vals.length - hit.length;
  if (hit.length * 2 <= vals.length) return { median: null, reached: hit.length, of: vals.length };
  const s = hit.slice().sort((a, b) => a - b);
  return { median: s[Math.floor(vals.length / 2)] ?? null, reached: hit.length, of: vals.length, miss };
}
const METRICS = [
  ['level19Day', 'Level 19 (day)', 'lower'], ['level19ActiveMin', 'Level 19 (active min)', 'lower'], ['levelAtEnd', 'Level at the end', 'higher'],
  ['millActiveMin', 'Mill built (active min)', 'lower'], ['blacksmithDay', 'Blacksmith (day)', 'lower'], ['farmhouseTier2Day', 'Farmhouse tier 2 (day)', 'lower'],
  ['goldEarned', 'Gold earned', 'higher'], ['goldSpent', 'Gold spent', 'higher'], ['goldAtEnd', 'Gold unspent at the end', 'info'],
  ['xpEarned', 'XP earned', 'higher'], ['planksEarned', 'Planks earned', 'higher'], ['nailsEarned', 'Nails earned', 'higher'],
  ['shortPlanksMin', 'Length of sessions that ran short of planks (min, not waiting time)', 'info'], ['shortNailsMin', 'Length of sessions that ran short of nails (min, not waiting time)', 'info'], ['shortGoldMin', 'Length of sessions that ran short of gold (min, not waiting time)', 'info'],
  ['boostRanksAtEnd', 'Boost ranks bought', 'info'], ['journalTiersClaimed', 'Journal tiers claimed', 'info'], ['boardsDone', 'Board requests done', 'info'],
  ['wishes', 'Wishes', 'info'], ['townShopBuys', 'Shop offers bought', 'info'], ['townShopSales', 'Wanted-item sales', 'info'],
  ['festPrizes', 'Festival prizes won', 'info'], ['petAdoptDay', 'Pet adopted (day)', 'info'], ['petLevelAtEnd', 'Pet level at the end', 'info'],
  ['petRerolls', 'Pet rerolls', 'info'], ['petBestTier', 'Best pet passive tier (0 = F, 9 = SSS+)', 'info'], ['petDigs', 'Pet digs', 'info'], ['commissions', 'Commissions delivered', 'info'], ['pedVisits', 'Peddler visits opened', 'info'], ['pedBuys', 'Peddler bundles bought', 'info'], ['pedUnits', 'Crops bought from the Peddler', 'info'],
  ['sprinklers', 'Sprinklers bought', 'info'], ['sprinkledPlots', 'Plots watered by sprinklers', 'info'], ['compostSpreads', 'Compost spreads', 'info'],
  ['beehives', 'Beehives bought', 'info'], ['honeyCollected', 'Honey collected', 'info'], ['fruitTrees', 'Fruit trees bought', 'info'], ['fruitPicked', 'Fruit picked', 'info'],
  ['greenhouseDay', 'Greenhouse placed (day)', 'info'], ['exoticsHarvested', 'Exotics harvested', 'info'], ['sheepDay', 'Sheep bought (day)', 'info'], ['loomGoods', 'Loom goods made', 'info'],
  ['wagonVisits', 'Wagon visits looked at', 'info'], ['wagonCrates', 'Wagon crates packed', 'info'], ['wagonsSent', 'Wagons sent', 'info'],
  ['mineTrips', 'Mine trips', 'info'], ['rocksBroken', 'Rocks broken', 'info'], ['oreMined', 'Ore mined', 'info'], ['gemsMined', 'Gems mined', 'info'], ['pickAtEnd', 'Pick at the end (0 = Copper, 2 = Gold)', 'info'], ['lanternAtEnd', 'Lantern level at the end', 'info'], ['sifterAtEnd', 'Sifter level at the end', 'info'],
  ['jewelryWorn', 'Jewelry worn at the end', 'info'], ['jewelryBestTier', 'Best jewelry tier (0 = F, 9 = SSS+)', 'info'], ['jewelRerolls', 'Jewelry rerolls', 'info'],
  ['museumDay', 'Museum placed (day)', 'info'], ['trophiesPlaced', 'Trophies placed', 'info'],
  ['hallRevealedDay', 'Grange Hall revealed (day)', 'info'], ['hallRoseDay', 'Room 1, Rose, done (day)', 'info'], ['hallPipDay', 'Room 2, Pip, done (day)', 'info'], ['hallWaltDay', 'Room 3, Walt, done (day)', 'info'],
  ['hallFernDay', 'Room 4, Fern, done (day)', 'info'], ['hallBrunoDay', 'Room 5, Bruno, done (day)', 'info'], ['hallTotalDays', 'Whole restoration (days from reveal)', 'info'], ['hallGoldGiven', 'Gold given to the hall', 'info'],
  ['landParcels', 'Parcels of land bought', 'info'], ...[1, 2, 3, 4, 5, 6, 7, 8].map((n) => [`land${n}Day`, `Parcel ${n} bought (day)`, 'info']), ['landGold', 'Gold spent on land', 'info'],
  ['driveOpenDay', 'Harvest Drive opens (day)', 'info'], ['driveGold', 'Harvest Drive: gold given', 'info'], ['driveTiers', 'Harvest Drive: tiers given', 'info'], ['driveExtra', 'Harvest Drive: extra steps', 'info'], ['driveMaterials', 'Harvest Drive: tokens spent on nails or planks', 'info'], ['driveDeco', 'Harvest Drive: decor pieces bought', 'info'], ['driveTokensLeft', 'Harvest Drive: tokens left', 'info'],
  ['wingItems', 'Museum wings: items given', 'info'], ['wingsFull', 'Museum wings filled', 'info'], ...['Pantry', 'Fish', 'Mine', 'Greenhouse', 'Golden'].map((w) => [`wing${w}Day`, `${w} wing full (day)`, 'info']),
  ['pondKinds', 'Pond fish stocked', 'info'], ['pondTokens', 'Fishing tokens spent on pond fish', 'info'], ['mounts', 'Mounted fish bought', 'info'], ['mountTokens', 'Fishing tokens spent on mounted fish', 'info'], ['fishTokensLeft', 'Fishing tokens left', 'info'], ['pondFullDay', 'All 20 pond fish stocked (day)', 'info'],
  ['deadlocks', 'Runs with a deadlock', 'sum'], ['invalidStates', 'Invalid states', 'sum'],
];
const { APPROVED } = require('../lib/systems');
/* Column name: 'none', 'approved' (Rob's approved systems, lib/systems.js APPROVED), 'approved+<new>' or the plain list. */
const label = (rep) => {
  const s = rep.batch.systems || [];
  if (!s.length) return 'none';
  if (!APPROVED.every((k) => s.includes(k))) return s.join('+');
  const extra = s.filter((k) => !APPROVED.includes(k));
  return extra.length ? `approved+${extra.join('+')}` : 'approved';
};

function summarize(rep) {
  const out = {};
  for (const id of Object.keys(rep.profiles)) {
    const rs = rep.runs.filter((r) => r.profile === id);
    const m = {};
    for (const [k, , kind] of METRICS) {
      if (!rs.some((r) => k in r.metrics)) continue;
      const vals = rs.map((r) => r.metrics[k] ?? null);
      m[k] = kind === 'sum' ? { total: vals.reduce((x, y) => x + (y || 0), 0) } : med(vals);
    }
    const src = (get) => { const keys = [...new Set(rs.flatMap((r) => Object.keys(get(r) || {})))].sort(); return Object.fromEntries(keys.map((k) => [k, q(rs.map((r) => (get(r) || {})[k] || 0), 0.5)])); };
    out[id] = { metrics: m, planks: src((r) => r.resources && r.resources.planks), nails: src((r) => r.resources && r.resources.nails), xp: src((r) => r.resources && r.resources.xp), gold: src((r) => r.economy && r.economy.earned), goldSpent: src((r) => r.economy && r.economy.spent) };
    const d = require('../lib/batch').delaySummary(rs);
    if (Object.keys(d).length) out[id].delays = d;
  }
  return out;
}

function impact(base, others) {
  for (const o of others) {
    const errs = [];
    if (JSON.stringify(o.seeds) !== JSON.stringify(base.seeds)) errs.push('seeds');
    if (o.batch.days !== base.batch.days) errs.push('days');
    if ((o.batch.start || 'played') !== (base.batch.start || 'played')) errs.push('start');
    if (JSON.stringify(Object.keys(o.profiles).sort()) !== JSON.stringify(Object.keys(base.profiles).sort())) errs.push('profiles');
    if (errs.length) throw new Error(`${o.batch.name} is not comparable with ${base.batch.name}: ${errs.join(', ')} differ`);
  }
  const cols = [base, ...others].map((r) => ({ label: label(r), name: r.batch.name, resultsHash: r.resultsHash, systems: r.systems || {}, sum: summarize(r) }));
  return { kind: 'farmerjack-sim-systems-impact', seeds: base.seeds, days: base.batch.days, start: base.batch.start, gameSource: base.provenance.gameSource.combined, cols };
}

function fmt(c) {
  if (!c) return '';
  if ('total' in c) return String(c.total);
  if (c.median == null) return `not reached (${c.reached}/${c.of})`;
  return `${c.median}${c.reached < c.of ? ` (${c.reached}/${c.of})` : ''}`;
}
function markdown(R) {
  const L = [];
  L.push('# Simulator systems impact', '');
  L.push(`Same ${R.seeds.length} seeds per profile, ${R.days} days, ${R.start || 'played'} start, game source ${R.gameSource}. The first column is the baseline: "none" is the historical player (Phase 2B / PR 7 behaviour), "approved" the systems Rob has approved (${APPROVED.join(', ')}). Each other column adds systems, with that profile's settings from \`config/systems/\`. Medians over all runs; "(n/N)" = runs that reached it. Uncalibrated profiles: read the direction and size of a change, not the exact values. No economy value changed.`, '');
  L.push('| Column | Results hash |', '|---|---|', ...R.cols.map((c) => `| ${c.label} | ${c.resultsHash} |`), '');
  const profiles = Object.keys(R.cols[0].sum);
  for (const id of profiles) {
    L.push(`## ${id}`, '');
    L.push(`| Metric | ${R.cols.map((c) => c.label).join(' | ')} |`, `|---|${R.cols.map(() => '---').join('|')}|`);
    for (const [k, name] of METRICS) {
      const cells = R.cols.map((c) => fmt(c.sum[id].metrics[k]));
      if (cells.every((x) => x === '')) continue;
      L.push(`| ${name} | ${cells.join(' | ')} |`);
    }
    L.push('');
    const rk = [...new Set(R.cols.flatMap((c) => Object.keys(c.sum[id].delays || {})))].sort();
    if (rk.length) {
      L.push('**Purchases held up by a missing resource** (per run; median hours from unlocked until it was there)', '', `| Resource | ${R.cols.map((c) => c.label).join(' | ')} |`, `|---|${R.cols.map(() => '---').join('|')}|`);
      for (const k of rk) L.push(`| ${k} | ${R.cols.map((c) => { const d = (c.sum[id].delays || {})[k]; return d ? `${d.purchasesPerRun} x ${d.medianHours} h` : '0'; }).join(' | ')} |`);
      L.push('');
    }
    for (const [key, title] of [['planks', 'Planks earned by source (median)'], ['nails', 'Nails earned by source (median)'], ['xp', 'XP by source (median)'], ['gold', 'Gold earned by source (median)']]) {
      const keys = [...new Set(R.cols.flatMap((c) => Object.keys(c.sum[id][key])))].sort();
      if (!keys.length) continue;
      L.push(`**${title}**`, '', `| Source | ${R.cols.map((c) => c.label).join(' | ')} |`, `|---|${R.cols.map(() => '---').join('|')}|`);
      for (const k of keys) L.push(`| ${k} | ${R.cols.map((c) => c.sum[id][key][k] ?? 0).join(' | ')} |`);
      L.push('');
    }
  }
  return L.join('\n');
}
module.exports = { impact, markdown, summarize };

if (require.main === module) {
  const args = process.argv.slice(2), files = [], o = { out: path.join(__dirname, '..', 'out'), name: 'systems-impact' };
  for (let i = 0; i < args.length; i++) { if (args[i] === '--out') o.out = args[++i]; else if (args[i] === '--name') o.name = args[++i]; else files.push(args[i]); }
  if (files.length < 2) { console.error('usage: node tools/systems-impact.js <none.json> <system.json>... [--out DIR] [--name N]'); process.exit(2); }
  const [base, ...rest] = files.map((f) => JSON.parse(fs.readFileSync(f, 'utf8')));
  const R = impact(base, rest);
  fs.mkdirSync(o.out, { recursive: true });
  fs.writeFileSync(path.join(o.out, `${o.name}.json`), JSON.stringify(R, null, 1));
  fs.writeFileSync(path.join(o.out, `${o.name}.md`), markdown(R));
  console.log(`Wrote ${path.join(o.out, o.name)}.json and .md`);
}
