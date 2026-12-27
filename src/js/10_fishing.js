const LOST='It got away! Cast again, no stamina used.';
const autoRunning=()=>!!(G.fw&&G.fw.autoRun&&G.fw.autoRun());
class FishWorld extends Phaser.Scene{
  constructor(){super('fish')}
  create(){G.fw=this;if(G.pend)G.pend.bite=null;/* a fresh pond has no line in the water */this.time.addEvent({delay:1000,loop:true,callback:()=>seaApply(this,SEA_TEX.fish)});this.time.delayedCall(0,()=>seaApply(this,SEA_TEX.fish));this.state='idle';this.moving=false;this.hold=false;this.space=false;this.timers=[];this.sag=5;this.bobOut=false;
    this.pondBase=[];this.locObjs=[];this.mapArt=null;this.flowEv=null;this.riverFlow=false;this.lakeW=false;
    this.pondGround=this.add.image(0,0,'pondGround').setOrigin(0).setDepth(-1000);this.pondBase.push(this.pondGround);
    // water: 4-frame Blender loop (~3.5 fps) with a very slow drift
    const wx=PC0*TS,wy=PR0*TS,ww=(PC1-PC0+1)*TS,wh=(PR1-PR0+1)*TS;
    this.pondWater=this.add.tileSprite(wx,wy,ww,wh,'water_0').setOrigin(0).setDepth(-990).setTileScale(.5);this.water=this.pondWater;this.pondBase.push(this.pondWater);this.wf=0;
    this.time.addEvent({delay:285,loop:true,callback:()=>{this.wf=(this.wf+1)%4;if(this.mapArt)this.mapArt.setPhase(this.wf);else this.pondWater.setTexture('water_'+this.wf)}});
    const shore=(k,c,r)=>this.pondBase.push(this.add.image(c*TS,r*TS,'shore_'+k).setOrigin(0).setScale(.5).setDepth(-980));
    for(let c=PC0+1;c<PC1;c++){shore('n',c,PR0);shore('s',c,PR1)}for(let r=PR0+1;r<PR1;r++){shore('w',PC0,r);shore('e',PC1,r)}
    shore('nw',PC0,PR0);shore('ne',PC1,PR0);shore('sw',PC0,PR1);shore('se',PC1,PR1);
    // Location is applied by enter() after the shared dock and vendor are constructed.
    if(0)FLILY.forEach(([k,c,r])=>{const s=this.add.image(c*TS+8,r*TS+8,'flily',k==='lily_pad'?0:1).setScale(.5).setDepth(-975);this.tweens.add({targets:s,angle:{from:-5,to:5},duration:2200+Math.random()*1400,yoyo:true,repeat:-1,ease:'Sine.InOut',delay:Math.random()*1500})});
    const PI={reeds:0,reeds_small:1,pond_rock:2,lily_pad_flower:3};
    if(0)FPROPS.forEach(([k,c,r])=>{const s=this.add.image(c*TS+8,(r+1)*TS,'fprops',PI[k]).setScale(.5).setOrigin(.5,1).setDepth(k==='lily_pad_flower'?-974:(r+1)*TS);
      if(k.startsWith('reeds'))this.tweens.add({targets:s,angle:{from:-3,to:3},duration:1700+Math.random()*900,yoyo:true,repeat:-1,ease:'Sine.InOut',delay:Math.random()*1500})});
    FDECOR.forEach(d=>{const s=this.add.image(d.x,d.y,d.k).setOrigin(.5,1).setDepth(d.y);this.pondBase.push(s);castShade(this,s,d.k.startsWith('tree')?{grow:[5,2]}:{});if(d.k.startsWith('tree'))this.tweens.add({targets:s,scaleX:{from:1,to:1.03},duration:2200+Math.random()*1500,yoyo:true,repeat:-1,ease:'Sine.InOut',delay:Math.random()*2000})});
    for(let i=0;i<10;i++){const m=this.add.image(Math.random()*PW,40+Math.random()*(PH-40),'px').setDepth(9000).setTint(0xfff3a6).setAlpha(0);this.tweens.add({targets:m,alpha:{from:0,to:.8},y:'-=10',x:'+='+(Math.random()*10-5),duration:2600,yoyo:true,repeat:-1,delay:Math.random()*4000})}
    // dock (walkable middle of each 32x64 frame sits on row DR)
    this.dockPieces=[];for(let c=DC0;c<=DC1;c++)this.dockPieces.push(this.add.image(c*TS,DR*TS-8,'fdock',c===DC0?0:c===DC1?2:1).setOrigin(0).setScale(.5).setDepth(DR*TS-20));
    // farmer (96x80 frame, body cell x32..64, feet at native y64)
    this.add.ellipse(PLX,FEET,11,3,0x000000,.22).setDepth(DR*TS-10);
    this.pl=this.add.image(PLX-24,FEET-32,'ffarmer',FF.idle).setOrigin(0).setScale(.5).setDepth(FEET);this.pose='idle';
    // Fish Monger: stall back, Gus, stall front
    this.mg=traderStand(this,'gus',SX,SY).npc;
    this.mBub=this.add.container(SX+15,SY-42).setDepth(9000);this.mBub.add(this.add.image(0,0,'bubble0').setOrigin(.5,1));this.mBub.add(this.add.image(0,-7.5,'token').setScale(.27));
    this.tweens.add({targets:this.mBub,y:SY-44,duration:700,yoyo:true,repeat:-1,ease:'Sine.InOut'});
    const z=this.add.zone(SX,SY-26,48,64).setInteractive();z.on('pointerdown',p=>{p.__ui=p.downTime;
      this.tapMonger()});
    // line, bobber, fx
    this.g=this.add.graphics().setDepth(FEET+2);
    this.bob=this.add.image(0,0,'fbob',0).setScale(.5).setVisible(false);
    /* the dock's prop stands behind the farmer, on the planks */this.prop=this.add.image(PLX-34,DR*TS+11,'dock60',0).setOrigin(.5,44/48/* its feet */).setScale(.5).setDepth(DR*TS+1);
    this.sh=this.add.image(0,0,'fshadow').setAlpha(0).setVisible(false).setDepth(-955);
    this.excl=this.add.image(PLX,FEET-26,'bubble').setOrigin(.5,1).setDepth(9000).setVisible(false);
    this.held=this.add.image(PLX,FEET-30,'fish_minnow').setDepth(801).setVisible(false).setScale(.45);
    this.emSplash=this.add.particles(0,0,'pSplash',{speed:{min:20,max:55},angle:{min:215,max:325},gravityY:170,lifespan:450,emitting:false}).setDepth(850);
    this.emSpark=this.add.particles(0,0,'pSpark',{speed:{min:10,max:40},lifespan:650,scale:{start:1,end:0},emitting:false}).setDepth(851);
    this.cameras.main.setBounds(0,0,PW,PH);this.fit();
    // input: tap the water (or Cast) to cast; hold anywhere (or Space) to reel
    this.input.on('pointerdown',(p,over)=>{if(p.__ui===p.downTime)return;const fu=G.fui;if(!fu||fu.modal||fu.blocking)return;if(over&&over.length)return;const wp=p.positionToCamera(this.cameras.main);if(Math.abs(wp.x-SX)<26&&wp.y>SY-60&&wp.y<SY+6){this.tapMonger();return}this.hold=true;if(this.state==='idle')this.tryCast()});
    const up=()=>{this.hold=false};this.input.on('pointerup',up);this.input.on('pointerupoutside',up);window.addEventListener('blur',()=>{this.hold=false;this.space=false});
    const kb=this.input.keyboard;if(kb){kb.addCapture('SPACE');kb.on('keydown-SPACE',e=>{if(e.repeat)return;this.space=true;const fu=G.fui;if(this.state==='idle'&&fu&&!fu.modal&&!fu.blocking)this.tryCast()});kb.on('keyup-SPACE',()=>{this.space=false})}
    this.time.addEvent({delay:6500,loop:true,callback:()=>{if(Math.random()<.55)Snd.chirp()}});
    this.time.addEvent({delay:190,loop:true,callback:()=>{if(this.state==='reel')this.setPose(this.pose==='reel1'?'reel2':'reel1')}});
    this.events.on('wake',this.enter,this);this.events.once('shutdown',()=>{this.events.off('wake',this.enter,this);if(this.mapArt){this.mapArt.destroy();this.mapArt=null;}});this.enter();
  }
  applyLoc(first){
    if(this.mapArt){this.mapArt.destroy();this.mapArt=null}
    (this.locObjs||[]).forEach(o=>o.destroy());this.locObjs=[];
    const O=o=>{this.locObjs.push(o);return o},loc=fishLoc(),river=loc==='river',lake=loc==='lake',unique=river||lake,nl=nightLevel();
    this.riverFlow=river;this.lakeW=lake;
    this.pondBase.forEach(o=>o.setVisible(!unique));
    this.water=this.pondWater;
    this.glowA=nl.d/NIGHT_A;if(nl.d>0)O(this.add.rectangle(0,0,PW,PH,0x1a2550,nl.d).setOrigin(0).setDepth(8500));
    this.dockPieces.forEach((o,i)=>o.setTexture(FarmerJackFishingMaps.dockKey(loc),i===0?0:i===this.dockPieces.length-1?2:1));
    if(unique){
      this.mapArt=FarmerJackFishingMaps.mount(this,loc,{phase:this.wf,morning:isMorn(),night:isNight()});this.water=this.mapArt.water;
    }else{
      this.pondGround.setTint(0xffffff);this.pondWater.setTint(0xffffff).setTexture('water_'+(this.wf||0));
      const PI={reeds:0,reeds_small:1,pond_rock:2,lily_pad_flower:3};
      FLILY.forEach(([k,c,r])=>{const s=O(this.add.image(c*TS+8,r*TS+8,'flily',k==='lily_pad'?0:1).setScale(.5).setDepth(-975));this.tweens.add({targets:s,angle:{from:-5,to:5},duration:2200+Math.random()*1400,yoyo:true,repeat:-1,ease:'Sine.InOut',delay:Math.random()*1500})});
      FPROPS.forEach(([k,c,r])=>{const s=O(this.add.image(c*TS+8,(r+1)*TS,'fprops',PI[k]).setScale(.5).setOrigin(.5,1).setDepth(k==='lily_pad_flower'?-974:(r+1)*TS));if(k.startsWith('reeds'))this.tweens.add({targets:s,angle:{from:-3,to:3},duration:1700+Math.random()*900,yoyo:true,repeat:-1,ease:'Sine.InOut',delay:Math.random()*1500})});
    }
    if(!this.flowEv)this.flowEv=this.time.addEvent({delay:50,loop:true,callback:()=>{if(this.riverFlow&&this.water)this.water.tilePositionX-=.5}});
    seaApply(this,SEA_TEX.fish);
  }
  /* Rob (Dec 21): coming to the water never starts auto-fishing; it runs once the player taps Auto or casts */
  autoRun(){return !!(this.autoGo&&G.st.fish.autoOn&&ownAuto('autoFish'))}
  enter(){this.autoGo=false;if(G.fishDirty){G.fishDirty=false;this.cameras.main.setSize(this.scale.width,this.scale.height);this.fit()}this.cameras.main.fadeIn(320,30,20,20);Snd.setTrack('farm');Snd.startAmb();if(this.water)this.applyLoc();this.tackle();this.hold=false;this.space=false;if(this.state==='idle')this.setPose('idle')}
  fit(){const S=G.S,W=this.scale.width,H=this.scale.height,top=100*S,bot=112*S,ah=Math.max(120,H-top-bot);const z=Math.max(1.2,Math.min(W/160,ah/150));const c=this.cameras.main;c.setZoom(z);c.centerOn(FOCUS_X,FOCUS_Y-(top-bot)/2/z)}
  setPose(k){this.pose=k;this.pl.setFrame(FF[k])}
  /* the Tackle Box looks worn now; the rod is painted into the farmer's own sheet */
  tackle(){const b=tackleOn('bob'),d=tackleOn('dock');this.bob.setTexture(b||'fbob',this.bob.frame.name);this.prop.setVisible(!!d);if(d)this.prop.setFrame(TACKLE[d].f);lookPaint(this,'ffarmer')}
  holding(){return this.hold||this.space}
  tip(){const t=FTIP[FF[this.pose]]||FTIP[0];return{x:this.pl.x+t[0]*.5,y:this.pl.y+t[1]*.5}}
  later(ms,fn){const e=this.time.delayedCall(ms,fn);this.timers.push(e);return e}
  clearTimers(){this.timers.forEach(e=>e.remove(false));this.timers=[]}
  tapMonger(){const fu=G.fui;if(!fu||fu.modal||fu.blocking)return;this.tweens.add({targets:this.mg,scaleY:.43,scaleX:.55,duration:70,yoyo:true});Snd.tap(.9);haptic();fu.whenIdle(()=>fu.openMonger())}
  tryCast(auto){if(this.state!=='idle')return false;const fu=G.fui,res=actCast();if(!res.ok){Snd.nope();fu.noStamina();return false}if(!auto)this.autoGo=true;
    /* Rob (Dec 16): a fish that got away bites again on the next cast; Rob (Dec 18): the 'Whoa!' moment only the first time (actCast) */this.cur=res.cur;save();fu.refresh();/* the energy of the last cast came back, this one takes it again: the old message would look wrong beside the counter */if(fu.toastC&&fu.toastC.active&&fu.toastC.msg===LOST)fu.toastC.destroy();if(res.tut1){save();fu.hint(null)}
    this.state='cast';Snd.cast();haptic(6);this.setPose('cast1');const tx=PLX+36+Math.random()*62,ty=FEET-38+Math.random()*58;
    this.later(170,()=>{this.setPose('cast2');const tp=this.tip(),sx=tp.x,sy=tp.y,o={t:0};this.bob.setFrame(0).setPosition(sx,sy).setVisible(true).setDepth(700);this.bobOut=true;Snd.reelOut();
      this.later(260,()=>{if(this.state==='cast'||this.state==='wait')this.setPose('idle')});
      this.tweens.add({targets:o,t:1,duration:650,onUpdate:()=>{const t=o.t;this.bob.x=sx+(tx-sx)*t;this.bob.y=sy+(ty-sy)*t-Math.sin(t*Math.PI)*30},onComplete:()=>this.land()})});
    return true}
  land(){const b=this.bob;this.bx0=b.x;this.by0=b.y;b.setDepth(-950);Snd.plop();this.ring(b.x,b.y+2);this.emSplash.explode(6,b.x,b.y);this.state='wait';this.setPose('idle');
    this.bobTw=this.time.addEvent({delay:520,loop:true,callback:()=>{if(this.state==='wait')b.setFrame(b.frame.name==0?1:0)}});
    this.sh.setScale([.8,1,1.3,1.7][this.cur.r]).setPosition(b.x+(Math.random()<.5?-1:1)*(18+Math.random()*12),b.y+(Math.random()*14-4)).setAlpha(0).setVisible(true);this.tweens.add({targets:this.sh,alpha:.3,duration:1200});
    const f=G.st.fish,wait=f.biteNow?400:2000+Math.random()*3000;f.biteNow=false;
    const nn=1+(Math.random()<.5?1:0);for(let i=0;i<nn;i++)this.later(wait*(.45+i*.25),()=>this.nibble());
    this.later(wait,()=>this.bite())}
  stopBob(){if(this.bobTw){this.bobTw.remove(false);this.bobTw=null}}
  biteNow(){if(this.state!=='wait')return;this.clearTimers();this.bite()}
  nibble(){if(this.state!=='wait')return;const b=this.bob;b.setFrame(1);this.tweens.add({targets:b,y:'+=1.5',duration:80,yoyo:true});this.ring(b.x,b.y+2,.6);Snd.nibble();haptic(3)}
  bite(){if(this.state!=='wait')return;this.state='bite';const b=this.bob;this.stopBob();b.setFrame(2).setY(this.by0);this.tweens.add({targets:b,y:this.by0+2,duration:90,ease:'Quad.Out'});
    this.ring(b.x,b.y+2,1.3);this.emSplash.explode(8,b.x,b.y);Snd.bite();haptic(18);
    this.excl.setVisible(true).setScale(0);this.tweens.add({targets:this.excl,scale:1,duration:220,ease:'Back.Out'});
    this.later(480,()=>{this.excl.setVisible(false);this.state='reel';this.setPose('reel1');G.fui.startReel(this.cur)})}
  ring(x,y,s=1){const r=this.add.image(x,y,'ring').setDepth(-951).setScale(.5*s).setAlpha(.9);this.tweens.add({targets:r,scale:2*s,alpha:0,duration:900,ease:'Quad.Out',onComplete:()=>r.destroy()})}
  landFish(sp,done){this.state='land';const b=this.bob;this.emSplash.explode(12,b.x,b.y);this.ring(b.x,b.y+2,1.4);this.sh.setVisible(false);b.setVisible(false);this.bobOut=false;
    const fi=this.held.setTexture('fish_'+sp).setPosition(b.x,b.y).setVisible(true).setAlpha(1).setScale(.35).setAngle(0),sx=b.x,sy=b.y,tx=PLX,ty=FEET-31,o={t:0};
    this.tweens.add({targets:o,t:1,duration:620,ease:'Sine.InOut',onUpdate:()=>{fi.x=sx+(tx-sx)*o.t;fi.y=sy+(ty-sy)*o.t-Math.sin(o.t*Math.PI)*26;fi.angle=-o.t*360},
      onComplete:()=>{fi.angle=0;fi.setScale(.45);this.setPose('catch');this.emSpark.explode(8,tx,ty);this.tweens.add({targets:fi,y:ty-2,duration:400,yoyo:true,repeat:-1,ease:'Sine.InOut'});this.later(380,done)}})}
  afterCatch(){this.tweens.killTweensOf(this.held);this.tweens.add({targets:this.held,alpha:0,duration:250,onComplete:()=>this.held.setVisible(false).setAlpha(1)});this.setPose('idle');this.state='idle'}
  escape(){const b=this.bob;this.emSplash.explode(10,b.x,b.y);this.ring(b.x,b.y+2,1.2);this.tweens.add({targets:this.sh,x:this.sh.x+(Math.random()<.5?-40:40),y:this.sh.y-10,alpha:0,duration:600,onComplete:()=>this.sh.setVisible(false)});this.state='land';this.setPose('idle');this.reelIn(()=>{this.state='idle'})}
  reelIn(done){const b=this.bob;this.stopBob();b.setFrame(0);const tp=this.tip();b.setDepth(700);Snd.reelOut();this.tweens.add({targets:b,x:tp.x,y:tp.y+3,duration:420,ease:'Quad.In',onComplete:()=>{b.setVisible(false);this.bobOut=false;done&&done()}})}
  cancel(){if(this.state!=='wait')return;this.clearTimers();actCancelCast();save();this.tweens.add({targets:this.sh,alpha:0,duration:200});this.state='idle';this.reelIn()}
  update(t,dt){const s=Math.min(.05,dt/1000);this.water.tilePositionX+=dt*.0025;this.water.tilePositionY+=dt*.0008;
    if(this.state==='reel'){this.bob.x=this.bx0+Math.sin(t*.011)*2.2+Math.sin(t*.027);this.bob.y=this.by0+1+Math.sin(t*.017)*.8;
      this.sag+=(0-this.sag)*Math.min(1,s*6);if(Math.random()<s*1.6)this.emSplash.explode(2,this.bob.x,this.bob.y);this.sh.setPosition(this.bob.x+Math.sin(t*.02)*2,this.bob.y+3)}
    else{this.sag+=(5-this.sag)*Math.min(1,s*3);if(this.state==='wait'&&this.sh.visible){this.sh.x+=(this.bob.x-this.sh.x)*s*.45+Math.sin(t*.002)*.05;this.sh.y+=(this.bob.y+3-this.sh.y)*s*.45}}
    this.drawLine();
    const st=G.st,f=st.fish,fu=G.fui;
    if(!fu)return;const busy=this.state!=='idle'||!!fu.chestNext||!!fu.modal||this.moving;fu.runFree(busy);
    /* Rob (Dec 27): no pause, it casts the moment a tap would count; a chest on the way opens first */
    if(!busy&&this.autoRun()&&!fu.modal&&!fu.blocking&&!this.moving){if(fishSta()>=STA_COST)this.tryCast(true);else{f.autoOn=false;save();fu.toast('Auto-fishing paused: out of stamina.');fu.refresh()}}}
  drawLine(){const g=this.g;g.clear();if(!(this.bob.visible&&this.bobOut)||this.pose==='catch')return;const tp=this.tip(),bx=this.bob.x,by=this.bob.y-2;g.lineStyle(.5,0xfffaf0,.85);
    new Phaser.Curves.QuadraticBezier(new Phaser.Math.Vector2(tp.x,tp.y),new Phaser.Math.Vector2((tp.x+bx)/2,Math.max(tp.y,by)+this.sag),new Phaser.Math.Vector2(bx,by)).draw(g,18)}
}

/* ================= FISHING: HUD, REEL MINIGAME, FISH MONGER ================= */
/* rarity colours dark enough to read on the light menu cards */
const RAR_INK=['#38642e','#2b5f86','#6d3f9c','#8a5a0c'];
class FishUI extends BaseUI{
  constructor(){super('fishui')}
  create(){this.cameras.main.setRoundPixels(true); /* Rob: crisper menus */G.fui=this;this.modal=null;this.blocking=false;this.reeling=false;const W=this.scale.width,H=this.scale.height,u=v=>this.u(v),st=G.st,f=st.fish;this.W=W;this.H=H;
    this.input.on('pointerup',()=>{if(this.pressed)this.release(this.pressed,false)});
    // top bar
    this.backBtn=this.button(u(44),u(34),u(78),u(44),{label:'Farm',icon:'arrowL',iconScale:.55,size:14,onTap:()=>this.leave()});
    const bx=u(86),bw=Math.max(u(110),Math.min(u(150),W-u(86)-u(148)));this.staW=bw-u(32);this.staX=bx+u(26);
    this.staBg=this.slice(bx+bw/2,u(24),bw,u(26),'bar');this.img(bx+u(12),u(24),'hookIc',.55);
    this.staFill=this.add.rectangle(this.staX,u(24),this.staW,u(12),0x5fa8d8).setOrigin(0,.5);this.staHi=this.add.rectangle(this.staX,u(20),this.staW,u(3),0xb6e3f7).setOrigin(0,.5);
    this.staTxt=this.txt(this.staX+this.staW/2,u(25),'',11,'#ffffff',{stroke:'#3d2b2e',num:true});
    this.staSub=this.ntxt(bx+u(4),u(46),'',11,'#ffffff',{ox:0,stroke:'#3d2b2e'});
    this.tokChip=this.slice(W-u(96),u(34),u(84),u(34),'chip');this.tokIc=this.img(W-u(122),u(34),'token',.5);this.tokIc.base=this.tokIc.scaleX;this.tokTxt=this.txt(W-u(108),u(33),'0',17,'#bff3ee',{ox:0,stroke:'#3d2b2e',bold:true});this.gainWatch([[0,()=>G.st.fish.tok,W-u(90),u(56),'#bff3ee']]);
    this.musBtn=this.button(W-u(26),u(34),u(40),u(40),{icon:'gear',style:'btn',iconScale:.75,onTap:()=>this.openSettings()});
    // row 2: bucket, bait, refill ad (only when out of stamina), dev
    this.bag=this.add.container(u(10),u(84));this.bag.add(this.slice(u(30),0,u(60),u(30),'chip'));this.bag.add(this.img(u(16),0,'fish_perch',.6));this.bagTxt=this.txt(u(32),-u(1),'0',13,'#ffffff',{ox:0,stroke:'#3d2b2e',bold:true});this.bag.add(this.bagTxt);
    this.baitC=this.add.container(u(74),u(84));this.baitC.add(this.slice(u(24),0,u(48),u(30),'chip'));this.baitC.add(this.img(u(13),0,'bait',.55));this.baitTxt=this.txt(u(26),-u(1),'0',13,'#ffffff',{ox:0,stroke:'#3d2b2e',bold:true});this.baitC.add(this.baitTxt);
    this.adBtn=this.button(Math.max(u(176),bx+bw-u(44)),u(84),u(88),u(30),{label:'+30',icon:'tv',iconScale:.5,size:13,style:'btnSel',onTap:()=>this.adRefill()});
    /*@dev*/if(DEV_BUILD)this.devBtn=this.button(W-u(114),u(80),u(44),u(44),{label:'DEV',style:'btnR',size:11,onTap:()=>this.devPanel()});/*@/dev*/
    this.colBtn=this.button(this.W-u(76),u(124),u(132),u(34),{label:' ',icon:'icBook',iconScale:.5,size:15,onTap:()=>this.whenIdle(()=>{this.logLoc=fishLoc();this.openMonger('log')})});this.colDot=this.add.circle(this.W-u(16),u(110),u(6),0xe8524a).setStrokeStyle(u(1.5),0xffffff).setDepth(5).setVisible(false);this.locBtn=this.button(this.W-u(76),u(162),u(132),u(30),{label:' ',size:12,onTap:()=>this.whenIdle(()=>this.travel())});
    // bottom bar
    this.castBtn=this.button(...this.mainBox(),{label:'Cast',style:'btnG',size:20,color:'#24401a',pitch:1.1,onTap:()=>G.fw.tryCast()});
    this.shopBtn=this.button(u(52),H-u(52),u(88),u(56),{label:'Shop',icon:'token',iconScale:.6,size:15,style:'btnT',color:'#173c3a',onTap:()=>this.whenIdle(()=>this.openMonger())});
    this.autoBtn=this.autoButton('autoFish',autoRunning,()=>this.fishAuto());
    // reel minigame
    const bh=this.bh=Math.max(u(140),Math.min(u(230),H-u(270))),rx=Math.min(W/2+u(118),W-u(46)),ry=H/2-u(6);
    this.reel=this.add.container(rx,ry).setDepth(40).setVisible(false);const ri=this.reelInner=this.add.container(0,0);this.reel.add(ri);
    ri.add(this.slice(0,0,u(74),bh+u(28),'panel'));
    ri.add(this.add.rectangle(-u(10),0,u(34),bh,0x2f5f8f).setStrokeStyle(Math.max(1,u(2)),0x3d2b2e));
    for(let i=1;i<6;i++)ri.add(this.add.rectangle(-u(10),-bh/2+bh*i/6,u(32),Math.max(1,u(1)),0x3f7fb8));
    this.zone=this.add.rectangle(-u(10),bh/2,u(30),bh*.3,0x8fdc5f,.9).setOrigin(.5,1).setStrokeStyle(Math.max(1,u(2)),0xd9f7b0);ri.add(this.zone);
    this.fishI=this.add.image(-u(10),0,'fish_perch').setScale(G.P*.3).setTintFill(0x1d2a3a);ri.add(this.fishI);
    ri.add(this.add.rectangle(u(21),0,u(10),bh,0x3d2b2e));this.meter=this.add.rectangle(u(21),bh/2,u(6),1,0x8fdc5f).setOrigin(.5,1);ri.add(this.meter);
    this.reelHint=this.txt(0,bh/2+u(30),'Hold to reel',12,'#ffffff',{stroke:'#3d2b2e',bold:true});ri.add(this.reelHint);
    // tutorial hand
    this.hand=this.img(0,0,'hand',1).setVisible(false).setDepth(60).setOrigin(.4,0);this.handBob=0;
    this.events.on('wake',this.onWake,this);this.events.once('shutdown',()=>this.events.off('wake',this.onWake,this));
    this.enter();
    // resume after a resize restart
    const fw=G.fw;if(fw&&fw.state==='reel')this.startReel(fw.cur);else if(fw&&fw.state==='land'&&fw.held.visible)this.showCatch(fw.cur,false);
  }
  onWake(){if(G.fuiDirty){G.fuiDirty=false;this.scene.restart();return}this.cameras.main.fadeIn(320,30,20,20);this.enter()}
  enter(){const f=G.st.fish;fishDaily();this.tokShown=f.tok;this.refresh();gEv('fishIn',this);UI.prototype.buildWeather.call(this);
    if(f.tut===0)this.hint('Cast out your line!',()=>this.ptOf(this.castBtn));else if(f.tut===2)this.hint('Sell your fish to Gus!',()=>this.ptOf(this.shopBtn));else this.hint(null);
    /* Rob (Dec 18): no timed Gus hint; it shows when you next come to the pond */}
  refresh(){const st=G.st,f=st.fish,sta=fishSta(),mx=fishMax();if(this.locBtn&&!f.lakeSeen&&lakeOpen()){f.lakeSeen=1;save();this.toast('Misty Lake is open!')}if(this.locBtn){const ro=riverOpen();this.locBtn.setVisible(ro);{const nx=nextLoc(fishLoc());this.locBtn.label.setText(nx==='pond'?'< Lily Pond':FLOC[nx].name+' >')}}if(this.colBtn){const L=fishLoc();this.colBtn.setVisible(f.tut>1||riverOpen());this.colBtn.label.setText(`${locGot(L)}/${locKs(L).length}`);this.colDot.setVisible(this.colBtn.visible&&jAny())}{const u=v=>this.u(v),cv=this.colBtn&&this.colBtn.visible,lv=this.locBtn&&this.locBtn.visible;this.screenPods(cv||lv?[[this.W-u(148),u(104),this.W-u(4),lv?u(180):u(144)]] /* Rob: one journal button (count + claim dot), travel only when another spot is open */:[],u(this.baitC&&this.baitC.visible?128:80))}
    this.staFill.width=Math.max(0,this.staW*Math.min(1,sta/mx));this.staHi.width=this.staFill.width;this.staTxt.setText(`${Math.floor(sta)}/${mx}`);
    this.setSub(this.staSub,sta>=mx?'Stamina full!':sta<STA_COST?'Next in '+fmtT((STA_COST-sta)*staMs()):'Full in '+fmtT((mx-sta)*staMs()),this.tokChip);
    if(this.tokShown==null||this.tokShown>f.tok)this.tokShown=f.tok;this.tokTxt.setText(String(this.tokShown));
    this.bagTxt.setText(String(Object.values(f.bag).reduce((a,b)=>a+b,0)));this.baitC.setVisible(f.bait>0);this.baitTxt.setText(String(f.bait));
    this.adBtn.setVisible(adsOn()&&sta<STA_COST&&!f.adUsed);
    const s=G.fw?G.fw.state:'idle';this.castBtn.setVisible(s==='idle'||s==='cast'||s==='wait');this.castBtn.label.setText(s==='idle'?'Cast':'Waiting...');this.castBtn.setAlpha(s==='idle'&&sta>=STA_COST?1:.55);
    this.autoBtn.look()}
  update(t,dt){this.rt=(this.rt||0)+dt;if(this.rt>500){this.rt=0;this.refresh()}
    const tg=this.hintTarget&&!this.modal&&this.hintTarget();if(tg){this.hand.setVisible(true);this.handBob+=.12;this.hand.setPosition(tg.x,tg.y+this.u(10)+Math.sin(this.handBob)*this.u(6))}else this.hand.setVisible(false);
    if(this.reeling)this.stepReel(Math.min(.05,dt/1000),t)}
  hint(msg,target){if(this.hintC){this.hintC.destroy();this.hintC=null}this.hintTarget=target||null;if(!msg)return;const u=v=>this.u(v);
    const c=this.add.container(this.W/2,u(222)).setDepth(30);const t=this.txt(0,0,msg,15,'#4a2f22',{wrap:Math.min(this.W-u(60),u(300))});c.add(this.slice(0,0,t.width+u(28),t.height+u(20),'panel'));c.add(t);this.hintC=c;
    c.setScale(.9).setAlpha(0);this.tweens.add({targets:c,scale:1,alpha:1,duration:220,ease:'Back.Out'});Snd.tone({f:880,d:.12,v:.05});Snd.tone({f:1320,d:.15,v:.04,t:.06})}
  noStamina(){const f=G.st.fish;this.tweens.add({targets:[this.staBg,this.staFill],x:'+='+this.u(4),duration:40,yoyo:true,repeat:2});
    this.toast('Not enough stamina.');/* Rob (Dec 18): no refill hint */
    if(this.adBtn.visible)this.tweens.add({targets:this.adBtn,scale:1.15,duration:150,yoyo:true,repeat:2})}
  /* Shop, Journal, Gus and the other waters need the line in. Auto-fishing casts again at once, so then the tap waits for this fish */
  whenIdle(f){if(G.fw.state==='idle'){f();return}if(autoRunning()){this.toast('After this fish!');this.whenFree=f}else this.toast('Finish this cast first!')}
  leave(){const fw=G.fw;if(this.leaving||this.blocking)return;if(!(fw.state==='idle'||fw.state==='wait')){this.toast('Finish reeling first!');return}
    fw.autoGo=false;this.whenFree=null;/* no new cast on the way out */
    if(fw.state==='wait'){fw.cancel();this.toast('Line reeled in. Stamina refunded.')}
    this.closeModal(true);this.hint(null);this.leaving=true;Snd.whoosh(false);this.cameras.main.fadeOut(220,30,20,20);fw.cameras.main.fadeOut(220,30,20,20);
    this.time.delayedCall(240,()=>{this.leaving=false;const sm=this.scene;Snd.stopAmb();Snd.setTrack('farm');sm.sleep('fish');sm.sleep('fishui');sm.wake('farm');sm.wake('ui')})}
  // ---------- reel minigame ----------
  bigBite(cur,done){/* Rob: epic/legendary on the line gets an "oh boy, this one's big" moment before the reel */const u=v=>this.u(v),W=this.W,H=this.H,R=RAR[cur.r],leg=cur.r>=3,fw=G.fw,objs=[];this.reeling=false;haptic(leg?60:35);
    [0,1,2].forEach(i=>Snd.tone({f:Snd.n((leg?40:43)+i*(leg?4:3)),type:'triangle',d:.5,v:.09,t:i*.16}));this.time.delayedCall(560,()=>Snd.sting(cur.r));
    const fl=this.add.rectangle(0,0,W,H,R.hex,0).setOrigin(0).setDepth(70);objs.push(fl);if(!calm())this.tweens.add({targets:fl,alpha:{from:0,to:.32},duration:160,yoyo:true,repeat:leg?2:1});
    const vg=this.add.graphics().setDepth(70);vg.fillStyle(0x10141f,.38);vg.fillRect(0,0,W,u(70));vg.fillRect(0,H-u(70),W,u(70));vg.setAlpha(0);objs.push(vg);this.tweens.add({targets:vg,alpha:1,duration:200});
    if(fw&&fw.cameras&&!calm())fw.cameras.main.shake(leg?700:450,leg?.006:.004);
    if(fw&&fw.bob&&fw.bob.visible){this.tweens.add({targets:fw.bob,angle:{from:-18,to:18},duration:70,yoyo:true,repeat:leg?11:7,onComplete:()=>fw.bob.setAngle(0)});
      const fc=fw.cameras.main,bp={x:(fw.bob.x-fc.worldView.x)*fc.zoom,y:(fw.bob.y-fc.worldView.y)*fc.zoom},ex=this.txt(bp.x,bp.y-u(34),'!!',30,R.col,{bold:true,stroke:'#3d2b2e'}).setDepth(72).setScale(.2);objs.push(ex);this.tweens.add({targets:ex,scale:1.2,duration:260,ease:'Back.Out',onComplete:()=>this.tweens.add({targets:ex,y:ex.y-u(6),duration:180,yoyo:true,repeat:-1})})}
    const t1=this.txt(W/2,H*.34,leg?'WHOA!!':'Whoa!',40,R.col,{bold:true,stroke:'#3d2b2e'}).setDepth(72).setScale(0);objs.push(t1);
    const t2=this.txt(W/2,H*.34+u(46),leg?'Something HUGE is biting!':'Something big is biting!',18,'#ffffff',{bold:true,stroke:'#3d2b2e'}).setDepth(72).setAlpha(0);this.fitW(t2,W-u(40));objs.push(t2);
    this.tweens.add({targets:t1,scale:1,duration:320,ease:'Back.Out',onComplete:()=>this.tweens.add({targets:t1,angle:{from:-4,to:4},duration:90,yoyo:true,repeat:5})});this.tweens.add({targets:t2,alpha:1,y:t2.y-u(6),delay:260,duration:240});
    const tot=leg?1900:1500;this.time.delayedCall(tot,()=>{this.tweens.add({targets:objs,alpha:0,duration:220,onComplete:()=>objs.forEach(o=>o.destroy())});done()})}
  startReel(cur){const st=G.st,f=st.fish,rod=RODS[f.rod];this.cur=cur;
    if(cur.r>=2&&!cur.big){cur.big=1;this.bigBite(cur,()=>this.startReel(cur));return}
    if(autoRunning()&&cur.r>=2&&!cur.go){/* Rob (Dec 16): auto-fishing stops on a rare bite and waits for the player to tap Reel In */this.reelBtnShow(cur);return}
    if(fishLands(cur.sp)){this.rs={auto:false,R:RAR[cur.r],known:1};this.reeling=false;Snd.tap&&Snd.tap(1.3);this.time.delayedCall(350,()=>this.reelEnd(true));return}
    /* Rob (Dec 18): the fish starts inside the green bar and stays calm for a moment */this.rs={z:0,v:0,zs:BASE_ZONE*rod.zone,fp:BASE_ZONE*rod.zone/2,ft:BASE_ZONE*rod.zone/2,calm:1.6,nextT:.6,dash:1,p:.3,clk:0,auto:f.autoWin||(autoRunning()&&cur.r<=1),R:RAR[cur.r],pat:cur.r>=2?bigPat(cur.sp):null,pi:0,ph:'hold',pt:1.6};
    this.zone.setSize(this.u(30),this.rs.zs*this.bh);this.reeling=true;this.reel.setVisible(true).setScale(.6).setAlpha(0);this.tweens.add({targets:this.reel,scale:1,alpha:1,duration:200,ease:'Back.Out'});
    this.reelSay(this.rs.auto?'Auto-reeling...':((navigator.maxTouchPoints>0?'Hold to reel':'Hold mouse or Space')));
    if(f.tut<=1&&!this.rs.auto){this.hint('Hold to raise the bar.\nKeep the fish inside!');/* Rob (Dec 18): the reel panel hid the guide; keep it above the panel */if(this.hintC){const s0=this.reel.scale,h0=this.hintC.scale;this.reel.setScale(1);this.hintC.setScale(1);const rb=this.reel.getBounds(),hb=this.hintC.getBounds();this.reel.setScale(s0);this.hintC.setScale(h0);if(hb.bottom>rb.top-this.u(6))this.hintC.y-=hb.bottom-(rb.top-this.u(6))}if(!f.reelIntro){this.rs.wait=1;this.rs.waitT=now()+1200;this.reelSay('Tap and hold to start')}} /* Rob: first reel waits so the player can read the rules */
    this.refresh()}
  /* the line under the reel, kept inside the screen's right edge */reelSay(t){const h=this.reelHint;h.setText(t);h.x=Math.min(0,this.W-this.u(6)-h.width/2-this.reel.x)}
  reelBtnShow(cur){if(this.reelBtn)this.reelBtn.destroy();const u=v=>this.u(v);Snd.chime&&Snd.chime();haptic(20);
    const b=this.button(this.W/2,this.H-u(150),u(180),u(54),{label:'Reel In',style:'btnSel',size:20,pitch:1.1,onTap:()=>{if(this.reelBtn!==b)return;this.reelBtn=null;b.destroy();cur.go=1;this.startReel(cur)}});b.setDepth(60);this.reelBtn=b;
    b.setScale(0);this.tweens.add({targets:b,scale:1,duration:260,ease:'Back.Out',onComplete:()=>{if(b.active)this.tweens.add({targets:b,scale:1.08,duration:500,yoyo:true,repeat:-1,ease:'Sine.InOut'})}});this.refresh()}
  stepReel(s,t){const r=this.rs,R=r.R,bh=this.bh;if(r.wait){const h=G.fw.holding();if(r.wait===1&&!h&&now()>=r.waitT)r.wait=2;else if(r.wait===2&&h){r.wait=0;G.st.fish.reelIntro=1;save();this.reelSay((navigator.maxTouchPoints>0?'Hold to reel':'Hold mouse or Space'))}if(r.wait)return}
    if(r.pat)this.stepPat(r,R,s);else{r.nextT-=s;if(r.calm>0)r.calm-=s;if(r.nextT<=0){r.nextT=R.ivl[0]+Math.random()*(R.ivl[1]-R.ivl[0]);if(r.calm>0){r.ft=Phaser.Math.Clamp(r.fp+(Math.random()-.5)*.16,.05,.95);r.dash=.5}else if(Math.random()<R.dart){r.ft=r.fp<.5?.72+Math.random()*.22:.06+Math.random()*.22;r.dash=1.9}else{r.ft=Phaser.Math.Clamp(r.fp+(Math.random()-.5)*.6,.05,.95);r.dash=1}}
    const d=r.ft-r.fp;r.fp+=Math.sign(d)*Math.min(Math.abs(d),R.speed*r.dash*s);r.fp=Phaser.Math.Clamp(r.fp+Math.sin(t*.006)*.0015*(1+R.speed),.03,.97)}
    if(r.auto){const tz=Phaser.Math.Clamp(r.fp-r.zs/2,0,1-r.zs);r.z+=(tz-r.z)*Math.min(1,s*8)}
    else{const hold=G.fw.holding();r.v+=(hold?2.4:-2.0)*s;r.v=Phaser.Math.Clamp(r.v,-1.1,1.1);r.z+=r.v*s;if(r.z<0){r.z=0;r.v=r.v<-.3?-r.v*.25:0}if(r.z>1-r.zs){r.z=1-r.zs;r.v=Math.min(r.v,0)}}
    const inZ=r.fp>=r.z&&r.fp<=r.z+r.zs;r.p+=(inZ?R.fill*(r.auto?1.4:1):-R.drain)*s;
    this.zone.y=bh/2-r.z*bh;this.zone.fillColor=inZ?0x9be86a:0x5f9a4a;
    this.fishI.y=bh/2-r.fp*bh;this.fishI.angle=Math.sin(t*.02*(1+R.speed))*12;this.fishI.x=-this.u(10)+(r.pat&&r.ph==='tele'?Math.sin(t*.09)*this.u(2.5):0);
    this.meter.setSize(this.u(6),Math.max(1,Math.min(1,r.p)*bh));this.meter.fillColor=r.p<.3?0xe07a6a:r.p<.7?0xf5c542:0x8fdc5f;
    this.reelInner.x=inZ?0:(Math.random()-.5)*this.u(2);
    if(inZ){r.clk-=s;if(r.clk<=0){r.clk=.085;Snd.click(Math.max(0,r.p))}}
    if(r.p>=1)this.reelEnd(true);else if(r.p<=0)this.reelEnd(false)}
  /* Rob (Dec 19): epic/legendary fish swim a set dance per species that repeats: rest at a spot, wiggle, then glide to the next one */
  stepPat(r,R,s){r.pt-=s;
    if(r.ph==='hold'){if(r.pt<=0){r.ft=r.pat[r.pi%r.pat.length];r.pi++;r.ph='tele';r.pt=R.tele}}
    else if(r.ph==='tele'){if(r.pt<=0)r.ph='move'}
    else{const d=r.ft-r.fp;r.fp+=Math.sign(d)*Math.min(Math.abs(d),R.glide*s);if(Math.abs(r.ft-r.fp)<.002){r.fp=r.ft;r.ph='hold';r.pt=R.rest}}}
  reelEnd(win){this.reeling=false;const cur=this.cur,st=G.st,f=st.fish,auto=this.rs.auto;this.tweens.add({targets:this.reel,scale:.6,alpha:0,duration:180,onComplete:()=>this.reel.setVisible(false)});
    if(f.tut<=1)this.hint(null);
    if(win){const fd=FISH[cur.sp],res=actLandFish(cur),isNew=res.isNew;if(!res.ok){this.refresh();return}if(res.chest)this.chestNext=1;{const pm=res.pet;if(pm)this.time.delayedCall(2400,()=>{this.toast(`Found a ${PET_MATS[pm].name}!`);Snd.chime()})}this.gainPop(this.bag.x+this.u(34),this.bag.y+this.u(25),1);if(res.riverOpened)this.time.delayedCall(2600,()=>{this.toast('Willow River is open!');Snd.level();this.refresh()});save();Snd.splash(true);haptic(12);
      G.fw.landFish(cur.sp,()=>{if((auto&&f.autoOn&&cur.r<=1)||(!isNew&&cur.r<=1&&f.tut>=2)){ /* repeat common/uncommon catches: quick toast, no popup (review Dec 14) */Snd.sting(cur.r);this.toast(`Caught a ${fd.name}! +${fd.xp} XP`);this.time.delayedCall(800,()=>{G.fw.afterCatch();this.refresh();if(this.chestNext)this.time.delayedCall(300,()=>this.showChest())})}else this.showCatch(cur,isNew)})}
    else{/* Rob (Dec 16): a miss costs no stamina, and the same fish bites on the next cast */if(!actFishMiss(cur).ok){this.refresh();return}save();Snd.escape();G.fw.escape();this.toast(cur.r>=2?'Something big got away! Cast again, it\'s still there.':LOST)}
    this.refresh()}
  showCatch(cur,isNew){this.lastNew=!!isNew;const u=v=>this.u(v),fd=FISH[cur.sp],R=RAR[fd.r],w=Math.min(this.W-u(24),u(300)),h=u(330);Snd.sting(fd.r);haptic(fd.r>=2?25:10);const t0=Date.now();
    this.openModal(w,h,c=>{c.add(this.add.rectangle(0,-h/2+u(30),w-u(36),u(30),R.hex).setStrokeStyle(Math.max(1,u(2)),0x3d2b2e));c.add(this.txt(0,-h/2+u(29),R.name,17,'#ffffff',{bold:true,stroke:'#3d2b2e'}));
      if(fd.r>=1){const n=4+fd.r*4;for(let i=0;i<n;i++){const s=this.img(0,-u(46),'star',.45);c.add(s);const a=i/n*Math.PI*2;this.tweens.add({targets:s,x:Math.cos(a)*u(110),y:-u(46)+Math.sin(a)*u(60),alpha:0,scale:G.P*.2,duration:1000,ease:'Quad.Out',repeat:fd.r>=2?-1:0,repeatDelay:300,delay:i*30})}}
      const fi=this.img(0,-u(46),'fish_'+cur.sp,4.4);c.add(fi);fi.setScale(0);this.tweens.add({targets:fi,scale:G.P*2.2,duration:420,ease:'Back.Out'});this.tweens.add({targets:fi,angle:{from:-5,to:5},duration:650,yoyo:true,repeat:-1,ease:'Sine.InOut'});
      c.add(this.txt(0,u(30),fd.name,22,'#4a2f22',{bold:true}));
      if(isNew){const nb=this.txt(w/2-u(40),-h/2+u(66),'NEW!',14,'#ffffff',{bold:true,stroke:'#d9534f'});c.add(nb);this.tweens.add({targets:nb,scale:1.15,duration:400,yoyo:true,repeat:-1})}
      c.add(this.img(-u(78),u(68),'token',.6));c.add(this.ntxt(-u(64),u(67),`worth ${fd.tok}`,15,'#367a7c',{ox:0,bold:true}));c.add(this.img(u(28),u(68),'star',.6));c.add(this.txt(u(42),u(67),`+${fd.xp} XP`,16,'#4a2f22',{ox:0,bold:true}));
      
      c.add(this.button(0,h/2-u(34),u(130),u(44),{label:'Nice!',style:'btnG',size:18,color:'#24401a',onTap:()=>this.closeCatch()}));
      this.dim.on('pointerdown',p=>{if(this.modal===c&&Date.now()-t0>600&&(Math.abs(p.x-this.W/2)>w/2||Math.abs(p.y-this.H/2)>h/2))0})},{lock:true,keep:true})}
  closeCatch(){this.closeModal();G.fw.afterCatch();const f=G.st.fish;/* Rob (Dec 18): every new species gets the news, not only the first */if(this.lastNew){this.lastNew=false;this.time.delayedCall(300,()=>this.toast('New Species Caught!'))}if(this.chestNext){this.time.delayedCall(250,()=>this.showChest());this.refresh();return}if(f.tut===1){f.tut=2;f.jHint=2;save()}this.refresh()}
  showChest(){/* treasure chest fished up alongside a catch: tap to open, opt-in reward moment */this.chestNext=0;const st=G.st,f=st.fish,u=v=>this.u(v),w=Math.min(this.W-u(24),u(300)),h=u(330),L=st.level;
    const r=actChest();if(!r.ok)return;
    Snd.splash(true);Snd.treasureFound();this.openModal(w,h,c=>{c.add(this.txt(0,-h/2+u(28),'Treasure chest!',21,'#4a2f22',{bold:true}));
      const ch=this.img(0,-u(20),'chestC',2.4);c.add(ch);ch.setScale(0);this.tweens.add({targets:ch,scale:G.P*1.2,duration:380,ease:'Back.Out'});const wob=this.tweens.add({targets:ch,angle:{from:-4,to:4},duration:180,yoyo:true,repeat:-1});
      const lines=[`${r.gold} gold`,`${r.tok} Fishy Tokens`].concat(r.bait?['1 Shiny Bait']:[],r.mat?['1 Glimmer Scale']:[]);const out=this.txt(0,u(62),'',13,'#4a2f22',{bold:true});out.setVisible(false);c.add(out);
      let opened=false;const b=this.button(0,h/2-u(34),u(140),u(44),{label:'Open it!',style:'btnG',size:18,color:'#24401a',onTap:()=>{if(opened){this.closeModal();this.refresh();return}opened=true;wob.stop();ch.setAngle(0);ch.setTexture('items14',8);this.tweens.add({targets:ch,scale:G.P*1.35,duration:160,yoyo:true});Snd.chestOpen();haptic(25);
        const m=ch.getWorldTransformMatrix();this.flyTokens&&this.flyTokens(r.tok,m.tx,m.ty);out.setText(lines.join('\n')).setVisible(true);b.label.setText('Sweet!');this.refresh()}});c.add(b)},{lock:true,keep:true}) /* Rob (Dec 18): only the button closes the chest */}
  flyTokens(n,sx,sy){const tx=this.tokIc.x,ty=this.tokIc.y,count=Math.min(12,Math.max(1,n));let arrived=0;const per=n/count;
    for(let i=0;i<count;i++){const c=this.img(sx,sy,'token',.55).setDepth(95);const ox=(Math.random()-.5)*this.u(90),oy=(Math.random()-.5)*this.u(60);
      this.tweens.chain({targets:c,tweens:[{x:sx+ox,y:sy+oy,duration:220,ease:'Quad.Out'},{x:tx,y:ty,duration:450,delay:i*45,ease:'Quad.In',onComplete:()=>{c.destroy();arrived++;const f=G.st.fish;this.tokShown=arrived===count?f.tok:Math.min(f.tok,Math.round(this.tokShown+per));this.tokTxt.setText(String(this.tokShown));Snd.token(i);{const ti=this.tokIc;this.tweens.killTweensOf(ti);ti.setScale(ti.base);this.tweens.add({targets:ti,scale:ti.base*1.3,duration:60,yoyo:true,onComplete:()=>ti.setScale(ti.base)})}}}]})}}
  travel(){const f=G.st.fish,fw=G.fw;f.again=null;if(!riverOpen()){this.toast('Catch every Lily Pond fish to open Willow River.');this.openMonger('log');return}
    fw.moving=true;f.loc=nextLoc(fishLoc());save();Snd.whoosh(true);fw.cameras.main.fadeOut(220,30,20,20);fw.time.delayedCall(240,()=>{fw.moving=false;fw.applyLoc();fw.cameras.main.fadeIn(320,30,20,20);this.refresh();
      if(f.loc==='lake'){this.toast('Misty Lake')}if(f.loc==='river'){this.toast('Willow River')}})}
  // ---------- monetization stubs (only ever opened by the player's own tap) ----------
  adRefill(){const st=G.st,f=st.fish;fishDaily();if(f.adUsed){this.toast('Back at midnight ET.');return}
    const give=()=>{fishSta();f.sta=Math.min(fishMax(),f.sta+AD_STA);f.adUsed=true;save();Snd.chime();Snd.coin();this.toast('+30 stamina!');this.refresh()};
    this.watchAd(give)}
  fishAuto(){const st=G.st,f=st.fish;
    if(!ownAuto('autoFish')){this.openProduct('autoFish',()=>{f.autoOn=true;if(G.fw)G.fw.autoGo=true;/* bought by tapping Auto: that tap starts it */save();this.toast('Auto-fishing unlocked!');this.refresh()});return}
    f.autoOn=!autoRunning();if(G.fw)G.fw.autoGo=f.autoOn;save();this.toast(f.autoOn?'Auto-fishing on.':'Auto-fishing off.');this.refresh()}
  // ---------- Fish Monger ----------
  /* Gus the Fish Monger (menu redesign): who and tokens on top, then Sell, Rod, Boosts, Journal and, from the first fish caught, Extras (looks only: the farm pond's fish, mounted fish and the Tackle Box). at = scroll position to come back to */
  openMonger(tab='sell',at){if(at==null)this.tryT=null;/* a look is only tried on while the shop is open */const st=G.st,f=st.fish,u=v=>this.u(v),GH=u(44),G_=u(6);fishDaily();if(f.tut===2&&f.jHint===1&&tab==='log'){this.hint(null)}else if(f.tut===2&&f.jHint!==1){f.tut=3;save();this.hint(null)}
    const ks=Object.keys(FISH).filter(k=>(f.bag[k]||0)>0),tot=ks.reduce((a,k)=>a+f.bag[k]*FISH[k].tok,0);this.mTab=tab;this.mL=null;
    this.openPanel({title:'Gus the Fish Monger',icon:'hudFish',bodyH:this.H,footH:tab==='sell'?u(20)+GH:0,body:(c,b)=>{const x0=-b.w/2+u(12),x1=b.w/2-u(12),yt=b.y0+u(12)+u(WHO_H)+G_,loc=this.logLoc||fishLoc(),yl=yt+GH+u(8),ext=tab==='pond'||tab==='mount'||tab==='tackle',top=tab==='pond'&&pondOwn().length?GH+G_:0/* Auto / Pick fish, first in the list */,y=yl+((tab==='log'&&riverOpen())||ext?GH+u(8):0)+(tab==='tackle'?u(84)+G_:0),y1=b.y1-u(8),n={sell:ks.length,rod:3,boost:4,log:locKs(loc).length,pond:this.pondKs().length,mount:this.pondKs().length,tackle:Object.keys(TACKLE).length}[tab],RH=u({sell:60,rod:110,boost:100,log:84,pond:60,mount:84,tackle:60}[tab]),H=tab==='rod'?(RODS[f.rod+1]?2:1)*(RH+G_)+u(84):top+n*(RH+G_)-G_,r1=H<=y1-y?x1:x1-u(8),L=this.mL=this.panelList(c,b,y,y1,H);let hx=this.whoStrip(c,x0,x1,b.y0+u(12),'gus');
        const has=(ic,n)=>{const t=this.ntxt(0,b.y0+u(12+WHO_H/2),String(n),16,'#493126',{ox:0});ic.y=t.y;ic.x=hx+ic.displayWidth/2;t.x=ic.x+ic.displayWidth/2+u(6);hx=t.x+t.width+u(20);c.add([ic,t])};has(this.img(0,0,'token',1).setScale(this.img32()),f.tok);
        const T=this.tabRow(c,b,yt+GH/2,[['sell','Sell'],['rod','Rod'],['boost','Boosts'],['log','Journal']].concat(Object.values(f.log).some(q=>q>0)?[['pond','Extras']]:[]),ext?'pond':tab,k=>{this.tryT=null;this.monTab(k==='pond'?this.exT||k:k)});if(tab!=='log'&&jAny())T[3].add(this.add.circle(T[3].width/2-u(9),-T[3].height/2+u(9),u(5),0xe8524a).setStrokeStyle(u(1.5),0xffffff));
        if(tab==='log'){has(this.img(0,0,'icBook',1),`${locGot(loc)}/${n}`);
          /* the river's tab shows once it is open; the lake's is locked until then */if(riverOpen()){const lk=!lakeOpen(),q=this.tabRow(c,b,yl+GH/2,LOCS.map(l=>[l,l==='lake'&&st.level<LAKE_UNLOCK&&lk?`Lv ${LAKE_UNLOCK}`:FLOC[l].name]),loc,l=>{if(!locOk(l)){this.toast('Catch every Willow River fish to open Misty Lake.');return}this.logLoc=l;this.monTab('log')});if(lk){const l0=q[2].label,i=this.img(0,0,'lock',.3),t=this.ntxt(0,l0.y,l0.text,14,'#6f5131',{bold:true}),d=(i.displayWidth+u(4))/2;l0.setVisible(false);t.x=d;i.x=d-t.width/2-u(4)-i.displayWidth/2;q[2].add([t,i])}}}
        if(ext){this.exT=tab;if(tab==='pond')has(this.img(0,0,'hudFish',1),`${pondOwn().length}/${n}`);this.tabRow(c,b,yl+GH/2,[['pond','Pond'],['mount','Mounted fish'],['tackle','Tackle Box']],tab,k=>{this.tryT=null;this.monTab(k)});if(tab==='tackle')this.tackleShow(c,(x0+x1)/2,y-u(84)-G_,x1-x0,u(84))}
                if(tab==='sell'&&!n)c.add(this.txt(0,(y+y1)/2,'Your bucket is empty',16,'#695643'));
        const o={c,L,x0,r1,mx:(x0+r1)/2,W:r1-x0,RH,G_,GH,tx:x0+u(64),ic:x0+u(33),N:'#493126',B:'#695643',GR:'#38642e',top};({sell:this.secSell,rod:this.secRod,boost:this.secBoost,log:this.secLog,pond:this.secPond,mount:this.secMount,tackle:this.secTackle})[tab].call(this,o,ks);L.refresh();if(at)L.to(at)},
      foot:(c,b)=>{const w=b.w-u(24),q=this.button(0,b.y0+u(10)+GH/2,w,GH,{style:tot?'btnP':'btnD',onTap:()=>{if(this.modal===c&&this.sameSpot('fish:all'))this.sellFish(ks,q)}});this.payLab(q,'Sell all',null,tot||null,w,tot?'#193d21':'#807765',null,'token');q.enabled=tot>0;c.add(q)}})}
  /* redraws the panel in place; the same tab keeps its scroll position */
  monTab(tab,at){if(at==null)at=0;this.closeModal(true);this.still(()=>this.openMonger(tab,at))}
  monAgain(){this.monTab(this.mTab,this.mL&&this.mL.scene?this.mL.pos():0)}
  /* a button with a price in tokens */
  tokBtn(o,x,y,w,word,n,cost,on,key,fn){const q=this.button(x,y,w,o.GH,{style:on?'btnP':'btnD',pitch:1.15,onTap:()=>{if(this.modal===o.c&&this.sameSpot(key))fn(q)}});this.payLab(q,word,n,cost,w,on?'#193d21':'#807765',null,'token');q.enabled=on;o.L.add(q);return q}
  secSell(o,ks){const f=G.st.fish,u=v=>this.u(v),bw=u(126);
    ks.forEach((k,i)=>{const cy=i*(o.RH+o.G_)+o.RH/2,fd=FISH[k],n=f.bag[k];o.L.add([this.slice(o.mx,cy,o.W,o.RH,'card2'),this.img(o.ic,cy,'fish_'+k,1).setScale(this.crispSc(this.img32()*1.4)),this.fitW(this.txt(o.tx,cy-u(11),fd.name,16,o.N,{ox:0}),o.r1-u(14)-bw-o.tx),this.txt(o.tx,cy+u(12),RAR[fd.r].name,14,RAR_INK[fd.r],{ox:0})]);
      this.tokBtn(o,o.r1-u(8)-bw/2,cy,bw,'Sell',n,n*fd.tok,true,'fish:'+k,q=>this.sellFish([k],q))})}
  sellFish(ks,btn){const res=actSellFish(ks);if(!res.ok)return;const n=res.tok,m=btn.getWorldTransformMatrix();save();Snd.buy();haptic(10);this.flyTokens(n,m.tx,m.ty);this.monAgain();this.refresh()}
  /* chance of each rarity, side by side */
  oddsRow(o,y,odds){const u=v=>this.u(v),sp=(o.W-u(16))/4;odds.forEach((p,i)=>{const x=o.x0+u(8)+sp*(i+.5);o.L.add([this.fitW(this.txt(x,y-u(9),RAR[i].name,14,RAR_INK[i]),sp-u(4)),this.ntxt(x,y+u(9),p+'%',14,o.N)])})}
  secRod(o){const f=G.st.fish,u=v=>this.u(v),cur=RODS[f.rod],nx=RODS[f.rod+1],bw=u(92),bx=o.r1-u(8)-bw/2;let cy=o.RH/2;
    const rod=(i,s)=>o.L.add([this.slice(o.mx,cy,o.W,o.RH,'card2'),this.img(o.ic,cy-u(24),'fitems',0).setFrame([0,0,1,1,2][i]).setScale(this.img32()),this.txt(o.tx,cy-u(s?39:24),RODS[i].name,16,o.N,{ox:0})]);
    rod(f.rod);const yr=this.txt(o.r1-u(12),cy-u(24),nx?'Your rod':'Best rod',14,o.GR,{ox:1});o.L.add(yr);this.oddsRow(o,cy+u(26),cur.odds);cy+=o.RH+o.G_;
    if(nx){rod(f.rod+1,1);o.L.add(this.twoLine(o.tx,cy-u(12),nx.perk,14,o.GR,bx-bw/2-u(6)-o.tx));this.tokBtn(o,bx,cy-u(24),bw,'',null,nx.cost,f.tok>=nx.cost,'rod:'+f.rod,()=>this.buyRod());this.oddsRow(o,cy+u(32),nx.odds);cy+=o.RH+o.G_}
    const h=u(84);cy+=h/2-o.RH/2;o.L.add([this.slice(o.mx,cy,o.W,h,'card2'),this.img(o.ic,cy,'bait',1),this.txt(o.tx,cy-u(23),'Shiny Bait',16,o.N,{ox:0}),this.txt(o.tx,cy,'Rare or better',14,o.GR,{ox:0}),this.ntxt(o.tx,cy+u(22),'Have '+f.bait,14,o.B,{ox:0})]);this.tokBtn(o,bx,cy,bw,'',null,BAIT_COST,f.tok>=BAIT_COST,'bait',()=>this.buyBait())}
  buyRod(){const f=G.st.fish,res=actBuyRod();if(!res.ok)return;const nx=res.rod;this.tokShown=f.tok;save();Snd.buy();Snd.level();haptic(15);this.toast(`New rod: ${nx.name}! ${nx.perk}.`);this.monTab('rod');this.refresh()}
  buyBait(){const f=G.st.fish;if(f.tok<BAIT_COST)return;f.tok-=BAIT_COST;f.bait++;this.tokShown=f.tok;save();Snd.buy();this.monTab('rod');this.refresh()}
  secBoost(o){const f=G.st.fish,u=v=>this.u(v),bw=u(92),bx=o.r1-u(8)-bw/2,tx=o.x0+u(14),Q=this.q2();
    Object.entries(BOOSTS).forEach(([k,bd],i)=>{const cy=i*(o.RH+o.G_)+o.RH/2,rk=f.boost[k],cost=boostCost(k);o.L.add([this.slice(o.mx,cy,o.W,o.RH,'card2'),this.txt(tx,cy-u(33),bd.name,16,o.N,{ox:0}),...this.twoLine(tx,cy,bd.eff,14,o.B,bx-bw/2-u(6)-tx)]);
      for(let j=0;j<bd.costs.length;j++)o.L.add(this.add.rectangle(tx+u(6)+j*u(17),cy+u(35),u(12),u(10),j<rk?0x74a958:0xd9c39a).setStrokeStyle(Math.max(1,Q),0x6e5338));
      if(cost==null){o.L.add([this.img(bx,cy-u(8),'recOk',.4),this.txt(bx,cy+u(15),'Max',14,o.GR)]);return}
      if(f.deal===k)o.L.add(this.ntxt(o.r1-u(12),cy-u(33),'20% off today',14,o.GR,{ox:1}));this.tokBtn(o,bx,cy+u(10),bw,'',null,cost,f.tok>=cost,'boost:'+k+rk,()=>this.buyBoost(k))})}
  buyBoost(k){const f=G.st.fish,r=actBuyBoost(k);if(!r.ok)return;this.tokShown=f.tok;save();Snd.buy();haptic(12);this.toast(`${BOOSTS[k].name} is now rank ${r.rank}!`,{num:1});this.monAgain();this.refresh()}
  secLog(o){const f=G.st.fish,u=v=>this.u(v),bw=u(92),bx=o.r1-u(8)-bw/2,Q=this.q2(),mw=bx-bw/2-u(8)-o.tx;
    locKs(this.logLoc||fishLoc()).forEach((k,i)=>{const cy=i*(o.RH+o.G_)+o.RH/2,y2=cy+u(12),n=f.log[k]||0,has=n>0,fd=FISH[k],J=JOURNAL[k],t=jTier(k),tc=jCl(k),im=this.img(o.ic,cy,'fish_'+k,1).setScale(this.crispSc(this.img32()*1.4)),when={rain:'Bites in the rain',night:'Bites at night',morn:'Bites in the morning'}[fd.cond];if(!has)im.setTintFill(0x6e5338);
      o.L.add([this.slice(o.mx,cy,o.W,o.RH,'card2'),im,this.txt(o.tx,cy-u(24),has?fd.name:'???',16,has?o.N:o.B,{ox:0})]);if(has)o.L.add(this.txt(o.r1-u(12),cy-u(24),RAR[fd.r].name,14,RAR_INK[fd.r],{ox:1}));
      if(has)o.L.add(this.twoLine(o.tx,y2,J.eff(jPct(jb(k)||(jCan(k)?t*J.per:J.per))),14,tc?o.GR:o.B,mw));else if(when)o.L.add(this.twoLine(o.tx,y2,when,14,o.B,mw));
      if(jCan(k)){/* Rob (Dec 18): Claim covers the 5 tier boxes and the count, inside its row */const q=this.button(bx,y2,bw,o.GH,{label:'Claim',size:14,style:'btnA',color:'#4a3324',onTap:()=>{if(this.modal!==o.c||!this.sameSpot('log:'+k+tc)||!actClaimJournal(k).ok)return;save();Snd.chime();Snd.level();haptic(15);const m=q.getWorldTransformMatrix();this.flyStars&&this.flyStars(m.tx,m.ty);this.toast(J.eff(jPct(jb(k))));this.monAgain();this.refresh()}});o.L.add(q);return}
      if(t>=JT.length)o.L.add([this.img(bx,y2-u(8),'recOk',.4),this.txt(bx,y2+u(15),'Max',14,o.GR)]);
      else{o.L.add(this.ntxt(bx,y2-u(8),`${n}/${JT[t]}`,16,o.N));for(let p=0;p<JT.length;p++)o.L.add(this.add.rectangle(bx+(p-2)*u(17),y2+u(14),u(12),u(10),p<t?0x74a958:0xd9c39a).setStrokeStyle(Math.max(1,Q),0x6e5338))}})}
  /* the farm pond's fish (looks only): every kind of the waters that are open, as in the Journal */
  pondKs(){return LOCS.filter(locOk).flatMap(locKs)}
  secPond(o){const f=G.st.fish,u=v=>this.u(v),bw=u(92),bx=o.r1-u(8)-bw/2,p=pondSt(),sh=pondShown();if(o.top)this.pondMode(o,p,sh);
    this.pondKs().forEach((k,i)=>{const cy=o.top+i*(o.RH+o.G_)+o.RH/2,fd=FISH[k],has=f.log[k]>0,im=this.img(o.ic,cy,'fish_'+k,1).setScale(this.crispSc(this.img32()*1.4)),w=bx-bw/2-u(6)-o.tx;o.L.add([this.slice(o.mx,cy,o.W,o.RH,'card2'),im]);
      if(!has){im.setTintFill(0x6e5338);o.L.add(this.txt(o.tx,cy,'???',16,o.B,{ox:0}));return}
      o.L.add([this.fitW(this.txt(o.tx,cy-u(11),fd.name,16,o.N,{ox:0}),w),this.txt(o.tx,cy+u(12),RAR[fd.r].name,14,RAR_INK[fd.r],{ox:0})]);
      if(!p.unlocked[k]){const c=pondCost(k);this.tokBtn(o,bx,cy,bw,'',null,c,f.tok>=c,'pond:'+k,()=>this.stockFish(k));return}
      if(p.displayMode==='auto'){o.L.add([this.img(bx,cy-u(8),'recOk',.4),this.txt(bx,cy+u(15),'Stocked',14,o.GR)]);return}
      const on=sh.includes(k),q=this.button(bx,cy,bw,o.GH,{label:on?'Hide':'Show',size:14,style:on?'btnA':'btnN',color:'#4a3324',onTap:()=>{if(this.modal!==o.c||!this.sameSpot('pshow:'+k+on))return;const r=actPondPick(k,!on);if(r.ok){save();Snd.tap(1);this.monAgain()}else if(r.why==='full')this.toast(`Only ${POND_MAX} fish fit. Hide one first.`,{num:1})}});o.L.add(q)})}
  /* who picks the fish that swim, with how many are picked in the number font */
  pondMode(o,p,sh){const u=v=>this.u(v),w=(o.W-u(3))/2;[['auto','Auto'],['custom','Pick fish']].forEach(([m,l],i)=>{const on=p.displayMode===m,col=on?'#36552e':'#6f5131',q=this.button(o.x0+w/2+i*(w+u(3)),o.GH/2,w,o.GH,{label:l,style:on?'tab2On':'tab2',size:14,color:col,onTap:()=>{if(on||this.modal!==o.c||!this.sameSpot('pmode:'+m)||!actPondMode(m).ok)return;save();this.monAgain()}});
    if(on&&i){const t=this.ntxt(0,q.label.y,`${sh.length}/${POND_MAX}`,14,col),d=(t.width+u(6))/2;q.label.x-=d;t.x=q.label.x+q.label.width/2+u(6)+t.width/2;q.add(t)}o.L.add(q)})}
  /* mounted fish for the farm: every caught kind, as many as the player likes; they wait in Build mode */
  secMount(o){const f=G.st.fish,u=v=>this.u(v),bw=u(92),bx=o.r1-u(8)-bw/2,w=bx-bw/2-u(6)-o.tx;
    this.pondKs().forEach((k,i)=>{const cy=i*(o.RH+o.G_)+o.RH/2,fd=FISH[k],has=f.log[k]>0,im=this.img(o.ic,cy,'d_mount_'+k,1).setScale(this.crispSc(this.img32()*1.4)),n=mountN(k),c=mountCost(k);o.L.add([this.slice(o.mx,cy,o.W,o.RH,'card2'),im]);
      if(!has){im.setTintFill(0x6e5338);o.L.add(this.txt(o.tx,cy,'???',16,o.B,{ox:0}));return}
      o.L.add([this.fitW(this.txt(o.tx,cy-u(n?23:11),fd.name,16,o.N,{ox:0}),w),this.txt(o.tx,cy+(n?0:u(12)),RAR[fd.r].name,14,RAR_INK[fd.r],{ox:0})]);if(n)o.L.add(this.ntxt(o.tx,cy+u(22),'Have '+n,14,o.B,{ox:0}));
      this.tokBtn(o,bx,cy,bw,'',null,c,f.tok>=c,'mount:'+k+f.tok/* the tokens change with every buy: a double tap buys once */,()=>this.buyMount(k))})}
  buyMount(k){const f=G.st.fish,r=actBuyMount(k);if(!r.ok)return;this.tokShown=f.tok;save();Snd.buy();haptic(12);this.toast(`${FISH[k].name} is yours!`);this.monAgain();this.refresh()}
  /* how the looks go together: the worn ones, with the tapped one (tryT) tried on */
  tackleShow(c,x,y,w,h){const u=v=>this.u(v),z=this.crispSc(h/56),t=this.tryT,on=s=>t&&t.startsWith(s+'_')?t:tackleOn(s),x0=x-w/2,im=(px,py,k,f)=>{const i=this.add.image(x0+px*z,y+py*z,k,f).setScale(z);c.add(i);return i};
    c.add(this.add.rectangle(x,y+h/2,w,h,0x50accd));for(let i=0;i<4;i++)im(i*32,6,'fdock',i<3?1:2).setOrigin(0).setCrop(0,0,32,Math.floor(h/z)-6);
    const d=on('dock'),b=on('bob'),R=on('rod');if(d)im(38,46,'dock60',TACKLE[d].f).setOrigin(.5,44/48);im(60,-16,'ffarmer',0).setOrigin(0);if(R)im(60,-16,R+'_'+lookSt().g,0).setOrigin(0);
    const bx=Math.min(190,w/z-14),g=this.add.graphics();g.lineStyle(Math.max(1,z),0xfffaf0,.85);new Phaser.Curves.QuadraticBezier(new Phaser.Math.Vector2(x0+144*z,y+19*z),new Phaser.Math.Vector2(x0+(144+bx)/2*z,y+40*z),new Phaser.Math.Vector2(x0+bx*z,y+34*z)).draw(g,18);c.add(g);im(bx,37,b||'fbob',1);
    c.add(this.add.rectangle(x,y+h/2,w,h).setStrokeStyle(Math.max(1,u(2)),0x4a2f22))}
  /* the Tackle Box: tap a card to try it on above (again to stop), then buy it; owned looks are changed for free */
  secTackle(o){const f=G.st.fish,u=v=>this.u(v),bw=u(92),bx=o.r1-u(8)-bw/2;
    Object.entries(TACKLE).forEach(([k,t],i)=>{const cy=i*(o.RH+o.G_)+o.RH/2,s=k.split('_')[0],own=tackleOwn(k),on=tackleOn(s)===k,sel=this.tryT===k,card=this.button(o.mx,cy,o.W,o.RH,{label:' ',style:sel?'card2Sel':'card2',onTap:()=>{if(this.modal!==o.c||!this.sameSpot('try:'+k+sel))return;this.tryT=sel?null:k;this.monAgain()}}),
      im=s==='bob'?this.add.image(o.ic,cy,k,0).setScale(this.crispSc(this.img32()*3)):this.add.image(o.ic,cy,s==='rod'?'rodic60':'dock60',t.f).setScale(this.crispSc(this.img32()*(s==='rod'?1.4:1.2)));if(s==='dock')im.setOrigin(.5,.68);
      o.L.add([card,im,this.fitW(this.txt(o.tx,cy-u(11),t.name,16,o.N,{ox:0}),bx-bw/2-u(6)-o.tx),this.txt(o.tx,cy+u(12),TACKLE_SLOT[s],14,o.B,{ox:0})]);
      if(!own){this.tokBtn(o,bx,cy,bw,'',null,t.cost,f.tok>=t.cost,'tackle:'+k,()=>this.buyTackle(k));return}
      o.L.add(this.button(bx,cy,bw,o.GH,{label:on?'Remove':'Use',size:14,style:on?'btnA':'btnN',color:'#4a3324',onTap:()=>{if(this.modal!==o.c||!this.sameSpot('wear:'+k+on)||!actWearTackle(k,!on).ok)return;save();Snd.tap(1);this.tryT=null;G.fw.tackle();this.monAgain()}}))})}
  buyTackle(k){const f=G.st.fish,r=actBuyTackle(k);if(!r.ok)return;this.tryT=null;this.tokShown=f.tok;save();Snd.buy();haptic(12);G.fw.tackle();this.toast(`${TACKLE[k].name} is yours!`);this.monAgain();this.refresh()}
  stockFish(k){const f=G.st.fish,r=actStockFish(k);if(!r.ok)return;this.tokShown=f.tok;save();Snd.buy();Snd.splash();haptic(12);const n=FISH[k].name;const full=pondSt().displayMode==='custom'&&!pondShown().includes(k);this.toast(!pondAt()?`${n} waits for your pond.`:full?`Stocked! ${POND_MAX} fish already swim.`:`${n} joined your pond.`,{num:pondAt()&&full});this.monAgain();this.refresh()}
  // ---------- dev ----------
/*@dev*/  devPanel(){const st=G.st,f=st.fish,u=v=>this.u(v),w=Math.min(this.W-u(16),u(340));const lab=(s,v)=>s+': '+v;
    const items=[
      ['Fill stamina',()=>{f.sta=fishMax();f.t=now();save();this.refresh()}],['Empty stamina',()=>{f.sta=0;f.t=now();save();this.refresh()}],
      ['Treasure chest now',()=>{this.closeModal(true);pend().chest++;this.time.delayedCall(200,()=>this.showChest())}],['+50 tokens',()=>{f.tok+=50;this.tokShown=f.tok;save();this.refresh()}],['+500 tokens',()=>{f.tok+=500;this.tokShown=f.tok;save();this.refresh()}],
      [()=>lab('Force',f.force==null?'off':RAR[f.force].name),b=>{f.force=f.force==null?0:f.force>=3?null:f.force+1;save();b.label.setText(lab('Force',f.force==null?'off':RAR[f.force].name))}],
      ['Bite now',()=>{if(G.fw.state==='wait'){this.closeModal();G.fw.biteNow()}else{f.biteNow=true;this.toast('Next cast bites right away.')}}],
      [()=>lab('Auto-win reel',f.autoWin?'ON':'OFF'),b=>{f.autoWin=!f.autoWin;save();b.label.setText(lab('Auto-win reel',f.autoWin?'ON':'OFF'))}],
      ['+5 each fish',()=>{Object.keys(FISH).forEach(k=>f.bag[k]=(f.bag[k]||0)+5);save();this.refresh()}],
      ['Skip 1 hour',()=>{st.toff=(st.toff||0)+3600000;save();this.refresh();this.toast('Skipped 1 hour')}],['New day (reset)',()=>{f.day='';fishDaily();this.refresh();this.toast('Daily reset!')}],
      [()=>lab('Ad-skip',st.dev.adSkip?'ON':'OFF'),b=>{st.dev.adSkip=!st.dev.adSkip;save();b.label.setText(lab('Ad-skip',st.dev.adSkip?'ON':'OFF'))}],
      [()=>lab('Free packs',st.dev.packs?'ON':'OFF'),b=>{st.dev.packs=!st.dev.packs;if(!st.dev.packs)f.autoOn=false;save();b.label.setText(lab('Free packs',st.dev.packs?'ON':'OFF'));this.refresh()}],
      ['Clear journal',()=>{f.log={};save()}],['Reset fishing',()=>{st.fish=freshFish(st.toff||0);save();this.closeModal(true);this.scene.restart()}]];
    const h=Math.min(this.H-u(16),u(130)+Math.ceil(items.length/2)*u(42));
    this.openModal(w,h,c=>{c.add(this.txt(0,-h/2+u(24),'Dev mode: fishing',20,'#4a2f22',{bold:true}));const bw=(w-u(36))/2;
      const L=this.scrollList(c,w-u(8),-h/2+u(42),h/2-u(84),Math.ceil(items.length/2)*u(42)+u(4));items.forEach(([l,fn],i)=>{const x=(i%2?1:-1)*(bw/2+u(4)),y=u(22)+Math.floor(i/2)*u(42);const b=this.button(x,y,bw,u(36),{label:typeof l==='function'?l():l,size:13,style:i>=10&&i<12?'btnSel':'btn',onTap:()=>fn(b)});L.add(b)});L.refresh();
      c.add(this.txt(0,h/2-u(60),'Odds, tokens and timings are first guesses from the economy doc.',11,'#6a4a3a',{wrap:w-u(30)}));
    })}/*@/dev*/
}
