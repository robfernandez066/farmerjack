/* ================= AFTER-LAUNCH CONTENT, NOT RELEASED (Rob, Dec 31: simulator test only) =================
   Pigs, Field 3, the Cannery (3a) and the Sugar Mill with the Sweet Shop (3b), at the test values of the post-launch plan. Nothing here is in the game until
   packsOn() is called, and the game never calls it: only the simulator does (sim/lib/loader.js, option packs). Off, every table, list and roll is today's.
   There is no art, text or scene code for any of it. Prices are proposals; PACK_SET holds them all, so a test can change one (the second argument of packsOn).
   How each piece works:
   - Pig Pen: o.pigs = one number a pig: 0 = hungry, else when its truffle is ready. A pig keeps its truffle until it is collected and digs no second one.
   - Cannery and Sweet Shop: workshops like the Loom (actWsMake, actWsCollect). A finished good holds its slot.
   - Sugar Mill: like the Mill. Finished sugar leaves the queue for the pile (o.out), so it frees its slot. The Sweet Shop follows its level.
   New crops and goods stay out of Hazel's requests, quests, the Town Board, Mabel's wants, offers and commissions, the Market, Pete, the daily gift, friends' gifts,
   seed prizes, the Ribbon Book and the Museum (baseCrops, isPack). A new crop joins orders once the player has harvested one or owns the building that uses it. */
const PACK_SET={
  pigs:{lv:24,feed:3,ms:1800000,up:[{pigs:2},{pigs:3,planks:10,nails:0,gold:15000,lvl:0},{pigs:4,planks:20,nails:15,gold:40000,lvl:0}],
    butter:{need:{milk:2,truffle:1},ms:1200000,sell:310,xp:45},loaf:{need:{flour:3,truffle:1},ms:1200000,sell:340,xp:45}},
  field3:{c0:16,c1:20,r0:26,r1:30,cost:30000,pl:15,lvl:24},
  ws:[{slots:2,mul:1},{slots:3,mul:1,planks:5,nails:0,gold:3000,lvl:0},{slots:3,mul:.75,planks:10,nails:5,gold:8000,lvl:0},{slots:4,mul:.6,planks:15,nails:10,gold:20000,lvl:0}],
  cannery:{lv:25,tomato:{sell:84,grow:3600,seedCost:54,xp:22},
    r:{peachjar:{name:'Peach Preserves',need:{peach:3},ms:1800000,sell:290,xp:36},sauce:{name:'Tomato Sauce',need:{tomato:3},ms:2400000,sell:470,xp:58}}},
  sugar:{lv:27,cane:{sell:104,grow:4500,seedCost:66,xp:27},take:3,give:3,ms:1800000,sell:104,xp:1,
    r:{candy:{name:'Berry Candy',need:{strawberry:3,sugar:1},ms:1200000,sell:280,xp:34},caramel:{name:'Caramel Apple',need:{apple:2,sugar:2},ms:1500000,sell:400,xp:48},choco:{name:'Chocolate Bar',need:{cocoa:2,sugar:2},ms:2400000,sell:770,xp:90,quiet:1}}}};
const PACK_LIKES={cannery:{granny:['sauce','peachjar'],florist:['peachjar'],baker:['tomato','sauce'],lark:['tomato']},
  sugar:{kid:['sugarcane','candy','caramel'],baker:['choco'],dash:['candy'],tatters:['sugarcane','caramel'],quill:['choco']}};
const packObj=k=>(G.st.deco||[]).find(o=>o.k===k),hasPack=k=>!!packObj(k);
function packsOn(on,tune){const S=PACK_SET,mix=(a,b)=>Object.keys(b).forEach(k=>{if(!(k in a))throw new Error('packsOn: no setting '+k);if(a[k]&&typeof a[k]==='object')mix(a[k],b[k]);else a[k]=b[k]});if(tune)mix(S,tune);
  Object.keys(on).forEach(k=>{if(!['pigs','field3','cannery','sugar'].includes(k))throw new Error('packsOn: unknown pack '+k);if(on[k])PACK.on[k]=1});
  const piece=d=>{const x={sh:'loom15',f:0,cost:0,max:1,pack:1,...d};DECO.push(x);DECO_BY.set(x.k,x)},
    good=(k,name,sell,xp)=>GOODS[k]={name,pl:name.toLowerCase(),sell,xp,seedCost:0,pack:1},crop=(k,name,pl,lv,c)=>CROPS[k]={name,pl,...c,unlock:lv,row:0,color:'c1',pack:1},
    all=R=>Object.keys(R.need).every(i=>canMake(i)),
    shop=(k,R,up)=>{PACK.ws[k]={r:R,up};Object.entries(R).forEach(([r,x])=>{good(r,x.name,x.sell,x.xp);PACK.can[r]=()=>hasPack(k)&&all(x);if(!x.quiet)PACK.order.push(r)})};
  if(on.pigs){const P=S.pigs;piece({k:'pigpen',name:'Pig Pen',lv:P.lv,w:4,rows:3,up:P.up,grow:(o,nx)=>{while(o.pigs.length<nx.pigs)o.pigs.push(0)}});
    PACK.can.truffle=()=>hasPack('pigpen');good('trufbutter','Truffle Butter',P.butter.sell,P.butter.xp);good('trufloaf','Truffle Loaf',P.loaf.sell,P.loaf.xp);
    CREAM_R.trufbutter={need:P.butter.need,ms:P.butter.ms};RECIPES.trufloaf={name:'Truffle Loaf',need:P.loaf.need,ms:P.loaf.ms,bake:1};}
  if(on.field3)EXPANSIONS.push({...S.field3,whole:1}),PLOT_MAX=plotMax();
  if(on.cannery){const C=S.cannery;crop('tomato','Tomato','tomatoes',C.lv,C.tomato);PACK.can.tomato=()=>G.st.level>=C.lv&&(madeOnce('tomato')||hasPack('cannery'));
    piece({k:'cannery',name:'Cannery',lv:C.lv,w:3,rows:2,loom:1,up:S.ws});shop('cannery',C.r,o=>S.ws[o.lv||0])}
  if(on.sugar){const C=S.sugar,mill=()=>(G.st.deco||[]).concat(G.st.store||[]).find(o=>o.k==='sugarmill')/* also while it is in storage */;
    crop('sugarcane','Sugarcane','sugarcane',C.lv,C.cane);PACK.can.sugarcane=()=>G.st.level>=C.lv&&(madeOnce('sugarcane')||hasPack('sugarmill'));good('sugar','Sugar',C.sell,C.xp);PACK.can.sugar=()=>hasPack('sugarmill')&&canMake('sugarcane');
    piece({k:'sugarmill',name:'Sugar Mill',lv:C.lv,w:3,rows:2,up:S.ws});piece({k:'sweets',name:'Sweet Shop',lv:C.lv,w:3,rows:2,loom:1,lock:()=>!!mill()&&madeOnce('sugar')});shop('sweets',C.r,()=>S.ws[(mill()||{}).lv||0])}
  Object.entries(PACK_LIKES).forEach(([p,L])=>{if(on[p])Object.entries(L).forEach(([v,ks])=>vill(v).likes.push(...ks))})}
/* ---- the Pig Pen ---- */
const penReady=o=>(o.pigs||[]).filter(t=>t>0&&t<=now()).length,penHungry=o=>(o.pigs||[]).filter(t=>t===0).length;
/* One Feed feeds every hungry pig the turnips cover, each fully or not at all. A pig with a waiting truffle is not hungry. */
function actPenFeed(o){const st=G.st;if(!o||o.k!=='pigpen'||!(st.deco||[]).includes(o))return{ok:false,why:'unbuilt'};const F=PACK_SET.pigs.feed;if(!penHungry(o))return{ok:false,why:'full'};if((st.items.turnip||0)<F)return{ok:false,why:'turnip'};
  let n=0;const t1=now()+Math.round(PACK_SET.pigs.ms*(1-pb('prod')));o.pigs=o.pigs.map(t=>{if(t===0&&st.items.turnip>=F){st.items.turnip-=F;n++;return t1}return t});return{ok:true,n}}
function actPenCollect(o){const st=G.st;if(!o||o.k!=='pigpen'||!(st.deco||[]).includes(o))return{ok:false,why:'unbuilt'};const n=penReady(o),tn=now();if(!n)return{ok:false,why:'none'};
  o.pigs=o.pigs.map(t=>t>0&&t<=tn?0:t);st.items.truffle=(st.items.truffle||0)+n;noteMade('truffle',n);const xp=GOODS.truffle.xp*n;st.xp+=xp;return{ok:true,n,xp}}
/* ---- the Sugar Mill ---- */
function sugarSync(){const o=packObj('sugarmill');if(!o||!o.q)return 0;const tn=now(),n=o.q.filter(x=>x.t<=tn).length;if(n){o.q=o.q.filter(x=>x.t>tn);o.out=(o.out||0)+n*PACK_SET.sugar.give;save()}return n}
function actSugarMake(o){const st=G.st,S=PACK_SET.sugar;if(!o||o.k!=='sugarmill'||!(st.deco||[]).includes(o))return{ok:false,why:'unbuilt'};sugarSync();const U=PACK_SET.ws[o.lv||0],q=o.q||[];if((st.items.sugarcane||0)<S.take)return{ok:false,why:'sugarcane'};if(q.length>=U.slots)return{ok:false,why:'full'};
  st.items.sugarcane-=S.take;const s=q.reduce((m,x)=>Math.max(m,x.t),now());o.q=q;q.push({s,t:s+Math.round(S.ms*U.mul*(1-pb('prod')))});return{ok:true}}
function actSugarCollect(o){const st=G.st;if(!o||o.k!=='sugarmill'||!(st.deco||[]).includes(o))return{ok:false,why:'unbuilt'};sugarSync();const n=o.out||0;if(!n)return{ok:false,why:'none'};o.out=0;st.items.sugar=(st.items.sugar||0)+n;noteMade('sugar',n);const xp=GOODS.sugar.xp*n;st.xp+=xp;return{ok:true,n,xp}}
