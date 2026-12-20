'use strict';
/* Is a bankrupt farm below the daily gift (L4) reachable through legitimate play?

   node tools/bankrupt.js [--runs N] [--steps N] [--seed S]

   Bankrupt = the safety probe's broke state: no crop in the ground, no seeds of an unlocked crop, nothing to sell, gold
   below the cheapest unlocked seed, and no quest or achievement reward waiting. Below L4 there is no daily gift and no
   fishing, so such a farm could never earn again.

   A random player (seeded, reproducible) starts from the real post-tutorial save and does anything the game lets it do
   at L2-L3, through the game's own rules (strict Simulation: ledger + invariants on every step): plant any unlocked
   crop (buying the seed when it has none), water, harvest, sell any amount of anything, hand in or decline orders,
   buy land, claim quests/achievements, wait any time; every other player is an adversarial spender (sells everything,
   buys land and plants whenever possible). A run stops at L4. Any bankrupt state is reported with the
   action sequence that reached it.

   This is a search, not a proof. The argument it backs (README "Phase 2B: bankrupt L2 farm"): below L4 every gold
   sink returns something plantable (seeds; land comes with wheat seeds for every new plot), every crop sells for more
   than its seed, and nothing destroys seeds or crops without paying gold. */
const { Simulation } = require('../lib/sim');
const { createStreams } = require('../lib/rng');
const POST_TUT = require('../fixtures/saves/post-tutorial.json');

function bankrupt(s) {
  const a = s.api, st = s.st;
  const crops = Object.keys(a.CROPS).filter((k) => a.CROPS[k].unlock <= st.level);
  const minSeed = Math.min(...crops.map((k) => a.CROPS[k].seedCost));
  if (st.gold >= minSeed) return false;
  if (crops.some((k) => (st.seeds[k] || 0) > 0)) return false;
  if (st.plots.some((p) => p.crop)) return false;
  if (Object.keys(st.items).some((k) => (st.items[k] || 0) > 0 && (a.CROPS[k] || a.GOODS[k]))) return false;
  if (a.ACH.some((x) => ((st.achC || {})[x.id] || 0) < a.achTier(x))) return false;
  if (st.tut >= 99 && st.level >= a.QUEST_UNLOCK) { const q = a.questDaily(); if (q.list.some((x) => !x.claimed && x.p >= x.n)) return false; }
  return true;
}

function fuzz({ runs = 200, steps = 300, seed = 'bankrupt' } = {}) {
  const found = [];
  let actions = 0, maxLevel = 0;
  for (let run = 0; run < runs; run++) {
    const R = createStreams(`${seed}:${run}`).gameplay.random;
    const pick = (l) => l[Math.floor(R() * l.length)];
    const s = new Simulation({ seed: `${seed}:${run}`, start: POST_TUT.start, save: POST_TUT.save, strict: true });
    const a = s.api, st = s.st, trail = [];
    const adversary = run % 2 === 1;
    for (let i = 0; i < steps && st.level < a.LOGIN_UNLOCK; i++) {
      const crops = Object.keys(a.CROPS).filter((k) => a.CROPS[k].unlock <= st.level);
      const empty = st.plots.filter((p) => !p.crop), planted = st.plots.filter((p) => p.crop);
      const have = Object.keys(st.items).filter((k) => st.items[k] > 0);
      const moves = [
        () => { const p = pick(empty), k = pick(crops); return p && ['actPlant', p, k]; },
        () => { const p = pick(planted.filter((x) => !x.w)); return p && ['actWater', p, new Set()]; },
        () => { const p = pick(planted.filter((x) => a.plotStage(x) === 3)); return p && ['actHarvest', p]; },
        () => { const k = pick(have); return k && ['actSellBin', k, 1 + Math.floor(R() * st.items[k])]; },
        () => (st.order ? [R() < 0.7 ? 'actFulfilOrder' : 'actDeclineOrder'] : ['orderTick']),
        () => ['actBuyExpansion', st.exp],
        () => { const x = a.ACH.find((y) => ((st.achC || {})[y.id] || 0) < a.achTier(y)); return x && ['actClaimAch', x.id]; },
        () => (st.level >= a.QUEST_UNLOCK ? ['actClaimQuest', Math.floor(R() * 3)] : null),
        () => ['wait', Math.floor(R() * R() * 2 * 3600 * 1000) + 10000],
      ];
      // half the players are adversarial spenders: sell everything, buy land and plant (buying seeds) whenever they can
      const m = (adversary && R() < 0.7 ? pick([moves[0], moves[3], moves[5], moves[2], () => { const k = pick(have); return k && ['actSellBin', k, st.items[k]]; }]) : pick(moves))();
      if (!m) continue;
      actions++;
      if (m[0] === 'wait') { s.advance(m[1]); trail.push(`wait ${Math.round(m[1] / 1000)}s`); }
      else { const r = s.do(m[0], ...m.slice(1)); s.do('levelUps'); trail.push(`${m[0]}${m[0] === 'actPlant' ? ' ' + m[2] : m[0] === 'actSellBin' ? ` ${m[1]} x${m[2]}` : ''}${r && r.ok === false ? ` (refused: ${r.why})` : ''}`); }
      maxLevel = Math.max(maxLevel, st.level);
      if (bankrupt(s)) { found.push({ run, step: i, level: st.level, gold: st.gold, trail: trail.slice(-25) }); break; }
    }
  }
  return { runs, steps, actions, maxLevel, bankrupt: found };
}

if (require.main === module) {
  const arg = (k, d) => { const i = process.argv.indexOf(`--${k}`); return i > 0 ? process.argv[i + 1] : d; };
  const r = fuzz({ runs: +arg('runs', 200), steps: +arg('steps', 300), seed: arg('seed', 'bankrupt') });
  console.log(`${r.runs} random players x up to ${r.steps} actions (${r.actions} actions, highest level ${r.maxLevel}), strict rules + invariants`);
  if (!r.bankrupt.length) console.log('No bankrupt farm below L4 was reached.');
  for (const b of r.bankrupt) console.log(`BANKRUPT run ${b.run} at step ${b.step} (L${b.level}, ${b.gold}g):\n  ${b.trail.join('\n  ')}`);
  process.exitCode = r.bankrupt.length ? 1 : 0;
}

module.exports = { fuzz, bankrupt };
