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
    return {
      delta: [[`items.${o.crop}`, -o.qty], ['gold', o.gold * mul], ['xp', o.xp], ...giftDelta],
      out: st.order ? ['order still open after it was paid (could be paid twice)'] : [],
    };
  },
  actSellBin: ({ a, args: [k], res }) => ({ delta: [[`items.${k}`, -res.n], ['gold', res.n * a.binPrice(k)]] }),
  actBuyExpansion: ({ a, prev, st, args: [i] }) => {
    const e = a.EXPANSIONS[i];
    const n = (e.c1 - e.c0 + 1) * (e.r1 - e.r0 + 1);
    return { delta: [['gold', -e.cost], ['lum.planks', -(e.pl || 0)], ['exp', 1]], out: st.plots.length - prev.plots.length === n ? [] : [`expansion ${i} added ${st.plots.length - prev.plots.length} plots, table says ${n}`] };
  },
  actPlaceBuilding: ({ a, st, args: [k] }) => ({ delta: [['gold', -a.bItem(k).cost]], out: st[k].built ? [] : [`${k} paid for but not built`] }),
  actCollectBread: ({ a, prev, st }) => ({
    delta: [['items.bread', prev.mill.out], ['xp', a.GOODS.bread.xp * prev.mill.out]],
    out: st.mill.out ? ['Mill tray not emptied after collecting (could be collected twice)'] : [],
  }),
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
