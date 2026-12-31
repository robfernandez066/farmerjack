
{
/* ================= CONFIG / TUNABLES (guesses, easy to change) ================= */
const CROPS={
  /* Rob (Dec 18): wheat is the starter crop (stockpile for Mill/coop); turnips took wheat's old stats and unlock at L5 */
  wheat:{name:'Wheat',pl:'wheat',sell:3,grow:60,seedCost:2,xp:1,unlock:1,row:2,color:'wh2'},
  carrot:{name:'Carrot',pl:'carrots',sell:6,grow:120,seedCost:4,xp:2,unlock:2,row:1,color:'c1'},
  turnip:{name:'Turnip',pl:'turnips',sell:9,grow:300,seedCost:6,xp:3,unlock:5,row:0,color:'pink'},
  pumpkin:{name:'Pumpkin',pl:'pumpkins',sell:15,grow:600,seedCost:10,xp:5,unlock:8,row:0,sheet:'crops2',color:'c1'},
  strawberry:{name:'Strawberry',pl:'strawberries',sell:21,grow:900,seedCost:14,xp:7,unlock:10,row:1,sheet:'crops2',color:'red'},
  corn:{name:'Corn',pl:'corn',sell:30,grow:1200,seedCost:20,xp:9,unlock:14,row:0,sheet:'crops3',color:'wh2'},
  blueberry:{name:'Blueberry',pl:'blueberries',sell:42,grow:1800,seedCost:28,xp:12,unlock:16,row:1,sheet:'crops3',color:'c1'},
  sunflower:{name:'Sunflower',pl:'sunflowers',sell:55,grow:2400,seedCost:36,xp:15,unlock:17,row:0,sheet:'crops4',color:'wh2'},
  lavender:{name:'Lavender',pl:'lavender',sell:70,grow:3000,seedCost:45,xp:18,unlock:20,row:0,sheet:'crops5',color:'c1'}
}; /* corn + blueberry (Dec 14): late crops so L14+ still unlocks something [numbers are guesses] */
const TUT_GROW=10; /* Rob (Dec 17): forced tutorial steps use a short cycle */ // seconds: the very first tutorial batch grows fast
const LEVELS=[0,0,40,120,250,420,650,950,1350,2000,2900,4100,5600,7400]; // total XP needed to reach level i (balance pass Dec 13: L8-13 slower, steeper tail; first-hour levels unchanged)
const UNLOCK_UI={2:[['plus','Expansion'],['seed_carrot','Carrots'],['heartBig','Friends']],3:[['plus','Expansion'],['ui_quest','Quests'],['star','Home goals']],4:[['plus','Expansion'],['hudFish','Fishing'],['icCal','Daily gift']],5:[['seed_turnip','Turnips'],['season','Seasons']],
  6:[['inails','Nails'],['plus','Expansion']],7:[['bld_mill','Mill'],['item_flour','Flour'],['hudAxe','Woods']],8:[['seed_pumpkin','Pumpkins'],['plus','Expansion'],['icBuild','Mill Lv 2']],9:[['item_egg','Chicken coop'],['icComp','Compost'],['icMayorH','Mayor']],
  10:[['seed_strawberry','Strawberries'],['plus','Expansion'],['icPaw','Pet'],['icBuild','Upgrades'],['item_wheat','Peddler']],11:[['item_milk','Dairy barn']],12:[['item_truffle','Truffle pig'],['inails','Blacksmith'],['can','Tool upgrades'],['icBuild','Barn Lv 2']],13:[['item_jam','Jam Kitchen'],['bld_museum','Museum']],
  14:[['seed_corn','Corn'],['item_cornbread','Cornbread'],['item_comm','Commissions'],['icBuild','Upgrades']],15:[['hudFish','Misty Lake'],['icBuild','Barn Lv 3']],16:[['seed_blueberry','Blueberries'],['item_bpie','Blueberry pie'],['icWish','Wishing Fountain']],17:[['seed_sunflower','Sunflowers'],['item_muffin','Sunny Muffin']],
  18:[['bld_greenhouse','Greenhouse']],19:[['icWagon','Market']],20:[['seed_lavender','Lavender'],['item_soap','Lavender Soap']],21:[['item_wool','Sheep'],['bld_loom','Loom']],22:[['hudPick','Mine']],23:[['gem_ruby','Jeweler']],24:[['icRibbon','Ribbon Book']],26:[['wing_pantry','Pantry wing']],28:[['wing_fish','Fish wing']],32:[['wing_mine','Mine wing']],36:[['wing_greenhouse','Greenhouse wing']],40:[['wing_golden','Golden wing']]};
const UNLOCKS={2:['Pan and zoom the camera','Farm expansion','Carrot seeds','Villager friendship'],3:['Second expansion','Daily quest board','Farmhouse goals'],4:['Third expansion','Fishing at the pond!','Daily gift calendar'],5:['Wheat seeds','Seasons and weather'],6:['The traveling carpenter','Daily request for nails','Fourth expansion','Build mode'],7:['The Mill: grind wheat into flour','A Bakery for warm bread','Lumberjacking in the woods!'],8:['Pumpkin seeds','Farm expansion south of the path','Weekly festivals','Mill upgrade (Lv 2)'],9:['Chicken coop (eggs!)','Compost Bin (Build mode)','Mayor Maple moves in'],10:['Strawberry seeds','Another expansion','A farm pet (digs up a daily treasure)','Mill and Coop upgrades','A traveling peddler who sells crops'],11:['Dairy barn: cows give milk'],12:['Truffle pig in the woods','The Blacksmith','Buy nails with gold','Tool upgrades','Barn upgrade (Lv 2)'],13:['The Jam Kitchen','Strawberry jam and pumpkin preserve','The Museum (Build mode)'],14:['Corn seeds','Cornbread recipe',"Mabel's daily commission",'Kitchen and Mill upgrades'],15:['Misty Lake (after every river fish)','Barn upgrade (Lv 3)'],16:['Blueberry seeds','Blueberry Pie recipe','Wishing Fountain (well upgrade)','Kitchen upgrade (Lv 3)'],17:['Sunflower seeds','Sunny Muffin recipe'],18:['The Greenhouse (Build mode)'],19:['The Market on your quest board'],20:['Lavender seeds','Lavender Soap recipe'],21:['Sheep for the barn (wool)','The Loom (Build mode)','A Tailor for sweaters and rugs'],22:['The Mine: ore, gems and Gemma the Miner'],23:['Opal the Jeweler']};
/*@dev*//* Rob (Dec 17): DEV shows only on Rob's copy. On the hosted build it's off unless this device has fj.dev=1: set automatically when the
   old app's save moves over (only Rob had the old app), or by tapping the Settings title 7 times. Desktop/claude.ai copies keep it on. *//*@/dev*/
const DEV_BUILD=/*@dev*/(()=>{try{if(!/github\.io$/.test(location.hostname))return true;if((location.hash||'').startsWith('#fjimport='))localStorage.setItem('fj.dev','1');return localStorage.getItem('fj.dev')==='1'}catch(e){return false}})()||/*@/dev*/false;
/* The public build (python3 build.py --public) is this same source with every stretch between two dev marks cut out, so none of it can be switched back on.
   TEST_STORE: the stand-in ads and purchases, which give things away. Off in the public build. Ask storeOn() or adsOn() (03_state.js), not this:
   the apps have real ones. */
const TEST_STORE=/*@dev*/true||/*@/dev*/false;
/* The web page with the privacy policy, in every version of the game. Both stores get this address too, so it must not change */
const PRIVACY_URL='https://sites.google.com/view/everacre-game/home';
/* what the Dev menus set on a farm (hour, weather, season, free packs...); a farm that carries it into the public build keeps it unread */
const devSt=()=>/*@dev*/G.st&&G.st.dev||/*@/dev*/({});
/* ---- fishing (numbers from the economy doc; all [guess]) ---- */
const FISH_UNLOCK=4,HINT_GAP=5000,SEA_TIP='In season: grows 20% faster, villagers ask for it more.';
const FISH={
  minnow:{name:'Pond Minnow',r:0,tok:1,xp:3},perch:{name:'Sunny Perch',r:0,tok:1,xp:3},carp:{name:'Mud Carp',r:0,tok:1,xp:3},
  trout:{name:'Rainbow Trout',r:1,tok:4,xp:10},koi:{name:'Pond Koi',r:1,tok:4,xp:10},
  moonfin:{name:'Moonfin',r:2,tok:15,xp:30},crystal_pike:{name:'Crystal Pike',r:2,tok:15,xp:30},sun_koi:{name:'Sunscale Koi',r:3,tok:60,xp:100},
  /* Willow River (round 6, L8): its epics only bite in the rain (Stormscale) or at night (Glowfin) */
  bluegill:{name:'Bluegill',r:0,tok:1,xp:3,loc:'river',src:'v12'},catfish:{name:'Whisker Catfish',r:0,tok:1,xp:3,loc:'river',src:'v12'},salmon:{name:'Silver Salmon',r:1,tok:5,xp:12,loc:'river',src:'v12'},
  stormscale:{name:'Stormscale Bass',r:2,tok:18,xp:34,loc:'river',cond:'rain',src:'v12'},glowfin:{name:'Glowfin Eel',r:2,tok:18,xp:34,loc:'river',cond:'night',src:'v12'},river_king:{name:'River King',r:3,tok:70,xp:120,loc:'river',src:'v12'},
  walleye:{name:'Glassy Walleye',r:0,tok:2,xp:5,loc:'lake',src:'v19'},whitefish:{name:'Lake Whitefish',r:0,tok:2,xp:5,loc:'lake',src:'v19'},muskie:{name:'Mossback Muskie',r:1,tok:7,xp:16,loc:'lake',src:'v19'},
  mistfin:{name:'Mistfin',r:2,tok:24,xp:44,loc:'lake',cond:'morn',src:'v19'},moonkoi:{name:'Moon Koi',r:2,tok:24,xp:44,loc:'lake',cond:'night',src:'v19'},old_misty:{name:'Old Misty',r:3,tok:90,xp:160,loc:'lake',src:'v19'}}; /* Misty Lake (L15): 3rd zone after every river fish [numbers are guesses] */
const RIVER_UNLOCK=8,LAKE_UNLOCK=15,FLOC={pond:{name:'Lily Pond'},river:{name:'Willow River'},lake:{name:'Misty Lake'}},NEW_PITY=20;
/* Rob: the next zone opens only once every fish in the current zone is caught (old saves that already reached the river keep it) */
const locKs=L=>Object.keys(FISH).filter(k=>(FISH[k].loc||'pond')===L),locGot=L=>{const f=G.st.fish;return locKs(L).filter(k=>f.log[k]>0).length};
function riverOpen(){const f=G.st.fish;if(!f.riverOpen&&(f.loc==='river'||locKs('river').some(k=>f.log[k]>0)||locGot('pond')>=locKs('pond').length)){f.riverOpen=1}return !!f.riverOpen}
function lakeOpen(){const f=G.st.fish;if(!f.lakeOpen&&(f.loc==='lake'||locKs('lake').some(k=>f.log[k]>0)||(G.st.level>=LAKE_UNLOCK&&locGot('river')>=locKs('river').length))){f.lakeOpen=1}return !!f.lakeOpen}
const LOCS=['pond','river','lake'],locOk=L=>L==='pond'||(L==='river'&&riverOpen())||(L==='lake'&&lakeOpen()),nextLoc=L=>{const o=LOCS.filter(locOk),i=o.indexOf(L);return o[(i+1)%o.length]||'pond'};
const locHour=()=>{const o=devSt().hour;const d=new Date(now());return o!=null?o:d.getHours()+d.getMinutes()/60},isMorn=()=>{const h=locHour();return h>=5&&h<11};
/*@dev*/setTimeout(()=>{window.__F={riverOpen,locGot,rollFish}},0);/*@/dev*/
const fishLoc=()=>(G.st&&G.st.fish&&G.st.fish.loc)||'pond',isNight=()=>nightLevel().d>=NIGHT_A*.6;
function fishCond(k){const c=FISH[k].cond;if(!c)return true;if(c==='rain'){const w=weather();return w==='rain'||w==='storm'}if(c==='night')return isNight();if(c==='morn')return isMorn();return true}
// reel feel per rarity: fill/drain = catch meter per second, speed = fish speed (bar heights/s), ivl = seconds between moves, dart = chance of a big jump
const RAR=[{name:'Common',col:'#8fdc5f',hex:0x7ac25a,fill:.22,drain:.14,speed:.25,ivl:[1.2,2.2],dart:0},
  {name:'Rare',col:'#7fc4ee',hex:0x5fa8d8,fill:.18,drain:.18,speed:.52,ivl:[.75,1.5],dart:.18},
  {name:'Epic',col:'#c9a2f2',hex:0xb07ae8,fill:.16,drain:.2,speed:.7,ivl:[.5,1.1],dart:.25},
  {name:'Legendary',col:'#f5c542',hex:0xf5c542,fill:.155,drain:.2,speed:.72,ivl:[.5,1.05],dart:.26} /* Rob (Dec 18): was far too hard; now just a bit harder than Epic */];
/* pattern tuning for big fish: tele = wiggle before a move (Rob, Dec 23: nothing shows where it goes, which is what makes a Legendary harder), glide = move speed (bar/s), rest = pause at each spot */
Object.assign(RAR[2],{tele:.5,glide:.6,rest:.75});Object.assign(RAR[3],{tele:.45,glide:.62,rest:.65});
function bigPat(sp){let h=7;for(const c of String(sp))h=(h*31+c.charCodeAt(0))>>>0;const rnd=()=>{h=(h*1103515245+12345)>>>0;return (h>>>8)/16777216};
  const n=3+(h%2),p=[];let hi=rnd()<.5;for(let i=0;i<n;i++){p.push(i===n-1&&n>3?.4+rnd()*.2:(hi?.66+rnd()*.24:.1+rnd()*.24));hi=!hi}return p}
/* How much fishing stamina, chopping and mining energy is stored, times what it was before Dec 23 (Rob is trying 2; 1 = as before). Refill per minute, costs and ad
   refills don't change with it, and a new store still starts with EN_FIRST. */
const STORE=2,EN_FIRST=100;
const RODS=[{name:'Twig Rod',cost:0,odds:[80,16,3.5,.5],zone:1,max:100*STORE,perk:'None'},
  {name:'Willow Rod',cost:40,odds:[76,19,4.3,.7],zone:1.15,max:100*STORE,perk:'Green reel bar 15% bigger'},
  {name:'Oak Rod',cost:100,odds:[72,21,6,1],zone:1.15,max:110*STORE,perk:`Max stamina ${110*STORE}`},
  {name:'Silver Rod',cost:220,odds:[67,24,7.5,1.5],zone:1.3,max:110*STORE,perk:'Green reel bar 30% bigger'},
  {name:'Starlight Rod',cost:450,odds:[62,26,9.5,2.5],zone:1.3,max:120*STORE,perk:`Max stamina ${120*STORE}`}];
const BOOSTS={green:{name:'Green Thumb',eff:'Crops grow 4% faster per rank',costs:[30,60]},
  lucky:{name:'Lucky Harvest',eff:'+4% double harvest per rank',costs:[40,80]},
  friendly:{name:'Friendly Face',eff:'Order gold +5% per rank',costs:[30,60]},
  quick:{name:'Quick Hands',eff:'Watering wets +1 extra plot',costs:[20,40,70,110,160]}};
/* Gus stocks the farm's own pond (Rob, Dec 24): once per kind of fish already caught, tokens only, looks only. POND_COST by rarity; at most POND_MAX swim at once, and
   when more are stocked they take turns, one new fish every POND_TURN ms */
const POND_COST=[50,150,400,1000],POND_MAX=6,POND_TURN=60000;
/* mounted fish (Gus): farm decor bought with tokens, price by rarity, as many as the player likes */
const MOUNT_COST=[40,120,300,800];
/* Gus's Tackle Box: looks for fishing, bought once with tokens and changed for free. One a slot (bob, rod, dock); f = frame of the menu icon. */
const TACKLE_SLOT={bob:'Bobber',rod:'Rod look',dock:'Dock'};
const TACKLE={bob_cork:{name:'Classic Cork',cost:100},bob_acorn:{name:'Golden Acorn',cost:100},bob_mushroom:{name:'Mushroom',cost:150},bob_lily:{name:'Lily Bud',cost:150},bob_bee:{name:'Bumblebee',cost:200},bob_moon:{name:'Moon Float',cost:250},
  rod_bamboo:{name:'Bamboo',cost:200,f:0},rod_autumn:{name:'Autumn',cost:300,f:1},rod_riverstone:{name:'Riverstone',cost:400,f:2},rod_celestial:{name:'Celestial',cost:750,f:3},
  dock_bucket:{name:'Bait Bucket',cost:200,f:0},dock_chest:{name:'Tackle Chest',cost:250,f:1},dock_lantern:{name:'Dock Lantern',cost:350,f:2},dock_cat:{name:'Sleepy Cat',cost:600,f:3}};
/* looks sold for a day before Rob's art came (Dec 25): whoever bought one has the look that took its place, at the same price */
const TACKLE_WAS={bob_strawberry:'bob_cork',bob_toadstool:'bob_mushroom',bob_turnip:'bob_lily',bob_duck:'bob_bee',bob_lantern:'bob_moon',dock_flowers:'dock_chest',rod_fern:'rod_bamboo',rod_blossom:'rod_autumn',rod_candy:'rod_riverstone',rod_moon:'rod_celestial'};
/* Quill's research desk in the Museum (Rob, Dec 24): permanent farm bonuses for gold alone, never fish or materials. A study is worth half a rank of `boost`, so
   2 Monger ranks + 6 studies reach the old 5 ranks. gold, hrs = price and timer of each study in the row (prices picked by Rob, Dec 24) */
const STUDY={crops:{name:'Crops',icon:'can',boost:'green',eff:n=>`Crops grow ${2*n}% faster`,gold:[1000,2000,3000,4000,5000,6000],hrs:[8,8,16,16,24,24]},
  harvest:{name:'Harvest',icon:'scythe',boost:'lucky',eff:n=>`+${2*n}% double harvest`,gold:[1000,2000,3000,4000,5000,6000],hrs:[8,8,16,16,24,24]},
  orders:{name:'Orders',icon:'coin',boost:'friendly',eff:n=>`Order gold +${2.5*n}%`,gold:[1000,2000,3000,4000,5000,6000],hrs:[8,8,16,16,24,24]}};
const STA_COST=10, STA_REGEN_MS=288000 /* 1 stamina per 4.8 min = 100 in 8h */, AD_STA=30, BAIT_COST=8, PITY=15, DEAL=.8, BASE_ZONE=.28;
// pond layout in world px (16px tiles; Blender sprites drawn at half scale). Pond = tile cols PC0..PC1, rows PR0..PR1; dock runs right along row DR
const TS=16,PW=720,PH=400,PC0=10,PC1=40,PR0=10,PR1=21,DR=13,DC0=10,DC1=14,FEET=DR*16+13,PLX=DC1*16+6,FOCUS_X=250,FOCUS_Y=186,SX=192,SY=164;
/* ---- lumberjacking (numbers from the economy doc; all [guess]) ---- */
const LUM_UNLOCK=7 /* = MILL_UNLOCK: the woods open when the player first needs planks (Rob, Dec 13) */,EN_MAX=100*STORE,EN_COST=10,EN_REGEN_MS=288000 /* 100 in 8h */,AD_EN=30,HITS=3,GLOW_ODDS=1/50,LOG_SELL=3,FELL_XP=3,GLOW_XP=15;
// art: row = axe sprite tier in farmer_chop.png (copper, iron, enchanted); ico = frame in lumber_items.png
const AXES=[{name:'Copper Axe',cost:0,logs:0,lmin:2,lmax:4,plank:.04,rate:10,perk:'A trusty starter axe',row:0,ico:3},
  {name:'Sharp Copper Axe',cost:500,logs:0,lmin:2,lmax:4,plank:.07,rate:10,perk:'Plank chance 7%',row:0,ico:3},
  {name:'Iron Axe',cost:5000,logs:0,lmin:3,lmax:5,plank:.06,rate:10,perk:'3 to 5 logs per tree',row:1,ico:4},
  {name:'Enchanted Axe',cost:20000,logs:0, /* Rob (Dec 18): axes cost gold only (500/5000/20000), no logs */lmin:3,lmax:5,plank:.09,rate:8,perk:'Plank chance 9%, 8 logs per plank',row:2,ico:5}];
const TF={idle:0,chop1:1,chop2:2,chop3:3,shake_l:4,shake_r:5,stump:6,sap1:7,sap2:8,dug:9},FC={idle:0,windup:1,swing:2,hit:3,celebrate:4};
// forest layout in world px: tree base TRX,TRY; farmer stands at LPX; Oakley's stall at LSX,LSY; camera focus LFX,LFY
const LW=480,LH=380,TRX=262,TRY=182,LPX=243,LSX=168,LSY=150,LFX=230,LFY=152;
/* ---- carpenter + mill (numbers from the economy doc; all [guess]) ---- */
/* Rob (Dec 20): the Mill grinds flour (Dec 21 option B: 6 wheat -> 6 flour per slot). Bread = 3 flour keeps the old 3 wheat per loaf; recipes that used wheat use the same amount of flour. Bread moved to the Bakery. First flour and first loaf are quick (forced tutorial steps) */
const FLOUR_WHEAT=6,FLOUR_N=6,FLOUR_MS=750000,FLOUR_FIRST_MS=15000,BAKE_FIRST_MS=15000,FLOUR_ORDER_PAY=15;/* Dec 21 (Rob, option B): each Mill slot grinds 6 wheat into 6 flour; the Bakery has as many slots as the Mill */
const CARP_UNLOCK=6,MILL_UNLOCK=7,MILL_COST={gold:0}/* Rob (Dec 20): every building is free (was 150) */,BREAD_ORDER_CHANCE=1/3,BREAD_ORDER_MUL=1.5;
// villagers: who visits, from what level, what they like (3x weight), and their quirks [guess]
const VILLS=[
  {id:'granny',key:'vill',name:'Granny Rose',lv:1,likes:['wheat','carrot','egg','custard','stew','soap','sweater'],bye:['No trouble at all, dear!','Another day, sweetie!'],thx:'Bless you, dear!',q:'"Could I get some {pl}? Your farm looks wonderful!"'},
  {id:'kid',key:'v_kid',file:'villager_kid.png',name:'Pip',lv:2,likes:['carrot','strawberry','jam','milk','honey','blueberry','wool'],bye:["Okay! I'll ask Mom!","That's okay! See ya!"],thx:'Yay, thanks!',qty:.6,xp:1.3,q:'"Mom sent me for {pl}! Can I have some, please?"'},
  {id:'grandpa',key:'v_grandpa',file:'villager_grandpa.png',name:'Old Walt',lv:3,likes:['turnip','wheat','pumpkin','preserve','stew','cheese','corn','rug'],bye:['Fair enough. No rush.','Crops take time. I know.'],thx:'Much obliged.',qty:1.3,gold:1.15,q:'"Back in my day we had {pl} by the cartload. Spare some?"'},
  {id:'florist',key:'v_florist',file:'villager_florist.png',name:'Fern the Florist',lv:4,likes:['carrot','strawberry','jam','peach','bpie','sunflower','lavender'],bye:['No worries! Next bloom!',"That's fine, petal!"],thx:'Lovely, thank you!',gold:1.1,q:'"I\'m making a harvest bouquet! I need {pl}."'},
  {id:'baker',key:'v_baker',file:'villager_baker.png',name:'Bruno the Baker',lv:5,likes:['wheat','bread','pumpkin','egg','pie','butter','cornbread','muffin','truffle'],bye:['Pas de problème, mon ami!','Next time, mon ami!'],thx:'Merci, mon ami!',qty:1.2,q:'"Bonjour! The ovens are hungry for {pl}!"'},
  /* The new villagers (Rob, Dec 24): they order like the others, for normal amounts and pay, and wait in their own way instead of popping in at the order stand.
     own = that way is a row in OWN_SPOT (09e_own_orders.js); lv = the level they are there from, or on = a test on the save (never on the scene: the simulator runs it too).
     One who doesn't talk has no lines. To add one: a row here, one in FR_GIFTS, one in OWN_SPOT, and a portrait. */
  {id:'dash',key:'dash48',name:'Dash',lv:6,own:1,likes:['strawberry','blueberry','apple','milk','bread','muffin','cocoa'],bye:['No sweat! Gotta run!','Next round, then!'],thx:"You're the best!",q:'"Got any {pl}? I\'m starving and I\'ve six more stops!"'},
  {id:'tatters',key:'tat50',name:'Tatters',lv:5/* SEASON_UNLOCK, when he arrives */,own:1,likes:['corn','pumpkin','sunflower','wheat','wool','cloth','rug']},
  {id:'lark',key:'lark51',name:'Lark',on:()=>G.st.level>=SEASON_UNLOCK&&(!!G.st.larkIn||!G.st.heard&&sdIdx()>=SEASON_DAYS)/* once he has come. A farm without st.heard was never opened in the game (the simulator): there he counts as here from its second season */,own:1,likes:['stew','cornbread','pie','butter','egg','apple','corn'],bye:['No hurry.','Mm. Later, then.'],thx:'Mm. Kind of you.',q:'"Mm. Some {pl} would sit well tonight."'},
  {id:'vivi',key:'vivi53',name:'Vivi',lv:10/* VIVI_LV, when she arrives */,own:1,likes:['lavender','sunflower','orchid','peach','honey','soap','bpie'],bye:['The light will keep.','Another day, dear.'],thx:'Oh, lovely.',q:'"I need {pl}. The color is just right today."'},
  {id:'quill',key:'quill52',name:'Quill',on:()=>hasMuseum()/* he lives by the Museum (09f_quill.js) and is away while it is in storage */,own:1,likes:['coffee','vanilla','custard','honeycake','cheese','sweater','preserve'],bye:['Quite all right.','I shall make a note.'],thx:'Noted. Splendid.',q:'"Might I trouble you for {pl}? For the records."'}];
/* who lives on the farm and orders; who counts for the Best Friends achievement and the Book's Friends page (not the new ones, for now) */
const vOn=v=>v.on?v.on():v.lv<=G.st.level,BEST_V=VILLS.filter(v=>!v.own);
const vill=id=>VILLS.find(v=>v.id===id)||VILLS[0];
// ---- villager friendship (round 3): every filled order adds points, liked items add more; each heart gives a gift [numbers are guesses] ----
const HEART_PTS=[30,80,150,250,400],FR_ORDER=10,FR_LIKED=15,FR_GOLD=.03,FR_UNLOCK=2;
const FR_GIFTS={
  granny:[{seeds:{carrot:8},t:'Take these carrot seeds, dear.'},{gold:150,t:'A little something for your piggy bank.'},{recipe:'stew',t:'My famous Veggie Stew! Cook it in the Jam Kitchen.'},{gold:300,seeds:{turnip:12},t:'You remind me of my grandson.'},{gold:600,xp:100,t:'You are family now, sweetie.'}],
  kid:[{seeds:{carrot:6},t:'I found these seeds behind the barn!'},{gold:100,t:'My allowance! Mom said to share.'},{seeds:{wheat:10},t:'Can we grow a giant wheat field?'},{gold:300,t:'You\'re the coolest farmer ever.'},{gold:500,xp:120,t:'You\'re my best friend!'}],
  grandpa:[{seeds:{turnip:10},t:'Turnips. The backbone of any farm.'},{gold:150,t:'Don\'t spend it all on candy.'},{seeds:{pumpkin:4},t:'Pumpkin seeds from my old patch. Plant them when you\'re ready.'},{gold:350,t:'You work harder than I did.'},{gold:700,xp:100,t:'This farm is in good hands.'}],
  florist:[{gold:120,t:'For the lovely carrots!'},{seeds:{carrot:10},t:'Carrots make bouquets so cheerful.'},{gold:250,t:'My shop has never looked better.'},{seeds:{strawberry:4},t:'Strawberry seeds! Sweet things for a sweet friend.'},{gold:600,xp:120,t:'You make the whole valley bloom.'}],
  baker:[{items:{bread:1},t:'A loaf fresh from my oven!'},{gold:200,t:'Business is good, thanks to you.'},{recipe:'pie',t:'My Pumpkin Pie recipe. Bake it in your Bakery!'},{gold:400,items:{bread:2},t:'Two loaves, still warm.'},{gold:800,xp:150,t:'Mon ami, you are the best farmer in the valley!'}],
  /* The new ones: the size of Fern's gifts. What Tatters writes is what lies in the envelope: he doesn't talk */
  dash:[{seeds:{strawberry:6},t:'These fell out of my bag. Finders keepers!'},{gold:120,t:'Tips! I\'m sharing.'},{items:{bread:2},t:'Still warm. I ran.'},{gold:250,t:'Best stop on my route.'},{gold:600,xp:120,t:'You\'re my favorite address.'}],
  tatters:[{seeds:{corn:10},t:'A handful of seeds, wrapped in a leaf.'},{gold:120,t:'Coins in a knotted rag.'},{seeds:{pumpkin:4},t:'Seeds, and one crow feather.'},{gold:250,t:'A patched little purse.'},{gold:600,xp:120,t:'A straw heart, tied with twine.'}],
  lark:[{items:{cornbread:2},t:'Mm. Supper\'s on me.'},{gold:120,t:'For the tune you hummed.'},{gold:250,t:'Played at a wedding. Share and share.'},{items:{stew:2},t:'Still hot. Mind the pot.'},{gold:600,xp:120,t:'Mm. This farm sings.'}],
  vivi:[{gold:120,t:'For color, wherever you like.'},{seeds:{lavender:10},t:'Plant these where I can see them.'},{gold:250,t:'A sketch sold. Half is yours.'},{items:{soap:2},t:'It smells like the field.'},{gold:600,xp:120,t:'I painted your farm. It\'s my best one.'}],
  quill:[{gold:120,t:'A small entry in your favor.'},{items:{honeycake:2},t:'Do try these. Exquisite.'},{gold:250,t:'For services to the record.'},{items:{coffee:2},t:'I could not finish a ledger without it.'},{gold:600,xp:120,t:'Recorded: one dear friend.'}]};
const frPts=id=>(G.st.friend&&G.st.friend[id])||0;
const hearts=id=>{const p=frPts(id);let h=0;while(h<5&&p>=HEART_PTS[h])h++;return h};
const learned=r=>(!RECIPES[r].learn||hearts(RECIPES[r].learn)>=3)&&(!RECIPES[r].lv||G.st.level>=RECIPES[r].lv);
function giveGift(g){const st=G.st;if(g.gold)st.gold+=g.gold;if(g.xp)st.xp+=g.xp;Object.entries(g.seeds||{}).forEach(([k,n])=>st.seeds[k]=(st.seeds[k]||0)+n);Object.entries(g.items||{}).forEach(([k,n])=>st.items[k]=(st.items[k]||0)+n)}
const giftText=g=>[g.recipe&&'Recipe: '+RECIPES[g.recipe].name,g.gold&&g.gold+' gold',g.xp&&g.xp+' XP'].concat(Object.entries(g.seeds||{}).map(([k,n])=>`${n} ${CROPS[k].name} seeds`),Object.entries(g.items||{}).map(([k,n])=>`${n} ${ITEM(k).name}`)).filter(Boolean).join(', ');
/* Letters (Rob, Dec 23): a new heart's gift comes by mail. st.mail = the unopened letters, oldest first, [{who, h}] (h = the heart). Opening one hands over its gift (actOpenLetter, 04b_rules.js).
   The mailbox is the red one painted on the farmhouse (09b_mail.js). */
const mailN=()=>(G.st.mail||[]).length;
/* Goods from friends at max hearts (Rob, Dec 24): points keep counting past the last heart, and every GIFT_PTS of them bring a letter with goods, {who, k, n}, in the same mailbox.
   n = 3 of one good, 2 of a dear one. The goods are picked by giftGoods (04b_rules.js). */
const GIFT_PTS=400,GIFT_N=3,GIFT_N_DEAR=2,GIFT_DEAR=500/* gold */,
  FR_THANKS={granny:'I made too many again, dear.',kid:'I saved you some!',grandpa:'Had a few left over.',florist:'A little thank you.',baker:'Set these aside for you.',dash:'Extra delivery. From me this time!',tatters:'A small bundle, tied with straw.',lark:'Mm. Thought of you.',vivi:'Too pretty to keep to myself.',quill:'Filed under: friends.'};
const giftsAt=p=>Math.max(0,Math.floor((p-HEART_PTS[4])/GIFT_PTS));/* letters with goods earned with p points */
/* what a letter holds, as giveGift takes it, with its line t */
const letterGift=m=>m.k?{items:{[m.k]:m.n},t:FR_THANKS[m.who]||'A little thank you.'}:FR_GIFTS[m.who][m.h-1];
// returns the hearts newly reached and the goods sent by a friend at max hearts; both wait in the mailbox
function frGain(id,crop){const st=G.st;if(!st.friend)st.friend={};const h0=hearts(id),g0=giftsAt(frPts(id)),add=Math.round((vill(id).likes.includes(crop)?FR_LIKED:FR_ORDER)*(1+pb('fr')+jb('catfish')));st.friend[id]=frPts(id)+add;const ups=[];for(let h=h0+1;h<=hearts(id);h++){(st.mail=st.mail||[]).push({who:id,h});ups.push(h)}
  const gift=giftsAt(frPts(id))>g0?friendGift(id):null;if(ups.length)achCheck();return gift?{add,ups,gift}:{add,ups}}
const GOODS={bread:{name:'Bread',pl:'fresh bread',sell:90,xp:12,seedCost:0},flour:{name:'Flour',pl:'flour',sell:3,xp:1,seedCost:0}/* Dec 21 (Rob, option B): flour sells for 3 in the bin (same as wheat); Bruno pays FLOUR_ORDER_PAY a flour */};
const ITEM=k=>CROPS[k]||GOODS[k];
/* After-launch content that is not in the game yet (04d_packs.js). All of this stays empty until packsOn() is called, which only the simulator does.
   ws = workshop -> {r: recipes, up: its level's row}, can = item -> can the player make it, order = goods villagers may ask for. */
const PACK={on:{},ws:{},can:{},order:[]},isPack=k=>!!(ITEM(k)||{}).pack,baseCrops=()=>Object.keys(CROPS).filter(k=>!CROPS[k].pack);
/* ---- fish journal bonuses (Rob's idea, Dec 13): each species unlocks a small permanent bonus; tiers at 1/3/5/10/20 caught [amounts are guesses] ---- */
const JT=[1,3,5,10,20];
const JOURNAL={minnow:{per:.005,eff:p=>`Crops grow ${p}% faster`},perch:{per:.02,eff:p=>`Fishing stamina refills ${p}% faster`},carp:{per:.01,eff:p=>`Order gold +${p}%`},
  trout:{per:.02,eff:p=>`Chopping energy refills ${p}% faster`},koi:{per:.005,eff:p=>`+${p}% double harvest`},moonfin:{per:.02,eff:p=>`Mill and Jam Kitchen ${p}% faster`},
  crystal_pike:{per:.003,eff:p=>`+${p}% plank chance`},sun_koi:{per:.03,eff:p=>`Order XP +${p}%`},
  bluegill:{per:.01,eff:p=>`Shipping bin pays +${p}%`},catfish:{per:.02,eff:p=>`Friendship points +${p}%`},salmon:{per:.04,eff:p=>`Pet materials found ${p}% more often`},
  stormscale:{per:.01,eff:p=>`Rainy days: crops grow ${p}% faster`},glowfin:{per:.01,eff:p=>`At night: crops grow ${p}% faster`},river_king:{per:.03,eff:p=>`Pet rerolls cost ${p}% less`},
  walleye:{per:.02,eff:p=>`Greenhouse grows ${p}% faster`},whitefish:{per:.02,eff:p=>`Honey comes ${p}% faster`},muskie:{per:.03,eff:p=>`+${p}% bonus greenhouse crop`},
  mistfin:{per:.01,eff:p=>`Mornings: crops grow ${p}% faster`},moonkoi:{per:.005,eff:p=>`+${p}% treasure chest chance`},old_misty:{per:.05,eff:p=>`Commission rewards +${p}%`}};
const jTier=k=>{const n=(G.st&&G.st.fish&&G.st.fish.log[k])||0;return JT.filter(t=>n>=t).length};
function jcSt(){const f=G.st&&G.st.fish;if(!f)return{};if(!f.jc){f.jc={};Object.keys(f.log||{}).forEach(k=>{if(JOURNAL[k])f.jc[k]=jTier(k)})}return f.jc}
const jCl=k=>Math.min(jTier(k),jcSt()[k]||0),jCan=k=>jTier(k)>(jcSt()[k]||0),jAny=L=>Object.keys(JOURNAL).some(k=>FISH[k]&&(!L||(FISH[k].loc||'pond')===L)&&jCan(k)),jb=k=>jCl(k)*JOURNAL[k].per,jPct=v=>+(v*100).toFixed(1);
/* ================= PET (Rob, round 5): 1 passive slot, 5 more open as the pet levels; levels cost rare materials fished up (first one free);
   reroll open slots for gold; locking a passive raises the reroll price; auto-reroll stops at a tier (F..SSS+) or a specific passive. Numbers are guesses. */
const PET_UNLOCK=10,PET_MAX=6,PET_NAMES={cat:['Biscuit','Marmalade','Pumpkin','Mochi','Ginger','Clover','Toffee','Nutmeg'],dog:['Buddy','Maple','Waffles','Scout','Honey','Pepper','Barley','Cocoa'],frenchie:['Truffle','Pierre','Olive','Bean','Louie','Beignet','Winston','Pebble']};
/* every pet the player can choose: label, sheet (6 poses x 4 directions, 32x32) and tap sound. A new pet = a row here and its PET_NAMES. */
const PET_KINDS={cat:{n:'Kitten',tex:'petCat',src:'sprites/v17/pet_cat.png',snd:'cat'},dog:{n:'Puppy',tex:'petDog',src:'sprites/v17/pet_dog.png',snd:'dog'},frenchie:{n:'Frenchie',tex:'petFrenchie',src:'sprites/v62/pet_frenchie.png',snd:'dog'}};
const petTex=k=>(PET_KINDS[k]||PET_KINDS.cat).tex;
const PET_MATS={scale:{name:'Glimmer Scale',f:0},pearl:{name:'Moon Pearl',f:1},charm:{name:'Starfish Charm',f:2}},PET_MK=['scale','pearl','charm'];
const PET_COST=[null,null,{scale:1},{scale:3},{scale:4,pearl:1},{scale:5,pearl:3},{pearl:4,charm:1}]; // materials to reach pet level i (slots = level)
const PET_DROP=[[.05,.01,.002],[.1,.03,.006],[.18,.08,.02],[.25,.15,.06]]; // chance per caught fish, by rarity: scale, pearl, charm
const PTIERS=['F','E','D','C','B','A','S','SS','SSS','SSS+'],PTIER_W=[26,21,16,12,9,6.5,4.5,3,1.5,.5],PTIER_M=[1,1.5,2,3,4,5.5,7,9,12,16],
  PTIER_COL=[0x9a9a9a,0xa8814f,0x6cb04c,0x35a597,0x4f95d0,0xa06ad8,0xe2b232,0xec7f2e,0xd8463f,0xf25ccc];
const PASSIVES={grow:{n:'Green Paws',b:.01,d:p=>`Crops grow ${p}% faster`},dbl:{n:'Lucky Nose',b:.004,d:p=>`+${p}% double harvest`},gold:{n:'Charmer',b:.01,d:p=>`Order gold +${p}%`},
  xp:{n:'Bright Eyes',b:.012,d:p=>`Order XP +${p}%`},sta:{n:'Pond Pal',b:.02,d:p=>`Fishing stamina refills ${p}% faster`},en:{n:'Log Buddy',b:.02,d:p=>`Chopping energy refills ${p}% faster`},
  prod:{n:'Busy Paws',b:.01,d:p=>`Mill, Kitchen and coop ${p}% faster`},plank:{n:'Woodsniffer',b:.002,d:p=>`+${p}% plank chance`},mat:{n:'Treasure Hunter',b:.03,d:p=>`Pet materials found ${p}% more often`},
  bin:{n:'Haggler',b:.01,d:p=>`Shipping bin pays +${p}%`},seed:{n:'Seed Keeper',b:.008,d:p=>`${p}% chance to keep a seed`},fr:{n:'Good Company',b:.03,d:p=>`Friendship points +${p}%`}};
const PK=Object.keys(PASSIVES),PET_RR_BASE=20,PET_RR_LV=10,PET_RR_LOCK=.5; // reroll gold = (20 + 10 x pet level) x (1 + 0.5 per locked passive)
function petSt(){const st=G.st;if(!st.pet)st.pet={has:0,kind:'cat',name:'',lv:1,mats:{scale:0,pearl:0,charm:0},slots:[null],lock:[false],rolls:0,auto:{k:'any',t:6,max:1}};return st.pet}
const petVal=s=>s?PASSIVES[s.k].b*PTIER_M[s.t]:0,pPct=v=>+(v*100).toFixed(1),petDesc=s=>PASSIVES[s.k].d(pPct(petVal(s)));
function pb(k){const st=G&&G.st;if(!st)return 0;let v=jwB(k)+hallPerk(k);if(!st.pet||!st.pet.has)return v;st.pet.slots.forEach(s=>{if(s&&s.k===k)v+=petVal(s)});return v} /* pet passives + worn jewelry */
/* ---- Jeweler (Rob, Dec 17): Opal crafts a Ring, Necklace and Brooch from gems + gold ore; each rolls a pet-style bonus, gems reroll it [numbers are guesses] ---- */
const JEWEL_UNLOCK=23,JW_T={ring:{name:'Ring',gems:1,ore:2,gold:500},neck:{name:'Necklace',gems:2,ore:3,gold:1200},brooch:{name:'Brooch',gems:3,ore:4,gold:2500}},JW_K=Object.keys(JW_T),JW_G=['gem_amethyst','gem_emerald','gem_ruby'],JW_GR=[1,2,3]; /* ruby rolls best of 3 tiers, emerald best of 2 */
function jwSt(){const st=G.st;if(!st.jewel)st.jewel={eq:{}};return st.jewel}
function jwRoll(g,ex){let t=0;for(let i=0;i<JW_GR[g];i++)t=Math.max(t,rollTier());const ks=PK.filter(k=>k!=='mat'&&k!==ex);return{g,k:ks[Math.floor(grand()*ks.length)],t}}
function jwB(k){const st=G&&G.st;if(!st||!st.jewel)return 0;let v=0;Object.values(st.jewel.eq).forEach(p=>{if(p&&p.k===k)v+=PASSIVES[k].b*PTIER_M[p.t]});return v}
function rollTier(){let x=grand()*100;for(let i=0;i<PTIERS.length;i++){if(x<PTIER_W[i])return i;x-=PTIER_W[i]}return 0}
function rollPassive(excl){const ks=PK.filter(k=>!excl.includes(k));return{k:ks[Math.floor(grand()*ks.length)],t:rollTier()}}
function petLocks(){const p=petSt();return p.lock.filter((l,i)=>l&&i<p.lv&&p.slots[i]).length}
function petRerollCost(){const p=petSt();return Math.round((PET_RR_BASE+PET_RR_LV*p.lv)*(1+PET_RR_LOCK*petLocks())*(1-jb('river_king'))/5)*5}
function petReroll(){const p=petSt(),keep=p.slots.filter((s,i)=>s&&i<p.lv&&p.lock[i]).map(s=>s.k),out=[];for(let i=0;i<p.lv;i++){if(p.lock[i]&&p.slots[i])continue;const s=rollPassive(keep);keep.push(s.k);p.slots[i]=s;out.push(i)}p.rolls++;return out}
function petCanLevel(){const p=petSt();if(!p.has||p.lv>=PET_MAX)return false;const c=PET_COST[p.lv+1];return Object.keys(c).every(k=>(p.mats[k]||0)>=c[k])}
function petLevelUp(){const p=petSt();if(!petCanLevel())return false;const c=PET_COST[p.lv+1];Object.keys(c).forEach(k=>p.mats[k]-=c[k]);p.lv++;p.slots[p.lv-1]=rollPassive(p.slots.filter(Boolean).map(s=>s.k));p.lock[p.lv-1]=false;return true}
function petDrop(r){const p=G.st.pet;if(!p||!p.has)return null;const o=PET_DROP[r]||PET_DROP[0],m=1+pb('mat')+jb('salmon');for(let i=2;i>=0;i--){if(grand()<o[i]*m){const k=PET_MK[i];p.mats[k]=(p.mats[k]||0)+1;return k}}return null}
const staMs=()=>STA_REGEN_MS/(1+jb('perch')+pb('sta')),enMs=()=>EN_REGEN_MS/(1+jb('trout')+pb('en'));
const FF={idle:0,cast1:1,cast2:2,reel1:3,reel2:4,catch:5},FTIP=[[84,35],[33,10.6],[90.8,41.9],[88.9,37.7],[85.4,33.2],null]; /* v25 layered farmer: rod tips ~5px higher */
const now=()=>Date.now()+((G&&G.st&&G.st.toff)||0);
/* Gameplay randomness (simulator Phase 1, Rob Dec 19): every roll that decides an outcome (drops, odds, orders, rewards)
   calls grand(); looks-only effects (particles, wobble, idle animations) keep Math.random. The two never share a stream,
   so a new sparkle can never shift a catch or a drop. The live game seeds G.rng once at boot (gameRng in 04_systems);
   the simulator and the browser tests plug in their own seeded or scripted generator. */
const grand=()=>(G.rng?G.rng():Math.random());
const ICON={dibber:['items',0],can:['items',1],scythe:['items',2],item_turnip:['items',3],item_carrot:['items',4],item_wheat:['items',5]};
const T=16, PATH_Y=22*T+11, STOP_X=20.5*T;
/* The land, in tiles (first column, first row, last column, last row). FARM0 is the farm everyone starts with; the 8 parcels of LAND lie around it, so new land has
   negative or larger tile numbers and nothing in a save ever moves (Rob, Dec 22). A corner (by) needs one of its two neighbours first. The price goes by how many
   parcels are owned, not by which one: LAND_COST, a gold sink sized by the balance review. */
const WORLD={c0:-12,r0:-12,c1:47,r1:51},FARM0={c0:0,r0:0,c1:35,r1:39},LAND_LV=11,LAND_COST=[5000,10000,20000,40000,80000,150000,250000,400000];
const LAND=[{id:'n',c0:0,r0:-12,c1:35,r1:-1},{id:'s',c0:0,r0:40,c1:35,r1:51},{id:'w',c0:-12,r0:0,c1:-1,r1:39},{id:'e',c0:36,r0:0,c1:47,r1:39},
  {id:'nw',c0:-12,r0:-12,c1:-1,r1:-1,by:['n','w']},{id:'ne',c0:36,r0:-12,c1:47,r1:-1,by:['n','e']},{id:'sw',c0:-12,r0:40,c1:-1,r1:51,by:['s','w']},{id:'se',c0:36,r0:40,c1:47,r1:51,by:['s','e']}];
const LAND_EDGE=[4,8,7]/* tiles of forest in view past the player's own land: at the sides, the top and the bottom, where the bars cover some */,ZOOM_MIN=.3/* furthest zoom-out, as a part of the base zoom (Rob, Dec 22) */;
const INIT_PLOTS=[];for(let r=17;r<=18;r++)for(let c=16;c<=18;c++)INIT_PLOTS.push([c,r]);
const EXPANSIONS=[
  {c0:16,c1:18,r0:19,r1:20,cost:20,lvl:2},
  {c0:19,c1:20,r0:17,r1:20,cost:60,lvl:3},
  {c0:14,c1:15,r0:17,r1:20,cost:150,lvl:4},
  {c0:21,c1:22,r0:17,r1:20,cost:300,lvl:6},
  {c0:14,c1:18,r0:24,r1:25,cost:600,pl:4,lvl:8},
  {c0:19,c1:20,r0:24,r1:25,cost:1000,pl:8,lvl:10}]; /* late expansions also take planks (plank sink, Dec 14) */
/* A whole farm: 50 plots, exactly what two sprinklers cover (5x5 each). Rob, Dec 23: the last expansion gave 6 plots before, now 4 */
const plotMax=()=>EXPANSIONS.reduce((n,e)=>n+(e.c1-e.c0+1)*(e.r1-e.r0+1),INIT_PLOTS.length);let PLOT_MAX=plotMax();
// mill upgrades (nail sink) [guess]
/* Rob (Dec 15): unlocking a building is a small gold fee; every upgrade tier costs progressively more planks + nails [numbers are guesses] */
const MILL_UP=[{slots:3,mul:1},{slots:5,mul:1,planks:2,nails:1,gold:200,lvl:8},{slots:6,mul:1,planks:5,nails:3,gold:500,lvl:10},{slots:7,mul:1,planks:10,nails:6,gold:1200,lvl:14}]/* Rob: Mill levels only add slots (Dec 20; speed-ups .75/.6 removed), 3/5/6/7 (Dec 21) */;
/* The farm every player starts with (Rob, Dec 22: a grass field whose road and landscape are pieces). road = blocks of Dirt Road, [first column, first row,
   last column, last row]; walk = the road from the farmhouse door, only for farms whose house stands on its first spot; pieces = [key, column, bottom row]. Trees,
   rocks and the first fence come from planDecor (01_art.js). */
const DEFAULT_LAYOUT={road:[[1,21,34,23]],walk:[11,14,13,20],pieces:[['farm_pond',22,30]]};
const CAM0={x:17.5*T,y:19.4*T};
let MILL_X=25.5*T,MILL_Y=19.6*T;const CARP_X=16*T;
/* ---- shop + ads (Rob: opt-in small buttons only, never popups; ad-skip keeps every daily cap) [prices are guesses] ---- */
const AD_ORDER_MAX=10,AD_ORDER_MUL=2;
/* Every order given with the ad earns a stamp. A full card is one of these pieces, in this order; once all are earned the player picks. Looks only, never sold */
const STAMP_CARD=20,STAMP_DECO=['stamp_gnome','stamp_toadstools','stamp_pinwheel','stamp_birdhouse','stamp_wheelbarrow','stamp_cat'];
const PRODUCTS={
  supporter:{name:'Supporter',price:'$11.99',ico:'icAdSkip',desc:'Ad-skip and all three helpers, for good.',own:['adSkip','autoFish','autoChop','autoMine']},
  adSkip:{name:'Ad-skip',price:'$4.99',ico:'icAdSkip',desc:'Skip every ad for good: rewards are claimed instantly. Daily limits stay the same.'},
  helpers3:{name:'All three helpers',price:'$8.99',ico:'icAuto',desc:'Auto-fishing, auto-chopping and auto-mining, for good.',own:['autoFish','autoChop','autoMine']},
  autoFish:{name:'Auto-fishing',price:'$3.99',ico:'icAuto',desc:'Your farmer casts and reels on their own, landing commons and rares. Epic and legendary bites still need you.'},
  autoChop:{name:'Auto-chopping',price:'$3.99',ico:'icAuto',desc:'Your farmer chops on their own while you are in the woods. Same energy, same logs and planks.'},
  autoMine:{name:'Auto-mining',price:'$3.99',ico:'icAuto',desc:'Your farmer mines on their own while you are in the mine. Same energy, same ore and gems.'},
  nails:{name:'Pouch of nails',price:'$0.99',ico:'nails_bundle',desc:'5 nails for buildings and tool upgrades.',n:5},
  /* cosmetic sets: every DECO piece with set:<this id>, for good, free to place, no function. Offered in the Shop and the Build list, always whole: no piece is ever
     sold by itself (Rob, Dec 23). set = its pieces as the store shows them, row by row. The id stays 'cottage': farms that own the set have it saved */
  cottage:{name:'Moonlit Garden',price:'$4.99',set:[['wisteria_arch','koi_pond','moonlit_bench'],['lantern_pillar','flower_bowl','moonstone_path','miniature_tree']]}};
const POUCH_WEEK=2,NAIL_AD=1;/* Greta sells at most this many pouches a week (from Monday midnight ET); one ad a day gives NAIL_AD nails. Both from her unlock */
/* ---- Blacksmith (L12): nails for gold + tool upgrades, a planks/nails sink [all guesses] ---- */
let FORGE_X=30.5*T,FORGE_Y=19.8*T;const GRETA_AT=[[-32,3],[18,5]]/* her two spots by the forge: beside it, and right of the anvil */,GRETA_WAY=[[-28,10],[24,10]]/* between them she goes round the front of the barrel, steps, anvil and logs */;const SMITH_UNLOCK=12,NAIL_PRICES=[250,250,250,500,1000,2000],NAIL_DAY=NAIL_PRICES.length/* Rob (Dec 21): 6 gold nails a day, each priced by how many were bought today (was 3 at 250) */,SMITH_NAME='Greta the Blacksmith';
const TOOL_TIERS=['Basic','Copper','Iron','Enchanted'],TIER_COL=['#f6e7c8','#f0a060','#cfd8e0','#d9b8ff'];
const TOOLS_UP={can:{name:'Watering Can',icon:'can',v:[.05,.1,.15],eff:v=>`+${Math.round(v*100)}% grow speed`},
  scythe:{name:'Scythe',icon:'scythe',v:[.05,.1,.15],eff:v=>`${Math.round(v*100)}% double harvest`},
  dibber:{name:'Seed Dibber',icon:'dibber',v:[.1,.2,.3],eff:v=>`${Math.round(v*100)}% seed save`}};
const TOOL_COST=[{gold:700,planks:0,nails:1},{gold:2000,planks:0,nails:3},{gold:5000,planks:0,nails:6}]; /* Rob (Dec 18): tool upgrades take no planks, a bit more gold; nails unchanged */
/* ---- Jam Kitchen (L13): second production building, uses late crops [all guesses] ---- */
const KITCH_UNLOCK=13,KITCH_COST={gold:0}/* was 800 */,KITCH_SLOTS=3,KITCH_UP=[{slots:3,mul:1},{slots:4,mul:1,planks:3,nails:2,gold:600,lvl:14},{slots:4,mul:.75,planks:6,nails:4,gold:1200,lvl:16},{slots:5,mul:.6,planks:12,nails:8,gold:2500,lvl:19}],kitchSlots=()=>KITCH_UP[(G.st.kitch&&G.st.kitch.lv)||0].slots,kitchMul=()=>KITCH_UP[(G.st.kitch&&G.st.kitch.lv)||0].mul;let KITCH_X=8.5*T,KITCH_Y=18.8*T;
const RECIPES={bread:{name:'Bread',need:{flour:3},ms:600000,bake:1},honeycake:{name:'Honey Cake',need:{honey:2,flour:3},ms:1350000,bake:1,first:'honey'},jam:{name:'Strawberry Jam',need:{strawberry:3},ms:1500000},preserve:{name:'Pumpkin Preserve',need:{pumpkin:3},ms:900000},custard:{name:'Egg Custard',need:{egg:3},ms:1200000},cheese:{name:'Cheese',need:{milk:3},ms:1800000},butter:{name:'Butter',need:{milk:2},ms:900000},stew:{name:'Veggie Stew',need:{turnip:4,carrot:4},ms:750000,learn:'granny'},pie:{name:'Pumpkin Pie',need:{pumpkin:2,flour:3},ms:1050000,learn:'baker',bake:1},cornbread:{name:'Cornbread',need:{corn:2,flour:2},ms:1200000,lv:14,bake:1},bpie:{name:'Blueberry Pie',need:{blueberry:3,flour:2},ms:1800000,lv:16,bake:1},muffin:{name:'Sunny Muffin',need:{sunflower:2,egg:2,flour:2},ms:2250000,lv:17,bake:1},soap:{name:'Lavender Soap',need:{lavender:3,honey:1},ms:1800000,lv:20}};
/* ---- chicken coop (L9) [numbers are guesses]: feed each hen HEN_FEED wheat, she lays PEN_YIELD eggs. Calmer timers (Rob, Dec 23): eggs, milk, flour and every ordinary recipe take 2.5 times as long as before, and a fed hen or cow eats double and gives double ---- */
const COOP_UNLOCK=9,COOP_COST={gold:0}/* was 300 */,COOP_UP=[{hens:3,mul:1},{hens:4,mul:1,planks:2,nails:1,gold:300,lvl:10},{hens:5,mul:.8,planks:5,nails:3,gold:800,lvl:13},{hens:6,mul:.65,planks:10,nails:6,gold:1800,lvl:17}],COOP_HENS=3,EGG_MS=600000,HEN_FEED=2,PEN_YIELD=2;let COOP_X=10*T,COOP_Y=26.6*T;
/* ---- dairy barn (round 5, L11) [numbers are guesses]: feed each cow BARN_FEED wheat, she gives PEN_YIELD milk; cheese + butter cook in the Jam Kitchen ---- */
const BARN_UNLOCK=11,BARN_COST={gold:0}/* was 600 */,BARN_UP=[{cows:2,sheep:2,mul:1},{cows:3,sheep:2,mul:1,planks:3,nails:2,gold:600,lvl:12},{cows:4,sheep:3,mul:.8,planks:6,nails:4,gold:1400,lvl:15},{cows:4,sheep:4,mul:.6,planks:12,nails:8,gold:2800,lvl:19}]/* Rob, Dec 27: 4 cows and 4 sheep at the top. sheep = how many live here once they are bought (actBuySheep); mul is for the milk only */,BARN_COWS=2,BARN_FEED=4,MILK_MS=900000,MILK_FIRST_MS=30000;let BARN_X=4.5*T,BARN_Y=26.6*T;
/* Rob (Dec 15): in Build mode, press and hold moves buildings too. st.bpos {key:[x,y]} overrides the default spots */
/* Dec 21 (Rob: everything movable): the farmhouse, shipping bin, quest board, pet bed (with its bowl), order stand and town pieces use the same table. They only move, never get removed. */
/* The order stand's art and size in one place. To swap the art: replace the file and set its frame size, base (the pixel
   row where it touches the ground), frames (2 = idle, then someone waiting) and tiles (cols x rows). Its lowest row is kept free in
   front of it: the villager waits there (Rob, Dec 22). The right side of its usual spot stays put. */
const STAND={file:'v33/order_stand.png'/* Rob's v32 art at two thirds */,fw:64,fh:64,base:60,frames:2,cols:2,rows:2},STAND0=[(19-STAND.cols/2)*T,14.6*T];
let HOME_X=12.5*T,HOME_Y=15*T,BIN_X=15.75*T,BIN_Y=15.5*T,QB_X=10.6*T,QB_Y=17.2*T,PET_X=6.375*T,PET_Y=20.625*T,STAND_X=STAND0[0],STAND_Y=STAND0[1];
const BDEF={mill:[25.5*T,19.6*T],forge:[30.5*T,19.8*T],kitch:[8.5*T,18.8*T],coop:[10*T,26.6*T],barn:[4.5*T,26.6*T],home:[12.5*T,15*T],bin:[15.75*T,15.5*T],board:[10.6*T,17.2*T],pet:[6.375*T,20.625*T],stand:STAND0/* the order stand, where villagers wait (Rob, Dec 22) */,tatters:[21.5*T,24*T+11]/* Tatters' post, beside the lower plots and well inside the opening view (09c_tatters.js) */,lark:[14.5*T,15*T+11]/* Lark's stump, between the farmhouse and the bin (09d_lark.js) */,easel:[21*T,20*T+11]/* Vivi and her easel, right of the plots (09g_vivi.js) */};
/* The town pieces (Rob, Dec 22: the town moved onto the farm): the Mayor's house, Mabel's stall, the well, Opal's stall, and the Old Grange Hall with its donation crate. Movable, never removed.
   TOWN_SPOTS = where they stand at first, [col,row,w,h] with the top left tile: Rob's layout, jeweler and crate put next to it (stall, well and jeweler one row up, so the coop's bubble below stays clear of them).
   The hall and its crate appear after the first jam (actHallReveal). TPOS = where each piece stands now. */
const TOWN_SPOTS={hall:[21,8,4,2],mayor:[16,7,3,2],stall:[9,22,3,2],well:[12,22,2,2],jewel:[7,22,2,2],crate:[20,9,1,1]};
const TOWN_K=['mayor','stall','well','jewel','hall','crate'],TPOS={};
const townPieceOn=k=>k==='hall'||k==='crate'?!!G.st.hall:townOpen()&&(k!=='jewel'||G.st.level>=JEWEL_UNLOCK);
/* the small ones: they wait for a cleared tile instead of clearing trees and rocks */
const BSMALL={bin:1,board:1,pet:1,stand:1,tatters:1,lark:1,easel:1};
/* these can be moved but never go into storage */
const BSTAY={tatters:1,lark:1,easel:1};/* while one of them is off that piece: their name on the Farm scene */const BOFF={tatters:'tat',lark:'lark',easel:'vivi'};
/* Tatters has come to the farm; the look of his post: 0 clear, 1 rain, 2 snow, by tomorrow's weather */
const tatOn=()=>!!G.st.tatIn,tatLook=()=>({rain:1,storm:1,snow:2})[weather(dayIdx()+1)]||0;
/* Lark has come; the icon of each season's song */
const larkOn=()=>!!G.st.larkIn,SONG_IC={spring:'hudSpring',summer:'icSun',fall:'hudAutumn',winter:'hudWinter'};
/* Vivi has come */
const VIVI_LV=10,viviOn=()=>!!G.st.viviIn;
const petBedOn=()=>G.st.level>=PET_UNLOCK||!!(G.st.pet&&G.st.pet.has);
/* A building in storage (st.away[k] = where it was lifted from; Rob, Dec 23) keeps working. It stands far outside the world until it is placed again, so nothing of it shows. */
const PARK=[-400*T,-400*T],bAway=k=>!!(G.st.away&&G.st.away[k]);
function applyBpos(){const b=(G.st&&G.st.bpos)||{},g=k=>bAway(k)?PARK:b[k]||BDEF[k];[MILL_X,MILL_Y]=g('mill');[FORGE_X,FORGE_Y]=g('forge');[KITCH_X,KITCH_Y]=g('kitch');[COOP_X,COOP_Y]=g('coop');[BARN_X,BARN_Y]=g('barn');[HOME_X,HOME_Y]=g('home');[BIN_X,BIN_Y]=g('bin');[QB_X,QB_Y]=g('board');[PET_X,PET_Y]=g('pet');TOWN_K.forEach(k=>TPOS[k]=g(k));[STAND_X,STAND_Y]=bAt('stand',...bCell('stand',...g('stand')))}
function bBox(k,x,y){return k==='coop'?[x-40,y-42,x+40,y+24]:k==='barn'?[x-44,y-42,x+44,y+28]:k==='home'?[x-38,y-62,x+38,y+2]:k==='bin'?[x-12,y-18,x+12,y+2]:k==='board'?[x-18,y-30,x+18,y+4]:k==='pet'?[x-10,y-10,x+22,y+6]:k==='mayor'?[x-26,y-58,x+26,y+28]/* down to the trees that would hide her door */:k==='hall'?[x-32,y-60,x+32,y+28]:k==='crate'?[x-14,y-22,x+14,y+34]/* down to the trees that would hide it */:k==='stall'?[x-26,y-34,x+26,y+4]:k==='well'||k==='jewel'?[x-18,y-34,x+18,y+4]:k==='tatters'?[x-8,y-19,x+8,y+2]:k==='lark'?[x-9,y-20,x+9,y+2]:k==='easel'?[x-14,y-19,x+14,y+2]:k==='stand'?[x-STAND.fw/4,y-STAND.base/2+1,x+STAND.fw/4,y+2]:[x-26,y-58,x+26,y+10]}
function bList(){const st=G.st,o=[['bin',BIN_X,BIN_Y],['board',QB_X,QB_Y],['home',HOME_X,HOME_Y],['stand',STAND_X,STAND_Y]];if(st.mill&&st.mill.built)o.push(['mill',MILL_X,MILL_Y]);if(st.level>=SMITH_UNLOCK)o.push(['forge',FORGE_X,FORGE_Y]);if(st.kitch&&st.kitch.built)o.push(['kitch',KITCH_X,KITCH_Y]);if(st.coop&&st.coop.built)o.push(['coop',COOP_X,COOP_Y]);if(st.barn&&st.barn.built)o.push(['barn',BARN_X,BARN_Y]);if(petBedOn())o.push(['pet',PET_X,PET_Y]);TOWN_K.forEach(k=>{if(townPieceOn(k))o.push([k,...TPOS[k]])});if(tatOn())o.push(['tatters',...((st.bpos||{}).tatters||BDEF.tatters)]);if(larkOn())o.push(['lark',...((st.bpos||{}).lark||BDEF.lark)]);if(viviOn())o.push(['easel',...((st.bpos||{}).easel||BDEF.easel)]);return st.away?o.filter(([k])=>!st.away[k]):o}
/* Rob: the footprint box, the grid and the check must agree, so a building owns whole tiles [c0,r0,c1,r1] */
const BFOOT={coop:[-2,-1,2,1],barn:[-2,-1,2,1],home:[-2,-1,2,0],bin:[0,0,0,0],board:[0,0,1,0],pet:[0,0,1,0],well:[0,-1,1,0],jewel:[0,-1,1,0],hall:[-1,-1,2,0],crate:[0,0,0,0],tatters:[0,0,0,0],lark:[0,0,0,0],easel:[0,0,1,0],stand:[0,2-STAND.rows,STAND.cols-1,1]/* the stand's own tile row is its anchor, the row in front comes after it */},BFOOT0=[-1,-1,1,0],B2W={board:1,well:1,jewel:1,hall:1,easel:1}/* two or four tiles wide: they stand on the line between them */;
/* a building's anchor tile, and the world spot its sprite stands on there (the inverse of each other) */
function bCell(k,x,y){return[k==='stand'?Math.round(x/T-STAND.cols/2):B2W[k]?Math.round(x/T)-1:Math.floor(x/T),k==='home'?Math.round(y/T)-1:Math.floor(y/T)]}
function bAt(k,c,r){if(k==='pet')return[(c+.375)*T,(r+.625)*T];if(k==='tatters'||k==='lark')return[(c+.5)*T,r*T+11];if(k==='easel')return[(c+1)*T,r*T+11];return[(k==='stand'?c+STAND.cols/2:B2W[k]?c+1:c+.5)*T,(k==='home'?r+1:k==='bin'?r+.5:r+.6)*T]}
TOWN_K.forEach(k=>{const [c,r,,h]=TOWN_SPOTS[k];TPOS[k]=BDEF[k]=bAt(k,c-(BFOOT[k]||BFOOT0)[0],r+h-1)});
function bTiles(k,x,y){const [c,r]=bCell(k,x,y),f=BFOOT[k]||BFOOT0;return[c+f[0],r+f[1],c+f[2],r+f[3]]}
/* what a building needs from each tile: big ones clear trees and rocks under them, small ones wait for a cleared tile */
/* keep = a hold-move outside Build mode: nothing is cleared, so scenery blocks the big ones too */
const bPiece=(k,keep)=>({k:'_b',nonat:!BSMALL[k]&&!keep});
/* A building from storage also fits where it was lifted from when only scenery that stood there all along is in the way (the first quest board stands under a tree). */
const bOwnSpot=(k,x,y)=>{const st=G.st,a=(st.away||{})[k];return !!(a&&a[0]===x&&a[1]===y&&st.lay0&&JSON.stringify(st.lay0.moved)===JSON.stringify(st.moved||{}))};
function bFree(k,x,y,keep){if(keep&&bNatUnder(k,x,y).length)return false;const t=bTiles(k,x,y),d=bOwnSpot(k,x,y)?{k:'_b',nonat:true}:bPiece(k,keep);for(let r=t[1];r<=t[3];r++)for(let c=t[0];c<=t[2];c++){if(!tileFree(c,r,d))return false}return true}
function bFoot(g,k,x,y,ok,a){const t=bTiles(k,x,y);g.fillStyle(ok?0x8ad0ff:0xff7a6a,a).fillRect(t[0]*T,t[1]*T,(t[2]-t[0]+1)*T,(t[3]-t[1]+1)*T);g.lineStyle(1,ok?0x2f7fd0:0xd0402a,.8).strokeRect(t[0]*T+.5,t[1]*T+.5,(t[2]-t[0]+1)*T-1,(t[3]-t[1]+1)*T-1)}
/* buildings clear the trees, bushes and rocks under them (no cost) */
function bNatUnder(k,x,y){const cl=G.st.cleared||[],b=bBox(k,x,y),out=[];DECOR.forEach(o=>{if(o.k==='house'||!o.id||cl.includes(o.id)||out.includes(o.id))return;if(o.k==='fence'){const t=bTiles(k,x,y),c=Math.floor(o.x/T),r=Math.floor(o.y/T);if(c<t[0]||c>t[2]||r<t[1]||r>t[3])return}else if(BSMALL[k]||!(o.x>b[0]-6&&o.x<b[2]+6&&o.y>b[1]&&o.y<b[3]+14))return;out.push(o.id)});return out}
function bClearNat(k,x,y){natClear(bNatUnder(k,x,y))}
/* scenery that is cleared for good: its id goes to st.cleared, and a spot it was moved to is forgotten */
function natClear(ids){const st=G.st;st.cleared=(st.cleared||[]).concat(ids);if(st.moved)ids.forEach(id=>delete st.moved[id])}
/* Rob (Dec 15): every building costs gold now, so all of them are bought and placed from Build mode (no placeholder sites on the farm) */
const BLDS=[{k:'mill',name:'Mill',lv:MILL_UNLOCK,cost:MILL_COST.gold,ic:'b_mill',is:.6,t:'Grinds flour'},{k:'coop',name:'Chicken Coop',lv:COOP_UNLOCK,cost:COOP_COST.gold,ic:'b_coop',is:.6,t:'Hens lay eggs'},{k:'barn',name:'Dairy Barn',lv:BARN_UNLOCK,cost:BARN_COST.gold,ic:'b_barn',is:.6,t:'Cows give milk'},{k:'kitch',name:'Jam Kitchen',lv:KITCH_UNLOCK,cost:KITCH_COST.gold,ic:'b_kitch',is:.6,t:'Jams and treats'}];
const bBuilt=k=>!!(G.st[k]&&G.st[k].built);
/* the Plot card in Build mode: only there while put-away plots wait in st.plotStock */
const PLOT_D={k:'plot',name:'Plot',plot:1,lv:1,cost:0};
function bItem(k){if(k==='plot')return{k,name:'Plot',lv:1,cost:0,ic:'d_plot',is:.5,d:PLOT_D};const b=BLDS.find(x=>x.k===k);if(b)return{...b,bld:true,own:bAway(k)?1:0,cost:bAway(k)?0:b.cost};/* the farmhouse, bin, town pieces...: only seen here while they are in storage */if(BDEF[k])return{k,name:LAY_NAME[k],lv:1,cost:0,bld:true,svc:1,own:bAway(k)?1:0};const d=DECO.find(x=>x.k===k);const own=d?storedN(k):0;return d?{k,name:d.name,lv:d.lv,/* stored ones go down first, for free */own,cost:own?0:decoCost(d),pl:own?0:d.pl,ic:'d_'+k,is:d.w?.3:d.h?.32:d.g?.5:.4,d}:null}
const bigPiece=d=>!!(d&&(d.gh||d.mus||d.loom));
function bTab(k){if(k==='plot')return 'farm';if(BDEF[k])return 'bld';const d=DECO.find(x=>x.k===k);return bigPiece(d)||d.lm?'bld':isBuild(d)?'farm':'deco'}
const needConf=it=>!!it&&(it.bld||isBuild(it.d)||it.d.lm||it.d.rows>1||(it.own?it.d.cost:it.cost)>=300);
function bOwned(it){const st=G.st;if(it.bld)return !bAway(it.k)&&(it.svc||bBuilt(it.k));return !!(it.d.max&&(st.deco||[]).filter(o=>o.k===it.k).length>=it.d.max)}
const BTXT={sprinkler:'Waters nearby crops',beehive:'Makes honey',tree_apple:'Grows apples',tree_peach:'Grows peaches',creamery:'Cheese and butter',loom:'Wool into cloth',tailor:'Sweaters and rugs',museum:'Trophies, more gold',greenhouse:'Grows exotic crops'};
/* names on the Layout Mode boxes for the pieces that are not in the Build list */
const LAY_NAME={home:'Farmhouse',bin:'Bin',board:'Quest Board',forge:'Blacksmith',pet:'Pet bed',mayor:"Mayor's house",stall:"Mabel's stall",well:'Well',jewel:'Jeweler',hall:'Grange Hall',crate:'Crate',stand:'Order stand',coop:'Coop',barn:'Barn',tatters:'Tatters',lark:'Lark',easel:'Vivi'};
const BGHOST={mill:['mill','idle',112/128],forge:['forge','v6',112/128],kitch:['jamk','v6',112/128],coop:['coop7',2,80/96],barn:['barn11',2,80/96],home:['farmhouse23',0,125/144],bin:['bin',undefined,1,1],board:['board7',0,56/64],pet:['petui',1,.85],mayor:['mayorH31',1,93/96],stall:['stand_mabel',2,1],well:['tprops',1,1],jewel:['stand_opal',2,1],hall:['hall31',0,124/128],crate:['crate31',0,1],stand:['ostand32',undefined,STAND.base/STAND.fh],tatters:['tatP50',0,1],lark:['larkP51',0,1],easel:['viviSet53',0,1]};
/* the picture of a piece while it is carried: the Mayor's building site and the fountain look different */
/* the frame of that picture */const bGF=k=>{const f=bGhost(k)[1];return k==='home'?homeTier():k==='tatters'?tatLook():f==='idle'?MF.idle:f==='v6'?V6F.idle:f};
const bGhost=k=>k==='mayor'&&!mayorHome()?['mayorH31',0,BGHOST.mayor[2]]:k==='well'&&G.st.town&&G.st.town.fount?['fount21',0,1]:k==='hall'?['hall31',hallLook(),BGHOST.hall[2]]:BGHOST[k];
/* ---- the wool chain (Rob, Dec 23): sheep -> Loom (cloth) -> Tailor (sweaters, rugs), like Mill and Bakery. Every number of it is here.
   sheep: wheat a shearing takes, how long it grows, how much wool it gives. Goods: ingredients, time, bin price, XP, and ask = how much of the usual amount an
   order asks for, because each one takes more wool than it did ---- */
const WOOL={sheep:{feed:4,ms:1200000,out:2},
  cloth:{need:{wool:4},ms:1200000,sell:340,xp:40,ask:3/4},sweater:{need:{cloth:2},ms:1800000,sell:840,xp:65,ask:5/8},rug:{need:{cloth:3},ms:2700000,sell:1360,xp:140,ask:1/2}};
Object.assign(GOODS,{apple:{name:'Apple',pl:'apples',sell:25,xp:5,seedCost:0},peach:{name:'Peach',pl:'peaches',sell:40,xp:7,seedCost:0}});Object.assign(GOODS,{honey:{name:'Honey',pl:'honey',sell:60,xp:10,seedCost:0},honeycake:{name:'Honey Cake',pl:'honey cakes',sell:280,xp:40,seedCost:0}});Object.assign(GOODS,{milk:{name:'Milk',pl:'milk',sell:45,xp:8,seedCost:0},ore_copper:{name:'Copper Ore',pl:'copper ore',sell:30,xp:0,seedCost:0},ore_iron:{name:'Iron Ore',pl:'iron ore',sell:60,xp:0,seedCost:0},ore_gold:{name:'Gold Ore',pl:'gold ore',sell:120,xp:0,seedCost:0},gem_amethyst:{name:'Amethyst',pl:'amethysts',sell:150,xp:0,seedCost:0},gem_emerald:{name:'Emerald',pl:'emeralds',sell:300,xp:0,seedCost:0},gem_ruby:{name:'Ruby',pl:'rubies',sell:600,xp:0,seedCost:0},wool:{name:'Wool',pl:'wool',sell:70,xp:10,seedCost:0},cloth:{name:'Cloth',pl:'cloth',sell:WOOL.cloth.sell,xp:WOOL.cloth.xp,seedCost:0},rug:{name:'Rug',pl:'rugs',sell:WOOL.rug.sell,xp:WOOL.rug.xp,seedCost:0},sweater:{name:'Sweater',pl:'sweaters',sell:WOOL.sweater.sell,xp:WOOL.sweater.xp,seedCost:0},cheese:{name:'Cheese',pl:'cheese',sell:220,xp:30,seedCost:0},butter:{name:'Butter',pl:'butter',sell:120,xp:16,seedCost:0},egg:{name:'Egg',pl:'eggs',sell:30,xp:6,seedCost:0},custard:{name:'Egg Custard',pl:'egg custard',sell:150,xp:22,seedCost:0},jam:{name:'Strawberry Jam',pl:'strawberry jam',sell:180,xp:25,seedCost:0},preserve:{name:'Pumpkin Preserve',pl:'pumpkin preserve',sell:130,xp:18,seedCost:0},stew:{name:'Veggie Stew',pl:'veggie stew',sell:110,xp:16,seedCost:0},pie:{name:'Pumpkin Pie',pl:'pumpkin pie',sell:170,xp:24,seedCost:0}});Object.assign(GOODS,{truffle:{name:'Truffle',pl:'truffles',sell:150,xp:20,seedCost:0}});Object.assign(GOODS,{cornbread:{name:'Cornbread',pl:'cornbread',sell:170,xp:26,seedCost:0},muffin:{name:'Sunny Muffin',pl:'sunny muffins',sell:300,xp:42,seedCost:0},soap:{name:'Lavender Soap',pl:'lavender soap',sell:380,xp:55,seedCost:0},bpie:{name:'Blueberry Pie',pl:'blueberry pie',sell:290,xp:42,seedCost:0}});
const RECAP_MIN_MS=5*60000; // welcome-back summary after 5+ minutes away
const FONT='"Tiny5", monospace' /* Rob: Pixelify was unreadable (C looked like 0); Tiny5 is a crisp pixel font */,NUMFONT='"VT323", monospace' /* Rob picked VT323 (hated Press Start 2P digits) */;
