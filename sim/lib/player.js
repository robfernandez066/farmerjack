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
   commission, and the Produce Peddler (ped). Phase 3C: the Build-mode producers: sprinklers, compost, beehives, fruit
   trees, the greenhouse, sheep and the Loom. Phase 3D: the Market Wagon, the mine and its picks, the Jeweler and the
   Museum. Off unless the run lists them.

   Not modelled (scene-only or out of scope, README "Limitations"): the tutorial itself (assumed tutorialMinutes), town
   restoration, shooting stars. Orders for goods the player cannot make are declined. */
const { Simulation, DAY, HOUR, MIN } = require('./sim');
const { createStreams } = require('./rng');
const { startSave, etMidnight } = require('./starts');
const { PACKS } = require('./systems');

const SEC = 1000;
const AREAS = ['farm', 'orders', 'production', 'selling', 'building', 'blacksmith', 'claims', 'fishing', 'woods', 'town', 'waiting'];
/* Phase 3B areas, listed in a run's time only once used (so runs without Phase 3B systems keep their exact shape). */
const AREAS_3B = ['festival', 'pet', 'peddler'];
const AREAS_3D = ['wagon', 'mine', 'jeweler', 'museum', 'hall']; // Phase 3D, the same way

/* Gold booking: rule -> category. A few rules are split by what they were called with (see book()). */
const EARN = {
  actSellBin: 'bin: crops', actFulfilOrder: 'villager orders', actOpenLetter: 'friendship letters', actHazel: 'Hazel', actSellFish: 'fish sales',
  actLandFish: 'fishing', actChest: 'fishing chests', actClaimQuest: 'daily quests', actClaimQuestChest: 'daily quests',
  actClaimAch: 'achievements', actClaimAllAch: 'achievements', actClaimLogin: 'daily gift', actUpgradeHome: 'farmhouse rewards',
  levelUps: 'level-up rewards', actFell: 'woods', actHarvest: 'golden harvests',
  actBoardGive: 'Town Board', actTownSell: 'town shop: wanted item', actWish: 'wishing well',
  actFestGive: 'festival prizes', actPetDig: 'pet dig', actCommission: 'commissions',
  actWagFill: 'Market Wagon', actWagSend: 'Market Wagon', actMineBreak: 'mine: stone', actCafeSell: 'cafe special (Grange Hall)',
};
const SPEND = {
  actPlant: 'seeds', actBuyExpansion: 'land', actPlaceBuilding: 'buildings', actPlaceDeco: 'buildings', actUpgrade: 'building upgrades',
  actBuyNail: 'nails', actUpgradeTool: 'tool upgrades', actBuyRod: 'fishing rods', actBuyAxe: 'axes',
  actTownBuy: 'town shop: offers', actPetReroll: 'pet rerolls', actPedBuy: 'Produce Peddler',
  actGhPlant: 'exotic seeds', actBuySheep: 'sheep',
  actBuyMineUp: 'mine upgrades', actJewelMake: 'jewelry', actHallGive: 'Grange Hall', actDriveGive: 'Harvest Drive', actDriveExtra: 'Harvest Drive', actLandmarkGive: 'landmarks', actBuyLand: 'new land', actStartStudy: 'research',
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
 * @param {string}  [o.build]       'public' = the game as players get it: no ads, no purchases (lib/loader.js)
 * @param {boolean} [o.record]      adds `daily` (the farm at the end of every day) and reloads the save once a week; changes no choice or roll
 * @param {object}  [o.packs]       after-launch content switched on in the game (lib/loader.js), also when no system uses it; default: what `systems` names
 * @param {boolean} [o.detail]      adds `detail`: building collections per visit, order waits, goods made, use of the after-launch content; changes no choice or roll
 * @returns {object} plain JSON: metrics, milestones, economy, shortages, upgrades, time, end state, violations, deadlocks
 */
function runPlayer({ seed, profile: P, days = 14, keepLog = false, from = startSave(), onAction = null, systems = {}, build = 'dev', record = false, packs = null, detail = false }) {
  const packOn = PACKS.filter((k) => systems && systems[k]); // after-launch content this player uses
  const s = new Simulation({ seed, start: from.start, save: from.save, build, packs: packs || (packOn.length ? { on: packOn } : null) });
  const a = s.api, cost = P.actionCost, dec = P.decisions, sk = P.skill;
  const st = () => s.st;
  const me = createStreams(`${seed}:player:${P.id}`).gameplay.random;
  const dayStart = etMidnight(Date.parse(from.start)); // midnight ET of day 1 (the played-tutorial save starts a few minutes after 8:00 ET)
  const tutMin = P.sessions.tutorialMinutes; // ASSUMED until calibrated: the tutorial is scene code, not simulated
  const t0 = Date.parse(from.start) - tutMin * MIN; // calendar time 0 = when the (assumed) tutorial began
  const log = [];
  const mile = {};
  const upg = {}; // target -> {eligible, affordable, bought} stamps
  /* Shortages (what the first purchase the player could not afford lacked), three separate measures; none is time spent
     waiting, because the player keeps farming meanwhile:
     - shortMin / shortSessions: whole length and number of the sessions that met such a shortage (the historical numbers);
     - shortPlay: active play between the spending pass that found the shortage and the next pass, session gaps left out;
     - upg[id].delay: per purchase, how long it stood unlocked but short of each resource (the real delay). */
  const shortMin = {}, shortSessions = {}, shortPlay = {};
  let shortNow = null; // {since, miss}: the shortage found by the last spending pass
  const closeShort = () => { if (shortNow) for (const [r, n] of Object.entries(shortNow.miss)) if (n > 0) add(shortPlay, r, played - shortNow.since); shortNow = null; };
  const earned = {}, spent = {}, timeBy = Object.fromEntries(AREAS.map((k) => [k, 0]));
  const res = { xp: {}, planks: {}, planksSpent: {}, nails: {}, nailsSpent: {} }; // by source rule
  const sys = systems || {}; // Phase 3A: only the systems listed here are used (each with this profile's settings)
  let commSeen = ''; // Phase 3B: the day the player last saw Mabel's commission
  let wagSeen = -1; // Phase 3D: the wagon visit (wagon.n) whose crates the player has looked at
  const goodsIn = {}, goodsOut = {}, dailyRec = [], reloads = []; // only with record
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

  /* Phase 3C goods and pieces get their own lines (never reached with those systems off). */
  const binKind = (k) => (a.ORES.includes(k) ? 'bin: ore and gems' : a.EXO[k] || a.EXO_R.includes(k) ? 'bin: exotics' : k === 'honey' || k === 'apple' || k === 'peach' ? 'bin: honey and fruit' : k === 'wool' || a.LOOM_R[k] || a.TAILOR_R[k] ? 'bin: wool goods' : 'bin: goods');
  const PIECE = { sprinkler: 'sprinklers', compost: 'compost bins', beehive: 'beehives', flowerbed_red: 'beehives', tree_apple: 'fruit trees', tree_peach: 'fruit trees' };
  function book(rule, args, r, dg) {
    if (!dg) return;
    if (dg > 0) {
      let k = EARN[rule] || `other: ${rule}`;
      if (rule === 'actSellBin' && !a.CROPS[args[0]]) k = binKind(args[0]);
      if (rule === 'actFulfilOrder' && args[0] > 1) { const base = Math.round(dg / args[0]); add(earned, 'villager orders', base); add(earned, 'order ad bonus', dg - base); return; }
      add(earned, k, dg);
    } else add(spent, (rule === 'actPlaceDeco' && PIECE[args[0]]) || SPEND[rule] || `other: ${rule}`, -dg);
  }
  /* One player action: refused for lack of session time before anything happens; else run, pay the time, book gold. */
  function go(rule, secs, ...args) {
    if (secs * SEC > budget) { out = true; return { ok: false, why: 'time' }; }
    return run(rule, secs, args);
  }
  /* Finishing something already started (reel, falling tree, level-up): always runs; time past the budget is overrun. */
  function must(rule, secs, ...args) { return run(rule, secs, args); }
  function run(rule, secs, args) {
    const S0 = st(), g = S0.gold, x = S0.xp, pl = S0.lum.planks, nl = S0.nails, it0 = record || detail ? { ...S0.items } : null;
    const r = s.do(rule, ...args);
    if (detail && r && r.ok) count(rule, args, r);
    if (it0) { const it = st().items; for (const k of new Set([...Object.keys(it0), ...Object.keys(it)])) { const d = (it[k] || 0) - (it0[k] || 0); add(d > 0 ? goodsIn : goodsOut, k, Math.abs(d)); } }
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
  const PACK_CROP = { tomato: 'cannery', sugarcane: 'sugar' };
  const unlocked = () => Object.keys(a.CROPS).filter((k) => a.CROPS[k].unlock <= st().level && (!PACK_CROP[k] || sys[PACK_CROP[k]]));
  const growing = (k) => st().plots.filter((p) => p.crop === k).length;
  const ripeAt = (p) => p.t + a.CROPS[p.crop].grow * SEC * a.growMul(p.crop);
  const built = (k) => !!(st()[k] && st()[k].built);
  const cream = () => (st().deco || []).find((o) => o.k === 'creamery');
  const bakery = () => (st().deco || []).find((o) => o.k === 'bakery');
  /* Phase 3C pieces: every placed piece of a kind, for the systems this player uses */
  const pieces = (id, k) => (sys[id] ? (st().deco || []).filter((o) => o.k === k) : []);
  const piece = (id, k) => pieces(id, k)[0];
  const SHOPS = [['cannery', 'cannery'], ['sugar', 'sweets']]; // system -> its workshop
  const packRecipe = (k) => { for (const w of Object.values(a.PACK.ws)) if (w.r[k]) return w.r[k]; return null; };
  const sprinklers = () => pieces('sprk', 'sprinkler');
  const inReach = (o, p) => Math.abs(o.c - p.c) <= a.SPRK_R && Math.abs(o.r - p.r) <= a.SPRK_R;
  // the hall asks for jam, cheese and butter: a player who wants it (buildsForGoods) also runs the buildings that make them
  const forHall = !!(sys.hall && sys.hall.buildsForGoods);
  const uses = { coop: dec.usesCoop || forHall, barn: dec.usesBarn || forHall, kitch: dec.usesKitchen || forHall, creamery: dec.usesCreamery || forHall };
  /* Which producer makes k: 'crop' | 'mill' | 'bake' | 'coop' | 'barn' | 'kitch' | 'cream' | null (cannot make it).
     Dec 21 design build: the Mill grinds flour; bread and the other bake recipes come from the Bakery. */
  function maker(k) {
    const S = st();
    if (PACK_CROP[k] && !sys[PACK_CROP[k]]) return null;
    if (a.CROPS[k]) return a.CROPS[k].unlock <= S.level ? 'crop' : null;
    if (packOn.length) {
      if (k === 'truffle') return piece('pigs', 'pigpen') ? 'pigs' : null;
      if (k === 'sugar') return piece('sugar', 'sugarmill') ? 'sugar' : null;
      for (const [id, w] of SHOPS) if (piece(id, w) && a.PACK.ws[w].r[k]) return Object.keys(a.PACK.ws[w].r[k].need).every((i) => maker(i)) ? w : null;
      if (k === 'trufbutter' && !maker('truffle')) return null;
    }
    if (a.isPack(k) && k !== 'trufbutter' && k !== 'trufloaf') return null;
    if (k === 'flour') return S.mill.built ? 'mill' : null;
    if (a.RECIPES[k] && a.RECIPES[k].bake) return bakery() && a.bakeKnown(k) && Object.keys(a.RECIPES[k].need).every((i) => maker(i)) ? 'bake' : null;
    if (k === 'egg') return built('coop') && uses.coop ? 'coop' : null;
    if (k === 'milk') return built('barn') && uses.barn ? 'barn' : null;
    if (k === 'honey') return piece('hive', 'beehive') ? 'hive' : null;
    if (k === 'apple' || k === 'peach') return sys.fruit && a.canMake(k) ? 'tree' : null;
    if (a.EXO[k]) return piece('gh', 'greenhouse') ? 'gh' : null;
    if (k === 'wool') return sys.sheep && S.barn && S.barn.sheep ? 'sheep' : null;
    if (a.LOOM_R[k]) return piece('sheep', 'loom') && maker('wool') ? 'loom' : null;
    if (a.TAILOR_R[k]) return piece('sheep', 'tailor') && maker('cloth') ? 'tailor' : null;
    if (a.CREAM_R[k]) return cream() && uses.creamery && maker('milk') ? 'cream' : null;
    if (a.RECIPES[k]) return built('kitch') && uses.kitch && a.kitchShown(k) && Object.keys(a.RECIPES[k].need).every((i) => maker(i)) ? 'kitch' : null;
    return null;
  }
  const canMake = (k) => !!maker(k);
  /* An order's lines: multi-item orders carry o.lines (all-or-nothing); single orders are {crop, qty}. */
  const lines = (o) => a.orderLines(o).map((l) => ({ k: l.crop, n: l.qty }));
  const recipeOf = (k) => (packRecipe(k) || a.LOOM_R[k] || a.TAILOR_R[k] || (maker(k) === 'cream' ? a.CREAM_R[k] : a.RECIPES[k]));
  const shopOf = (w) => piece(w === 'cannery' ? 'cannery' : 'sugar', w);
  /* Units of k already in production (not yet in the inventory). */
  function coming(k) {
    const S = st();
    switch (maker(k)) {
      case 'mill': return (S.mill.out || 0) + S.mill.q.length * a.FLOUR_N;
      case 'bake': return ((bakery().q) || []).filter((q) => q.k === k).length;
      case 'coop': return (S.coop.out || 0) + S.coop.hens.filter((t) => t > 0).length * a.PEN_YIELD;
      case 'barn': return (S.barn.out || 0) + S.barn.cows.filter((t) => t > 0).length * a.PEN_YIELD;
      case 'kitch': return (S.kitch.out[k] || 0) + S.kitch.q.filter((q) => q.r === k).length;
      case 'cream': return ((cream().q) || []).filter((q) => q.k === k).length;
      case 'hive': return pieces('hive', 'beehive').reduce((n, o) => n + (o.h || 0), 0);
      case 'gh': return (piece('gh', 'greenhouse').s || []).filter((x) => x && x.k === k).length * a.ghUp(piece('gh', 'greenhouse')).y;
      case 'sheep': return (S.barn.wool || 0) + S.barn.sheep.filter((t) => t > 0).length * a.WOOL_N;
      case 'pigs': return piece('pigs', 'pigpen').pigs.filter((t) => t > 0).length;
      case 'sugar': return (piece('sugar', 'sugarmill').out || 0) + (piece('sugar', 'sugarmill').q || []).length * a.PACK_SET.sugar.give;
      case 'cannery': case 'sweets': return (shopOf(maker(k)).q || []).filter((q) => q.k === k).length;
      case 'loom': case 'tailor': return (piece('sheep', maker(k)).q || []).filter((q) => q.k === k).length;
      default: return 0;
    }
  }
  /* What the open order, Hazel and the producers still need, expanded down to crops (bread -> wheat, egg -> wheat for a
     hen, milk -> wheat for a cow, a recipe -> its ingredients). need = gross per item (kept back from the bin). */
  function needs(noBoard = false, withHall = false) {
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
      else if (m === 'barn') want('wheat', Math.ceil(short / a.PEN_YIELD) * a.BARN_FEED, depth + 1);
      else if (m === 'sheep') want('wheat', Math.ceil(short / a.WOOL_N) * a.SHEEP_FEED, depth + 1);
      else if (m === 'pigs') want('turnip', short * a.PACK_SET.pigs.feed, depth + 1);
      else if (m === 'sugar') want('sugarcane', Math.ceil(short / a.PACK_SET.sugar.give) * a.PACK_SET.sugar.take, depth + 1);
      else if (m === 'hive' || m === 'tree' || m === 'gh') return; // nothing to grow on the plots for these
      else for (const [i, q] of Object.entries(recipeOf(k).need)) want(i, short * q, depth + 1);
    };
    if (S.order && lines(S.order).every((l) => canMake(l.k))) for (const l of lines(S.order)) want(l.k, l.n);
    if (S.carp.req) for (const l of S.carp.req.lines) if (l.k === 'item') want(l.id, l.n);
    // Phase 3A board.plansForRequest: a Town Board request the player has seen is planted for like an order
    const b = !noBoard && sys.board && sys.board.plansForRequest && S.town && S.town.board;
    if (b && !b.done && canMake(b.k)) want(b.k, b.n - b.got);
    // Phase 3B comm.plansFor: today's commission, once seen on a town trip, is planned for like an order
    if (sys.comm && sys.comm.plansFor && commSeen === a.dayKey() && S.town && S.town.comm !== commSeen) for (const l of a.commList()) if (canMake(l.k)) want(l.k, l.n);
    // Phase 3D wagon.plansFor: the parked wagon's crates, once seen, come after everything above
    if (sys.wagon && sys.wagon.plansFor && S.wagon && S.wagon.cr && wagSeen === S.wagon.n) for (const c of S.wagon.cr) if (!c.done && canMake(c.k)) want(c.k, c.n);
    if (withHall) for (const [k, n] of [...Object.entries(hallWants()), ...Object.entries(landmarkWants())]) if (canMake(k)) want(k, n); // last of all
    return need;
  }
  /* Items kept back from the bin: the needs, plus feed for idle hens/cows and wheat for empty Mill slots.
     noBoard leaves out a planned Town Board request; noTargets leaves out the soft stock targets (stockForOrders). */
  function reserve(noBoard = false, noTargets = false, withHall = false) {
    const keep = { ...needs(noBoard, withHall) }, S = st();
    const w = (n) => { keep.wheat = (keep.wheat || 0) + n; };
    if (S.mill.built && dec.bakesBread) w(a.FLOUR_WHEAT * Math.max(0, a.millSlots() - S.mill.q.length));
    if (maker('egg')) w(a.HEN_FEED * S.coop.hens.filter((t) => t === 0).length);
    if (maker('milk')) w(a.BARN_FEED * S.barn.cows.filter((t) => t === 0).length);
    if (maker('wool')) w(a.SHEEP_FEED * S.barn.sheep.filter((t) => t === 0).length);
    if (maker('truffle')) { const p = piece('pigs', 'pigpen'); keep.turnip = (keep.turnip || 0) + a.PACK_SET.pigs.feed * (sys.pigs.feedAhead ? p.pigs.length : a.penHungry(p)); }
    if (maker('coffee') && sys.gh.keepStock && !noTargets) for (const k of a.EXO_K) keep[k] = Math.max(keep[k] || 0, sys.gh.keepStock);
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
    // the pigs' next feed gets the first free plots (feedAhead), so a long list of other needs cannot starve them
    if (sys.pigs && sys.pigs.feedAhead && maker('truffle')) outl.sort((x, y) => (y[0] === 'turnip') - (x[0] === 'turnip'));
    if (dec.stockForOrders) {
      const gap = ([k, n]) => (urgent.has(k) ? 2 : n / Math.max(1, need[k]));
      outl.sort((x, y) => gap(y) - gap(x));
    }
    return outl;
  }
  /* The Grange Hall: what the open room still lacks (before it is revealed: the one jam that reveals it), and the
     crops to grow for it, directly or as ingredients. Planted on a share of the plots nothing else needs (plotShare). */
  const HALL = a.HALL, hall = sys.hall ? { opened: 0, rooms: [] } : null; // days per room, for the report; the state is the game's st.hall
  const lm = sys.landmark ? { gates: {}, each: {} } : null, lmDay = (t) => +((t - t0) / DAY).toFixed(2); // town landmarks: days for the report
  function hallWants() {
    if (!hall || !sys.hall.plansGoods || (st().hall && st().hall.end)) return {};
    if (!st().hall) return a.madeOnce('jam') ? {} : { jam: 1 };
    const R = a.hallRoom();
    return R ? Object.fromEntries(Object.keys(R.goods).map((k) => [k, a.hallNeed(k) - a.hallGot(k)]).filter(([, n]) => n > 0)) : {};
  }
  function hallCrops() {
    if (!hall) return [];
    const all = needs(false, true), base = needs();
    return Object.keys(all).filter((k) => maker(k) === 'crop').map((k) => [k, all[k] - (st().items[k] || 0) - growing(k), all[k] - (base[k] || 0)]).filter(([, n, h]) => n > 0 && h > 0);
  }
  /* After-launch buildings: what the player keeps in stock for them (batchesAhead full queues), and the crops of it still to grow. */
  function packStock() {
    const out = {}, up = (k, n) => { out[k] = Math.max(out[k] || 0, n); };
    const c = sys.cannery && sys.cannery.cooks && piece('cannery', 'cannery'), m = sys.sugar && sys.sugar.cooks && piece('sugar', 'sugarmill'), w = m && piece('sugar', 'sweets');
    const most = (R, i) => Math.max(0, ...Object.values(R).map((r) => r.need[i] || 0));
    if (c) for (const i of ['tomato', 'peach']) up(i, a.wsUp(c).slots * most(a.PACK.ws.cannery.r, i) * sys.cannery.batchesAhead);
    if (m) up('sugarcane', a.PACK_SET.ws[m.lv || 0].slots * a.PACK_SET.sugar.take * sys.sugar.batchesAhead);
    if (w) for (const i of ['strawberry', 'apple', 'cocoa', 'sugar']) up(i, a.wsUp(w).slots * most(a.PACK.ws.sweets.r, i) * sys.sugar.batchesAhead);
    return out;
  }
  function packCrops() {
    if (!packOn.length) return [];
    const base = needs(), want = packStock();
    return Object.keys(want).filter((k) => maker(k) === 'crop').map((k) => [k, want[k] + (base[k] || 0) - (st().items[k] || 0) - growing(k), sys[k === 'tomato' ? 'cannery' : 'sugar'].plotShare]).filter(([, n]) => n > 0);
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
    if (sys.sprk) { buySprinkler(); if (!has()) return; }
    const spk = sprinklers();
    const want = shortfalls();
    const touched = new Set(), hallList = hallCrops(), packList = packCrops();
    for (const p of S.plots) {
      if (!has()) return;
      if (spk.length && a.plotBlocked(p)) continue; // a sprinkler stands here
      if (!p.crop) {
        let k;
        if (want.length && !chance(dec.mistakeRate)) { k = want[0][0]; if (--want[0][1] <= 0) want.shift(); }
        else if (hallList.length && chance(sys.hall.plotShare)) { k = hallList[0][0]; const h = hallList.shift(); if (--h[1] > 0) hallList.push(h); } // turn about, so every crop moves
        else if (packList.length && chance(packList[0][2])) { const h = packList.shift(); k = h[0]; if (--h[1] > 0) packList.push(h); }
        else k = filler();
        if (!go('actPlant', plotSecs(`plant:${k}`), p, k).ok) continue;
      }
      // a sprinkler in reach waters it on the farm's next tick, at no player time
      if (p.crop && !p.w && spk.some((o) => inReach(o, p))) { const r = s.do('actSprinkle'); if (r.ok) add(tally, 'sprinkled', r.plots.length); }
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
    gatherProducers();
    if (!has()) return;
    feedPigs();
    // feed: hens and cows eat wheat (kept back in reserve())
    if (maker('egg') && S.coop.hens.some((t) => t === 0) && (S.items.wheat || 0) >= a.HEN_FEED) go('actFeedCoop', menu('coop') + cost.tapSeconds);
    const hungrySheep = maker('wool') && S.barn.sheep.some((t) => t === 0) && (S.items.wheat || 0) >= a.SHEEP_FEED;
    if ((maker('milk') && S.barn.cows.some((t) => t === 0) && (S.items.wheat || 0) >= a.BARN_FEED) || hungrySheep) go('actFeedBarn', menu('barn') + cost.tapSeconds);
    // grind: the Mill turns wheat into flour (rule still named actBake)
    if (S.mill.built && (dec.bakesBread || needs().flour || needs().bread)) {
      const kept = hallWants().wheat || 0; // what the open hall room still takes stays out of the Mill
      while (has() && S.mill.q.length < a.millSlots() && (S.items.wheat || 0) - kept >= a.FLOUR_WHEAT) { if (!go('actBake', menu('mill') + cost.tapSeconds).ok) break; }
    }
    // the Bakery is free and the game's guide has the player place it once the Mill has made flour
    if (!bakery() && S.mill.built && a.madeOnce('flour') && S.tut >= 99) {
      const sp = decoSpot('bakery');
      if (sp && go('actPlaceDeco', BUILD_SECS(), 'bakery', sp[0], sp[1]).ok) mark('bakeryBuilt');
    }
    grindSugar();
    // cook / make what the order and Hazel need first, then (cooksForSale) the best-selling recipe from surplus
    const need = needs();
    const cookFor = (k, i, keep) => {
      const m = maker(k), r = recipeOf(k);
      const ok = Object.entries(r.need).every(([x, q]) => (S.items[x] || 0) - (keep[x] || 0) >= q);
      if (!ok) return false;
      if (m === 'kitch') return go('actCook', menu('kitch') + cost.menuReadSeconds + cost.tapSeconds, k).ok;
      if (m === 'loom' || m === 'tailor') { const r = go('actWsMake', menu(m) + cost.menuReadSeconds + cost.tapSeconds, piece('sheep', m), k); if (r.ok) add(tally, 'loomGoods', 1); return r.ok; }
      if (m === 'cannery' || m === 'sweets') return go('actWsMake', menu(m) + cost.menuReadSeconds + cost.tapSeconds, shopOf(m), k).ok;
      if (m === 'bake') return go('actWsMake', menu('bake') + cost.menuReadSeconds + cost.tapSeconds, bakery(), k).ok;
      return go('actWsMake', menu('cream') + cost.menuReadSeconds + cost.tapSeconds, cream(), k).ok;
    };
    for (const k of Object.keys(need)) {
      const m = maker(k);
      if (m !== 'kitch' && m !== 'cream' && m !== 'bake' && m !== 'loom' && m !== 'tailor' && m !== 'cannery' && m !== 'sweets') continue;
      let short = need[k] - (S.items[k] || 0) - coming(k);
      while (short-- > 0 && has() && cookFor(k, 0, {})) { /* one jar per cook */ }
    }
    // then what the hall and an open landmark still lack, without the stock anything above needs
    if (hall || lm) {
      const all = needs(false, true), base = needs();
      const order = [...Object.keys(hallWants()).filter((k) => ['kitch', 'cream', 'bake'].includes(maker(k))), ...Object.keys(landmarkWants()).filter((k) => maker(k) === 'loom')];
      for (let on = true; on && has();) { // one of each in turn, so one good does not take every slot
        on = false;
        for (const k of order) if (has() && all[k] - (S.items[k] || 0) - coming(k) > 0 && cookFor(k, 0, base)) on = true;
      }
    }
    if (packOn.length) packCook(cookFor);
    // (bakesBread) keep the Bakery's free slots busy with bread, after what the order and Hazel need
    if (bakery() && maker('bread') && dec.bakesBread) {
      let guard = a.bakeSlots();
      while (guard-- > 0 && has() && (bakery().q || []).length < a.bakeSlots() && (S.items.flour || 0) >= a.RECIPES.bread.need.flour) {
        if (!go('actWsMake', menu('bake') + cost.tapSeconds, bakery(), 'bread').ok) break;
      }
    }
    if (!dec.cooksForSale || !has()) return;
    const keep = reserve(false, false, true);
    for (const m of ['kitch', 'cream', 'bake', ...['tailor', 'loom'].filter((x) => piece('sheep', x))]) {
      const cands = [...Object.keys(a.RECIPES), ...Object.keys(a.CREAM_R), ...Object.keys(a.LOOM_R), ...Object.keys(a.TAILOR_R)].filter((k, i, l) => l.indexOf(k) === i && maker(k) === m);
      cands.sort((x, y) => a.GOODS[y].sell - a.GOODS[x].sell);
      for (const k of cands) {
        let guard = 8;
        while (guard-- > 0 && has()) {
          const o = m === 'cream' ? cream() : m === 'loom' || m === 'tailor' ? piece('sheep', m) : bakery();
          const free = m === 'kitch' ? S.kitch.q.length < a.kitchSlots() : (o.q || []).length < a.wsUp(o).slots;
          if (!free || !cookFor(k, 0, keep)) break;
        }
      }
    }
  }

  /* ---------- after-launch content (not in the game, src/js/04d_packs.js) ----------
     Used only by runs that name the systems pigs, field3, cannery, sugar. Collecting is one tap a building, as everywhere. */
  function gatherPacks() {
    const p = piece('pigs', 'pigpen'), m = piece('sugar', 'sugarmill');
    if (p && a.penReady(p) && go('actPenCollect', cost.tapSeconds, p).ok) { mark('firstTruffle'); lvUp(); }
    if (m && m.out > 0 && go('actSugarCollect', cost.tapSeconds, m).ok) { mark('firstSugar'); lvUp(); }
    for (const [id, w] of SHOPS) { const o = piece(id, w); if (o && (o.q || []).some((q) => q.t <= s.now) && go('actWsCollect', cost.tapSeconds, o).ok) { mark(`first_${w}`); lvUp(); } }
  }
  /* A visit counts as a feeding try once: the player opens the pen with a hungry pig there; it is short when the turnips do not cover every hungry pig. */
  /* Why it was short, one cause each, the first that fits: Hazel got turnips that day; turnips stand in the field; none planted. Counting only; AfterOrder (a villager got some that day) overlaps the three. */
  const turnipTo = { day: -1, hazel: 0, order: 0 };
  const gaveTurnip = (k, n) => { const d = dayOf(s.now); if (turnipTo.day !== d) Object.assign(turnipTo, { day: d, hazel: 0, order: 0 }); turnipTo[k] += n; };
  function feedPigs() {
    const p = piece('pigs', 'pigpen'), F = a.PACK_SET.pigs.feed;
    if (!p || !has()) return;
    const h = a.penHungry(p), have = st().items.turnip || 0;
    if (h && !once.has('penTry')) { once.add('penTry'); add(tally, 'feedTries', 1); if (have < h * F) { add(tally, 'feedShort', 1); add(tally, `feedShort${turnipTo.day === dayOf(s.now) && turnipTo.hazel ? 'Hazel' : st().plots.some((x) => x.crop === 'turnip') ? 'Growing' : 'Unplanted'}`, 1); if (turnipTo.day === dayOf(s.now) && turnipTo.order) add(tally, 'feedShortAfterOrder', 1); } if (have < F) add(tally, 'feedNone', 1); }
    if (h && have >= F && go('actPenFeed', menu('pen') + cost.tapSeconds, p).ok) mark('firstPigFeed');
  }
  const orderHas = (k) => (st().order ? lines(st().order).filter((l) => l.k === k).reduce((n, l) => n + l.n, 0) : 0);
  function grindSugar() {
    const m = piece('sugar', 'sugarmill'), S = st();
    if (!m || !has()) return;
    const T = a.PACK_SET.sugar, want = () => (sys.sugar.cooks ? packStock().sugar || Infinity : 0) + (needs().sugar || 0) > (S.items.sugar || 0) + coming('sugar');
    while (has() && (m.q || []).length < a.PACK_SET.ws[m.lv || 0].slots && (S.items.sugarcane || 0) - orderHas('sugarcane') >= T.take && want()) if (!go('actSugarMake', menu('sugarmill') + cost.tapSeconds, m).ok) break;
  }
  /* Goods from spare stock (cooks). A truffle goes where it adds the most gold: what the good sells for less its ingredients, less what the slot would have
     earned with the best other recipe there in the same time; the other building when that one is full. Then the Cannery and the Sweet Shop, best seller first. */
  const margin = (k) => a.GOODS[k].sell - Object.entries(recipeOf(k).need).reduce((n, [i, q]) => n + q * a.ITEM(i).sell, 0);
  function packCook(cookFor) {
    const S = st();
    if (sys.pigs && sys.pigs.cooks && maker('truffle')) {
      const gain = (k, m, R) => margin(k) - recipeOf(k).ms * Math.max(0, ...Object.keys(R).filter((x) => x !== k && maker(x) === m).map((x) => margin(x) / recipeOf(x).ms));
      const L = [['trufbutter', 'cream', a.CREAM_R, cream], ['trufloaf', 'bake', a.RECIPES, bakery]].filter(([k, m]) => maker(k) === m).map(([k, m, R, o]) => [k, o, gain(k, m, R)]).sort((x, y) => y[2] - x[2]);
      for (const [k, o] of L) while (has() && (S.items.truffle || 0) > 0 && (o().q || []).length < a.wsUp(o()).slots && cookFor(k, 0, reserve(true, true))) { /* one at a time */ }
    }
    for (const [id, w] of SHOPS) {
      const o = piece(id, w);
      if (!o || !sys[id].cooks || !has()) continue;
      const keep = reserve(false, false, true), free = () => (o.q || []).length < a.wsUp(o).slots;
      const ks = Object.keys(a.PACK.ws[w].r).filter((k) => maker(k) === w).sort((x, y) => a.GOODS[y].sell - a.GOODS[x].sell);
      if (w === 'sweets' && free() && !once.has('sweetTry')) { // would a sweet have started but for the sugar?
        once.add('sweetTry');
        const lacks = (k) => Object.entries(recipeOf(k).need).filter(([i, q]) => (S.items[i] || 0) - (keep[i] || 0) < q).map(([i]) => i);
        add(tally, 'sweetTries', 1); if (ks.length && !ks.some((k) => !lacks(k).length) && ks.some((k) => lacks(k).join() === 'sugar')) add(tally, 'sweetNoSugar', 1);
      }
      for (const k of ks) while (has() && free() && cookFor(k, 0, keep)) { /* fill the queue */ }
    }
  }
  /* Placing the free buildings, then the cheapest purchase of the new content still open: pen and building levels, Field 3. Always after today's buildings,
     tools and farmhouse (never while one of those waits for gold, or for planks or nails this would take). saves: its price is kept back (packSave) from the
     hall, land, the Harvest Drive and landmarks. Each system at most one purchase a session, on visitChance. Field 3 waits while no whole block fits. */
  let packSave = 0, f3Plots = null, f3Room = false;
  function buyPacks() {
    packSave = 0;
    if (!packOn.length || st().tut < 99) return;
    area = 'building';
    for (const [id, k] of [['pigs', 'pigpen'], ['cannery', 'cannery'], ['sugar', 'sugarmill'], ['sugar', 'sweets']]) {
      if (!sys[id] || !has() || !openPiece(k) || piece(id, k) || (a.decoOf(k).lock && !a.decoOf(k).lock()) || !tryOnce(`place_${k}`, id)) continue;
      if (placePiece(k)) mark(`${k}Built`); else if (!out) add(tally, `noRoom_${k}`, 1);
    }
    const L = [];
    for (const [id, k] of [['pigs', 'pigpen'], ['cannery', 'cannery'], ['sugar', 'sugarmill']]) {
      const o = piece(id, k), nx = o && sys[id].upgrades && a.decoOf(k).up[(o.lv || 0) + 1];
      if (nx) L.push({ id: `${k}Lv${(o.lv || 0) + 2}`, sys: id, cost: { gold: nx.gold || 0, planks: nx.planks || 0, nails: nx.nails || 0 }, buy: () => go('actUpgrade', UPG_SECS(), 'deco', o) });
    }
    const e = a.EXPANSIONS[st().exp];
    if (sys.field3 && e && e.whole && st().level >= e.lvl) {
      if (!once.has('f3look')) { once.add('f3look'); f3Room = a.landPlan(1)[0].tiles.length > 0; } // looked at once a visit
      if (f3Room) L.push({ id: 'field3', sys: 'field3', cost: { gold: e.cost, planks: e.pl || 0, nails: 0 }, buy: () => { const r = go('actBuyExpansion', cost.menuOpenSeconds + cost.menuReadSeconds, st().exp); if (r.ok) f3Plots = r.plots; return r; } });
      else if (!once.has('f3room')) { once.add('f3room'); add(tally, 'field3NoRoom', 1); }
    }
    L.sort((x, y) => x.cost.gold - y.cost.gold || (x.id < y.id ? -1 : 1));
    for (const t of L) {
      const c = sys[t.sys], S = st(), u = (upg[t.id] = upg[t.id] || {});
      if (!u.eligible) u.eligible = stamp();
      if (S.gold - t.cost.gold < c.goldReserve || goldShort > 0) { if (c.saves) packSave = Math.max(packSave, t.cost.gold); return; }
      let miss = missing(t.cost);
      if (matShort && (t.cost.planks || t.cost.nails)) continue;
      if (once.has(`buy_${t.sys}`)) continue;
      if (!has() || !tryOnce(`buy_${t.sys}`, t.sys)) continue;
      if (miss.planks > 0 && S.lum.logs >= a.AXES[S.lum.axe].rate) { go('actTrade', cost.menuOpenSeconds + cost.tapSeconds, miss.planks); miss = missing(t.cost); }
      while (dec.buysNails && miss.nails > 0 && !miss.planks && a.nailsLeft() > 0 && S.gold - a.nailPrice() - t.cost.gold >= c.goldReserve && has()) { if (!go('actBuyNail', menu('smith') + cost.tapSeconds).ok) break; miss = missing(t.cost); }
      if (miss.gold || miss.planks || miss.nails) { for (const r of ['planks', 'nails']) if (miss[r]) add(tally, `packShort_${r}`, 1); continue; }
      if (!u.affordable) u.affordable = stamp();
      if (t.buy().ok) { u.bought = stamp(); mark(t.id); lvUp(); }
    }
  }

  /* detail: what the after-launch tests compare. Counting only. */
  const COLLECT = new Set(['actCollectFlour', 'actCollectEggs', 'actCollectMilk', 'actCollectKitchen', 'actWsCollect', 'actCollectHoney', 'actPickFruit', 'actGhCollect', 'actPenCollect', 'actSugarCollect']);
  const det = { visits: [], orders: { waitHours: 0, waitPlayMin: 0, filled: 0, declined: 0, packLines: 0 }, truffle: { trufbutter: 0, trufloaf: 0, sold: 0 }, crafts: {}, packSales: {}, f3: { visits: 0, planted: 0 } };
  let ordSeen = null, ordT = 0, ordP = 0, visitN = 0;
  function count(rule, args, r) {
    if (COLLECT.has(rule)) visitN++;
    if (rule === 'actFulfilOrder') { const D = det.orders; D.filled++; if (ordSeen === r.order) { D.waitHours += (s.now - ordT) / HOUR; D.waitPlayMin += (played - ordP) / MIN; } if (a.orderLines(r.order).some((l) => a.isPack(l.crop))) D.packLines++; for (const l of a.orderLines(r.order)) if (l.crop === 'turnip') gaveTurnip('order', l.qty); }
    if (rule === 'actDeclineOrder') det.orders.declined++;
    if (rule === 'actWsMake' && a.isPack(args[1])) { const c = (det.crafts[args[1]] = det.crafts[args[1]] || { n: 0, days: [] }), d = dayOf(s.now); c.n++; if (c.days[c.days.length - 1] !== d) c.days.push(d); if (args[1] in det.truffle) det.truffle[args[1]] += recipeOf(args[1]).need.truffle; }
    if (rule === 'actSellBin' && (a.isPack(args[0]) || args[0] === 'truffle')) { add(det.packSales, args[0], r.n); if (args[0] === 'truffle') det.truffle.sold += r.n; }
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

  /* Phase 3C gh.orderWaitHours: exotics take about a day, so an order that needs them (also inside a recipe) is kept only
     when stock plus the beds ripe within that many hours cover it. */
  function exoticsSoon(o) {
    const g = piece('gh', 'greenhouse');
    if (!g) return true;
    const S = st(), need = {};
    const want = (k, n) => {
      if (a.EXO[k]) { need[k] = (need[k] || 0) + n; return; }
      const R = a.RECIPES[k];
      if (R && a.EXO_R.includes(k)) { const short = n - (S.items[k] || 0) - coming(k); if (short > 0) for (const [i, q] of Object.entries(R.need)) want(i, short * q); }
    };
    for (const l of lines(o)) want(l.k, l.n);
    const soon = (k) => (g.s || []).filter((x) => x && x.k === k && x.t + a.ghMs(x.k, x.m) <= s.now + sys.gh.orderWaitHours * HOUR).length * a.ghUp(g).y;
    return Object.entries(need).every(([k, n]) => (S.items[k] || 0) + soon(k) >= n);
  }

  /* Hazel's request goes in as soon as everything is there: with the orders, and right after harvesting, before the
     animals and the Mill take its wheat (Rob, Dec 23). */
  function handHazel() {
    area = 'orders';
    const S = st();
    if (S.carp.req && S.carp.req.lines.every((l) => a.lineHave(l) >= l.n)) {
      const tn = S.carp.req.lines.filter((l) => l.id === 'turnip').reduce((n, l) => n + l.n, 0), r = go('actHazel', cost.menuOpenSeconds + cost.menuReadSeconds);
      if (r.ok && tn) gaveTurnip('hazel', tn);
      if (r.ok) { lvUp(); if (mile.hazelAvailable) mark('hazelDone', { waitHours: +((s.now - mile.hazelAvailable.t) / HOUR).toFixed(2) }); }
    }
  }

  /* The letters in the mailbox (Dash, Dec 24): every player takes all that wait, right after the crops. */
  function letters() {
    area = 'orders';
    while (has() && a.mailN()) {
      const r = go('actOpenLetter', menu('mail') + cost.tapSeconds);
      if (!r.ok) return;
      lvUp(); mark('firstLetter');
      if (r.k) { mark('firstGift'); add(tally, 'giftLetters', 1); add(tally, 'giftItems', r.n); add(tally, 'giftValue', r.n * a.ITEM(r.k).sell); }
    }
  }

  function orders() {
    area = 'orders';
    const S = st();
    s.do('orderTick');
    if (detail && S.order && S.order !== ordSeen) { ordSeen = S.order; ordT = s.now; ordP = played; }
    if (S.order) for (const l of lines(S.order)) seenQty[l.k] = Math.max(seenQty[l.k] || 0, l.n);
    if (S.order && lines(S.order).every((l) => (S.items[l.k] || 0) >= l.n)) {
      const ad = P.monetization.watchesBonusAds && a.adsLeft() > 0;
      if (go('actFulfilOrder', cost.menuOpenSeconds + cost.tapSeconds + (ad ? cost.adWatchSeconds : 0), ad ? a.AD_ORDER_MUL : 1).ok) { lvUp(); mark('firstOrder'); }
    } else if (S.order && (!lines(S.order).every((l) => canMake(l.k)) || !fillsSoon(S.order) || !exoticsSoon(S.order))) go('actDeclineOrder', cost.menuOpenSeconds + cost.tapSeconds);
    const fresh = s.do('carpTick');
    if (fresh && !mile.hazelAvailable) mark('hazelAvailable', { t: s.now });
    handHazel();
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
    const keep = reserve(false, false, true);
    const made3c = [...(sys.hive ? ['honey'] : []), ...(sys.fruit ? ['apple', 'peach'] : []), ...(sys.gh ? a.EXO_K : []), ...(sys.sheep ? ['wool', ...Object.keys(a.LOOM_R), ...Object.keys(a.TAILOR_R)] : [])];
    // what the next building takes stays for it: all the wool for the Loom, and the cloth of one sweater or rug for the Tailor
    if (maker('cloth') && dec.cooksForSale) { keep.wool = Infinity; if (piece('sheep', 'tailor')) keep.cloth = (keep.cloth || 0) + Math.max(...Object.values(a.TAILOR_R).map((x) => x.need.cloth)); }
    const goods = ['flour', 'bread', 'egg', 'milk', ...Object.keys(a.RECIPES), ...Object.keys(a.CREAM_R), ...made3c, ...(packOn.length ? ['truffle', 'sugar', ...SHOPS.flatMap(([id, w]) => (sys[id] ? Object.keys(a.PACK.ws[w].r) : []))] : [])].filter((k, i, l) => l.indexOf(k) === i);
    if (packOn.length) { for (const [k, n] of Object.entries(packStock())) keep[k] = Math.max(keep[k] || 0, n + (needs()[k] || 0)); if (sys.pigs && sys.pigs.cooks && (maker('trufbutter') || maker('trufloaf'))) keep.truffle = Infinity; }
    // decisions.keepForOrders (optional, default 0): crops kept in stock for orders instead of going to the bin
    const spare = (k) => (st().items[k] || 0) - Math.max(keep[k] || 0, a.CROPS[k] ? dec.keepForOrders || 0 : 0);
    const list = [...unlocked(), ...goods];
    // Phase 3D: ore and gems an upgrade or the Jeweler still wants are kept; what is over goes into the bin
    if (sys.mine) { const w = oreWanted(); for (const [k, n] of Object.entries(landmarkWants())) if (a.ORES.includes(k)) w[k] = (w[k] || 0) + n; for (const k of a.ORES) { keep[k] = w[k] || 0; list.push(k); } }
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
    for (const kind of forHall ? [...new Set([...dec.spendPriority, 'kitch', 'creamery'])] : dec.spendPriority) {
      if (kind === 'expansion') {
        const e = a.EXPANSIONS[S.exp];
        if (e && !e.whole) list.push({ id: `expansion${S.exp + 1}`, kind, eligible: S.level >= e.lvl, cost: { gold: e.cost, planks: e.pl || 0, nails: 0 },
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
  let matShort = false; // Phase 3C: something on the main list lacked planks or nails in the last spending pass
  let nextGold = 0; // gold price of the first purchase that was out of reach in the last spending pass (kept from the hall)
  let goldShort = 0; // gold the first gold-blocked target lacked in the last spending pass (binOnlyToBuy)

  function spendGold() {
    area = 'building';
    const S = st();
    goldShort = 0;
    nextGold = 0;
    matShort = false;
    closeShort();
    for (const t of targets()) {
      if (!has()) return;
      if (!t.eligible) continue;
      const u = (upg[t.id] = upg[t.id] || {});
      if (!u.eligible) u.eligible = stamp();
      // planks: trade logs at the axe's rate when logs cover what is missing
      let miss = missing(t.cost);
      if (!u.bought) { // hours since the last look at this purchase count for what it lacked then
        if (u.look) for (const r of u.look.lack) { const d = ((u.delay = u.delay || {})[r] = u.delay[r] || { hours: 0, activeMin: 0 }); d.hours += (s.now - u.look.t) / HOUR; d.activeMin += (played - u.look.p) / MIN; }
        u.look = { t: s.now, p: played, lack: Object.keys(miss).filter((r) => miss[r] > 0) };
      }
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
      if (miss.planks || miss.nails) matShort = true;
      if (!blockedBy) blockedBy = { id: t.id, miss };
      if (!nextGold) nextGold = t.cost.gold;
      if (!shortNow) shortNow = { since: played, miss };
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
    travel();
    if (sys.boosts || sys.journal) s.do('fishDaily'); // opening the pond starts its day (today's boost deal), as FishUI.enter does
    for (;;) {
      const c = go('actCast', cost.fishingCastSeconds);
      if (!c.ok) break;
      const r = c.cur.r, known = a.fishLands(c.cur.sp);
      // with auto-fishing bought a known species lands by itself (fishLands); every other bite is reeled in: the profile's skill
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
    const bag = Object.keys(S.fish.bag).filter((k) => S.fish.bag[k] > 0 && !wingLacks('fish', k)); // the Museum's Fish wing first
    if (bag.length) must('actSellFish', cost.menuOpenSeconds, bag);
    // the next rod when the shop has it and gold allows (the rule refuses otherwise), unless saving for the Mill
    if (!(dec.savesForMill && !S.mill.built && S.level >= a.MILL_UNLOCK) && budget > cost.menuOpenSeconds * SEC && S.gold >= dec.goldBuffer) {
      if (must('actBuyRod', 0).ok) mark(`rod${S.fish.rod}`);
    }
    monger();
    stockPond();
    spend(Math.min(cost.screenChangeSeconds, Math.max(0, budget / SEC)));
  }

  /* The other fishing spots (trial): to the newest open one where a kind still missing can bite now, else to the newest open one. The
     spot is st.fish.loc, set by the Travel button (10_fishing.js FishUI.travel), which goes round the open spots one tap at a time. */
  function travel() {
    if (!sys.travel || !chance(sys.travel.visitChance)) return;
    const f = st().fish, open = a.LOCS.filter(a.locOk).reverse(), to = open.find((L) => a.locKs(L).some((k) => !(f.log[k] > 0) && a.fishCond(k))) || open[0];
    while (a.fishLoc() !== to && budget > (cost.tapSeconds + cost.fishingCastSeconds) * SEC) { f.loc = a.nextLoc(a.fishLoc()); spend(cost.tapSeconds); mark(`travel_${f.loc}`); }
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
  const tryOnce = (id, of = id) => { if (!sys[of] || once.has(id)) return false; once.add(id); return chance(sys[of].visitChance); };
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

  /* The stocked farm pond (Dec 25): looks only, so buying is this player's choice. Cheapest caught kind first; afterGear = only once every rod and boost is bought. */
  function stockPond() {
    const f = st().fish, B = sys.pond;
    if (!tryOnce('pond') || (B.afterGear && (a.RODS[f.rod + 1] || Object.keys(a.BOOSTS).some((k) => a.boostCost(k) != null)))) return;
    const L = Object.keys(a.FISH).filter((k) => f.log[k] > 0 && !a.pondSt().unlocked[k]).sort((x, y) => a.pondCost(x) - a.pondCost(y));
    for (const k of L.slice(0, B.kindsPerVisit)) {
      if (budget <= (cost.menuOpenSeconds + cost.tapSeconds) * SEC || f.tok - a.pondCost(k) < B.tokenReserve) break;
      const r = must('actStockFish', menu('pond') + cost.tapSeconds, k);
      if (!r.ok) break;
      add(tally, 'pondKinds', 1); add(tally, 'pondTokens', r.tok); mark('firstPondFish'); if (tally.pondKinds === Object.keys(a.FISH).length) mark('pondFull');
    }
    // then one mounted fish of each kind, kept to be placed (looks only, so placing them costs the player nothing that counts)
    if (a.pondOwn().length < Object.keys(a.FISH).filter((k) => f.log[k] > 0).length) return;
    const M = Object.keys(a.FISH).filter((k) => f.log[k] > 0 && !a.mountN(k)).sort((x, y) => a.mountCost(x) - a.mountCost(y));
    for (const k of M.slice(0, B.mountsPerVisit)) {
      if (budget <= (cost.menuOpenSeconds + cost.tapSeconds) * SEC || f.tok - a.mountCost(k) < B.tokenReserve) break;
      const r = must('actBuyMount', menu('pond') + cost.tapSeconds, k);
      if (!r.ok) break;
      add(tally, 'mounts', 1); add(tally, 'mountTokens', r.tok);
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
      for (let i = 0; i <= a.BOARD_MAX && has(); i++) { // a finished request may bring today's next one (after the Grand Reopening), and one can be left over from an earlier day
        const b = s.do('boardSt'), keep = reserve(true, !!sys.board.plansForRequest);
        if (i && b.done) break;
        const left = b.n - b.got, give = Math.min(S.items[b.k] || 0, left);
        if (!b.done && give >= Math.min(left, sys.board.minGive || 1) && (S.items[b.k] || 0) - give >= (keep[b.k] || 0)) {
          const r = go('actBoardGive', cost.menuOpenSeconds + cost.tapSeconds);
          if (r.ok && r.done) { add(tally, 'boards', 1); mark('firstBoard'); lvUp(); } else break;
        } else { if (!i) spend(Math.min(cost.menuOpenSeconds, Math.max(0, budget / SEC))); break; } // read it, nothing to give yet
      }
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

  /* ---------- Phase 3C: the Build-mode producers ----------
     Each piece is bought in Build mode at the spot the menu suggests (autoSpot), at most one shopping trip per system per
     session (visitChance), never while gold is short for a purchase and keeping the system's reserves. */
  const canSpend = (c, cost_) => !(goldShort > 0) && st().gold - (cost_.gold || 0) >= (c.goldReserve || 0) && (!cost_.planks || st().lum.planks - cost_.planks >= (c.planksReserve || 0)) && st().nails >= (cost_.nails || 0);
  function placePiece(k, at) {
    const sp = at || decoSpot(k);
    if (!sp) return false;
    const r = go('actPlaceDeco', BUILD_SECS(), k, sp[0], sp[1]);
    if (r.ok) s.sync(); // the farm's next tick starts a new hive's or tree's clock
    return r.ok;
  }
  const pieceCost = (k) => { const d = a.decoOf(k); return { gold: a.decoCost(d), planks: d.pl || 0 }; };
  const openPiece = (k) => st().tut >= 99 && st().level >= (a.decoOf(k).lv || 0);

  /* Sprinklers: right after harvesting, while plots are empty (a crop under a new sprinkler is lost). */
  function buySprinkler() {
    const c = sys.sprk, own = sprinklers();
    if (!openPiece('sprinkler') || once.has('sprk') || own.length >= c.max + (f3Plots && sys.field3.sprinkler ? 1 : 0)) return;
    const S = st(), dry = S.plots.filter((p) => !own.some((o) => inReach(o, p)));
    if (dry.length < c.minPlots || !canSpend(c, pieceCost('sprinkler')) || !S.plots.some((p) => !p.crop && !a.plotBlocked(p))) return;
    if (!tryOnce('sprk')) return;
    const at = a.autoSpot('sprinkler', S.plots[0].c, S.plots[0].r), p = at && S.plots.find((x) => x.c === at[0] && x.r === at[1]);
    if (!p || p.crop || dry.filter((x) => inReach({ c: at[0], r: at[1] }, x)).length < c.minPlots) return;
    area = 'building';
    if (placePiece('sprinkler', at)) { add(tally, 'sprinklers', 1); mark('firstSprinkler'); s.do('actSprinkle'); }
    area = 'farm';
  }

  /* Collect honey, fruit, exotics, Loom and Tailor goods that are ready (one tap each), then the compost bins. */
  function gatherProducers() {
    const S = st();
    for (const o of pieces('hive', 'beehive')) if (o.h > 0) { const r = go('actCollectHoney', cost.tapSeconds, o); if (r.ok) { add(tally, 'honey', r.n); mark('firstHoney'); lvUp(); } }
    if (sys.fruit) for (const o of S.deco || []) if (a.decoOf(o.k).fruit && a.ftStage(o) === 3) { const r = go('actPickFruit', cost.tapSeconds, o); if (r.ok) { add(tally, 'fruit', r.n); mark('firstFruit'); lvUp(); } }
    const g = piece('gh', 'greenhouse');
    if (g && a.ghReady(g)) { const r = go('actGhCollect', cost.tapSeconds, g); if (r.ok) { add(tally, 'exotics', r.got.reduce((n, x) => n + x[1], 0)); mark('firstExotic'); lvUp(); } }
    for (const k of ['loom', 'tailor']) {
      const l = piece('sheep', k);
      if (l && (l.q || []).some((q) => q.t <= s.now) && go('actWsCollect', cost.tapSeconds, l).ok) { mark(k === 'loom' ? 'firstCloth' : 'firstSewn'); lvUp(); }
    }
    if (packOn.length) gatherPacks();
    if (g) plantGreenhouse(g);
    compost();
  }

  /* Fill the empty beds: exotics an order or commission still lacks first, then the best gold per hour. */
  function plantGreenhouse(g) {
    if (!has() || (g.s && !g.s.some((x) => !x)) || !tryOnce('ghPlant', 'gh')) return;
    const c = sys.gh, need = needs(), y = a.ghUp(g).y;
    const rate = (k) => (a.EXO[k].sell * y - a.EXO[k].seed) / a.EXO[k].grow;
    for (let i = 0; i < a.GH_SLOTS && has(); i++) {
      const lack = a.EXO_K.filter((k) => (need[k] || 0) > (st().items[k] || 0) + coming(k));
      const low = a.EXO_K.filter((k) => (st().items[k] || 0) + coming(k) < c.keepStock);
      const k = (lack.length ? lack : low.length ? low : a.EXO_K).slice().sort((p, q) => rate(q) - rate(p))[0];
      if (!canSpend(c, { gold: a.EXO[k].seed })) return;
      if (!go('actGhPlant', menu('gh') + cost.tapSeconds, g, k).ok) return;
      add(tally, 'exoticBeds', 1);
    }
  }

  /* Compost: spread a ready bin when enough crops still have a while to grow, and fill the bins with crops nothing needs. */
  let compOn = false;
  function compost() {
    const c = sys.comp, bins = pieces('comp', 'compost'), S = st();
    if (!bins.length) return;
    if (!once.has('compUse')) { once.add('compUse'); compOn = chance(c.useChance); }
    if (!compOn) return;
    for (const o of bins) {
      if (!has()) return;
      if (a.compReady(o)) {
        const slow = S.plots.filter((p) => p.crop && !p.f && (p.w ? ripeAt(p) - s.now : Infinity) >= c.minMinutesLeft * MIN).length;
        if (slow >= c.minPlots && go('actCompostSpread', cost.tapSeconds, o).ok) { add(tally, 'spreads', 1); mark('firstSpread'); }
      }
      const keep = reserve(false, false, true);
      const spare = () => unlocked().filter((k) => (S.items[k] || 0) - (keep[k] || 0) >= a.COMP_TAP).sort((x, y) => a.CROPS[x].sell - a.CROPS[y].sell)[0];
      while (has() && (o.cm || 0) < a.COMP_NEED) {
        const k = spare();
        if (!k || !go('actCompostAdd', menu('comp') + cost.tapSeconds, o, k).ok) break;
      }
    }
  }

  /* Shopping for the other pieces, after the main spending list. */
  function buyProducers() {
    if (!(sys.comp || sys.hive || sys.fruit || sys.gh || sys.sheep)) return;
    area = 'building';
    const S = st();
    const shop = (id, k, max) => {
      if (!has() || !openPiece(k) || once.has(id) || pieces(id, k).length >= max || !canSpend(sys[id], pieceCost(k)) || !tryOnce(id)) return false;
      if (!placePiece(k)) return false;
      add(tally, k, 1); mark(`${k}Built`);
      return true;
    };
    if (sys.comp) shop('comp', 'compost', Math.min(sys.comp.max, a.decoOf('compost').max));
    if (sys.hive && shop('hive', 'beehive', sys.hive.max) && sys.hive.flowers) {
      const h = pieces('hive', 'beehive').slice(-1)[0], d = a.decoOf('flowerbed_red');
      if (!a.hiveFast(h) && canSpend(sys.hive, pieceCost('flowerbed_red'))) { const at = a.nearTile(h.c, h.r, (x, y) => a.tileFree(x, y, d), 4); if (at) placePiece('flowerbed_red', at); }
    }
    if (sys.fruit) { // the kind it owns fewest of that it still wants
      const ks = ['apple', 'peach'].map((f) => [`tree_${f}`, sys.fruit[f]]).filter(([k, m]) => openPiece(k) && pieces('fruit', k).length < m);
      ks.sort((x, y) => pieces('fruit', x[0]).length - pieces('fruit', y[0]).length);
      if (ks.length) shop('fruit', ks[0][0], ks[0][1]);
    }
    if (sys.gh && shop('gh', 'greenhouse', 1)) plantGreenhouse(piece('gh', 'greenhouse'));
    if (sys.sheep) {
      if (has() && built('barn') && uses.barn && !S.barn.sheep && S.level >= a.SHEEP_UNLOCK && canSpend(sys.sheep, a.SHEEP_COST) && tryOnce('sheep')) {
        if (go('actBuySheep', cost.menuOpenSeconds * 2 + cost.menuReadSeconds + cost.tapSeconds).ok) mark('sheepBought');
      }
      // the Loom is free and opens with the first wool (06_guides chainOpen: the piece's `chain` item made once)
      if (has() && sys.sheep.usesLoom && openPiece('loom') && !piece('sheep', 'loom') && a.madeOnce(a.decoOf('loom').chain) && placePiece('loom')) mark('loomBuilt');
      // so is the Tailor, from the first cloth
      if (has() && sys.sheep.usesLoom && openPiece('tailor') && piece('sheep', 'loom') && !piece('sheep', 'tailor') && a.madeOnce(a.decoOf('tailor').chain) && placePiece('tailor')) mark('tailorBuilt');
    }
    for (const [id, k, T] of [['gh', 'greenhouse', a.GH_UP], ['sheep', 'loom', a.WS_UP]]) {
      const o = piece(id, k), nx = o && sys[id].upgrades && T[(o.lv || 0) + 1];
      if (!nx || !has() || matShort || S.level < (nx.lvl || 0) || !canSpend({ goldReserve: sys[id].goldReserve }, nx) || once.has(`${id}Up`)) continue;
      once.add(`${id}Up`);
      if (go('actUpgrade', UPG_SECS(), 'deco', o).ok) { add(tally, `${k}Ups`, 1); mark(`${k}Upgrade`); }
    }
  }

  /* ---------- Phase 3D: the Market (a tab on the quest board from L19, new crates the day after each trip) ----------
     The farm checks on it every tick (wagHere: rolls three crates when the last ones were sent on an earlier day); here
     once per pass. visitChance = chance per session that the player looks after the wagon at all. Then: look at the
     crates once per wagon visit, swap (swaps) each crate for goods the player cannot make, once a crate as the game
     allows, load every crate that stock covers without touching anything another need keeps, and send the full wagon.
     plansFor = the crates are planted and made for like an order, after the order, Hazel, board and commission. */
  let wagOn = false;
  function wagon() {
    const S = st(), W = sys.wagon;
    if (!W || S.tut < 99 || S.level < a.WAG_UNLOCK || !s.do('wagHere')) return;
    if (!once.has('wagon')) { once.add('wagon'); wagOn = chance(W.visitChance); }
    if (!wagOn || budget < (cost.menuOpenSeconds + cost.tapSeconds) * SEC) return;
    area = 'wagon';
    if (wagSeen !== S.wagon.n) { wagSeen = S.wagon.n; add(tally, 'wagVisits', 1); mark('firstWagon'); spend(menu('wagon') + cost.menuReadSeconds); }
    if (W.swaps) S.wagon.cr.forEach((c, i) => { if (has() && !c.done && !c.sw && !canMake(c.k) && go('actWagSwap', menu('wagon') + cost.tapSeconds, i).ok) add(tally, 'wagSwaps', 1); });
    for (let i = 0; i < S.wagon.cr.length && has(); i++) {
      const c = S.wagon.cr[i];
      if (c.done || (S.items[c.k] || 0) < c.n) continue;
      const keep = reserve(false, W.plansFor);
      if ((S.items[c.k] || 0) - c.n < (keep[c.k] || 0) - (W.plansFor && canMake(c.k) ? c.n : 0)) continue;
      if (go('actWagFill', menu('wagon') + cost.tapSeconds, i).ok) { add(tally, 'wagCrates', 1); lvUp(); }
    }
    if (has() && S.wagon.cr.every((c) => c.done) && go('actWagSend', menu('wagon') + cost.tapSeconds).ok) { add(tally, 'wagSent', 1); mark('firstWagonSent'); lvUp(); }
  }

  /* ---------- Phase 3D: the mine (L22, its own energy), Gemma's shop and picks ----------
     At most one trip a session (visitChance), once at least minEnergy energy is stored. Swings cost a tap each,
     rockSeconds = the wait while a broken rock pays and the next one drops in. Leaves when the energy or the session is
     used up. Then buys Gemma's upgrades (buysPicks: picks first, then the Lantern and the Sifter, keeping goldReserve gold, never while gold is short for a purchase) and
     sells the kinds of ore and gems nothing wants any more to Gemma. The once-a-day ad refill is not used (nor are the
     pond's and the woods'). */
  function upsNext() {
    if (!sys.mine || !sys.mine.buysPicks) return [];
    const next = (k) => ({ k, cost: a.MINE_UP[k].cost(a.mineLv(k) + 1) }), p = next('pick');
    return p.cost ? [p] : [next('lamp'), next('sift')].filter((x) => x.cost);
  }
  /* Ore and gems kept: the next upgrades', and for a player who uses the Jeweler what jewelTodo still needs. */
  function oreWanted() {
    const w = {};
    for (const nx of upsNext()) for (const [k, n] of Object.entries(nx.cost)) if (k !== 'gold') w[k] = (w[k] || 0) + n;
    if (sys.jewel) {
      const { make, better } = jewelTodo();
      if (make.length) { w.ore_gold = (w.ore_gold || 0) + make.reduce((n, t) => n + a.JW_T[t].ore, 0); for (const g of a.JW_G) w[g] = Infinity; }
      for (const t of better) w[a.JW_G[st().jewel.eq[t].g]] = Infinity;
    }
    return w;
  }
  function mine() {
    const S = st(), M = sys.mine;
    if (!M || S.tut < 99 || !a.mineOpen() || once.has('mine')) return;
    if (a.mineEn() < Math.max(a.MEN_COST, M.minEnergy) && !(S.mine.hits > 0)) return;
    if (budget < (cost.screenChangeSeconds * 2 + cost.tapSeconds * a.PICKS[S.mine.pick].hits + M.rockSeconds) * SEC || !tryOnce('mine')) return;
    area = 'mine';
    spend(cost.screenChangeSeconds);
    s.do('mineDaily'); // arriving opens the mine's day and shows a rock (MineUI.enter, MineWorld.setRock)
    s.do('mineNextRock');
    add(tally, 'mineTrips', 1); mark('firstMine');
    while (has() && budget > (cost.tapSeconds + cost.screenChangeSeconds) * SEC) {
      const h = go('actMineHit', cost.tapSeconds);
      if (!h.ok) break;
      if (!h.broke) continue;
      const b = must('actMineBreak', M.rockSeconds);
      s.do('mineNextRock');
      add(tally, 'rocks', 1);
      if (b.item) add(tally, b.item.startsWith('gem_') ? 'gems' : 'ore', b.n);
      lvUp();
    }
    for (let u; has() && (u = upsNext().find((x) => !(goldShort > 0) && S.gold - (x.cost.gold || 0) >= M.goldReserve && Object.entries(x.cost).every(([k, n]) => k === 'gold' || (S.items[k] || 0) >= n)));) {
      if (!go('actBuyMineUp', menu('gemma') + cost.menuReadSeconds + cost.tapSeconds, u.k).ok) break;
      mark(`${u.k}${a.mineLv(u.k)}`); s.do('mineNextRock');
    }
    spend(Math.min(cost.screenChangeSeconds, Math.max(0, budget / SEC)));
  }

  /* ---------- Phase 3D: the Jeweler (L23) ----------
     One trip a session (visitChance), only when there is something to make or reroll. Makes the pieces not worn yet from
     the best gem that covers one, keeping goldReserve gold and never while gold is short for a purchase; then rerolls
     worn pieces below targetTier with spare gems of their own kind, up to rerollsPerVisit. Knows nothing about where she
     stands: the trip costs a screen change each way, as today. "New" over a worn piece is not modelled. */
  function jewelTodo() {
    const eq = (st().jewel && st().jewel.eq) || {};
    return { make: a.JW_K.filter((t) => !eq[t]), better: a.JW_K.filter((t) => eq[t] && eq[t].t < sys.jewel.targetTier) };
  }
  function jeweler() {
    const S = st(), J = sys.jewel;
    if (!J || S.tut < 99 || S.level < a.JEWEL_UNLOCK || once.has('jewel')) return;
    const n = (k) => S.items[k] || 0;
    const gemFor = (t) => { const T = a.JW_T[t]; if (n('ore_gold') < T.ore || !canSpend(J, T)) return -1; for (let g = a.JW_G.length - 1; g >= 0; g--) if (n(a.JW_G[g]) >= T.gems) return g; return -1; };
    const canRoll = (t) => n(a.JW_G[S.jewel.eq[t].g]) > 0;
    const todo = jewelTodo();
    if (!todo.make.some((t) => gemFor(t) >= 0) && !(J.rerollsPerVisit > 0 && todo.better.some(canRoll))) return;
    if (budget < (cost.screenChangeSeconds * 2 + cost.menuOpenSeconds + cost.menuReadSeconds + cost.tapSeconds) * SEC || !tryOnce('jewel')) return;
    area = 'jeweler';
    spend(cost.screenChangeSeconds + cost.menuReadSeconds);
    for (const t of todo.make) {
      const g = gemFor(t);
      if (g >= 0 && has() && go('actJewelMake', menu('jewel') + cost.tapSeconds * 2, t, g).ok) { add(tally, 'jewels', 1); mark('firstJewel'); }
    }
    for (let i = 0; i < J.rerollsPerVisit && has(); i++) {
      const t = jewelTodo().better.filter(canRoll).sort((x, y) => S.jewel.eq[x].t - S.jewel.eq[y].t)[0];
      if (!t || !go('actJewelReroll', menu('jewel') + cost.tapSeconds, t).ok) break;
      add(tally, 'jewelRerolls', 1);
    }
    spend(Math.min(cost.screenChangeSeconds, Math.max(0, budget / SEC)));
  }

  /* ---------- the Blacksmith's daily ad nail and the paid pouch (Dec 22) ----------
     The ad nail comes before the gold is spent, so it counts for this session's purchases. pouch: buys what is left of the week's pouches; the
     game offers them only once the day's forged nails are bought, so it comes after the gold, which is then spent again with the new nails. */
  function freeNails() {
    if (st().level < a.SMITH_UNLOCK) return;
    area = 'blacksmith';
    if (sys.nailAd && a.nailAdLeft() && tryOnce('nailAd') && go('actNailAd', menu('smith') + cost.tapSeconds + sys.nailAd.adSeconds).ok) add(tally, 'nailAds', 1);
  }
  function pouches() {
    if (!sys.pouch || st().level < a.SMITH_UNLOCK || a.nailsLeft() > 0 || a.pouchesLeft() <= 0 || !tryOnce('pouch')) return;
    area = 'blacksmith';
    let got = false;
    while (has() && a.pouchesLeft() > 0 && go('actBuyPouch', menu('smith') + cost.tapSeconds * 2).ok) { add(tally, 'pouches', 1); got = true; }
    if (got) spendGold();
  }

  /* ---------- Phase 3D: the Museum (a free Build-mode piece, L13) ----------
     Placed the first session the player feels like it (visitChance); on later visits every earned trophy goes on show. */
  function museum() {
    const S = st();
    if (!sys.museum || !openPiece('museum') || once.has('museum')) return;
    if (a.hasMuseum() && !a.musReady()) return;
    if (!tryOnce('museum')) return;
    area = 'building';
    if (!a.hasMuseum()) { if (!placePiece('museum')) return; mark('museumBuilt'); }
    area = 'museum';
    for (const t of a.TROPHIES) {
      if (!has() || (S.museum && S.museum.got[t.id]) || a.trophyVal(t) < t.n) continue;
      if (go('actPlaceTrophy', menu('museum') + cost.tapSeconds, t.id).ok) { add(tally, 'trophies', 1); mark('firstTrophy'); }
    }
  }

  /* ---------- the Museum's wings (from L26) ----------
     A visit when an open wing lacks something the player can spare, or a keepsake is ready: one of each, then the keepsakes. */
  const wingLacks = (id, k) => !!sys.wings && a.hasMuseum() && a.wingOpen(a.wingOf(id)) && !a.wingHas(a.wingOf(id), k);
  function wings() {
    if (!sys.wings || !a.hasMuseum() || !a.wingOpen(a.WINGS[0]) || once.has('wings')) return;
    const keep = reserve(), open = a.WINGS.filter((w) => a.wingOpen(w) && !a.wingGot(w));
    const spare = (w) => (w.auto ? [] : w.l().filter((k) => !a.wingHas(w, k) && a.wingHeld(w, k) - (w.id === 'fish' ? 0 : keep[k] || 0) > 0));
    if (!open.some((w) => spare(w).length || a.wingFull(w)) || !tryOnce('wings')) return;
    area = 'museum';
    for (const w of open) {
      for (const k of spare(w)) if (has() && go('actWingGive', menu('museum') + cost.tapSeconds, w.id, k).ok) { add(tally, 'wingGiven', 1); mark('firstWingItem'); }
      if (a.wingFull(w) && has() && go('actWingClaim', menu('museum') + cost.tapSeconds, w.id).ok) { add(tally, 'wingsFull', 1); mark(`wing_${w.id}`); }
    }
  }

  /* ---------- the Grange Hall ----------
     Turns up with the first jam. One room at a time: gold and goods, partial gifts kept, then days of building; the player
     opens the finished room, which starts the next one. Looked at once a session (visitChance): gives goods nothing else
     needs and gold above goldReserve plus the price of the next purchase it is saving for, in gifts of at least
     minGiftShare of a line. */
  const hallName = (R) => R.id[0].toUpperCase() + R.id.slice(1), hallDay = (t) => +((t - dayStart) / DAY).toFixed(2);
  function grangeHall() {
    if (!hall || st().tut < 99) return;
    const S = st(), H = sys.hall;
    if (s.do('actHallReveal').ok) { mark('hallRevealed'); hall.opened = s.now; }
    if (!S.hall) return;
    if (!once.has('hall')) { once.add('hall'); hall.on = chance(H.visitChance); }
    if (!hall.on || budget < (cost.menuOpenSeconds + cost.tapSeconds) * SEC) return;
    area = 'hall';
    if (a.hallReady()) {
      const R = a.hallRoom();
      if (go('actHallOpen', menu('hall') + cost.tapSeconds).ok) { hall.rooms[S.hall.cur - 1].doneDay = hallDay(s.now); mark(`hall${hallName(R)}`); hall.opened = s.now; }
    }
    if (S.hall.done.bruno && a.cafeLeft() > 0 && (S.items[a.cafeSpec()] || 0) - (reserve()[a.cafeSpec()] || 0) >= a.cafeLeft()) {
      const r = go('actCafeSell', menu('hall') + cost.tapSeconds);
      if (r.ok) add(tally, 'cafeSold', r.n);
    }
    if (a.driveOpen()) harvestDrive();
    const R = a.hallRoom();
    if (!R || S.hall.end) return;
    const room = (hall.rooms[S.hall.cur] = hall.rooms[S.hall.cur] || { id: hallName(R), openedDay: hallDay(hall.opened), lineDays: {} });
    const keep = reserve();
    for (const k of [...Object.keys(R.goods), 'gold']) {
      const all = a.hallNeed(k), left = all - a.hallGot(k), spare = k !== 'gold' ? (S.items[k] || 0) - (keep[k] || 0) : goldShort > 0 ? 0 : S.gold - H.goldReserve - nextGold - studySave - packSave, n = Math.min(left, spare);
      if (n <= 0 || (n < left && n < Math.ceil(all * H.minGiftShare)) || !has()) continue;
      const r = go('actHallGive', menu('hall') + cost.tapSeconds, k, n);
      if (r.ok && n === left) room.lineDays[k] = hallDay(s.now);
      if (r.full) Object.assign(room, { fundedDay: hallDay(s.now), last: Object.entries(room.lineDays).sort(([, x], [, y]) => y - x)[0][0] });
    }
  }

  /* ---------- the weekly Harvest Drive ----------
     Part of the visit to the hall. Tiers in order from spare gold, then up to extraPerWeek of the repeating step while a Drive
     piece is still missing. Tokens: materials while the purchase that is waiting lacks them, else the cheapest missing piece. */
  const drive = sys.drive ? { opened: null, weeks: {}, bought: {}, extra: {} } : null;
  const driveMissing = () => Object.entries(a.DRIVE_DECO).filter(([k]) => !((st().festOwn || {})[k] > 0) && !st().deco.some((o) => o.k === k)).sort(([, x], [, y]) => x - y).map(([k]) => k);
  function harvestDrive() {
    if (!drive) return;
    const D = sys.drive, wk = a.weekKey();
    if (drive.opened == null) { drive.opened = hallDay(s.now); drive.wk0 = wk; }
    if (!once.has('drive')) { once.add('drive'); drive.on = chance(D.visitChance); }
    if (!drive.on) return;
    const spare = () => (goldShort > 0 ? 0 : st().gold - D.goldReserve - nextGold - studySave - packSave), secs = () => menu('hall') + cost.tapSeconds, w = wk - drive.wk0;
    for (let i; has() && (i = a.driveSt().n) < a.DRIVE.length && spare() >= a.DRIVE[i].gold;) if (go('actDriveGive', secs(), i).ok) drive.weeks[w] = i + 1; else break;
    while (has() && a.driveSt().n >= a.DRIVE.length && (drive.extra[w] || 0) < D.extraPerWeek && driveMissing().length && spare() >= a.DRIVE_EXTRA) if (go('actDriveExtra', secs()).ok) add(drive.extra, w, 1); else break;
    while (has()) {
      const lack = blockedBy ? blockedBy.miss : {}, t = a.driveSt(), next = driveMissing()[0];
      const k = t.tok > 0 && lack.nails > 0 ? 'nails' : t.tok > 0 && lack.planks > 0 ? 'planks' : next && t.tok + t.dtok >= a.DRIVE_DECO[next] ? next : null;
      if (!k || !go('actDriveBuy', secs(), k).ok) break;
      add(drive.bought, k, 1);
      if (lack[k] > 0) lack[k] = Math.max(0, lack[k] - a.DRIVE_MAT[k]);
    }
  }

  /* ---------- Dec 24: the Museum's research desk (three rows of six studies, one running at a time) ----------
     On a visit (visitChance per session) the player collects a finished study and starts the next one: the cheapest open
     study, or the next one of the row it is finishing (pick). Never while gold is short for a purchase, and keeping
     goldReserve gold plus the price of the next purchase. While the desk is free, savesFirst keeps that study's price
     back from the hall, the land and the Harvest Drive (studySave). Off: returns at once, no random draw. */
  let studyOn = false, studySave = 0, studyFree = null, studyPoor = null;
  function studyPick() {
    const open = sys.study.order.map((r) => a.studyNext(r)).filter((x) => x.why !== 'max');
    return sys.study.pick === 'row' ? open[0] : open.sort((p, q) => p.gold - q.gold)[0];
  }
  function research() {
    studySave = 0;
    if (!sys.study || !a.hasMuseum()) return;
    if (studyFree == null) studyFree = s.now;
    if (!once.has('study')) { once.add('study'); studyOn = chance(sys.study.visitChance); }
    const run = a.studyRun(), secs = () => menu('museum') + cost.tapSeconds;
    if (run && (!a.studyReady() || !studyOn)) return;
    area = 'museum';
    if (run) {
      const c = go('actCollectStudy', secs());
      if (!c.ok) return;
      mark(`study_${c.row}${c.rank}`); add(tally, 'studies', 1); studyFree = s.now;
    }
    const x = studyPick();
    if (!x) return;
    if (st().gold - x.gold < sys.study.goldReserve + nextGold || goldShort > 0) {
      if (studyPoor == null) studyPoor = s.now;
      if (sys.study.savesFirst) studySave = x.gold;
      return;
    }
    if (!studyOn) { if (sys.study.savesFirst) studySave = x.gold; return; }
    if (go('actStartStudy', secs() + cost.menuReadSeconds, x.row).ok) {
      add(tally, 'studyFreeHours', (s.now - studyFree) / HOUR); if (studyPoor != null) add(tally, 'studyGoldHours', (s.now - studyPoor) / HOUR);
      studyPoor = null; mark(`studyStart_${x.row}${x.rank}`); mark('firstStudy');
    }
  }

  /* ---------- Dec 24: the town landmarks (trial, not released) ----------
     On a visit (visitChance per session) the player looks at the Mayor's landmarks: hears her out, welcomes a finished one, starts
     the one on offer and gives what is spare. By default it starts one only after she announced it (all 8 parcels) and once it can
     pay the first tenth; early = as soon as the panel offers it. Gold in tenths, above goldReserve, the next purchase and the next
     study; planks and nails above what the waiting purchase takes; ore and cloth above what orders, upgrades and requests take.
     Off: returns at once, no random draw. landmarkWants: what the open site still lacks (kept from the bin, cloth is made for it). */
  function landmarkWants() {
    return lm && a.lmStage() === 'fund' ? Object.fromEntries(Object.keys(a.lmCur().goods).map((k) => [k, a.lmNeed(k) - a.lmGot(k)]).filter(([, n]) => n > 0)) : {};
  }
  function landmarkGates() {
    const open = lmDay(s.now), waits = a.lmWaits(), all = (st().land || []).length >= a.LAND.length;
    for (const k of ['level', 'hall', 'manor', 'study', 'land']) if (!waits.includes(k) && !(k in lm.gates)) lm.gates[k] = open;
    if (all && !('land8' in lm.gates)) lm.gates.land8 = open;
    s.do('actLandmarkOpen'); // the farm does this every second
    const L = a.lmOffer();
    if (L) { const x = (lm.each[L.id] = lm.each[L.id] || { offered: open }); if (all && x.quiet == null) x.quiet = open; }
  }
  function landmarks() {
    if (!lm) return;
    landmarkGates();
    if (!once.has('landmark')) { once.add('landmark'); lm.on = chance(sys.landmark.visitChance); }
    if (!lm.on) return;
    const secs = (n = 1) => menu('landmark') + cost.tapSeconds * n, C = sys.landmark;
    const spareGold = () => (goldShort > 0 ? 0 : st().gold - C.goldReserve - nextGold - studySave - packSave);
    area = 'landmark';
    if (a.lmStage() === 'ready') { const x = lm.each[a.lmSt().id]; if (go('actLandmarkDone', secs()).ok) { x.done = lmDay(s.now); mark(`landmarkDone${Object.keys(st().landmark.done).length}`); } }
    if (has() && a.lmNews()) { const L = a.lmOffer(); if (go('actLandmarkTold', secs() + cost.menuReadSeconds).ok) (lm.each[L.id] = lm.each[L.id] || { offered: lmDay(s.now) }).told = lmDay(s.now); }
    const L = a.lmOffer();
    if (L && has() && (C.early || a.lmSt().told === L.id) && spareGold() >= Math.ceil(L.gold / 10) && placePiece(L.k)) { lm.each[L.id].start = lmDay(s.now); mark(`landmark_${L.id}`); }
    if (a.lmStage() !== 'fund') return;
    const x = lm.each[a.lmSt().id], keep = reserve(), ore = sys.mine ? oreWanted() : {}, next = (targets().find((t) => t.eligible) || { cost: {} }).cost;
    const taps = (k, n) => (k === 'gold' ? Math.ceil(n / Math.ceil(a.lmNeed(k) / 10)) : 1);
    for (const k of ['gold', 'planks', 'nails', ...Object.keys(a.lmCur().goods)]) {
      const left = a.lmNeed(k) - a.lmGot(k), step = Math.ceil(a.lmNeed(k) / 10);
      const spare = k === 'gold' ? Math.floor(Math.max(0, spareGold()) / step) * step : a.lmHas(k) - ((k === 'planks' || k === 'nails' ? next[k] : a.ORES.includes(k) ? ore[k] : keep[k]) || 0);
      const n = k === 'gold' && spareGold() >= left ? left : Math.min(left, spare);
      if (n <= 0 || !has()) continue;
      const r = go('actLandmarkGive', secs(taps(k, n)), k, n);
      if (r.ok) { x.first = x.first == null ? lmDay(s.now) : x.first; if (n === left) (x.lines = x.lines || {})[k] = lmDay(s.now); }
      if (r.full) { x.funded = lmDay(s.now); return; }
    }
    // nails are all that is missing: from the Blacksmith for gold, like for a building
    while (dec.buysNails && has() && a.lmNeed('nails') > a.lmGot('nails') && Object.keys(a.lmSt().need).every((k) => k === 'nails' || a.lmGot(k) === a.lmNeed(k)) && a.nailsLeft() > 0 && spareGold() >= a.nailPrice()) {
      if (!go('actBuyNail', menu('smith') + cost.tapSeconds).ok || !go('actLandmarkGive', cost.tapSeconds, 'nails', 1).ok) break;
      if (a.lmStage() !== 'fund') { x.lines.nails = x.funded = lmDay(s.now); return; }
    }
  }

  /* ---------- new land ----------
     Looked at once a session (visitChance), last of all: the next parcel, in the table's order, for gold above goldReserve plus
     the price of the next purchase. */
  function buyLand() {
    if (!sys.land || !a.landOpen() || once.has('land')) return;
    once.add('land');
    if (!chance(sys.land.visitChance)) return;
    area = 'building';
    for (const p of a.LAND.filter(a.landNext)) {
      if (goldShort > 0 || st().gold - a.landCost() < sys.land.goldReserve + nextGold + studySave + packSave || !has()) return;
      const r = go('actBuyLand', menu('land') + cost.tapSeconds, p.id);
      if (r.ok) mark(`land${r.n}`);
    }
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

  /* When the Phase 3C producers have something next (none: an empty list, so earlier players wait exactly as before). */
  const soonest3C = () => [
    ...pieces('hive', 'beehive').filter((o) => !o.h).map((o) => o.t + a.hiveMs(o)),
    ...['tree_apple', 'tree_peach'].flatMap((k) => pieces('fruit', k)).map((o) => Math.max(o.f, o.p + a.FT_FULL) + a.FT_MS),
    ...(maker('wool') ? st().barn.sheep.filter((t) => t > 0) : []), ...['loom', 'tailor'].flatMap((k) => pieces('sheep', k)).flatMap((o) => (o.q || []).map((q) => q.t)),
    ...(packOn.length ? [...(piece('pigs', 'pigpen') ? piece('pigs', 'pigpen').pigs : []), ...[['sugar', 'sugarmill'], ...SHOPS].flatMap(([id, k]) => (piece(id, k) ? piece(id, k).q || [] : [])).map((q) => q.t)] : []),
  ].filter((t) => t > s.now);
  /* One line per played day, written after its last session (record). Goods, gold and materials are running totals. */
  const recordDay = (d) => {
    const S = st(), sum = (o) => Object.values(o).reduce((x, y) => x + y, 0);
    dailyRec.push({ day: d, activeMin: +(played / MIN).toFixed(1), level: S.level, xp: sum(res.xp), gold: S.gold, earned: sum(earned), spent: sum(spent), nails: S.nails, nailsEarned: sum(res.nails), planks: S.lum.planks, planksEarned: sum(res.planks),
      tokens: S.fish.tok, farmhouse: homeTier(), hall: S.hall ? Object.keys(S.hall.done || {}).length : 0, land: (S.land || []).length, studies: tally.studies || 0, landmarks: Object.keys((S.landmark || {}).done || {}).length,
      hallGold: spent['Grange Hall'] || 0, landGold: spent['new land'] || 0, driveGold: spent['Harvest Drive'] || 0, landmarkGold: spent.landmarks || 0,
      short: blockedBy ? { id: blockedBy.id, miss: Object.fromEntries(Object.entries(blockedBy.miss).filter(([, n]) => n > 0)) } : null, stock: { ...S.items }, goodsIn: { ...goodsIn }, goodsOut: { ...goodsOut } });
    if (d % 7 === 0) reloads.push({ day: d, ok: s.checkReload() });
  };
  const daily = {}; // day -> {xp, gold, playedMin}: deadlock detection
  const sessions = [];
  for (const [i, sl] of slots.entries()) {
    if (sl.t > s.now) s.advanceTo(sl.t);
    budget = sl.min * MIN; overrun = 0; out = false; blockedBy = null; once.clear(); visitN = 0;
    const farm0 = timeBy.farm;
    const d = dayOf(s.now);
    const S = st(), g0 = S.gold, x0 = S.xp, l0 = S.level, p0 = played;
    while (has()) {
      const before = budget;
      opened.clear();
      farm(); if (has()) handHazel(); if (has()) letters(); if (has()) produce(); if (has()) orders(); if (has()) claims(); if (has()) peddler(); if (has()) festival(); if (has()) wagon(); if (has()) town(); if (has() && sys.study && sys.study.savesFirst) research(); if (has()) grangeHall(); if (has()) landmarks(); if (has()) sell(); if (has()) freeNails(); if (has()) spendGold(); if (has()) pouches(); if (has()) buyProducers(); if (has() && packOn.length) buyPacks(); if (has()) museum(); if (has()) wings(); if (has()) pet(); if (has()) fish(); if (has()) woods(); if (has()) mine(); if (has()) jeweler(); if (has()) buyLand(); if (has() && sys.study && !sys.study.savesFirst) research();
      if (out || budget <= 0) break;
      if (budget !== before) continue;
      // nothing to do: wait for the next crop or good if it comes soon enough for this person, else end the session early
      const ready = [...S.plots.filter((p) => p.crop && p.w).map(ripeAt), ...(S.mill.built ? S.mill.q.map((q) => q.e || q.t || Infinity) : []),
        ...(built('coop') ? S.coop.hens.filter((t) => t > 0) : []), ...(built('barn') ? S.barn.cows.filter((t) => t > 0) : []),
        ...(built('kitch') ? S.kitch.q.map((q) => q.e) : []), ...(cream() ? (cream().q || []).map((q) => q.t) : []), ...soonest3C()].filter(Number.isFinite);
      const next = Math.min(...ready);
      const wait = next - s.now;
      if (!Number.isFinite(next) || wait > P.sessions.maxWaitSeconds * SEC) break;
      const ms = Math.min(budget, Math.max(5 * SEC, wait));
      played += ms; budget -= ms; timeBy.waiting += ms; s.advance(ms);
    }
    closeShort();
    const usedMin = (played - p0) / MIN;
    if (detail) {
      det.visits.push([dayOf(s.now), +usedMin.toFixed(2), visitN, +((timeBy.farm - farm0) / MIN).toFixed(2)]);
      if (f3Plots) { det.f3.visits++; det.f3.planted += f3Plots.filter((p) => p.crop).length; }
    }
    sessions.push({ budgetMin: sl.min, usedMin: +usedMin.toFixed(2), overrunSec: +(overrun / SEC).toFixed(1) });
    if (blockedBy) for (const [res, n] of Object.entries(blockedBy.miss)) if (n > 0) { add(shortSessions, res, 1); add(shortMin, res, usedMin); }
    const D = (daily[d] = daily[d] || { xp: 0, gold: 0, playedMin: 0 });
    D.xp += S.xp - x0; D.gold += Math.max(0, S.gold - g0); D.playedMin += usedMin;
    if (record && (i === slots.length - 1 || dayOf(slots[i + 1].t) !== dayOf(sl.t))) recordDay(dayOf(sl.t));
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

  for (const u of Object.values(upg)) { delete u.look; for (const d of Object.values(u.delay || {})) { d.hours = +d.hours.toFixed(2); d.activeMin = +d.activeMin.toFixed(2); } }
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
  // Phase 3C: only reported when a 3C system is on
  if (['sprk', 'comp', 'hive', 'fruit', 'gh', 'sheep'].some((k) => sys[k])) Object.assign(metrics, {
    sprinklers: tally.sprinklers || 0,
    sprinkledPlots: tally.sprinkled || 0,
    compostSpreads: tally.spreads || 0,
    beehives: tally.beehive || 0,
    honeyCollected: tally.honey || 0,
    fruitTrees: (tally.tree_apple || 0) + (tally.tree_peach || 0),
    fruitPicked: tally.fruit || 0,
    greenhouseDay: m('greenhouseBuilt', 'day'),
    exoticsHarvested: tally.exotics || 0,
    sheepDay: m('sheepBought', 'day'),
    loomGoods: tally.loomGoods || 0,
  });
  // Phase 3D: only reported when a 3D system is on
  if (['wagon', 'mine', 'jewel', 'museum'].some((k) => sys[k])) {
    const worn = Object.values((S.jewel && S.jewel.eq) || {}).filter(Boolean);
    Object.assign(metrics, {
      wagonVisits: tally.wagVisits || 0,
      wagonCrates: tally.wagCrates || 0,
      wagonsSent: tally.wagSent || 0,
      mineTrips: tally.mineTrips || 0,
      rocksBroken: tally.rocks || 0,
      oreMined: tally.ore || 0,
      gemsMined: tally.gems || 0,
      pickAtEnd: (S.mine && S.mine.pick) || 0,
      lanternAtEnd: (S.mine && S.mine.lamp) || 0,
      sifterAtEnd: (S.mine && S.mine.sift) || 0,
      jewelryWorn: worn.length,
      jewelryBestTier: worn.length ? Math.max(...worn.map((p) => p.t)) : null,
      jewelRerolls: tally.jewelRerolls || 0,
      museumDay: m('museumBuilt', 'day'),
      trophiesPlaced: tally.trophies || 0,
    });
  }
  if (sys.wings) Object.assign(metrics, { wingItems: tally.wingGiven || 0, wingsFull: tally.wingsFull || 0, wingPantryDay: m('wing_pantry', 'day'), wingFishDay: m('wing_fish', 'day'), wingMineDay: m('wing_mine', 'day'), wingGreenhouseDay: m('wing_greenhouse', 'day'), wingGoldenDay: m('wing_golden', 'day') });
  Object.assign(metrics, { giftLetters: tally.giftLetters || 0, giftItems: tally.giftItems || 0, giftValue: tally.giftValue || 0, firstGiftDay: m('firstGift', 'day') });
  if (sys.nailAd) metrics.nailAds = tally.nailAds || 0;
  if (sys.pouch) metrics.nailPouches = tally.pouches || 0;
  // the Grange Hall. Days are calendar days since the start (0 = midnight of day 1)
  if (hall) {
    const at = (i) => (hall.rooms[i] && hall.rooms[i].doneDay != null ? hall.rooms[i].doneDay : null), last = at(HALL.length - 1);
    metrics.hallRevealedDay = m('hallRevealed', 'day');
    HALL.forEach((R, i) => { metrics[`hall${hallName(R)}Day`] = at(i); });
    metrics.hallTotalDays = last == null ? null : +(last - hall.rooms[0].openedDay).toFixed(2);
    metrics.hallGoldGiven = spent['Grange Hall'] || 0;
  }
  if (drive) {
    const d = (S.hall && S.hall.drive) || {}, sum = (o) => Object.values(o).reduce((x, y) => x + y, 0);
    metrics.driveOpenDay = drive.opened;
    metrics.driveGold = spent['Harvest Drive'] || 0;
    metrics.driveTiers = sum(drive.weeks);
    metrics.driveExtra = sum(drive.extra);
    metrics.driveMaterials = (drive.bought.nails || 0) + (drive.bought.planks || 0);
    metrics.driveDeco = Object.keys(a.DRIVE_DECO).filter((k) => drive.bought[k]).length;
    metrics.driveTokensLeft = (d.tok || 0) + (d.dtok || 0);
  }
  if (sys.study) {
    metrics.studiesDone = tally.studies || 0;
    metrics.studyGold = spent.research || 0;
    metrics.studyFreeHours = +(tally.studyFreeHours || 0).toFixed(1);
    metrics.studyGoldHours = +(tally.studyGoldHours || 0).toFixed(1);
  }
  if (lm) {
    metrics.landmarksDone = Object.keys((S.landmark || {}).done || {}).length;
    metrics.landmarkGold = spent.landmarks || 0;
  }
  if (sys.pond) Object.assign(metrics, { pondKinds: tally.pondKinds || 0, pondTokens: tally.pondTokens || 0, mounts: tally.mounts || 0, mountTokens: tally.mountTokens || 0, fishTokensLeft: S.fish.tok, pondFullDay: m('pondFull', 'day') });
  if (sys.travel) Object.assign(metrics, { riverDay: m('travel_river', 'day'), lakeDay: m('travel_lake', 'day'), fishKinds: Object.keys(a.FISH).filter((k) => S.fish.log[k] > 0).length, fishTokensLeft: S.fish.tok });
  if (sys.land) {
    metrics.landParcels = (S.land || []).length;
    a.LAND.forEach((_, i) => { metrics[`land${i + 1}Day`] = m(`land${i + 1}`, 'day'); });
    metrics.landGold = spent['new land'] || 0;
  }
  for (const v of Object.values(mile)) delete v.t;
  const round = (o) => Object.fromEntries(Object.entries(o).map(([k, v]) => [k, +(v / MIN).toFixed(2)]));
  return {
    profile: P.id, seed, days, metrics, milestones: mile, deadlock: reasons,
    violations: s.violations.map((v) => ({ id: v.id, where: v.where, msg: v.msg })),
    reload,
    economy: { earned: sorted(earned), spent: sorted(spent), earnedTotal: earnedT, spentTotal: spentT, unbooked: S.gold - gold0 - (earnedT - spentT) },
    resources: Object.fromEntries(Object.entries(res).map(([k, v]) => [k, sorted(v)])),
    systems: Object.keys(sys).sort(),
    ...(hall ? { hall: { rooms: hall.rooms, open: a.hallRoom() ? { id: hallName(a.hallRoom()), gold: st().hall.g, given: st().hall.it } : null } } : {}),
    ...(drive ? { drive: { weeks: drive.weeks, extra: drive.extra, bought: drive.bought } } : {}),
    ...(lm ? { landmarks: { gates: lm.gates, each: lm.each, waits: a.lmWaits(), open: a.lmCur() ? { id: a.lmSt().id, stage: a.lmStage(), given: a.lmSt().g, need: a.lmSt().need } : null } } : {}),
    shortages: { minutes: sorted(Object.fromEntries(Object.entries(shortMin).map(([k, v]) => [k, +v.toFixed(2)]))), sessions: sorted(shortSessions), playMinutes: sorted(Object.fromEntries(Object.entries(shortPlay).map(([k, v]) => [k, +(v / MIN).toFixed(2)]))) },
    upgrades: upg,
    time: { activeMinByArea: round(timeBy) },
    sessions: { count: sessions.length, budgetMin: +sessions.reduce((x, y) => x + y.budgetMin, 0).toFixed(2), usedMin: +sessions.reduce((x, y) => x + y.usedMin, 0).toFixed(2), maxOverrunSec: metrics.sessionOverrunMaxSec },
    end: { level: S.level, xp: S.xp, gold: S.gold, plots: S.plots.length, mill: !!S.mill.built, coop: built('coop'), barn: built('barn'), kitchen: built('kitch'), creamery: !!cream(), farmhouseTier: homeTier(), nails: S.nails, planks: S.lum.planks, fishCaught: Object.values(S.fish.log).reduce((x, y) => x + y, 0) },
    draws: s.rng.gameplay.draws,
    ...(record ? { daily: dailyRec, reloads } : {}),
    ...(detail ? { detail: { ...det, tally: { ...tally }, goodsIn: { ...goodsIn }, goodsOut: { ...goodsOut }, packs: Object.keys(a.PACK.on) } } : {}),
    log,
  };
}

module.exports = { runPlayer, AREAS, AREAS_3B, AREAS_3D };
