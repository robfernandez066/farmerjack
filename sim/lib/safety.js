'use strict';
/* Progression safety PROBES (Phase 2B).

   Two different questions, kept apart in every report:
   - Detected deadlocks: did any simulated run actually get stuck? (lib/player.js, per run)
   - Safety probes (this file): start a player from deliberately broke farms (no gold, no seeds, no goods, empty plots,
     no planks or nails) at several levels, and check whether it climbs out through the game's own income sources
     (daily gift, bin, orders, quests, fishing, woods), and which ones it used.

   Neither is a PROOF that progression can never deadlock: probes cover the states listed here, with one profile and a
   few seeds. A probe that does not recover is a finding to look at; all probes recovering is evidence, not a guarantee. */
const { runPlayer } = require('./player');
const POST_TUT = require('../fixtures/saves/post-tutorial.json');
const { loadGame } = require('./loader');
const { VirtualClock } = require('./clock');
const { createStreams } = require('./rng');

/* XP for a level, read from the game (never copied). */
function xpFor(level) {
  const g = loadGame({ clock: new VirtualClock(Date.parse(POST_TUT.start)), rng: createStreams('safety:xp'), log: [] });
  return g.api.xpFor(level);
}

/* A broke copy of the post-tutorial save at `level`; `keep` = buildings it already has (a broke farm can still own them). */
function brokeSave(level, keep = {}) {
  const st = JSON.parse(typeof POST_TUT.save === 'string' ? POST_TUT.save : JSON.stringify(POST_TUT.save));
  st.level = level; st.xp = xpFor(level);
  st.gold = 0; st.nails = 0;
  for (const k in st.seeds) st.seeds[k] = 0;
  for (const k in st.items) st.items[k] = 0;
  for (const p of st.plots) Object.assign(p, { crop: null, w: false, t: 0 });
  if (st.lum) Object.assign(st.lum, { logs: 0, planks: 0 });
  if (keep.mill) Object.assign(st.mill, { built: true });
  return st;
}

const PROBES = [
  { id: 'broke-L2', level: 2, why: 'below the daily gift (L4) and fishing (L4): no income source left. Not reachable through legitimate play (tools/bankrupt.js: every L2 gold sink returns seeds)' },
  { id: 'broke-L4', level: 4, why: 'daily gift and fishing just unlocked' },
  { id: 'broke-L7-mill', level: 7, keep: { mill: true }, why: 'Mill built, nothing to bake' },
  { id: 'broke-L12', level: 12, keep: { mill: true }, why: 'Blacksmith level, no nails or planks' },
  { id: 'broke-L19', level: 19, keep: { mill: true }, why: 'late game with nothing left' },
];

/**
 * Run every probe with `profile` for `days` days on each seed. Deterministic (seeded like batch runs).
 * @returns {{caveat:string, probes:object[]}}
 */
function runSafety({ profile, seeds = [1, 2, 3], days = 3 }) {
  const probes = PROBES.map((p) => {
    const runs = seeds.map((seed) => {
      const save = brokeSave(p.level, p.keep);
      const r = runPlayer({ seed, profile, days, from: { start: POST_TUT.start, save } });
      const recovered = r.end.level > p.level || r.end.gold > 0 || r.economy.earnedTotal > 0;
      return {
        seed, recovered, levelAtEnd: r.end.level, goldEarned: r.economy.earnedTotal,
        sources: Object.keys(r.economy.earned).filter((k) => r.economy.earned[k] > 0),
        deadlock: r.deadlock, violations: r.violations.length,
      };
    });
    return { id: p.id, level: p.level, why: p.why, recovered: runs.filter((x) => x.recovered).length, runs: runs.length, sources: [...new Set(runs.flatMap((x) => x.sources))].sort(), detail: runs };
  });
  return {
    caveat: 'Probes of chosen worst-case states (broke farm at several levels), one profile, a few seeds. Evidence, not a proof that progression can never deadlock. Detected deadlocks in the batch runs are reported separately.',
    profile: profile.id, seeds, days, probes,
  };
}

module.exports = { runSafety, brokeSave, PROBES };
