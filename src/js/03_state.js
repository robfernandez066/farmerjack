/* ================= STATE ================= */
/* the public build keeps its own farm, so trying it on the site that also holds the development build can't touch the farm there */
const KEY=/*@dev*/'farmerjack.v2'||/*@/dev*/'farmerjack.public';
/* Live updates (Rob, Dec 17): the phone app loads the hosted build. FJ_BUILD is stamped at deploy; the game polls version.json
   and offers a Restart card when a newer build is live. The app's first launch passes the old on-device save in #fjimport=. */
const FJ_BUILD='__BUILD__';
/* the version line in Settings (Rob, Jan 2): in the apps the number that Play Console and TestFlight show, put in by build.py --app; on the web the build stamp */
const FJ_APP='',verText=()=>'Version '+(FJ_APP||(FJ_BUILD.startsWith('__')?'dev':FJ_BUILD));
/* ===== Character look (Rob, Dec 17): pick ♂/♀, hairstyle, hat and colors at the start of a new farm.
   Every farmer sheet becomes a canvas texture rebuilt from layers + region masks (shirt/over/boots/hat/hair/skin key colors).
   Until the layered v25 art lands, the single sheets + heuristic masks recolor shirt, overalls and hat only. ===== */
const LOOK_SHEETS={farmer:{fw:32,fh:48,v25:'farm'},ffarmer:{fw:96,fh:80,v25:'fish'},lfarmer:{fw:96,fh:80,v25:'chop'},fmine22:{fw:96,fh:80,v25:'mine'}};
const LOOK_MASKS={farmer:'sprites/v17/chars/farmer_mask.png',ffarmer:'sprites/fishing/farmer_fishing_mask.png',lfarmer:'sprites/lumber/farmer_chop_mask.png',fmine22:'sprites/v22/farmer_mine_mask.png'};
const LOOK_REG={shirt:[255,0,0],over:[0,0,255],boots:[0,255,0],hat:[255,255,0],hair:[255,0,255],skin:[0,255,255]};
const LOOK_DEF={shirt:'#d33724',over:'#415783',boots:'#6b4228',hat:'#f6d55a',hair:'#803c14'};
const LOOK_PAL={shirt:['#d33724','#e8873a','#e8c24a','#4fa35a','#3f8fd6','#9a5bc4','#e07aa8','#f0ece0','#3d3d48'],over:['#415783','#2f6f80','#3f6e3a','#6b4a2f','#8a3a3a','#7a5aa8','#c9a46a','#4a4a58','#e8e0d0'],
  boots:['#6b4228','#3d2b2e','#a83a2a','#4a6a3a','#3f5f8f','#8a8a92','#c8a060'],hat:['#f6d55a','#d33724','#e8873a','#4fa35a','#3f8fd6','#9a5bc4','#e07aa8','#f0ece0','#3d3d48'],hair:['#803c14','#4a2a18','#2b1d16','#d8a24a','#f0d890','#c0502a','#e8e0d0','#6a6a72','#5a3a8a']};
const LOOK_HATS=['straw','cap','beanie','none'],LOOK_HAIRS=4;
function lookSt(){const st=G.st;if(!st.look)st.look={g:'m',hair:1,hat:'straw',c:{...LOOK_DEF},set:0};st.look.c={...LOOK_DEF,...(st.look.c||{})};return st.look}
/* the Tackle Box look worn in a slot (bob, rod, dock), or null for the plain one. st.tackle = {own: {id: true}, on: {slot: id}}, made with the first one bought */
const tackleOn=s=>{const t=G.st.tackle,k=t&&t.on[s];return k&&t.own[k]&&TACKLE[k]?k:null};
const lookV25=sc=>sc.textures.exists('lk25_farm_body_m');
function lookLayers(sc,k){const L=lookSt(),S=LOOK_SHEETS[k];if(!lookV25(sc))return [[k+'_src',k+'_mask']];const p='lk25_'+S.v25+'_',g=L.g,pick=b=>sc.textures.exists(b+'_'+g)?b+'_'+g:b,out=[[p+'body_'+g,p+'body_'+g+'_mask']];/* the Tackle Box rod goes over the rod in the hands, under hair and hat */if(k==='ffarmer'&&tackleOn('rod'))out.push([tackleOn('rod')+'_'+g,'']);
  const hf=p+'hair_'+L.hair+(L.hat!=='none'?'_'+L.hat:''),hr=sc.textures.exists(hf)?hf:pick(p+'hair_'+L.hair); /* hat-fitted hair when a hat is on */out.push([hr,hr+'_mask']);if(L.hat!=='none'){const ht=pick(p+'hat_'+L.hat);out.push([ht,ht+'_mask'])}return out}
function lookPaint(sc,k){const tex=sc.textures.get(k);if(!tex||!tex.__look)return;const cv=tex.getSourceImage(),ctx=cv.getContext('2d'),W=cv.width,H=cv.height,L=lookSt();ctx.clearRect(0,0,W,H);
  const tmp=document.createElement('canvas');tmp.width=W;tmp.height=H;const tc=tmp.getContext('2d',{willReadFrequently:true});
  lookLayers(sc,k).forEach(([ik,mk])=>{if(!sc.textures.exists(ik))return;tc.clearRect(0,0,W,H);tc.drawImage(sc.textures.get(ik).getSourceImage(),0,0);const id=tc.getImageData(0,0,W,H),d=id.data;
    if(sc.textures.exists(mk)){tc.clearRect(0,0,W,H);tc.drawImage(sc.textures.get(mk).getSourceImage(),0,0);const md=tc.getImageData(0,0,W,H).data,reg=new Int8Array(W*H).fill(-1),RK=Object.keys(LOOK_REG),sum=RK.map(()=>0),cnt=RK.map(()=>0),avg=RK.map(()=>[0,0,0]);
      for(let i=0;i<W*H;i++){const o=i*4;if(md[o+3]<128||d[o+3]<16)continue;const r=RK.findIndex(n=>{const c=LOOK_REG[n];return Math.abs(md[o]-c[0])<40&&Math.abs(md[o+1]-c[1])<40&&Math.abs(md[o+2]-c[2])<40});if(r<0)continue;reg[i]=r;sum[r]+=.299*d[o]+.587*d[o+1]+.114*d[o+2];avg[r][0]+=d[o];avg[r][1]+=d[o+1];avg[r][2]+=d[o+2];cnt[r]++}
      const tgt=RK.map((n,ri)=>{const c=L.c[n];if(!c)return null;const v=parseInt(c.slice(1),16),t=[v>>16,(v>>8)&255,v&255];/* FJ-008: the default swatch used to skip recoloring, so a hat drawn in another color (cap, beanie) showed its art color instead of the chosen swatch. Skip only when the art already matches. */if(c===LOOK_DEF[n]&&cnt[ri]){const a=avg[ri].map(x=>x/cnt[ri]);if(Math.abs(a[0]-t[0])+Math.abs(a[1]-t[1])+Math.abs(a[2]-t[2])<120)return null}return t});
      for(let i=0;i<W*H;i++){const r=reg[i];if(r<0||!tgt[r])continue;const o=i*4,lum=.299*d[o]+.587*d[o+1]+.114*d[o+2],f=lum/Math.max(1,sum[r]/cnt[r]),t=tgt[r];d[o]=Math.min(255,t[0]*f);d[o+1]=Math.min(255,t[1]*f);d[o+2]=Math.min(255,t[2]*f)}}
    tc.putImageData(id,0,0);ctx.drawImage(tmp,0,0)});tex.refresh()}
/* turn each loaded farmer sheet into a canvas texture with the same frames; sprites keep their reference, so repainting updates them live */
function lookInit(sc){Object.entries(LOOK_SHEETS).forEach(([k,S])=>{if(!sc.textures.exists(k)||sc.textures.get(k).__look)return;const src=sc.textures.get(k).getSourceImage(),W=src.width,H=src.height;sc.textures.renameTexture(k,k+'_src');
  const t=sc.textures.createCanvas(k,W,H);t.__look=1;let n=0;for(let y=0;y+S.fh<=H;y+=S.fh)for(let x=0;x+S.fw<=W;x+=S.fw)t.add(n++,0,x,y,S.fw,S.fh)});lookApply(sc)}
function lookApply(sc){Object.keys(LOOK_SHEETS).forEach(k=>lookPaint(sc,k))}
/* Phaser listens for touch, mouse and keys on the whole window, so a tap on a page element over the canvas also presses the game button
   under it. Every page card that takes taps goes through this. */
function domShield(d){for(const t of ['touchstart','touchmove','touchend','touchcancel','mousedown','mousemove','mouseup','pointerdown','pointermove','pointerup','pointercancel','wheel','keydown','keyup'])d.addEventListener(t,e=>e.stopPropagation(),{passive:true})}
function fjUpdCheck(){if(FJ_BUILD.startsWith('__')||!/^https?:/.test(location.protocol)||document.getElementById('fjupd'))return;
  fetch(new URL('version.json?t='+Date.now(),location.href.split(/[?#]/)[0])/* beside this page, whatever its base address is */,{cache:'no-store'}).then(r=>r.ok?r.json():null).then(j=>{if(!j||!j.v||j.v===FJ_BUILD||document.getElementById('fjupd'))return;
    const d=document.createElement('div');d.id='fjupd';d.style.cssText='position:fixed;left:50%;bottom:max(18px,env(safe-area-inset-bottom));transform:translateX(-50%);z-index:98;background:#f6e7c8;border:3px solid #3d2b2e;border-radius:10px;padding:10px 12px;display:flex;gap:12px;align-items:center;font:20px Tiny5,VT323,monospace;color:#4a2f22;box-shadow:0 4px 0 #3d2b2e';
    d.innerHTML='<span>Update ready!</span><button style="font:inherit;background:#8fdc5f;color:#24401a;border:3px solid #3d2b2e;border-radius:8px;padding:6px 14px">Restart</button><span style="cursor:pointer;padding:0 4px">x</span>';
    d.children[1].onclick=()=>{save();/* unsaved play would be lost */if(FarmSave.failing()){d.remove();FarmSave.warn();return}location.reload()};d.children[2].onclick=()=>d.remove();domShield(d);document.body.appendChild(d)}).catch(()=>{})}
setTimeout(fjUpdCheck,8000);setInterval(fjUpdCheck,180000);document.addEventListener('visibilitychange',()=>{if(!document.hidden)setTimeout(fjUpdCheck,1500)});
function fresh(){return{v:2,px:1,sd0:dayIdx(),made:{},gold:0,xp:0,level:1,toff:0,dev:{adSkip:false,packs:false},seeds:{wheat:6,carrot:0,turnip:0,pumpkin:0,strawberry:0},items:{turnip:0,carrot:0,wheat:0,bread:0,pumpkin:0,strawberry:0,jam:0,preserve:0,egg:0,custard:0,stew:0,pie:0},friend:{},deco:[],nails:0,coop:freshCoop(),mill:freshMill(),carp:freshCarp(),shop:{day:'',ads:0,own:{}},seen:0,smith:freshSmith(),kitch:freshKitch(),plots:INIT_PLOTS.map(([c,r])=>({c,r,crop:null,w:false,t:0})),exp:0,tut:1,cam:false,order:null,nextOrder:0,music:true,zoom:1,vis:0,fish:freshFish(),lum:freshLum()}}
function freshFish(toff=0){return{sta:EN_FIRST,t:Date.now()+toff,rod:0,tok:0,bag:{},log:{},pity:0,bait:0,boost:{green:0,lucky:0,friendly:0,quick:0},day:'',adUsed:false,deal:'green',autoOn:false,force:null,autoWin:false,tut:0}}
function loadState(){return farmMigrate(FarmSave.load()||fresh())}
/* brings a farm from any earlier version up to date; every farm passes through here, also one from a farm code or a copy */
function farmMigrate(s){if(!Number.isFinite(s.gold))s.gold=0;if(!s.px){(s.plots||[]).forEach(p=>p.c--);s.px=1} /* Rob: plots shifted 1 col left to line up with the fence */
  if(s.tut>=1&&s.tut<=11){const f=fresh();f.music=s.music;/* the farmer picked, the sound levels and the comfort switches stay */['look','vol','sfx','vib','calm'].forEach(k=>{if(s[k]!=null)f[k]=s[k]});s=f}
  /* Step 16 (the first wheat goes to the bin) comes before the villager and level 2, so it is resumed as it is. A farm at the later steps but still at level 1 was
     put there by a load that took 16 for one of them: it goes back to the sale. */
  if(s.tut===16||(s.tut>=12&&s.tut<99&&s.level<2)){s.tut=16;s.cam=false}
  else if(s.tut>=12&&s.tut<99){s.tut=!s.cam?12:(s.exp===0?13:15);if(s.tut===13&&s.gold<EXPANSIONS[0].cost)s.gold=EXPANSIONS[0].cost}
  if(!s.mill)s.mill=freshMill();if(!s.carp)s.carp=freshCarp();if(s.carp.req&&s.carp.req.lines.some(l=>l.k!=='item'))s.carp.req=null;if(s.nails==null)s.nails=0;if(s.items.bread==null)s.items.bread=0;Object.keys(CROPS).forEach(k=>{if(s.items[k]==null)s.items[k]=0;if(s.seeds[k]==null)s.seeds[k]=0});if(s.mill.lv==null)s.mill.lv=0;
  if(s.tackle){const T=s.tackle={own:{},on:{},...s.tackle},was=k=>TACKLE_WAS[k]||k;T.own=Object.fromEntries(Object.keys(T.own).map(k=>[was(k),true]));Object.keys(T.on).forEach(x=>T.on[x]=was(T.on[x]))}
  if(!s.shop)s.shop={day:'',ads:0,own:{}};if(!s.shop.own)s.shop.own={};if(!s.smith)s.smith=freshSmith();if(!s.kitch)s.kitch=freshKitch();if(!s.coop)s.coop=freshCoop();if(!s.friend)s.friend={};if(s.level>1&&s.xp<xpFor(s.level))s.xp=xpFor(s.level);if(!s.deco)s.deco=[];if(!s.barn)s.barn=freshBarn();['custard','stew','pie','cheese','butter','cornbread','bpie','muffin','soap','mocha','cocoacake','vpud','bouquet'].forEach(k=>{if(s.kitch.out[k]==null)s.kitch.out[k]=0});['jam','preserve','egg','custard','stew','pie','milk','cheese','butter','honey','honeycake','apple','peach','cornbread','bpie','muffin','truffle','soap','wool','cloth','rug','sweater','coffee','cocoa','vanilla','orchid','mocha','cocoacake','vpud','bouquet'].forEach(k=>{if(s.items[k]==null)s.items[k]=0});if(s.kitch&&s.kitch.out&&s.kitch.out.honeycake==null)s.kitch.out.honeycake=0;if(!s.fish)s.fish=freshFish(s.toff||0);if(!s.lum)s.lum=freshLum(s.toff||0);if(!Number.isFinite(s.lum.planks))s.lum.planks=0;/* saves from the old Mill build panel can hold null planks (NaN); null nails are reset to 0 above */['bag','log'].forEach(b=>Object.keys(s.fish[b]).forEach(k=>{if(!FISH[k])delete s.fish[b][k]}));
  /* Free placement (Dec 21): whether a sprinkler blocks a plot is worked out from the sprinkler itself, not stored. */
  (s.plots||[]).forEach(p=>{delete p.sk});
  /* nothing gives gold back any more (Rob, Dec 23), so what old pieces cost needs no list */delete s.oldPaid;delete s.sprkLg;
  /* The Greenhouse grows exotics only (Rob, Dec 22): an ordinary crop left in a bed from before that goes to the inventory */
  /* The town moved onto the farm (Rob, Dec 22): the town sign is gone */
  if(s.bpos)delete s.bpos.town;
  s.deco.forEach(o=>{if(o.k==='greenhouse')(o.s||[]).forEach((x,i)=>{if(x&&CROPS[x.k]){s.items[x.k]+=GH_YIELD;o.s[i]=null}})});
  /* The grass field (Rob, Dec 22): the road and the pond are pieces now. Every farm gets them once, where they were painted before; the road lies under whatever
     already stands there. */
  if(!s.grass){s.grass=1;const L=DEFAULT_LAYOUT,put=(k,c,r)=>s.deco.push({k,c,r}),block=([c0,r0,c1,r1])=>{for(let r=r0;r<=r1;r++)for(let c=c0;c<=c1;c++)put('path_dirt',c,r)};
    L.road.forEach(block);if(!(s.bpos&&s.bpos.home))block(L.walk);L.pieces.forEach(p=>put(...p));if(s.seenB)s.seenB.path_dirt=s.seenB.farm_pond=1}
  /* A hall that was whole before it came with the Golden Weathervane: the gift is waiting in the Build list, once */
  if(s.hall&&s.hall.cur>=HALL.length&&!s.hall.claimed){s.hall.claimed=1;s.festOwn=s.festOwn||{};s.festOwn[HALL_GIFT]=(s.festOwn[HALL_GIFT]||0)+1}
  if(!s.made)s.made=madeSeed(s);if(!s.mill.v2&&!s.mill.built)s.mill.v2=1;/* v2 = the Mill makes flour (Dec 20); built Mills migrate in bakeryMigrate() once the farm is up */
  /* sheep bought when there were only ever two (Rob, Dec 27): the Barn's level gives the others */if(s.barn.sheep)flockFill(s.barn);
  studyFromRanks(s);plotsTrim(s);return s}
/* PLAYTEST SAVES ONLY (Rob, Dec 24): delete this function and its call in loadState before the public release. The Monger sold 5 ranks of the boosts that are now
   researched; each rank over his 2 becomes the two studies worth the same. Nothing is refunded and no bonus changes. */
function studyFromRanks(s){const B=s.fish.boost;Object.entries(STUDY).forEach(([row,R])=>{const top=BOOSTS[R.boost].costs.length,over=(B[R.boost]||0)-top;if(over<=0)return;
  s.study=s.study||{n:{},run:null};s.study.n[row]=Math.min(R.gold.length,(s.study.n[row]||0)+2*over);B[R.boost]=top;
  /* nothing left to study in this row */const r=s.study.run;if(r&&r.row===row&&s.study.n[row]>=R.gold.length)s.study.run=null})}
/* A farm that bought the last expansion while it gave 6 plots has 52: it gives back the plots over PLOT_MAX (Rob, Dec 23: 50 for everyone). First the ones out of
   reach of every sprinkler, the loosest first (fewest plots beside it), so two lined-up sprinklers keep their fields whole; then stored ones; then the empty ones.
   Never one under a sprinkler. Nothing growing is lost: a ripe crop goes to the inventory (a golden one pays its gold), an unripe one gives its seed back. */
function plotsTrim(s){const total=()=>s.plots.length+(s.bag||[]).length+(s.plotStock||0);if(s.exp<EXPANSIONS.length||total()<=PLOT_MAX)return;
  const sp=s.deco.filter(o=>o.k==='sprinkler'),reach=(p,R)=>sp.some(o=>Math.abs(o.c-p.c)<=R&&Math.abs(o.r-p.r)<=R),beside=p=>s.plots.filter(q=>Math.abs(q.c-p.c)+Math.abs(q.r-p.r)===1).length,
    /* the best one to give back; on a tie the newest */pick=(L,by)=>L.reduce((a,p)=>{if(!a)return p;const x=by(p),y=by(a),i=x.findIndex((v,j)=>v!==y[j]);return i<0||x[i]<y[i]?p:a},null),
    cur=G.st;G.st=s;/* the growth rules read the farm's boosts */
  try{while(total()>PLOT_MAX){let from=s.plots,p=pick(from.filter(q=>!reach(q,SPRK_R)),q=>[beside(q),+!!q.crop]);
    if(!p&&s.plotStock>0){s.plotStock--;continue}
    if(!p&&(s.bag||[]).length){from=s.bag;p=pick(from,q=>[+!!q.crop])}
    if(!p)p=pick(from.filter(q=>!reach(q,0)),q=>[+!!q.crop]);
    if(!p)return;
    from.splice(from.indexOf(p),1);if(!p.crop)continue;
    if(plotStage(p)===3){s.items[p.crop]=(s.items[p.crop]||0)+1;noteMade(p.crop,1);if(p.g)s.gold+=goldenPay(p.crop)}else s.seeds[p.crop]=(s.seeds[p.crop]||0)+1}}
  finally{G.st=cur}}
/* Design review (Rob, Dec 20): lifetime "made" count per item (harvested, collected or picked; never bought or gifted).
   Hazel's daily request, the Town Board and Mabel only ask for items made at least once. Saves from before this
   start with everything the player owns or has stats for, plus every crop unlocked at their level, so nobody's variety shrinks. */
function madeSeed(s){const m={},st=s.stats||{},on=(k,c)=>{if(c)m[k]=1};Object.keys(s.items||{}).forEach(k=>on(k,s.items[k]>0));Object.keys(CROPS).forEach(k=>on(k,s.tut>=99&&CROPS[k].unlock<=s.level&&!(typeof EXO!=='undefined'&&EXO[k])));
  on('bread',st.bread>0||(s.mill&&s.mill.built));on('egg',st.egg>0||(s.coop&&s.coop.built&&!s.coop.first));on('milk',st.milk>0);on('honey',st.honey>0);on('wool',s.barn&&s.barn.sfirst);return m}
function noteMade(k,n){const st=G.st;if(!st.made)st.made={};st.made[k]=(st.made[k]||0)+(n||1)}
const madeOnce=k=>!!(G.st.made&&G.st.made[k]>0);
/* Rob (Dec 20) chain hints: some buildings unlock from the first of an item, not a level. Hidden in Build mode until then; the hint names the item first */
const CHAIN={bakery:['flour',"Fresh flour! Let's build a Bakery."],creamery:['milk',"Fresh milk! Let's build a Creamery."],loom:['wool',"Soft wool! Let's build a Loom."],tailor:['cloth',"Fine cloth! Let's build a Tailor."]};
function chainOpen(k){const c=CHAIN[k];if(!c)return true;const st=G.st;/* one that is placed or in storage always counts */return madeOnce(c[0])||(st.deco||[]).some(o=>o.k===k)||(st.store||[]).some(o=>o.k===k)||(k==='bakery'&&madeOnce('bread'))}
/* Mill -> flour save migration (Rob, Dec 20): a save that already has a Mill gets a free Bakery placed near it; bread
   waiting in the Mill goes to the barn, bread still grinding moves to the Bakery queue; a Mill tutorial in progress
   restarts at the flour step. Runs once, when the farm scene is up (it needs the farm layout to find a free spot). */
function bakeryMigrate(){const st=G.st,m=st.mill;if(!m||m.v2)return false;m.v2=1;if(!m.built)return true;m.first=false;if(m.tut>=2&&m.tut<99)m.tut=2;
  const queued=m.q.slice(),ready=m.out;m.q=[];m.out=0;if(ready>0){st.items.bread=(st.items.bread||0)+ready;noteMade('bread',ready)}
  let o=bakeryObj();if(!o){const d=decoOf('bakery'),mc=Math.round(MILL_X/T),mr=Math.round(MILL_Y/T);for(let rad=2;rad<24&&!o;rad++)for(let dr=-rad;dr<=rad&&!o;dr++)for(let dc=-rad;dc<=rad&&!o;dc++){if(Math.max(Math.abs(dc),Math.abs(dr))!==rad)continue;if(quietTile(mc+dc,mr+dr)&&quietTile(mc+dc+2,mr+dr)&&quietTile(mc+dc,mr+dr-1)&&quietTile(mc+dc+2,mr+dr-1)&&tileFree(mc+dc,mr+dr,d)){o={k:'bakery',c:mc+dc,r:mr+dr,f1:1};st.deco.push(o)}}}
  if(o){o.q=o.q||[];o.f1=1;queued.forEach(t=>o.q.push({k:'bread',s:now(),t}))}else{/* no free tile near the Mill: the Bakery waits in Build mode (free, already unlocked) and its walkthrough is queued to place it; queued bread is kept as bread */if(queued.length){st.items.bread=(st.items.bread||0)+queued.length;noteMade('bread',queued.length)}st.gq=st.gq||[];if(!st.gq.includes('b_bakery'))st.gq.push('b_bakery')}
  if(!st.made)st.made={};if(!st.made.flour)st.made.flour=1;return true}
/* Loom -> Tailor save migration (Rob, Dec 23): a farm whose Loom still made sweaters and rugs gets a free Tailor beside it. Those on the Loom move over and end when
   they would have; cloth stays. Every batch keeps what it was paid with (p), so a cancel gives back exactly that. With no room, or with the Loom itself in storage, the
   Tailor waits in storage with its batches, and nothing makes the player place it (opt). Once per Loom (v 2), when the farm scene is up: it needs the farm's layout. */
const WOOL_V1={cloth:{wool:3},sweater:{wool:2,cloth:1},rug:{cloth:2}};
function tailorMigrate(){const st=G.st,l=loomObj();if(!l||l.v)return false;l.v=2;
  const q=l.q||[],mine=x=>!!TAILOR_R[x.k];q.forEach(x=>{if(WOOL_V1[x.k])x.p=WOOL_V1[x.k]});if(l.q)l.q=q.filter(x=>!mine(x));
  if(st.last&&TAILOR_R[st.last.loom]){st.last.tailor=st.last.loom;st.last.loom='cloth'}
  const d=decoOf('tailor'),o={k:'tailor',c:l.c,r:l.r,q:q.filter(mine)},free=(c,r)=>{for(let i=0;i<d.w;i++)for(let j=0;j<d.rows;j++)if(!quietTile(c+i,r-j))return false;return tileFree(c,r,d)};
  const at=st.deco.includes(l)?[3,-3,4,-4].map(x=>[l.c+x,l.r]).find(([c,r])=>free(c,r))||nearTile(l.c,l.r,free,24):null;
  if(at){[o.c,o.r]=at;st.deco.push(o)}else{o.opt=1;(st.store=st.store||[]).push(o)}
  return true}
// ---- mill + carpenter helpers ----
function freshMill(){return{built:false,q:[],out:0,tut:0,first:true,v2:1}}
/* ---- Produce Peddler (Rob, Dec 17): rolls in on a horse wagon 1-2x a day from L10, stays a while, sells 3 basic crops so endgame plots stay free. Not a villager slot (like Hazel) [timings are guesses] ---- */
const PED_UNLOCK=10,PED_STAY=45*60000,PED_GAP=[4*3600000,9*3600000],PED_CAP=100,PED_B=[[10,0],[25,.05],[50,.1]],PED_X=25.5*T,PED_NAME='Pete the Peddler';
function pedSt(){const st=G.st;if(!st.ped)st.ped={t0:0,t1:0,next:0,items:[]};return st.ped}
const pedHere=()=>{const st=G.st,p=pedSt(),tn=now();return st.level>=PED_UNLOCK&&st.tut>=99&&tn>=p.t0&&tn<p.t1&&p.items.length>0};
function pedPrice(k){const L=G.st.level;return Math.max(1,Math.round(CROPS[k].sell*2*(1+Math.min(.5,.02*Math.max(0,L-PED_UNLOCK)))))}
function pedCost(k,n,d){return Math.round(pedPrice(k)*n*(1-d))}
function pedPool(){const st=G.st,ks=Object.keys(CROPS).filter(k=>CROPS[k].unlock<=st.level&&!(typeof EXO!=='undefined'&&EXO[k]));if(ks.length<2)return ks;const top=ks.reduce((a,k)=>CROPS[k].unlock>CROPS[a].unlock?k:a,ks[0]);return ks.filter(k=>k!==top)}
function pedNeed(){const st=G.st,n={};if(st.order)orderLines(st.order).forEach(l=>{if(CROPS[l.crop])n[l.crop]=2});((st.carp&&st.carp.req&&st.carp.req.lines)||[]).forEach(l=>{if(CROPS[l.id])n[l.id]=(n[l.id]||0)+1});Object.values(RECIPES).forEach(R=>Object.keys(R.need).forEach(i=>{if(CROPS[i])n[i]=(n[i]||0)+.3}));((st.wagon&&st.wagon.cr)||[]).forEach(c=>{if(CROPS[c.k]&&!c.done)n[c.k]=(n[c.k]||0)+1});return n}
function pedRoll(){const need=pedNeed(),left=pedPool(),pick=[],w=k=>1+(need[k]||0)*2;while(pick.length<3&&left.length){let r=grand()*left.reduce((a,k)=>a+w(k),0),i=0;for(;i<left.length-1;i++){r-=w(left[i]);if(r<=0)break}pick.push({k:left.splice(i,1)[0],n:0})}return pick}
function pedTick(){const st=G.st;if(st.level<PED_UNLOCK||st.tut<99)return false;const p=pedSt(),tn=now();if(!p.next){p.next=tn+90000;save()}if(tn>=p.next&&tn>=p.t1){p.t0=tn;p.t1=tn+PED_STAY;p.next=p.t1+PED_GAP[0]+grand()*(PED_GAP[1]-PED_GAP[0]);p.items=pedRoll();save()}return pedHere()}
/* Rob (Dec 20): Pete's return timer restarts from the moment he leaves (All done or sold out). His gap was rolled when he arrived, so no new roll */
function pedDepart(tn){const p=pedSt();if(!(tn<p.t1))return false;p.next=tn+Math.max(0,p.next-p.t1);p.t1=tn;return true}
/* buying from Pete is the shared rule actPedBuy (04b_rules.js) */
function freshCarp(){return{req:null,doneDay:'',first:true,intro:false}}
function millSync(){const m=G.st.mill,tn=now();let n=0;while(m.q.length&&m.q[0]<=tn){m.q.shift();n+=FLOUR_N;m.first0=millMs()}if(n){m.out+=n;save()}return n}/* m.out = flour ready */
const millSlots=()=>MILL_UP[G.st.mill.lv||0].slots,millMs=()=>Math.round(FLOUR_MS*(1-jb('moonfin')-pb('prod')));
function millAdd(){const st=G.st,m=st.mill;millSync();if((st.items.wheat||0)<FLOUR_WHEAT||m.q.length>=millSlots())return false;st.items.wheat-=FLOUR_WHEAT;
  const tn=now(),last=m.q.length?m.q[m.q.length-1]:tn;const dur=m.first?FLOUR_FIRST_MS:millMs();m.q.push(Math.max(tn,last)+dur);if(m.q.length===1)m.first0=dur;m.first=false;save();return true}
const carpDue=()=>{const st=G.st;return st.level>=CARP_UNLOCK&&st.tut>=99&&st.carp.doneDay!==dayKey()};
function makeCarpReq(){const st=G.st,L=st.level;
  // Rob: farm goods only, never fish/logs/planks (stamina could already be spent and the request would sit for a day)
  /* Dec 20 (Rob): Hazel asks only for items made at least once; amounts unchanged */
  if(st.carp.first)return{lines:[{k:'item',id:'wheat',n:10},{k:'item',id:'carrot',n:4},{k:'item',id:'turnip',n:4}].filter(l=>madeOnce(l.id)||l.id==='wheat'),gold:100,xp:120,nails:2}; /* lighter first request keeps the Mill inside the first hour (balance pass) */
  const lines=[{k:'item',id:'wheat',n:6+L}];
  lines.push(madeOnce('bread')&&hasBakery()&&grand()<.6?{k:'item',id:'bread',n:1+Math.floor(L/5)}:{k:'item',id:'carrot',n:6+L});
  {const late=['turnip'].concat(L>=8?['pumpkin']:[],L>=10?['strawberry']:[],L>=14?['corn']:[],L>=16?['blueberry']:[],L>=17?['sunflower']:[],L>=20?['lavender']:[]).filter(k=>madeOnce(k));if(late.length){const id=late[grand()*late.length|0],sl=CROPS[id].grow>=600;lines.push({k:'item',id,n:sl?3+Math.floor(L/3):6+L})}}
  return{lines,gold:120,xp:60+10*L,nails:2}}
const fishOf=r=>Object.keys(FISH).filter(k=>FISH[k].r>=r).sort((a,b)=>FISH[a].r-FISH[b].r||FISH[a].tok-FISH[b].tok);
function lineHave(l){const st=G.st;if(l.k==='item')return st.items[l.id]||0;if(l.k==='logs')return st.lum.logs||0;return fishOf(l.r).reduce((a,k)=>a+(st.fish.bag[k]||0),0)}
function lineTake(l){const st=G.st;if(l.k==='item')st.items[l.id]-=l.n;else if(l.k==='logs')st.lum.logs-=l.n;else{let n=l.n;fishOf(l.r).forEach(k=>{const t=Math.min(n,st.fish.bag[k]||0);if(t){st.fish.bag[k]-=t;n-=t}})}}
const lineName=l=>l.k==='item'?ITEM(l.id).name:l.k==='logs'?'Logs':(l.r?'Rare+ fish':'Any fish');
const lineIcon=l=>l.k==='item'?'item_'+l.id:l.k==='logs'?'ilog':(l.r?'fish_trout':'fish_minnow');
// ---- shop + ads helpers ----
/* Can things be bought? In the development build from the test store, in the apps from Apple or Google (03c_store.js sets appStore), nowhere else. owns(k): the test store keeps
   what was bought in the farm, Apple's store knows it by itself */
let appStore=null;const storeOn=()=>TEST_STORE||!!appStore,owns=k=>TEST_STORE?!!G.st.shop.own[k]:!!appStore&&appStore.has(k);
/* the price to show; null = it can't be bought right now */const storePrice=id=>TEST_STORE?PRODUCTS[id].price:appStore&&appStore.price(id);
/* are there rewarded ads? In the development build a stand-in, in the apps real ones shown by their own part (app/plugins/fj-ads), never on the website */
const adPlug=()=>{const c=typeof window==='undefined'?null:window.Capacitor;return(c&&c.Plugins&&c.Plugins.FjAds)||null},adsOn=()=>TEST_STORE||!!adPlug();
const ownSkip=()=>owns('adSkip')||!!devSt().adSkip,ownAuto=id=>owns(id)||!!devSt().packs;/* id: autoFish | autoChop | autoMine */
/* Rob (Dec 23): every cast is reeled in by hand; only with auto-fishing bought does a species already caught land by itself */
const fishLands=sp=>{const f=G.st.fish;return ownAuto('autoFish')&&f.tut>=2&&f.log[sp]>0};
/* a decor piece of a paid cosmetic set can be placed once the set is owned; where Apple sells it, what a farm code says about it counts for nothing */const setOwned=d=>!d.set||owns(d.set)||!!(!appStore&&G.st.shop.own[d.set]||devSt().packs);
/* a pack (own: what it holds) is offered only while the player has none of it, so nobody pays twice */const packOpen=id=>!PRODUCTS[id].own.some(owns);
function shopDaily(){const s=G.st.shop,k=dayKey();if(s.day===k)return false;s.day=k;s.ads=0;s.spd=0;if(G.st.smith)G.st.smith.bought=0;save();return true}
/* Rob (Dec 17): rewarded speed-up finishes the item in the oven; the rest of the queue moves up by the same time [5/day is a guess] */
const SPD_MAX=5,spdLeft=()=>{if(!adsOn())return 0;shopDaily();return Math.max(0,SPD_MAX-(G.st.shop.spd||0))};
function prodSkip(b){const st=G.st;if(spdLeft()<=0)return false;if(b==='mill'){const m=st.mill;millSync();if(!m.q.length)return false;const rem=m.q[0]-now();m.q=m.q.map(e=>e-rem);millSync()}else{const k=st.kitch;kitchSync();if(!k.q.length)return false;const rem=k.q[0].e-now();k.q.forEach(x=>x.e-=rem);kitchSync()}st.shop.spd=(st.shop.spd||0)+1;save();return true}
/* Bake Max (Rob): as many as wheat and free slots allow */
function millMax(){const st=G.st,m=st.mill;millSync();return Math.max(0,Math.min(Math.floor((st.items.wheat||0)/FLOUR_WHEAT),millSlots()-m.q.length))}
/* stamps on the card; the next piece a full card gives, or null = the player picks */
const stamps=()=>G.st.shop.stamps||0,stampNext=()=>STAMP_DECO[G.st.shop.stampGot||0]||null;
/* gold in the top bar: from a million on three digits, 1.49M, 14.9M, 149M, 1.49B (rounded down), as the full number does not fit */
const goldStr=n=>{const f=(d,s)=>{const k=n<d*10?2:n<d*100?1:0,m=10**k;return(Math.floor(n/d*m)/m).toFixed(k)+s};return n<1e6?String(n):n<1e9?f(1e6,'M'):f(1e9,'B')};
const adsLeft=()=>{if(!adsOn())return 0;shopDaily();return Math.max(0,AD_ORDER_MAX-G.st.shop.ads)};
/* false = refused (the pouch, when the day or week turned over while the store was open): nothing was given */
function grantProduct(id){/*@dev*/if(id==='nails'){if(!actBuyPouch().ok)return false}else(PRODUCTS[id].own||[id]).forEach(k=>G.st.shop.own[k]=true);save();return true;/*@/dev*/return false}
/* pouches left this week (shop.pw = {wk, n bought}); the week starts Monday midnight ET (day 0 = a Thursday) */
const weekKey=()=>Math.floor((dayIdx()+3)/7),pouchesLeft=()=>{if(!storeOn())return 0;const p=G.st.shop.pw;return POUCH_WEEK-(p&&p.wk===weekKey()?p.n:0)},nailAdLeft=()=>adsOn()&&G.st.shop.nailAd!==dayKey();
// ---- Blacksmith + Jam Kitchen helpers ----
function freshSmith(){return{tools:{can:0,scythe:0,dibber:0},bought:0,intro:false}}
const toolLv=k=>(G.st&&G.st.smith&&G.st.smith.tools[k])||0,toolV=k=>{const l=toolLv(k);return l?TOOLS_UP[k].v[l-1]:0};
const toolName=k=>(toolLv(k)?TOOL_TIERS[toolLv(k)]+' ':'')+TOOLS_UP[k].name;
const nailsLeft=()=>{shopDaily();return Math.max(0,NAIL_DAY-G.st.smith.bought)};
/* what today's next gold nail costs (the last price once they are sold out) */
const nailPrice=()=>{shopDaily();return NAIL_PRICES[Math.min(G.st.smith.bought,NAIL_DAY-1)]};
function freshKitch(){return{built:false,q:[],out:{honeycake:0,jam:0,preserve:0,custard:0,stew:0,pie:0,cheese:0,butter:0},first:true}}
/* ---- recipe book (round 6): every recipe in the game, in the order the player meets them ---- */
const BOOK=[{r:'bread',b:'bake'},{r:'jam',b:'kitch'},{r:'preserve',b:'kitch'},{r:'stew',b:'kitch'},{r:'pie',b:'bake'},{r:'custard',b:'kitch',need:'coop'},{r:'butter',b:'cream'},{r:'cheese',b:'cream'},{r:'honeycake',b:'bake',need:'hive'},{r:'cornbread',b:'bake'},{r:'bpie',b:'bake'},{r:'muffin',b:'bake',need:'coop'},{r:'soap',b:'kitch',need:'hive'}];
function bookInfo(e){if(e.b==='cream')return creamInfo(e);if(e.b==='bake')return bakeInfo(e);const st=G.st,mill=e.b==='mill',R=mill?{name:GOODS.flour.name,need:{wheat:FLOUR_WHEAT}}:RECIPES[e.r],ms=mill?millMs():Math.round(R.ms*kitchMul()*(1-jb('moonfin')-pb('prod')));
  let hint=null;if(mill&&!st.mill.built)hint=`Build the Mill (level ${MILL_UNLOCK})`;else if(!mill&&R.lv&&st.level<R.lv)hint=`Reach level ${R.lv}`;else if(!mill&&R.learn&&!learned(e.r))hint=`${vill(R.learn).name} teaches this at 3 hearts`;else if(!mill&&!st.kitch.built)hint=`Build the Jam Kitchen (level ${KITCH_UNLOCK})`;
  else if(e.need==='coop'&&!st.coop.built)hint=`Build the chicken coop (level ${COOP_UNLOCK})`;else if(e.need==='barn'&&!st.barn.built)hint=`Build the dairy barn (level ${BARN_UNLOCK})`;else if(e.need==='hive'&&!(st.deco||[]).some(o=>o.k==='beehive')&&!(st.items.honey>0))hint=`Place a beehive (Build, level ${HIVE_LV})`;else if(e.need==='gh'&&!hasGH()&&!Object.keys(R.need).some(i=>EXO[i]&&st.items[i]>0))hint='Build the Greenhouse';
  const can=!hint&&(mill?(st.items.wheat||0)>=FLOUR_WHEAT&&st.mill.q.length<millSlots():kitchCan(e.r));
  return{name:R.name,need:R.need,ms,bld:mill?'Mill':'Jam Kitchen',known:!hint,hint,can,full:!hint&&(mill?st.mill.q.length>=millSlots():st.kitch.q.length>=kitchSlots())}}
/* the Recipe Book page that says how to learn k, when its building stands but can't make it yet; -1 = nothing to learn */
function bookPage(k){const i=BOOK.findIndex(e=>e.r===k),e=BOOK[i];return e&&(e.b==='kitch'?G.st.kitch.built:e.b==='bake'&&hasBakery())&&bookInfo(e).hint?Math.floor(i/4):-1}
function bakeInfo(e){const st=G.st,o=bakeryObj(),R=RECIPES[e.r],ms=e.r==='bread'&&o&&!o.f1?BAKE_FIRST_MS:Math.round(R.ms*(1-pb('prod')));let hint=null;
  if(!st.mill.built)hint=`Build the Mill (level ${MILL_UNLOCK})`;else if(!o)hint='Build the Bakery';else if(R.lv&&st.level<R.lv)hint=`Reach level ${R.lv}`;else if(R.learn&&!learned(e.r))hint=`${vill(R.learn).name} teaches this at 3 hearts`;else if(R.first&&!madeOnce(R.first))hint=`Collect your first ${GOODS[R.first].name.toLowerCase()}`;
  const full=!!o&&(o.q||[]).length>=bakeSlots(),can=!hint&&!full&&Object.entries(R.need).every(([n,q])=>(st.items[n]||0)>=q);
  return{name:R.name,need:R.need,ms,bld:'Bakery',known:!hint,hint,can,full:!hint&&full}}
function creamInfo(e){const st=G.st,o=creamObj(),R=CREAM_R[e.r],ms=Math.round(R.ms*(o?wsUp(o).mul:1)*(1-pb('prod')));let hint=null;
  if(!st.barn.built)hint=`Build the dairy barn (level ${BARN_UNLOCK})`;else if(!o)hint=`Place a Creamery (Build, level ${decoOf('creamery').lv})`;
  const full=!!o&&(o.q||[]).length>=wsUp(o).slots,can=!hint&&!full&&Object.entries(R.need).every(([n,q])=>(st.items[n]||0)>=q);
  return{name:GOODS[e.r].name,need:R.need,ms,bld:'Creamery',known:!hint,hint,can,full:!hint&&full}}
/* ---- the town pieces on the farm: Mabel's stall (daily stock + one wanted good), the wishing well, the town request on the quest board, Mayor Maple. Numbers are guesses. ---- */
const TOWN_UNLOCK=9,T_WANT=1.5,T_WANT_MAX=10,FOUNT_UNLOCK=16,FOUNT_COST={gold:2500,planks:8,nails:2};
function townSt(){const st=G.st;if(!st.town)st.town={day:'',bought:{},sold:0,wish:''};const t=st.town;if(t.day!==dayKey()){t.day=dayKey();t.bought={};t.sold=0}return t}
/* The same facts without opening the day's state, for bubbles that are checked all the time */
const wishLeft=()=>{const t=G.st.town||{};return t.wish!==dayKey()||(t.wishN||0)<(t.fount?2:1)},
  wantLeft=()=>{const t=G.st.town||{};return (t.day===dayKey()?t.sold:0)<T_WANT_MAX&&(G.st.items[townWant()]||0)>0},
  boardReady=()=>{const b=G.st.town&&G.st.town.board;return !!b&&!b.done&&(G.st.items[b.k]||0)>=b.n-b.got};
/* the town request takes items bit by bit: true while the player holds any of them */
const boardGives=()=>{const b=G.st.town&&G.st.town.board;return !!b&&!b.done&&(G.st.items[b.k]||0)>0};
/* Mayor Maple (Rob, Dec 22): st.mayor={met}. Her house is a building site until she has been greeted; past her level it is up anyway, so a farm that already had the town finds it built */
const mayorMet=()=>!!(G.st.mayor&&G.st.mayor.met),mayorHome=()=>mayorMet()||G.st.level>TOWN_UNLOCK;
/* The Old Grange Hall (Rob, Dec 22; numbers from the balance review): five rooms, restored one at a time in this order. Each takes gold and goods, bit by bit,
   then days of building. Every finished room gives HALL_THANKS and its own perk: HALL_PERK (read by pb), Walt's extra nail from Hazel (hazelNails), Bruno's cafe (actCafeSell).
   st.hall = {cur: the room being restored, g: gold given, it: goods given, end: when its building ends (0 = still collecting), done: {room id: 1}} */
const HALL=[{id:'rose',who:'granny',name:"Rose's Kitchen",gold:20000,goods:{wheat:300,carrot:200,egg:120},days:1,perk:'5% more gold from orders',say:'It smells like home again, dear.'},
  {id:'pip',who:'kid',name:"Pip's Playroom",gold:40000,goods:{strawberry:150,milk:60,jam:40},days:2,perk:'5% more XP from orders',say:'My very own room? Best day ever!'},
  {id:'walt',who:'grandpa',name:"Walt's Workshop",gold:80000,goods:{pumpkin:300,corn:200,preserve:60,cheese:40},days:3,perk:'Hazel gives 1 extra nail',say:'Now that is solid work.'},
  {id:'fern',who:'florist',name:"Fern's Flower Room",gold:130000,goods:{sunflower:200,lavender:100,jam:80,bpie:50},days:4,perk:'10% more friendship',say:'Flowers in every window!'},
  {id:'bruno',who:'baker',name:"Bruno's Cafe",gold:180000,goods:{bread:100,butter:80,cornbread:60,muffin:50},days:5,perk:'Pays double for a daily special',say:'Magnifique! Now, we bake!'}],
  HALL_THANKS={planks:5,nails:3},HALL_NAIL=1;
/* the last room starts the Grand Reopening: the hall is dressed up for a day, a golden weathervane is the gift, and from then on the Town Board has 2 requests a day */
const HALL_FEST=864e5,HALL_GIFT='vane',BOARD_MAX=2;
const hallRoom=()=>{const h=G.st.hall;return h?HALL[h.cur]||null:null},hallStage=()=>Math.min(HALL.length,(G.st.hall||{cur:0}).cur),
  hallWhole=()=>{const h=G.st.hall;return !!h&&h.cur>=HALL.length},hallFest=()=>{const h=G.st.hall;return !!h&&(h.fest||0)>now()},hallLook=()=>hallFest()?6:hallStage()/* the hall's picture: rooms done, or 6 while the festival runs */,hallNeed=k=>{const R=hallRoom();return R?k==='gold'?R.gold:R.goods[k]||0:0},hallGot=k=>{const h=G.st.hall;return k==='gold'?h.g:h.it[k]||0},
  hallReady=()=>{const h=G.st.hall;return !!(h&&h.end&&now()>=h.end)},
  hazelNails=rq=>rq.nails+(G.st.hall&&G.st.hall.done.walt?HALL_NAIL:0)/* what Hazel's request pays, Walt's extra nail included */;
const HALL_PERK={rose:['gold',.05],pip:['xp',.05],fern:['fr',.1]},CAFE_SPEC=2,CAFE_SPEC_MAX=5;
function hallPerk(k){const d=G&&G.st&&G.st.hall&&G.st.hall.done;if(!d)return 0;let v=0;Object.entries(HALL_PERK).forEach(([r,p])=>{if(p[0]===k&&d[r])v+=p[1]});return v}
/* The weekly Harvest Drive (Rob, Dec 23): once the Grand Reopening is over, the town takes gold in tiers, in order, each once a week (weekKey), for tokens. After
   the last tier DRIVE_EXTRA buys decor-only tokens, as often as the player likes. One tier token buys one of DRIVE_MAT; DRIVE_DECO = Drive decor and its price in
   tokens of either kind. st.hall.drive = {wk, n: tiers given in week wk, tok: tier tokens, dtok: decor-only tokens}. Tokens never expire. */
const DRIVE=[{gold:10000,tok:1},{gold:25000,tok:2},{gold:50000,tok:3}],DRIVE_EXTRA=100000,DRIVE_MAT={nails:2,planks:2},DRIVE_DECO={drive_table:3,drive_sundial:4,drive_picnic:5,drive_can:6,drive_cart:8,drive_arch:10};
/* How much of k (a good, or 'gold') the Grange Hall panel would give to the open room right now. Gold goes a tenth of the room's price at a time */
const hallGives=k=>{const st=G.st,R=hallRoom();if(!R||st.hall.end)return 0;const left=hallNeed(k)-hallGot(k),q=k==='gold'?Math.min(left,R.gold/10):Math.min(left,st.items[k]||0);return k==='gold'&&st.gold<q?0:Math.max(0,q)};
/* this week's next Drive tier can be paid. Not the repeating step after the tiers: it never runs out, so its mark would never go away */
const drivePays=()=>{if(!driveOpen())return false;const R=DRIVE[driveSt().n];return !!R&&G.st.gold>=R.gold};
/* the hall takes something the player has (the red dot) */
const hallTakes=()=>{const R=hallRoom();return R?['gold',...Object.keys(R.goods)].some(k=>hallGives(k)>0):drivePays()};
/* ms until the week ends, Monday midnight ET */
function driveLeft(){const et=new Date(new Date(now()).toLocaleString('en-US',{timeZone:'America/New_York'}));return(7-(dayIdx()+3)%7)*864e5-((et.getHours()*60+et.getMinutes())*60+et.getSeconds())*1e3}
const driveOpen=()=>hallWhole()&&!hallFest(),driveSt=()=>{const d=(G.st.hall||{}).drive||{};return{n:d.wk===weekKey()?d.n:0,tok:d.tok||0,dtok:d.dtok||0}};
/* ---- Town landmarks (Rob, Dec 24): big buildings that are only for looks, one after another in this order, for a farm whose big projects are done. The player picks a spot (the
   site is a placed piece, DECO k), gives gold and materials bit by bit, and the building goes up by itself. Nothing on the farm earns more for it, and nothing is ever urgent.
   Prices, building times and the week of rest: Rob, Dec 25. live:0 = players never see this one or any after it. days = building time, say = the Mayor's words.
   st.landmark = {id: the one being built (null = none), need: its price when it was started, g: {what was given}, end: when the building is done (0 = still collecting),
   done: {id: when its end was welcomed}, since: the last of those, told: the one the Mayor has announced,
   open: the one that has become available to the player} */
const LANDMARKS=[{id:'clock',k:'lm_clock',name:'Clock Tower',live:1,gold:200000,planks:30,nails:20,goods:{ore_copper:20,ore_iron:10},days:3,say:'A clock tower would look lovely on your farm!'},
  {id:'band',k:'lm_band',name:'Bandstand',live:1,gold:350000,planks:40,nails:25,goods:{cloth:15},days:4,say:'Lark could play for us all on a bandstand!'},
  {id:'observ',k:'lm_observ',name:'Observatory',live:1,gold:500000,planks:50,nails:30,goods:{ore_copper:50,ore_iron:40},days:5,say:'Quill would love an observatory. Such clear skies!'},
  {id:'carousel',k:'lm_carousel',name:'Carousel',live:1,gold:600000,planks:60,nails:40,goods:{cloth:25},days:7,say:'Pip keeps dreaming of a carousel. So do I!'}],
  LM_LV=25,LM_LAND=6,LM_REST=7*864e5;
const lmSt=()=>G.st.landmark||{},lmCur=()=>LANDMARKS.find(L=>L.id===lmSt().id)||null,lmDone=L=>!!(lmSt().done||{})[L.id],lmNext=()=>LANDMARKS.find(L=>!lmDone(L))||null,
  lmCost=L=>({gold:L.gold,planks:L.planks,nails:L.nails,...L.goods}),
  lmOut=L=>!!L.live&&Object.values(lmCost(L)).every(n=>Number.isInteger(n)&&n>0);/* lmOut: may players have it at all, so released and with a real price for everything */
/* What a new landmark waits for. Only these, never "everything there is": small upgrades, the Museum and the Book may be skipped for good. A new big project of the farm gets a line here.
   Once a landmark is available it stays available, and one that was started is never held up: a later line only holds back what a farm has not reached yet (Rob, Dec 25). */
const LM_GATES=[['level',()=>G.st.level>=LM_LV],['hall',()=>hallWhole()&&!hallFest()],['manor',()=>homeTier()>=HOME_TIERS.length-1],['study',()=>Object.keys(STUDY).every(r=>studyN(r)>=STUDY[r].gold.length)],
  ['land',()=>(G.st.land||[]).length>=LM_LAND],['rest',()=>now()>=lmRest()]];
/* lmRest: a week of rest after the Grand Reopening, and after each landmark was welcomed. lmOffer: the landmark the player may start now. lmOpened: it was
   available before (saved by actLandmarkOpen; one the Mayor announced was too), so only the rest still counts.
   lmNews: the Mayor speaks up about it, once, and only when all the land is bought and nothing in LM_GATES waits; before that it just waits in her panel.
   lmStage: 'fund' = collecting, 'build' = going up, 'ready' = up and waiting to be welcomed, '' = none. lmStands: its site or building is on the farm, not in storage. */
const lmRest=()=>Math.max((G.st.hall||{}).fest||0,lmSt().since||0)+LM_REST,lmWaits=()=>LM_GATES.filter(([,ok])=>!ok()).map(([k])=>k),
  lmOpened=L=>[lmSt().open,lmSt().told].includes(L.id),
  lmOffer=()=>{if(lmCur())return null;const L=lmNext(),w=lmWaits();return L&&lmOut(L)&&!(lmOpened(L)?w.includes('rest'):w.length)?L:null},
  lmNews=()=>{const L=lmOffer();return !!L&&!lmWaits().length&&(G.st.land||[]).length>=LAND.length&&lmSt().told!==L.id},
  lmStage=()=>{if(!lmCur())return'';const e=lmSt().end;return!e?'fund':now()<e?'build':'ready'},
  lmHas=k=>{const st=G.st;return k==='gold'?st.gold:k==='planks'?st.lum.planks:k==='nails'?st.nails:st.items[k]||0},lmNeed=k=>(lmSt().need||{})[k]||0,lmGot=k=>(lmSt().g||{})[k]||0,
  lmStands=id=>(G.st.deco||[]).some(o=>(decoOf(o.k)||{}).lm===id);
/* how much of k the panel gives at one tap: gold a tenth of the price at a time, of the rest all the player has. Nothing while its site is in storage */
const lmGives=k=>{if(lmStage()!=='fund'||!lmStands(lmCur().id))return 0;const left=lmNeed(k)-lmGot(k),q=k==='gold'?Math.min(left,Math.ceil(lmNeed(k)/10)):Math.min(left,lmHas(k));return k==='gold'&&lmHas(k)<q?0:Math.max(0,q)};
const cafeGoods=()=>['bread','jam','preserve','custard','stew','pie','cheese','butter','honeycake','cornbread','bpie','muffin','mocha','cocoacake','vpud'].filter(k=>GOODS[k]);
function cafeSpec(){const R=tRng('cafe'),a=cafeGoods();return a[Math.floor(R()*a.length)]}
const cafeLeft=()=>{const t=G.st.town||{};return CAFE_SPEC_MAX-(t.cafeDay===dayKey()?t.cafeN||0:0)};
/* no = which of today's requests it is (2 only after the Grand Reopening; 0 = one left over from an earlier day, which then does not count for today) */
const boardNo=b=>b.no==null?1:b.no;
function boardSt(){const st=G.st,t=townSt(),o=t.board,more=!!o&&!!o.done&&o.day===dayKey()&&boardNo(o)<(hallWhole()?BOARD_MAX:1),no=more?boardNo(o)+1:1;if(!o||more||(o.done&&o.day!==dayKey())){/* Dec 20: only items the player has made at least once */const R=tRng(no>1?'board2':'board');let c=Object.keys(CROPS).filter(k=>CROPS[k].unlock<=st.level&&madeOnce(k)).map(k=>[k,30]);if(madeOnce('bread'))c.push(['bread',8]);if(madeOnce('egg'))c.push(['egg',12]);if(madeOnce('milk'))c.push(['milk',10]);if(madeOnce('jam'))c.push(['jam',6]);if(!c.length)c.push(['wheat',30]);if(no>1&&c.length>1)c=c.filter(x=>x[0]!==o.k);const p=c[Math.floor(R()*c.length)];t.board={k:p[0],n:p[1],got:0,done:0,day:dayKey(),...(no>1?{no}:{})}}return t.board}
const boardPay=b=>{const v=ITEM(b.k).sell*b.n;return{gold:Math.round(v*1.5/10)*10,xp:Math.round(20+v/20),planks:3}};
function tRng(salt){let h=0;const s=dayKey()+salt;for(let i=0;i<s.length;i++)h=(h*31+s.charCodeAt(i))|0;return()=>{h=(h*1103515245+12345)|0;return((h>>>8)&0xffff)/0x10000}}
function townStock(){const st=G.st,R=tRng('stock'),crops=Object.keys(CROPS).filter(k=>CROPS[k].unlock<=st.level),out=[];
  const pick=a=>a.splice(Math.floor(R()*a.length),1)[0],cs=crops.slice();for(let i=0;i<2&&cs.length;i++){const k=pick(cs);out.push({id:'seed_'+k,ico:'seed_'+k,t:`10 ${CROPS[k].name||k} seeds`,s:'20% off',cost:Math.max(5,Math.round(CROPS[k].seedCost*10*.8)),give:()=>{st.seeds[k]=(st.seeds[k]||0)+10}})}
  if(st.level>=FISH_UNLOCK)out.push({id:'bait',ico:'bait',t:'3 Shiny Bait',s:'Luckier casts',cost:150,give:()=>{st.fish.bait=(st.fish.bait||0)+3}});
  if(st.pet&&st.pet.has)out.push({id:'scale',ico:'mat_scale',t:'Glimmer Scale',s:'For your pet',cost:600,give:()=>{st.pet.mats.scale=(st.pet.mats.scale||0)+1}});
  return out}
function townWant(){const st=G.st,R=tRng('want'),c=Object.keys(CROPS).filter(k=>CROPS[k].unlock<=st.level).concat(['bread','egg','milk','jam','preserve']).filter(k=>madeOnce(k));if(!c.length)c.push('wheat');return c[Math.floor(R()*c.length)]}/* Dec 20: Mabel only wants items made at least once */
/* Mabel's daily commission (L19): 3 goods you make on the farm, paid at 2x value + XP (+1 Glimmer Scale with a pet) [numbers are guesses] */
const COMM_UNLOCK=14;
function commList(){const st=G.st,R=tRng('comm'),c=[];if(hasGH())c.push(...EXO_K,...exoGoods());if(hasBakery())c.push('bread',...['pie','cornbread','bpie','muffin','honeycake'].filter(r=>bakeKnown(r)));if(st.kitch.built){c.push('jam','preserve');['stew','soap'].forEach(r=>{if(learned(r))c.push(r)})}if(st.coop.built){c.push('egg');if(st.kitch.built)c.push('custard')}if(st.barn&&st.barn.built){c.push('milk');if(hasCream())c.push('cheese','butter')}Object.keys(CROPS).filter(k=>CROPS[k].unlock>=8&&CROPS[k].unlock<=st.level).forEach(k=>c.push(k));
  {const m=c.filter((k,i)=>madeOnce(k)&&c.indexOf(k)===i);c.length=0;c.push(...m)}/* Dec 20: commissions only ask for items made at least once */
  const out=[];for(let i=0;i<3&&c.length;i++){const k=c.splice(Math.floor(R()*c.length),1)[0],sl=ITEM(k).sell,n=sl>=90?2+Math.floor(R()*2):sl>=40?4+Math.floor(R()*3):8+Math.floor(R()*5);out.push({k,n})}return out}
function commReward(l){let g=0,x=0;l.forEach(({k,n})=>{g+=ITEM(k).sell*n;x+=(ITEM(k).xp||0)*n});return{gold:Math.round(g*2*(1+jb('old_misty'))),g0:Math.round(g*2),xp:Math.round(x*1.5)}}
/* Truffle pig (L12, Dec 15 overnight): wanders the woods and sniffs out a truffle every 20 min (holds 3) [numbers are guesses] */
const PIG_UNLOCK=12,TRUF_MS=1200000,TRUF_CAP=3;
function pigSt(){const l=G.st.lum;if(!l.pig)l.pig={t:now()-TRUF_MS,n:0};return l.pig}
function pigSync(){const p=pigSt(),tn=now();if(p.n>=TRUF_CAP){p.t=tn;return p}const k=Math.floor((tn-p.t)/TRUF_MS);if(k>0){p.n=Math.min(TRUF_CAP,p.n+k);p.t+=k*TRUF_MS;if(p.n>=TRUF_CAP)p.t=tn}return p}
/* workshop pieces (Loom, Creamery) and the Greenhouse level up too */
const WS_UP=[{slots:2,mul:1},{slots:3,mul:1,planks:2,nails:1,gold:400,lvl:0},{slots:3,mul:.75,planks:5,nails:3,gold:1000,lvl:0},{slots:4,mul:.6,planks:10,nails:6,gold:2200,lvl:0}];
const GH_UP=[{y:3,mul:1},{y:4,mul:1,planks:3,nails:2,gold:800,lvl:0},{y:4,mul:.75,planks:6,nails:4,gold:1600,lvl:0},{y:5,mul:.6,planks:12,nails:8,gold:3000,lvl:0}];
const CREAM_R={cheese:{need:{milk:3},ms:1800000},butter:{need:{milk:2},ms:900000}};
/* Bakery (Rob, Dec 20): free, 3 slots, no tiers. Recipes are the RECIPES flagged bake:1; each unlocks as listed in the design review */
const bakeKnown=r=>{const R=RECIPES[r],st=G.st;if(!R||!R.bake)return false;if(R.first&&!madeOnce(R.first))return false;if(EXO_R.includes(r)&&!hasGH())return false;return learned(r)};
const bakeR=()=>{const o={};Object.keys(RECIPES).forEach(r=>{if(bakeKnown(r))o[r]=RECIPES[r]});return o},bakeryObj=()=>(G.st.deco||[]).find(o=>o.k==='bakery'),hasBakery=()=>!!bakeryObj();
const coopUp=()=>COOP_UP[G.st.coop.lv||0],barnUp=()=>BARN_UP[G.st.barn.lv||0],wsR=o=>o.k==='creamery'?CREAM_R:o.k==='bakery'?bakeR():o.k==='tailor'?TAILOR_R:LOOM_R,loomObj=()=>(G.st.deco||[]).concat(G.st.store||[]).find(o=>o.k==='loom')/* also while it is in storage */,bakeSlots=()=>millSlots(),wsUp=o=>o.k==='bakery'?{slots:bakeSlots(),mul:1}:/* the Tailor has the Loom's slots and speed, no levels of its own */WS_UP[((o.k==='tailor'?loomObj():o)||{}).lv||0],ghUp=o=>GH_UP[o.lv||0];
const hasCream=()=>(G.st.deco||[]).some(o=>o.k==='creamery'),creamObj=()=>(G.st.deco||[]).find(o=>o.k==='creamery');
function canPay(c){const st=G.st;return st.lum.planks>=(c.planks||0)&&st.nails>=(c.nails||0)&&st.gold>=(c.gold||0)&&st.level>=(c.lvl||0)}
function pay(c){const st=G.st;if(!canPay(c))return false;st.lum.planks-=c.planks||0;st.nails-=c.nails||0;st.gold-=c.gold||0;return true}
/* building tier for farmhouse goals: 0 = not built, 1 = built, 2+ = upgraded */
function bTier(k){const st=G.st;if(k==='mill')return st.mill.built?(st.mill.lv||0)+1:0;if(k==='kitch')return st.kitch.built?(st.kitch.lv||0)+1:0;if(k==='coop')return st.coop.built?(st.coop.lv||0)+1:0;if(k==='barn')return st.barn&&st.barn.built?(st.barn.lv||0)+1:0;
  const o=(st.deco||[]).find(o=>o.k===k);return o?(o.lv||0)+1:0}
const B_NAME={mill:'Mill',kitch:'Jam Kitchen',coop:'Coop',barn:'Barn',creamery:'Creamery',loom:'Loom'};
/* the last recipe started in each building, for the Book's Make again (Rob, Dec 23) */
const madeLast=(b,k)=>{(G.st.last=G.st.last||{})[b]=k};
const wsCan=(o,k)=>{const r=wsR(o)[k];return !!r&&(o.q||[]).length<wsUp(o).slots&&Object.entries(r.need).every(([n,q])=>(G.st.items[n]||0)>=q)};
function wsAdd(o,k){const st=G.st,r=wsR(o)[k];o.q=o.q||[];if(!wsCan(o,k))return false;madeLast(o.k,k);Object.entries(r.need).forEach(([n,q])=>st.items[n]-=q);const last=o.q.reduce((m,x)=>Math.max(m,x.t),now());{const s0=Math.max(now(),last),fast=o.k==='bakery'&&k==='bread'&&!o.f1;if(o.k==='bakery'&&k==='bread')o.f1=1;o.q.push({k,s:s0,t:s0+(fast?BAKE_FIRST_MS:Math.round(r.ms*wsUp(o).mul*(1-pb('prod'))))})}save();return true}/* the first loaf is quick (forced tutorial step) */
/*@dev*/window.__BLD={COOP_UP,BARN_UP,WS_UP,GH_UP,BOOK,bookInfo,creamObj,HOME_TIERS:()=>HOME_TIERS};/*@/dev*/
function freshBarn(){return{built:false,cows:Array(BARN_COWS).fill(0),out:0,first:true}}
/* Sheep (Dec 15, Rob): barn add-on at L21, they eat wheat and grow wool for the Loom. Bought once; how many there are follows the Barn's level (BARN_UP). */
const SHEEP_UNLOCK=21,SHEEP_COST={gold:1200,planks:6,nails:2},SHEEP_FEED=WOOL.sheep.feed,WOOL_MS=WOOL.sheep.ms,WOOL_N=WOOL.sheep.out;
/* new sheep, hungry, up to what this Barn (b) holds; the ones that live there keep their timers */
function flockFill(b){const n=BARN_UP[b.lv||0].sheep;while(b.sheep.length<n)b.sheep.push(0)}
function barnSync(){const b=G.st.barn,tn=now();let n=0,w=0;b.cows=b.cows.map(t=>{if(t>0&&t<=tn){n+=PEN_YIELD;return 0}return t});b.out+=n;if(b.sheep){b.sheep=b.sheep.map(t=>{if(t>0&&t<=tn){w+=WOOL_N;return 0}return t});b.wool=(b.wool||0)+w}if(n||w)save();return n}
const barnHungry=()=>G.st.barn.cows.filter(t=>t===0).length+(G.st.barn.sheep||[]).filter(t=>t===0).length,barnAll=()=>G.st.barn.cows.length+(G.st.barn.sheep||[]).length,barnReady=()=>G.st.barn.out>0||(G.st.barn.wool||0)>0;
function barnFeed(){const st=G.st,b=st.barn;barnSync();let n=0;b.cows=b.cows.map(t=>{if(t===0&&(st.items.wheat||0)>=BARN_FEED){st.items.wheat-=BARN_FEED;n++;const ms=Math.round(MILK_MS*barnUp().mul*(1-jb('moonfin')-pb('prod')));b.first=false;return now()+ms}return t});if(b.sheep)b.sheep=b.sheep.map(t=>{if(t===0&&(st.items.wheat||0)>=SHEEP_FEED){st.items.wheat-=SHEEP_FEED;n++;const ms=Math.round(WOOL_MS*(1-pb('prod')));b.sfirst=true;/* Rob (Dec 20): the first wool takes the normal time */return now()+ms}return t});if(n)save();return n}
function freshCoop(){return{built:false,hens:Array(COOP_HENS).fill(0),out:0,first:true}}
function coopSync(){const c=G.st.coop,tn=now();let n=0;c.hens=c.hens.map(t=>{if(t>0&&t<=tn){n+=PEN_YIELD;return 0}return t});c.out+=n;if(n)save();return n}
const coopHungry=()=>G.st.coop.hens.filter(t=>t===0).length;
function coopFeed(){const st=G.st,c=st.coop;coopSync();let n=0;c.hens=c.hens.map(t=>{if(t===0&&(st.items.wheat||0)>=HEN_FEED){st.items.wheat-=HEN_FEED;n++;const ms=Math.round(EGG_MS*coopUp().mul*(1-jb('moonfin')-pb('prod')));/* Rob (Dec 20): the first egg takes the normal time */c.first=false;return now()+ms}return t});if(n)save();return n}
function kitchSync(){const k=G.st.kitch,tn=now();let n=0;while(k.q.length&&k.q[0].e<=tn){const q=k.q.shift();k.out[q.r]=(k.out[q.r]||0)+1;n++}if(n)save();return n}
const RK=()=>Object.keys(RECIPES),kitchOut=()=>{const o=G.st.kitch.out;return RK().reduce((a,r)=>a+(o[r]||0),0)};
const kitchCan=r=>{const st=G.st,k=st.kitch;return !RECIPES[r].bake&&k.q.length<kitchSlots()&&Object.entries(RECIPES[r].need).every(([i,n])=>(st.items[i]||0)>=n)};
function prodText(b){/* FJ-011: time left on the item in the oven */const st=G.st,tl=e=>{const s=Math.max(0,Math.ceil((e-now())/1000));return s<60?s+'s':Math.floor(s/60)+':'+String(s%60).padStart(2,'0')};if(b==='mill'){const n=st.mill.q.length;if(!n)return '';return 'Flour '+tl(st.mill.q[0])+(n>1?` (1 of ${n})`:'')}const q=st.kitch.q,n=q.length;if(!n)return '';return (RECIPES[q[0].r]&&RECIPES[q[0].r].name||GOODS[q[0].r]&&GOODS[q[0].r].name||q[0].r)+' '+tl(q[0].e)+(n>1?` (1 of ${n})`:'')}
function kitchAdd(r){const st=G.st,k=st.kitch;kitchSync();if(!kitchCan(r))return false;madeLast('kitch',r);Object.entries(RECIPES[r].need).forEach(([i,n])=>st.items[i]-=n);const tn=now(),last=k.q.length?k.q[k.q.length-1].e:tn;k.q.push({r,e:Math.max(tn,last)+Math.round(RECIPES[r].ms*kitchMul()*(1-jb('moonfin')-pb('prod')))});k.first=false;save();return true}
// ---- welcome-back summary: what is ready now, worked out from timestamps so it is right whatever already synced ----
function makeRecap(seen,pre){const st=G.st,tn=now(),away=tn-seen;if(!seen||away<RECAP_MIN_MS||st.tut<99)return null;const rows=[],pl=(n,a,b)=>n+' '+(n===1?a:b);
  const ripe={};st.plots.forEach(p=>{if(plotStage(p,tn)===3)ripe[p.crop]=(ripe[p.crop]||0)+1});const nR=Object.values(ripe).reduce((a,b)=>a+b,0);
  if(nR){const top=Object.keys(ripe).sort((a,b)=>ripe[b]-ripe[a])[0];rows.push({ico:'item_'+top,n:ripe[top]/* the number beside a crop counts that crop alone */,t:pl(nR,'crop is','crops are')+' ripe'})}
  if(st.coop&&st.coop.built){const n=st.coop.out+st.coop.hens.filter(t=>t>0&&t<=tn).length*PEN_YIELD;if(n)rows.push({ico:'item_egg',n,t:pl(n,'egg','eggs')+' in the coop'})}
  if(st.barn&&st.barn.built){const n=st.barn.out+st.barn.cows.filter(t=>t>0&&t<=tn).length*PEN_YIELD;if(n)rows.push({ico:'item_milk',n,t:pl(n,'bottle of milk','bottles of milk')+' in the barn'});const w=(st.barn.wool||0)+(st.barn.sheep||[]).filter(t=>t>0&&t<=tn).length*WOOL_N;if(w)rows.push({ico:'item_wool',n:w,t:w+' wool in the barn'})}
  if(st.mill.built){const n=st.mill.out+st.mill.q.filter(e=>e<=tn).length*FLOUR_N;if(n)rows.push({ico:'item_flour',n,t:pl(n,'bag of flour','bags of flour')+' ready at the Mill'})}
  if(st.kitch.built){const k=st.kitch,o={...k.out};k.q.forEach(e=>{if(e.e<=tn)o[e.r]=(o[e.r]||0)+1});RK().forEach(r=>{if(o[r])rows.push({ico:'item_'+r,n:o[r],t:pl(o[r],'jar','jars')+' of '+GOODS[r].pl+' ready'})})}
  /* what waits in the Bakery, Creamery, Loom and Tailor */
  {const o={};(st.deco||[]).forEach(d=>{if(['bakery','creamery','loom','tailor'].includes(d.k))(d.q||[]).forEach(x=>{if(x.t<=tn)o[x.k]=(o[x.k]||0)+1})});Object.keys(o).forEach(k=>{const r=rows.find(x=>x.ico==='item_'+k);if(r)r.n+=o[k];else rows.push({ico:'item_'+k,n:o[k],t:o[k]+' '+GOODS[k].pl+' ready'})})}
  if(st.level>=FISH_UNLOCK){const f=pre?{sta:pre.fs,t:pre.ft}:st.fish,mx=fishMax(),cur=Math.min(mx,f.sta+(tn-f.t)/staMs()),g=Math.floor(cur)-Math.floor(f.sta);if(g>=10)rows.push({ico:'fish',n:cur>=mx?'Full':'+'+g,t:cur>=mx?'Fishing stamina is full':`+${g} fishing stamina`})}
  if(st.level>=LUM_UNLOCK){const l=pre?{en:pre.le,t:pre.lt}:st.lum,cur=Math.min(EN_MAX,l.en+(tn-l.t)/enMs()),g=Math.floor(cur)-Math.floor(l.en);if(g>=10)rows.push({ico:'iaxe',n:cur>=EN_MAX?'Full':'+'+g,t:cur>=EN_MAX?'Chopping energy is full':`+${g} chopping energy`})}
  /* Rob (Dec 18): no Hazel nails or daily gift tiles on Welcome back */return rows.length?{away,rows,ripe:nR}:null}
// ---- lumber helpers ----
const lumOpen=()=>G.st.level>=LUM_UNLOCK||G.st.lum.felled>0; // old saves that already chopped keep the woods
function freshLum(toff=0){return{en:EN_FIRST,t:Date.now()+toff,logs:0,planks:0,axe:0,hits:0,glow:false,nextGlow:false,first:true,force:false,day:'',adUsed:false,tut:0,felled:0,tot:{logs:0,planks:0}}}
/* ---- Mine (Dec 15, Rob): L22 third energy zone. Break rocks for ore and gems; Gemma upgrades the mine tools for ore. Numbers are guesses. ---- */
const MINE_UNLOCK=22,MEN_MAX=100*STORE,MEN_COST=10,MEN_MS=288000,MAD_EN=30,MW=200,MH=300,MRX=112,MRY=172,MPX=82,MSX=44,MSY=92;
const MROCKS=[{k:'stone',w:46,f:0},{k:'copper',w:28,f:1,drop:'ore_copper'},{k:'iron',w:15,f:2,drop:'ore_iron'},{k:'gold',w:8,f:3,drop:'ore_gold'},{k:'gem',w:3,f:4}];
const GEMS=[['gem_amethyst',60],['gem_emerald',30],['gem_ruby',10]],ORES=['ore_copper','ore_iron','ore_gold','gem_amethyst','gem_emerald','gem_ruby'];
const PICKS=[{name:'Copper Pick',hits:4},{name:'Iron Pick',hits:3,cost:{ore_copper:12,gold:600}},{name:'Gold Pick',hits:2,cost:{ore_iron:12,ore_gold:4,gold:2000}}];
/* What Gemma upgrades (Rob, Dec 22: ore is for upgrades, so she buys none). Lantern: LAMP_EN more energy a level. Sifter: gem rocks turn up more often, +1 to
   their weight a level. cost(l) = what level l takes, undefined past the last one; numbers are the Balance Reviewer's */
const LAMP_EN=10*STORE,LAMPS=[0,{ore_copper:15,gold:500},{ore_copper:30,gold:1000},{ore_copper:60,gold:2000},{ore_copper:100,gold:4000}],SIFTS=[0,{ore_iron:30},{ore_iron:75,ore_gold:6}];
const MINE_UP={pick:{icon:'hudPick',name:l=>PICKS[l].name,next:l=>`${PICKS[l].name}: ${PICKS[l].hits} hits per rock`,eff:l=>`${PICKS[l].hits} hits per rock`,cost:l=>PICKS[l]&&PICKS[l].cost},
  lamp:{icon:'icLantern',name:l=>l?'Lantern '+l:'Lantern',next:l=>`Level ${l}: ${MEN_MAX+LAMP_EN*l} energy`,eff:l=>`${MEN_MAX+LAMP_EN*l} energy`,cost:l=>LAMPS[l]},
  sift:{icon:'icSifter',name:l=>l?'Sifter '+l:'Sifter',next:l=>`Level ${l}: more gems`,eff:()=>'More gems',cost:l=>SIFTS[l]}};
const mineLv=k=>((G.st.mine||{})[k])||0,menMax=()=>MEN_MAX+LAMP_EN*mineLv('lamp');
function mineSt(){const st=G.st;if(!st.mine)st.mine={en:EN_FIRST,t:now(),day:'',adUsed:false,pick:0,hits:0,rock:null,tot:0,met:0};return st.mine}
/* what refills by the clock: the time since t. A clock that was moved back gives none, and never takes any away; below 0 is left over from before that rule */
const since=t=>Math.max(0,now()-t);
function mineEn(){const m=mineSt(),tn=now();const mx=menMax();if(m.en<mx)m.en=Math.min(mx,Math.max(0,m.en)+since(m.t)/MEN_MS);m.t=tn;return m.en}
function mineDaily(){const m=mineSt(),k=dayKey();if(m.day===k)return false;m.day=k;m.adUsed=false;save();return true}
function mineRoll(){const m=mineSt(),b=1+.5*m.pick,ws=MROCKS.map(r=>r.k==='stone'||r.k==='copper'?r.w:(r.w+(r.k==='gem'?mineLv('sift'):0))*b),tot=ws.reduce((a,x)=>a+x,0);let r=grand()*tot;for(let i=0;i<MROCKS.length;i++){r-=ws[i];if(r<0)return MROCKS[i].k}return 'stone'}
function mineDrop(k){const m=mineSt();if(k==='stone')return {gold:8,xp:2};if(k==='gem'){let r=grand()*100,g=GEMS[0][0];for(const [id,w] of GEMS){r-=w;if(r<0){g=id;break}}return {item:g,n:1,xp:25}}const R=MROCKS.find(x=>x.k===k);return {item:R.drop,n:1+(grand()<.4?1:0)+(m.pick>=2?1:0),xp:k==='gold'?14:k==='iron'?9:6}}
const mineOpen=()=>G.st.level>=MINE_UNLOCK;
function lumEn(){const l=G.st.lum,tn=now();if(l.en<EN_MAX)l.en=Math.min(EN_MAX,Math.max(0,l.en)+since(l.t)/enMs());l.t=tn;return l.en}
function lumDaily(){const l=G.st.lum,k=dayKey();if(l.day===k)return false;l.day=k;l.adUsed=false;save();return true}
function rollFell(){const l=G.st.lum,ax=AXES[l.axe],glow=l.glow;const logs=glow?10:ax.lmin+Math.floor(grand()*(ax.lmax-ax.lmin+1));const plank=glow||l.first||l.force||grand()<ax.plank+jb('crystal_pike')+pb('plank');return{logs,plank:plank?1:0,first:l.first,glow}}
// ---- fishing helpers ----
/* ---- research (STUDY): st.study.n = studies collected per row, .run = {row,end} the one being studied. Both stay as they are while the Museum is put away. With the clock
   moved back, the running study never has longer to go than its own hours ---- */
const studyN=row=>(((G.st&&G.st.study)||{}).n||{})[row]||0,studyRun=()=>{const r=(G.st.study||{}).run;if(!r)return null;const m=now()+STUDY[r.row].hrs[studyN(r.row)]*36e5;if(r.end>m)r.end=m;return r},studyReady=()=>{const r=studyRun();return !!r&&r.end<=now()};
/* a farm boost in ranks: the Monger's, plus half a rank per study of its row */
const fb=k=>((G.st&&G.st.fish&&G.st.fish.boost[k])||0)+Object.keys(STUDY).reduce((a,r)=>STUDY[r].boost===k?a+studyN(r)/2:a,0);
const growMul=k=>(1-.04*fb('green')-toolV('can')-jb('minnow')-pb('grow')-(['rain','storm'].includes(weather())?jb('stormscale'):0)-(isNight()?jb('glowfin'):0)-(isMorn()?jb('mistfin'):0))*(k&&inSeason(k)?SEASON_FAST:1);
const fishMax=()=>RODS[G.st.fish.rod].max;
function fishSta(){const f=G.st.fish,tn=now();if(f.sta<fishMax())f.sta=Math.min(fishMax(),Math.max(0,f.sta)+since(f.t)/staMs());f.t=tn;return f.sta}
const ETFMT=new Intl.DateTimeFormat('en-CA',{timeZone:'America/New_York',year:'numeric',month:'2-digit',day:'2-digit'});
const dayKey=()=>ETFMT.format(new Date(now()));