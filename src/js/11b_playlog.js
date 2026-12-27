/*@dev*//* ================= PLAYTEST ACTION LOG (opt-in, Phase 2A calibration) =================
   Off unless turned on with ?playlog=1 (or ?playlog=new to start a fresh recording) or the Dev "Playtest log" row.
   Records what a person does so the simulator's player profiles can be calibrated: gameplay rule calls (act* in
   04b_rules.js) with their result, level-ups, new orders / Hazel requests, taps (scene + whether a popup was open),
   scene changes, tutorial steps and app hide/show. Kept only in this browser's localStorage under its own keys;
   NEVER sent anywhere and separate from any production telemetry. Export: Dev > "Dev: shop + late game" >
   "Playtest log: export", or __playlog.download() in the browser console. See sim/README.md "Calibration".
   It never changes gameplay: wrappers pass arguments and results straight through and draw no random numbers. */
const PlayLog=(()=>{const ON='farmerjack.playlog.on',DATA='farmerjack.playlog.data',PREV='farmerjack.playlog.prev',MAX=40000,RESET_TUT=1;
  const get=k=>{try{return localStorage.getItem(k)}catch(_){return null}},set=(k,v)=>{try{localStorage.setItem(k,v);return true}catch(_){return false}};
  /* ?playlog=new starts a fresh recording ONCE: the address is rewritten to ?playlog=1 straight away, so a reload (Dev mode
     reloads the page) keeps recording instead of wiping it (Rob, Dec 20). The recording it replaces is kept as the
     previous one (Dev: "Playtest log: export previous"), never deleted. The recording is cleared ONLY after that backup is
     written and read back: if the backup fails (storage full), the current recording is kept and recording carries on
     in it, with a warning (Rob, Dec 20). */
  let q0=null,warn='';try{const q=new URLSearchParams(location.search).get('playlog');q0=q;if(q==='1'||q==='new')set(ON,'1');if(q==='0')set(ON,'0');
    if(q==='new'){const old=get(DATA);const kept=!old||old==='[]'||(set(PREV,old)&&get(PREV)===old);if(kept)set(DATA,'[]');else warn='backup';try{const u=new URL(location.href);u.searchParams.set('playlog','1');history.replaceState(history.state,'',u.href)}catch(_){}}}catch(_){}
  const on=get(ON)==='1';let ev=[],dirty=false;if(on){try{ev=JSON.parse(get(DATA)||'[]')}catch(_){ev=[]}}
  const st=()=>G.st||{},scenes=()=>{try{return G.game?G.game.scene.getScenes(true).map(s=>s.sys.settings.key).join(','):''}catch(_){return''}};
  const gt=()=>{try{return now()}catch(_){return Date.now()}};
  const add=(k,o)=>{if(!on)return;if(ev.length>=MAX){if(!warn)warn='full';return}const s=st();ev.push({k,rt:Date.now(),gt:gt(),lv:s.level,xp:s.xp,gold:s.gold,tut:s.tut,...o});dirty=true};
  /* A failed write (storage full) keeps the events in memory, retries every second and shows a warning; nothing is dropped. */
  let saveFail=false;
  const flush=()=>{if(on&&dirty){if(set(DATA,JSON.stringify(ev))){dirty=false;saveFail=false}else saveFail=true}return!saveFail};
  /* Short, save-safe argument summary: plots by tile, fish bites by species/rarity, Sets by size. */
  const arg=a=>{if(a==null||typeof a!=='object')return a;if(a instanceof Set)return{set:a.size};if('c' in a&&'r' in a&&'crop' in a)return{plot:[a.c,a.r],crop:a.crop};if('sp' in a)return{sp:a.sp,r:a.r};if('k' in a&&'c' in a)return{deco:a.k};return'obj'};
  /* The rule's own gold/xp amounts are stored as goldGain/xpGain: 'gold' and 'xp' on every event are the farm's totals. */
  const res=r=>{if(r==null||typeof r!=='object')return{ok:r!==false};const o={ok:r.ok!==false};['why','n','gold','xp','crop','plank','logs','fell','chest','bought'].forEach(k=>{if(r[k]!=null&&typeof r[k]!=='object')o[k==='gold'?'goldGain':k==='xp'?'xpGain':k]=r[k]});if(r.cur)o.cur={sp:r.cur.sp,r:r.cur.r};return o};
  /* extra(r,a): fields read right after the call, e.g. whether a bite lands by itself (fishLands) */
  const wrap=(name,f,extra)=>on&&typeof f==='function'?function(...a){const r=f.apply(this,a);add('act',{name,a:a.map(arg),...res(r),...(extra?extra(r,a):{})});return r}:f;
  let tutCheck=()=>{};
  if(on){
    add('boot',{build:FJ_BUILD,url:location.pathname,q:q0,w:innerWidth,h:innerHeight,ua:navigator.userAgent.slice(0,120),...(warn?{warn}:{})});
    /* a tiny REC marker (with the event count) so the tester can see the recording is on; it ignores taps */
    try{const m=document.createElement('div');m.id='fj-rec';m.style.cssText='position:fixed;left:4px;bottom:4px;z-index:9999;pointer-events:none;font:11px monospace;color:#fff;background:rgba(170,30,30,.75);padding:1px 5px;border-radius:6px';
      /* Problems show on the marker (orange) and once as a toast: the backup of the old recording failed (it was kept),
         a save failed (storage full), or the log reached its size limit. */
      const MSG={backup:'Recording kept: no room to start a new one',save:'Recording NOT saved: storage full',full:'Recording full: export it'};let told='';
      const upd=()=>{const w=saveFail?'save':warn;m.textContent='\u25CF REC '+ev.length+(w?' \u26A0 '+MSG[w]:'');m.style.background=w?'rgba(205,110,0,.9)':'rgba(170,30,30,.75)';
        if(w&&told!==w&&G.ui&&G.ui.toast){told=w;try{G.ui.toast(MSG[w]+'.')}catch(_){}}};upd();setInterval(upd,1000);(document.body?Promise.resolve():new Promise(r=>addEventListener('DOMContentLoaded',r))).then(()=>document.body.appendChild(m))}catch(_){}
    /* The tutorial going back to its first step (fresh() starts at 1) = the farm was reset (Settings > Start over,
       which swaps G.st without a reload, or a cleared save before this load): logged as 'reset' so calibration starts
       there and drops what came before. Reloading mid-tutorial rewinds only to step 12+ (loadState), not a reset. */
    let lastSc='',lastTut=null;{for(let i=ev.length-1;i>=0;i--)if(ev[i].tut!=null){lastTut=ev[i].tut;break}}
    tutCheck=()=>{const t=st().tut;if(t==null||t===lastTut)return;if(lastTut!=null&&t<lastTut&&t<=RESET_TUT)add('reset',{from:lastTut,to:t});lastTut=t;add('tut',{v:t})};
    setInterval(()=>{const sc=scenes();if(sc!==lastSc){lastSc=sc;add('scene',{sc})}tutCheck();flush()},1000);
    window.addEventListener('pointerdown',e=>{const u=G.ui;add('tap',{x:+(e.clientX/innerWidth).toFixed(3),y:+(e.clientY/innerHeight).toFixed(3),sc:scenes(),modal:!!(u&&u.modal)})},{capture:true,passive:true});
    document.addEventListener('visibilitychange',()=>{add(document.hidden?'hide':'show',{});flush()});
    window.addEventListener('pagehide',flush);
  }
  const data=(e=ev)=>({kind:'farmerjack-playlog',version:1,exported:new Date().toISOString(),build:FJ_BUILD,events:e});
  const prev=()=>{try{return JSON.parse(get(PREV)||'[]')}catch(_){return[]}};
  const api={on,wrap,add,flush,count:()=>ev.length,warning:()=>saveFail?'save':warn,tutCheck:()=>{if(on){try{tutCheck()}catch(_){}}},
    setOn(v){set(ON,v?'1':'0')},
    clear(){ev=[];set(DATA,'[]')},
    text:()=>JSON.stringify(data()),
    /* Download as a .json file; where downloads are blocked (some phone web views) copy it to the clipboard instead. */
    prevCount:()=>prev().length,
    download(which){flush();const txt=which==='prev'?JSON.stringify(data(prev())):api.text(),name='farmerjack-playlog-'+(which==='prev'?'previous-':'')+new Date().toISOString().slice(0,16).replace(/[:T]/g,'-')+'.json';
      try{const a=document.createElement('a');a.href=URL.createObjectURL(new Blob([txt],{type:'application/json'}));a.download=name;document.body.appendChild(a);a.click();setTimeout(()=>{URL.revokeObjectURL(a.href);a.remove()},1000);return'download'}catch(_){}
      try{navigator.clipboard.writeText(txt);return'clipboard'}catch(_){return'failed'}}};
  window.__playlog=api;return api})();
/* Rule calls go through these bindings (the scenes call them by name), so wrapping them here records every one.
   Nothing is wrapped when the log is off. */
if(PlayLog.on){
  actPlant=PlayLog.wrap('actPlant',actPlant);actWater=PlayLog.wrap('actWater',actWater);actHarvest=PlayLog.wrap('actHarvest',actHarvest);
  actFulfilOrder=PlayLog.wrap('actFulfilOrder',actFulfilOrder);actDeclineOrder=PlayLog.wrap('actDeclineOrder',actDeclineOrder);actStampCard=PlayLog.wrap('actStampCard',actStampCard);actOpenLetter=PlayLog.wrap('actOpenLetter',actOpenLetter);actSellBin=PlayLog.wrap('actSellBin',actSellBin);
  actBuyExpansion=PlayLog.wrap('actBuyExpansion',actBuyExpansion);actBuyLand=PlayLog.wrap('actBuyLand',actBuyLand);actPlaceBuilding=PlayLog.wrap('actPlaceBuilding',actPlaceBuilding);actCollectFlour=PlayLog.wrap('actCollectFlour',actCollectFlour);actPedDone=PlayLog.wrap('actPedDone',actPedDone);
  actHazel=PlayLog.wrap('actHazel',actHazel);actCast=PlayLog.wrap('actCast',actCast,r=>r&&r.cur?{known:fishLands(r.cur.sp)}:{});actCancelCast=PlayLog.wrap('actCancelCast',actCancelCast);actLandFish=PlayLog.wrap('actLandFish',actLandFish);
  actFishMiss=PlayLog.wrap('actFishMiss',actFishMiss);actChest=PlayLog.wrap('actChest',actChest);actSellFish=PlayLog.wrap('actSellFish',actSellFish);actBuyRod=PlayLog.wrap('actBuyRod',actBuyRod);actStockFish=PlayLog.wrap('actStockFish',actStockFish);actBuyMount=PlayLog.wrap('actBuyMount',actBuyMount);actBuyTackle=PlayLog.wrap('actBuyTackle',actBuyTackle);actWearTackle=PlayLog.wrap('actWearTackle',actWearTackle);
  actChop=PlayLog.wrap('actChop',actChop);actFell=PlayLog.wrap('actFell',actFell);actTrade=PlayLog.wrap('actTrade',actTrade);actSellWood=PlayLog.wrap('actSellWood',actSellWood);actBuyAxe=PlayLog.wrap('actBuyAxe',actBuyAxe);
  millAdd=PlayLog.wrap('millAdd',millAdd);
  /* Phase 2B rules */
  actFeedCoop=PlayLog.wrap('actFeedCoop',actFeedCoop);actFeedBarn=PlayLog.wrap('actFeedBarn',actFeedBarn);actBake=PlayLog.wrap('actBake',actBake);actCook=PlayLog.wrap('actCook',actCook);
  actWsMake=PlayLog.wrap('actWsMake',actWsMake);actWsCollect=PlayLog.wrap('actWsCollect',actWsCollect);actCollectEggs=PlayLog.wrap('actCollectEggs',actCollectEggs);actCollectMilk=PlayLog.wrap('actCollectMilk',actCollectMilk);
  actProdCancel=PlayLog.wrap('actProdCancel',actProdCancel);
  /* the Book's actProdCollect and actRedo are not wrapped: they call the rules below, which log the tap */
  actCollectKitchen=PlayLog.wrap('actCollectKitchen',actCollectKitchen);actPlaceDeco=PlayLog.wrap('actPlaceDeco',actPlaceDeco);actUpgrade=PlayLog.wrap('actUpgrade',actUpgrade);actUpgradeHome=PlayLog.wrap('actUpgradeHome',actUpgradeHome);
  actBuyNail=PlayLog.wrap('actBuyNail',actBuyNail);actBuyPouch=PlayLog.wrap('actBuyPouch',actBuyPouch);actPaidPouch=PlayLog.wrap('actPaidPouch',actPaidPouch);actNailAd=PlayLog.wrap('actNailAd',actNailAd);actUpgradeTool=PlayLog.wrap('actUpgradeTool',actUpgradeTool);actStartStudy=PlayLog.wrap('actStartStudy',actStartStudy);actCollectStudy=PlayLog.wrap('actCollectStudy',actCollectStudy);actHallGive=PlayLog.wrap('actHallGive',actHallGive);actHallOpen=PlayLog.wrap('actHallOpen',actHallOpen);actLandmarkGive=PlayLog.wrap('actLandmarkGive',actLandmarkGive);actLandmarkDone=PlayLog.wrap('actLandmarkDone',actLandmarkDone);actLandmarkTold=PlayLog.wrap('actLandmarkTold',actLandmarkTold);actDriveGive=PlayLog.wrap('actDriveGive',actDriveGive);actDriveExtra=PlayLog.wrap('actDriveExtra',actDriveExtra);actDriveBuy=PlayLog.wrap('actDriveBuy',actDriveBuy);actRibClaim=PlayLog.wrap('actRibClaim',actRibClaim);actWingGive=PlayLog.wrap('actWingGive',actWingGive);actWingClaim=PlayLog.wrap('actWingClaim',actWingClaim);actCafeSell=PlayLog.wrap('actCafeSell',actCafeSell);actClaimQuest=PlayLog.wrap('actClaimQuest',actClaimQuest);actClaimQuestChest=PlayLog.wrap('actClaimQuestChest',actClaimQuestChest);
  actClaimAch=PlayLog.wrap('actClaimAch',actClaimAch);actClaimAllAch=PlayLog.wrap('actClaimAllAch',actClaimAllAch);actClaimLogin=PlayLog.wrap('actClaimLogin',actClaimLogin);
  {const lu=levelUps;levelUps=function(){const ups=lu();ups.forEach(L=>PlayLog.add('level',{to:L}));return ups}}
  {const ot=orderTick;orderTick=function(...a){const o=ot(...a);if(o)PlayLog.add('order',{crop:o.crop,qty:o.qty,who:o.who});return o}}
  {const ct=carpTick;carpTick=function(){const r=ct();if(r)PlayLog.add('hazel',{lines:r.lines.map(l=>[l.id||l.k,l.n])});return r}}
}/*@/dev*/
