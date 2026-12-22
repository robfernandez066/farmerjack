const SEED_ASK=100;
const itemName=k=>k==='plank'?'Planks':k==='nail'?'Nails':(ITEM(k)&&ITEM(k).name)||k;
class UI extends BaseUI{
  constructor(){super('ui')}
  init(){super.init();this.cropTL=null;this.prodL=null} /* scene.restart reuses this object: drop labels from the old run */
  allowed(c){const st=G.st;if(st.tut>=99||!c.tutKey)return true;return this.tutAllows(c.tutKey)}
  create(){this.cameras.main.setRoundPixels(true); /* Rob: crisper menus */
    G.ui=this;this.modal=null;this.layer=[];this.guideShown=null;this.pointerTarget=null;this.leaving=false;this.pressed=null;G.ev.removeAllListeners();
    this.build();
    const onWake=()=>{if(G.uiDirty){G.uiDirty=false;this.scene.restart();return}this.cameras.main.fadeIn(250,30,20,20);this.goldShown=G.st.gold;Object.values(this.basket).forEach(c=>c.shown=null);this.refreshHud(true);this.buildWeather();this.time.delayedCall(450,()=>{if(!this.modal)this.checkLevel()})};
    this.events.on('wake',onWake);this.events.once('shutdown',()=>this.events.off('wake',onWake));
    G.ev.on('tick',this.onTick,this);G.ev.on('planted',this.onPlanted,this);G.ev.on('watered',this.onWatered,this);G.ev.on('harvested',this.onHarvested,this);
    G.ev.on('villagerTap',this.onVillagerTap,this);G.ev.on('carpTap',this.openCarp,this);G.ev.on('carpArrived',this.onCarpArrived,this);G.ev.on('breadCollected',()=>this.guideEvent('collected'),this);G.ev.on('signTap',this.onSignTap,this);G.ev.on('villagerArrived',this.onVillagerArrived,this);
    this.input.on('pointerup',()=>{if(this.pressed){this.release(this.pressed,false)}});
    this.showTitle();
  }
  // ---------- layout ----------
  build(){const W=this.scale.width,H=this.scale.height,u=v=>this.u(v);this.W=W;this.H=H;
    // top bar
    this.lvBadge=this.button(u(34),u(34),u(52),u(48),{style:'btnSel',pitch:1.1,onTap:()=>{if(G.st.tut<99){this.toast(`Level ${G.st.level}: ${G.st.xp-xpFor(G.st.level)} / ${xpFor(G.st.level+1)-xpFor(G.st.level)} XP to next level`);return}this.openAch()}});this.achDot=this.img(u(20),-u(18),'dot',.6).setVisible(false);this.lvBadge.add(this.achDot);
    this.lvStar=this.img(-u(12),-u(2),'star',.3);/* Rob (Dec 18): smaller HUD star */this.lvBadge.add(this.lvStar);this.lvText=this.txt(u(9),-u(2),'1',18,'#4a2f22',{bold:true});this.lvBadge.add(this.lvText);
    this.xpBg=this.slice(u(66)+u(48),u(34),u(96),u(28),'bar');this.xpFill=this.add.rectangle(u(66)+u(4),u(34),u(88),u(16),0x8fdc5f).setOrigin(0,.5);this.xpW=u(88);
    this.xpTxt=this.txt(u(114),u(35),'',11,'#ffffff',{stroke:'#3d2b2e',num:true});
    {const x0=u(166),x1=W-u(140),narrow=x1-x0<u(82),cw=narrow?u(34):Math.min(u(84),x1-x0-u(4));this.seaChip=this.add.container((x0+x1)/2,u(34));const sb=this.slice(0,0,cw,u(34),'chip');this.seaIc=this.img(narrow?0:-cw/2+u(14),0,'icSun',.5);this.seaTxt=this.txt(u(9),-u(1),'',12,'#ffffff',{stroke:'#3d2b2e',bold:true}).setVisible(!narrow); /* narrow phones: icon-only season chip so the word isn't cut off */this.seaChip.add([sb,this.seaIc,this.seaTxt]);
     this.seaChip.setSize(cw,u(30)).setInteractive();this.seaChip.on('pointerdown',p=>{p.__ui=p.downTime;if(this.modal)return;Snd.tap(1);haptic(5);festOn()?this.openFest():this.openSeason()});this.wxObjs=null;this.time.delayedCall(0,()=>this.buildWeather())}
    this.goldChip=this.slice(W-u(96),u(34),u(84),u(34),'chip');this.coinIc=this.img(W-u(122),u(34),'coin',.6);this.coinIc.base=this.coinIc.scaleX;this.goldTxt=this.txt(W-u(108),u(33),'0',17,'#fff3a6',{ox:0,stroke:'#3d2b2e',bold:true});/* FJ-007 safety net: if XP ever sits past the bar (a grant path that skipped checkLevel), level up as soon as no popup is open */this.time.addEvent({delay:1500,loop:true,callback:()=>{const st=G.st;if(st&&st.tut>=99&&!this.modal&&!G.deco&&st.xp>=xpFor(st.level+1))this.checkLevel()}});this.gainWatch([[0,()=>G.st.gold,W-u(90),u(56),'#fff3a6'],[0,()=>G.st.xp,u(114),u(56),'#b5ec8f']]);this.time.addEvent({delay:400,loop:true,callback:()=>{const g=G.st.gold;if(this.goldShown!==g&&(this.goldShown>g||Date.now()-(this.lastFly||0)>2500)){this.goldShown=g;this.goldTxt.setText(String(g))}}});
    this.musBtn=this.button(W-u(28),u(34),u(44),u(44),{icon:'gear',style:'btn',iconScale:.8,onTap:()=>this.openSettings()});
    this.fishBtn=this.button(W-u(28),u(78),u(44),u(44),{icon:'hudFish',style:'btn',iconScale:0.66,onTap:()=>this.goFishing()});
    this.fishLock=this.img(u(12),u(10),'lock',.45);this.fishBtn.add(this.fishLock);this.fishDot=this.img(u(17),-u(16),'dot',.6).setVisible(false);this.fishBtn.add(this.fishDot);
    this.lumBtn=this.button(W-u(28),u(118),u(44),u(44),{icon:'hudAxe',style:'btn',iconScale:0.66,onTap:()=>this.goLumber()});
    this.mineBtn=this.button(W-u(28),u(168),u(44),u(44),{icon:'hudPick',style:'btn',iconScale:0.66,onTap:()=>this.goMine()});this.townBtn=this.button(W-u(28),u(168),u(44),u(44),{icon:'hudTown',style:'btn',iconScale:0.66,onTap:()=>this.goTown()}); /* Rob: town gets its own side button like fishing and the woods */
    /* Rob (Dec 18): Mine and Town show early with a lock, like fishing and the woods */this.mineLock=this.img(u(12),u(10),'lock',.45);this.mineBtn.add(this.mineLock);this.townLock=this.img(u(12),u(10),'lock',.45);this.townBtn.add(this.townLock);
    this.lumLock=this.img(u(12),u(10),'lock',.45);this.lumBtn.add(this.lumLock);this.lumDot=this.img(u(17),-u(16),'dot',.6).setVisible(false);this.lumBtn.add(this.lumDot);
    this.shopBtn=this.button(W-u(28),u(158),u(44),u(44),{icon:'icShop',style:'btn',iconScale:0.72,onTap:()=>this.openShop()});
    this.frBtn=this.button(W-u(28),u(198),u(44),u(44),{icon:'heartBig',style:'btn',iconScale:0.72,onTap:()=>this.openFriends()});
    this.bookBtn=this.button(W-u(28),u(318),u(44),u(44),{icon:'recBook',style:'btn',iconScale:0.6,onTap:()=>this.openRecipes()});
    this.calBtn=this.button(W-u(28),u(358),u(44),u(44),{icon:'icCal',style:'btn',iconScale:0.6,onTap:()=>this.openLogin()});this.calDot=this.img(u(17),-u(16),'dot',.55).setVisible(false);this.calBtn.add(this.calDot);
    this.petBtn=this.button(W-u(28),u(278),u(44),u(44),{icon:'icPaw',style:'btn',iconScale:0.6,onTap:()=>{const p=petSt();p.has?this.openPet():this.openPetAdopt()}});this.petDot=this.img(u(17),-u(16),'dot',.55).setVisible(false);this.petBtn.add(this.petDot);
    this.decoBtn=this.button(W-u(28),u(238),u(44),u(44),{icon:'icDeco',style:'btn',iconScale:0.5,onTap:()=>this.enterDeco()});this.buildBtn=this.button(W-u(28),u(398),u(44),u(44),{icon:'icBuild',style:'btn',iconScale:0.6,onTap:()=>{if(!this.modal){G.deco=null;const g=G.st.gd,gk=g&&g.id.slice(0,2)==='b_'?g.id.slice(2):null;if(gk)this.decoTab=bTab(gk);this.enterDeco()}}});this.decoPanel=null;if(G.deco)this.time.delayedCall(0,()=>this.enterDeco(true));
    /* Rob: declutter. Crops and goods live in one Inventory button; rarely used buttons fold into a More toggle */
    this.invBtn=this.button(W-u(28),u(158),u(44),u(44),{icon:'icSatchel',style:'btn',iconScale:0.66,onTap:()=>this.openInv()});
    this.moreBtn=this.button(W-u(28),u(198),u(44),u(44),{icon:'plus',style:'btn',iconScale:0.66,onTap:()=>{G.st.moreOpen=!G.st.moreOpen;if(G.st.moreOpen&&this.bagOpen){this.bagOpen=false;this.refreshTools()}save();Snd.tap(G.st.moreOpen?1.2:.9);this.refreshHud()}});this.moreDot=this.img(u(17),-u(16),'dot',.55).setVisible(false);this.moreBtn.add(this.moreDot);
    this.invPop=this.add.container(0,0).setDepth(30).setVisible(false);
    /* Rob (Dec 14 night): a backdrop behind the HUD groups so they read apart from the farm */
    this.hudG=this.add.graphics().setDepth(-.5);this.railG=this.add.graphics().setDepth(-.5);this.drawHudBack();
    // basket
    this.basket={};let bx=u(10);Object.keys(CROPS).forEach(k=>{const chip=this.add.container(bx,u(78));const bg=this.slice(u(28),0,u(56),u(30),'chip');const ic=this.img(u(13),0,'item_'+k,.5);const t=this.txt(u(28),-u(1),'0',14,'#ffffff',{ox:0,stroke:'#3d2b2e',bold:true});chip.add([bg,ic,t]);chip.t=t;chip.ic=ic;this.basket[k]=chip;bx+=u(60)});
    // second row: bread + building materials (appear once they matter)
    this.mats={};[['bread','item_bread'],['plank','iplank'],['nail','inails'],['egg','item_egg'],['jam','item_jam'],['preserve','item_preserve'],['custard','item_custard'],['stew','item_stew'],['pie','item_pie'],['milk','item_milk'],['cheese','item_cheese'],['butter','item_butter'],['honey','item_honey'],['honeycake','item_honeycake'],['apple','item_apple'],['peach','item_peach'],['truffle','item_truffle'],['wool','item_wool'],['cloth','item_cloth'],['rug','item_rug'],['sweater','item_sweater']].forEach(([k,ic])=>{const chip=this.add.container(0,u(112));const bg=this.slice(u(28),0,u(56),u(30),'chip');const im=this.img(u(13),0,ic,.5);const t=this.txt(u(28),-u(1),'0',14,'#ffffff',{ox:0,stroke:'#3d2b2e',bold:true});chip.add([bg,im,t]);chip.t=t;chip.ic=im;this.mats[k]=chip});
    // toolbar
    const tb=this.slice(W/2,H-u(48),Math.min(W-u(8),u(352)),u(88),'panel');this.tb=tb;
    const tools=[['hand',null],['dibber','dibber'],['can','can'],['scythe','scythe']];this.toolBtn={};const sp=Math.min(u(80),(W-u(40))/4);
    tools.forEach(([ic,key],i)=>{const b=this.button(W/2+(i-1.5)*sp,H-u(50),u(64),u(64),{icon:ic,iconScale:.95,style:'btn',pitch:1+i*.08,onTap:()=>this.selectTool(key)});b.tutKey='tool:'+(key||'hand');this.toolBtn[key||'hand']=b;b.homeY=b.y});
    // quick action: Harvest all / Water all / Plant all, appears only when it can do something
    this.quick=this.button(W-u(84),H-u(116),u(150),u(40),{label:'Harvest all',icon:'scythe',iconScale:.7,style:'btnSel',size:14,pitch:1.15,onTap:()=>this.doQuick()});this.quick.setVisible(false).setDepth(5);
    /* Rob: the hand already plants, waters and harvests, so the four tool buttons are gone. One small seed bag opens the Seeds panel; it stays lit while seeds are in hand (bagOpen) */
    this.bagBtn=this.button(W/2,H-u(44),u(62),u(58),{icon:'icSeedBag',iconScale:.9,style:'btn',pitch:1.1,onTap:()=>{if(G.st.tut<99&&G.tool!=='dibber')this.selectTool('dibber');this.openSeeds()}});this.bagBtn.tutKey='tool:dibber';
    this.bagSeed=this.img(-u(17),u(15),'seed_turnip',.32);this.bagBtn.add(this.bagSeed);this.bagCnt=this.txt(u(18),u(18),'',14,'#ffffff',{stroke:'#3d2b2e',bold:true,num:true});this.bagBtn.add(this.bagCnt);
    // tutorial bubble
    this.tutBox=this.add.container(W/2,u(150)).setVisible(false).setDepth(50);
    this.pointer=this.img(0,0,'hand',1).setVisible(false).setDepth(95).setOrigin(.4,0);this.pointerBob=0;
    this.ghost=this.img(0,0,'hand',1).setVisible(false).setDepth(60).setOrigin(.4,0).setAlpha(.85);
    if(DEV_BUILD){this.devBtn=this.button(W-u(26),u(78),u(36),u(34),{label:'DEV',style:'btnR',size:10,onTap:()=>this.devPanel()})}
    this.refreshHud(true);this.refreshTools();
  }
  devPanel(){const st=G.st,u=v=>this.u(v),w=Math.min(this.W-u(16),u(340)),h=Math.min(this.H-u(16),u(550));
    const fx=()=>{this.goldShown=st.gold;Object.entries(this.basket).forEach(([k,c])=>c.shown=st.items[k]);this.refreshHud();save()};
    const skip=ms=>{st.toff=(st.toff||0)+ms;G.farm.tick();save();this.toast(`Skipped ${ms/60000} min`)};
    const items=[
      ['+100 gold',()=>{st.gold+=100;fx()}],['+1000 gold',()=>{st.gold+=1000;fx()}],
      ['+20 XP',()=>{st.xp+=20;fx();this.closeModal(true);this.checkLevel()}],['Level up',()=>{st.xp=Math.max(st.xp,xpFor(st.level+1));fx();this.closeModal(true);this.checkLevel()}],
      ['Skip 1 min',()=>skip(60000)],['Skip 10 min',()=>skip(600000)],
      ['Ripen crops',()=>{st.plots.forEach(p=>{if(p.crop){p.w=true;p.t=now()-1e9}});G.farm.tick();save()}],['+10 each crop',()=>{Object.keys(CROPS).forEach(k=>{if(CROPS[k].unlock<=st.level)st.items[k]+=10});fx()}],
      ['+10 each seed',()=>{Object.keys(CROPS).forEach(k=>{if(CROPS[k].unlock<=st.level)st.seeds[k]+=10});fx()}],['Villager now',()=>{if(st.tut<99){this.toast('Finish or skip the tutorial first.');return}if(st.order){this.toast('A villager is already waiting.');return}st.nextOrder=0;this.closeModal()}],
      ['Skip tutorial',()=>{this.closeModal(true);this.skipTutorial()}],['Reset farm',()=>{this.closeModal(true);this.confirmReset()}],
      ['Unlock fishing',()=>{if(st.level>=FISH_UNLOCK){this.toast('Fishing is already unlocked.');return}st.xp=Math.max(st.xp,xpFor(FISH_UNLOCK));fx();this.closeModal(true);this.checkLevel()}],
      ['Go fishing',()=>{this.closeModal(true);if(st.tut<99)this.skipTutorial();if(st.level<FISH_UNLOCK){st.level=FISH_UNLOCK;st.xp=Math.max(st.xp,xpFor(FISH_UNLOCK));fx()}this.time.delayedCall(200,()=>this.goFishing())}],
      ['Unlock lumber',()=>{if(st.level>=LUM_UNLOCK){this.toast('Lumberjacking is already unlocked.');return}st.xp=Math.max(st.xp,xpFor(LUM_UNLOCK));fx();this.closeModal(true);this.checkLevel()}],
      ['Go chopping',()=>{this.closeModal(true);if(st.tut<99)this.skipTutorial();if(st.level<LUM_UNLOCK){st.level=LUM_UNLOCK;st.xp=Math.max(st.xp,xpFor(LUM_UNLOCK));fx()}this.time.delayedCall(200,()=>this.goLumber())}],
      [()=>'Ad-skip: '+(st.dev.adSkip?'ON':'OFF'),b=>{st.dev.adSkip=!st.dev.adSkip;save();b.label.setText('Ad-skip: '+(st.dev.adSkip?'ON':'OFF'))}],
      [()=>'Free packs: '+(st.dev.packs?'ON':'OFF'),b=>{st.dev.packs=!st.dev.packs;save();b.label.setText('Free packs: '+(st.dev.packs?'ON':'OFF'))}],
      ['Mill + nails...',()=>{this.closeModal(true);this.devMill()}],['Shop + late game...',()=>{this.closeModal(true);this.devShop()}],['Menu parts...',()=>{this.closeModal(true);this.devParts()}]];
    this.openModal(w,h,(c)=>{c.add(this.txt(0,-h/2+u(24),'Dev mode',20,'#4a2f22',{bold:true}));
      const bw=(w-u(36))/2,L=this.scrollList(c,w-u(8),-h/2+u(42),h/2-u(62),Math.ceil(items.length/2)*u(42)+u(4));items.forEach(([lab,fn],i)=>{const x=(i%2?1:-1)*(bw/2+u(4)),y=u(22)+Math.floor(i/2)*u(42);const b=this.button(x,y,bw,u(36),{label:typeof lab==='function'?lab():lab,size:13,style:i>=16?'btnSel':i>=14?'btnO':i>=12?'btnT':'btn',onTap:()=>fn(b)});b.tutKey='any';L.add(b)});L.refresh();
      c.add(this.txt(0,h/2-u(32),'Ad-skip makes ad buttons claim instantly. Free packs unlocks the auto-fishing pack. No real ads or store yet.',10,'#6a4a3a',{wrap:w-u(30)}));
    })}
  /* DEV: every part of the redesigned menus on one panel */
  devParts(tab='a'){const u=v=>this.u(v);this.openPanel({title:'Menu parts',icon:'icBuild',bodyH:u(560),footH:u(116),
    body:(c,b)=>{const y1=b.y0+u(66),L=this.panelList(c,b,y1,b.y1,u(420)),st=[['btnP','Primary','#193d21'],['btnA','Collect','#4a3324'],['btnAd','Watch ad','#214b48'],['btnN','Neutral','#493126'],['btnD','Disabled','#807765'],['btnQ','Text only','#765338']];
      st.forEach(([s,l,col],i)=>L.add(this.button((i%2?1:-1)*(b.w/4-u(4)),u(30)+Math.floor(i/2)*u(52),b.w/2-u(20),u(44),{label:l,style:s,color:col})));
      ['card2','card2Sel','strip2'].forEach((s,i)=>{L.add(this.slice((i-1)*u(110),u(225),u(100),u(90),s));L.add(this.txt((i-1)*u(110),u(225),['Card','Selected','Strip'][i],14))});
      L.add(this.tag(-u(110),u(300),'Level 3'));L.add(this.tag(0,u(300),'Have 15','G'));L.add(this.tag(u(110),u(300),'Need 4','R'));
      this.tabRow(c,b,b.y0+u(32),[['a','One'],['b','Two'],['c','Three']],tab,k=>{this.closeModal(true);this.still(()=>this.devParts(k))})},
    foot:(c,b)=>{c.add(this.button(0,b.y0+u(32),b.w-u(24),u(44),{label:'Footer action',style:'btnP',color:'#193d21'}));c.add(this.button(0,b.y0+u(84),b.w-u(24),u(44),{label:'Second action',style:'btnN'}))}})}
  skipTutorial(){const st=G.st;st.tut=99;st.cam=true;if(st.level<2){st.level=2;st.xp=Math.max(st.xp,xpFor(2))}st.seeds.carrot+=5;st.plots.forEach(p=>p.f=false);st.nextOrder=now()+3000;if(st.order&&!G.farm.vil)G.farm.spawnVillager(st.order,true);
    G.tool=null;this.hideTut();save();this.goldShown=st.gold;this.refreshHud();this.refreshTools();G.farm.buildExpansionArea();G.farm.panTo(CAM0.x,CAM0.y,G.z0*.75,800);this.toast('Tutorial skipped.')}
  refreshHud(instant){const st=G.st,a=xpFor(st.level),b=xpFor(st.level+1),pr=Phaser.Math.Clamp((st.xp-a)/(b-a),0,1);
    this.lvText.setText(String(st.level));this.xpTxt.setText(`${Math.max(0,Math.min(st.xp,b)-a)}/${b-a} XP`);
    this.tweens.add({targets:this.xpFill,width:Math.max(1,this.xpW*pr),duration:instant?0:400,ease:'Quad.Out'});
    if(instant||this.goldShown>st.gold)this.goldShown=st.gold; /* Rob: spends (decor etc.) left the HUD showing old gold */this.goldTxt.setText(String(this.goldShown));
    Object.entries(this.basket).forEach(([k,c])=>{c.setVisible(CROPS[k].unlock<=st.level||st.items[k]>0);if(instant||c.shown==null||c.shown>st.items[k])c.shown=st.items[k];c.t.setText(String(c.shown))});
    const nv=Object.values(this.basket).filter(c=>c.visible).length,bs=Math.min(this.u(60),(this.W-this.u(112))/Math.max(1,nv));let bx=this.u(10);Object.values(this.basket).forEach(c=>{if(c.visible){c.base=bs/this.u(60);if(!this.tweens.isTweening(c))c.setScale(c.base);c.x=bx;bx+=bs}});
    const kl=r=>(st.kitch.built&&learned(r))||st.items[r]>0;const hh=(st.deco||[]).some(o=>o.k==='beehive');const mv={wool:[!!(st.barn.sheep)||st.items.wool>0,st.items.wool||0],cloth:[st.items.cloth>0||(st.deco||[]).some(o=>o.k==='loom'),st.items.cloth||0],rug:[st.items.rug>0,st.items.rug||0],sweater:[st.items.sweater>0,st.items.sweater||0],truffle:[st.items.truffle>0||!!(st.lum.pig&&st.lum.pig.met),st.items.truffle||0],apple:[(st.deco||[]).some(o=>o.k==='tree_apple')||st.items.apple>0,st.items.apple||0],peach:[(st.deco||[]).some(o=>o.k==='tree_peach')||st.items.peach>0,st.items.peach||0],honey:[hh||st.items.honey>0,st.items.honey||0],honeycake:[(hh&&st.kitch.built)||st.items.honeycake>0,st.items.honeycake||0],milk:[st.barn.built||st.items.milk>0,st.items.milk||0],cheese:[(st.barn.built&&st.kitch.built)||st.items.cheese>0,st.items.cheese||0],butter:[(st.barn.built&&st.kitch.built)||st.items.butter>0,st.items.butter||0],stew:[kl('stew'),st.items.stew||0],pie:[kl('pie'),st.items.pie||0],egg:[st.coop.built||st.items.egg>0,st.items.egg||0],custard:[(st.kitch.built&&st.coop.built)||st.items.custard>0,st.items.custard||0],jam:[st.kitch.built||st.items.jam>0,st.items.jam],preserve:[st.kitch.built||st.items.preserve>0,st.items.preserve],bread:[st.mill.built||st.items.bread>0,st.items.bread],plank:[st.level>=CARP_UNLOCK||st.lum.planks>0,st.lum.planks],nail:[st.level>=CARP_UNLOCK||st.nails>0,st.nails]};
    bx=this.u(10);let my=this.u(112);const mx=this.W-this.u(60);Object.entries(this.mats).forEach(([k,c])=>{const [vis,n]=mv[k];c.setVisible(vis);c.mvVis=vis;if(!GOODS[k]||instant||c.shown==null||c.shown>n)c.shown=n;c.t.setText(String(GOODS[k]?c.shown:n));if(vis){c.base=1;if(!this.tweens.isTweening(c))c.setScale(1);if(bx+this.u(56)>mx){bx=this.u(10);my+=this.u(34)}c.x=bx;c.y=my;bx+=this.u(60)}}); /* wrap chips onto another row on narrow phones */
    this.fishLock.setVisible(st.level<FISH_UNLOCK);this.lumLock.setVisible(!lumOpen());this.shopBtn.setVisible(st.tut>=99);this.frBtn.setVisible(st.tut>=99&&st.level>=FR_UNLOCK);if(this.achDot)this.achDot.setVisible(st.tut>=99&&achClaimable()>0);if(this.seaChip){const vis=st.tut>=99&&st.level>=SEASON_UNLOCK,wx=weather(),[ik,isc]=this.seaKey(wx);if(this.seaChip.visible!==vis){this.seaChip.setVisible(vis);this.drawHudBack()}const I=ICON[ik];if(I)this.seaIc.setTexture(I[0],I[1]).setScale(this.crispSc(G.P*ICON_PX/64));else this.seaIc.setTexture(ik).setScale(G.P*isc);this.seaTxt.setText(festOn()?'Festival!':SEASON_NAMES[seasonIdx()]);if(festOn())this.seaIc.setTexture('fui9',0).setScale(this.crispSc(G.P*ICON_PX/64))}this.decoBtn.setVisible(false);if(this.buildBtn)this.buildBtn.setVisible(st.tut>=99&&(st.level>=MILL_UNLOCK||(st.deco||[]).length>0||bBuilt('mill'))&&!G.deco) /* Rob (Dec 18): Build mode arrives with the Mill and is taught by the Mill tutorial */;if(this.bookBtn)this.bookBtn.setVisible(st.tut>=99&&(st.mill.built||st.kitch.built)&&!G.deco);if(this.calBtn){this.calBtn.setVisible(st.tut>=99&&st.level>=LOGIN_UNLOCK&&!G.deco);this.calDot.setVisible(loginReady())}if(this.petBtn){this.petBtn.setVisible(st.tut>=99&&st.level>=PET_UNLOCK&&!G.deco);this.petDot.setVisible(!petSt().has||petCanLevel())}
    this.layoutSide()}
  updateBag(){const st=G.st;if(!this.bagBtn)return;const I=ICON['seed_'+G.seed];if(I)this.bagSeed.setTexture(I[0],I[1]).setScale(G.P*.32/2);else this.bagSeed.setTexture('seed_'+G.seed).setScale(G.P*.32);this.bagCnt.setText('x'+(st.seeds[G.seed]||0));this.bagBtn.bg.setTexture(this.bagOpen||(st.tut<99&&G.tool==='dibber')?'btnSel':'btn');this.bagBtn.setVisible(!G.deco)}
  drawHudBack(){const u=v=>this.u(v),g=this.hudG;if(!g)return;this.podsClear('top');const pod=(x0,x1)=>this.podAdd('top',x0,u(6),x1,u(62));
    /* three pods: level + XP, season, gold + settings */const cw=this.seaChip?this.seaChip.width:0,sx0=this.seaChip?this.seaChip.x-cw/2-u(8):0,sx1=sx0+cw+u(16);if(!this.seaChip||!this.seaChip.visible){/* Rob (Dec 18): no empty season pod before the season chip unlocks. */pod(u(4),u(170));pod(this.W-u(144),this.W-u(4));return}if(sx0<u(178)||sx1>this.W-u(152)){pod(u(4),this.W-u(4));return}pod(u(4),u(170));pod(sx0,sx1);pod(this.W-u(144),this.W-u(4))}
  drawRail(cols){const u=v=>this.u(v),g=this.railG;if(!g)return;const key=JSON.stringify(cols.map(c=>c.map(Math.round)));if(key===this.railKey)return;this.railKey=key;this.podsClear('rail');cols.forEach(([x,y0,y1])=>this.podAdd('rail',x-u(27),y0-u(27),x+u(27),y1+u(27)))}
  layoutSide(){const st=G.st,u=v=>this.u(v);if(!this.moreBtn)return;this.updateBag();const RS=.9 /* Rob (Dec 18): right rail 10% smaller */,x=this.W-u(26);
    Object.values(this.basket).concat(Object.values(this.mats)).forEach(c=>c.setVisible(false)); /* chips stay as hidden counters; the Inventory shows them */
    if(this.petBtn)this.petBtn.setVisible(false); /* the pet itself is tappable */
    if(G.farm&&G.farm.petBub)G.farm.petBub.setVisible(!petSt().has||petCanLevel());
    const on=st.tut>=99&&!G.deco;this.invBtn.setVisible(on);
    const kids=[this.shopBtn,this.frBtn,this.decoBtn,this.buildBtn,this.bookBtn,this.calBtn,this.devBtn].filter(b=>b&&(b===this.devBtn?on:b.visible));if(this.devBtn&&!on)this.devBtn.setPosition(u(34),u(92));this.moreKids=kids;
    this.moreBtn.setVisible(on&&kids.length>0);const open=!!st.moreOpen;this.moreBtn.icon.setTexture(...(open?ICON.icX:ICON.plus).slice(0,2));
    const S=u(50*RS),Y0=u(94);let y=Y0;this.mineBtn.setVisible(G.st.tut>=99&&!G.deco);this.mineLock.setVisible(!mineOpen());this.townBtn.setVisible(G.st.tut>=99&&!G.deco);
    /* Rob (Dec 18): the right rail folds away with its own small tab; the + menu stays */{const RB=[this.fishBtn,this.lumBtn,this.townBtn,this.mineBtn,this.invBtn,this.moreBtn];if(!this.railBtn){this.railBtn=this.button(x,Y0,u(44),u(26),{icon:'arrowL',iconScale:.4,style:'btn',onTap:()=>{G.st.railMin=!G.st.railMin;if(G.st.railMin)G.st.moreOpen=false;save();Snd.tap(G.st.railMin?.9:1.2);this.refreshHud()}});this.railDot=this.img(u(18),-u(9),'dot',.45).setVisible(false);this.railBtn.add(this.railDot);/* Rob (Dec 18): small black arrow that fits the tab */this.railBtn.icon.setDisplaySize(u(11),u(11)).setTintFill(0x1e1414)}
      const mini=on&&!!st.railMin;this.fishBtn.setVisible(!mini);this.lumBtn.setVisible(!mini);if(mini){this.townBtn.setVisible(false);this.mineBtn.setVisible(false);this.invBtn.setVisible(false);this.moreBtn.setVisible(false)}/* Rob (Dec 18): folding the rail hides + too */this.railBtn.setVisible(on);
      if(on){this.railBtn.icon.setAngle(mini?-90:90);this.railBtn.setPosition(x,y);y+=u(41*RS);const hasDot=b=>b.list&&b.list.some(o=>o.visible&&o!==b.icon&&o.texture&&(ICON.dot?o.texture.key===ICON.dot[0]&&String(o.frame.name)===String(ICON.dot[1]):o.texture.key==='dot'));this.railDot.setVisible(mini&&RB.some(hasDot))}}this.townLock.setVisible(!(G.st.level>=TOWN_UNLOCK||!!(G.st.town&&G.st.town.day)));[this.fishBtn,this.lumBtn,this.townBtn,this.mineBtn].forEach(b=>{if(b.visible){b.setPosition(x,y);y+=S}});if(this.invBtn.visible){this.invBtn.setPosition(x,y);y+=S}if(this.moreBtn.visible){this.moreBtn.setPosition(x,y);y+=S}const cols=[];if(y>Y0)cols.push([x,Y0,y-S]);
    {const lim=this.H-u(120);let cx=x,cy0=y;kids.forEach(b=>{b.setVisible(open&&on);if(open){if(y>lim){if(cx===x&&cols.length)cols[0][2]=y-S;else cols.push([cx,cy0,y-S]);cx-=u(60*RS);y=Y0+(on?u(41*RS):0)+S*([this.fishBtn,this.lumBtn,this.townBtn,this.mineBtn,this.invBtn].filter(q=>q.visible).length);cy0=y}b.setPosition(cx,y);b.homeX=cx;y+=S}});if(open&&kids.length){if(cx===x&&cols.length)cols[0][2]=y-S;else cols.push([cx,cy0,y-S])}}[this.railBtn,this.fishBtn,this.lumBtn,this.townBtn,this.mineBtn,this.invBtn,this.moreBtn].concat(kids).forEach(b=>{if(!b||b===this.devBtn&&!on)return;b.bs=RS;/* the rail is drawn at 90%: size its icons so they still land on whole pixels */if(b.icon&&b!==this.railBtn&&b.icon.frame.width===32){if(b.ic0==null)b.ic0=b.icon.scaleX;b.icon.setScale(Math.max(1,Math.round(b.ic0*RS))/RS)}if(this.pressed!==b&&!this.tweens.isTweening(b))b.setScale(RS)});this.drawRail(G.deco?[]:cols); /* never runs into the seed bag area (Rob's phone, Dec 14) */
    /* Rob (Dec 18): any red dot hidden in the + menu shows on the + button */this.moreDot.setVisible(!open&&(()=>{const ds=Object.keys(this).filter(k=>/Dot$/.test(k)&&k!=='moreDot').map(k=>this[k]).filter(d=>d&&d.visible);return kids.some(b=>b!==this.devBtn&&b.list&&b.list.some(ch=>ds.includes(ch)))})())}
  /* Every item the player has right now (Rob, Dec 21: nothing at 0): [icon, count, key, tab] */
  invRows(){const st=G.st,FR=new Set(DECO.map(d=>d.fruit).filter(Boolean)),isMat=k=>/^(ore|gem)_/.test(k),n=k=>st.items[k]||0,row=(k,tab)=>[ICON['item_'+k]||this.textures.exists('item_'+k)?'item_'+k:k,n(k),k,tab],G1=Object.keys(GOODS).filter(k=>!EXO[k]);
    return [...Object.keys(CROPS).concat(EXO_K,G1.filter(k=>FR.has(k))).map(k=>row(k,'crop')),...G1.filter(k=>!FR.has(k)&&!isMat(k)).map(k=>row(k,'good')),['iplank',st.lum.planks,'plank','mat'],['inails',st.nails,'nail','mat'],...G1.filter(isMat).map(k=>row(k,'mat'))].filter(r=>r[1]>0)}
  /* 3-column grid of named item tiles for rows from invRows: h = its height, draw(list, tap) = tiles by key. A row grows by one line when one of its names needs two */
  itemGrid(rows){const u=v=>this.u(v),W0=Math.min(this.W-u(16),u(380)),cols=3,gap=u(7),cw=Math.floor((W0-u(30)-gap*(cols-1))/cols),H=[];
    for(let i=0;i<rows.length;i+=cols){let m=0;rows.slice(i,i+cols).forEach(r=>{const t=this.txt(0,0,itemName(r[2]),14,'#493126',{wrap:cw-u(8)});m=Math.max(m,t.height);t.destroy()});H.push(u(64)+m)}
    return{h:H.reduce((a,b)=>a+b+gap,0),draw:(L,tap)=>{const tiles={};let y=0;rows.forEach((r,i)=>{const ci=i%cols,h=H[Math.floor(i/cols)],t=this.button(-W0/2+u(12)+cw/2+ci*(cw+gap),y+h/2,cw,h,{style:'card2',onTap:()=>tap(r)}),nh=h-u(64);t.itemKey=r[2];
      t.add([this.img(0,-h/2+u(23),r[0],1),this.fitW(this.txt(0,-h/2+u(41)+nh/2,itemName(r[2]),14,'#493126',{wrap:cw-u(8)}),cw-u(8)),this.ntxt(0,h/2-u(13),String(r[1]),14,'#4a3725')]);t.tutKey='any';t.span=[y,y+h];tiles[r[2]]=t;L.add(t);if(ci===cols-1)y+=h+gap});return tiles}}}
  /* Menu redesign (Rob, Dec 21): named tiles and tabs, scrolls instead of pages. Tab and selection last until the game is closed */
  openInv(sw,at){/* sw: redrawn after a tab switch; at: scroll position to come back to */const u=v=>this.u(v),F=this.invF||(this.invF={tab:'all',sel:null}),all=this.invRows(),TABS=[['all','All'],['crop','Crops'],['good','Goods'],['mat','Materials']];
    const vis=all.filter(r=>F.tab==='all'||r[3]===F.tab);
    const top=u(90),foot=u(66),GR=this.itemGrid(vis);
    const re=()=>{this.closeModal(true);this.still(()=>this.openInv(true))};
    /* sized for the full list, so the tabs stay put when the filter changes */
    this.openPanel({title:'Inventory',icon:'icSatchel',bodyH:top+Math.max(u(80),this.itemGrid(all).h)+foot,body:(c,b)=>{const y0=b.y0+top,y1=b.y1-foot,L=this.panelList(c,b,y0,y1,GR.h);let tiles={};
      const strip=this.add.container(0,b.y1-u(33));c.add(strip);
      /* Rob (Dec 21): Info and Sell for the picked item; its name is on the tile already */const hw=(b.w-u(31))/2,acts=k=>{strip.removeAll(true);const can=!!k&&binSells(k),bt=(x,l,on,st,col,fn)=>{const q=this.button(x,0,hw,u(44),{label:l,style:on?st:'btnD',color:on?col:'#807765',size:16,onTap:fn});q.enabled=on;return q};strip.add([bt(-hw/2-u(3.5),'Info',!!k,'btnN','#493126',()=>{F.at=L.pos();F.was=k;this.openInfo(k)}),bt(hw/2+u(3.5),'Sell',can,'btnA','#4a3324',()=>{F.at=L.pos();F.was=k;this.openSell(k)})])};if(vis.length)acts(null);
      const pick=r=>{if(tiles[F.sel])tiles[F.sel].bg.setTexture('card2');F.sel=r[2];tiles[F.sel].bg.setTexture('card2Sel');acts(r[2])};
      tiles=GR.draw(L,r=>pick(r));L.refresh();
      /* a tab without the selected item starts with nothing selected; otherwise the item is scrolled into view */const cur=vis.find(r=>r[2]===F.sel)||(sw?null:vis[0]);if(cur){pick(cur);if(at!=null)L.to(at);if(at==null||F.sel!==F.was)L.show(...tiles[cur[2]].span)}else F.sel=null;if(!vis.length)c.add(this.txt(0,(y0+y1)/2,'Nothing here yet',14,'#77634e'));
      this.tabRow(c,b,b.y0+u(34),TABS,F.tab,k=>{F.tab=k;re()});c.add(this.ntxt(-b.w/2+u(13),b.y0+u(73),`${vis.length} item type${vis.length===1?'':'s'}`,14,'#77634e',{ox:0}));}})}
  /* where an item comes from: [one short line, what the Go button does (null = no button)] */
  itemSrc(k){const st=G.st,D=f=>(st.deco||[]).find(f),bld=(o,own,open)=>own?open:()=>this.goBuild(o),ws=n=>{const o=D(x=>x.k===n);return bld(n,!!o,()=>this.openLoom(o))},spot=(n,o)=>bld(n,!!o,()=>G.farm.panTo((o.c+.5)*T,o.r*T,G.farm.cameras.main.zoom,700));
    if(CROPS[k])return['Grows in your farm plots.',CROPS[k].unlock<=st.level?()=>this.openSeeds(k):null];
    if(EXO[k]){const o=D(x=>x.k==='greenhouse');return['Loves the warm air of the Greenhouse.',bld('greenhouse',!!o,()=>this.openGreenhouse(o))]}
    const tree=DECO.find(d=>d.fruit===k);if(tree)return[`Picked from your ${tree.name}s.`,spot(tree.k,D(x=>x.k===tree.k))];
    if(k==='plank')return['Chopped from the trees in the woods.',this.srcGo('plank')];if(k==='nail')return[st.level>=SMITH_UNLOCK?'Forged by Greta, or a thank-you from Hazel.':"A thank-you for Hazel's daily request.",this.srcGo('nail')];
    if(/^ore_/.test(k))return['Dug up in the mine.',this.srcGo('mine')];if(/^gem_/.test(k))return['A rare sparkle in the mine.',this.srcGo('mine')];
    if(k==='truffle')return['Sniffed out by the truffle pig in the woods.',this.srcGo('plank')];
    if(k==='honey')return['Made by the bees in your Beehives.',spot('beehive',D(x=>x.k==='beehive'))];
    if(k==='flour')return['Ground from wheat at the Mill.',bld('mill',st.mill.built,()=>this.openMill())];
    if(k==='egg')return['Laid by your hens in the Coop.',bld('coop',st.coop.built,()=>this.openCoop())];
    if(k==='milk'||k==='wool')return[k==='milk'?'Fresh from the cows in the Barn.':'Sheared from the sheep in the Barn.',bld('barn',st.barn.built,()=>this.openBarn())];
    if(CREAM_R[k])return['Churned at the Creamery.',ws('creamery')];if(LOOM_R[k])return['Woven at the Loom.',ws('loom')];
    if(RECIPES[k]&&RECIPES[k].bake)return['Baked fresh at the Bakery.',ws('bakery')];
    if(RECIPES[k])return['Made with care in the Jam Kitchen.',bld('kitch',st.kitch.built,()=>this.openKitchen())];return['A lucky find.',null]}
  openInfo(k){const u=v=>this.u(v),[t,go]=this.itemSrc(k),tw=Math.min(this.W-u(16),u(380))-u(40),t0=this.txt(0,0,t,16,'#493126',{wrap:tw}),th=t0.height;t0.destroy();
    const m=this.openPanel({title:itemName(k),icon:(this.invRows().find(r=>r[2]===k)||['icSatchel'])[0],bodyH:th+u(go?90:40),onClose:()=>{if(this.modal!==m)return;this.closeModal(true);this.still(()=>this.openInv(false,this.invF&&this.invF.at))},body:(c,b)=>{c.add(this.txt(0,b.y0+u(18)+th/2,t,16,'#493126',{wrap:tw}));
      if(go)c.add(this.button(0,b.y1-u(32),b.w-u(24),u(44),{label:'Go',style:'btnP',color:'#193d21',onTap:()=>{if(this.modal===m)this.goSrc(go)}}))}})}
  openSell(k){const u=v=>this.u(v),back=()=>{/* a second tap while this popup fades out does nothing */if(this.modal!==m)return;this.closeModal(true);this.still(()=>this.openInv(false,this.invF&&this.invF.at))},m=this.openPanel({title:'Sell '+itemName(k),icon:'item_'+k,bodyH:u(SELL_H+50),onClose:back,body:(c,b)=>{const n=G.st.items[k]||0;
      c.add(this.ntxt(-b.w/2+u(14),b.y0+u(24),'Have '+n,14,'#493126',{ox:0}));c.add(this.eachTxt(b.w/2-u(14),b.y0+u(24),k));this.sellBox(c,b,b.y0+u(44),k,n,(q,bt)=>{const F=this.invF,rs=this.invRows().filter(r=>!F||F.tab==='all'||r[3]===F.tab),i=rs.findIndex(r=>r[2]===k);this.sellGo(k,q,bt);/* sold out: the next item is picked */if(F&&!(G.st.items[k]>0))F.sel=(rs[i+1]||rs[i-1]||[])[2]||null;back()})}})}
  /* one sale through the bin's rule, with coins flying from the button */
  sellGo(k,n,bt){const st=G.st,res=actSellBin(k,n);if(!res.ok){this.toast(`No ${itemName(k)} left to sell.`);return null}const c=this.chipOf(k);if(c)c.shown=st.items[k];save();this.refreshHud();const m=bt.getWorldTransformMatrix();this.flyCoins(res.gold,m.tx,m.ty);return res}
  invFlash(k,n){const u=v=>this.u(v),b=this.invBtn;if(!b||!b.visible)return;const P=this.invPop;P.removeAll(true);P.setPosition(b.x-u(58),b.y).setVisible(true).setAlpha(1);
    P.add(this.slice(0,0,u(66),u(30),'chip'));P.add(this.img(-u(16),0,k==='plank'?'iplank':k==='nail'?'inails':'item_'+k,.45));P.add(this.ntxt(u(10),0,String(n),14,'#ffffff',{stroke:'#3d2b2e'}));
    this.tweens.killTweensOf(P);this.tweens.add({targets:P,alpha:0,delay:1300,duration:400,onComplete:()=>P.setVisible(false)})}
  refreshTools(){const st=G.st;Object.keys(TOOL_ROW).forEach(k=>{const b=this.toolBtn[k];if(b&&b.icon&&toolLv(k))b.icon.setTexture('tools6',toolFrame(k))});Object.entries(this.toolBtn).forEach(([k,b])=>{const sel=(G.tool||'hand')===k;b.bg.setTexture(sel?'btnSel':'btn');this.tweens.add({targets:b,y:b.homeY-(sel?this.u(8):0),duration:180,ease:'Back.Out'})});
    this.toolBtn.hand.setVisible(st.cam);const vis=Object.values(this.toolBtn).filter(b=>b.visible);const W=this.W,sp=Math.min(this.u(80),(W-this.u(40))/4);vis.forEach((b,i)=>b.x=W/2+(i-(vis.length-1)/2)*sp);
    Object.values(this.toolBtn).forEach(b=>b.setVisible(false));this.tb.setVisible(false);this.updateBag()}
  selectTool(k){if(G.tool===k&&k){k=null}G.tool=k;Snd.select();this.refreshTools();this.refreshQuick();this.tutEvent('tool',k||'hand')}
  tutPlotTap(w){/* Rob: tapping a plot during the tutorial did nothing on phones. Tapping the right plot now picks the tool (and seed) for you. */const s=G.st.tut,q=G.farm.pmap.get(Math.floor(w.x/T)+','+Math.floor(w.y/T));if(!q)return;const m=plotMode(q);
    if((s===1||s===2||s===3)&&m==='dibber'){if(G.tool!=='dibber'){G.tool='dibber';this.refreshTools()}if(G.seed!=='wheat'){G.seed='wheat';G.st.seed='wheat';this.refreshHud()}if(s!==3)this.setStep(3)}
    else if((s===4||s===5)&&m==='can'){if(G.tool!=='can'){G.tool='can';this.refreshTools()}if(s!==5)this.setStep(5)}
    else if((s===7||s===8)&&m==='scythe'){if(G.tool!=='scythe'){G.tool='scythe';this.refreshTools()}if(s!==8)this.setStep(8)}}
  /* seeds in hand: the bag stays lit, and dragging or holding on empty plots plants. Tapping open ground puts them away */
  seedMode(){this.bagHide=false;this.bagOpen=G.st.tut>=99&&G.st.plots.some(p=>plotMode(p)==='dibber');if(G.st.tut>=99&&!this.bagOpen)this.toast('No empty plots.');if(G.st.moreOpen){G.st.moreOpen=false;this.refreshHud()}this.refreshTools()}
  selectSeed(k){if(this.pickSeed(k))this.tutEvent('seed',k)}
  pickSeed(k){if(CROPS[k].unlock>G.st.level){this.toast(`Unlocks at level ${CROPS[k].unlock}.`);return false}G.seed=k;G.st.seed=k;save();this.refreshHud();this.refreshQuick();/* Rob (Dec 18): tapping an in-season crop says what that means, once per crop per visit */if(inSeason(k)){this.seaTipSeen=this.seaTipSeen||{};if(!this.seaTipSeen[k]){this.seaTipSeen[k]=1;this.toast(SEA_TIP)}}return true}
  /* Seeds panel (menu redesign, Rob, Dec 21): pick a crop, buy x1 / x5 / Max, Plant closes the panel, Replant puts back what each plot last grew.
     at = scroll position to keep on a redraw. The chosen amount lasts until the game is closed */
  openSeeds(k,at){const st=G.st,u=v=>this.u(v),tut=st.tut<99;this.seedPlant=null;this.bagOpen=false;this.bagHide=false;if(k&&k!==G.seed&&!this.pickSeed(k))return;k=G.seed;this.refreshTools();
    const ks=Object.keys(CROPS),nx=ks.find(q=>CROPS[q].unlock>st.level),vis=ks.filter(q=>CROPS[q].unlock<=st.level||q===nx),cost=CROPS[k].seedCost,own=st.seeds[k]||0,max=Math.floor(st.gold/cost),mode=this.seedN===5&&max<5?1:this.seedN||1,n=Math.max(1,mode==='max'?max:mode),can=max>0&&!tut;
    const last=st.plots.some(p=>!p.crop&&!plotBlocked(p)&&p.last&&CROPS[p.last]),pl=this.replantPlan(),rows=1+(own>0||tut)+(last&&!tut),RH=u(44),RG=u(7);let L=null;
    const re=q=>{this.closeModal(true);this.still(()=>this.openSeeds(q,L.pos()))};
    this.openPanel({title:'Seeds',icon:'icSeedBag',bodyH:u(158),footH:u(20)+rows*RH+(rows-1)*RG,body:(c,b)=>{const x0=-b.w/2+u(12),x1=b.w/2-u(12),gap=u(6),fit=vis.length<=4,nw=Math.max(...vis.map(q=>{const t=this.txt(0,0,CROPS[q].name,14,'#493126'),w=t.width;t.destroy();return w})),cw=fit?(x1-x0-gap*3)/4:Math.max(nw+u(10),(x1-x0-gap*4)/4.35),ch=u(86),y=b.y0+u(12);
        L=this.rowList(c,x0,x1,y,ch,vis.length*(cw+gap)-gap);vis.forEach((q,i)=>{const lk=CROPS[q].unlock>st.level,t=this.button(i*(cw+gap)+cw/2,ch/2,cw,ch,{style:q===k?'card2Sel':'card2',onTap:()=>{if(lk)this.toast(`Unlocks at level ${CROPS[q].unlock}.`);else if(q!==k){if(this.pickSeed(q))re(q)}}}),ns=st.seeds[q]||0;t.tutKey='seed:'+q;t.itemKey=q;
          const ic=this.img(0,-u(20),'seed_'+q,1);t.add([ic,this.fitW(this.txt(0,u(9),CROPS[q].name,14,'#493126'),cw-u(8))]);if(lk){ic.setAlpha(.35);t.add([this.img(0,-u(20),'lock',.6),this.ntxt(0,u(29),'Lv '+CROPS[q].unlock,14,'#77634e')])}else{const co=this.img(0,u(29),'coin',.3),p=this.ntxt(0,u(29),String(CROPS[q].seedCost),14,'#4a3725',{ox:0}),w=co.displayWidth+u(4)+p.width;co.x=-w/2+co.displayWidth/2;p.x=-w/2+co.displayWidth+u(4);t.add([co,p]);
            if(ns>99)ic.x=u(5);if(ns>0)t.add(this.ntxt(-cw/2+u(ns>99?3:5),-ch/2+u(11),ns>99?'99+':String(ns),12,'#3d6b32',{ox:0}));if(inSeason(q))t.add(this.img(cw/2-u(11),-ch/2+u(12),this.seaKey()[0],.3))}
          L.add(t)});L.to(at||0);if(at==null){const i=vis.indexOf(k);L.show(i*(cw+gap),i*(cw+gap)+cw)}
        const y1=y+ch+u(18),nm=this.txt(x0,y1,CROPS[k].name,16,'#493126',{ox:0});c.add([nm,this.fitW(this.ntxt(x1,y1,fmtT(CROPS[k].grow*1000*growMul(k))+(inSeason(k)?', in season':''),14,'#77634e',{ox:1}),x1-x0-nm.width-u(10))]);
        c.add([this.ntxt(x0,y1+u(22),`${own} seed${own===1?'':'s'}`,14,'#493126',{ox:0}),this.ntxt(x1,y1+u(22),`${st.items[k]||0} harvested`,14,'#77634e',{ox:1})])},
      foot:(c,b)=>{const x0=-b.w/2+u(12),x1=b.w/2-u(12),w=x1-x0,G2='#193d21',N='#493126',D='#807765';let y=b.y0+u(10)+RH/2;const row=()=>{const v=y;y+=RH+RG;return v},once=fn=>()=>{/* a second tap while the panel fades out does nothing */if(this.modal===c)fn()};
        if(own>0||tut){const p=this.button(0,row(),w,RH,{label:'Plant '+CROPS[k].name,style:'btnP',size:16,color:G2,pitch:1.2,onTap:once(()=>{this.closeModal();this.selectSeed(k);if(!tut)this.seedMode()})});p.tutKey='seed:'+k;this.seedPlant=p;c.add(p)}
        const yb=row(),qw=u(46),g=u(5);[[1,'x1'],[5,'x5'],['max','Max']].forEach(([m,l],i)=>{const on=m===1||max>=(m===5?5:1),q=this.button(x0+qw/2+i*(qw+g),yb,qw,RH,{label:l,size:14,style:!on?'btnD':m===mode?'tab2On':'tab2',color:!on?D:m===mode?'#36552e':'#755635',onTap:()=>{if(m!==mode||m!==this.seedN){this.seedN=m;re(k)}}});q.enabled=on;c.add(q)});
        const bx=x0+3*(qw+g)+u(2),bw=x1-bx,buy=this.button(bx+bw/2,yb,bw,RH,{style:!can?'btnD':own>0?'btnN':'btnP',pitch:1.2,onTap:once(()=>this.buySeeds(k,n,()=>re(k),L.pos()))});buy.enabled=can;buy.tutKey='buy';this.payLab(buy,'Buy',n,n*cost,bw,!can?D:own>0?N:G2);c.add(buy);
        if(last&&!tut){const q=this.button(0,row(),w,RH,{style:pl.n?'btnN':'btnD',pitch:1.2,onTap:once(()=>{this.closeModal();G.farm.replantAll();this.time.delayedCall(300,()=>this.refreshQuick())})});q.enabled=pl.n>0;this.payLab(q,'Replant',pl.n||null,pl.cost||null,w,pl.n?N:D);c.add(q)}}})}
  /* Rob (Dec 21): ask first only when one purchase takes more than half the gold, and never for small change (under SEED_ASK gold) */
  buySeeds(k,n,done,at){const st=G.st,cost=n*CROPS[k].seedCost,go=()=>{const res=actBuySeeds(k,n);if(!res.ok){Snd.nope();this.toast('Not enough gold.');return}this.goldShown=st.gold;Snd.coin();save();this.refreshHud()};
    if(cost<SEED_ASK||cost*2<=st.gold){go();done();return}
    const u=v=>this.u(v),end=()=>{this.closeModal(true,true);this.still(()=>this.openSeeds(k,at))};this.closeModal(true);
    this.still(()=>this.openPanel({title:'Buy seeds?',icon:'icSeedBag',bodyH:u(108),lock:true,keep:true,body:(c,b)=>{const w=(b.w-u(31))/2,y=b.y1-u(32),ln=this.add.container(0,b.y0+u(24));this.payLab(ln,`${CROPS[k].name} seeds`,n,cost,b.w-u(10),'#493126');c.add(ln);
      const no=this.button(-w/2-u(3.5),y,w,u(44),{label:'Cancel',style:'btnN',size:16,color:'#493126',onTap:()=>{if(this.modal===c)end()}}),ok=this.button(w/2+u(3.5),y,w,u(44),{label:'Buy',style:'btnP',size:16,color:'#193d21',pitch:1.2,onTap:()=>{if(this.modal===c){go();end()}}});c.add([no,ok])}}))}
  iconsAt(x,y,ks){/* show, don't tell: what a place offers pops up over it */const F=G.farm;ks.forEach((k,i)=>{const I=ICON[k];if(!I||!F.textures.exists(I[0]))return;const ix=x+(i-(ks.length-1)/2)*20,im=F.add.image(ix,y+8,I[0],I[1]).setScale(.55).setDepth(9600).setAlpha(0);
      F.tweens.chain({targets:im,tweens:[{alpha:1,y,duration:260,delay:500+i*180,ease:'Back.Out'},{y:y-4,duration:500,yoyo:true,repeat:6,ease:'Sine.InOut'},{alpha:0,duration:300,onComplete:()=>im.destroy()}]})})}
  signFx(b,ic,sc=.5){/* show, don't tell: an icon bobs beside the town button */const F=this,u=v=>this.u(v),key=ICON[ic]?ICON[ic][0]:ic;if(!F.textures.exists(key))return;const wp=b.scene&&b.scene!==this,p=wp?G.farm.toScreen(b.x,b.y-40):this.ptOf(b),o=wp?{x:p.x,y:p.y}:{x:p.x-u(46),y:p.y+u(34)},i=F.add.image(o.x,o.y-30,key,ICON[ic]?ICON[ic][1]:0).setScale(G.P*sc/2).setDepth(95).setAlpha(0);F.tweens.add({targets:i,alpha:1,duration:250});F.tweens.add({targets:i,y:o.y-36,duration:420,yoyo:true,repeat:6,ease:'Sine.InOut',onComplete:()=>F.tweens.add({targets:i,alpha:0,duration:300,onComplete:()=>i.destroy()})})}
  festFx(b){/* Rob: show, don't tell. In-season crops hop from the field into the festival chip */const st=G.st,u=v=>this.u(v),ks=Object.keys(CROPS).filter(k=>CROPS[k].unlock<=st.level),sk=ks.filter(k=>inSeason(k)),pool=sk.length?sk:ks,t=this.ptOf(b);
    for(let i=0;i<5;i++){const k=pool[i%pool.length],sx=this.W/2+(Math.random()-.5)*u(120),sy=this.H*.55+(Math.random()-.5)*u(60),ic=this.img(sx,sy,'item_'+k,.5).setDepth(90).setAlpha(0);
      this.tweens.chain({targets:ic,tweens:[{alpha:1,y:sy-u(16),duration:200,delay:300+i*260,ease:'Quad.Out'},{x:t.x,y:t.y,scale:ic.scale*.6,duration:520,ease:'Cubic.In',onComplete:()=>{ic.destroy();Snd.tap&&Snd.tap(1.3+i*.08)}}]})}}
  // one-time hints for round-3 features, shown only when nothing else is on screen (after the tutorial)
  featureHints(){const st=G.st;const tn=Date.now();if(st.tut<99)return false;/* Rob (Dec 18): hints never chain; event guides wait for calm */if(gBusy()||this.modal||this.guideShown||this.introPend||this.tutBox.visible||this.pointerTarget||G.deco){this.calmAt=tn;return false}if(tn-(this.calmAt||0)<HINT_GAP||tn-(this.hintAt||0)<HINT_GAP||tn-(this.bornAt||tn)<4000){if(!this.bornAt)this.bornAt=tn;return false}
    if(st.gq&&st.gq.length){gNext();if(st.gd){this.hintAt=tn;return true}}
    const E=[['fest',()=>st.level>=FEST_UNLOCK&&festOn()],['ped',()=>st.level>=PED_UNLOCK&&!!(G.farm&&G.farm.ped&&G.farm.ped.ready)],['sheep',()=>st.level>=SHEEP_UNLOCK&&bBuilt('barn')&&!!(G.farm&&G.farm.barnSpr)]].concat(Object.keys(CHAIN).map(k=>['b_'+k,()=>chainOpen(k)&&st.level>=(decoOf(k).lv||0)&&!(st.deco||[]).some(o=>o.k===k)&&(k!=='bakery'||st.mill.built)])),e=E.find(([k,c])=>!gDone(k)&&c());if(e&&gStart(e[0])){this.hintAt=tn;return true}return false}
  fishHint(){this.hintAt=Date.now();this.toast('The pond is open!');this.tweens.add({targets:this.fishBtn,scale:1.18,duration:220,yoyo:true,repeat:5,ease:'Sine.InOut'});this.pointerTarget=()=>this.modal?null:this.ptOf(this.fishBtn);this.time.delayedCall(4500,()=>{if(G.st.tut>=99)this.pointerTarget=null})}
  goFishing(){const st=G.st;if(st.level<FISH_UNLOCK){Snd.nope();this.toast(`Unlocks at level ${FISH_UNLOCK}.`);return}if(st.tut<99){this.toast('Finish the farm tutorial first.');return}if(this.modal||this.leaving)return;
    this.leaving=true;if(G.deco)this.exitDeco();/* Rob: leaving the farm ends Build mode */this.pointerTarget=null;G.tool=null;this.refreshTools();Snd.whoosh(true);this.cameras.main.fadeOut(240,30,20,20);G.farm.cameras.main.fadeOut(240,30,20,20);
    this.time.delayedCall(260,()=>{this.leaving=false;const sm=this.scene;sm.sleep('farm');sm.sleep('ui');Snd.weatherAmb('clear');sm.run('fish');sm.run('fishui')})}
  goTown(){const st=G.st;if(st.level<TOWN_UNLOCK&&!(st.town&&st.town.day)){Snd.nope();this.toast(`Unlocks at level ${TOWN_UNLOCK}.`);return}if(this.modal||this.leaving)return;
    this.leaving=true;if(G.deco)this.exitDeco();/* Rob: leaving the farm ends Build mode */this.pointerTarget=null;G.tool=null;this.refreshTools();Snd.whoosh(true);this.cameras.main.fadeOut(240,30,20,20);G.farm.cameras.main.fadeOut(240,30,20,20);
    this.time.delayedCall(260,()=>{this.leaving=false;const sm=this.scene;sm.sleep('farm');sm.sleep('ui');Snd.weatherAmb('clear');if(sm.isSleeping('town')){sm.wake('town');sm.wake('townui')}else{sm.run('town');sm.run('townui')}})}
  lumberHint(){this.toast('The woods are open!');this.tweens.add({targets:this.lumBtn,scale:1.18,duration:220,yoyo:true,repeat:5,ease:'Sine.InOut'});this.pointerTarget=()=>this.modal?null:this.ptOf(this.lumBtn);this.time.delayedCall(4500,()=>{if(G.st.tut>=99)this.pointerTarget=null})}
  goLumber(){const st=G.st;if(!lumOpen()){Snd.nope();this.toast(`Unlocks at level ${LUM_UNLOCK}.`);return}if(st.tut<99){this.toast('Finish the farm tutorial first.');return}if(st.lum)st.lum.woodsHint=true;/* Rob (Dec 18): been to the woods = no 'woods are open' hint */if(this.modal||this.leaving)return;if(this.guideShown==='woods'){this.hideTut();this.guideShown=null}
    this.leaving=true;if(G.deco)this.exitDeco();/* Rob: leaving the farm ends Build mode */this.pointerTarget=null;G.tool=null;this.refreshTools();Snd.whoosh(true);this.cameras.main.fadeOut(240,30,20,20);G.farm.cameras.main.fadeOut(240,30,20,20);
    this.time.delayedCall(260,()=>{this.leaving=false;const sm=this.scene;sm.sleep('farm');sm.sleep('ui');Snd.weatherAmb('clear');sm.run('lum');sm.run('lumui')})}
  goMine(){const st=G.st;if(!mineOpen()){Snd.nope();this.toast(`Unlocks at level ${MINE_UNLOCK}.`);return}if(this.modal||this.leaving)return;
    this.leaving=true;if(G.deco)this.exitDeco();/* Rob: leaving the farm ends Build mode */this.pointerTarget=null;G.tool=null;this.refreshTools();Snd.whoosh(true);this.cameras.main.fadeOut(240,30,20,20);G.farm.cameras.main.fadeOut(240,30,20,20);
    this.time.delayedCall(260,()=>{this.leaving=false;const sm=this.scene;sm.sleep('farm');sm.sleep('ui');Snd.weatherAmb('clear');if(sm.isSleeping('mine')){sm.wake('mine');sm.wake('mineui')}else{sm.run('mine');sm.run('mineui')}})}
  toggleMusic(){G.st.music=!G.st.music;G.st.music?Snd.startMusic():Snd.stopMusic();save();this.refreshHud()}
  // small countdown under each watered, growing crop (Rob). Screen-space so it stays crisp; hidden when zoomed far out
  cropTag(q){const F=G.farm,sp=F.toScreen((q.c+.5)*T,q.r*T-2),k=q.crop,nm=(CROPS[k]||ITEM(k)||{}).name||k;if(this.cropTagT)this.cropTagT.destroy();const t=this.txt(sp.x,sp.y,nm,14,'#ffffff',{stroke:'#3d2b2e',bold:true}).setDepth(60);this.cropTagT=t;
    this.tweens.add({targets:t,y:sp.y-this.u(14),duration:900,ease:'Quad.Out'});this.tweens.add({targets:t,alpha:0,delay:900,duration:400,onComplete:()=>{t.destroy();if(this.cropTagT===t)this.cropTagT=null}})}
  prodLabels(){const F=G.farm,st=G.st,L=this.prodL||(this.prodL={});if(!F||!F.cameras)return;const z=F.cameras.main.zoom,show=z>=G.z0*.6;
    const rows=[['mill',F.millBar,()=>prodText('mill')],['kitch',F.kitchBar,()=>prodText('kitch')]];
    rows.forEach(([id,bar,fn])=>{let t=L[id];const on=show&&bar&&bar.active&&bar.visible&&!F.millBuilding&&!F.kitchBuilding;
      if(!on){if(t)t.setVisible(false);return}
      if(!t){t=L[id]=this.ntxt(0,0,'',14,'#ffffff',{stroke:'#3d2b2e'}).setDepth(-1)}
      const s=fn();if(t.cur!==s){t.setText(s);t.cur=s}const sp=F.toScreen(bar.x,bar.y-9);t.setPosition(sp.x,sp.y).setScale(Phaser.Math.Clamp(z/G.z0,1,1.3)).setVisible(true)})}
  cropTimers(){const F=G.farm;if(!F||!F.cameras)return;const st=G.st,tn=now(),z=F.cameras.main.zoom,show=z>=G.z0*.6,L=this.cropTL||(this.cropTL=new Map()),seen=new Set();
    if(show)st.plots.forEach(p=>{if(!p.crop||!p.w)return;const tot=(p.f?TUT_GROW:CROPS[p.crop].grow)*1000*growMul(p.f?null:p.crop),rem=p.t+tot-tn;if(rem<=0)return;seen.add(p);
      let t=L.get(p);if(!t){t=this.txt(0,0,'',12,'#ffffff',{stroke:'#3d2b2e',num:true}).setDepth(-1);L.set(p,t)}
      const sec=Math.ceil(rem/1000),s=sec<60?sec+'s':sec<3600?Math.floor(sec/60)+':'+String(sec%60).padStart(2,'0'):Math.floor(sec/3600)+'h'+String(Math.floor(sec%3600/60)).padStart(2,'0');if(t.text!==s)t.setText(s);
      const sp=F.toScreen(p.c*T+8,p.r*T+14);t.setPosition(sp.x,sp.y).setScale(Phaser.Math.Clamp(z/G.z0,.8,1.3)).setVisible(true)});
    L.forEach((t,p)=>{if(!seen.has(p)){t.destroy();L.delete(p)}})}
  // ---------- floating fx ----------
  chipOf(k){return this.basket[k]||this.mats[k]}
  flyItem(crop,sx,sy){const chip=this.chipOf(crop)||{x:this.W-this.u(28),y:this.u(98),ic:{x:0},t:{setText(){}}} /* goods without a HUD chip still fly to the basket */,ib=this.invBtn&&this.invBtn.visible?this.invBtn:null;const tx=ib?ib.x:chip.x+chip.ic.x,ty=ib?ib.y:chip.y;const it=this.img(sx,sy,'item_'+crop,.6).setDepth(40);
    const mid={x:(sx+tx)/2+(Math.random()-.5)*this.u(40),y:Math.min(sy,ty)-this.u(60)};const path=new Phaser.Curves.QuadraticBezier(new Phaser.Math.Vector2(sx,sy),new Phaser.Math.Vector2(mid.x,mid.y),new Phaser.Math.Vector2(tx,ty));const o={t:0};
    this.tweens.add({targets:o,t:1,duration:550+Math.random()*150,ease:'Sine.In',onUpdate:()=>{const p=path.getPoint(o.t);it.setPosition(p.x,p.y);it.setScale(G.P*(.45-o.t*.15))},onComplete:()=>{it.destroy();chip.shown=(chip.shown||0)+1;chip.t.setText(String(chip.shown));if(ib){this.bump(ib,1.15,70);this.invFlash(crop,G.st.items[crop]??chip.shown)}else this.bump(chip,1.12,70);}});
    this.refreshXp()}
  // auto-bought seed: show the gold leaving so it's never a silent drain (Rob)
  spendPop(sx,sy,n,name){if(!n)return;const u=v=>this.u(v),c=this.add.container(sx,sy).setDepth(85);const t=this.txt(0,0,'-'+n,16,'#ff8a7a',{stroke:'#3d2b2e',num:true,ox:0});const ic=this.img(-u(9),0,'coin',.45);c.add([ic,t]);
    this.tweens.add({targets:c,y:sy-u(26),alpha:{from:1,to:0},duration:900,ease:'Quad.Out',onComplete:()=>c.destroy()});
    this.goldTxt.setText(String(G.st.gold));this.goldTxt.setColor('#ff9c8a');clearTimeout(this.goldRedT);this.goldRedT=setTimeout(()=>{if(this.goldTxt.active)this.goldTxt.setColor('#fff3a6')},450);
    this.tweens.killTweensOf(this.coinIc);this.coinIc.setScale(this.coinIc.base);this.tweens.add({targets:this.coinIc,angle:{from:-12,to:12},duration:60,yoyo:true,repeat:1,onComplete:()=>this.coinIc.setAngle(0)});
    if(name&&!G.st.seedBuyTip){G.st.seedBuyTip=true;save();this.toast(`Buying ${name.toLowerCase()} seeds.`)}}
  // overlapping yoyo tweens left chips stuck enlarged (Rob: boxes not uniform); always bounce from the chip's own base size
  bump(c,k,d,rep=0){/* fallback fly targets (goods without a HUD chip) are plain objects */if(!c||typeof c.setScale!=='function'||!c.scene)return;const b=c.base||1;this.tweens.killTweensOf(c);c.setScale(b);this.tweens.add({targets:c,scale:b*k,duration:d,yoyo:true,repeat:rep,onComplete:()=>{if(c.scene)c.setScale(c.base||1)}})}
  refreshXp(){const st=G.st,a=xpFor(st.level),b=xpFor(st.level+1);this.xpTxt.setText(`${Math.min(st.xp,b)-a}/${b-a} XP`);this.tweens.add({targets:this.xpFill,width:Math.max(1,this.xpW*Phaser.Math.Clamp((st.xp-a)/(b-a),0,1)),duration:300})}
  flyCoins(n,sx,sy,done){this.lastFly=Date.now();const tx=this.coinIc.x,ty=this.coinIc.y,count=Math.min(12,n);let arrived=0;const per=n/count;
    for(let i=0;i<count;i++){const c=this.img(sx,sy,'coin',.55).setDepth(90);const ox=(Math.random()-.5)*this.u(90),oy=(Math.random()-.5)*this.u(60);
      this.tweens.chain({targets:c,tweens:[{x:sx+ox,y:sy+oy,duration:220,ease:'Quad.Out'},{x:tx,y:ty,duration:450,delay:i*45,ease:'Quad.In',onComplete:()=>{c.destroy();arrived++;this.goldShown=Math.min(G.st.gold,Math.round(this.goldShown+per));if(arrived===count)this.goldShown=G.st.gold;this.goldTxt.setText(String(this.goldShown));if(arrived===1){/* Rob (Dec 18): after a jingle (achievement, level up) the coins play once it ends */const cs=()=>count>1?Snd.coinsUp():Snd.coin(),wt=Snd.waitBig(1.05);wt>0?setTimeout(cs,wt*1000):cs()}{const ci=this.coinIc;this.tweens.killTweensOf(ci);ci.setScale(ci.base).setAngle(0);this.tweens.add({targets:ci,scale:ci.base*1.3,duration:60,yoyo:true,onComplete:()=>ci.setScale(ci.base)})} /* Rob: coin got huge: overlapping pulses used old hard-coded scales */if(arrived===count&&done)done()}}]})}}
  flyStars(sx,sy){for(let i=0;i<6;i++){const s=this.img(sx,sy,'star',.55).setDepth(70);this.tweens.chain({targets:s,tweens:[{x:sx+(Math.random()-.5)*this.u(80),y:sy+(Math.random()-.5)*this.u(50),duration:200},{x:this.xpFill.x+this.xpFill.width,y:this.xpFill.y,duration:500,delay:200+i*50,ease:'Quad.In',onComplete:()=>{s.destroy();if(i===5)this.refreshXp()}}]})}}
  // ---------- modals ----------
  openQuests(){const st=G.st,u=v=>this.u(v),q=questDaily(),w=Math.min(this.W-u(24),u(340)),h=u(372);save();
    this.openModal(w,h,(c)=>{c.add(this.txt(0,-h/2+u(26),'Daily Quests',20,'#4a2f22',{bold:true}));const sub=this.ntxt(0,-h/2+u(50),'',12,'#6a4a3a');c.add(sub);
      const ms=()=>{const d=new Date(now()),et=new Date(d.toLocaleString('en-US',{timeZone:'America/New_York'}));return (24*3600-(et.getHours()*3600+et.getMinutes()*60+et.getSeconds()))*1000};
      const R=qReward();let y=-h/2+u(98);
      q.list.forEach(x=>{const Q=QUESTS[x.id],done=x.p>=x.n;c.add(this.slice(0,y,w-u(28),u(62),'chip'));c.add(this.img(-w/2+u(38),y-u(4),Q.ico(x),.6));
        c.add(this.ntxt(-w/2+u(62),y-u(14),Q.txt(x),12,'#ffffff',{ox:0,stroke:'#3d2b2e'}));
        c.add(this.ntxt(-w/2+u(62),y+u(6),`${x.p}/${x.n}`,13,done?'#b5ec8f':'#f6e7c8',{ox:0,stroke:'#3d2b2e'}));
        c.add(this.img(-w/2+u(130),y+u(7),'coin',.35));c.add(this.txt(-w/2+u(140),y+u(6),String(R.gold),12,'#fff3a6',{ox:0,stroke:'#3d2b2e'}));c.add(this.txt(-w/2+u(170),y+u(6),`+${R.xp} XP`,11,'#bff3ee',{ox:0,stroke:'#3d2b2e'}));
        if(x.claimed)c.add(this.txt(w/2-u(50),y,'Done!',13,'#b5ec8f',{stroke:'#3d2b2e',bold:true}));
        else{const b=this.button(w/2-u(50),y,u(70),u(32),{label:'Claim',style:'btnG',size:13,color:'#24401a',pitch:1.2,onTap:()=>{if(!actClaimQuest(q.list.indexOf(x)).ok)return;save();haptic(15);const m=b.getWorldTransformMatrix();this.flyCoins(R.gold,m.tx,m.ty);/* Rob: keep the board open while claiming */b.setVisible(false);c.add(this.txt(b.x,b.y,'Done!',13,'#b5ec8f',{stroke:'#3d2b2e',bold:true}));if(c.chestBtn)this.setEnabled(c.chestBtn,q.list.every(z=>z.claimed));this.refreshHud();G.farm.qbFx()}});this.setEnabled(b,done);c.add(b)}
        y+=u(72)});
      const C=qChest(),all=q.list.every(x=>x.claimed);c.add(this.slice(0,y+u(4),w-u(28),u(56),'chip'));c.add(this.txt(-w/2+u(30),y-u(8),'Finish all 3: bonus',12,'#ffffff',{ox:0,stroke:'#3d2b2e',bold:true}));
      c.add(this.img(-w/2+u(36),y+u(14),'coin',.35));c.add(this.txt(-w/2+u(46),y+u(13),String(C.gold),12,'#fff3a6',{ox:0,stroke:'#3d2b2e'}));c.add(this.txt(-w/2+u(84),y+u(13),`+${C.xp} XP`,11,'#bff3ee',{ox:0,stroke:'#3d2b2e'}));
      if(q.chest)c.add(this.txt(w/2-u(50),y+u(4),'Done!',13,'#b5ec8f',{stroke:'#3d2b2e',bold:true}));
      else{const cb=this.button(w/2-u(50),y+u(4),u(70),u(32),{label:'Claim',style:'btnSel',size:13,pitch:1.3,onTap:()=>{if(!actClaimQuestChest().ok)return;save();Snd.chestOpen();haptic(20);const m=cb.getWorldTransformMatrix();this.flyCoins(C.gold,m.tx,m.ty);this.flyStars(m.tx,m.ty);cb.setVisible(false);c.add(this.txt(cb.x,cb.y,'Done!',13,'#b5ec8f',{stroke:'#3d2b2e',bold:true}));this.refreshHud();G.farm.qbFx()}});this.setEnabled(cb,all);c.add(cb);c.chestBtn=cb}
      const upd=()=>{if(this.modal!==c){ev.remove();return}const s=Math.ceil(ms()/60000);sub.setText(`New quests in ${Math.floor(s/60)}h ${String(s%60).padStart(2,'0')}m (midnight ET)`)};const ev=this.time.addEvent({delay:1000,loop:true,callback:upd});upd()},{onClose:()=>{this.closeModal();this.time.delayedCall(400,()=>{if(!this.modal)this.checkLevel()})}})}
  /* a villager's order (menu redesign): who and hearts in the header, what they say, one row per item (all rows must be covered to give), what it pays */
  onVillagerTap(){const st=G.st,o=st.order;if(!o)return;const u=v=>this.u(v),tut=st.tut<99,OL=orderLines(o),V=vill(o.who),pls=OL.map(l=>ITEM(l.crop).pl),say=V.q.replace('{pl}',pls.length>1?pls.slice(0,-1).join(', ')+' and '+pls[pls.length-1]:pls[0]);
    const pw=Math.min(this.W-u(16),u(380)),short=OL.filter(l=>(st.items[l.crop]||0)<l.qty),ok=!short.length,adN=!tut&&ok?adsLeft():0,G2='#193d21',N='#493126',PW=u(76),sayT=()=>this.txt(0,0,say,14,'#6a4a3a',{ox:0,align:'left',wrap:pw-u(24)-PW-u(34)}),t0=sayT(),qh=Math.max(PW+u(16),t0.height+u(20)),RH=u(56),RG=u(6),GH=u(44);t0.destroy();
    /* short on something = a button that goes to where it comes from; a farm crop puts its seeds in hand (Rob, Dec 18) */
    const crop=k=>CROPS[k]&&CROPS[k].unlock<=st.level,get=k=>crop(k)?()=>{this.closeModal();this.selectSeed(k);/* FJ-003: seeds in hand, so the next drag over empty plots plants */if(G.st.plots.some(p=>plotMode(p)==='dibber'))this.seedMode();this.toast(`${CROPS[k].name} seeds selected.`)}:this.itemSrc(k)[1]?()=>this.goSrc(this.itemSrc(k)[1]):null;
    let c0=null;const once=fn=>()=>{/* a second tap while the panel fades out does nothing */if(this.modal!==c0)return;this.tapGuard();fn()},one=OL.length===1&&!ok&&!tut?get(OL[0].crop):null;
    const c=c0=this.openPanel({title:V.name,rw:tut||st.level<FR_UNLOCK?0:u(92),bodyH:u(12)+qh+u(8)+OL.length*(RH+RG)+GH+u(12),footH:u(20)+GH+(adN?GH+u(7):0),lock:tut,
      body:(c,b)=>{const x0=-b.w/2+u(12),x1=b.w/2-u(12);let y=b.y0+u(12)+qh/2;c.add(this.slice(0,y,x1-x0,qh,'strip2'));c.add(this.portrait(x0+u(8)+PW/2,y,V.id,0,PW));/* Rob (Dec 18): villager order lines stay */const q=sayT();q.x=x0+PW+u(20);q.y=y;c.add(q);y+=qh/2+u(8);
        OL.forEach(l=>{const cy=y+RH/2,k=l.crop,have=st.items[k]||0,lok=have>=l.qty,pl=ITEM(k).pl,tx=x0+u(56),go=!lok&&!one&&!tut?get(k):null;c.add([this.slice(0,cy,x1-x0,RH,'card2'),this.img(x0+u(30),cy,'item_'+k,1)]);
          const right=go?u(84):u(36);c.add(this.fitW(this.ntxt(tx,cy-u(11),l.qty+' '+(l.qty>1?pl[0].toUpperCase()+pl.slice(1):itemName(k)),16,N,{ox:0}),x1-tx-right-u(6)));c.add(this.ntxt(tx,cy+u(12),'Have '+have,14,lok?'#3d6b32':'#9b432f',{ox:0}));
          if(lok)c.add(this.img(x1-u(26),cy,'recOk',1));else if(go)c.add(this.button(x1-u(8)-u(38),cy,u(76),u(44),{label:crop(k)?'Plant':'Get',size:16,style:'btnN',color:N,onTap:once(go)}));y+=RH+RG});
        /* gold and XP: two boxes, each as wide as its numbers need */const pay=[['coin',this.bonusTxt(0,0,o.g0!=null?o.g0:o.gold,o.gold,16,N,{})],['star',this.bonusTxt(0,0,o.x0!=null?o.x0:o.xp,o.xp,16,N,{},null,'XP')]].map(([ic,t])=>{const i=this.img(0,y+GH/2,ic,1);return{i,t,w:i.displayWidth+u(7)+t.width}}),pad=(x1-x0-u(6)-pay[0].w-pay[1].w)/2;let px=x0;
        pay.forEach(({i,t,w})=>{const bw=w+pad;i.x=px+pad/2+i.displayWidth/2;t.x=i.x+i.displayWidth/2+u(7);t.y=y+GH/2;c.add([this.slice(px+bw/2,y+GH/2,bw,GH,'strip2'),i,t]);px+=bw+u(6)})},
      foot:(c,b)=>{const x0=-b.w/2+u(12),W=b.w-u(24),g=u(6),dw=tut?0:(W-g)*.36,y=b.y0+u(10)+GH/2;
        if(!tut){const d=this.button(x0+dw/2,y,dw,GH,{label:'Decline',style:'btnN',size:16,color:N,onTap:once(()=>this.declineOrder())});d.tutKey='decline';c.add(d)}
        const mw=tut?W:W-g-dw,mx=x0+W-mw/2,on=ok||!!one,m=this.button(mx,y,mw,GH,{label:one?(crop(OL[0].crop)?'Plant ':'Get ')+ITEM(OL[0].crop).pl:'Give',size:16,style:on?'btnP':'btnD',color:on?G2:'#807765',pitch:1.2,onTap:once(one||(()=>this.fulfil()))});this.fitW(m.label,mw-u(16));m.enabled=on;if(!one)m.tutKey='give';this.giveBtn=m;c.add(m);
        /* opt-in rewarded ad: double the gold, capped per day (same cap with Ad-skip). Only there when the order can be given */
        if(adN){const ab=this.button(0,y+GH+u(7),W,GH,{style:'btnAd',pitch:1.1,onTap:once(()=>{if(this.blocking)return;this.watchAd(()=>{if(this.modal===c)this.fulfil(AD_ORDER_MUL)})})}),C='#214b48',ic=this.img(0,0,ownSkip()?'coin':'tv',.32),t=this.ntxt(0,-u(1),`${ownSkip()?'Give for':'Watch ad:'} 2x gold`,16,C,{ox:0}),n=this.ntxt(W/2-u(12),-u(1),adN+' left',14,C,{ox:1}),r=W-u(24)-n.width,w=ic.displayWidth+u(8)+t.width;ic.x=-W/2+u(12)+Math.max(0,(r-w)/2)+ic.displayWidth/2;t.x=ic.x+ic.displayWidth/2+u(8);ab.add([ic,t,n]);c.add(ab)}}});
    if(c&&!tut&&st.level>=FR_UNLOCK)c.add(this.heartRow(c.mw/2-u(102),-c.mh/2+u(HDR_H/2),hearts(o.who),.8));
    this.tutEvent('villagerTap')}
  /* Rob (Dec 21): pick an item, the slider starts at max, hit Sell. After a sale the next item is ready */
  openBin(sel,at,next){/* at: scroll position to keep on a redraw; next: sel is a new pick after a sale, so bring it into view */const st=G.st,u=v=>this.u(v);let list=null;this.binTut=null;if(st.tut<99&&st.tut!==16){this.toast('The shipping bin opens after the tutorial.');return}
    const rows=this.invRows().filter(r=>binSells(r[2])),cur=rows.find(r=>r[2]===sel)||rows[0],G0=this.itemGrid(rows),foot=rows.length?u(SELL_H+44):0;
    this.openPanel({title:'Shipping bin',icon:'crateF',bodyH:u(12)+Math.max(u(80),G0.h),footH:foot,body:(c,b)=>{if(!rows.length){c.add(this.txt(0,(b.y0+b.y1)/2,'Nothing to sell',14,'#77634e'));return}
      const L=list=this.panelList(c,b,b.y0+u(12),b.y1,G0.h),re=k=>{this.closeModal(true);this.still(()=>this.openBin(k,L.pos()))},tiles=G0.draw(L,r=>{if(r[2]!==cur[2])re(r[2])});tiles[cur[2]].bg.setTexture('card2Sel');L.refresh();if(at!=null)L.to(at);/* a tapped tile stays where it is */if(at==null||cur[2]!==sel||next)L.show(...tiles[cur[2]].span)},
      foot:(c,b)=>{const k=cur[2],i=rows.indexOf(cur);const ea=this.eachTxt(b.w/2-u(14),b.y0+u(24),k);c.add([this.fitW(this.txt(-b.w/2+u(14),b.y0+u(24),itemName(k),16,'#493126',{ox:0}),b.w-u(38)-ea.width),ea]);
        const nx=(rows[i+1]||rows[i-1]||[])[2],bt=this.sellBox(c,b,b.y0+u(42),k,cur[1],(q,b2)=>{this.sellGo(k,q,b2);const left=st.items[k]>0;this.closeModal(true);if(st.tut===16&&!(st.items.wheat>0)){this.time.delayedCall(700,()=>this.tutCycle2());return}this.still(()=>this.openBin(left?k:nx,list.pos(),!left))});if(k==='wheat'&&st.tut===16)this.binTut=bt}})}
  /* Rob (Dec 20): no toast on decline; the villager says an accepting line in a bubble while walking away */
  declineOrder(){const st=G.st;if(st.tut<99)return;const who=st.order&&st.order.who;this.closeModal();actDeclineOrder();const v=G.farm.vil;G.farm.villagerLeave(true);save();if(v&&who){const L=vill(who).bye||[];if(L.length)this.say('vil',()=>v.scene?{x:v.x,y:v.y-40}:null,L[Math.floor(Math.random()*L.length)])}}
  fulfil(mul=1){const st=G.st,o=st.order,prevLv=st.level,res=actFulfilOrder(mul);if(!res.ok)return;const fr=res.fr;if(fr){const v=G.farm.vil;if(v){const p=G.farm.toScreen(v.x,v.y-44);this.time.delayedCall(250,()=>this.heartPop(p.x,p.y,fr.add))}}orderLines(o).forEach(l=>{const c=this.chipOf(l.crop);if(c)c.shown=st.items[l.crop]});const g=res.gold;
    const gp=this.giveBtn.getWorldTransformMatrix();this.closeModal(true);Snd.buy();this.refreshHud();
    this.flyCoins(g,gp.tx,gp.ty,()=>{this.flyStars(this.W/2,this.H/2);this.time.delayedCall(900,()=>{if(fr&&fr.ups.length)this.friendUp(o.who,fr.ups.slice(),()=>this.checkLevel(prevLv));else this.checkLevel(prevLv)})});{const v=G.farm.vil,V=vill(o.who);G.farm.villagerLeave();if(v&&V.thx)this.say('vil',()=>v.scene?{x:v.x,y:v.y-40}:null,V.thx,1800)}save();this.tutEvent('give');if(mul>1)this.toast(`Double gold! +${g}`)}
  /* ---------- Layout planner (DEV, Rob Dec 20): place tile footprints for the planned town pieces on the farm, resize them, export coords and sizes. Dev-only: it never changes the game ---------- */
  layoutPlanner(){const st=G.st,F=G.farm,u=v=>this.u(v),W=this.W,H=this.H;if(this.lp)return;st.dev.layout=st.dev.layout||[];const P=st.dev.layout;
    const KINDS=[['Stand',3,2,0xffb04a,"Mabel's stand"],['Board',2,1,0x6ec8ff,'Town Board'],['Well',2,2,0x8ad0ff,'Well'],['House',4,3,0xc58aff,"Mayor's house"],['Hall',6,4,0xff7a6a,'Old Grange Hall'],['Block',1,1,0xb5ec8f,'Block']];
    const lp=this.lp={sel:null};const g=F.add.graphics().setDepth(9100),gb=F.add.graphics().setDepth(9099),labs=[];
    gb.fillStyle(0xff3030,.18);for(let r=0;r<WH/T;r++)for(let c=0;c<WW/T;c++)if(!tileFree(c,r,{k:'_lp',nonat:1}))gb.fillRect(c*T,r*T,T,T);
    gb.lineStyle(1,0xffffff,.25);for(let c=0;c<=WW/T;c++)gb.lineBetween(c*T,0,c*T,WH);for(let r=0;r<=WH/T;r++)gb.lineBetween(0,r*T,WW,r*T);
    const ph=u(196),pc=this.add.container(W/2,H-ph/2).setDepth(60),pw=Math.min(W,u(560));pc.add(this.slice(0,0,pw,ph,'panel'));
    const info=this.txt(0,-ph/2+u(18),'',12,'#4a2f22');pc.add(info);
    const draw=()=>{g.clear();labs.forEach(t=>t.destroy());labs.length=0;P.forEach(p=>{const K=KINDS.find(k=>k[4]===p.name)||KINDS[5],on=p===lp.sel;g.fillStyle(K[3],on?.6:.42).fillRect(p.c*T,p.r*T,p.w*T,p.h*T);g.lineStyle(on?2:1,on?0xffffff:0x3d2b2e,1).strokeRect(p.c*T+.5,p.r*T+.5,p.w*T-1,p.h*T-1);
        const t=F.add.text(p.c*T+2,p.r*T+1,p.name,{fontFamily:FONT,fontSize:'8px',color:'#ffffff',stroke:'#3d2b2e',strokeThickness:2}).setDepth(9101);labs.push(t)});
      const s=lp.sel;info.setText(s?`${s.name}: col ${s.c}, row ${s.r}, ${s.w}x${s.h} tiles`:'Pick a piece, tap the farm to place it. Drag a piece to move it.');save()};
    const bw=(pw-u(28))/6;KINDS.forEach((K,i)=>pc.add(this.button(-pw/2+u(14)+bw/2+i*bw,-ph/2+u(50),bw-u(4),u(34),{label:K[0],size:10,onTap:()=>{lp.add=K;lp.sel=null;info.setText(`Tap the farm to place: ${K[4]}`)}})));
    const ctl=[['W -',()=>{if(lp.sel&&lp.sel.w>1)lp.sel.w--}],['W +',()=>{if(lp.sel)lp.sel.w++}],['H -',()=>{if(lp.sel&&lp.sel.h>1)lp.sel.h--}],['H +',()=>{if(lp.sel)lp.sel.h++}],['Remove',()=>{if(lp.sel){P.splice(P.indexOf(lp.sel),1);lp.sel=null}}],['Zoom -',()=>F.zoomAt(F.cameras.main.zoom/1.25,W/2,H/2)],['Zoom +',()=>F.zoomAt(F.cameras.main.zoom*1.25,W/2,H/2)],
      ['Export',()=>{const out=JSON.stringify({tile:T,pieces:P.map(p=>({name:p.name,col:p.c,row:p.r,w:p.w,h:p.h,x:p.c*T,y:p.r*T}))},null,1);try{navigator.clipboard.writeText(out);this.toast('Layout copied to the clipboard.')}catch(e){}console.log('FJ_LAYOUT',out);this.lpShow(out)}],['Done',()=>exit()]];
    const cw=(pw-u(28))/5;ctl.forEach(([l,f],i)=>pc.add(this.button(-pw/2+u(14)+cw/2+(i<5?i:i-5+.5)*cw,-ph/2+u(i<5?96:140),cw-u(4),u(34),{label:l,size:11,style:l==='Done'?'btnG':l==='Remove'?'btnR':'btn',onTap:()=>{f();draw()}})));
    /* input: a full-screen catcher above the farm, below the panel. Tap = place/select, drag a piece = move it, drag elsewhere = pan */
    const cat=this.add.rectangle(0,0,W,H-ph,0x000000,0.001).setOrigin(0).setDepth(59).setInteractive();let drag=null;
    const tile=p=>{const w=F.toWorld(p.x,p.y);return{c:Math.floor(w.x/T),r:Math.floor(w.y/T)}};
    cat.on('pointerdown',p=>{p.__ui=p.downTime;const t=tile(p),hit=[...P].reverse().find(q=>t.c>=q.c&&t.c<q.c+q.w&&t.r>=q.r&&t.r<q.r+q.h);drag={x:p.x,y:p.y,t,hit,o:hit?{c:hit.c,r:hit.r}:null,sx:F.cameras.main.scrollX,sy:F.cameras.main.scrollY,moved:false}});
    cat.on('pointermove',p=>{if(!drag||!p.isDown)return;const dx=p.x-drag.x,dy=p.y-drag.y;if(Math.abs(dx)+Math.abs(dy)>u(6))drag.moved=true;if(!drag.moved)return;const cm=F.cameras.main;if(drag.hit){const t=tile(p);drag.hit.c=drag.o.c+t.c-drag.t.c;drag.hit.r=drag.o.r+t.r-drag.t.r;lp.sel=drag.hit;draw()}else{cm.scrollX=drag.sx-dx/cm.zoom;cm.scrollY=drag.sy-dy/cm.zoom}});
    cat.on('pointerup',p=>{if(!drag)return;const d=drag;drag=null;if(d.moved)return;if(d.hit){lp.sel=d.hit;draw();return}if(lp.add){const K=lp.add,o={name:K[4],c:d.t.c,r:d.t.r,w:K[1],h:K[2]};P.push(o);lp.sel=o;lp.add=null;Snd.tap(1.1);draw()}else{lp.sel=null;draw()}});
    const exit=()=>{cat.destroy();pc.destroy();g.destroy();gb.destroy();labs.forEach(t=>t.destroy());this.lp=null;save()};draw()}
  lpShow(out){const u=v=>this.u(v),w=Math.min(this.W-u(16),u(360)),h=Math.min(this.H-u(16),u(420));this.openModal(w,h,c=>{c.add(this.txt(0,-h/2+u(22),'Layout export',16,'#4a2f22',{bold:true}));const t=this.add.text(-w/2+u(16),-h/2+u(44),out,{fontFamily:'monospace',fontSize:Math.round(10*G.S)+'px',color:'#4a2f22',wordWrap:{width:w-u(32)}});c.add(t);c.add(this.button(0,h/2-u(28),u(110),u(38),{label:'Close',style:'btnG',size:14,onTap:()=>this.closeModal(true)}))})}
  // ---------- seasons + weather ----------
  seaKey(wx){const si=seasonIdx();if(wx==='rain')return['icRain',.62];/* Rob (Dec 18): smaller cloud on the HUD */if(wx==='snow')return['icSnow',1.6];return[['hudSpring','icSun','hudAutumn','hudWinter'][si],[1,1,1,1][si]]}
  buildWeather(){(this.wxObjs||[]).forEach(o=>o.destroy());this.wxObjs=[];const st=G.st,wx=weather(),si=seasonIdx(),W=this.W,H=this.H,P=G.P;Snd.weatherAmb(wx);Snd.refreshSeason();
    if(wx==='rain'){this.wxObjs.push(this.add.rectangle(0,0,W,H,0x2e4258,.16).setOrigin(0).setDepth(-2));
      this.wxObjs.push(this.add.particles(0,0,'wdrop',{frame:[0,1],x:{min:-60,max:W+20},y:-24,lifespan:Math.round(1000*H/(H*.95))+200,speedY:{min:H*.85,max:H*1.05},speedX:{min:-90,max:-60},scale:P*.5,alpha:{start:.75,end:.5},frequency:16,quantity:2}).setDepth(-1))}
    else if(wx==='snow'){this.wxObjs.push(this.add.rectangle(0,0,W,H,0xdfe8ff,.05).setOrigin(0).setDepth(-2));
      this.wxObjs.push(this.add.particles(0,0,'w8',{frame:[0,1],x:{min:-20,max:W+20},y:-12,lifespan:Math.round(H/45*1000),speedY:{min:30,max:60},speedX:{min:-18,max:18},scale:{min:P*.4,max:P*.62},alpha:.75,rotate:{min:0,max:360},frequency:110}).setDepth(-1))}
    else if(si===0&&this.textures.exists('petal21')){const tx=this.textures.get('petal21');[['pA',18,2,3,4],['pB',14,12,4,4],['pC',27,27,4,3]].forEach(([k,x,y,w,h])=>{if(!tx.has(k))tx.add(k,0,x,y,w,h)});
      this.wxObjs.push(this.add.particles(0,0,'petal21',{frame:['pA','pB','pC'],x:{min:0,max:W},y:-12,lifespan:Math.round(H/36*1000),speedY:{min:24,max:44},speedX:{min:-26,max:6},scale:P*.75,rotate:{start:0,end:360},alpha:{start:.9,end:.6},frequency:3500}).setDepth(-1))}
    else if(si===2&&st.tut>=99)this.wxObjs.push(this.add.particles(0,0,'w8',{frame:[2,3],x:{min:0,max:W},y:-12,lifespan:Math.round(H/40*1000),speedY:{min:28,max:50},speedX:{min:-30,max:10},scale:P*.6,rotate:{start:0,end:540},frequency:1400}).setDepth(-1))}
  openSeason(){gEv('season',this);const st=G.st,u=v=>this.u(v),si=seasonIdx(),wx=weather(),d=seasonDay(),left=SEASON_DAYS-d+1,w=Math.min(this.W-u(24),u(320));
    const crops=Object.keys(CROPS).filter(k=>(CROP_SEASONS[k]||[]).includes(si)&&CROPS[k].unlock<=st.level),cr=Math.max(1,Math.ceil(crops.length/2)),ch=cr*u(34)+u(12),h=u(240)+Math.max(0,ch-u(46));
    this.openModal(w,h,c=>{c.add(this.txt(0,-h/2+u(26),SEASON_NAMES[si],22,'#4a2f22',{bold:true}));c.add(this.txt(0,-h/2+u(50),`Day ${d} of ${SEASON_DAYS}. ${SEASON_NAMES[(si+1)%4]} in ${left} day${left>1?'s':''}.`,12,'#6a4a3a'));
      const [ik,isc]=this.seaKey(wx);c.add(this.slice(0,-u(40),w-u(32),u(44),'chip'));c.add(this.img(-w/2+u(38),-u(40),ik,isc*1.3));
      c.add(this.txt(-w/2+u(62),-u(40),wx==='rain'?'Rainy day!':wx==='snow'?'Snowy day!':'Clear skies!',12,'#ffffff',{ox:0,align:'left',stroke:'#3d2b2e',wrap:w-u(96)}));
      c.add(this.txt(0,u(10),crops.length>1?'Seasonal Crops':'Seasonal Crop',14,'#4a2f22',{bold:true}));
      /* Rob (Dec 17): names overlapped the next icon -> 2-column grid, each name fit to its cell */
      const cy=u(23)+ch/2,cw=(w-u(48))/2;c.add(this.slice(0,cy,w-u(32),ch,'chip'));if(!crops.length)c.add(this.txt(0,cy,'Nothing you grow yet',12,'#ffffff',{stroke:'#3d2b2e'}));
      crops.forEach((k,i)=>{const col=crops.length===1?.5:i%2,x=-w/2+u(24)+col*cw,y=u(23)+u(6)+u(17)+Math.floor(i/2)*u(34);c.add(this.img(x+u(16),y,'item_'+k,.55));c.add(this.fitW(this.txt(x+u(34),y,CROPS[k].name,13,'#ffffff',{ox:0,stroke:'#3d2b2e'}),cw-u(40)));const hz=this.add.rectangle(x+cw/2,y,cw,u(32),0,0).setInteractive();hz.on('pointerup',()=>this.toast(SEA_TIP));c.add(hz)});
      })}
  // ---------- achievements ----------
  openAch(pg0=0){const st=G.st,u=v=>this.u(v),per=Math.max(4,Math.min(7,Math.floor((this.H-u(214))/u(52)))),pages=Math.ceil(ACH.length/per),w=Math.min(this.W-u(16),u(340)),h=u(194)+per*u(52);st.achC=st.achC||{};
    /* Rob: claiming used to close and reopen the book; now rows and pages redraw in place */
    this.openModal(w,h,c=>{c.add(this.img(-w/2+u(30),-h/2+u(28),'icBook',.7));c.add(this.txt(0,-h/2+u(24),'Achievements',21,'#4a2f22',{bold:true}));
      c.add(this.txt(0,-h/2+u(48),`Level ${st.level}: ${st.xp-xpFor(st.level)} / ${xpFor(st.level+1)-xpFor(st.level)} XP to level ${st.level+1}`,11,'#6a4a3a'));
      let dyn=null;const draw=pg=>{if(dyn)dyn.destroy();dyn=this.add.container(0,0);c.add(dyn);const D=o=>{dyn.add(o);return o},list=ACH.slice(pg*per,pg*per+per);
      list.forEach((a,i)=>{const y=-h/2+u(92)+i*u(52),t=achTier(a),cl=st.achC[a.id]||0,v=achVal(a.id),next=a.g[Math.min(t,2)],done=t>=3&&cl>=3;D(this.slice(0,y,w-u(24),u(46),'chip'));
        const tr=this.img(-w/2+u(36),y,'icTrophy',.6);if(!t)tr.setTint(0x666666).setAlpha(.6);D(tr);if(t)D(this.txt(-w/2+u(48),y+u(12),ROMAN[t-1],10,'#fff3a6',{stroke:'#3d2b2e',bold:true}));
        /* FJ-008: while a tier waits to be claimed, the row shows that tier and its finished goal, not the next target */const cq=cl<t;D(this.txt(-w/2+u(62),y-u(10),a.name+(cq?' '+ROMAN[cl]:t?' '+ROMAN[t-1]:''),13,'#ffffff',{ox:0,stroke:'#3d2b2e',bold:true}));D(this.txt(-w/2+u(62),y+u(9),done?'All tiers done!':cq?a.d.replace('{n}',a.g[cl])+'  Done!':a.d.replace('{n}',next)+`  (${Math.min(v,next)}/${next})`,10,cq?'#b5ec8f':'#f6e7c8',{ox:0,stroke:'#3d2b2e'}));
        if(cl<t){const g=ACH_GOLD[cl],b=this.button(w/2-u(48),y,u(72),u(32),{label:'+'+g,icon:'coin',iconScale:.35,style:'btnSel',size:13,pitch:1.3,onTap:()=>{if(!actClaimAch(a.id).ok)return;save();Snd.achClaim();const m=b.getWorldTransformMatrix();this.flyCoins(g,m.tx,m.ty);this.refreshHud();this.time.delayedCall(0,()=>{if(this.modal===c)draw(pg)})}});D(b)}});
      if(pages>1){D(this.txt(0,h/2-u(74),`${pg+1} / ${pages}`,12,'#6a4a3a',{num:true}));if(pg>0)D(this.button(-u(70),h/2-u(74),u(56),u(32),{label:'<',style:'btn',size:16,onTap:()=>this.time.delayedCall(0,()=>draw(pg-1))}));if(pg<pages-1)D(this.button(u(70),h/2-u(74),u(56),u(32),{label:'>',style:'btn',size:16,onTap:()=>this.time.delayedCall(0,()=>draw(pg+1))}))}
      /* Rob (FJ-019): one button claims every finished tier on every page */{let tot=0;ACH.forEach(a=>{const t=achTier(a);for(let i=st.achC[a.id]||0;i<t;i++)tot+=ACH_GOLD[i]});const ca=D(this.button(0,h/2-u(30),u(170),u(40),{label:tot?'Claim all +'+tot:'Claim all',icon:'coin',iconScale:.4,style:'btnSel',size:14,pitch:1.3,onTap:()=>{const r=actClaimAllAch();if(!r.ok)return;const g=r.gold;save();Snd.achClaim();const m=ca.getWorldTransformMatrix();this.flyCoins(g,m.tx,m.ty);this.refreshHud();this.time.delayedCall(0,()=>{if(this.modal===c)draw(pg)})}}));this.setEnabled(ca,tot>0)}};
      draw(pg0)})}
  // ---------- festival ----------
  openFest(){gEv('fest',this);const st=G.st,u=v=>this.u(v),F=FEST[seasonIdx()],fs=festState(),ks=Object.keys(CROPS).filter(k=>CROPS[k].unlock<=st.level),w=Math.min(this.W-u(16),u(330)),h=Math.min(this.H-u(24),u(196)+ks.length*u(46));
    const endMs=()=>{const tn=now(),d=new Date(tn),p=Object.fromEntries(new Intl.DateTimeFormat('en-US',{timeZone:'America/New_York',hour12:false,hour:'2-digit',minute:'2-digit'}).formatToParts(d).map(x=>[x.type,x.value]));return((24-(+p.hour%24))*60-(+p.minute))*60000+(SEASON_DAYS-seasonDay())*864e5};
    this.openModal(w,h,c=>{c.add(this.img(-w/2+u(30),-h/2+u(28),'icFest',.7));c.add(this.txt(0,-h/2+u(26),F.name,21,'#c2456a',{bold:true}));const sub=this.txt(0,-h/2+u(50),'',11,'#6a4a3a');c.add(sub);
      c.add(this.txt(0,-h/2+u(76),'In-season crops count double. Orders +25%.',11,'#6a4a3a'));
      const by=-h/2+u(108),bw=w-u(60);c.add(this.slice(0,by,bw+u(8),u(20),'bar'));const fill=this.add.rectangle(-bw/2,by,0,u(10),0xf29bb0).setOrigin(0,.5);c.add(fill);const nt=this.txt(0,by+u(1),'',11,'#ffffff',{stroke:'#3d2b2e',num:true});c.add(nt);
      const tierT=[];FEST_TIERS.forEach((t,i)=>{const x=-bw/2+bw*t/FEST_TIERS[2],R=festReward(i);c.add(this.add.rectangle(x,by,u(2),u(14),0x3d2b2e));const ic=this.img(Math.min(x,bw/2-u(12)),by+u(26),R.deco?'d_'+R.deco:'coin',R.deco?.3:.42);c.add(ic);const tt=this.txt(Math.min(x,bw/2-u(12)),by+u(46),R.deco?'Prize':String(R.gold),10,'#4a2f22',{num:!R.deco});c.add(tt);tierT.push(tt)});
      const rows={};ks.forEach((k,i)=>{const y=by+u(84)+i*u(46);c.add(this.slice(0,y,w-u(28),u(40),'chip'));c.add(this.img(-w/2+u(36),y,'item_'+k,.55));const t=this.txt(-w/2+u(56),y,'',13,'#ffffff',{ox:0,stroke:'#3d2b2e'});c.add(t);
        if(inSeason(k))c.add(this.txt(-w/2+u(130),y,'x2',12,'#b5ec8f',{ox:0,stroke:'#3d2b2e',bold:true}));const b=this.button(w/2-u(56),y,u(84),u(32),{label:'Give all',style:'btnG',size:13,color:'#24401a',onTap:()=>{/* FJ-002: only take what can still earn a prize (actFestGive, 04b_rules.js) */const r=actFestGive(k);if(!r.ok){Snd.nope();return}{const c=this.chipOf(k);if(c)c.shown=0}this.festGive(r,b);upd()}});c.add(b);rows[k]={t,b}});
      const upd=()=>{if(this.modal!==c){ev.remove();return}const n=fs.n,top=FEST_TIERS[2];fill.width=bw*Math.min(1,n/top);nt.setText(n>=top?`${n} - all prizes won!`:`${n} / ${FEST_TIERS[Math.min(fs.got,2)]}`);tierT.forEach((t,i)=>t.setColor(fs.got>i?'#3f8a2a':'#4a2f22'));
        Object.entries(rows).forEach(([k,r])=>{r.t.setText('have '+(st.items[k]||0));const g=festTake(k);r.b.label&&r.b.label.setText(g?'Give '+g:'Give');this.setEnabled(r.b,g>0)});const s=Math.ceil(endMs()/60000);sub.setText(`Ends in ${Math.floor(s/60)}h ${String(s%60).padStart(2,'0')}m (midnight ET)`)};
      const ev=this.time.addEvent({delay:1000,loop:true,callback:upd});upd()})}
  festGive(r,btn){/* actFestGive (04b_rules.js) paid the prizes; this shows them */Snd.harvest(3);const m=btn.getWorldTransformMatrix();
    r.prizes.forEach(R=>{if(R.gold)this.flyCoins(R.gold,m.tx,m.ty);if(R.deco)this.time.delayedCall(700,()=>{Snd.heartUp();this.toast(`You won the ${decoOf(R.deco).name}! `)});else{Snd.chime();this.toast(`Festival prize: +${R.gold} gold${R.xp?` and ${R.xp} XP`:''}!`)}});
    save();this.refreshHud();this.time.delayedCall(1200,()=>{if(!this.modal)this.checkLevel()})}
  // ---------- decorations ----------
  /* Build mode (menu redesign, Dec 21). Two parts: the Build list (openCat: tabs and labelled rows) and, under it, a small bar docked at the bottom
     (buildBar) that stays while things are placed, moved or removed. G.deco = the mode: {k: picked item, erase, tab, pv: previewed spot} */
  enterDeco(again){const st=G.st;if(this.modal&&!again)return;const fresh=!G.deco;
    if(!st.seenB){st.seenB={};BLDS.concat(DECO).forEach(d=>{if(d.lv<st.level||bOwned(bItem(d.k)))st.seenB[d.k]=1});save()}
    if(fresh){G.deco={k:null,erase:false,b:1,tab:this.decoTab||'bld',pv:null};this.camKeep()}
    const D=G.deco;D.tab=D.tab||'bld';this.decoTab=D.tab;if(D.k&&!D.pv&&bOwned(bItem(D.k)))D.k=null;this.barKey=null;this.buildBar();this.refreshHud();G.farm.drawDecoGrid();if(fresh)this.openCat()}
  /* FJ-005: remember the view so leaving Build mode puts the farm back where it was */
  camKeep(){const fc=G.farm&&G.farm.cameras.main;this.camSave=fc?{x:fc.midPoint.x,y:fc.midPoint.y,z:fc.zoom}:null}
  /* everything the Build list can show, by tab. Built buildings are left out (Rob); chain buildings stay hidden until their item is made */
  catKeys(){const st=G.st,own=st.festOwn||{};return BLDS.map(x=>x.k).concat(DECO.filter(d=>!d.fest||own[d.k]>0||st.deco.some(o=>o.k===d.k)).map(d=>d.k),st.plotStock>0?['plot']:[]).filter(k=>{const it=bItem(k);return chainOpen(k)&&(!bOwned(it)||(it.d&&it.d.fest))})}
  bNew(k){const it=bItem(k);return it.lv<=G.st.level&&!G.st.seenB[k]&&!bOwned(it)}
  /* price of a Build item in one line: FREE, how many are left, or gold (and planks). A cost that can't be paid is red. Read .width; left end at x */
  bPrice(it,x,y,col,bad){const st=G.st,u=v=>this.u(v),d=it.d,c=this.add.container(x,y),n=d&&d.fest?(st.festOwn||{})[it.k]||0:d&&d.plot?st.plotStock:null;let w=0;const add=(o,g)=>{const q=o.__nt?o.width:o.displayWidth;o.x=w+(o.__nt?0:q/2);w+=q+g;c.add(o)};
    if(n!=null)add(this.ntxt(0,0,'x'+n,14,n?col:bad,{ox:0}),0);else if(!it.cost&&!it.pl)add(this.add.image(0,0,'freeTag').setScale(u(1)),0);
    else{add(this.img(0,0,'coin',.3),u(4));add(this.ntxt(0,0,String(it.cost),14,st.gold>=it.cost?col:bad,{ox:0}),0);if(it.pl){w+=u(10);add(this.img(0,0,'iplank',.3),u(4));add(this.ntxt(0,0,String(it.pl),14,st.lum.planks>=it.pl?col:bad,{ox:0}),0)}}c.width=w;return c}
  /* the item's picture. Building icons draw at the standard icon size; world art (fences, trees, paths) is measured without its empty border and fitted to that size */
  bIcon(k,x,y){const big=ICON['bld_'+k]?'bld_'+k:ICON['b_'+k]?'b_'+k:null;if(big)return this.img(x,y,big,1);const d=bItem(k).d;/* a shrunk apple and peach tree look the same: show the fruit */if(d.fruit)return this.img(x,y,'item_'+d.fruit,1);const ic=this.img(x,y,bItem(k).ic,1);
    const F=ic.frame,id=F.texture.key+':'+F.name,C=this.icBox||(this.icBox={});if(!C[id]){const w=F.cutWidth,h=F.cutHeight,cv=document.createElement('canvas');cv.width=w;cv.height=h;const g=cv.getContext('2d');g.drawImage(F.source.image,F.cutX,F.cutY,w,h,0,0,w,h);const a=g.getImageData(0,0,w,h).data;let l=w,r=0,t=h,b=0;for(let j=0;j<h;j++)for(let i=0;i<w;i++)if(a[(j*w+i)*4+3]>20){l=Math.min(l,i);r=Math.max(r,i+1);t=Math.min(t,j);b=Math.max(b,j+1)}C[id]=r>l?[l,t,r-l,b-t,w,h]:[0,0,w,h,w,h]}
    const [l,t,w,h,fw,fh]=C[id],sd=this.img(0,0,'b_mill',1),std=sd.displayWidth*.9,cap=sd.scaleX*1.5;sd.destroy();const z=Math.min(cap,std/Math.max(w,h));return ic.setOrigin((l+w/2)/fw,(t+h/2)/fh).setScale(z>1?Math.floor(z*4)/4:z)}
  openCat(sw){const st=G.st,D=G.deco,u=v=>this.u(v);if(!D)return;G.farm.pvClear();D.k=null;D.erase=false;D.pv=null;this.buildBar();G.farm.drawDecoGrid();
    const keys=this.catKeys(),list=keys.filter(k=>bTab(k)===D.tab).sort((x,y)=>{const A=bItem(x),B=bItem(y);return((A.lv>st.level)-(B.lv>st.level))||((A.d&&A.d.fest?1:0)-(B.d&&B.d.fest?1:0))||(bOwned(A)-bOwned(B))||(A.lv-B.lv)}),RG=u(6),RH=u(66),at=this.catAt||(this.catAt={});let L=null;this.decoCells={};
    const c=this.openPanel({title:'Build',icon:'icBuild',bodyH:u(520),body:(c,b)=>{const x0=-b.w/2+u(12),x1=b.w/2-u(12),y0=b.y0+u(66),sx=u(84);
      L=this.panelList(c,b,y0,b.y1-u(8),list.length*(RH+RG)-RG);if(!list.length)c.add(this.txt(0,(y0+b.y1)/2,'Nothing to build right now',14,'#77634e'));
      const tabs=this.tabRow(c,b,b.y0+u(34),[['bld','Buildings'],['farm','Farm'],['deco','Decor']],D.tab,t=>{at[D.tab]=L.pos();D.tab=this.decoTab=t;this.closeModal(true);this.still(()=>this.openCat(true))});this.decoTabB={};tabs.forEach(t=>{this.decoTabB[t.tabKey]=t;if(t.tabKey!==D.tab&&keys.some(k=>bTab(k)===t.tabKey&&this.bNew(k)))t.add(this.add.circle(t.width/2-u(9),-t.height/2+u(9),u(5),0xe8524a).setStrokeStyle(u(1.5),0xffffff))});
      list.forEach((k,i)=>{const it=bItem(k),lk=it.lv>st.level,cy=i*(RH+RG)+RH/2,row=this.add.container(0,cy),tx=x0+u(66),ic=this.bIcon(k,x0+u(33),0);L.add(row);row.add([this.slice(0,0,x1-x0,RH,'card2'),ic]);if(lk)ic.setAlpha(.45);
        row.add(this.fitW(this.txt(tx,lk?0:-u(13),it.name,16,lk?'#77634e':'#493126',{ox:0}),x1-u(8)-sx-u(6)-tx));
        if(this.bNew(k))row.add(this.add.circle(x0+u(10),-RH/2+u(10),u(5),0xe8524a).setStrokeStyle(u(1.5),0xffffff));
        if(lk){const t=this.ntxt(0,0,'Lv '+it.lv,14,'#644b32',{ox:0}),li=this.img(0,0,'lock',.3),w=li.displayWidth+u(5)+t.width,cx=x1-u(8)-sx/2;li.x=cx-w/2+li.displayWidth/2;t.x=cx-w/2+li.displayWidth+u(5);row.add([li,t]);return}
        row.add(this.bPrice(it,tx,u(13),'#4a3725','#9b432f'));
        /* Rob: short on planks = a button that goes to where they come from; short on gold = nothing to press */const none=it.d&&it.d.fest&&!((st.festOwn||{})[k]>0),go=it.pl&&st.lum.planks<it.pl?this.srcGo('plank'):null,on=!!go||(!none&&st.gold>=it.cost&&!(it.pl>st.lum.planks));
        const q=this.button(x1-u(8)-sx/2,cy,sx,u(44),{label:go?'Get':'Select',size:16,style:!on?'btnD':go?'btnN':'btnP',color:!on?'#807765':go?'#493126':'#193d21',pitch:1.15,onTap:()=>{if(this.modal!==c||!this.sameSpot('pick'))return;at[D.tab]=L.pos();if(go)this.goSrc(go);else{this.tapGuard();this.closeModal();this.decoPick(k)}}});q.enabled=on;q.tutKey='any';q.span=[i*(RH+RG),i*(RH+RG)+RH];L.add(q);this.decoCells[k]=q});
      L.to(at[D.tab]||0);const g=st.gd&&st.gd.id.slice(0,2)==='b_'?this.decoCells[st.gd.id.slice(2)]:null;if(g)L.show(...g.span)},onClose:()=>{at[D.tab]=L.pos();this.closeModal()}});
    this.cat=c;/* opening a page clears its red dots (Rob) */let ch=0;list.forEach(k=>{if(this.bNew(k)){st.seenB[k]=1;ch=1}});if(ch)save();return c}
  decoPick(k){const st=G.st,it=bItem(k),F=G.farm;if(!G.deco||it.lv>st.level||bOwned(it))return;
    F.pvClear();st.seenB[k]=1;G.deco={k,erase:false,b:1,tab:bTab(k),pv:null};this.enterDeco(true);if(needConf(it))F.pvAuto(k);this.decoSel()}
  /* the bar: a wood header (what is picked, its price, X leaves Build mode) and one row of buttons. With a spot previewed: Cancel and Build */
  decoSel(){if(G.deco&&this.decoPanel)this.buildBar()}
  buildBar(){const D=G.deco,st=G.st,F=G.farm,u=v=>this.u(v);if(!D)return;const it=D.k?bItem(D.k):null,pv=it&&D.pv,nU=(this.undo||[]).length,gold=!it||st.gold>=it.cost,wood=!it||!it.pl||st.lum.planks>=it.pl;
    const key=JSON.stringify([D.k,D.erase,!!pv,pv&&pv.ok,pv&&pv.crop,nU>0,gold,wood,it&&it.cost,st.plotStock,it&&(st.festOwn||{})[D.k]]);if(key===this.barKey&&this.decoPanel&&this.decoPanel.active)return;this.barKey=key;if(this.decoPanel)this.decoPanel.destroy();
    const w=Math.min(this.W-u(16),u(380)),h=u(HDR_H)+u(64)+u(5),pc=this.decoPanel=this.add.container(this.W/2,this.H-u(8)-h/2).setDepth(6),Q=this.q2();this.decoPH=h+u(8);const bg=this.slice(0,0,w,h,'pnl2');bg.setInteractive();bg.on('pointerdown',p=>p.__ui=p.downTime);pc.add([bg,this.slice(0,h/2-Q*2-u(32),w-Q*4,u(64),'ftr2')]);
    const bad=pv&&(!pv.ok?"Can't go here":pv.crop?'Crop will be lost':''),pr=it?this.bPrice(it,0,-h/2+u(HDR_H/2),'#ffecc4','#ff9a8a'):null,pw=pr?pr.width+u(10):0;
    this.panelHead(pc,w,h,{title:bad||(D.erase?'Remove':it?it.name:'Build'),icon:it?null:'icBuild',pic:it?this.bIcon(D.k,0,0):null,rw:pw,col:bad?'#ffb3a3':null});if(pr){pr.x=w/2-u(58)-pr.width;pc.add(pr)}
    pc.add(this.button(w/2-u(31),-h/2+u(HDR_H/2),u(44),u(44),{icon:'icX',style:'btnX2',pitch:.9,onTap:()=>{Snd.whoosh(false);this.exitDeco()}}));
    const x0=-w/2+u(12),W=w-u(24),g=u(6),y=h/2-Q*2-u(32),row=(bs,ws)=>{let x=x0;const sum=ws.reduce((a,b)=>a+b,0);return bs.map(([act,label,style,col,on,fn],i)=>{const bw=(W-g*(bs.length-1))*ws[i]/sum,q=this.button(x+bw/2,y,bw,u(44),{label,size:16,style:on?style:'btnD',color:on?col:'#807765',onTap:()=>{if(!this.modal&&this.sameSpot(act))fn()}});q.enabled=on;q.tutKey='any';x+=bw+g;pc.add(q);return q})},N='#493126',G2='#193d21';this.pvBB=null;this.addBtn=null;
    if(pv){const get=!wood?this.srcGo('plank'):null,q=row([['cancel','Cancel','btnN',N,true,()=>{Snd.tap(.9);this.openCat()}],get?['get','Get planks','btnP',G2,true,()=>this.goSrc(get)]:['put',it.bld||bigPiece(it.d)?'Build':'Place','btnP',G2,pv.ok&&gold&&wood,()=>this.decoConfirm()]],[2,3]);if(!get)this.pvBB=q[1];return}
    const q=row([['add','Add','btnP',G2,true,()=>this.openCat()],['rm','Remove',D.erase?'tab2On':'btnN',D.erase?'#36552e':N,true,()=>{F.pvClear();G.deco={k:null,erase:!D.erase,b:1,tab:D.tab,pv:null};Snd.tap(1);this.enterDeco(true)}],['undo','Undo','btnN',N,nU>0,()=>this.decoUndo()]],[1,1,1]);this.addBtn=q[0]}
  decoConfirm(){const st=G.st,D=G.deco,F=G.farm;if(!D||!D.pv)return;const it=bItem(D.k),pv=D.pv;if(!pv.ok){Snd.nope();return}
    if(st.gold<it.cost){Snd.nope();this.toast('Not enough gold.');return}if(it.pl&&st.lum.planks<it.pl){Snd.nope();this.toast(`Needs ${it.pl} planks.`);return}
    if(it.bld){this.placeBld(it.k,pv.x,pv.y);return}F.pvClear();D.pv=null;this.placeDecoAt(pv.c,pv.r)}
  /* a farm building bought in Build mode: pay, save its spot, rebuild the farm, then play its build animation and short guide */
  placeBld(k,x,y){const st=G.st;if(!actPlaceBuilding(k,x,y).ok){Snd.nope();return}this.goldShown=st.gold;this.camSave=null;save();Snd.buy();haptic(15);
    if(this.guideShown==='bld'){this.hideTut();this.guideShown=null;this.pointerTarget=null}this.exitDeco();applyBpos();{const id='b_'+k;if(!st.gd&&!(st.gdone||{})[id]&&k!=='mill')st.gd={id,i:0};gEv('built_'+k,this);if(!gIs(id))gMark(id)}if(st.cam)G.farm.camMoved&&G.farm.camMoved();G.farm.scene.restart();this.refreshHud();
    this.time.delayedCall(160,()=>{const F=G.farm;if(k==='mill'){F.constructMill();st.mill.tut=2;save();this.time.delayedCall(1700,()=>this.millGuide(2))}
      else if(k==='coop')F.constructCoop();
      else if(k==='barn')F.constructBarn();
      else F.constructLate(KITCH_X,KITCH_Y,()=>F.kitchSpr);
      if(k!=='kitch'){const p=k==='mill'?[MILL_X,MILL_Y]:k==='coop'?[COOP_X,COOP_Y]:[BARN_X,BARN_Y];F.panTo(p[0],p[1]-20,Math.max(F.cameras.main.zoom,G.z0*.9),700)}})}
  /* level-up: open Build mode on the new building so the player sees it (never forces a purchase) */
  /* Rob (Dec 18): right after the level popup, show ONE intro for that level: Blacksmith, else a new building (Build mode), else the level's feature hint */
  levelIntro(lv){const st=G.st;if(st.tut<99)return;const its=BLDS.concat(DECO.filter(bigPiece)).filter(d=>d.lv===lv&&d.k!=='mill'&&!CHAIN[d.k]&&!bOwned(bItem(d.k))),it=its[0],id=it?'b_'+it.k:G_LV[lv];
    /* Rob (Dec 18): one intro per level-up; earlier levels' unlocks that never got theirs (skipped levels) are found through red dots */Object.entries(G_LV).forEach(([l,g])=>{if(+l<=lv&&g!==id&&!gIs(g))gMark(g)});st.hints=st.hints||{};['town','pig'].forEach(k=>st.hints[k]=1);save();
    if(id){gStart(id);if(id==='smith')st.smith.intro=true;save()}
    /* Dec 20: a second building at the same level (Museum after the Jam Kitchen) waits its turn in the guide queue instead of never being shown */its.slice(1).forEach(d=>{st.gq=st.gq||[];if(!st.gq.includes('b_'+d.k))st.gq.push('b_'+d.k)});save()}
  /* every building unlocked at this level gets its walkthrough, one at a time (the rest wait in the guide queue); chain buildings wait for their item */
  bldIntroFor(lv){const st=G.st;if(st.tut<99)return;const its=BLDS.concat(DECO.filter(bigPiece)).filter(d=>d.lv===lv&&d.k!=='mill'&&!CHAIN[d.k]&&!bOwned(bItem(d.k)));its.forEach((it,i)=>{if(i===0){this.introPend=1;this.bldIntro(it.k)}else gStart('b_'+it.k)})}
  bldIntro(k){const st=G.st,it=bItem(k),id='b_'+k;this.introPend=0;if(!it||bOwned(it)||it.lv>st.level)return;if(gIs(id)||gStart(id))return;
    /* another guide is running: just open Build mode on it */if(!this.modal&&!G.deco&&!st.gd){this.camKeep();G.deco={k,erase:false,b:1,tab:bTab(k),pv:null};this.enterDeco(true);G.farm.pvAuto(k);this.decoSel()}}
  /* building guide hand: Build button, then its tab, its Select button, then the preview's Build button (or Add, to get back to the list) */
  gBtn(b){if(!b)return null;if(G.st.railMin&&this.railBtn&&this.railBtn.visible&&([this.fishBtn,this.lumBtn,this.townBtn,this.mineBtn,this.invBtn,this.moreBtn].includes(b)||(this.moreKids||[]).includes(b)))return this.ptOf(this.railBtn);if((this.moreKids||[]).includes(b)&&!G.st.moreOpen)return this.moreBtn.visible?this.ptOf(this.moreBtn):null;return b.visible?this.ptOf(b):null}
  bldPt(k){const D=G.deco;if(this.modal){if(!D||this.modal!==this.cat)return null;const b=this.decoCells[k],tb=this.decoTabB[bTab(k)];return b&&b.active?(b.enabled&&b.input.enabled?this.ptOf(b):null):tb&&tb.active&&D.tab!==bTab(k)?this.ptOf(tb):null}
    if(!D)return this.gBtn(this.buildBtn);const b=D.k===k&&D.pv?this.pvBB:this.addBtn;return b&&b.active&&b.enabled?this.ptOf(b):null}
  /* Rob (Dec 21): taking away a greenhouse with crops still growing asks first; go() runs on Accept */
  ghAsk(o,go){const ks=ghGrowing(o).map(x=>x.k);if(!ks.length)return go();const u=v=>this.u(v),w=Math.min(this.W-u(24),u(290)),h=u(200);
    this.openModal(w,h,c=>{c.add(this.fitW(this.txt(0,-h/2+u(30),'Remove Greenhouse?',20,'#4a2f22',{bold:true}),w-u(30)));ks.forEach((k,i)=>c.add(this.img((i-(ks.length-1)/2)*u(44),-h/2+u(72),'item_'+k,.6)));
      c.add(this.fitW(this.txt(0,-h/2+u(108),'Growing crops will be lost.',14,'#6a4a3a',{}),w-u(30)));
      const y=this.button(u(60),h/2-u(36),u(108),u(44),{label:'Accept',style:'btnR',size:16,onTap:()=>{this.closeModal(true);go()}}),n=this.button(-u(60),h/2-u(36),u(108),u(44),{label:'Decline',style:'btn',size:16,onTap:()=>this.closeModal()});c.add([y,n])},{lock:true})}
  decoUndo(sure){const st=G.st,F=G.farm,u0=this.undo||[],top=u0[u0.length-1];if(top&&top.t==='add'&&!sure&&ghGrowing(top.o).length){this.ghAsk(top.o,()=>this.decoUndo(true));return}const x=u0.pop();if(!x){Snd.nope();return}
    const res=x.t==='add'?actRemoveDeco(x.o):x.t==='rm'?actRestoreDeco(x.rc):x.t==='plot+'?actStorePlot(x.p):actPlacePlot(x.c,x.r);if(!res.ok){Snd.nope();this.toast("Can't undo that.");this.decoSel();return}
    if(x.t==='plot+')F.delPlot(x.p);else if(x.t==='plot-')F.addPlot(res.p,60);
    F.buildDeco();if(x.t==='rm')F.plotRefreshAt(x.rc.o.c,x.rc.o.r);F.drawDecoGrid();Snd.decoRemove();haptic(8);this.goldShown=st.gold;save();this.refreshHud();this.enterDeco(true)}
  openHome(){gEv('home',this);const st=G.st,u=v=>this.u(v),t=homeTier(),cur=HOME_TIERS[t],nx=homeNext(),w=Math.min(this.W-u(24),u(340)),rh=u(44),hc=nx?[nx.pl,nx.nl].filter(x=>x>0).length:0,h=nx?u(230)+nx.goals.length*rh+hc*u(56)-u(30):u(260);
    this.openModal(w,h,c=>{c.add(this.txt(0,-h/2+u(26),cur.name,20,'#4a2f22',{bold:true}));
      if(!nx){if(this.textures.exists('farmhouse23'))c.add(this.add.image(0,u(10),'farmhouse23',t).setScale(u(150)/160));c.add(this.txt(0,h/2-u(30),'Fully upgraded',14,'#4a2f22',{}));return}
      c.add(this.txt(0,-h/2+u(56),`Next: ${nx.name}`,15,'#7a4a2a',{bold:true}));let y=-h/2+u(92);
      nx.goals.forEach(g=>{const v=Math.min(g.v(),g.n),ok=v>=g.n;c.add(this.slice(0,y,w-u(28),rh-u(6),'chip'));c.add(this.img(-w/2+u(34),y,ok?'recOk':'recNo',.5));
        c.add(this.fitW(this.txt(-w/2+u(56),y-u(1),g.t,12,'#ffffff',{ox:0,stroke:'#3d2b2e'}),w-u(130)));if(!ok&&g.k)c.add(this.button(w/2-u(50),y,u(56),u(28),{label:'Go',style:'btnG',size:13,color:'#24401a',onTap:()=>this.goSrc(()=>G.ui.goBuild(g.k))}));else c.add(this.ntxt(w/2-u(36),y,`${v}/${g.n}`,13,ok?'#b5ec8f':'#f6e7c8',{stroke:'#3d2b2e'}));y+=rh});
      /* Rob: planks/nails as cost rows with a Go button when short */const crs=[['iplank','Planks',nx.pl||0,st.lum.planks,this.srcGo('plank')],['inails','Nails',nx.nl||0,st.nails,this.srcGo('nail')]].filter(r=>r[2]>0);this.costRows(c,w,y+u(4),crs);y+=crs.length*u(56)+u(8);c.add(this.img(-w/2+u(34),y,'coin',.4));c.add(this.ntxt(-w/2+u(46),y,'+'+nx.gold,15,'#3f8a2a',{ox:0}));/* FJ-006: reward, not a cost */c.add(this.fitW(this.txt(-w/2+u(110),y,`+${nx.xp} XP, orders +5%`,12,'#2f6f6a',{ox:0}),w-u(124)));
      const ready=homeReady(),b=this.button(0,h/2-u(34),u(190),u(44),{label:'Upgrade house',style:'btnG',size:16,color:'#24401a',pitch:1.2,onTap:()=>{if(!homeReady())return;this.upgradeHome()}});this.setEnabled(b,ready);c.add(b)},
      {onClose:()=>{this.closeModal();if(nx&&st.lum.planks<nx.pl&&!st.lum.woodsHint&&!st.lum.tut&&lumOpen()){this.time.delayedCall(300,()=>this.woodsHint())}}})}
  upgradeHome(){const st=G.st,nx=homeNext();if(!actUpgradeHome().ok)return;save();this.closeModal(true);
    G.farm.refreshHome();G.farm.homeBub.setVisible(false);this.refreshHud();this.homeFanfare(nx,st.home.tier)}
  /* big celebration each farmhouse tier: golden burst + ribbon with the tier name, the new house, rewards, confetti */
  homeFanfare(nx,t){const u=v=>this.u(v),W=this.W,H=this.H,fs=Math.min(W*.92,u(340))/64;Snd.level();haptic(40);[0,180,360,540,760].forEach((d,i)=>this.time.delayedCall(400+d,()=>Snd.tone({f:Snd.n([79,83,86,91,95][i]),type:'triangle',d:.35,v:.09})));
    this.openModal(W,H,c=>{c.list[0].setVisible(false);this.dim.setFillStyle(0x140c10,.82);const top=-H/2,fy=top+Math.max(u(184),H*.3);
      const rays=this.add.image(0,fy,'fanf23',0).setScale(fs*.6);c.add(rays);this.tweens.add({targets:rays,scale:fs,duration:500,ease:'Back.Out'});let f=0;const fe=this.time.addEvent({delay:130,loop:true,callback:()=>{if(!rays.active){fe.remove();return}f=f<3?f+1:2;rays.setFrame(f)}});
      const nm=this.fitW(this.txt(0,fy+(34-32)*fs,nx.name.toUpperCase(),18,'#fff6d8',{bold:true,stroke:'#5a1a1a'}),40*fs);c.add(nm);nm.setScale(0);this.tweens.add({targets:nm,scale:1,duration:350,delay:300,ease:'Back.Out'});
      c.add(this.txt(0,fy-30*fs-u(6),'HOME UPGRADED!',20,'#f5c542',{bold:true,stroke:'#3d2b2e'}));
      const hy=fy+30*fs+u(78);if(this.textures.exists('farmhouse23')){const hs=Math.min(u(240),W*.7)/160,ho=this.add.image(0,hy,'farmhouse23',t).setScale(0);c.add(ho);this.tweens.add({targets:ho,scale:hs,duration:600,delay:450,ease:'Back.Out'})}
      const ry=hy+Math.min(u(240),W*.7)/160*72+u(22);c.add(this.img(-u(92),ry,'coin',.5));c.add(this.ntxt(-u(76),ry,'+'+nx.gold,22,'#f5c542',{ox:0,stroke:'#3d2b2e'}));c.add(this.img(u(28),ry,'star',.5));c.add(this.ntxt(u(44),ry,'+'+nx.xp,22,'#b5ec8f',{ox:0,stroke:'#3d2b2e'}));
      c.add(this.txt(0,ry+u(34),'Orders pay +5% more',13,'#f6e7c8',{stroke:'#3d2b2e'}));
      const cols=[0xf5c542,0xe8524a,0x6fc3df,0x9be08a,0xf6a6c8,0xffffff];for(let i=0;i<70;i++){const p=this.add.rectangle((Math.random()-.5)*W,top-u(20)-Math.random()*H*.5,u(5),u(9),cols[i%cols.length]).setAngle(Math.random()*360);c.add(p);this.tweens.add({targets:p,y:H/2+u(30),x:p.x+(Math.random()-.5)*u(120),angle:p.angle+360+Math.random()*360,duration:2200+Math.random()*1800,delay:Math.random()*700,ease:'Sine.In',onComplete:()=>p.destroy()})}
      c.add(this.button(0,Math.min(H/2-u(50),ry+u(84)),u(170),u(44),{label:'Wonderful!',style:'btnG',size:17,color:'#24401a',pitch:1.2,onTap:()=>{this.closeModal();this.homeAfter(nx)}}))},
      {onClose:()=>{this.closeModal();this.homeAfter(nx)},lock:true,keep:true})}
  homeAfter(nx){const F=G.farm,s=F.houseSpr;if(s){F.panTo(s.x,s.y-24,Math.max(F.cameras.main.zoom,G.z0*.9),700);this.time.delayedCall(700,()=>{const sy=s.scaleY;s.setScale(s.scaleX,sy*.2);F.tweens.add({targets:s,scaleY:sy,duration:500,ease:'Back.Out'});F.emSpark&&F.emSpark.explode(24,s.x,s.y-30);const q=F.toScreen(s.x,s.y-30);this.flyCoins(nx.gold,q.x,q.y);this.flyStars&&this.flyStars(q.x,q.y);Snd.chime&&Snd.chime()})}
    this.time.delayedCall(2000,()=>{if(!this.modal)this.checkLevel()})}
  openLogin(){const st=G.st,u=v=>this.u(v),w=Math.min(this.W-u(16),u(340)),h=u(360),lg=loginSt();
    this.openModal(w,h,c=>{c.add(this.txt(0,-h/2+u(26),'Daily Gift',21,'#4a2f22',{bold:true}));const sub=this.txt(0,-h/2+u(50),'',11,'#6a4a3a',{wrap:w-u(40)});c.add(sub);
      let dyn=null;const draw=()=>{if(dyn)dyn.destroy();dyn=this.add.container(0,0);c.add(dyn);const D=o=>{dyn.add(o);return o},ready=loginReady(),today=lg.n%7,cw=(w-u(32))/4;
        sub.setText(ready?'Come back daily for a new gift.':'Opened! Next gift at midnight ET.');
        for(let d=0;d<7;d++){const r=loginGift(d),col=d%4,row=Math.floor(d/4),x=-w/2+u(16)+cw*(col+.5)+(row?cw/2:0),y=-h/2+u(112)+row*u(100),done=d<today||(!ready&&d===today&&lg.n>0&&false),cur=d===today;
          D(this.slice(x,y,cw-u(6),u(92),cur&&ready?'btnSel':'chip'));D(this.txt(x,y-u(32),'Day '+(d+1),11,cur&&ready?'#4a2f22':'#f6e7c8',{bold:true,stroke:cur&&ready?undefined:'#3d2b2e'}));
          const ic=D(this.img(x,y-u(7),r.ico,r.big?.75:.6));if(d<today)ic.setAlpha(.45);D(this.txt(x,y+u(23),r.t,9,cur&&ready?'#4a2f22':'#ffffff',{wrap:cw-u(10),stroke:cur&&ready?undefined:'#3d2b2e'}));
          if(d<today)D(this.img(x+cw/2-u(14),y-u(30),'recOk',.45))}
        const b=D(this.button(0,h/2-u(34),u(160),u(44),{label:ready?'Open gift':'See you tomorrow',style:'btnG',size:ready?17:13,color:'#24401a',pitch:1.3,onTap:()=>{const res=actClaimLogin();if(!res.ok)return;const r=res.gift;save();Snd.level();haptic(20);const m=b.getWorldTransformMatrix();if(r.gold)this.flyCoins(r.gold,m.tx,m.ty);if(r.big&&this.flyStars)this.flyStars(m.tx,m.ty);this.toast('Daily gift: '+r.t+'!');this.refreshHud();this.refreshTools&&this.refreshTools();this.time.delayedCall(0,()=>{if(this.modal===c)draw()})}}));this.setEnabled(b,ready)};
      draw()},{onClose:()=>{this.closeModal();this.time.delayedCall(400,()=>{if(!this.modal)this.checkLevel()})}})}
  openComp(o){const st=G.st,u=v=>this.u(v),w=Math.min(this.W-u(24),u(330)),crs=Object.keys(CROPS).filter(k=>(st.items[k]||0)>0),full=(o.cm||0)>=COMP_NEED,rows=full?0:Math.max(1,Math.ceil(crs.length/4)),h=u(176)+rows*u(64);
    this.openModal(w,h,c=>{c.add(this.txt(0,-h/2+u(26),'Compost Bin',20,'#4a2f22',{bold:true}));const by=-h/2+u(62),bw=w-u(64);c.add(this.slice(0,by,bw+u(10),u(26),'chip'));c.add(this.add.rectangle(-bw/2,by,Math.max(2,bw*Math.min(1,(o.cm||0)/COMP_NEED)),u(14),0x7bc45a).setOrigin(0,.5));c.add(this.ntxt(0,by,(o.cm||0)+'/'+COMP_NEED,13,'#ffffff',{stroke:'#3d2b2e'}));
      if(!full){if(!crs.length)c.add(this.txt(0,by+u(52),'Harvest crops to compost',12,'#6a4a3a'));const cw=Math.min(u(70),(w-u(40))/4);crs.forEach((k,i)=>{const x=((i%4)-1.5)*(cw+u(4)),y=by+u(52)+Math.floor(i/4)*u(64);
          const b=this.button(x,y,cw,u(56),{style:'btn',onTap:()=>{if(!compAdd(o,k,5))return;Snd.plant?Snd.plant(1):Snd.pop();haptic(8);this.refreshHud();G.farm.refreshLate2(true);this.closeModal(true);this.still(()=>this.openComp(o))}});b.add(this.img(0,-u(8),'item_'+k,.5));b.add(this.ntxt(0,u(16),String(st.items[k]),11,'#ffffff',{stroke:'#3d2b2e'}));c.add(b)})}
      const tt=this.txt(0,h/2-u(76),'',13,'#4a2f22');c.add(tt);const cb=this.button(0,h/2-u(34),u(150),u(44),{label:'Spread',style:'btnG',size:16,color:'#24401a',onTap:()=>{const im=(G.farm.decoObjs||[]).find(x=>x.comp===o);this.closeModal(true);if(im)G.farm.tapComp(o,im)}});c.add(cb);
      const upd=()=>{if(!this.modal||!c.active){ev.remove();return}const rd=compReady(o);this.setEnabled(cb,rd);if(!full)tt.setText('');else if(rd)tt.setText('Ready!');else{const s=Math.max(0,Math.ceil((o.ct-now())/1000));tt.setText(Math.floor(s/60)+':'+String(s%60).padStart(2,'0'))}};const ev=this.time.addEvent({delay:250,loop:true,callback:upd});upd()})}
  openWagon(){gEv('wagon',this);const st=G.st,wg=wagSt(),u=v=>this.u(v),w=Math.min(this.W-u(24),u(340)),h=u(330);if(!wg.cr)return;
    this.openModal(w,h,c=>{c.add(this.txt(0,-h/2+u(26),'Market Wagon',20,'#4a2f22',{bold:true}));
      wg.cr.forEach((cr,i)=>{const y=-h/2+u(80)+i*u(64),have=st.items[cr.k]||0;c.add(this.slice(0,y,w-u(24),u(56),'chip'));c.add(this.img(-w/2+u(34),y,cr.done?'crateF':'crateE',.6));c.add(this.img(-w/2+u(74),y-u(6),'item_'+cr.k,.5));
        c.add(this.ntxt(-w/2+u(74),y+u(16),cr.done?String(cr.n):Math.min(have,cr.n)+'/'+cr.n,11,cr.done||have>=cr.n?'#9be08a':'#ffffff',{stroke:'#3d2b2e'}));c.add(this.img(-w/2+u(110),y,'coin',.36));c.add(this.ntxt(-w/2+u(122),y,String(wagPay(cr)),13,'#ffe27a',{ox:0,stroke:'#3d2b2e'}));
        if(cr.done){c.add(this.txt(w/2-u(50),y,'Packed',12,'#9be08a',{stroke:'#3d2b2e'}));return}
        const b=this.button(w/2-u(46),y,u(62),u(34),{label:'Fill',style:'btnG',size:13,color:'#24401a',onTap:()=>{const m=b.getWorldTransformMatrix(),g=wagFill(i);if(!g)return;haptic(10);this.flyCoins(g,m.tx,m.ty);qProg('wagon');this.refreshHud();this.checkLevel&&this.checkLevel();G.farm.refreshLate2(true);this.closeModal(true);this.still(()=>this.openWagon())}});this.setEnabled(b,have>=cr.n);c.add(b);
        if(!cr.sw)c.add(this.button(w/2-u(100),y,u(34),u(34),{icon:'icReroll',iconScale:.6,style:'btn',onTap:()=>{wagSwap(i);Snd.select();haptic(6);G.farm.refreshLate2(true);this.closeModal(true);this.still(()=>this.openWagon())}}))});
      const all=wg.cr.every(x=>x.done),by=h/2-u(80);c.add(this.img(-u(30),by,'coin',.4));c.add(this.ntxt(-u(16),by,'+'+wagBonus(),15,all?'#ffe27a':'#d8c8a8',{ox:0,stroke:'#3d2b2e'}));
      const sb=this.button(0,h/2-u(34),u(160),u(44),{label:'Send wagon',style:'btnSel',size:16,onTap:()=>{const r=wagSend();if(!r)return;this.closeModal(true);Snd.level();haptic(20);this.flyCoins(r.g,this.W/2,this.H/2);this.flyStars(this.W/2,this.H/2);this.toast(`+4 ${CROPS[r.sd].name} seeds`);this.refreshHud();this.checkLevel&&this.checkLevel();G.farm.wagLeave()}});this.setEnabled(sb,all);c.add(sb)})}
  /* shooting stars cross the night sky now and then; tap one for a small gift */
  starTick(){const st=G.st;if(!st||st.tut<99||st.level<STAR_UNLOCK||this.modal||G.deco||this.star)return;if(nightLevel().d<NIGHT_A*.6){this.starNext=0;return}const tn=Date.now();if(!this.starNext){this.starNext=tn+120000+Math.random()*180000;return}if(tn<this.starNext)return;this.starNext=tn+480000+Math.random()*420000; /* Rob: too frequent, so 8-15 min and at most 3 a night */const nk=new Date(tn-432e5).toDateString(),sn=st.starN&&st.starN.d===nk?st.starN:(st.starN={d:nk,n:0});if(sn.n>=3)return;sn.n++;this.shootStar()}
  shootStar(){const W=this.W,H=this.H,x0=W*(.05+Math.random()*.35),y0=H*(.14+Math.random()*.1),x1=x0+W*.55,y1=y0+H*.14,a=Math.atan2(y1-y0,x1-x0);
    const s=this.add.image(x0,y0,'star24',0).setScale(this.u(1.5)).setRotation(a).setDepth(70).setAlpha(0);this.star=s;s.setInteractive(new Phaser.Geom.Circle(40,8,22),Phaser.Geom.Circle.Contains);Snd.chime&&Snd.chime();
    s.on('pointerdown',p=>{p.__ui=p.downTime;if(s.got)return;s.got=1;const st=G.st,g=15+3*st.level,xp=5+st.level;st.gold+=g;st.xp+=xp;st.stats=st.stats||{};st.stats.stars=(st.stats.stars||0)+1;save();Snd.level();haptic(15);this.flyCoins(g,s.x,s.y);this.flyStars(s.x,s.y);if(st.stats.stars===1)this.toast('You caught a shooting star!');this.refreshHud();this.checkLevel&&this.checkLevel();
      this.tweens.killTweensOf(s);this.tweens.add({targets:s,scale:s.scale*1.8,alpha:0,duration:300,onComplete:()=>{s.destroy();if(this.star===s)this.star=null}})});
    this.tweens.add({targets:s,alpha:1,duration:200});this.tweens.add({targets:s,x:x1,y:y1,duration:2200,ease:'Sine.In',onComplete:()=>{this.tweens.add({targets:s,alpha:0,duration:200,onComplete:()=>{s.destroy();if(this.star===s)this.star=null}})}});this.time.delayedCall(1400,()=>{if(s.active&&!s.got)s.setFrame(1)})}
  openLoom(o){gEv('open_'+o.k,this);o.q=o.q||[];const st=G.st,bake=o.k==='bakery';
    this.openProd(()=>{loomSync(o);const up=wsUp(o),RR=wsR(o),done={},len=r=>Math.round((r?r.ms:600000)*up.mul*(1-pb('prod')));/* same length as wsAdd gives a new batch */o.q.forEach(x=>{if(x.t<=now())done[x.k]=(done[x.k]||0)+1});return{key:o.k,title:decoOf(o.k).name,icon:'bld_'+o.k,slots:up.slots,/* the Bakery has the Mill's slots, no levels of its own */lv:bake?null:o.lv||0,up:!bake&&WS_UP[(o.lv||0)+1]?()=>this.openWsUp(o):null,
      jobs:o.q.map(x=>({k:x.k,e:x.t,ms:x.s!=null?x.t-x.s:len(RR[x.k])/* older saves have no start time */})),done:Object.entries(done),rec:Object.entries(RR).map(([k,r])=>[k,r.need,len(r),1]),verb:bake?'Bake':'Make',make:k=>actWsMake(o,k).ok,
      started:k=>{G.farm.refreshHives();if(bake&&k==='bread')gEv('bakeStart',this);if(o.k==='creamery')gEv('creamStart',this)},collect:()=>{const im=(G.farm.decoObjs||[]).find(x=>x.loom===o);if(im)G.farm.tapLoom(o,im)}}})}
  openMuseum(){gEv('open_museum',this);const st=G.st,M=musSt(),u=v=>this.u(v),w=Math.min(this.W-u(24),u(330)),h=u(380);
    this.openModal(w,h,c=>{c.add(this.txt(0,-h/2+u(28),'Museum',18,'#4a2f22',{bold:true}));c.add(this.txt(0,-h/2+u(52),`Order gold +${Math.round(MUS_GOLD*musCount()*100)}%`,11,'#6a4a3a'));
      const cw=Math.min(u(98),(w-u(36))/3),ch=u(132);TROPHIES.forEach((t,i)=>{const cx=(i%3-1)*(cw+u(6)),cy=-h/2+u(140)+Math.floor(i/3)*(ch+u(8)),got=!!M.got[t.id],v=Math.min(trophyVal(t),t.n),ready=!got&&v>=t.n;
        c.add(this.slice(cx,cy,cw,ch,'chip'));const im=this.img(cx,cy-u(32),'tr_'+t.id,.9);if(!got)im.setAlpha(ready?.9:.3);c.add(im);c.add(this.txt(cx,cy+u(4),t.name,11,'#f6e7c8',{stroke:'#3d2b2e'}));
        if(got)c.add(this.txt(cx,cy+u(40),'+'+Math.round(MUS_GOLD*100)+'% gold',11,'#9be08a',{stroke:'#3d2b2e'}));
        else if(ready)c.add(this.button(cx,cy+u(40),cw-u(12),u(28),{label:'Place',style:'btnG',size:12,onTap:()=>{M.got[t.id]=1;save();Snd.level();haptic(15);this.closeModal(true);if(G.farm.refreshHives)G.farm.refreshHives();this.toast(t.name+' placed! Order gold +'+Math.round(MUS_GOLD*100)+'%.');this.time.delayedCall(350,()=>this.openMuseum())}}));
        else{c.add(this.txt(cx,cy+u(24),t.d,9,'#d8c8a8',{wrap:cw-u(10)}));c.add(this.ntxt(cx,cy+u(46),v+'/'+t.n,11,'#ffffff',{stroke:'#3d2b2e'}))}})})}
  openGreenhouse(o){gEv('open_greenhouse',this);const st=G.st,u=v=>this.u(v),w=Math.min(this.W-u(24),u(330)),h=u(392),crops=EXO_K;o.s=o.s||Array(GH_SLOTS).fill(null);
    this.openModal(w,h,c=>{c.add(this.txt(0,-h/2+u(28),'Greenhouse',18,'#4a2f22',{bold:true}));if(GH_UP[(o.lv||0)+1])c.add(this.upBtn(w,h,()=>this.openWsUp(o)));
      const sw=u(66),labs=[];o.s.forEach((x,i)=>{const sx=(i-(GH_SLOTS-1)/2)*(sw+u(6)),sy=-h/2+u(124);c.add(this.slice(sx,sy,sw,u(102),'chip'));if(x){const gi=EXO_K.indexOf(x.k),pr=Math.min(1,(now()-x.t)/ghMs(x.k,x.m));if(gi>=0&&this.textures.exists('ghg26'))c.add(this.add.image(sx,sy-u(22),'ghg26',gi*3+(pr>=1?2:pr>=.4?1:0)).setScale(G.P*.6));else c.add(this.img(sx,sy-u(22),'item_'+x.k,.6));/* Rob (Dec 21): each growing bed says what it is; a ready plant is tall and shows its own bloom */if(pr<1)c.add(this.img(sx-sw/2+u(14),sy-u(38),'item_'+x.k,.3));c.add(this.fitW(this.txt(sx,sy+u(17),EXO[x.k].name,12,'#f6e7c8',{stroke:'#3d2b2e',bold:true}),sw-u(10)));const t=this.ntxt(sx,sy+u(36),'',11,'#ffffff',{stroke:'#3d2b2e'});c.add(t);labs.push([t,x])}else c.add(this.txt(sx,sy,'+',24,'#f6e7c8',{stroke:'#3d2b2e'}))});
      const upd=()=>labs.forEach(([t,x])=>{const left=x.t+ghMs(x.k,x.m)-now();t.setText(left<=0?'Ready':Math.ceil(left/60000)>=60?`${Math.floor(Math.ceil(left/60000)/60)}h ${Math.ceil(left/60000)%60}m`:left>=60000?`${Math.ceil(left/60000)}m`:`${Math.ceil(left/1000)}s`)});upd();const ev=this.time.addEvent({delay:1000,loop:true,callback:()=>{if(this.modal!==c){ev.remove();return}upd()}});
      const cw=Math.min(u(72),(w-u(24))/crops.length);
      crops.forEach((k,i)=>{const bx=(i-(crops.length-1)/2)*cw,by=-h/2+u(250),b=this.button(bx,by,cw-u(4),u(84),{label:' ',style:'btnSel',onTap:()=>{if(!o.s.some(x=>!x)){Snd.nope();this.toast('Every bed is busy.');return}const r=ghPlant(o,k,true);if(!r.n){Snd.nope();this.toast('Not enough gold.');return}Snd.plant?Snd.plant():Snd.pop();haptic(8);if(r.spent)this.goldShown=st.gold;this.refreshHud();this.still(()=>this.openGreenhouse(o))}});/* Rob (Dec 21): each seed shows what it grows */b.add(this.img(0,-u(22),'item_'+k,.6));b.add(this.fitW(this.txt(0,u(5),EXO[k].name,12,'#ffffff',{stroke:'#3d2b2e',bold:true}),cw-u(14)));b.add(this.img(-u(13),u(26),'coin',.28));b.add(this.ntxt(u(5),u(26),String(EXO[k].seed),10,'#fff3a6',{stroke:'#3d2b2e'}));c.add(b)});
      const rd=ghReady(o),cb=this.button(0,h/2-u(34),u(150),u(44),{label:rd?'Collect':'Growing...',style:'btnG',size:16,color:'#24401a',onTap:()=>{const got=ghCollect(o);if(!got.length)return;Snd.collect();haptic(10);const m=cb.getWorldTransformMatrix();got.forEach(([k])=>this.flyItem(k,m.tx,m.ty));G.farm.refreshHives();this.refreshHud();this.still(()=>this.openGreenhouse(o))}});this.setEnabled(cb,rd>0);c.add(cb)})}
  openClear(d){const st=G.st,u=v=>this.u(v),cost=CLEAR_COST[natKind(d)],nm=natKind(d),w=Math.min(this.W-u(24),u(300)),h=u(170);
    this.openModal(w,h,c=>{c.add(this.txt(0,-h/2+u(30),`Clear this ${nm}?`,18,'#4a2f22',{bold:true}));c.add(this.txt(0,-h/2+u(62),cost?`It's gone for good. Costs ${cost}g.`:"It's gone for good.",13,'#6a4a3a'));
      c.add(this.button(0,h/2-u(38),u(150),u(44),{label:cost?`Clear ${cost}g`:'Clear',style:'btnG',size:16,color:'#24401a',onTap:()=>{if(st.gold<cost){Snd.nope();this.toast('Not enough gold.');return}this.closeModal(true);this.clearNat(d,cost)}}))})}
  clearNat(d,cost){const st=G.st,F=G.farm;st.gold-=cost;st.cleared=st.cleared||[];st.cleared.push(d.id);const i=DECOR.indexOf(d);if(i>=0)DECOR.splice(i,1);F.decorImgs=F.decorImgs.filter(o=>o.d!==d);
    if(d.spr){const sp=d.spr;F.tweens.killTweensOf(sp);F.tweens.add({targets:sp,scaleY:0,alpha:0,duration:260,ease:'Back.In',onComplete:()=>sp.destroy()})}
    if(d.k==='fence')F.seasonDress(seasonIdx());else{const S=SEASON_PAL[SEASONS[seasonIdx()]],big=d.k.startsWith('tree');F.add.ellipse(d.x,d.y-1,big?22:14,big?8:6,Phaser.Display.Color.HexStringToColor(S.g1).color).setDepth(-9999)} /* cover the baked shadow until next load */
    F.emDirt&&F.emDirt.explode(8,d.x,d.y-4);Snd.decoRemove();haptic(10);F.drawDecoGrid();save();this.refreshHud();if(cost){const s=F.toScreen(d.x,d.y-10);this.spendPop(s.x,s.y,cost)}}
  /* Go button target for a missing building (house goals): unbuilt = Build mode on it, built = its upgrade panel */
  goBuild(k){const st=G.st,it=bItem(k);if(!it)return;if(bOwned(it)){const up={mill:'openMillUp',coop:'openCoopUp',barn:'openBarnUp',kitch:'openKitchUp'}[k];if(up&&this[up])this[up]();return}if(it.lv>st.level){Snd.nope();this.toast(`${it.name} unlocks at level ${it.lv}.`);return}
    G.deco={k,erase:false,b:1,tab:bTab(k),pv:null};this.camKeep();this.enterDeco(true);G.farm.pvAuto(k);this.decoSel()}
  exitDeco(){this.tapGuard();if(G.farm&&G.farm.pvClear)G.farm.pvClear();{const cs=this.camSave,F=G.farm;this.camSave=null;if(cs&&F&&F.sys.isActive()&&G.st.cam){const c=F.cameras.main;c.zoomTo(F.zlim(cs.z),300,'Sine.easeInOut');c.pan(cs.x,cs.y,300,'Sine.easeInOut',false,(cm,p)=>{if(p>=1&&F.camMoved)F.camMoved()})}}this.undo=[];if(this.guideShown==='bld'){this.hideTut();this.guideShown=null;this.pointerTarget=null}G.deco=null;if(this.decoPanel)this.decoPanel.destroy();this.decoPanel=null;this.decoCells=null;this.cat=null;G.farm.drawDecoGrid();save();this.refreshHud();this.refreshQuick()}
  decoTap(c,r){const st=G.st,D=G.deco;if(!D)return;const F=G.farm;
    if(D.erase){const o=st.deco.find(o=>decoOn(o,c,r)&&!decoOf(o.k).g)||st.deco.find(o=>decoOn(o,c,r));
      if(!o){const p=plotAt(c,r);if(p){const res=actStorePlot(p);if(!res.ok){Snd.nope();F.flashTile(c,r,false);if(res.why==='crop')this.toast('Harvest it first.');return}(this.undo=this.undo||[]).push({t:'plot-',c,r});F.delPlot(p);F.emDirt.explode(8,c*T+8,r*T+8);F.afterBuild();F.drawDecoGrid();Snd.decoRemove();haptic(8);save();this.enterDeco(true);return}
        const n=natAt(c,r);if(n){this.openClear(n);return}Snd.nope();F.flashTile(c,r,false);return}
      this.ghAsk(o,()=>{const rc=actRemoveDeco(o);if(!rc.ok){Snd.nope();return}(this.undo=this.undo||[]).push({t:'rm',rc});F.buildDeco();F.drawDecoGrid();Snd.decoRemove();save();if(rc.d.fest){this.enterDeco(true);return}this.refreshHud();if(rc.d.costs)this.enterDeco(true);else this.decoSel();const s=F.toScreen(c*T+8,r*T);this.flyCoins(rc.gold,s.x,s.y);});return}
    {const it=D.k&&bItem(D.k);if(!it)return;if(needConf(it)){if(it.lv>st.level)return;F.pvSet(D.k,c,r);Snd.tap(1.1);this.decoSel();return}}
    this.placeDecoAt(c,r)}
  placeDecoAt(c,r){const st=G.st,D=G.deco,F=G.farm;if(!D)return;
    if(D.k==='plot'){const res=actPlacePlot(c,r);if(!res.ok){Snd.nope();if(res.why==='blocked')F.flashTile(c,r,false);return}(this.undo=this.undo||[]).push({t:'plot+',p:res.p});F.addPlot(res.p,1);F.emDirt.explode(6,c*T+8,r*T+8);F.afterBuild();Snd.deco({k:'path_stone',g:1},1);haptic();if(!st.plotStock)D.k=null;save();this.enterDeco(true);return}
    const d=decoOf(D.k);if(!d)return;const res=actPlaceDeco(D.k,c,r);
    if(!res.ok){Snd.nope();if(res.why==='none')this.toast('None left.');else if(res.why==='blocked')F.flashTile(c,r,false);else if(res.why==='gold')this.toast('Not enough gold.');else if(res.why==='planks')this.toast(`Needs ${d.pl} planks.`);else if(res.why==='max')this.toast(`You already have a ${d.name}.`);return}
    const o=res.o;(this.undo=this.undo||[]).push({t:'add',o,d});const spr=F.decoSprite(o);F.decoObjs.push(spr);const sy=spr.scaleY;spr.setScale(spr.scaleX,0);F.tweens.add({targets:spr,scaleY:sy,duration:220,ease:'Back.Out'});F.emGreen&&F.emGreen.explode(4,c*T+8,r*T+10);
    this.decoN=(this.decoN||0)+1;clearTimeout(this.decoNT);this.decoNT=setTimeout(()=>this.decoN=0,1500);Snd.deco(d,this.decoN);haptic();if(d.sprk)F.plotRefreshAt(c,r);F.afterBuild();F.drawDecoGrid();achCheck();F.buildGlows();if(d.fest){save();this.enterDeco(true);return}const s=F.toScreen(c*T+8,r*T);this.spendPop(s.x,s.y-this.u(10),res.cost);save();this.refreshHud();
    {const it=bItem(d.k);if(needConf(it)&&(bigPiece(d)||this.guideShown==='bld')){/* Rob: after Build on a prompted building, close Build mode and move to its next step */if(this.guideShown==='bld'){this.hideTut();this.guideShown=null;this.pointerTarget=null}this.exitDeco();const px=c*T+8*(d.w||1),py=r*T-8*((d.rows||1)-1),id='b_'+d.k;if(!st.gd&&!(st.gdone||{})[id]&&G_BW[d.k])st.gd={id,i:0};if(gIs(id)){st.gd.p=[px,py-10];gEv('built_'+d.k,this)}if(!gIs(id))gMark(id);save();return}}
    this.decoSel();if(bOwned(bItem(d.k))||d.costs/* the next one costs more */)this.enterDeco(true)}
  // ---------- friendship ----------
  heartRow(x,y,n,s=.8){const c=this.add.container(x,y);for(let i=0;i<5;i++)c.add(this.img(0,0,i<n?'heartF':'heartE',.3)); /* hearts are a small inline icon (ICON_SM) */const gap=c.list[0].displayWidth+this.u(2);c.list.forEach((h,i)=>h.x=(i-2)*gap);return c}
  heartPop(sx,sy,n){const u=v=>this.u(v),c=this.add.container(sx,sy).setDepth(85);const t=this.txt(u(4),0,'+'+n,15,'#ffb3c6',{stroke:'#3d2b2e',num:true,ox:0});c.add([this.img(-u(6),0,'heartF',1.1),t]);Snd.heart();
    this.tweens.add({targets:c,y:sy-u(30),alpha:{from:1,to:0},duration:1200,ease:'Quad.Out',onComplete:()=>c.destroy()})}
  friendUp(id,ups,done){const st=G.st,u=v=>this.u(v),h=ups.shift(),V=vill(id),g=FR_GIFTS[id][h-1];let fired=false;const next=()=>{if(fired)return;fired=true;this.closeModal();if(ups.length)this.time.delayedCall(250,()=>this.friendUp(id,ups,done));else{done&&done();if(!st.frIntro){st.frIntro=true;save();0}}};
    const w=Math.min(this.W-u(24),u(310)),hh=u(g.recipe?318:296);Snd.heartUp();haptic(20);
    this.openModal(w,hh,c=>{c.add(this.txt(0,-hh/2+u(26),h>=5?'Best friends!':'Friendship up!',20,'#c2456a',{bold:true}));
      const port=this.portrait(-w/2+u(52),-u(46),V.id,1,u(76));c.add(port);
      c.add(this.txt(-w/2+u(96),-u(80),V.name,15,'#4a2f22',{ox:0,bold:true}));const hr=this.heartRow(0,-u(60),h,.8);hr.x=-w/2+u(96)+hr.list[0].displayWidth*2.5+u(4);c.add(hr);const last=hr.list[h-1];const ls=last.scaleX;last.setScale(0);this.tweens.add({targets:last,scale:ls,duration:450,delay:300,ease:'Back.Out'});
      c.add(this.txt(-w/2+u(96),-u(24),'"'+g.t+'"',12,'#6a4a3a',{ox:0,oy:.5,align:'left',wrap:w-u(112)}));
      c.add(this.slice(0,u(38),w-u(32),u(g.recipe?64:46),'chip'));c.add(this.img(-w/2+u(40),u(38),g.recipe?'recipeCard':h>=5?'ribbon':'giftBox',.8));
      c.add(this.txt(-w/2+u(62),u(g.recipe?28:38),'Gift: '+giftText(g),12,'#ffffff',{ox:0,align:'left',stroke:'#3d2b2e',wrap:w-u(96)}));
      if(g.recipe)c.add(this.txt(-w/2+u(62),u(52),RECIPES[g.recipe].bake?'Bake it in the Bakery.':st.kitch.built?'Cook it in the Jam Kitchen.':`Cook it in the Jam Kitchen (level ${KITCH_UNLOCK}).`,11,'#fff3a6',{ox:0,stroke:'#3d2b2e'}));
      c.add(this.txt(0,u(g.recipe?84:74),`${V.name.split(' ')[0]}'s orders now pay +${Math.round(FR_GOLD*100*h)}% gold`,11,'#6a4a3a'));
      c.add(this.button(0,hh/2-u(36),u(130),u(42),{label:'Thanks!',style:'btnG',size:17,pitch:1.2,onTap:next}));
    },{onClose:next,lock:true,keep:true});this.refreshHud()}
  // ---------- pet ----------
  tierChip(x,y,t,s=1){const u=v=>this.u(v),c=this.add.container(x,y),w=u(t>=8?40:34)*s,h=u(22)*s,r=this.add.rectangle(0,0,w,h,PTIER_COL[t]).setStrokeStyle(Math.max(1,u(2)),0x3d2b2e);c.add(r);c.add(this.txt(0,-u(1),PTIERS[t],13*s,'#ffffff',{bold:true,stroke:'#3d2b2e'}));
    if(t>=6){const g=this.add.rectangle(0,0,w,h,0xffffff,.0);c.add(g);this.tweens.add({targets:r,alpha:.75,duration:500+200*(9-t),yoyo:true,repeat:-1})}return c}
  openPetAdopt(){gEv('pet',this);const u=v=>this.u(v),p=petSt(),w=Math.min(this.W-u(16),u(320)),h=u(360);let kind=p.kind||'cat',name=p.name||PET_NAMES[kind][Math.floor(Math.random()*8)];
    this.openModal(w,h,c=>{let dyn=null;const draw=()=>{if(dyn)dyn.destroy();dyn=this.add.container(0,0);c.add(dyn);
      dyn.add(this.txt(0,-h/2+u(26),'A stray wandered in!',20,'#4a2f22',{bold:true}));dyn.add(this.txt(0,-h/2+u(52),'',11,'#6a4a3a',{wrap:w-u(40)}));
      ['cat','dog'].forEach((k,i)=>{const x=(i?1:-1)*u(62),y=-h/2+u(126),b=this.button(x,y,u(100),u(96),{style:kind===k?'btnSel':'btn',onTap:()=>{if(kind===k)return;kind=k;name=PET_NAMES[k][Math.floor(Math.random()*8)];Snd.pet(k);draw()}});
        b.add(this.add.image(0,-u(8),k==='dog'?'petDog':'petCat',kind===k?5:3).setScale(G.P*.85));b.add(this.txt(0,u(34),k==='dog'?'Puppy':'Kitten',13,'#4a2f22',{bold:true}));dyn.add(b)});
      dyn.add(this.txt(0,-h/2+u(198),'Name',12,'#6a4a3a'));dyn.add(this.slice(0,-h/2+u(226),u(170),u(36),'chip'));dyn.add(this.txt(0,-h/2+u(225),name,18,'#ffffff',{bold:true,stroke:'#3d2b2e'}));
      dyn.add(this.button(-u(60),-h/2+u(272),u(104),u(34),{label:'Shuffle',size:13,onTap:()=>{const L=PET_NAMES[kind].filter(n=>n!==name);name=L[Math.floor(Math.random()*L.length)];draw()}}));
      dyn.add(this.button(u(60),-h/2+u(272),u(104),u(34),{label:'Type name',size:13,onTap:()=>{const v=window.prompt('Name your pet',name);if(v&&v.trim()){name=v.trim().slice(0,12);draw()}}}));
      dyn.add(this.button(0,h/2-u(34),u(150),u(44),{label:'Adopt!',style:'btnG',size:18,color:'#24401a',onTap:()=>{if(!actPetAdopt(kind,name).ok)return;save();Snd.heartUp();this.closeModal(true);G.farm.buildPet(true);this.refreshHud();
        this.openPetGuide(0)}}))};draw()})}
  openPet(first){gEv('pet',this);const u=v=>this.u(v),st=G.st,p=petSt(),w=Math.min(this.W-u(16),u(344)),h=Math.min(this.H-u(20),u(560)),rh=Math.min(u(46),(h-u(250))/PET_MAX);
    this.openModal(w,h,c=>{let dyn=null;const draw=(fresh=[])=>{if(dyn)dyn.destroy();dyn=this.add.container(0,0);c.add(dyn);const D=o=>{dyn.add(o);return o};
      D(this.add.image(-w/2+u(42),-h/2+u(48),p.kind==='dog'?'petDog':'petCat',5).setScale(G.P*.9));
      D(this.txt(-w/2+u(76),-h/2+u(34),p.name,20,'#4a2f22',{ox:0,bold:true}));D(this.img(-w/2+u(86),-h/2+u(60),'pawStar',.42));D(this.txt(-w/2+u(100),-h/2+u(60),`Level ${p.lv} of ${PET_MAX}`,13,'#6a4a3a',{ox:0}));
      D(this.button(w/2-u(112),-h/2+u(60),u(30),u(26),{label:'?',size:14,style:'btnT',onTap:()=>this.openPetGuide(0)}));D(this.button(w/2-u(54),-h/2+u(60),u(76),u(26),{label:'Rename',size:11,onTap:()=>{const v=window.prompt('Rename your pet',p.name);if(v&&v.trim()){p.name=v.trim().slice(0,12);save();draw()}}}));
      // level up: rare materials from fishing
      const ly=-h/2+u(108);D(this.slice(0,ly,w-u(24),u(52),'chip'));
      if(p.lv<PET_MAX){const cost=PET_COST[p.lv+1],ks=PET_MK.filter(k=>cost[k]);D(this.txt(-w/2+u(24),ly-u(14),`Level ${p.lv+1} opens slot ${p.lv+1}:`,11,'#f6e7c8',{ox:0,stroke:'#3d2b2e'}));
        ks.forEach((k,i)=>{const x=-w/2+u(34)+i*u(70),hv=p.mats[k]||0;D(this.img(x,ly+u(9),'mat_'+k,.5));D(this.ntxt(x+u(12),ly+u(9),`${hv}/${cost[k]}`,15,hv>=cost[k]?'#b6f28a':'#ffffff',{ox:0,stroke:'#3d2b2e'}))});
        const lb=D(this.button(w/2-u(56),ly,u(84),u(36),{label:'Level up',style:'btnG',size:13,color:'#24401a',onTap:()=>{if(!actPetLevel().ok)return;save();Snd.heartUp();this.refreshHud();draw([p.lv-1]);this.toast(`${p.name} reached level ${p.lv}!`)}}));this.setEnabled(lb,petCanLevel());if(petCanLevel())D(this.add.circle(w/2-u(56)+u(40),ly-u(17),u(5),0xe8524a).setStrokeStyle(u(1.5),0xffffff)) /* Rob: red dot when the pet can level */}
      else D(this.txt(0,ly,'Max level! All 6 slots are open.',13,'#fff3a6',{stroke:'#3d2b2e'}));
      // passive slots
      const sy=-h/2+u(146);for(let i=0;i<PET_MAX;i++){const y=sy+(i+.5)*rh,s=p.slots[i],open=i<p.lv;D(this.slice(0,y,w-u(24),rh-u(6),'chip'));
        if(!open){D(this.img(-w/2+u(36),y,'slotLocked',.5));D(this.txt(-w/2+u(60),y,`Opens at pet level ${i+1}`,12,'#d8c8b0',{ox:0,stroke:'#3d2b2e'}));continue}
        if(!s){D(this.img(-w/2+u(36),y,'slotOpen',.5));continue}
        const tc=D(this.tierChip(-w/2+u(38),y,s.t,.9));D(this.txt(-w/2+u(64),y-u(9),PASSIVES[s.k].n,13,'#ffffff',{ox:0,bold:true,stroke:'#3d2b2e'}));D(this.txt(-w/2+u(64),y+u(9),petDesc(s),10,'#fff3a6',{ox:0,stroke:'#3d2b2e'}));
        const lk=D(this.button(w/2-u(34),y,u(34),u(32),{icon:p.lock[i]?'lockOn':'lockOff',style:p.lock[i]?'btnSel':'btn',iconScale:.48,onTap:()=>{const r=actPetLock(i);if(!r.ok){Snd.nope();this.toast(r.why==='level'?'Level up your pet first.':'Keep one slot open.');return}save();draw()}}));
        if(fresh.includes(i)){tc.setScale(0);this.tweens.add({targets:tc,scale:1,duration:260,delay:fresh.indexOf(i)*60,ease:'Back.Out'})}}
      // reroll
      const cost=petRerollCost(),by=h/2-u(36);D(this.txt(0,by-u(36),petLocks()?`Reroll: locked passives stay, and each lock raises the price.`:'Reroll changes every open, unlocked slot.',10,'#6a4a3a',{wrap:w-u(30)}));
      const rb=D(this.button(-u(62),by,u(130),u(44),{icon:'coin',label:String(cost),style:'btnG',size:17,color:'#24401a',iconScale:.5,onTap:()=>{const r=actPetReroll();if(!r.ok){Snd.nope();this.toast(`Rerolling costs ${cost} gold.`);return}const out=r.out;save();this.refreshHud();out.forEach((x,j)=>this.time.delayedCall(j*60,()=>Snd.reroll(j)));const best=Math.max(...out.map(x=>p.slots[x].t));if(best>=6)this.time.delayedCall(250,()=>Snd.chime());draw(out)}}));
      D(this.button(u(62),by,u(110),u(44),{icon:'icReroll',label:'Auto',size:16,iconScale:.5,onTap:()=>this.openPetAuto()}))};
      draw()});
    if(first)this.time.delayedCall(400,()=>this.toast(`${p.name} brought you a Glimmer Scale!`))}
  openPetGuide(pg=0,back){/* Rob: clearer pet tutorial (levels, where materials come from, slots, rerolls) */const u=v=>this.u(v),p=petSt(),w=Math.min(this.W-u(16),u(330)),h=Math.min(this.H-u(20),u(390)),N=4,nm=p.name||'Your pet';
    const pages=[
      {t:'Passive slots',b:`${nm} gives you passive bonuses, like faster crops, extra gold or more fish. Each open slot holds one passive.\n\nPassives have tiers from F up to SSS+. Higher tiers are much stronger.`,ic:['slotOpen','pawStar']},
      {t:'Leveling up',b:`Each level opens one more slot, up to ${PET_MAX} slots at level ${PET_MAX}.\n\nLeveling costs rare materials, shown in the panel. Low levels need Glimmer Scales; higher levels also need Moon Pearls and a Starfish Charm.`,ic:['mat_scale','mat_pearl','mat_charm']},
      {t:'Finding materials',b:`Materials are fished up! Any catch can bring one along, and rarer fish bring them more often.\n\nGlimmer Scale: any fish\nMoon Pearl: mostly rare fish and up\nStarfish Charm: mostly epic and legendary\n\nMabel's town market sells Glimmer Scales too.`,ic:['hudFish','mat_scale']},
      {t:'Rerolls and locks',b:`Reroll for a little gold to roll new passives in every open, unlocked slot.\n\nLike a passive? Tap its lock to keep it. Each lock raises the reroll price.\n\nAuto rerolls for you until it finds the tier or passive you pick.`,ic:['icReroll','lockOn']}];
    const P=pages[pg];
    this.openModal(w,h,c=>{c.add(this.txt(0,-h/2+u(24),'How pets work',13,'#8a6a4a'));c.add(this.txt(0,-h/2+u(46),P.t,20,'#4a2f22',{bold:true}));
      P.ic.forEach((k,i)=>c.add(this.img((i-(P.ic.length-1)/2)*u(44),-h/2+u(88),k,.7)));
      c.add(this.txt(0,-h/2+u(118),P.b,12,'#4a2f22',{wrap:w-u(40),oy:0}));
      c.add(this.txt(0,h/2-u(64),`${pg+1} of ${N}`,11,'#8a6a4a'));
      if(pg>0)c.add(this.button(-u(70),h/2-u(34),u(110),u(40),{label:'Back',size:15,onTap:()=>this.openPetGuide(pg-1,back)}));
      c.add(this.button(pg>0?u(70):0,h/2-u(34),u(120),u(40),{label:pg<N-1?'Next':'Got it',style:'btnG',size:15,color:'#24401a',onTap:()=>{if(pg<N-1)this.openPetGuide(pg+1,back);else{p.guided=1;save();this.openPet()}}}))},{onClose:()=>{p.guided=1;save();this.openPet()}})}
  openPetAuto(){const u=v=>this.u(v),st=G.st,p=petSt(),w=Math.min(this.W-u(16),u(330)),h=Math.min(this.H-u(20),u(500)),A=p.auto||(p.auto={k:'any',t:6,max:1}),MAXES=[10,25,50,100,250],KS=['any',...PK];
    let run=null,n=0,spent=0,msg='',hit=-1;
    this.openModal(w,h,c=>{let dyn=null;const stop=m=>{if(run){run.remove();run=null}msg=m;draw()};
      const draw=(fresh=[])=>{if(dyn)dyn.destroy();dyn=this.add.container(0,0);c.add(dyn);const D=o=>{dyn.add(o);return o},cost=petRerollCost();
        D(this.txt(0,-h/2+u(26),'Auto reroll',20,'#4a2f22',{bold:true}));
        const pick=(y,label,val,f)=>{D(this.txt(-w/2+u(20),y-u(20),label,11,'#6a4a3a',{ox:0}));D(this.slice(0,y+u(2),w-u(110),u(34),'chip'));val();
          D(this.button(-w/2+u(32),y+u(2),u(34),u(34),{label:'<',size:16,onTap:()=>{if(!run){f(-1);draw()}}}));D(this.button(w/2-u(32),y+u(2),u(34),u(34),{label:'>',size:16,onTap:()=>{if(!run){f(1);draw()}}}))};
        pick(-h/2+u(98),'Stop when a slot gets',()=>D(this.txt(0,-h/2+u(99),A.k==='any'?'Any passive':PASSIVES[A.k].n,15,'#ffffff',{bold:true,stroke:'#3d2b2e'})),d=>{A.k=KS[(KS.indexOf(A.k)+d+KS.length)%KS.length]});
        pick(-h/2+u(156),'At this tier or better',()=>D(this.tierChip(0,-h/2+u(158),A.t)),d=>{A.t=(A.t+d+PTIERS.length)%PTIERS.length});
        pick(-h/2+u(214),'Stop after at most',()=>D(this.ntxt(0,-h/2+u(215),`${MAXES[A.max]} rolls (${MAXES[A.max]*cost} gold)`,15,'#ffffff',{stroke:'#3d2b2e'})),d=>{A.max=(A.max+d+MAXES.length)%MAXES.length});
        // live view of the open slots
        const sy=-h/2+u(256),rh=u(24);for(let i=0;i<p.lv;i++){const s=p.slots[i],y=sy+(i+.5)*rh;if(!s)continue;const tc=D(this.tierChip(-w/2+u(42),y,s.t,.75));D(this.txt(-w/2+u(66),y,PASSIVES[s.k].n+(p.lock[i]?'  (locked)':''),12,i===hit?'#2f7a1f':'#4a2f22',{ox:0,bold:i===hit}));if(i===hit)D(this.img(w/2-u(30),y,'star',.4));
          if(fresh.includes(i)){tc.setScale(.6);this.tweens.add({targets:tc,scale:1,duration:110})}}
        D(this.ntxt(0,h/2-u(84),`Rolls ${n}   Spent ${spent}`,15,'#4a2f22',{}));if(msg)D(this.txt(0,h/2-u(64),msg,11,'#6a4a3a',{wrap:w-u(30)}));
        D(this.button(-u(70),h/2-u(30),u(110),u(40),{label:'Back',size:15,onTap:()=>{if(run){run.remove();run=null}this.openPet()}}));
        D(this.button(u(66),h/2-u(30),u(120),u(40),{label:run?'Stop':'Start',style:run?'btnR':'btnG',size:16,color:run?'#ffffff':'#24401a',onTap:()=>{if(run){stop('Stopped.');return}
          if(p.lv-petLocks()<1){this.toast('Unlock a slot first.');return}n=0;spent=0;hit=-1;msg='';
          run=this.time.addEvent({delay:150,loop:true,callback:()=>{if(this.modal!==c){if(run){run.remove();run=null}return}const r=actPetReroll();if(!r.ok){stop('Out of gold.');return}
            spent+=r.gold;n++;const out=r.out;Snd.reroll(n);const m=petAutoHit(out);
            if(m!=null){hit=m;save();this.refreshHud();Snd.heartUp();stop(`Found ${PTIERS[p.slots[m].t]} ${PASSIVES[p.slots[m].k].n}!`);return}
            if(n>=MAXES[A.max]){save();this.refreshHud();stop('No match this time. Try again or aim lower.');return}
            if(n%5===0){save();this.refreshHud()}draw(out)}});draw()}}))};
      draw()},{onClose:()=>{if(run){run.remove();run=null}save();this.closeModal()}})}
  openFriends(){const st=G.st,u=v=>this.u(v),vs=VILLS.filter(v=>v.lv<=st.level),rh=u(84),w=Math.min(this.W-u(16),u(340)),h=Math.min(this.H-u(30),u(92)+vs.length*rh);const sc=Math.min(1,(h-u(92))/(vs.length*rh));
    this.openModal(w,h,c=>{c.add(this.txt(0,-h/2+u(24),'Friends',22,'#4a2f22',{bold:true}));c.add(this.txt(0,-h/2+u(50),'',11,'#6a4a3a',{wrap:w-u(40)}));
      vs.forEach((V,i)=>{const y=-h/2+u(70)+(i+.5)*rh*sc,n=hearts(V.id),p=frPts(V.id),row=this.add.container(0,y).setScale(sc);c.add(row);row.add(this.slice(0,0,w-u(24),rh-u(8),'chip'));
        row.add(this.portrait(-w/2+u(35),u(2),V.id,0,u(50)));row.add(this.txt(-w/2+u(64),-u(24),V.name,13,'#ffffff',{ox:0,stroke:'#3d2b2e',bold:true}));
        const hr=this.heartRow(0,-u(24),n,.62);hr.x=w/2-u(20)-hr.list[0].displayWidth*3.5;row.add(hr);
        const nx=n<5?FR_GIFTS[V.id][n]:null;if(n>=5)row.add(this.img(hr.x-hr.list[0].displayWidth*2.5-u(14),-u(24),'ribbon',.4));row.add(this.txt(-w/2+u(64),-u(4),n<5?`${HEART_PTS[n]-p} more to next heart`:'Best friends! All gifts given.',11,'#f6e7c8',{ox:0,stroke:'#3d2b2e'}));
        if(nx)row.add(this.txt(-w/2+u(64),u(16),'Next gift: '+(nx.recipe?'a secret recipe':giftText(nx)),10,'#fff3a6',{ox:0,stroke:'#3d2b2e',wrap:w-u(96)}));
        const lk=V.likes.filter(k=>(CROPS[k]&&CROPS[k].unlock<=st.level)||(GOODS[k]&&st.items[k]!=null&&(k==='bread'?st.mill.built:k==='egg'?st.coop.built:k==='honey'?(st.deco||[]).some(o=>o.k==='beehive'):k==='honeycake'?st.kitch.built&&(st.deco||[]).some(o=>o.k==='beehive'):k==='custard'?st.coop.built&&st.kitch.built:k==='milk'?st.barn.built:k==='cheese'||k==='butter'?hasCream():RECIPES[k]?st.kitch.built&&learned(k):st.kitch.built))).slice(0,5);
        lk.forEach((k,j)=>row.add(this.img(w/2-u(28)-(lk.length-1-j)*u(18),-u(4),'item_'+k,.36)))})})}
  // ---------- carpenter ----------
  onCarpArrived(){const st=G.st;if(st.carp.intro||st.mill.tut===3)return;if(this.modal||G.deco||this.introPend||gBusy()||(this.guideShown&&this.guideShown!=='carp')||this.pointerTarget){this.time.delayedCall(1000,()=>this.onCarpArrived());return}st.carp.intro=true;save();this.guideShown='carp';
    const cs=G.farm.carp&&G.farm.carp.spot;G.farm.panTo((cs?cs.x:CARP_X)+30,(cs?cs.y:PATH_Y)-30,G.farm.cameras.main.zoom,800);this.showTutText('You can now trade with Hazel!');this.pointerTarget=()=>{const v=G.farm.carp;return v&&v.ready&&!this.modal?G.farm.toScreen(v.x,v.y-24):null}}
  openCarp(){const st=G.st,rq=st.carp.req;if(!rq)return;if(this.guideShown==='carp'){this.hideTut();this.guideShown=null}
    const u=v=>this.u(v),w=Math.min(this.W-u(24),u(330)),h=u(236)+rq.lines.length*u(50);
    this.openModal(w,h,(c)=>{c.add(this.txt(0,-h/2+u(26),st.carp.first?'Hazel the Carpenter':'Daily request',22,'#4a2f22',{bold:true}));
      const port=this.portrait(-w/2+u(44),-h/2+u(84),'hazel',0,u(72));c.add(port);this.tweens.add({targets:port,y:port.y-u(3),duration:500,yoyo:true,repeat:-1,ease:'Sine.InOut'});
      
      let ok=true;rq.lines.forEach((l,i)=>{const y=-h/2+u(140)+i*u(50),have=lineHave(l),good=have>=l.n;ok=ok&&good;c.add(this.slice(0,y,w-u(32),u(44),'chip'));c.add(this.img(-w/2+u(42),y,lineIcon(l),.7));
        c.add(this.txt(-w/2+u(64),y-u(1),`x${l.n} ${lineName(l)}`,15,'#ffffff',{ox:0,stroke:'#3d2b2e',bold:true}));c.add(this.txt(w/2-u(26),y-u(1),`have ${have}`,13,good?'#b5ec8f':'#f6b0a2',{ox:1,stroke:'#3d2b2e'}))});
      const ry=h/2-u(104);c.add(this.img(-u(96),ry,'inails',.6));c.add(this.txt(-u(80),ry-u(1),'x'+rq.nails,16,'#4a2f22',{ox:0,bold:true}));c.add(this.img(-u(28),ry,'coin',.6));c.add(this.txt(-u(14),ry-u(1),String(rq.gold),16,'#4a2f22',{ox:0,bold:true}));c.add(this.img(u(44),ry,'star',.6));c.add(this.txt(u(58),ry-u(1),rq.xp+' XP',16,'#4a2f22',{ox:0,bold:true}));
      c.add(this.txt(0,h/2-u(74),'',11,'#6a4a3a',{wrap:w-u(40)}));
      const give=this.button(0,h/2-u(34),u(140),u(44),{label:'Give',style:'btnG',size:18,pitch:1.2,onTap:()=>this.fulfilCarp()});this.setEnabled(give,ok);this.carpGive=give;c.add(give)})}
  fulfilCarp(){const st=G.st,prevLv=st.level,res=actHazel();if(!res.ok)return;const rq=res.req,wasFirst=res.wasFirst;save();const gp=this.carpGive.getWorldTransformMatrix();this.closeModal(true);Snd.buy();Object.values(this.basket).forEach(c=>c.shown=null);this.mats.bread.shown=null;this.refreshHud();
    this.flyCoins(rq.gold,gp.tx,gp.ty,()=>{this.flyStars(this.W/2,this.H/2);this.time.delayedCall(900,()=>this.checkLevel(prevLv))});G.farm.carpLeave();
    const nc=this.mats.nail;this.bump(nc,1.3,120,2);this.toast(wasFirst&&!st.mill.built?`+${rq.nails} nails! Save them for the Mill (level ${MILL_UNLOCK}).`:`+${rq.nails} nails! She'll be back tomorrow.`)}
  // ---------- mill ----------
  /* Production panel (menu redesign, Dec 22), shared by the Mill, Bakery, Jam Kitchen, Creamery and Loom. It only draws: every start, collect and skip goes through the same rules as before.
     F() is read again on every draw: {key, title, icon, slots, lv (none = no level row), up() (none = top level), book, jobs:[{k,e,ms}] (item, end time, length), done:[[item,n]] = waiting to be collected,
     rec:[[item,need,ms,n]], verb, make(item) = true when started, collect(), skip = prodSkip key, started(item), fx()}. at = scroll position of the recipe cards when it redraws itself */
  openProd(F,at){const st=G.st,u=v=>this.u(v),D=F(),S=this.prodSel=this.prodSel||{},multi=D.rec.length>1,N='#493126',B='#77634e',have=i=>st.items[i]||0,free=Math.max(0,D.slots-D.jobs.length);
    const times=r=>Math.min(...Object.entries(r[1]).map(([i,q])=>Math.floor(have(i)/q))),find=k=>D.rec.find(r=>r[0]===k);
    /* opens on what a guide points at, then the last recipe used here, then one there are ingredients for */
    if(at==null){const last=find(S[D.key]),g=gStep();S[D.key]=(g&&find({bakeStart:'bread',creamStart:'butter'}[g.ev])||(last&&times(last)?last:D.rec.find(times)||last||D.rec[0]))[0]}
    const R=find(S[D.key])||D.rec[0],[k,need,ms,out]=R,n=Math.min(free,times(R)),short=Object.entries(need).find(([i,q])=>have(i)<q),tn=now();S[D.key]=k;
    const run=D.jobs.find(j=>j.e>tn),rest=D.jobs.filter(j=>j!==run),cols=rest.length>2?2:1,JH=u(34),JG=u(6),jobsH=(run?u(44)+JG:0)+Math.ceil(rest.length/cols)*(JH+JG),ready=D.done.reduce((a,d)=>a+d[1],0),top=D.lv!=null||D.book;
    const ROW=u(44),RG=u(7),CH=u(86),/* no make button while every slot is busy and something waits to be collected */makes=free>0||!ready,rows=(ready?1:0)+(makes?1:0),sig=X=>JSON.stringify([X.slots,X.lv,X.jobs.map(j=>j.e<=now()),X.done,X.rec.map(r=>Object.keys(r[1]).map(i=>st.items[i]||0)),spdLeft()>0]),sig0=sig(D);let L=null,c0=null;
    const re=()=>{const p=L?L.pos():0;this.closeModal(true);this.still(()=>this.openProd(F,p))},once=fn=>()=>{/* a second tap while the panel fades out does nothing */if(this.modal===c0)fn()},foot=(act,fn)=>once(()=>{if(this.sameSpot(act))fn()});
    const live=[];this.wsBtns={};this.millBake=null;
    this.openPanel({title:D.title,icon:D.icon,bodyH:u(8)+(top?u(50):u(4))+(multi?CH+u(32):0)+u(50)+u(32)+jobsH+u(4),footH:u(20)+rows*ROW+(rows-1)*RG,onClose:()=>this.prodClose(),
      body:(c,b)=>{c0=c;const x0=-b.w/2+u(12),x1=b.w/2-u(12),w=x1-x0;let y=b.y0+u(8);const jy=y+(top?u(50):u(4))+(multi?CH+u(32):0)+u(82),fits=jy+jobsH<=b.y1;
        /* the queue scrolls only on a screen too short for it (made first: its cover must sit under the other buttons) */const J=fits?this.add.container(0,jy):this.panelList(c,b,jy,b.y1,jobsH);if(fits)c.add(J);
        const line=v=>c.add(this.add.rectangle(0,v,w,Math.max(1,u(1)),0xcdb48c));
        if(top){const cy=y+u(22);if(D.lv!=null)c.add(this.ntxt(x0,cy,'Level '+(D.lv+1),16,B,{ox:0}));let x=x1;const bt=(l,bw,fn)=>{c.add(this.button(x-bw/2,cy,bw,ROW,{label:l,style:'btnN',size:14,color:N,onTap:once(fn)}));x-=bw+u(6)};
          if(D.up)bt('Upgrade',u(92),()=>{this.closeModal(true);D.up()});if(D.book)bt('Recipes',u(92),()=>this.openRecipes());y+=u(50)}else y+=u(4);
        if(multi){const word=s=>{const t=this.txt(0,0,s,14,N),v=t.width;t.destroy();return v},gap=u(6),nw=Math.max(...D.rec.flatMap(r=>itemName(r[0]).split(' ').map(word))),cw=D.rec.length<=4&&(w-gap*3)/4>=nw+u(6)?(w-gap*3)/4:Math.max(nw+u(10),(w-gap*4)/4.35);
          L=this.rowList(c,x0,x1,y,CH,D.rec.length*(cw+gap)-gap);D.rec.forEach((r,i)=>{const t=this.button(i*(cw+gap)+cw/2,CH/2,cw,CH,{style:r[0]===k?'card2Sel':'card2',onTap:once(()=>{if(r[0]!==k){S[D.key]=r[0];re()}})});t.itemKey=r[0];t.add([this.img(0,-u(20),'item_'+r[0],1),this.fitW(this.txt(0,u(20),/* a long name takes two lines */word(itemName(r[0]))>cw-u(8)?itemName(r[0]).replace(' ','\n'):itemName(r[0]),14,N),cw-u(3))]);if(times(r))t.add(this.img(cw/2-u(12),-CH/2+u(13),'recOk',.32));this.wsBtns[r[0]]=t;L.add(t)});
          L.to(at||0);if(at==null){const i=D.rec.indexOf(R);L.show(i*(cw+gap),i*(cw+gap)+cw)}y+=CH+u(18);
          const pr=this.ntxt(x1,y,String(GOODS[k].sell),14,B,{ox:1}),co=this.img(0,y,'coin',.3);co.x=x1-pr.width-u(4)-co.displayWidth/2;const tm=this.ntxt(co.x-co.displayWidth/2-u(12),y,fmtT(ms),14,B,{ox:1});c.add([pr,co,tm,this.fitW(this.txt(x0,y,itemName(k),16,N,{ox:0}),tm.x-tm.width-u(8)-x0)]);y+=u(14)}else line(y);
        /* what one batch takes: icon, amount, how many there are */
        const cy=y+u(25),need3=Object.keys(need).length>2,cell=(i,a,s,col)=>{const q=this.needCell(i,a,s,col,need3?3:6);q.y=cy;return q};
        const cells=Object.entries(need).map(([i,q])=>cell(i,`${q} ${itemName(i)}`,'Have '+have(i),have(i)>=q?'#3d6b32':'#9b432f'));if(!multi){const a=this.txt(0,cy-u(1),'>',18,B);a.w=0;a.arrow=true;cells.push(a,cell(k,`${out} ${itemName(k)}`,fmtT(ms),B))}
        {/* three long ingredients always fit the panel */const t0=cells.reduce((a,q)=>a+q.w,0),f=Math.min(1,(w-u(4)*(cells.length-1))/t0);if(f<1)cells.forEach(q=>{q.setScale(f);q.w*=f})}const tw=cells.reduce((a,q)=>a+q.w,0),sp=(w-tw)/(cells.length+1);let x=x0+sp;if(multi){x=x0;cells.forEach(q=>{q.x=x;x+=q.w+Math.min(u(20),(w-tw)/Math.max(1,cells.length-1))})}else cells.forEach(q=>{q.x=x;x+=q.w+sp});c.add(cells);c.cells=cells;
        y+=u(50);line(y+u(2));c.add(this.ntxt(x0,y+u(18),`${D.jobs.length}/${D.slots} slots in use`,16,N,{ox:0}));
        const job=(j,jx,jcy,jw,jh,bar)=>{const ic=this.img(0,jcy,'item_'+j.k,1),t=this.ntxt(jx+jw/2-u(8),jcy,'',14,j.e<=tn?'#3d6b32':N,{ox:1});ic.x=jx-jw/2+u(7)+ic.displayWidth/2;J.add([this.slice(jx,jcy,jw,jh,'card2'),ic,t]);const o={j,t};if(bar){const a=ic.x+ic.displayWidth/2+u(8),z=jx+jw/2-u(54),tr=this.slice((a+z)/2,jcy,z-a,u(14),'strip2');o.fill=this.add.rectangle(a+u(4),jcy,1,u(6),0x74a958).setOrigin(0,.5);o.len=z-a-u(8);J.add([tr,o.fill])}live.push(o)};
        const jr=fits?x1:x1-u(9),jt=jr-x0;/* clear of the scroll bar */let yy=0;if(run){const sk=D.skip&&spdLeft()>0?u(80):0;job(run,x0+(jt-sk)/2,u(22),jt-sk,u(44),true);if(sk)J.add(this.button(jr-u(37),u(22),u(74),ROW,{icon:'tv',iconScale:.32,label:'Skip',style:'btnAd',size:14,color:'#24463f',onTap:once(()=>this.watchAd(()=>{if(prodSkip(D.skip))Snd.chime();if(this.modal===c)re()}))}));yy=u(44)+JG}
        const jw=(jt-(cols-1)*JG)/cols;rest.forEach((j,i)=>job(j,x0+jw/2+(i%cols)*(jw+JG),yy+JH/2+Math.floor(i/cols)*(JH+JG),jw,JH,false));if(!fits)J.refresh()},
      foot:(c,b)=>{const x0=-b.w/2+u(12),w=b.w-u(24),G2='#193d21',off='#807765';let y=b.y0+u(10)+ROW/2;
        if(ready){this.collectBtn(c,y,w,D,ready,foot,re);y+=ROW+RG}
        const go=m=>foot('make',()=>{let i=0;while(i<m&&D.make(k))i++;if(!i){Snd.nope();return}Snd.plant(m>1?2:1);haptic(8);this.refreshHud();if(D.started)D.started(k);if(this.modal!==c)return;/* the first loaf's guide carries on at the Bakery itself */const g=gStep();if(g&&g.ev==='bakeDone'){this.closeModal(true);return}re()});
        if(n>0){const mw=n>1?u(104):0,bw=w-(mw?mw+u(7):0),a=this.button(x0+bw/2,y,bw,ROW,{label:D.verb,style:'btnP',size:16,color:G2,pitch:1.2,onTap:go(1)});c.add(a);this.wsBtns[k]=a;if(D.key==='mill')this.millBake=a;if(mw){const m=this.button(x0+w-mw/2,y,mw,ROW,{style:'btnN',pitch:1.25,onTap:go(n)});this.payLab(m,'Max',n,null,mw,N);c.add(m)}}
        else if(!makes);else if(!free){const q=this.button(0,y,w,ROW,{label:'Queue full',style:'btnD',size:16,color:off});q.enabled=false;c.add(q)}
        else{/* Rob: short on something = a button that goes to where it comes from */const[i,q]=short,here=find(i),f=here?null:this.itemSrc(i)[1],on=!!(here||f),a=this.button(0,y,w,ROW,{style:on?'btnP':'btnD',onTap:foot('get',()=>{if(here){S[D.key]=i;re()}else this.goSrc(f)})});a.enabled=on;this.payLab(a,on?'Get':'Need',q-have(i),null,w,on?G2:off,itemName(i));c.add(a);this.wsBtns[k]=a}}});
    const c=this.modal;if(c!==c0)return;/* a locked popup is up: this one waits its turn */
    this.prodTick(c,F,sig,sig0,live,re)}
  /* Animal panel (menu redesign, Dec 22), shared by the Coop and the Barn; the same look as openProd and the same rules as before.
     F() is read again on every draw: {title, icon, groups:[{head, btn:[label, style, go, count shown after the label], pic(i), list (0 = hungry, else end time), need (wheat each), out, ms}], done:[[item,n]], feed(), collect(), fx()} */
  openPen(F){const st=G.st,u=v=>this.u(v),D=F(),N='#493126',B='#77634e',wheat=st.items.wheat||0,ROW=u(44),RG=u(7),AH=u(44),AG=u(6),ready=D.done.reduce((a,d)=>a+d[1],0),live=[];let c0=null,left=wheat,fed=0,want=0;
    D.groups.forEach(g=>(g.list||[]).forEach(t=>{if(t!==0)return;want+=g.need;if(left>=g.need){left-=g.need;fed++}}));/* the same order the Feed rule uses */
    const sig=X=>JSON.stringify([X.groups.map(g=>[g.head,g.list&&g.list.map(t=>t===0)]),X.done,st.items.wheat||0]),sig0=sig(D),re=()=>{this.closeModal(true);this.still(()=>this.openPen(F))},once=fn=>()=>{if(this.modal===c0)fn()},foot=(act,fn)=>once(()=>{if(this.sameSpot(act))fn()});
    const gh=g=>u(48)+(g.list?u(56)+Math.ceil(g.list.length/2)*(AH+AG):0),rest=!want&&ready,rows=(ready?1:0)+(rest?0:1);
    this.openPanel({title:D.title,icon:D.icon,bodyH:u(10)+D.groups.reduce((a,g)=>a+gh(g),0)+(D.groups.length-1)*u(8),footH:u(20)+rows*ROW+(rows-1)*RG,onClose:()=>this.prodClose(),
      body:(c,b)=>{c0=c;const x0=-b.w/2+u(12),x1=b.w/2-u(12),w=x1-x0,line=v=>c.add(this.add.rectangle(0,v,w,Math.max(1,u(1)),0xcdb48c));let y=b.y0+u(6);
        D.groups.forEach((g,gi)=>{if(gi){line(y+u(2));y+=u(8)}c.add(this.ntxt(x0,y+u(23),g.head,16,g.list?B:N,{ox:0}));if(g.btn){const[l,s,go,n]=g.btn,q=this.button(x1-u(46),y+u(23),u(92),ROW,{label:l,style:s,size:14,color:s==='btnP'?'#193d21':N,onTap:once(()=>{this.closeModal(true);go()})});if(n){q.label.destroy();this.payLab(q,l,n,null,u(92),'#193d21')}c.add(q)}y+=u(48);if(!g.list)return;
          line(y);const cy=y+u(27),cells=[this.needCell('wheat',`${g.need} Wheat`,'Have '+wheat,wheat>=g.need?'#3d6b32':'#9b432f'),this.needCell(g.out,`1 ${itemName(g.out)}`,fmtT(g.ms),B)],sp=(w-cells[0].w-cells[1].w)/4,ar=this.txt(0,cy-u(1),'>',18,B);cells.forEach(q=>q.y=cy);cells[0].x=x0+sp;ar.x=cells[0].x+cells[0].w+sp;cells[1].x=ar.x+sp;c.add([...cells,ar]);y+=u(56);
          const jw=(w-AG)/2;g.list.forEach((t,i)=>{const jx=x0+jw/2+(i%2)*(jw+AG),jy=y+AH/2+Math.floor(i/2)*(AH+AG),im=this.add.image(jx-jw/2+u(24),jy-u(g.dy||0),g.pic(i),0).setScale(this.crispSc(G.P*.5)),tx=t===0?this.txt(jx+jw/2-u(10),jy,'Hungry',14,'#9b432f',{ox:1}):this.ntxt(jx+jw/2-u(8),jy,'',14,N,{ox:1});c.add([this.slice(jx,jy,jw,AH,'card2'),im,tx]);
            if(t===0)return;const a=jx-jw/2+u(46),z=jx+jw/2-u(52),fl=this.add.rectangle(a+u(4),jy,1,u(6),0x74a958).setOrigin(0,.5);c.add([this.slice((a+z)/2,jy,z-a,u(14),'strip2'),fl]);live.push({j:{e:t,ms:g.ms},t:tx,fill:fl,len:z-a-u(8)})});y+=Math.ceil(g.list.length/2)*(AH+AG)})},
      foot:(c,b)=>{const w=b.w-u(24);let y=b.y0+u(10)+ROW/2;if(ready){this.collectBtn(c,y,w,D,ready,foot,re);y+=ROW+RG}if(rest)return;
        const bt=(style,on,act,fn)=>{const q=this.button(0,y,w,ROW,{style:on?style:'btnD',pitch:1.2,onTap:foot(act,fn||(()=>{}))});q.enabled=on;c.add(q);return q},G2='#193d21';
        if(fed)this.payLab(bt('btnP',true,'feed',()=>{if(!D.feed()){Snd.nope();return}haptic(8);this.refreshHud();if(this.modal===c)re()}),'Feed',fed,null,w,G2);
        else if(want){const go=this.itemSrc('wheat')[1];this.payLab(bt('btnP',!!go,'get',()=>this.goSrc(go)),go?'Get':'Need',want-wheat,null,w,go?G2:'#807765','Wheat')}
        else this.payLab(bt('btnD',false),'All fed',null,null,w,'#807765')}});
    if(this.modal===c0)this.prodTick(c0,F,sig,sig0,live,re)}
  /* parts shared by openProd and openPen */
  /* double taps: when a footer button turns into another one (Collect into Bake, Bake into Get), a second tap on the same spot within 0.8 s is ignored, counted from when the new button is on screen. Taps on the same button, or somewhere else, always count */
  sameSpot(act){const p=this.input.activePointer||{x:0,y:0},t=Date.now(),L=this.footTap;if(L&&L.act!==act&&t-L.t<800&&Math.abs(p.x-L.x)<this.u(40)&&Math.abs(p.y-L.y)<this.u(24))return false;const f=this.footTap={act,t,x:p.x,y:p.y};this.onceShown(()=>{f.t=Date.now()});return true}
  prodClose(){this.closeModal();/* a level gained by collecting in here shows once the panel is gone */this.time.delayedCall(250,()=>{if(!this.modal)this.checkLevel()})}
  prodTick(c,F,sig,sig0,live,re){const upd=()=>{if(this.modal!==c){ev.remove();return}const X=F();if(X.fx)X.fx();if(sig(X)!==sig0){const p=this.input.activePointer;if(!(p&&p.isDown))re();return}
      live.forEach(o=>{const s=Math.max(0,Math.ceil((o.j.e-now())/1000));o.t.setText(o.j.e<=now()?'Ready':s>=3600?fmtT(s*1000):Math.floor(s/60)+':'+String(s%60).padStart(2,'0'));if(o.fill)o.fill.width=Math.max(1,o.len*Phaser.Math.Clamp(1-(o.j.e-now())/Math.max(1,o.j.ms),0,1))})};const ev=this.time.addEvent({delay:250,loop:true,callback:upd});upd()}
  needCell(i,a,s,col,g=6){const u=v=>this.u(v),q=this.add.container(0,0),ic=this.img(0,0,'item_'+i,1);ic.x=ic.displayWidth/2;const t1=this.ntxt(ic.displayWidth+u(g),-u(9),a,14,'#493126',{ox:0}),t2=this.ntxt(t1.x,u(9),s,14,col,{ox:0});q.add([ic,t1,t2]);q.w=t1.x+Math.max(t1.width,t2.width);return q}
  collectBtn(c,y,w,D,ready,foot,re){const q=this.button(0,y,w,this.u(44),{style:'btnA',pitch:1.1,onTap:foot('collect',()=>{const p=this.ptOf(q);D.collect();this.refreshHud();this.prodPop(p,D.done);if(this.modal===c)re()})});this.payLab(q,'Collect',ready,null,w,'#4a3324',D.done.length===1?itemName(D.done[0][0]):null);c.add(q)}
  /* what was just collected floats up from the Collect button */
  prodPop(p,done){const u=v=>this.u(v),q=this.add.container(p.x,p.y).setDepth(90);let x=0;done.slice(0,4).forEach(([k,n])=>{const ic=this.img(0,0,'item_'+k,1);ic.x=x+ic.displayWidth/2;const t=this.txt(ic.x+ic.displayWidth/2+u(3),0,'+'+n,16,'#b5ec8f',{ox:0,num:true,stroke:'#3d2b2e'});q.add([ic,t]);x=t.x+t.width+u(10)});q.list.forEach(o=>o.x-=(x-u(10))/2);
    this.tweens.add({targets:q,y:p.y-u(46),duration:700,ease:'Quad.Out'});this.tweens.add({targets:q,alpha:0,delay:650,duration:300,onComplete:()=>q.destroy()})}
  openMill(){const st=G.st,m=st.mill;if(!m.built){if(st.level<MILL_UNLOCK){this.toast(`Unlocks at level ${MILL_UNLOCK}.`);return}/* the Mill is bought in Build mode like every building (Rob, Dec 15); the old build panel charged planks/nails MILL_COST no longer has */this.goBuild('mill');return}
    this.openProd(()=>{millSync();return{key:'mill',title:'Mill',icon:'b_mill',slots:millSlots(),lv:m.lv||0,up:MILL_UP[(m.lv||0)+1]?()=>this.openMillUp():null,jobs:m.q.map((e,i)=>({k:'flour',e,ms:i?millMs():m.first0||millMs()})),done:m.out>0?[['flour',m.out]]:[],
      rec:[['flour',{wheat:FLOUR_WHEAT},millMs(),FLOUR_N]],verb:'Grind',make:()=>millAdd(),started:()=>this.guideEvent('baked'),collect:()=>G.farm.collectBread(),skip:'mill',fx:()=>G.farm.millFx()}});
    this.guideEvent('openMill')}
  /* Produce Peddler shop: 3 crops, bundles of 10/25/50 (25 and 50 a bit cheaper), 100 per crop per visit */
  openPed(){gEv('ped',this);const st=G.st,p=pedSt(),u=v=>this.u(v);if(!pedHere()){this.toast('The peddler has moved on.');return}st.hints=st.hints||{};
    const w=Math.min(this.W-u(16),u(340)),rh=u(64),h=u(86)+p.items.length*rh+u(50),bw=u(58);
    this.openModal(w,h,c=>{const px=-w/2+u(38),py=-h/2+u(44);c.add(this.slice(px,py,u(54),u(54),'btn'));{const pt=this.textures.exists('portr27')&&this.textures.get('portr27').has(4);c.add(pt?this.add.image(px,py+u(1),'portr27',4).setScale((u(54)-u(8))/96):this.add.image(px,py+u(4),'ped28',4).setScale(u(46)/96))}
      c.add(this.fitW(this.txt(-w/2+u(74),-h/2+u(32),PED_NAME,17,'#4a2f22',{ox:0,bold:true}),w-u(130)));const lv=this.ntxt(-w/2+u(74),-h/2+u(56),'',12,'#6a4a3a',{ox:0});c.add(lv);
      p.items.forEach((it,i)=>{const y=-h/2+u(104)+i*rh,k=it.k,left=PED_CAP-it.n;c.add(this.slice(0,y,w-u(20),rh-u(6),'chip'));c.add(this.img(-w/2+u(32),y,'item_'+k,.6));
        const tx=-w/2+u(52),mw=(w/2-u(14)-3*(bw+u(4)))-tx;c.add(this.fitW(this.txt(tx,y-u(10),CROPS[k].name,14,'#ffffff',{ox:0,stroke:'#3d2b2e',bold:true}),mw));c.add(this.fitW(this.ntxt(tx,y+u(11),`${pedPrice(k)}g · ${left} left`,11,'#f6e7c8',{ox:0,stroke:'#3d2b2e'}),mw));
        PED_B.forEach(([n,d],j)=>{const cost=pedCost(k,n,d),bx=w/2-u(14)-bw/2-(2-j)*(bw+u(4));const b=this.button(bx,y,bw,u(44),{label:'x'+n+'\n'+cost,size:12,style:d?'btnSel':'btnG',color:'#24401a',pitch:1.1+j*.05,onTap:()=>{const r=actPedBuy(i,n,d);if(!r.ok){Snd.nope();return}save();Snd.buy();haptic(10);this.refreshHud();const m=b.getWorldTransformMatrix();this.flyItem&&this.flyItem(k,m.tx,m.ty);/* Rob (Dec 18): bought out = Pete rides off, no text (actPedBuy already sent him off) */if(r.left){this.closeModal(true);this.time.delayedCall(500,()=>{if(G.farm&&G.farm.ped)G.farm.pedLeave()});return}this.time.delayedCall(0,()=>{if(this.modal===c)this.openPed()})}});if(left<n){/* Rob (Dec 18): sold out = grey */b.bg.setTexture(this.greyKey(b.bg.texture.key));if(b.label)b.label.setColor('#3a3a3a');this.setEnabled(b,false)}else this.setEnabled(b,st.gold>=cost);c.add(b)})});
      /* Rob (Dec 20): "All done" at the bottom, away from the buy buttons; no confirmation */c.add(this.button(0,h/2-u(30),u(110),u(36),{label:'All done',size:13,style:'btn',onTap:()=>{if(!actPedDone().ok)return;save();this.closeModal(true);this.time.delayedCall(250,()=>{if(G.farm&&G.farm.ped)G.farm.pedLeave()})}}));
      const upd=()=>{if(this.modal!==c){ev.remove();return}if(!pedHere()){this.closeModal(true);return}const s=Math.max(0,Math.ceil((p.t1-now())/60000));lv.setText(`Leaves in ${s>=60?Math.floor(s/60)+'h '+(s%60)+'m':s+'m'}`)};const ev=this.time.addEvent({delay:1000,loop:true,callback:upd});upd()})}
  // Mill needs planks -> now introduce the woods (Rob: show lumberjacking right when the player needs a plank)
  woodsHint(){gStart('woods')}
  upBtn(w,h,f){const u=v=>this.u(v);return this.button(-w/2+u(30),-h/2+u(28),u(36),u(32),{icon:'icBuild',iconScale:.48,style:'btnO',onTap:()=>{this.closeModal(true);f()}})}
  upPerk(cur,nx,lab){const p=[];Object.entries(lab).forEach(([k,l])=>{if(nx[k]>cur[k])p.push(`${nx[k]} ${l}`)});if(nx.mul<cur.mul)p.push(`${Math.round((1-nx.mul/cur.mul)*100)}% faster`);return p.join(', ')}
  /* one upgrade panel for every building: Lv a -> b, what gets better, plank/nail/gold rows */
  openUp(name,lv,cur,nx,lab,done,back){const st=G.st,u=v=>this.u(v),w=Math.min(this.W-u(24),u(320)),h=u(340),perk=this.upPerk(cur,nx,lab),rows=this.costList(nx);
    this.openModal(w,h,(c)=>{c.add(this.fitW(this.txt(0,-h/2+u(26),`Upgrade ${name}`,20,'#4a2f22',{bold:true}),w-u(90)));c.add(this.ntxt(0,-h/2+u(52),`Lv ${lv+1} > Lv ${lv+2}`,16,'#7a4a2a',{}));c.add(this.fitW(this.txt(0,-h/2+u(76),perk,13,'#2f6f6a',{}),w-u(40)));
      const ok=this.costRows(c,w,-h/2+u(116),rows)&&st.level>=(nx.lvl||0);
      if(st.level<(nx.lvl||0))c.add(this.txt(0,h/2-u(76),`Needs level ${nx.lvl}`,13,'#a83a3a',{bold:true}));
      const b=this.button(0,h/2-u(34),u(140),u(44),{label:'Upgrade',style:'btnG',size:18,onTap:()=>{/* done() runs the upgrade rule (actUpgrade) and returns false when it was refused */if(done()===false)return;this.goldShown=st.gold;save();this.closeModal(true);Snd.level();haptic(15);this.refreshHud();this.toast(`${name} upgraded! ${perk[0].toUpperCase()+perk.slice(1)}.`);if(back)this.time.delayedCall(500,back)}});this.setEnabled(b,ok);c.add(b)})}
  openCoopUp(){const c=G.st.coop,lv=c.lv||0,nx=COOP_UP[lv+1];if(!nx)return;this.openUp('Coop',lv,COOP_UP[lv],nx,{hens:'hens'},()=>{if(!actUpgrade('coop').ok)return false;G.farm.buildCoop();G.farm.emSpark.explode(14,COOP_X,COOP_Y-30)},()=>this.openCoop())}
  openBarnUp(){const b=G.st.barn,lv=b.lv||0,nx=BARN_UP[lv+1];if(!nx)return;this.openUp('Barn',lv,BARN_UP[lv],nx,{cows:'cows'},()=>{if(!actUpgrade('barn').ok)return false;G.farm.buildBarn();G.farm.emSpark.explode(14,BARN_X,BARN_Y-30)},()=>this.openBarn())}
  openWsUp(o){const lv=o.lv||0,gh=o.k==='greenhouse'||o.k==='gh',T_=gh?GH_UP:WS_UP,nx=T_[lv+1];if(!nx)return;const im=(G.farm.decoObjs||[]).find(x=>x.loom===o||x.gh===o);
    this.openUp(decoOf(o.k).name,lv,T_[lv],nx,gh?{y:'per seed'}:{slots:'slots'},()=>{if(!actUpgrade('deco',o).ok)return false;if(im)G.farm.emSpark.explode(14,im.x,im.y-30)},()=>gh?this.openGreenhouse(o):this.openLoom(o))}
  openKitchUp(){const k=G.st.kitch,lv=k.lv||0,nx=KITCH_UP[lv+1];if(!nx)return;this.openUp('Kitchen',lv,KITCH_UP[lv],nx,{slots:'cooking slots'},()=>{if(!actUpgrade('kitch').ok)return false;G.farm.emSpark.explode(14,KITCH_X,KITCH_Y-40)},()=>this.openKitchen())}
  openMillUp(){const st=G.st,m=st.mill,lv=m.lv||0,nx=MILL_UP[lv+1];if(!nx)return;this.openUp('Mill',lv,MILL_UP[lv],nx,{slots:'baking slots'},()=>{if(!actUpgrade('mill').ok)return false;G.farm.emSpark.explode(14,MILL_X,MILL_Y-40)},()=>this.openMill());
    /* the woods are introduced when the player first needs planks (Rob) */
    if(st.lum.planks<nx.planks&&!st.lum.woodsHint&&!st.lum.tut&&lumOpen()){const c=this.modal;const ev=this.time.addEvent({delay:200,loop:true,callback:()=>{if(this.modal===c)return;ev.remove();if(!this.modal&&!st.lum.woodsHint){this.time.delayedCall(300,()=>this.woodsHint())}}})}}
  // ---------- mill guide (soft, never blocks other taps) ----------
  millGuide(n){const st=G.st,m=st.mill;if(n>=2&&n<=6){/* Rob: fast bakers got stale hints; skip any step whose action is already done */millSync();const busy=m.q.length>0,out=m.out>0,made=((st.stats||{}).bread||0)>0;if(n>=2&&n<=3&&(busy||out||made))n=out?5:busy?4:6;if(n===4&&out)n=5;if(n===4&&!busy&&!out)n=made?6:2;if(n===5&&!out)n=made?6:busy?4:2}m.tut=n;save();this.guideShown=n;this.pointerTarget=null;const F=G.farm;
    const site=()=>{const s=F.millSite;return s&&!this.modal?F.toScreen(MILL_X-4,MILL_Y-24):null},mill=()=>F.millBody&&!this.modal?F.toScreen(MILL_X,MILL_Y-30):null;
    if(n===1){m.tut=99;save();this.bldIntro('mill');return}
    else if(n===2){this.showTutText('Your Mill is ready!');this.pointerTarget=mill}
    else if(n===3){if(st.items.wheat<FLOUR_WHEAT){st.items.wheat=FLOUR_WHEAT;save();this.refreshHud();this.toast(`Hazel left you ${FLOUR_WHEAT} wheat.`)}this.hideTut();this.pointerTarget=()=>this.modal&&this.millBake?this.ptOf(this.millBake):null}
    else if(n===4){this.showTutText('Grinding your first flour...');this.pointerTarget=null}
    else if(n===5){this.showTutText('Flour is ready!');this.pointerTarget=mill}
    else if(n===6){/* Rob (Dec 20): the first flour runs straight into the Bakery walkthrough (no closing note here) */this.hideTut();m.tut=99;save();if(!hasBakery())this.time.delayedCall(400,()=>gStart('b_bakery'))}
    else{this.hideTut();m.tut=99;save()}}
  guideEvent(type){const m=G.st.mill,s=m.tut;if(!s||s>=99)return;
    if(s===1&&type==='openSite'){this.hideTut();this.guideShown=1}
    else if(s===2&&type==='openMill')this.millGuide(3);
    else if((s===2||s===3)&&type==='baked'){this.closeModal();this.millGuide(4)}
    else if(s>=2&&s<=5&&type==='collected')this.millGuide(6);
    else if(s===6&&type==='gotit')this.millGuide(99)}
  devMill(){const st=G.st,u=v=>this.u(v),w=Math.min(this.W-u(16),u(340)),h=Math.min(this.H-u(16),u(330));const fx=()=>{this.goldShown=st.gold;Object.values(this.basket).forEach(c=>c.shown=null);this.mats.bread.shown=null;this.refreshHud();save()};
    const items=[['+2 nails',()=>{st.nails+=2;fx()}],['+4 planks',()=>{st.lum.planks+=4;fx()}],
      ['+10 wheat',()=>{st.items.wheat+=10;fx()}],['+3 bread',()=>{st.items.bread+=3;fx()}],
      ['Carpenter now',()=>{if(st.tut<99){this.toast('Finish or skip the tutorial first.');return}if(st.level<CARP_UNLOCK){st.level=CARP_UNLOCK;st.xp=Math.max(st.xp,xpFor(CARP_UNLOCK))}st.carp.doneDay='';if(!G.farm.carp)st.carp.req=null;fx();this.closeModal()}],
      ['Unlock Mill',()=>{if(st.tut<99)this.skipTutorial();if(st.level<MILL_UNLOCK){st.level=MILL_UNLOCK;st.xp=Math.max(st.xp,xpFor(MILL_UNLOCK))}fx();G.farm.buildMill();this.closeModal()}],
      ['Build Mill free',()=>{if(st.mill.built){this.toast('The Mill is already built.');return}if(st.tut<99)this.skipTutorial();if(st.level<MILL_UNLOCK){st.level=MILL_UNLOCK;st.xp=Math.max(st.xp,xpFor(MILL_UNLOCK))}fx();this.closeModal(true);G.farm.constructMill();st.mill.tut=2;save();this.time.delayedCall(1700,()=>this.millGuide(2))}],
      ['Finish baking',()=>{const m=st.mill;m.q=m.q.map(()=>now()-1);G.farm.tick();save();this.toast('All bread is done.')}],
      ['Replay Mill guide',()=>{st.mill.tut=st.mill.built?2:0;st.carp.intro=false;save();this.closeModal()}],['Back',()=>{this.closeModal(true);this.devPanel()}]];
    this.openModal(w,h,(c)=>{c.add(this.txt(0,-h/2+u(24),'Dev: Mill + nails',20,'#4a2f22',{bold:true}));const bw=(w-u(36))/2;
      const L=this.scrollList(c,w-u(8),-h/2+u(42),h/2-u(50),Math.ceil(items.length/2)*u(42)+u(4));items.forEach(([lab,fn],i)=>{const b=this.button((i%2?1:-1)*(bw/2+u(4)),u(22)+Math.floor(i/2)*u(42),bw,u(36),{label:lab,size:13,style:lab==='Back'?'btnG':'btn',onTap:()=>fn(b)});b.tutKey='any';L.add(b)});L.refresh();
      c.add(this.txt(0,h/2-u(28),'Carpenter now also resets today\'s request.',10,'#6a4a3a',{wrap:w-u(30)}))})}
  // ---------- Blacksmith ----------
  smithHint(){const st=G.st;this.hintAt=Date.now();st.smith.intro=true;save();this.guideShown='smith';G.farm.panTo(FORGE_X-16,FORGE_Y-20,Math.max(G.farm.cameras.main.zoom,G.z0*.85),900);
    this.showTutText('Greta\'s forge: nails and better tools!');this.iconsAt(FORGE_X,FORGE_Y-62,['inails','can','scythe','dibber']);this.pointerTarget=()=>this.modal?null:G.farm.toScreen(FORGE_X,FORGE_Y-34)}
  openSmith(tab){gEv('smith',this);const st=G.st,u=v=>this.u(v),w=Math.min(this.W-u(16),u(340)),h=Math.min(this.H-u(24),u(470));if(st.level<SMITH_UNLOCK)return;shopDaily();
    if(this.guideShown==='smith'){this.hideTut();this.guideShown=null;this.pointerTarget=null}
    const lines=['Bring me planks and nails and I\'ll make your tools sing.','Sharp tools, happy farmer.','Short on nails? I forge a few every day.','An Enchanted Scythe hums when the crops are ripe!'];
    this.openModal(w,h,c=>{const port=this.portrait(-w/2+u(38),-h/2+u(56),'greta',0,u(54));c.add(port);this.tweens.add({targets:port,y:port.y-u(3),duration:500,yoyo:true,repeat:-1,ease:'Sine.InOut'});
      c.add(this.txt(-w/2+u(72),-h/2+u(28),SMITH_NAME,16,'#4a2f22',{ox:0,bold:true}));
      /* Rob (Dec 18): no flavor lines */
      const tabs=[['nails','Nails'],['tools','Tools']] /* Rob: Nails first */,tw=(w-u(28))/2;this.sTabs={};
      tabs.forEach(([k,l],i)=>{const b=this.button(-w/2+u(14)+tw*i+tw/2,-h/2+u(104),tw-u(4),u(32),{label:l,size:13,onTap:()=>this.smithTab(k)});c.add(b);this.sTabs[k]=b});
      this.sBody=this.add.container(0,0);c.add(this.sBody);this.sW=w;this.sH=h});
    this.smithTab(tab||'nails')}
  smithTab(tab){const st=G.st,u=v=>this.u(v),w=this.sW,b=this.sBody;Object.entries(this.sTabs).forEach(([k,bt])=>bt.bg.setTexture(k===tab?'btnSel':'btn'));b.removeAll(true);
    const y0=-this.sH/2+u(128),y1=this.sH/2-u(14);
    
    if(tab==='tools'){const ks=Object.keys(TOOLS_UP),step=(y1-y0-u(24))/ks.length;
      ks.forEach((k,i)=>{const y=y0+u(24)+step/2+i*step,T_=TOOLS_UP[k],lv=toolLv(k),nx=TOOL_COST[lv];b.add(this.slice(0,y,w-u(24),step-u(6),'chip'));
        const ic=lv?this.add.image(-w/2+u(36),y-u(8),'tools6',toolFrame(k)).setScale(G.P*.75/2):this.img(-w/2+u(36),y-u(8),T_.icon,.75);b.add(ic);if(lv)b.add(this.add.circle(-w/2+u(50),y+u(6),u(5),Phaser.Display.Color.HexStringToColor(TIER_COL[lv]).color).setStrokeStyle(Math.max(1,u(1)),0x3d2b2e));
        b.add(this.txt(-w/2+u(62),y-u(20),toolName(k),14,TIER_COL[lv],{ox:0,stroke:'#3d2b2e',bold:true}));
        if(!nx)b.add(this.ntxt(-w/2+u(62),y+u(2),T_.eff(T_.v[lv-1]),10,'#bff3ee',{ox:0,stroke:'#3d2b2e'}));
        if(nx){b.add(this.ntxt(-w/2+u(62),y-u(1),`${TOOL_TIERS[lv+1]}: ${T_.eff(T_.v[lv])}`,10,'#f6e7c8',{ox:0,stroke:'#3d2b2e'}));
          const cy=y+u(20);let cx=-w/2+u(62);[['coin',nx.gold,st.gold],['iplank',nx.planks,st.lum.planks],['inails',nx.nails,st.nails]].filter(x=>x[1]>0).forEach(([ik,n,hv])=>{b.add(this.img(cx+u(6),cy,ik,.3));const t=this.txt(cx+u(16),cy,String(n),10,hv>=n?'#b5ec8f':'#f6b0a2',{ox:0,stroke:'#3d2b2e',num:true});b.add(t);cx+=u(28)+t.width});
          const ok=st.gold>=nx.gold&&st.lum.planks>=nx.planks&&st.nails>=nx.nails;/* Rob (Dec 17): short on planks/nails -> Go instead of a dead button */const sh=!ok&&(st.lum.planks<nx.planks?'plank':st.nails<nx.nails?'nail':null),go=sh&&this.srcGo(sh);const ub=go?this.button(w/2-u(56),y+u(4),u(76),u(34),{label:'Go',style:'btnG',size:14,color:'#24401a',onTap:()=>this.goSrc(go)}):this.button(w/2-u(56),y+u(4),u(76),u(34),{label:'Upgrade',style:'btnG',size:13,color:'#24401a',pitch:1.15,onTap:()=>this.upgradeTool(k)});if(!go)this.setEnabled(ub,ok);b.add(ub)}
        else b.add(this.txt(w/2-u(56),y,'MAX',14,'#f5c542',{stroke:'#3d2b2e',bold:true}))})}
    else{let y=y0+u(62);const left=nailsLeft(),price=nailPrice();b.add(this.slice(0,y,w-u(24),u(70),'chip'));b.add(this.img(-w/2+u(38),y,'inails',.75));
      b.add(this.txt(-w/2+u(62),y-u(14),'Forged nail',14,'#ffffff',{ox:0,stroke:'#3d2b2e',bold:true}));b.add(this.ntxt(-w/2+u(62),y+u(8),`${left} of ${NAIL_DAY} left today`,10,'#f6e7c8',{ox:0,stroke:'#3d2b2e'}));
      const nb=this.button(w/2-u(54),y,u(84),u(34),{...(left?{label:String(price),icon:'coin',iconScale:.4}:{label:'Sold out'}),style:'btnG',size:13,color:'#24401a',pitch:1.15,onTap:()=>this.buyNailGold()});this.setEnabled(nb,left>0&&st.gold>=price);b.add(nb);
      y+=u(84);b.add(this.slice(0,y,w-u(24),u(70),'chip'));b.add(this.img(-w/2+u(38),y,'nails_bundle',.75));
      b.add(this.txt(-w/2+u(62),y-u(14),'Pouch of 5 nails',14,'#ffffff',{ox:0,stroke:'#3d2b2e',bold:true}));b.add(this.fitW(this.txt(-w/2+u(62),y+u(8),'Optional real-money pack',10,'#f6e7c8',{ox:0,stroke:'#3d2b2e'}),w-u(164)));
      b.add(this.button(w/2-u(54),y,u(84),u(34),{label:PRODUCTS.nails.price,style:'btnO',size:13,pitch:1.15,onTap:()=>this.buyStub('nails',()=>{this.refreshHud();this.toast(`+${PRODUCTS.nails.n} nails!`);this.openSmith('nails')})}));
      b.add(this.txt(0,y+u(70),'',11,'#6a4a3a',{wrap:w-u(40)}))}}
  buyNailGold(){const st=G.st;if(!actBuyNail().ok)return;this.goldShown=st.gold;save();Snd.buy();Snd.anvil();haptic(10);this.refreshHud();
    this.bump(this.mats.nail,1.3,120);G.farm.clink();this.smithTab('nails')}
  upgradeTool(k){const st=G.st,lv=toolLv(k);if(!actUpgradeTool(k).ok)return;this.goldShown=st.gold;save();
    Snd.buy();Snd.level();haptic(15);this.refreshHud();G.farm.clink();G.farm.emSpark.explode(10,FORGE_X,FORGE_Y-30);const T_=TOOLS_UP[k];this.toast(`${toolName(k)}! ${T_.eff(T_.v[lv])[0].toUpperCase()+T_.eff(T_.v[lv]).slice(1)}.`);this.smithTab('tools');this.refreshTools()}
  // ---------- Jam Kitchen ----------
  kitchHint(){this.bldIntro('kitch')}
  openCoopBuild(){const st=G.st,u=v=>this.u(v),w=Math.min(this.W-u(24),u(320)),h=u(320);
    const rows=this.costList(COOP_COST);
    this.openModal(w,h,(c)=>{c.add(this.txt(0,-h/2+u(26),'Build a Chicken Coop',20,'#4a2f22',{bold:true}));
      let ok=this.costRows(c,w,-h/2+this.u(104),rows);
      const b=this.button(0,h/2-u(34),u(140),u(44),{label:'Build',style:'btnG',size:18,pitch:1.2,onTap:()=>this.buildCoopNow()});this.setEnabled(b,ok);c.add(b)})}
  buildCoopNow(){const st=G.st,cst=COOP_COST;if(st.lum.planks<cst.planks||st.nails<cst.nails||st.gold<cst.gold)return;st.lum.planks-=cst.planks;st.nails-=cst.nails;st.gold-=cst.gold;this.goldShown=st.gold;
    this.closeModal(true);Snd.buy();haptic(15);this.refreshHud();G.farm.constructCoop();
    this.time.delayedCall(1500,()=>{this.guideShown='coop';this.showTutText('Your hens moved in!');this.pointerTarget=()=>this.modal?null:G.farm.toScreen(COOP_X,COOP_Y-20)})}
  openSheepBuy(){const st=G.st,b=st.barn,u=v=>this.u(v),w=Math.min(this.W-u(24),u(320)),h=u(320),rows=this.costList(SHEEP_COST);
    this.openModal(w,h,(c)=>{c.add(this.txt(0,-h/2+u(26),'Add 2 Sheep',20,'#4a2f22',{bold:true}));
      const ok=this.costRows(c,w,-h/2+u(108),rows);
      const bt=this.button(0,h/2-u(34),u(140),u(44),{label:'Buy',style:'btnG',size:18,onTap:()=>{const cs=SHEEP_COST;if(st.lum.planks<cs.planks||st.nails<cs.nails||st.gold<cs.gold)return;st.lum.planks-=cs.planks;st.nails-=cs.nails;st.gold-=cs.gold;b.sheep=Array(SHEEP_N).fill(0);b.wool=0;save();this.goldShown=st.gold;this.closeModal(true);Snd.buy();haptic(15);this.refreshHud();G.farm.buildBarn();this.toast('Two sheep moved in!')}});this.setEnabled(bt,ok);c.add(bt)})}
  openBarnBuild(){const st=G.st,u=v=>this.u(v),w=Math.min(this.W-u(24),u(320)),h=u(320);
    const rows=this.costList(BARN_COST);
    this.openModal(w,h,(c)=>{c.add(this.txt(0,-h/2+u(26),'Build a Dairy Barn',20,'#4a2f22',{bold:true}));
      let ok=this.costRows(c,w,-h/2+this.u(108),rows);
      const b=this.button(0,h/2-u(34),u(140),u(44),{label:'Build',style:'btnG',size:18,pitch:1.2,onTap:()=>this.buildBarnNow()});this.setEnabled(b,ok);c.add(b)})}
  buildBarnNow(){const st=G.st,cst=BARN_COST;if(st.lum.planks<cst.planks||st.nails<cst.nails||st.gold<cst.gold)return;st.lum.planks-=cst.planks;st.nails-=cst.nails;st.gold-=cst.gold;this.goldShown=st.gold;
    this.closeModal(true);Snd.buy();haptic(15);this.refreshHud();G.farm.constructBarn();
    this.time.delayedCall(1500,()=>{this.guideShown='barn';this.showTutText('Cows moved in!');this.pointerTarget=()=>this.modal?null:G.farm.toScreen(BARN_X,BARN_Y-20)})}
  openBarn(){gEv('barn',this);gEv('open_barn',this);const st=G.st,b=st.barn;if(this.guideShown==='barn'){this.hideTut();this.guideShown=null;this.pointerTarget=null}
    this.openPen(()=>{barnSync();const nx=BARN_UP[(b.lv||0)+1],pb1=1-pb('prod'),groups=[{head:`Cows, level ${(b.lv||0)+1}`,btn:nx?[nx.cows>b.cows.length?'Add cow':'Faster','btnN',()=>this.openBarnUp()]:null,pic:i=>i%2?'cowW':'cowB',dy:4,list:b.cows,need:BARN_FEED,out:'milk',ms:Math.round(MILK_MS*barnUp().mul*(1-jb('moonfin')-pb('prod')))}];
      /* Rob (Dec 17): cows and sheep each have their own section and button */if(st.level>=SHEEP_UNLOCK)groups.push(b.sheep?{head:'Sheep',pic:()=>'sheep22',dy:2,list:b.sheep,need:SHEEP_FEED,out:'wool',ms:Math.round(WOOL_MS*pb1)}:{head:'Sheep',btn:['Buy','btnP',()=>this.openSheepBuy(),SHEEP_N]});
      return{title:'Dairy Barn',icon:'b_barn',groups,done:[['milk',b.out],['wool',b.wool||0]].filter(d=>d[1]>0),feed:()=>{const n=actFeedBarn().n||0;if(n){Snd.plant(1);Snd.moo()}return n},collect:()=>G.farm.collectMilk(),fx:()=>G.farm.barnFx()}})}
  openCoop(){gEv('open_coop',this);const c=G.st.coop;if(this.guideShown==='coop'){this.hideTut();this.guideShown=null;this.pointerTarget=null}
    this.openPen(()=>{coopSync();return{title:'Chicken Coop',icon:'b_coop',groups:[{head:'Level '+((c.lv||0)+1),btn:COOP_UP[(c.lv||0)+1]?['Upgrade','btnN',()=>this.openCoopUp()]:null,pic:i=>i%2?'henB':'henW',list:c.hens,need:1,out:'egg',ms:Math.round(EGG_MS*coopUp().mul*(1-jb('moonfin')-pb('prod')))}],
      done:c.out>0?[['egg',c.out]]:[],feed:()=>{const n=actFeedCoop().n||0;if(n)Snd.plant(1);return n},collect:()=>G.farm.collectEggs(),fx:()=>G.farm.coopFx()}})}
  openKitchBuild(){const st=G.st,u=v=>this.u(v),w=Math.min(this.W-u(24),u(320)),h=u(320);if(this.guideShown==='kitch'){this.hideTut();this.guideShown=null;this.pointerTarget=null}
    const rows=this.costList(KITCH_COST);
    this.openModal(w,h,(c)=>{c.add(this.txt(0,-h/2+u(26),'Build the Jam Kitchen',20,'#4a2f22',{bold:true}));
      let ok=this.costRows(c,w,-h/2+this.u(104),rows);
      const b=this.button(0,h/2-u(34),u(140),u(44),{label:'Build',style:'btnG',size:18,pitch:1.2,onTap:()=>this.buildKitchNow()});this.setEnabled(b,ok);c.add(b)})}
  buildKitchNow(){const st=G.st,cst=KITCH_COST;if(st.lum.planks<cst.planks||st.nails<cst.nails||st.gold<cst.gold)return;st.lum.planks-=cst.planks;st.nails-=cst.nails;st.gold-=cst.gold;this.goldShown=st.gold;st.kitch.built=true;save();
    this.closeModal(true);Snd.buy();haptic(15);this.refreshHud();G.farm.constructLate(KITCH_X,KITCH_Y,()=>G.farm.kitchSpr);
    this.time.delayedCall(1500,()=>{this.guideShown='kitch';this.showTutText('Jam Kitchen ready!');this.pointerTarget=()=>this.modal?null:G.farm.toScreen(KITCH_X,KITCH_Y-24)})}
  openKitchen(){const st=G.st,k=st.kitch;if(!k.built){if(st.level<KITCH_UNLOCK){this.toast(`Unlocks at level ${KITCH_UNLOCK}.`);return}this.bldIntro('kitch',0,true);return}
    gEv('open_kitch',this);if(this.guideShown==='kitch'){this.hideTut();this.guideShown=null;this.pointerTarget=null}
    this.openProd(()=>{kitchSync();const len=r=>Math.round(RECIPES[r].ms*kitchMul()*(1-jb('moonfin')-pb('prod')));/* same length as kitchAdd gives a new batch */return{key:'kitch',title:'Jam Kitchen',icon:'b_kitch',slots:kitchSlots(),lv:k.lv||0,up:KITCH_UP[(k.lv||0)+1]?()=>this.openKitchUp():null,book:true,jobs:k.q.map(q=>({k:q.r,e:q.e,ms:len(q.r)})),
      done:RK().filter(r=>k.out[r]>0).map(r=>[r,k.out[r]]),rec:Object.keys(RECIPES).filter(kitchShown).map(r=>[r,RECIPES[r].need,len(r),1]),verb:'Cook',make:r=>actCook(r).ok,collect:()=>G.farm.collectKitch(),skip:'kitch',fx:()=>G.farm.kitchFx()}})}
  // ---------- recipe book (round 6): every recipe, what it needs, who loves it; cook from here ----------
  openRecipes(pg=0){const st=G.st,u=v=>this.u(v),per=4,pages=Math.ceil(BOOK.length/per),w=Math.min(this.W-u(16),u(344)),rh=Math.min(u(96),(this.H-u(150))/per),h=u(124)+per*rh;
    this.openModal(w,h,c=>{let dyn=null;const draw=()=>{if(dyn)dyn.destroy();dyn=this.add.container(0,0);c.add(dyn);const D=o=>{dyn.add(o);return o},known=BOOK.filter(e=>bookInfo(e).known).length;
      D(this.img(-w/2+u(30),-h/2+u(28),'recBook',.55));D(this.txt(0,-h/2+u(26),'Recipe Book',22,'#4a2f22',{bold:true}));D(this.ntxt(0,-h/2+u(50),`${known} of ${BOOK.length} recipes known`,12,'#6a4a3a',{}));
      BOOK.slice(pg*per,pg*per+per).forEach((e,i)=>{const I=bookInfo(e),y=-h/2+u(70)+(i+.5)*rh,x0=-w/2+u(66);D(this.slice(0,y,w-u(24),rh-u(8),'chip'));
        const ic=D(this.img(-w/2+u(36),y-u(4),I.known?'item_'+e.r:'recUnknown',.7));if(!I.known)ic.setAlpha(.55);
        D(this.txt(x0,y-rh/2+u(16),I.known?I.name:'???',14,'#ffffff',{ox:0,bold:true,stroke:'#3d2b2e'}));
        if(!I.known){D(this.txt(x0,y+u(2),I.hint,11,'#fff3a6',{ox:0,stroke:'#3d2b2e',wrap:w-u(100)}));return}
        D(this.fitW(this.ntxt(x0,y-rh/2+u(34),`${fmtT(I.ms)} · ${GOODS[e.r].sell}g`,11,'#f6e7c8',{ox:0,stroke:'#3d2b2e'}),w-u(170)));
        const need=D(this.add.container(x0,y+u(8)));let nx=u(8),end=0;Object.entries(I.need).forEach(([k,n])=>{const x=nx,hv=st.items[k]||0;need.add(this.img(x,0,'item_'+k,.3));const nt=this.ntxt(x+u(12),0,`${Math.min(hv,99)}/${n}`,14,hv>=n?'#b6f28a':'#ff9a8a',{ox:0,stroke:'#3d2b2e'});need.add(nt);const mk=x+u(12)+nt.getBounds().width+u(9);need.add(this.img(mk,0,hv>=n?'recOk':'recNo',.32));nx=mk+u(20);end=mk+u(8)});{/* the mark sits after the number; a long row shrinks to stay clear of the button */const mw=w-u(66)-u(80);if(end>mw)need.setScale(mw/end)}
        if(I.likes.length)D(this.txt(x0,y+rh/2-u(16),'Loved by '+I.likes.join(', '),10,'#f6c1d0',{ox:0,stroke:'#3d2b2e'}));
        const b=D(this.button(w/2-u(42),y,u(62),u(34),{label:I.full?'Full':'Cook',style:'btnG',size:14,color:'#24401a',pitch:1.2,onTap:()=>{const ok=e.b==='mill'?millAdd():e.b==='cream'?(creamObj()&&actWsMake(creamObj(),e.r).ok):e.b==='bake'?(bakeryObj()&&actWsMake(bakeryObj(),e.r).ok):actCook(e.r).ok;if(ok&&(e.b==='cream'||e.b==='bake'))G.farm.refreshHives();if(ok&&e.b==='bake'&&e.r==='bread')gEv('bakeStart',this);if(!ok){Snd.nope();return}Snd.plant(1);if(e.b==='mill')this.guideEvent('baked');this.refreshHud();if(G.farm.kitchFx)G.farm.kitchFx();this.toast(`${I.name} is cooking in the ${I.bld}!`);draw()}}));this.setEnabled(b,I.can)});
      if(pages>1){const ay=h/2-u(26);D(this.button(-u(64),ay,u(40),u(32),{label:'<',size:16,onTap:()=>{pg=(pg+pages-1)%pages;draw()}}));D(this.ntxt(0,ay,`Page ${pg+1} / ${pages}`,14,'#6a4a3a',{}));D(this.button(u(64),ay,u(40),u(32),{label:'>',size:16,onTap:()=>{pg=(pg+1)%pages;draw()}}))}};
      draw()})}
  // ---------- welcome back ----------
  /* Rob (Dec 16): welcome back = compact icon + number tiles, no sentences, one button */
  showRecap(r){if(!r||this.modal)return;const u=v=>this.u(v),w=Math.min(this.W-u(24),u(330)),N=r.rows.length,cols=Math.min(4,N),cw=Math.min(u(70),(w-u(36))/4),ch=u(62),gap=u(6),nr=Math.ceil(N/cols),h=u(150)+nr*(ch+gap);
    this.openModal(w,h,c=>{c.add(this.txt(0,-h/2+u(28),'Welcome back!',22,'#4a2f22',{bold:true}));c.add(this.ntxt(0,-h/2+u(54),'Away '+fmtT(r.away),12,'#6a4a3a'));
      r.rows.forEach((row,i)=>{const rw=Math.floor(i/cols),inRow=Math.min(cols,N-rw*cols),x=(i%cols-(inRow-1)/2)*(cw+gap),y=-h/2+u(80)+ch/2+rw*(ch+gap);c.add(this.slice(x,y,cw,ch,'chip'));c.add(this.img(x,y-u(9),row.ico,.55));
        const t=this.ntxt(x,y+u(17),String(row.n),String(row.n)==='!'?15:13,String(row.n)==='!'?'#ffe27a':'#ffffff',{stroke:'#3d2b2e'});c.add(this.fitW?this.fitW(t,cw-u(8)):t)});
      c.add(this.button(0,h/2-u(36),u(140),u(44),{label:'Let\'s go!',style:'btnG',size:17,color:'#24401a',onTap:()=>this.closeModal()}))},{lock:true,keep:true})}
  // ---------- shop: every ad and purchase lives here or on a small opt-in button ----------
  /* Shop (menu redesign): Daily boosts (opt-in ads) and Upgrades (test store). sw: redrawn in place. The tab lasts until the game is closed */
  openShop(sw){const st=G.st,u=v=>this.u(v);if(st.tut<99){this.toast('The shop opens after the tutorial.');return}shopDaily();fishDaily();lumDaily();const tab=this.shopTab||'day',own=st.shop.own,N='#493126';let c0=null;
    const re=()=>{this.refreshHud();this.closeModal(true);this.still(()=>this.openShop(true))},back=()=>{this.closeModal(true);this.openShop()},adS=ownSkip()?'Claim':'Watch ad',day=[],up=[];
    {const v=G.farm&&G.farm.vil,go=adsLeft()>0&&st.order&&v&&v.ready;day.push({ico:'ui_bonus_gold',t:'Double order gold',s:`${adsLeft()} of ${AD_ORDER_MAX} left today`,b:go?'Order':null,sty:'btnN',on:true,fn:()=>{this.closeModal(true);this.onVillagerTap()}})}
    const boost=(ico,t,cur,max,used,give,msg)=>day.push({ico,t,s:`${Math.floor(cur)}/${max} now`,b:used?'Used':cur>=max?'Full':adS,sty:'btnAd',on:!used&&cur<max,fn:()=>this.watchAd(()=>{give();save();Snd.chime();Snd.coin();this.toast(msg);if(this.modal===c0)re();else this.refreshHud()})});
    if(st.level>=FISH_UNLOCK){const f=st.fish;boost('ui_refill_fish',`Fishing stamina +${AD_STA}`,fishSta(),fishMax(),f.adUsed,()=>{fishSta();f.sta=Math.min(fishMax(),f.sta+AD_STA);f.adUsed=true},`+${AD_STA} fishing stamina!`)}
    if(st.level>=LUM_UNLOCK){const l=st.lum;boost('ui_refill_lumber',`Chopping energy +${AD_EN}`,lumEn(),EN_MAX,l.adUsed,()=>{lumEn();l.en=Math.min(EN_MAX,l.en+AD_EN);l.adUsed=true},`+${AD_EN} chopping energy!`)}
    const sell=(id,s,own,msg)=>up.push({ico:PRODUCTS[id].ico,t:id==='nails'?`Pouch of ${PRODUCTS.nails.n} nails`:PRODUCTS[id].name,s,own,b:PRODUCTS[id].price,num:true,sty:'btnA',on:true,fn:()=>this.buyStub(id,()=>{this.refreshHud();this.openShop();this.toast(msg)},back)});
    if(!own.adSkip&&!ownOff())sell('bundle','Both, for good',false,'Both upgrades are yours!');sell('adSkip','No more ads',!!own.adSkip,'Ad-skip is yours! No more ads.');sell('offline2x','Double goods while away',ownOff(),'2x Offline is yours!');
    if(st.level>=FISH_UNLOCK)sell('autoFish','Commons and rares',!!own.autoFish,'Auto-fishing unlocked!');if(st.level>=SMITH_UNLOCK)sell('nails','',false,`+${PRODUCTS.nails.n} nails!`);
    const rows=tab==='day'?day:up,RH=u(66),RG=u(6),listH=n=>n*(RH+RG)-RG;
    c0=this.openPanel({title:'Shop',icon:'icShop',bodyH:u(66)+listH(Math.max(day.length,up.length))+u(12),body:(c,b)=>{const x0=-b.w/2+u(12),x1=b.w/2-u(12),y0=b.y0+u(66),bw=u(92),L=this.panelList(c,b,y0,b.y1-u(8),listH(rows.length));
      this.tabRow(c,b,b.y0+u(34),[['day','Daily boosts'],['up','Upgrades']],tab,k=>{this.shopTab=k;this.closeModal(true);this.still(()=>this.openShop(true))});
      rows.forEach((r,i)=>{const cy=i*(RH+RG)+RH/2,tx=x0+u(56),row=this.add.container(0,cy),mw=x1-u(8)-bw-u(6)-tx;row.add([this.slice(0,0,x1-x0,RH,'card2'),this.img(x0+u(30),0,r.ico,1),this.fitW(this.ntxt(tx,r.s?-u(12):0,r.t,16,N,{ox:0}),mw)]);if(r.s)row.add(this.fitW(this.ntxt(tx,u(12),r.s,14,'#77634e',{ox:0}),mw));L.add(row);const bx=x1-u(8)-bw/2;
        if(r.own){row.add([this.img(bx,-u(8),'recOk',.4),this.txt(bx,u(15),'Owned',14,'#3d6b32')]);return}if(!r.b)return;
        const q=this.button(bx,cy,bw,u(44),{label:r.num?null:r.b,size:14,style:r.on?r.sty:'btnD',color:!r.on?'#807765':r.sty==='btnAd'?'#214b48':N,pitch:1.15,onTap:()=>{if(r.on&&this.modal===c&&this.sameSpot('shop:'+r.t))r.fn()}});if(r.num)q.add(this.txt(0,-u(1),r.b,16,'#4a3324',{num:true}));q.enabled=r.on;L.add(q)});L.refresh()}})}
  devShop(){const st=G.st,u=v=>this.u(v),w=Math.min(this.W-u(16),u(340));const lab=(n,v)=>`${n}: ${v?'ON':'OFF'}`;
    const items=[[()=>lab('Own Ad-skip',st.shop.own.adSkip),b=>{st.shop.own.adSkip=!st.shop.own.adSkip;save();b.label.setText(lab('Own Ad-skip',st.shop.own.adSkip))}],
      [()=>lab('Own 2x Offline',st.shop.own.offline2x),b=>{st.shop.own.offline2x=!st.shop.own.offline2x;save();b.label.setText(lab('Own 2x Offline',st.shop.own.offline2x))}],
      [()=>lab('Own auto-fish',st.shop.own.autoFish),b=>{st.shop.own.autoFish=!st.shop.own.autoFish;if(!ownAuto())st.fish.autoOn=false;save();b.label.setText(lab('Own auto-fish',st.shop.own.autoFish))}],
      ['New day (ads reset)',()=>{st.shop.day='';st.fish.day='';st.lum.day='';shopDaily();fishDaily();lumDaily();this.toast('Daily ad limits reset.')}],['Use all 2x ads',()=>{shopDaily();st.shop.ads=AD_ORDER_MAX;save();this.toast('No 2x order ads left today.')}],
      ['Open shop',()=>{this.closeModal(true);this.openShop()}],
      ['Unlock Blacksmith',()=>{this.closeModal(true);if(st.tut<99)this.skipTutorial();st.xp=Math.max(st.xp,xpFor(SMITH_UNLOCK));this.checkLevel()}],['+5 nails, +8 planks',()=>{st.nails+=5;st.lum.planks+=8;save();this.refreshHud();this.toast('+5 nails, +8 planks')}],
      ['Compost ready now',()=>{(st.deco||[]).forEach(o=>{if(o.k==='compost'){o.cm=COMP_NEED;o.ct=1}});save();G.farm.refreshLate2(true);this.closeModal(true)}],['Wagon: arrive now',()=>{const w=wagSt();w.cr=null;w.t=0;save();G.farm.refreshLate2(true);this.closeModal(true)}],['Peddler: arrive now',()=>{const p=pedSt();p.t1=0;p.next=1;save();this.closeModal(true)}],['Peddler: leave now',()=>{const p=pedSt();p.t1=now()-1;p.next=now()+PED_GAP[0];save();this.closeModal(true)}],['Pet: new dig spot',()=>{if(st.pet)st.pet.dig=null;save();G.farm.refreshLate2(true);this.closeModal(true)}],['Shooting star now',()=>{this.closeModal(true);this.time.delayedCall(300,()=>this.shootStar())}],
      ['Greenhouse ready now',()=>{(st.deco||[]).forEach(o=>{if(o.s)o.s.forEach(x=>{if(x)x.t=0})});save();G.farm.tick();this.closeModal(true)}],['Fish: all pond + river caught',()=>{locKs('pond').concat(locKs('river')).forEach(k=>{st.fish.log[k]=Math.max(1,st.fish.log[k]||0)});st.fish.riverOpen=1;save();this.closeModal(true)}],['Fruit trees ripe now',()=>{(st.deco||[]).forEach(o=>{if(o.k.startsWith('tree_')){o.p=now()-FT_FULL-FT_MS;o.f=0}});save();G.farm.tick();this.closeModal(true)}],['Honey ready now',()=>{(st.deco||[]).forEach(o=>{if(o.k==='beehive')o.h=HIVE_CAP});save();G.farm.refreshHives();this.closeModal(true);this.toast((st.deco||[]).some(o=>o.k==='beehive')?'Hives are full of honey.':'Place a beehive first (Build).')}],['Golden crops now',()=>{st.plots.forEach(p=>{if(p.crop){p.g=1;G.farm.refresh(p,false)}});save();this.closeModal(true);this.toast('Planted crops will ripen golden.')}],['Daily gift: new day',()=>{loginSt().last='';save();this.closeModal(true);this.refreshHud();this.toast('Daily gift ready again.')}],['Home: next tier free',()=>{this.closeModal(true);if(homeNext()){G.st.home=G.st.home||{tier:0};this.upgradeHome()}}],['Achieve +stats',()=>{this.closeModal(true);st.stats=st.stats||{};['harvest','order','ship','fish','fell','bread','egg','jar','milk'].forEach(k=>st.stats[k]=(st.stats[k]||0)+60);achCheck();save();this.refreshHud()}],['Go to town',()=>{this.closeModal(true);if(st.tut<99)this.skipTutorial();if(st.level<TOWN_UNLOCK){st.xp=Math.max(st.xp,xpFor(TOWN_UNLOCK));this.checkLevel()}this.time.delayedCall(400,()=>{this.closeModal(true);this.goTown()})}],['Town: new day',()=>{this.closeModal(true);delete st.town;save();this.toast('Town reset for today.')}],['Unlock barn',()=>{this.closeModal(true);if(st.tut<99)this.skipTutorial();st.xp=Math.max(st.xp,xpFor(BARN_UNLOCK));this.checkLevel()}],['Build barn free',()=>{this.closeModal(true);if(st.tut<99)this.skipTutorial();if(st.level<BARN_UNLOCK){st.xp=Math.max(st.xp,xpFor(BARN_UNLOCK));this.checkLevel()}if(!st.barn.built)G.farm.constructBarn()}],['Milk ready now',()=>{this.closeModal(true);const b=st.barn;b.cows=b.cows.map(()=>now()-1);save();G.farm.tick()}],['Pet: +materials',()=>{this.closeModal(true);if(st.tut<99)this.skipTutorial();if(st.level<PET_UNLOCK){st.xp=Math.max(st.xp,xpFor(PET_UNLOCK));this.checkLevel()}const p=petSt();p.mats.scale+=6;p.mats.pearl+=4;p.mats.charm+=1;save();this.refreshHud();this.toast('+6 scales, +4 pearls, +1 charm')}],['Pet: reset',()=>{this.closeModal(true);delete st.pet;save();G.farm.buildPet();this.refreshHud();this.toast('Pet reset.')}],['Time of day: cycle',()=>{this.closeModal(true);const o=[null,18,22,6.2],i=o.indexOf(st.dev.hour==null?null:st.dev.hour);st.dev.hour=o[(i+1)%4];save();G.farm.updateNight();this.toast('Time: '+(st.dev.hour==null?'real clock':st.dev.hour+':00'))}],['Festival on/off',()=>{this.closeModal(true);st.dev.fest=!st.dev.fest;save();G.farm.tick();this.refreshHud();this.toast('Festival '+(festOn()?'on':'off')+' (dev)')}],['Next season',()=>{this.closeModal(true);st.dev.season=(seasonIdx()+1)%4;save();G.farm.tick();this.toast(SEASON_NAMES[st.dev.season]+' (dev override)')}],['Weather: cycle',()=>{this.closeModal(true);const o=['rain','snow','clear',null],i=o.indexOf(st.dev.weather==null?null:st.dev.weather);st.dev.weather=o[(i+1)%4];save();G.farm.tick();this.toast('Weather: '+(st.dev.weather||'real'))}],['Real seasons',()=>{this.closeModal(true);delete st.dev.season;delete st.dev.weather;save();G.farm.tick();this.toast('Back to the real season and weather.')}],['Clear decorations',()=>{this.closeModal(true);G.st.deco=[];G.farm.buildDeco();G.farm.drawDecoGrid();save();this.toast('Decorations cleared.')}],['Friends +50 each',()=>{this.closeModal(true);if(st.tut<99)this.skipTutorial();if(st.level<FR_UNLOCK){st.xp=Math.max(st.xp,xpFor(FR_UNLOCK));this.checkLevel()}const ups=[];VILLS.filter(v=>v.lv<=st.level).forEach(v=>{for(let i=0;i<5;i++){const r=frGain(v.id,'');if(r.ups.length){ups.push([v.id,r.ups]);break}}});save();this.refreshHud();const had=ups.length,run=()=>{const x=ups.shift();if(x)this.friendUp(x[0],x[1],run)};run();if(!had)this.toast('Friendship added.')}],['Unlock coop',()=>{this.closeModal(true);if(st.tut<99)this.skipTutorial();st.xp=Math.max(st.xp,xpFor(COOP_UNLOCK));this.checkLevel()}],['Build coop free',()=>{this.closeModal(true);if(st.tut<99)this.skipTutorial();if(st.level<COOP_UNLOCK){st.xp=Math.max(st.xp,xpFor(COOP_UNLOCK));this.checkLevel()}if(!st.coop.built)G.farm.constructCoop()}],['Eggs ready now',()=>{this.closeModal(true);const c=st.coop;c.hens=c.hens.map(()=>now()-1);coopSync();G.farm.coopFx()}],
      ['Quests: finish all',()=>{this.closeModal(true);if(st.tut<99)this.skipTutorial();if(st.level<QUEST_UNLOCK){st.xp=Math.max(st.xp,xpFor(QUEST_UNLOCK));this.checkLevel()}questDaily().list.forEach(x=>x.p=x.n);save();G.farm.tick();this.toast('All quests complete.')}],['New quests',()=>{this.closeModal(true);if(G.st.quest)G.st.quest.day='';questDaily();save();G.farm.tick();this.toast('Fresh quests rolled.')}],
      ['Unlock Jam Kitchen',()=>{this.closeModal(true);if(st.tut<99)this.skipTutorial();st.xp=Math.max(st.xp,xpFor(KITCH_UNLOCK));this.checkLevel()}],['Build kitchen free',()=>{if(st.kitch.built){this.toast('Already built.');return}if(st.tut<99)this.skipTutorial();if(st.level<KITCH_UNLOCK){st.level=KITCH_UNLOCK;st.xp=Math.max(st.xp,xpFor(KITCH_UNLOCK))}st.kitch.built=true;save();this.closeModal(true);this.refreshHud();G.farm.constructLate(KITCH_X,KITCH_Y,()=>G.farm.kitchSpr)}],
      ['+9 berry, pumpkin',()=>{st.items.strawberry+=9;st.items.pumpkin+=9;Object.values(this.basket).forEach(c=>c.shown=null);save();this.refreshHud()}],['Finish cooking',()=>{st.kitch.q.forEach(e=>e.e=now()-1);G.farm.tick();save();this.toast('All jars are done.')}],
      ['Away 2 hours',()=>{const s=now();st.toff=(st.toff||0)+7200000;this.closeModal(true);G.farm.tick();const r=makeRecap(s);r?this.showRecap(r):this.toast('Nothing to report.')}],['Away 9 hours',()=>{const s=now();st.toff=(st.toff||0)+32400000;this.closeModal(true);G.farm.tick();const r=makeRecap(s);r?this.showRecap(r):this.toast('Nothing to report.')}],
      /* Phase 2A: opt-in playtest log for simulator calibration (11b_playlog.js); local only, never sent */
      [()=>lab('Playtest log',PlayLog.on),b=>{const v=!PlayLog.on;PlayLog.setOn(v);this.toast(v?'Reload the page to start recording.':'Recording stops after a reload.')}],['Playtest log: export',()=>{const r=PlayLog.download();this.toast(r==='download'?`Saved ${PlayLog.count()} events.`:r==='clipboard'?'Log copied to the clipboard.':'Export failed.')}],['Playtest log: export previous',()=>{if(!PlayLog.prevCount()){this.toast('No previous recording.');return}const r=PlayLog.download('prev');this.toast(r==='download'?`Saved ${PlayLog.prevCount()} events.`:r==='clipboard'?'Log copied to the clipboard.':'Export failed.')}],
      /* Dec 20 design review: Rob lays out the town plot footprints on the farm (tiles only) and exports them */['Layout planner',()=>{this.closeModal(true);this.layoutPlanner()}],
      ['Back',()=>{this.closeModal(true);this.devPanel()}]];
    const h=Math.min(this.H-u(16),u(110)+Math.ceil(items.length/2)*u(42));
    this.openModal(w,h,(c)=>{c.add(this.txt(0,-h/2+u(24),'Dev: shop + late game',20,'#4a2f22',{bold:true}));const bw=(w-u(36))/2;
      const L=this.scrollList(c,w-u(8),-h/2+u(42),h/2-u(50),Math.ceil(items.length/2)*u(42)+u(4));items.forEach(([lb,fn],i)=>{const b=this.button((i%2?1:-1)*(bw/2+u(4)),u(22)+Math.floor(i/2)*u(42),bw,u(36),{label:typeof lb==='function'?lb():lb,size:13,style:lb==='Back'?'btnG':'btn',onTap:()=>fn(b)});b.tutKey='any';L.add(b)});L.refresh();
      c.add(this.txt(0,h/2-u(26),'',10,'#6a4a3a',{wrap:w-u(30)}))})}
  checkLevel(){const st=G.st;if(!levelUps().length){this.refreshHud();return}this.refreshHud();G.farm.refreshSign();G.farm.buildMill();G.farm.buildLate();G.farm.buildCoop();G.farm.buildBarn();G.farm.buildPet();G.farm.buildTownSign();this.levelUp(st.level)}
  levelUp(lv){const u=v=>this.u(v),list=(UNLOCK_UI[lv]||[['coin','Bigger orders']]).filter(([k])=>ICON[k]||this.textures.exists(k)),n=list.length,cw=u(88),lbl=(x,y,s)=>this.txt(x,y,s,11,'#ffffff',{stroke:'#3d2b2e',wrap:cw-u(8)}),two=list.some(([,s])=>{const t=lbl(0,0,s),w2=t.getWrappedText().length>1;t.destroy();return w2}),ch=u(two?98:84)/* taller tiles when a label takes two lines */,cols=Math.min(3,n),rows=Math.ceil(n/cols),w=Math.min(this.W-u(24),Math.max(u(250),cols*(cw+u(8))+u(32))),h=u(166)+rows*(ch+u(8));Snd.level();haptic(20);
    /* Rob (Dec 15): sleeker level-up: big number, icon tiles with 1-2 words, no text wall */
    this.openModal(w,h,(c)=>{const bn=this.slice(0,-h/2+u(10),u(170),u(34),'btnSel');c.add(bn);c.add(this.txt(0,-h/2+u(9),'LEVEL UP',16,'#4a2f22',{bold:true}));
      const t=this.ntxt(0,-h/2+u(58),String(lv),44,'#f5c542',{stroke:'#3d2b2e'});c.add(t);this.tweens.add({targets:t,scale:1.08,duration:500,yoyo:true,repeat:-1,ease:'Sine.InOut'});
      for(let i=0;i<10;i++){const s=this.img(0,-h/2+u(58),'star',.5);c.add(s);const a=i/10*Math.PI*2;this.tweens.add({targets:s,x:Math.cos(a)*u(110),y:-h/2+u(58)+Math.sin(a)*u(40),alpha:0,scale:G.P*.3,duration:900,ease:'Quad.Out'})}
      list.forEach(([ic,lab],i)=>{const r=Math.floor(i/cols),inRow=Math.min(cols,n-r*cols),cx=(i%cols-(inRow-1)/2)*(cw+u(8)),cy=-h/2+u(98)+ch/2+r*(ch+u(8));c.add(this.slice(cx,cy,cw,ch,'chip'));const im=this.img(cx,cy-ch/2+u(30),ic,.8);c.add(im);const s0=im.scale;im.setScale(0);this.tweens.add({targets:im,scale:s0,duration:300,delay:250+i*120,ease:'Back.Out'});c.add(lbl(cx,cy-ch/2+u(two?71:68),lab))});
      const b=this.button(0,h/2-u(34),u(140),u(44),{label:'Continue',style:'btnG',size:18,onTap:()=>{this.closeModal(false,true);this.levelSeen=true;this.tutEvent('levelContinue');this.time.delayedCall(350,()=>this.levelIntro(lv))}});b.tutKey='levelContinue';c.add(b)},{lock:true,keep:true});
    this.tutEvent('levelUp')}
  onSignTap(i){const st=G.st,e=EXPANSIONS[i];if(!e)return;if(st.level<e.lvl){this.toast(`Reach level ${e.lvl} to expand here.`);return}if(st.tut<13){return}
    const u=v=>this.u(v),w=Math.min(this.W-u(24),u(320)),n=(e.c1-e.c0+1)*(e.r1-e.r0+1),crs=this.costList({gold:e.cost,planks:e.pl||0}),h=u(160)+crs.length*u(56);
    /* Rob (Dec 17): Expand uses cost rows with Go buttons when short */
    this.openModal(w,h,(c)=>{c.add(this.txt(0,-h/2+u(28),'Expand your farm',20,'#4a2f22',{bold:true}));c.add(this.txt(0,-h/2+u(60),`${n} new plots`,15,'#6a4a3a',{wrap:w-u(40)}));
      this.costRows(c,w,-h/2+u(104),crs);
      const buy=this.button(0,h/2-u(34),u(140),u(44),{label:'Buy',style:'btnG',size:18,onTap:()=>this.buyExpansion(i)});buy.tutKey='buyExp';this.setEnabled(buy,st.gold>=e.cost&&st.lum.planks>=(e.pl||0));c.add(buy)},{lock:st.tut<99});
    this.tutEvent('signTap')}
  buyExpansion(i){const st=G.st,res=actBuyExpansion(i);if(!res.ok)return;this.goldShown=st.gold;this.closeModal(true);Snd.buy();haptic(12);G.farm.expand(res);this.refreshHud();this.tutEvent('expanded')}
  confirmReset(){const u=v=>this.u(v),w=Math.min(this.W-u(24),u(290)),h=u(180);this.openModal(w,h,(c)=>{c.add(this.txt(0,-h/2+u(30),'Start over?',20,'#4a2f22',{bold:true}));c.add(this.txt(0,-u(14),'This erases your farm and replays the tutorial.',14,'#6a4a3a',{wrap:w-u(40)}));
    const y=this.button(u(56),h/2-u(34),u(100),u(44),{label:'Reset',style:'btnR',size:16,onTap:()=>{const m=G.st.music,f0=fresh();f0.music=m;/* Rob (Dec 17): fresh() lacks fields loadState() adds (barn etc.), so reload through loadState */try{localStorage.setItem(KEY,JSON.stringify(f0))}catch(e){}G.st=loadState();save();G.tool=null;G.seed='wheat';this.scene.get('farm').scene.restart();this.scene.restart()}});
    const n=this.button(-u(56),h/2-u(34),u(100),u(44),{label:'Keep',style:'btn',size:16,onTap:()=>this.closeModal()});y.tutKey=n.tutKey='any';c.add([y,n])},{lock:true})}
  showTitle(){if(G.started){this.startTut();return}const W=this.W,H=this.H,u=v=>this.u(v);const dim=this.add.rectangle(0,0,W,H,0x1e2a1a,.55).setOrigin(0).setDepth(95).setInteractive();
    const t=this.txt(W/2,H*.36,'FarmerJack',48,'#fff3a6',{bold:true,stroke:'#3d2b2e'}).setDepth(96);const s=this.txt(W/2,H*.36+u(48),'a cozy little farm',16,'#f6e7c8',{stroke:'#3d2b2e'}).setDepth(96);
    const tap=this.txt(W/2,H*.62,'Tap to start',20,'#ffffff',{stroke:'#3d2b2e',bold:true}).setDepth(96);this.tweens.add({targets:tap,alpha:.35,duration:700,yoyo:true,repeat:-1});this.tweens.add({targets:t,y:t.y-u(6),duration:1400,yoyo:true,repeat:-1,ease:'Sine.InOut'});
    this.modal=dim;dim.on('pointerdown',p=>{p.__ui=p.downTime;Snd.init();Snd.tap(1.2);G.started=true;{const r=makeRecap(G.recapSeen,G.recapPre);G.recapSeen=0;if(r)this.time.delayedCall(900,()=>this.showRecap(r))}if(G.st.music)Snd.startMusic();this.modal=null;this.tweens.add({targets:[dim,t,s,tap],alpha:0,duration:350,onComplete:()=>{[dim,t,s,tap].forEach(o=>o.destroy())}});this.time.delayedCall(250,()=>this.startTut())})}
  /* ---------- character creator (Rob, Dec 17): icons + swatches only, no labels ---------- */
  openLook(first,done){const st=G.st,L=lookSt(),u=v=>this.u(v),sc=this,v25=lookV25(this),regs=v25?['shirt','over','boots','hat','hair']:['shirt','over','hat'],RI={shirt:4,over:5,boots:6,hat:3,hair:2};
    const w=Math.min(this.W-u(16),u(344)),sw=Math.min(u(28),(w-u(76))/9),rowH=u(36),h=u(230)+(v25?u(84):0)+regs.length*rowH+u(8);const back={...L,c:{...L.c}};
    this.openModal(w,h,c=>{let y=-h/2+u(78);const pv=this.add.image(0,y,'farmer',0).setScale(u(2.4));c.add(pv);let fi=0;/* Rob (Dec 18): no auto spin; arrows turn the farmer */const spin=d=>{fi=(fi+d+4)%4;pv.setFrame([0,6,9,3][fi]*1)};[-1,1].forEach(d=>{const ab=this.button(d*u(84),y,u(40),u(40),{label:d<0?'<':'>',size:18,onTap:()=>spin(d)});ab.tutKey='any';c.add(ab)});
      y+=u(76);const gb={};['m','f'].forEach((g,i)=>{const b=this.button((i?1:-1)*u(40),y,u(64),u(40),{icon:'lk_'+g,iconScale:.75,style:L.g===g?'btnSel':'btn',onTap:()=>{L.g=g;upd()}});b.tutKey='any';gb[g]=b;c.add(b);if(!v25){b.setAlpha(g==='m'?1:.45)}});
      y+=u(46);const stv={};if(v25){[['hair',2],['hat',3]].forEach(([k,ic])=>{c.add(this.img(-w/2+u(34),y,'lk_'+k,.6));const t=this.ntxt(0,y,'',16,'#4a2f22',{});c.add(t);stv[k]=t;
          const step=d=>{if(k==='hair')L.hair=(L.hair-1+d+LOOK_HAIRS)%LOOK_HAIRS+1;else{const i=LOOK_HATS.indexOf(L.hat);L.hat=LOOK_HATS[(i+d+LOOK_HATS.length)%LOOK_HATS.length]}upd()};
          c.add(this.button(-u(60),y,u(40),u(34),{label:'<',size:16,onTap:()=>step(-1)}));c.add(this.button(u(60),y,u(40),u(34),{label:'>',size:16,onTap:()=>step(1)}));y+=u(42)})}
      const sws=[];regs.forEach(r=>{c.add(this.img(-w/2+u(30),y,'lk_'+r,.6));LOOK_PAL[r].forEach((col,j)=>{const x=-w/2+u(58)+sw/2+j*(sw+u(3)),n=parseInt(col.slice(1),16),s=this.add.rectangle(x,y,sw,sw,n).setStrokeStyle(Math.max(1,u(2)),0x3d2b2e).setInteractive();s.on('pointerdown',p=>{p.__ui=p.downTime;L.c[r]=col;Snd.tap(1.1+j*.03);upd()});sws.push([s,r,col]);c.add(s)});y+=rowH});
      const fin=()=>{L.set=1;save();this.closeModal(true);done&&done()};
      const db=this.button(-u(70),h/2-u(36),u(56),u(44),{icon:'lk_dice',iconScale:.7,onTap:()=>{if(v25){L.g=Math.random()<.5?'m':'f';L.hair=1+Math.floor(Math.random()*LOOK_HAIRS);L.hat=LOOK_HATS[Math.floor(Math.random()*LOOK_HATS.length)]}regs.forEach(r=>{const P2=LOOK_PAL[r];L.c[r]=P2[Math.floor(Math.random()*P2.length)]});Snd.select();upd()}});
      const ok=this.button(u(40),h/2-u(36),u(120),u(44),{label:'Done',style:'btnG',size:17,color:'#24401a',onTap:fin});[db,ok].forEach(b=>{b.tutKey='any';c.add(b)});
      const upd=()=>{lookApply(sc);['m','f'].forEach(g=>gb[g].bg&&gb[g].bg.setTexture(L.g===g?'btnSel':'btn'));if(stv.hair)stv.hair.setText(L.hair+'/'+LOOK_HAIRS);if(stv.hat)stv.hat.setText((LOOK_HATS.indexOf(L.hat)+1)+'/'+LOOK_HATS.length);
        sws.forEach(([s,r,col])=>{const on=L.c[r]===col;s.setStrokeStyle(Math.max(1,u(on?3:2)),on?0xffffff:0x3d2b2e);s.setScale(on?1.12:1)});save()};upd()},first?{lock:true}:{onClose:()=>{this.closeModal()}})}
  // ---------- tutorial ----------
  startTut(){const st=G.st;if(st.tut===1&&!lookSt().set){this.time.delayedCall(200,()=>this.openLook(true,()=>this.startTut()));return}if(st.tut<99){if(st.tut>=12&&st.cam===false){}this.setStep(st.tut)}else{this.hideTut()}}
  tutAllows(key){const s=G.st.tut;const map={1:['tool:dibber'],2:['seed:wheat','tool:dibber'],3:['tool:dibber','seed:wheat'],4:['tool:can'],5:['tool:can'],6:[],7:['tool:scythe'],8:['tool:scythe'],9:[],10:['give'],11:['levelContinue'],12:['tool:hand','any'],13:['any'],14:['buyExp'],15:['any']};
    return (map[s]||[]).includes(key)||key==='any'}
  toolUsable(t){const s=G.st.tut;if(s>=99)return true;return(s===3&&t==='dibber'&&G.seed==='wheat')||(s===5&&t==='can')||(s===8&&t==='scythe')}
  setStep(n){const st=G.st;if(n===4){G.tool='can';n=5}if(n===7){G.tool='scythe';n=8}st.tut=n;save();const u=v=>this.u(v);
    const steps={1:'Welcome to your farm! Tap the seed bag.',2:'Now plant your wheat seeds.',3:G.st.tutC?'Plant again! Drag across the empty plots.':'Drag across the empty plots to plant.',4:'Seeds need water. Tap the watering can.',5:'Drag over your seeds to water them.',6:'Your wheat is growing...',7:'Ready to harvest! Tap the scythe.',8:'Drag over the ripe wheat to harvest it.',9:'Someone is visiting! Tap them to see what they need.',10:'Tap Give to fill the order.',12:'Your farm is growing! Feel free to look around.',13:'Let\'s make room for more crops. Tap the sign to expand your farm.',16:'Sell your wheat in the shipping bin.',15:'You unlocked carrot seeds! Fill orders for the best pay, or sell extra crops in the shipping bin.'};
    this.pointerTarget=null;this.ghostPath=null;this.ghost.setVisible(false);if(this.ghostTw){this.ghostTw.stop();this.ghostTw=null}
    if(n===11||n===10||n===14){this.tutBox.setVisible(n!==11);}
    if(steps[n])this.showTutText(steps[n],n===12?'Got it':n===15?"Let's farm!":null);else this.hideTut();
    const tb=this.toolBtn;
    if(n===1)this.pointerTarget=()=>this.ptOf(this.bagBtn);
    if(n===2)this.pointerTarget=()=>this.modal?(this.seedPlant&&this.seedPlant.active?this.ptOf(this.seedPlant):null):this.ptOf(this.bagBtn);
    if(n===3||n===5||n===8)this.startGhost();
    if(n===4)this.pointerTarget=()=>this.ptOf(tb.can);
    if(n===7)this.pointerTarget=()=>this.ptOf(tb.scythe);
    if(n===9){if(!st.order){st.order={crop:'wheat',qty:6,gold:50,xp:40,who:'granny'};save()}if(!G.farm.vil)G.farm.spawnVillager(st.order);{const F=G.farm,v=F.vil;F.panTo((v?v.x:STOP_X)-10,(v?v.y:PATH_Y)-18,F.cameras.main.zoom,900)}this.pointerTarget=()=>{const v=G.farm.vil;return v&&v.ready?G.farm.toScreen(v.x,v.y-12):null}}
    if(n===10)this.pointerTarget=()=>this.giveBtn&&this.modal?this.ptOf(this.giveBtn):null;
    if(n===12){st.cam=true;G.tool=null;this.refreshTools();G.farm.panAmt=0;save()}
    if(n===13){G.farm.refreshSign();const e=EXPANSIONS[0];G.farm.panTo((e.c0+e.c1+1)/2*T,(e.r0+e.r1+1)/2*T,G.z0*.85,900);this.pointerTarget=()=>{const s=G.farm.sign;return s?G.farm.toScreen(s.x,s.y-14):null}}
    if(n===14)this.pointerTarget=()=>this.modal?this.ptOf(this.modal.list.find(o=>o.tutKey==='buyExp')):null;
    if(n===16){const F=G.farm;if(F.binSpr)F.panTo(F.binSpr.x,F.binSpr.y,F.cameras.main.zoom,900);this.pointerTarget=()=>this.modal?(this.binTut&&this.binTut.active?this.ptOf(this.binTut):null):(F.binSpr?F.toScreen(F.binSpr.x,F.binSpr.y-10):null)}
    if(n===15){G.seed='wheat';G.farm.panTo(CAM0.x+8,CAM0.y,G.z0*.72,1200);this.refreshHud()}
    this.refreshTools();this.refreshHud()}
  ptOf(o){if(!o)return null;const m=o.getWorldTransformMatrix();return{x:m.tx,y:m.ty-this.u(4)}}
  showTutText(s,btn){const u=v=>this.u(v),W=this.W,c=this.tutBox;c.removeAll(true);const w=Math.min(W-u(68),u(340));const t=this.txt(0,0,s,16,'#4a2f22',{wrap:w-u(36)});const h=t.height+u(28)+(btn?u(52):0);
    c.add(this.slice(0,0,w,h,'panel'));t.y=-h/2+u(14)+t.height/2;c.add(t);c.tt=t;c.base=s;
    if(btn){const b=this.button(0,h/2-u(32),u(130),u(40),{label:btn,style:'btnG',size:16,onTap:()=>{this.tutEvent('gotit');this.guideEvent('gotit')}});b.tutKey='any';c.add(b)}
    {const roomy=W/2-w/2>u(190)&&W/2+w/2<W-u(150);c.y=(roomy?u(12):u(134))+h/2;c.x=roomy?W/2:Math.min(W/2,W-u(52)-w/2)} /* never covers the right button column */ /* wide screens: sit in the gap between the HUD corners so it never covers the plots */c.setVisible(true).setScale(.9).setAlpha(0);this.tweens.add({targets:c,scale:1,alpha:1,duration:220,ease:'Back.Out'});Snd.tone({f:880,d:.12,v:.05});Snd.tone({f:1320,d:.15,v:.04,t:.06})}
  hideTut(){this.tutBox.setVisible(false);this.pointerTarget=null;this.pointer.setVisible(false);this.ghost.setVisible(false);if(this.ghostTw){this.ghostTw.stop();this.ghostTw=null}}
  startGhost(){const order=[];const ps=G.st.plots.slice(0,6);[17,18].forEach((r,ri)=>{const row=ps.filter(p=>p.r===r).sort((a,b)=>a.c-b.c);if(ri%2)row.reverse();order.push(...row)});
    this.ghostPath=order.map(p=>({x:p.c*T+8,y:p.r*T+8}));const o={t:0};this.ghost.setVisible(true);
    this.ghostTw=this.tweens.add({targets:o,t:1,duration:2600,repeat:-1,repeatDelay:500,onUpdate:()=>{const path=this.ghostPath,f=o.t*(path.length-1),i=Math.min(path.length-2,Math.floor(f)),k=f-i;const wx=path[i].x+(path[i+1].x-path[i].x)*k,wy=path[i].y+(path[i+1].y-path[i].y)*k;const s=G.farm.toScreen(wx,wy);this.ghost.setPosition(s.x,s.y);this.ghost.setAlpha(o.t<.08?o.t/.08:o.t>.92?(1-o.t)/.08:.85)}})}
  tutEvent(type,arg){const st=G.st,s=st.tut;if(s>=99)return;
    if(s===1&&type==='tool'&&arg==='dibber')this.setStep(2);
    else if(s===2&&type==='seed'&&arg==='wheat')this.setStep(3);
    else if(s===4&&type==='tool'&&arg==='can')this.setStep(5);
    else if(s===7&&type==='tool'&&arg==='scythe')this.setStep(8);
    else if((s===3||s===5||s===8)&&type==='tool'){/* re-selected */const need={3:'dibber',5:'can',8:'scythe'}[s];if(arg!==need){G.tool=need;this.refreshTools()}}
    else if(s===9&&type==='villagerTap')this.setStep(10);
    else if(s===10&&type==='later')this.setStep(9);
    else if(s===10&&type==='give'){this.hideTut();st.tut=11;save()}
    else if(s===11&&type==='levelContinue')this.setStep(12);
    else if(s===12&&type==='gotit'){if(this.tutWait)return;this.tutWait=1;this.hideTut();G.farm.panTo(CAM0.x,CAM0.y-4,G.z0*.62,1300);this.time.delayedCall(1300+1000,()=>{this.tutWait=0;if(G.st.tut===12)this.setStep(13)})} /* Rob: zoom out, pause a second, then the expand step */
    else if(s===13&&type==='signTap')this.setStep(14);
    else if(s===14&&type==='cancelExp')this.setStep(13);
    else if(s===14&&type==='expanded')this.setStep(15);
    else if(s===15&&type==='gotit'){st.tut=99;st.nextOrder=now()+12000;this.hideTut();save();this.refreshHud()}}
  tutCycle2(){const st=G.st;if(st.tut!==16)return;this.closeModal(true);this.binTut=null;st.tutC=1;st.seeds.wheat=Math.max(st.seeds.wheat||0,6)+6; /* 6 for this cycle + 6 spare after the tutorial */G.seed='wheat';G.tool='dibber';this.refreshTools();save();this.setStep(3);/* Rob: after the tutorial bin sale, frame the farm again */if(G.farm&&G.farm.openView)G.farm.openView()}
  onPlanted(){this.refreshHud();if(G.st.tut===3&&G.st.plots.slice(0,6).every(p=>p.crop)){G.tool=null;this.refreshTools();this.setStep(4)}}
  onWatered(){if(G.st.tut===5&&G.st.plots.slice(0,6).every(p=>p.w)){G.tool=null;this.refreshTools();this.setStep(6)}}
  onHarvested(){if(G.st.tut===8&&G.st.plots.slice(0,6).every(p=>!p.crop)){G.tool=null;this.refreshTools();this.time.delayedCall(700,()=>this.setStep(G.st.tutC?9:16))}} /* Rob: 1st harvest goes to the bin, 2nd to the villager */
  onVillagerArrived(){}
  quickMode(){return null;const st=G.st;if(st.tut<99||G.tool==='dibber')return null;const n=t=>st.plots.filter(p=>plotMode(p)===t).length;
    if(n('scythe'))return['scythe',n('scythe')];if(n('can'))return['can',n('can')];const e=n('dibber'),sd=G.seed;if(e&&CROPS[sd].unlock<=st.level&&((st.seeds[sd]||0)>0||st.gold>=CROPS[sd].seedCost))return['dibber',e];return null}
  /* FJ-009 (Rob): exactly what Replant will do: same order as replantAll, seeds in the bag first, then bought with gold */
  replantPlan(){const st=G.st,sd={...st.seeds},cnt={};let gold=st.gold,cost=0,n=0;if(st.tut<99)return {n,cost,cnt};
    st.plots.filter(p=>!p.crop&&!plotBlocked(p)&&p.last&&CROPS[p.last]&&CROPS[p.last].unlock<=st.level).sort((a,b)=>a.r-b.r||a.c-b.c).forEach(p=>{const k=p.last,c=CROPS[k].seedCost;if((sd[k]||0)>0)sd[k]--;else if(gold>=c){gold-=c;cost+=c}else return;n++;cnt[k]=(cnt[k]||0)+1});return {n,cost,cnt}}
  refreshQuick(){const q=this.quickMode(),b=this.quick;if(!b)return;if(G.deco){b.setVisible(false);return}if(!q){if(b.visible)b.setVisible(false);return}const [t,n]=q;
    const lab=t==='scythe'?`Harvest all`:t==='can'?`Water all`:`Plant all`;const key=t+n+G.seed;if(b.key!==key){b.key=key;b.label.setText(`${lab} ${n}`);{const k=t==='dibber'?'seed_'+G.seed:t,ic=ICON[k];if(ic)b.icon.setTexture(ic[0],ic[1]).setScale(this.crispSc(G.P*ICON_PX/64));else b.icon.setTexture(k).setScale(G.P*.7)}b.bg.setTexture(t==='scythe'?'btnSel':t==='can'?'btnT':'btnG')}
    if(!b.visible){b.setVisible(true).setScale(.7);this.tweens.add({targets:b,scale:1,duration:220,ease:'Back.Out'})}}
  doQuick(){const q=this.quickMode();if(!q)return;G.farm.doAll(q[0]);this.time.delayedCall(300,()=>this.refreshQuick())}
  onTick({ripe}){const st=G.st;/* every plot is planted: the seeds go back in the bag, so holding a plot moves it again */if(this.bagOpen&&!G.farm.dragTool&&!st.plots.some(p=>plotMode(p)==='dibber')){this.bagOpen=false;this.refreshTools()}this.refreshQuick();
    if(st.level>=FISH_UNLOCK){const full=fishSta()>=fishMax()-1e-6;if(this.fishDot.visible!==full){this.fishDot.setVisible(full);if(full&&this.fullSeen!==undefined){Snd.chime();this.tweens.add({targets:this.fishBtn,scale:1.15,duration:120,yoyo:true})}}this.fullSeen=full}
    if(st.level>=LUM_UNLOCK){const full=lumEn()>=EN_MAX-1e-6;if(this.lumDot.visible!==full){this.lumDot.setVisible(full);if(full&&this.lumSeen!==undefined){Snd.chime();this.tweens.add({targets:this.lumBtn,scale:1.15,duration:120,yoyo:true})}}this.lumSeen=full}
    if(st.tut===6){const ps=st.plots.slice(0,6);if(ps.every(p=>plotStage(p)===3))this.setStep(7);else{const left=Math.max(0,Math.ceil(Math.max(...ps.map(p=>(p.t+TUT_GROW*1000-now())/1000)))); if(this.tutBox.tt)this.tutBox.tt.setText(`Your wheat is growing... ${left}s`)}}
    if(st.tut===12&&G.farm.panAmt>40){this.setStep(13)}
    if(st.tut>=99&&!this.modal&&!this.leaving){const m=st.mill;if((m.tut===3&&!m.q.length&&!m.out)||(m.tut===1&&m.built))this.millGuide(2);else if(m.tut===3)this.millGuide(4);if(st.level>=MILL_UNLOCK&&!m.built&&m.tut===0)this.millGuide(1);else if(m.tut>0&&m.tut<99&&this.guideShown!==m.tut&&this.guideShown!=='woods')this.millGuide(m.tut);
      if(m.tut===4&&m.out>0)this.millGuide(5);if(m.tut===4&&this.tutBox.tt&&m.q.length)this.tutBox.tt.setText(`Baking your first bread... ${Math.max(0,Math.ceil((m.q[0]-now())/1000))}s`)}
    // safety: never soft-lock with no seeds, no gold, nothing growing
    if(st.tut>=99&&st.gold<2&&!Object.values(st.seeds).some(v=>v>0)&&!st.plots.some(p=>p.crop)&&Object.values(st.items).reduce((a,b)=>a+b,0)<3){st.seeds.wheat=4;save();this.refreshHud();this.toast('A kind neighbor left you 4 wheat seeds.')}
  }
  update(){this.cropTimers();this.prodLabels();this.seedChipUpd();const tg=this.pointerTarget&&this.pointerTarget();if(tg&&!this.modalBlocks()){this.pointer.setVisible(true);this.pointerBob+=.12;this.pointer.setPosition(tg.x,tg.y+this.u(10)+Math.sin(this.pointerBob)*this.u(6))}else this.pointer.setVisible(false);
    if(this.ghost.visible!==!!this.ghostTw)this.ghost.setVisible(!!this.ghostTw)}
  /* Rob (Dec 18): while drag-planting with seeds, the seed icon + count rides above the finger and counts down */
  seedChipUpd(){const F=G.farm,st=G.st,on=!!(F&&F.sys.isActive()&&F.dragTool&&F.seedChip&&(F.ctxTool||G.tool)==='dibber'&&!this.modal&&F.input.activePointer.isDown);if(!on){if(this.sChip)this.sChip.setVisible(false);return}
    const u=v=>this.u(v),k=G.seed;if(!this.sChip||!this.sChip.active||this.sChipK!==k){if(this.sChip)this.sChip.destroy();const c=this.add.container(0,0).setDepth(60);c.add(this.slice(0,0,u(76),u(36),'chip'));c.add(this.img(-u(18),0,'seed_'+k,.6));c.t=this.txt(u(14),-u(1),'0',18,'#ffffff',{stroke:'#3d2b2e',num:true});c.add(c.t);this.sChip=c;this.sChipK=k}
    const p=F.input.activePointer,n=st.seeds[k]||0,c=this.sChip;c.setPosition(Phaser.Math.Clamp(p.x,u(42),this.W-u(42)),Math.max(u(80),p.y-u(72))).setVisible(true);const s='x'+n;if(c.t.text!==s){c.t.setText(s);c.t.setColor(n>0?'#ffffff':'#ff9a8a');c.setScale(1.12);this.tweens.add({targets:c,scale:1,duration:120})}}
  modalBlocks(){return this.modal&&G.st.tut!==2&&G.st.tut!==10&&G.st.tut!==14&&G.st.tut!==16&&G.st.mill.tut!==3}
}
