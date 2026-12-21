'use strict';
/* Headless player progression (Phase 1 demo).
   A scripted player starts from the post-tutorial save (made by the game itself) and plays sessions on the
   engaged-casual profile: a 60-minute first session, then 4 x 10-minute check-ins a day. Every gameplay change goes
   through the game's own rules (src/js/04b_rules.js and the 03/04 helpers) via Simulation#do, so the action ledger
   and all invariants check every step; the clock advances by the profile's real-person action times.

   It is a plumbing demo, not balance data: the policy is greedy and simple, the action times are uncalibrated
   guesses, and the guide/tutorial flags of fishing and the woods are set by hand when they unlock (guides are scene
   code). See README "Phase 1" for what is and is not modelled.

   Usage: node examples/progression.js [seeds=10] [days=3] */
const { Simulation, DAY, HOUR, MIN } = require('../lib/sim');
const { loadProfile } = require('../lib/config');
const POST_TUT = require('../fixtures/saves/post-tutorial.json');

const SEEDS = +(process.argv[2] || 10);
const DAYS = +(process.argv[3] || 3);
const P = loadProfile('engaged-casual');
const SEC = 1000;

function play(seed, keepLog) {
  const s = new Simulation({ seed, start: POST_TUT.start, save: POST_TUT.save });
  const a = s.api, st = s.st, cost = P.actionCost;
  // the player's own choices use a separate seeded stream (never the game's gameplay or cosmetic stream)
  const me = require('../lib/rng').createStreams(`${seed}:player`).gameplay.random;
  const log = [];
  const mile = {};
  const dayStart = Date.parse(POST_TUT.start) - 8 * HOUR; // the save starts at 8:00 ET, so this is midnight ET on day 1
  const mark = (k) => { if (!(k in mile)) mile[k] = { playedMin: Math.round(played / MIN), day: Math.floor((s.now - dayStart) / DAY) + 1 }; };
  let played = 0, budget = 0;
  const spend = (secs) => { const ms = secs * SEC; played += ms; budget -= ms; s.advance(ms); };
  const busy = () => budget <= 0;
  const lvUp = () => { for (const L of s.do('levelUps')) { mark(`L${L}`); if (keepLog) log.push(`  level ${L} at ${Math.round(played / MIN)} played min`); } };

  const unlocked = () => Object.keys(a.CROPS).filter((k) => a.CROPS[k].unlock <= st.level);
  const pickCrop = () => {
    const ks = unlocked();
    if (me() < P.decisions.mistakeRate) return ks[(me() * ks.length) | 0];
    if (st.order && a.CROPS[st.order.crop] && (st.items[st.order.crop] || 0) < st.order.qty) return st.order.crop;
    // best gold per minute that ripens before the next check-in
    const fit = ks.filter((k) => a.CROPS[k].grow <= 3 * HOUR / SEC);
    return fit.sort((x, y) => a.CROPS[y].sell / a.CROPS[y].grow - a.CROPS[x].sell / a.CROPS[x].grow)[0] || 'wheat';
  };

  function farm() {
    for (const p of st.plots) if (a.plotStage(p) === 3) { s.do('actHarvest', p); spend(cost.dragPerPlotSeconds); }
    lvUp();
    const touched = new Set();
    for (const p of st.plots) {
      if (busy()) break;
      if (!p.crop) { const r = s.do('actPlant', p, pickCrop()); spend(cost.dragPerPlotSeconds); if (!r.ok) continue; }
      if (p.crop && !p.w) { s.do('actWater', p, touched); spend(cost.dragPerPlotSeconds); }
    }
  }
  function orders() {
    s.do('orderTick');
    if (st.order && (st.items[st.order.crop] || 0) >= st.order.qty) { s.do('actFulfilOrder'); spend(cost.menuOpenSeconds + cost.tapSeconds); lvUp(); mark('firstOrder'); }
    else if (st.order && !a.CROPS[st.order.crop] && !(st.mill.built && st.order.crop === 'flour')) { s.do('actDeclineOrder'); spend(cost.menuOpenSeconds); }
    s.do('carpTick');
    if (st.carp.req && s.do('actHazel').ok) { spend(cost.menuOpenSeconds + cost.menuReadSeconds); lvUp(); mark('firstNails'); }
  }
  function sell() {
    const keep = st.order ? st.order.crop : null;
    for (const k of unlocked()) {
      const n = (st.items[k] || 0) - (k === keep ? st.order.qty : 0) - (k === 'wheat' && st.mill.built ? 6 : 0);
      if (n > 0) { s.do('actSellBin', k, n); spend(cost.tapSeconds); }
    }
  }
  function build() {
    const e = a.EXPANSIONS[st.exp];
    if (e && st.level >= e.lvl && st.gold >= e.cost && st.lum.planks >= (e.pl || 0)) { s.do('actBuyExpansion', st.exp); spend(cost.menuOpenSeconds + cost.menuReadSeconds); mark(`expansion${st.exp}`); }
    if (!st.mill.built && st.level >= a.MILL_UNLOCK && st.gold >= a.bItem('mill').cost) {
      const [x, y] = a.BDEF.mill;
      if (s.do('actPlaceBuilding', 'mill', x, y).ok) { spend(cost.menuOpenSeconds * 2 + cost.menuReadSeconds); mark('millBuilt'); }
    }
    if (st.mill.built) {
      if (st.mill.out > 0) { s.do('actCollectFlour'); spend(cost.tapSeconds); lvUp(); }
      while (s.act('mill: grind flour', (x) => x.millAdd())) spend(cost.tapSeconds);
    }
  }
  function fish() {
    if (st.level < a.FISH_UNLOCK || !P.decisions.doesFishing) return;
    if (st.fish.tut < 5) st.fish.tut = 5; // fishing guide (scene code) assumed done
    spend(cost.screenChangeSeconds);
    while (!busy()) {
      const c = s.do('actCast');
      if (!c.ok) break;
      spend(cost.fishingCastSeconds);
      if (me() < P.skill.reelSuccessByRarity[c.cur.r]) {
        const l = s.do('actLandFish', c.cur);
        if (l.chest) s.do('actChest');
        mark(`fish_r${c.cur.r}`);
      } else s.do('actFishMiss', c.cur);
      lvUp();
    }
    s.do('actSellFish', Object.keys(st.fish.bag).filter((k) => st.fish.bag[k] > 0));
    if (s.do('actBuyRod').ok) mark(`rod${st.fish.rod}`);
    spend(cost.menuOpenSeconds + cost.screenChangeSeconds);
  }
  function woods() {
    if (st.level < a.LUM_UNLOCK || !P.decisions.doesLumber) return;
    if (st.lum.tut < 5) st.lum.tut = 5; // woods guide (scene code) assumed done
    spend(cost.screenChangeSeconds);
    while (!busy()) {
      const c = s.do('actChop');
      if (!c.ok) break;
      spend(cost.tapSeconds);
      if (c.fell) { const f = s.do('actFell'); spend(cost.treeFellSeconds); if (f.plank) mark('firstPlank'); lvUp(); }
    }
    spend(cost.screenChangeSeconds);
  }

  // session calendar: first session at the save's start time, then check-ins spread over the active hours (ET)
  const slots = [];
  for (let d = 0; d < DAYS; d++) {
    const n = d === 0 ? 1 : P.sessions.perDay;
    for (let i = 0; i < n; i++) {
      if (d > 0 && me() < P.sessions.skipChance / n) continue;
      const [h0, h1] = P.sessions.activeHours;
      const h = d === 0 ? 8 : h0 + ((h1 - h0) * (i + 0.5)) / n;
      const jitter = (me() * 2 - 1) * P.sessions.jitterMinutes * MIN;
      slots.push({ t: dayStart + d * DAY + h * HOUR + (d ? jitter : 0), min: d === 0 ? P.sessions.firstSessionMinutes : P.sessions.minutesEach });
    }
  }
  for (const sl of slots) {
    if (sl.t > s.now) s.advanceTo(sl.t);
    budget = sl.min * MIN;
    const g0 = st.gold, l0 = st.level;
    while (!busy()) {
      const t0 = budget;
      farm(); orders(); sell(); build(); fish(); woods();
      // nothing to do right now: wait for growing crops (counts as played time), or end the session early
      if (budget === t0 && !st.plots.some((p) => p.crop && p.w)) break;
      if (!busy()) spend(30);
    }
    if (keepLog) log.push(`day ${Math.floor((sl.t - dayStart) / DAY) + 1} ${new Date(sl.t).toLocaleTimeString('en-US', { timeZone: 'America/New_York', hour: 'numeric', minute: '2-digit' })} ET  ${sl.min} min: level ${l0}->${st.level}, gold ${g0}->${st.gold}, plots ${st.plots.length}, fish ${Object.values(st.fish.log).reduce((x, y) => x + y, 0)}, planks ${st.lum.planks}, nails ${st.nails}`);
  }
  const reload = s.checkReload();
  return { seed, level: st.level, gold: st.gold, plots: st.plots.length, mill: !!st.mill.built, playedMin: Math.round(played / MIN), mile, violations: s.violations, reload, log, draws: s.rng.gameplay.draws, save: s.exportSave(), now: s.now };
}

function main() {
  const t = Date.now();
  const runs = [];
  for (let seed = 1; seed <= SEEDS; seed++) runs.push(play(seed, seed === 1));
  const ms = Date.now() - t;
  const again = play(1, false);

  console.log(`FarmerJack headless progression: ${SEEDS} seeded players x ${DAYS} days, profile ${P.id}, from the post-tutorial save`);
  console.log(`(every action through the game's own rules; ${ms} ms total, ${Math.round(ms / SEEDS)} ms per player)\n`);
  console.log('Seed 1, session by session:');
  runs[0].log.forEach((l) => console.log('  ' + l));
  const med = (v) => { v = v.filter((x) => x != null).sort((x, y) => x - y); return v.length ? v[v.length >> 1] : null; };
  console.log('\nMilestones (median over seeds, played minutes / calendar day; n = seeds that reached it):');
  const keys = [...new Set(runs.flatMap((r) => Object.keys(r.mile)))].sort((x, y) => med(runs.map((r) => r.mile[x] && r.mile[x].playedMin)) - med(runs.map((r) => r.mile[y] && r.mile[y].playedMin)));
  for (const k of keys) {
    const got = runs.filter((r) => r.mile[k]);
    console.log(`  ${k.padEnd(12)} ${String(med(got.map((r) => r.mile[k].playedMin))).padStart(4)} min  day ${med(got.map((r) => r.mile[k].day))}  n=${got.length}/${SEEDS}`);
  }
  console.log('\nEnd state per seed:');
  for (const r of runs) console.log(`  seed ${String(r.seed).padStart(2)}: level ${r.level}, gold ${r.gold}, plots ${r.plots}, mill ${r.mill ? 'yes' : 'no'}, played ${r.playedMin} min, invariant violations ${r.violations.length}, save reload ${r.reload}`);
  const bad = runs.flatMap((r) => r.violations.map((v) => `seed ${r.seed}: ${v.id} at ${v.where}: ${v.msg}`));
  console.log(`\nInvariant violations: ${bad.length}${bad.length ? '\n  ' + bad.slice(0, 10).join('\n  ') : ''}`);
  const same = JSON.stringify({ ...again, log: [] }) === JSON.stringify({ ...play(1, false), log: [] });
  console.log(`Determinism: seed 1 replayed twice ${same ? 'gives the identical run' : 'DIFFERS'}.`);
  if (bad.length || !same) process.exitCode = 1;
}

if (require.main === module) main();
module.exports = { play };
