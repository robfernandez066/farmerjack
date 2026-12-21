'use strict';
/* Action ledger: for every extracted rule (src/js/04b_rules.js), the exact change it may make to the resources it
   touches, read from the game's own tables (EXPANSIONS, RODS, AXES, FISH, CROPS, GOODS, bItem, binPrice, ...).
   No formula is copied: the check looks up the same table entry the rule uses and compares it with what actually
   moved. A successful action that pays out of a single-use source (an order, Hazel's request, the Mill's tray) must
   also use that source up, so the same reward cannot be collected twice.
   Run as the transition invariant `action-ledger` whenever an action goes through Simulation#do(rule, ...args). */
const EPS = 1e-6;
const g = (o, p) => p.split('.').reduce((x, k) => (x == null ? undefined : x[k]), o);
const num = (o, p) => g(o, p) || 0;
const plotsOf = (s) => s.plots.length + (s.plotStock || 0); // on the farm + put away in Build mode

const sprk = (s) => (s.deco || []).filter((o) => o.k === 'sprinkler');
/* what no move may touch, and every planted plot's crop, water and timer whatever its tile */
const STILL = [['gold', 0], ['xp', 0], ['lum.planks', 0], ['nails', 0]];
const growing = (s) => JSON.stringify(s.plots.filter((p) => p.crop).map((p) => [p.crop, p.w, p.t, p.g || 0]).sort());

/* Each entry: (ctx) => list of expected [path, delta] pairs and extra problem strings.
   ctx = {a: game api, prev: state before, st: state after, args, res} */
const LEDGER = {
  actPlant: ({ a, prev, args: [, sd], res }) => {
    const out = [];
    if (res.bought && res.bought !== a.CROPS[sd].seedCost) out.push(`seed bought for ${res.bought}, table price ${a.CROPS[sd].seedCost}`);
    return { delta: [['gold', -res.bought], [`seeds.${sd}`, (res.bought ? 1 : 0) - (res.keep ? 0 : 1)]], out };
  },
  actHarvest: ({ a, res }) => ({
    delta: [[`items.${res.crop}`, res.n], ['xp', a.CROPS[res.crop].xp], ['gold', res.bonus]],
    out: res.n === 1 || res.n === 2 ? [] : [`harvest gave ${res.n} ${res.crop}`],
  }),
  actFulfilOrder: ({ a, prev, st, args: [mul = 1], res }) => {
    const o = prev.order;
    // a new heart with the villager hands over that heart's gift (FR_GIFTS, given by giveGift)
    const gifts = ((res.fr && res.fr.ups) || []).map((h) => a.FR_GIFTS[o.who][h - 1]);
    const giftDelta = gifts.flatMap((g) => [['gold', g.gold], ['xp', g.xp], ...Object.entries(g.items || {}).map(([k, n]) => [`items.${k}`, n]), ...Object.entries(g.seeds || {}).map(([k, n]) => [`seeds.${k}`, n])]);
    // multi-item orders (Dec 20 design review): every line is handed over, all or nothing
    return {
      delta: [...a.orderLines(o).map((l) => [`items.${l.crop}`, -l.qty]), ['gold', o.gold * mul], ['xp', o.xp], ...giftDelta],
      out: st.order ? ['order still open after it was paid (could be paid twice)'] : [],
    };
  },
  actSellBin: ({ a, args: [k], res }) => ({ delta: [[`items.${k}`, -res.n], ['gold', res.n * a.binPrice(k)]] }),
  actBuyExpansion: ({ a, prev, st, args: [i] }) => {
    const e = a.EXPANSIONS[i];
    const n = (e.c1 - e.c0 + 1) * (e.r1 - e.r0 + 1);
    return { delta: [['gold', -e.cost], ['lum.planks', -(e.pl || 0)], ['exp', 1]], out: plotsOf(st) - plotsOf(prev) === n ? [] : [`expansion ${i} added ${plotsOf(st) - plotsOf(prev)} plots, table says ${n}`] };
  },
  actPlaceBuilding: ({ a, st, args: [k] }) => ({ delta: [['gold', -a.bItem(k).cost]], out: st[k].built ? [] : [`${k} paid for but not built`] }),
  // Dec 20: the Mill grinds flour (bread is baked in the Bakery through actWsMake / actWsCollect)
  actCollectFlour: ({ a, prev, st }) => ({
    delta: [['items.flour', prev.mill.out], ['xp', a.GOODS.flour.xp * prev.mill.out]],
    out: st.mill.out ? ['Mill tray not emptied after collecting (could be collected twice)'] : [],
  }),
  // Pete's "All done": no resource moves; his visit ends now and the already-rolled gap restarts from now
  actPedDone: ({ prev, st }) => {
    const p0 = prev.ped, p1 = st.ped, tn = p1.t1;
    const out = [];
    if (!(tn <= p0.t1)) out.push('Pete left later than his visit end');
    if (Math.abs((p1.next - p1.t1) - (p0.next - p0.t1)) > EPS) out.push(`Pete's return gap changed from ${p0.next - p0.t1} to ${p1.next - p1.t1}`);
    if (JSON.stringify(p1.items) !== JSON.stringify(p0.items)) out.push("Pete's stock changed when he was sent off");
    return { delta: [], out };
  },
  actHazel: ({ prev, st }) => {
    const rq = prev.carp.req;
    return { delta: [['nails', rq.nails], ['gold', rq.gold], ['xp', rq.xp]], out: st.carp.req ? ["Hazel's request still open after it was paid"] : [] };
  },
  actCast: ({ a }) => ({ delta: [['fish.sta', -a.STA_COST]] }),
  actLandFish: ({ a, res }) => ({ delta: [[`fish.bag.${res.sp}`, 1], [`fish.log.${res.sp}`, 1], ['xp', a.FISH[res.sp].xp]] }),
  actCancelCast: ({ a, prev, res }) => ({ delta: [['fish.sta', Math.min(a.fishMax(), prev.fish.sta + a.STA_COST) - prev.fish.sta], ['fish.bait', res.bait ? 1 : 0]] }),
  actFishMiss: ({ st }) => ({ delta: [], out: st.fish.again ? [] : ['missed fish not kept for the next cast'] }),
  actChest: ({ res }) => ({ delta: [['gold', res.gold], ['fish.tok', res.tok], ['fish.bait', res.bait], ['stats.chest', 1]] }),
  actSellFish: ({ a, prev, args: [ks] }) => ({ delta: [['fish.tok', ks.reduce((s, k) => s + num(prev, `fish.bag.${k}`) * a.FISH[k].tok, 0)]] }),
  actBuyRod: ({ a, prev }) => ({ delta: [['fish.tok', -a.RODS[prev.fish.rod + 1].cost], ['fish.rod', 1]] }),
  actChop: ({ a, prev }) => ({ delta: [['lum.en', prev.lum.hits === 0 ? -a.EN_COST : 0], ['lum.hits', 1]] }),
  actFell: ({ a, res }) => ({ delta: [['lum.logs', res.logs], ['lum.planks', res.plank], ['xp', res.glow ? a.GLOW_XP : a.FELL_XP], ['lum.felled', 1]] }),
  actTrade: ({ a, prev, res }) => ({ delta: [['lum.logs', -res.n * a.AXES[prev.lum.axe].rate], ['lum.planks', res.n]] }),
  actSellWood: ({ a, args: [k], res }) => ({ delta: [[`lum.${k}`, -res.n], ['gold', res.n * (k === 'logs' ? a.LOG_SELL : a.PLANK_SELL)]] }),
  actBuyAxe: ({ a, prev }) => {
    const nx = a.AXES[prev.lum.axe + 1];
    return { delta: [['gold', -nx.cost], ['lum.logs', -nx.logs], ['lum.axe', 1]] };
  },

  /* ---- Phase 2B ---- */
  actFeedCoop: ({ prev, st, res }) => {
    const fed = st.coop.hens.filter((t, i) => t > 0 && !(prev.coop.hens[i] > 0)).length;
    return { delta: [['items.wheat', -fed]], out: fed === res.n ? [] : [`coop: ${fed} hens started, rule says ${res.n}`] };
  },
  actFeedBarn: ({ a, prev, st, res }) => {
    const cows = st.barn.cows.filter((t, i) => t > 0 && !(prev.barn.cows[i] > 0)).length;
    const sheep = (st.barn.sheep || []).filter((t, i) => t > 0 && !((prev.barn.sheep || [])[i] > 0)).length;
    return { delta: [['items.wheat', -(cows * a.BARN_FEED + sheep * a.SHEEP_FEED)]], out: cows + sheep === res.n ? [] : [`barn: ${cows + sheep} animals started, rule says ${res.n}`] };
  },
  actBake: ({ a }) => ({ delta: [['items.wheat', -a.FLOUR_WHEAT], ['mill.q.length', 1]] }),
  actCook: ({ a, args: [r] }) => ({ delta: [...Object.entries(a.RECIPES[r].need).map(([k, n]) => [`items.${k}`, -n]), ['kitch.q.length', 1]] }),
  actWsMake: ({ a, st, args: [o, k] }) => {
    const i = st.deco.findIndex((x) => x.k === o.k && x.c === o.c && x.r === o.r);
    return { delta: [...Object.entries(a.wsR(st.deco[i])[k].need).map(([n, q]) => [`items.${n}`, -q]), [`deco.${i}.q.length`, 1]] };
  },
  actWsCollect: ({ a, prev, st, args: [o], res }) => {
    const i = st.deco.findIndex((x) => x.k === o.k && x.c === o.c && x.r === o.r);
    const per = {};
    res.got.forEach((k) => { per[k] = (per[k] || 0) + 1; });
    return {
      delta: [...Object.entries(per).map(([k, n]) => [`items.${k}`, n]), ['xp', res.got.reduce((s, k) => s + a.GOODS[k].xp, 0)], [`deco.${i}.q.length`, -res.got.length]],
      out: (prev.deco[i].q || []).filter((x) => x.t <= a.now()).length === res.got.length ? [] : ['Loom/Creamery/Bakery: finished goods left behind or collected twice'],
    };
  },
  actCollectEggs: ({ a, prev, st }) => ({ delta: [['items.egg', prev.coop.out], ['xp', a.GOODS.egg.xp * prev.coop.out]], out: st.coop.out ? ['coop tray not emptied (could be collected twice)'] : [] }),
  actCollectMilk: ({ a, prev, st }) => {
    const m = Math.max(0, prev.barn.out), w = prev.barn.wool || 0;
    return { delta: [['items.milk', m], ['items.wool', w], ['xp', a.GOODS.milk.xp * m + a.GOODS.wool.xp * w]], out: st.barn.out > 0 || st.barn.wool > 0 ? ['barn not emptied (could be collected twice)'] : [] };
  },
  actCollectKitchen: ({ a, prev, st }) => {
    const rs = Object.keys(prev.kitch.out).filter((r) => prev.kitch.out[r] > 0);
    return {
      delta: [...rs.map((r) => [`items.${r}`, prev.kitch.out[r]]), ['xp', rs.reduce((s, r) => s + a.GOODS[r].xp * prev.kitch.out[r], 0)]],
      out: Object.values(st.kitch.out).some((n) => n > 0) ? ['kitchen tray not emptied (could be collected twice)'] : [],
    };
  },
  actPlaceDeco: ({ a, prev, st, args: [k, c, r], res }) => {
    const d = a.decoOf(k), own = sprk(prev).length;
    const cost = d.costs ? d.costs[Math.min(own, d.costs.length - 1)] : d.cost; // sprinklers: the price step for the next one
    const p = d.sprk && st.plots.find((x) => x.c === c && x.r === r);
    const out = !d.sprk ? [] : !p ? ['sprinkler placed off the plots'] : p.crop ? ['sprinkler placed but the crop under it is still growing'] : [];
    if (d.sprk && (prev.sprkLg || 0) !== (st.sprkLg || 0)) out.push('buying a sprinkler changed the count of old-price ones');
    return { delta: d.fest ? [[`festOwn.${k}`, -1], ['deco.length', 1]] : [['gold', -cost], ['lum.planks', -(d.pl || 0)], ['deco.length', 1]], out: out.concat(res.cost === (d.fest ? 0 : cost) ? [] : [`reports ${res.cost} paid, table price ${cost}`]) };
  },
  /* Dec 21, free placement. Moves and plots never move a resource; a removal refunds exactly what the table says. */
  actMoveDeco: () => ({ delta: [...STILL, ['deco.length', 0], ['plots.length', 0]] }),
  actMoveBuilding: ({ st, args: [k], res }) => ({ delta: STILL, out: st.bpos && st.bpos[k] && st.bpos[k][0] === res.x && st.bpos[k][1] === res.y ? [] : [`${k} moved but its spot was not saved`] }),
  actMovePlot: ({ prev, st }) => ({ delta: [...STILL, ['plots.length', 0], ['plotStock', 0]], out: growing(prev) === growing(st) ? [] : ['a moved plot lost or changed its crop, water or timer'] }),
  actStorePlot: ({ prev, st }) => ({ delta: [...STILL, ['plots.length', -1], ['plotStock', 1]], out: growing(prev) === growing(st) ? [] : ['a stored plot took a crop with it'] }),
  actPlacePlot: () => ({ delta: [...STILL, ['plots.length', 1], ['plotStock', -1]] }),
  actSprinkle: ({ prev, st, res }) => {
    const wet = (s) => s.plots.filter((p) => p.crop && p.w).length;
    return { delta: STILL, out: wet(st) - wet(prev) === res.plots.length ? [] : [`sprinklers watered ${wet(st) - wet(prev)} plots, the action says ${res.plots.length}`] };
  },
  actRemoveDeco: ({ a, prev, res }) => {
    const d = res.d, n = sprk(prev).length, old = d.costs && n <= (prev.sprkLg || 0);
    const gold = d.costs ? (old ? a.SPRK_OLD.cost : d.costs[Math.min(n, d.costs.length) - 1]) : d.cost;
    return { delta: d.fest ? [['gold', 0], [`festOwn.${d.k}`, 1], ['deco.length', -1]] : [['gold', gold], ['lum.planks', d.pl || 0], ['nails', 0], ['deco.length', -1], ['sprkLg', old ? -1 : 0]] };
  },
  actRestoreDeco: ({ args: [rc] }) => ({ delta: rc.d.fest ? [['gold', 0], [`festOwn.${rc.d.k}`, -1], ['deco.length', 1]] : [['gold', -rc.gold], ['lum.planks', -rc.planks], ['deco.length', 1], ['sprkLg', rc.old ? 1 : 0]] }),
  actUpgrade: ({ a, prev, st, args: [k, o] }) => {
    let path, T, x0;
    if (k === 'deco') {
      const i = st.deco.findIndex((x) => x.k === o.k && x.c === o.c && x.r === o.r);
      path = `deco.${i}.lv`; x0 = prev.deco[i]; T = o.k === 'greenhouse' || o.k === 'gh' ? a.GH_UP : a.WS_UP;
    } else { path = `${k}.lv`; x0 = prev[k]; T = { mill: a.MILL_UP, coop: a.COOP_UP, barn: a.BARN_UP, kitch: a.KITCH_UP }[k]; }
    const nx = T[(x0.lv || 0) + 1];
    const out = [];
    if (k === 'coop' && st.coop.hens.length !== Math.max(prev.coop.hens.length, nx.hens)) out.push(`coop has ${st.coop.hens.length} hen spots, table says ${nx.hens}`);
    if (k === 'barn' && st.barn.cows.length !== Math.max(prev.barn.cows.length, nx.cows)) out.push(`barn has ${st.barn.cows.length} cow spots, table says ${nx.cows}`);
    return { delta: [['gold', -(nx.gold || 0)], ['lum.planks', -(nx.planks || 0)], ['nails', -(nx.nails || 0)], [path, 1]], out };
  },
  actUpgradeHome: ({ a, prev }) => {
    const nx = a.HOME_TIERS[((prev.home && prev.home.tier) || 0) + 1];
    return { delta: [['lum.planks', -(nx.pl || 0)], ['nails', -(nx.nl || 0)], ['gold', nx.gold], ['xp', nx.xp], ['home.tier', 1]] };
  },
  actBuyNail: ({ a, prev, st }) => {
    const before = prev.shop.day === a.dayKey() ? prev.smith.bought : 0; // a new day resets the count first (shopDaily)
    return { delta: [['gold', -a.NAIL_GOLD], ['nails', 1]], out: st.smith.bought === before + 1 && st.smith.bought <= a.NAIL_DAY ? [] : [`nails bought today ${st.smith.bought} (cap ${a.NAIL_DAY})`] };
  },
  actUpgradeTool: ({ a, prev, args: [k] }) => {
    const nx = a.TOOL_COST[prev.smith.tools[k] || 0];
    return { delta: [['gold', -nx.gold], ['lum.planks', -nx.planks], ['nails', -nx.nails], [`smith.tools.${k}`, 1]] };
  },
  // opening the board only rolls today's quests: no resource may move
  actOpenQuests: () => ({ delta: [] }),
  actClaimQuest: ({ a, prev, st, args: [i] }) => {
    const R = a.qReward();
    return { delta: [['gold', R.gold], ['xp', R.xp]], out: !prev.quest.list[i].claimed && st.quest.list[i].claimed && prev.quest.list[i].p >= prev.quest.list[i].n ? [] : ['quest paid while unfinished or already claimed'] };
  },
  actClaimQuestChest: ({ a, prev, st }) => {
    const C = a.qChest();
    return { delta: [['gold', C.gold], ['xp', C.xp]], out: !prev.quest.chest && st.quest.chest && prev.quest.list.every((x) => x.claimed) ? [] : ['quest chest paid twice or before every quest was claimed'] };
  },
  actClaimAch: ({ a, prev, args: [id] }) => ({ delta: [['gold', a.ACH_GOLD[((prev.achC || {})[id]) || 0]], [`achC.${id}`, 1]] }),
  actClaimAllAch: ({ a, prev }) => {
    let gold = 0;
    const d = [];
    for (const x of a.ACH) { const c0 = ((prev.achC || {})[x.id]) || 0, t = a.achTier(x); for (let i = c0; i < t; i++) gold += a.ACH_GOLD[i]; if (t > c0) d.push([`achC.${x.id}`, t - c0]); }
    return { delta: [['gold', gold], ...d] };
  },
  /* Phase 3A: Fish Monger boosts, journal claims, Town Board, town shop, wishing well */
  actBuyBoost: ({ a, prev, args: [k], res }) => {
    const c = Math.round(a.BOOSTS[k].costs[prev.fish.boost[k]] * (prev.fish.deal === k ? a.DEAL : 1));
    return { delta: [['fish.tok', -c], [`fish.boost.${k}`, 1]], out: res.tok === c ? [] : [`boost paid ${res.tok} tokens, table says ${c}`] };
  },
  actClaimJournal: ({ a, prev, st, args: [k] }) => {
    const tier = a.JT.filter((t) => num(prev, `fish.log.${k}`) >= t).length;
    return { delta: [[`fish.jc.${k}`, tier - num(prev, `fish.jc.${k}`)]], out: tier > num(prev, `fish.jc.${k}`) || !(prev.fish.jc) ? [] : ['journal tier claimed twice'] };
  },
  /* The town rules open the day first (townSt / boardSt): a finished request from an earlier day is replaced by a new one
     and the shop's daily counters restart at 0. That reset is the day starting, not this action: on a fresh request or
     day the counter is checked as an absolute value (it must equal what this action added), otherwise as a delta. */
  actBoardGive: ({ a, prev, st, res }) => {
    const b = st.town.board, R = a.boardPay(b), p = prev.town && prev.town.board;
    const fresh = !p || !!p.done; // a done request cannot take crops, so a successful give means it rolled over first
    const out = res.done && !b.done ? ['Town Board request still open after it was paid (could be paid twice)'] : [];
    if (fresh && b.got !== res.n) out.push(`new Town Board request shows ${b.got} given, the action gave ${res.n}`);
    if (fresh && p && b.day === p.day && b.k === p.k && b.n === p.n && p.done) out.push('finished Town Board request taken again on the same day');
    return { delta: [[`items.${b.k}`, -res.n], ...(fresh ? [] : [['town.board.got', res.n]]), ...(res.done ? [['gold', R.gold], ['xp', R.xp], ['lum.planks', R.planks]] : [])], out };
  },
  actTownBuy: ({ a, st, args: [id] }) => {
    const o = a.townStock().find((x) => x.id === id);
    const got = id === 'bait' ? [['fish.bait', 3]] : id === 'scale' ? [['pet.mats.scale', 1]] : [[`seeds.${id.slice(5)}`, 10]];
    return { delta: [['gold', -o.cost], ...got], out: st.town.bought[id] ? [] : [`shop offer ${id} paid for but not marked bought (could be bought twice)`] };
  },
  actTownSell: ({ a, prev, st, res }) => {
    const fresh = !prev.town || prev.town.day !== st.town.day; // a new day: today's sales restart at 0 before this sale
    const out = fresh && st.town.sold !== res.n ? [`first sale of the day shows ${st.town.sold} sold, the action sold ${res.n}`] : [];
    return { delta: [[`items.${res.k}`, -res.n], ['gold', res.n * Math.round(a.ITEM(res.k).sell * a.T_WANT)], ...(fresh ? [] : [['town.sold', res.n]])], out };
  },
  actWish: ({ prev, st, res }) => {
    const out = (st.town.wishN || 0) > (res.fo ? 2 : 1) ? ['more wishes than the well allows today'] : [];
    const fresh = !prev.town || prev.town.wish !== st.town.wish; // first wish of a new day: the count restarts
    const want = fresh ? 1 : ((prev.town.wishN || 0) + 1);
    if ((st.town.wishN || 0) !== want) out.push(`wish count ${st.town.wishN}, expected ${want}`);
    if (res.kind === 'gold' && !(res.gold >= 50 * (res.fo ? 2 : 1) && res.gold <= 150 * (res.fo ? 2 : 1))) out.push(`wish gold ${res.gold} outside 50-150`);
    const d = res.kind === 'gold' ? [['gold', res.gold]] : res.kind === 'seeds' ? [[`seeds.${res.k}`, res.n]] : res.kind === 'xp' ? [['xp', res.xp]] : [['pet.mats.scale', 1]];
    return { delta: d, out };
  },
  actClaimLogin: ({ a, prev, res }) => {
    const n0 = (prev.login && prev.login.n) || 0, gift = a.loginGift(n0 % 7), r = res.gift || {};
    const out = JSON.stringify(gift) === JSON.stringify(r) ? [] : [`daily gift ${JSON.stringify(r)}, table says ${JSON.stringify(gift)}`];
    return { delta: [['gold', gift.gold], ['xp', gift.xp], ['login.n', 1], ...(gift.seed ? [[`seeds.${gift.seed[0]}`, gift.seed[1]]] : []), ['fish.bait', gift.bait]], out };
  },
};

/* Returns problem strings for one successful rule call (empty when the ledger balances or the rule has no entry). */
function checkLedger({ api, prev, st, step }) {
  const f = LEDGER[step.rule];
  if (!f || step.result === false) return [];
  const { delta = [], out = [] } = f({ a: api, prev, st, args: step.args || [], res: step.res || {} });
  const now = st; // read in place: a JSON copy only cost time (NaN/non-numbers are caught by the state invariants)
  const problems = [...out];
  const seen = new Map();
  for (const [p, d] of delta) seen.set(p, (seen.get(p) || 0) + (d || 0));
  for (const [p, d] of seen) {
    const got = num(now, p) - num(prev, p);
    if (Math.abs(got - d) > EPS) problems.push(`${step.rule}: ${p} moved ${got}, the tables say ${d}`);
  }
  return problems.map((m) => `"${step.label}" ${m}`);
}

module.exports = { LEDGER, checkLedger };
