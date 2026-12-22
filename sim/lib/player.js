'use strict';
/* Player model (Phase 2B): one simulated person playing FarmerJack from the post-tutorial save.

   Every gameplay change goes through the game's own rules (src/js/04b_rules.js plus the 03/04 helpers) via
   Simulation#do, so the action ledger and every invariant check each step. The player only DECIDES: what to plant,
   keep, make, sell, build, upgrade and claim. How a person plays comes from a profile (config/profiles/*.json):
   session calendar, seconds per action, mistakes, fishing skill, which systems they use. Profiles never hold game
   rules; costs, rewards, recipes and timers always come from src/js.

   Phase 2B adds the systems the player now USES (not just exposes):
   - production: feeds hens and cows, bakes, cooks in the Jam Kitchen, makes cheese/butter in the Creamery, collects
     eggs, milk, jars and dairy, and sells surplus goods;
   - building placement (Mill, Coop, Barn, Jam Kitchen through Build mode's autoSpot, Creamery as decor), building
     upgrades, farmhouse tiers;
   - Blacksmith: nails for gold when nails are what blocks the next purchase, tool upgrades;
   - claims: daily quests + chest, achievements, the daily gift.

   Planning: before planting, selling or cooking the player works out what the open villager order, Hazel's request
   and the producers need (bread = wheat, eggs = wheat for hens, milk = wheat for cows, a recipe = its ingredients),
   keeps those items, plants the shortfall first and sells only the surplus.

   Time: every action costs the profile's seconds and is only started when the session budget still has that time
   (refused with why 'time' otherwise, which ends the session). Steps that finish something already started (the reel
   after a cast, a tree falling, a level-up) always complete; the time they run past the budget is reported as
   overrun. Player time moves the game clock immediately (Simulation#spendTime); idle waits and the gaps between
   sessions go through Simulation#advance (checked: time passing alone takes nothing).

   Determinism: a run depends only on (seed, profile, options). The game's gameplay/cosmetic streams come from the seed;
   the player's own choices use a third stream, `${seed}:player:${profile.id}`, so a profile change never moves the
   game's rolls. No wall-clock time, Math.random or worker state is read.

   Phase 3A (optional, per profile, lib/systems.js): Fish Monger boosts, journal claims, the Town Board, the town shop
   and the wishing well. Phase 3B (same switches): festival giving, the pet (adopt, dig, level, lock, reroll) and Mabel's
   commission, and the Produce Peddler (ped). Off unless the run lists them.

   Not modelled (scene-only or out of scope, README "Limitations"): the tutorial itself (assumed tutorialMinutes), the
   mine, town restoration, the greenhouse, the Loom/sheep, beehives and
   fruit trees, friendship gifts. Orders for goods the player cannot make are declined. */
const { Simulation, DAY, HOUR, MIN } = require('./sim');
const { createStreams } = require('./rng');
const { startSave, etMidnight } = require('./starts');

const SEC = 1000;
const AREAS = ['farm', 'orders', 'production', 'selling', 'building', 'blacksmith', 'claims', 'fishing', 'woods', 'town', 'waiting'];
/* Phase 3B areas, listed in a run's time only once used (so runs without Phase 3B systems keep their exact shape). */
const AREAS_3B = ['festival', 'pet', 'peddler'];

/* Gold booking: rule -> category. A few rules are split by what they were called with (see book()). */
const EARN = {
  actSellBin: 'bin: crops', actFulfilOrder: 'villager orders', actHazel: 'Hazel', actSellFish: 'fish sales',
  actLandFish: 'fishing', actChest: 'fishing chests', actClaimQuest: 'daily quests', actClaimQuestChest: 'daily quests',
  actClaimAch: 'achievements', actClaimAllAch: 'achievements', actClaimLogin: 'daily gift', actUpgradeHome: 'farmhouse rewards',
  levelUps: 'level-up rewards', actFell: 'woods', actHarvest: 'golden harvests',
  actBoardGive: 'Town Board', actTownSell: 'town shop: wanted item', actWish: 'wishing well',
  actFestGive: 'festival prizes', actPetDig: 'pet dig', actCommission: 'commissions',
};
const SPEND = {
  actPlant: 'seeds', actBuyExpansion: 'land', actPlaceBuilding: 'buildings', actPlaceDeco: 'buildings', actUpgrade: 'building upgrades',
  actBuyNail: 'nails', actUpgradeTool: 'tool upgrades', actBuyRod: 'fishing rods', actBuyAxe: 'axes',
  actTownBuy: 'town shop: offers', actPetReroll: 'pet rerolls', actPedBuy: 'Produce Peddler',
};
/* XP, planks and nails are booked by the rule that moved them (name without 'act'): where each resource came from. */
const SRC = (rule) => rule.replace(/^act/, '');

/**
 * Play one seeded player.
 * @param {object} o
 * @param {number|string} o.seed
 * @param {object} o.profile        a loaded profile (lib/config loadProfile)
 * @param {number} [o.days=14]      calendar days to play (the horizon)
 * @param {boolean} [o.keepLog]     keep a per-session text log
 * @param {object}  [o.from]        start from another save {start, save} (default: lib/starts.js DEFAULT_START, the
 *                                  played-tutorial save; startSave('skip') = the Skip tutorial save)
 * @param {function} [o.onAction]   called after every rule the player runs: (rule, result, activeMin, simulation) (calibration counts)
 * @param {object}  [o.systems]     Phase 3A systems this player uses, id -> that profile's settings (lib/systems.js
 *                                  systemsFor). Empty = none, the historical (Phase 2B / PR 7) player: no extra rolls.
 * @returns {object} plain JSON: metrics, milestones, economy, shortages, upgrades, time, end state, violations, deadlocks
 */
function runPlayer({ seed, profile: P, days = 14, keepLog = false, from = startSave(), onAction = null, systems = {} }) {
  const s = new Simulation({ seed, start: from.start, save: from.save });
  const a = s.api, cost = P.actionCost, dec = P.decisions, sk = P.skill;
  const st = () => s.st;
  const me = createStreams(`${seed}:player:${P.id}`).gameplay.random;
  const dayStart = etMidnight(Date.parse(from.start)); // midnight ET of day 1 (the played-tutorial save starts a few minutes after 8:00 ET)
  const tutMin = P.sessions.tutorialMinutes; // ASSUMED until calibrated: the tutorial is scene code, not simulated
  const t0 = Date.parse(from.start) - tutMin * MIN; // calendar time 0 = when the (assumed) tutorial began
  const log = [];
  const mile = {};
  const upg = {}; // target -> {eligible, affordable, bought} stamps
  const shortMin = {}, shortSessions = {}; // resource -> active minutes / sessions spent short for the next purchase
  const earned = {}, spent = {}, timeBy = Object.fromEntries(AREAS.map((k) => [k, 0]));
  const res = { xp: {}, planks: {}, planksSpent: {}, nails: {}, nailsSpent: {} }; // by source rule
  const sys = systems || {}; // Phase 3A: only the systems listed here are used (each with this profile's settings)
  let commSeen = ''; // Phase 3B: the day the player last saw Mabel's commission
  const tally = {}; // Phase 3A counts (boost ranks bought, journal claims, boards done, wishes, shop buys/sales)
  const gold0 = s.st.gold;
  let played = tutMin * MIN; // active play including the (assumed) tutorial
  let budget = 0, overrun = 0, out = false, area = 'farm';
  const opened = new Set(); // menus open in this pass (the first action in a menu pays for opening it)

  const dayOf = (t) => Math.floor((t - dayStart) / DAY) + 1;
  const stamp = () => ({ activeMin: +(played / MIN).toFixed(2), elapsedHours: +((s.now - t0) / HOUR).toFixed(2), day: dayOf(s.now) });
  const mark = (k, extra) => { if (!(k in mile)) mile[k] = { ...stamp(), ...extra }; };
  const chance = (p) => me() < p;
  const spend = (secs) => { const ms = Math.round(secs * SEC); played += ms; budget -= ms; timeBy[area] = (timeBy[area] || 0) + ms; s.spendTime(ms); };
  const menu = (k) => (opened.has(k) ? 0 : (opened.add(k), cost.menuOpenSeconds));
  const add = (o, k, n) => { if (n) o[k] = (o[k] || 0) + n; };

  function book(rule, args, r, dg) {
    if (!dg) return;
    if (dg > 0) {
      let k = EARN[rule] || `other: ${rule}`;
      if (rule === 'actSellBin' && !a.CROPS[args[0]]) k = 'bin: goods';
      if (rule === 'actFulfilOrder' && args[0] > 1) { const base = Math.round(dg / args[0]); add(earned, 'villager orders', base); add(earned, 'order ad bonus', dg - base); return; }
      add(earned, k, dg);
    } else add(spent, SPEND[rule] || `other: ${rule}`, -dg);
  }
  /* One player action: refused for lack of session time before anything happens; else run, pay the time, book gold. */
  function go(rule, secs, ...args) {
    if (secs * SEC > budget) { out = true; return { ok: false, why: 'time' }; }
    return run(rule, secs, args);
  }
  /* Finishing something already started (reel, falling tree, level-up): always runs; time past the budget is overrun. */
  function must(rule, secs, ...args) { return run(rule, secs, args); }
  function run(rule, secs, args) {
    const S0 = st(), g = S0.gold, x = S0.xp, pl = S0.lum.planks, nl = S0.nails;
    const r = s.do(rule, ...args);
    spend(secs);
    if (budget < 0) overrun = Math.max(overrun, -budget);
    book(rule, args, r, st().gold - g);
    const S1 = st(), k = SRC(rule);
    if (S1.xp > x) add(res.xp, k, S1.xp - x);
    if (S1.lum.planks !== pl) add(S1.lum.planks > pl ? res.planks : res.planksSpent, k, Math.abs(S1.lum.planks - pl));
    if (S1.nails !== nl) add(S1.nails > nl ? res.nails : res.nailsSpent, k, Math.abs(S1.nails - nl));
    if (onAction) onAction(rule, r, played / MIN, s);
    return r;
  }
  const lvUp = () => { for (const L of must('levelUps', 0)) mark(`L${L}`); };
  const has = () => budget > 0 && !out;

  /* ---------- what the player can make, and what is already on its way ---------- */
  const unlocked = () => Object.keys(a.CROPS).filter((k) => a.CROPS[k].unlock <= st().level);
  const growing = (k) => st().plots.filter((p) => p.crop === k).length;
  const ripeAt = (p) => p.t + a.CROPS[p.crop].grow * SEC * a.growMul(p.crop);
  const built = (k) => !!(st()[k] && st()[k].built);
  const cream = () => (st().deco || []).find((o) => o.k === 'creamery');
  const bakery = () => (st().deco || []).find((o) => o.k === 'bakery');
  const uses = { coop: dec.usesCoop, barn: dec.usesBarn, kitch: dec.usesKitchen, creamery: dec.usesCreamery };
  /* Which producer makes k: 'crop' | 'mill' | 'bake' | 'coop' | 'barn' | 'kitch' | 'cream' | null (cannot make it).
     Dec 21 design build: the Mill grinds flour; bread and the other bake recipes come from the Bakery. */
  function maker(k) {
    const S = st();
    if (a.CROPS[k]) return a.CROPS[k].unlock <= S.level ? 'crop' : null;
    if (k === 'flour') return S.mill.built ? 'mill' : null;
    if (a.RECIPES[k] && a.RECIPES[k].bake) return bakery() && a.bakeKnown(k) && Object.keys(a.RECIPES[k].need).every((i) => maker(i)) ? 'bake' : null;
    if (k === 'egg') return built('coop') && uses.coop ? 'coop' : null;
    if (k === 'milk') return built('barn') && uses.barn ? 'barn' : null;
    if (a.CREAM_R[k]) return cream() && uses.creamery && maker('milk') ? 'cream' : null;
    if (a.RECIPES[k]) return built('kitch') && uses.kitch && a.kitchShown(k) && Object.keys(a.RECIPES[k].need).every((i) => maker(i)) ? 'kitch' : null;
    return null;
  }
  const canMake = (k) => !!maker(k);
  /* An order's lines: multi-item orders carry o.lines (all-or-nothing); single orders are {crop, qty}. */
  const lines = (o) => a.orderLines(o).map((l) => ({ k: l.crop, n: l.qty }));
  const recipeOf = (k) => (maker(k) === 'cream' ? a.CREAM_R[k] : a.RECIPES[k]);
  /* Units of k already in production (not yet in the inventory). */
  function coming(k) {
    const S = st();
    switch (maker(k)) {
      case 'mill': return (S.mill.out || 0) + S.mill.q.length * a.FLOUR_N;
      case 'bake': return ((bakery().q) || []).filter((q) => q.k === k).length;
      case 'coop': return (S.coop.out || 0) + S.coop.hens.filter((t) => t > 0).length;
      case 'barn': return (S.barn.out || 0) + S.barn.cows.filter((t) => t > 0).length;
      case 'kitch': return (S.kitch.out[k] || 0) + S.kitch.q.filter((q) => q.r === k).length;
      case 'cream': return ((cream().q) || []).filter((q) => q.k === k).length;
      default: return 0;
    }
  }
  /* What the open order, Hazel and the producers still need, expanded down to crops (bread -> wheat, egg -> wheat for a
     hen, milk -> wheat for a cow, a recipe -> its ingredients). need = gross per item (kept back from the bin). */
  function needs(noBoard = false) {
    const S = st(), need = {};
    const want = (k, n, depth = 0) => {
      if (n <= 0 || depth > 4) return;
      need[k] = (need[k] || 0) + n;
      const m = maker(k);
      if (!m || m === 'crop') return;
      const short = Math.max(0, need[k] - (S.items[k] || 0) - coming(k));
      if (!short) return;
      if (m === 'mill') want('wheat', Math.ceil(short / a.FLOUR_N) * a.FLOUR_WHEAT, depth + 1);
      else if (m === 'coop') want('wheat', short, depth + 1);
      else if (m === 'barn') want('wheat', short * a.BARN_FEED, depth + 1);
      else for (const [i, q] of Object.entries(recipeOf(k).need)) want(i, short * q, depth + 1);
    };
    if (S.order && lines(S.order).every((l) => canMake(l.k))) for (const l of lines(S.order)) want(l.k, l.n);
    if (S.carp.req) for (const l of S.carp.req.lines) if (l.k === 'item') want(l.id, l.n);
    // Phase 3A board.plansForRequest: a Town Board request the player has seen is planted for like an order
    const b = !noBoard && sys.board && sys.board.plansForRequest && S.town && S.town.board;
    if (b && !b.done && canMake(b.k)) want(b.k, b.n - b.got);
    // Phase 3B comm.plansFor: today's commission, once seen on a town trip, is planned for like an order
    if (sys.comm && sys.comm.plansFor && commSeen === a.dayKey() && S.town && S.town.comm !== commSeen) for (const l of a.commList()) if (canMake(l.k)) want(l.k, l.n);
    return need;
  }
  /* Items kept back from the bin: the needs, plus feed for idle hens/cows and wheat for empty Mill slots.
     noBoard leaves out a planned Town Board request; noTargets leaves out the soft stock targets (stockForOrders). */
  function reserve(noBoard = false, noTargets = false) {
    const keep = { ...needs(noBoard) }, S = st();
    const w = (n) => { keep.wheat = (keep.wheat || 0) + n; };
    if (S.mill.built && dec.bakesBread) w(a.FLOUR_WHEAT * Math.max(0, a.millSlots() - S.mill.q.length));
    if (maker('egg')) w(S.coop.hens.filter((t) => t === 0).length);
    if (maker('milk')) w(a.BARN_FEED * S.barn.cows.filter((t) => t === 0).length);
    if (dec.stockForOrders && !noTargets) for (const k of unlocked()) keep[k] = Math.max(keep[k] || 0, stockTarget(k));
    return keep;
  }
  /* decisions.stockForOrders (optional; off = the Phase 2A/2B player): keep a stock of every unlocked crop ready for
     the next villager order instead of planting one filler crop and selling the rest. The player learns order sizes
     from the orders it sees (largest per item so far; stockDefault before the first one), so nothing here copies the
     game's order formula. Target = that size x stockMultiplier. Stock is kept from the bin and topped up by planting. */
  const seenQty = {};
  const stockTarget = (k) => Math.round((seenQty[k] || dec.stockDefault || 0) * (dec.stockMultiplier || 1));
  /* Crops still to plant: need minus stock minus what is in the ground. With stockForOrders, the open order and Hazel
     come first, then the crops furthest below their stock target. */
  function shortfalls() {
    const need = reserve(), outl = [];
    const urgent = new Set(Object.keys(needs()));
    for (const k of Object.keys(need)) {
      if (maker(k) !== 'crop') continue;
      const n = need[k] - (st().items[k] || 0) - growing(k);
      if (n > 0) outl.push([k, n]);
    }
    if (dec.stockForOrders) {
      const gap = ([k, n]) => (urgent.has(k) ? 2 : n / Math.max(1, need[k]));
      outl.sort((x, y) => gap(y) - gap(x));
    }
    return outl;
  }
  /* Filler crop when nothing is needed: best gold per minute that ripens before the player is likely back. */
  function filler() {
    const ks = unlocked();
    if (chance(dec.mistakeRate)) return ks[(me() * ks.length) | 0];
    const horizon = dec.plantHorizonMinutes * 60;
    const fit = ks.filter((k) => a.CROPS[k].grow * a.growMul(k) <= horizon);
    // stockForOrders: top up the crop with the least stock for its target, so spare plots spread over every crop
    if (dec.stockForOrders && fit.length) {
      const fill = (k) => ((st().items[k] || 0) + growing(k)) / Math.max(1, stockTarget(k));
      return fit.slice().sort((x, y) => fill(x) - fill(y))[0];
    }
    return fit.sort((x, y) => a.CROPS[y].sell / a.CROPS[y].grow - a.CROPS[x].sell / a.CROPS[x].grow)[0] || 'wheat';
  }

  /* ---------- the phases of one pass over the farm ---------- */
  /* Drag farming = gestures: each drag (one tool, one seed) costs dragGestureSeconds once (finger down, tool or seed
     switch, finger up) plus dragPerPlotSeconds per plot, and covers at most plotsPerGesture plots. Both are optional
     (default 0 and unlimited = the Phase 2A/2B cost, a flat dragPerPlotSeconds per plot). Counted per kind within one
     pass, so the order of actions (and every random draw) is unchanged. */
  const GEST = cost.dragGestureSeconds || 0, PER = cost.plotsPerGesture || Infinity;
  let gest = {};
  const plotSecs = (kind) => { const n = gest[kind] || 0; gest[kind] = n + 1; return cost.dragPerPlotSeconds + (n % PER === 0 ? GEST : 0); };
  function farm() {
    area = 'farm';
    gest = {};
    const S = st();
    for (const p of S.plots) if (a.plotStage(p) === 3) { if (!go('actHarvest', plotSecs('harvest'), p).ok && out) return; }
    lvUp();
    const want = shortfalls();
    const touched = new Set();
    for (const p of S.plots) {
      if (!has()) return;
      if (!p.crop) {
        let k;
        if (want.length && !chance(dec.mistakeRate)) { k = want[0][0]; if (--want[0][1] <= 0) want.shift(); }
        else k = filler();
        if (!go('actPlant', plotSecs(`plant:${k}`), p, k).ok) continue;
      }
      if (p.crop && !p.w) go('actWater', plotSecs('water'), p, touched);
    }
  }

  function produce() {
    area = 'production';
    const S = st();
    // collect: tapping a building with goods waiting collects them on the farm (05_farm tap handlers)
    if (S.mill.built && S.mill.out > 0) { go('actCollectFlour', cost.tapSeconds); lvUp(); }
    const bk = bakery();
    if (bk && (bk.q || []).some((q) => q.t <= s.now)) { if (go('actWsCollect', cost.tapSeconds, bk).ok) mark('firstBread'); lvUp(); }
    if (built('coop') && S.coop.out > 0) { if (go('actCollectEggs', cost.tapSeconds).ok) mark('firstEgg'); lvUp(); }
    if (built('barn') && (S.barn.out > 0 || S.barn.wool > 0)) { if (go('actCollectMilk', cost.tapSeconds).ok) mark('firstMilk'); lvUp(); }
    if (built('kitch') && a.kitchOut() > 0) { if (go('actCollectKitchen', cost.tapSeconds).ok) mark('firstJar'); lvUp(); }
    const o = cream();
    if (o && (o.q || []).some((q) => q.t <= s.now)) { if (go('actWsCollect', cost.tapSeconds, o).ok) mark('firstDairy'); lvUp(); }
    if (!has()) return;
    // feed: hens and cows eat wheat (kept back in reserve())
    if (maker('egg') && S.coop.hens.some((t) => t === 0) && (S.items.wheat || 0) >= 1) go('actFeedCoop', menu('coop') + cost.tapSeconds);
    if (maker('milk') && S.barn.cows.some((t) => t === 0) && (S.items.wheat || 0) >= a.BARN_FEED) go('actFeedBarn', menu('barn') + cost.tapSeconds);
    // grind: the Mill turns wheat into flour (rule still named actBake)
    if (S.mill.built && (dec.bakesBread || needs().flour || needs().bread)) {
      while (has() && S.mill.q.length < a.millSlots() && (S.items.wheat || 0) >= a.FLOUR_WHEAT) { if (!go('actBake', menu('mill') + cost.tapSeconds).ok) break; }
    }
    // the Bakery is free and the game's guide has the player place it once the Mill has made flour
    if (!bakery() && S.mill.built && a.madeOnce('flour') && S.tut >= 99) {
      const sp = decoSpot('bakery');
      if (sp && go('actPlaceDeco', BUILD_SECS(), 'bakery', sp[0], sp[1]).ok) mark('bakeryBuilt');
    }
    // cook / make what the order and Hazel need first, then (cooksForSale) the best-selling recipe from surplus
    const need = needs();
    const cookFor = (k, i, keep) => {
      const m = maker(k), r = recipeOf(k);
      const ok = Object.entries(r.need).every(([x, q]) => (S.items[x] || 0) - (keep[x] || 0) >= q);
      if (!ok) return false;
      if (m === 'kitch') return go('actCook', menu('kitch') + cost.menuReadSeconds + cost.tapSeconds, k).ok;
      if (m === 'bake') return go('actWsMake', menu('bake') + cost.menuReadSeconds + cost.tapSeconds, bakery(), k).ok;
      return go('actWsMake', menu('cream') + cost.menuReadSeconds + cost.tapSeconds, cream(), k).ok;
    };
    for (const k of Object.keys(need)) {
      const m = maker(k);
      if (m !== 'kitch' && m !== 'cream' && m !== 'bake') continue;
      let short = need[k] - (S.items[k] || 0) - coming(k);
      while (short-- > 0 && has() && cookFor(k, 0, {})) { /* one jar per cook */ }
    }
    // (bakesBread) keep the Bakery's free slots busy with bread, after what the order and Hazel need
    if (bakery() && maker('bread') && dec.bakesBread) {
      let guard = a.bakeSlots();
      while (guard-- > 0 && has() && (bakery().q || []).length < a.bakeSlots() && (S.items.flour || 0) >= a.RECIPES.bread.need.flour) {
        if (!go('actWsMake', menu('bake') + cost.tapSeconds, bakery(), 'bread').ok) break;
      }
    }
    if (!dec.cooksForSale || !has()) return;
    const keep = reserve();
    for (const m of ['kitch', 'cream', 'bake']) {
      const cands = [...Object.keys(a.RECIPES), ...Object.keys(a.CREAM_R)].filter((k, i, l) => l.indexOf(k) === i && maker(k) === m);
      cands.sort((x, y) => a.GOODS[y].sell - a.GOODS[x].sell);
      for (const k of cands) {
        let guard = 8;
        while (guard-- > 0 && has()) {
          const o = m === 'cream' ? cream() : bakery();
          const free = m === 'kitch' ? S.kitch.q.length < a.kitchSlots() : (o.q || []).length < a.wsUp(o).slots;
          if (!free || !cookFor(k, 0, keep)) break;
        }
      }
    }
  }

  /* decisions.declineOrderWaitSeconds (optional; unset = keep every order it can make, the Phase 2A/2B behaviour):
     keep an order only if stock plus watered crops ripening within that many seconds covers it, else decline it for a
     new one. Goods count from stock only. */
  function fillsSoon(o) {
    const W = dec.declineOrderWaitSeconds;
    if (W == null) return true;
    const S = st();
    return lines(o).every((l) => {
      let n = S.items[l.k] || 0;
      if (a.CROPS[l.k]) n += S.plots.filter((p) => p.crop === l.k && p.w && ripeAt(p) <= s.now + W * SEC).length;
      return n >= l.n;
    });
  }

  function orders() {
    area = 'orders';
    const S = st();
    s.do('orderTick');
    if (S.order) for (const l of lines(S.order)) seenQty[l.k] = Math.max(seenQty[l.k] || 0, l.n);
    if (S.order && lines(S.order).every((l) => (S.items[l.k] || 0) >= l.n)) {
      const ad = P.monetization.watchesBonusAds && a.adsLeft() > 0;
      if (go('actFulfilOrder', cost.menuOpenSeconds + cost.tapSeconds + (ad ? cost.adWatchSeconds : 0), ad ? a.AD_ORDER_MUL : 1).ok) { lvUp(); mark('firstOrder'); }
    } else if (S.order && (!lines(S.order).every((l) => canMake(l.k)) || !fillsSoon(S.order))) go('actDeclineOrder', cost.menuOpenSeconds + cost.tapSeconds);
    const fresh = s.do('carpTick');
    if (fresh && !mile.hazelAvailable) mark('hazelAvailable', { t: s.now });
    if (S.carp.req && S.carp.req.lines.every((l) => a.lineHave(l) >= l.n)) {
      const r = go('actHazel', cost.menuOpenSeconds + cost.menuReadSeconds);
      if (r.ok) { lvUp(); if (mile.hazelAvailable) mark('hazelDone', { waitHours: +((s.now - mile.hazelAvailable.t) / HOUR).toFixed(2) }); }
    }
  }

  function claims() {
    area = 'claims';
    const S = st();
    if (dec.claimsDailyGift && a.loginReady()) { if (go('actClaimLogin', cost.menuOpenSeconds + cost.tapSeconds).ok) mark('firstDailyGift'); lvUp(); }
    if (dec.claimsQuests && S.tut >= 99 && S.level >= a.QUEST_UNLOCK) {
      // the board is opened (actOpenQuests: rolls today's quests if the day changed) when it is stale or has a reward waiting
      const q0 = S.quest, stale = !q0 || q0.day !== a.dayKey() || !q0.list.length;
      const waiting = !stale && (q0.list.some((x) => !x.claimed && x.p >= x.n) || (!q0.chest && q0.list.every((x) => x.claimed)));
      if (!(stale || waiting) || !go('actOpenQuests', menu('quests')).ok) { lvUp(); return claimAch(); }
      const q = S.quest;
      q.list.forEach((x, i) => { if (has() && !x.claimed && x.p >= x.n && go('actClaimQuest', menu('quests') + cost.tapSeconds, i).ok) mark('firstQuestClaim'); });
      if (has() && !q.chest && q.list.length && q.list.every((x) => x.claimed)) { if (go('actClaimQuestChest', menu('quests') + cost.tapSeconds).ok) mark('firstQuestChest'); }
      lvUp();
    }
    claimAch();
  }
  function claimAch() {
    const S = st();
    if (dec.claimsAchievements && has()) {
      const ready = a.ACH.filter((x) => ((S.achC || {})[x.id] || 0) < a.achTier(x));
      if (ready.length > 1) go('actClaimAllAch', menu('ach') + cost.tapSeconds);
      else if (ready.length === 1) go('actClaimAch', menu('ach') + cost.tapSeconds, ready[0].id);
      if (ready.length) mark('firstAchievement');
    }
  }

  function sell() {
    area = 'selling';
    const keep = reserve();
    const goods = ['flour', 'bread', 'egg', 'milk', ...Object.keys(a.RECIPES), ...Object.keys(a.CREAM_R)].filter((k, i, l) => l.indexOf(k) === i);
    // decisions.keepForOrders (optional, default 0): crops kept in stock for orders instead of going to the bin
    const spare = (k) => (st().items[k] || 0) - Math.max(keep[k] || 0, a.CROPS[k] ? dec.keepForOrders || 0 : 0);
    const list = [...unlocked(), ...goods];
    /* decisions.binOnlyToBuy (optional): the bin is a way to finish a purchase, not the main income. Sell spare stock
       only when it covers the gold the next purchase lacks (goldShort, from the last spending pass), or when gold is
       below dec.cashFloor (seed money). Prices come from the game's own tables. */
    if (dec.binOnlyToBuy) {
      const price = (k) => (a.CROPS[k] ? a.CROPS[k].sell : a.GOODS[k] ? a.GOODS[k].sell : 0);
      const worth = list.reduce((v, k) => v + Math.max(0, spare(k)) * price(k), 0);
      if (!(st().gold < (dec.cashFloor || 0) || (goldShort > 0 && worth >= goldShort))) return;
    }
    for (const k of list) {
      if (!has()) return;
      const n = spare(k);
      if (n > 0) go('actSellBin', cost.tapSeconds, k, n);
    }
  }

  /* ---------- spending: buildings, land, upgrades, farmhouse, tools (dec.spendPriority) ---------- */
  const spotFor = (k) => { const [x, y] = a.BDEF[k], sp = a.autoSpot(k, Math.floor(x / a.T), Math.floor(y / a.T)); return sp && [(sp[0] + 0.5) * a.T, (sp[1] + 0.6) * a.T]; };
  const decoSpot = (k) => { const d = a.decoOf(k), [x, y] = a.BDEF.mill, sp = a.autoSpot(k, Math.floor(x / a.T), Math.floor(y / a.T)); return sp && [sp[0] - (d.w ? Math.round((d.w - 1) / 2) : 0), sp[1]]; };
  const BUILD_SECS = () => cost.menuOpenSeconds * 2 + cost.menuReadSeconds + cost.tapSeconds; // Build mode, pick, preview, confirm
  const UPG_SECS = () => cost.menuOpenSeconds * 2 + cost.menuReadSeconds + cost.tapSeconds;   // building panel, upgrade popup
  const homeTier = () => (st().home && st().home.tier) || 0;
  const upTable = { mill: () => a.MILL_UP, coop: () => a.COOP_UP, barn: () => a.BARN_UP, kitch: () => a.KITCH_UP, creamery: () => a.WS_UP };
  const lvOf = (k) => (k === 'creamery' ? (cream() && cream().lv) || 0 : st()[k].lv || 0);
  const isBuilt = (k) => (k === 'creamery' ? !!cream() : k === 'mill' ? !!st().mill.built : built(k));

  /* The targets the player could spend on now, in the profile's priority order. Each: id, eligible (unlocked and its
     prerequisites met: the game's own gates), cost {gold, planks, nails}, buy(). */
  function targets() {
    const S = st(), list = [];
    const nextHome = a.homeNext();
    const homeWants = new Set(nextHome ? nextHome.goals.filter((g) => g.k && g.v() < g.n).map((g) => g.k) : []);
    for (const kind of dec.spendPriority) {
      if (kind === 'expansion') {
        const e = a.EXPANSIONS[S.exp];
        if (e) list.push({ id: `expansion${S.exp + 1}`, kind, eligible: S.level >= e.lvl, cost: { gold: e.cost, planks: e.pl || 0, nails: 0 },
          buy: () => { const i = S.exp; const r = go('actBuyExpansion', cost.menuOpenSeconds + cost.menuReadSeconds, i); if (r.ok) mark(`expansion${i + 1}`); return r; } });
      } else if (['mill', 'coop', 'barn', 'kitch'].includes(kind)) {
        if (kind !== 'mill' && !uses[kind]) continue;
        if (isBuilt(kind)) continue;
        const it = a.bItem(kind);
        list.push({ id: `${kind}Built`, kind, eligible: S.level >= it.lv, cost: { gold: it.cost, planks: 0, nails: 0 },
          buy: () => { const sp = spotFor(kind); if (!sp) return { ok: false, why: 'blocked' }; const r = go('actPlaceBuilding', BUILD_SECS(), kind, sp[0], sp[1]); if (r.ok) mark(kind === 'mill' ? 'millBuilt' : `${kind}Built`); return r; } });
      } else if (kind === 'creamery') {
        if (!uses.creamery || cream() || !built('barn')) continue;
        const d = a.decoOf('creamery');
        list.push({ id: 'creameryBuilt', kind, eligible: S.level >= d.lv, cost: { gold: d.cost, planks: d.pl || 0, nails: 0 },
          buy: () => { const sp = decoSpot('creamery'); if (!sp) return { ok: false, why: 'blocked' }; const r = go('actPlaceDeco', BUILD_SECS(), 'creamery', sp[0], sp[1]); if (r.ok) mark('creameryBuilt'); return r; } });
      } else if (kind === 'farmhouse') {
        if (!nextHome) continue;
        const goals = S.tut >= 99 && S.level >= a.HOME_UNLOCK && nextHome.goals.every((g) => g.v() >= g.n);
        list.push({ id: `farmhouse${homeTier() + 1}`, kind, eligible: goals, cost: { gold: 0, planks: nextHome.pl || 0, nails: nextHome.nl || 0 },
          buy: () => { const r = go('actUpgradeHome', cost.menuOpenSeconds + cost.menuReadSeconds + cost.tapSeconds); if (r.ok) { mark(`farmhouseTier${r.tier}`); lvUp(); } return r; } });
      } else if (kind === 'upgrades') {
        if (!dec.upgradesBuildings) continue;
        // buildings the next farmhouse tier asks for first, then the rest in a fixed order
        const order = ['mill', 'coop', 'barn', 'kitch', 'creamery'].sort((x, y) => (homeWants.has(y) ? 1 : 0) - (homeWants.has(x) ? 1 : 0));
        for (const k of order) {
          if (!isBuilt(k) || (k !== 'mill' && !uses[k])) continue;
          const nx = upTable[k]()[lvOf(k) + 1];
          if (!nx) continue;
          list.push({ id: `${k}Lv${lvOf(k) + 2}`, kind, // the game shows a built building as Lv 1 (bTier)
            eligible: S.level >= (nx.lvl || 0), cost: { gold: nx.gold || 0, planks: nx.planks || 0, nails: nx.nails || 0 },
            buy: () => { const r = k === 'creamery' ? go('actUpgrade', UPG_SECS(), 'deco', cream()) : go('actUpgrade', UPG_SECS(), k); if (r.ok) mark(`firstUpgrade`); return r; } });
        }
      } else if (kind === 'tools') {
        if (!dec.upgradesTools) continue;
        for (const k of dec.toolOrder) {
          const lv = a.toolLv(k), nx = a.TOOL_COST[lv];
          if (!nx) continue;
          list.push({ id: `${k}Lv${lv + 1}`, kind, eligible: S.level >= a.SMITH_UNLOCK, cost: { gold: nx.gold, planks: nx.planks || 0, nails: nx.nails || 0 },
            buy: () => { const r = go('actUpgradeTool', cost.screenChangeSeconds + cost.menuOpenSeconds + cost.menuReadSeconds + cost.tapSeconds, k); if (r.ok) mark('firstToolUpgrade'); return r; } });
        }
      }
    }
    return list;
  }
  const missing = (c) => {
    const S = st();
    return { gold: Math.max(0, c.gold - S.gold), planks: Math.max(0, c.planks - S.lum.planks), nails: Math.max(0, c.nails - S.nails) };
  };
  let blockedBy = null; // what the first eligible but unaffordable target lacked in this session
  let goldShort = 0; // gold the first gold-blocked target lacked in the last spending pass (binOnlyToBuy)

  function spendGold() {
    area = 'building';
    const S = st();
    goldShort = 0;
    for (const t of targets()) {
      if (!has()) return;
      if (!t.eligible) continue;
      const u = (upg[t.id] = upg[t.id] || {});
      if (!u.eligible) u.eligible = stamp();
      // planks: trade logs at the axe's rate when logs cover what is missing
      let miss = missing(t.cost);
      if (miss.planks > 0 && S.lum.logs >= a.AXES[S.lum.axe].rate) { go('actTrade', cost.menuOpenSeconds + cost.tapSeconds, miss.planks); miss = missing(t.cost); }
      // nails: from the Blacksmith for gold, when nails are all that is missing (gold left for the target)
      while (dec.buysNails && miss.nails > 0 && !miss.planks && S.level >= a.SMITH_UNLOCK && a.nailsLeft() > 0 && S.gold - a.nailPrice() >= t.cost.gold && has()) {
        area = 'blacksmith';
        if (!go('actBuyNail', menu('smith') + cost.tapSeconds).ok) break;
        miss = missing(t.cost);
      }
      area = 'building';
      if (!miss.gold && !miss.planks && !miss.nails) {
        if (!u.affordable) u.affordable = stamp();
        // upgrades and tools wait for a moment the player feels like it (chance per pass); buildings, land, farmhouse at once
        if ((t.kind === 'upgrades' || t.kind === 'tools') && !chance(dec.upgradeWhenAffordableChance)) continue;
        if (t.kind === 'tools') area = 'blacksmith';
        const r = t.buy();
        area = 'building';
        if (r.ok) { u.bought = stamp(); lvUp(); continue; }
        if (out) return;
        continue;
      }
      if (!blockedBy) blockedBy = { id: t.id, miss };
      if (!goldShort && miss.gold > 0 && !miss.planks && !miss.nails) goldShort = miss.gold;
      // saving: gold is what lacks for a target the player saves for, so nothing further down the list is bought
      if (miss.gold > 0 && (t.kind !== 'mill' || dec.savesForMill)) return;
    }
    // the axe (gold only): only when nothing above is waiting for gold
    if (dec.buysAxes && a.AXES[S.lum.axe + 1] && S.gold - a.AXES[S.lum.axe + 1].cost >= dec.goldBuffer) go('actBuyAxe', cost.screenChangeSeconds + cost.menuOpenSeconds + cost.tapSeconds);
  }

  function fish() {
    const S = st();
    if (S.level < a.FISH_UNLOCK || !dec.doesFishing) return;
    if (S.fish.tut < 5) S.fish.tut = 5; // fishing guide (scene code) assumed done
    if (a.fishSta() < a.STA_COST) return;
    area = 'fishing';
    if (cost.screenChangeSeconds * 2 + cost.fishingCastSeconds > budget) return;
    spend(cost.screenChangeSeconds);
    if (sys.boosts || sys.journal) s.do('fishDaily'); // opening the pond starts its day (today's boost deal), as FishUI.enter does
    for (;;) {
      const c = go('actCast', cost.fishingCastSeconds);
      if (!c.ok) break;
      const r = c.cur.r, known = S.fish.tut >= 2 && S.fish.log[c.cur.sp] > 0;
      // a known species lands without the reel minigame (10_fishing reelStart); others: the profile's skill
      const ok = known || chance(sk.reelSuccessByRarity[r]);
      const secs = known ? sk.knownFishSeconds : sk.reelSecondsByRarity[r];
      if (ok) {
        const l = must('actLandFish', secs, c.cur);
        if (l.chest) must('actChest', cost.tapSeconds);
        mark('firstFish');
      } else must('actFishMiss', secs, c.cur);
      lvUp();
      if (budget < cost.fishingCastSeconds + cost.screenChangeSeconds) break;
    }
    const bag = Object.keys(S.fish.bag).filter((k) => S.fish.bag[k] > 0);
    if (bag.length) must('actSellFish', cost.menuOpenSeconds, bag);
    // the next rod when the shop has it and gold allows (the rule refuses otherwise), unless saving for the Mill
    if (!(dec.savesForMill && !S.mill.built && S.level >= a.MILL_UNLOCK) && budget > cost.menuOpenSeconds * SEC && S.gold >= dec.goldBuffer) {
      if (must('actBuyRod', 0).ok) mark(`rod${S.fish.rod}`);
    }
    monger();
    spend(Math.min(cost.screenChangeSeconds, Math.max(0, budget / SEC)));
  }

  function woods() {
    const S = st();
    if (S.level < a.LUM_UNLOCK || !dec.doesLumber) return;
    if (S.lum.tut < 5) S.lum.tut = 5; // woods guide (scene code) assumed done
    if (a.lumEn() < a.EN_COST && !(S.lum.hits > 0)) return;
    area = 'woods';
    if (cost.screenChangeSeconds * 2 + cost.tapSeconds > budget) return;
    spend(cost.screenChangeSeconds);
    for (;;) {
      const c = go('actChop', cost.tapSeconds);
      if (!c.ok) break;
      if (c.fell) { const f = must('actFell', cost.treeFellSeconds); if (f.plank) mark('firstPlank'); lvUp(); }
      if (budget < cost.tapSeconds * SEC + cost.screenChangeSeconds * SEC) break;
    }
    spend(Math.min(cost.screenChangeSeconds, Math.max(0, budget / SEC)));
  }


  /* ---------- Phase 3A: Fish Monger boosts and journal claims (at the pond, after selling the catch) ---------- */
  const once = new Set(); // systems already tried this session (each is visited at most once a session)
  const tryOnce = (id) => { if (!sys[id] || once.has(id)) return false; once.add(id); return chance(sys[id].visitChance); };
  function monger() {
    const S = st();
    if (tryOnce('boosts')) {
      const B = sys.boosts;
      let n = 0;
      for (const k of B.order) {
        while (n < B.ranksPerVisit && budget > (cost.menuOpenSeconds + cost.tapSeconds) * SEC) {
          const c = a.boostCost(k);
          if (c == null || S.fish.tok - c < (B.tokenReserve || 0)) break;
          const r = must('actBuyBoost', menu('boost') + cost.tapSeconds, k);
          if (!r.ok) break;
          n++; add(tally, 'boostRanks', 1); mark(`boost${k}${r.rank}`); mark('firstBoost');
        }
      }
    }
    if (tryOnce('journal')) {
      for (const k of Object.keys(a.JOURNAL)) {
        if (!a.FISH[k] || !a.jCan(k) || budget <= (cost.menuOpenSeconds + cost.tapSeconds) * SEC) continue;
        if (must('actClaimJournal', menu('journal') + cost.tapSeconds, k).ok) { add(tally, 'journalClaims', 1); mark('firstJournalClaim'); }
      }
    }
  }

  /* ---------- Phase 3A: the town's board, shop and well (one trip a session; location-independent rules) ----------
     Runs before the bin in each pass, so stock the board or Mabel's wanted item can use is not sold at bin price first.
     With no town system on it returns at once (no time, no random draw), so the historical player is unchanged. */
  function town() {
    const S = st();
    if (!(sys.board || sys.shop || sys.well || sys.comm) || once.has('town') || !a.townOpen()) return;
    once.add('town');
    const go_ = { board: tryOnce('board'), shop: tryOnce('shop'), well: tryOnce('well'), comm: S.level >= a.COMM_UNLOCK && tryOnce('comm') };
    if (!go_.board && !go_.shop && !go_.well && !go_.comm) return;
    if (budget < (cost.screenChangeSeconds * 2 + cost.menuOpenSeconds + cost.tapSeconds) * SEC) return;
    area = 'town';
    spend(cost.screenChangeSeconds);
    s.do('townSt'); // arriving opens the town's day (TownWorld.create)
    if (go_.board && has()) {
      /* Reading the board first rolls today's request when the last one is done; everything below uses that request.
         The Give button hands over as much as the request still takes (actBoardGive: min(stock, left)), so the player
         presses it only when that exact amount leaves every OTHER need covered and is worth a trip (minGive, or the whole
         rest of the request). Other needs = orders, Hazel, feed, Mill slots. A player that plans for the request
         (plansForRequest) counts it as one of its stock targets, so the soft targets may go to it; one that does not plan
         for it gives only what is spare above the targets too. */
      const b = s.do('boardSt'), keep = reserve(true, !!sys.board.plansForRequest);
      const left = b.n - b.got, give = Math.min(S.items[b.k] || 0, left);
      if (!b.done && give >= Math.min(left, sys.board.minGive || 1) && (S.items[b.k] || 0) - give >= (keep[b.k] || 0)) {
        const r = go('actBoardGive', cost.menuOpenSeconds + cost.tapSeconds);
        if (r.ok && r.done) { add(tally, 'boards', 1); mark('firstBoard'); lvUp(); }
      } else spend(Math.min(cost.menuOpenSeconds, Math.max(0, budget / SEC))); // read it, nothing to give yet
    }
    if (go_.shop && has()) {
      const keep = reserve(), want = a.townWant();
      const n = Math.min(S.items[want] || 0, a.T_WANT_MAX - a.townSt().sold);
      // the Sell button sells everything up to the cap, so the player only presses it when none of that is needed
      if (sys.shop.sellsWanted && n > 0 && (S.items[want] || 0) - n >= (keep[want] || 0)) { if (go('actTownSell', menu('shop') + cost.tapSeconds).ok) add(tally, 'shopSales', 1); }
      for (const o of a.townStock()) {
        if (!has()) break;
        const isSeed = o.id.startsWith('seed_');
        if (!((isSeed && sys.shop.buysSeedDeals) || (o.id === 'bait' && sys.shop.buysBait))) continue;
        if (a.townSt().bought[o.id] || goldShort > 0 || S.gold - o.cost < dec.goldBuffer) continue;
        if (go('actTownBuy', menu('shop') + cost.tapSeconds, o.id).ok) add(tally, 'shopBuys', 1);
      }
    }
    if (go_.well && has()) { const r = go('actWish', cost.tapSeconds); if (r.ok) { add(tally, 'wishes', 1); mark('firstWish'); lvUp(); } }
    if (go_.comm && has()) {
      /* Phase 3B: Mabel's commission (at her stall). Reading it lets a planning player make its goods (needs()). Deliver
         only when every line is in stock and handing it over leaves every other need covered. */
      commSeen = a.dayKey();
      const l = a.commList(), keep = reserve(false, !!sys.comm.plansFor), ok = (x) => (S.items[x.k] || 0) >= x.n && (S.items[x.k] || 0) - x.n >= (keep[x.k] || 0) - (sys.comm.plansFor ? x.n : 0);
      if (S.town.comm !== a.dayKey() && l.length && l.every(ok)) {
        const r = go('actCommission', menu('comm') + cost.menuReadSeconds + cost.tapSeconds);
        if (r.ok) { add(tally, 'commissions', 1); mark('firstCommission'); lvUp(); }
      } else spend(Math.min(cost.menuOpenSeconds + cost.menuReadSeconds, Math.max(0, budget / SEC))); // read it
    }
    spend(Math.min(cost.screenChangeSeconds, Math.max(0, budget / SEC)));
  }

  /* ---------- Phase 3B: festival giving (the basket on the farm HUD, festival days only) ----------
     Gives crops that nothing else needs (reserve()), in-season first since they count double. The Give button hands over
     festTake(k), what still counts toward the last prize, so the player presses it only when that leaves its needs
     covered. Off, or not a festival day: returns at once, no time and no random draw. */
  function festival() {
    const S = st();
    if (!sys.fest || !a.festOn() || !tryOnce('fest')) return;
    if (budget < (cost.menuOpenSeconds + cost.tapSeconds) * SEC) return;
    area = 'festival';
    const fs = s.do('festState'); // opening the basket starts this festival's tally (UI.openFest)
    spend(cost.menuOpenSeconds);
    if (fs.got >= a.FEST_TIERS.length) return;
    const keep = reserve();
    const ks = unlocked().sort((x, y) => (a.inSeason(y) ? 1 : 0) - (a.inSeason(x) ? 1 : 0));
    for (const k of ks) {
      if (!has() || st().fest.got >= a.FEST_TIERS.length) break;
      const n = a.festTake(k);
      if (!n || (S.items[k] || 0) - n < (keep[k] || 0)) continue;
      const r = go('actFestGive', cost.tapSeconds, k);
      if (r.ok) { add(tally, 'festGives', 1); add(tally, 'festPrizes', r.prizes.length); if (r.prizes.length) mark('firstFestPrize'); lvUp(); }
    }
  }

  /* ---------- Phase 3B: the pet (bed on the farm, pet panel) ----------
     Adopts once it is offered (adoptChance per session), taps today's dig spot (digChance), and on a panel visit
     (visitChance) levels up while the materials allow, locks slots at lockTier or better, and rerolls up to
     rerollsPerVisit while the best open slot is below targetTier, keeping goldReserve gold and never while gold is
     short for a purchase. Off: returns at once. */
  function pet() {
    const S = st(), PS = sys.pet;
    if (!PS || S.tut < 99 || S.level < a.PET_UNLOCK) return;
    area = 'pet';
    if (!S.pet || !S.pet.has) {
      if (once.has('petAdopt')) return;
      once.add('petAdopt');
      if (!chance(PS.adoptChance)) return;
      const r = go('actPetAdopt', cost.menuOpenSeconds + cost.menuReadSeconds + cost.tapSeconds, PS.kind, a.PET_NAMES[PS.kind][0]);
      if (r.ok) mark('petAdopted');
      return;
    }
    const d = s.do('digSt'); // the farm rolls today's dig spot as soon as the pet is home (Farm.late2Key)
    if (d && !d.done && !once.has('petDig')) {
      once.add('petDig');
      if (chance(PS.digChance)) { const r = go('actPetDig', cost.tapSeconds); if (r.ok) { add(tally, 'digs', 1); mark('firstDig'); lvUp(); } }
    }
    if (!has() || !tryOnce('pet')) return;
    const p = S.pet;
    while (has() && a.petCanLevel()) { const r = go('actPetLevel', menu('pet') + cost.tapSeconds); if (!r.ok) break; mark(`petLv${r.lv}`); }
    for (let i = 0; i < p.lv && has(); i++) {
      if (!p.lock[i] && p.slots[i] && p.slots[i].t >= PS.lockTier && p.lv - a.petLocks() > 1) go('actPetLock', menu('pet') + cost.tapSeconds, i);
    }
    const best = () => Math.max(-1, ...p.slots.slice(0, p.lv).filter((x, i) => x && !p.lock[i]).map((x) => x.t));
    for (let n = 0; n < PS.rerollsPerVisit && has(); n++) {
      if (best() >= PS.targetTier || goldShort > 0 || S.gold - a.petRerollCost() < PS.goldReserve) break;
      const r = go('actPetReroll', menu('pet') + cost.tapSeconds);
      if (!r.ok) break;
      add(tally, 'petRerolls', 1);
      for (const i of r.out) if (p.slots[i].t >= PS.lockTier && p.lv - a.petLocks() > 1 && has()) go('actPetLock', cost.tapSeconds, i);
    }
  }

  /* ---------- Phase 3B: the Produce Peddler (Pete's wagon on the farm path, from L10) ----------
     The farm checks on Pete every frame (pedTick: he arrives once his return time has passed, rolling his stock and his
     next gap); here that check runs once per pass. On a visit (visitChance per session) the player buys only crops that
     the open order, Hazel or a planned request still lacks in stock, in the smallest bundle that covers the gap (else
     the biggest left), keeping goldReserve gold and never while saving for a purchase. sendsOff = taps "All done"
     afterwards, which restarts his return timer from now. Off: returns at once, no rule call and no random draw. */
  function peddler() {
    const S = st(), PS = sys.ped;
    if (!PS || S.tut < 99 || S.level < a.PED_UNLOCK) return;
    if (!s.do('pedTick') || !tryOnce('ped')) return;
    if (budget < (cost.menuOpenSeconds + cost.tapSeconds) * SEC) return;
    area = 'peddler';
    add(tally, 'pedVisits', 1);
    const need = needs(), p = S.ped;
    let bought = 0;
    for (let i = 0; i < p.items.length && has(); i++) {
      const it = p.items[i], short = (need[it.k] || 0) - (S.items[it.k] || 0), left = a.PED_CAP - it.n;
      if (short <= 0 || left < a.PED_B[0][0]) continue;
      const fits = a.PED_B.filter(([n]) => n <= left);
      const [n, dsc] = fits.find(([m]) => m >= short) || fits[fits.length - 1];
      if (goldShort > 0 || S.gold - a.pedCost(it.k, n, dsc) < PS.goldReserve) continue;
      const r = go('actPedBuy', menu('ped') + cost.menuReadSeconds + cost.tapSeconds, i, n, dsc);
      if (!r.ok) continue;
      bought++; add(tally, 'pedBuys', 1); add(tally, 'pedUnits', n); mark('firstPedBuy');
      if (r.left) return; // sold out: he leaves at once
    }
    if (!bought) spend(Math.min(cost.menuOpenSeconds + cost.menuReadSeconds, Math.max(0, budget / SEC))); // looked, nothing needed
    if (PS.sendsOff && has() && a.pedHere()) go('actPedDone', cost.tapSeconds);
  }

  /* ---------- session calendar (ET): first session at the save's start time, then check-ins over the active hours ---------- */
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
  const sessions = [];
  for (const sl of slots) {
    if (sl.t > s.now) s.advanceTo(sl.t);
    budget = sl.min * MIN; overrun = 0; out = false; blockedBy = null; once.clear();
    const d = dayOf(s.now);
    const S = st(), g0 = S.gold, x0 = S.xp, l0 = S.level, p0 = played;
    while (has()) {
      const before = budget;
      opened.clear();
      farm(); if (has()) produce(); if (has()) orders(); if (has()) claims(); if (has()) peddler(); if (has()) festival(); if (has()) town(); if (has()) sell(); if (has()) spendGold(); if (has()) pet(); if (has()) fish(); if (has()) woods();
      if (out || budget <= 0) break;
      if (budget !== before) continue;
      // nothing to do: wait for the next crop or good if it comes soon enough for this person, else end the session early
      const ready = [...S.plots.filter((p) => p.crop && p.w).map(ripeAt), ...(S.mill.built ? S.mill.q.map((q) => q.e || q.t || Infinity) : []),
        ...(built('coop') ? S.coop.hens.filter((t) => t > 0) : []), ...(built('barn') ? S.barn.cows.filter((t) => t > 0) : []),
        ...(built('kitch') ? S.kitch.q.map((q) => q.e) : []), ...(cream() ? (cream().q || []).map((q) => q.t) : [])].filter(Number.isFinite);
      const next = Math.min(...ready);
      const wait = next - s.now;
      if (!Number.isFinite(next) || wait > P.sessions.maxWaitSeconds * SEC) break;
      const ms = Math.min(budget, Math.max(5 * SEC, wait));
      played += ms; budget -= ms; timeBy.waiting += ms; s.advance(ms);
    }
    const usedMin = (played - p0) / MIN;
    sessions.push({ budgetMin: sl.min, usedMin: +usedMin.toFixed(2), overrunSec: +(overrun / SEC).toFixed(1) });
    if (blockedBy) for (const [res, n] of Object.entries(blockedBy.miss)) if (n > 0) { add(shortSessions, res, 1); add(shortMin, res, usedMin); }
    const D = (daily[d] = daily[d] || { xp: 0, gold: 0, playedMin: 0 });
    D.xp += S.xp - x0; D.gold += Math.max(0, S.gold - g0); D.playedMin += usedMin;
    if (keepLog) log.push(`day ${d} ${new Date(sl.t).toLocaleTimeString('en-US', { timeZone: 'America/New_York', hour: 'numeric', minute: '2-digit' })} ET  ${sl.min} min (used ${usedMin.toFixed(1)}): level ${l0}->${S.level}, gold ${g0}->${S.gold}, plots ${S.plots.length}, planks ${S.lum.planks}, nails ${S.nails}${blockedBy ? `, next ${blockedBy.id} short ${Object.entries(blockedBy.miss).filter(([, n]) => n > 0).map(([k, n]) => `${n} ${k}`).join(', ')}` : ''}`);
  }

  /* Detected deadlocks (this run only; see lib/safety.js for the worst-case probes, which are a separate question).
     Hard: no crop in the ground, no seeds, nothing to sell or make, too little gold for the cheapest seed, and no daily
     gift to wait for. Soft: two played days in a row with no XP and no gold earned. */
  const S = st();
  const reasons = [];
  const minSeed = Math.min(...unlocked().map((k) => a.CROPS[k].seedCost));
  const sellable = Object.keys(S.items).some((k) => (S.items[k] || 0) > 0 && (a.CROPS[k] || a.GOODS[k])) || Object.values(S.fish.bag).some((n) => n > 0);
  const inProd = (S.mill.out || 0) + S.mill.q.length + (built('coop') ? S.coop.out + S.coop.hens.filter((t) => t > 0).length : 0) + (built('kitch') ? a.kitchOut() + S.kitch.q.length : 0);
  if (!S.plots.some((p) => p.crop) && !unlocked().some((k) => S.seeds[k] > 0) && !sellable && !inProd && S.gold < minSeed && S.level < a.LOGIN_UNLOCK) reasons.push('hard: no crops, seeds, goods or gold for a seed');
  const dk = Object.keys(daily).map(Number).sort((x, y) => x - y);
  for (let i = 1; i < dk.length; i++) {
    const A = daily[dk[i - 1]], B = daily[dk[i]];
    if (A.playedMin > 0 && B.playedMin > 0 && !A.xp && !B.xp && !A.gold && !B.gold) { reasons.push(`soft: no XP or gold on played days ${dk[i - 1]} and ${dk[i]}`); break; }
  }

  const reload = s.checkReload();
  const m = (k, f = 'activeMin') => (mile[k] ? mile[k][f] : null);
  const sum = (o) => Object.values(o).reduce((x, y) => x + y, 0);
  const sorted = (o) => Object.fromEntries(Object.entries(o).sort(([x], [y]) => (x < y ? -1 : 1)));
  const earnedT = sum(earned), spentT = sum(spent);
  const metrics = {
    // Phase 2A metrics (same ids and meaning, so 2A and 2B reports compare)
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
    // Phase 2B: active play AND calendar time to milestones, new systems, economy, sessions
    millElapsedHours: m('millBuilt', 'elapsedHours'),
    blacksmithActiveMin: m(`L${a.SMITH_UNLOCK}`),
    blacksmithElapsedHours: m(`L${a.SMITH_UNLOCK}`, 'elapsedHours'),
    level19ActiveMin: m('L19'),
    level19ElapsedHours: m('L19', 'elapsedHours'),
    coopDay: m('coopBuilt', 'day'),
    barnDay: m('barnBuilt', 'day'),
    kitchenDay: m('kitchBuilt', 'day'),
    creameryDay: m('creameryBuilt', 'day'),
    firstUpgradeDay: m('firstUpgrade', 'day'),
    firstToolUpgradeDay: m('firstToolUpgrade', 'day'),
    farmhouseTier2Day: m('farmhouseTier2', 'day'),
    farmhouseTierAtEnd: homeTier(),
    goldEarned: earnedT,
    goldSpent: spentT,
    goldAtEnd: S.gold,
    shortGoldMin: +(shortMin.gold || 0).toFixed(2),
    shortPlanksMin: +(shortMin.planks || 0).toFixed(2),
    shortNailsMin: +(shortMin.nails || 0).toFixed(2),
    sessionOverrunMaxSec: Math.max(0, ...sessions.map((x) => x.overrunSec)),
    // resources by total (sources in `resources`)
    xpEarned: sum(res.xp),
    planksEarned: sum(res.planks),
    nailsEarned: sum(res.nails),
  };
  // Phase 3A: only reported when a system is on, so the historical runs keep their exact shape
  if (Object.keys(sys).length) Object.assign(metrics, {
    boostRanksAtEnd: Object.values(S.fish.boost).reduce((x, y) => x + y, 0),
    journalTiersClaimed: Object.values((S.fish.jc) || {}).reduce((x, y) => x + y, 0),
    boardsDone: tally.boards || 0,
    wishes: tally.wishes || 0,
    townShopBuys: tally.shopBuys || 0,
    townShopSales: tally.shopSales || 0,
    firstBoostActiveMin: m('firstBoost'),
    firstBoardDay: m('firstBoard', 'day'),
  });
  // Phase 3B: only reported when a 3B system is on, so Phase 3A runs keep their exact shape
  if (sys.fest || sys.pet || sys.comm || sys.ped) Object.assign(metrics, {
    festPrizes: tally.festPrizes || 0,
    petAdoptDay: m('petAdopted', 'day'),
    petLevelAtEnd: S.pet && S.pet.has ? S.pet.lv : 0,
    petRerolls: tally.petRerolls || 0,
    petBestTier: S.pet && S.pet.has ? Math.max(...S.pet.slots.filter(Boolean).map((x) => x.t)) : null,
    petDigs: tally.digs || 0,
    commissions: tally.commissions || 0,
    pedVisits: tally.pedVisits || 0,
    pedBuys: tally.pedBuys || 0,
    pedUnits: tally.pedUnits || 0,
  });
  for (const v of Object.values(mile)) delete v.t;
  const round = (o) => Object.fromEntries(Object.entries(o).map(([k, v]) => [k, +(v / MIN).toFixed(2)]));
  return {
    profile: P.id, seed, days, metrics, milestones: mile, deadlock: reasons,
    violations: s.violations.map((v) => ({ id: v.id, where: v.where, msg: v.msg })),
    reload,
    economy: { earned: sorted(earned), spent: sorted(spent), earnedTotal: earnedT, spentTotal: spentT, unbooked: S.gold - gold0 - (earnedT - spentT) },
    resources: Object.fromEntries(Object.entries(res).map(([k, v]) => [k, sorted(v)])),
    systems: Object.keys(sys).sort(),
    shortages: { minutes: sorted(Object.fromEntries(Object.entries(shortMin).map(([k, v]) => [k, +v.toFixed(2)]))), sessions: sorted(shortSessions) },
    upgrades: upg,
    time: { activeMinByArea: round(timeBy) },
    sessions: { count: sessions.length, budgetMin: +sessions.reduce((x, y) => x + y.budgetMin, 0).toFixed(2), usedMin: +sessions.reduce((x, y) => x + y.usedMin, 0).toFixed(2), maxOverrunSec: metrics.sessionOverrunMaxSec },
    end: { level: S.level, xp: S.xp, gold: S.gold, plots: S.plots.length, mill: !!S.mill.built, coop: built('coop'), barn: built('barn'), kitchen: built('kitch'), creamery: !!cream(), farmhouseTier: homeTier(), nails: S.nails, planks: S.lum.planks, fishCaught: Object.values(S.fish.log).reduce((x, y) => x + y, 0) },
    draws: s.rng.gameplay.draws,
    log,
  };
}

module.exports = { runPlayer, AREAS, AREAS_3B };
