'use strict';
/* Browser capture cases (see capture-actions.js) and, for each, the same action through the shared rules in Node
   (`node`, used by test/parity.test.js). One list, so a new case is automatically compared both ways. */
/* A case:
   pre(save)  optional, runs in Node on the save BEFORE the game loads (for things the farm must be built with)
   setup      JS run in the page with `st` = __G.st, under seeded randomness, before the capture starts
   seq        scripted gameplay rolls (G.rng) instead of the three constants
   probe      JS expression read after the action for outcomes kept outside the save; the Node twin's
              `.probe` field (or its return value) must equal it
   run        JS run in the page under the constant, or `steps`: [{eval}|{click:label,nth}|{wait:ms}]
   scene      'fish' | 'woods' to travel there (under seeded randomness) after setup
   Keep each case to one player action. */
/* Pinned starting state, applied to every case's save after its own `pre` (capture and parity both use it).
   - Daily quest board: the game rolls today's board at boot. Since Phase 1 that roll comes from the gameplay
     generator instead of Math.random, so a boot would give the old and new game different boards. From the quest
     unlock level on, every case starts from this fixed board (fields as QUESTS[id].make() returns them), so quest
     progress, claims and the chest are compared exactly.
   - Day stamps: shop, fishing and woods daily counters start stamped for the capture's day, so ad counters
     (shop.ads, shop.spd, smith.bought, adUsed) are compared exactly instead of being reset by a panel opening. */
const DAY = '2027-03-01';
const BOARD = [
  { id: 'harvest', p: 0, claimed: false, crop: 'wheat', n: 12 },
  { id: 'order', p: 0, claimed: false, n: 3 },
  { id: 'fish', p: 0, claimed: false, n: 4 },
  { id: 'fell', p: 0, claimed: false, n: 3 },
];
const QUEST_LEVEL = 3; // QUEST_UNLOCK in 04_systems.js (checked in test/parity.test.js)
function pinStart(s) {
  if (s.level >= QUEST_LEVEL && !(s.quest && s.quest.day === DAY)) s.quest = { day: DAY, chest: false, list: JSON.parse(JSON.stringify(BOARD)) };
  s.shop = Object.assign({ ads: 0, spd: 0 }, s.shop, { day: DAY });
  if (s.fish) s.fish.day = DAY;
  if (s.lum) s.lum.day = DAY;
  return s;
}

const CASES = {
  'plant-wheat': {
    setup: `st.seeds.wheat=5;Object.assign(st.plots[0],{crop:null,w:false,t:0})`,
    run: `__G.farm.touched=new Set();__G.farm.doPlot(st.plots[0],'dibber','wheat')`,
  },
  'plant-autobuy-seed': {
    setup: `st.seeds.wheat=0;st.gold=50;Object.assign(st.plots[0],{crop:null,w:false,t:0})`,
    run: `__G.farm.touched=new Set();__G.farm.doPlot(st.plots[0],'dibber','wheat')`,
  },
  'plant-refused-no-gold': {
    setup: `st.seeds.wheat=0;st.gold=1;Object.assign(st.plots[0],{crop:null,w:false,t:0})`,
    run: `__G.farm.touched=new Set();__G.farm.doPlot(st.plots[0],'dibber','wheat')`,
  },
  'plant-seed-keeper-tool': {
    setup: `st.seeds.carrot=5;st.smith.tools.dibber=3;Object.assign(st.plots[0],{crop:null,w:false,t:0})`,
    run: `__G.farm.touched=new Set();__G.farm.doPlot(st.plots[0],'dibber','carrot')`,
  },
  'water': {
    setup: `Object.assign(st.plots[0],{crop:'wheat',w:false,t:0,f:false,g:0})`,
    run: `__G.farm.touched=new Set();__G.farm.doPlot(st.plots[0],'can')`,
  },
  'water-quick-boost': {
    setup: `st.fish.boost.quick=2;st.plots.forEach(p=>Object.assign(p,{crop:'wheat',w:false,t:0,f:false,g:0}))`,
    run: `__G.farm.touched=new Set();__G.farm.doPlot(st.plots[0],'can')`,
  },
  'harvest-wheat': {
    setup: `Object.assign(st.plots[0],{crop:'wheat',w:true,t:Date.now()-864e5,f:false,g:0})`,
    run: `__G.farm.touched=new Set();__G.farm.doPlot(st.plots[0],'scythe')`,
  },
  'harvest-double-chance': {
    setup: `st.smith.tools.scythe=3;st.fish.boost.lucky=2;Object.assign(st.plots[0],{crop:'carrot',w:true,t:Date.now()-864e5,f:false,g:0})`,
    run: `__G.farm.touched=new Set();__G.farm.doPlot(st.plots[0],'scythe')`,
  },
  'harvest-golden-levelup': {
    setup: `st.xp=119;Object.assign(st.plots[0],{crop:'carrot',w:true,t:Date.now()-864e5,f:false,g:1})`,
    run: `__G.farm.touched=new Set();__G.farm.doPlot(st.plots[0],'scythe')`,
  },
  'harvest-refused-unripe': {
    setup: `Object.assign(st.plots[0],{crop:'wheat',w:true,t:Date.now()-1000,f:false,g:0})`,
    run: `__G.farm.touched=new Set();__G.farm.doPlot(st.plots[0],'scythe')`,
  },
  'buy-expansion': { setup: `st.gold=100`, run: `__G.ui.buyExpansion(0)` },
  'buy-expansion-refused': { setup: `st.gold=5`, run: `__G.ui.buyExpansion(0)` },
  'buy-expansion-planks': {
    pre: (s) => { Object.assign(s, { level: 10, xp: 0, exp: 4, gold: 700 }); s.lum.planks = 6; },
    run: `__G.ui.buyExpansion(4)`,
  },
  'order-arrives': {
    pre: (s) => { Object.assign(s, { level: 9, xp: 0, order: null, nextOrder: 9e15 }); s.mill.built = true; s.coop.built = true; },
    run: `st.nextOrder=0;__G.farm.tick()`,
  },
  'order-fulfil': {
    pre: (s) => { Object.assign(s, { level: 4, xp: 0 }); s.items.wheat = 9; s.order = { crop: 'wheat', qty: 6, gold: 40, g0: 40, xp: 30, x0: 30, who: 'granny' }; },
    steps: [{ eval: `__G.ui.onVillagerTap()` }, { wait: 600 }, { eval: `__G.ui.fulfil()` }],
  },
  'order-fulfil-ad': {
    pre: (s) => { Object.assign(s, { level: 4, xp: 0 }); s.items.wheat = 9; s.order = { crop: 'wheat', qty: 6, gold: 40, g0: 40, xp: 30, x0: 30, who: 'granny' }; },
    steps: [{ eval: `__G.ui.onVillagerTap()` }, { wait: 600 }, { eval: `__G.ui.fulfil(2)` }],
  },
  'order-fulfil-levelup-friendship': {
    pre: (s) => { Object.assign(s, { level: 3, xp: 0 }); s.items.carrot = 9; s.friend = { granny: 25 }; s.order = { crop: 'carrot', qty: 4, gold: 50, g0: 50, xp: 30, x0: 30, who: 'granny' }; },
    steps: [{ eval: `__G.ui.onVillagerTap()` }, { wait: 600 }, { eval: `__G.ui.fulfil()` }],
  },
  'order-fulfil-refused-short': {
    pre: (s) => { s.items.wheat = 2; s.order = { crop: 'wheat', qty: 6, gold: 40, g0: 40, xp: 30, x0: 30, who: 'granny' }; },
    steps: [{ eval: `__G.ui.onVillagerTap()` }, { wait: 600 }, { eval: `__G.ui.fulfil()` }],
  },
  'order-decline': {
    pre: (s) => { s.order = { crop: 'wheat', qty: 6, gold: 40, g0: 40, xp: 30, x0: 30, who: 'granny' }; },
    steps: [{ eval: `__G.ui.onVillagerTap()` }, { wait: 600 }, { eval: `__G.ui.declineOrder()` }],
  },
  'bin-sell-all': {
    pre: (s) => { s.items.wheat = 7; },
    steps: [{ eval: `__G.ui.openBin()` }, { wait: 700 }, { click: 'Sell all', nth: 0 }],
  },
  'bin-sell-one': {
    pre: (s) => { s.items.wheat = 7; },
    steps: [{ eval: `__G.ui.openBin()` }, { wait: 700 }, { click: 'Sell 1', nth: 0 }],
  },
  'mill-build': {
    pre: (s) => { Object.assign(s, { level: 7, xp: 0, gold: 400 }); },
    setup: `st.seenB=st.seenB||{}`, // created when Build mode first opens
    steps: [{ eval: `__G.deco={k:'mill'};__G.farm.pvAuto('mill')` }, { wait: 300 }, { eval: `__G.ui.placeBld('mill',__G.deco.pv.x,__G.deco.pv.y)` }],
  },
  'mill-collect-bread': {
    pre: (s) => { Object.assign(s, { level: 8, xp: 0 }); Object.assign(s.mill, { built: true, out: 3, tut: 99, first: false }); },
    run: `__G.farm.collectBread()`,
  },
  'hazel-fulfil-first': {
    pre: (s) => { Object.assign(s, { level: 6, xp: 0 }); Object.assign(s.items, { wheat: 12, carrot: 6, turnip: 6 }); s.carp.req = { lines: [{ k: 'item', id: 'wheat', n: 10 }, { k: 'item', id: 'carrot', n: 4 }, { k: 'item', id: 'turnip', n: 4 }], gold: 100, xp: 120, nails: 2 }; },
    steps: [{ eval: `__G.ui.openCarp()` }, { wait: 600 }, { eval: `__G.ui.fulfilCarp()` }],
  },
  'hazel-fulfil-refused-short': {
    pre: (s) => { Object.assign(s, { level: 6, xp: 0 }); Object.assign(s.items, { wheat: 3 }); s.carp.req = { lines: [{ k: 'item', id: 'wheat', n: 10 }], gold: 100, xp: 120, nails: 2 }; },
    steps: [{ eval: `__G.ui.openCarp()` }, { wait: 600 }, { eval: `__G.ui.fulfilCarp()` }],
  },
  'fish-cast': {
    pre: (s) => { Object.assign(s, { level: 6, xp: 0 }); Object.assign(s.fish, { tut: 5, sta: 100 }); },
    scene: 'fish',
    run: `__G.fw.tryCast()`,
  },
  'fish-cast-refused-no-stamina': {
    pre: (s) => { Object.assign(s, { level: 6, xp: 0 }); Object.assign(s.fish, { tut: 5, sta: 3, t: Date.parse('2027-03-01T14:00:00Z') }); },
    scene: 'fish',
    run: `__G.fw.tryCast()`,
  },
  'fish-catch-new': {
    pre: (s) => { Object.assign(s, { level: 6, xp: 0 }); Object.assign(s.fish, { tut: 5, sta: 90 }); },
    scene: 'fish',
    sceneSetup: `__G.pend={bite:{sp:'perch',r:0},chest:0}`, // the bite actCast would have hooked (set after travel: opening the pond clears any line in the water)
    run: `const u=__G.fui;u.cur={sp:'perch',r:0};u.rs={auto:false};u.reelEnd(true)`,
  },
  'fish-catch-repeat-rare': {
    pre: (s) => { Object.assign(s, { level: 6, xp: 0 }); Object.assign(s.fish, { tut: 5, sta: 90 }); s.fish.log = { koi: 3, perch: 2 }; s.fish.bag = { koi: 1 }; },
    scene: 'fish',
    sceneSetup: `__G.pend={bite:{sp:'koi',r:1},chest:0}`, // the bite actCast would have hooked (set after travel: opening the pond clears any line in the water)
    run: `const u=__G.fui;u.cur={sp:'koi',r:1};u.rs={auto:false};u.reelEnd(true)`,
  },
  'fish-miss-refund': {
    pre: (s) => { Object.assign(s, { level: 6, xp: 0 }); Object.assign(s.fish, { tut: 5, sta: 50, t: Date.parse('2027-03-01T14:00:00Z') }); },
    scene: 'fish',
    sceneSetup: `__G.pend={bite:{sp:'carp',r:0},chest:0}`, // the bite actCast would have hooked (set after travel: opening the pond clears any line in the water)
    run: `const u=__G.fui;u.cur={sp:'carp',r:0};u.rs={auto:false};u.reelEnd(false)`,
  },
  'fish-chest': {
    pre: (s) => { Object.assign(s, { level: 6, xp: 0 }); Object.assign(s.fish, { tut: 5 }); },
    scene: 'fish',
    setup: `__G.pend={bite:null,chest:1}`, // a catch that rolled a chest
    run: `__G.fui.showChest()`,
  },
  'fish-sell': {
    pre: (s) => { Object.assign(s, { level: 6, xp: 0 }); s.fish.tut = 5; s.fish.bag = { perch: 3, koi: 2 }; s.fish.log = { perch: 3, koi: 2 }; },
    scene: 'fish',
    steps: [{ eval: `__G.fui.openMonger('sell')` }, { wait: 300 }, { eval: `__G.fui.sellFish(['perch','koi'],{getWorldTransformMatrix:()=>({tx:100,ty:100})})` }],
  },
  'fish-buy-rod': {
    pre: (s) => { Object.assign(s, { level: 6, xp: 0 }); s.fish.tut = 5; s.fish.tok = 500; },
    scene: 'fish',
    steps: [{ eval: `__G.fui.openMonger('rod')` }, { wait: 300 }, { eval: `__G.fui.buyRod()` }],
  },
  'fish-buy-rod-refused': {
    pre: (s) => { Object.assign(s, { level: 6, xp: 0 }); s.fish.tut = 5; s.fish.tok = 1; },
    scene: 'fish',
    run: `__G.fui.buyRod()`,
  },
  'woods-chop-to-fell': {
    pre: (s) => { Object.assign(s, { level: 7, xp: 0 }); Object.assign(s.lum, { tut: 5, first: false, felled: 3, en: 100, woodsHint: true }); },
    scene: 'woods',
    steps: [{ eval: `__G.lw.chop()` }, { wait: 400 }, { eval: `__G.lw.chop()` }, { wait: 400 }, { eval: `__G.lw.chop()` }],
  },
  'woods-first-fell': {
    pre: (s) => { Object.assign(s, { level: 7, xp: 0 }); Object.assign(s.lum, { tut: 5, en: 100, woodsHint: true, hits: 2 }); },
    scene: 'woods',
    run: `__G.lw.chop()`,
  },
  'woods-chop-refused-no-energy': {
    pre: (s) => { Object.assign(s, { level: 7, xp: 0 }); Object.assign(s.lum, { tut: 5, first: false, felled: 3, en: 4, t: Date.parse('2027-03-01T14:00:00Z'), woodsHint: true }); },
    scene: 'woods',
    run: `__G.lw.chop()`,
  },
  'woods-trade': {
    pre: (s) => { Object.assign(s, { level: 7, xp: 0 }); Object.assign(s.lum, { tut: 5, logs: 25, planks: 1, woodsHint: true }); },
    scene: 'woods',
    steps: [{ eval: `__G.lui.openShop('trade')` }, { wait: 300 }, { eval: `__G.lui.trade(2)` }],
  },
  'woods-sell-logs': {
    pre: (s) => { Object.assign(s, { level: 7, xp: 0 }); Object.assign(s.lum, { tut: 5, logs: 12, woodsHint: true }); },
    scene: 'woods',
    steps: [{ eval: `__G.lui.openShop('sell')` }, { wait: 300 }, { eval: `__G.lui.sell('logs',5)` }],
  },
  'woods-buy-axe': {
    pre: (s) => { Object.assign(s, { level: 7, xp: 0, gold: 900 }); Object.assign(s.lum, { tut: 5, woodsHint: true }); },
    scene: 'woods',
    steps: [{ eval: `__G.lui.openShop('axe')` }, { wait: 300 }, { eval: `__G.lui.buyAxe()` }],
  },
  'woods-buy-axe-refused': {
    pre: (s) => { Object.assign(s, { level: 7, xp: 0, gold: 100 }); Object.assign(s.lum, { tut: 5, woodsHint: true }); },
    scene: 'woods',
    run: `__G.lui.buyAxe()`,
  },
};


/* Scripted gameplay sequences (`seq`): outcomes a single constant cannot produce. Captured on the refactored game only,
   since they script G.rng, which the pre-Phase-1 game did not have. Each value is one gameplay roll, in order. */
Object.assign(CASES, {
  'fish-cast-seq-rare': { // rarity roll 85 of 100 lands in "rare" for the starter rod, then the species pick
    pre: (s) => { Object.assign(s, { level: 6, xp: 0 }); Object.assign(s.fish, { tut: 5, sta: 100 }); },
    scene: 'fish', seq: [0.85, 0.0], run: `__G.fw.tryCast()`, probe: '__G.fw.cur',
  },
  'fish-cast-seq-epic': {
    pre: (s) => { Object.assign(s, { level: 6, xp: 0 }); Object.assign(s.fish, { tut: 5, sta: 100 }); },
    scene: 'fish', seq: [0.97, 0.99], run: `__G.fw.tryCast()`, probe: '__G.fw.cur',
  },
  'fish-cast-seq-bait-upgrade': { // a common roll with bait in the bag is upgraded by a second roll
    pre: (s) => { Object.assign(s, { level: 6, xp: 0 }); Object.assign(s.fish, { tut: 5, sta: 100, bait: 2 }); },
    scene: 'fish', seq: [0.1, 0.9, 0.3], run: `__G.fw.tryCast()`, probe: '__G.fw.cur',
  },
  'fish-catch-seq-pet-mat': { // no chest, pet material: the two rarest pet drops miss, the commonest hits
    pre: (s) => { Object.assign(s, { level: 6, xp: 0 }); Object.assign(s.fish, { tut: 5, sta: 90 }); s.pet = Object.assign(s.pet || {}, { has: true, mats: {} }); },
    scene: 'fish', sceneSetup: `__G.pend={bite:{sp:'perch',r:0},chest:0}`, seq: [0.99, 0.99, 0.99, 0.0], run: `const u=__G.fui;u.cur={sp:'perch',r:0};u.rs={auto:false};u.reelEnd(true)`,
  },
  'woods-fell-seq-max-logs-plank': { // most logs and a plank on the same tree, then no glow on the next
    pre: (s) => { Object.assign(s, { level: 7, xp: 0 }); Object.assign(s.lum, { tut: 5, first: false, felled: 3, en: 100, woodsHint: true, hits: 2 }); },
    scene: 'woods', seq: [0.999, 0.0, 0.99], run: `__G.lw.chop()`,
  },
  'plant-seq-golden-no-keep': { // the seed is used up but the crop comes up golden
    setup: `st.seeds.wheat=5;st.smith.tools.dibber=3;Object.assign(st.plots[0],{crop:null,w:false,t:0})`,
    seq: [0.99, 0.0], run: `__G.farm.touched=new Set();__G.farm.doPlot(st.plots[0],'dibber','wheat')`,
  },
});

/* The same action through the shared rules (04b_rules.js), run headless by test/parity.test.js.
   `lv` = also run the level-up rule afterwards, as the scene does after its coin/level timers. */
const P0 = (st) => st.plots[0];
const NODE = {
  'plant-wheat': (a, st) => a.actPlant(P0(st), 'wheat'),
  'plant-autobuy-seed': (a, st) => a.actPlant(P0(st), 'wheat'),
  'plant-refused-no-gold': (a, st) => a.actPlant(P0(st), 'wheat'),
  'plant-seed-keeper-tool': (a, st) => a.actPlant(P0(st), 'carrot'),
  'water': (a, st) => a.actWater(P0(st), new Set()),
  'water-quick-boost': (a, st) => a.actWater(P0(st), new Set()),
  'harvest-wheat': (a, st) => [a.actHarvest(P0(st)), a.levelUps()],
  'harvest-double-chance': (a, st) => [a.actHarvest(P0(st)), a.levelUps()],
  'harvest-golden-levelup': (a, st) => [a.actHarvest(P0(st)), a.levelUps()],
  'harvest-refused-unripe': (a, st) => a.actHarvest(P0(st)),
  'buy-expansion': (a) => a.actBuyExpansion(0),
  'buy-expansion-refused': (a) => a.actBuyExpansion(0),
  'buy-expansion-planks': (a) => a.actBuyExpansion(4),
  'order-arrives': (a, st) => { st.nextOrder = 0; return a.orderTick(); },
  'order-fulfil': (a) => [a.actFulfilOrder(), a.levelUps()],
  'order-fulfil-levelup-friendship': (a) => [a.actFulfilOrder(), a.levelUps()],
  'order-fulfil-refused-short': (a) => a.actFulfilOrder(),
  'order-fulfil-ad': (a) => [a.actFulfilOrder(2), a.levelUps()],
  'order-decline': (a) => a.actDeclineOrder(),
  'bin-sell-all': (a, st) => a.actSellBin('wheat', st.items.wheat),
  'bin-sell-one': (a) => a.actSellBin('wheat', 1),
  'mill-collect-bread': (a) => [a.actCollectBread(), a.levelUps()],
  'hazel-fulfil-first': (a) => [a.actHazel(), a.levelUps()],
  'hazel-fulfil-refused-short': (a) => a.actHazel(),
  'fish-cast': (a) => a.actCast(),
  'fish-cast-refused-no-stamina': (a) => a.actCast(),
  'fish-catch-new': (a) => [a.actLandFish({ sp: 'perch', r: 0 }), a.levelUps()],
  'fish-catch-repeat-rare': (a) => [a.actLandFish({ sp: 'koi', r: 1 }), a.levelUps()],
  'fish-miss-refund': (a) => a.actFishMiss({ sp: 'carp', r: 0 }),
  'fish-chest': (a) => a.actChest(),
  'fish-sell': (a) => a.actSellFish(['perch', 'koi']),
  'fish-buy-rod': (a) => a.actBuyRod(),
  'fish-buy-rod-refused': (a) => a.actBuyRod(),
  'woods-chop-to-fell': (a) => { const r = [a.actChop(), a.actChop(), a.actChop()]; if (r[2].fell) r.push(a.actFell(), a.levelUps()); return r; },
  'woods-first-fell': (a) => { const r = a.actChop(); return r.fell ? [r, a.actFell(), a.levelUps()] : r; },
  'woods-chop-refused-no-energy': (a) => a.actChop(),
  'woods-trade': (a) => a.actTrade(2),
  'woods-sell-logs': (a) => a.actSellWood('logs', 5),
  'woods-buy-axe': (a) => a.actBuyAxe(),
  'woods-buy-axe-refused': (a) => a.actBuyAxe(),
  'fish-cast-seq-rare': (a) => { const r = a.actCast(); return { ...r, probe: r.cur }; },
  'fish-cast-seq-epic': (a) => { const r = a.actCast(); return { ...r, probe: r.cur }; },
  'fish-cast-seq-bait-upgrade': (a) => { const r = a.actCast(); return { ...r, probe: r.cur }; },
  'fish-catch-seq-pet-mat': (a) => [a.actLandFish({ sp: 'perch', r: 0 }), a.levelUps()],
  'woods-fell-seq-max-logs-plank': (a) => { const r = a.actChop(); return r.fell ? [r, a.actFell(), a.levelUps()] : r; },
  'plant-seq-golden-no-keep': (a, st) => a.actPlant(P0(st), 'wheat'),
  // not compared headless: 'mill-build' (spot picked by the Build-mode preview)
};
for (const [k, f] of Object.entries(NODE)) { if (!CASES[k]) throw new Error(`cases.js: NODE entry ${k} has no browser case`); CASES[k].node = f; }

module.exports = { CASES, pinStart, BOARD, QUEST_LEVEL };
