class FishWorld extends Phaser.Scene{
  constructor(){super('fish')}
  create(){G.fw=this;this.time.addEvent({delay:1000,loop:true,callback:()=>seaApply(this,SEA_TEX.fish)});this.time.delayedCall(0,()=>seaApply(this,SEA_TEX.fish));this.state='idle';this.hold=false;this.space=false;this.timers=[];this.sag=5;this.bobOut=false;
    this.add.image(0,0,'pondGround').setOrigin(0).setDepth(-1000);
    // water: 4-frame Blender loop (~3.5 fps) with a very slow drift
    const wx=PC0*TS,wy=PR0*TS,ww=(PC1-PC0+1)*TS,wh=(PR1-PR0+1)*TS;
    this.water=this.add.tileSprite(wx,wy,ww,wh,'water_0').setOrigin(0).setDepth(-990).setTileScale(.5);this.wf=0;
    this.time.addEvent({delay:285,loop:true,callback:()=>{this.wf=(this.wf+1)%4;this.water.setTexture((this.riverFlow?'rwater_':this.lakeW?'lwater_':'water_')+this.wf)}});
    const shore=(k,c,r)=>this.add.image(c*TS,r*TS,'shore_'+k).setOrigin(0).setScale(.5).setDepth(-980);
    for(let c=PC0+1;c<PC1;c++){shore('n',c,PR0);shore('s',c,PR1)}for(let r=PR0+1;r<PR1;r++){shore('w',PC0,r);shore('e',PC1,r)}
    shore('nw',PC0,PR0);shore('ne',PC1,PR0);shore('sw',PC0,PR1);shore('se',PC1,PR1);
    this.applyLoc(true);
    if(0)FLILY.forEach(([k,c,r])=>{const s=this.add.image(c*TS+8,r*TS+8,'flily',k==='lily_pad'?0:1).setScale(.5).setDepth(-975);this.tweens.add({targets:s,angle:{from:-5,to:5},duration:2200+Math.random()*1400,yoyo:true,repeat:-1,ease:'Sine.InOut',delay:Math.random()*1500})});
    const PI={reeds:0,reeds_small:1,pond_rock:2,lily_pad_flower:3};
    if(0)FPROPS.forEach(([k,c,r])=>{const s=this.add.image(c*TS+8,(r+1)*TS,'fprops',PI[k]).setScale(.5).setOrigin(.5,1).setDepth(k==='lily_pad_flower'?-974:(r+1)*TS);
      if(k.startsWith('reeds'))this.tweens.add({targets:s,angle:{from:-3,to:3},duration:1700+Math.random()*900,yoyo:true,repeat:-1,ease:'Sine.InOut',delay:Math.random()*1500})});
    FDECOR.forEach(d=>{const s=this.add.image(d.x,d.y,d.k).setOrigin(.5,1).setDepth(d.y);if(d.k.startsWith('tree'))this.tweens.add({targets:s,scaleX:{from:1,to:1.03},duration:2200+Math.random()*1500,yoyo:true,repeat:-1,ease:'Sine.InOut',delay:Math.random()*2000})});
    for(let i=0;i<10;i++){const m=this.add.image(Math.random()*PW,40+Math.random()*(PH-40),'px').setDepth(9000).setTint(0xfff3a6).setAlpha(0);this.tweens.add({targets:m,alpha:{from:0,to:.8},y:'-=10',x:'+='+(Math.random()*10-5),duration:2600,yoyo:true,repeat:-1,delay:Math.random()*4000})}
    // dock (walkable middle of each 32x64 frame sits on row DR)
    for(let c=DC0;c<=DC1;c++)this.add.image(c*TS,DR*TS-8,'fdock',c===DC0?0:c===DC1?2:1).setOrigin(0).setScale(.5).setDepth(DR*TS-20);
    // farmer (96x80 frame, body cell x32..64, feet at native y64)
    this.add.ellipse(PLX,FEET,11,3,0x000000,.22).setDepth(DR*TS-10);
    this.pl=this.add.image(PLX-24,FEET-32,'ffarmer',FF.idle).setOrigin(0).setScale(.5).setDepth(FEET);this.pose='idle';
    // Fish Monger: stall back, Gus, stall front
    this.add.image(SX,SY,'stall',0).setOrigin(.5,1).setScale(.5).setDepth(SY-2);
    this.mg=this.add.image(SX,SY-8,'monger',0).setOrigin(.5,1).setScale(.5).setDepth(SY-1);this.tweens.add({targets:this.mg,scaleY:.51,duration:1100,yoyo:true,repeat:-1,ease:'Sine.InOut'});
    this.add.image(SX,SY,'stall',1).setOrigin(.5,1).setScale(.5).setDepth(SY);
    this.mBub=this.add.container(SX+15,SY-42).setDepth(SY+1);this.mBub.add(this.add.image(0,0,'bubble0').setOrigin(.5,1));this.mBub.add(this.add.image(0,-7.5,'token').setScale(.27));
    this.tweens.add({targets:this.mBub,y:SY-44,duration:700,yoyo:true,repeat:-1,ease:'Sine.InOut'});
    const z=this.add.zone(SX,SY-26,48,64).setInteractive();z.on('pointerdown',p=>{p.__ui=p.downTime;
      this.tapMonger()});
    // line, bobber, fx
    this.g=this.add.graphics().setDepth(FEET+2);
    this.bob=this.add.image(0,0,'fbob',0).setScale(.5).setVisible(false);
    this.sh=this.add.image(0,0,'fshadow').setAlpha(0).setVisible(false).setDepth(-955);
    this.excl=this.add.image(PLX,FEET-26,'bubble').setOrigin(.5,1).setDepth(800).setVisible(false);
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
    this.events.on('wake',this.enter,this);this.events.once('shutdown',()=>this.events.off('wake',this.enter,this));this.enter();
  }
  lakeDress(O){/* Misty Lake: pebbly banks, pines, cattails, a moored rowboat, drifting mist (thicker in the morning) */const nt=isNight(),mo=isMorn();
    for(let c=PC0;c<=PC1;c++){O(this.add.image(c*TS,PR0*TS,'lbank',0).setOrigin(0).setScale(.5).setDepth(-979));O(this.add.image(c*TS,PR1*TS,'lbank',1).setOrigin(0).setScale(.5).setDepth(-979))}
    [[9,9],[14,8],[22,9],[31,8],[37,9],[12,23],[30,23],[39,23]].forEach(([c,r])=>{const s=O(this.add.image(c*TS,(r+1)*TS,'lpine').setOrigin(.5,1).setScale(.5).setDepth((r+1)*TS));this.tweens.add({targets:s,angle:{from:-1,to:1},duration:2800+Math.random()*1500,yoyo:true,repeat:-1,ease:'Sine.InOut',delay:Math.random()*2000})});
    [['cat',11,11],['cat',26,11],['cat',38,20],['cat',19,20],['rock',34,12],['rock',16,19]].forEach(([k,c,r])=>{const s=O(this.add.image(c*TS+8,(r+1)*TS,k==='rock'?'lrock':'lcat').setScale(.5).setOrigin(.5,1).setDepth(k==='rock'?-970:(r+1)*TS));if(k==='cat')this.tweens.add({targets:s,angle:{from:-3,to:3},duration:1600+Math.random()*900,yoyo:true,repeat:-1,ease:'Sine.InOut',delay:Math.random()*1500})});
    {const bt=O(this.add.image(36*TS,17*TS,'lboat').setScale(.5).setDepth(-965));this.tweens.add({targets:bt,y:bt.y+1.5,angle:{from:-1.5,to:1.5},duration:2200,yoyo:true,repeat:-1,ease:'Sine.InOut'})}
    if(nt&&this.textures.exists('glow')){const m=O(this.add.image(30*TS,15*TS,'glow').setBlendMode(Phaser.BlendModes.ADD).setScale(1.4,.5).setTint(0xdfe8ff).setAlpha(.25).setDepth(-955));this.tweens.add({targets:m,alpha:.12,duration:2600,yoyo:true,repeat:-1})}
    const ma=mo?.26:.12;for(let i=0;i<9;i++){const y=(PR0+1+Math.random()*(PR1-PR0-1))*TS,x=(PC0+Math.random()*(PC1-PC0))*TS,e=O(this.add.ellipse(x,y,90+Math.random()*80,14+Math.random()*10,0xf2f6ff,ma*(.6+Math.random()*.4)).setDepth(-950));this.tweens.add({targets:e,x:x+80+Math.random()*60,alpha:{from:e.alpha,to:e.alpha*.3},duration:9000+Math.random()*6000,yoyo:true,repeat:-1,ease:'Sine.InOut',delay:Math.random()*3000})}}
  applyLoc(first){(this.locObjs||[]).forEach(o=>o.destroy());this.locObjs=[];const O=o=>{this.locObjs.push(o);return o},river=fishLoc()==='river',lake=fishLoc()==='lake',nl=nightLevel();this.lakeW=lake;if(nl.d>0)O(this.add.rectangle(0,0,PW,PH,0x1a2550,nl.d).setOrigin(0).setDepth(8500));const _x=0,PI={reeds:0,reeds_small:1,pond_rock:2,lily_pad_flower:3};
    this.water.setTint(river?0xa8d8ee:0xffffff);this.riverFlow=river;this.water.setTint(0xffffff);this.water.setTexture((river?'rwater_':lake?'lwater_':'water_')+(this.wf||0));if(!this.flowEv)this.flowEv=this.time.addEvent({delay:50,loop:true,callback:()=>{if(this.riverFlow)this.water.tilePositionX-=.5}});if(this.ground0===undefined)this.ground0=this.children.list.find(o=>o.texture&&o.texture.key==='pondGround');if(this.ground0)this.ground0.setTint(river?0xd8ecc8:lake?0xc4d4c8:0xffffff);
    if(lake){this.lakeDress(O);return}
    if(!river){FLILY.forEach(([k,c,r])=>{const s=O(this.add.image(c*TS+8,r*TS+8,'flily',k==='lily_pad'?0:1).setScale(.5).setDepth(-975));this.tweens.add({targets:s,angle:{from:-5,to:5},duration:2200+Math.random()*1400,yoyo:true,repeat:-1,ease:'Sine.InOut',delay:Math.random()*1500})});
      FPROPS.forEach(([k,c,r])=>{const s=O(this.add.image(c*TS+8,(r+1)*TS,'fprops',PI[k]).setScale(.5).setOrigin(.5,1).setDepth(k==='lily_pad_flower'?-974:(r+1)*TS));if(k.startsWith('reeds'))this.tweens.add({targets:s,angle:{from:-3,to:3},duration:1700+Math.random()*900,yoyo:true,repeat:-1,ease:'Sine.InOut',delay:Math.random()*1500})});return}
    for(let c=PC0;c<=PC1;c++){O(this.add.image(c*TS,PR0*TS,'rbank',0).setOrigin(0).setScale(.5).setDepth(-979));O(this.add.image(c*TS,PR1*TS,'rbank',1).setOrigin(0).setScale(.5).setDepth(-979))}
    RWILLOW.forEach(([c,r])=>{const s=O(this.add.image(c*TS,(r+1)*TS,'willow').setOrigin(.5,1).setScale(.5).setDepth((r+1)*TS));this.tweens.add({targets:s,scaleX:{from:.5,to:.515},duration:2600+Math.random()*1500,yoyo:true,repeat:-1,ease:'Sine.InOut',delay:Math.random()*2000})});
    const nt=isNight();RPROPS.forEach(([k,c,r])=>{const s=O(this.add.image(c*TS+8,(r+1)*TS,k==='rock'?'rrock':'nreeds').setScale(.5).setOrigin(.5,1).setDepth(k==='rock'?-970:(r+1)*TS));if(k!=='rock'){this.tweens.add({targets:s,angle:{from:-3,to:3},duration:1500+Math.random()*900,yoyo:true,repeat:-1,ease:'Sine.InOut',delay:Math.random()*1500});
      if(nt&&this.textures.exists('glow')){const g=O(this.add.image(s.x,s.y-20,'glow').setBlendMode(Phaser.BlendModes.ADD).setScale(.35).setTint(0x9fffe0).setAlpha(.6).setDepth(9000));this.tweens.add({targets:g,alpha:.25,duration:1400,yoyo:true,repeat:-1})}}});
    for(let i=0;i<7;i++){const y=(PR0+1.5+Math.random()*(PR1-PR0-2))*TS,x=(PC0+2+Math.random()*(PC1-PC0-4))*TS,l=O(this.add.rectangle(x,y,10+Math.random()*14,1,0xe8f6ff,.55).setDepth(-960));this.tweens.add({targets:l,x:x+60,alpha:{from:.55,to:0},duration:2400+Math.random()*1600,repeat:-1,delay:Math.random()*2000})}}
  enter(){if(G.fishDirty){G.fishDirty=false;this.cameras.main.setSize(this.scale.width,this.scale.height);this.fit()}this.cameras.main.fadeIn(320,30,20,20);Snd.setTrack('farm');Snd.startAmb();if(this.water)this.applyLoc();this.hold=false;this.space=false;if(this.state==='idle')this.setPose('idle')}
  fit(){const S=G.S,W=this.scale.width,H=this.scale.height,top=100*S,bot=112*S,ah=Math.max(120,H-top-bot);const z=Math.max(1.2,Math.min(W/160,ah/150));const c=this.cameras.main;c.setZoom(z);c.centerOn(FOCUS_X,FOCUS_Y-(top-bot)/2/z)}
  setPose(k){this.pose=k;this.pl.setFrame(FF[k])}
  holding(){return this.hold||this.space}
  tip(){const t=FTIP[FF[this.pose]]||FTIP[0];return{x:this.pl.x+t[0]*.5,y:this.pl.y+t[1]*.5}}
  later(ms,fn){const e=this.time.delayedCall(ms,fn);this.timers.push(e);return e}
  clearTimers(){this.timers.forEach(e=>e.remove(false));this.timers=[]}
  tapMonger(){const fu=G.fui;if(!fu||fu.modal||fu.blocking)return;this.tweens.add({targets:this.mg,scaleY:.43,scaleX:.55,duration:70,yoyo:true});Snd.tap(.9);haptic();if(this.state!=='idle'){fu.toast('Finish this cast first!');return}fu.openMonger()}
  tryCast(){if(this.state!=='idle')return false;const st=G.st,f=st.fish,fu=G.fui;if(fishSta()<STA_COST){Snd.nope();fu.noStamina();return false}
    fishDaily();f.sta-=STA_COST;/* Rob (Dec 16): a fish that got away bites again on the next cast */if(f.again){this.cur={...f.again};delete this.cur.go;f.again=null}/* Rob (Dec 18): the 'Whoa!' moment only the first time; a retry keeps cur.big */else this.cur=rollFish();save();fu.refresh();if(f.tut===0){f.tut=1;save();fu.hint(null)}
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
  cancel(){if(this.state!=='wait')return;this.clearTimers();const f=G.st.fish;f.sta=Math.min(fishMax(),fishSta()+STA_COST);if(this.cur&&this.cur.bait)f.bait++;save();this.tweens.add({targets:this.sh,alpha:0,duration:200});this.state='idle';this.reelIn()}
  update(t,dt){const s=Math.min(.05,dt/1000);this.water.tilePositionX+=dt*.0025;this.water.tilePositionY+=dt*.0008;
    if(this.state==='reel'){this.bob.x=this.bx0+Math.sin(t*.011)*2.2+Math.sin(t*.027);this.bob.y=this.by0+1+Math.sin(t*.017)*.8;
      this.sag+=(0-this.sag)*Math.min(1,s*6);if(Math.random()<s*1.6)this.emSplash.explode(2,this.bob.x,this.bob.y);this.sh.setPosition(this.bob.x+Math.sin(t*.02)*2,this.bob.y+3)}
    else{this.sag+=(5-this.sag)*Math.min(1,s*3);if(this.state==='wait'&&this.sh.visible){this.sh.x+=(this.bob.x-this.sh.x)*s*.45+Math.sin(t*.002)*.05;this.sh.y+=(this.bob.y+3-this.sh.y)*s*.45}}
    this.drawLine();
    const st=G.st,f=st.fish,fu=G.fui;
    if(f.autoOn&&ownAuto()&&this.state==='idle'&&fu&&!fu.modal&&!fu.blocking){this.autoT=(this.autoT||0)+dt;if(this.autoT>1200){this.autoT=0;if(fishSta()>=STA_COST)this.tryCast();else{f.autoOn=false;save();fu.toast('Auto-fishing paused: out of stamina.');fu.refresh()}}}else this.autoT=0}
  drawLine(){const g=this.g;g.clear();if(!(this.bob.visible&&this.bobOut)||this.pose==='catch')return;const tp=this.tip(),bx=this.bob.x,by=this.bob.y-2;g.lineStyle(.5,0xfffaf0,.85);
    new Phaser.Curves.QuadraticBezier(new Phaser.Math.Vector2(tp.x,tp.y),new Phaser.Math.Vector2((tp.x+bx)/2,Math.max(tp.y,by)+this.sag),new Phaser.Math.Vector2(bx,by)).draw(g,18)}
}

/* ================= FISHING: HUD, REEL MINIGAME, FISH MONGER ================= */
class FishUI extends BaseUI{
  constructor(){super('fishui')}
  create(){this.cameras.main.setRoundPixels(true); /* Rob: crisper menus */G.fui=this;this.modal=null;this.blocking=false;this.reeling=false;const W=this.scale.width,H=this.scale.height,u=v=>this.u(v),st=G.st,f=st.fish;this.W=W;this.H=H;
    this.input.on('pointerup',()=>{if(this.pressed)this.release(this.pressed,false)});
    // top bar
    this.backBtn=this.button(u(44),u(34),u(78),u(44),{label:'Farm',icon:'arrowL',iconScale:.55,size:14,onTap:()=>this.leave()});
    const bx=u(86),bw=Math.max(u(110),Math.min(u(150),W-u(86)-u(148)));this.staW=bw-u(32);this.staX=bx+u(26);
    this.staBg=this.slice(bx+bw/2,u(30),bw,u(26),'bar');this.img(bx+u(12),u(30),'hookIc',.55);
    this.staFill=this.add.rectangle(this.staX,u(30),this.staW,u(12),0x5fa8d8).setOrigin(0,.5);this.staHi=this.add.rectangle(this.staX,u(26),this.staW,u(3),0xb6e3f7).setOrigin(0,.5);
    this.staTxt=this.txt(this.staX+this.staW/2,u(31),'',11,'#ffffff',{stroke:'#3d2b2e',num:true});
    this.staSub=this.ntxt(bx+u(4),u(54),'',11,'#ffffff',{ox:0,stroke:'#3d2b2e'});
    this.tokChip=this.slice(W-u(96),u(34),u(84),u(34),'chip');this.tokIc=this.img(W-u(122),u(34),'token',.5);this.tokIc.base=this.tokIc.scaleX;this.tokTxt=this.txt(W-u(108),u(33),'0',17,'#bff3ee',{ox:0,stroke:'#3d2b2e',bold:true});this.gainWatch([[0,()=>G.st.fish.tok,W-u(90),u(56),'#bff3ee']]);
    this.musBtn=this.button(W-u(26),u(34),u(40),u(40),{icon:'gear',style:'btn',iconScale:.75,onTap:()=>this.openSettings()});
    // row 2: bucket, bait, refill ad (only when out of stamina), dev
    this.bag=this.add.container(u(10),u(84));this.bag.add(this.slice(u(30),0,u(60),u(30),'chip'));this.bag.add(this.img(u(16),0,'fish_perch',.6));this.bagTxt=this.txt(u(32),-u(1),'0',13,'#ffffff',{ox:0,stroke:'#3d2b2e',bold:true});this.bag.add(this.bagTxt);
    this.baitC=this.add.container(u(74),u(84));this.baitC.add(this.slice(u(24),0,u(48),u(30),'chip'));this.baitC.add(this.img(u(13),0,'bait',.55));this.baitTxt=this.txt(u(26),-u(1),'0',13,'#ffffff',{ox:0,stroke:'#3d2b2e',bold:true});this.baitC.add(this.baitTxt);
    this.adBtn=this.button(Math.max(u(176),bx+bw-u(44)),u(84),u(88),u(30),{label:'+30',icon:'tv',iconScale:.5,size:13,style:'btnSel',onTap:()=>this.adRefill()});
    if(DEV_BUILD)this.devBtn=this.button(W-u(114),u(80),u(44),u(44),{label:'DEV',style:'btnR',size:11,onTap:()=>this.devPanel()});
    this.colBtn=this.button(this.W-u(76),u(124),u(132),u(34),{label:' ',icon:'icBook',iconScale:.5,size:15,onTap:()=>{if(G.fw.state!=='idle'){this.toast('Finish this cast first!');return}this.logLoc=fishLoc();this.openMonger('log')}});this.colDot=this.add.circle(this.W-u(16),u(110),u(6),0xe8524a).setStrokeStyle(u(1.5),0xffffff).setDepth(5).setVisible(false);this.locBtn=this.button(this.W-u(76),u(162),u(132),u(30),{label:' ',size:12,onTap:()=>this.travel()});
    // bottom bar
    this.castBtn=this.button(W/2,H-u(52),u(150),u(60),{label:'Cast',style:'btnG',size:20,color:'#24401a',pitch:1.1,onTap:()=>G.fw.tryCast()});
    this.shopBtn=this.button(u(52),H-u(52),u(88),u(56),{label:'Shop',icon:'token',iconScale:.6,size:15,style:'btnT',color:'#173c3a',onTap:()=>{if(G.fw.state!=='idle'){this.toast('Finish this cast first!');return}this.openMonger()}});
    this.autoBtn=this.button(W-u(52),H-u(52),u(88),u(56),{label:'Auto',size:15,onTap:()=>this.autoTap()});this.autoLock=this.img(u(32),-u(18),'lock',.45);this.autoBtn.add(this.autoLock);
    // reel minigame
    const bh=this.bh=Math.max(u(140),Math.min(u(230),H-u(270))),rx=Math.min(W/2+u(118),W-u(46)),ry=H/2-u(6);
    this.reel=this.add.container(rx,ry).setDepth(40).setVisible(false);const ri=this.reelInner=this.add.container(0,0);this.reel.add(ri);
    ri.add(this.slice(0,0,u(74),bh+u(28),'panel'));
    ri.add(this.add.rectangle(-u(10),0,u(34),bh,0x2f5f8f).setStrokeStyle(Math.max(1,u(2)),0x3d2b2e));
    for(let i=1;i<6;i++)ri.add(this.add.rectangle(-u(10),-bh/2+bh*i/6,u(32),Math.max(1,u(1)),0x3f7fb8));
    this.zone=this.add.rectangle(-u(10),bh/2,u(30),bh*.3,0x8fdc5f,.9).setOrigin(.5,1).setStrokeStyle(Math.max(1,u(2)),0xd9f7b0);ri.add(this.zone);
    this.fishGhost=this.add.image(-u(10),0,'fish_perch').setScale(G.P*.3).setTintFill(0xffffff).setAlpha(0).setVisible(false);ri.add(this.fishGhost);/* Rob (Dec 19): big fish show where they'll swim next */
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
    this.staSub.setText(sta>=mx?'Stamina full!':sta<STA_COST?'Next cast in '+fmtT((STA_COST-sta)*staMs()):'Full in '+fmtT((mx-sta)*staMs()));
    if(this.tokShown==null||this.tokShown>f.tok)this.tokShown=f.tok;this.tokTxt.setText(String(this.tokShown));
    this.bagTxt.setText(String(Object.values(f.bag).reduce((a,b)=>a+b,0)));this.baitC.setVisible(f.bait>0);this.baitTxt.setText(String(f.bait));
    this.adBtn.setVisible(sta<STA_COST&&!f.adUsed);
    const s=G.fw?G.fw.state:'idle';this.castBtn.setVisible(s==='idle'||s==='cast'||s==='wait');this.castBtn.label.setText(s==='idle'?'Cast':'Waiting...');this.castBtn.setAlpha(s==='idle'&&sta>=STA_COST?1:.55);
    this.autoLock.setVisible(!ownAuto());this.autoBtn.bg.setTexture(f.autoOn&&ownAuto()?'btnSel':'btn');this.autoBtn.label.setText(f.autoOn&&ownAuto()?'Auto on':'Auto')}
  update(t,dt){this.rt=(this.rt||0)+dt;if(this.rt>500){this.rt=0;this.refresh()}
    const tg=this.hintTarget&&!this.modal&&this.hintTarget();if(tg){this.hand.setVisible(true);this.handBob+=.12;this.hand.setPosition(tg.x,tg.y+this.u(10)+Math.sin(this.handBob)*this.u(6))}else this.hand.setVisible(false);
    if(this.reeling)this.stepReel(Math.min(.05,dt/1000),t)}
  hint(msg,target){if(this.hintC){this.hintC.destroy();this.hintC=null}this.hintTarget=target||null;if(!msg)return;const u=v=>this.u(v);
    const c=this.add.container(this.W/2,u(222)).setDepth(30);const t=this.txt(0,0,msg,15,'#4a2f22',{wrap:Math.min(this.W-u(60),u(300))});c.add(this.slice(0,0,t.width+u(28),t.height+u(20),'panel'));c.add(t);this.hintC=c;
    c.setScale(.9).setAlpha(0);this.tweens.add({targets:c,scale:1,alpha:1,duration:220,ease:'Back.Out'});Snd.tone({f:880,d:.12,v:.05});Snd.tone({f:1320,d:.15,v:.04,t:.06})}
  noStamina(){const f=G.st.fish;this.tweens.add({targets:[this.staBg,this.staFill],x:'+='+this.u(4),duration:40,yoyo:true,repeat:2});
    this.toast('Not enough stamina.');/* Rob (Dec 18): no refill hint */
    if(this.adBtn.visible)this.tweens.add({targets:this.adBtn,scale:1.15,duration:150,yoyo:true,repeat:2})}
  leave(){const fw=G.fw;if(this.leaving||this.blocking)return;if(!(fw.state==='idle'||fw.state==='wait')){this.toast('Finish reeling first!');return}
    if(fw.state==='wait'){fw.cancel();this.toast('Line reeled in. Stamina refunded.')}
    this.closeModal(true);this.hint(null);this.leaving=true;Snd.whoosh(false);this.cameras.main.fadeOut(220,30,20,20);fw.cameras.main.fadeOut(220,30,20,20);
    this.time.delayedCall(240,()=>{this.leaving=false;const sm=this.scene;Snd.stopAmb();Snd.setTrack('farm');sm.sleep('fish');sm.sleep('fishui');sm.wake('farm');sm.wake('ui')})}
  // ---------- reel minigame ----------
  bigBite(cur,done){/* Rob: epic/legendary on the line gets an "oh boy, this one's big" moment before the reel */const u=v=>this.u(v),W=this.W,H=this.H,R=RAR[cur.r],leg=cur.r>=3,fw=G.fw,objs=[];this.reeling=false;haptic(leg?60:35);
    [0,1,2].forEach(i=>Snd.tone({f:Snd.n((leg?40:43)+i*(leg?4:3)),type:'triangle',d:.5,v:.09,t:i*.16}));this.time.delayedCall(560,()=>Snd.sting(cur.r));
    const fl=this.add.rectangle(0,0,W,H,R.hex,0).setOrigin(0).setDepth(70);objs.push(fl);this.tweens.add({targets:fl,alpha:{from:0,to:.32},duration:160,yoyo:true,repeat:leg?2:1});
    const vg=this.add.graphics().setDepth(70);vg.fillStyle(0x10141f,.38);vg.fillRect(0,0,W,u(70));vg.fillRect(0,H-u(70),W,u(70));vg.setAlpha(0);objs.push(vg);this.tweens.add({targets:vg,alpha:1,duration:200});
    if(fw&&fw.cameras)fw.cameras.main.shake(leg?700:450,leg?.006:.004);
    if(fw&&fw.bob&&fw.bob.visible){this.tweens.add({targets:fw.bob,angle:{from:-18,to:18},duration:70,yoyo:true,repeat:leg?11:7,onComplete:()=>fw.bob.setAngle(0)});
      const fc=fw.cameras.main,bp={x:(fw.bob.x-fc.worldView.x)*fc.zoom,y:(fw.bob.y-fc.worldView.y)*fc.zoom},ex=this.txt(bp.x,bp.y-u(34),'!!',30,R.col,{bold:true,stroke:'#3d2b2e'}).setDepth(72).setScale(.2);objs.push(ex);this.tweens.add({targets:ex,scale:1.2,duration:260,ease:'Back.Out',onComplete:()=>this.tweens.add({targets:ex,y:ex.y-u(6),duration:180,yoyo:true,repeat:-1})})}
    const t1=this.txt(W/2,H*.34,leg?'WHOA!!':'Whoa!',40,R.col,{bold:true,stroke:'#3d2b2e'}).setDepth(72).setScale(0);objs.push(t1);
    const t2=this.txt(W/2,H*.34+u(46),leg?'Something HUGE is biting!':'Something big is biting!',18,'#ffffff',{bold:true,stroke:'#3d2b2e'}).setDepth(72).setAlpha(0);this.fitW(t2,W-u(40));objs.push(t2);
    this.tweens.add({targets:t1,scale:1,duration:320,ease:'Back.Out',onComplete:()=>this.tweens.add({targets:t1,angle:{from:-4,to:4},duration:90,yoyo:true,repeat:5})});this.tweens.add({targets:t2,alpha:1,y:t2.y-u(6),delay:260,duration:240});
    const tot=leg?1900:1500;this.time.delayedCall(tot,()=>{this.tweens.add({targets:objs,alpha:0,duration:220,onComplete:()=>objs.forEach(o=>o.destroy())});done()})}
  startReel(cur){const st=G.st,f=st.fish,rod=RODS[f.rod];this.cur=cur;
    if(cur.r>=2&&!cur.big){cur.big=1;this.bigBite(cur,()=>this.startReel(cur));return}
    if(f.autoOn&&ownAuto()&&cur.r>=2&&!cur.go){/* Rob (Dec 16): auto-fishing stops on a rare bite and waits for the player to tap Reel In */this.reelBtnShow(cur);return}
    if(f.tut>=2&&f.log[cur.sp]>0){/* Rob: a fish you've caught before lands without the reel mini-game */this.rs={auto:false,R:RAR[cur.r],known:1};this.reeling=false;Snd.tap&&Snd.tap(1.3);this.time.delayedCall(350,()=>this.reelEnd(true));return}
    /* Rob (Dec 18): the fish starts inside the green bar and stays calm for a moment */this.rs={z:0,v:0,zs:BASE_ZONE*rod.zone,fp:BASE_ZONE*rod.zone/2,ft:BASE_ZONE*rod.zone/2,calm:1.6,nextT:.6,dash:1,p:.3,clk:0,auto:f.autoWin||(f.autoOn&&ownAuto()&&cur.r<=1),R:RAR[cur.r],pat:cur.r>=2?bigPat(cur.sp):null,pi:0,ph:'hold',pt:1.6};if(this.fishGhost)this.fishGhost.setVisible(false).setAlpha(0);
    this.zone.setSize(this.u(30),this.rs.zs*this.bh);this.reeling=true;this.reel.setVisible(true).setScale(.6).setAlpha(0);this.tweens.add({targets:this.reel,scale:1,alpha:1,duration:200,ease:'Back.Out'});
    this.reelHint.setText(this.rs.auto?'Auto-reeling...':((navigator.maxTouchPoints>0?'Hold to reel':'Hold mouse or Space')));
    if(f.tut<=1&&!this.rs.auto){this.hint('Hold to raise the bar.\nKeep the fish inside!');/* Rob (Dec 18): the reel panel hid the guide; keep it above the panel */if(this.hintC){const s0=this.reel.scale,h0=this.hintC.scale;this.reel.setScale(1);this.hintC.setScale(1);const rb=this.reel.getBounds(),hb=this.hintC.getBounds();this.reel.setScale(s0);this.hintC.setScale(h0);if(hb.bottom>rb.top-this.u(6))this.hintC.y-=hb.bottom-(rb.top-this.u(6))}if(!f.reelIntro){this.rs.wait=1;this.rs.waitT=now()+1200;this.reelHint.setText('Tap and hold to start')}} /* Rob: first reel waits so the player can read the rules */
    this.refresh()}
  reelBtnShow(cur){if(this.reelBtn)this.reelBtn.destroy();const u=v=>this.u(v);Snd.chime&&Snd.chime();haptic(20);
    const b=this.button(this.W/2,this.H-u(150),u(180),u(54),{label:'Reel In',style:'btnSel',size:20,pitch:1.1,onTap:()=>{if(this.reelBtn!==b)return;this.reelBtn=null;b.destroy();cur.go=1;this.startReel(cur)}});b.setDepth(60);this.reelBtn=b;
    b.setScale(0);this.tweens.add({targets:b,scale:1,duration:260,ease:'Back.Out',onComplete:()=>{if(b.active)this.tweens.add({targets:b,scale:1.08,duration:500,yoyo:true,repeat:-1,ease:'Sine.InOut'})}});this.refresh()}
  stepReel(s,t){const r=this.rs,R=r.R,bh=this.bh;if(r.wait){const h=G.fw.holding();if(r.wait===1&&!h&&now()>=r.waitT)r.wait=2;else if(r.wait===2&&h){r.wait=0;G.st.fish.reelIntro=1;save();this.reelHint.setText((navigator.maxTouchPoints>0?'Hold to reel':'Hold mouse or Space'))}if(r.wait)return}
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
  /* Rob (Dec 19): epic/legendary fish swim a set dance per species that repeats: rest at a spot, wiggle + show a ghost where they'll go next, then glide there */
  stepPat(r,R,s){const g=this.fishGhost,bh=this.bh;r.pt-=s;
    if(r.ph==='hold'){if(r.pt<=0){r.ft=r.pat[r.pi%r.pat.length];r.pi++;r.ph='tele';r.pt=R.tele;g.setVisible(true).setY(bh/2-r.ft*bh).setAlpha(0);this.tweens.add({targets:g,alpha:.6,duration:160})}}
    else if(r.ph==='tele'){if(r.pt<=0)r.ph='move'}
    else{const d=r.ft-r.fp;r.fp+=Math.sign(d)*Math.min(Math.abs(d),R.glide*s);if(Math.abs(r.ft-r.fp)<.002){r.fp=r.ft;r.ph='hold';r.pt=R.rest;this.tweens.add({targets:g,alpha:0,duration:160,onComplete:()=>{if(r.ph!=='tele')g.setVisible(false)}})}}}
  reelEnd(win){this.reeling=false;if(this.fishGhost)this.fishGhost.setVisible(false);const cur=this.cur,st=G.st,f=st.fish,auto=this.rs.auto;this.tweens.add({targets:this.reel,scale:.6,alpha:0,duration:180,onComplete:()=>this.reel.setVisible(false)});
    if(f.tut<=1)this.hint(null);
    if(win){const fd=FISH[cur.sp],isNew=!(f.log[cur.sp]>0),jt0=jTier(cur.sp);qProg('fish');if(f.tut>1&&Math.random()<CHEST_P[fd.r]+jb('moonkoi'))this.chestNext=1;{const pm=petDrop(fd.r);if(pm)this.time.delayedCall(2400,()=>{this.toast(`Found a ${PET_MATS[pm].name}!`);Snd.chime()})}f.bag[cur.sp]=(f.bag[cur.sp]||0)+1;const wasOpen=riverOpen();f.log[cur.sp]=(f.log[cur.sp]||0)+1;if(isNew)f.npity=0;this.gainPop(this.bag.x+this.u(34),this.bag.y+this.u(25),1);if(!wasOpen&&riverOpen())this.time.delayedCall(2600,()=>{this.toast('Willow River is open!');Snd.level();this.refresh()});st.xp+=fd.xp;save();Snd.splash(true);haptic(12);
      G.fw.landFish(cur.sp,()=>{if((auto&&f.autoOn&&cur.r<=1)||(!isNew&&cur.r<=1&&f.tut>=2)){ /* repeat common/uncommon catches: quick toast, no popup (review Dec 14) */Snd.sting(cur.r);this.toast(`Caught a ${fd.name}! +${fd.xp} XP`);this.time.delayedCall(800,()=>{G.fw.afterCatch();this.refresh();if(this.chestNext)this.time.delayedCall(300,()=>this.showChest())})}else this.showCatch(cur,isNew)})}
    else{/* Rob (Dec 16): a miss costs no stamina, and the same fish bites on the next cast */fishSta();f.sta=Math.min(fishMax(),f.sta+STA_COST);f.again={...cur};save();Snd.escape();G.fw.escape();this.toast(cur.r>=2?'Something big got away! Cast again, it\'s still there.':'It got away! Cast again, no stamina used.')}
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
    const r={gold:Math.round((40+L*15)*(1+Math.random())/5)*5,tok:5+Math.floor(Math.random()*16),bait:Math.random()<.35?1:0,mat:st.pet&&st.pet.has&&Math.random()<.25?'scale':null};
    st.stats=st.stats||{};st.stats.chest=(st.stats.chest||0)+1;st.gold+=r.gold;f.tok+=r.tok;f.bait=(f.bait||0)+r.bait;if(r.mat){const p=petSt();p.mats[r.mat]=(p.mats[r.mat]||0)+1}save();achCheck();
    Snd.splash(true);Snd.treasureFound();this.openModal(w,h,c=>{c.add(this.txt(0,-h/2+u(28),'Treasure chest!',21,'#4a2f22',{bold:true}));
      const ch=this.img(0,-u(20),'chestC',2.4);c.add(ch);ch.setScale(0);this.tweens.add({targets:ch,scale:G.P*1.2,duration:380,ease:'Back.Out'});const wob=this.tweens.add({targets:ch,angle:{from:-4,to:4},duration:180,yoyo:true,repeat:-1});
      const lines=[`${r.gold} gold`,`${r.tok} Fishy Tokens`].concat(r.bait?['1 Shiny Bait']:[],r.mat?['1 Glimmer Scale']:[]);const out=this.txt(0,u(62),'',13,'#4a2f22',{bold:true});out.setVisible(false);c.add(out);
      let opened=false;const b=this.button(0,h/2-u(34),u(140),u(44),{label:'Open it!',style:'btnG',size:18,color:'#24401a',onTap:()=>{if(opened){this.closeModal();this.refresh();return}opened=true;wob.stop();ch.setAngle(0);ch.setTexture('items14',8);this.tweens.add({targets:ch,scale:G.P*1.35,duration:160,yoyo:true});Snd.chestOpen();haptic(25);
        const m=ch.getWorldTransformMatrix();this.flyTokens&&this.flyTokens(r.tok,m.tx,m.ty);out.setText(lines.join('\n')).setVisible(true);b.label.setText('Sweet!');this.refresh()}});c.add(b)},{lock:true,keep:true}) /* Rob (Dec 18): only the button closes the chest */}
  flyTokens(n,sx,sy){const tx=this.tokIc.x,ty=this.tokIc.y,count=Math.min(12,Math.max(1,n));let arrived=0;const per=n/count;
    for(let i=0;i<count;i++){const c=this.img(sx,sy,'token',.55).setDepth(95);const ox=(Math.random()-.5)*this.u(90),oy=(Math.random()-.5)*this.u(60);
      this.tweens.chain({targets:c,tweens:[{x:sx+ox,y:sy+oy,duration:220,ease:'Quad.Out'},{x:tx,y:ty,duration:450,delay:i*45,ease:'Quad.In',onComplete:()=>{c.destroy();arrived++;const f=G.st.fish;this.tokShown=arrived===count?f.tok:Math.min(f.tok,Math.round(this.tokShown+per));this.tokTxt.setText(String(this.tokShown));Snd.token(i);{const ti=this.tokIc;this.tweens.killTweensOf(ti);ti.setScale(ti.base);this.tweens.add({targets:ti,scale:ti.base*1.3,duration:60,yoyo:true,onComplete:()=>ti.setScale(ti.base)})}}}]})}}
  travel(){const f=G.st.fish,fw=G.fw;if(fw.state!=='idle'){this.toast('Finish this cast first!');return}f.again=null;if(!riverOpen()){this.toast('Catch every Lily Pond fish to open Willow River.');this.openMonger('log');return}
    f.loc=nextLoc(fishLoc());save();Snd.whoosh(true);fw.cameras.main.fadeOut(220,30,20,20);fw.time.delayedCall(240,()=>{fw.applyLoc();fw.cameras.main.fadeIn(320,30,20,20);this.refresh();
      if(f.loc==='lake'){this.toast('Misty Lake')}if(f.loc==='river'){this.toast('Willow River')}})}
  // ---------- monetization stubs (only ever opened by the player's own tap) ----------
  adRefill(){const st=G.st,f=st.fish;fishDaily();if(f.adUsed){this.toast('Back at midnight ET.');return}
    const give=()=>{fishSta();f.sta=Math.min(fishMax(),f.sta+AD_STA);f.adUsed=true;save();Snd.chime();Snd.coin();this.toast('+30 stamina!');this.refresh()};
    this.watchAd(give)}
  autoTap(){const st=G.st,f=st.fish;
    if(!ownAuto()){this.buyStub('autoFish',()=>{f.autoOn=true;save();this.toast('Auto-fishing unlocked!');this.refresh()});return}
    f.autoOn=!f.autoOn;save();this.toast(f.autoOn?'Auto-fishing on.':'Auto-fishing off.');this.refresh()}
  // ---------- Fish Monger ----------
  openMonger(tab='sell'){const u=v=>this.u(v),st=G.st,f=st.fish,w=Math.min(this.W-u(16),u(340)),h=Math.min(this.H-u(24),u(500));fishDaily();if(f.tut===2&&f.jHint===1&&tab==='log'){this.hint(null)}else if(f.tut===2&&f.jHint!==1){f.tut=3;save();this.hint(null)}
    const lines=['Fresh catch? I pay in Fishy Tokens!','The pond\'s lively today.','Folks say a Sunscale Koi glows near the reeds...','A better rod makes your green bar bigger!',`Today's deal: ${BOOSTS[f.deal].name} is on sale!`];
    this.openModal(w,h,c=>{const port=this.portrait(-w/2+u(38),-h/2+u(54),'gus',0,u(54));c.add(port);this.tweens.add({targets:port,y:port.y-u(3),duration:500,yoyo:true,repeat:-1,ease:'Sine.InOut'});
      c.add(this.txt(-w/2+u(72),-h/2+u(28),'Gus the Fish Monger',16,'#4a2f22',{ox:0,bold:true}));
      /* Rob (Dec 18): no flavor lines *//* long quotes wrap downward, never up into the name */
      c.add(this.slice(w/2-u(46),-h/2+u(58),u(72),u(28),'chip'));c.add(this.img(w/2-u(70),-h/2+u(58),'token',.45));this.mTok=this.txt(w/2-u(60),-h/2+u(57),String(f.tok),13,'#bff3ee',{ox:0,stroke:'#3d2b2e',bold:true});c.add(this.mTok);
      const tabs=[['sell','Sell'],['rod','Rod'],['boost','Boosts'],['log','Journal']],tw=(w-u(28))/4;this.mTabs={};
      tabs.forEach(([k,l],i)=>{const b=this.button(-w/2+u(14)+tw*i+tw/2,-h/2+u(104),tw-u(4),u(32),{label:l,size:13,onTap:()=>this.monTab(k)});c.add(b);this.mTabs[k]=b;if(k==='log'){const d=this.add.circle(tw/2-u(8),-u(12),u(5),0xe8524a).setStrokeStyle(u(1.5),0xffffff);b.add(d);b.dot=d;d.setVisible(jAny())}});
      this.mBody=this.add.container(0,0);c.add(this.mBody);this.mW=w;this.mH=h;
    });
    this.monTab(tab)}
  monTab(tab){const u=v=>this.u(v);this.mTab=tab;if(this.mTabs&&this.mTabs.log&&this.mTabs.log.dot)this.mTabs.log.dot.setVisible(jAny());Object.entries(this.mTabs).forEach(([k,b])=>b.bg.setTexture(k===tab?'btnSel':'btn'));this.mBody.removeAll(true);this.mTok.setText(String(G.st.fish.tok));
    const y0=-this.mH/2+u(128),y1=this.mH/2-u(14);({sell:this.secSell,rod:this.secRod,boost:this.secBoost,log:this.secLog})[tab].call(this,this.mBody,y0,y1)}
  secSell(b,y0,y1){const f=G.st.fish,u=v=>this.u(v),w=this.mW,ks=Object.keys(FISH).filter(k=>(f.bag[k]||0)>0);
    if(!ks.length){b.add(this.txt(0,(y0+y1)/2-u(10),'Your bucket is empty.',14,'#6a4a3a',{wrap:w-u(40)}));return}
    const total=ks.reduce((a,k)=>a+f.bag[k]*FISH[k].tok,0);
    const all=this.button(0,y0+u(20),w-u(40),u(38),{style:'btnG',onTap:()=>this.sellFish(ks,all)});const al=this.ntxt(-u(8),-u(1),`Sell all for ${total}`,15,'#24401a',{bold:true});all.add(al);all.add(this.img(al.width/2+u(6),0,'token',.5));b.add(all);
    const step=Math.min(u(36),(y1-y0-u(52))/ks.length);
    ks.forEach((k,i)=>{const y=y0+u(62)+i*step,fd=FISH[k];b.add(this.slice(0,y,w-u(24),step-u(4),'chip'));b.add(this.img(-w/2+u(32),y,'fish_'+k,.75));
      b.add(this.txt(-w/2+u(54),y-u(1),fd.name,13,RAR[fd.r].col,{ox:0,stroke:'#3d2b2e',bold:true}));
      b.add(this.txt(u(26),y,'x'+f.bag[k],13,'#ffffff',{ox:0,stroke:'#3d2b2e'}));b.add(this.img(u(66),y,'token',.35));b.add(this.txt(u(74),y,String(fd.tok),12,'#bff3ee',{ox:0,stroke:'#3d2b2e'}));
      const sb=this.button(w/2-u(42),y,u(56),Math.min(u(26),step-u(8)),{label:'Sell',style:'btnSel',size:13,onTap:()=>this.sellFish([k],sb)});b.add(sb)})}
  sellFish(ks,btn){const f=G.st.fish;let n=0;ks.forEach(k=>{n+=(f.bag[k]||0)*FISH[k].tok;f.bag[k]=0});if(!n)return;const m=btn.getWorldTransformMatrix();f.tok+=n;save();Snd.buy();haptic(10);this.flyTokens(n,m.tx,m.ty);this.monTab('sell');this.refresh()}
  oddsRow(b,y,odds,dark){const w=this.mW,u=v=>this.u(v),sp=(w-u(48))/4;odds.forEach((o,i)=>{const x=-w/2+u(24)+sp*i;b.add(this.add.rectangle(x+u(6),y,u(9),u(9),RAR[i].hex).setStrokeStyle(Math.max(1,u(1)),0x3d2b2e));b.add(this.txt(x+u(14),y,o+'%',10,dark?'#4a2f22':'#ffffff',{ox:0,num:true,stroke:dark?undefined:'#3d2b2e'}))})}
  secRod(b,y0,y1){const f=G.st.fish,u=v=>this.u(v),w=this.mW,cur=RODS[f.rod],nx=RODS[f.rod+1];let y=y0+u(34);
    b.add(this.slice(0,y,w-u(24),u(62),'chip'));b.add(this.img(w/2-u(34),y-u(14),'fitems',0).setFrame([0,0,1,1,2][f.rod]).setScale(G.P*.45));b.add(this.txt(-w/2+u(24),y-u(15),'Your rod: '+cur.name,14,'#ffffff',{ox:0,stroke:'#3d2b2e',bold:true}));this.oddsRow(b,y+u(12),cur.odds);
    y+=u(84);
    if(nx){b.add(this.slice(0,y,w-u(24),u(96),'panel'));b.add(this.txt(-w/2+u(24),y-u(30),'Upgrade: '+nx.name,14,'#4a2f22',{ox:0,bold:true}));b.add(this.ntxt(-w/2+u(24),y-u(8),nx.perk,12,'#367a7c',{ox:0,bold:true}));this.oddsRow(b,y+u(22),nx.odds,true);
      const buy=this.button(w/2-u(56),y-u(18),u(84),u(34),{label:String(nx.cost),icon:'token',iconScale:.45,style:'btnG',size:14,color:'#24401a',onTap:()=>this.buyRod()});this.setEnabled(buy,f.tok>=nx.cost);b.add(buy)}
    else b.add(this.txt(0,y,'Max level',14,'#4a2f22',{bold:true}));
    y+=u(98);b.add(this.slice(0,y,w-u(24),u(62),'chip'));b.add(this.img(-w/2+u(34),y,'bait',.8));b.add(this.txt(-w/2+u(54),y-u(11),'Shiny Bait',14,'#ffffff',{ox:0,stroke:'#3d2b2e',bold:true}));
    b.add(this.ntxt(-w/2+u(54),y+u(11),'Rare or better · own '+f.bait,11,'#e2cb9c',{ox:0}));
    const bb=this.button(w/2-u(50),y,u(72),u(32),{label:String(BAIT_COST),icon:'token',iconScale:.4,style:'btnG',size:13,color:'#24401a',onTap:()=>this.buyBait()});this.setEnabled(bb,f.tok>=BAIT_COST);b.add(bb)}
  buyRod(){const f=G.st.fish,nx=RODS[f.rod+1];if(!nx||f.tok<nx.cost)return;fishSta();f.tok-=nx.cost;f.rod++;this.tokShown=f.tok;save();Snd.buy();Snd.level();haptic(15);this.toast(`New rod: ${nx.name}! ${nx.perk}.`);this.monTab('rod');this.refresh()}
  buyBait(){const f=G.st.fish;if(f.tok<BAIT_COST)return;f.tok-=BAIT_COST;f.bait++;this.tokShown=f.tok;save();Snd.buy();this.monTab('rod');this.refresh()}
  secBoost(b,y0,y1){const f=G.st.fish,u=v=>this.u(v),w=this.mW,now_={green:r=>`-${r*4}% grow time`,lucky:r=>`${r*4}% double harvest`,friendly:r=>`+${r*5}% order gold`,quick:r=>`+${r} extra plots`};
    const step=Math.min(u(66),(y1-y0)/4);
    Object.entries(BOOSTS).forEach(([k,bd],i)=>{const y=y0+step/2+i*step,rk=f.boost[k];b.add(this.slice(0,y,w-u(24),step-u(6),'chip'));
      b.add(this.txt(-w/2+u(24),y-u(10),bd.name,14,'#ffffff',{ox:0,stroke:'#3d2b2e',bold:true}));b.add(this.ntxt(-w/2+u(24),y+u(10),bd.eff,10,'#e2cb9c',{ox:0}));
      for(let j=0;j<5;j++)b.add(this.add.rectangle(u(14)+j*u(12),y-u(10),u(9),u(9),j<rk?0xf5c542:0x5b3f33).setStrokeStyle(Math.max(1,u(1)),0x3d2b2e));
      if(rk<5){const cost=boostCost(k);const bb=this.button(w/2-u(50),y+u(9),u(72),u(30),{label:String(cost),icon:'token',iconScale:.4,style:'btnG',size:13,color:'#24401a',onTap:()=>this.buyBoost(k)});this.setEnabled(bb,f.tok>=cost);b.add(bb);
        if(f.deal===k)b.add(this.ntxt(w/2-u(50),y-u(16),'Deal -20%',10,'#ffffff',{stroke:'#d9534f',bold:true}))}
      else b.add(this.txt(w/2-u(50),y+u(6),'MAX',14,'#f5c542',{stroke:'#3d2b2e',bold:true}))})}
  buyBoost(k){const f=G.st.fish,c=boostCost(k);if(c==null||f.tok<c)return;f.tok-=c;f.boost[k]++;this.tokShown=f.tok;save();Snd.buy();haptic(12);this.toast(`${BOOSTS[k].name} is now rank ${f.boost[k]}!`);this.monTab('boost');this.refresh()}
  secLog(b,y0,y1){const f=G.st.fish,u=v=>this.u(v),w=this.mW,L=this.logLoc||fishLoc(),ks=Object.keys(FISH).filter(k=>(FISH[k].loc||'pond')===L),got=ks.filter(k=>f.log[k]>0).length;
    if(riverOpen()||L!=='pond'){const o=nextLoc(L);if(o!==L)b.add(this.button(w/2-u(56),y0+u(8),u(92),u(24),{label:FLOC[o].name+' >',size:10,onTap:()=>{this.logLoc=o;this.monTab('log')}}));b.add(this.fitW(this.ntxt(-w/2+u(16),y0+u(8),L==='river'&&!lakeOpen()?`River ${got}/${ks.length}, then Lv ${LAKE_UNLOCK}: Misty Lake`:`${FLOC[L].name}: ${got} of ${ks.length}`,11,'#4a2f22',{ox:0,bold:true}),w-u(140)))}
    else b.add(this.fitW(this.txt(0,y0+u(8),`Caught ${got} of ${ks.length}`,11,'#4a2f22',{bold:true}),w-u(24)));
    const step=(y1-y0-u(22))/ks.length;
    ks.forEach((k,i)=>{const y=y0+u(22)+step/2+i*step,has=f.log[k]>0,fd=FISH[k],J=JOURNAL[k],t=jTier(k),n=f.log[k]||0;b.add(this.slice(0,y,w-u(24),step-u(4),'chip'));
      const im=this.img(-w/2+u(32),y,'fish_'+k,.8);if(!has)im.setTintFill(0x2a1d1a);b.add(im);
      b.add(this.txt(-w/2+u(54),y-u(9),has?fd.name:'???',12,has?RAR[fd.r].col:'#9a8a80',{ox:0,stroke:'#3d2b2e',bold:true}));
      b.add(this.ntxt(-w/2+u(54),y+u(9),has?J.eff(jPct(jb(k)||(jCan(k)?jTier(k)*J.per:J.per))):fd.cond==='rain'?'Bites only in the rain':fd.cond==='night'?'Bites only at night':fd.cond==='morn'?'Bites only in the morning':'Catch one to reveal its bonus',10,t?'#bff3ee':'#f6e7c8',{ox:0,stroke:'#3d2b2e'}));
      const tc=jCl(k);for(let p=0;p<JT.length;p++)b.add(this.add.rectangle(w/2-u(84)+p*u(11),y-u(9),u(8),u(8),p<tc?0xf5c542:p<t?0xfff3a6:0x5b3f33).setStrokeStyle(Math.max(1,u(1)),0x3d2b2e));
      if(jCan(k)){/* Rob (Dec 18): Claim covers the 5 tier boxes and the count, flush inside its row */const cb=this.button(w/2-u(53),y,u(74),Math.min(u(40),step-u(12)),{label:'Claim',style:'btnG',size:12,color:'#24401a',onTap:()=>{const f=G.st.fish;jcSt()[k]=jTier(k);if(f.jHint===1)f.jHint=2;save();Snd.chime();Snd.level();haptic(15);const m=cb.getWorldTransformMatrix();this.flyStars&&this.flyStars(m.tx,m.ty);this.toast(J.eff(jPct(jb(k))));this.monTab('log');this.refresh()}});b.add(cb);this.tweens.add({targets:cb,scale:1.06,duration:500,yoyo:true,repeat:-1,ease:'Sine.InOut'})}
      else b.add(this.ntxt(w/2-u(18),y+u(9),t>=JT.length?'MAX':`${n}/${JT[t]}`,10,'#ffffff',{ox:1,stroke:'#3d2b2e'}))})}
  // ---------- dev ----------
  devPanel(){const st=G.st,f=st.fish,u=v=>this.u(v),w=Math.min(this.W-u(16),u(340));const lab=(s,v)=>s+': '+v;
    const items=[
      ['Fill stamina',()=>{f.sta=fishMax();f.t=now();save();this.refresh()}],['Empty stamina',()=>{f.sta=0;f.t=now();save();this.refresh()}],
      ['Treasure chest now',()=>{this.closeModal(true);this.time.delayedCall(200,()=>this.showChest())}],['+50 tokens',()=>{f.tok+=50;this.tokShown=f.tok;save();this.refresh()}],['+500 tokens',()=>{f.tok+=500;this.tokShown=f.tok;save();this.refresh()}],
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
    })}
}
