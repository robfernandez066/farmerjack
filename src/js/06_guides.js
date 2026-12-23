/* ================= UI SCENE ================= */

/* Rob (Dec 18) hint standard: after the tutorial every hint says "You can now ...!", a pointer hand walks the player through the menus until they do it, then a short cozy note says what it's for. One guide at a time; later ones wait in st.gq. */
const G_BW={coop:['Your hens moved in!',()=>[COOP_X,COOP_Y-20],null]/* Rob (Dec 20): no "keep them fed" closing note for coop or barn */,barn:['Cows moved in!',()=>[BARN_X,BARN_Y-20],null],kitch:['Jam Kitchen ready!',()=>[KITCH_X,KITCH_Y-24],'Cook your harvest into jams and other sweet treats.'],greenhouse:['Your Greenhouse is ready!',null,'Grow rare exotic crops in the cozy warmth of the greenhouse.'],loom:['Your Loom is ready!',null,"Spin your sheep's soft wool into cozy goods."],museum:['Your Museum is ready!',null,'Show off your finest treasures for the whole valley to see.'],creamery:['Your Creamery is ready!',null,'Churn fresh milk into butter and cheese.'],bakery:['The oven is warm!',null,'Fresh flour makes warm bread. Villagers love it!']};
/* Rob (Dec 20) chain hints: some buildings unlock from the first of an item, not a level. Hidden in Build mode until then; the hint names the item first */
const CHAIN={bakery:['flour',"Fresh flour! Let's build a Bakery."],creamery:['milk',"Fresh milk! Let's build a Creamery."],loom:['wool',"Soft wool! Let's build a Loom."]};
function chainOpen(k){const c=CHAIN[k];if(!c)return true;const st=G.st;return madeOnce(c[0])||(st.deco||[]).some(o=>o.k===k)||(k==='bakery'&&madeOnce('bread'))}
const gSpr=n=>()=>{const o=G.farm&&G.farm[n];return o&&o.active!==false?[o.x,o.y-18]:null};
const GUIDES={
  home:{s:[{t:'You can now upgrade your farmhouse!',wp:gSpr('houseSpr'),ev:'home'}],end:'Your farmhouse grows with your farm. Reach its goals to make it bigger and cozier!'},
  pond:{s:[{t:'You can now go fishing at the pond!',at:u=>u.gBtn(u.fishBtn),ev:'fishIn'},{sc:'fishui',ev:'fishDone',ok:()=>G.st.fish.tut>=3||!!G.st.fish.jHint}],end:'At the pond you can catch fish, sell them to Gus, and fill your Journal.'},
  season:{s:[{t:'You can now grow seasonal crops!',at:u=>u.gBtn(u.seaChip),ev:'season'}],end:'Every season has favorite crops. They grow faster, and villagers ask for them more.'},
  woods:{c:()=>lumOpen()&&!G.st.lum.woodsHint,s:[{t:'You can now access the woods!',at:u=>u.gBtn(u.lumBtn),ev:'lumIn'},{sc:'lumui',ev:'lumDone',ok:()=>G.st.lum.tut>=2}],end:'In the woods you can chop trees for logs, and Oakley turns them into planks for building.'},
  pet:{s:[{t:'You can now adopt a pet!',wp:()=>{const F=G.farm,b=F&&(F.petBed||F.petSpr);return b&&b.active!==false?[b.x,b.y-10]:null},ev:'pet'}],end:'Your new friend keeps you company and digs up little treasures.'},
  ped:{s:[{t:'You can now shop with Pete!',wp:()=>{const p=G.farm&&G.farm.ped;return p&&p.ready?[p.x+30,p.y-34]:null},ev:'ped'}],end:'Pete rolls by now and then with fresh crops to sell.'},
  smith:{s:[{t:'You can now upgrade your tools!',wp:()=>[FORGE_X,FORGE_Y-34],ev:'smith'}],end:'Greta forges nails and sturdier tools for your farm.'},
  mayor:{s:[{t:'You can now meet Mayor Maple!',wp:()=>{const v=G.farm&&G.farm.mayor;return v&&v.ready?[v.x,v.y-24]:null},ok:()=>mayorMet(),ev:'mayor'},{/* the note waits until her house is up */dl:2200,ok:()=>true,ev:'mayorUp'}],end:"Mabel's stall and the wishing well are on your farm now. Town requests wait on the quest board."},
  hall:{c:()=>!!G.st.hall,s:[{t:'You can now restore the Grange Hall!',wp:()=>[TPOS.hall[0],TPOS.hall[1]-24],ev:'hall'}],end:'Bring gold and goods to bring the old hall back to life, one room at a time.'},
  drive:{c:()=>driveOpen(),s:[{t:'You can now join the Harvest Drive!',wp:()=>[TPOS.crate[0],TPOS.crate[1]-14],ev:'drive'}],end:'Give to the town each week, and it thanks you with treasures of its own.'},
  ribbon:{c:()=>ribOpen(),s:[{t:'You can now open the Blue Ribbon Book!',at:u=>u.gBtn(u.lvBadge),ev:'ach'},{inm:1,at:u=>u.modal?u.ribTab&&u.ribTab.active?u.ptOf(u.ribTab):null:u.gBtn(u.lvBadge),ev:'ribbon'}],end:'Every harvest, friend and treasure of your farm has its place in here.'},
  /* waits until the first piece is affordable, then the view goes to a sign */land:{c:()=>landOpen(),s:[{t:'You can now buy more land!',wp:()=>{const s=G.farm&&G.farm.landSigns&&G.farm.landSigns.n;return s&&s.scene?[s.x,s.y-12]:null},ev:'landOpen'},{inm:1,at:u=>{const s=G.farm.landSigns.n,b=u.landBuy;return u.modal?b&&b.active?u.ptOf(b):null:s&&s.scene?G.farm.toScreen(s.x,s.y-12):null},ev:'landBuy'},{/* the note waits until the forest is gone */dl:4000,ok:()=>true,ev:'landUp'}],end:'More room for barns, gardens and anything you dream up.'},
  /* b_: the Build list scrolls to it */b_vane:{c:()=>(G.st.festOwn||{})[HALL_GIFT]>0,s:[{t:'You can now place the Golden Weathervane!',at:u=>u.bldPt(HALL_GIFT),ev:'built_'+HALL_GIFT,deco:1}],end:'A gift from the whole town, for bringing the hall back to life.'},
  comm:{s:[{t:'You can now take on big orders!',wp:()=>[TPOS.stall[0],TPOS.stall[1]-20],ev:'market'}],end:'Mabel takes big orders at her stall and pays extra for them.'},
  fount:{s:[{t:'You can now restore the wishing fountain!',wp:()=>[TPOS.well[0],TPOS.well[1]-20],ev:'fount'}],end:'Fix up the old fountain and it grants an extra wish each day.'},
  jewel:{s:[{t:'You can now create jewelry!',wp:()=>[TPOS.jewel[0],TPOS.jewel[1]-20],ev:'jewel'}],end:'Opal crafts jewelry from your gems to help your farm grow.'},
  wagon:{s:[{t:'You can now send goods to market!',wp:gSpr('qb'),ev:'board'},{inm:1,at:u=>u.modal&&u.qTab&&u.qTab.active?u.ptOf(u.qTab):!u.modal&&G.farm.qb?G.farm.toScreen(G.farm.qb.x,G.farm.qb.y-18):null,ev:'wagon'}],end:'Pack the crates with your goods and send them off to market.'},
  mine:{s:[{t:'You can now access the Mine!',at:u=>u.gBtn(u.mineBtn),ev:'mineIn'}],end:'In the Mine you can break rocks for stone, ore and shiny gems.'},
  fest:{s:[{t:'You can now join the festival!',at:u=>u.gBtn(u.seaChip),ev:'fest'}],end:'Bring your best crops to the festival to win special prizes.'},
  sheep:{s:[{t:'You can now raise sheep!',wp:gSpr('barnSpr'),ev:'barn'}],end:'Your sheep grow soft wool you can spin at the Loom.'}};
const G_LV={3:'home',4:'pond',5:'season',10:'pet',12:'smith',14:'comm',16:'fount',19:'wagon',22:'mine',23:'jewel'};
function gDef(id){if(GUIDES[id])return GUIDES[id];if(!id||id.slice(0,2)!=='b_')return null;const k=id.slice(2),it=bItem(k);if(!it)return null;const B=G_BW[k],s=[{t:CHAIN[k]?CHAIN[k][1]:`You can now build ${/^[AEIOU]/.test(it.name)?'an':'a'} ${it.name}!`,at:u=>u.bldPt(k),ev:'built_'+k,deco:1}];if(B)s.push({t:B[0],wp:()=>B[1]?B[1]():(G.st.gd&&G.st.gd.p),ev:'open_'+k,dl:1700});
  /* the walkthrough leads on to the first use where nothing has to be bought: the first loaf (3 flour, one Mill batch) and the first butter or cheese */
  const back=u=>{const p=G.st.gd&&G.st.gd.p;return !u.modal&&p&&G.farm?G.farm.toScreen(p[0],p[1]):null};
  if(k==='bakery')s.push({inm:1,at:u=>u.modal&&u.wsBtns&&u.wsBtns.bread&&u.wsBtns.bread.active?u.ptOf(u.wsBtns.bread):back(u),ev:'bakeStart'},{t:'Bread is baking!',wp:()=>G.st.gd&&G.st.gd.p,ev:'bakeDone',dl:1700});
  if(k==='creamery')s.push({inm:1,at:u=>{const b=u.modal&&u.wsBtns&&(u.wsBtns.butter||u.wsBtns.cheese);return b&&b.active?u.ptOf(b):back(u)},ev:'creamStart'});
  return{s,end:B&&B[2]}}
function gDone(id){const st=G.st,h=st.hints||{};if((st.gdone||{})[id])return true;if(id.slice(0,2)==='b_'){const it=bItem(id.slice(2));return !it||bOwned(it)}if(id==='smith')return !!st.smith.intro;if(id==='woods')return !!st.lum.woodsHint&&!(st.gd&&st.gd.id==='woods');return !!h[id==='pond'?'fish':id]}
function gStep(){const g=G.st&&G.st.gd;if(!g)return null;const D=gDef(g.id);return D&&D.s[g.i]||null}
function gIs(id){return !!(G.st&&G.st.gd&&G.st.gd.id===id)}
function gBusy(){return !!(G.st.gd||G.notePend===1||(G.notePend&&G.notePend.active))}
function gStart(id){const st=G.st,D=gDef(id);if(!D||st.tut<99||gDone(id)||(D.c&&!D.c()))return false;if(st.gd||gBusy()){if(!st.gd||st.gd.id!==id){st.gq=st.gq||[];if(!st.gq.includes(id)){st.gq.push(id);save()}}return false}st.gd={id,i:0};G.gdT=Date.now();if(st.gq)st.gq=st.gq.filter(x=>x!==id);save();return true}
function gMark(id){const st=G.st;st.gdone=st.gdone||{};st.gdone[id]=1;if(st.gq)st.gq=st.gq.filter(x=>x!==id)}
function gEv(name,sc){const st=G.st,g=st&&st.gd;if(!g)return;const D=gDef(g.id);if(!D){st.gd=null;save();return}const j=D.s.findIndex((s,i)=>i>=g.i&&s.ev===name);if(j<0)return;g.i=j+1;G.gdT=Date.now();if(g.i<D.s.length){save();return}
  gMark(g.id);st.gd=null;save();if(D.end)(sc&&sc.gNote?sc:G.ui).gNote(D.end);else gNext()}
function gNext(){const st=G.st;if(gBusy())return;while(st.gq&&st.gq.length){const id=st.gq.shift();if(gStart(id))return}save()}