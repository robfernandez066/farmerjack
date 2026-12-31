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
function actPlant(p,sd){const st=G.st;if(p.crop||plotBlocked(p))return{ok:false,why:'busy'};if(!CROPS[sd]||CROPS[sd].unlock>st.level)return{ok:false,why:'locked'};let bought=0;
  if((st.seeds[sd]||0)<=0&&st.tut>=99&&st.gold>=CROPS[sd].seedCost){bought=CROPS[sd].seedCost;st.gold-=bought;st.seeds[sd]=1}
  if((st.seeds[sd]||0)<=0)return{ok:false,why:'noSeed',bought};
  const keep=st.tut>=99&&grand()<toolV('dibber')+pb('seed');if(!keep)st.seeds[sd]--;p.crop=sd;p.last=null;p.w=false;p.t=0;p.f=st.tut<99;p.g=st.tut>=99&&grand()<GOLDEN_P?1:0;
  return{ok:true,crop:sd,bought,keep,golden:!!p.g}}
/* Water plot p. The Quick boost also waters the nearest dry plots that this same drag has not touched yet. */
function actWater(p,touched){const st=G.st;if(!p.crop||p.w)return{ok:false,why:'busy'};p.w=true;p.t=now();if(touched)touched.add(p);const extra=[];
  const qh=fb('quick');if(qh){const dd=q=>Math.abs(q.c-p.c)+Math.abs(q.r-p.r);st.plots.filter(q=>q.crop&&!q.w&&!(touched&&touched.has(q))&&dd(q)<=2).sort((a,b)=>dd(a)-dd(b)).slice(0,qh).forEach(q=>{q.w=true;q.t=now();if(touched)touched.add(q);extra.push(q)})}
  return{ok:true,extra}}
/* Extra gold for a golden crop */
const goldenPay=k=>Math.max(30,CROPS[k].sell*12);
/* Harvest ripe plot p: crop (+1 on a double), XP, quest progress, golden-crop gold. Level-ups are checked separately (levelUps). */
function actHarvest(p){const st=G.st;if(plotStage(p)!==3)return{ok:false,why:'unripe'};const crop=p.crop,gold=p.g;p.g=0;p.crop=null;p.last=crop;p.w=false;p.t=0;
  const dbl=grand()<.04*fb('lucky')+toolV('scythe')+jb('koi')+pb('dbl'),n=1+(dbl?1:0);st.items[crop]=(st.items[crop]||0)+n;noteMade(crop,n);st.xp+=CROPS[crop].xp;
  qProg('harvest',{crop,n});let bonus=0;if(gold){bonus=goldenPay(crop);st.gold+=bonus;st.stats=st.stats||{};st.stats.golden=(st.stats.golden||0)+1;/* the Museum's Golden wing */if(wingOpen(wingOf('golden'))&&hasMuseum()&&!isPack(crop)){const M=musSt();(M.gold=M.gold||{})[crop]=1}}
  return{ok:true,crop,n,dbl,xp:CROPS[crop].xp,bonus}}

/* ---- levels (was UI.checkLevel) ---- */
/* Raise the level while XP allows. Returns the new levels reached (empty when none). */
function levelUps(){const st=G.st,ups=[];while(st.xp>=xpFor(st.level+1)){st.level++;ups.push(st.level)}if(ups.length){spotsSettle();save();achCheck()}return ups}

/* ---- villager orders (were Farm.tick / makeOrder in 05_farm, UI.fulfil / declineOrder) ---- */
/* Design review (Rob, Dec 20): a villager may ask for anything the player can make right now (no need to have made it
   before). "Can make" is exact: every ingredient must be makeable too, fruit needs a fully grown tree, flour is Bruno's only. */
function canMake(k,d=0){const st=G.st,D=st.deco||[];if(d>4)return false;if(PACK.can[k])return PACK.can[k]();
  if(CROPS[k])return CROPS[k].unlock<=st.level;if(EXO[k])return hasGH();
  if(k==='egg')return !!(st.coop&&st.coop.built);if(k==='milk')return !!(st.barn&&st.barn.built);if(k==='wool')return !!(st.barn&&st.barn.sheep&&st.barn.sheep.length);
  if(k==='flour')return !!(st.mill&&st.mill.built);if(k==='honey')return D.some(o=>o.k==='beehive');
  if(k==='apple'||k==='peach')return D.some(o=>o.k==='tree_'+k&&o.p!=null&&now()-o.p>=FT_FULL);
  const ok=need=>Object.keys(need).every(i=>canMake(i,d+1));
  if(RECIPES[k]){const R=RECIPES[k];if(R.bake)return hasBakery()&&bakeKnown(k)&&ok(R.need);return !!(st.kitch&&st.kitch.built)&&learned(k)&&(!EXO_R.includes(k)||hasGH())&&ok(R.need)}
  if(CREAM_R[k])return hasCream()&&ok(CREAM_R[k].need);if(LOOM_R[k])return D.some(o=>o.k==='loom')&&ok(LOOM_R[k].need);if(TAILOR_R[k])return D.some(o=>o.k==='tailor')&&ok(TAILOR_R[k].need);return false}
const ORD_MULTI_LV=5,ORD_MULTI=1/4,ORD_BONUS=1.15,ORD_FLOUR=[6,9];/* Bruno asks for 6 or 9 flour (Rob, Dec 21) */
/* One order line: amount and reward for item k from villager v (scale = the multi-item share). Amounts follow grow time
   (fast crops more, slow crops fewer) with a narrower spread than before; at level 5 with 12 plots roughly 8-16 wheat,
   6-12 carrots, 4-7 turnips before the villager's own size. [curve to tune in the simulator] */
function orderLine(k,v,fG,fX,scale=1){const st=G.st,vg=v.gold||1,tap=1-Math.exp(-Math.max(0,st.level-1)/12);
  if(k==='flour'){const qty=Math.max(1,Math.round(ORD_FLOUR[grand()*ORD_FLOUR.length|0]*scale));return line(k,qty,FLOUR_ORDER_PAY,GOODS[k].xp*2.5,1)}
  /* Rob (Dec 18): goods orders grow a little with level and level off (x1.6 at most) */
  if(GOODS[k]){const qty=Math.max(1,Math.round((1+Math.floor(grand()*2))*(v.qty||1)*(1+.6*tap)*scale)*/* wool goods: fewer, as each takes more wool */((WOOL[k]||{}).ask||1));return line(k,Math.max(1,Math.round(qty)),GOODS[k].sell*BREAD_ORDER_MUL,GOODS[k].xp*2.5,1)}
  const g=CROPS[k].grow,sp=g<=120?Math.pow(120/g,.45):Math.pow(120/g,.55),L=Math.min(st.level,8);
  /* Rob (Dec 18): crop amounts follow how many plots you've unlocked, leveling off */
  const qty=Math.max(scale<1?2:2,Math.round((3+.3*L+grand()*(1.5+.5*L))*(v.qty||1)*sp*(1+1.2*(1-Math.exp(-Math.max(0,(st.plots||[]).length+(st.bag||[]).length+(st.plotStock||0)-6)/16)))*scale));
  return line(k,qty,CROPS[k].seedCost*2.6,CROPS[k].xp*6,1);
  function line(k,qty,val,xpe){return{crop:k,qty,gold:qty*val*fG,g0:qty*val*vg,xp:(qty*xpe+8*scale)*(v.xp||1)*fX,x0:(qty*xpe+8*scale)*(v.xp||1)}}}
/* who = this villager (dev menu); else anyone on the farm except the last one. Dash's mail comes first: he doesn't order while a letter waits */
function makeOrder(who){const st=G.st;
  const vs=VILLS.filter(v=>vOn(v)&&v.id!==st.lastWho&&!(v.id==='dash'&&mailN()));const v=who?vill(who):vs.length?vs[grand()*vs.length|0]:VILLS[0];st.lastWho=v.id;
  // everything the player can make now; liked items 3x as likely; the shipping bin is the safety net. Flour: Bruno only
  const all=Object.keys(CROPS).concat(EXO_K,['egg','milk','wool','honey','apple','peach'],Object.keys(RECIPES),Object.keys(CREAM_R),Object.keys(LOOM_R),Object.keys(TAILOR_R),PACK.order).filter((k,i,l)=>l.indexOf(k)===i);
  const cands=all.filter(k=>canMake(k));if(v.id==='baker'&&canMake('flour'))cands.push('flour');
  const pool=[];cands.forEach(k=>{const w=(v.likes.includes(k)?3:1)*(inSeason(k)?2:1);for(let n=0;n<w;n++)pool.push(k)});
  let crop=pool[grand()*pool.length|0];if(crop!=='bread'&&canMake('bread')&&v.id!=='baker'&&grand()<BREAD_ORDER_CHANCE*.5)crop='bread';
  const fG=(1+.05*fb('friendly')+jb('carp')+pb('gold')+FR_GOLD*hearts(v.id)+HOME_GOLD*homeTier()+(hasMuseum()?MUS_GOLD*musCount():0))*(v.gold||1)*(festOn()?FEST_ORDER:1),fX=1+jb('sun_koi')+pb('xp');
  /* multi-item orders (Rob, Dec 20): about 1 in 4 from level 5, two items, all or nothing, 15% bonus on the full pay of both */
  const n=st.level>=ORD_MULTI_LV&&new Set(pool).size>=2&&grand()<ORD_MULTI?2:1;
  const ks=[crop];if(n>1){const good=k=>!CROPS[k];let left=pool.filter(k=>k!==crop);while(ks.length<n&&left.length){const k=left[grand()*left.length|0];left=left.filter(x=>x!==k);if(good(k)&&ks.some(good))continue;ks.push(k)}
    /* at least one line is something this villager likes */if(!ks.some(k=>v.likes.includes(k))){const lk=[...new Set(pool)].filter(k=>v.likes.includes(k)&&!ks.includes(k)&&!(good(k)&&ks.slice(0,-1).some(good)));if(lk.length)ks[ks.length-1]=lk[grand()*lk.length|0]}}
  const L=ks.map(k=>orderLine(k,v,fG,fX)),m=ks.length>1?ORD_BONUS:1,sum=f=>Math.round(L.reduce((a,l)=>a+l[f],0)*m);
  const o={crop:L[0].crop,qty:L[0].qty,gold:sum('gold'),g0:sum('g0'),xp:sum('xp'),x0:sum('x0'),who:v.id};if(L.length>1)o.lines=L.map(l=>({crop:l.crop,qty:l.qty}));return o}
const orderLines=o=>o?(o.lines||[{crop:o.crop,qty:o.qty}]):[];
/* the longest wait between two orders (actFulfil's 20 to 45 seconds) */
const ORDER_WAIT=45000;
/* A new villager order once the wait is over (after the tutorial). Returns the order, or null. */
function orderTick(tn=now()){const st=G.st;if(st.tut>=99&&!st.order&&tn>st.nextOrder){st.order=makeOrder();return st.order}return null}
/* Hand over the order's items. mul 2 = the bonus-gold ad. */
function actFulfilOrder(mul=1){const st=G.st,o=st.order;if(!o||orderLines(o).some(l=>(st.items[l.crop]||0)<l.qty))return{ok:false,why:'short'};if(mul!==1&&(mul!==AD_ORDER_MUL||adsLeft()<=0))return{ok:false,why:'ads'};qProg('order');const fr=st.tut>=99&&st.level>=FR_UNLOCK?frGain(o.who,(orderLines(o).find(l=>vill(o.who).likes.includes(l.crop))||o).crop):null;
  orderLines(o).forEach(l=>{st.items[l.crop]-=l.qty});const g=o.gold*mul;if(mul>1){shopDaily();st.shop.ads++;st.shop.stamps=stamps()+1}st.gold+=g;st.xp+=o.xp;st.order=null;st.nextOrder=now()+(20+grand()*25)*1000;
  return{ok:true,order:o,gold:g,xp:o.xp,fr}}
/* Open the oldest letter in the mailbox: the gift of that heart (FR_GIFTS), or the goods a friend sent, are handed over now, once. */
function actOpenLetter(){const m=(G.st.mail||[]).shift();if(!m)return{ok:false,why:'none'};const g=letterGift(m);giveGift(g);return m.k?{ok:true,who:m.who,k:m.k,n:m.n,g}:{ok:true,who:m.who,h:m.h,g}}
/* What friends at max hearts send (Rob, Dec 24): finished goods and Greenhouse crops the player can make right now; a crop while there are none. */
const giftGoods=()=>{const L=[...new Set([RECIPES,CREAM_R,LOOM_R,TAILOR_R,EXO].flatMap(R=>Object.keys(R)))]/* cheese and butter are in two tables */.filter(k=>canMake(k)&&!isPack(k));return L.length?L:baseCrops().filter(k=>canMake(k))};
/* A letter with a few of one of them (called by frGain). */
function friendGift(who){const st=G.st,L=giftGoods(),k=L[grand()*L.length|0],n=ITEM(k).sell>=GIFT_DEAR?GIFT_N_DEAR:GIFT_N;(st.mail=st.mail||[]).push({who,k,n});return{k,n}}
/* A farm from before these letters may have thousands of points past the last heart. It gets one letter, from its best friend, not one for every GIFT_PTS;
   what each friend has toward the next one still counts. Once per farm, when the farm opens. */
function giftCatchUp(){const st=G.st;if(st.giftV)return false;st.giftV=1;const v=VILLS.reduce((a,b)=>frPts(b.id)>frPts(a.id)?b:a);if(giftsAt(frPts(v.id)))friendGift(v.id);return true}
/* Hand in a full stamp card for its piece (k = the pick, once every piece is earned): it waits in the Build list. Extra stamps start the next card. */
function actStampCard(k){const st=G.st,id=stampNext()||k;if(stamps()<STAMP_CARD)return{ok:false,why:'stamps'};if(!STAMP_DECO.includes(id))return{ok:false,why:'pick'};
  st.shop.stamps-=STAMP_CARD;st.shop.stampGot=(st.shop.stampGot||0)+1;st.festOwn=st.festOwn||{};st.festOwn[id]=(st.festOwn[id]||0)+1;return{ok:true,k:id}}
function actDeclineOrder(){const st=G.st;if(st.tut<99)return{ok:false,why:'tutorial'};st.order=null;st.nextOrder=now()+(15+grand()*20)*1000;return{ok:true}}

/* ---- shipping bin (was a closure inside UI.openBin) ---- */
const binPrice=k=>ITEM(k).sell+Math.round(ITEM(k).sell*(pb('bin')+jb('bluegill')));
/* Rob (Dec 21): the bin buys every crop and every good at its normal price. Planks and nails can't be sold anywhere: they are not items here, and actSellWood takes only logs */
const binSells=k=>!!ITEM(k)&&ITEM(k).sell>0;
function actSellBin(k,n){const st=G.st;if(!binSells(k))return{ok:false,why:'unsellable'};n=Math.min(n,st.items[k]||0);if(n<=0)return{ok:false,why:'none'};if(CROPS[k])qProg('ship',{n});st.items[k]-=n;const g=n*binPrice(k);st.gold+=g;return{ok:true,n,gold:g}}

/* ---- land and buildings (were UI.buyExpansion + Farm.expand, UI.placeBld) ---- */
/* Only the next piece of land (the farm shows one sign, for st.exp), once its level is reached. */
/* Buy a parcel of land (LAND): any parcel next to the player's land, at the next price on the ladder. Its trees and rocks join the farm. */
function actBuyLand(id){const st=G.st,p=LAND.find(q=>q.id===id);if(!p||landHas(id))return{ok:false,why:p?'owned':'unknown'};if(!landOpen())return{ok:false,why:'level'};if(!landNext(p))return{ok:false,why:'order'};const cost=landCost();if(st.gold<cost)return{ok:false,why:'cost'};
  st.gold-=cost;st.land=(st.land||[]).concat(id);planLand([id]);return{ok:true,id,cost,n:st.land.length}}
function actBuyExpansion(i){const st=G.st,e=EXPANSIONS[i];if(!e||i!==st.exp)return{ok:false,why:'order'};if(st.level<e.lvl)return{ok:false,why:'level'};if(st.gold<e.cost||st.lum.planks<(e.pl||0))return{ok:false,why:'cost'};st.gold-=e.cost;st.lum.planks-=(e.pl||0);return{ok:true,cost:e.cost,planks:e.pl||0,...expandLand()}}
/* Where the next n expansions put their plots, as things stand now: [{i, tiles}]. The usual tiles when all are free. With something on one of them the whole block
   goes down together elsewhere, turned if that is better: where it touches the most plots, best as a longer rectangle, then the nearest such spot, off the road and the farmhouse's front walk.
   With no room for a whole block, the free usual tiles are used and the rest join the field one by one. A plot with nowhere to go is left out of tiles.
   Each expansion counts the ones before it as plots. The farm draws its weeds and sign from this, so they stand where the plots will land. */
function landPlan(n=EXPANSIONS.length){return manyTiles(()=>{const mine=G.tix.plot,key=(c,r)=>c*4096+r,qm=new Map(),free=(c,r)=>tileFree(c,r,PLOT_D),R=16,
    /* asked once per tile: only the plots of this plan change meanwhile */ok=(c,r)=>{const k=key(c,r);if(mine.has(k))return false;let v=qm.get(k);if(v===undefined)qm.set(k,v=free(c,r)&&quietTile(c,r,true));return v},
    /* plots beside the block a x b at c,r */touch=(c,r,a,b)=>{let t=0;for(let i=0;i<a;i++)t+=mine.has(key(c+i,r-1))+mine.has(key(c+i,r+b));for(let j=0;j<b;j++)t+=mine.has(key(c-1,r+j))+mine.has(key(c+a,r+j));return t},
    /* plots at its corners: none when it makes the field a longer rectangle, not a step */step=(c,r,a,b)=>[[-1,-1],[a,-1],[-1,b],[a,b]].reduce((n,[x,y])=>n+mine.has(key(c+x,r+y)),0),
    block=(c,r,a,b)=>{const L=[];for(let j=0;j<b;j++)for(let i=0;i<a;i++)L.push([c+i,r+j]);return L},
    fits=(c,r,a,b)=>{for(let j=0;j<b;j++)for(let i=0;i<a;i++)if(!ok(c+i,r+j))return false;return true},
    best=(c0,r0,w,h,must)=>{let B=null;for(const [a,b] of w===h?[[w,h]]:[[w,h],[h,w]])for(let r=r0-R;r<=r0+R;r++)for(let c=c0-R;c<=c0+R;c++){if(!fits(c,r,a,b))continue;
      const t=touch(c,r,a,b),s=step(c,r,a,b),d=Math.hypot(c-c0+(a-w)/2,r-r0+(b-h)/2);if(!t&&(must||d>8))continue;/* apart from the field only while it is still in view */if(!B||t>B.t||(t===B.t&&(s<B.s||(s===B.s&&d<B.d))))B={t,s,d,L:block(c,r,a,b)}}return B&&B.L};
  return EXPANSIONS.slice(G.st.exp,G.st.exp+n).map((e,x)=>{const w=e.c1-e.c0+1,h=e.r1-e.r0+1;let tiles=block(e.c0,e.r0,w,h);const take=L=>L.forEach(t=>mine.add(key(...t)));
    if(!tiles.every(t=>free(...t))){const L=best(e.c0,e.r0,w,h,e.whole);if(L)tiles=L;else if(e.whole)tiles=[];/* never scattered: the plots wait in Build mode */else{const over=tiles.filter(t=>!free(...t));tiles=tiles.filter(t=>free(...t));take(tiles);
      over.forEach(([c,r])=>{const one=best(c,r,1,1),at=one?one[0]:nearTile(c,r,free);if(at){tiles.push(at);take([at])}})}}
    take(tiles);return{i:G.st.exp+x,tiles}})})}
/* The next expansion's plots (landPlan), plus starter seeds for each new plot. One with nowhere to go waits in Build mode (plotStock). */
function expandLand(){const st=G.st,i=st.exp,e=EXPANSIONS[i],{tiles}=landPlan(1)[0];st.exp++;
  const n=(e.c1-e.c0+1)*(e.r1-e.r0+1),cb=i===0?4:0;st.seeds.wheat=(st.seeds.wheat||0)+n;st.seeds.carrot=(st.seeds.carrot||0)+cb;
  const plots=tiles.map(([c,r])=>({c,r,crop:null,w:false,t:0}));st.plots.push(...plots);if(plots.length<n)st.plotStock=(st.plotStock||0)+n-plots.length;
  return{i,seeds:n,carrots:cb,plots}}
/* Buy and place farm building k (mill, coop, barn, kitch) at world x,y. */
function actPlaceBuilding(k,x,y){const st=G.st,it=bItem(k);
  /* one from storage: it only needs room */if(it&&it.bld&&bAway(k)){if(!bFree(k,x,y))return{ok:false,why:'blocked'};const from=st.away[k];delete st.away[k];st.bpos=st.bpos||{};st.bpos[k]=[x,y];applyBpos();bClearNat(k,x,y);return{ok:true,cost:0,k,from}}
  if(it&&it.svc)return{ok:false,why:'built'};
  if(!it||!it.bld||!st[k])return{ok:false,why:'unknown'};if(st[k].built)return{ok:false,why:'built'};if(st.level<it.lv||st.gold<it.cost||!bFree(k,x,y))return{ok:false,why:st.level<it.lv?'level':st.gold<it.cost?'gold':'blocked'};
  st.gold-=it.cost;st.bpos=st.bpos||{};st.bpos[k]=[x,y];applyBpos();bClearNat(k,x,y);(st.seenB=st.seenB||{})[k]=1;st[k].built=true;return{ok:true,cost:it.cost}}

/* ---- Mill (was Farm.collectBread). Since Dec 20 the Mill makes flour; bread is baked in the Bakery (actWsMake / actWsCollect) ---- */
function actCollectFlour(){const st=G.st,m=st.mill,n=m.out;if(n<=0)return{ok:false,why:'none'};m.out=0;st.items.flour=(st.items.flour||0)+n;noteMade('flour',n);st.xp+=GOODS.flour.xp*n;return{ok:true,n,xp:GOODS.flour.xp*n}}

/* ---- Hazel the carpenter (were Farm.tick, UI.fulfilCarp) ---- */
function carpTick(){const st=G.st;if(carpDue()&&!st.carp.req){st.carp.req=makeCarpReq();st.carp.req.day=dayKey();return st.carp.req}return null}
function actHazel(){const st=G.st,rq=st.carp.req;if(!rq||!rq.lines.every(l=>lineHave(l)>=l.n))return{ok:false,why:'short'};rq.lines.forEach(lineTake);const nails=hazelNails(rq);st.nails+=nails;st.gold+=rq.gold;st.xp+=rq.xp;
  const wasFirst=st.carp.first;st.carp.first=false;st.carp.req=null;/* Rob (Dec 22): a request kept overnight counts for the day it was made, so today's comes right after it. One at most: today's is made today */st.carp.doneDay=rq.day||dayKey();return{ok:true,req:rq,wasFirst,nails}}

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
/* Only logs sell. Planks and nails are never for sale (Rob, Dec 21). */
function actSellWood(k,n){const st=G.st,l=st.lum;if(k!=='logs')return{ok:false,why:'keep'};n=Math.min(n,l[k]);if(n<1)return{ok:false,why:'none'};l[k]-=n;const g=n*LOG_SELL;st.gold+=g;return{ok:true,n,gold:g}}
function actBuyAxe(){const st=G.st,l=st.lum,nx=AXES[l.axe+1];if(!nx||st.gold<nx.cost||l.logs<nx.logs)return{ok:false,why:nx?'cost':'max'};st.gold-=nx.cost;l.logs-=nx.logs;l.axe++;return{ok:true,axe:nx}}

/* ================= Phase 2B (Dec 20): production, upgrades, Blacksmith, claims ================= */
/* ---- production buildings (were the Feed / Cook / Make buttons and Farm.collectEggs / collectMilk / collectKitch,
   Farm.tapLoom). Feeding and cooking already lived in 03_state (coopFeed, barnFeed, kitchAdd, wsAdd, millAdd); these
   wrap them with the rule contract so a refusal says why. ---- */
function actFeedCoop(){const st=G.st;if(!st.coop||!st.coop.built)return{ok:false,why:'unbuilt'};const n=coopFeed();return n?{ok:true,n}:{ok:false,why:(st.items.wheat||0)<HEN_FEED?'wheat':'full'}}
function actFeedBarn(){const st=G.st;if(!st.barn||!st.barn.built)return{ok:false,why:'unbuilt'};const n=barnFeed();return n?{ok:true,n}:{ok:false,why:(st.items.wheat||0)<BARN_FEED?'wheat':'full'}}
/* Mill: grind FLOUR_WHEAT wheat into FLOUR_N flour (Dec 20; was 3 wheat into 1 bread) */
function actBake(){const st=G.st;if(!st.mill.built)return{ok:false,why:'unbuilt'};return millAdd()?{ok:true}:{ok:false,why:(st.items.wheat||0)<FLOUR_WHEAT?'wheat':'full'}}
/* Recipes the Jam Kitchen menu offers (was the filter in UI.openKitchen): learned ones, exotic ones once there is a
   greenhouse (or the goods), custard with a coop (or eggs), honey cake with a hive (or honey); dairy is the Creamery's. */
function kitchShown(r){const st=G.st;return !!RECIPES[r]&&!RECIPES[r].bake/* baked goods are the Bakery's (Dec 20) */&&(!EXO_R.includes(r)||hasGH()||Object.keys(RECIPES[r].need).some(i=>EXO[i]&&st.items[i]>0))&&(r!=='custard'||st.coop.built||st.items.egg>0)&&r!=='cheese'&&r!=='butter'&&(r!=='honeycake'||(st.deco||[]).some(o=>o.k==='beehive')||st.items.honey>0)&&learned(r)}
function actCook(r){const st=G.st;if(!st.kitch||!st.kitch.built)return{ok:false,why:'unbuilt'};if(!RECIPES[r])return{ok:false,why:'unknown'};if(!kitchShown(r))return{ok:false,why:'locked'};return kitchAdd(r)?{ok:true,r}:{ok:false,why:'cant'}}
/* Loom / Tailor / Creamery / Bakery (placed decor with loom:1): o is the placed object in st.deco. */
function actWsMake(o,k){const st=G.st;if(!o||!(st.deco||[]).includes(o)||!decoOf(o.k)||!decoOf(o.k).loom)return{ok:false,why:'unbuilt'};const had='q' in o;if(wsAdd(o,k))return{ok:true,k};if(!had)delete o.q;return{ok:false,why:'cant'}}
function actWsCollect(o){const st=G.st;if(!o||!(st.deco||[]).includes(o)||!decoOf(o.k)||!decoOf(o.k).loom)return{ok:false,why:'unbuilt'};if(!(o.q||[]).some(x=>x.t<=now()))return{ok:false,why:'none'};const got=loomCollect(o);return{ok:true,got,n:got.length}}
function actCollectEggs(){const st=G.st,c=st.coop;if(!c||!c.built)return{ok:false,why:'unbuilt'};coopSync();const n=c.out;if(n<=0)return{ok:false,why:'none'};c.out=0;st.items.egg=(st.items.egg||0)+n;noteMade('egg',n);st.xp+=GOODS.egg.xp*n;qProg('egg',{n});return{ok:true,n,xp:GOODS.egg.xp*n}}
/* Milk and wool come out together; a wool-only collect does not count as milk for quests. */
function actCollectMilk(){const st=G.st,b=st.barn;if(!b||!b.built)return{ok:false,why:'unbuilt'};barnSync();const n=b.out,wn=b.wool||0;if(n<=0&&wn<=0)return{ok:false,why:'none'};let xp=0;
  if(wn>0){b.wool=0;st.items.wool=(st.items.wool||0)+wn;noteMade('wool',wn);st.xp+=GOODS.wool.xp*wn;xp+=GOODS.wool.xp*wn}
  if(n>0){b.out=0;st.items.milk=(st.items.milk||0)+n;noteMade('milk',n);st.xp+=GOODS.milk.xp*n;xp+=GOODS.milk.xp*n;qProg('milk',{n})}
  return{ok:true,milk:Math.max(0,n),wool:wn,xp}}
/* Every finished jar, in the kitchen's recipe order: got = [[recipe, n], ...]. */
function actCollectKitchen(){const st=G.st,k=st.kitch;if(!k||!k.built)return{ok:false,why:'unbuilt'};kitchSync();if(kitchOut()<=0)return{ok:false,why:'none'};const got=[];let xp=0;
  RK().forEach(r=>{const m=k.out[r];if(!m)return;k.out[r]=0;qProg('jar',{n:m});st.items[r]+=m;noteMade(r,m);st.xp+=GOODS[r].xp*m;xp+=GOODS[r].xp*m;got.push([r,m])});return{ok:true,got,xp}}

/* ---- Build-mode decor (was the state half of UI.placeDecoAt): Creamery, Loom, sprinklers, hives, trees, decor. ---- */
function actPlaceDeco(k,c,r){const st=G.st,d=decoOf(k);if(!d)return{ok:false,why:'unknown'};if(st.tut<99)return{ok:false,why:'locked'};if(st.level<(d.lv||0))return{ok:false,why:'level'};if(d.k==='bakery'&&!st.mill.built)return{ok:false,why:'locked'};/* it bakes the Mill's flour */if(d.k==='tailor'&&!loomObj())return{ok:false,why:'locked'};/* it sews the Loom's cloth */if(d.lock&&!d.lock())return{ok:false,why:'locked'};if(!setOwned(d))return{ok:false,why:'set'};/* a landmark's site: only the one on offer now */const L=d.lm&&!storedN(k)?lmOffer():null;if(d.lm&&!storedN(k)&&(!L||L.k!==k))return{ok:false,why:'locked'};if(d.fest&&!((st.festOwn||{})[d.k]>0))return{ok:false,why:'none'};if(!tileFree(c,r,d))return{ok:false,why:'blocked'};
  /* a stored one first (the one put away last), for free; a sprinkler still costs the crop it lands on */
  if(storedN(k)){const L=st.store;let i=L.length-1;while(L[i].k!==k)i--;const o=L.splice(i,1)[0],from=[o.c,o.r];o.c=c;o.r=r;delete o.opt/* it counts again (actPutBack) */;st.deco.push(o);return{ok:true,o,d,cost:0,planks:0,lost:d.sprk?clearPlot(c,r):null,from}}
  const cost=decoCost(d);if(st.gold<cost)return{ok:false,why:'gold'};if(d.pl&&st.lum.planks<d.pl)return{ok:false,why:'planks'};if(d.max&&st.deco.filter(o=>o.k===d.k).length>=d.max)return{ok:false,why:'max'};
  if(d.fest)st.festOwn[d.k]--;else{st.gold-=cost;if(d.pl)st.lum.planks-=d.pl}const o={k:d.k,c,r};if(d.k==='loom')o.v=2;/* nothing to move to a Tailor (tailorMigrate) */st.deco.push(o);const lost=d.sprk?clearPlot(c,r):null;
  if(d.grow){o.pigs=[];d.grow(o,d.up[0])}if(L)lmOn(L.id,lmCost(L));return{ok:true,o,d,cost:d.fest?0:cost,planks:d.fest?0:(d.pl||0),lost,...(L?{start:L.id}:{})}}
/* Undo of a placement: rc is what actPlaceDeco gave. A stored piece goes back into storage, a bought one gives back what it cost. */
function actUnplaceDeco(rc){return rc&&rc.ok&&!rc.back&&G.st.deco.includes(rc.o)&&(!rc.start||lmFresh(rc.start))?unplace(rc):{ok:false,why:'none'}}
/* a landmark's site with nothing given yet: only then can the player take it back (Undo, or Remove in Build mode). lmOn starts a landmark at this price, lmOff ends it and returns its price */
const lmFresh=id=>lmSt().id===id&&!lmSt().end&&!Object.keys(lmSt().g).length,
  lmOn=(id,need)=>{const st=G.st;st.landmark={done:{},...st.landmark,id,need,g:{},end:0}},lmOff=()=>{const m=G.st.landmark,need=m.need;Object.assign(m,{id:null,need:null,g:{}});return need};
function unplace(rc){const st=G.st,{o,d}=rc;if(rc.start)lmOff();st.deco.splice(st.deco.indexOf(o),1);rc.back=1;if(rc.from)toStore(o,rc.from);else if(d.fest)st.festOwn[d.k]=(st.festOwn[d.k]||0)+1;else{st.gold+=rc.cost;st.lum.planks+=rc.planks}return{ok:true,o,d,gold:rc.cost,planks:rc.planks}}
/* put piece o in storage; at = the tile it remembers (the one it stood on) */
function toStore(o,at){if(at){o.c=at[0];o.r=at[1]}(G.st.store=G.st.store||[]).push(o)}
/* ---- laying many at once with one drag (Rob, Dec 23). What a drag can lay: one tile, one fixed price, no limit. Everything whose price climbs or that
   needs a careful spot is placed one by one. ---- */
const canPaint=d=>!!d&&(d===PLOT_D||!((d.w||1)>1||(d.rows||1)>1||d.lad||d.max||d.fest||d.pl||needConf(bItem(d.k))));
/* Lay piece k on these tiles in turn: a tile where it can't go is skipped, stored ones go first, and it stops when the gold (or, for plots, what was put away) runs out: out says why.
   rc = the receipt of the same stroke so far (every placement of it), which grows; actUnpaint takes the whole stroke back. */
function actPaint(k,tiles,rc){const st=G.st,d=k==='plot'?PLOT_D:decoOf(k);if(!canPaint(d))return{ok:false,why:'unknown'};if(rc&&(rc.k!==k||rc.back))return{ok:false,why:'none'};
  const L=[];let gold=0,why='blocked',out=null;for(const [c,r] of tiles){const x=d===PLOT_D?actPlacePlot(c,r):actPlaceDeco(k,c,r);if(x.ok){L.push(x);gold+=x.cost||0;continue}if(x.why==='blocked')continue;why=x.why;if(why==='gold'||why==='none')out=why;break}
  if(!L.length)return{ok:false,why,out};rc=rc||{k,rcs:[],made:[],gold:0};rc.rcs.push(...L);rc.made.push(...L.map(x=>x.o||x.p));rc.gold+=gold;return{ok:true,k,n:L.length,own:L.filter(x=>x.from).length,made:L.map(x=>x.o||x.p),gold,out,rc}}
/* Undo of a stroke: every piece of it goes, stored ones back into storage, and exactly what the rest cost comes back. All of it, or nothing. */
function actUnpaint(rc){const st=G.st;if(!rc||rc.back||!rc.made||!rc.made.length)return{ok:false,why:'none'};const plot=rc.k==='plot',L=plot?st.plots:st.deco;
  if(!rc.rcs.every(x=>L.includes(x.o||x.p)&&!(plot&&(plotBlocked(x.p)||(x.p.crop&&!x.from)))))return{ok:false,why:'none'};
  [...rc.rcs].reverse().forEach(x=>plot?actUnplacePlot(x):unplace(x));rc.back=1;return{ok:true,n:rc.rcs.length,gold:rc.gold}}
/* A sprinkler landing on a plot: whatever grows there is gone, crop and seed (Rob, Dec 21: no refund). Returns the lost crop. */
function clearPlot(c,r){const p=plotAt(c,r);if(!p)return null;const k=p.crop;p.crop=null;p.last=null;p.w=false;p.t=0;p.g=0;return k}
/* what grows where these sprinklers would land when they shift by dc,dr: the crops clearPlot would take */
const cropsUnder=(list,dc,dr)=>list.filter(o=>o.k==='sprinkler').map(o=>(plotAt(o.c+dc,o.r+dr)||{}).crop).filter(k=>k);
/* Pick a placed piece up and set it down with its left tile at c,r. Free; it keeps everything it holds. */
function actMoveDeco(o,c,r){const st=G.st;if(st.tut<99)return{ok:false,why:'locked'};if(!o||!(st.deco||[]).includes(o))return{ok:false,why:'unbuilt'};if(o.c===c&&o.r===r)return{ok:false,why:'same'};const d=decoOf(o.k);
  const m=G.movO;G.movO=o;const free=tileFree(c,r,d);G.movO=m;if(!free)return{ok:false,why:'blocked'};o.c=c;o.r=r;return{ok:true,lost:d.sprk?clearPlot(c,r):null}}
/* Move a tree, bush, rock, stump or fence piece (d = its DECOR entry) to tile c,r. Free. */
function actMoveNat(d,c,r){const st=G.st;if(st.tut<99)return{ok:false,why:'locked'};if(!d||!DECOR.includes(d)||!(natKind(d) in CLEAR_COST))return{ok:false,why:'unknown'};
  if(Math.floor(d.x/T)===c&&Math.floor(d.y/T)===r)return{ok:false,why:'same'};if(!natFree(d,c,r))return{ok:false,why:'blocked'};(st.moved=st.moved||{})[d.id]=[c,r];[d.x,d.y]=natXY(d,c,r);return{ok:true}}
/* Take a placed piece away (Rob, Dec 23): what the player bought goes into storage with all it holds, and pays nothing back. The result is the receipt actRestoreDeco needs to undo it. */
function actRemoveDeco(o){const st=G.st;if(st.tut<99)return{ok:false,why:'locked'};if(!(st.deco||[]).includes(o))return{ok:false,why:'unbuilt'};const d=decoOf(o.k);/* a landmark's site with nothing given yet is not stored but taken back: the landmark is on offer again */if(d.lm&&lmFresh(d.lm)){st.deco.splice(st.deco.indexOf(o),1);return{ok:true,o,d,at:[o.c,o.r],to:'',need:lmOff()}}
  if(mustDeco(o))layMark();return{ok:true,o,d,at:[o.c,o.r],to:lift(o)}}
/* off the farm: 'store', 'fest' (the prizes' own stock) or '' (free pieces are simply gone) */
function lift(o){const st=G.st,d=decoOf(o.k);st.deco.splice(st.deco.indexOf(o),1);if(d.fest){(st.festOwn=st.festOwn||{})[d.k]=(st.festOwn[d.k]||0)+1;return'fest'}if(!canStore(d))return'';if(bigPiece(d)){(st.bTop=st.bTop||{})[o.k]=Math.max(st.bTop[o.k]||0,bBest(o.k),(o.lv||0)+1)}/* the Blue Ribbon Book keeps what it reached */toStore(o);return'store'}
/* Undo of a removal: the piece goes back to where it stood. rc is the result actRemoveDeco gave. */
const canBack=rc=>!!rc&&rc.ok&&!rc.back&&!G.st.deco.includes(rc.o)&&!(rc.need&&(lmCur()||(lmNext()||{}).id!==rc.d.lm))&&(rc.to==='store'?(G.st.store||[]).includes(rc.o):rc.to!=='fest'||(G.st.festOwn||{})[rc.d.k]>0);
function actRestoreDeco(rc){const st=G.st;if(!canBack(rc))return{ok:false,why:'none'};if(!backFree(rc))return{ok:false,why:'blocked'};putBack(rc);return{ok:true,o:rc.o}}
/* its old tile is free (for a sprinkler: with nothing growing on it) */
const backFree=rc=>tileFree(...rc.at,rc.d)&&!(rc.d.sprk&&(plotAt(...rc.at)||{}).crop);
function putBack(rc){const st=G.st,{o,d}=rc;if(rc.to==='store')st.store.splice(st.store.indexOf(o),1);else if(rc.to==='fest')st.festOwn[d.k]--;[o.c,o.r]=rc.at;st.deco.push(o);if(rc.need)lmOn(d.lm,rc.need);if(d.sprk)clearPlot(o.c,o.r);rc.back=1}
/* A building goes into storage: it keeps working, and must be placed again (actPlaceBuilding) before Build mode closes. The farmhouse, the bin and the town pieces too. */
function actStoreBuilding(k){const st=G.st;if(st.tut<99)return{ok:false,why:'locked'};if(BSTAY[k])return{ok:false,why:'stays'};const b=bList().find(x=>x[0]===k);if(!b)return{ok:false,why:'unbuilt'};layMark();(st.away=st.away||{})[k]=[b[1],b[2]];applyBpos();return{ok:true,k,from:st.away[k]}}
/* Undo of actPlaceBuilding for one from storage: back into it, with the place it remembers */
function actUnplaceBuilding(rc){const st=G.st;if(!rc||!rc.ok||rc.back||!rc.from||!bList().some(x=>x[0]===rc.k))return{ok:false,why:'none'};(st.away=st.away||{})[rc.k]=rc.from;rc.back=1;applyBpos();return{ok:true,k:rc.k}}
/* Move a building (farmhouse, bin and quest board included) so its anchor tile (bCell) is c,r. */
function actMoveBuilding(k,c,r,keep){const st=G.st;if(st.tut<99)return{ok:false,why:'locked'};const b=bList().find(x=>x[0]===k);if(!b)return{ok:false,why:'unbuilt'};const c0=bCell(k,b[1],b[2]);if(c0[0]===c&&c0[1]===r)return{ok:false,why:'same'};
  const [x,y]=bAt(k,c,r),m=G.movB;G.movB=k;const free=bFree(k,x,y,keep);G.movB=m;if(!free)return{ok:false,why:'blocked'};st.bpos=st.bpos||{};st.bpos[k]=[x,y];applyBpos();bClearNat(k,x,y);return{ok:true,x,y}}
/* The Blacksmith, the pet bed and the town pieces turn up by themselves at their levels, the order stand on farms from before it: where the player already built on the usual
   spot, each takes the nearest free one. A stand moved before it had its own front row does the same when something stands there. */
function spotsSettle(){const st=G.st,m=G.movB;[...TOWN_K.map(k=>[k,townPieceOn(k)])/* first: they give way to a stand the player moved */,['stand',true],['forge',st.level>=SMITH_UNLOCK],['pet',petBedOn()]].forEach(([k,on])=>{const own=st.bpos&&st.bpos[k];if(!on||bAway(k)||(own&&k!=='stand'))return;const [x,y]=own||BDEF[k],t=bTiles(k,x,y);G.movB=k;
    let ok=true;for(let r=t[1];r<=t[3];r++)for(let c=t[0];c<=t[2];c++)if(!tileFree(c,r,{k:'_b',nonat:1}))ok=false; /* a tree beside the usual spot was always there */
    if(!ok){const at=nearTile(...bCell(k,x,y),(c,r)=>bFree(k,...bAt(k,c,r)));if(at){st.bpos=st.bpos||{};st.bpos[k]=bAt(k,at[0],at[1]);bClearNat(k,...st.bpos[k]);applyBpos()}}
    else if(TOWN_K.includes(k))bClearNat(k,x,y)/* free, no prompt (Rob's plan) */});G.movB=m}
/* ---- plots (Rob, Dec 21): move them anywhere, crop, water and timer included; put empty ones away and set them down again, free ---- */
function actMovePlot(p,c,r){const st=G.st;if(st.tut<99)return{ok:false,why:'locked'};if(!p||!st.plots.includes(p))return{ok:false,why:'unknown'};if(p.c===c&&p.r===r)return{ok:false,why:'same'};
  const o=sprkAt(p.c,p.r),mp=G.movP,mo=G.movO;G.movP=p;if(o)G.movO=o;const free=tileFree(c,r,PLOT_D);G.movP=mp;G.movO=mo;if(!free)return{ok:false,why:'blocked'};p.c=c;p.r=r;if(o){o.c=c;o.r=r}return{ok:true,o:o||null}}
function actStorePlot(p){const st=G.st;if(st.tut<99)return{ok:false,why:'locked'};if(!st.plots.includes(p))return{ok:false,why:'unknown'};if(plotBlocked(p))return{ok:false,why:'sprinkler'};layMark();st.plots.splice(st.plots.indexOf(p),1);(st.bag=st.bag||[]).push(p);return{ok:true,p,at:[p.c,p.r]}}
/* The next plot from storage goes down (bagOrder), crop and all; was = this very one (Undo). When none are left, one of those that never found a tile. */
function actPlacePlot(c,r,was){const st=G.st;if(st.tut<99)return{ok:false,why:'locked'};const L=st.bag||[],p=was?L.find(x=>x===was):bagOrder()[0];if(was?!p:!p&&!(st.plotStock>0))return{ok:false,why:'none'};if(!tileFree(c,r,PLOT_D))return{ok:false,why:'blocked'};
  if(p){const from=[p.c,p.r];L.splice(L.indexOf(p),1);p.c=c;p.r=r;st.plots.push(p);return{ok:true,p,from}}st.plotStock--;const n={c,r,crop:null,w:false,t:0};st.plots.push(n);return{ok:true,p:n}}
/* Undo of actPlacePlot */
function actUnplacePlot(rc){const st=G.st;if(!rc||!rc.ok||rc.back||!st.plots.includes(rc.p)||plotBlocked(rc.p)||(rc.p.crop&&!rc.from))return{ok:false,why:'none'};st.plots.splice(st.plots.indexOf(rc.p),1);rc.back=1;if(rc.from){[rc.p.c,rc.p.r]=rc.from;(st.bag=st.bag||[]).push(rc.p)}else st.plotStock=(st.plotStock||0)+1;return{ok:true,p:rc.p}}
/* ---- a whole group at once (Rob, Dec 22: Build mode's "All"). list = pieces from st.deco, or plots from st.plots. ---- */
/* Which pieces of the group fit when all of it shifts by dc,dr: one true or false each. The group itself is off the farm while
   it is checked; its pieces keep their distances, so they can't be in each other's way. */
function groupFits(list,dc,dr){const st=G.st,deco=st.deco,plots=st.plots,S=new Set(list),ride=o=>o.k==='sprinkler'&&plots.some(p=>S.has(p)&&p.c===o.c&&p.r===o.r);
  st.deco=deco.filter(o=>!S.has(o)&&!ride(o));st.plots=plots.filter(p=>!S.has(p));try{return manyTiles(()=>list.map(x=>tileFree(x.c+dc,x.r+dr,x.k?decoOf(x.k):PLOT_D)))}finally{st.deco=deco;st.plots=plots}}
const inFarm=list=>Array.isArray(list)&&list.length>0&&new Set(list).size===list.length&&(list.every(x=>(G.st.deco||[]).includes(x))||list.every(x=>G.st.plots.includes(x)))&&list.every(x=>x.k===list[0].k);/* one kind only */
/* Shift the group: every piece fits or nothing moves. Free. Everything keeps what it holds, and a plot takes its sprinkler along;
   a sprinkler that lands on a planted plot costs that crop, as when it moves alone. */
function actMoveMany(list,dc,dr){const st=G.st;if(st.tut<99)return{ok:false,why:'locked'};if(!inFarm(list))return{ok:false,why:'unknown'};if(!dc&&!dr)return{ok:false,why:'same'};if(!groupFits(list,dc,dr).every(x=>x))return{ok:false,why:'blocked'};
  const ride=list[0].k?[]:list.map(p=>sprkAt(p.c,p.r)).filter(o=>o);list.concat(ride).forEach(x=>{x.c+=dc;x.r+=dr});return{ok:true,n:list.length,lost:list[0].k==='sprinkler'?list.map(o=>clearPlot(o.c,o.r)).filter(k=>k):[]}}
/* Take the group away, each piece by its own rule (actRemoveDeco, actStorePlot). Plots under a sprinkler stay. The result is the receipt actRestoreMany needs. */
function actRemoveMany(list){const st=G.st;if(st.tut<99)return{ok:false,why:'locked'};if(!inFarm(list))return{ok:false,why:'unknown'};
  if(!list[0].k){const rcs=list.map(p=>actStorePlot(p)).filter(x=>x.ok);return rcs.length?{ok:true,n:rcs.length,plots:rcs.map(x=>x.p),rcs}:{ok:false,why:'sprinkler'}}
  if(!decoOf(list[0].k))return{ok:false,why:'unknown'};/* actRemoveDeco refuses only a locked farm or a piece that is not placed (both checked above), so none can refuse halfway */
  const rcs=list.map(o=>actRemoveDeco(o));return{ok:true,n:rcs.length,rcs}}
/* Undo of actRemoveMany: all of it comes back, or nothing does. */
function actRestoreMany(rc){const st=G.st;if(!rc||!rc.ok||rc.back||!rc.rcs)return{ok:false,why:'none'};
  if(rc.plots){const S=new Set(st.bag);if(!rc.plots.every(p=>S.has(p)))return{ok:false,why:'none'};if(!manyTiles(()=>rc.rcs.every(x=>tileFree(...x.at,PLOT_D))))return{ok:false,why:'blocked'};[...rc.rcs].reverse().forEach(x=>actPlacePlot(...x.at,x.p));rc.back=1;return{ok:true,n:rc.n}}
  const d=rc.rcs[0].d;if(!rc.rcs.every(canBack)||(d.fest&&!((st.festOwn||{})[d.k]>=rc.n)))return{ok:false,why:'none'};if(!manyTiles(()=>rc.rcs.every(backFree)))return{ok:false,why:'blocked'};
  [...rc.rcs].reverse().forEach(putBack);rc.back=1;return{ok:true,n:rc.n}}
/* ---- Leaving Build mode, and Put back (Rob, Dec 23) ---- */
/* The first time something that must be placed again goes into storage, every such piece notes where it stands now: that layout surely fits, so Put back can always return to it. */
function layMark(){const st=G.st;if(st.lay0)return;const b={};bList().forEach(([k,x,y])=>b[k]=[x,y]);st.lay0={b,moved:{...(st.moved||{})}};st.deco.filter(o=>isBuild(decoOf(o.k))||lmBusy(o)).concat(st.plots).forEach(o=>o.at0=[o.c,o.r])}
/* Build mode closes only when everything that must be placed is; what Put back noted is forgotten then. */
function actBuildDone(){const st=G.st,n=mustN();if(n)return{ok:false,why:'waiting',n};if(st.lay0){delete st.lay0;st.deco.concat(st.plots,st.store||[]).forEach(o=>delete o.at0)}if(st.away&&!Object.keys(st.away).length)delete st.away;return{ok:true}}
/* trees and rocks stand where st.moved says, or where they grew (their id tells) */
function natSet(){const m=G.st.moved||{};DECOR.forEach(d=>{if(!d.id)return;[d.x,d.y]=m[d.id]?natXY(d,...m[d.id]):d.id.slice(d.id.indexOf('@')+1).split(',').map(Number)})}
/* the decorations and roads on these tiles go into storage */
const clearWay=(d,c,r)=>G.st.deco.filter(o=>!isBuild(decoOf(o.k))&&!lmBusy(o)&&d.some(([a,b])=>decoOn(o,c+a,r+b))).forEach(lift);
const footOf=d=>{const L=[];for(let i=0;i<(d.rows||1);i++)for(let j=0;j<(d.w||1);j++)if(decoCov(d,0,0,j,-i))L.push([j,-i]);return L};
/* Everything that must be placed goes back: each to the tile it was lifted from, else, when something stands there now, to the nearest free one. If one finds no room, what is
   only decoration makes way, and at the very last everything goes back to where it stood when the first piece was lifted (layMark). So nothing is ever left over.
   Decorations, roads and sprinklers in storage stay there: the player places them when wanted.
   snap = the undo (actLayBack). */
function actPutBack(){const st=G.st,n=mustN();if(!n)return{ok:false,why:'none'};const snap=laySnap();let how='own';
  /* the nearest free tile; once a size finds none, the next of the same size doesn't look again in this round */let full={};const near=(z,c,r,ok)=>{if(full[z])return null;const at=manyTiles(()=>nearTile(c,r,ok));if(!at)full[z]=1;return at};
  const bld=(k,way)=>{const [x,y]=st.away[k],own=bCell(k,x,y);if(way){const t=bTiles(k,x,y),L=[];for(let c=t[0];c<=t[2];c++)for(let r=t[1];r<=t[3];r++)L.push([c,r]);clearWay(L,0,0)}
      const at=bFree(k,x,y)?[x,y]:way?null:(q=>q&&bAt(k,...q))(near(k,...own,(c,r)=>bFree(k,...bAt(k,c,r))));return!!at&&actPlaceBuilding(k,...at).ok},
    piece=(o,way)=>{const d=decoOf(o.k);if(way)clearWay(footOf(d),o.c,o.r);/* a sprinkler never lands on a crop here */const ok=(c,r)=>tileFree(c,r,d)&&!(d.sprk&&(plotAt(c,r)||{}).crop),at=ok(o.c,o.r)?[o.c,o.r]:way?null:near(o.k,o.c,o.r,ok);if(!at)return false;st.store.splice(st.store.indexOf(o),1);[o.c,o.r]=at;delete o.opt;st.deco.push(o);return true},
    plot=(p,way)=>{if(way)clearWay([[0,0]],p.c,p.r);const at=tileFree(p.c,p.r,PLOT_D)?[p.c,p.r]:way?null:near('plot',p.c,p.r,(c,r)=>tileFree(c,r,PLOT_D));return!!at&&actPlacePlot(...at,p).ok},
    size=o=>(decoOf(o.k).w||1)*(decoOf(o.k).rows||1),all=(own,way)=>{full={};const D=(st.store||[]).filter(mustDeco).sort((a,b)=>size(b)-size(a)),can=(L,f,at)=>L.filter(x=>!own||at(x)).forEach(x=>f(x,way));
      /* the big ones first; those whose own tile is free before the others look for one, so nobody takes a place another piece still has */
      can(Object.keys(st.away||{}),bld,k=>bFree(k,...st.away[k]));can(D,piece,o=>tileFree(o.c,o.r,decoOf(o.k)));can([...(st.bag||[])],plot,p=>tileFree(p.c,p.r,PLOT_D))};
  all(1);if(mustN()){how='near';all()}if(mustN()){how='way';all(0,1);if(mustN())all()}
  if(mustN()&&st.lay0){how='back';const L=st.lay0,D=st.deco.concat(st.store||[]).filter(mustDeco),P=st.plots.concat(st.bag||[]),fresh=o=>!o.at0,/* the sprinklers on the farm come off with their plots */S=st.deco.filter(o=>o.k==='sprinkler');
    /* everything off, then down again where it stood; pieces bought since then look for a tile last */
    bList().forEach(([k,x,y])=>{(st.away=st.away||{})[k]=[x,y]});applyBpos();st.deco=st.deco.filter(o=>!mustDeco(o)&&!S.includes(o));st.store=(st.store||[]).filter(o=>!mustDeco(o)).concat(D,S);st.plots=[];st.bag=P;if(Object.keys(L.moved).length)st.moved={...L.moved};else delete st.moved;natSet();
    const bs=Object.keys(L.b).filter(k=>st.away[k]);st.bpos=st.bpos||{};bs.forEach(k=>{delete st.away[k];st.bpos[k]=L.b[k]});applyBpos();/* they fitted together before: no check */
    bs.forEach(k=>{const [a,b,c,d]=bTiles(k,...L.b[k]),F=[];for(let i=a;i<=c;i++)for(let j=b;j<=d;j++)F.push([i,j]);clearWay(F,0,0);bClearNat(k,...L.b[k])});D.concat(P,S).forEach(o=>{if(o.at0)[o.c,o.r]=o.at0});
    D.filter(o=>!fresh(o)).forEach(o=>piece(o,1));P.filter(p=>!fresh(p)).forEach(p=>plot(p,1));all();S.forEach(o=>piece(o));
    /* one bought since then that still has no room may wait in storage */(st.store||[]).filter(mustDeco).forEach(o=>o.opt=1)}
  return{ok:true,n,how,left:mustN(),snap}}
/* ---- one picture of where everything stands, and back to it: the Undo of the big steps ---- */
const laySnap=()=>{const st=G.st,at=L=>(L||[]).map(o=>[o,o.c,o.r,o.opt]);return{deco:at(st.deco),store:at(st.store),plots:at(st.plots),bag:at(st.bag),stock:st.plotStock||0,fest:{...(st.festOwn||{})},away:{...(st.away||{})},bpos:{...(st.bpos||{})},moved:{...(st.moved||{})},cleared:(st.cleared||[]).slice(),nat:DECOR.map(o=>[o,o.x,o.y]),lay0:st.lay0}};
function actLayBack(s){const st=G.st;if(!s||!s.deco||s.used)return{ok:false,why:'none'};const own=L=>L.filter(o=>canStore(decoOf(o.k))),was=new Set(own(s.deco.concat(s.store).map(x=>x[0]))),is=own(st.deco.concat(st.store||[])),wp=new Set(s.plots.concat(s.bag).map(x=>x[0])),ip=st.plots.concat(st.bag||[]);
  /* something was bought or came since: this picture is out of date */if(is.length!==was.size||!is.every(o=>was.has(o))||ip.length+(st.plotStock||0)!==wp.size+s.stock)return{ok:false,why:'none'};
  const L=l=>l.map(([o,c,r,opt])=>{o.c=c;o.r=r;if(opt)o.opt=opt;else delete o.opt;return o}),set=(k,v,on)=>{if(on||st[k])st[k]=v};st.deco=L(s.deco);set('store',L(s.store),s.store.length);st.plots=L(s.plots);set('bag',L(s.bag),s.bag.length);set('plotStock',s.stock,s.stock);
  set('festOwn',{...s.fest},Object.keys(s.fest).length);set('away',{...s.away},Object.keys(s.away).length);set('bpos',{...s.bpos},Object.keys(s.bpos).length);set('moved',{...s.moved},Object.keys(s.moved).length);set('cleared',s.cleared.slice(),s.cleared.length);if(!s.lay0)delete st.lay0;s.used=1;applyBpos();DECOR.length=0;DECOR.push(...s.nat.map(([o,x,y])=>{o.x=x;o.y=y;return o}));return{ok:true}}
/* ---- take away everything of one sort (Rob, Dec 23): buildings (with the farmhouse and the town pieces), farm pieces, decorations, plots, or all of it ---- */
const layType=o=>{const d=decoOf(o.k);return bigPiece(d)||d.lm?'bld':isBuild(d)?'farm':'deco'},
  /* plots take the sprinklers standing on them along */typeOf=t=>{const st=G.st,all=t==='all';return{b:all||t==='bld'?bList().map(x=>x[0]).filter(k=>!BSTAY[k]):[],d:st.deco.filter(o=>all||layType(o)===t||(t==='plot'&&o.k==='sprinkler'&&plotAt(o.c,o.r))),p:all||t==='plot'?st.plots.slice():[]}},
  typeN=t=>{const x=typeOf(t);return x.b.length+(t==='plot'?0:x.d.length)+x.p.length};
function actRemoveType(t){const st=G.st;if(st.tut<99)return{ok:false,why:'locked'};if(!['bld','farm','deco','plot','all'].includes(t))return{ok:false,why:'unknown'};const x=typeOf(t),n=typeN(t);if(!n)return{ok:false,why:'none'};const snap=laySnap();
  if(t!=='deco')layMark();x.d.forEach(lift);x.p.forEach(p=>actStorePlot(p));x.b.forEach(k=>actStoreBuilding(k));return{ok:true,t,n,snap}}
/* Sprinklers water the dry crops around them (SPRK_R tiles each way). Returns the plots watered. (was half of Farm.sprinkle) */
function actSprinkle(tn=now()){const st=G.st,sp=(st.deco||[]).filter(o=>o.k==='sprinkler'),plots=[];if(sp.length)st.plots.forEach(p=>{if(!p.crop||p.w||p.f||plotStage(p,tn)===3)return;const o=sp.find(o=>Math.abs(o.c-p.c)<=SPRK_R&&Math.abs(o.r-p.r)<=SPRK_R);if(!o)return;p.w=true;p.t=tn;o.fx=1;plots.push(p)});
  return plots.length?{ok:true,plots}:{ok:false,why:'none'}}

/* ---- Build-mode producers (were Farm.tapHive / tapFruit / tapComp / tapGH and the buttons in UI.openComp / openGreenhouse /
   openSheepBuy): o is the placed piece in st.deco. ---- */
const placedAs=(o,t)=>{const d=o&&(G.st.deco||[]).includes(o)&&decoOf(o.k);return !!(d&&d[t])};
function actCollectHoney(o){const st=G.st;if(!placedAs(o,'hive'))return{ok:false,why:'unbuilt'};hiveSync();const n=o.h||0;if(n<=0)return{ok:false,why:'none'};
  o.h=0;o.t=now();st.items.honey=(st.items.honey||0)+n;noteMade('honey',n);st.xp+=GOODS.honey.xp*n;qProg('honey',{n});return{ok:true,n,xp:GOODS.honey.xp*n}}
function actPickFruit(o){const st=G.st;if(!placedAs(o,'fruit'))return{ok:false,why:'unbuilt'};if(ftStage(o)!==3)return{ok:false,why:'growing'};const k=decoOf(o.k).fruit;
  st.items[k]=(st.items[k]||0)+FT_N;noteMade(k,FT_N);st.xp+=GOODS[k].xp*FT_N;o.f=now();qProg('fruit',{n:FT_N});return{ok:true,k,n:FT_N,xp:GOODS[k].xp*FT_N}}
/* One tap puts in up to 5 of a crop (less when the bin or the stock runs out); a full bin starts to rot down. */
const COMP_TAP=5;
function actCompostAdd(o,k){const st=G.st;if(!placedAs(o,'comp'))return{ok:false,why:'unbuilt'};if(!CROPS[k])return{ok:false,why:'unknown'};if((o.cm||0)>=COMP_NEED)return{ok:false,why:'full'};if(!((st.items[k]||0)>0))return{ok:false,why:'none'};
  return{ok:true,k,n:compAdd(o,k,COMP_TAP)}}
function actCompostSpread(o){if(!placedAs(o,'comp'))return{ok:false,why:'unbuilt'};if(!compReady(o))return{ok:false,why:'unready'};const n=compSpread(o);return n?{ok:true,n}:{ok:false,why:'none'}}
/* Plant exotic k in the first empty bed; the seed is paid for here (no seed stock). */
function actGhPlant(o,k){const st=G.st;if(!placedAs(o,'gh'))return{ok:false,why:'unbuilt'};if(!EXO[k])return{ok:false,why:'unknown'};if(o.s&&!o.s.some(x=>!x))return{ok:false,why:'full'};if(st.gold<EXO[k].seed)return{ok:false,why:'gold'};
  o.s=o.s||Array(GH_SLOTS).fill(null);const spent=EXO[k].seed;st.gold-=spent;o.s[o.s.findIndex(x=>!x)]={k,t:now(),m:ghUp(o).mul};madeLast('greenhouse',k);save();return{ok:true,k,spent}}
/* Every ripe bed: got = [[crop, n], ...]. */
function actGhCollect(o){if(!placedAs(o,'gh'))return{ok:false,why:'unbuilt'};if(!ghReady(o))return{ok:false,why:'none'};return{ok:true,got:ghCollect(o)}}
/* ---- cancel one batch (Rob, Dec 23) ----
   k = the building, or 'sheep' for the sheep in the Barn. What one batch of item i cost: needs = [[item, n], ...], gold = the Greenhouse seed. null = no such recipe.
   e, o = one running batch (its end, its building): a batch from before a recipe changed remembers what it was paid with (p, see tailorMigrate) */
function batchCost(k,i,e,o){const old=e&&o&&(o.q||[]).find(x=>x.k===i&&x.t===e&&x.p);if(old)return{needs:Object.entries(old.p),gold:0};if(k==='greenhouse')return EXO[i]?{needs:[],gold:EXO[i].seed}:null;
  const n=k==='mill'?{wheat:FLOUR_WHEAT}:k==='coop'?{wheat:HEN_FEED}:k==='barn'?{wheat:BARN_FEED}:k==='sheep'?{wheat:SHEEP_FEED}:((k==='kitch'?RECIPES:wsR({k}))[i]||{}).need;return n?{needs:Object.entries(n),gold:0}:null}
/* Stops the batch that ends at e (at = which animal or bed; o = the Bakery, Creamery, Loom, Tailor or Greenhouse) and gives back all it cost. A batch that is done stays to be collected.
   Queued batches run one after another, so those behind it move up by the time it still had to run; nothing gets shorter than its own time */
function actProdCancel(k,e,o,at){const st=G.st,tn=now(),bk=k==='sheep'?'barn':k,D=BDEF[bk]?st[bk]:o,no=why=>({ok:false,why});let i,set;
  if(BDEF[bk]){if(!D||!D.built)return no('unbuilt');if(bAway(bk))return no('stored')}else if(!o||o.k!==k||!(placedAs(o,'gh')||placedAs(o,'loom')))return no('unbuilt');
  if(!(e>tn))return no('done');
  const pen={coop:'hens',barn:'cows',sheep:'sheep'}[k];
  if(pen){if((D[pen]||[])[at]!==e)return no('none');set=()=>{D[pen][at]=0}}
  else if(k==='greenhouse'){const x=(o.s||[])[at];if(!x||x.t+ghMs(x.k,x.m)!==e)return no('none');i=x.k;set=()=>{o.s[at]=null}}
  else{const q=D.q||[],f=k==='kitch'?'e':'t',end=x=>k==='mill'?x:x[f],n=q.findIndex(x=>end(x)===e),x=q[n];if(n<0)return no('none');i=k==='mill'?'flour':k==='kitch'?x.r:x.k;
    set=()=>{const cut=e-Math.max(tn,n?end(q[n-1]):0),next=!n||end(q[n-1])<=tn;q.splice(n,1);for(let j=n;j<q.length;j++){if(k==='mill')q[j]-=cut;else{q[j][f]-=cut;if(q[j].s!=null)q[j].s-=cut}}
      /* the quick first batch was not used up */if(k==='bakery'&&i==='bread'&&x.s!=null&&x.t-x.s===BAKE_FIRST_MS)delete o.f1;
      if(k==='mill'&&next){if(D.first0===FLOUR_FIRST_MS)D.first=true;/* the length of the batch now in the Mill, for its bar */D.first0=q.length?q[n]-tn:millMs()}}}
  const c=batchCost(k,i,e,o);if(!c)return no('none');set();c.needs.forEach(([g,n])=>st.items[g]=(st.items[g]||0)+n);st.gold+=c.gold;return{ok:true,k,item:i,needs:c.needs,gold:c.gold}}
/* ---- the Book (Rob, Dec 23): every production building on one page. Everything here is read from the buildings' own rules, so a change to a
   recipe, a time or a feed cost needs no change in the Book. ---- */
const PRODS=['mill','coop','barn','kitch','bakery','creamery','loom','tailor','greenhouse','beehive','fruit'];
const prodObjs=k=>(G.st.deco||[]).filter(o=>k==='fruit'?decoOf(o.k).fruit:o.k===k),
  prodStored=k=>(G.st.store||[]).some(o=>k==='fruit'?decoOf(o.k).fruit:o.k===k);
/* what building k is doing, or null when the player has none: jobs = [[item, end time, how many it gives (none = 1)]], soonest first; done = [[item, how many]]; again = what Make again
   makes and whether it can right now; away = it is in storage */
function prodState(k){const st=G.st,tn=now(),jobs=[],done={},add=(i,n)=>{if(n>0)done[i]=(done[i]||0)+n},wheat=st.items.wheat||0;let again=null,away=false;
  if(BDEF[k]){if(!st[k]||!st[k].built)return null;away=bAway(k);
    if(k==='mill'){millSync();st.mill.q.forEach(e=>jobs.push(['flour',e,FLOUR_N]));add('flour',st.mill.out);again={k:'flour',ok:st.mill.q.length<millSlots()&&wheat>=FLOUR_WHEAT}}
    else if(k==='coop'){coopSync();st.coop.hens.forEach(t=>{if(t>0)jobs.push(['egg',t,PEN_YIELD])});add('egg',st.coop.out);again={k:'egg',ok:coopHungry()>0&&wheat>=HEN_FEED}}
    else if(k==='barn'){barnSync();const b=st.barn,cow=b.cows.includes(0),sh=(b.sheep||[]).includes(0);b.cows.forEach(t=>{if(t>0)jobs.push(['milk',t,PEN_YIELD])});(b.sheep||[]).forEach(t=>{if(t>0)jobs.push(['wool',t,WOOL_N])});add('milk',b.out);add('wool',b.wool||0);
      const c=cow&&wheat>=BARN_FEED,s=sh&&wheat>=SHEEP_FEED;again={k:!c&&(s||(sh&&!cow))?'wool':'milk',ok:c||s}}
    else{kitchSync();const q=st.kitch.q,o=st.kitch.out;q.forEach(x=>jobs.push([x.r,x.e]));RK().forEach(r=>add(r,o[r]||0));const r=(st.last||{}).kitch||(q.length?q[q.length-1].r:null);if(r)again={k:r,ok:kitchShown(r)&&kitchCan(r)}}}
  else{const L=prodObjs(k),o=L[0];if(!o){if(!prodStored(k))return null;away=true}
    else if(k==='beehive'){hiveSync();L.forEach(h=>{add('honey',h.h||0);if((h.h||0)<HIVE_CAP)jobs.push(['honey',h.t+hiveMs(h)])})}
    else if(k==='fruit')L.forEach(t=>{const f=decoOf(t.k).fruit;if(ftStage(t)===3)add(f,FT_N);else jobs.push([f,Math.max(t.f,t.p+FT_FULL)+FT_MS])});
    else if(k==='greenhouse'){const s=o.s||[];s.forEach(x=>{if(!x)return;if(ghIsReady(x))add(x.k,1);else jobs.push([x.k,x.t+ghMs(x.k,x.m)])});const x=s.filter(Boolean).pop(),r=(st.last||{}).greenhouse||(x&&x.k);if(r)again={k:r,ok:(!o.s||s.some(x=>!x))&&st.gold>=EXO[r].seed}}
    else{const q=o.q||[];q.forEach(x=>{if(x.t<=tn)add(x.k,1);else jobs.push([x.k,x.t])});const r=(st.last||{})[k]||(q.length?q[q.length-1].k:null);if(r)again={k:r,ok:wsCan(o,r)}}}
  return{k,away,jobs:jobs.sort((a,b)=>a[1]-b[1]),done:Object.entries(done),again}}
/* is anything ready to collect in building k? The same answer as prodState's done, but only looks: it moves nothing into the building's output (the farm's own check does, with its pop) */
function prodReady(k){const st=G.st,tn=now(),up=t=>t>0&&t<=tn;
  if(BDEF[k]){const b=st[k];if(!b||!b.built||bAway(k))return false;
    if(k==='mill')return b.out>0||b.q.some(up);if(k==='coop')return b.out>0||b.hens.some(up);
    if(k==='barn')return b.out>0||b.wool>0||b.cows.some(up)||(b.sheep||[]).some(up);return RK().some(r=>b.out[r]>0)||b.q.some(x=>up(x.e))}
  return prodObjs(k).some(o=>k==='beehive'?o.h>0||(o.h!=null&&tn-o.t>=hiveMs(o)):k==='fruit'?ftStage(o)===3:k==='greenhouse'?(o.s||[]).some(ghIsReady):(o.q||[]).some(x=>x.t<=tn))}
/* Collect everything that is ready in building k, through its own collect rule (compost is spread, not collected). got = [[item, n], ...] */
function actProdCollect(k){const s=PRODS.includes(k)?prodState(k):null;if(!s)return{ok:false,why:'unbuilt'};if(s.away)return{ok:false,why:'stored'};if(!s.done.length)return{ok:false,why:'none'};
  const got={},add=(i,n)=>{if(n>0)got[i]=(got[i]||0)+n},L=prodObjs(k);
  if(k==='mill')add('flour',actCollectFlour().n);else if(k==='coop')add('egg',actCollectEggs().n);else if(k==='barn'){const r=actCollectMilk();add('milk',r.milk);add('wool',r.wool)}else if(k==='kitch')actCollectKitchen().got.forEach(([i,n])=>add(i,n));
  else if(k==='beehive')L.forEach(o=>add('honey',actCollectHoney(o).n));else if(k==='fruit')L.forEach(o=>{const r=actPickFruit(o);add(r.k,r.n)});else if(k==='greenhouse')actGhCollect(L[0]).got.forEach(([i,n])=>add(i,n));else actWsCollect(L[0]).got.forEach(i=>add(i,1));
  return{ok:true,k,got:Object.entries(got)}}
/* Make again: one more batch of the last recipe, through the same rule as the button in the building's own menu. The Coop and the Barn feed whoever is hungry */
function actRedo(k){const s=PRODS.includes(k)?prodState(k):null;if(!s)return{ok:false,why:'unbuilt'};if(s.away)return{ok:false,why:'stored'};if(!s.again)return{ok:false,why:'none'};if(!s.again.ok)return{ok:false,why:'cant'};
  const i=s.again.k,o=prodObjs(k)[0],r=k==='mill'?actBake():k==='coop'?actFeedCoop():k==='barn'?actFeedBarn():k==='kitch'?actCook(i):k==='greenhouse'?actGhPlant(o,i):actWsMake(o,i);return r.ok?{ok:true,k,item:i,n:r.n||1,spent:r.spent||0}:{ok:false,why:r.why}}
/* Make again and Restart all do the most they can (Rob, Dec 23): round after round one batch in each of these buildings, so a shared ingredient is split fairly, until
   nothing more starts. Returns what each batch gave back (actRedo). */
const redoMax=ks=>{const L=[];for(let n=-1;n<L.length;){n=L.length;ks.forEach(k=>{const r=actRedo(k);if(r.ok)L.push(r)})}return L};
/* the gold redoMax over every building would spend right now. Only the Greenhouse costs gold: a seed for each free bed, as far as the gold goes */
function redoGold(){const s=prodState('greenhouse');if(!s||s.away||!s.again||!s.again.ok)return 0;const o=prodObjs('greenhouse')[0],c=EXO[s.again.k].seed;return c*Math.min(o.s?o.s.filter(x=>!x).length:GH_SLOTS,Math.floor(G.st.gold/c))}
/* The sheep for the Dairy Barn, once: as many as its level holds. */
function actBuySheep(){const st=G.st,b=st.barn,cs=SHEEP_COST;if(!b||!b.built)return{ok:false,why:'unbuilt'};if(st.level<SHEEP_UNLOCK)return{ok:false,why:'level'};if(b.sheep)return{ok:false,why:'has'};
  if(st.lum.planks<cs.planks||st.nails<cs.nails||st.gold<cs.gold)return{ok:false,why:'cost'};st.lum.planks-=cs.planks;st.nails-=cs.nails;st.gold-=cs.gold;b.sheep=[];flockFill(b);b.wool=0;return{ok:true,n:b.sheep.length}}

/* ---- building upgrades (were the openUp callbacks: pay(nx) then lv+1; coop/barn also gain a hungry hen, cow or sheep) ---- */
const UPG={mill:{t:MILL_UP,s:()=>G.st.mill},kitch:{t:KITCH_UP,s:()=>G.st.kitch},
  coop:{t:COOP_UP,s:()=>G.st.coop,grow:(x,nx)=>{while(x.hens.length<nx.hens)x.hens.push(0)}},
  barn:{t:BARN_UP,s:()=>G.st.barn,grow:(x,nx)=>{while(x.cows.length<nx.cows)x.cows.push(0);if(x.sheep)flockFill(x)}}};
/* k = mill | coop | barn | kitch, or 'deco' with o = a placed Loom / Creamery / Greenhouse (only those have upgrade tables:
   any other placed decor is refused). */
function actUpgrade(k,o){const st=G.st;let x,T_;
  if(k==='deco'){if(!o||!(st.deco||[]).includes(o))return{ok:false,why:'unbuilt'};const d=decoOf(o.k);if(!d||!(d.loom||d.gh||d.up)||o.k==='tailor'/* it follows the Loom */||d.pack&&!d.up)return{ok:false,why:'unknown'};x=o;T_=d.up||(d.gh?GH_UP:WS_UP)}
  else{const u=UPG[k];if(!u)return{ok:false,why:'unknown'};x=u.s();T_=u.t;if(!x||!x.built)return{ok:false,why:'unbuilt'}}
  const lv=x.lv||0,nx=T_[lv+1];if(!nx)return{ok:false,why:'max'};if(!canPay(nx))return{ok:false,why:st.level<(nx.lvl||0)?'level':'cost'};
  pay(nx);x.lv=lv+1;if(UPG[k]&&UPG[k].grow)UPG[k].grow(x,nx);if(k==='deco'&&decoOf(x.k).grow)decoOf(x.k).grow(x,nx);return{ok:true,lv:lv+1,gold:nx.gold||0,planks:nx.planks||0,nails:nx.nails||0}}
/* Farmhouse tier (was the state half of UI.upgradeHome): goals + planks + nails, then the tier's gold and XP. */
function actUpgradeHome(){const st=G.st,nx=homeNext();if(!nx)return{ok:false,why:'max'};if(!homeReady())return{ok:false,why:'goals'};
  st.lum.planks-=nx.pl||0;st.nails-=nx.nl||0;st.home=st.home||{tier:0};st.home.tier++;st.gold+=nx.gold;st.xp+=nx.xp;return{ok:true,tier:st.home.tier,gold:nx.gold,xp:nx.xp,planks:nx.pl||0,nails:nx.nl||0}}

/* ---- Blacksmith (was UI.buyNailGold / UI.upgradeTool) ---- */
function actBuyNail(){const st=G.st;if(st.level<SMITH_UNLOCK)return{ok:false,why:'level'};const n=st.shop.day!==dayKey()?0:st.smith.bought;if(n>=NAIL_DAY)return{ok:false,why:'today'};const cost=NAIL_PRICES[n];if(st.gold<cost)return{ok:false,why:'gold'};shopDaily();
  st.gold-=cost;st.nails++;st.smith.bought++;return{ok:true,gold:cost}}
/* A paid pouch of nails, at most POUCH_WEEK a week, and only once the day's forged nails (gold) are all bought: paying never comes before playing. */
const pouchNo=()=>{const st=G.st;return st.level<SMITH_UNLOCK?'level':pouchesLeft()<=0?'week':st.shop.day!==dayKey()||st.smith.bought<NAIL_DAY?'forged':null};/* why no pouch can be bought now; null = it can */
function actBuyPouch(){const st=G.st,why=pouchNo();if(why)return{ok:false,why};const left=pouchesLeft();
  st.shop.pw={wk:weekKey(),n:POUCH_WEEK-left+1};st.nails+=PRODUCTS.nails.n;return{ok:true,n:PRODUCTS.nails.n}}
/* A pouch Apple has already taken the money for (receipt tx): always given, even when the week turned over meanwhile, and once per receipt. pouchNo() is asked before paying. */
function actPaidPouch(tx){const st=G.st,s=st.shop,had=s.tx||[],wk=weekKey();if(!tx||had.includes(tx))return{ok:false,why:'had'};
  s.tx=had.concat(tx).slice(-20);s.pw={wk,n:Math.min(POUCH_WEEK,(s.pw&&s.pw.wk===wk?s.pw.n:0)+1)};st.nails+=PRODUCTS.nails.n;return{ok:true,n:PRODUCTS.nails.n}}
/* The nail for watching an ad, once a day. */
function actNailAd(){const st=G.st;if(st.level<SMITH_UNLOCK)return{ok:false,why:'level'};if(!nailAdLeft())return{ok:false,why:'today'};st.shop.nailAd=dayKey();st.nails+=NAIL_AD;return{ok:true,n:NAIL_AD}}
function actUpgradeTool(k){const st=G.st;if(st.level<SMITH_UNLOCK)return{ok:false,why:'level'};if(!TOOLS_UP[k])return{ok:false,why:'unknown'};const lv=toolLv(k),nx=TOOL_COST[lv];if(!nx)return{ok:false,why:'max'};
  if(st.gold<nx.gold||st.lum.planks<nx.planks||st.nails<nx.nails)return{ok:false,why:'cost'};st.gold-=nx.gold;st.lum.planks-=nx.planks;st.nails-=nx.nails;st.smith.tools[k]=lv+1;return{ok:true,lv:lv+1,gold:nx.gold,planks:nx.planks,nails:nx.nails}}

/* ---- daily quests, achievements, daily gift (were the Claim buttons in openQuests / openAch / openLogin) ---- */
/* Opening the quest board (UI.openQuests): rolls today's board if the day changed. Claims refuse a stale board ('stale')
   instead of rolling one, so a refused claim changes nothing. */
const questOpen=()=>{const q=G.st.quest;return !!(q&&q.day===dayKey()&&q.list.length)};
function actOpenQuests(){const st=G.st;if(st.tut<99||st.level<QUEST_UNLOCK)return{ok:false,why:'locked'};const q=questDaily();return{ok:true,day:q.day,n:q.list.length}}
function actClaimQuest(i){const st=G.st;if(st.tut<99||st.level<QUEST_UNLOCK)return{ok:false,why:'locked'};if(!questOpen())return{ok:false,why:'stale'};const q=st.quest,x=q.list[i];if(!x)return{ok:false,why:'none'};if(x.claimed)return{ok:false,why:'claimed'};if(x.p<x.n)return{ok:false,why:'unfinished'};
  const R=qReward();x.claimed=true;x.paid={gold:R.gold,xp:R.xp};st.gold+=R.gold;st.xp+=R.xp;return{ok:true,id:x.id,gold:R.gold,xp:R.xp}}
function actClaimQuestChest(){const st=G.st;if(st.tut<99||st.level<QUEST_UNLOCK)return{ok:false,why:'locked'};if(!questOpen())return{ok:false,why:'stale'};const q=st.quest;if(q.chest)return{ok:false,why:'claimed'};if(!q.list.every(x=>x.claimed))return{ok:false,why:'unfinished'};
  const C=qChest();q.chest=true;q.paid={gold:C.gold,xp:C.xp};st.gold+=C.gold;st.xp+=C.xp;return{ok:true,gold:C.gold,xp:C.xp}}
/* One finished achievement tier (the oldest unclaimed). */
function actClaimAch(id){const st=G.st,a=ACH.find(x=>x.id===id);if(!a)return{ok:false,why:'unknown'};if(st.tut<99)return{ok:false,why:'locked'};const cl=(st.achC||{})[id]||0;if(cl>=achTier(a))return{ok:false,why:'none'};
  const g=ACH_GOLD[cl];st.achC=st.achC||{};st.achC[id]=cl+1;st.gold+=g;return{ok:true,id,tier:cl+1,gold:g}}
function actClaimAllAch(){const st=G.st;if(st.tut<99)return{ok:false,why:'locked'};if(!ACH.some(a=>((st.achC||{})[a.id]||0)<achTier(a)))return{ok:false,why:'none'};st.achC=st.achC||{};let g=0,n=0;ACH.forEach(a=>{const t=achTier(a);while((st.achC[a.id]||0)<t){g+=ACH_GOLD[st.achC[a.id]||0];st.achC[a.id]=(st.achC[a.id]||0)+1;n++}});if(!g)return{ok:false,why:'none'};st.gold+=g;return{ok:true,gold:g,n}}
function actClaimLogin(){if(!loginReady())return{ok:false,why:G.st.tut<99||G.st.level<LOGIN_UNLOCK?'locked':'today'};const lg=loginSt(),gift=loginGift(lg.n%7);giveLogin(gift);lg.last=dayKey();lg.n++;return{ok:true,day:lg.n,gift,gold:gift.gold||0,xp:gift.xp||0}}

/* ---- Phase 3A (simulator, Dec 20): Fish Monger boosts, journal claims, the Town Board, Mabel's shop and the wishing well ----
   Location-independent on purpose (Rob, Dec 20): nothing here knows where the board, the shop or the well stand, so these
   rules kept working when the town moved onto the farm (Dec 22). Moved from FishUI.buyBoost, the journal's Claim
   button and the town's board, shop and well with behaviour unchanged, except that the well now rolls on grand()
   (same chances; it used Math.random). The wishing fountain's build is still in its panel (09_town.js). */
/* The town pieces are there after the tutorial from TOWN_UNLOCK, or on a farm that already used the town. */
const townOpen=()=>{const st=G.st;return st.tut>=99&&(st.level>=TOWN_UNLOCK||!!(st.town&&st.town.day))};
/* Buy the next rank of a Fish Monger boost with tokens (today's deal is 20% off; fishDaily sets it when the pond opens). */
function actBuyBoost(k){const st=G.st,f=st.fish;if(st.level<FISH_UNLOCK)return{ok:false,why:'locked'};if(!BOOSTS[k])return{ok:false,why:'unknown'};const c=boostCost(k);if(c==null)return{ok:false,why:'max'};if(f.tok<c)return{ok:false,why:'tokens'};
  f.tok-=c;f.boost[k]++;return{ok:true,k,rank:f.boost[k],tok:c}}
/* The stocked farm pond. st.pondFish = {unlocked: {kind: true}, displayMode: 'auto' | 'custom', selected: [kinds]}, made with the first fish bought. */
const pondSt=()=>{const p=G.st.pondFish||{};return{unlocked:p.unlocked||{},displayMode:p.displayMode==='custom'?'custom':'auto',selected:p.selected||[]}},pondOwn=()=>{const u=pondSt().unlocked;return Object.keys(FISH).filter(k=>u[k])},pondCost=k=>POND_COST[FISH[k].r];
/* The kinds that swim right now, never more than POND_MAX. Auto: Legendaries first, the others take turns (so would Legendaries, if there were ever too many) */
function pondShown(t=now()){const p=pondSt(),own=pondOwn();if(p.displayMode==='custom')return p.selected.filter(k=>own.includes(k)).slice(0,POND_MAX);if(own.length<=POND_MAX)return own;
  const i=Math.floor(t/POND_TURN),turn=(L,n)=>n>=L.length?L:Array.from({length:n},(_,j)=>L[(i+j)%L.length]),top=turn(own.filter(k=>FISH[k].r===3),POND_MAX);return top.concat(turn(own.filter(k=>FISH[k].r<3),POND_MAX-top.length))}
/* Stock one kind, for good. The fish in the bucket stay. With "Pick fish" on, it joins the picked ones if there is room. */
function actStockFish(k){const st=G.st,f=st.fish;if(st.level<FISH_UNLOCK)return{ok:false,why:'locked'};if(!Object.keys(FISH).includes(k))return{ok:false,why:'unknown'};if(!(f.log[k]>0))return{ok:false,why:'uncaught'};if(pondSt().unlocked[k])return{ok:false,why:'owned'};
  const c=pondCost(k);if(f.tok<c)return{ok:false,why:'tokens'};const p=st.pondFish=pondSt();f.tok-=c;p.unlocked[k]=true;if(p.displayMode==='custom'&&p.selected.length<POND_MAX)p.selected.push(k);return{ok:true,k,tok:c}}
/* Who picks the fish: 'auto' or the player ('custom'). The first time, the player's picks start as the fish that swim now. */
function actPondMode(m){if(m!=='auto'&&m!=='custom')return{ok:false,why:'unknown'};if(!pondOwn().length)return{ok:false,why:'none'};if(pondSt().displayMode===m)return{ok:false,why:'same'};const sh=pondShown(),p=G.st.pondFish=pondSt();if(m==='custom'&&!p.selected.length)p.selected=sh;p.displayMode=m;return{ok:true}}
/* Show or hide one stocked kind ('custom' only) */
function actPondPick(k,on){const p=pondSt(),has=p.selected.includes(k);if(p.displayMode!=='custom')return{ok:false,why:'auto'};if(!pondOwn().includes(k))return{ok:false,why:'unowned'};if(has===!!on)return{ok:false,why:'same'};if(on&&p.selected.length>=POND_MAX)return{ok:false,why:'full'};
  G.st.pondFish=p;p.selected=on?p.selected.concat(k):p.selected.filter(x=>x!==k);return{ok:true,n:p.selected.length}}
/* One more mounted fish of a kind already caught: it waits in Build mode with the other prizes (festOwn). The fish in the bucket stay. */
const mountCost=k=>MOUNT_COST[FISH[k].r],mountN=k=>((G.st.festOwn||{})['mount_'+k]||0)+G.st.deco.filter(o=>o.k==='mount_'+k).length;
function actBuyMount(k){const st=G.st,f=st.fish;if(st.level<FISH_UNLOCK)return{ok:false,why:'locked'};if(!Object.keys(FISH).includes(k))return{ok:false,why:'unknown'};if(!(f.log[k]>0))return{ok:false,why:'uncaught'};
  const c=mountCost(k),id='mount_'+k;if(f.tok<c)return{ok:false,why:'tokens'};f.tok-=c;st.festOwn=st.festOwn||{};st.festOwn[id]=(st.festOwn[id]||0)+1;return{ok:true,k:id,tok:c}}
/* Buy a Tackle Box look, for good; it is put on right away. Looks only: no rule reads st.tackle. */
const tackleOwn=k=>!!(G.st.tackle&&G.st.tackle.own[k]);
function actBuyTackle(k){const st=G.st,f=st.fish;if(st.level<FISH_UNLOCK)return{ok:false,why:'locked'};if(!Object.keys(TACKLE).includes(k))return{ok:false,why:'unknown'};if(tackleOwn(k))return{ok:false,why:'owned'};
  const c=TACKLE[k].cost;if(f.tok<c)return{ok:false,why:'tokens'};f.tok-=c;const t=st.tackle=st.tackle||{own:{},on:{}};t.own[k]=true;t.on[k.split('_')[0]]=k;return{ok:true,k,tok:c}}
/* Put an owned look on, or take it off (on = false: back to the plain one) */
function actWearTackle(k,on){if(!Object.keys(TACKLE).includes(k))return{ok:false,why:'unknown'};if(!tackleOwn(k))return{ok:false,why:'unowned'};const s=k.split('_')[0],O=G.st.tackle.on;if((O[s]===k)===!!on)return{ok:false,why:'same'};if(on)O[s]=k;else delete O[s];return{ok:true,k}}
/* Claim a species' journal tiers: its bonus only counts once claimed (jb). */
function actClaimJournal(k){if(!JOURNAL[k]||!FISH[k])return{ok:false,why:'unknown'};if(!jCan(k))return{ok:false,why:'nothing'};const f=G.st.fish,c=jcSt();c[k]=jTier(k);if(f.jHint===1)f.jHint=2;return{ok:true,k,tier:c[k]}}
/* Greet Mayor Maple: she moves in and her house goes up. */
/* ---- the Old Grange Hall (HALL in 03_state.js) ---- */
/* the ruin and its crate turn up after the first jam (Rob, Dec 20) */
function actHallReveal(){const st=G.st;if(st.hall)return{ok:false,why:'done'};if(!townOpen()||!madeOnce('jam'))return{ok:false,why:'locked'};st.hall={cur:0,g:0,it:{},end:0,done:{}};spotsSettle();return{ok:true}}
/* Give n of a good, or n gold (k 'gold'), to the open room. What is given stays given; when nothing is missing the building starts. */
function actHallGive(k,n){const st=G.st,h=st.hall,R=hallRoom();if(!R)return{ok:false,why:h?'done':'locked'};if(h.end)return{ok:false,why:'busy'};const left=hallNeed(k)-hallGot(k),gold=k==='gold';if(left<=0)return{ok:false,why:'full'};
  if(!Number.isInteger(n)||n<1||n>left||n>(gold?st.gold:st.items[k]||0))return{ok:false,why:'short'};if(gold){st.gold-=n;h.g+=n}else{st.items[k]-=n;h.it[k]=(h.it[k]||0)+n}
  const full=['gold',...Object.keys(R.goods)].every(x=>hallGot(x)>=hallNeed(x));if(full)h.end=now()+R.days*864e5;return{ok:true,k,n,full}}
/* The building is over: the room opens with its perk and thank-you, and the next one can be restored. */
function actHallOpen(){const st=G.st,h=st.hall,R=hallRoom();if(!R)return{ok:false,why:h?'done':'locked'};if(!hallReady())return{ok:false,why:'wait'};h.done[R.id]=1;Object.assign(h,{cur:h.cur+1,g:0,it:{},end:0});st.lum.planks+=HALL_THANKS.planks;st.nails+=HALL_THANKS.nails;
  const whole=hallWhole();if(whole){h.fest=now()+HALL_FEST;h.claimed=1;st.festOwn=st.festOwn||{};st.festOwn[HALL_GIFT]=(st.festOwn[HALL_GIFT]||0)+1}return{ok:true,room:R.id,whole}}
/* ---- the weekly Harvest Drive (DRIVE in 03_state.js) ---- */
/* Pay tier i, which must be this week's next one. */
function actDriveGive(i){const st=G.st;if(!driveOpen())return{ok:false,why:'locked'};const d=driveSt(),R=DRIVE[i];if(!R||i!==d.n)return{ok:false,why:'order'};if(st.gold<R.gold)return{ok:false,why:'gold'};
  st.gold-=R.gold;st.hall.drive={wk:weekKey(),n:i+1,tok:d.tok+R.tok,dtok:d.dtok};return{ok:true,tok:R.tok,full:i+1===DRIVE.length}}
/* One decor-only token, once all of this week's tiers are paid. */
function actDriveExtra(){const st=G.st;if(!driveOpen())return{ok:false,why:'locked'};if(driveSt().n<DRIVE.length)return{ok:false,why:'order'};if(st.gold<DRIVE_EXTRA)return{ok:false,why:'gold'};st.gold-=DRIVE_EXTRA;st.hall.drive.dtok++;return{ok:true}}
/* Spend tokens: 'nails' or 'planks' for a tier token, or a Drive decor piece, which takes the decor-only tokens first. */
function actDriveBuy(k){const st=G.st;if(!driveOpen())return{ok:false,why:'locked'};const mat=Object.hasOwn(DRIVE_MAT,k),cost=mat?1:Object.hasOwn(DRIVE_DECO,k)?DRIVE_DECO[k]:0;if(!cost)return{ok:false,why:'unknown'};
  const d=driveSt();if(d.tok+(mat?0:d.dtok)<cost)return{ok:false,why:'tokens'};const dt=mat?0:Math.min(cost,d.dtok),D=st.hall.drive;D.dtok-=dt;D.tok-=cost-dt;
  if(k==='nails')st.nails+=DRIVE_MAT.nails;else if(k==='planks')st.lum.planks+=DRIVE_MAT.planks;else{st.festOwn=st.festOwn||{};st.festOwn[k]=(st.festOwn[k]||0)+1}return{ok:true,k,cost,dtok:dt}}
/* Bruno's cafe buys up to CAFE_SPEC_MAX of one cooked good a day at double price. */
function actCafeSell(){const st=G.st;if(!st.hall||!st.hall.done.bruno)return{ok:false,why:'locked'};const k=cafeSpec(),left=cafeLeft(),n=Math.min(left,st.items[k]||0);if(left<=0)return{ok:false,why:'today'};if(n<1)return{ok:false,why:'none'};
  const t=townSt(),gold=n*Math.round(GOODS[k].sell*CAFE_SPEC);t.cafeN=CAFE_SPEC_MAX-left+n;t.cafeDay=dayKey();st.items[k]-=n;st.gold+=gold;return{ok:true,k,n,gold}}
/* ---- town landmarks (LANDMARKS in 03_state.js). Placing the site (actPlaceDeco) starts one. ---- */
/* Give n of k ('gold', 'planks', 'nails' or a good) to the landmark being built. What is given stays given; when nothing is missing the building starts. */
function actLandmarkGive(k,n){const st=G.st,m=st.landmark,L=lmCur();if(!L)return{ok:false,why:'locked'};if(m.end)return{ok:false,why:'busy'};if(!Object.hasOwn(m.need,k))return{ok:false,why:'unknown'};if(!lmStands(L.id))return{ok:false,why:'unplaced'};
  const left=lmNeed(k)-lmGot(k);if(left<=0)return{ok:false,why:'full'};if(!Number.isInteger(n)||n<1||n>left||n>lmHas(k))return{ok:false,why:'short'};
  if(k==='gold')st.gold-=n;else if(k==='planks')st.lum.planks-=n;else if(k==='nails')st.nails-=n;else st.items[k]-=n;m.g[k]=lmGot(k)+n;
  const full=Object.keys(m.need).every(x=>lmGot(x)>=lmNeed(x));if(full)m.end=now()+L.days*864e5;return{ok:true,id:L.id,k,n,full}}
/* The player has seen the finished landmark: it counts as done, and the week of rest starts now. */
function actLandmarkDone(){const st=G.st,m=st.landmark,L=lmCur();if(!L)return{ok:false,why:'none'};if(lmStage()!=='ready')return{ok:false,why:'wait'};m.done[L.id]=m.since=now();Object.assign(m,{id:null,need:null,g:{},end:0});return{ok:true,id:L.id}}
/* The Mayor has told about the one on offer: she says it once. */
function actLandmarkTold(){const st=G.st;if(!lmNews())return{ok:false,why:'none'};st.landmark={id:null,need:null,g:{},end:0,done:{},...st.landmark,told:lmNext().id};return{ok:true,id:st.landmark.told}}
/* the landmark on offer is remembered the first time, so that it stays available whatever the game adds later */
function actLandmarkOpen(){const st=G.st,L=lmOffer();if(!L||lmSt().open===L.id)return{ok:false,why:'none'};st.landmark={id:null,need:null,g:{},end:0,done:{},...st.landmark,open:L.id};return{ok:true,id:L.id}}
function actMeetMayor(){if(!townOpen())return{ok:false,why:'locked'};if(mayorMet())return{ok:false,why:'done'};const first=!mayorHome();G.st.mayor={met:1};return{ok:true,first}}
/* Give what you have toward today's Town Board request; finishing it pays gold, XP and planks (one request a day, two once the Grange Hall is whole). */
function actBoardGive(){if(!townOpen())return{ok:false,why:'locked'};const st=G.st,b=boardSt();if(b.done)return{ok:false,why:'done'};const n=Math.min(st.items[b.k]||0,b.n-b.got);if(!n)return{ok:false,why:'none'};
  const R=boardPay(b);st.items[b.k]-=n;b.got+=n;if(b.got<b.n)return{ok:true,k:b.k,n,done:false};b.done=1;if(hallWhole()&&b.day!==dayKey())b.no=0;b.day=dayKey();st.gold+=R.gold;st.xp+=R.xp;st.lum.planks+=R.planks;return{ok:true,k:b.k,n,done:true,gold:R.gold,xp:R.xp,planks:R.planks}}
/* Buy one of today's shop offers (townStock ids: seed_<crop>, bait, scale), once a day each. */
function actTownBuy(id){if(!townOpen())return{ok:false,why:'locked'};const st=G.st,t=townSt(),o=townStock().find(x=>x.id===id);if(!o)return{ok:false,why:'unknown'};if(t.bought[id])return{ok:false,why:'sold'};if(st.gold<o.cost)return{ok:false,why:'gold'};
  st.gold-=o.cost;o.give();t.bought[id]=1;return{ok:true,id,gold:o.cost}}
/* Sell today's wanted item to the shop at T_WANT x its price, up to T_WANT_MAX a day (all you have, as the button does). */
function actTownSell(){if(!townOpen())return{ok:false,why:'locked'};const st=G.st,t=townSt(),k=townWant(),n=Math.min(st.items[k]||0,T_WANT_MAX-t.sold);if(n<=0)return{ok:false,why:(st.items[k]||0)>0?'full':'none'};
  const price=Math.round(ITEM(k).sell*T_WANT);st.items[k]-=n;t.sold+=n;st.gold+=n*price;return{ok:true,k,n,gold:n*price}}
/* One wish a day at the well (two with the fountain): a pet material (with a pet), gold, seeds or XP. */
function actWish(){if(!townOpen())return{ok:false,why:'locked'};const st=G.st,t=townSt(),fo=!!t.fount,mx=fo?2:1;if(t.wish!==dayKey()){t.wish=dayKey();t.wishN=0}if((t.wishN||0)>=mx)return{ok:false,why:'today'};
  t.wishN=(t.wishN||0)+1;const r=grand();
  if(r<(fo?.12:.05)&&st.pet&&st.pet.has){st.pet.mats.scale=(st.pet.mats.scale||0)+1;return{ok:true,kind:'scale',fo}}
  if(r<.45){const g=(50+Math.floor(grand()*101))*(fo?2:1);st.gold+=g;return{ok:true,kind:'gold',gold:g,fo}}
  if(r<.75){const ks=baseCrops().filter(k=>CROPS[k].unlock<=st.level),k=ks[Math.floor(grand()*ks.length)],n=fo?10:5;st.seeds[k]=(st.seeds[k]||0)+n;return{ok:true,kind:'seeds',k,n,fo}}
  const xp=fo?60:25;st.xp+=xp;return{ok:true,kind:'xp',xp,fo}}

/* ---- Phase 3B (simulator, Dec 21): festival giving, the pet and Mabel's commission ----
   Moved from UI.openFest / festGive, openPetAdopt / openPet / openPetAuto, Farm.tapDig and TownUI.openComm with behaviour
   unchanged. Location-independent like Phase 3A: the commission does not know where Mabel's stall stands. Each rule now
   refuses what its button could never do (a festival that is over, adopting twice, a slot that is not open), instead of
   paying out. The Produce Peddler follows once the game's Peddler changes have merged. */
/* Give crop k to today's festival basket: as many as still count toward the last prize (festTake), in-season crops count
   double. Crossing a tier pays its prize (gold, XP, then the festival's decoration with the last). */
function actFestGive(k){const st=G.st;if(!festOn())return{ok:false,why:'closed'};if(!CROPS[k]||CROPS[k].unlock>st.level)return{ok:false,why:'locked'};const n=festTake(k);if(!n)return{ok:false,why:'none'};
  const fs=festState(),pts=n*(inSeason(k)?2:1),prizes=[];st.items[k]-=n;fs.n+=pts;
  while(fs.got<3&&fs.n>=FEST_TIERS[fs.got]){const R=festReward(fs.got);fs.got++;if(R.gold)st.gold+=R.gold;if(R.xp)st.xp+=R.xp;if(R.deco){st.stats=st.stats||{};st.stats.festival=(st.stats.festival||0)+1;st.festOwn=st.festOwn||{};st.festOwn[R.deco]=(st.festOwn[R.deco]||0)+1}prizes.push(R);achCheck()}
  return{ok:true,k,n,pts,prizes,gold:prizes.reduce((x,R)=>x+(R.gold||0),0),xp:prizes.reduce((x,R)=>x+(R.xp||0),0)}}
/* Adopt the stray (kind = a PET_KINDS key): level 1, one rolled passive and a free Glimmer Scale. */
function actPetAdopt(kind,name){const st=G.st,p=petSt();if(st.tut<99||st.level<PET_UNLOCK)return{ok:false,why:'locked'};if(p.has)return{ok:false,why:'has'};if(!PET_NAMES[kind])return{ok:false,why:'unknown'};
  p.has=1;p.kind=kind;p.name=name;p.lv=1;p.mats.scale=(p.mats.scale||0)+1;p.slots=[rollPassive([])];p.lock=[false];return{ok:true,kind,slot:p.slots[0]}}
/* Change how the pet looks and what it is called. Free, any time, and only that: level, passives, locks and materials stay. */
function actPetSwitch(kind,name){const p=petSt();if(!p.has)return{ok:false,why:'nopet'};if(!PET_NAMES[kind])return{ok:false,why:'unknown'};const nm=String(name||'').trim().slice(0,12)||p.name;if(kind===p.kind&&nm===p.name)return{ok:false,why:'same'};
  p.kind=kind;p.name=nm;return{ok:true,kind,name:nm}}
/* Spend the next level's materials: one more slot, with a freshly rolled passive. */
function actPetLevel(){const p=petSt();if(!p.has)return{ok:false,why:'nopet'};if(p.lv>=PET_MAX)return{ok:false,why:'max'};const c=PET_COST[p.lv+1];if(!petLevelUp())return{ok:false,why:'mats'};return{ok:true,lv:p.lv,mats:c,slot:p.slots[p.lv-1]}}
/* Lock or unlock open slot i. One open slot always stays unlocked. */
function actPetLock(i){const p=petSt();if(!p.has)return{ok:false,why:'nopet'};if(!(i>=0&&i<p.lv&&p.slots[i]))return{ok:false,why:'slot'};if(!p.lock[i]&&p.lv-petLocks()<=1)return{ok:false,why:p.lv<2?'level':'last'};p.lock[i]=!p.lock[i];return{ok:true,i,lock:p.lock[i]}}
/* Reroll every open, unlocked slot for gold (petRerollCost). out = the slots rolled. */
function actPetReroll(){const st=G.st,p=petSt();if(!p.has)return{ok:false,why:'nopet'};if(p.lv-petLocks()<1)return{ok:false,why:'locked'};const cost=petRerollCost();if(st.gold<cost)return{ok:false,why:'gold',cost};
  st.gold-=cost;const out=petReroll();return{ok:true,gold:cost,out}}
/* Auto reroll's stop rule: the first rolled slot at the chosen tier or better (and the chosen passive, unless 'any'). */
function petAutoHit(out){const p=petSt(),A=p.auto||{k:'any',t:6};return out.find(i=>{const s=p.slots[i];return s.t>=A.t&&(A.k==='any'||s.k===A.k)})}
/* Today's dig spot near the pet's bed: gold, seeds, a truffle or XP (digPrize), once a day. */
function actPetDig(){const d=digSt();if(!d)return{ok:false,why:'locked'};if(d.done)return{ok:false,why:'done'};d.done=1;return Object.assign({ok:true},digPrize())}
/* Deliver Mabel's daily commission: the three goods for 2x their sell value and 1.5x their XP, +1 Glimmer Scale with a pet. */
function actCommission(){const st=G.st;if(!townOpen()||st.level<COMM_UNLOCK)return{ok:false,why:'locked'};const t=townSt();if(t.comm===dayKey())return{ok:false,why:'done'};const l=commList();if(!l.length)return{ok:false,why:'none'};
  if(!l.every(({k,n})=>(st.items[k]||0)>=n))return{ok:false,why:'short'};const rw=commReward(l);l.forEach(({k,n})=>st.items[k]-=n);t.comm=dayKey();st.gold+=rw.gold;st.xp+=rw.xp;let scale=0;if(st.pet&&st.pet.has){st.pet.mats.scale=(st.pet.mats.scale||0)+1;scale=1}
  return{ok:true,list:l,gold:rw.gold,xp:rw.xp,scale}}

/* ---- Phase 3D (simulator, Dec 22): the Market Wagon, the mine and its picks, the Jeweler and the Museum ----
   Moved from wagFill / wagSwap / wagSend and UI.openWagon, MineWorld.hit / breakRock, MineUI.openGemma / adRefill,
   TownUI.openJeweler and UI.openMuseum with behaviour unchanged. Nothing here knows where the wagon, the mine, the Jeweler's
   stall or the Museum stand. The market's crates come through wagHere(), the next rock through mineNextRock(). */
/* Load crate i of the parked wagon: its goods for wagPay gold and a little XP. Each crate pays once. */
function actWagFill(i){const st=G.st,c=st.wagon&&st.wagon.cr&&st.wagon.cr[i];if(!c)return{ok:false,why:'away'};if(c.done)return{ok:false,why:'done'};if((st.items[c.k]||0)<c.n)return{ok:false,why:'short'};
  const gold=wagPay(c),xp=Math.round(wagFull(c)/20);st.items[c.k]-=c.n;c.done=1;st.gold+=gold;st.xp+=xp;qProg('wagon');return{ok:true,k:c.k,n:c.n,gold,xp}}
/* Swap crate i for another request, once per crate. */
function actWagSwap(i){const st=G.st,cr=st.wagon&&st.wagon.cr,c=cr&&cr[i];if(!c)return{ok:false,why:'away'};if(c.done)return{ok:false,why:'done'};if(c.sw)return{ok:false,why:'swapped'};
  const nc=wagCrate(cr.map(x=>x.k));nc.sw=1;cr[i]=nc;return{ok:true,k:nc.k,n:nc.n}}
/* Send the three packed crates to market: the bonus, XP, the day's planks and WAG_SEEDS seeds of one of the three newest crops. New crates come the next day (wagHere). */
const WAG_SEEDS=4;
function actWagSend(){const st=G.st,w=st.wagon;if(!w||!w.cr)return{ok:false,why:'away'};if(!w.cr.every(c=>c.done))return{ok:false,why:'unpacked'};
  const gold=wagBonus(),planks=wagPlanks(),xp=40+5*st.level,crs=baseCrops().filter(k=>CROPS[k].unlock<=st.level),seed=crs[Math.max(0,crs.length-1-Math.floor(grand()*3))];
  st.gold+=gold;st.lum.planks+=planks;w.pd=dayKey();st.xp+=xp;st.seeds[seed]=(st.seeds[seed]||0)+WAG_SEEDS;w.cr=null;w.n=(w.n||0)+1;st.stats=st.stats||{};st.stats.wagon=(st.stats.wagon||0)+1;return{ok:true,gold,planks,xp,seed}}

/* The rock to break: rolls the next one when the last is gone. */
function mineNextRock(){const m=mineSt();if(!m.rock)m.rock=mineRoll();return m.rock}
/* One pick swing. The first swing on a rock costs energy; broke = that was the last one it takes (then call actMineBreak). */
function actMineHit(){const m=G.st.mine;if(!mineOpen())return{ok:false,why:'locked'};if(!m||!m.rock)return{ok:false,why:'norock'};if(m.hits===0){if(mineEn()<MEN_COST)return{ok:false,why:'energy'};mineDaily();m.en-=MEN_COST}
  const n=++m.hits;return{ok:true,n,broke:n>=PICKS[m.pick].hits}}
/* Break the rock once the swings are in: ore, a gem, or gold from plain stone, plus XP. */
function actMineBreak(){const st=G.st,m=st.mine;if(!m||!m.rock)return{ok:false,why:'norock'};if(m.hits<PICKS[m.pick].hits)return{ok:false,why:'hits'};
  const rock=m.rock,d=mineDrop(rock);m.hits=0;m.rock=null;m.tot++;st.xp+=d.xp;if(d.gold)st.gold+=d.gold;if(d.item)st.items[d.item]=(st.items[d.item]||0)+d.n;return{ok:true,rock,...d}}
/* The next level of one of Gemma's upgrades (MINE_UP: pick | lamp | sift) for its ore and gold. */
function actBuyMineUp(k){const st=G.st,U=MINE_UP[k];if(!mineOpen())return{ok:false,why:'locked'};if(!U)return{ok:false,why:'unknown'};const lv=mineLv(k)+1,cost=U.cost(lv);if(!cost)return{ok:false,why:'max'};
  const ks=Object.entries(cost);if(!ks.every(([i,q])=>(i==='gold'?st.gold:(st.items[i]||0))>=q))return{ok:false,why:'cost'};ks.forEach(([i,q])=>{if(i==='gold')st.gold-=q;else st.items[i]-=q});mineEn();/* energy so far counts up to the old maximum */mineSt()[k]=lv;return{ok:true,k,lv}}
/* The mine's rewarded energy refill, once a day. */
function actMineRefill(){const s=G.st.mine;if(!mineOpen())return{ok:false,why:'locked'};if(s&&s.day===dayKey()&&s.adUsed)return{ok:false,why:'today'};const m=mineSt();mineDaily();mineEn();m.en=Math.min(menMax(),m.en+MAD_EN);m.adUsed=true;return{ok:true}}

/* Craft piece t (ring | neck | brooch) from gem g (an index of JW_G), gold ore and gold. Replaces the one worn. */
function actJewelMake(t,g){const st=G.st,T=JW_T[t],gem=JW_G[g];if(st.tut<99||st.level<JEWEL_UNLOCK)return{ok:false,why:'locked'};if(!T||!gem)return{ok:false,why:'unknown'};
  if((st.items[gem]||0)<T.gems||(st.items.ore_gold||0)<T.ore||st.gold<T.gold)return{ok:false,why:'cost'};st.items[gem]-=T.gems;st.items.ore_gold-=T.ore;st.gold-=T.gold;return{ok:true,t,piece:jwSt().eq[t]=jwRoll(g)}}
/* Reroll a worn piece for one more of its own gem: always a different bonus. */
function actJewelReroll(t){const st=G.st,p=st.jewel&&st.jewel.eq[t];if(!p)return{ok:false,why:'none'};const gem=JW_G[p.g];if((st.items[gem]||0)<1)return{ok:false,why:'gem'};st.items[gem]--;return{ok:true,t,piece:st.jewel.eq[t]=jwRoll(p.g,p.k)}}

/* Put an earned trophy on show in the Museum: more order gold for each (MUS_GOLD). */
function actPlaceTrophy(id){const st=G.st,t=TROPHIES.find(x=>x.id===id);if(!hasMuseum())return{ok:false,why:'unbuilt'};if(!t)return{ok:false,why:'unknown'};if(st.museum&&st.museum.got[id])return{ok:false,why:'placed'};if(trophyVal(t)<t.n)return{ok:false,why:'unearned'};
  musSt().got[id]=1;return{ok:true,id}}

/* ---- the research desk (STUDY in 00_config.js) ---- */
/* A row's next study: {row,rank,gold,ms,why}. why = what keeps it from starting now, null when nothing does; a finished row has no rank, gold or ms. */
function studyNext(row){const R=STUDY[row];if(!R)return{row,why:'unknown'};const i=studyN(row);if(i>=R.gold.length)return{row,why:'max'};const gold=R.gold[i];
  return{row,rank:i+1,gold,ms:R.hrs[i]*36e5,why:!hasMuseum()?'unbuilt':studyRun()?'busy':G.st.gold<gold?'gold':null}}
/* Start a row's next study: one at a time over all rows, the gold is paid now. */
function actStartStudy(row){const st=G.st,x=studyNext(row);if(x.why)return{ok:false,why:x.why};st.gold-=x.gold;st.study=st.study||{n:{},run:null};st.study.run={row,end:now()+x.ms};return{ok:true,row,rank:x.rank,gold:x.gold,end:st.study.run.end}}
/* Collect the finished study: its bonus counts from here on. */
function actCollectStudy(){const st=G.st,r=studyRun();if(!hasMuseum())return{ok:false,why:'unbuilt'};if(!r)return{ok:false,why:'none'};if(!studyReady())return{ok:false,why:'wait'};
  const n=st.study.n[r.row]=Math.min(STUDY[r.row].gold.length,studyN(r.row)+1);st.study.run=null;return{ok:true,row:r.row,rank:n}}

/* Give one k to a Museum wing: its slot is empty and the player holds one (goods and ore from stock, a fish from the bag). */
function actWingGive(id,k){const st=G.st,w=wingOf(id);if(!hasMuseum())return{ok:false,why:'unbuilt'};if(!w)return{ok:false,why:'unknown'};if(!wingOpen(w))return{ok:false,why:'level'};if(w.auto||!w.l().includes(k))return{ok:false,why:'slot'};if(wingHas(w,k))return{ok:false,why:'given'};if(wingHeld(w,k)<1)return{ok:false,why:'none'};
  (id==='fish'?st.fish.bag:st.items)[k]--;const M=musSt();(M.w=M.w||{})[k]=1;return{ok:true,k,full:wingFull(w)}}
/* The keepsake of a full wing, once. */
function actWingClaim(id){const st=G.st,w=wingOf(id);if(!hasMuseum())return{ok:false,why:'unbuilt'};if(!w)return{ok:false,why:'unknown'};if(!wingOpen(w))return{ok:false,why:'level'};if(wingGot(w))return{ok:false,why:'claimed'};if(!wingFull(w))return{ok:false,why:'slots'};
  const M=musSt();(M.wk=M.wk||{})[id]=1;st.festOwn=st.festOwn||{};st.festOwn[w.keep]=(st.festOwn[w.keep]||0)+1;return{ok:true,k:w.keep}}

/* A Blue Ribbon Book prize (i = its place in RIB_PRIZES), once the Book is that full: decor, looks only. Claimed stays claimed, also when new content lowers the percent. */
function actRibClaim(i){const st=G.st,p=RIB_PRIZES[i];if(!ribOpen())return{ok:false,why:'locked'};if(!p)return{ok:false,why:'unknown'};if(ribGot(i))return{ok:false,why:'claimed'};if(ribPct()<p.at)return{ok:false,why:'percent'};
  st.rib=st.rib||{got:{}};st.rib.got[i]=1;st.festOwn=st.festOwn||{};st.festOwn[p.k]=(st.festOwn[p.k]||0)+1;return{ok:true,k:p.k}}

/* Nearest tile to (c0,r0) that passes test, searched in growing rings. */
function nearTile(c0,r0,test,max=40){for(let rad=0;rad<max;rad++)for(let dr=-rad;dr<=rad;dr++)for(let dc=-rad;dc<=rad;dc++){if(Math.max(Math.abs(dr),Math.abs(dc))!==rad)continue;if(test(c0+dc,r0+dr))return[c0+dc,r0+dr]}return null}
/* The spot Build mode suggests for k near (c0,r0) (was inside Farm.pvAuto). Buildings are placed at ((c+.5)*T, (r+.6)*T) and
   decor at column c minus half its width, exactly as the Build-mode preview does. Quiet tiles first, then any free one.
   clear(c,r), from Build mode: false where the piece's picture would hide another building, or the other way round; such a spot is only taken when there is no other near.
   A sprinkler goes where it waters the most plots nothing waters yet, on an empty plot if there is one. */
function autoSpot(k,c0,r0,clear){const it=bItem(k);if(!it)return null;
  if(it.d&&it.d.sprk){const st=G.st,near=(a,b)=>Math.abs(a.c-b.c)<=SPRK_R&&Math.abs(a.r-b.r)<=SPRK_R,sp=(st.deco||[]).filter(o=>o.k==='sprinkler'),dry=st.plots.filter(p=>!sp.some(o=>near(o,p)));let best=null,bs=-1e9;
    /* looks one sprinkler ahead, so the first one does not land where it strands a strip of plots */
    const ok=st.plots.filter(p=>tileFree(p.c,p.r,it.d)),wet=ok.map(p=>dry.filter(q=>near(p,q))),next=i=>{const S=new Set(wet[i]);let m=0;wet.forEach(w=>{let n=0;w.forEach(q=>{if(!S.has(q))n++});if(n>m)m=n});return m};
    ok.forEach((p,i)=>{const s=(p.crop?0:1e4)+(wet[i].length+next(i))*100+wet[i].length*10-Math.hypot(p.c-c0,p.r-r0)*.1;if(s>bs){bs=s;best=p}});return best&&[best.c,best.r]}
  const off=it.bld?0:it.d.w?Math.round((it.d.w-1)/2):0,test=(c,r)=>it.bld?bFree(k,...bAt(k,c,r)):tileFree(c-off,r,it.d);
  const quiet=(c,r)=>{const t=it.bld?bTiles(k,...bAt(k,c,r)):[c-off,r-(it.d.rows||1)+1,c-off+(it.d.w||1)-1,r];for(let b=t[1];b<=t[3];b++)for(let a=t[0];a<=t[2];a++)if(!quietTile(a,b))return false;return true};
  return(clear&&nearTile(c0,r0,(c,r)=>quiet(c,r)&&test(c,r)&&clear(c,r),12))||nearTile(c0,r0,(c,r)=>quiet(c,r)&&test(c,r),12)||nearTile(c0,r0,test)}
/* ---- Pete the Peddler (Rob, Dec 20) ---- */
/* "All done": the player sends Pete off. No stock refresh; his return timer restarts from now (see pedDepart). */
function actPedDone(){if(!pedHere())return{ok:false,why:'away'};const p=pedSt(),tn=now(),next0=p.next;pedDepart(tn);return{ok:true,next:p.next,gained:Math.max(0,next0-p.next)}}
/* Buy one of Pete's bundles (PED_B: 10, 25 or 50 at its discount), up to PED_CAP per crop per visit. When no crop has a
   full smallest bundle left he is sold out and leaves now (pedDepart). Returns {ok,k,n,cost,left} or {ok:false,why}. */
function actPedBuy(i,n,d){const st=G.st,p=pedSt(),it=p.items[i];if(!it||!pedHere())return{ok:false,why:'away'};if(!PED_B.some(([m,x])=>m===n&&x===d))return{ok:false,why:'bundle'};
  if(n>PED_CAP-it.n)return{ok:false,why:'cap'};const c=pedCost(it.k,n,d);if(st.gold<c)return{ok:false,why:'gold'};
  st.gold-=c;it.n+=n;st.items[it.k]=(st.items[it.k]||0)+n;const left=p.items.every(x=>PED_CAP-x.n<PED_B[0][0]);if(left)pedDepart(now());return{ok:true,k:it.k,n,cost:c,left}}
/* ---- the clock was moved ahead and then set right again (coordinator, Dec 25). What started while it was ahead would wait for that day to come. A start still to come
   counts as now, and nothing has longer to go than its full time without any boost, so nothing is ever ready sooner than normal. With a clock that was always right no
   start is still to come and nothing has that long to go, so nothing changes. Energy and research look after themselves (03_state.js). True = something was put right. ---- */
function clockFix(){const st=G.st,tn=now();let hit=false;const start=(o,f)=>{if(o&&o[f]>tn){o[f]=tn;hit=true}},end=(o,f,ms)=>{if(o&&o[f]>tn+ms){o[f]=tn+ms;hit=true}},
    /* a row where each batch begins when the one before ends: ms(j) = the full time of batch j; when one is pulled in, those behind it move up with it */
    row=(q,at,move,ms)=>{let max=tn,cut=0;(q||[]).forEach((x,j)=>{if(at(x)<=tn)return;max+=ms(x);cut=Math.max(cut,at(x)-max);if(cut>0){move(q,j,cut);hit=true}})},
    pen=(L,ms)=>(L||[]).forEach((t,i)=>end(L,i,ms)),stay=L=>Math.max(...L.map(x=>x.mul));
  [...st.plots,...(st.bag||[])].forEach(p=>start(p,'t'));
  if(st.mill)row(st.mill.q,t=>t,(q,j,c)=>q[j]-=c,()=>FLOUR_MS);
  if(st.kitch)row(st.kitch.q,x=>x.e,(q,j,c)=>q[j].e-=c,x=>(RECIPES[x.r]||{ms:Infinity}).ms*stay(KITCH_UP));
  if(st.coop)pen(st.coop.hens,EGG_MS*stay(COOP_UP));if(st.barn){pen(st.barn.cows,MILK_MS*stay(BARN_UP));pen(st.barn.sheep,WOOL_MS)}
  if(st.lum)start(st.lum.pig,'t');
  [...(st.deco||[]),...(st.store||[])].forEach(o=>{const d=decoOf(o.k)||{};if(o.k==='beehive')start(o,'t');if(d.fruit){start(o,'p');start(o,'f')}if(o.k==='greenhouse')(o.s||[]).forEach(x=>start(x,'t'));if(o.k==='compost')end(o,'ct',COMP_MS);
    if(d.loom)row(o.q,x=>x.t,(q,j,c)=>{const w=q[j];w.t-=c;if(w.s>tn)w.s=Math.max(tn,w.s-c)},x=>(({...RECIPES,...CREAM_R,...LOOM_R,...TAILOR_R})[x.k]||{ms:Infinity}).ms)});
  end(st,'nextOrder',ORDER_WAIT);
  /* Pete: a visit that begins later begins now, as long as it was; one he ended while the clock was ahead has ended */
  const p=st.ped;if(p){const back=d=>{p.t1-=d;p.next-=d;hit=true};if(p.t0>tn){const d=p.t0-tn;p.t0=tn;back(d)}else if(p.t1>tn&&p.t1-p.t0>PED_STAY)back(p.t1-tn);end(p,'next',PED_STAY+PED_GAP[1])}
  const h=st.hall;if(h){const R=HALL[h.cur];if(R&&h.end)end(h,'end',R.days*864e5);end(h,'fest',HALL_FEST)}
  const m=st.landmark;if(m){const L=lmCur();if(L&&m.end)end(m,'end',L.days*864e5);start(m,'since')}
  return hit}
