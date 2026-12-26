/* ================= GOALS (release plan R07) =================
   What the Goals panel and the goal button show. It only reads: the quests, the house's list, the Hall, land and so on stay the source of truth,
   nothing here pays, grants or saves. Screens: 08c_goals.js.
   A goal = {id, ic, t, ready (it can be finished or claimed now), wait (ms until it goes on by itself), and one of
     needs: [{ic, v, n, lv (opens at that level), also (a bigger goal wants the same planks or nails)}]   or   p: [done, of, word]}. */
/* the price tables of a building; a Loom, Creamery, Greenhouse... carries its level on its own piece (o) */
const upOf=k=>{if(UPG[k]){const s=UPG[k].s();return s&&s.built?{t:UPG[k].t,lv:s.lv||0}:null}const d=decoOf(k),o=d&&k!=='tailor'/* it follows the Loom */&&(d.loom||d.gh)&&(G.st.deco||[]).find(x=>x.k===k);return o?{t:d.gh?GH_UP:WS_UP,lv:o.lv||0,o}:null};
/* the level a building at step n (1 = built) opens at */
const stepLv=(k,n)=>{const it=bItem(k),t=n>1&&UPG[k]&&UPG[k].t[n-1];return Math.max(it?it.lv:0,t&&t.lvl||0)};
/* the level from which the player can first have an item: its building's, its recipe's and that of everything it is made of */
function itemLv(k){if(CROPS[k])return CROPS[k].unlock;if(k==='plank')return LUM_UNLOCK;if(k==='nail')return CARP_UNLOCK;if(ORES.includes(k))return MINE_UNLOCK;if(k==='truffle')return PIG_UNLOCK;if(k==='wool')return SHEEP_UNLOCK;
  const L=b=>(bItem(b)||{}).lv||0,tree=DECO.find(d=>d.fruit===k);if(tree)return tree.lv;const src={egg:'coop',milk:'barn',flour:'mill',honey:'beehive'}[k];if(src)return L(src);if(EXO[k])return L('greenhouse');
  const r=CREAM_R[k]||LOOM_R[k]||TAILOR_R[k]||RECIPES[k];if(!r)return 0;
  return Math.max(r.lv||0,L(CREAM_R[k]?'creamery':LOOM_R[k]?'loom':TAILOR_R[k]?'tailor':r.bake?'bakery':'kitch'),...Object.keys(r.need).map(itemLv))}
/* 0, or the level that a line of the house's list still waits for */
const homeGoalLv=g=>{const l=g.k&&g.v()<g.n?stepLv(g.k,Math.max(1,Math.min(g.n,g.v()+1))):0;return l>G.st.level?l:0};
/* planks and nails the upgrades on the house's list still take, and whose they are */
function homeSteps(){const nx=homeNext(),r={planks:0,nails:0,ks:[]};if(nx)nx.goals.forEach(g=>{if(!g.k||!UPG[g.k])return;let any=0;for(let i=Math.max(1,g.v());i<g.n;i++){const c=UPG[g.k].t[i];r.planks+=c.planks||0;r.nails+=c.nails||0;any=1}if(any)r.ks.push(g.k)});return r}
/* the big project that planks and nails are saved for: the house, then the landmark being paid for */
function bigWant(){const nx=homeNext();if(nx&&G.st.level>=HOME_UNLOCK)return{who:'house',planks:nx.pl||0,nails:nx.nl||0};const L=lmStage()==='fund'&&lmCur();return L?{who:L.name,planks:Math.max(0,lmNeed('planks')-lmGot('planks')),nails:Math.max(0,lmNeed('nails')-lmGot('nails'))}:null}
const matHave=m=>m==='planks'?G.st.lum.planks:G.st.nails;
/* '' or who else wants the planks or nails (m) that this costs, when there are not enough for both. home: asked for the house's own list */
function matAlso(m,cost,home){if(!cost)return'';let who,n;if(home){const s=homeSteps();n=s[m];who=s.ks.length===1?B_NAME[s.ks[0]]:'upgrades'}else{const b=bigWant();if(!b)return'';n=b[m];who=b.who}
  return n>0&&matHave(m)<cost+n?`${who} ${who==='upgrades'?'need':'needs'} ${n}`:''}
const goalMat=(m,n,home)=>({ic:m==='planks'?'iplank':'inails',v:matHave(m),n,also:!!matAlso(m,n,home)}),goalGold=n=>({ic:'coin',v:G.st.gold,n});
const goalCost=c=>[...(c.planks?[goalMat('planks',c.planks)]:[]),...(c.nails?[goalMat('nails',c.nails)]:[]),...(c.gold?[goalGold(c.gold)]:[])];
const needOk=x=>x.v>=x.n,goalPart=g=>g.needs?[g.needs.reduce((a,x)=>a+Math.min(1,x.v/x.n),0),g.needs.length]:g.p||[0,1];
const homeIc=k=>({mill:'b_mill',coop:'b_coop',barn:'b_barn',kitch:'b_kitch'}[k]||'bld_'+k);
/* each returns its goal, or null when it is finished or not open yet */
const GOALS={
  level(){const st=G.st,a=xpFor(st.level);return st.level<HOME_UNLOCK?{ic:'star',t:`Reach level ${st.level+1}`,p:[st.xp-a,xpFor(st.level+1)-a,'XP']}:null},
  home(){const nx=homeNext();if(!nx||G.st.level<HOME_UNLOCK)return null;return{ic:'house',t:nx.name,ready:homeReady(),needs:[...nx.goals.map(g=>({ic:g.k?homeIc(g.k):'star',v:Math.min(g.v(),g.n),n:g.n,lv:homeGoalLv(g)})),...(nx.pl?[goalMat('planks',nx.pl,true)]:[]),...(nx.nl?[goalMat('nails',nx.nl,true)]:[])]}},
  hall(){const h=G.st.hall,R=hallRoom();if(!R)return null;const g={ic:'icHall',t:R.name};if(h.end)return{...g,ready:hallReady(),wait:Math.max(0,h.end-now()),p:[1,1]};return{...g,needs:['gold',...Object.keys(R.goods)].map(k=>({ic:k==='gold'?'coin':'item_'+k,v:hallGot(k),n:hallNeed(k)}))}},
  lm(){const L=lmCur()||lmOffer();if(!L)return null;const s=lmStage(),g={ic:'d_'+L.k,t:L.name};if(s==='build'||s==='ready')return{...g,ready:s==='ready',wait:Math.max(0,lmSt().end-now()),p:[1,1]};
    return{...g,needs:Object.entries(s?lmSt().need:lmCost(L)).map(([k,n])=>({ic:k==='gold'?'coin':k==='planks'?'iplank':k==='nails'?'inails':'item_'+k,v:s?lmGot(k):0,n}))}},
  quest(){if(G.st.level<QUEST_UNLOCK)return null;const q=questDaily(),n=q.list.filter(x=>x.claimed||x.p>=x.n).length;return q.chest?null:{ic:'icBoard',t:'Daily quests',ready:qReady(),p:[n,q.list.length]}},
  fest(){if(!festOn())return null;const f=festState(),n=FEST_TIERS[f.got];return n?{ic:'icFest',t:FEST[seasonIdx()].name,p:[Math.min(f.n,n),n,'crops']}:null},
  plots(){const e=EXPANSIONS[G.st.exp];if(!e||e.lvl>G.st.level)return null;const needs=goalCost({gold:e.cost,planks:e.pl});return{ic:'d_plot',t:`${(e.c1-e.c0+1)*(e.r1-e.r0+1)} new plots`,ready:needs.every(needOk),needs}},
  /* a building that is open but not on the farm */
  build(){const st=G.st,nx=homeNext(),mine=k=>!!nx&&nx.goals.some(g=>g.k===k),d=BLDS.concat(DECO.filter(bigPiece)).find(d=>d.lv<=st.level&&!mine(d.k)&&chainOpen(d.k)&&!(d.k==='bakery'&&!st.mill.built)&&!(d.k==='tailor'&&!loomObj())&&!bOwned(bItem(d.k)));if(!d)return null;
    const it=bItem(d.k),needs=it.cost?[goalGold(it.cost)]:null;return{ic:homeIc(d.k),t:it.name,k:d.k,ready:!needs||needs.every(needOk),...(needs?{needs}:{p:[0,1,'built']})}},
  /* the cheapest upgrade the level allows; those on the house's list are counted there */
  up(){const nx=homeNext(),L=[...Object.keys(UPG),...DECO.filter(d=>d.loom||d.gh).map(d=>d.k)].filter(k=>!nx||!nx.goals.some(g=>g.k===k&&g.v()<g.n)).map(k=>{const u=upOf(k),c=u&&u.t[u.lv+1];return c&&(c.lvl||0)<=G.st.level?{k,c,o:u.o,lv:u.lv+2}:null}).filter(Boolean).sort((a,b)=>a.c.planks-b.c.planks||a.c.gold-b.c.gold),x=L[0];if(!x)return null;
    const needs=goalCost(x.c);return{ic:homeIc(x.k),t:`${B_NAME[x.k]||decoOf(x.k).name} Lv ${x.lv}`,k:x.k,o:x.o,ready:needs.every(n=>needOk(n)&&!n.also),needs}},
  /* the next fishing water opens with every fish of the one before */
  water(){if(G.st.level<FISH_UNLOCK)return null;const ro=riverOpen(),to=!ro?'river':!lakeOpen()?'lake':null,from=ro?'river':'pond';if(!to||(to==='lake'&&G.st.level<LAKE_UNLOCK))return null;return{ic:'hudFish',t:'Open '+FLOC[to].name,p:[locGot(from),locKs(from).length,from+' fish']}},
  land(){const st=G.st;if(!landOpen()||(st.land||[]).length>=LAND.length)return null;const needs=[goalGold(landCost())];return{ic:'icLand',t:'New land',ready:needs.every(needOk),needs}},
  study(){if(!hasMuseum())return null;const ks=Object.keys(STUDY),n=ks.reduce((a,k)=>a+studyN(k),0),of=ks.reduce((a,k)=>a+STUDY[k].gold.length,0),r=studyRun();return n>=of?null:{ic:'bld_museum',t:'Study',ready:studyReady(),wait:r?Math.max(0,r.end-now()):0,p:[n,of]}},
  trophies(){return!hasMuseum()||musCount()>=TROPHIES.length?null:{ic:'icTrophy',t:'Trophies',ready:musReady()>0,p:[musCount(),TROPHIES.length]}},
  wings(){const w=hasMuseum()&&(WINGS.find(w=>wingOpen(w)&&!wingGot(w)&&wingFull(w))||WINGS.find(w=>wingOpen(w)&&!wingGot(w)));return w?{ic:'wing_'+w.id,t:w.name+' wing',ready:wingFull(w),p:[wingN(w),w.l().length]}:null},
  rib(){if(!ribOpen())return null;const c=ribCount();return c.n>=c.of&&!ribReady().length?null:{ic:'icRibbon',t:'Ribbon Book',ready:ribReady().length>0,p:[c.n,c.of]}},
  drive(){if(!driveOpen())return null;const n=driveSt().n;return n>=DRIVE.length?null:{ic:'icCrate',t:'Harvest Drive',ready:drivePays(),p:[n,DRIVE.length,'this week']}}};
/* which one is "next": the first of these that can be finished at this level */
const GOAL_NEXT=['level','home','hall','lm','land','study','wings','rib','drive'];
const goalOf=id=>{const g=GOALS[id]();return g?{id,...g}:null},
  /* it can't be finished yet: a timer runs, or something on its list needs a higher level */goalFar=g=>!g.ready&&(g.wait>0||!!g.needs&&g.needs.some(n=>n.lv||n.ic==='star'&&!needOk(n)));
/* these lead while none of the others can be finished at this level: one that is ready first, else the first of them */
const GOAL_FILL=['plots','build','up','quest'];
function goalNext(){const L=GOAL_NEXT.map(goalOf).filter(Boolean),a=L.find(g=>!goalFar(g));if(a)return a;const F=GOAL_FILL.map(goalOf).filter(Boolean);return F.find(g=>g.ready)||F[0]||L[0]||null}
/* the Now tab: the next one first, then what is ready, then the rest */
function goalList(){const nx=goalNext(),L=Object.keys(GOALS).filter(id=>!nx||id!==nx.id).map(goalOf).filter(Boolean);return[...(nx?[nx]:[]),...L.filter(g=>g.ready),...L.filter(g=>!g.ready)]}
/* the big projects for the Later tab: [icon, name, what it says, finished] */
function goalBig(){const st=G.st,lv=(l,s)=>st.level<l?'Lv '+l:s,of=(n,m)=>`${n} of ${m}`,ln=(st.land||[]).length,mus=(st.museum?musCount():0)+WINGS.filter(wingGot).length,mm=TROPHIES.length+WINGS.length,c=ribOpen()?ribCount():null,lm=LANDMARKS.filter(lmDone).length;
  return[['house',HOME_TIERS[HOME_TIERS.length-1].name,lv(HOME_UNLOCK,of(homeTier(),HOME_TIERS.length-1)),!homeNext()],['icHall','Grange Hall',st.hall?of(hallStage(),HALL.length):lv(KITCH_UNLOCK,'Make jam first'),hallWhole()],['icLand','New land',lv(LAND_LV,of(ln,LAND.length)),ln>=LAND.length],
    ['bld_museum','Museum',lv(decoOf('museum').lv,of(mus,mm)),mus>=mm],['icRibbon','Ribbon Book',lv(RIB_LV,c?of(c.n,c.of):''),!!c&&c.n>=c.of],['d_'+LANDMARKS[0].k,'Landmarks',lv(LM_LV,of(lm,LANDMARKS.length)),lm>=LANDMARKS.length]]}
/* what the next levels open: [level, [[icon, name]]] */
const goalLevels=n=>Object.keys(UNLOCK_UI).map(Number).filter(l=>l>G.st.level).slice(0,n).map(l=>[l,UNLOCK_UI[l]]);
/* ---- Welcome back (release plan R08) ----
   What to show after a while away, or null: {away, energy (a bar grew by 10 or more), todo: [{id, ic or who, t, s}]}. Goods are not in it: recapGoods reads them
   when the panel is drawn, from the same prodState that Collect all takes from. An order, a festival prize or the next goal alone is no reason to open it */
const recapGoods=()=>{const o={},ks=[];PRODS.forEach(k=>{const s=prodState(k);if(!s||s.away||!s.done.length)return;ks.push(k);s.done.forEach(([i,n])=>o[i]=(o[i]||0)+n)});return{ks,list:Object.entries(o),n:Object.values(o).reduce((a,n)=>a+n,0)}};
function recapView(seen,pre){const st=G.st,tn=now();if(!seen||tn-seen<RECAP_MIN_MS||st.tut<99)return null;const r=makeRecap(seen,pre),energy=!!r&&r.rows.some(x=>x.ico==='fish'||x.ico==='iaxe'),todo=[],ripe={};
  st.plots.forEach(p=>{if(plotStage(p,tn)===3)ripe[p.crop]=(ripe[p.crop]||0)+1});const n=Object.values(ripe).reduce((a,b)=>a+b,0);if(n)todo.push({id:'ripe',ic:'item_'+Object.keys(ripe).sort((a,b)=>ripe[b]-ripe[a])[0],t:`${n} ripe ${n===1?'crop':'crops'}`});
  ['study','hall','lm'].forEach(id=>{const g=goalOf(id);if(g&&g.ready&&g.wait===0)todo.push({id,ic:g.ic,t:g.t,s:'Ready!'})});
  const d=digSt();if(d&&!d.done)todo.push({id:'dig',ic:'icPaw',t:'Pet treasure',s:`${st.pet.name||'Your pet'} found something`});
  if(!todo.length&&!energy&&!recapGoods().n)return null;
  if(st.order)todo.splice(n?1:0,0,{id:'order',who:st.order.who,t:vill(st.order.who).name,s:'Waiting with an order'});
  const f=goalOf('fest');if(f&&Object.keys(CROPS).reduce((a,k)=>a+(st.items[k]||0),0)>=f.p[1]-f.p[0])todo.push({id:'fest',ic:f.ic,t:f.t,s:'Enough crops for a prize'});
  const g=goalNext();if(g&&!todo.some(x=>x.id===g.id))todo.push({id:'next',ic:g.ic,t:g.t,s:'Next goal'});return{away:tn-seen,energy,todo}}
/* the Book: what one more batch in building k is short of, [item, have, need]; null when it is not a matter of ingredients (every slot is busy) */
function againMiss(k){const st=G.st,s=prodState(k);if(!s||s.away||!s.again||s.again.ok)return null;const i=s.again.k,o=prodObjs(k)[0],it=n=>st.items[n]||0,first=need=>{const e=Object.entries(need).find(([n,q])=>it(n)<q);return e?[e[0],it(e[0]),e[1]]:null},wheat=q=>first({wheat:q});
  if(k==='mill')return st.mill.q.length<millSlots()?wheat(FLOUR_WHEAT):null;if(k==='coop')return coopHungry()?wheat(HEN_FEED):null;if(k==='barn')return st.barn.cows.includes(0)?wheat(BARN_FEED):(st.barn.sheep||[]).includes(0)?wheat(SHEEP_FEED):null;
  if(k==='kitch')return kitchShown(i)&&st.kitch.q.length<kitchSlots()?first(RECIPES[i].need):null;if(k==='greenhouse')return!o.s||o.s.some(x=>!x)?['gold',st.gold,EXO[i].seed]:null;const r=wsR(o)[i];return r&&(o.q||[]).length<wsUp(o).slots?first(r.need):null}
