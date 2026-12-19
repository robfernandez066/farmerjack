'use strict';
/* Golden traces: fixed, seeded runs of the game's existing pure rules, recorded as plain JSON.
   They pin today's behaviour so any change (a refactor, a moved roll, a tuning edit) shows up as a reviewed diff.
   Each trace starts from its own new Simulation, so traces never affect each other.
   Add a trace: add a function here, run `npm run fixtures:update`, review the new file, commit. */
const { Simulation, HOUR, MIN, DAY } = require('./sim');
const POST_TUT = require('../fixtures/saves/post-tutorial.json');

const START = '2027-03-01T13:00:00Z';
const postTut = (seed, extra) => { const s = new Simulation({ seed, start: POST_TUT.start, save: POST_TUT.save }); if (extra) extra(s.st, s.api); return s; };
const counts = (arr) => arr.reduce((m, k) => ((m[k] = (m[k] || 0) + 1), m), {});

const TRACES = {
  /* XP needed for every level, and the level each unlock constant points at. */
  'progression-table': () => {
    const s = new Simulation({ seed: 1, start: START });
    const a = s.api;
    const xp = {}; for (let l = 1; l <= 40; l++) xp[l] = a.xpFor(l);
    const unlocks = {}; for (const k of Object.keys(a).filter((k) => /_UNLOCK$/.test(k)).sort()) unlocks[k] = a[k];
    return { xpFor: xp, unlocks, expansions: a.EXPANSIONS.map((e) => ({ cost: e.cost, planks: e.pl || 0, lvl: e.lvl })) };
  },

  /* 500 fish rolls at the pond per rod tier, level 20, with the real pity and journal rules. */
  'fish-rolls': () => {
    const out = {};
    const nRods = postTut(1).api.RODS.length;
    for (let rod = 0; rod < nRods; rod++) {
      const s = postTut(100 + rod, (st) => { st.level = 20; st.xp = s0xp(20); st.fish.rod = rod; });
      const seq = []; for (let i = 0; i < 500; i++) { const r = s.api.rollFish(); seq.push(`${r.sp}/${r.r}`); }
      out[`rod${rod}`] = { first20: seq.slice(0, 20), counts: counts(seq), draws: s.rng.gameplay.draws };
    }
    return out;
  },

  /* 300 tree fells per axe tier. */
  'tree-rolls': () => {
    const out = {};
    const nAx = postTut(1).api.AXES.length;
    for (let ax = 0; ax < nAx; ax++) {
      const s = postTut(200 + ax, (st) => { st.level = 10; st.lum.axe = ax; st.lum.first = false; });
      let logs = 0, planks = 0; const first = [];
      for (let i = 0; i < 300; i++) { const r = s.api.rollFell(); logs += r.logs; planks += r.plank; if (i < 15) first.push([r.logs, r.plank]); }
      out[`axe${ax}`] = { logs, planks, first15: first, draws: s.rng.gameplay.draws };
    }
    return out;
  },

  /* 300 mine rocks + drops per pick tier. */
  'mine-rolls': () => {
    const out = {};
    const nP = postTut(1).api.PICKS.length;
    for (let p = 0; p < nP; p++) {
      const s = postTut(300 + p, (st, a) => { st.level = 22; a.mineSt().pick = p; });
      const rocks = [], drops = {};
      for (let i = 0; i < 300; i++) { const k = s.api.mineRoll(); rocks.push(k); const d = s.api.mineDrop(k); const id = d.item || 'gold'; drops[id] = (drops[id] || 0) + (d.n || d.gold || 0); }
      out[`pick${p}`] = { rocks: counts(rocks), drops, draws: s.rng.gameplay.draws };
    }
    return out;
  },

  /* 35 days of the shared calendar for a level-12 farm: day key, season, weather, festival, daily quests, Hazel's request. */
  calendar: () => {
    const s = postTut(7, (st) => { st.level = 12; st.xp = s0xp(12); st.carp.first = false; });
    const days = [];
    for (let d = 0; d < 35; d++) {
      const q = s.api.questDaily();
      s.st.carp.req = null;
      const req = s.api.makeCarpReq();
      days.push({ day: s.api.dayKey(), season: s.api.seasonIdx(), weather: s.api.weather(), fest: s.api.festOn(), quests: q.list.map((x) => `${x.id}:${x.n}${x.crop ? ':' + x.crop : ''}`), hazel: req.lines.map((l) => `${l.id}x${l.n}`).join(',') + ` -> ${req.nails} nails` });
      s.clock.advance(DAY);
    }
    return { days, draws: s.rng.gameplay.draws };
  },

  /* Stamina/energy refill over offline time, from empty. */
  'regen-offline': () => {
    const s = postTut(9, (st) => { st.level = 22; st.xp = s0xp(22); st.fish.sta = 0; st.lum.en = 0; });
    s.api.mineSt().en = 0;
    s.api.fishSta(); s.api.lumEn(); s.api.mineEn();
    const pts = [];
    for (const h of [0.5, 1, 2, 4, 6, 8, 10]) {
      s.advanceTo(Date.parse(POST_TUT.start) + h * HOUR);
      pts.push({ hours: h, fishing: +s.st.fish.sta.toFixed(4), woods: +s.st.lum.en.toFixed(4), mine: +s.st.mine.en.toFixed(4) });
    }
    return { points: pts, violations: s.violations };
  },

  /* Production: queue bread at the Mill, feed the Coop, cook in the Kitchen, then let time pass. */
  production: () => {
    const s = postTut(11, (st) => {
      st.level = 14; st.xp = s0xp(14); st.mill.built = true; st.coop.built = true; st.kitch.built = true;
      st.items.wheat = 40; st.items.strawberry = 9;
    });
    const steps = [];
    const note = (label) => steps.push({ t_min: Math.round(s.elapsed / MIN), label, wheat: s.st.items.wheat, millQ: s.st.mill.q.length, millOut: s.st.mill.out, coopOut: s.st.coop.out, kitchQ: s.st.kitch.q.length, jam: s.st.kitch.out.jam });
    const r = [];
    for (let i = 0; i < 4; i++) r.push(s.act('mill add bread', (a) => a.millAdd()));
    note(`mill add x4 -> ${r.join(',')}`);
    note(`coop feed -> ${s.act('coop feed', (a) => a.coopFeed())}`);
    note(`kitchen jam x2 -> ${s.act('jam', (a) => a.kitchAdd('jam'))},${s.act('jam', (a) => a.kitchAdd('jam'))}`);
    for (const m of [1, 5, 10, 30, 60, 240]) { s.advance(m * MIN); note(`+${m} min`); }
    return { steps, violations: s.violations };
  },

  /* Welcome-back recap after 9 hours away with things growing and cooking. */
  'offline-recap': () => {
    const s = postTut(13, (st) => { st.level = 14; st.xp = s0xp(14); st.mill.built = true; st.items.wheat = 9; st.fish.sta = 10; });
    s.st.plots.slice(0, 4).forEach((p) => Object.assign(p, { crop: 'wheat', w: true, t: s.now, f: false, g: 0 }));
    s.api.millAdd(); s.api.millAdd();
    const seen = s.now;
    s.advance(9 * HOUR);
    const r = s.api.makeRecap(seen);
    return { recap: r, violations: s.violations };
  },

  /* Purchases through the game's own pay(): refused when short, exact when affordable. */
  purchases: () => {
    const s = postTut(15, (st) => { st.level = 10; st.xp = s0xp(10); st.gold = 500; st.nails = 2; st.lum.planks = 3; });
    const tries = [{ gold: 400, planks: 2, nails: 1 }, { gold: 200 }, { gold: 50, planks: 5 }, { gold: 100, lvl: 11 }, { gold: 100, nails: 1, planks: 1 }];
    const res = tries.map((c) => ({ cost: c, ok: s.act(`pay ${JSON.stringify(c)}`, (a) => a.pay(c)), gold: s.st.gold, planks: s.st.lum.planks, nails: s.st.nails }));
    return { results: res, violations: s.violations };
  },

  /* Save migration: an old-format save (no px, missing late fields) loaded by today's loadState. */
  'save-migration': () => {
    const old = JSON.parse(JSON.stringify(POST_TUT.save));
    delete old.px; delete old.barn; delete old.kitch; delete old.smith; delete old.mill.lv; delete old.nails;
    old.level = 6; old.xp = 10; // older saves could hold less XP than today's table asks for a level
    const s = new Simulation({ seed: 17, start: POST_TUT.start, save: old });
    const st = s.st;
    return { px: st.px, firstPlotCol: [old.plots[0].c, st.plots[0].c], xp: st.xp, nails: st.nails, millLv: st.mill.lv, hasBarn: !!st.barn, hasKitch: !!st.kitch, hasSmith: !!st.smith, violations: s.violations, reloadStable: s.checkReload() };
  },

  /* Phase 1 rules (04b_rules.js), seeded: a farm day of plant/water/harvest/orders/bin through the shared act* rules. */
  'rules-farm-day': () => {
    const s = postTut(21);
    const st = s.st, out = [];
    for (let round = 0; round < 8; round++) {
      st.plots.forEach((p) => { if (s.api.plotStage(p) === 3) out.push(['harvest', s.do('actHarvest', p)]); });
      out.push(['levels', s.do('levelUps')]);
      st.plots.forEach((p) => { if (!p.crop) out.push(['plant', s.do('actPlant', p, 'wheat')]); if (p.crop && !p.w) s.do('actWater', p, new Set()); });
      const o = s.do('orderTick');
      if (o) out.push(['order', o]);
      if (st.order) out.push(['fulfil', s.do('actFulfilOrder')]);
      if ((st.items.wheat || 0) > 8) out.push(['bin', s.do('actSellBin', 'wheat', st.items.wheat - 8)]);
      const e = s.api.EXPANSIONS[st.exp];
      if (e && st.level >= e.lvl) out.push(['expand', (({ ok, why, cost, seeds }) => ({ ok, why, cost, seeds }))(s.do('actBuyExpansion', st.exp))]);
      s.advance(20 * MIN);
    }
    return { steps: out.map(([k, r]) => [k, JSON.parse(JSON.stringify(r))]), level: st.level, gold: st.gold, plots: st.plots.length, violations: s.violations };
  },

  /* Phase 1 rules, seeded: 30 casts with landings, misses (every 4th), chests, selling, then the woods. */
  'rules-fish-woods': () => {
    const s = postTut(22, (st, a) => { st.level = 8; st.xp = a.xpFor(8); st.fish.tut = 5; st.lum.tut = 5; });
    const st = s.st, fish = [], wood = [];
    for (let i = 0; i < 30; i++) {
      if (st.fish.sta < 10) s.advance(HOUR);
      const c = s.do('actCast');
      if (!c.ok) { fish.push({ cast: c.why }); continue; }
      if (i % 4 === 3) { s.do('actFishMiss', c.cur); fish.push({ miss: c.cur.sp }); continue; }
      const l = s.do('actLandFish', c.cur);
      fish.push({ sp: l.sp, r: l.r, isNew: l.isNew, chest: l.chest, pet: l.pet, chestGot: l.chest ? s.do('actChest') : undefined });
    }
    const sold = s.do('actSellFish', Object.keys(st.fish.bag));
    for (let i = 0; i < 24; i++) {
      const c = s.do('actChop');
      if (!c.ok) { wood.push({ chop: c.why }); s.advance(HOUR); continue; }
      if (c.fell) wood.push(s.do('actFell'));
    }
    const trade = s.do('actTrade', 3);
    return { fish, sold, wood, trade, tok: st.fish.tok, logs: st.lum.logs, planks: st.lum.planks, level: st.level, violations: s.violations };
  },
};

/* XP at the start of a level, read from the game's table. */
function s0xp(level) { return new Simulation({ seed: 0, start: START }).api.xpFor(level); }

function runTrace(name) {
  const fn = TRACES[name];
  if (!fn) throw new Error(`unknown trace ${name}`);
  return fn();
}

module.exports = { TRACES, runTrace };
