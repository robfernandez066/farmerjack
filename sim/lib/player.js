'use strict';
/* Phase 2A player model: one simulated person playing FarmerJack from the post-tutorial save.

   Every gameplay change goes through the game's own rules (src/js/04b_rules.js plus the 03/04 helpers) via
   Simulation#do, so the action ledger and every invariant check each step. The player only DECIDES: what to plant,
   what to keep, what to sell, when to build, fish or chop. How a person plays comes from a profile
   (config/profiles/*.json): session calendar, seconds per action, mistakes, fishing skill. Profiles never hold game
   rules; costs, rewards and timers always come from src/js.

   Order-aware resource management: before planting or selling, the player works out what the open villager order and
   Hazel's request still need (bread counts as wheat for the Mill), keeps those items, plants the shortfall first and
   only sells the surplus.

   Determinism: a run depends only on (seed, profile, options). The game's gameplay/cosmetic streams come from the seed;
   the player's own choices use a third stream, `${seed}:player:${profile.id}`, so a profile change never moves the
   game's rolls. No wall-clock time, Math.random or worker state is read.

   Not modelled yet (scene-only systems, see README "Phase 2A"): the tutorial itself (its length is the profile's
   assumed tutorialMinutes until calibration), building upgrades, coop/barn/kitchen production, quests and
   achievement claims, the mine, the town, festivals, the pet. Orders for goods the player cannot make are declined. */
const { Simulation, DAY, HOUR, MIN } = require('./sim');
const { createStreams } = require('./rng');
const POST_TUT = require('../fixtures/saves/post-tutorial.json');

const SEC = 1000;


/**
 * Play one seeded player.
 * @param {object} o
 * @param {number|string} o.seed
 * @param {object} o.profile        a loaded profile (lib/config loadProfile)
 * @param {number} [o.days=14]      calendar days to play (the horizon)
 * @param {boolean} [o.keepLog]     keep a per-session text log
 * @param {object}  [o.from]        start from another save {start, save} (default: the post-tutorial fixture, 8:00 ET)
 * @returns {object} plain JSON: metrics, milestones, end state, violations, deadlock info
 */
function runPlayer({ seed, profile: P, days = 14, keepLog = false, from = POST_TUT }) {
  const s = new Simulation({ seed, start: from.start, save: from.save });
  const a = s.api, cost = P.actionCost, dec = P.decisions, sk = P.skill;
  const st = () => s.st;
  const me = createStreams(`${seed}:player:${P.id}`).gameplay.random;
  const dayStart = Date.parse(from.start) - 8 * HOUR; // saves start at 8:00 ET: midnight ET of day 1
  const tutMin = P.sessions.tutorialMinutes; // ASSUMED until calibrated: the tutorial is scene code, not simulated
  const log = [];
  const mile = {};
  let played = tutMin * MIN; // active play including the (assumed) tutorial
  let budget = 0, owed = 0;

  const dayOf = (t) => Math.floor((t - dayStart) / DAY) + 1;
  const mark = (k, extra) => { if (!(k in mile)) mile[k] = { activeMin: +(played / MIN).toFixed(2), day: dayOf(s.now), hour: +((s.now - dayStart) / HOUR).toFixed(2), ...extra }; };
  /* Player time: counted at once, handed to the game clock lazily (fewer snapshots); flushed before any rule that
     reads the clock. */
  const spend = (secs) => { const ms = Math.round(secs * SEC); played += ms; budget -= ms; owed += ms; };
  const flush = () => { if (owed > 0) { s.advance(owed); owed = 0; } };
  const busy = () => budget <= 0;
  const lvUp = () => { for (const L of s.do('levelUps')) mark(`L${L}`); };
  const chance = (p) => me() < p;

  const unlocked = () => Object.keys(a.CROPS).filter((k) => a.CROPS[k].unlock <= st().level);
  const growing = (k) => st().plots.filter((p) => p.crop === k).length;
  const ripeAt = (p) => p.t + a.CROPS[p.crop].grow * SEC * a.growMul(p.crop);
  const canMake = (k) => !!a.CROPS[k] || (k === 'bread' && st().mill.built);

  /* What the open order and Hazel still need, in priority order (order first: it blocks the next order).
     Bread is made from wheat, so a bread need also becomes a wheat need. */
  function needs() {
    const S = st(), need = {}, list = [];
    const add = (k, n, why) => { need[k] = (need[k] || 0) + n; list.push({ k, n, why }); };
    if (S.order && canMake(S.order.crop)) add(S.order.crop, S.order.qty, 'order');
    if (S.carp.req) for (const l of S.carp.req.lines) if (l.k === 'item') add(l.id, l.n, 'hazel');
    if (need.bread) {
      const coming = (S.items.bread || 0) + (S.mill.out || 0) + S.mill.q.length;
      const short = Math.max(0, need.bread - coming);
      if (short) add('wheat', short * a.BREAD_WHEAT, 'bread');
    }
    return { need, list };
  }
  /* Items kept back from the bin: everything the order/Hazel need, plus wheat for empty Mill slots when the player bakes. */
  function reserve() {
    const { need } = needs(), keep = { ...need };
    const S = st();
    if (S.mill.built && dec.bakesBread) keep.wheat = (keep.wheat || 0) + a.BREAD_WHEAT * Math.max(0, a.millSlots() - S.mill.q.length);
    return keep;
  }
  /* Crops still to plant for the needs: need minus stock minus what is already in the ground. */
  function shortfalls() {
    const { need } = needs();
    const out = [];
    for (const k of Object.keys(need)) {
      if (!a.CROPS[k] || a.CROPS[k].unlock > st().level) continue;
      const n = need[k] - (st().items[k] || 0) - growing(k);
      if (n > 0) out.push([k, n]);
    }
    return out;
  }
  /* Filler crop when nothing is needed: best gold per minute that ripens before the player is likely back. */
  function filler() {
    const ks = unlocked();
    if (chance(dec.mistakeRate)) return ks[(me() * ks.length) | 0];
    const horizon = dec.plantHorizonMinutes * 60;
    const fit = ks.filter((k) => a.CROPS[k].grow * a.growMul(k) <= horizon);
    return fit.sort((x, y) => a.CROPS[y].sell / a.CROPS[y].grow - a.CROPS[x].sell / a.CROPS[x].grow)[0] || 'wheat';
  }

  function farm() {
    flush();
    const S = st();
    for (const p of S.plots) if (a.plotStage(p) === 3) { s.do('actHarvest', p); spend(cost.dragPerPlotSeconds); }
    lvUp();
    const want = shortfalls();
    const touched = new Set();
    for (const p of S.plots) {
      if (busy()) break;
      if (!p.crop) {
        let k;
        if (want.length && !chance(dec.mistakeRate)) { k = want[0][0]; if (--want[0][1] <= 0) want.shift(); }
        else k = filler();
        const r = s.do('actPlant', p, k);
        spend(cost.dragPerPlotSeconds);
        if (!r.ok) continue;
      }
      if (p.crop && !p.w) { s.do('actWater', p, touched); spend(cost.dragPerPlotSeconds); }
    }
  }

  function orders() {
    flush();
    const S = st();
    s.do('orderTick');
    if (S.order && (S.items[S.order.crop] || 0) >= S.order.qty) {
      const ad = P.monetization.watchesBonusAds && a.adsLeft() > 0;
      s.do('actFulfilOrder', ad ? a.AD_ORDER_MUL : 1);
      spend(cost.menuOpenSeconds + cost.tapSeconds + (ad ? cost.adWatchSeconds : 0));
      lvUp(); mark('firstOrder');
    } else if (S.order && !canMake(S.order.crop)) { s.do('actDeclineOrder'); spend(cost.menuOpenSeconds + cost.tapSeconds); }
    const fresh = s.do('carpTick');
    if (fresh && !mile.hazelAvailable) mark('hazelAvailable', { t: s.now });
    if (S.carp.req && S.carp.req.lines.every((l) => a.lineHave(l) >= l.n)) {
      const r = s.do('actHazel');
      spend(cost.menuOpenSeconds + cost.menuReadSeconds);
      if (r.ok) { lvUp(); if (mile.hazelAvailable) mark('hazelDone', { waitHours: +((s.now - mile.hazelAvailable.t) / HOUR).toFixed(2) }); }
    }
  }

  function sell() {
    flush();
    const keep = reserve();
    for (const k of [...unlocked(), 'bread']) {
      const n = (st().items[k] || 0) - (keep[k] || 0);
      if (n > 0) { s.do('actSellBin', k, n); spend(cost.tapSeconds); }
    }
  }

  function build() {
    flush();
    const S = st();
    const millDue = !S.mill.built && S.level >= a.MILL_UNLOCK;
    if (millDue && S.gold >= a.bItem('mill').cost) {
      const [x, y] = a.BDEF.mill;
      if (s.do('actPlaceBuilding', 'mill', x, y).ok) { spend(cost.menuOpenSeconds * 2 + cost.menuReadSeconds); mark('millBuilt'); }
    }
    // saving up for the Mill comes before land when the profile does that
    const saveMill = millDue && !S.mill.built && dec.savesForMill ? a.bItem('mill').cost : 0;
    const e = a.EXPANSIONS[S.exp];
    if (e && S.level >= e.lvl && S.gold - saveMill >= e.cost) {
      if (S.lum.planks < (e.pl || 0) && S.lum.logs >= a.AXES[S.lum.axe].rate) s.do('actTrade', (e.pl || 0) - S.lum.planks);
      if (S.lum.planks >= (e.pl || 0)) { const i = S.exp; if (s.do('actBuyExpansion', i).ok) { spend(cost.menuOpenSeconds + cost.menuReadSeconds); mark(`expansion${i + 1}`); } }
    }
    if (S.mill.built) {
      if (S.mill.out > 0) { s.do('actCollectBread'); spend(cost.tapSeconds); lvUp(); }
      if (dec.bakesBread || needs().need.bread) while (s.act('mill: bake bread', (x) => x.millAdd())) spend(cost.tapSeconds);
    }
  }

  function fish() {
    const S = st();
    if (S.level < a.FISH_UNLOCK || !dec.doesFishing) return;
    if (S.fish.tut < 5) S.fish.tut = 5; // fishing guide (scene code) assumed done
    flush();
    if (a.fishSta() < a.STA_COST) return;
    spend(cost.screenChangeSeconds);
    while (!busy()) {
      flush();
      const c = s.do('actCast');
      if (!c.ok) break;
      spend(cost.fishingCastSeconds);
      const r = c.cur.r, known = S.fish.tut >= 2 && S.fish.log[c.cur.sp] > 0;
      // a known species lands without the reel minigame (10_fishing reelStart); others: the profile's skill
      const ok = known || chance(sk.reelSuccessByRarity[r]);
      spend(known ? sk.knownFishSeconds : sk.reelSecondsByRarity[r]);
      flush();
      if (ok) {
        const l = s.do('actLandFish', c.cur);
        if (l.chest) { s.do('actChest'); spend(cost.tapSeconds); }
        mark('firstFish');
      } else s.do('actFishMiss', c.cur);
      lvUp();
    }
    s.do('actSellFish', Object.keys(S.fish.bag).filter((k) => S.fish.bag[k] > 0));
    if (!(dec.savesForMill && !S.mill.built && S.level >= a.MILL_UNLOCK) && s.do('actBuyRod').ok) mark(`rod${S.fish.rod}`);
    spend(cost.menuOpenSeconds + cost.screenChangeSeconds);
  }

  function woods() {
    const S = st();
    if (S.level < a.LUM_UNLOCK || !dec.doesLumber) return;
    if (S.lum.tut < 5) S.lum.tut = 5; // woods guide (scene code) assumed done
    flush();
    if (a.lumEn() < a.EN_COST && !(S.lum.hits > 0)) return;
    spend(cost.screenChangeSeconds);
    while (!busy()) {
      flush();
      const c = s.do('actChop');
      if (!c.ok) break;
      spend(cost.tapSeconds);
      if (c.fell) { flush(); const f = s.do('actFell'); spend(cost.treeFellSeconds); if (f.plank) mark('firstPlank'); lvUp(); }
    }
    spend(cost.screenChangeSeconds);
  }

  /* Session calendar (ET): first session at the save's start time, then check-ins spread over the active hours. */
  const slots = [];
  for (let d = 0; d < days; d++) {
    const n = d === 0 ? 1 : P.sessions.perDay;
    for (let i = 0; i < n; i++) {
      if (d > 0 && chance(P.sessions.skipChance)) continue;
      const [h0, h1] = P.sessions.activeHours;
      const h = d === 0 ? 8 : h0 + ((h1 - h0) * (i + 0.5)) / n;
      const jitter = (me() * 2 - 1) * P.sessions.jitterMinutes * MIN;
      // the first session's length includes the (assumed) tutorial
      slots.push({ t: dayStart + d * DAY + h * HOUR + (d ? jitter : 0), min: d === 0 ? P.sessions.firstSessionMinutes - tutMin : P.sessions.minutesEach });
    }
  }

  const daily = {}; // day -> {xp, gold, playedMin}: deadlock detection
  for (const sl of slots) {
    flush();
    if (sl.t > s.now) s.advanceTo(sl.t);
    budget = sl.min * MIN;
    const d = dayOf(s.now);
    const S = st(), g0 = S.gold, x0 = S.xp, l0 = S.level, p0 = played;
    while (!busy()) {
      const t0 = budget;
      farm(); orders(); sell(); build(); fish(); woods();
      if (budget !== t0) continue;
      // nothing to do: wait for the next crop if it ripens soon enough for this person, else end the session early
      const next = Math.min(...S.plots.filter((p) => p.crop && p.w).map(ripeAt));
      const wait = next - (s.now + owed);
      if (!Number.isFinite(next) || wait > P.sessions.maxWaitSeconds * SEC) break;
      spend(Math.min(budget, Math.max(5 * SEC, wait)) / SEC);
    }
    flush();
    const D = (daily[d] = daily[d] || { xp: 0, gold: 0, playedMin: 0 });
    D.xp += S.xp - x0; D.gold += Math.max(0, S.gold - g0); D.playedMin += (played - p0) / MIN;
    if (keepLog) log.push(`day ${d} ${new Date(sl.t).toLocaleTimeString('en-US', { timeZone: 'America/New_York', hour: 'numeric', minute: '2-digit' })} ET  ${sl.min} min: level ${l0}->${S.level}, gold ${g0}->${S.gold}, plots ${S.plots.length}, planks ${S.lum.planks}, nails ${S.nails}`);
  }
  flush();

  /* Deadlocks. Hard: no crop in the ground, no seeds, nothing to sell and too little gold for the cheapest seed.
     Soft: two played days in a row with no XP and no gold earned. */
  const S = st();
  const reasons = [];
  const minSeed = Math.min(...unlocked().map((k) => a.CROPS[k].seedCost));
  const sellable = [...unlocked(), 'bread'].some((k) => (S.items[k] || 0) > 0) || Object.values(S.fish.bag).some((n) => n > 0);
  if (!S.plots.some((p) => p.crop) && !unlocked().some((k) => S.seeds[k] > 0) && !sellable && S.gold < minSeed) reasons.push('hard: no crops, seeds, goods or gold for a seed');
  const dk = Object.keys(daily).map(Number).sort((x, y) => x - y);
  for (let i = 1; i < dk.length; i++) {
    const A = daily[dk[i - 1]], B = daily[dk[i]];
    if (A.playedMin > 0 && B.playedMin > 0 && !A.xp && !B.xp && !A.gold && !B.gold) { reasons.push(`soft: no XP or gold on played days ${dk[i - 1]} and ${dk[i]}`); break; }
  }

  const reload = s.checkReload();
  const m = (k, f = 'activeMin') => (mile[k] ? mile[k][f] : null);
  const metrics = {
    tutorialActiveMin: tutMin, // assumed, not simulated
    fishingActiveMin: S.level >= a.FISH_UNLOCK ? (m('L4') ?? 0) : null,
    millActiveMin: m('millBuilt'),
    hazelAvailableActiveMin: m('hazelAvailable'),
    hazelWaitHours: m('hazelDone', 'waitHours'),
    blacksmithDay: m(`L${a.SMITH_UNLOCK}`, 'day'),
    level19Day: m('L19', 'day'),
    levelAtEnd: S.level,
    playedMinutes: +(played / MIN).toFixed(2),
    deadlocks: reasons.length ? 1 : 0,
    invalidStates: s.violations.length,
  };
  for (const v of Object.values(mile)) delete v.t;
  return {
    profile: P.id, seed, days, metrics, milestones: mile, deadlock: reasons,
    violations: s.violations.map((v) => ({ id: v.id, where: v.where, msg: v.msg })),
    reload,
    end: { level: S.level, xp: S.xp, gold: S.gold, plots: S.plots.length, mill: !!S.mill.built, nails: S.nails, planks: S.lum.planks, fishCaught: Object.values(S.fish.log).reduce((x, y) => x + y, 0) },
    draws: s.rng.gameplay.draws,
    log,
  };
}

module.exports = { runPlayer };
