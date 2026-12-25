// ---- seasons + weather (round 3): shared by every player, seasons rotate every SEASON_DAYS ET days; rain waters crops [lengths/odds are guesses] ----
const SEASONS=['spring','summer','fall','winter'],SEASON_NAMES=['Spring','Summer','Fall','Winter'],SEASON_DAYS=7,SEASON_FAST=.8,SEASON_UNLOCK=5;
const CROP_SEASONS={wheat:[0,3],carrot:[0,2],turnip:[1,2],pumpkin:[2],strawberry:[0,1],corn:[1,2],blueberry:[1,3],sunflower:[1,2],lavender:[0,1]};
const RAIN_P=[.35,.15,.3,0],SNOW_P=[0,0,0,.45];
const SEASON_PAL={spring:{g1:'#86c262',g2:'#72ae54',g3:'#a2d478',g4:'#5e9a4a',g5:'#528a40',flowers:['#f8bed2','#fadc78','#fbf6ec']},summer:{g1:'#7cb65a',g2:'#68a24c',g3:'#94c96a',g4:'#548f43',g5:'#4a7f3b',flowers:['#ffffff','#f29bb0','#f5c542','#b7a6f2']},
  fall:{g1:'#a39a4e',g2:'#8f8642',g3:'#b8ad5c',g4:'#7a7038',g5:'#685e30',flowers:['#e2782c','#c44632','#ecb840']},winter:{g1:'#eef4fa',g2:'#d6e2f0',g3:'#ffffff',g4:'#b8c8e0',g5:'#9fb2d2',flowers:['#c8d8ec','#96b096']}};
const dayIdx=()=>{const [y,m,d]=dayKey().split('-').map(Number);return Math.floor(Date.UTC(y,m-1,d)/864e5)};
/* Rob (Dec 17): new farms start on Spring day 1 (st.sd0 = start day); older saves keep the shared calendar */
/* these take a day (dayIdx), today without one */
const sdIdx=(d=dayIdx())=>d-((G.st&&G.st.sd0!=null)?G.st.sd0:0);
const seasonIdx=d=>{const o=G.st&&G.st.dev&&G.st.dev.season;return o!=null?o:((Math.floor(sdIdx(d)/SEASON_DAYS)%4)+4)%4};
const seasonDay=()=>((sdIdx()%SEASON_DAYS)+SEASON_DAYS)%SEASON_DAYS+1;
const inSeason=k=>!!G.st&&G.st.level>=SEASON_UNLOCK&&G.st.tut>=99&&(CROP_SEASONS[k]||[]).includes(seasonIdx());
/* the weather of a day; the dev override holds for today only, st.dev.tom for any other day */
function weather(day){const st=G.st,d=day==null?dayIdx():day;/* Rob (Dec 17): tutorial and a new farm's first day are always clear */if(st.tut<99||(st.sd0!=null&&sdIdx(d)<=0))return 'clear';const o=st.dev&&(d===dayIdx()?st.dev.weather:st.dev.tom);if(o)return o;if(st.level<SEASON_UNLOCK)return 'clear';const s=seasonIdx(d);let h=Math.sin(d*12.9898+78.233)*43758.5453;h-=Math.floor(h);return h<RAIN_P[s]?'rain':h<RAIN_P[s]+SNOW_P[s]?'snow':'clear'}
// ---- day/night (round 5): follows the player's own clock; dusk 17-19:30, night until 5:30, dawn to 7 ----
const NIGHT_A=.4;
/* the hour of the farm's day, 0 to 24: the player's own clock (Dev can set it) */
const dayHour=()=>{const st=G.st,o=st&&st.dev&&st.dev.hour,d=new Date(now());return o!=null?o:d.getHours()+d.getMinutes()/60};
function nightLevel(){const h=dayHour();
  if(h>=7&&h<17)return{d:0,dusk:0};if(h>=17&&h<19.5){const k=(h-17)/2.5;return{d:k*NIGHT_A,dusk:1-k}}if(h>=19.5||h<5.5)return{d:NIGHT_A,dusk:0};const k=(7-h)/1.5;return{d:k*NIGHT_A,dusk:0}}
// ---- weekly festival (round 4): the last FEST_DAYS days of every season; bring crops to the basket for tier prizes [numbers are guesses] ----
const FEST=[{name:'Blossom Fair',deco:'fest_arch'},{name:'Sunny Fest',deco:'fest_lantern'},{name:'Harvest Festival',deco:'fest_pumpkins'},{name:'Starlight Night',deco:'fest_snowman'}],FEST_DAYS=2,FEST_TIERS=[40,100,200],FEST_UNLOCK=8,FEST_ORDER=1.25;
const festOn=()=>{const st=G.st;if(!st||st.tut<99||st.level<FEST_UNLOCK)return false;if(st.dev&&st.dev.fest)return true;return seasonDay()>SEASON_DAYS-FEST_DAYS};
const festId=()=>Math.floor(sdIdx()/SEASON_DAYS)*4+seasonIdx();
function festTake(k){/* FJ-002: crops that still count toward the last prize (never more than you have) */const fs=festState(),left=FEST_TIERS[2]-fs.n,have=G.st.items[k]||0;if(left<=0)return 0;return Math.min(have,Math.ceil(left/(inSeason(k)?2:1)))}
function festState(){const st=G.st,id=festId();if(!st.fest||st.fest.id!==id)st.fest={id,n:0,got:0};return st.fest}
const festReward=i=>{const L=G.st.level;return i===0?{gold:100+20*L}:i===1?{gold:250+40*L,xp:60+15*L}:{deco:FEST[seasonIdx()].deco,gold:150+20*L}};
// repaint the procedural ground with a season's grass + flower colours (cached per season)
/* Rob (Dec 18): fishing + woods share the farm's season (the mine keeps its own). Green pixels of their art take the farm's
   season colours: each pixel becomes the season's version of its nearest summer grass shade, keeping its own brightness. */
const SEA_TEX={fish:['pondGround','lbank','rbank','lpine','willow','flily','fprops','tree0','tree1','bush','stump','fm_river_terrain','fm_lake_terrain','fm_forest_bg','fm_forest_props','fm_willow','fm_lake_pine','fm_reeds','fm_cattails','fm_shore_props','fm_river_rock','fm_lake_rock'],lum:['forestGround','ltree','lprops','lbg']};
function seaTexKey(sc,key,si){if(si===1||!sc.textures.exists(key))return key;const nk=key+'_sea'+si;if(sc.textures.exists(nk))return nk;
  const T0=sc.textures.get(key),src=T0.getSourceImage(),cv=document.createElement('canvas');cv.width=src.width;cv.height=src.height;const x=cv.getContext('2d');x.drawImage(src,0,0);
  const id=x.getImageData(0,0,cv.width,cv.height),D=id.data,G5=['g1','g2','g3','g4','g5'],A=G5.map(k=>hexrgb(SEASON_PAL.summer[k])),B=G5.map(k=>hexrgb(SEASON_PAL[SEASONS[si]][k]));
  for(let i=0;i<D.length;i+=4){if(!D[i+3])continue;const r=D[i],g=D[i+1],b=D[i+2];if(g<=r||g<=b)continue;const mx=g,mn=Math.min(r,b),sat=(mx-mn)/mx;if(sat<.12)continue;
    let bi=0,bd=1e9;for(let j=0;j<5;j++){const a=A[j],d=(a[0]-r)**2+(a[1]-g)**2+(a[2]-b)**2;if(d<bd){bd=d;bi=j}}
    const w=Math.min(1,(sat-.12)/.2),a=A[bi],t=B[bi],lr=(.3*r+.59*g+.11*b)/(.3*a[0]+.59*a[1]+.11*a[2]);[r,g,b].forEach((v,c)=>{D[i+c]=Math.max(0,Math.min(255,Math.round(v*(1-w)+t[c]*lr*w)))})}
  x.putImageData(id,0,0);const ct=sc.textures.addCanvas(nk,cv);T0.getFrameNames().forEach(n=>{const f=T0.get(n);if(!ct.has(n))ct.add(n,0,f.cutX,f.cutY,f.cutWidth,f.cutHeight)});return nk}
function seaApply(sc,keys){const si=seasonIdx(),walk=L=>L.forEach(o=>{if(o.list)walk(o.list);if(!o.texture||!o.setTexture)return;const k0=o.__k0||o.texture.key;if(!(keys.includes(k0)||k0.startsWith('shore_')))return;o.__k0=k0;const nk=seaTexKey(sc,k0,si);if(o.texture.key!==nk){const fr=o.frame&&o.frame.name;o.setTexture(nk,fr)}});walk(sc.children.list)}
function seasonGround(sc,si){const key='ground_'+SEASONS[si];if(sc.textures.exists(key))return key;
  const src=sc.textures.get('grass').getSourceImage(),canvas=(w,h)=>{const c=document.createElement('canvas');c.width=w;c.height=h;return c},W=src.width,H=src.height,one=canvas(W,H),x=one.getContext('2d');x.drawImage(src,0,0);
  if(si!==1){const id=x.getImageData(0,0,W,H),D=id.data,S=SEASON_PAL[SEASONS[si]],hex=h=>[parseInt(h.slice(1,3),16),parseInt(h.slice(3,5),16),parseInt(h.slice(5,7),16)],map=new Map();
    ['g1','g2','g3','g4','g5'].forEach(g=>map.set(hex(PAL[g]).join(),hex(S[g])));SEASON_PAL.summer.flowers.forEach((f,i)=>map.set(hex(f).join(),hex(S.flowers[i%S.flowers.length])));
    fjAddFarmGroundSeasonMap(map,hex,SEASONS[si]);
    for(let i=0;i<D.length;i+=4){const m=map.get(D[i]+','+D[i+1]+','+D[i+2]);if(m){D[i]=m[0];D[i+1]=m[1];D[i+2]=m[2]}}
    x.putImageData(id,0,0)}
  /* the land around it is the same grass, mirrored at each edge so no seam shows */
  const all=canvas((WORLD.c1-WORLD.c0+1)*T,(WORLD.r1-WORLD.r0+1)*T),y=all.getContext('2d');
  for(let i=-1;i<2;i++)for(let j=-1;j<2;j++){y.setTransform(i?-1:1,0,0,j?-1:1,-WORLD.c0*T+(i<0?0:i?2*W:0),-WORLD.r0*T+(j<0?0:j?2*H:0));y.drawImage(one,0,0)}
  sc.textures.addCanvas(key,all);return key}
/* ---- daily quest board (L3): 3 small goals a day, reset at midnight ET, gold+XP rewards [numbers are guesses] ---- */
const QUEST_UNLOCK=3;
// ---- decorations (round 3): buy and place on free farm tiles; refunded in full when removed [prices/levels are guesses] ----
/* Rob (Dec 21-22): sprinklers, beehives and fruit trees each have their own ladder: 1st to 4th, then 20,000 each, no max, no
   planks. Compost bins are flat. was = the price before the ladders (refunds of pieces bought then). */
const RISE=[1500,3000,6000,12000,20000];
const DECO_UNLOCK=6,DECO=[
  /* the farm's own road and pond (Rob, Dec 22): free. road = the bottom layer, under everything else; shape = tiles in each row of the footprint, top to bottom, centred */
  {k:'path_dirt',name:'Dirt Road',sh:'dirt35',f:0,cost:0,lv:3,g:1,road:1,own:1},{k:'farm_pond',name:'Pond',sh:'farmpond',f:0,cost:0,lv:3,w:8,rows:6,shape:[2,6,8,8,6,2],max:1,own:1},
  {k:'path_gravel',name:'Gravel Path',sh:'paths8',f:2,cost:5,lv:3,g:1},{k:'path_stone',name:'Stone Path',sh:'paths8',f:0,cost:10,lv:3,g:1},{k:'path_wood',name:'Wood Path',sh:'paths8',f:1,cost:15,lv:3,g:1},
  {k:'fence_h',name:'Fence',sh:'deco8',f:0,cost:20,lv:3},{k:'fence_v',name:'Side Fence',sh:'deco8',f:1,cost:20,lv:3},{k:'fence_post',name:'Fence Post',sh:'deco8',f:2,cost:15,lv:3},
  {k:'flowerbed_red',name:'Red Flowers',sh:'deco8',f:3,cost:40,lv:4},{k:'flowerbed_yellow',name:'Yellow Flowers',sh:'deco8',f:4,cost:40,lv:4},{k:'flowerbed_blue',name:'Blue Flowers',sh:'deco8',f:5,cost:40,lv:4},
  {k:'barrel_planter',name:'Barrel Planter',sh:'deco8',f:6,cost:60,lv:5},{k:'scarecrow',name:'Scarecrow',sh:'decoT8',f:1,cost:100,lv:5,h:64},{k:'bench',name:'Bench',sh:'bench8',f:0,cost:200,lv:6,w:2},
  {k:'lamppost',name:'Lamppost',sh:'decoT8',f:0,cost:150,lv:8,h:64},{k:'birdbath',name:'Birdbath',sh:'deco8',f:7,cost:120,lv:10},{k:'sprinkler',name:'Sprinkler',sh:'sprk',f:0,lad:'sprk',costs:RISE,was:500,lv:7,sprk:1},{k:'beehive',name:'Beehive',sh:'hive',f:0,lad:'hive',costs:RISE,was:600,lv:9,hive:1},{k:'compost',name:'Compost Bin',sh:'comp24',f:0,lad:'comp',costs:[1500],was:400,lv:9,comp:1,max:2},{k:'tree_apple',name:'Apple Tree',sh:'ftree14',f:0,lad:'tree',costs:RISE,was:800,lv:8,h:96,fruit:'apple'},{k:'tree_peach',name:'Peach Tree',sh:'ftree14',f:4,lad:'tree',costs:RISE,was:1000,lv:10,h:96,fruit:'peach'},{k:'greenhouse',name:'Greenhouse',sh:'gh19',f:1,cost:0,lv:18,w:3,rows:2,gh:1,max:1}/* Rob (Dec 20): big pieces are free too (Greenhouse was 2000, Museum 1500, Loom 1500, Creamery 600) */,{k:'museum',name:'Museum',sh:'mus21',f:1,cost:0,lv:13,w:3,rows:2,mus:1,max:1},{k:'loom',name:'Loom',sh:'loom22',f:1,cost:0,lv:21,w:3,rows:2,loom:1,max:1,chain:'wool'},{k:'tailor',name:'Tailor',sh:'tailor47',f:1,cost:0,lv:21,w:3,rows:2,loom:1,max:1,chain:'cloth'},{k:'creamery',name:'Creamery',sh:'cream23',f:1,cost:0,lv:11,w:3,rows:2,loom:1,max:1,chain:'milk'},{k:'bakery',name:'Bakery',sh:'bake30',f:1,cost:0,lv:MILL_UNLOCK,w:3,rows:2,loom:1,max:1,chain:'flour'},
  {k:'fest_arch',name:'Blossom Arch',sh:'fest9',f:0,cost:0,lv:1,h:64,fest:1},{k:'fest_lantern',name:'Sun Lantern',sh:'fest9',f:1,cost:0,lv:1,h:64,fest:1},{k:'fest_pumpkins',name:'Harvest Pile',sh:'fest9',f:2,cost:0,lv:1,h:64,fest:1},{k:'fest_snowman',name:'Snowman',sh:'fest9',f:3,cost:0,lv:1,h:64,fest:1},/* the Grand Reopening's gift */{k:'vane',name:'Golden Weathervane',sh:'vane31',f:0,cost:0,lv:1,fest:1,icon:'icVane'},
  /* stamp card pieces (STAMP_DECO) */...[['gnome','Garden Gnome'],['toadstools','Toadstools'],['pinwheel','Pinwheel'],['birdhouse','Birdhouse'],['wheelbarrow','Wheelbarrow'],['cat','Stone Cat']].map(([k,name],f)=>({k:'stamp_'+k,name,sh:'stamp37',f,cost:0,lv:1,fest:1})),
  /* Harvest Drive pieces (DRIVE_DECO): bought with tokens, never sold for money */...[['arch','Rose Arch'],['table','Tea Table'],['picnic','Picnic'],['cart','Flower Cart'],['sundial','Sundial'],['can','Can Planter']].map(([k,name],f)=>({k:'drive_'+k,name,sh:'drive39',f,cost:0,lv:1,fest:1,...(k==='picnic'?{flat:1}:{})/* a blanket lies on the ground: no shadow */})),
  /* Blue Ribbon Book prizes (RIB_PRIZES) */{k:'rib_post',name:'Blue Ribbon Post',sh:'ribbon_post',f:0,cost:0,lv:1,fest:1},{k:'rib_scarecrow',name:'Golden Scarecrow',sh:'golden_scarecrow',f:0,cost:0,lv:1,h:64,fest:1},{k:'rib_arch',name:'Ribbon Arch',sh:'ribbon_arch',f:0,cost:0,lv:1,w:2,h:80,fest:1},{k:'rib_statue',name:'Farmer Statue',sh:'farmer_statue',f:0,cost:0,lv:1,w:2,rows:2,h:96,fest:1},
  /* keepsakes of the Museum's wings (WINGS) */...[['pantry_shelf','Pantry Shelf'],['fish_tank','Fish Tank'],['crystal_geode','Crystal Geode'],['orchid_terrarium','Orchid Terrarium'],['golden_sheaf','Golden Sheaf']].map(([k,name])=>({k:'keep_'+k,name,sh:'keep_'+k,f:0,cost:0,lv:1,fest:1})),
  /* town landmarks (LANDMARKS): placed as a site, never bought here. fh and foot = height of the picture and the row on the footprint's bottom edge */
  ...[['clock',3,2,160,156],['band',4,3,128,124],['observ',4,3,128,124],['carousel',4,3,128,124]].map(([id,w,rows,fh,foot])=>({k:'lm_'+id,name:LANDMARKS.find(L=>L.id===id).name,sh:'lm_'+id,f:2,cost:0,lv:1,w,rows,fh,foot:foot/fh,max:1,lm:id,icon:'icLm_'+id})),
  /* mounted fish (MOUNT_COST): bought with fishing tokens, a frame a kind in FISH order */...Object.keys(FISH).map((k,f)=>({k:'mount_'+k,name:FISH[k].name,sh:'mount58',f,cost:0,lv:1,fest:1})),
  /* paid sets (PRODUCTS, set): free once owned, up to max of each (no max: as many as the player likes). an = [frames, ms a frame], foot = the row of the picture on the footprint's bottom edge */
  {k:'koi_pond',name:'Koi Pond',sh:'koi35',f:0,cost:0,lv:3,w:3,rows:3,max:1,flat:1/* lies in the ground: no shadow */,set:'cottage',an:[32,160],foot:104/112},
  {k:'wisteria_arch',name:'Wisteria Arch',sh:'wisteria_arch',f:0,cost:0,lv:3,w:2,h:80,set:'cottage'},{k:'moonlit_bench',name:'Moonlit Bench',sh:'moonlit_bench',f:0,cost:0,lv:3,w:2,set:'cottage'},
  {k:'lantern_pillar',name:'Lantern Pillar',sh:'lantern_pillar',f:0,cost:0,lv:3,set:'cottage'},{k:'flower_bowl',name:'Flower Bowl',sh:'wisteria_flower_bowl',f:0,cost:0,lv:3,h:40,set:'cottage'},
  {k:'moonstone_path',name:'Moonstone Path',sh:'moonstone_stepping_path',f:0,cost:0,lv:3,g:1,set:'cottage'},{k:'miniature_tree',name:'Miniature Tree',sh:'flowering_miniature_tree',f:0,cost:0,lv:3,h:56,set:'cottage'}];
const ICON_PX=19,ICON_SM=10,ICON_UNI=new Set(['rain29','hud13','hammer26','pick26','seedbag26','bldic26','hearts32','exo26','exoseed26','exog26','jewel27','mineup34','townic27','satchel26','wish26']),ICON_UK=new Set(['icLetter','icLm_clock','icLm_band','icLm_observ','icLm_carousel','icYear','icShutter','wing_pantry','wing_fish','wing_mine','wing_greenhouse','wing_golden','slotDash','icRibbon','icDrive','icDriveD','icMayorH','icHall','icCrate','icVane','icLand','icStamp','icStampCard','bld_bakery','b_barn','b_coop','b_kitch','b_mill','bld_creamery','bld_greenhouse','bld_loom','bld_mill','bld_museum','bld_tailor','crateE','crateF','heart','heartBig','heartE','heartF','icAdSkip','icAuto','icComp','icWagon','ljack','mat_charm','mat_pearl','mat_scale','pawStar','petBed','petBowl','recCook','recNo','recOk','recUnknown','slotLocked','slotOpen','ui_bonus_gold','ui_refill_fish','ui_refill_lumber','can','chestC','chestO','dibber','gem_amethyst','gem_emerald','gem_ruby','giftBox','gold_carrot','gold_pumpkin','gold_strawberry','gold_turnip','gold_wheat','iaxe','iaxe1','iaxe2','icBasket','icBook','icCal','icFest','icTrophy','ilog','inails','iplank','item_apple','item_blueberry','item_bpie','item_bread','item_butter','item_carrot','item_cheese','item_cloth','item_comm','item_corn','item_cornbread','item_cream','item_custard','item_egg','item_flour','item_gem_amethyst','item_gem_emerald','item_gem_ruby','item_hay','item_honey','item_honeycake','item_jam','item_lavender','item_milk','item_muffin','item_ore_copper','item_ore_gold','item_ore_iron','item_peach','item_pie','item_preserve','item_pumpkin','item_rug','item_soap','item_stew','item_strawberry','item_sunflower','item_sweater','item_truffle','item_turnip','item_wheat','item_wool','nails_box','nails_bundle','ore_copper','ore_gold','ore_iron','pickaxe','recipeCard','ribbon','scythe','seed_blueberry','seed_carrot','seed_corn','seed_lavender','seed_pumpkin','seed_strawberry','seed_sunflower','seed_turnip','seed_wheat','streakGift','ui_quest']); /* v26 batch 2 redrawn keys */ /* Rob: one icon size everywhere (ICON_PX), plus one small size for inline cost/price badges */
const DECO_BY=new Map(DECO.map(d=>[d.k,d])),decoOf=k=>DECO_BY.get(k),isBuild=d=>!!(d&&(d.sprk||d.hive||d.fruit||d.gh||d.mus||d.loom||d.comp)),BUILD_UNLOCK=7;ICON.icBuild=['hammer21',0];DECO.forEach(d=>ICON['d_'+d.k]=[d.sh,d.f]);ICON.d_plot=['ploticon',0];['rmBld','rmFarm','rmDeco','rmPlot','rmAll','icStored','icPutBack'].forEach((k,i)=>{ICON[k]=['build42',i];ICON_UNI.add('build42')});/* the bottom bar (Rob, Dec 23) */ICON.barMap=['barmap43',0];/* the blue recipe book, so Recipes and the Book itself differ */ICON.icRecipes=['rui12',0];ICON.barMore=['barbasket43',0];ICON.icAgain=['again43',0];ICON_UNI.add('again43').add('barmap43').add('barbasket43');ICON.d_bakery=['bakeic30',0,3.33];ICON.bld_bakery=['bakeic30',0];ICON.d_tailor=['tailoric47',0,3.33];ICON.bld_tailor=['tailoric47',0];/* 32px icon drawn at the other Build cards' size */ICON.icDeco=['deco8',3];/* v13 HUD icon pass (replaces procedural icons) */Object.assign(ICON,{gear:['hud13',0],hudFish:['hud13',1],hudAxe:['hud13',2],icShop:['hud13',3],heartBig:['hud13',4],icDeco:['hud13',5],icPaw:['hud13',6],recBook:['hud13',7],icX:['hud13',9],icXr:['hud13',10],arrowL:['hud13',11],tv:['hud13',12],icPlay:['hud13',13],lock:['hud13',14],lockOn:['hud13',14],lockOff:['hud13',15],icReroll:['hud13',16],reset:['hud13',17],star:['hud13',18],coin:['hud13',19],hudSpring:['hud13',20],icSun:['hud13',21],hudAutumn:['hud13',22],hudWinter:['hud13',23],plus:['hud13',24],dot:['hud13',25],note:['hud13',26],hudSound:['hud13',27],hand:['hud13',28]});Object.assign(ICON,{icLantern:['mineup34',0],icSifter:['mineup34',1],icSatchel:['satchel26',0],icWish:['wish26',0],icBoard:['townic27',0],icJewel:['townic27',3],icBuild:['hammer26',0],hudPick:['pick26',0],icSeedBag:['seedbag26',0],b_mill:['bldic26',0],b_coop:['bldic26',1],b_barn:['bldic26',2],b_kitch:['bldic26',3],ljack:['bldic26',4],heartF:['hearts32',0],heartH:['hearts32',1],heartE:['hearts32',2]}); /* v26 icon pass batch 3 */ /* v26 icon pass */
Object.assign(ICON,{icCal:['items14',9],item_honey:['items14',0],item_honeycake:['items14',1],gold_turnip:['items14',2],gold_carrot:['items14',3],gold_wheat:['items14',4],gold_pumpkin:['items14',5],gold_strawberry:['items14',6],chestC:['items14',7],chestO:['items14',8],streakGift:['items14',10],item_apple:['items14',11],item_peach:['items14',12]});
Object.assign(ICON,{lk_m:['lkui',0],lk_f:['lkui',1],lk_hair:['lkui',2],lk_hat:['lkui',3],lk_shirt:['lkui',4],lk_over:['lkui',5],lk_boots:['lkui',6],lk_dice:['lkui',7]});Object.assign(ICON,{crateE:['wui24',0],crateF:['wui24',1],icWagon:['wui24',2],icComp:['wui24',3]});Object.assign(ICON,{icRain:['rain29',0],icSnow:['w8',0],icLeaf:['w8',2],icFest:['fui9',0],icBasket:['fui9',1],icTrophy:['fui9',2],icBook:['fui9',3]});
/* ---- Free placement (Rob, Dec 21): one rule for every tile. A tile is free unless something solid owns it: a plot, a building's
   footprint (farmhouse, bin and quest board included), another piece on the same layer, the pond, or a tree, rock or fence that
   is not cleared yet. Nothing is reserved for visitors or for land that is not bought. Ground pieces (g) and solid pieces are
   two layers, so a bench can stand on a path; Dirt Road lies under both, and under plots, buildings and scenery. G.movO / G.movB / G.movP = the piece, building or plot being moved: it never
   blocks itself. d = a DECO entry, PLOT_D, or a made-up piece ({k:'_b',nonat:1} = clears trees and rocks under it). ---- */
/* ---- Land: st.land = ids of the parcels bought, in order. ---- */
const landHas=id=>(G.st.land||[]).includes(id),inRect=(b,c,r)=>c>=b.c0&&c<=b.c1&&r>=b.r0&&r<=b.r1;
const landMine=(c,r)=>inRect(FARM0,c,r)||LAND.some(p=>inRect(p,c,r)&&landHas(p.id));
/* Can things stand on this tile? It is the player's, and not on the rim next to forest: one tile at the sides and the bottom, two at the top, where tall things rise. */
const landIn=(c,r)=>{for(let y=r-2;y<=r+1;y++)for(let x=c-1;x<=c+1;x++)if(!landMine(x,y))return false;return true};
/* the parcels for sale now, and what the next one costs */
const landOpen=()=>G.st.tut>=99&&G.st.level>=LAND_LV,landNext=p=>!landHas(p.id)&&(!p.by||p.by.some(landHas)),landCost=()=>LAND_COST[(G.st.land||[]).length];
/* the smallest rectangle round all the player's land, with e more tiles where the world has them (e = sides, top, bottom) */
function landBox(e=[0,0,0]){const b={...FARM0};LAND.forEach(p=>{if(landHas(p.id)){b.c0=Math.min(b.c0,p.c0);b.r0=Math.min(b.r0,p.r0);b.c1=Math.max(b.c1,p.c1);b.r1=Math.max(b.r1,p.r1)}});
  b.c0=Math.max(b.c0-e[0],WORLD.c0);b.r0=Math.max(b.r0-e[1],WORLD.r0);b.c1=Math.min(b.c1+e[0],WORLD.c1);b.r1=Math.min(b.r1+e[2],WORLD.r1);b.cols=b.c1-b.c0+1;b.rows=b.r1-b.r0+1;b.x=b.c0*T;b.y=b.r0*T;b.w=b.cols*T;b.h=b.rows*T;return b}
/* Asking tileFree about many tiles in a row: fn runs with everything on the farm sorted by tile once (nothing may change meanwhile). */
function manyTiles(fn){if(G.tix)return fn();const at=(m,c,r,o)=>{const k=c*4096+r,l=m.get(k);if(l)l.push(o);else m.set(k,[o])},X=G.tix={nat:new Map(),deco:new Map(),plot:new Set(),b:new Set()};
  DECOR.forEach(o=>{if(o.k!=='house'&&o!==G.movN)at(X.nat,Math.floor(o.x/T),Math.floor(o.y/T),o)});G.st.plots.forEach(p=>{if(p!==G.movP)X.plot.add(p.c*4096+p.r)});
  (G.st.deco||[]).forEach(o=>{if(o===G.movO)return;const d=decoOf(o.k);for(let i=0;i<(d.rows||1);i++)for(let j=0;j<(d.w||1);j++)if(decoCov(d,o.c,o.r,o.c+j,o.r-i))at(X.deco,o.c+j,o.r-i,o)});
  bList().forEach(([k,x,y])=>{if(k===G.movB)return;const t=bTiles(k,x,y);for(let c=t[0];c<=t[2];c++)for(let r=t[1];r<=t[3];r++)X.b.add(c*4096+r)});try{return fn()}finally{G.tix=null}}
const plotAt=(c,r)=>G.st.plots.find(p=>p.c===c&&p.r===r&&p!==G.movP),sprkAt=(c,r)=>(G.st.deco||[]).find(o=>o.k==='sprinkler'&&o.c===c&&o.r===r);
/* a sprinkler standing on a plot keeps it from being planted */
const plotBlocked=p=>!!sprkAt(p.c,p.r);
/* does piece d, standing with its bottom left tile at c0,r0, cover the tile c,r */
const decoCov=(d,c0,r0,c,r)=>{const w=d.w||1,n=d.rows||1;return r<=r0&&r>r0-n&&c>=c0&&c<c0+w&&(!d.shape||Math.abs(c-c0-(w-1)/2)<d.shape[r-r0+n-1]/2)};
const decoOn=(o,c,r)=>decoCov(decoOf(o.k),o.c,o.r,c,r);
const roadAt=(c,r)=>(G.st.deco||[]).some(o=>o.c===c&&o.r===r&&o.k==='path_dirt');
/* the path on a tile, or the road under it */
const groundAt=(c,r)=>{const l=(G.st.deco||[]).filter(o=>o.c===c&&o.r===r&&decoOf(o.k).g);return l.find(o=>!decoOf(o.k).road)||l[0]};
/* pieces share a tile when they lie on different layers: road, paths, everything that stands */
const decoLay=d=>d.road?2:d.g?1:0;
function tileFree(c,r,d){const st=G.st,W=d.w||1,H=d.rows||1,X=G.tix,D=X?null:(st.deco||[]).filter(o=>o!==G.movO&&o.r>r-H&&o.r<r+8&&o.c>c-8&&o.c<c+W)/* only what can reach these tiles: the biggest piece is 8 x 6 */,
    on=(cc,rr)=>X?X.deco.get(cc*4096+rr)||[]:D.filter(o=>decoOn(o,cc,rr)),plot=(cc,rr)=>X?X.plot.has(cc*4096+rr):!!plotAt(cc,rr);
  /* Rob: sprinklers go on plots only, one each */if(d.sprk)return plot(c,r)&&!on(c,r).length;
  const B=d.road||X?[]:bList().filter(([k])=>k!==G.movB).map(([k,x,y])=>bTiles(k,x,y)),
    /* is this tree, rock or fence in the way of the tile whose middle is x,y? Things can't hide behind a tree's canopy */inWay=(o,x,y)=>{if(o.k==='house'||o===G.movN)return false;const dx=Math.abs(o.x-x),dy=o.y-y;return o.k.startsWith('tree')&&!d.g&&!d.shape?dx<22&&dy>-8&&dy<58:dx<10&&dy>-4&&dy<16},
    nat=(cc,rr)=>{const x=cc*T+8,y=rr*T+8;if(!X)return DECOR.some(o=>inWay(o,x,y));for(let a=cc-2;a<=cc+2;a++)for(let b=rr;b<=rr+4;b++){const l=X.nat.get(a*4096+b);if(l&&l.some(o=>inWay(o,x,y)))return true}return false};
  for(let i=0;i<H;i++)for(let j=0;j<W;j++){const cc=c+j,rr=r-i;if(d.shape&&!decoCov(d,c,r,cc,rr))continue;
    if(!landIn(cc,rr)||plot(cc,rr))return false;
    if(X?!d.road&&X.b.has(cc*4096+rr):B.some(t=>cc>=t[0]&&cc<=t[2]&&rr>=t[1]&&rr<=t[3]))return false;
    if(!d.nonat&&!d.road&&nat(cc,rr))return false;
    if(on(cc,rr).some(o=>{const od=decoOf(o.k);return d.plot?!od.road:d.road&&od.shape?true:decoLay(od)===decoLay(d)}))return false}
  return true}
/* Free tiles the game itself leaves alone when it picks a spot (previews, critters, pet digs): the dirt road, the farmhouse's
   front walk and land that is not bought yet. The player can still build there. */
function quietTile(c,r,land/* true = the tiles of later expansions count too */){const [hc,hr]=bCell('home',HOME_X,HOME_Y);return !roadAt(c,r)&&!(Math.abs(c-hc)<=1&&r>hr&&r<=hr+6)&&(land||!EXPANSIONS.some((e,i)=>i>=(G.st.exp||0)&&c>=e.c0&&c<=e.c1&&r>=e.r0&&r<=e.r1))}
/* ---- Build mode storage (Rob, Dec 23): a piece the player takes away waits, the very same one with all it holds and the tile it stood on, and goes down
   again for free. Nothing stops meanwhile: every timer runs on the clock. st.store = placed pieces, st.bag = plots with their crops, st.away = buildings.
   Free pieces (dirt road, paid sets) have nothing to keep, prizes have their own stock (festOwn), so have plots that never found a tile (plotStock). ---- */
const canStore=d=>!!d&&d!==PLOT_D&&!d.fest&&(isBuild(d)||!!(d.cost||d.pl||d.lm)),storedN=k=>(G.st.store||[]).reduce((n,o)=>n+(o.k===k),0),
  /* how many of k wait to be placed, whatever stock they are in */waitN=k=>k==='plot'?(G.st.bag||[]).length+(G.st.plotStock||0):BDEF[k]?+bAway(k):(decoOf(k)||{}).fest?(G.st.festOwn||{})[k]||0:storedN(k),
  /* Rob: everything except decorations, roads and sprinklers must be placed again before Build mode closes: how many still wait */mustDeco=o=>{const d=decoOf(o.k);return (isBuild(d)||lmBusy(o))&&!d.sprk&&!o.opt},
  lmBusy=o=>{const id=(decoOf(o.k)||{}).lm;return !!id&&lmSt().id===id},
  mustN=()=>{const st=G.st;return Object.keys(st.away||{}).length+(st.store||[]).filter(mustDeco).length+(st.bag||[]).length};
/* The plots in storage, in the order they go down: planted ones first, crop by crop, the ripest of each first; then the empty ones. */
const bagOrder=()=>{const i=k=>k?Object.keys(CROPS).indexOf(k):99;return[...(G.st.bag||[])].sort((a,b)=>i(a.crop)-i(b.crop)||(b.g||0)-(a.g||0)||(a.t||0)-(b.t||0))};
/* What the next one costs. Pieces with a price ladder (lad) get dearer with each one of that ladder owned, in storage or placed; the last price
   repeats. Apple and peach trees share one ladder (Rob, Dec 22). */
const ladN=l=>(G.st.deco||[]).concat(G.st.store||[]).filter(o=>(decoOf(o.k)||{}).lad===l).length;
const decoCost=d=>d.lad?d.costs[Math.min(ladN(d.lad),d.costs.length-1)]:d.cost;
/* ---- Farmhouse milestones (Rob): tap the house for tiered goals; finishing a tier upgrades the house [numbers are guesses] ---- */
const SPRK_R=2/* Rob (Dec 21): waters 5x5, was 4 = 9x9 */,HOME_UNLOCK=3,HOME_GOLD=.05;
const hS=k=>(G.st.stats||{})[k]||0,maxHearts=()=>Math.max(0,...VILLS.map(v=>hearts(v.id))),bestTool=()=>Math.max(0,...Object.values(G.st.smith.tools||{})),riverFish=()=>Object.keys(FISH).filter(k=>FISH[k].loc==='river'&&(G.st.fish.log||{})[k]>0).length;
/* Rob (Dec 15): farmhouse tiers cost planks + nails and need other buildings at certain tiers; big reward + fanfare each time [numbers are guesses] */
const bG=(k,n,t)=>({t,k,v:()=>bTier(k),n});
const HOME_TIERS=[
  {name:'Little Cabin'},
  {name:'Cozy Cottage',gold:800,xp:250,pl:3,nl:0,goals:[{t:'Reach level 7',v:()=>G.st.level,n:7},bG('mill',1,'Build the Mill')]},
  {name:'Farmhouse',gold:2000,xp:600,pl:8,nl:2,goals:[{t:'Reach level 10',v:()=>G.st.level,n:10},bG('mill',2,'Mill at Lv 2'),bG('coop',1,'Build the chicken coop')]},
  {name:'Homestead',gold:4500,xp:1400,pl:14,nl:5,goals:[{t:'Reach level 13',v:()=>G.st.level,n:13},bG('mill',3,'Mill at Lv 3'),bG('coop',2,'Coop at Lv 2'),bG('barn',1,'Build the dairy barn'),bG('kitch',1,'Build the Jam Kitchen')]},
  {name:'Manor',gold:9000,xp:3000,pl:22,nl:9,goals:[{t:'Reach level 17',v:()=>G.st.level,n:17},bG('kitch',2,'Jam Kitchen at Lv 2'),bG('barn',2,'Barn at Lv 2'),bG('coop',3,'Coop at Lv 3'),bG('creamery',1,'Place the Creamery')]}];
const homeTier=()=>(G.st.home&&G.st.home.tier)||0;
const homeNext=()=>HOME_TIERS[homeTier()+1]||null;
const homeReady=()=>{const n=homeNext();return !!n&&G.st.tut>=99&&G.st.level>=HOME_UNLOCK&&n.goals.every(g=>g.v()>=g.n)&&G.st.lum.planks>=(n.pl||0)&&G.st.nails>=(n.nl||0)};
/* ---- Daily gift calendar: one small gift per ET day, 7-day cycle. Missing a day never resets progress (cozy, no pressure). Opt-in button, never a popup. Never nails. [amounts are guesses] ---- */
const LOGIN_UNLOCK=4;
function loginSt(){const st=G.st;if(!st.login)st.login={last:'',n:0};return st.login}
const loginReady=()=>G.st.tut>=99&&G.st.level>=LOGIN_UNLOCK&&loginSt().last!==dayKey();
function loginGift(d){const st=G.st,L=st.level,g=b=>Math.round(b*(1+L/8)/10)*10,pet=st.pet&&st.pet.has,best=Object.keys(CROPS).filter(k=>CROPS[k].unlock<=L).pop();
  return [{t:g(60)+'g, 5 seeds',ico:'seed_'+best,gold:g(60),seed:[best,5]},{t:'2 Shiny Bait',ico:'bait',bait:2},{t:g(120)+'g',ico:'coin',gold:g(120)},
    pet?{t:'Glimmer Scale',ico:'mat_scale',mat:['scale',1]}:{t:g(100)+'g',ico:'coin',gold:g(100)},{t:'Fish stamina',ico:'hudFish',sta:1},{t:g(200)+'g, '+(20+8*L)+' XP',ico:'star',gold:g(200),xp:20+8*L},
    pet?{t:g(300)+'g, Pearl',ico:'streakGift',gold:g(300),mat:['pearl',1],big:1}:{t:g(400)+'g box',ico:'streakGift',gold:g(400),big:1}][d]}
function giveLogin(r){const st=G.st;if(r.gold)st.gold+=r.gold;if(r.xp)st.xp+=r.xp;if(r.seed)st.seeds[r.seed[0]]=(st.seeds[r.seed[0]]||0)+r.seed[1];if(r.bait)st.fish.bait=(st.fish.bait||0)+r.bait;if(r.mat){const p=petSt();p.mats[r.mat[0]]=(p.mats[r.mat[0]]||0)+r.mat[1]}if(r.sta){st.fish.sta=fishMax();st.fish.t=now()}}
/* Rob (Dec 20): clearing trees, bushes, rocks and stumps is free (was tree 60, bush 15, rock 30, stump 30) */const CLEAR_COST={tree:0,bush:0,rock:0,stump:0};
CLEAR_COST.fence=0;/* Rob (Dec 21): every tile can be freed, so the old fence pieces clear like rocks */
const natKind=d=>d.k.startsWith('tree')?'tree':d.k;
const natHere=(c,r)=>DECOR.find(d=>natKind(d) in CLEAR_COST&&Math.floor(d.x/T)===c&&Math.floor(d.y/T)===r);
/* the building (or bin, board, stand...) whose footprint covers a tile */
const bAtTile=(c,r)=>bList().find(([k,x,y])=>{const t=bTiles(k,x,y);return c>=t[0]&&c<=t[2]&&r>=t[1]&&r<=t[3]});
/* ... or whose picture rises over it */
const bArtAt=(c,r)=>bList().find(([k,x,y])=>{const b=bBox(k,x,y),X=c*T+8,Y=r*T+8;return X>=b[0]&&X<=b[2]&&Y>=b[1]&&Y<=y});
/* Can this tree, bush, rock, stump or fence piece stand on tile c,r (Rob, Dec 22: scenery moves too). Like any piece it needs a free tile, and a tree must not hide a
   plot, a building or a piece behind it: the same tiles those may not be placed on. */
function natFree(d,c,r){const m=G.movN;G.movN=d;let ok=tileFree(c,r,{k:'_n'});if(ok&&natKind(d)==='tree')for(let rr=r-3;ok&&rr<=r;rr++)for(let cc=c-1;cc<=c+1;cc++)if(landIn(cc,rr)&&!tileFree(cc,rr,{k:'_n',nonat:1}))ok=false;G.movN=m;return ok}
function natAt(c,r){/* Rob: let the player clear trees, bushes, rocks and stumps (Decorate > remove) */let best=null,bd=1e9;DECOR.forEach(d=>{if(!(natKind(d) in CLEAR_COST))return;const dc=Math.floor(d.x/T),dr=Math.floor(d.y/T),tall=natKind(d)==='tree';if(Math.abs(dc-c)>(tall?1:0))return;if(r>dr||r<dr-(tall?3:0))return;const dist=Math.abs(d.x-(c*T+8))+Math.abs(dr-r)*2;if(dist<bd){bd=dist;best=d}});return best}
/* Greenhouse (L18): 4 beds, exotic crops only (Rob, Dec 22), no watering, 3 crops per seed [numbers are guesses] */
const GH_SLOTS=4,GH_YIELD=3,GH_SPEED=.8;
/* ---- Greenhouse exotics (Rob, Dec 17): crops that only grow in the greenhouse, about a day each [numbers are guesses] ---- */
const EXO={coffee:{name:'Coffee',pl:'coffee beans',grow:72000,sell:140,xp:28,seed:120},cocoa:{name:'Cocoa',pl:'cocoa pods',grow:79200,sell:170,xp:32,seed:150},vanilla:{name:'Vanilla',pl:'vanilla pods',grow:86400,sell:210,xp:38,seed:180},orchid:{name:'Orchid',pl:'orchids',grow:86400,sell:280,xp:46,seed:220}},EXO_K=Object.keys(EXO),EXO_R=['mocha','cocoacake','vpud','bouquet'];
EXO_K.forEach(k=>GOODS[k]={name:EXO[k].name,pl:EXO[k].pl,sell:EXO[k].sell,xp:EXO[k].xp,seedCost:0});
Object.assign(GOODS,{mocha:{name:'Mocha',pl:'mochas',sell:420,xp:60,seedCost:0},cocoacake:{name:'Cocoa Cake',pl:'cocoa cakes',sell:520,xp:70,seedCost:0},vpud:{name:'Vanilla Pudding',pl:'vanilla puddings',sell:560,xp:75,seedCost:0},bouquet:{name:'Orchid Bouquet',pl:'orchid bouquets',sell:950,xp:110,seedCost:0}});
Object.assign(RECIPES,{mocha:{name:'Mocha',need:{coffee:2,milk:1},ms:600000,lv:18},cocoacake:{name:'Cocoa Cake',need:{cocoa:2,flour:2,egg:1},ms:900000,lv:18,bake:1},vpud:{name:'Vanilla Pudding',need:{vanilla:1,milk:2,egg:2},ms:900000,lv:18},bouquet:{name:'Orchid Bouquet',need:{orchid:3},ms:600000,lv:18}});
EXO_R.forEach(r=>BOOK.push({r,b:RECIPES[r].bake?'bake':'kitch',need:'gh'}));
EXO_K.forEach((k,i)=>{ICON['item_'+k]=['exo26',i];ICON['seed_'+k]=['exoseed26',i]});EXO_R.forEach((k,i)=>ICON['item_'+k]=['exog26',i]);
[['grandpa',['coffee','mocha']],['baker',['cocoa','cocoacake']],['kid',['vpud']],['florist',['orchid','bouquet']]].forEach(([id,ks])=>{const v=VILLS.find(x=>x.id===id);if(v)ks.forEach(k=>{if(!v.likes.includes(k))v.likes.push(k)})});
const hasGH=()=>(G.st.deco||[]).some(o=>o.k==='greenhouse'),exoGoods=()=>{const st=G.st;return st.kitch&&st.kitch.built&&hasGH()?EXO_R.filter(r=>learned(r)):[]};
const ghMs=(k,m)=>Math.round(EXO[k].grow*1000*GH_SPEED*(m||1)*Math.max(.3,1-jb('walleye')-pb('grow'))),ghIsReady=x=>!!x&&now()>=x.t+ghMs(x.k,x.m),ghReady=o=>(o.s||[]).filter(ghIsReady).length;
const ghGrowing=o=>((o&&o.s)||[]).filter(x=>x&&!ghIsReady(x));
function ghCollect(o){const st=G.st,got=[];(o.s||[]).forEach((x,i)=>{if(!ghIsReady(x))return;const n=ghUp(o).y+(grand()<jb('muskie')?1:0);st.items[x.k]=(st.items[x.k]||0)+n;noteMade(x.k,n);st.xp+=EXO[x.k].xp*n;got.push([x.k,n]);o.s[i]=null});if(got.length)save();return got}
const HIVE_LV=9,HIVE_MS=900000,HIVE_CAP=3,HIVE_FLOWER=.5; // honey every 15 min from the moment it is placed (Rob, Dec 21: no quick first one), 50% faster near flowerbeds (3 tiles) [guesses]
function hiveFast(o){return (G.st.deco||[]).some(d=>d.k.startsWith('flowerbed')&&Math.abs(d.c-o.c)<=3&&Math.abs(d.r-o.r)<=3)}
function hiveMs(o){return Math.round(HIVE_MS/(1+(hiveFast(o)?HIVE_FLOWER:0))*(1-pb('prod')-jb('whitefish')))}
function hiveSync(){const tn=now();let ch=false;(G.st.deco||[]).forEach(o=>{if(o.k!=='beehive')return;if(o.h==null){o.h=0;o.t=tn;ch=true}const ms=hiveMs(o);if(o.h>=HIVE_CAP){o.t=tn;return}const n=Math.floor((tn-o.t)/ms);if(n>0){o.h=Math.min(HIVE_CAP,o.h+n);o.t+=n*ms;if(o.h>=HIVE_CAP)o.t=tn;ch=true}});if(ch)save();return ch}
const FT_YOUNG=600000,FT_FULL=1800000,FT_MS=1200000,FT_N=3; // fruit trees: young at 10 min, grown at 30, 3 fruit every 20 min [guesses]
function ftStage(o){const tn=now();if(o.p==null){o.p=tn;o.f=tn}const age=tn-o.p;return age<FT_YOUNG?0:age<FT_FULL?1:(tn-Math.max(o.f,o.p+FT_FULL)>=FT_MS?3:2)}
const GOLDEN_P=.03,CHEST_P=[.03,.05,.09,.15]; // treasure chest chance per catch by rarity [guess] // chance a planted crop ripens golden [guess]
const QUESTS={
  harvest:{ok:()=>true,make:st=>{const cs=Object.keys(CROPS).filter(k=>CROPS[k].unlock<=st.level),c=cs[Math.floor(grand()*cs.length)];return{crop:c,n:[12,10,8,6,6][Object.keys(CROPS).indexOf(c)]||8}},txt:q=>`Harvest ${q.n} ${CROPS[q.crop].pl}`,ico:q=>'item_'+q.crop},
  order:{ok:()=>true,make:()=>({n:2+Math.floor(grand()*2)}),txt:q=>`Fill ${q.n} villager orders`,ico:()=>'star'},
  ship:{ok:()=>true,make:()=>({n:10+5*Math.floor(grand()*3)}),txt:q=>`Ship ${q.n} crops in the bin`,ico:()=>'coin'},
  fish:{ok:st=>st.level>=FISH_UNLOCK,make:()=>({n:3+Math.floor(grand()*3)}),txt:q=>`Catch ${q.n} fish`,ico:()=>'token'},
  fell:{ok:()=>lumOpen(),make:()=>({n:2+Math.floor(grand()*3)}),txt:q=>`Fell ${q.n} trees`,ico:()=>'ilog'},
  bread:{ok:st=>st.mill.built,make:()=>({n:2+Math.floor(grand()*2)}),txt:q=>`Bake ${q.n} bread`,ico:()=>'item_bread'},
  milk:{ok:st=>st.barn&&st.barn.built,make:()=>({n:2+Math.floor(grand()*3)}),txt:q=>`Collect ${q.n} milk`,ico:()=>'item_milk'},
  egg:{ok:st=>st.coop&&st.coop.built,make:()=>({n:3+Math.floor(grand()*4)}),txt:q=>`Collect ${q.n} eggs`,ico:()=>'item_egg'},
  jar:{ok:st=>st.kitch&&st.kitch.built,make:()=>({n:2}),txt:q=>`Cook ${q.n} jars in the Jam Kitchen`,ico:()=>'item_jam'}};
const qReward=()=>{const L=G.st.level;return{gold:20+L*10,xp:10+L*4}},qChest=()=>{const L=G.st.level;return{gold:50+L*15,xp:20+L*5}};
function questDaily(){const st=G.st;if(!st.quest)st.quest={day:'',list:[],chest:false};const q=st.quest,dk=dayKey();if(q.day===dk&&q.list.length)return q;
  const ids=Object.keys(QUESTS).filter(k=>QUESTS[k].ok(st)).sort(()=>grand()-.5);const pick=[];if(ids.includes('harvest'))pick.push('harvest');ids.forEach(k=>{if(pick.length<3&&!pick.includes(k))pick.push(k)});
  q.day=dk;q.chest=false;q.list=pick.map(id=>Object.assign({id,p:0,claimed:false},QUESTS[id].make(st)));return q}
// ---- achievements book (round 4): lifetime stats, tiered goals, claim small gold rewards (never nails) [goals/rewards are guesses] ----
/* ---- Museum (Build mode, L13): 6 trophies for long goals; each placed trophy adds MUS_GOLD order gold. Numbers are guesses. ---- */
const MUS_GOLD=.03,TROPHIES=[{id:'golden',name:'Golden Turnip',d:'Golden crops',n:10,f:0},{id:'species',name:'Fish Plaque',d:'Fish kinds',n:12,f:1},{id:'harvest',name:'Prize Ribbon',d:'Harvests',n:1500,f:2},{id:'fell',name:'Axe Medal',d:'Trees felled',n:250,f:3},{id:'petlv',name:'Pet Collar',d:'Pet level',n:4,f:4},{id:'festival',name:'Festival Cup',d:'Festivals',n:3,f:5}];
function musSt(){const st=G.st;if(!st.museum)st.museum={got:{}};return st.museum}
function trophyVal(t){const st=G.st;if(t.id==='petlv')return (st.pet&&st.pet.has)?(st.pet.lv||1):0;return achVal(t.id)}
/* ---- Loom (Build mode, L21): wool -> cloth. Tailor (from the first cloth): cloth -> sweaters and rugs. Numbers: WOOL in 00_config.js ---- */
const LOOM_R={cloth:WOOL.cloth},TAILOR_R={sweater:WOOL.sweater,rug:WOOL.rug};
/* ===== Dec 16 overnight: Compost Bin, the Market's crates, pet dig spot, shooting stars (all numbers are guesses) ===== */
const COMP_NEED=10,COMP_MS=600000,COMP_CUT=.5,WAG_UNLOCK=19,DIG_UNLOCK=10,STAR_UNLOCK=5;
const itemOf=k=>CROPS[k]||GOODS[k];
function compReady(o){return (o.cm||0)>=COMP_NEED&&!!o.ct&&o.ct<=now()}
function compAdd(o,k,n){const st=G.st;o.cm=o.cm||0;if(o.cm>=COMP_NEED)return 0;n=Math.min(n,COMP_NEED-o.cm,st.items[k]||0);if(n<=0)return 0;st.items[k]-=n;o.cm+=n;if(o.cm>=COMP_NEED)o.ct=now()+Math.round(COMP_MS*(1-pb('prod')));save();return n}
/* spreading waters every planted crop and cuts its remaining grow time in half */
function compSpread(o){const st=G.st,tn=now();let n=0;st.plots.forEach(p=>{if(!p.crop||p.f)return;const dur=CROPS[p.crop].grow*1000*growMul(p.crop);if(!p.w){p.w=true;p.t=tn}const rem=p.t+dur-tn;if(rem>0){p.t-=rem*COMP_CUT;n++}});if(!n)return 0;o.cm=0;o.ct=0;st.stats=st.stats||{};st.stats.compost=(st.stats.compost||0)+1;save();return n}
function wagSt(){const st=G.st;if(!st.wagon)st.wagon={cr:null,n:0};return st.wagon}
function wagPool(){const st=G.st,D=st.deco||[],P=Object.keys(CROPS).filter(k=>CROPS[k].unlock<=st.level),add=(on,...ks)=>{if(on)P.push(...ks)};
  add(st.mill&&st.mill.built,'bread');add(st.coop&&st.coop.built,'egg');add(st.barn&&st.barn.built,'milk');add(D.some(o=>o.k==='beehive'),'honey');add(D.some(o=>o.k==='tree_apple'),'apple');add(D.some(o=>o.k==='tree_peach'),'peach');
  add(D.some(o=>o.k==='creamery'),'cheese','butter');add(st.barn&&st.barn.sheep&&st.barn.sheep.length,'wool');add(st.kitch&&st.kitch.built,'jam');return P}
function wagCrate(ex){const P=wagPool().filter(k=>!ex.includes(k)),k=P[Math.floor(grand()*P.length)]||'wheat',it=itemOf(k);
  const n=CROPS[k]?Math.max(4,Math.min(24,Math.round(180/it.sell)*2)):Math.max(2,Math.min(8,Math.round(540/it.sell)));return{k,n,done:0,sw:0}}
function wagArrive(){const w=wagSt(),cr=[];for(let i=0;i<3;i++)cr.push(wagCrate(cr.map(c=>c.k)));w.cr=cr;save()}
/* The Market tab of the quest board (Rob, Dec 22: no wagon that comes and goes): one set of crates a day. After Send (w.pd = that day) the next
   three come at midnight ET; crates that were not sent stay until they are */
const wagOpen=()=>!!G.st&&G.st.tut>=99&&G.st.level>=WAG_UNLOCK;
function wagHere(){if(!wagOpen())return false;const w=wagSt();if(!w.cr&&w.pd!==dayKey())wagArrive();return !!w.cr}
/* Rob (Dec 22, Phase 3D review): the crates pay a quarter less gold, and sending them also brings WAG_PLANKS planks (once a day). XP is
   unchanged, so it still counts from the full price (wagFull) */
const WAG_GOLD=.75,WAG_PLANKS=2,wagFull=c=>Math.round(Math.max(c.n*itemOf(c.k).sell*1.5,200+10*G.st.level)+20),wagPay=c=>Math.round(wagFull(c)*WAG_GOLD),wagPlanks=()=>wagSt().pd===dayKey()?0:WAG_PLANKS;
function wagBonus(){const w=wagSt();return w.cr?Math.round(w.cr.reduce((a,c)=>a+wagPay(c),0)*.5):0}
function wagCan(){const st=G.st,w=wagSt();return !!w.cr&&(w.cr.every(c=>c.done)||w.cr.some(c=>!c.done&&(st.items[c.k]||0)>=c.n))}
/* the pet digs up one treasure a day near its bed */
function digSt(){const st=G.st,p=st&&st.pet;if(!p||!p.has||st.tut<99||st.level<DIG_UNLOCK)return null;const dk=dayKey();if(!p.dig||p.dig.day!==dk){let pos=null;const c0=Math.floor(PET_X/T),r0=Math.floor(PET_Y/T);
  for(let t=0;t<40&&!pos;t++){const c=c0+Math.floor(grand()*7)-3,r=r0+Math.floor(grand()*5)-1;if(!quietTile(c,r)||(Math.abs(c-c0)<=1&&Math.abs(r-r0)<=1))continue;if(typeof tileFree==='function'&&tileFree(c,r,{k:'_dig'}))pos=[(c+.5)*T,(r+.6)*T]}
  if(!pos)pos=[PET_X+14,PET_Y+10];p.dig={day:dk,x:pos[0],y:pos[1],done:0}}return p.dig}
function digPrize(){const st=G.st,r=grand();if(r<.45){const g=40+15*st.level;st.gold+=g;return{g}}if(r<.75){const crs=Object.keys(CROPS).filter(k=>CROPS[k].unlock<=st.level),k=crs[Math.floor(grand()*crs.length)];st.seeds[k]=(st.seeds[k]||0)+5;return{sd:k,n:5}}
  if(r<.9){st.items.truffle=(st.items.truffle||0)+1;return{it:'truffle'}}const x=30+5*st.level;st.xp+=x;return{xp:x}}
function loomSync(o){o.q=o.q||[];return o.q.filter(x=>x.t<=now()).length}
function loomCollect(o){const st=G.st,tn=now(),got=[];o.q=(o.q||[]).filter(x=>{if(x.t<=tn){st.items[x.k]=(st.items[x.k]||0)+1;noteMade(x.k,1);st.xp+=GOODS[x.k].xp;got.push(x.k);return false}return true});if(got.length){const nb=got.filter(k=>k==='bread').length;if(nb)qProg('bread',{n:nb});if(got.length>nb)qProg('jar',{n:got.length-nb});save()}return got}
const musCount=()=>TROPHIES.filter(t=>musSt().got[t.id]).length,musReady=()=>TROPHIES.filter(t=>!musSt().got[t.id]&&trophyVal(t)>=t.n).length,hasMuseum=()=>(G.st.deco||[]).some(o=>o.k==='museum');
TROPHIES.forEach(t=>ICON['tr_'+t.id]=['troph21',t.f]);
const ACH=[
  {id:'harvest',name:'Green Thumb',d:'Harvest {n} crops',g:[50,500,5000]},{id:'order',name:'Good Neighbor',d:'Fill {n} villager orders',g:[10,100,500]},
  {id:'ship',name:'Shipping Clerk',d:'Ship {n} crops in the bin',g:[50,500,2500]},{id:'fish',name:'Angler',d:'Catch {n} fish',g:[10,100,500]},
  {id:'species',name:'Collector',d:'Catch {n} kinds of fish',g:[3,6,8]},{id:'fell',name:'Lumberjack',d:'Fell {n} trees',g:[10,100,500]},
  {id:'bread',name:'Master Baker',d:'Bake {n} loaves',g:[10,100,500]},{id:'egg',name:'Egg-cellent',d:'Collect {n} eggs',g:[25,250,1000]},{id:'milk',name:'Dairy Dreamer',d:'Collect {n} milk',g:[20,200,800]},
  {id:'jar',name:'Home Cook',d:'Cook {n} kitchen goods',g:[10,100,500]},{id:'friends',name:'Best Friends',d:'Reach 5 hearts with {n} villagers',g:[1,3,5]},
  {id:'deco',name:'Decorator',d:'Place {n} decorations',g:[10,50,150]},{id:'festival',name:'Festival Star',d:'Win {n} festival prizes',g:[1,4,12]},
  {id:'honey',name:'Busy Bee',d:'Collect {n} honey',g:[10,100,400]},{id:'fruit',name:'Orchard Keeper',d:'Pick {n} fruit',g:[15,150,600]},{id:'chest',name:'Treasure Hunter',d:'Fish up {n} treasure chests',g:[1,10,40]},{id:'golden',name:'Midas Touch',d:'Harvest {n} golden crops',g:[1,10,50]},{id:'level',name:'Seasoned Farmer',d:'Reach level {n}',g:[10,15,20]}];
const ACH_GOLD=[60,200,600],ROMAN=['I','II','III'];
function achVal(id){const st=G.st,S=st.stats||{};if(id==='species')return Object.keys(st.fish.log||{}).filter(k=>st.fish.log[k]>0).length;if(id==='friends')return BEST_V.filter(v=>hearts(v.id)>=5).length;if(id==='deco')return (st.deco||[]).filter(o=>{const d=decoOf(o.k);return !(d&&(d.own||d.set||d.lm||String(o.k).startsWith('mount_')))}).length;/* paid sets, landmarks and mounted fish are looks only: they earn no reward. The farm's own road and pond don't count */if(id==='level')return st.level;if(id==='festival')return S.festival||0;return S[id]||0}
const achTier=a=>a.g.filter(n=>achVal(a.id)>=n).length;
const achClaimable=()=>ACH.reduce((s,a)=>s+Math.max(0,achTier(a)-((G.st.achC||{})[a.id]||0)),0);
/* ---- Museum wings (Rob, Dec 23): five collections that open one by one. The player gives one of each item it holds (a fish from the bag: past catches don't count);
   the Golden wing fills by itself, one golden harvest of each crop from the day it opens. A full wing gives a keepsake: decor, no perk.
   st.museum.w = slots given, by item (no item is in two wings), .gold = golden crops seen, .wk = keepsakes claimed, .ws = open wings the player has looked at ---- */
const WINGS=[
  {id:'pantry',name:'Pantry',lv:26,keep:'keep_pantry_shelf',l:()=>[...Object.keys(RECIPES).filter(k=>!EXO_R.includes(k)),...Object.keys(LOOM_R),...Object.keys(TAILOR_R)]},
  {id:'fish',name:'Fish',lv:28,keep:'keep_fish_tank',l:()=>Object.keys(FISH)},
  {id:'mine',name:'Mine',lv:32,keep:'keep_crystal_geode',l:()=>ORES},
  {id:'greenhouse',name:'Greenhouse',lv:36,keep:'keep_orchid_terrarium',l:()=>[...EXO_K,...EXO_R]},
  {id:'golden',name:'Golden',lv:40,keep:'keep_golden_sheaf',auto:1,l:()=>Object.keys(CROPS)}];
const wingOf=id=>WINGS.find(w=>w.id===id),wingOpen=w=>G.st.tut>=99&&G.st.level>=w.lv,wingHas=(w,k)=>!!((G.st.museum||{})[w.auto?'gold':'w']||{})[k],wingHeld=(w,k)=>w.auto?0:(w.id==='fish'?G.st.fish.bag:G.st.items)[k]||0;
const wingN=w=>w.l().filter(k=>wingHas(w,k)).length,wingFull=w=>wingN(w)>=w.l().length,wingGot=w=>!!((G.st.museum||{}).wk||{})[w.id];
/* the Museum's bubble: a keepsake to claim, or a wing that just opened */
const wingNews=()=>WINGS.filter(wingOpen).length>((G.st.museum||{}).ws||0)||WINGS.some(w=>wingOpen(w)&&!wingGot(w)&&wingFull(w));
/* an open wing with an empty slot for something the player holds, or with its keepsake to claim (the red dot) */
const wingGives=w=>wingOpen(w)&&!w.auto&&w.l().some(k=>!wingHas(w,k)&&wingHeld(w,k)>0),wingTodo=w=>wingGives(w)||(wingOpen(w)&&!wingGot(w)&&wingFull(w));
/* what waits at the Museum, as the tab that has it: a trophy to place, a finished study, news from the wings ('' = nothing). Its bubble shows this and a tap opens it */
const musNow=()=>musReady()>0?'tro':studyReady()?'study':wingNews()?'wings':'';
/* ---- Blue Ribbon Book (L24, Rob Dec 23: new goals start at 24): every finishable thing once, counted from what the save already holds, so new content adds its own lines.
   A line is [id, name, icon, done]. Only things that can't be lost again count: a Creamery, Loom, Greenhouse, Bakery or Museum can be put away in Build mode,
   so st.bTop keeps the best level each one reached (actRemoveDeco). Jewelry is only ever replaced. Not here: achievements and big counts, which follow production speed ---- */
const RIB_LV=24,RIB_PRIZES=[{at:25,k:'rib_post'},{at:50,k:'rib_scarecrow'},{at:75,k:'rib_arch'},{at:100,k:'rib_statue'}];
const FRUITS=DECO.filter(d=>d.fruit).map(d=>d.fruit),bTopLv=k=>UPG[k]?UPG[k].t.length:k==='greenhouse'?GH_UP.length:k==='creamery'||k==='loom'?WS_UP.length:1,bBest=k=>Math.max(bTier(k),(G.st.bTop||{})[k]||0);
const ribMade=ks=>ks.map(k=>[k,itemOf(k).name,'item_'+k,madeOnce(k)]);
const RIB=[
  {id:'fields',name:'Fields',icon:'item_strawberry',l:()=>ribMade([...Object.keys(CROPS),...EXO_K,...FRUITS])},
  {id:'pantry',name:'Pantry',icon:'item_bread',l:()=>ribMade(Object.keys(GOODS).filter(k=>!ORES.includes(k)&&!EXO[k]&&!FRUITS.includes(k)))},
  {id:'angler',name:'Angler',icon:'hudFish',l:()=>Object.keys(FISH).map(k=>{const has=G.st.fish.log[k]>0;return[k,has?FISH[k].name:'???','fish_'+k,has]})},
  {id:'friends',name:'Friends',icon:'heartBig',l:()=>BEST_V.map(v=>[v.id,v.name,'who',hearts(v.id)>=5])},
  {id:'builder',name:'Builder',icon:'icBuild',l:()=>BLDS.map(b=>[b.k,b.name,b.ic]).concat(DECO.filter(bigPiece).map(d=>[d.k,d.name,'bld_'+d.k])).map(([k,n,ic])=>[k,bTopLv(k)>1?`${n} Lv ${bTopLv(k)}`:n,ic,bBest(k)>=bTopLv(k)])},
  {id:'home',name:'Homestead',icon:'icLand',l:()=>[['manor',HOME_TIERS[HOME_TIERS.length-1].name,'house',homeTier()>=HOME_TIERS.length-1],['hall','Grange Hall','icHall',hallWhole()],...LAND.map((p,i)=>['land_'+p.id,`New land ${i+1}`,'icLand',(G.st.land||[]).length>i])]},
  {id:'work',name:'Workshop',icon:'hudPick',l:()=>{const st=G.st,T3=TOOL_COST.length;return[...Object.keys(MINE_UP).map(k=>{let n=0;while(MINE_UP[k].cost(n+1))n++;return[k,MINE_UP[k].name(n),MINE_UP[k].icon,mineLv(k)>=n]}),
    ['rod',RODS[RODS.length-1].name,'rod',st.fish.rod>=RODS.length-1],['axe',AXES[AXES.length-1].name,'iaxe2',st.lum.axe>=AXES.length-1],...Object.keys(TOOLS_UP).map(k=>[k,TOOL_TIERS[T3]+' '+TOOLS_UP[k].name,TOOLS_UP[k].icon,toolLv(k)>=T3]),
    ['pet',`Pet Lv ${PET_MAX}`,'icPaw',!!(st.pet&&st.pet.has&&st.pet.lv>=PET_MAX)],...JW_K.map(k=>['jw_'+k,JW_T[k].name,'jewel',!!(st.jewel&&st.jewel.eq[k])])]}},
  {id:'show',name:'Showcase',icon:'icTrophy',l:()=>TROPHIES.map(t=>[t.id,t.name,'tr_'+t.id,!!(st=>st.museum&&st.museum.got[t.id])(G.st)]).concat(WINGS.map(w=>['wing_'+w.id,w.name+' wing','wing_'+w.id,wingGot(w)||wingFull(w)/* a claimed one stays done when new goods add slots */]))}];
const ribOpen=()=>G.st.tut>=99&&G.st.level>=RIB_LV,ribCount=(ls=RIB.flatMap(g=>g.l()))=>({n:ls.filter(l=>l[3]).length,of:ls.length});
/* whole percent, rounded down: 100 only when every line is done */
const ribPct=()=>{const c=ribCount();return Math.floor(c.n*100/c.of)},ribGot=i=>!!(G.st.rib&&G.st.rib.got[i]);
/* prizes ready to claim, and whether the page has been looked at since the last one came (the red dot) */
const ribReady=()=>{if(!ribOpen()||RIB_PRIZES.every((p,i)=>ribGot(i)))return[];const v=ribPct();return RIB_PRIZES.map((p,i)=>i).filter(i=>!ribGot(i)&&v>=RIB_PRIZES[i].at)},ribNews=()=>ribReady().some(i=>i>=((G.st.rib||{}).seen||0));
// toast once for every newly reached tier
function achCheck(){const st=G.st;if(st.tut<99||!G.ui||!G.ui.toast)return;st.achSeen=st.achSeen||{};let news=null;ACH.forEach(a=>{const t=achTier(a);if(t>(st.achSeen[a.id]||0)){st.achSeen[a.id]=t;news=a.name+' '+ROMAN[t-1]}});if(news){save();G.ui.time.delayedCall(600,()=>{Snd.achUnlock();G.ui.toast('Achievement unlocked: '+news+'!',{sticky:true});G.ui.refreshHud()})}}
function qProg(ev,d={}){const st=G.st;st.stats=st.stats||{};st.stats[ev]=(st.stats[ev]||0)+(d.n||1);achCheck();if(st.tut<99||st.level<QUEST_UNLOCK)return;const q=questDaily();let fin=false;
  q.list.forEach(x=>{if(x.id!==ev||x.claimed||x.p>=x.n)return;if(ev==='harvest'&&d.crop!==x.crop)return;x.p=Math.min(x.n,x.p+(d.n||1));if(x.p>=x.n)fin=true});
  if(fin){save();if(G.ui&&G.ui.toast)G.ui.toast('Quest complete!');if(G.farm&&G.farm.qbFx)G.farm.qbFx()}}
/* the first tab of the quest board with something to claim, finish or pack ('' = none) */
const boardNow=()=>{const m=wagHere()&&wagCan();return qReady()?'day':townOpen()&&boardReady()?'town':m?'market':''};
const qReady=()=>{const st=G.st;if(st.tut<99||st.level<QUEST_UNLOCK)return false;const q=questDaily();return q.list.some(x=>x.p>=x.n&&!x.claimed)||(!q.chest&&q.list.length&&q.list.every(x=>x.claimed))};
function fishDaily(){const f=G.st.fish,k=dayKey();if(f.day===k)return false;f.day=k;f.adUsed=false;/* never a boost already at Max (Rob, Dec 24); with all four at Max there is no deal */const ks=Object.keys(BOOSTS).filter(b=>boostCost(b)!=null),r=grand();f.deal=ks.length?ks[r*ks.length|0]:null;save();return true}
const boostCost=k=>{const f=G.st.fish,c=BOOSTS[k].costs[f.boost[k]];return c==null?null:Math.round(c*(f.deal===k?DEAL:1))};
const fmtT=ms=>{const m=Math.max(1,Math.ceil(ms/60000));return m>=60?`${Math.floor(m/60)}h ${m%60}m`:`${m}m`};
function rollFish(){const f=G.st.fish,o=RODS[f.rod].odds;let r=0,bait=false;
  const up=()=>{const t=o[1]+o[2]+o[3];let x=grand()*t;for(let i=1;i<4;i++){if(x<o[i])return i;x-=o[i]}return 1};
  if(f.force!=null)r=f.force;
  else{let x=grand()*100;for(let i=0;i<4;i++){r=i;if(x<o[i])break;x-=o[i]}
    if(f.bait>0){f.bait--;bait=true;if(r===0)r=up()}else if(r===0&&f.pity>=PITY)r=up()} // pity: 16th cast after 15 straight commons is rare+
  f.pity=r===0?f.pity+1:0;const loc=fishLoc(),pool=x=>Object.keys(FISH).filter(k=>FISH[k].r===x&&(FISH[k].loc||'pond')===loc&&fishCond(k));
  f.npity=(f.npity||0)+1;if(f.force==null&&f.npity>NEW_PITY){const miss=locKs(loc).filter(k=>!(f.log[k]>0)&&fishCond(k)).sort((a,b)=>FISH[a].r-FISH[b].r);if(miss.length){f.npity=0;return{sp:miss[0],r:FISH[miss[0]].r,bait}}} /* new-fish pity: after 20 casts with no new kind, a missing fish bites */
  let sp=pool(r);while(!sp.length&&r>0){r--;sp=pool(r)}return{sp:sp[grand()*sp.length|0],r,bait}}
/* The live game's own gameplay generator (sfc32), separate from Math.random. Seeded once per launch from the browser's
   crypto source, so play stays as random as before; the simulator replaces G.rng with its seeded gameplay stream. */
function gameRng(){const s=new Uint32Array(4);if(typeof crypto!=='undefined'&&crypto.getRandomValues)crypto.getRandomValues(s);else for(let i=0;i<4;i++)s[i]=Math.random()*4294967296>>>0;let [a,b,c,d]=s;
  return()=>{a>>>=0;b>>>=0;c>>>=0;d>>>=0;let t=(a+b)|0;a=b^(b>>>9);b=(c+(c<<3))|0;c=(c<<21)|(c>>>11);d=(d+1)|0;t=(t+d)|0;c=(c+t)|0;return(t>>>0)/4294967296}}
const G={st:null,tool:null,seed:'wheat',ev:null,z0:3,dpr:1,rng:gameRng()};
function save(){if(G.loading)return;try{localStorage.setItem(KEY,JSON.stringify(G.st))}catch(e){}}
const xpFor=l=>{if(l<LEVELS.length)return LEVELS[l];let x=LEVELS[LEVELS.length-1];for(let i=LEVELS.length;i<=l;i++)x+=1800+400*(i-13);return x}; /* past L13 each level costs 400 more than the last (old flat +400 gave ~10 levels a day) */
function plotMode(p){if(!p.crop&&plotBlocked(p))return null;const s=plotStage(p);return s===3?'scythe':(p.crop&&!p.w)?'can':!p.crop?'dibber':null}
function plotStage(p,tn=now()){if(!p.crop)return -1;if(!p.w)return 0;const pr=(tn-p.t)/((p.f?TUT_GROW:CROPS[p.crop].grow)*1000*growMul(p.f?null:p.crop));return pr>=1?3:Math.min(2,Math.floor(pr*3))}
