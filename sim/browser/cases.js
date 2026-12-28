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
   scene      'fish' | 'woods' | 'mine' to travel there (under seeded randomness) after setup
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

/* Build mode is open to the player: tutorial done, level 12, nothing mid-guide. */
const BUILD_READY = `st.tut=99;st.level=12;st.xp=0;st.gold=1000;st.lum.planks=10;st.nextOrder=Date.now()+40000;st.carp.intro=true;st.achSeen={level:2};st.login={last:'',n:0};`;
/* Build mode in Remove mode, as the Remove button leaves it (page only). */
const ERASE = `if(__G.ui.enterDeco&&__G.farm.toScreen(0,0).x!=null&&document.querySelector&&document.querySelector('canvas')){__G.deco={k:null,erase:true,b:1,tab:'deco',pv:null};__G.ui.enterDeco(true)}`;
/* Moving a building opens the farm again, where the Mayor's house (level 12 in BUILD_READY) clears the trees on its usual spot. */
const movedB = (k, c, r) => (a) => { a.planDecor(); const res = a.actMoveBuilding(k, c, r); a.spotsSettle(); return res; };
/* ... and with one Farm card picked. */
const CARD = (k) => ERASE.replace('k:null,erase:true', `k:'${k}',erase:false`).replace("tab:'deco'", "tab:'farm'");

/* A finger drags from the middle of one tile to another (page only). */
/* the Remove button of the question box */
const YES = `(()=>{const f=c=>{for(const x of c.list||[]){if(x.onTap&&(x.list||[]).some(t=>t.text==='Remove')){x.onTap();return 1}if(f(x))return 1}return 0};if(!__G.ui.modal||!f(__G.ui.modal))throw new Error('no question')})()`;
const STROKE = `((a,b,c,d)=>{const F=__G.farm,at=(c,r)=>F.toScreen(c*16+8,r*16+8),p=at(a,b);F.paint={c:a,r:b,n:0,x:p.x,y:p.y,k:__G.deco.k};F.paintTo(at(c,d));F.paintEnd()})`;
/* The selected group is dragged from one tile to another (page only). */
const GROUP = `((a,b,c,d)=>{const F=__G.farm,at=(c,r)=>F.toScreen(c*16+8,r*16+8),p=at(a,b);F.grpStart({w:F.toWorld(p.x,p.y)},p);F.moveTo(at(c,d));F.moveEnd()})`;

/* Phase 3C: the capture's clock (capture-actions.js START), and a tap on the placed piece the farm drew for `prop`. */
const START = Date.parse(require('../fixtures/saves/post-tutorial.json').start) + 3600000;
const WEEK = Math.floor((Date.parse(DAY + 'T00:00:00Z') / 864e5 + 3) / 7); // weekKey() on that day
const OBJ = (prop, tap) => `const im=__G.farm.decoObjs.find(x=>x.${prop});__G.farm.${tap}(im.${prop},im)`;

/* Phase 3D starting states: the Market with its crates, the mine mid-visit, gems and gold ore for the Jeweler. */
const CRATES = () => [{ k: 'wheat', n: 24, done: 0, sw: 0 }, { k: 'egg', n: 8, done: 1, sw: 0 }, { k: 'jam', n: 6, done: 0, sw: 1 }];
const WAGON = (cr, items = {}) => (s) => { Object.assign(s, { level: 19, xp: 0, wagon: { cr, n: 2 } }); Object.assign(s.items, items); };
const MINE = (m, more = {}, items = {}) => (s) => { Object.assign(s, { level: 22, xp: 0, mine: { en: 50, t: START, day: DAY, adUsed: false, pick: 0, hits: 0, rock: 'copper', tot: 4, met: 1, ...m } }, more); Object.assign(s.items, items); };
const JEWEL = (eq, gold, items) => (s) => { Object.assign(s, { level: 23, xp: 0, gold, jewel: { eq } }); Object.assign(s.items, items); };
/* Taps the first icon-only reroll button in the open popup (it has no label to press). */
const REROLL_ICON = `let b=null;const walk=o=>{if(o&&o.list)o.list.forEach(x=>{if(!b&&x.onTap&&x.icon&&!x.label)b=x;walk(x)})};walk(__G.ui.modal);b.onTap()`;

/* the red X buttons of the open menu, top to bottom */
const redX = `(()=>{const f=c=>(c.list||[]).flatMap(b=>[...(b.style==='btnQ'&&b.icon?[b]:[]),...f(b)]);return f(__G.ui.modal)})()`;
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
  'land-buy': { // the first parcel (north): 5,000 gold, its scenery joins the farm
    pre: (s) => { Object.assign(s, { level: 11, xp: 0, exp: 6 }); }, setup: `st.gold=5400`, run: `__G.ui.buyLand('n')`,
  },
  'land-buy-corner': { // the second one, a corner next to the first
    pre: (s) => { Object.assign(s, { level: 11, xp: 0, exp: 6, land: ['n'] }); }, setup: `st.gold=10000`, run: `__G.ui.buyLand('nw')`,
  },
  'land-buy-refused': { // a corner without a neighbour
    pre: (s) => { Object.assign(s, { level: 11, xp: 0, exp: 6 }); }, setup: `st.gold=99999`, run: `__G.ui.buyLand('nw')`,
  },
  'buy-expansion-planks': {
    pre: (s) => { Object.assign(s, { level: 10, xp: 0, exp: 4, gold: 700 }); s.lum.planks = 6; },
    run: `__G.ui.buyExpansion(4)`,
  },
  'order-arrives': {
    pre: (s) => { Object.assign(s, { level: 9, xp: 0, order: null, nextOrder: START + 40000 }); s.mill.built = true; s.mill.v2 = 1; s.coop.built = true; },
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
  'letter-open': { // two wait: Take pays the oldest and leaves the other; the guide of the first letter is done
    pre: (s) => { Object.assign(s, { level: 5, xp: 0 }); s.friend = { granny: 40, baker: 260 }; s.mail = [{ who: 'baker', h: 4 }, { who: 'granny', h: 1 }]; s.gdone = { ...(s.gdone || {}), mail: 1 }; },
    steps: [{ eval: `__G.ui.openLetter()` }, { wait: 600 }, { click: 'Take' }],
  },
  'friend-gift-arrives': { // the 400th point past the last heart brings a letter with goods
    pre: (s) => { Object.assign(s, { level: 15, xp: 0 }); s.friend = { granny: 795 }; s.items.wheat = 9; s.order = { crop: 'wheat', qty: 6, gold: 40, g0: 40, xp: 30, x0: 30, who: 'granny' }; },
    steps: [{ eval: `__G.ui.onVillagerTap()` }, { wait: 600 }, { eval: `__G.ui.fulfil()` }],
  },
  'friend-gift-open': { // two sweaters: items only
    pre: (s) => { Object.assign(s, { level: 15, xp: 0 }); s.friend = { granny: 400 }; s.mail = [{ who: 'granny', k: 'sweater', n: 2 }]; s.gdone = { ...(s.gdone || {}), mail: 1 }; },
    steps: [{ eval: `__G.ui.openLetter()` }, { wait: 600 }, { click: 'Take' }],
  },
  'letter-open-levelup': { // the gift's XP brings a level
    pre: (s) => { Object.assign(s, { level: 3, xp: 0 }); s.friend = { florist: 400 }; s.mail = [{ who: 'florist', h: 5 }]; s.gdone = { ...(s.gdone || {}), mail: 1 }; },
    steps: [{ eval: `__G.ui.openLetter()` }, { wait: 600 }, { click: 'Take' }],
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
    steps: [{ eval: `__G.ui.openBin()` }, { wait: 700 }, { click: 'Sell' }],
  },
  'bin-sell-one': {
    pre: (s) => { s.items.wheat = 7; },
    steps: [{ eval: `__G.ui.openBin()` }, { wait: 700 }, { click: 'Min' }, { click: 'Sell' }],
  },
  'mill-build': {
    pre: (s) => { Object.assign(s, { level: 7, xp: 0, gold: 400 }); },
    setup: `st.seenB=st.seenB||{}`, // created when Build mode first opens
    steps: [{ eval: `__G.deco={k:'mill'};__G.farm.pvAuto('mill')` }, { wait: 300 }, { eval: `__G.ui.placeBld('mill',__G.deco.pv.x,__G.deco.pv.y)` }],
  },
  'mill-collect-flour': { // Dec 21 design build: the Mill grinds flour (was mill-collect-bread)
    pre: (s) => { Object.assign(s, { level: 8, xp: 0 }); Object.assign(s.mill, { built: true, out: 3, tut: 99, first: false, v2: 1 }); },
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
  /* ---- Build mode moves, removals and the sprinkler tick (Dec 21; captured on the scene code before it moved to 04b_rules) ---- */
  'decor-move': {
    setup: `${BUILD_READY}st.deco=[{k:'bench',c:3,r:18}];__G.farm.buildDeco()`,
    run: `const F=__G.farm,at=(c,r)=>F.toScreen(c*16+8,r*16+8);F.moveStart(st.deco[0],at(3,18));F.moveTo(at(8,15));F.moveEnd()`,
    node: (a, st) => a.actMoveDeco(st.deco[0], 7, 15), // a 2-wide piece hangs from the tile under the finger
  },
  'decor-move-refused-blocked': {
    setup: `${BUILD_READY}st.deco=[{k:'fence_h',c:3,r:18},{k:'fence_h',c:5,r:18}];__G.farm.buildDeco()`,
    run: `const F=__G.farm,at=(c,r)=>F.toScreen(c*16+8,r*16+8);F.moveStart(st.deco[1],at(5,18));F.moveTo(at(3,18));F.moveEnd()`,
    node: (a, st) => a.actMoveDeco(st.deco[1], 3, 18),
  },
  'decor-remove': {
    setup: `${BUILD_READY}st.deco=[{k:'bench',c:3,r:18}];__G.farm.buildDeco();${ERASE}`,
    run: `__G.ui.decoTap(4,18)`,
    node: (a, st) => a.actRemoveDeco(st.deco[0]),
  },
  'decor-place-set-piece': {
    setup: `${BUILD_READY}st.deco=[];st.shop.own.cottage=true;__G.farm.buildDeco();${CARD('koi_pond')}`,
    run: `__G.ui.placeDecoAt(9,10)`,
    node: (a) => a.actPlaceDeco('koi_pond', 9, 10),
  },
  'decor-place-set-piece-not-owned': {
    setup: `${BUILD_READY}st.deco=[];__G.farm.buildDeco();${CARD('koi_pond')}`,
    run: `__G.ui.placeDecoAt(9,10)`,
    node: (a) => a.actPlaceDeco('koi_pond', 9, 10),
  },
  'decor-place-set-static-piece': {
    setup: `${BUILD_READY}st.deco=[];st.shop.own.cottage=true;__G.farm.buildDeco();${CARD('wisteria_arch')}`,
    run: `__G.ui.placeDecoAt(9,10)`,
    node: (a) => a.actPlaceDeco('wisteria_arch', 9, 10),
  },
  /* the grass field (Dec 22): road, pond and scenery are pieces */
  'road-place': {
    setup: `${BUILD_READY}st.deco=[];__G.farm.buildDeco();${CARD('path_dirt')}`,
    run: `__G.ui.decoTap(9,10)`,
    node: (a) => a.actPlaceDeco('path_dirt', 9, 10),
  },
  /* a drag with a card picked lays the piece on every tile it passes; one Undo takes the stroke back (Dec 23) */
  'paint-stroke': {
    setup: `${BUILD_READY}st.gold=17;st.deco=[{k:'path_stone',c:10,r:10}];__G.farm.buildDeco();${CARD('path_gravel')}`,
    run: `${STROKE}(8,10,14,10)`,
    node: (a) => a.actPaint('path_gravel', [8, 9, 10, 11, 12, 13, 14].map((c) => [c, 10])),
  },
  'paint-undo': {
    setup: `${BUILD_READY}st.deco=[{k:'path_stone',c:10,r:10}];__G.farm.buildDeco();${CARD('path_gravel')}`,
    run: `${STROKE}(8,10,14,10);__G.ui.decoUndo()`,
    node: (a) => a.actUnpaint(a.actPaint('path_gravel', [8, 9, 10, 11, 12, 13, 14].map((c) => [c, 10])).rc),
  },
  'road-remove': {
    setup: `${BUILD_READY}st.deco=[{k:'path_dirt',c:20,r:22},{k:'path_stone',c:20,r:22}];__G.farm.buildDeco();${ERASE}`,
    run: `__G.ui.decoTap(20,22);__G.ui.rmd=null;__G.ui.decoTap(20,22)`,
    node: (a, st) => { a.actRemoveDeco(st.deco[1]); return a.actRemoveDeco(st.deco[0]); },
  },
  'pond-move': {
    setup: `${BUILD_READY}st.deco=[{k:'farm_pond',c:22,r:30}];__G.farm.buildDeco()`,
    run: `const F=__G.farm,at=(c,r)=>F.toScreen(c*16+8,r*16+8);F.moveStart(st.deco[0],at(25,28));F.moveTo(at(26,27));F.moveEnd()`,
    node: (a, st) => a.actMoveDeco(st.deco[0], 23, 29),
  },
  'scenery-move': {
    setup: `${BUILD_READY}`,
    run: `const F=__G.farm,at=(c,r)=>F.toScreen(c*16+8,r*16+8),d=__DEC.find(x=>x.k==='rock');F.moveStartN(d,at(Math.floor(d.x/16),Math.floor(d.y/16)));F.moveTo(at(12,11));F.moveEnd()`,
    node: (a) => a.actMoveNat(a.DECOR.find((x) => x.k === 'rock'), 12, 11),
  },
  'scenery-move-refused': {
    setup: `${BUILD_READY}`,
    run: `const F=__G.farm,at=(c,r)=>F.toScreen(c*16+8,r*16+8),d=__DEC.find(x=>x.k==='tree0');F.moveStartN(d,at(Math.floor(d.x/16),Math.floor(d.y/16)));F.moveTo(at(17,19));F.moveEnd()`,
    node: (a) => a.actMoveNat(a.DECOR.find((x) => x.k === 'tree0'), 17, 19), // it would hide the plots behind it
  },
  'decor-remove-beehive': {
    setup: `${BUILD_READY}st.deco=[{k:'beehive',c:3,r:18,h:0,t:Date.now()}];__G.farm.buildDeco();${ERASE}`,
    run: `__G.ui.decoTap(3,18)`,
    node: (a, st) => a.actRemoveDeco(st.deco[0]),
  },
  /* Rob, Dec 23: a greenhouse goes into storage with its beds as they are, so nothing is asked */
  'greenhouse-remove': {
    setup: `${BUILD_READY}st.level=19;st.deco=[{k:'greenhouse',c:3,r:18,s:[{k:'coffee',t:Date.now()-3.6e6,m:1},{k:'orchid',t:0,m:1},null]}];__G.farm.buildDeco();${ERASE}`,
    run: `__G.ui.decoTap(3,18)`,
    node: (a, st) => a.actRemoveDeco(st.deco[0]),
  },
  'decor-remove-festival': {
    setup: `${BUILD_READY}st.festOwn={fest_arch:0};st.deco=[{k:'fest_arch',c:3,r:18}];__G.farm.buildDeco();${ERASE}`,
    run: `__G.ui.decoTap(3,18)`,
    node: (a, st) => a.actRemoveDeco(st.deco[0]),
  },
  'decor-undo-place': {
    setup: `${BUILD_READY}st.deco=[{k:'fence_h',c:3,r:18},{k:'birdbath',c:5,r:18}];if(window.__D){${ERASE};{const o=st.deco[1],d=__D.find(d=>d.k==='birdbath');__G.ui.undo=[{t:'add',o,d,rc:{ok:true,o,d,cost:d.cost,planks:d.pl||0}}]}}`,
    run: `__G.ui.decoUndo()`,
    node: (a, st) => { const o = st.deco[1], d = a.decoOf(o.k); return a.actUnplaceDeco({ ok: true, o, d, cost: d.cost, planks: d.pl || 0 }); },
  },
  /* storage (Dec 23): a stored piece goes down for free, a drag lays stored road before it buys */
  'store-place': {
    setup: `${BUILD_READY}st.gold=0;st.deco=[];st.store=[{k:'bench',c:3,r:18},{k:'path_gravel',c:3,r:19}];__G.farm.buildDeco();${CARD('bench')}`,
    run: `__G.ui.placeDecoAt(9,10)`,
    node: (a) => a.actPlaceDeco('bench', 9, 10),
  },
  'store-paint': {
    setup: `${BUILD_READY}st.gold=7;st.deco=[];st.store=[{k:'path_gravel',c:3,r:18},{k:'path_gravel',c:3,r:19}];__G.farm.buildDeco();${CARD('path_gravel')}`,
    run: `${STROKE}(8,10,14,10)`,
    node: (a) => a.actPaint('path_gravel', [8, 9, 10, 11, 12, 13, 14].map((c) => [c, 10])),
  },
  'store-paint-undo': {
    setup: `${BUILD_READY}st.gold=7;st.deco=[];st.store=[{k:'path_gravel',c:3,r:18},{k:'path_gravel',c:3,r:19}];__G.farm.buildDeco();${CARD('path_gravel')}`,
    run: `${STROKE}(8,10,14,10);__G.ui.decoUndo()`,
    node: (a) => a.actUnpaint(a.actPaint('path_gravel', [8, 9, 10, 11, 12, 13, 14].map((c) => [c, 10])).rc),
  },
  /* leaving Build mode, and everything back at once (Dec 23) */
  'store-building': {
    setup: `${BUILD_READY}st.mill.built=true;st.mill.v2=1;st.mill.q=[Date.now()+6e5];__G.farm.buildMill();${ERASE}`,
    run: `__G.ui.rmBld('mill')`,
    node: (a) => { const r = a.actStoreBuilding('mill'); a.spotsSettle(); return r; }, // the farm is drawn again: pieces new to this level settle
  },
  'store-building-undo': {
    setup: `${BUILD_READY}${ERASE}`,
    run: `__G.ui.rmBld('board');__G.ui.decoUndo()`,
    node: (a) => { const r = a.actPlaceBuilding('board', ...a.actStoreBuilding('board').from); a.spotsSettle(); return r; },
  },
  'store-everything': {
    setup: `${BUILD_READY}st.seenB={plot:1};st.deco=[{k:'beehive',c:18,r:22,h:1,t:Date.now()},{k:'bench',c:20,r:22}];Object.assign(st.plots[0],{crop:'wheat',w:true,t:Date.now(),f:false,g:0});__G.farm.buildDeco();${ERASE}`,
    run: `__G.ui.typeAsk('all');${YES};if(__G.ui.exitDeco())throw new Error('Build mode closed with pieces waiting')`,
    node: (a) => a.actRemoveType('all'),
  },
  'store-put-back': {
    setup: `${BUILD_READY}st.seenB={plot:1};st.deco=[{k:'beehive',c:18,r:22,h:1,t:Date.now()},{k:'bench',c:20,r:22}];__G.farm.buildDeco();${ERASE}`,
    run: `__G.ui.typeAsk('all');${YES};__G.ui.putBack();if(!__G.ui.exitDeco())throw new Error('Build mode stays open')`,
    node: (a) => { a.actRemoveType('all'); a.actPutBack(); return a.actBuildDone(); },
  },
  /* sprinklers and decorations may stay stored: Build mode closes with them in storage */
  'store-sprinkler': {
    setup: `${BUILD_READY}st.seenB={plot:1};st.deco=[{k:'sprinkler',c:st.plots[0].c,r:st.plots[0].r},{k:'bench',c:20,r:22}];__G.farm.buildDeco();${ERASE}`,
    run: `st.deco.slice().forEach(o=>__G.ui.rmPiece(o,o.c,o.r));if(!__G.ui.exitDeco())throw new Error('Build mode stays open')`,
    node: (a, st) => { st.deco.slice().forEach((o) => a.actRemoveDeco(o)); return a.actBuildDone(); },
  },
  'building-move': {
    setup: `${BUILD_READY}st.mill.built=true;st.mill.v2=1;__G.farm.buildMill()`,
    run: `__G.deco={k:null,erase:false,b:1,tab:'bld',pv:null};const F=__G.farm,at=(c,r)=>F.toScreen(c*16+8,r*16+8);F.moveStartB(['mill',25.5*16,19.6*16],at(25,19));F.moveTo(at(24,17));F.moveEnd()`,
    node: movedB('mill', 24, 17),
  },
  'sprinkler-tick': {
    setup: `${BUILD_READY}st.plots.forEach(p=>Object.assign(p,{crop:'wheat',w:false,t:0,f:false,g:0}));Object.assign(st.plots[4],{crop:null});st.deco=[]`,
    // the sprinkler goes in here, not in setup, or the farm's own quarter-second tick would water before the capture starts
    run: `st.deco=[{k:'sprinkler',c:st.plots[4].c,r:st.plots[4].r}];__G.farm.sprinkle(Date.now())`,
    node: (a, st) => { st.deco = [{ k: 'sprinkler', c: st.plots[4].c, r: st.plots[4].r }]; return a.actSprinkle(a.now()); },
  },
  /* Dec 21: things Build mode could not do before. Captured on the new scene code, then compared with the rule alone. */
  'sprinkler-place-on-crop': {
    setup: `${BUILD_READY}st.gold=5000;st.deco=[];Object.assign(st.plots[4],{crop:'wheat',w:true,t:Date.now(),f:false,g:0});${CARD('sprinkler')}`,
    run: `__G.farm.pvSet('sprinkler',st.plots[4].c,st.plots[4].r);__G.ui.decoConfirm()`,
    node: (a, st) => a.actPlaceDeco('sprinkler', st.plots[4].c, st.plots[4].r),
  },
  'plot-move': {
    setup: `${BUILD_READY}Object.assign(st.plots[0],{crop:'wheat',w:true,t:Date.now(),f:false,g:0});__G.farm.buildDeco()`,
    run: `const F=__G.farm,at=(c,r)=>F.toScreen(c*16+8,r*16+8),p=st.plots[0];F.moveStartP(p,at(p.c,p.r));F.moveTo(at(18,22));F.moveEnd()`,
    node: (a, st) => a.actMovePlot(st.plots[0], 18, 22),
  },
  /* Build mode's "All" (Dec 22): a drag with Move on carries every piece of the kind; Remove takes them all; Undo brings them back */
  'build-move-many': {
    setup: `${BUILD_READY}st.deco=[{k:'fence_h',c:3,r:18},{k:'fence_h',c:4,r:18},{k:'bench',c:8,r:18}];__G.farm.buildDeco()`,
    run: `__G.deco={k:null,erase:false,b:1,tab:'deco',pv:null,sel:{x:st.deco[0],all:true,mv:true}};${GROUP}(3,18,4,20)`,
    node: (a, st) => a.actMoveMany(st.deco.slice(0, 2), 1, 2),
  },
  'build-move-many-refused-blocked': {
    setup: `${BUILD_READY}st.deco=[{k:'fence_h',c:3,r:18},{k:'fence_h',c:4,r:18},{k:'bench',c:8,r:18}];__G.farm.buildDeco()`,
    run: `__G.deco={k:null,erase:false,b:1,tab:'deco',pv:null,sel:{x:st.deco[0],all:true,mv:true}};${GROUP}(3,18,7,18)`,
    node: (a, st) => a.actMoveMany(st.deco.slice(0, 2), 4, 0),
  },
  'build-move-many-plots': {
    setup: `${BUILD_READY}Object.assign(st.plots[0],{crop:'wheat',w:true,t:Date.now(),f:false,g:0});st.deco=[{k:'sprinkler',c:st.plots[1].c,r:st.plots[1].r}];__G.farm.buildDeco()`,
    run: `__G.deco={k:null,erase:false,b:1,tab:'farm',pv:null,sel:{x:st.plots[0],all:true,mv:true}};${GROUP}(10,10,10,17)`,
    node: (a, st) => a.actMoveMany(st.plots.slice(), 0, 7),
  },
  'build-remove-many': {
    setup: `${BUILD_READY}st.deco=[{k:'fence_h',c:3,r:18},{k:'bench',c:8,r:18},{k:'fence_h',c:4,r:18}];__G.farm.buildDeco();${ERASE}`,
    run: `__G.ui.rmGroup(st.deco.filter(o=>o.k==='fence_h'))`,
    node: (a, st) => a.actRemoveMany(st.deco.filter((o) => o.k === 'fence_h')),
  },
  'build-remove-many-undo': {
    setup: `${BUILD_READY}st.deco=[{k:'fence_h',c:3,r:18},{k:'fence_h',c:4,r:18}];__G.farm.buildDeco();${ERASE}`,
    run: `__G.ui.rmGroup(st.deco.slice());__G.ui.decoUndo()`,
    node: (a, st) => { const rc = a.actRemoveMany(st.deco.slice()); return a.actRestoreMany(rc); },
  },
  'plot-store': {
    setup: `${BUILD_READY}${ERASE}`,
    run: `__G.ui.decoTap(st.plots[2].c,st.plots[2].r)`,
    node: (a, st) => a.actStorePlot(st.plots[2]),
  },
  'plot-store-planted': {
    setup: `${BUILD_READY}Object.assign(st.plots[2],{crop:'wheat',w:true,t:Date.now(),f:false,g:0});${ERASE}`,
    run: `__G.ui.decoTap(st.plots[2].c,st.plots[2].r)`,
    node: (a, st) => a.actStorePlot(st.plots[2]),
  },
  'plot-place': {
    setup: `${BUILD_READY}st.plots.pop();st.plotStock=1;${CARD('plot')}`,
    run: `__G.ui.decoTap(18,22)`,
    node: (a, st) => a.actPlacePlot(18, 22),
  },
  'home-move': {
    setup: `${BUILD_READY}__G.farm.buildDeco()`,
    run: `__G.deco={k:null,erase:false,b:1,tab:'bld',pv:null};const F=__G.farm,at=(c,r)=>F.toScreen(c*16+8,r*16+8);F.moveStartB(['home',200,240],at(12,14));F.moveTo(at(11,21));F.moveEnd()`,
    node: movedB('home', 11, 21),
  },
  'pet-bed-move': {
    setup: `${BUILD_READY}__G.farm.buildDeco()`,
    run: `__G.deco={k:null,erase:false,b:1,tab:'bld',pv:null};const F=__G.farm,at=(c,r)=>F.toScreen(c*16+8,r*16+8);F.moveStartB(['pet',102,330],at(6,20));F.moveTo(at(3,22));F.moveEnd()`,
    node: movedB('pet', 3, 22),
  },
  'mayor-house-move': {
    setup: `${BUILD_READY}__G.farm.buildDeco()`,
    run: `__G.deco={k:null,erase:false,b:1,tab:'bld',pv:null};const F=__G.farm,at=(c,r)=>F.toScreen(c*16+8,r*16+8);F.moveStartB(['mayor',280,137.6],at(17,8));F.moveTo(at(13,11));F.moveEnd()`,
    node: (a) => { a.planDecor(); return a.actMoveBuilding('mayor', 13, 11); },
  },
  'order-stand-move': {
    setup: `${BUILD_READY}__G.farm.buildDeco()`,
    run: `__G.deco={k:null,erase:false,b:1,tab:'bld',pv:null};const F=__G.farm,at=(c,r)=>F.toScreen(c*16+8,r*16+8);F.moveStartB(['stand',288,233.6],at(17,14));F.moveTo(at(15,22));F.moveEnd()`,
    node: movedB('stand', 15, 22),
  },
  /* QA, Dec 21: Pete could not leave after someone built on his spot (a step that throws fails the case) */
  'peddler-leaves-after-hop': {
    setup: `${BUILD_READY}st.gold=5000;st.deco=[];${CARD('bench')}`,
    run: `const F=__G.farm;F.spawnPed(true);const v=F.ped,c=v.spot.c;__G.ui.placeDecoAt(c,22);if(v.spot.c===c&&v.spot.r===22)throw new Error('Pete did not step aside');F.pedLeave();if(F.ped)throw new Error('Pete is still here')`,
    node: (a) => a.actPlaceDeco('bench', 24, 22),
  },
};


/* Phase 3A (Dec 20): Fish Monger boosts, journal claims and the town request, Mabel's stall and the wishing well. Captured on the game
   BEFORE these moved into 04b_rules.js. Town cases start from a fixed town state (board, shop day) for the capture day. */
const TOWN0 = (extra = '') => `st.town={day:'${DAY}',bought:{},sold:0,hello:{},wish:'',board:{k:'wheat',n:30,got:0,done:0,day:'${DAY}'}${extra}}`;
/* Press the first button in the open panel whose text (icons left out) matches `re`: shop prices and "Sell N <gold>" are computed. */
const TAP = (re) => `{const T=o=>typeof o.text==='string'?o.text.replace(/\\u200c/g,''):o.list?o.list.map(T).join(''):'';let h;const w=o=>{if(!o||!o.list)return;o.list.forEach(c=>{if(!h&&typeof c.onTap==='function'&&c.visible!==false&&${re}.test(T(c).trim()))h=c;w(c)})};w(__G.ui.modal);if(!h)throw new Error('no button ${re}');h.onTap()}`;
const TOWN_PRE = (s) => { Object.assign(s, { level: 10, xp: 0, gold: 1000 }); };
const POND_PRE = (tok) => (s) => { Object.assign(s, { level: 6, xp: 0 }); Object.assign(s.fish, { tut: 5, tok, log: { perch: 3, koi: 1 } }); };
const WALK = (re, test) => `{const h=[];const w=o=>{if(!o||!o.list)return;o.list.forEach(c=>{if(typeof c.onTap==='function'&&c.visible!==false&&(${test}))h.push(c);w(c)})};w(__G.ui.modal);if(!h[0])throw new Error('no button ${re}');h[0].onTap()}`;
const UTAP = (re) => WALK(re, `c.label&&${re}.test(c.label.text.replace(/\\u200c/g,''))`);
const FTAP = (re) => WALK(re, `!c.label&&${re}.test(String(c.onTap))`);
const HALL_PRE = (hall) => (s) => { TOWN_PRE(s); s.made = { ...(s.made || {}), jam: 1 }; s.hall = hall; }; // Dec 22: the Old Grange Hall
/* Town landmarks */
const LM_NEED = { gold: 200000, planks: 30, nails: 20, ore_copper: 20, ore_iron: 10 };
const LM_PRE = (m) => (s) => {
  Object.assign(s, { level: 26, xp: 0, gold: 300000, made: { ...(s.made || {}), jam: 1 }, home: { ...(s.home || {}), tier: 4 }, land: ['n', 's', 'w', 'e', 'nw', 'ne', 'sw', 'se'], study: { n: { crops: 6, harvest: 6, orders: 6 } } });
  s.hall = { cur: 5, g: 0, it: {}, end: 0, done: { rose: 1, pip: 1, walt: 1, fern: 1, bruno: 1 }, fest: 1, claimed: 1 };
  s.landmark = { id: null, need: null, g: {}, end: 0, done: {}, open: 'clock', ...JSON.parse(JSON.stringify(m)) }; // the farm remembers the one on offer within a second
  if (m) { s.deco = (s.deco || []).concat({ k: 'lm_clock', c: 22, r: 24 }); }
};
const CAFE_ITEMS = `['bread','jam','preserve','custard','stew','pie','cheese','butter','honeycake','cornbread','bpie','muffin','mocha','cocoacake','vpud'].forEach(k=>st.items[k]=9)`;
const TOWN_ITEMS = `Object.assign(st.items,{wheat:40,carrot:40,turnip:40,pumpkin:40,strawberry:40})`;
Object.assign(CASES, {
  'monger-buy-boost': {
    pre: (s) => { Object.assign(s, { level: 6, xp: 0 }); s.fish.tut = 5; s.fish.tok = 300; s.fish.boost.green = 1; },
    scene: 'fish',
    steps: [{ eval: `__G.fui.openMonger('boost')` }, { wait: 300 }, { eval: `__G.fui.buyBoost('green')` }],
  },
  'monger-buy-boost-refused': {
    pre: (s) => { Object.assign(s, { level: 6, xp: 0 }); s.fish.tut = 5; s.fish.tok = 5; },
    scene: 'fish',
    run: `__G.fui.buyBoost('friendly')`,
  },
  'journal-claim': {
    pre: (s) => { Object.assign(s, { level: 6, xp: 0 }); s.fish.tut = 5; s.fish.log = { perch: 3 }; s.fish.jc = { perch: 0 }; s.fish.jHint = 1; },
    scene: 'fish',
    steps: [{ eval: `__G.fui.openMonger('log')` }, { wait: 400 }, { click: 'Claim', nth: 0 }],
  },
  'pond-stock': {
    pre: POND_PRE(200), scene: 'fish',
    steps: [{ eval: `__G.fui.openMonger('pond')` }, { wait: 400 }, { eval: TAP('/^50$/').replace('__G.ui.modal', '__G.fui.modal') }],
  },
  'mount-buy': {
    pre: POND_PRE(200), scene: 'fish',
    steps: [{ eval: `__G.fui.openMonger('mount')` }, { wait: 400 }, { eval: TAP('/^40$/').replace('__G.ui.modal', '__G.fui.modal') }],
  },
  'tackle-buy': {
    pre: POND_PRE(120), scene: 'fish',
    steps: [{ eval: `__G.fui.openMonger('tackle')` }, { wait: 400 }, { eval: TAP('/^100$/').replace('__G.ui.modal', '__G.fui.modal') }],
  },
  'tackle-buy-refused': { pre: POND_PRE(90), scene: 'fish', run: `__G.fui.buyTackle('bob_acorn')` },
  'tackle-take-off': {
    pre: (s) => { POND_PRE(0)(s); s.tackle = { own: { bob_acorn: true, rod_bamboo: true }, on: { bob: 'bob_acorn', rod: 'rod_bamboo' } }; }, scene: 'fish',
    steps: [{ eval: `__G.fui.openMonger('tackle')` }, { wait: 400 }, { click: 'Remove', nth: 0 }],
  },
  'mount-buy-refused': { pre: POND_PRE(100), scene: 'fish', run: `__G.fui.buyMount('koi')` },
  'pond-stock-refused': { pre: POND_PRE(20), scene: 'fish', run: `__G.fui.stockFish('perch')` },
  'pond-pick-fish': {
    pre: (s) => { POND_PRE(0)(s); s.pondFish = { unlocked: { perch: true, koi: true }, displayMode: 'auto', selected: [] }; }, scene: 'fish',
    steps: [{ eval: `__G.fui.openMonger('pond')` }, { wait: 400 }, { click: 'Pick fish', nth: 0 }, { wait: 700 }, { eval: `__G.fui.footTap = null` } /* the clock stands still here, so the double-tap guard would never let go */, { click: 'Hide', nth: 0 }],
  },
  'town-board-give-complete': {
    pre: TOWN_PRE, setup: `${TOWN0()};st.items.wheat=40`,
    steps: [{ eval: `__G.ui.openQuests('town')` }, { wait: 300 }, { click: 'Give', nth: 0 }],
  },
  'town-board-give-partial': {
    pre: TOWN_PRE, setup: `${TOWN0()};st.items.wheat=12`,
    steps: [{ eval: `__G.ui.openQuests('town')` }, { wait: 300 }, { click: 'Give', nth: 0 }],
  },
  'town-shop-buy': {
    pre: TOWN_PRE, setup: TOWN0(),
    steps: [{ eval: `__G.ui.openMarket()` }, { wait: 300 }, { eval: TAP('/^\\d+$/') }],
  },
  'town-shop-buy-refused-gold': {
    pre: (s) => { TOWN_PRE(s); s.gold = 0; }, setup: TOWN0(),
    steps: [{ eval: `__G.ui.openMarket()` }, { wait: 300 }, { eval: TAP('/^\\d+$/') }],
  },
  'town-sell-wanted': {
    pre: TOWN_PRE, setup: `${TOWN0()};${TOWN_ITEMS}`,
    steps: [{ eval: `__G.ui.openMarket()` }, { wait: 300 }, { eval: TAP('/^Sell *\\d+/') }],
  },
  'mayor-greet': {
    pre: (s) => { TOWN_PRE(s); s.gdone = { ...(s.gdone || {}), mayor: 1 }; }, // her hint is done, so its timing is not part of the case
    steps: [{ eval: `__G.ui.openMayor()` }, { wait: 300 }, { click: 'Welcome!' }, { wait: 300 }],
    node: (a) => a.actMeetMayor(),
  },
  'hall-reveal': {
    pre: (s) => { TOWN_PRE(s); s.cleared = ['tree0@296,158', 'tree1@282,174', 'bush@311,142']; }, // the town's own trees, cleared when the farm opens
    run: `st.made=Object.assign(st.made||{},{jam:1});__G.farm.hallTick()`, // the farm's own tick reveals it as soon as there is jam
    node: (x, st) => { (st.made = st.made || {}).jam = 1; return x.actHallReveal(); },
  },
  'hall-give-goods': {
    pre: HALL_PRE({ cur: 0, g: 0, it: {}, end: 0, done: {} }), setup: `st.items.wheat=40`,
    steps: [{ eval: `__G.ui.openHall()` }, { wait: 300 }, { eval: TAP('/^Give ?40$/') }, { wait: 300 }],
    node: (x) => x.actHallGive('wheat', 40),
  },
  'hall-give-last': {
    pre: HALL_PRE({ cur: 0, g: 20000, it: { wheat: 300, carrot: 200, egg: 100 }, end: 0, done: {} }), setup: `st.items.egg=30`,
    steps: [{ eval: `__G.ui.openHall()` }, { wait: 300 }, { eval: UTAP('/^Give$/') }, { wait: 300 }],
    node: (x) => x.actHallGive('egg', 20),
  },
  'hall-open-room': {
    pre: HALL_PRE({ cur: 2, g: 80000, it: { pumpkin: 300, corn: 200, preserve: 60, cheese: 40 }, end: 1, done: { rose: 1, pip: 1 } }),
    steps: [{ eval: `__G.ui.openHall()` }, { wait: 300 }, { eval: UTAP('/^Open the room$/') }, { wait: 300 }],
    node: (x) => x.actHallOpen(),
  },
  'hall-open-last': { // the Grand Reopening
    pre: HALL_PRE({ cur: 4, g: 180000, it: { bread: 100, butter: 80, cornbread: 60, muffin: 50 }, end: 1, done: { rose: 1, pip: 1, walt: 1, fern: 1 } }),
    steps: [{ eval: `__G.ui.openHall()` }, { wait: 300 }, { eval: UTAP('/^Open the room$/') }, { wait: 300 }],
    node: (x) => x.actHallOpen(),
  },
  'landmark-place': { // the site goes down from Build mode and costs nothing
    pre: LM_PRE(null), setup: `st.seenB={};['mill','coop','barn','kitch','greenhouse','museum','loom','tailor','creamery','bakery'].forEach(k=>st.seenB[k]=1)`, // Build mode marks the cards of its open tab as seen
    run: `__G.ui.openLandmark();${UTAP('/^Choose a spot$/')};__G.ui.placeDecoAt(22,24)`,
    node: (x) => x.actPlaceDeco('lm_clock', 22, 24),
  },
  'landmark-give-planks': {
    pre: LM_PRE({ id: 'clock', need: LM_NEED, g: {}, end: 0, done: {} }), setup: `st.lum.planks=12`,
    steps: [{ eval: `__G.ui.openLandmark()` }, { wait: 300 }, { eval: TAP('/^Give ?12$/') }, { wait: 300 }],
    node: (x) => x.actLandmarkGive('planks', 12),
  },
  'landmark-give-last': { // the last gift starts the building
    pre: LM_PRE({ id: 'clock', need: LM_NEED, g: { ...LM_NEED, nails: 15 }, end: 0, done: {} }), setup: `st.nails=9`,
    steps: [{ eval: `__G.ui.openLandmark()` }, { wait: 300 }, { eval: TAP('/^Give ?5$/') }, { wait: 300 }],
    node: (x) => x.actLandmarkGive('nails', 5),
  },
  'landmark-celebrate': {
    pre: LM_PRE({ id: 'clock', need: LM_NEED, g: LM_NEED, end: 1, done: {} }),
    steps: [{ eval: `__G.ui.openLandmark()` }, { wait: 300 }, { eval: UTAP('/^Celebrate$/') }, { wait: 300 }],
    node: (x) => x.actLandmarkDone(),
  },
  'drive-give-tier': {
    pre: HALL_PRE({ cur: 5, g: 0, it: {}, end: 0, done: { rose: 1, pip: 1, walt: 1, fern: 1, bruno: 1 }, claimed: 1 }), setup: `st.gold=12000`,
    steps: [{ eval: `__G.ui.openHall()` }, { wait: 300 }, { eval: TAP('/^10000$/') }, { wait: 300 }],
    node: (x) => x.actDriveGive(0),
  },
  'drive-give-extra': { // all of this week's tiers are given (the week is set in the page, whatever day the save is on)
    pre: HALL_PRE({ cur: 5, g: 0, it: {}, end: 0, done: { rose: 1, pip: 1, walt: 1, fern: 1, bruno: 1 }, claimed: 1 }), setup: `st.gold=185000;[0,1,2].forEach(i=>actDriveGive(i))`,
    steps: [{ eval: `__G.ui.openHall()` }, { wait: 300 }, { eval: TAP('/^100000$/') }, { wait: 300 }],
    node: (x) => x.actDriveExtra(),
  },
  'drive-buy-decor': { // decor-only tokens go first: the price reads 2 of those and 2 tier tokens
    pre: HALL_PRE({ cur: 5, g: 0, it: {}, end: 0, done: { rose: 1, pip: 1, walt: 1, fern: 1, bruno: 1 }, claimed: 1, drive: { wk: 1, n: 3, tok: 5, dtok: 2 } }),
    steps: [{ eval: `__G.ui.openHall(0,'rew')` }, { wait: 300 }, { eval: TAP('/^22$/') }, { wait: 300 }],
    node: (x) => x.actDriveBuy('drive_sundial'),
  },
  'town-board-second': { // today's first request is done and the hall is whole: a second one, for something else
    pre: HALL_PRE({ cur: 5, g: 0, it: {}, end: 0, done: { rose: 1, pip: 1, walt: 1, fern: 1, bruno: 1 }, fest: 1, claimed: 1 }), setup: `st.made={wheat:1,jam:1};${TOWN0()};Object.assign(st.town.board,{got:30,done:1});st.items.jam=9`,
    steps: [{ eval: `__G.ui.openQuests('town')` }, { wait: 300 }, { eval: UTAP('/^Give$/') }, { wait: 300 }],
    node: (x) => x.actBoardGive(),
  },
  'hall-cafe-sell': {
    pre: HALL_PRE({ cur: 5, g: 0, it: {}, end: 0, done: { rose: 1, pip: 1, walt: 1, fern: 1, bruno: 1 }, claimed: 1 }), setup: CAFE_ITEMS,
    steps: [{ eval: `__G.ui.openHall()` }, { wait: 300 }, { eval: UTAP('/^Sell/') }, { wait: 300 }],
    node: (x) => x.actCafeSell(),
  },
  'town-wish': {
    pre: TOWN_PRE, setup: TOWN0(),
    run: `__G.ui.wish()`,
  },
  'town-wish-pet': {
    pre: (s) => { TOWN_PRE(s); s.pet.has = 1; }, setup: TOWN0(),
    run: `__G.ui.wish()`,
  },
  'town-wish-refused-today': {
    pre: TOWN_PRE, setup: TOWN0(`,wishN:1`).replace(`wish:''`, `wish:'${DAY}'`),
    run: `__G.ui.wish()`,
  },
});


/* Phase 3B (Dec 21): festival giving, pet (adopt, level, lock, reroll, auto reroll, dig) and Mabel's commission. Captured
   on the game BEFORE these moved into 04b_rules.js. UTAP presses the first button in the farm HUD popup whose label
   matches `re`; FTAP the first whose own tap handler's source matches `re` (the pet's lock buttons have no label). */
const FEST_PRE = (s) => { Object.assign(s, { level: 8, xp: 0 }); s.dev = Object.assign({}, s.dev, { fest: true }); };
const PET = (lv, more = {}) => (s) => {
  Object.assign(s, { level: 10, xp: 0, gold: 1000 });
  const slots = [{ k: 'gold', t: 2 }, { k: 'grow', t: 4 }, { k: 'xp', t: 1 }, { k: 'dbl', t: 0 }, { k: 'sta', t: 3 }, { k: 'bin', t: 5 }].slice(0, lv);
  Object.assign(s.pet, { has: 1, kind: 'cat', name: 'Biscuit', lv, slots, lock: slots.map(() => false), guided: 1 }, more);
};
// Since PR 10 commissions only ask for items made at least once, so the save has made the L8-L14 crops and eggs
const COMM_PRE = (s) => { TOWN_PRE(s); s.level = 14; s.mill.built = true; s.coop.built = true; s.made = { ...(s.made || {}), pumpkin: 1, strawberry: 1, corn: 1, egg: 1 }; };
const COMM_ITEMS = `Object.keys(st.items).forEach(k=>st.items[k]=60);st.items.bread=60;st.items.egg=60`;
const PED_PRE = (gold = 5000) => (s) => { Object.assign(s, { level: 12, xp: 0, gold }); };
const PED_SET = (a = 0, b = 0, c = 0) => `{const tn=Date.now();st.ped={t0:tn-60000,t1:tn+2400000,next:tn+20000000,items:[{k:'wheat',n:${a}},{k:'carrot',n:${b}},{k:'turnip',n:${c}}]}}`;
const PED_TAP = (n) => [{ eval: `__G.ui.openPed()` }, { wait: 300 }, { eval: WALK(`x${n}`, `c.qty===${n}`) }, { wait: 800 }]; // Pete's bundle buttons carry their size in qty
Object.assign(CASES, {
  'fest-give-first-tier': {
    pre: FEST_PRE, setup: `st.items.wheat=30`,
    steps: [{ eval: `__G.ui.openFest()` }, { wait: 300 }, { eval: UTAP('/^Give$/') }, { wait: 1600 }],
  },
  'fest-give-all-tiers': {
    pre: FEST_PRE, setup: `st.items.wheat=300`,
    steps: [{ eval: `__G.ui.openFest()` }, { wait: 300 }, { eval: UTAP('/^Give$/') }, { wait: 1600 }],
  },
  'fest-give-refused-full': {
    pre: FEST_PRE, setup: `st.items.wheat=30;st.fest={id:0,n:200,got:3}`, // festId() is 0 on the pinned capture day
    steps: [{ eval: `__G.ui.openFest()` }, { wait: 300 }, { eval: UTAP('/^Give( \\d+)?$/') }],
  },
  'pet-adopt': {
    pre: (s) => { Object.assign(s, { level: 10, xp: 0 }); },
    steps: [{ eval: `__G.ui.openPetAdopt()` }, { wait: 300 }, { click: 'Adopt!', nth: 0 }, { wait: 300 }],
  },
  'pet-level-up': {
    pre: PET(1, { mats: { scale: 3, pearl: 0, charm: 0 } }),
    steps: [{ eval: `__G.ui.openPet()` }, { wait: 300 }, { click: 'Level up', nth: 0 }],
  },
  'pet-level-up-refused': {
    pre: PET(2, { mats: { scale: 1, pearl: 0, charm: 0 } }),
    steps: [{ eval: `__G.ui.openPet()` }, { wait: 300 }, { click: 'Level up', nth: 0 }],
  },
  'pet-switch': {
    pre: PET(3, { lock: [true, false, false] }),
    steps: [{ eval: `__G.ui.openPet()` }, { wait: 300 }, { click: 'Change', nth: 0 }, { wait: 400 }, { eval: `__G.ui.openPetAdopt(['frenchie','Bean'])` }, { wait: 400 }, { click: 'Save', nth: 0 }],
  },
  'pet-lock': {
    pre: PET(3),
    steps: [{ eval: `__G.ui.openPet()` }, { wait: 300 }, { eval: FTAP('/lock/i') }],
  },
  'pet-lock-refused-last-open': {
    pre: PET(2, { lock: [true, false] }),
    steps: [{ eval: `__G.ui.openPet()` }, { wait: 300 }, { eval: FTAP('/lock/i').replaceAll('h[0]', 'h[1]') }],
  },
  'pet-reroll': {
    pre: PET(3, { lock: [true, false, false] }),
    steps: [{ eval: `__G.ui.openPet()` }, { wait: 300 }, { eval: UTAP('/^Reroll$/') }],
  },
  'pet-reroll-refused-gold': {
    pre: (s) => { PET(3)(s); s.gold = 10; },
    steps: [{ eval: `__G.ui.openPet()` }, { wait: 300 }, { eval: UTAP('/^Reroll$/') }],
  },
  'pet-auto-reroll': {
    pre: PET(2, { auto: { k: 'any', t: 6, max: 0 } }),
    steps: [{ eval: `__G.ui.openPetAuto()` }, { wait: 300 }, { click: 'Start', nth: 0 }, { wait: 2600 }],
  },
  'pet-dig': {
    // today's dig spot already rolled (the farm rolls it when it loads), so both sides start from it
    pre: (s) => { PET(1)(s); s.pet.dig = { day: DAY, x: 56, y: 313.6, done: 0 }; },
    steps: [{ wait: 300 }, { eval: `__G.farm.petSpr.busy=true;__G.farm.tapDig()` }, { wait: 500 }],
  },
  'comm-deliver': {
    pre: COMM_PRE, setup: `${TOWN0()};${COMM_ITEMS}`,
    steps: [{ eval: `__G.ui.openComm()` }, { wait: 300 }, { click: 'Deliver', nth: 0 }, { wait: 300 }],
  },
  'comm-deliver-pet': {
    pre: (s) => { COMM_PRE(s); s.pet.has = 1; }, setup: `${TOWN0()};${COMM_ITEMS}`,
    steps: [{ eval: `__G.ui.openComm()` }, { wait: 300 }, { click: 'Deliver', nth: 0 }, { wait: 300 }],
  },
  'comm-refused-short': {
    pre: COMM_PRE, setup: TOWN0(),
    steps: [{ eval: `__G.ui.openComm()` }, { wait: 300 }, { click: 'Deliver', nth: 0 }],
  },
  'comm-refused-done': {
    pre: COMM_PRE, setup: `${TOWN0(`,comm:'${DAY}'`)};${COMM_ITEMS}`,
    steps: [{ eval: `__G.ui.openComm()` }, { wait: 300 }, { click: 'Done for today', nth: 0 }],
  },
  // Produce Peddler: Pete is parked mid-visit (the frozen clock never reaches his end); buttons are 'x<bundle>\n<cost>'
  'ped-buy-10': { pre: PED_PRE(), setup: PED_SET(), steps: PED_TAP(10) },
  'ped-buy-50-discount': { pre: PED_PRE(), setup: PED_SET(), steps: PED_TAP(50) },
  'ped-buy-refused-gold': { pre: PED_PRE(5), setup: PED_SET(), steps: PED_TAP(10) },
  'ped-buy-refused-cap': { pre: PED_PRE(), setup: PED_SET(95), steps: PED_TAP(10) },
  'ped-buy-sold-out': { pre: PED_PRE(), setup: PED_SET(90, 95, 100), steps: PED_TAP(10) },
  'ped-done': { pre: PED_PRE(), setup: PED_SET(), steps: [{ eval: `__G.ui.openPed()` }, { wait: 300 }, { click: 'All done', nth: 0 }, { wait: 300 }] },
});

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

  /* ---- Phase 2B (captured on the game before the 2B extraction) ---- */
  // production: coop, barn, Jam Kitchen, Creamery (Loom panel)
  'coop-feed': {
    pre: (s) => { Object.assign(s, { level: 9, xp: 0 }); Object.assign(s.coop, { built: true, hens: [0, 0, 0], out: 0, first: false }); s.items.wheat = 5; },
    steps: [{ eval: `__G.ui.openCoop()` }, { wait: 600 }, { click: 'Feed' }],
  },
  'coop-feed-first': {
    pre: (s) => { Object.assign(s, { level: 9, xp: 0 }); Object.assign(s.coop, { built: true, hens: [0, 0, 0], out: 0, first: true }); s.items.wheat = 2; },
    steps: [{ eval: `__G.ui.openCoop()` }, { wait: 600 }, { click: 'Feed' }],
  },
  'coop-feed-refused-no-wheat': {
    pre: (s) => { Object.assign(s, { level: 9, xp: 0 }); Object.assign(s.coop, { built: true, hens: [0, 0, 0], out: 0, first: false }); s.items.wheat = 0; },
    steps: [{ eval: `__G.ui.openCoop()` }, { wait: 600 }, { eval: `{const L=[],w=o=>(o.list||[]).forEach(c=>{if(c.label)L.push(c.label.text.replace(/\\u200c/g,''));w(c)});w(__G.ui.modal);if(!L.includes('Get')||L.includes('Feed'))throw new Error('expected Get Wheat and no Feed, got '+L)}` }], // with no wheat the panel offers Get Wheat, not Feed; the refusal itself is the Node twin
  },
  'coop-collect-eggs': {
    pre: (s) => { Object.assign(s, { level: 9, xp: 0 }); Object.assign(s.coop, { built: true, hens: [1, 1, 0], out: 1, first: false }); },
    run: `__G.farm.collectEggs()`,
  },
  'barn-feed': {
    pre: (s) => { Object.assign(s, { level: 11, xp: 0 }); Object.assign(s.barn, { built: true, cows: [0, 0], out: 0, first: false }); s.items.wheat = 9; },
    steps: [{ eval: `__G.ui.openBarn()` }, { wait: 600 }, { click: 'Feed' }],
  },
  'barn-collect-milk': {
    pre: (s) => { Object.assign(s, { level: 11, xp: 0 }); Object.assign(s.barn, { built: true, cows: [1, 0], out: 1, first: false }); },
    run: `__G.farm.collectMilk()`,
  },
  'barn-collect-milk-wool': {
    pre: (s) => { Object.assign(s, { level: 21, xp: 0 }); Object.assign(s.barn, { built: true, cows: [1, 0], out: 2, first: false, sheep: [1, 0], wool: 1, sfirst: true }); },
    run: `__G.farm.collectMilk()`,
  },
  'kitchen-cook-jam': {
    pre: (s) => { Object.assign(s, { level: 13, xp: 0 }); Object.assign(s.kitch, { built: true, q: [], first: false }); s.items.strawberry = 7; },
    steps: [{ eval: `__G.ui.openKitchen()` }, { wait: 600 }, { clickNear: ['Cook', 'Strawberry Jam'] }],
  },
  'kitchen-collect': {
    pre: (s) => { Object.assign(s, { level: 13, xp: 0 }); Object.assign(s.kitch, { built: true, q: [{ r: 'jam', e: 1 }], first: false }); s.kitch.out.preserve = 2;
      s.hall = { cur: 0, g: 0, it: {}, end: 0, done: {} }; s.cleared = [...new Set([...(s.cleared || []), 'tree0@296,158', 'tree1@282,174', 'bush@311,142', 'tree0@392,142', 'tree1@359,126', 'tree0@326,174'])]; }, // the hall is already there, or the first jam would reveal it in the same second
    run: `__G.farm.collectKitch()`,
  },
  'mill-grind': {
    pre: (s) => { Object.assign(s, { level: 8, xp: 0 }); Object.assign(s.mill, { built: true, tut: 99, q: [], out: 0, first: false }); s.items.wheat = 14; },
    steps: [{ eval: `__G.ui.openMill()` }, { wait: 600 }, { click: 'Grind' }],
  },
  'mill-skip-ad': { // ad-skip owned, so the reward comes at once: the running batch finishes and the queue moves up
    pre: (s) => { Object.assign(s, { level: 8, xp: 0 }); Object.assign(s.mill, { built: true, tut: 99, q: [], out: 0, first: false }); s.shop = Object.assign({}, s.shop, { own: { adSkip: true } }); },
    setup: `st.mill.q=[Date.now()+120000,Date.now()+420000]`,
    steps: [{ eval: `__G.ui.openMill()` }, { wait: 600 }, { click: 'Skip' }],
  },
  'bakery-bake-bread': {
    pre: (s) => { Object.assign(s, { level: 8, xp: 0 }); Object.assign(s.mill, { built: true, tut: 99, q: [], out: 0, first: false }); s.deco.push({ k: 'bakery', c: 3, r: 26, f1: 1, q: [] }); s.items.flour = 5; },
    steps: [{ eval: `__G.ui.openLoom(__G.st.deco.find(o=>o.k==='bakery'))` }, { wait: 600 }, { click: 'Bake', nth: 0 }],
  },
  'creamery-make-cheese': {
    pre: (s) => { Object.assign(s, { level: 12, xp: 0 }); Object.assign(s.barn, { built: true }); s.deco.push({ k: 'creamery', c: 3, r: 26 }); s.items.milk = 5; },
    setup: `const o=st.deco.find(o=>o.k==='creamery');o.q=o.q||[]`, // the farm scene gives a placed Loom/Creamery its empty queue
    steps: [{ eval: `__G.ui.openLoom(__G.st.deco.find(o=>o.k==='creamery'))` }, { wait: 600 }, { click: 'Make', nth: 0 }],
  },
  'creamery-collect': {
    pre: (s) => { Object.assign(s, { level: 12, xp: 0 }); s.deco.push({ k: 'creamery', c: 3, r: 26, q: [{ k: 'cheese', s: 1, t: 2 }, { k: 'butter', s: 2, t: START + 300000 }] }); },
    steps: [{ eval: `__G.ui.openLoom(__G.st.deco.find(o=>o.k==='creamery'))` }, { wait: 600 }, { click: 'Collect' }],
  },
  // the red X on a running batch and its question
  // the question takes no answer in its first moment (double taps), so it opens a moment earlier on the game's clock
  'mill-cancel': {
    pre: (s) => { Object.assign(s.fish, { sta: 200 }); Object.assign(s.lum, { en: 200 }); /* full: the clock moves back and forth in the steps, which would refill 0.8 s of it */ Object.assign(s, { level: 8, xp: 0 }); Object.assign(s.mill, { built: true, tut: 99, q: [], out: 0, first: false }); s.items.wheat = 1; },
    setup: `st.mill.q=[Date.now()+300000];st.mill.first0=750000`, // a batch in the save itself would be read as bread from before the Bakery
    steps: [{ eval: `__G.ui.openMill()` }, { wait: 600 }, { eval: '__fjClock.add(-800)' }, { eval: `${redX}[0].onTap()` }, { wait: 600 }, { eval: '__fjClock.add(800)' }, { click: 'Cancel it' }],
  },
  'bakery-cancel-waiting': {
    pre: (s) => { Object.assign(s.fish, { sta: 200 }); Object.assign(s.lum, { en: 200 }); /* full: the clock moves back and forth in the steps, which would refill 0.8 s of it */ Object.assign(s, { level: 13, xp: 0 }); Object.assign(s.mill, { built: true, tut: 99, q: [], out: 0, first: false }); s.deco.push({ k: 'bakery', c: 3, r: 26, f1: 1, q: [{ k: 'bread', s: START - 300000, t: START + 300000 }, { k: 'bread', s: START + 300000, t: START + 900000 }] }); s.items.flour = 1; },
    steps: [{ eval: `__G.ui.openLoom(__G.st.deco.find(o=>o.k==='bakery'))` }, { wait: 600 }, { eval: '__fjClock.add(-800)' }, { eval: `${redX}[1].onTap()` }, { wait: 600 }, { eval: '__fjClock.add(800)' }, { click: 'Cancel it' }],
  },
  // the Book: its buttons do what the buildings' own menus do
  'book-redo-bread': {
    pre: (s) => { Object.assign(s, { level: 8, xp: 0, last: { bakery: 'bread' } }); Object.assign(s.mill, { built: true, tut: 99, q: [], out: 0, first: false }); s.deco.push({ k: 'bakery', c: 3, r: 26, f1: 1, q: [] }); s.items.flour = 5; },
    steps: [{ eval: `__G.ui.enterBook()` }, { wait: 600 }, { eval: `__G.ui.bookTray.list.filter(b=>b.itemKey==='bakery')[1].onTap()` }],
  },
  'book-restart-all': {
    pre: (s) => { Object.assign(s, { level: 13, xp: 0, last: { bakery: 'bread' } }); Object.assign(s.mill, { built: true, tut: 99, q: [], out: 0, first: false }); Object.assign(s.coop, { built: true, hens: [0, 0, 0], out: 0, first: false }); s.deco.push({ k: 'bakery', c: 3, r: 26, f1: 1, q: [] }); Object.assign(s.items, { flour: 5, wheat: 7 }); },
    steps: [{ eval: `__G.ui.enterBook()` }, { wait: 600 }, { eval: `__G.ui.bookAll.onTap()` }],
  },
  'book-collect-all': {
    pre: (s) => { Object.assign(s, { level: 13, xp: 0, made: { ...s.made, flour: 1 } }); Object.assign(s.mill, { built: true, tut: 99, q: [], out: 0, first: false }); Object.assign(s.coop, { built: true, hens: [1, 1, 0], out: 1, first: false }); Object.assign(s.barn, { built: true, cows: [1, 0], out: 1, first: false });
      s.deco.push({ k: 'bakery', c: 3, r: 26, f1: 1, q: [{ k: 'bread', s: 1, t: 2 }, { k: 'pie', s: 2, t: START + 300000 }] }); },
    setup: `st.mill.out=6`, // a flour count in the save itself would be read as bread from before the Bakery
    steps: [{ eval: `__G.ui.enterBook()` }, { wait: 600 }, { eval: `__G.ui.bookAll.onTap()` }],
  },
  // building upgrades and the farmhouse
  'upgrade-mill': {
    pre: (s) => { Object.assign(s, { level: 8, xp: 0, gold: 250, nails: 1 }); Object.assign(s.mill, { built: true, tut: 99, first: false, lv: 0 }); s.lum.planks = 3; },
    steps: [{ eval: `__G.ui.openMillUp()` }, { wait: 600 }, { click: 'Upgrade' }],
  },
  'upgrade-mill-refused-planks': {
    pre: (s) => { Object.assign(s, { level: 8, xp: 0, gold: 250, nails: 1 }); Object.assign(s.mill, { built: true, tut: 99, first: false, lv: 0 }); s.lum.planks = 1; },
    steps: [{ eval: `__G.ui.openMillUp()` }, { wait: 600 }, { click: 'Upgrade' }],
  },
  'upgrade-mill-refused-level': {
    pre: (s) => { Object.assign(s, { level: 9, xp: 0, gold: 900, nails: 5 }); Object.assign(s.mill, { built: true, tut: 99, first: false, lv: 1 }); s.lum.planks = 9; },
    steps: [{ eval: `__G.ui.openMillUp()` }, { wait: 600 }, { click: 'Upgrade' }],
  },
  'upgrade-coop': {
    pre: (s) => { Object.assign(s, { level: 10, xp: 0, gold: 400, nails: 2 }); Object.assign(s.coop, { built: true, hens: [0, 5, 0], out: 0, first: false }); s.lum.planks = 2; },
    steps: [{ eval: `__G.ui.openCoopUp()` }, { wait: 600 }, { click: 'Upgrade' }],
  },
  'upgrade-barn': {
    pre: (s) => { Object.assign(s, { level: 12, xp: 0, gold: 700, nails: 2 }); Object.assign(s.barn, { built: true, cows: [0, 0], out: 0, first: false }); s.lum.planks = 4; },
    steps: [{ eval: `__G.ui.openBarnUp()` }, { wait: 600 }, { click: 'Upgrade' }],
  },
  'upgrade-kitchen': {
    pre: (s) => { Object.assign(s, { level: 14, xp: 0, gold: 600, nails: 2 }); Object.assign(s.kitch, { built: true, first: false }); s.lum.planks = 3; },
    steps: [{ eval: `__G.ui.openKitchUp()` }, { wait: 600 }, { click: 'Upgrade' }],
  },
  'upgrade-creamery': {
    pre: (s) => { Object.assign(s, { level: 12, xp: 0, gold: 450, nails: 1 }); s.deco.push({ k: 'creamery', c: 3, r: 26 }); s.lum.planks = 2; },
    steps: [{ eval: `__G.ui.openWsUp(__G.st.deco.find(o=>o.k==='creamery'))` }, { wait: 600 }, { click: 'Upgrade' }],
  },
  'home-upgrade-cottage': {
    pre: (s) => { Object.assign(s, { level: 7, xp: 0, gold: 10 }); Object.assign(s.mill, { built: true, tut: 99, first: false }); s.lum.planks = 4; },
    run: `__G.ui.upgradeHome()`,
  },
  'home-upgrade-refused-goals': {
    pre: (s) => { Object.assign(s, { level: 7, xp: 0, gold: 10 }); s.lum.planks = 4; },
    run: `__G.ui.upgradeHome()`,
  },
  // Blacksmith: nails for gold, tool upgrades
  'smith-buy-nail': {
    pre: (s) => { Object.assign(s, { level: 12, xp: 0, gold: 300, nails: 0 }); s.smith.intro = true; },
    steps: [{ eval: `__G.ui.openSmith('nails')` }, { wait: 600 }, { eval: `__G.ui.buyNailGold()` }],
  },
  'smith-buy-nail-fourth': {
    pre: (s) => { Object.assign(s, { level: 12, xp: 0, gold: 900, nails: 0 }); s.smith.intro = true; s.smith.bought = 3; },
    steps: [{ eval: `__G.ui.openSmith('nails')` }, { wait: 600 }, { eval: `__G.ui.buyNailGold()` }],
  },
  'smith-buy-nail-refused-daily-cap': {
    pre: (s) => { Object.assign(s, { level: 12, xp: 0, gold: 900, nails: 0 }); s.smith.intro = true; s.smith.bought = 6; },
    steps: [{ eval: `__G.ui.openSmith('nails')` }, { wait: 600 }, { eval: `__G.ui.buyNailGold()` }],
  },
  // a full stamp card: its next piece, then (all six earned) the player's pick; both wait in the Build list.
  // Ends at the hand-in: opening Build mode afterwards marks its cards as seen, which is not part of the rule
  'stamp-card-next': {
    pre: (s) => { Object.assign(s, { level: 12, xp: 0 }); s.shop.stamps = 21; s.shop.stampGot = 2; },
    steps: [{ eval: `__G.ui.goBuild=()=>{};__G.ui.openStamps()` }, { wait: 900 }, { click: 'Place' }, { wait: 300 }],
  },
  'stamp-card-pick': {
    pre: (s) => { Object.assign(s, { level: 12, xp: 0 }); s.shop.stamps = 20; s.shop.stampGot = 6; s.festOwn = { stamp_cat: 1 }; },
    steps: [{ eval: `__G.ui.goBuild=()=>{};__G.ui.openStamps('stamp_cat')` }, { wait: 900 }, { click: 'Place' }, { wait: 300 }],
  },
  // the paid pouch (test store, no charge) and the daily ad nail
  'smith-pouch': {
    pre: (s) => { Object.assign(s, { level: 12, xp: 0, gold: 900, nails: 0 }); s.smith.intro = true; s.smith.bought = 6; },
    steps: [{ eval: `__G.ui.openSmith('nails')` }, { wait: 900 }, { clickChild: '$0.99' }, { wait: 900 }, { clickChild: 'Buy$0.99' }],
  },
  'smith-pouch-capped': {
    pre: (s) => { Object.assign(s, { level: 12, xp: 0, gold: 900, nails: 0 }); s.smith.intro = true; s.smith.bought = 6; s.shop.pw = { wk: WEEK, n: 2 }; },
    steps: [{ eval: `__G.ui.openSmith('nails')` }, { wait: 900 }, { click: 'Sold out' }, { wait: 900 }, { clickChild: 'Buy$0.99' }],
  },
  'smith-pouch-refused-forged-left': {
    pre: (s) => { Object.assign(s, { level: 12, xp: 0, gold: 900, nails: 0 }); s.smith.intro = true; s.smith.bought = 5; },
    steps: [{ eval: `__G.ui.openSmith('nails')` }, { wait: 900 }, { clickChild: '$0.99' }, { wait: 900 }],
  },
  'smith-nail-ad': {
    pre: (s) => { Object.assign(s, { level: 12, xp: 0, gold: 900, nails: 0 }); s.smith.intro = true; s.shop.own = { adSkip: true }; },
    steps: [{ eval: `__G.ui.openSmith('nails')` }, { wait: 900 }, { click: 'Claim' }],
  },
  'smith-nail-ad-used': {
    pre: (s) => { Object.assign(s, { level: 12, xp: 0, gold: 900, nails: 0 }); s.smith.intro = true; s.shop.own = { adSkip: true }; s.shop.nailAd = DAY; },
    steps: [{ eval: `__G.ui.openSmith('nails')` }, { wait: 900 }, { click: 'Used' }],
  },
  'smith-upgrade-tool': {
    pre: (s) => { Object.assign(s, { level: 12, xp: 0, gold: 800, nails: 2 }); s.smith.intro = true; },
    steps: [{ eval: `__G.ui.openSmith('tools')` }, { wait: 600 }, { eval: `__G.ui.upgradeTool('can')` }],
  },
  'smith-upgrade-tool-refused-nails': {
    pre: (s) => { Object.assign(s, { level: 12, xp: 0, gold: 800, nails: 0 }); s.smith.intro = true; },
    steps: [{ eval: `__G.ui.openSmith('tools')` }, { wait: 600 }, { eval: `__G.ui.upgradeTool('scythe')` }],
  },
  // daily quests, achievements, daily gift
  'quest-claim': {
    pre: (s) => { Object.assign(s, { level: 5, xp: 0 }); pinStart(s); s.quest.list[1].p = 3; },
    steps: [{ eval: `__G.ui.openQuests()` }, { wait: 600 }, { clickNear: ['Claim', 'villager orders'] }],
  },
  'quest-claim-chest': {
    pre: (s) => { Object.assign(s, { level: 5, xp: 0 }); pinStart(s); s.quest.list.forEach((x) => { x.p = x.n; x.claimed = true; }); },
    steps: [{ eval: `__G.ui.openQuests()` }, { wait: 600 }, { click: 'Claim' }],
  },
  'ach-claim': {
    pre: (s) => { Object.assign(s, { level: 5, xp: 0 }); s.stats = { harvest: 60 }; s.achSeen = { harvest: 1 }; },
    steps: [{ eval: `__G.ui.openAch()` }, { wait: 600 }, { click: 'Claim' }],
  },
  'ach-claim-all': {
    pre: (s) => { Object.assign(s, { level: 5, xp: 0 }); s.stats = { harvest: 600, order: 12 }; s.achSeen = { harvest: 2, order: 1 }; s.achC = { harvest: 1 }; },
    steps: [{ eval: `__G.ui.openAch()` }, { wait: 600 }, { click: 'Claim all' }],
  },
  // the Blue Ribbon Book: a prize it has reached goes to the free decor stock
  'ribbon-claim': {
    pre: (s) => { Object.assign(s, { level: 24, xp: 0 }); s.made = {}; for (const k of 'wheat carrot turnip pumpkin strawberry corn blueberry sunflower lavender bread flour egg milk honey jam pie cheese butter apple peach wool cloth'.split(' ')) s.made[k] = 1; for (const k of ['minnow', 'perch', 'carp', 'trout', 'koi', 'moonfin', 'crystal_pike', 'sun_koi']) s.fish.log[k] = 1; s.rib = { got: {}, seen: 1 }; s.gdone = { ribbon: 1 }; },
    steps: [{ eval: `__G.ui.openAch(0,'rib')` }, { wait: 600 }, { click: 'Claim' }, { wait: 300 }],
    node: (x) => x.actRibClaim(0),
  },
  'login-claim': {
    pre: (s) => { Object.assign(s, { level: 5, xp: 0 }); s.login = { last: '', n: 2 }; },
    steps: [{ eval: `__G.ui.openLogin()` }, { wait: 600 }, { click: 'Open gift' }],
  },
  'login-claim-refused-today': {
    pre: (s) => { Object.assign(s, { level: 5, xp: 0 }); s.login = { last: '2027-03-01', n: 3 }; },
    steps: [{ eval: `__G.ui.openLogin()` }, { wait: 600 }, { click: 'See you tomorrow' }],
  },
  /* Phase 3C: honey, fruit, compost, the greenhouse and sheep, captured on the scene code before their rules moved. */
  'hive-collect': {
    pre: (s) => { Object.assign(s, { level: 12, xp: 0 }); s.deco.push({ k: 'beehive', c: 3, r: 26, h: 2, t: START - 60000 }); },
    run: `${OBJ('hive', 'tapHive')}`,
  },
  'hive-collect-refused-empty': {
    pre: (s) => { Object.assign(s, { level: 12, xp: 0 }); s.deco.push({ k: 'beehive', c: 3, r: 26, h: 0, t: START - 60000 }); },
    run: `${OBJ('hive', 'tapHive')}`,
  },
  'fruit-pick': {
    pre: (s) => { Object.assign(s, { level: 12, xp: 0 }); s.deco.push({ k: 'tree_apple', c: 3, r: 26, p: START - 864e5, f: START - 864e5 }); },
    run: `const im=__G.farm.decoObjs.find(x=>x.ft);__G.farm.tapFruit(im.ft,im,{name:'Apple Tree',f:0,fruit:'apple'})`,
  },
  'fruit-pick-refused-growing': {
    pre: (s) => { Object.assign(s, { level: 12, xp: 0 }); s.deco.push({ k: 'tree_peach', c: 3, r: 26, p: START - 864e5, f: START - 60000 }); },
    run: `const im=__G.farm.decoObjs.find(x=>x.ft);__G.farm.tapFruit(im.ft,im,{name:'Peach Tree',f:4,fruit:'peach'})`,
  },
  'compost-add': {
    pre: (s) => { Object.assign(s, { level: 12, xp: 0 }); s.items.wheat = 37; s.deco.push({ k: 'compost', c: 3, r: 26 }); },
    steps: [{ eval: `__G.ui.openComp(st.deco.find(o=>o.k==='compost'))` }, { wait: 600 }, { clickChild: '37' }],
  },
  'compost-add-fills': {
    pre: (s) => { Object.assign(s, { level: 12, xp: 0 }); s.items.wheat = 37; s.deco.push({ k: 'compost', c: 3, r: 26, cm: 7 }); },
    steps: [{ eval: `__G.ui.openComp(st.deco.find(o=>o.k==='compost'))` }, { wait: 600 }, { clickChild: '37' }],
  },
  // one watered crop, one dry crop, one empty plot
  'compost-spread': {
    pre: (s) => { Object.assign(s, { level: 12, xp: 0 }); s.deco.push({ k: 'compost', c: 3, r: 26, cm: 10, ct: 1 }); s.plots.forEach((p) => Object.assign(p, { crop: null, w: false, t: 0, f: false, g: 0 })); Object.assign(s.plots[0], { crop: 'pumpkin', w: true, t: START - 30000 }); Object.assign(s.plots[1], { crop: 'pumpkin' }); },
    run: `${OBJ('comp', 'tapComp')}`,
  },
  'compost-spread-refused-no-crops': {
    pre: (s) => { Object.assign(s, { level: 12, xp: 0 }); s.deco.push({ k: 'compost', c: 3, r: 26, cm: 10, ct: 1 }); s.plots.forEach((p) => Object.assign(p, { crop: null, w: false, t: 0, f: false, g: 0 })); },
    run: `${OBJ('comp', 'tapComp')}`,
  },
  'greenhouse-plant': {
    pre: (s) => { Object.assign(s, { level: 18, xp: 0, gold: 500 }); s.deco.push({ k: 'greenhouse', c: 3, r: 26, lv: 2, s: [{ k: 'cocoa', t: START, m: 1 }, null, null, null] }); },
    steps: [{ eval: `__G.ui.openGreenhouse(st.deco.find(o=>o.k==='greenhouse'))` }, { wait: 600 }, { clickChild: '120' }],
  },
  'greenhouse-plant-refused-gold': {
    pre: (s) => { Object.assign(s, { level: 18, xp: 0, gold: 119 }); s.deco.push({ k: 'greenhouse', c: 3, r: 26, s: [null, null, null, null] }); },
    steps: [{ eval: `__G.ui.openGreenhouse(st.deco.find(o=>o.k==='greenhouse'))` }, { wait: 600 }, { clickChild: '120' }],
  },
  'greenhouse-plant-refused-full': {
    pre: (s) => { Object.assign(s, { level: 18, xp: 0, gold: 900 }); s.deco.push({ k: 'greenhouse', c: 3, r: 26, s: [0, 1, 2, 3].map(() => ({ k: 'cocoa', t: START, m: 1 })) }); },
    steps: [{ eval: `__G.ui.openGreenhouse(st.deco.find(o=>o.k==='greenhouse'))` }, { wait: 600 }, { clickChild: '120' }],
  },
  // two ripe beds and one still growing; the Muskie journal bonus can add one more per bed
  'greenhouse-collect': {
    pre: (s) => { Object.assign(s, { level: 18, xp: 0 }); s.fish.jc = { muskie: 3 }; s.fish.log.muskie = 99; s.deco.push({ k: 'greenhouse', c: 3, r: 26, lv: 1, s: [{ k: 'coffee', t: START - 1728e5, m: 1 }, { k: 'orchid', t: START - 1728e5, m: 1 }, { k: 'cocoa', t: START, m: 1 }, null] }); },
    run: `${OBJ('gh', 'tapGH')}`,
  },
  'sheep-buy': {
    pre: (s) => { Object.assign(s, { level: 21, xp: 0, gold: 1300, nails: 3 }); Object.assign(s.barn, { built: true, cows: [0, 0], out: 0, first: false }); s.lum.planks = 7; },
    steps: [{ eval: `__G.ui.openSheepBuy()` }, { wait: 600 }, { click: 'Buy' }],
  },
  // a level 3 barn: the last upgrade brings the fourth sheep, the running timers stay
  'sheep-upgrade-barn': {
    pre: (s) => { Object.assign(s, { level: 21, xp: 0, gold: 3000, nails: 9 }); Object.assign(s.barn, { built: true, lv: 2, cows: [0, START + 6e5, 0, 0], out: 0, first: false, sheep: [START + 9e5, 0, 0], wool: 1 }); s.lum.planks = 13; },
    steps: [{ eval: `__G.ui.openBarnUp()` }, { wait: 600 }, { click: 'Upgrade' }],
  },
  'sheep-buy-refused-nails': {
    pre: (s) => { Object.assign(s, { level: 21, xp: 0, gold: 1300, nails: 1 }); Object.assign(s.barn, { built: true, cows: [0, 0], out: 0, first: false }); s.lum.planks = 7; },
    steps: [{ eval: `__G.ui.openSheepBuy()` }, { wait: 600 }, { click: 'Buy' }],
  },
  // already shared rules the players start using in 3C
  'barn-feed-sheep': {
    pre: (s) => { Object.assign(s, { level: 21, xp: 0 }); Object.assign(s.barn, { built: true, cows: [0, 0], out: 0, first: false, sheep: [0, 0], wool: 0 }); s.items.wheat = 11; },
    steps: [{ eval: `__G.ui.openBarn()` }, { wait: 600 }, { click: 'Feed' }],
  },
  'loom-make-cloth': {
    pre: (s) => { Object.assign(s, { level: 21, xp: 0 }); s.deco.push({ k: 'loom', c: 3, r: 26, q: [] }); s.items.wool = 4; },
    steps: [{ eval: `__G.ui.openLoom(st.deco.find(o=>o.k==='loom'))` }, { wait: 600 }, { click: 'Make', nth: 0 }],
  },
  'tailor-make-rug': {
    pre: (s) => { Object.assign(s, { level: 21, xp: 0 }); s.deco.push({ k: 'loom', c: 3, r: 26, lv: 2, v: 2, q: [] }, { k: 'tailor', c: 7, r: 26, q: [] }); s.items.cloth = 4; },
    steps: [{ eval: `__G.ui.openLoom(st.deco.find(o=>o.k==='tailor'),'rug')` }, { wait: 600 }, { click: 'Make', nth: 0 }],
  },
  'tailor-collect': {
    pre: (s) => { Object.assign(s, { level: 21, xp: 0 }); s.deco.push({ k: 'loom', c: 3, r: 26, v: 2, q: [] }, { k: 'tailor', c: 7, r: 26, q: [{ k: 'sweater', s: 1, t: 2 }, { k: 'rug', s: 2, t: START + 300000 }] }); },
    steps: [{ eval: `__G.ui.openLoom(st.deco.find(o=>o.k==='tailor'))` }, { wait: 600 }, { click: 'Collect' }],
  },
  'upgrade-greenhouse': {
    pre: (s) => { Object.assign(s, { level: 18, xp: 0, gold: 900, nails: 3 }); s.deco.push({ k: 'greenhouse', c: 3, r: 26, s: [null, null, null, null] }); s.lum.planks = 4; },
    steps: [{ eval: `__G.ui.openWsUp(st.deco.find(o=>o.k==='greenhouse'))` }, { wait: 600 }, { click: 'Upgrade' }],
  },
  /* Phase 3D: the Market Wagon, the mine, the Jeweler and the Museum, captured on the scene code before their rules moved. */
  'wagon-arrive': {
    pre: (s) => { Object.assign(s, { level: 19, xp: 0, wagon: { cr: null, n: 0, pd: DAY } }); s.mill.built = true; s.mill.v2 = 1; s.coop.built = true; },
    run: `st.wagon.pd='2000-01-01';__G.farm.qbFx()`,
  },
  'wagon-fill': {
    pre: WAGON(CRATES(), { wheat: 30 }),
    steps: [{ eval: `__G.ui.openQuests('market')` }, { wait: 600 }, { click: 'Fill', nth: 0 }],
  },
  'wagon-fill-refused-short': {
    pre: WAGON(CRATES(), { jam: 5 }),
    run: `actWagFill(2)`, // the menu shows Get instead of Fill while the crop is short
  },
  'wagon-swap': {
    pre: WAGON(CRATES()),
    steps: [{ eval: `__G.ui.openQuests('market')` }, { wait: 600 }, { eval: REROLL_ICON }],
  },
  'wagon-send': {
    pre: WAGON(CRATES().map((c) => ({ ...c, done: 1 }))),
    steps: [{ eval: `__G.ui.openQuests('market')` }, { wait: 600 }, { click: 'Send crates' }],
  },
  'wagon-send-refused-unpacked': {
    pre: WAGON(CRATES()),
    steps: [{ eval: `__G.ui.openQuests('market')` }, { wait: 600 }, { click: 'Send crates' }],
  },
  'mine-first-hit': { pre: MINE({}), scene: 'mine', run: `__G.mw.hit()` },
  'mine-hit-refused-no-energy': { pre: MINE({ en: 5 }), scene: 'mine', run: `__G.mw.hit()` },
  // the last hit breaks the rock and pays (the next rock rolls after a fade that the frozen capture clock never finishes: mine-next-rock)
  'mine-break-stone': { pre: MINE({ hits: 3, rock: 'stone' }), scene: 'mine', run: `__G.mw.hit()` },
  'mine-break-copper': { pre: MINE({ hits: 3 }), scene: 'mine', run: `__G.mw.hit()` },
  'mine-break-gold-best-pick': { pre: MINE({ hits: 1, pick: 2, rock: 'gold' }), scene: 'mine', run: `__G.mw.hit()` },
  'mine-break-gem': { pre: MINE({ hits: 2, pick: 1, rock: 'gem' }), scene: 'mine', run: `__G.mw.hit()` },
  'mine-next-rock': { pre: MINE({ pick: 1 }), scene: 'mine', run: `st.mine.rock=null;__G.mw.setRock()` },
  'mine-buy-pick': {
    pre: MINE({}, { gold: 700 }, { ore_copper: 13 }), scene: 'mine',
    steps: [{ eval: `__G.mui.openGemma()` }, { wait: 600 }, { click: 'Upgrade' }],
  },
  'mine-buy-pick-refused-ore': {
    pre: MINE({ pick: 1 }, { gold: 9000 }, { ore_iron: 12, ore_gold: 3 }), scene: 'mine',
    steps: [{ eval: `__G.mui.openGemma()` }, { wait: 600 }, { click: 'Get' }],
  },
  'mine-buy-lamp': {
    pre: MINE({ pick: 2 }, { gold: 700 }, { ore_copper: 16 }), scene: 'mine',
    steps: [{ eval: `__G.mui.openGemma()` }, { wait: 600 }, { click: 'Upgrade' }],
  },
  'mine-buy-sift': {
    pre: MINE({ pick: 2, lamp: 4 }, { gold: 700 }, { ore_iron: 31, ore_gold: 1 }), scene: 'mine',
    steps: [{ eval: `__G.mui.openGemma()` }, { wait: 600 }, { click: 'Upgrade' }],
  },
  'mine-ad-refill': { pre: MINE({ en: 4 }), setup: `st.dev.adSkip=true`, scene: 'mine', run: `__G.mui.adRefill()` },
  'mine-ad-refill-refused-used': { pre: MINE({ en: 4, adUsed: true }), setup: `st.dev.adSkip=true`, scene: 'mine', run: `__G.mui.adRefill()` },
  'jewel-make': {
    pre: JEWEL({}, 600, { gem_amethyst: 3, ore_gold: 3 }),
    steps: [{ eval: `__G.ui.openJeweler()` }, { wait: 600 }, { click: 'Make', nth: 0 }],
  },
  'jewel-make-ruby': {
    pre: JEWEL({}, 3000, { gem_ruby: 3, ore_gold: 4 }),
    steps: [{ eval: `__G.ui.openJeweler()` }, { wait: 600 }, { click: 'Make', nth: 2 }],
  },
  'jewel-make-refused-ore': {
    pre: JEWEL({}, 3000, { gem_emerald: 3, ore_gold: 1 }),
    run: `actJewelMake('ring',1)`, // the menu shows Get while ore is short
  },
  'jewel-new': {
    pre: JEWEL({ ring: { g: 0, k: 'grow', t: 1 } }, 600, { gem_emerald: 1, ore_gold: 2 }),
    steps: [{ eval: `__G.ui.openJeweler()` }, { wait: 600 }, { click: 'Remake' }],
  },
  // the menu opens on the best gem in the bag; the piece's own gem (the tab picked here) is the one that rerolls it
  'jewel-reroll': {
    pre: JEWEL({ ring: { g: 1, k: 'grow', t: 1 } }, 0, { gem_emerald: 2, gem_ruby: 1 }),
    steps: [{ eval: `__G.ui.jwG=1;__G.ui.openJeweler()` }, { wait: 600 }, { click: 'Reroll' }],
  },
  'jewel-reroll-refused-gem': {
    pre: JEWEL({ ring: { g: 1, k: 'grow', t: 1 } }, 0, { gem_ruby: 1 }),
    run: `actJewelReroll('ring')`, // the menu shows Get while the gem is short
  },
  // placing the last ready trophy with a new wing unseen stays on Trophies (QA, Dec 23)
  'museum-place-new-wing': {
    pre: (s) => { Object.assign(s, { level: 26, xp: 0, museum: { got: { golden: 1 } } }); s.stats = { golden: 10, harvest: 1500 }; s.achSeen = { golden: 2, harvest: 2, level: 9 }; s.deco.push({ k: 'museum', c: 3, r: 26 }); s.gdone = { ribbon: 1, wings: 1 }; },
    steps: [{ eval: `__G.ui.openMuseum()` }, { wait: 600 }, { click: 'Place' }, { wait: 600 }, { eval: `if(__G.st.museum.ws)throw new Error('the panel moved on to the Wings tab')` }],
    node: (x) => x.actPlaceTrophy('harvest'),
  },
  // the research desk (Rob, Dec 24): start, finish while away, an off button while one runs, and an old farm's Monger ranks
  'study-start': {
    pre: (s) => { Object.assign(s, { level: 13, xp: 0, gold: 9000, study: { n: { orders: 1 }, run: null } }); s.deco.push({ k: 'museum', c: 3, r: 26 }); s.gdone = { study: 1 }; },
    steps: [{ eval: `__G.ui.openMuseum(0,'study')` }, { wait: 600 }, { click: 'Start', nth: 2 }, { wait: 300 }],
    node: (x) => x.actStartStudy('orders'),
  },
  'study-start-refused-busy': {
    pre: (s) => { Object.assign(s, { level: 13, xp: 0, gold: 9000, study: { n: {}, run: { row: 'crops', end: START + 36e5 } } }); s.deco.push({ k: 'museum', c: 3, r: 26 }); s.gdone = { study: 1 }; },
    run: `actStartStudy('orders')`, // the button is off
  },
  'study-collect': {
    pre: (s) => { Object.assign(s, { level: 13, xp: 0, study: { n: { harvest: 2 }, run: { row: 'harvest', end: 1 } } }); s.deco.push({ k: 'museum', c: 3, r: 26 }); s.gdone = { study: 1 }; },
    steps: [{ eval: `__G.ui.openMuseum()` }, { wait: 600 }, { click: 'Collect' }, { wait: 300 }], // it opens on the tab with something to collect
    node: (x) => x.actCollectStudy(),
  },
  'study-old-ranks': {
    pre: (s) => { Object.assign(s, { level: 13, xp: 0 }); Object.assign(s.fish.boost, { green: 5, lucky: 3, friendly: 2 }); s.deco.push({ k: 'museum', c: 3, r: 26 }); s.gdone = { study: 1 }; },
    run: `actStartStudy('crops')`, // all six are done already
  },
  // Get on a recipe not learned yet opens the Recipe Book on its page (QA, Dec 23)
  'wing-get-unlearned': {
    pre: (s) => { Object.assign(s, { level: 26, xp: 0, museum: { got: {}, ws: 1, w: { bread: 1, honeycake: 1, jam: 1, preserve: 1, custard: 1, cheese: 1, butter: 1 } } }); s.kitch.built = true; s.friend = {}; s.deco.push({ k: 'museum', c: 3, r: 26 }); s.gdone = { ribbon: 1, wings: 1 }; },
    steps: [{ eval: `__G.ui.openWings(0,'pantry')` }, { wait: 600 }, { click: 'Get' }, { wait: 900 }, { eval: `{const L=[],w=o=>(o.list||[]).forEach(c=>{if(c.text)L.push(c.text.replace(/\\u200c/g,''));w(c)});w(__G.ui.modal);if(!L.includes('Recipe Book')||!L.includes('Veggie Stew')||!L.some(t=>/teaches this/.test(t)))throw new Error('expected Veggie Stew in the Recipe Book, got '+L)}` }],
    node: (x) => x.bookPage('stew'),
  },
  // the Museum's wings: a fish from the bag, then the keepsake of a full wing
  'wing-give-fish': {
    pre: (s) => { Object.assign(s, { level: 28, xp: 0, museum: { got: {}, ws: 2 } }); s.fish.log = { minnow: 3, koi: 1 }; s.fish.bag = { koi: 2 }; s.deco.push({ k: 'museum', c: 3, r: 26 }); s.gdone = { ribbon: 1, wings: 1 }; },
    steps: [{ eval: `__G.ui.openWings(0,'fish')` }, { wait: 600 }, { click: 'Give' }, { wait: 300 }],
    node: (x) => x.actWingGive('fish', 'koi'),
  },
  'wing-claim': {
    pre: (s) => { Object.assign(s, { level: 32, xp: 0, museum: { got: {}, ws: 3, w: { ore_copper: 1, ore_iron: 1, ore_gold: 1, gem_amethyst: 1, gem_emerald: 1, gem_ruby: 1 } } }); s.deco.push({ k: 'museum', c: 3, r: 26 }); s.gdone = { ribbon: 1, wings: 1 }; },
    steps: [{ eval: `__G.ui.openWings()` }, { wait: 600 }, { click: 'Claim' }, { wait: 300 }],
    node: (x) => x.actWingClaim('mine'),
  },
  'museum-place': {
    pre: (s) => { Object.assign(s, { level: 13, xp: 0, museum: { got: { golden: 1 } } }); s.stats = { golden: 10, harvest: 1500 }; s.achSeen = { golden: 2, harvest: 2 }; s.deco.push({ k: 'museum', c: 3, r: 26 }); },
    steps: [{ eval: `__G.ui.openMuseum()` }, { wait: 600 }, { click: 'Place' }],
  },
});

/* The same action through the shared rules (04b_rules.js), run headless by test/parity.test.js.
   `lv` = also run the level-up rule afterwards, as the scene does after its coin/level timers. */
const P0 = (st) => st.plots[0];
const DK = (st, k) => st.deco.find((o) => o.k === k);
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
  'land-buy': (a) => a.actBuyLand('n'),
  'land-buy-corner': (a) => a.actBuyLand('nw'),
  'land-buy-refused': (a) => a.actBuyLand('nw'),
  'buy-expansion': (a) => a.actBuyExpansion(0),
  'buy-expansion-refused': (a) => a.actBuyExpansion(0),
  'buy-expansion-planks': (a) => a.actBuyExpansion(4),
  'order-arrives': (a, st) => { st.nextOrder = 0; return a.orderTick(); },
  'order-fulfil': (a) => [a.actFulfilOrder(), a.levelUps()],
  'order-fulfil-levelup-friendship': (a) => [a.actFulfilOrder(), a.levelUps()],
  'letter-open': (a) => [a.actOpenLetter(), a.levelUps()],
  'friend-gift-arrives': (a) => [a.actFulfilOrder(), a.levelUps()],
  'friend-gift-open': (a) => [a.actOpenLetter(), a.levelUps()],
  'letter-open-levelup': (a) => [a.actOpenLetter(), a.levelUps()],
  'order-fulfil-refused-short': (a) => a.actFulfilOrder(),
  'order-fulfil-ad': (a) => [a.actFulfilOrder(2), a.levelUps()],
  'order-decline': (a) => a.actDeclineOrder(),
  'bin-sell-all': (a, st) => a.actSellBin('wheat', st.items.wheat),
  'bin-sell-one': (a) => a.actSellBin('wheat', 1),
  'mill-collect-flour': (a) => [a.actCollectFlour(), a.levelUps()],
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
  // Phase 2B
  'coop-feed': (a) => a.actFeedCoop(),
  'coop-feed-first': (a) => a.actFeedCoop(),
  'coop-feed-refused-no-wheat': (a) => a.actFeedCoop(),
  'coop-collect-eggs': (a) => [a.actCollectEggs(), a.levelUps()],
  'barn-feed': (a) => a.actFeedBarn(),
  'barn-collect-milk': (a) => [a.actCollectMilk(), a.levelUps()],
  'barn-collect-milk-wool': (a) => [a.actCollectMilk(), a.levelUps()],
  'kitchen-cook-jam': (a) => a.actCook('jam'),
  'kitchen-collect': (a) => [a.actCollectKitchen(), a.levelUps()],
  'mill-grind': (a) => a.actBake(),
  'mill-skip-ad': (a) => a.prodSkip('mill'),
  'bakery-bake-bread': (a, st) => a.actWsMake(st.deco.find((o) => o.k === 'bakery'), 'bread'),
  'creamery-make-cheese': (a, st) => a.actWsMake(st.deco.find((o) => o.k === 'creamery'), 'cheese'),
  'creamery-collect': (a, st) => [a.actWsCollect(st.deco.find((o) => o.k === 'creamery')), a.levelUps()],
  'mill-cancel': (a, st) => a.actProdCancel('mill', st.mill.q[0]),
  'bakery-cancel-waiting': (a, st) => { const o = st.deco.find((x) => x.k === 'bakery'); return a.actProdCancel('bakery', o.q[1].t, o); },
  'book-redo-bread': (a) => a.redoMax(['bakery']),
  'book-restart-all': (a) => a.redoMax(a.PRODS),
  'book-collect-all': (a) => [...['mill', 'coop', 'barn', 'bakery'].map((k) => a.actProdCollect(k)), a.levelUps()],
  'upgrade-mill': (a) => a.actUpgrade('mill'),
  'upgrade-mill-refused-planks': (a) => a.actUpgrade('mill'),
  'upgrade-mill-refused-level': (a) => a.actUpgrade('mill'),
  'upgrade-coop': (a) => a.actUpgrade('coop'),
  'upgrade-barn': (a) => a.actUpgrade('barn'),
  'upgrade-kitchen': (a) => a.actUpgrade('kitch'),
  'upgrade-creamery': (a, st) => a.actUpgrade('deco', st.deco.find((o) => o.k === 'creamery')),
  'home-upgrade-cottage': (a) => [a.actUpgradeHome(), a.levelUps()],
  'home-upgrade-refused-goals': (a) => a.actUpgradeHome(),
  'smith-buy-nail': (a) => a.actBuyNail(),
  'smith-buy-nail-fourth': (a) => a.actBuyNail(),
  'smith-buy-nail-refused-daily-cap': (a) => a.actBuyNail(),
  'stamp-card-next': (a) => a.actStampCard(),
  'stamp-card-pick': (a) => a.actStampCard('stamp_cat'),
  'smith-pouch': (a) => a.actBuyPouch(),
  'smith-pouch-capped': (a) => a.actBuyPouch(),
  'smith-pouch-refused-forged-left': (a) => a.actBuyPouch(),
  'smith-nail-ad': (a) => a.actNailAd(),
  'smith-nail-ad-used': (a) => a.actNailAd(),
  'smith-upgrade-tool': (a) => a.actUpgradeTool('can'),
  'smith-upgrade-tool-refused-nails': (a) => a.actUpgradeTool('scythe'),
  'quest-claim': (a) => a.actClaimQuest(1),
  'quest-claim-chest': (a) => a.actClaimQuestChest(),
  'ach-claim': (a) => a.actClaimAch('harvest'),
  'ach-claim-all': (a) => a.actClaimAllAch(),
  'login-claim': (a) => a.actClaimLogin(),
  'login-claim-refused-today': (a) => a.actClaimLogin(),
  // Phase 3A
  'monger-buy-boost': (a) => a.actBuyBoost('green'),
  'monger-buy-boost-refused': (a) => a.actBuyBoost('friendly'),
  'journal-claim': (a) => a.actClaimJournal('perch'),
  'pond-stock': (a) => a.actStockFish('perch'),
  'mount-buy': (a) => a.actBuyMount('perch'),
  'tackle-buy': (a) => a.actBuyTackle('bob_cork'),
  'tackle-buy-refused': (a) => a.actBuyTackle('bob_acorn'),
  'tackle-take-off': (a) => a.actWearTackle('bob_acorn', false),
  'mount-buy-refused': (a) => a.actBuyMount('koi'),
  'pond-stock-refused': (a) => a.actStockFish('perch'),
  'pond-pick-fish': (a) => [a.actPondMode('custom'), a.actPondPick('perch', false)],
  'town-board-give-complete': (a) => a.actBoardGive(),
  'town-board-give-partial': (a) => a.actBoardGive(),
  'town-shop-buy': (a) => a.actTownBuy(a.townStock()[0].id),
  'town-shop-buy-refused-gold': (a) => a.actTownBuy(a.townStock()[0].id),
  'town-sell-wanted': (a) => a.actTownSell(),
  'town-wish': (a) => a.actWish(),
  'town-wish-pet': (a) => a.actWish(),
  'town-wish-refused-today': (a) => a.actWish(),
  // Phase 3B
  'fest-give-first-tier': (a) => [a.actFestGive('wheat'), a.levelUps()],
  'fest-give-all-tiers': (a) => [a.actFestGive('wheat'), a.levelUps()],
  'fest-give-refused-full': (a) => a.actFestGive('wheat'),
  // the name is picked in the popup with Math.random (constant in captures, as G.rng is here); the farm then opens the dig spot
  'pet-adopt': (a) => { const r = a.actPetAdopt('cat', a.PET_NAMES.cat[Math.floor(a.grand() * 8)]); a.digSt(); return r; },
  'pet-level-up': (a) => a.actPetLevel(),
  'pet-level-up-refused': (a) => a.actPetLevel(),
  'pet-switch': (a) => a.actPetSwitch('frenchie', 'Bean'),
  'pet-lock': (a) => a.actPetLock(0),
  'pet-lock-refused-last-open': (a) => a.actPetLock(1),
  'pet-reroll': (a) => a.actPetReroll(),
  'pet-reroll-refused-gold': (a) => a.actPetReroll(),
  // Auto (max 0 = 10 rolls): reroll until petAutoHit finds a slot or the rolls run out, as openPetAuto's timer does
  'pet-auto-reroll': (a) => { const out = []; for (let n = 0; n < 10; n++) { const r = a.actPetReroll(); out.push(r); if (!r.ok || a.petAutoHit(r.out) != null) break; } return out; },
  'pet-dig': (a) => [a.actPetDig(), a.levelUps()],
  'comm-deliver': (a) => [a.actCommission(), a.levelUps()],
  'comm-deliver-pet': (a) => [a.actCommission(), a.levelUps()],
  'comm-refused-short': (a) => a.actCommission(),
  'comm-refused-done': (a) => a.actCommission(),
  'ped-buy-10': (a) => a.actPedBuy(0, 10, 0),
  'ped-buy-50-discount': (a) => a.actPedBuy(0, 50, 0.1),
  'ped-buy-refused-gold': (a) => a.actPedBuy(0, 10, 0),
  'ped-buy-refused-cap': (a) => a.actPedBuy(0, 10, 0),
  'ped-buy-sold-out': (a) => a.actPedBuy(0, 10, 0),
  'ped-done': (a) => a.actPedDone(),
  // Phase 3C
  'hive-collect': (a, st) => [a.actCollectHoney(DK(st, 'beehive')), a.levelUps()],
  'hive-collect-refused-empty': (a, st) => a.actCollectHoney(DK(st, 'beehive')),
  'fruit-pick': (a, st) => [a.actPickFruit(DK(st, 'tree_apple')), a.levelUps()],
  'fruit-pick-refused-growing': (a, st) => a.actPickFruit(DK(st, 'tree_peach')),
  'compost-add': (a, st) => a.actCompostAdd(DK(st, 'compost'), 'wheat'),
  'compost-add-fills': (a, st) => a.actCompostAdd(DK(st, 'compost'), 'wheat'),
  'compost-spread': (a, st) => a.actCompostSpread(DK(st, 'compost')),
  'compost-spread-refused-no-crops': (a, st) => a.actCompostSpread(DK(st, 'compost')),
  'greenhouse-plant': (a, st) => a.actGhPlant(DK(st, 'greenhouse'), 'coffee'),
  'greenhouse-plant-refused-gold': (a, st) => a.actGhPlant(DK(st, 'greenhouse'), 'coffee'),
  'greenhouse-plant-refused-full': (a, st) => a.actGhPlant(DK(st, 'greenhouse'), 'coffee'),
  'greenhouse-collect': (a, st) => [a.actGhCollect(DK(st, 'greenhouse')), a.levelUps()],
  'sheep-buy': (a) => a.actBuySheep(),
  'sheep-upgrade-barn': (a) => a.actUpgrade('barn'),
  'sheep-buy-refused-nails': (a) => a.actBuySheep(),
  'barn-feed-sheep': (a) => a.actFeedBarn(),
  'loom-make-cloth': (a, st) => a.actWsMake(DK(st, 'loom'), 'cloth'),
  'tailor-make-rug': (a, st) => a.actWsMake(DK(st, 'tailor'), 'rug'),
  'tailor-collect': (a, st) => [a.actWsCollect(DK(st, 'tailor')), a.levelUps()],
  'upgrade-greenhouse': (a, st) => a.actUpgrade('deco', DK(st, 'greenhouse')),
  // Phase 3D
  'wagon-arrive': (a, st) => { st.wagon.pd = '2000-01-01'; return a.wagHere(); },
  'wagon-fill': (a) => [a.actWagFill(0), a.levelUps()],
  'wagon-fill-refused-short': (a) => a.actWagFill(2),
  'wagon-swap': (a) => a.actWagSwap(0),
  'wagon-send': (a) => [a.actWagSend(), a.levelUps()],
  'wagon-send-refused-unpacked': (a) => a.actWagSend(),
  'mine-first-hit': (a) => a.actMineHit(),
  'mine-hit-refused-no-energy': (a) => a.actMineHit(),
  'mine-break-stone': (a) => [a.actMineHit(), a.actMineBreak()],
  'mine-break-copper': (a) => [a.actMineHit(), a.actMineBreak()],
  'mine-break-gold-best-pick': (a) => [a.actMineHit(), a.actMineBreak()],
  'mine-break-gem': (a) => [a.actMineHit(), a.actMineBreak()],
  'mine-next-rock': (a, st) => { st.mine.rock = null; return a.mineNextRock(); },
  'mine-buy-pick': (a) => a.actBuyMineUp('pick'),
  'mine-buy-pick-refused-ore': (a) => a.actBuyMineUp('pick'),
  'mine-buy-lamp': (a) => a.actBuyMineUp('lamp'),
  'mine-buy-sift': (a) => a.actBuyMineUp('sift'),
  'mine-ad-refill': (a) => a.actMineRefill(),
  'mine-ad-refill-refused-used': (a) => a.actMineRefill(),
  'jewel-make': (a) => a.actJewelMake('ring', 0),
  'jewel-make-ruby': (a) => a.actJewelMake('brooch', 2),
  'jewel-make-refused-ore': (a) => a.actJewelMake('ring', 1),
  'jewel-new': (a) => a.actJewelMake('ring', 1),
  'jewel-reroll': (a) => a.actJewelReroll('ring'),
  'jewel-reroll-refused-gem': (a) => a.actJewelReroll('ring'),
  'study-start-refused-busy': (a) => a.actStartStudy('orders'),
  'study-old-ranks': (a) => a.actStartStudy('crops'),
  'museum-place': (a) => a.actPlaceTrophy('harvest'),
  // not compared headless: 'mill-build' (spot picked by the Build-mode preview)
};
for (const [k, f] of Object.entries(NODE)) { if (!CASES[k]) throw new Error(`cases.js: NODE entry ${k} has no browser case`); CASES[k].node = f; }

module.exports = { CASES, pinStart, BOARD, QUEST_LEVEL };
