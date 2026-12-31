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

const ladder = (a, s, d) => (s.deco || []).concat(s.store || []).filter((o) => d.lad && (a.decoOf(o.k) || {}).lad === d.lad).length; // owned pieces on d's price ladder
/* pieces of kind k waiting in storage; stock() = the storage must hold n more of them than before */
const inStore = (s, k) => (s.store || []).filter((o) => o.k === k).length;
const stock = (prev, st, k, n) => (inStore(st, k) - inStore(prev, k) === n && (st.store || []).length - (prev.store || []).length === n ? [] : [`storage of ${k} went ${inStore(prev, k)} -> ${inStore(st, k)}, expected ${n >= 0 ? '+' : ''}${n}`]);
/* everything the farm holds, wherever it stands: buildings with what they make, plots with their crops, bought pieces with what is in them */
const awayN = (s) => Object.keys(s.away || {}).length;
const holds = ({ c, r, at0, opt, fx, ...o }) => JSON.stringify(o);
const allPlots = (s) => JSON.stringify(s.plots.concat(s.bag || []).filter((p) => p.crop).map(holds).sort());
const work = (s) => JSON.stringify([s.mill, s.coop, s.barn, s.kitch, s.home, allPlots(s), s.plots.length + (s.bag || []).length + (s.plotStock || 0)]);
const bought = (a, s) => JSON.stringify(s.deco.concat(s.store || []).filter((o) => a.canStore(a.decoOf(o.k))).map(holds).sort());
const prizes = (a, s) => JSON.stringify(a.DECO.filter((d) => d.fest).map((d) => ((s.festOwn || {})[d.k] || 0) + s.deco.filter((o) => o.k === d.k).length));
const same = (a, p, s) => [work(p) === work(s) || 'a building or plot changed', bought(a, p) === bought(a, s) || 'a bought piece was lost or changed', prizes(a, p) === prizes(a, s) || 'a prize was lost'].filter((x) => x !== true);
/* pieces of one kind went from the farm (more) to storage (less); back = the other way round */
const taken = (a, more, less, rcs, back) => {
  const d = a.decoOf(rcs[0].o.k), n = rcs.length, own = a.canStore(d) ? n : 0;
  return { delta: [...STILL, ['deco.length', back ? n : -n], ...(d.fest ? [[`festOwn.${d.k}`, back ? -n : n]] : [])], out: [...stock(more, less, d.k, own), ...(bought(a, more) === bought(a, less) ? [] : [`${d.k} lost what it held`])] };
};
/* n plots went into storage (n < 0: out of it) */
const bagged = (prev, st, n) => ({ delta: [...STILL, ['plots.length', -n], ['plotStock', 0]], out: (st.bag || []).length - (prev.bag || []).length === n && allPlots(prev) === allPlots(st) ? [] : ['a plot was lost, or changed what grows on it'] });
/* what no move may touch, and every planted plot's crop, water and timer whatever its tile */
const STILL = [['gold', 0], ['xp', 0], ['lum.planks', 0], ['nails', 0]];
const growing = (s) => JSON.stringify(s.plots.filter((p) => p.crop).map((p) => [p.crop, p.w, p.t, p.g || 0]).sort());

/* index of placed piece o (args are JSON copies, so by kind and tile) */
const at = (s, o) => s.deco.findIndex((x) => x.k === o.k && x.c === o.c && x.r === o.r);

/* The game's own drop table for rock k with every extra-ore roll failing (grand() held at 0.99 for the read, so no
   gameplay roll is used up): the least it can give, and its XP. */
const dropOf = (a, k) => { const r = a.G.rng; a.G.rng = () => 0.99; try { return a.mineDrop(k); } finally { a.G.rng = r; } };
/* a jewelry piece the Jeweler can roll from gem g */
const badPiece = (a, p, g) => !p || p.g !== g || p.k === 'mat' || !a.PASSIVES[p.k] || !(Number.isInteger(p.t) && p.t >= 0 && p.t < a.PTIERS.length);

/* A friend's goods come exactly when their points pass 400, 800, ... beyond the last heart, and are something the player can make. */
const giftProblems = (a, prev, st, who, gift) => {
  const past = (s) => Math.floor(Math.max(0, ((s.friend || {})[who] || 0) - a.HEART_PTS[4]) / a.GIFT_PTS);
  const due = past(st) - past(prev);
  if (due !== (gift ? 1 : 0)) return [`${gift ? 1 : 0} letters with goods from ${who}, ${due} due`];
  return gift && !a.canMake(gift.k) ? [`${gift.k} sent, which the player cannot make`] : [];
};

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
    // multi-item orders (Dec 20 design review): every line is handed over, all or nothing
    return {
      delta: [...a.orderLines(o).map((l) => [`items.${l.crop}`, -l.qty]), ['gold', o.gold * mul], ['xp', o.xp], ['shop.stamps', mul > 1 ? 1 : 0]],
      out: [
        ...(st.order ? ['order still open after it was paid (could be paid twice)'] : []),
        // a new heart pays nothing here: it puts one letter each in the mailbox, behind the ones already there
        // and one with goods for every GIFT_PTS points past the last heart
        ...(JSON.stringify(st.mail || []) === JSON.stringify([...(prev.mail || []), ...((res.fr && res.fr.ups) || []).map((h) => ({ who: o.who, h })), ...(res.fr && res.fr.gift ? [{ who: o.who, ...res.fr.gift }] : [])]) ? [] : ['the letters in the mailbox are not the old ones plus one per new heart or gift']),
        ...giftProblems(a, prev, st, o.who, res.fr && res.fr.gift),
      ],
    };
  },
  // the oldest letter: that heart's gift (FR_GIFTS, given by giveGift) or a friend's goods, and the letter is used up
  actOpenLetter: ({ a, prev, st }) => {
    const m = prev.mail[0], g = m.k ? { items: { [m.k]: m.n } } : a.FR_GIFTS[m.who][m.h - 1];
    return {
      delta: [['gold', g.gold || 0], ['xp', g.xp || 0], ...Object.entries(g.items || {}).map(([k, n]) => [`items.${k}`, n]), ...Object.entries(g.seeds || {}).map(([k, n]) => [`seeds.${k}`, n])],
      out: JSON.stringify(st.mail) === JSON.stringify(prev.mail.slice(1)) ? [] : ['the opened letter is still in the mailbox (could be paid twice)'],
    };
  },
  // the Museum's wings: one of the item for its slot; a full wing for its keepsake. Neither pays anything
  actWingGive: ({ args: [id, k] }) => ({ delta: [[`${id === 'fish' ? 'fish.bag' : 'items'}.${k}`, -1], [`museum.w.${k}`, 1], ['gold', 0], ['xp', 0]] }),
  actWingClaim: ({ a, args: [id] }) => ({ delta: [[`festOwn.${a.wingOf(id).keep}`, 1], [`museum.wk.${id}`, 1], ['gold', 0], ['xp', 0], ['nails', 0], ['lum.planks', 0]] }),
  // the research desk: gold at the start, one study at the end, nothing else ever
  actStartStudy: ({ a, prev, st, args: [row], res }) => {
    const n = num(prev, `study.n.${row}`), R = a.STUDY[row], r = st.study.run;
    return { delta: [['gold', -R.gold[n]], [`study.n.${row}`, 0], ['fish.tok', 0], ['nails', 0], ['lum.planks', 0]],
      out: [...(prev.study && prev.study.run ? ['a study started over a running one'] : []), ...(r && r.row === row && r.end === res.end ? [] : ['the started study is not the running one']), ...(res.end === a.now() + R.hrs[n] * 36e5 ? [] : [`the started study does not take its ${R.hrs[n]} h`])] };
  },
  actCollectStudy: ({ a, prev, st, res }) => ({ delta: [[`study.n.${prev.study.run.row}`, 1], ['gold', 0], ['xp', 0], ['fish.tok', 0], ['nails', 0], ['lum.planks', 0]],
    out: [...(res.row === prev.study.run.row && st.study.run === null ? [] : ['the collected study is still running (its bonus could be taken twice)']), ...(prev.study.run.end <= a.now() ? [] : ['a study collected before its time was up'])] }),
  // a Blue Ribbon Book prize: one decor piece, nothing else
  actRibClaim: ({ a, args: [i] }) => ({ delta: [[`festOwn.${a.RIB_PRIZES[i].k}`, 1], ['gold', 0], ['xp', 0], ['nails', 0], ['lum.planks', 0]] }),
  // a full stamp card for its piece: the next of the six, then the player's pick
  actStampCard: ({ a, prev, args: [k] }) => ({ delta: [['shop.stamps', -a.STAMP_CARD], ['shop.stampGot', 1], [`festOwn.${a.STAMP_DECO[prev.shop.stampGot || 0] || k}`, 1], ['gold', 0], ['xp', 0]], out: [] }),
  actSellBin: ({ a, args: [k], res }) => ({ delta: [[`items.${k}`, -res.n], ['gold', res.n * a.binPrice(k)]] }),
  actBuyExpansion: ({ a, prev, st, args: [i] }) => {
    const e = a.EXPANSIONS[i];
    const n = (e.c1 - e.c0 + 1) * (e.r1 - e.r0 + 1);
    return { delta: [['gold', -e.cost], ['lum.planks', -(e.pl || 0)], ['exp', 1]], out: plotsOf(st) - plotsOf(prev) === n ? [] : [`expansion ${i} added ${plotsOf(st) - plotsOf(prev)} plots, table says ${n}`] };
  },
  // new land: the ladder's price by how many parcels were owned; its own trees and rocks join the farm, nothing else moves
  actBuyLand: ({ a, prev, st, args: [id], res }) => {
    const n = (prev.land || []).length, p = a.LAND.find((q) => q.id === id);
    return { delta: [['gold', -a.LAND_COST[n]], ['plots.length', 0], ['deco.length', 0]], out: [
      ...(res.cost === a.LAND_COST[n] && (st.land || []).length === n + 1 && st.land[n] === id ? [] : [`parcel ${id}: cost ${res.cost}, owned ${st.land}`]),
      ...((prev.land || []).includes(id) ? [`parcel ${id} bought twice`] : []),
      ...(!p.by || p.by.some((q) => (prev.land || []).includes(q)) ? [] : [`corner ${id} bought without a neighbour`])] };
  },
  // from storage it is free and only goes down again; else it is bought
  actPlaceBuilding: ({ a, prev, st, args: [k], res }) => (prev.away || {})[k]
    ? { delta: [['gold', 0]], out: res.cost === 0 && !(st.away || {})[k] ? [] : [`${k} still in storage, or paid twice`] }
    : { delta: [['gold', -a.bItem(k).cost]], out: st[k].built && res.cost === a.bItem(k).cost ? [] : [`${k} paid for but not built`] },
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
  actHazel: ({ a, prev, st }) => {
    const rq = prev.carp.req;
    return { delta: [['nails', rq.nails + (prev.hall && prev.hall.done.walt ? a.HALL_NAIL : 0)], ['gold', rq.gold], ['xp', rq.xp]], out: (st.carp.req ? ["Hazel's request still open after it was paid"] : []).concat(st.carp.doneDay === (rq.day || a.dayKey()) ? [] : [`Hazel's request of ${rq.day} counted for ${st.carp.doneDay}`]) };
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
  actSellWood: ({ a, args: [k], res }) => ({ delta: [[`lum.${k}`, -res.n], ['gold', res.n * a.LOG_SELL]] }),
  actBuyAxe: ({ a, prev }) => {
    const nx = a.AXES[prev.lum.axe + 1];
    return { delta: [['gold', -nx.cost], ['lum.logs', -nx.logs], ['lum.axe', 1]] };
  },

  /* ---- Phase 2B ---- */
  actFeedCoop: ({ a, prev, st, res }) => {
    const fed = st.coop.hens.filter((t, i) => t > 0 && !(prev.coop.hens[i] > 0)).length;
    return { delta: [['items.wheat', -fed * a.HEN_FEED]], out: fed === res.n ? [] : [`coop: ${fed} hens started, rule says ${res.n}`] };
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
  /* Cancel one batch: back comes exactly what starting it costs, one batch is gone, and no other batch gets shorter than its own time */
  actProdCancel: ({ a, prev, st, args: [k, e, o, slot], res }) => {
    const tn = a.now(), c = a.batchCost(k, res.item, e, o && prev.deco[at(st, o)]), out = [], delta = [...c.needs.map(([i, n]) => [`items.${i}`, n]), ['gold', c.gold], ['xp', 0]];
    if (!(e > tn)) out.push('a finished batch was cancelled');
    const pen = { coop: ['coop', 'hens'], barn: ['barn', 'cows'], sheep: ['barn', 'sheep'] }[k], di = pen || k === 'mill' || k === 'kitch' ? -1 : at(st, o);
    if (pen || k === 'greenhouse') {
      const L = (s) => (pen ? s[pen[0]][pen[1]] : s.deco[di].s);
      L(st).forEach((x, i) => { if (i === slot ? x : JSON.stringify(x) !== JSON.stringify(L(prev)[i])) out.push(`${k} ${i}: ${i === slot ? 'still working' : 'changed'}`); });
      return { delta, out };
    }
    const q = (s) => (k === 'mill' ? s.mill.q.map((t) => ({ k: 'flour', t })) : k === 'kitch' ? s.kitch.q.map((x) => ({ k: x.r, t: x.e })) : s.deco[di].q);
    const P = q(prev), Q = q(st), n = P.findIndex((x) => x.t === e), len = (L, i) => L[i].t - Math.max(tn, i ? L[i - 1].t : 0);
    const left = P.filter((x, i) => i !== n);
    if (n < 0 || Q.map((x) => x.k).join() !== left.map((x) => x.k).join()) out.push(`${k}: another batch was cancelled`);
    else left.forEach((x, i) => { const j = i < n ? i : i + 1; if (x.t > tn ? len(Q, i) !== len(P, j) : Q[i].t !== x.t) out.push(`${k}: batch ${j} runs ${len(Q, i)} ms, was ${len(P, j)}`); });
    return { delta: [...delta, [k === 'mill' ? 'mill.q.length' : k === 'kitch' ? 'kitch.q.length' : `deco.${di}.q.length`, -1]], out };
  },
  /* The Book: collecting takes exactly what was ready in that building and leaves nothing behind; Make again is one batch of the building's own rule */
  actProdCollect: ({ a, st, args: [k], res }) => ({
    delta: [...res.got.map(([i, n]) => [`items.${i}`, n]), ['xp', res.got.reduce((s, [i, n]) => s + (a.GOODS[i] || a.EXO[i]).xp * n, 0)], ['gold', 0]],
    out: res.got.length && !a.prodState(k).done.length ? [] : [`${k}: goods left behind, or nothing collected`],
  }),
  actRedo: (x) => {
    const { st, args: [k], res } = x, o = st.deco.find((d) => d.k === k), i = res.item;
    const [rule, args, r] = { mill: ['actBake', []], coop: ['actFeedCoop', []], barn: ['actFeedBarn', []], kitch: ['actCook', [i]], greenhouse: ['actGhPlant', [o, i], { ...res, k: i }] }[k] || ['actWsMake', [o, i]];
    return LEDGER[rule]({ ...x, args, res: r || res });
  },
  actCollectEggs: ({ a, prev, st }) => ({ delta: [['items.egg', prev.coop.out], ['xp', a.GOODS.egg.xp * prev.coop.out]], out: st.coop.out ? ['coop tray not emptied (could be collected twice)'] : [] }),
  // after-launch content (04d_packs.js)
  actPenFeed: ({ a, prev, st, args: [o], res }) => {
    const i = at(st, o), n = st.deco[i].pigs.filter((t, j) => t > 0 && !(prev.deco[i].pigs[j] > 0)).length, lost = prev.deco[i].pigs.some((t, j) => t > 0 && st.deco[i].pigs[j] !== t);
    return { delta: [['items.turnip', -n * a.PACK_SET.pigs.feed], ['gold', 0], ['xp', 0]], out: [...(n === res.n ? [] : [`pen: ${n} pigs started, rule says ${res.n}`]), ...(lost ? ['a feed changed a running pig or lost a truffle'] : [])] };
  },
  actPenCollect: ({ a, prev, st, args: [o] }) => {
    const i = at(st, o), n = prev.deco[i].pigs.filter((t) => t > 0 && t <= a.now()).length;
    return { delta: [['items.truffle', n], ['xp', n * a.GOODS.truffle.xp], ['gold', 0]], out: a.penReady(st.deco[i]) ? ['pen not emptied (could be collected twice)'] : [] };
  },
  actSugarMake: ({ a, st, args: [o] }) => ({ delta: [['items.sugarcane', -a.PACK_SET.sugar.take], [`deco.${at(st, o)}.q.length`, 1]] }),
  actSugarCollect: ({ a, prev, st, args: [o] }) => {
    const i = at(st, o), n = prev.deco[i].out || 0;
    return { delta: [['items.sugar', n], ['xp', n * a.GOODS.sugar.xp]], out: st.deco[i].out ? ['sugar pile not emptied (could be collected twice)'] : [] };
  },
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
    const d = a.decoOf(k);
    if (d.lm && !inStore(prev, k)) { // a landmark's site: costs nothing yet, and it takes the price of this moment
      const L = a.LANDMARKS.find((x) => x.id === d.lm), m = st.landmark || {}, was = prev.landmark || {};
      return { delta: [...STILL, ['deco.length', 1]], out: !was.id && m.id === L.id && !m.end && !Object.keys(m.g).length && !(was.done || {})[L.id] && JSON.stringify(m.need) === JSON.stringify(a.lmCost(L)) && !res.cost && !res.planks ? [] : [`${L.id} did not start cleanly`] };
    }
    if (inStore(prev, k)) return { delta: [...STILL, ['deco.length', 1]], out: [...stock(prev, st, k, -1), ...(res.cost || res.planks ? ['a stored piece was paid for again'] : [])] };
    const cost = d.lad ? d.costs[Math.min(ladder(a, prev, d), d.costs.length - 1)] : d.cost; // the price step for the next one
    const p = d.sprk && st.plots.find((x) => x.c === c && x.r === r);
    const out = !d.sprk ? [] : !p ? ['sprinkler placed off the plots'] : p.crop ? ['sprinkler placed but the crop under it is still growing'] : [];
    out.push(...stock(prev, st, k, 0));
    return { delta: d.fest ? [[`festOwn.${k}`, -1], ['deco.length', 1]] : [['gold', -cost], ['lum.planks', -(d.pl || 0)], ['deco.length', 1]], out: out.concat(res.cost === (d.fest ? 0 : cost) ? [] : [`reports ${res.cost} paid, table price ${cost}`]) };
  },
  /* Undo of a placement: a stored piece goes back into storage, a bought one gives back its price */
  actUnplaceDeco: ({ a, prev, st, args: [rc], res }) => {
    const d = a.decoOf(rc.o.k), own = !!rc.from;
    if (rc.start) return { delta: [...STILL, ['deco.length', -1]], out: [...stock(prev, st, d.k, 0), ...(!Object.keys(prev.landmark.g).length && !st.landmark.id ? [] : ['a landmark with gifts in it was taken back'])] };
    return { delta: [['gold', own || d.fest ? 0 : rc.cost], ['lum.planks', own || d.fest ? 0 : d.pl || 0], ['nails', 0], ['xp', 0], ['deco.length', -1]], out: [...stock(prev, st, d.k, own ? 1 : 0), ...(res.gold === rc.cost && (own || d.lad || d.fest || rc.cost === d.cost) ? [] : ['an undone placement paid back another amount'])] };
  },
  /* Dec 21, free placement. Moves and plots never move a resource. Dec 23: what was bought goes into storage and pays nothing; a farm piece refunds exactly what the table says. */
  actMoveDeco: () => ({ delta: [...STILL, ['deco.length', 0], ['plots.length', 0]] }),
  actMoveNat: ({ prev, st }) => ({ delta: [...STILL, ['deco.length', 0], ['plots.length', 0]], out: JSON.stringify(prev.cleared || []) === JSON.stringify(st.cleared || []) ? [] : ['moving scenery cleared something'] }),
  actHallReveal: ({ st }) => ({ delta: [...STILL, ['plots.length', 0], ['deco.length', 0]], out: st.hall && st.hall.cur === 0 && !st.hall.end ? [] : ['the hall did not start at its first room'] }),
  actHallGive: ({ a, prev, st, args: [k, n], res }) => {
    const R = a.HALL[prev.hall.cur], gold = k === 'gold', all = gold ? R.gold : R.goods[k], got = (h) => (gold ? h.g : h.it[k] || 0), out = [];
    if (got(st.hall) !== got(prev.hall) + n || got(st.hall) > all) out.push(`${n} ${k} given to ${R.id}: ${got(prev.hall)} -> ${got(st.hall)} of ${all}`);
    const full = st.hall.g >= R.gold && Object.entries(R.goods).every(([g, m]) => (st.hall.it[g] || 0) >= m);
    if (full !== !!res.full || full !== !!st.hall.end || (full && st.hall.end !== a.now() + R.days * 864e5)) out.push(`${R.id}: building ends ${st.hall.end}, everything given: ${full}`);
    return { delta: [[gold ? 'gold' : `items.${k}`, -n]], out };
  },
  // the finished room pays once: its flag is set and the next room is up
  actHallOpen: ({ a, prev, st }) => {
    const R = a.HALL[prev.hall.cur];
    const last = prev.hall.cur === a.HALL.length - 1; // the last room starts the Grand Reopening and gives the weathervane, once
    return { delta: [['lum.planks', a.HALL_THANKS.planks], ['nails', a.HALL_THANKS.nails], ['gold', 0], ['hall.cur', 1], [`festOwn.${a.HALL_GIFT}`, last ? 1 : 0]], out: last !== (st.hall.fest === a.now() + a.HALL_FEST) ? ['the Grand Reopening did not start with the last room'] : !prev.hall.done[R.id] && st.hall.done[R.id] && !st.hall.end && prev.hall.end <= a.now() ? [] : [`${R.id} opened out of turn`] };
  },
  // town landmarks: gifts go to the one being built, the last one starts the clock, once; welcoming it pays nothing
  actLandmarkGive: ({ a, prev, st, args: [k, n], res }) => {
    const p = prev.landmark, m = st.landmark, L = a.LANDMARKS.find((x) => x.id === p.id), out = [];
    if ((m.g[k] || 0) !== (p.g[k] || 0) + n || m.g[k] > p.need[k]) out.push(`${n} ${k} given to ${p.id}: ${p.g[k] || 0} -> ${m.g[k]} of ${p.need[k]}`);
    if (JSON.stringify(m.need) !== JSON.stringify(p.need)) out.push(`${p.id}: its price changed`);
    const full = Object.entries(m.need).every(([g, x]) => m.g[g] === x);
    if (full !== !!res.full || m.end !== (full ? a.now() + L.days * 864e5 : 0)) out.push(`${p.id}: building ends ${m.end}, everything given: ${full}`);
    return { delta: [...STILL.filter(([f]) => f !== ({ gold: 'gold', planks: 'lum.planks', nails: 'nails' })[k]), [({ gold: 'gold', planks: 'lum.planks', nails: 'nails' })[k] || `items.${k}`, -n], ['deco.length', 0]], out };
  },
  actLandmarkDone: ({ a, prev, st }) => ({ delta: [...STILL, ['deco.length', 0]], out: prev.landmark.end && prev.landmark.end <= a.now() && !(prev.landmark.done || {})[prev.landmark.id] && st.landmark.done[prev.landmark.id] === a.now() && st.landmark.since === a.now() && !st.landmark.id ? [] : ['a landmark was welcomed out of turn'] }),
  actLandmarkTold: () => ({ delta: [...STILL, ['deco.length', 0]] }),
  actLandmarkOpen: ({ prev, st, res }) => {
    const was = { id: null, need: null, g: {}, end: 0, done: {}, ...prev.landmark, open: res.id }, now = st.landmark;
    const off = [...new Set([...Object.keys(was), ...Object.keys(now)])].filter((k) => JSON.stringify(was[k]) !== JSON.stringify(now[k]));
    return { delta: [...STILL, ['deco.length', 0]], out: off.map((k) => `remembering a landmark changed ${k}`) };
  },
  // the Harvest Drive: a tier is paid once a week, in order; the extra step pays decor-only tokens, which never buy materials
  actDriveGive: ({ a, prev, st, args: [i], res }) => {
    const p = prev.hall.drive || {}, d = st.hall.drive, was = p.wk === a.weekKey() ? p.n : 0, R = a.DRIVE[i];
    return { delta: [['gold', -R.gold], ['hall.drive.tok', R.tok], ['hall.drive.dtok', 0], ['nails', 0], ['lum.planks', 0]], out: was === i && d.n === i + 1 && d.wk === a.weekKey() && res.tok === R.tok ? [] : [`tier ${i} paid with ${was} given this week`] };
  },
  actDriveExtra: ({ a, prev, st }) => ({ delta: [['gold', -a.DRIVE_EXTRA], ['hall.drive.tok', 0], ['hall.drive.dtok', 1], ['nails', 0], ['lum.planks', 0]], out: prev.hall.drive.wk === a.weekKey() && prev.hall.drive.n === a.DRIVE.length && st.hall.drive.n === prev.hall.drive.n ? [] : ['extra step before all tiers were given'] }),
  actDriveBuy: ({ a, prev, args: [k] }) => {
    const mat = a.DRIVE_MAT[k], cost = mat ? 1 : a.DRIVE_DECO[k], dt = mat ? 0 : Math.min(cost, prev.hall.drive.dtok);
    return { delta: [['gold', 0], ['hall.drive.tok', -(cost - dt)], ['hall.drive.dtok', -dt], ['nails', k === 'nails' ? mat : 0], ['lum.planks', k === 'planks' ? mat : 0], ...(mat ? [] : [[`festOwn.${k}`, 1]])] };
  },
  actCafeSell: ({ a, prev, st, res }) => {
    const sold = (s) => (s.town && s.town.cafeDay === a.dayKey() ? s.town.cafeN || 0 : 0);
    return { delta: [[`items.${res.k}`, -res.n], ['gold', res.n * Math.round(a.GOODS[res.k].sell * a.CAFE_SPEC)]], out: res.k === a.cafeSpec() && sold(st) === sold(prev) + res.n && sold(st) <= a.CAFE_SPEC_MAX ? [] : [`cafe sold ${sold(prev)} -> ${sold(st)} ${res.k} today`] };
  },
  actMeetMayor: ({ st }) => ({ delta: STILL, out: st.mayor && st.mayor.met ? [] : ['the Mayor was greeted but would ask again'] }),
  actMoveBuilding: ({ st, args: [k], res }) => ({ delta: STILL, out: st.bpos && st.bpos[k] && st.bpos[k][0] === res.x && st.bpos[k][1] === res.y ? [] : [`${k} moved but its spot was not saved`] }),
  actMovePlot: ({ prev, st }) => ({ delta: [...STILL, ['plots.length', 0], ['plotStock', 0]], out: growing(prev) === growing(st) ? [] : ['a moved plot lost or changed its crop, water or timer'] }),
  actStorePlot: ({ prev, st }) => bagged(prev, st, 1),
  /* Dec 22, a whole group at once: a move moves nothing else, a removal refunds what its pieces would one by one, an undo takes that back. */
  actMoveMany: ({ prev, st, args: [list], res }) => ({ delta: [...STILL, ['plots.length', 0], ['deco.length', 0], ['plotStock', 0]], out: res.n !== list.length ? [`${res.n} of ${list.length} pieces moved`] : list[0].k === 'sprinkler' || growing(prev) === growing(st) ? [] : ['a moved group lost or changed a crop'] }),
  actRemoveMany: ({ a, prev, st, res }) => (res.plots ? bagged(prev, st, res.n) : taken(a, prev, st, res.rcs)),
  actRestoreMany: ({ a, prev, st, args: [rc] }) => (rc.plots ? bagged(prev, st, -rc.n) : taken(a, st, prev, rc.rcs, 1)),
  /* a drag that lays many: stored ones first, the rest at their one price; plots from what was put away */
  actPaint: ({ a, prev, st, args: [k], res }) => {
    const plot = k === 'plot', own = Math.min(res.n, plot ? (prev.bag || []).length : inStore(prev, k)), out = plot ? [] : stock(prev, st, k, -own);
    if (plot && (prev.bag || []).length - (st.bag || []).length !== own) out.push('the stored plots did not go down first');
    if (plot && allPlots(prev) !== allPlots(st)) out.push('a plot changed what grows on it');
    if (res.gold !== (plot ? 0 : (res.n - own) * a.decoOf(k).cost)) out.push(`${res.n} x ${k}, ${own} of them stored, cost ${res.gold}`);
    return { delta: [...STILL.slice(1), ['gold', -res.gold], ['deco.length', plot ? 0 : res.n], ['plots.length', plot ? res.n : 0], ['plotStock', plot ? own - res.n : 0]], out };
  },
  actUnpaint: ({ prev, st, args: [rc], res }) => {
    const plot = rc.k === 'plot', own = rc.rcs.filter((x) => x.from).length;
    return { delta: [...STILL.slice(1), ['gold', res.gold], ['deco.length', plot ? 0 : -res.n], ['plots.length', plot ? -res.n : 0], ['plotStock', plot ? res.n - own : 0]], out: [...(plot ? [] : stock(prev, st, rc.k, own)), ...(res.gold === rc.gold ? [] : ['a stroke paid back another amount'])] };
  },
  /* storage for buildings, everything of one sort, Put back and the way out of Build mode (Dec 23): nothing is paid, nothing is lost, every crop and timer stays as it is */
  actStoreBuilding: ({ prev, st, args: [k] }) => ({ delta: STILL, out: awayN(st) === awayN(prev) + 1 && st.away[k] && work(prev) === work(st) ? [] : [`${k} is not in storage, or changed`] }),
  actUnplaceBuilding: ({ prev, st }) => ({ delta: STILL, out: awayN(st) === awayN(prev) + 1 && work(prev) === work(st) ? [] : ['the building is not back in storage, or changed'] }),
  actBuildDone: ({ prev, st }) => ({ delta: STILL, out: work(prev) === work(st) ? [] : ['closing Build mode changed something'] }),
  actRemoveType: ({ a, prev, st, args: [t] }) => ({ delta: STILL, out: [...same(a, prev, st), ...(t === 'all' && (st.deco.length || st.plots.length) ? ['not everything was taken away'] : [])] }),
  actPutBack: ({ a, prev, st, res }) => ({ delta: STILL, out: [...same(a, prev, st), ...(res.left ? [`${res.left} pieces found no place`] : [])] }),
  actLayBack: ({ a, prev, st }) => ({ delta: STILL, out: same(a, prev, st) }),
  actPlacePlot: ({ prev, st, res }) => (res.from ? bagged(prev, st, -1) : { delta: [...STILL, ['plots.length', 1], ['plotStock', -1]], out: allPlots(prev) === allPlots(st) ? [] : ['a plot changed what grows on it'] }),
  actUnplacePlot: ({ prev, st, args: [rc] }) => (rc.from ? bagged(prev, st, 1) : { delta: [...STILL, ['plots.length', -1], ['plotStock', 1]] }),
  actSprinkle: ({ prev, st, res }) => {
    const wet = (s) => s.plots.filter((p) => p.crop && p.w).length;
    return { delta: STILL, out: wet(st) - wet(prev) === res.plots.length ? [] : [`sprinklers watered ${wet(st) - wet(prev)} plots, the action says ${res.plots.length}`] };
  },
  // a landmark's site with nothing given is taken back instead of stored: the landmark is on offer again
  actRemoveDeco: ({ a, prev, st, res }) => (!res.need ? taken(a, prev, st, [res]) : { delta: [...STILL, ['deco.length', -1]], out: [...stock(prev, st, res.o.k, 0), ...(!Object.keys(prev.landmark.g).length && !prev.landmark.end && !st.landmark.id ? [] : ['a landmark with gifts in it was taken back'])] }),
  actRestoreDeco: ({ a, prev, st, args: [rc] }) => (!rc.need ? taken(a, st, prev, [rc], 1) : { delta: [...STILL, ['deco.length', 1]], out: [...stock(prev, st, rc.o.k, 0), ...(!prev.landmark.id && st.landmark.id === rc.d.lm && !Object.keys(st.landmark.g).length ? [] : ['a site came back wrong'])] }),
  actUpgrade: ({ a, prev, st, args: [k, o] }) => {
    let path, T, x0;
    if (k === 'deco') {
      const i = st.deco.findIndex((x) => x.k === o.k && x.c === o.c && x.r === o.r);
      path = `deco.${i}.lv`; x0 = prev.deco[i]; T = a.decoOf(o.k).up || (o.k === 'greenhouse' ? a.GH_UP : a.WS_UP);
    } else { path = `${k}.lv`; x0 = prev[k]; T = { mill: a.MILL_UP, coop: a.COOP_UP, barn: a.BARN_UP, kitch: a.KITCH_UP }[k]; }
    const nx = T[(x0.lv || 0) + 1];
    const out = [];
    if (k === 'deco' && nx.pigs) { const x1 = st.deco.find((x) => x.k === o.k); if (x1.pigs.length !== nx.pigs || x0.pigs.some((t, i) => x1.pigs[i] !== t)) out.push(`pen has ${x1.pigs.length} pigs, table says ${nx.pigs}, or a running one changed`); }
    if (k === 'coop' && st.coop.hens.length !== Math.max(prev.coop.hens.length, nx.hens)) out.push(`coop has ${st.coop.hens.length} hen spots, table says ${nx.hens}`);
    if (k === 'barn' && st.barn.cows.length !== Math.max(prev.barn.cows.length, nx.cows)) out.push(`barn has ${st.barn.cows.length} cow spots, table says ${nx.cows}`);
    if (k === 'barn' && !!st.barn.sheep !== !!prev.barn.sheep) out.push('a barn upgrade gave or took the whole flock');
    if (k === 'barn' && prev.barn.sheep && (st.barn.sheep.length !== nx.sheep || prev.barn.sheep.some((t, i) => st.barn.sheep[i] !== t))) out.push(`barn has ${st.barn.sheep.length} sheep, table says ${nx.sheep}, or a running one changed`);
    return { delta: [['gold', -(nx.gold || 0)], ['lum.planks', -(nx.planks || 0)], ['nails', -(nx.nails || 0)], [path, 1]], out };
  },
  actUpgradeHome: ({ a, prev }) => {
    const nx = a.HOME_TIERS[((prev.home && prev.home.tier) || 0) + 1];
    return { delta: [['lum.planks', -(nx.pl || 0)], ['nails', -(nx.nl || 0)], ['gold', nx.gold], ['xp', nx.xp], ['home.tier', 1]] };
  },
  actBuyNail: ({ a, prev, st, res }) => {
    const before = prev.shop.day === a.dayKey() ? prev.smith.bought : 0; // a new day resets the count first (shopDaily)
    const cost = a.NAIL_PRICES[before], out = [];
    if (st.smith.bought !== before + 1 || st.smith.bought > a.NAIL_DAY) out.push(`nails bought today ${st.smith.bought} (cap ${a.NAIL_DAY})`);
    if (res.gold !== cost) out.push(`reports ${res.gold} gold paid, nail ${before + 1} of the day costs ${cost}`);
    return { delta: [['gold', -cost], ['nails', 1]], out };
  },
  actBuyPouch: ({ a, prev, st }) => {
    const wk = a.weekKey(), n = prev.shop.pw && prev.shop.pw.wk === wk ? prev.shop.pw.n : 0, p = st.shop.pw;
    return { delta: [['nails', a.PRODUCTS.nails.n], ['gold', 0]], out: p && p.wk === wk && p.n === n + 1 && p.n <= a.POUCH_WEEK ? [] : [`pouch ${n + 1} of week ${wk} left ${JSON.stringify(p)}`] };
  },
  /* the app's real store: paid for already, so the cap does not refuse it; the count of the week never passes the cap, and one receipt gives once */
  actPaidPouch: ({ a, prev, st, args: [tx] }) => {
    const wk = a.weekKey(), n = prev.shop.pw && prev.shop.pw.wk === wk ? prev.shop.pw.n : 0, p = st.shop.pw, had = prev.shop.tx || [];
    return { delta: [['nails', a.PRODUCTS.nails.n], ['gold', 0]], out: !had.includes(tx) && st.shop.tx.includes(tx) && p.wk === wk && p.n === Math.min(a.POUCH_WEEK, n + 1) ? [] : [`receipt ${tx}: pouches ${n} -> ${JSON.stringify(p)}, receipts ${JSON.stringify(st.shop.tx)}`] };
  },
  actNailAd: ({ a, prev, st }) => ({ delta: [['nails', a.NAIL_AD], ['gold', 0]], out: prev.shop.nailAd !== a.dayKey() && st.shop.nailAd === a.dayKey() ? [] : [`nail ad on ${a.dayKey()}: ${prev.shop.nailAd} -> ${st.shop.nailAd}`] }),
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
  /* The stocked farm pond: tokens for one more kind, once, and only for a kind already caught. Choosing which fish swim costs nothing. */
  actStockFish: ({ a, prev, st, args: [k], res }) => {
    const c = a.POND_COST[a.FISH[k].r], had = (prev.pondFish || {}).unlocked || {}, now = st.pondFish.unlocked;
    const out = res.tok === c ? [] : [`stocking ${k} paid ${res.tok} tokens, table says ${c}`];
    if (had[k] || !(num(prev, `fish.log.${k}`) > 0)) out.push(`${k} stocked twice or before it was caught`);
    if (!now[k] || Object.keys(now).length !== Object.keys(had).length + 1) out.push(`stocking ${k} changed other fish`);
    return { delta: [...STILL, ['fish.tok', -c], [`fish.bag.${k}`, 0]], out };
  },
  /* A mounted fish: tokens for one more piece of decor, only for a kind already caught */
  actBuyMount: ({ a, prev, args: [k], res }) => {
    const c = a.MOUNT_COST[a.FISH[k].r];
    return { delta: [...STILL, ['fish.tok', -c], [`festOwn.mount_${k}`, 1], [`fish.bag.${k}`, 0], ['deco.length', 0]], out: [...(res.tok === c ? [] : [`mounting ${k} paid ${res.tok} tokens, table says ${c}`]), ...(num(prev, `fish.log.${k}`) > 0 ? [] : [`${k} mounted before it was caught`])] };
  },
  /* A Tackle Box look: tokens once, then changed for free */
  actBuyTackle: ({ a, prev, st, args: [k], res }) => {
    const c = a.TACKLE[k].cost, had = (prev.tackle || {}).own || {}, now = st.tackle.own;
    const out = res.tok === c ? [] : [`${k} paid ${res.tok} tokens, table says ${c}`];
    if (had[k] || !now[k] || Object.keys(now).length !== Object.keys(had).length + 1) out.push(`${k} was bought twice, or changed other looks`);
    return { delta: [...STILL, ['fish.tok', -c], ['fish.rod', 0], ['fish.bait', 0]], out };
  },
  actWearTackle: ({ prev, st }) => ({ delta: [...STILL, ['fish.tok', 0]], out: JSON.stringify(prev.tackle.own) === JSON.stringify(st.tackle.own) ? [] : ['changing a look changed what is owned'] }),
  actPondMode: () => ({ delta: [...STILL, ['fish.tok', 0]] }),
  actPondPick: () => ({ delta: [...STILL, ['fish.tok', 0]] }),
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
    const no = a.boardNo(b), was = p && a.boardNo(p); // today's second request, only once the hall is whole; 0 = left over from an earlier day
    if (no > 1 && (no > a.BOARD_MAX || !a.hallWhole() || (fresh && (!p || p.day !== a.dayKey() || was !== no - 1)))) out.push(`Town Board request ${no} out of turn`);
    if (!no && (!a.hallWhole() || p.day === a.dayKey())) out.push("today's Town Board request counted as an earlier day's");
    if (fresh && p && p.done && p.day === a.dayKey() && no === 1 && was !== 0) out.push('finished Town Board request taken again on the same day');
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
  /* Phase 3B: festival giving, the pet, Mabel's commission */
  actFestGive: ({ a, prev, st, args: [k], res }) => {
    const p = prev.fest && prev.fest.id === st.fest.id ? prev.fest : { n: 0, got: 0 }; // a new festival starts its tally at 0
    const out = [], d = [[`items.${k}`, -res.n], ['gold', 0], ['xp', 0]];
    if (res.pts !== res.n * (a.inSeason(k) ? 2 : 1)) out.push(`festival gave ${res.pts} points for ${res.n} ${k}`);
    if (st.fest.n !== p.n + res.pts) out.push(`festival tally ${st.fest.n}, expected ${p.n + res.pts}`);
    const got = a.FEST_TIERS.filter((t) => st.fest.n >= t).length;
    if (st.fest.got !== got) out.push(`festival prizes paid ${st.fest.got}, tally earns ${got}`);
    if (res.prizes.length !== got - p.got) out.push(`festival paid ${res.prizes.length} prizes, ${got - p.got} tiers crossed (a prize paid twice or skipped)`);
    for (let i = p.got; i < got; i++) {
      const R = a.festReward(i);
      d.push(['gold', R.gold || 0], ['xp', R.xp || 0]);
      if (R.deco) d.push(['stats.festival', 1], [`festOwn.${R.deco}`, 1]);
    }
    return { delta: d, out };
  },
  actPetAdopt: ({ prev }) => ({ delta: [['pet.mats.scale', 1], ['pet.has', 1]], out: prev.pet && prev.pet.has ? ['pet adopted twice'] : [] }),
  // looks and name only: everything else about the pet is as it was
  actPetSwitch: ({ prev, st }) => {
    const rest = (p) => JSON.stringify({ ...p, kind: 0, name: 0 });
    return { delta: [], out: rest(prev.pet) === rest(st.pet) ? [] : ['changing the pet touched more than its look and name'] };
  },
  actPetLevel: ({ a, prev, st }) => {
    const c = a.PET_COST[prev.pet.lv + 1];
    return { delta: [['pet.lv', 1], ...a.PET_MK.map((k) => [`pet.mats.${k}`, -(c[k] || 0)])], out: st.pet.slots[st.pet.lv - 1] ? [] : ['pet level opened no slot'] };
  },
  actPetReroll: ({ a, prev, st, res }) => {
    const out = [];
    for (let i = 0; i < prev.pet.lv; i++) if (prev.pet.lock[i] && prev.pet.slots[i] && JSON.stringify(prev.pet.slots[i]) !== JSON.stringify(st.pet.slots[i])) out.push(`locked pet slot ${i} changed on a reroll`);
    if (res.gold !== a.petRerollCost()) out.push(`reroll paid ${res.gold}, price ${a.petRerollCost()}`);
    return { delta: [['gold', -a.petRerollCost()], ['pet.rolls', 1]], out };
  },
  actPetDig: ({ st, res }) => {
    const L = st.level, out = st.pet.dig.done ? [] : ['dig spot not used up (could be dug twice)'];
    if (res.g != null && res.g !== 40 + 15 * L) out.push(`dig gold ${res.g}`);
    if (res.xp != null && res.xp !== 30 + 5 * L) out.push(`dig XP ${res.xp}`);
    const d = res.g ? [['gold', res.g]] : res.sd ? [[`seeds.${res.sd}`, res.n]] : res.it ? [[`items.${res.it}`, 1]] : [['xp', res.xp]];
    return { delta: d, out };
  },
  actCommission: ({ a, prev, st, res }) => {
    const rw = a.commReward(res.list), out = st.town.comm === a.dayKey() ? [] : ['commission not marked done today (could be paid twice)'];
    if (res.gold !== rw.gold || res.xp !== rw.xp) out.push(`commission paid ${res.gold} gold ${res.xp} XP, table says ${rw.gold} / ${rw.xp}`);
    if (JSON.stringify(res.list) !== JSON.stringify(a.commList())) out.push("delivered list is not today's commission");
    if (prev.town && prev.town.comm === a.dayKey()) out.push('commission delivered twice today');
    return { delta: [...res.list.map(({ k, n }) => [`items.${k}`, -n]), ['gold', rw.gold], ['xp', rw.xp], ['pet.mats.scale', prev.pet && prev.pet.has ? 1 : 0]], out };
  },
  // Pete: the bundle's price (pedCost, with its discount) for n of the crop; sold out = he leaves now, his gap kept
  actPedBuy: ({ a, prev, st, res, args: [i, n, d] }) => {
    const k = prev.ped.items[i].k, c = a.pedCost(k, n, d), out = [];
    if (res.cost !== c) out.push(`Peddler charged ${res.cost} for ${n} ${k}, price ${c}`);
    if (st.ped.items[i].n !== prev.ped.items[i].n + n) out.push(`Peddler's count for ${k} moved ${prev.ped.items[i].n} -> ${st.ped.items[i].n}, bought ${n}`);
    if (res.left && !(st.ped.t1 <= prev.ped.t1)) out.push('Peddler sold out but did not leave');
    return { delta: [['gold', -c], [`items.${k}`, n]], out };
  },
  /* Phase 3C: honey, fruit, compost, greenhouse, sheep */
  actCollectHoney: ({ a, prev, st, args: [o], res }) => {
    const i = at(st, o), n = prev.deco[i].h;
    return { delta: [['items.honey', n], ['xp', a.GOODS.honey.xp * n], ['gold', 0]], out: (res.n === n ? [] : [`hive held ${n}, paid ${res.n}`]).concat(st.deco[i].h === 0 && st.deco[i].t === a.now() ? [] : ['hive not emptied (honey could be collected twice)']) };
  },
  actPickFruit: ({ a, prev, st, args: [o], res }) => {
    const i = at(st, o), k = a.decoOf(o.k).fruit, p = prev.deco[i], out = [];
    if (a.now() - Math.max(p.f, p.p + a.FT_FULL) < a.FT_MS) out.push('fruit picked before it was ready');
    if (st.deco[i].f !== a.now()) out.push('tree did not start its next fruit (could be picked twice)');
    if (res.k !== k || res.n !== a.FT_N) out.push(`tree gave ${res.n} ${res.k}`);
    return { delta: [[`items.${k}`, a.FT_N], ['xp', a.GOODS[k].xp * a.FT_N], ['gold', 0]], out };
  },
  actCompostAdd: ({ a, prev, st, args: [o, k], res }) => {
    const i = at(st, o), had = prev.deco[i].cm || 0, n = Math.min(a.COMP_TAP, a.COMP_NEED - had, prev.items[k] || 0);
    const out = st.deco[i].cm === had + n && res.n === n ? [] : [`compost bin ${had} -> ${st.deco[i].cm}, expected +${n}`];
    if (st.deco[i].cm >= a.COMP_NEED && !(st.deco[i].ct > 0)) out.push('full compost bin has no ready time');
    return { delta: [[`items.${k}`, -n], ['gold', 0], ['xp', 0]], out };
  },
  // pays nothing: only plot timers move, each growing crop to COMP_CUT of the time it had left
  actCompostSpread: ({ a, prev, st, args: [o], res }) => {
    const i = at(st, o), out = [], left = (p, w) => (w ? p.t : a.now()) + a.CROPS[p.crop].grow * 1000 * a.growMul(p.crop) - a.now();
    if (st.deco[i].cm !== 0 || st.deco[i].ct !== 0) out.push('compost bin not emptied (could be spread twice)');
    let n = 0;
    prev.plots.forEach((p, j) => {
      if (!p.crop || p.f) return;
      const q = st.plots[j], l0 = left(p, p.w), l1 = left(q, q.w);
      if (l0 > 0) n++;
      if (q.crop !== p.crop || !q.w || Math.abs(l1 - (l0 > 0 ? l0 * (1 - a.COMP_CUT) : l0)) > 1) out.push(`plot ${j}: ${Math.round(l0)} ms left became ${Math.round(l1)}`);
    });
    if (n !== res.n) out.push(`compost helped ${n} plots, the action says ${res.n}`);
    return { delta: [['gold', 0], ['xp', 0], ['stats.compost', 1]], out };
  },
  actGhPlant: ({ a, prev, st, args: [o, k], res }) => {
    const i = at(st, o), beds = (s) => (s.deco[i].s || []).filter(Boolean).length;
    return { delta: [['gold', -a.EXO[k].seed], ['xp', 0]], out: beds(st) === beds(prev) + 1 && res.spent === a.EXO[k].seed ? [] : [`greenhouse beds ${beds(prev)} -> ${beds(st)}, paid ${res.spent}`] };
  },
  actGhCollect: ({ a, prev, st, args: [o], res }) => {
    const i = at(st, o), P = prev.deco[i], y = a.GH_UP[P.lv || 0].y, out = [], per = {};
    let xp = 0, j = 0;
    (P.s || []).forEach((x, b) => {
      if (!a.ghIsReady(x)) { if (JSON.stringify(x) !== JSON.stringify(st.deco[i].s[b])) out.push(`growing bed ${b} changed`); return; }
      const [k, n] = res.got[j++] || [];
      if (k !== x.k || !(n === y || n === y + 1)) out.push(`bed ${b} of ${x.k} gave ${n} ${k}, table says ${y}`);
      if (st.deco[i].s[b]) out.push(`bed ${b} not emptied (could be collected twice)`);
      per[k] = (per[k] || 0) + n; xp += a.EXO[x.k].xp * n;
    });
    if (j !== res.got.length) out.push(`${res.got.length} beds paid, ${j} were ripe`);
    return { delta: [...Object.entries(per).map(([k, n]) => [`items.${k}`, n]), ['xp', xp], ['gold', 0]], out };
  },
  actBuySheep: ({ a, prev, st }) => ({
    delta: [['gold', -a.SHEEP_COST.gold], ['lum.planks', -a.SHEEP_COST.planks], ['nails', -a.SHEEP_COST.nails]],
    out: !prev.barn.sheep && st.barn.sheep.length === a.BARN_UP[prev.barn.lv || 0].sheep ? [] : ['sheep bought twice, or the wrong number moved in'],
  }),
  /* Phase 3D: the Market Wagon, the mine and its picks, the Jeweler, the Museum */
  actWagFill: ({ a, prev, st, args: [i], res }) => {
    const c = prev.wagon.cr[i], pay = a.wagPay(c), out = [];
    if (res.gold !== pay) out.push(`crate paid ${res.gold}, price ${pay}`);
    if (c.done || !st.wagon.cr[i].done) out.push('crate not marked packed (could be paid twice)');
    return { delta: [[`items.${c.k}`, -c.n], ['gold', pay], ['xp', res.xp]], out: out.concat(res.xp === Math.round(a.wagFull(c) / 20) ? [] : [`crate gave ${res.xp} XP`]) };
  },
  actWagSwap: ({ prev, st, args: [i] }) => {
    const c0 = prev.wagon.cr, c1 = st.wagon.cr, out = [];
    if (c0[i].done || c0[i].sw || !c1[i].sw || c1[i].done) out.push('a packed or already swapped crate was swapped');
    if (c0.some((c, j) => j !== i && JSON.stringify(c) !== JSON.stringify(c1[j]))) out.push('swapping one crate changed another');
    return { delta: [['gold', 0], ['xp', 0]], out };
  },
  actWagSend: ({ a, prev, st, res }) => {
    const w = prev.wagon, bonus = Math.round(w.cr.reduce((n, c) => n + a.wagPay(c), 0) * 0.5), out = [];
    const planks = w.pd === a.dayKey() ? 0 : a.WAG_PLANKS; // once a day
    if (!w.cr.every((c) => c.done)) out.push('wagon sent with an unpacked crate');
    if (st.wagon.pd !== a.dayKey()) out.push("today's market trip not marked (planks and new crates could come twice)");
    if (st.wagon.cr) out.push('wagon still here after it was sent (could be paid twice)');
    if (!a.CROPS[res.seed] || a.CROPS[res.seed].unlock > st.level) out.push(`wagon brought ${res.seed} seeds`);
    if (res.xp !== 40 + 5 * prev.level) out.push(`wagon gave ${res.xp} XP`);
    return { delta: [['gold', bonus], ['lum.planks', planks], ['xp', res.xp], [`seeds.${res.seed}`, a.WAG_SEEDS], ['wagon.n', 1]], out };
  },
  actMineHit: ({ a, prev, res }) => {
    const first = !(prev.mine.hits > 0);
    return { delta: [['mine.en', first ? -a.MEN_COST : 0], ['mine.hits', 1], ['gold', 0], ['xp', 0]], out: res.broke === (prev.mine.hits + 1 >= a.PICKS[prev.mine.pick].hits) ? [] : ['rock broke on the wrong swing'] };
  },
  actMineBreak: ({ a, prev, st, res }) => {
    const k = prev.mine.rock, d = dropOf(a, k), out = [];
    if (st.mine.rock || st.mine.hits) out.push('rock still there after it broke (could be broken twice)');
    if (prev.mine.hits < a.PICKS[prev.mine.pick].hits) out.push('rock broke before enough swings');
    if (res.xp !== d.xp || (res.gold || 0) !== (d.gold || 0)) out.push(`${k} rock gave ${res.gold || 0} gold ${res.xp} XP, table says ${d.gold || 0} / ${d.xp}`);
    if (k === 'gem' ? !a.GEMS.some(([g_]) => g_ === res.item) || res.n !== 1 : res.item !== d.item || (d.item && res.n !== d.n && res.n !== d.n + 1)) out.push(`${k} rock gave ${res.n} ${res.item}`);
    return { delta: [['gold', d.gold || 0], ['xp', d.xp], ['mine.tot', 1], ['mine.en', 0], ...a.ORES.map((o) => [`items.${o}`, o === res.item ? res.n : 0])], out };
  },
  actBuyMineUp: ({ a, prev, args: [k], res }) => {
    const lv = ((prev.mine && prev.mine[k]) || 0) + 1;
    return { delta: [...Object.entries(a.MINE_UP[k].cost(lv)).map(([i, n]) => [i === 'gold' ? 'gold' : `items.${i}`, -n]), [`mine.${k}`, 1], ['mine.en', prev.mine ? 0 : a.EN_FIRST], ['xp', 0]], out: res.lv === lv ? [] : [`${k} went to level ${res.lv}, not ${lv}`] };
  },
  actMineRefill: ({ a, prev, st }) => {
    const mx = a.menMax(), e0 = prev.mine ? prev.mine.en : a.EN_FIRST, out = st.mine.adUsed && st.mine.day === a.dayKey() ? [] : ['mine refill not marked used today (could be taken twice)'];
    if (Math.abs(st.mine.en - Math.min(mx, e0 + a.MAD_EN)) > EPS) out.push(`mine refill took energy ${e0} -> ${st.mine.en}`);
    return { delta: [['gold', 0], ['xp', 0]], out };
  },
  actJewelMake: ({ a, prev, st, args: [t, g_], res }) => {
    const T = a.JW_T[t], out = badPiece(a, res.piece, g_) ? [`Jeweler made ${JSON.stringify(res.piece)}`] : [], e0 = (prev.jewel && prev.jewel.eq) || {};
    for (const k of Object.keys(e0)) if (k !== t && JSON.stringify(e0[k]) !== JSON.stringify(st.jewel.eq[k])) out.push(`making a ${t} changed the ${k}`);
    return { delta: [[`items.${a.JW_G[g_]}`, -T.gems], ['items.ore_gold', -T.ore], ['gold', -T.gold], ['xp', 0]], out };
  },
  actJewelReroll: ({ a, prev, args: [t], res }) => {
    const p = prev.jewel.eq[t], out = badPiece(a, res.piece, p.g) ? [`Jeweler rolled ${JSON.stringify(res.piece)}`] : [];
    if (res.piece && res.piece.k === p.k) out.push('a reroll kept the same bonus');
    return { delta: [[`items.${a.JW_G[p.g]}`, -1], ['gold', 0], ['xp', 0]], out };
  },
  actPlaceTrophy: ({ prev, st, args: [id] }) => ({ delta: [['gold', 0], ['xp', 0], [`museum.got.${id}`, 1]], out: !num(prev, `museum.got.${id}`) && st.museum.got[id] === 1 ? [] : ['trophy placed twice'] }),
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
