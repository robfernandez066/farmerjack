/* ================= GAMEPLAY RULES (shared by the game and the simulator) =================
   Each act*() function is the state-changing half of a player action: it checks, pays, rolls, rewards and returns
   what happened. It never draws, plays sound or opens popups. The scenes call these and then animate the result;
   the headless simulator (sim/) calls the very same functions. Rules:
   - change G.st only through these (or the helpers in 03_state / 04_systems they use)
   - gameplay rolls use grand(), never Math.random()
   - return {ok:false, why} when refused, and change nothing a player would notice
   - no save(): the caller saves, exactly where the scene always did
   - each rule checks its own prerequisites, so an out-of-order call is refused instead of paying out
     (Phase 1 review, Rob Dec 19): a catch or a miss needs the bite from actCast, a chest needs a catch that rolled
     one, a fell needs the chops, land must be bought in order, a building only once, locked crops can't be planted,
     and the 2x-gold ad needs an ad left today
   Moved here from the scenes in simulator Phase 1 (Dec 19) with behaviour unchanged. */

/* Short-lived action state that is NOT saved, exactly like the scene fields it mirrors (FishWorld.cur, FishUI.chestNext):
   the bite on the line and chests waiting to be opened. Closing the game mid-bite loses them, as it always did. */
const pend=()=>G.pend||(G.pend={bite:null,chest:0});

/* ---- farming (was Farm.doPlot) ---- */
/* Plant seed sd in plot p. Buys one seed with gold when out (after the tutorial). */
function actPlant(p,sd){const st=G.st;if(p.crop||p.sk)return{ok:false,why:'busy'};if(!CROPS[sd]||CROPS[sd].unlock>st.level)return{ok:false,why:'locked'};let bought=0;
  if((st.seeds[sd]||0)<=0&&st.tut>=99&&st.gold>=CROPS[sd].seedCost){bought=CROPS[sd].seedCost;st.gold-=bought;st.seeds[sd]=1}
  if((st.seeds[sd]||0)<=0)return{ok:false,why:'noSeed',bought};
  const keep=st.tut>=99&&grand()<toolV('dibber')+pb('seed');if(!keep)st.seeds[sd]--;p.crop=sd;p.last=null;p.w=false;p.t=0;p.f=st.tut<99;p.g=st.tut>=99&&grand()<GOLDEN_P?1:0;
  return{ok:true,crop:sd,bought,keep,golden:!!p.g}}
/* Water plot p. The Quick boost also waters the nearest dry plots that this same drag has not touched yet. */
function actWater(p,touched){const st=G.st;if(!p.crop||p.w)return{ok:false,why:'busy'};p.w=true;p.t=now();if(touched)touched.add(p);const extra=[];
  const qh=fb('quick');if(qh){const dd=q=>Math.abs(q.c-p.c)+Math.abs(q.r-p.r);st.plots.filter(q=>q.crop&&!q.w&&!(touched&&touched.has(q))&&dd(q)<=2).sort((a,b)=>dd(a)-dd(b)).slice(0,qh).forEach(q=>{q.w=true;q.t=now();if(touched)touched.add(q);extra.push(q)})}
  return{ok:true,extra}}
/* Harvest ripe plot p: crop (+1 on a double), XP, quest progress, golden-crop gold. Level-ups are checked separately (levelUps). */
function actHarvest(p){const st=G.st;if(plotStage(p)!==3)return{ok:false,why:'unripe'};const crop=p.crop,gold=p.g;p.g=0;p.crop=null;p.last=crop;p.w=false;p.t=0;
  const dbl=grand()<.04*fb('lucky')+toolV('scythe')+jb('koi')+pb('dbl'),n=1+(dbl?1:0);st.items[crop]=(st.items[crop]||0)+n;st.xp+=CROPS[crop].xp;
  qProg('harvest',{crop,n});let bonus=0;if(gold){bonus=Math.max(30,CROPS[crop].sell*12);st.gold+=bonus;st.stats=st.stats||{};st.stats.golden=(st.stats.golden||0)+1}
  return{ok:true,crop,n,dbl,xp:CROPS[crop].xp,bonus}}

/* ---- levels (was UI.checkLevel) ---- */
/* Raise the level while XP allows. Returns the new levels reached (empty when none). */
function levelUps(){const st=G.st,ups=[];while(st.xp>=xpFor(st.level+1)){st.level++;ups.push(st.level)}if(ups.length){save();achCheck()}return ups}

/* ---- villager orders (were Farm.tick / makeOrder in 05_farm, UI.fulfil / declineOrder) ---- */
function makeOrder(){const st=G.st;
  const vs=VILLS.filter(v=>v.lv<=st.level&&v.id!==st.lastWho);const v=vs.length?vs[grand()*vs.length|0]:VILLS[0];st.lastWho=v.id;
  // full variety of unlocked items; liked items 3x as likely; the shipping bin is the safety net
  const cands=Object.keys(CROPS).filter(k=>CROPS[k].unlock<=st.level);if(st.mill.built&&st.level>=MILL_UNLOCK)cands.push('bread');if(st.kitch.built){cands.push('jam','preserve');['cornbread','bpie','muffin','soap'].forEach(r=>{if(learned(r))cands.push(r)})}if(st.coop&&st.coop.built){cands.push('egg');if(st.kitch.built)cands.push('custard')}if(st.barn&&st.barn.built){cands.push('milk');if(hasCream())cands.push('cheese','butter');if(st.barn.sheep)cands.push('wool')}if((st.deco||[]).some(o=>o.k==='loom'))cands.push('cloth','sweater');if((st.deco||[]).some(o=>o.k==='tree_apple'))cands.push('apple');if((st.deco||[]).some(o=>o.k==='tree_peach'))cands.push('peach');if((st.deco||[]).some(o=>o.k==='beehive')){cands.push('honey');if(st.kitch.built)cands.push('honeycake')}if(hasGH())cands.push(...EXO_K,...exoGoods());if(st.kitch.built)['stew','pie'].forEach(r=>{if(learned(r))cands.push(r)})
  const pool=[];cands.forEach(k=>{const w=(v.likes.includes(k)?3:1)*(inSeason(k)?2:1);for(let n=0;n<w;n++)pool.push(k)});
  let crop=pool[grand()*pool.length|0];if(crop!=='bread'&&st.mill.built&&st.level>=MILL_UNLOCK&&v.id!=='baker'&&grand()<BREAD_ORDER_CHANCE*.5)crop='bread';
  const fG=(1+.05*fb('friendly')+jb('carp')+pb('gold')+FR_GOLD*hearts(v.id)+HOME_GOLD*homeTier()+(hasMuseum()?MUS_GOLD*musCount():0))*(v.gold||1)*(festOn()?FEST_ORDER:1),fX=1+jb('sun_koi')+pb('xp');
  const vg=v.gold||1,tap=1-Math.exp(-Math.max(0,st.level-1)/12);/* Rob (Dec 18): goods orders grow a little with level and level off (x1.6 at most) */if(GOODS[crop]){const qty=Math.max(1,Math.round((1+Math.floor(grand()*2))*(v.qty||1)*(1+.6*tap)));return{crop,qty,gold:Math.round(qty*GOODS[crop].sell*BREAD_ORDER_MUL*fG),g0:Math.round(qty*GOODS[crop].sell*BREAD_ORDER_MUL*vg),xp:Math.round((qty*GOODS[crop].xp*2.5+8)*(v.xp||1)*fX),x0:Math.round((qty*GOODS[crop].xp*2.5+8)*(v.xp||1)),who:v.id}}
  const slow=Math.sqrt(120/Math.max(120,CROPS[crop].grow));const qty=Math.max(2,Math.round((3+Math.floor(grand()*(3+Math.min(st.level,8))))*(v.qty||1)*slow*(1+1.2*(1-Math.exp(-Math.max(0,(st.plots||[]).length-6)/16)))));/* Rob (Dec 18): crop amounts follow how many plots you've unlocked, leveling off */const val=CROPS[crop].seedCost*2.6;
  return{crop,qty,gold:Math.round(qty*val*fG),g0:Math.round(qty*val*vg),xp:Math.round((qty*CROPS[crop].xp*6+8)*(v.xp||1)*fX),x0:Math.round((qty*CROPS[crop].xp*6+8)*(v.xp||1)),who:v.id}}
/* A new villager order once the wait is over (after the tutorial). Returns the order, or null. */
function orderTick(tn=now()){const st=G.st;if(st.tut>=99&&!st.order&&tn>st.nextOrder){st.order=makeOrder();return st.order}return null}
/* Hand over the order's items. mul 2 = the bonus-gold ad. */
function actFulfilOrder(mul=1){const st=G.st,o=st.order;if(!o||(st.items[o.crop]||0)<o.qty)return{ok:false,why:'short'};if(mul!==1&&(mul!==AD_ORDER_MUL||adsLeft()<=0))return{ok:false,why:'ads'};qProg('order');const fr=st.tut>=99&&st.level>=FR_UNLOCK?frGain(o.who,o.crop):null;
  st.items[o.crop]-=o.qty;const g=o.gold*mul;if(mul>1){shopDaily();st.shop.ads++}st.gold+=g;st.xp+=o.xp;st.order=null;st.nextOrder=now()+(20+grand()*25)*1000;
  return{ok:true,order:o,gold:g,xp:o.xp,fr}}
function actDeclineOrder(){const st=G.st;if(st.tut<99)return{ok:false,why:'tutorial'};st.order=null;st.nextOrder=now()+(15+grand()*20)*1000;return{ok:true}}

/* ---- shipping bin (was a closure inside UI.openBin) ---- */
const binPrice=k=>ITEM(k).sell+Math.round(ITEM(k).sell*(pb('bin')+jb('bluegill')));
function actSellBin(k,n){const st=G.st;n=Math.min(n,st.items[k]);if(n<=0)return{ok:false,why:'none'};if(CROPS[k])qProg('ship',{n});st.items[k]-=n;const g=n*binPrice(k);st.gold+=g;return{ok:true,n,gold:g}}

/* ---- land and buildings (were UI.buyExpansion + Farm.expand, UI.placeBld) ---- */
/* Only the next piece of land (the farm shows one sign, for st.exp), once its level is reached. */
function actBuyExpansion(i){const st=G.st,e=EXPANSIONS[i];if(!e||i!==st.exp)return{ok:false,why:'order'};if(st.level<e.lvl)return{ok:false,why:'level'};if(st.gold<e.cost||st.lum.planks<(e.pl||0))return{ok:false,why:'cost'};st.gold-=e.cost;st.lum.planks-=(e.pl||0);return{ok:true,cost:e.cost,planks:e.pl||0,...expandLand()}}
/* The next expansion's plots, plus starter seeds for each new plot. */
function expandLand(){const st=G.st,i=st.exp,e=EXPANSIONS[i];st.exp++;
  const n=(e.c1-e.c0+1)*(e.r1-e.r0+1),cb=i===0?4:0;st.seeds.wheat=(st.seeds.wheat||0)+n;st.seeds.carrot=(st.seeds.carrot||0)+cb;
  const plots=[];for(let r=e.r0;r<=e.r1;r++)for(let c=e.c0;c<=e.c1;c++){const p={c,r,crop:null,w:false,t:0};st.plots.push(p);plots.push(p)}
  return{i,seeds:n,carrots:cb,plots}}
/* Buy and place farm building k (mill, coop, barn, kitch) at world x,y. */
function actPlaceBuilding(k,x,y){const st=G.st,it=bItem(k);if(!it||!it.bld||!st[k])return{ok:false,why:'unknown'};if(st[k].built)return{ok:false,why:'built'};if(st.level<it.lv||st.gold<it.cost||!bFree(k,x,y))return{ok:false,why:st.level<it.lv?'level':st.gold<it.cost?'gold':'blocked'};
  st.gold-=it.cost;st.bpos=st.bpos||{};st.bpos[k]=[x,y];bClearNat(k,x,y);(st.seenB=st.seenB||{})[k]=1;st[k].built=true;return{ok:true,cost:it.cost}}

/* ---- Mill (was Farm.collectBread) ---- */
function actCollectBread(){const st=G.st,m=st.mill,n=m.out;if(n<=0)return{ok:false,why:'none'};m.out=0;st.items.bread+=n;st.xp+=GOODS.bread.xp*n;qProg('bread',{n});return{ok:true,n,xp:GOODS.bread.xp*n}}

/* ---- Hazel the carpenter (were Farm.tick, UI.fulfilCarp) ---- */
function carpTick(){const st=G.st;if(carpDue()&&!st.carp.req){st.carp.req=makeCarpReq();return st.carp.req}return null}
function actHazel(){const st=G.st,rq=st.carp.req;if(!rq||!rq.lines.every(l=>lineHave(l)>=l.n))return{ok:false,why:'short'};rq.lines.forEach(lineTake);st.nails+=rq.nails;st.gold+=rq.gold;st.xp+=rq.xp;
  const wasFirst=st.carp.first;st.carp.first=false;st.carp.req=null;st.carp.doneDay=dayKey();return{ok:true,req:rq,wasFirst}}

/* ---- fishing (were FishWorld.tryCast, FishUI.reelEnd / showChest / sellFish / buyRod) ---- */
/* Spend stamina and pick what bites: the fish that got away last time, else a fresh roll. */
function actCast(){const st=G.st,f=st.fish;if(pend().bite)return{ok:false,why:'busy'};/* one line in the water at a time (Phase 2A) */if(fishSta()<STA_COST)return{ok:false,why:'stamina'};fishDaily();f.sta-=STA_COST;let cur;
  if(f.again){cur={...f.again};delete cur.go;f.again=null}else cur=rollFish();let tut1=false;if(f.tut===0){f.tut=1;tut1=true}pend().bite={sp:cur.sp,r:cur.r,bait:!!cur.bait};return{ok:true,cur,tut1}}
/* Reel the line back in before anything bites (leaving the pond while waiting): stamina and bait back, the fish is gone. */
function actCancelCast(){const p=pend(),b=p.bite;if(!b)return{ok:false,why:'nobite'};p.bite=null;const f=G.st.fish;f.sta=Math.min(fishMax(),fishSta()+STA_COST);if(b.bait)f.bait=(f.bait||0)+1;return{ok:true,bait:!!b.bait}}
/* The fish on the line must be the one actCast hooked; landing or losing it uses the bite up. */
const takeBite=cur=>{const p=pend(),b=p.bite;if(!b||!cur||b.sp!==cur.sp||b.r!==cur.r)return false;p.bite=null;return true};
/* A won reel: the fish goes in the bag and journal, XP, quest progress, chest and pet-material rolls. */
function actLandFish(cur){if(!takeBite(cur))return{ok:false,why:'nobite'};const st=G.st,f=st.fish,fd=FISH[cur.sp],isNew=!(f.log[cur.sp]>0);qProg('fish');const chest=f.tut>1&&grand()<CHEST_P[fd.r]+jb('moonkoi');if(chest)pend().chest++;const pet=petDrop(fd.r);
  f.bag[cur.sp]=(f.bag[cur.sp]||0)+1;const wasOpen=riverOpen();f.log[cur.sp]=(f.log[cur.sp]||0)+1;if(isNew)f.npity=0;st.xp+=fd.xp;
  return{ok:true,sp:cur.sp,r:cur.r,isNew,chest,pet,riverOpened:!wasOpen&&riverOpen(),xp:fd.xp}}
/* A lost reel costs nothing and the same fish bites next cast (Rob, Dec 16). */
function actFishMiss(cur){if(!takeBite(cur))return{ok:false,why:'nobite'};const f=G.st.fish;fishSta();f.sta=Math.min(fishMax(),f.sta+STA_COST);f.again={...cur};return{ok:true}}
/* Treasure chest fished up with a catch (only when actLandFish rolled one; each opens once). */
function actChest(){const p=pend();if(!(p.chest>0))return{ok:false,why:'nochest'};p.chest--;const st=G.st,f=st.fish,L=st.level;
  const r={gold:Math.round((40+L*15)*(1+grand())/5)*5,tok:5+Math.floor(grand()*16),bait:grand()<.35?1:0,mat:st.pet&&st.pet.has&&grand()<.25?'scale':null};
  st.stats=st.stats||{};st.stats.chest=(st.stats.chest||0)+1;st.gold+=r.gold;f.tok+=r.tok;f.bait=(f.bait||0)+r.bait;if(r.mat){const ps=petSt();ps.mats[r.mat]=(ps.mats[r.mat]||0)+1}save();achCheck();r.ok=true;return r}
/* Sell the listed species to Gus for Fishy Tokens. (As before, their bag counts are set to 0 even when nothing sells.) */
function actSellFish(ks){const f=G.st.fish;let n=0;ks.forEach(k=>{n+=(f.bag[k]||0)*FISH[k].tok;f.bag[k]=0});if(!n)return{ok:false,why:'none'};f.tok+=n;return{ok:true,tok:n}}
function actBuyRod(){const f=G.st.fish,nx=RODS[f.rod+1];if(!nx||f.tok<nx.cost)return{ok:false,why:nx?'tokens':'max'};fishSta();f.tok-=nx.cost;f.rod++;return{ok:true,rod:nx}}

/* ---- woods (were LumWorld.chop / fell, LumUI.trade / sell / buyAxe) ---- */
/* One axe swing. The first swing on a tree costs energy; the HITS-th swing fells it (then call actFell). */
function actChop(){const st=G.st,l=st.lum;if(l.hits===0){if(lumEn()<EN_COST)return{ok:false,why:'energy'};lumDaily();l.en-=EN_COST}const n=++l.hits;return{ok:true,n,fell:n>=HITS}}
/* Fell the tree once the chops are in (actChop said fell:true). */
function actFell(){const st=G.st,l=st.lum;if(!(l.hits>=HITS))return{ok:false,why:'hits'};const res=rollFell();
  l.hits=0;l.first=false;l.felled++;qProg('fell');l.logs+=res.logs;l.planks+=res.plank;l.tot.logs+=res.logs;l.tot.planks+=res.plank;st.xp+=res.glow?GLOW_XP:FELL_XP;
  l.glow=l.nextGlow||(l.felled>1&&grand()<GLOW_ODDS);l.nextGlow=false;res.ok=true;return res}
function actTrade(n){const l=G.st.lum,rate=AXES[l.axe].rate;n=Math.min(n,Math.floor(l.logs/rate));if(n<1)return{ok:false,why:'logs'};l.logs-=n*rate;l.planks+=n;return{ok:true,n,logs:n*rate}}
function actSellWood(k,n){const st=G.st,l=st.lum;n=Math.min(n,l[k]);if(n<1)return{ok:false,why:'none'};l[k]-=n;const g=n*(k==='logs'?LOG_SELL:PLANK_SELL);st.gold+=g;return{ok:true,n,gold:g}}
function actBuyAxe(){const st=G.st,l=st.lum,nx=AXES[l.axe+1];if(!nx||st.gold<nx.cost||l.logs<nx.logs)return{ok:false,why:nx?'cost':'max'};st.gold-=nx.cost;l.logs-=nx.logs;l.axe++;return{ok:true,axe:nx}}
