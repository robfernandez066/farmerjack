'use strict';
/* Invariant checks. Every limit is read from the game's own tables through `api` (unlock levels, stamina caps,
   XP table), never re-typed here, so the checks follow balance changes automatically.

   Two kinds:
   - state checks:      look at one state            check(ctx)            ctx = {api, st}
   - transition checks: compare the state before and after a step   check(ctx) ctx = {api, st, prev, step}
     step = {kind:'time'} for passive time, or {kind:'action', label, result} for a player action.
   Each check returns a list of messages (empty = fine). Add new checks to STATE or TRANSITION.

   KNOWN LIMITS (Phase 0; to be expanded in Phase 1 with explicit action results and transaction records):
   - spend-within-means only sees the net change of gold, planks and nails across one step. It cannot tell an
     overcharge from a correct charge, catch a purchase that cost the wrong item, or see spends that a same-step
     reward hides. Phase 1 actions return {ok, spent, gained}, and checks compare those with the costs in the tables.
   - no-duplicate-rewards only sees claim flags going back to unclaimed (quests, quest chest, achievement tiers,
     journal tiers, daily gift count). It cannot see the same reward paid twice while the flag stays set, or rewards
     with no flag at all (orders, Hazel's request, festival prizes). Phase 1 records each payout with its source and
     checks that each claimable source pays once. */

const { leafDiff } = require('./diff');
const { checkLedger } = require('./ledger');
const EPS = 1e-6;

/* Save fields that are bookkeeping, not gameplay. The game rewrites them on its own (12_boot.js stores `seen`, the
   last-seen time for the welcome-back recap, every 5 seconds), so a refused action may touch them. Anything else
   changing on a refused action is an unauthorised gameplay change. Keep this list short and justified. */
const METADATA_PATHS = ['seen', 'tatIn', 'bpos.tatters', 'larkIn', 'bpos.lark', 'heard', 'song', 'viviIn', 'bpos.easel']; // all but the first: Tatters, Lark and Vivi turn up by themselves on the open farm (09c_tatters.js, 09d_lark.js, 09g_vivi.js), only for show
const isMetadata = (path) => METADATA_PATHS.some((m) => path === m || path.startsWith(m + '.'));

/* Daily rollover: the first time a panel opens on a new ET day, shopDaily/fishDaily/lumDaily (03_state.js) stamp the
   day and reset that day's ad/speed-up/purchase counters. That is the day starting, not the refused action spending
   anything, so on a refused action these fields are allowed to change, but only together with their own day stamp. */
const DAILY_ROLLOVER = {
  'shop.day': ['shop.ads', 'shop.spd', 'smith.bought'],
  'fish.day': ['fish.adUsed'],
  'lum.day': ['lum.adUsed'],
  // Phase 3A: the town's day (townSt) clears today's shop purchases and sales; the well and the board roll their own day
  'town.day': ['town.bought', 'town.sold'],
  'town.wish': ['town.wishN'],
  'town.board.day': ['town.board'],
  'town.board.no': ['town.board'], // the next request of the day (after the Grand Reopening) is written when the board is read
  'mine.day': ['mine.adUsed'], // mineDaily (Phase 3D)
};
/* Lazy initialisation: a missing map/list created empty the first time code reads it (e.g. jb() creating fish.jc).
   It holds nothing yet, so it is not a gameplay change. */
const isLazyInit = (d) => d.before === undefined && d.after !== null && typeof d.after === 'object' && Object.keys(d.after).length === 0;
/* Drop metadata, lazy-init and daily-rollover changes from a diff, leaving the gameplay changes. */
function gameplayChanges(diff) {
  const days = diff.filter((d) => DAILY_ROLLOVER[d.path] && (typeof d.after === 'string' || (d.path === 'town.board.no' && d.after >= 1))).map((d) => d.path);
  const allowed = new Set(days.flatMap((k) => [k, ...DAILY_ROLLOVER[k]]));
  return diff.filter((d) => !isMetadata(d.path) && !isLazyInit(d) && ![...allowed].some((k) => d.path === k || d.path.startsWith(k + '.')));
}
const isInt = (n) => Number.isInteger(n);

/* Every value in an inventory map must be a real number. Strings ("5"), null (what NaN becomes in a save),
   booleans and objects are all rejected: the game's `(n||0)+1` arithmetic would turn them into wrong counts. */
function nonNegCounts(obj, where, out, { integer = true } = {}) {
  if (obj == null) return;
  if (typeof obj !== 'object' || Array.isArray(obj)) { out.push(`${where} is not a map of counts (${JSON.stringify(obj)})`); return; }
  for (const [k, v] of Object.entries(obj)) {
    if (v === undefined) continue; // absent entry: the game reads it as 0 and it is not saved
    if (typeof v !== 'number') out.push(`${where}.${k} is not a number (${typeof v} ${JSON.stringify(v)})`);
    else if (!Number.isFinite(v)) out.push(`${where}.${k} is ${v}`);
    else if (v < 0) out.push(`${where}.${k} is negative (${v})`);
    else if (integer && !isInt(v)) out.push(`${where}.${k} is not a whole number (${v})`);
  }
}

function scanNumbers(v, p, out, path) {
  /* Walks the whole state on every step, so the path string is only built when something is wrong. */
  if (typeof v === 'number') { if (!Number.isFinite(v)) out.push(`${where(p, path)} is ${v} (would save as null)`); return; }
  if (v === null || typeof v !== 'object') {
    if (typeof v === 'function' || typeof v === 'symbol' || typeof v === 'bigint') out.push(`${where(p, path)} holds a ${typeof v}, which cannot be saved`);
    return;
  }
  path = path || [];
  if (Array.isArray(v)) { for (let i = 0; i < v.length; i++) { path.push(`[${i}]`); scanNumbers(v[i], p, out, path); path.pop(); } return; }
  const proto = Object.getPrototypeOf(v);
  if (proto !== null && proto !== Object.prototype && Object.getPrototypeOf(proto) !== null) out.push(`${where(p, path)} is a ${v.constructor && v.constructor.name} object, not plain data`);
  for (const k in v) {
    if (!Object.prototype.hasOwnProperty.call(v, k)) continue;
    const x = v[k];
    if (typeof x === 'number') { if (!Number.isFinite(x)) out.push(`${where(p, path)}.${k} is ${x} (would save as null)`); continue; }
    if (x === null || x === undefined || typeof x === 'string' || typeof x === 'boolean') continue;
    path.push(`.${k}`); scanNumbers(x, p, out, path); path.pop();
  }
}
const where = (p, path) => p + (path ? path.join('') : '');

const STATE = [
  {
    id: 'phase3a-limits', desc: 'Boost ranks, journal claims, Town Board progress and the town\'s daily counters stay within their limits',
    check: ({ api, st }) => {
      const out = [];
      const f = st.fish || {};
      for (const [k, v] of Object.entries(f.boost || {})) if (api.BOOSTS[k] && !(isInt(v) && v >= 0 && v <= api.BOOSTS[k].costs.length)) out.push(`boost ${k} rank ${v} (max ${api.BOOSTS[k].costs.length})`);
      for (const [k, v] of Object.entries(f.jc || {})) {
        const earned = api.JT.filter((t) => ((f.log || {})[k] || 0) >= t).length;
        if (!(isInt(v) && v >= 0 && v <= earned)) out.push(`journal ${k} claimed tier ${v}, earned ${earned}`);
      }
      const t = st.town;
      if (t) {
        const b = t.board;
        if (b) {
          if (!(isInt(b.got) && b.got >= 0 && b.got <= b.n)) out.push(`Town Board ${b.got}/${b.n} given`);
          if (b.done && b.got < b.n) out.push(`Town Board marked done at ${b.got}/${b.n}`);
          if (!b.done && b.got >= b.n) out.push(`Town Board full (${b.got}/${b.n}) but not done (reward unpaid or payable again)`);
        }
        if (t.sold != null && !(isInt(t.sold) && t.sold >= 0 && t.sold <= api.T_WANT_MAX)) out.push(`town sold ${t.sold} today (cap ${api.T_WANT_MAX})`);
        if (t.wishN != null && !(isInt(t.wishN) && t.wishN >= 0 && t.wishN <= (t.fount ? 2 : 1))) out.push(`${t.wishN} wishes today (max ${t.fount ? 2 : 1})`);
        for (const [k, v] of Object.entries(t.bought || {})) if (v !== 1) out.push(`shop offer ${k} bought ${v} times today`);
      }
      return out;
    },
  },
  {
    id: 'phase3b-limits', desc: 'Festival tally and prizes, the pet (level, slots, locks, materials), the dig spot and the Peddler\'s per-visit cap stay within their rules',
    check: ({ api, st }) => {
      const out = [], f = st.fest, p = st.pet;
      if (f) {
        if (!(isInt(f.n) && f.n >= 0)) out.push(`festival tally ${f.n}`);
        const got = api.FEST_TIERS.filter((t) => f.n >= t).length;
        if (f.got !== got) out.push(`festival prizes paid ${f.got}, tally ${f.n} earns ${got}`);
      }
      if (p) {
        nonNegCounts(p.mats, 'pet.mats', out);
        if (p.has) {
          if (!(isInt(p.lv) && p.lv >= 1 && p.lv <= api.PET_MAX)) out.push(`pet level ${p.lv}`);
          for (let i = 0; i < p.lv; i++) {
            const x = p.slots[i];
            if (x == null) continue; // an open slot with nothing rolled yet: the pet panel shows it empty (openPet), e.g. a pet set up by hand
            if (!api.PASSIVES[x.k] || !(isInt(x.t) && x.t >= 0 && x.t < api.PTIERS.length)) out.push(`pet slot ${i} is ${JSON.stringify(x)}`);
          }
          if ((p.lock || []).some((l, i) => l && i >= p.lv)) out.push('a pet slot is locked before it opened');
          if ((p.lock || []).filter((l, i) => l && i < p.lv && p.slots[i]).length >= p.lv) out.push('every pet slot is locked (one must stay open)');
          const ks = p.slots.slice(0, p.lv).filter(Boolean).map((x) => x.k);
          if (new Set(ks).size !== ks.length) out.push(`pet has the same passive twice (${ks.join(', ')})`);
        }
        if (p.dig && !(p.dig.done === 0 || p.dig.done === 1)) out.push(`dig spot done = ${p.dig.done}`);
      }
      // Produce Peddler: at most PED_CAP of each crop per visit, bought in whole bundles, his visit never ends before it starts
      const pd = st.ped;
      if (pd) {
        for (const it of pd.items || []) {
          if (!api.CROPS[it.k]) out.push(`Pete sells ${it.k}, not a crop`);
          if (!(isInt(it.n) && it.n >= 0 && it.n <= api.PED_CAP)) out.push(`Pete sold ${it.n} ${it.k} this visit (cap ${api.PED_CAP})`);
        }
        if (pd.t1 < pd.t0) out.push(`Pete's visit ends (${pd.t1}) before it starts (${pd.t0})`);
      }
      return out;
    },
  },
  {
    /* Dec 21 design build: flour Mill + Bakery, made-it-once tracking, multi-item orders */
    id: 'design-review-state', desc: 'Made-once counts, the Bakery (one, after the Mill), and order lines stay valid',
    check: ({ api, st }) => {
      const out = [];
      if (st.made) nonNegCounts(st.made, 'made', out);
      const bk = (st.deco || []).filter((o) => o.k === 'bakery');
      if (bk.length > 1) out.push(`${bk.length} Bakeries (max 1)`);
      if (bk.length && !(st.mill && st.mill.built)) out.push('Bakery without a Mill');
      for (const o of bk) if ((o.q || []).length > api.bakeSlots()) out.push(`Bakery queue ${o.q.length} (max ${api.bakeSlots()})`);
      const o = st.order;
      if (o && o.lines) {
        if (o.lines.length < 2) out.push(`multi-item order with ${o.lines.length} line(s)`);
        if (o.lines[0].crop !== o.crop || o.lines[0].qty !== o.qty) out.push('order lines do not start with the order\'s own crop');
        for (const l of o.lines) if (!(isInt(l.qty) && l.qty > 0)) out.push(`order line ${l.crop} x${l.qty}`);
        if (new Set(o.lines.map((l) => l.crop)).size !== o.lines.length) out.push('order lists the same item twice');
      }
      return out;
    },
  },
  {
    /* Dec 21 free placement: one solid thing per tile. Sprinklers share a plot's tile; ground pieces (paths) are their own
       layer under decor, and Dirt Road (Dec 22) lies under everything. Sprinklers from before Dec 21 may stand off the plots. */
    id: 'free-placement', desc: 'No two plots, buildings or pieces share a tile; no plot is planted under a sprinkler; put-away plots are counted',
    check: ({ api, st }) => {
      const out = [], solid = new Map(), ground = new Set(), road = new Set(), plots = new Map();
      const put = (c, r, what) => { const k = `${c},${r}`; if (solid.has(k)) out.push(`${what} and ${solid.get(k)} share tile ${k}`); solid.set(k, what); };
      for (const p of st.plots || []) { const k = `${p.c},${p.r}`; if (plots.has(k)) out.push(`two plots on tile ${k}`); plots.set(k, p); }
      for (const o of st.deco || []) {
        const d = api.decoOf(o.k);
        if (!d) { out.push(`unknown piece ${o.k}`); continue; }
        if (d.road) { const k = `${o.c},${o.r}`; if (road.has(k)) out.push(`two road pieces on tile ${k}`); road.add(k); continue; } // the bottom layer: it may lie under anything
        for (let i = 0; i < (d.w || 1); i++) for (let j = 0; j < (d.rows || 1); j++) {
          if (!api.decoCov(d, o.c, o.r, o.c + i, o.r - j)) continue; // the pond's corners are free
          const k = `${o.c + i},${o.r - j}`, p = plots.get(k);
          if (p && !d.sprk) out.push(`${o.k} stands on the plot at ${k}`);
          if (p && d.sprk && p.crop) out.push(`${p.crop} planted under the sprinkler at ${k}`);
          if (d.g) { if (ground.has(k)) out.push(`two ground pieces on tile ${k}`); ground.add(k); } else put(o.c + i, o.r - j, o.k);
        }
      }
      for (const [k, x, y] of api.bList()) {
        const t = api.bTiles(k, x, y);
        for (let c = t[0]; c <= t[2]; c++) for (let r = t[1]; r <= t[3]; r++) { put(c, r, k); if (plots.has(`${c},${r}`)) out.push(`${k} stands on the plot at ${c},${r}`); }
      }
      if (st.plotStock != null && !(isInt(st.plotStock) && st.plotStock >= 0)) out.push(`${st.plotStock} plots put away`);
      /* storage (Dec 23): only pieces the player bought, each with the tile it stood on, and never one that is also on the farm */
      for (const o of st.store || []) {
        if (!o || !api.canStore(api.decoOf(o.k))) out.push(`${o && o.k} is in storage`);
        else if (!isInt(o.c) || !isInt(o.r)) out.push(`stored ${o.k} forgot its tile`);
        if ((st.deco || []).includes(o)) out.push(`${o.k} is on the farm and in storage`);
      }
      for (const p of st.bag || []) if (!p || !isInt(p.c) || !isInt(p.r) || (st.plots || []).includes(p)) out.push('a stored plot forgot its tile, or is also on the farm');
      for (const [k, at] of Object.entries(st.away || {})) if (!api.BDEF[k] || !Array.isArray(at) || at.length !== 2) out.push(`${k} is stored without the place it came from`);
      return out;
    },
  },
  {
    id: 'phase3c-limits', desc: 'Beehives, compost bins, greenhouse beds, sheep and placed-piece counts stay within the tables',
    check: ({ api, st }) => {
      const out = [], n = {};
      for (const o of st.deco || []) {
        const d = api.decoOf(o.k);
        if (!d) continue; // reported by free-placement
        n[o.k] = (n[o.k] || 0) + 1;
        if (d.hive && o.h != null && !(isInt(o.h) && o.h >= 0 && o.h <= api.HIVE_CAP)) out.push(`hive holds ${o.h} honey (max ${api.HIVE_CAP})`);
        if (d.comp && o.cm != null && !(isInt(o.cm) && o.cm >= 0 && o.cm <= api.COMP_NEED)) out.push(`compost bin holds ${o.cm} (max ${api.COMP_NEED})`);
        if (d.gh && o.s) {
          if (o.s.length > api.GH_SLOTS) out.push(`greenhouse has ${o.s.length} beds (max ${api.GH_SLOTS})`);
          for (const x of o.s) if (x && !api.EXO[x.k]) out.push(`greenhouse grows ${x.k}, not an exotic`);
        }
        if ((d.k === 'loom' || d.k === 'tailor') && (o.q || []).length > api.wsUp(o).slots) out.push(`${d.name} queue ${o.q.length} (max ${api.wsUp(o).slots})`);
        if (d.k === 'tailor' && !api.loomObj()) out.push('Tailor without a Loom');
        if ((d.k === 'loom' && o.v) || d.k === 'tailor') for (const x of o.q || []) if (!api.wsR(o)[x.k]) out.push(`${d.name} makes ${x.k}`);
      }
      for (const [k, c] of Object.entries(n)) { const m = api.decoOf(k).max; if (m && c > m) out.push(`${c} x ${k} placed (max ${m})`); }
      const b = st.barn;
      if (b && b.sheep) {
        if (!b.built) out.push('sheep without a barn');
        const n = api.BARN_UP[b.lv || 0].sheep;
        if (b.sheep.length !== n) out.push(`${b.sheep.length} sheep (table says ${n})`);
        if (st.level < api.SHEEP_UNLOCK) out.push(`sheep at level ${st.level}, unlock at ${api.SHEEP_UNLOCK}`);
      }
      return out;
    },
  },
  {
    id: 'phase3d-limits', desc: 'Wagon crates, the mine (upgrades, swings, rock), worn jewelry and Museum trophies stay within the tables',
    check: ({ api, st }) => {
      const out = [], w = st.wagon, m = st.mine;
      if (w && w.cr) {
        if (w.cr.length !== 3) out.push(`wagon with ${w.cr.length} crates`);
        for (const c of w.cr) {
          if (!(isInt(c.n) && c.n > 0) || !(api.CROPS[c.k] || api.GOODS[c.k])) out.push(`wagon crate wants ${c.n} ${c.k}`);
          if (![0, 1].includes(c.done) || ![0, 1].includes(c.sw)) out.push(`wagon crate ${c.k} has done ${c.done}, sw ${c.sw}`);
        }
      }
      if (m) {
        for (const [k, U] of Object.entries(api.MINE_UP)) { const l = m[k] ?? 0; if (!isInt(l) || l < 0 || (l > 0 && !U.cost(l))) out.push(`${k} level ${m[k]}`); }
        // no upper limit: a new pick bought mid-rock, or a save made between the last swing and the break, keeps the swings
        if (!(isInt(m.hits) && m.hits >= 0)) out.push(`${m.hits} swings on a rock`);
        if (m.rock != null && !api.MROCKS.some((r) => r.k === m.rock)) out.push(`rock ${m.rock}`);
        if (!(isInt(m.tot) && m.tot >= 0)) out.push(`${m.tot} rocks broken`);
      }
      for (const [t, p] of Object.entries((st.jewel && st.jewel.eq) || {})) {
        if (!api.JW_T[t]) out.push(`jewelry in unknown place ${t}`);
        if (p && (!api.JW_G[p.g] || !api.PASSIVES[p.k] || !(isInt(p.t) && p.t >= 0 && p.t < api.PTIERS.length))) out.push(`${t} is ${JSON.stringify(p)}`);
      }
      for (const [id, v] of Object.entries((st.museum && st.museum.got) || {})) {
        const t = api.TROPHIES.find((x) => x.id === id);
        if (!t || v !== 1) out.push(`trophy ${id} = ${v}`);
        else if (api.trophyVal(t) < t.n) out.push(`trophy ${id} on show at ${api.trophyVal(t)}/${t.n}`);
      }
      return out;
    },
  },
  {
    id: 'mail', desc: 'The mailbox: each waiting letter is from a known villager, for a heart they have reached, and no such letter is there twice; or it brings goods in the set amount from a friend at max hearts',
    check: ({ api, st }) => {
      const out = [], seen = new Set();
      for (const m of st.mail || []) {
        if (m.k) {
          const g = api.ITEM(m.k);
          if (!api.VILLS.some((v) => v.id === m.who) || api.hearts(m.who) < 5) out.push(`goods from ${m.who}, who is not at max hearts`);
          if (!g || m.n !== (g.sell >= api.GIFT_DEAR ? api.GIFT_N_DEAR : api.GIFT_N)) out.push(`${m.n} ${m.k} in a letter`);
          continue;
        }
        const k = `${m.who}:${m.h}`;
        if (!api.FR_GIFTS[m.who] || !isInt(m.h) || m.h < 1 || m.h > api.hearts(m.who)) out.push(`letter ${k} without its heart`);
        if (seen.has(k)) out.push(`letter ${k} is in the mailbox twice`);
        seen.add(k);
      }
      return out;
    },
  },
  {
    id: 'nail-cap', desc: "The Blacksmith's gold nails bought today never pass the daily cap",
    check: ({ api, st }) => { const n = st.smith && st.smith.bought; return n == null || (isInt(n) && n >= 0 && n <= api.NAIL_DAY) ? [] : [`${n} gold nails bought today (cap ${api.NAIL_DAY})`]; },
  },
  {
    id: 'pouch-cap', desc: 'Paid nail pouches bought in one week never pass the weekly cap',
    check: ({ api, st }) => { const p = st.shop && st.shop.pw; return !p || (isInt(p.wk) && isInt(p.n) && p.n >= 1 && p.n <= api.POUCH_WEEK) ? [] : [`pouches ${JSON.stringify(p)} (cap ${api.POUCH_WEEK} a week)`]; },
  },
  {
    id: 'land', desc: 'New land: known parcels, once each, corners after a neighbour, and nothing stands on land that is not owned',
    check: ({ api, st }) => {
      const out = [], own = st.land || [];
      own.forEach((id, i) => {
        const p = api.LAND.find((q) => q.id === id);
        if (!p) out.push(`unknown parcel ${id}`);
        else if (own.indexOf(id) !== i) out.push(`parcel ${id} twice`);
        else if (p.by && !p.by.some((q) => own.slice(0, i).includes(q))) out.push(`corner ${id} without a neighbour`);
      });
      const on = (c, r, what) => { if (!api.landMine(c, r)) out.push(`${what} on land that is not owned (${c},${r})`); };
      (st.plots || []).forEach((p) => on(p.c, p.r, 'a plot'));
      (st.deco || []).forEach((o) => { const d = api.decoOf(o.k); if (d) for (const c of [o.c, o.c + (d.w || 1) - 1]) for (const r of [o.r, o.r - (d.rows || 1) + 1]) on(c, r, o.k); });
      api.bList().forEach(([k, x, y]) => { const t = api.bTiles(k, x, y); on(t[0], t[1], k); on(t[2], t[3], k); });
      Object.values(st.moved || {}).forEach(([c, r]) => on(c, r, 'moved scenery'));
      return out;
    },
  },
  {
    id: 'hall', desc: 'Grange Hall: rooms finished in order, nothing given beyond what the open room takes, building only when it has everything',
    check: ({ api, st }) => {
      const h = st.hall, out = [];
      if (!h) return out;
      if (!isInt(h.cur) || h.cur < 0 || h.cur > api.HALL.length) return [`room number ${h.cur}`];
      api.HALL.forEach((R, i) => { if (!!h.done[R.id] !== i < h.cur) out.push(`${R.id} ${h.done[R.id] ? 'done' : 'not done'} at room ${h.cur}`); });
      const R = api.HALL[h.cur], need = R ? { gold: R.gold, ...R.goods } : {}, got = { gold: h.g, ...h.it };
      for (const [k, n] of Object.entries(got)) if (!isInt(n) || n < 0 || n > (need[k] || 0)) out.push(`${n} ${k} given, the room takes ${need[k] || 0}`);
      if ((h.fest || 0) && R) out.push('Grand Reopening before the last room');
      if (h.end && !(R && Object.entries(need).every(([k, n]) => got[k] === n))) out.push('building with things missing');
      return out;
    },
  },
  {
    id: 'landmarks', desc: 'Town landmarks: done in order, one at a time, each one piece, nothing given beyond its price, building only when it has everything',
    check: ({ api, st }) => {
      const m = st.landmark, out = [], all = (st.deco || []).concat(st.store || []), n = (L) => all.filter((o) => o.k === L.k).length;
      const done = (m && m.done) || {}, at = api.LANDMARKS.findIndex((L) => !done[L.id]);
      api.LANDMARKS.forEach((L, i) => {
        if (done[L.id] && at >= 0 && i > at) out.push(`${L.id} done before ${api.LANDMARKS[at].id}`);
        const want = done[L.id] || (m && m.id === L.id) ? 1 : 0;
        if (n(L) !== want) out.push(`${n(L)} of ${L.k}, should be ${want}`);
      });
      if (m && m.open && !done[m.open] && !(at >= 0 && api.LANDMARKS[at].id === m.open)) out.push(`${m.open} available out of turn`);
      if (!m || !m.id) return m && m.end ? out.concat('building nothing') : out;
      if (at < 0 || api.LANDMARKS[at].id !== m.id) out.push(`building ${m.id} out of turn`);
      for (const [k, v] of Object.entries(m.g)) if (!isInt(v) || v < 0 || v > (m.need[k] || 0)) out.push(`${v} ${k} given, ${m.id} takes ${m.need[k] || 0}`);
      if (m.end && !Object.entries(m.need).every(([k, v]) => m.g[k] === v)) out.push('building with things missing');
      return out;
    },
  },
  {
    id: 'drive', desc: 'Harvest Drive: only with the hall whole, at most every tier once a week, token counts whole and never negative',
    check: ({ api, st }) => {
      const d = st.hall && st.hall.drive, out = [];
      if (!d) return out;
      if (st.hall.cur < api.HALL.length) out.push('a Harvest Drive before the hall is whole');
      if (!isInt(d.n) || d.n < 0 || d.n > api.DRIVE.length) out.push(`${d.n} tiers given`);
      for (const k of ['tok', 'dtok']) if (!isInt(d[k]) || d[k] < 0) out.push(`${d[k]} ${k}`);
      return out;
    },
  },
  {
    id: 'museum-wings', desc: 'Museum wings: only known slots of wings that are open, each once; a keepsake only from a full wing',
    check: ({ api, st }) => {
      const M = st.museum || {}, out = [], slots = {};
      if (!M.w && !M.gold && !M.wk) return out;
      for (const w of api.WINGS) for (const k of w.l()) slots[(w.auto ? 'gold.' : 'w.') + k] = w;
      for (const f of ['w', 'gold']) for (const [k, v] of Object.entries(M[f] || {})) {
        const w = slots[`${f}.${k}`];
        if (!w || v !== 1) out.push(`wing slot ${k} = ${v}`);
        else if (st.level < w.lv) out.push(`${k} given to the ${w.name} wing at level ${st.level}`);
      }
      for (const id of Object.keys(M.wk || {})) { const w = api.wingOf(id); if (!w) out.push(`unknown wing ${id}`); else if (!api.wingFull(w)) out.push(`the ${w.name} keepsake from a wing that is not full`); }
      return out;
    },
  },
  {
    id: 'research', desc: 'Research desk: known rows, whole studies up to the row\'s last, at most one running and only a study still to do, no longer than its timer',
    check: ({ api, st }) => {
      const S = st.study, out = [];
      if (!S) return out;
      for (const [k, v] of Object.entries(S.n)) if (!api.STUDY[k] || !(isInt(v) && v >= 0 && v <= api.STUDY[k].gold.length)) out.push(`${v} studies in row ${k}`);
      if (S.run) {
        const R = api.STUDY[S.run.row], i = S.n[S.run.row] || 0;
        if (!R || i >= R.gold.length) out.push(`a study runs in row ${S.run.row} with ${i} done`);
        else if (!(S.run.end <= api.now() + R.hrs[i] * 36e5)) out.push(`the running study ends later than its ${R.hrs[i]} h`);
      }
      return out;
    },
  },
  {
    id: 'packs', desc: 'After-launch content (04d_packs.js): nothing of it on a farm where it is off; pigs, queues and the sugar pile stay within the tables',
    check: ({ api, st }) => {
      const out = [], S = api.PACK_SET;
      for (const o of st.deco || []) {
        const d = api.decoOf(o.k);
        if (!d || !d.pack) continue;
        if (st.level < d.lv) out.push(`${d.name} at level ${st.level}, unlocks at ${d.lv}`);
        if (o.lv && !(d.up && d.up[o.lv])) out.push(`${d.name} at level ${o.lv + 1}, past its table`);
        if (o.k === 'pigpen' && !(Array.isArray(o.pigs) && o.pigs.length === d.up[o.lv || 0].pigs && o.pigs.every((t) => Number.isFinite(t) && t >= 0 && t <= api.now() + S.pigs.ms))) out.push(`pen holds ${JSON.stringify(o.pigs)}`);
        if (d.loom && ((o.q || []).length > api.wsUp(o).slots || (o.q || []).some((x) => !api.wsR(o)[x.k]))) out.push(`${d.name} queue ${JSON.stringify(o.q)}`);
        if (o.k === 'sugarmill' && ((o.q || []).length > S.ws[o.lv || 0].slots || !(o.out == null || (isInt(o.out) && o.out >= 0 && o.out % S.sugar.give === 0)))) out.push(`Sugar Mill queue ${(o.q || []).length}, pile ${o.out}`);
        if (o.k === 'sweets' && !(st.deco.concat(st.store || [])).some((x) => x.k === 'sugarmill')) out.push('Sweet Shop without a Sugar Mill');
      }
      for (const k of Object.keys(st.items)) if (!api.ITEM(k) && st.items[k]) out.push(`holds ${k}, which is not in this game`);
      return out;
    },
  },
  {
    id: 'last-recipe', desc: 'The Book: the recipe remembered for Make again is one that building can make',
    check: ({ api, st }) => Object.entries(st.last || {}).filter(([k, r]) => !(k === 'kitch' ? api.RECIPES[r] && !api.RECIPES[r].bake : k === 'greenhouse' ? api.EXO[r] : (api.decoOf(k) || {}).loom && api.wsR({ k })[r])).map(([k, r]) => `${k} remembers ${r}`),
  },
  {
    id: 'ribbon-book', desc: 'Blue Ribbon Book: prizes only from its level, each a known one; remembered building levels are whole and within their tables',
    check: ({ api, st }) => {
      const out = [], got = Object.keys((st.rib && st.rib.got) || {});
      if (got.length && st.level < api.RIB_LV) out.push(`a Book prize at level ${st.level}`);
      for (const i of got) if (!api.RIB_PRIZES[i]) out.push(`unknown Book prize ${i}`);
      for (const [k, n] of Object.entries(st.bTop || {})) if (!isInt(n) || n < 1 || n > api.bTopLv(k)) out.push(`${k} remembered at level ${n}`);
      return out;
    },
  },
  {
    id: 'gold-nonneg', desc: 'Gold is a whole number and never negative',
    check: ({ st }) => (!Number.isFinite(st.gold) || st.gold < 0 || !isInt(st.gold) ? [`gold is ${st.gold}`] : []),
  },
  {
    id: 'inventory-nonneg', desc: 'No inventory count is negative, fractional or NaN',
    check: ({ st }) => {
      const out = [];
      nonNegCounts(st.items, 'items', out);
      nonNegCounts(st.seeds, 'seeds', out);
      nonNegCounts({ gold: st.gold, nails: st.nails }, 'st', out);
      if (st.fish) { nonNegCounts(st.fish.bag, 'fish.bag', out); nonNegCounts({ tok: st.fish.tok, bait: st.fish.bait }, 'fish', out); }
      if (st.lum) nonNegCounts({ logs: st.lum.logs, planks: st.lum.planks }, 'lum', out);
      if (st.mill) nonNegCounts({ out: st.mill.out }, 'mill', out);
      if (st.kitch) nonNegCounts(st.kitch.out, 'kitch.out', out);
      if (st.coop) nonNegCounts({ out: st.coop.out }, 'coop', out);
      if (st.barn) nonNegCounts({ out: st.barn.out, wool: st.barn.wool }, 'barn', out);
      if (st.pet && st.pet.mats) nonNegCounts(st.pet.mats, 'pet.mats', out);
      return out;
    },
  },
  {
    id: 'stamina-cap', desc: 'Fishing stamina, woods energy and mine energy stay between 0 and their maximum',
    check: ({ api, st }) => {
      const out = [];
      const c = (v, max, name) => { if (typeof v !== 'number' || !Number.isFinite(v)) out.push(`${name} is ${v}`); else if (v < -EPS) out.push(`${name} below 0 (${v})`); else if (v > max + EPS) out.push(`${name} ${v} exceeds max ${max}`); };
      if (st.fish) c(st.fish.sta, api.RODS[st.fish.rod].max, 'fishing stamina');
      if (st.lum) c(st.lum.en, api.EN_MAX, 'woods energy');
      if (st.mine) c(st.mine.en, api.menMax(), 'mine energy');
      return out;
    },
  },
  {
    id: 'level-matches-xp', desc: 'Level is never ahead of XP (no premature level-ups)',
    check: ({ api, st }) => {
      if (!isInt(st.level) || st.level < 1) return [`level is ${st.level}`];
      if (!Number.isFinite(st.xp) || st.xp < 0) return [`xp is ${st.xp}`];
      return st.xp + EPS < api.xpFor(st.level) ? [`level ${st.level} needs ${api.xpFor(st.level)} XP but xp is ${st.xp}`] : [];
    },
  },
  {
    id: 'unlock-gates', desc: 'Nothing is built or used before its unlock level',
    check: ({ api, st }) => {
      const out = [];
      const L = st.level;
      const gate = (cond, lv, what) => { if (cond && L < lv) out.push(`${what} at level ${L}, unlocks at ${lv}`); };
      gate(st.mill && st.mill.built, api.MILL_UNLOCK, 'Mill built');
      gate(st.coop && st.coop.built, api.COOP_UNLOCK, 'Coop built');
      gate(st.barn && st.barn.built, api.BARN_UNLOCK, 'Barn built');
      gate(st.kitch && st.kitch.built, api.KITCH_UNLOCK, 'Jam Kitchen built');
      for (let i = 0; i < (st.exp || 0); i++) { const e = api.EXPANSIONS[i]; if (e) gate(true, e.lvl, `Expansion ${i + 1} bought`); }
      gate(st.fish && Object.values(st.fish.log || {}).some((n) => n > 0), api.FISH_UNLOCK, 'Fish caught');
      gate(st.lum && st.lum.felled > 0, api.LUM_UNLOCK, 'Tree felled');
      gate(st.mine && st.mine.tot > 0, api.MINE_UNLOCK, 'Mine used');
      gate(st.wagon && st.wagon.cr, api.WAG_UNLOCK, 'Market Wagon here');
      gate(st.jewel && Object.values(st.jewel.eq).some(Boolean), api.JEWEL_UNLOCK, 'Jewelry worn');
      gate(st.smith && Object.values(st.smith.tools || {}).some((n) => n > 0), api.SMITH_UNLOCK, 'Blacksmith tool upgrade');
      return out;
    },
  },
  {
    id: 'mounted-fish', desc: 'Mounted fish, placed or waiting, are only of kinds that were caught, and never a negative count',
    check: ({ api, st }) => {
      const out = [], all = st.deco.map((o) => o.k).concat(Object.keys(st.festOwn || {}).filter((k) => st.festOwn[k])).filter((k) => String(k).startsWith('mount_'));
      for (const id of new Set(all)) { const k = id.slice(6); if (!api.FISH[k] || !(st.fish.log[k] > 0)) out.push(`mounted ${k}, which was never caught`); if ((st.festOwn || {})[id] < 0) out.push(`${st.festOwn[id]} of ${id} wait to be placed`); }
      return out;
    },
  },
  {
    id: 'tackle-box', desc: 'Tackle Box looks are known ones, and only owned ones are worn, each in its own slot',
    check: ({ api, st }) => {
      const t = st.tackle, out = [];
      if (!t) return out;
      for (const k of Object.keys(t.own)) if (!api.TACKLE[k] || t.own[k] !== true) out.push(`unknown look ${k} is owned`);
      for (const [s, k] of Object.entries(t.on)) if (!t.own[k] || !api.TACKLE_SLOT[s] || k.split('_')[0] !== s) out.push(`${k} is worn as ${s}`);
      return out;
    },
  },
  {
    id: 'pond-fish', desc: 'The stocked pond holds only fish that were caught; the player\'s picks are stocked, listed once and at most POND_MAX',
    check: ({ api, st }) => {
      const p = st.pondFish, out = [];
      if (!p) return out;
      const own = Object.keys(p.unlocked || {}), sel = p.selected || [];
      for (const k of own) if (!api.FISH[k] || p.unlocked[k] !== true || !(st.fish.log[k] > 0)) out.push(`pond stocked with ${k}, which was never caught`);
      if (!['auto', 'custom'].includes(p.displayMode)) out.push(`pond display is ${p.displayMode}`);
      if (new Set(sel).size !== sel.length || sel.length > api.POND_MAX || sel.some((k) => !own.includes(k))) out.push(`pond picks are ${sel.join(', ')}`);
      return out;
    },
  },
  {
    id: 'claims-within-earned', desc: 'Achievement and fish journal rewards are never claimed more times than earned',
    check: ({ api, st }) => {
      const out = [];
      for (const a of api.ACH) { const c = (st.achC || {})[a.id] || 0; const t = api.achTier(a); if (c > t) out.push(`achievement ${a.id}: claimed ${c} tiers, earned ${t}`); }
      if (st.fish && st.fish.jc) for (const [k, c] of Object.entries(st.fish.jc)) { const t = api.jTier(k); if (c > t) out.push(`fish journal ${k}: claimed tier ${c}, earned ${t}`); }
      return out;
    },
  },
  {
    id: 'valid-save', desc: 'State is plain JSON with no NaN/Infinity, and has the current save version',
    check: ({ st }) => { const out = []; if (st.v !== 2) out.push(`save version is ${st.v}, expected 2`); scanNumbers(st, 'st', out); return out; },
  },
];

const TRANSITION = [
  {
    id: 'plots-kept', desc: 'Plots only come from land: farm plots + put-away plots change by exactly the land bought',
    check: ({ api, st, prev }) => {
      const n = (s) => (s.plots || []).length + (s.bag || []).length + (s.plotStock || 0);
      let want = n(prev);
      for (let i = prev.exp || 0; i < (st.exp || 0); i++) { const e = api.EXPANSIONS[i]; want += (e.c1 - e.c0 + 1) * (e.r1 - e.r0 + 1); }
      return n(st) === want ? [] : [`plots went ${n(prev)} -> ${n(st)}, expected ${want}`];
    },
  },
  {
    id: 'xp-level-monotonic', desc: 'XP and level never go down',
    check: ({ st, prev }) => {
      const out = [];
      if (st.xp < prev.xp) out.push(`xp dropped ${prev.xp} -> ${st.xp}`);
      if (st.level < prev.level) out.push(`level dropped ${prev.level} -> ${st.level}`);
      return out;
    },
  },
  {
    id: 'no-duplicate-rewards', desc: 'A claimed reward is never un-claimed (which would allow claiming it again)',
    check: ({ st, prev }) => {
      const out = [];
      const pq = prev.quest, q = st.quest;
      if (pq && q && pq.day === q.day) {
        if (pq.chest && !q.chest) out.push(`quest chest for ${q.day} was claimed and is claimable again`);
        (pq.list || []).forEach((x, i) => { if (x.claimed && q.list[i] && q.list[i].id === x.id && !q.list[i].claimed) out.push(`quest ${x.id} for ${q.day} was claimed and is claimable again`); });
      }
      for (const [k, c] of Object.entries(prev.achC || {})) if (((st.achC || {})[k] || 0) < c) out.push(`achievement ${k} claimed tiers went ${c} -> ${(st.achC || {})[k] || 0}`);
      if (prev.fish && prev.fish.jc && st.fish) for (const [k, c] of Object.entries(prev.fish.jc)) if (((st.fish.jc || {})[k] || 0) < c) out.push(`fish journal ${k} claimed tier went ${c} -> ${(st.fish.jc || {})[k] || 0}`);
      for (const k of Object.keys((prev.tackle || {}).own || {})) if (!((st.tackle || {}).own || {})[k]) out.push(`${k} was bought and is for sale again`);
      for (const k of Object.keys((prev.pondFish || {}).unlocked || {})) if (!((st.pondFish || {}).unlocked || {})[k]) out.push(`pond fish ${k} was stocked and is for sale again`);
      if (prev.login && st.login && prev.login.last === st.login.last && st.login.n > prev.login.n) out.push('daily gift counted twice on the same day');
      return out;
    },
  },
  {
    id: 'passive-time-takes-nothing', desc: 'Time passing alone never removes gold, XP or inventory and never changes level',
    when: (step) => step.kind === 'time',
    check: ({ st, prev }) => {
      const out = [];
      if (st.gold < prev.gold) out.push(`gold fell ${prev.gold} -> ${st.gold} with no player action`);
      if (st.level !== prev.level) out.push(`level changed ${prev.level} -> ${st.level} with no player action`);
      for (const m of ['items', 'seeds']) for (const [k, v] of Object.entries(prev[m] || {})) if (((st[m] || {})[k] || 0) < v) out.push(`${m}.${k} fell ${v} -> ${(st[m] || {})[k] || 0} with no player action`);
      return out;
    },
  },
  {
    id: 'failed-action-is-noop', desc: 'A refused action (insufficient gold/materials/level) changes nothing: no partial purchase',
    when: (step) => step.kind === 'action' && step.result === false,
    check: ({ st, prev, step }) => {
      const real = gameplayChanges(leafDiff(prev, JSON.parse(JSON.stringify(st))));
      return real.length ? [`"${step.label}" was refused but still changed ${real.map((d) => `${d.path} (${JSON.stringify(d.before)} -> ${JSON.stringify(d.after)})`).slice(0, 4).join(', ')}`] : [];
    },
  },
  {
    id: 'spend-within-means', desc: 'A purchase never spends more gold, planks or nails than the player had',
    when: (step) => step.kind === 'action',
    check: ({ st, prev, step }) => {
      const out = [];
      const spent = (a, b) => (a || 0) - (b || 0);
      const pairs = [['gold', prev.gold, st.gold], ['planks', prev.lum && prev.lum.planks, st.lum && st.lum.planks], ['nails', prev.nails, st.nails]];
      for (const [n, a, b] of pairs) if (spent(a, b) > (a || 0) + EPS) out.push(`"${step.label}" spent ${spent(a, b)} ${n} with only ${a}`);
      return out;
    },
  },
  {
    id: 'action-ledger', desc: 'Each rule moves exactly the gold, items, XP and materials its table entry says, and uses up single-use rewards (lib/ledger.js)',
    when: (step) => step.kind === 'action' && !!step.rule,
    check: checkLedger,
  },
];

function firstDiff(a, b, p = 'st') {
  if (a === b) return null;
  if (typeof a !== 'object' || typeof b !== 'object' || a === null || b === null) return `${p}: ${JSON.stringify(a)} -> ${JSON.stringify(b)}`;
  for (const k of new Set([...Object.keys(a), ...Object.keys(b)])) {
    if (JSON.stringify(a[k]) !== JSON.stringify(b[k])) return firstDiff(a[k], b[k], `${p}.${k}`);
  }
  return null;
}

function runState(ctx, list = STATE) {
  const v = [];
  for (const c of list) for (const msg of c.check(ctx)) v.push({ id: c.id, msg });
  return v;
}

function runTransition(ctx, list = TRANSITION) {
  const v = [];
  for (const c of list) {
    if (c.when && !c.when(ctx.step)) continue;
    for (const msg of c.check(ctx)) v.push({ id: c.id, msg });
  }
  return v;
}

module.exports = { STATE, TRANSITION, runState, runTransition, firstDiff, METADATA_PATHS, isMetadata, DAILY_ROLLOVER, gameplayChanges, isLazyInit };
