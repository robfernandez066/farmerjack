/* ================= LUMBERJACKING: FOREST WORLD ================= */
class LumWorld extends Phaser.Scene{
  constructor(){super('lum')}
  create(){G.lw=this;this.time.addEvent({delay:1000,loop:true,callback:()=>seaApply(this,SEA_TEX.lum)});this.time.delayedCall(0,()=>seaApply(this,SEA_TEX.lum));this.felling=false;this.growing=false;this.nextSwing=0;const l=G.st.lum;
    this.add.image(0,0,'forestGround').setOrigin(0).setDepth(-1000);
    LDECOR.forEach(d=>{const [sh,fr,oy]=LPROP[d.k],s=this.add.image(d.x,d.y,sh,fr).setOrigin(.5,oy).setScale(.5).setDepth(d.y);if(sh==='lbg')this.tweens.add({targets:s,scaleX:{from:.5,to:.515},duration:2400+Math.random()*1500,yoyo:true,repeat:-1,ease:'Sine.InOut',delay:Math.random()*2000})});
    for(let i=0;i<12;i++){const m=this.add.image(Math.random()*LW,30+Math.random()*(LH-40),'px').setDepth(9000).setTint(0xfff3a6).setAlpha(0);this.tweens.add({targets:m,alpha:{from:0,to:.8},y:'-=10',x:'+='+(Math.random()*10-5),duration:2800,yoyo:true,repeat:-1,delay:Math.random()*4000})}
    // Oakley's stall: back, Oakley, front, log pile, speech bubble
    this.add.image(LSX,LSY,'lstall',0).setOrigin(.5,1).setScale(.5).setDepth(LSY-2);
    this.npc=this.add.image(LSX,LSY-8.5,'ljk',0).setOrigin(.5,1).setScale(.5).setDepth(LSY-1);this.tweens.add({targets:this.npc,scaleY:.515,duration:1100,yoyo:true,repeat:-1,ease:'Sine.InOut'});
    this.add.image(LSX,LSY,'lstall',1).setOrigin(.5,1).setScale(.5).setDepth(LSY);
    this.add.image(LSX+28,LSY+6,'lprops',6).setOrigin(.5,.84).setScale(.5).setDepth(LSY+6);
    this.sBub=this.add.container(LSX+16,LSY-44).setDepth(LSY+1);this.sBub.add(this.add.image(0,0,'bubble0').setOrigin(.5,1));this.sBub.add(this.add.image(0,-7.5,'litems',1).setScale(.32));
    this.tweens.add({targets:this.sBub,y:LSY-46,duration:700,yoyo:true,repeat:-1,ease:'Sine.InOut'});
    this.shopZone=this.add.zone(LSX,LSY-22,40,46).setInteractive();this.shopZone.on('pointerdown',p=>{p.__ui=p.downTime;const lu=G.lui;if(!lu||lu.modal||lu.blocking)return;
      this.tweens.add({targets:this.npc,scaleY:.44,scaleX:.56,duration:70,yoyo:true});Snd.tap(.9);haptic();lu.tryShop()});
    if(G.st.level>=PIG_UNLOCK&&this.textures.exists('pig21'))this.makePig();
    // the choppable tree, its stump and hit pips
    this.tree=this.add.image(TRX,TRY,'ltree',TF.idle).setOrigin(.5,80/96).setScale(.5).setDepth(TRY);
    this.pips=[0,1,2].map(i=>this.add.image(TRX+(i-1)*8,TRY-46,'pip0').setDepth(9100).setVisible(false));
    this.glowFx=this.add.particles(0,0,'pGlow',{x:{min:TRX-14,max:TRX+14},y:{min:TRY-38,max:TRY-14},speedY:{min:-12,max:-4},lifespan:1400,alpha:{start:1,end:0},frequency:180,emitting:false}).setDepth(TRY+5);
    // farmer + axe (placeholder: v1 farmer facing right with a swinging axe)
    this.add.ellipse(LPX,TRY,11,3,0x000000,.22).setDepth(-900);
    this.pl=this.add.image(LPX,TRY+1,'lfarmer',0).setScale(.5).setOrigin(.5,1).setDepth(TRY+1);this.pose='idle';
    this.emChip=this.add.particles(0,0,'lchips',{frame:[0,1,2],scale:.5,speed:{min:40,max:110},angle:{min:190,max:330},gravityY:300,lifespan:650,rotate:{min:0,max:360},emitting:false}).setDepth(950);
    this.emBark=this.add.particles(0,0,'pBark',{speed:{min:20,max:70},angle:{min:200,max:320},gravityY:300,lifespan:550,emitting:false}).setDepth(950);
    this.emLeaf=this.add.particles(0,0,'lchips',{frame:[3,4],scale:.5,speedX:{min:-25,max:25},speedY:{min:-10,max:15},gravityY:28,lifespan:1500,alpha:{start:1,end:0},rotate:{min:0,max:360},emitting:false}).setDepth(951);
    this.emDust=this.add.particles(0,0,'pDust',{speed:{min:10,max:45},angle:{min:180,max:360},gravityY:40,lifespan:700,alpha:{start:.9,end:0},scale:{start:1.5,end:.5},emitting:false}).setDepth(952);
    this.emSpark=this.add.particles(0,0,'pSpark',{speed:{min:10,max:45},lifespan:700,scale:{start:1,end:0},emitting:false}).setDepth(953);
    this.cameras.main.setBounds(0,0,LW,LH);this.fit();
    // input: tap the forest (or Chop, or Space) to swing
    this.input.on('pointerdown',(p,over)=>{if(p.__ui===p.downTime)return;if(over&&(over.includes(this.shopZone)||(this.pig&&over.includes(this.pig))))return;const lu=G.lui;if(lu&&lu.input.hitTestPointer(p).length)return; /* a HUD button was tapped */const l=G.st.lum;if(l.hits===0&&lumEn()<EN_COST){const w=this.cameras.main.getWorldPoint(p.x,p.y);if(Math.abs(w.x-TRX)>30||w.y<TRY-52||w.y>TRY+14)return} /* Rob: out-of-energy hint only for taps on the tree */this.chop()});
    const kb=this.input.keyboard;if(kb){kb.addCapture('SPACE');kb.on('keydown-SPACE',e=>{if(!e.repeat)this.chop()})}
    this.time.addEvent({delay:6000,loop:true,callback:()=>{const r=Math.random();if(r<.45)Snd.chirp();else if(r<.6)Snd.woodpecker()}});
    this.time.addEvent({delay:1700,loop:true,callback:()=>this.ambLeaf()});
    this.events.on('wake',this.enter,this);this.events.once('shutdown',()=>this.events.off('wake',this.enter,this));this.enter();
  }
  enter(){this.auto=false;if(G.st&&G.st.lum)G.st.lum.woodsHint=true;if(G.lumDirty){G.lumDirty=false;this.cameras.main.setSize(this.scale.width,this.scale.height);this.fit()}this.cameras.main.fadeIn(320,30,20,20);Snd.setTrack('farm');Snd.startAmb('wind');
    const l=G.st.lum;this.setPose(this.pose||'idle');if(!this.felling&&!this.growing){this.tree.setFrame(l.hits>0?TF['chop'+l.hits]:TF.idle);this.tintTree();this.setPips(l.hits)}this.glowFx.emitting=!!l.glow&&!this.felling}
  makePig(){const pg=this.add.image(205,200,'pig21',0).setScale(.5).setOrigin(.5,.9).setDepth(200);this.pig=pg;this.pigSh=this.add.ellipse(205,201,12,3,0x000000,.2).setDepth(-900);
    this.pigBub=this.add.container(205,186).setDepth(9000).setVisible(false);this.pigBub.add(this.add.image(0,0,'bubble0').setOrigin(.5,1));this.pigBub.add(this.add.image(0,-7.5,'truf21',0).setScale(.32));this.tweens.add({targets:this.pigBub,y:'-=2',duration:600,yoyo:true,repeat:-1,ease:'Sine.InOut'});
    pg.setInteractive(new Phaser.Geom.Rectangle(4,6,24,24),Phaser.Geom.Rectangle.Contains);pg.on('pointerdown',p=>{p.__ui=p.downTime;const lu=G.lui;if(!lu||lu.modal||lu.blocking)return;this.tapPig()});
    const walk=()=>{if(!pg.active)return;const ps=pigSync();if(ps.n>0&&Math.random()<.5){pg.setFrame(3);this.tweens.add({targets:pg,scaleY:.47,duration:160,yoyo:true,repeat:3,onComplete:()=>{if(pg.active){pg.setFrame(0);pg.setScale(.5)}}});this.time.delayedCall(2400,walk);return}
      const tx=Phaser.Math.Clamp(pg.x+(Math.random()*50-25),182,232),ty=Phaser.Math.Clamp(pg.y+(Math.random()*14-7),194,214),row=Math.abs(tx-pg.x)>Math.abs(ty-pg.y)?(tx<pg.x?1:2):(ty<pg.y?3:0);let f=0;const an=this.time.addEvent({delay:160,loop:true,callback:()=>{f^=1;pg.setFrame(row*4+1+f)}});
      this.tweens.add({targets:[pg,this.pigSh],x:tx,y:{getEnd:(t)=>t===pg?ty:ty+1},duration:Math.max(500,Math.hypot(tx-pg.x,ty-pg.y)*45),onUpdate:()=>{pg.setDepth(pg.y);this.pigBub.x=pg.x},onComplete:()=>{an.remove();pg.setFrame(row===3?12:0);this.time.delayedCall(1500+Math.random()*2500,walk)}})};
    this.time.delayedCall(900,walk);this.pigFx();this.time.addEvent({delay:5000,loop:true,callback:()=>this.pigFx()});
    if(!pigSt().met){pigSt().met=1;pigSt().n=1;save();this.time.delayedCall(1200,()=>G.lui&&G.lui.toast('A truffle pig wandered in!'))}}
  pigFx(){if(!this.pig)return;const n=pigSync().n;this.pigBub.setVisible(n>0);this.pigBub.x=this.pig.x}
  tapPig(){const st=G.st,p=pigSync(),pg=this.pig;Snd.oink();haptic(8);this.tweens.add({targets:pg,scaleY:.44,scaleX:.56,duration:80,yoyo:true});
    if(p.n>0){const n=p.n;p.n=0;p.t=now();st.items.truffle=(st.items.truffle||0)+n;noteMade('truffle',n);st.xp+=GOODS.truffle.xp*n;qProg('truffle',{n});save();Snd.chime();this.emSpark.explode(8,pg.x,pg.y-10);G.lui&&G.lui.toast(n>1?`${n} truffles!`:'A truffle!');this.pigFx();G.lui&&G.lui.refresh();return}
    const left=Math.max(1,Math.ceil((TRUF_MS-(now()-p.t))/60000));G.lui&&G.lui.toast(`Next truffle in ${left} min.`)}
  setPose(k){this.pose=k;this.pl.setFrame(AXES[G.st.lum.axe].row*5+FC[k])}
  tintTree(){const g=G.st.lum.glow;if(g)this.tree.setTint(0xfff6c8,0xfff6c8,0xffe27a,0xffe27a);else this.tree.clearTint()}
  fit(){const S=G.S,W=this.scale.width,H=this.scale.height,top=100*S,bot=112*S,ah=Math.max(120,H-top-bot);const z=Math.max(1.2,Math.min(W/165,ah/150));const c=this.cameras.main;c.setZoom(z);c.centerOn(LFX,LFY-(top-bot)/2/z)}
  toScreen(x,y){const c=this.cameras.main;return{x:(x-c.worldView.x)*c.zoom,y:(y-c.worldView.y)*c.zoom}}
  treePt(){return this.toScreen(TRX,TRY-20)}
  ambLeaf(){if(Math.random()<.4)return;const x=LFX-90+Math.random()*180,y=LFY-110+Math.random()*30,lf=this.add.image(x,y,'lchips',3+(Math.random()<.6?0:1)).setScale(.5).setDepth(9050);
    this.tweens.add({targets:lf,y:y+90+Math.random()*60,duration:5200,ease:'Linear',onComplete:()=>lf.destroy()});this.tweens.add({targets:lf,x:x+14,angle:180,duration:1300,yoyo:true,repeat:2,ease:'Sine.InOut'});this.tweens.add({targets:lf,alpha:0,delay:4200,duration:1000})}
  setPips(n){this.pips.forEach((p,i)=>{p.setVisible(n>0).setTexture(i<n?'pip1':'pip0');if(i===n-1){p.setScale(1.8);this.tweens.add({targets:p,scale:1,duration:220,ease:'Back.Out'})}})}
  chop(){const st=G.st,l=st.lum,lu=G.lui;if(!lu||lu.modal||lu.blocking||lu.leaving)return false;if(this.felling||this.growing||this.time.now<this.nextSwing)return false;
    const res=actChop();if(!res.ok){Snd.nope();lu.noEnergy();return false}
    const n=res.n;save();this.nextSwing=this.time.now+190;if(n>=HITS)this.felling=true;
    if(l.tut===0)lu.hint(null);
    Snd.swing();(this.swingEv||[]).forEach(e=>e.remove(false));this.setPose('windup');
    this.swingEv=[this.time.delayedCall(70,()=>this.setPose('swing')),this.time.delayedCall(125,()=>{this.setPose('hit');this.hit(n)}),this.time.delayedCall(330,()=>{if(this.pose==='hit')this.setPose('idle')})];
    lu.refresh();return true}
  hit(n){Snd.thock(n-1);haptic(8);
    const hx=TRX-4,hy=TRY-4;this.emChip.explode(5+n*2,hx,hy);this.emBark.explode(3,hx,hy);this.emLeaf.explode(2+n,TRX+(Math.random()*20-10),TRY-30);
    const t=this.tree;this.tweens.killTweensOf(t);t.setAngle(0).setScale(.5).setX(TRX).setFrame(TF['chop'+Math.min(3,n)]);
    this.tweens.add({targets:t,angle:{from:2+n,to:0},duration:420,ease:'Elastic.Out'});this.tweens.add({targets:t,x:{from:TRX+1.5,to:TRX},scaleX:{from:.52,to:.5},scaleY:{from:.485,to:.5},duration:200,ease:'Quad.Out'});
    const ring=this.add.image(hx+2,hy,'ring').setDepth(960).setScale(.3).setAlpha(.9).setTint(0xfff3a6);this.tweens.add({targets:ring,scale:1.1,alpha:0,duration:260,onComplete:()=>ring.destroy()});
    this.setPips(n);G.lui.refresh();if(n>=HITS)this.time.delayedCall(150,()=>this.fell())}
  fell(){const st=G.st,l=st.lum,res=actFell(),lu=G.lui;if(!res.ok)return;save();
    this.glowFx.emitting=false;Snd.creak();this.setPips(0);
    const t=this.tree;let k=0;this.time.addEvent({delay:105,repeat:6,callback:()=>{k++;if(k<7){t.setFrame(k%2?TF.shake_l:TF.shake_r);if(k%2)this.emLeaf.explode(2,TRX+(Math.random()*24-12),TRY-30)}else{
      this.tweens.killTweensOf(t);t.setAngle(0).setScale(.5).setX(TRX).setFrame(TF.stump).clearTint();Snd.timber();haptic(25);
      this.emLeaf.explode(22,TRX,TRY-26);this.emDust.explode(14,TRX,TRY);this.emChip.explode(8,TRX,TRY-6);
      const poof=this.add.image(TRX,TRY-24,'ring').setDepth(TRY+6).setScale(.8).setTint(0x9be86a).setAlpha(.9);this.tweens.add({targets:poof,scale:3.4,alpha:0,duration:500,onComplete:()=>poof.destroy()});
      this.setPose('celebrate');this.time.delayedCall(700,()=>{if(this.pose==='celebrate')this.setPose('idle')});this.time.delayedCall(120,()=>this.spawnDrops(res))}}});
    lu.refresh()}
  spawnDrops(res){const items=[];for(let i=0;i<res.logs;i++)items.push('ilog');if(res.plank)items.push('iplank');this.drops=[];
    items.forEach((k,i)=>this.time.delayedCall(i*75,()=>{const sx=TRX+2,sy=TRY-8,tx=TRX+6+i*(36/items.length)+(Math.random()*6-3),ty=TRY+4+Math.random()*14,pl=k==='iplank',h=pl?30:16+Math.random()*10;
      const d=this.add.image(sx,sy,'litems',pl?1:0).setDepth(ty+3).setScale(pl?.42:.34);d.k=k;this.drops.push(d);Snd.logPop(i);const o={t:0};
      this.tweens.add({targets:d,angle:(Math.random()<.5?-1:1)*(90+Math.random()*180),duration:440});
      this.tweens.add({targets:o,t:1,duration:440,onUpdate:()=>{d.x=sx+(tx-sx)*o.t;d.y=sy+(ty-sy)*o.t-Math.sin(o.t*Math.PI)*h},onComplete:()=>{Snd.logBounce();this.tweens.add({targets:d,y:ty-4,duration:110,yoyo:true,ease:'Quad.Out'});
        if(pl){d.setAngle(0);this.emSpark.explode(12,d.x,d.y-2);const r=this.add.image(d.x,d.y,'ring').setDepth(ty+2).setScale(.4).setTint(0xf5c542);this.tweens.add({targets:r,scale:2.2,alpha:0,duration:700,onComplete:()=>r.destroy()});this.tweens.add({targets:d,scale:.52,duration:300,yoyo:true,repeat:1})}}})}));
    this.time.delayedCall(items.length*75+700,()=>{this.regrow();const list=this.drops.map(d=>({k:d.k,...this.toScreen(d.x,d.y)}));this.drops.forEach(d=>d.destroy());this.drops=[];
      G.lui.flyIn(list,()=>{this.felling=false;G.lui.afterFell(res)})})}
  regrow(){const t=this.tree;this.growing=true;t.setFrame(TF.dug);this.emDust.explode(10,TRX,TRY);Snd.tap&&Snd.tap(.7);this.time.delayedCall(450,()=>this.regrow2())} /* Rob: clear the stump first, then a sapling grows from fresh dirt */
  regrow2(){const t=this.tree,l=G.st.lum;
    t.setFrame(TF.sap1).setScale(.5,.3);Snd.sprout();this.emLeaf.explode(4,TRX,TRY-6);this.tweens.add({targets:t,scaleY:.5,duration:260,ease:'Back.Out'});
    this.time.delayedCall(650,()=>{t.setFrame(TF.sap2).setScale(.5,.35);Snd.grow();this.tweens.add({targets:t,scaleY:.5,duration:260,ease:'Back.Out'})});
    this.time.delayedCall(1300,()=>{t.setFrame(TF.idle).setScale(.4,.3);this.tintTree();Snd.sprout();this.tweens.add({targets:t,scaleX:.5,scaleY:.5,duration:550,ease:'Back.Out',onComplete:()=>{this.growing=false;this.glowFx.emitting=!!l.glow;
      if(l.glow){Snd.chime();this.emSpark.explode(14,TRX,TRY-24);G.lui.toast('A Glowbirch sprouted!')}G.lui.refresh()}})})}
  update(t,dt){const l=G.st.lum,lu=G.lui;if(!lu)return;lu.runFree(this.felling);lu.autoStep('autoChop',this,dt,!this.felling&&!this.growing,()=>l.hits>0||lumEn()>=EN_COST,()=>this.chop())}
}

/* ================= LUMBERJACKING: HUD + OAKLEY'S SHOP ================= */
class MineWorld extends Phaser.Scene{
  constructor(){super('mine')}
  create(){G.mw=this;this.busy=false;this.nextSwing=0;const m=mineSt(),T=16;
    {this.add.tileSprite(-400,0,MW+800,48,'minebg22',3).setOrigin(0).setDepth(-1001);this.add.tileSprite(-400,48,MW+800,16,'minebg22',2).setOrigin(0).setDepth(-1001);this.add.tileSprite(-400,64,MW+800,MH-64,'minebg22',0).setOrigin(0).setDepth(-1001);const g=this.add.graphics().setDepth(-1000);
      const R=rng(7);for(let i=0;i<22;i++){this.add.image(((R()*MW/16)|0)*16+8,64+((R()*(MH-80)/16)|0)*16+8,'minebg22',1).setDepth(-1000)}[20,180].forEach(x=>this.add.image(x,64,'msup22').setOrigin(.5,1).setDepth(-999))
      for(let i=0;i<6;i++){const x=12+i*36,y=36+(i%2)*6;g.fillStyle(0x7fd4ff,.85).fillRect(x,y,3,3);this.tweens.add({targets:this.add.image(x+1,y+1,'glow').setBlendMode(Phaser.BlendModes.ADD).setScale(.15).setAlpha(.5).setDepth(-999),alpha:{from:.2,to:.6},duration:1400+i*200,yoyo:true,repeat:-1})}}
    // lanterns along the wall
    [30,100,170].forEach(x=>{const l=this.add.image(x,48,'glow').setBlendMode(Phaser.BlendModes.ADD).setScale(.5).setAlpha(.55).setTint(0xffc070).setDepth(-998);this.tweens.add({targets:l,alpha:{from:.45,to:.65},duration:900+x*3,yoyo:true,repeat:-1})});
    // Gemma's stall
    const hs=this.textures.exists('mstall22');if(hs)this.add.image(MSX,MSY,'mstall22',0).setOrigin(.5,1).setScale(.5).setDepth(MSY-2);else{const g=this.add.graphics().setDepth(MSY-2);g.fillStyle(0x6b4a2e).fillRect(MSX-26,MSY-30,52,30);g.fillStyle(0x8a3b3b).fillRect(MSX-28,MSY-44,56,10)}
    this.npc=this.add.image(MSX,MSY-8,this.textures.exists('miner22')?'miner22':'villager',0).setOrigin(.5,1).setScale(.5).setDepth(MSY-1);this.tweens.add({targets:this.npc,scaleY:.515,duration:1100,yoyo:true,repeat:-1,ease:'Sine.InOut'});
    if(hs)this.add.image(MSX,MSY,'mstall22',1).setOrigin(.5,1).setScale(.5).setDepth(MSY);
    this.shopZone=this.add.zone(MSX,MSY-22,48,46).setInteractive();this.shopZone.on('pointerdown',p=>{p.__ui=p.downTime;const mu=G.mui;if(!mu||mu.modal)return;this.tweens.add({targets:this.npc,scaleY:.44,scaleX:.56,duration:70,yoyo:true});Snd.tap(.9);haptic();mu.openGemma()});
    // the rock + farmer
    [[26,190,.32],[170,122,.28],[158,214,.34],[60,232,.26],[196,176,.3],[10,140,.28],[110,250,.3],[100,112,.24]].forEach(([x,y,s])=>{if(this.textures.exists('orerock22'))this.add.image(x,y,'orerock22',3).setOrigin(.5,.9).setScale(s).setDepth(y-10).setAlpha(.9)}); /* Rob: the mine looked empty, so rubble piles fill it */
    this.add.ellipse(MRX,MRY,34,7,0x000000,.3).setDepth(-900);this.rock=this.add.image(MRX,MRY+4,'orerock22',0).setOrigin(.5,.9).setScale(.5).setDepth(MRY);
    this.pips=[0,1,2,3].map(i=>this.add.image(MRX+(i-1.5)*8,MRY-36,'pip0').setDepth(9100).setVisible(false));
    this.add.ellipse(MPX,MRY,11,3,0x000000,.22).setDepth(-900);const fk=this.textures.exists('fmine22')?'fmine22':'lfarmer';this.pl=this.add.image(MPX,MRY+1,fk,0).setScale(.5).setOrigin(.5,1).setDepth(MRY+1);
    this.emChip=this.add.particles(0,0,'pDust',{speed:{min:40,max:110},angle:{min:190,max:330},gravityY:300,lifespan:550,tint:0x9a8a80,emitting:false}).setDepth(950);
    this.emSpark=this.add.particles(0,0,'pSpark',{speed:{min:10,max:45},lifespan:700,scale:{start:1,end:0},emitting:false}).setDepth(953);
    this.cameras.main.setBounds(-400,0,MW+800,MH).setBackgroundColor(0x2a1d1b);this.fit();this.setRock();
    this.input.on('pointerdown',(p,over)=>{if(p.__ui===p.downTime)return;if(over&&over.includes(this.shopZone))return;const mu=G.mui;if(mu&&mu.input.hitTestPointer(p).length)return;const w=this.cameras.main.getWorldPoint(p.x,p.y);if(Math.abs(w.x-MRX)>28||w.y<MRY-44||w.y>MRY+14)return;this.hit()});
    /* leaving fades this camera to dark and it stays that way while asleep */const wake=()=>{this.auto=false;this.cameras.main.fadeIn(320,30,20,20)};this.events.on('wake',wake);this.events.once('shutdown',()=>this.events.off('wake',wake));
    this.scale.on('resize',()=>this.fit());}
  fit(){const S=G.S,W=this.scale.width,H=this.scale.height,top=110*S,bot=112*S,ah=Math.max(120,H-top-bot);const z=Math.max(1.2,Math.min(W/122,ah/118));const c=this.cameras.main;c.setZoom(z);c.centerOn(80,MRY-30-(top-bot)/2/z)} /* Rob: tighter, zoomed in mine */
  toScreen(x,y){const c=this.cameras.main;return{x:(x-c.worldView.x)*c.zoom,y:(y-c.worldView.y)*c.zoom}}
  setRock(){const m=mineSt();mineNextRock();const R=MROCKS.find(r=>r.k===m.rock)||MROCKS[0];this.rock.setFrame(R.f*4+Math.min(2,m.hits)).setAlpha(1).setScale(.5);this.setPips()}
  setPips(){const m=mineSt(),n=PICKS[m.pick].hits;this.pips.forEach((p,i)=>p.setVisible(m.hits>0&&i<n).setX(MRX+(i-(n-1)/2)*8).setTexture(i<m.hits?'pip1':'pip0'))}
  hit(){const m=mineSt(),mu=G.mui;if(!mu||mu.modal||mu.leaving||this.busy||this.time.now<this.nextSwing)return;
    const r=actMineHit();if(!r.ok){if(r.why==='energy'){Snd.nope();mu.noEnergy()}return}
    this.nextSwing=this.time.now+260;Snd.swing();this.pl.setFrame(this.textures.exists('fmine22')?2:1);this.time.delayedCall(90,()=>{this.pl.setFrame(this.textures.exists('fmine22')?3:2);if(m.hits>=PICKS[m.pick].hits)Snd.rockBreak();else Snd.pickHit();haptic(10);this.emChip.explode(8,MRX,MRY-14);this.tweens.add({targets:this.rock,x:{from:MRX-2,to:MRX},duration:80})});
    this.time.delayedCall(220,()=>this.pl.setFrame(0));
    if(r.broke){this.busy=true;this.setPips(); /* Rob: the last pip fills on the breaking hit */this.time.delayedCall(160,()=>this.breakRock())}else{this.setRock();save()}mu.refresh()}
  breakRock(){const d=actMineBreak();if(!d.ok){this.busy=false;return}const k=d.rock,R=MROCKS.find(r=>r.k===k)||MROCKS[0];this.rock.setFrame(R.f*4+3);haptic(18);this.emChip.explode(18,MRX,MRY-10);if(k==='gem'||k==='gold')this.emSpark.explode(16,MRX,MRY-16);
    save();
    const s=this.toScreen(MRX,MRY-20);G.mui.afterBreak(d,s);this.time.delayedCall(650,()=>{this.tweens.add({targets:this.rock,alpha:0,duration:150,onComplete:()=>{this.setRock();this.rock.setAlpha(0).setScale(.4);this.tweens.add({targets:this.rock,alpha:1,scale:.5,duration:220,ease:'Back.Out',onComplete:()=>{this.busy=false;G.mui.refresh()}})}})})}
  update(t,dt){const mu=G.mui;if(!mu)return;mu.runFree(this.busy);mu.autoStep('autoMine',this,dt,!this.busy,()=>mineSt().hits>0||mineEn()>=MEN_COST,()=>this.hit())}
}
class MineUI extends BaseUI{
  constructor(){super('mineui')}
  create(){this.cameras.main.setRoundPixels(true);G.mui=this;this.modal=null;this.blocking=false;this.leaving=false;const W=this.scale.width,H=this.scale.height,u=v=>this.u(v);this.W=W;this.H=H;
    this.input.on('pointerup',()=>{if(this.pressed)this.release(this.pressed,false)});
    this.backBtn=this.button(u(44),u(34),u(78),u(44),{label:'Farm',icon:'arrowL',iconScale:.55,size:14,onTap:()=>this.leave()});
    const bx=u(86),bw=Math.max(u(110),Math.min(u(150),W-u(86)-u(148)));this.enW=bw-u(32);this.enX=bx+u(26);
    this.enBg=this.slice(bx+bw/2,u(30),bw,u(26),'bar');this.img(bx+u(12),u(30),'hudPick',.55);
    this.enFill=this.add.rectangle(this.enX,u(30),this.enW,u(12),0xd0a060).setOrigin(0,.5);this.enHi=this.add.rectangle(this.enX,u(26),this.enW,u(3),0xf5dca0).setOrigin(0,.5);
    this.enTxt=this.txt(this.enX+this.enW/2,u(31),'',11,'#ffffff',{stroke:'#3d2b2e',num:true});this.enSub=this.txt(bx+u(4),u(54),'',11,'#ffffff',{ox:0,stroke:'#3d2b2e'});
    this.gmChip=this.slice(W-u(96),u(34),u(84),u(34),'chip');this.gmIc=this.img(W-u(122),u(34),'gem_amethyst',.7);this.gmTxt=this.txt(W-u(100),u(33),'0',17,'#e8c8ff',{ox:0,stroke:'#3d2b2e',bold:true});
    this.musBtn=this.button(W-u(26),u(34),u(40),u(40),{icon:'gear',style:'btn',iconScale:.75,onTap:()=>this.openSettings()});
    this.countC=this.oreC=this.add.container(u(10),u(84));this.oreC.add(this.slice(u(34),0,u(68),u(30),'chip'));this.oreIc=this.img(u(16),0,'ore_copper',.65);this.oreC.add(this.oreIc);this.oreTxt=this.txt(u(37),-u(1),'0',13,'#ffffff',{ox:0,stroke:'#3d2b2e',bold:true,num:true});this.oreC.add(this.oreTxt);
    this.adBtn=this.button(Math.max(u(176),bx+bw-u(44)),u(84),u(88),u(30),{label:'+30',icon:'tv',iconScale:.5,size:13,style:'btnSel',onTap:()=>this.adRefill()});
    this.mineBtn=this.button(W/2,H-u(52),u(150),u(60),{label:'Mine',style:'btnG',size:20,color:'#24401a',pitch:1.1});this.mineBtn.on('pointerdown',()=>{if(!this.modal)G.mw.hit()});
    this.shopBtn=this.button(u(52),H-u(52),u(88),u(56),{label:'Shop',icon:'gem_emerald',iconScale:.6,size:15,style:'btnO',color:'#3d1f10',onTap:()=>this.openGemma()});
    this.autoBtn=this.autoButton('autoMine',()=>!!(G.mw&&G.mw.auto),()=>this.autoTap('autoMine',G.mw));
    this.events.on('wake',this.onWake,this);this.events.once('shutdown',()=>this.events.off('wake',this.onWake,this));this.enter()}
  onWake(){this.cameras.main.fadeIn(320,30,20,20);this.enter()}
  enter(){const m=mineSt();mineDaily();Snd.setTrack&&Snd.setTrack('mine');Snd.weatherAmb('clear');Snd.startAmb('cave');this.refresh();gEv('mineIn',this);if(!m.met){m.met=1;save();this.time.delayedCall(500,()=>this.toast('Welcome to the Mine!'))}}
  refresh(){const st=G.st,m=mineSt(),en=mineEn(),mx=menMax(),mw=G.mw,u=v=>this.u(v);{const ad=this.adBtn.visible;if(!this.podG||this.podAd!==ad){this.podAd=ad;this.screenPods([],u(84))}}
    this.enFill.width=Math.max(0,this.enW*Math.min(1,en/mx));this.enHi.width=this.enFill.width;this.enTxt.setText(`${Math.floor(en)}/${mx}`);
    this.enSub.setText(en>=mx?'Energy full!':(en<MEN_COST&&m.hits===0)?'Next rock in '+fmtT((MEN_COST-en)*MEN_MS):'Full in '+fmtT((mx-en)*MEN_MS));
    this.oreTxt.setText(String(['ore_copper','ore_iron','ore_gold'].reduce((a,k)=>a+(st.items[k]||0),0)));this.gmTxt.setText(String(['gem_amethyst','gem_emerald','gem_ruby'].reduce((a,k)=>a+(st.items[k]||0),0)));
    this.adBtn.setVisible(en<MEN_COST&&m.hits===0&&!m.adUsed);const bz=mw&&mw.busy;this.mineBtn.label.setText(bz?'Nice!':m.hits>0?`Mine ${m.hits}/${PICKS[m.pick].hits}`:'Mine');this.mineBtn.setAlpha(!bz&&(m.hits>0||en>=MEN_COST)?1:.55);this.autoBtn.look()}
  update(t,dt){this.rt=(this.rt||0)+dt;if(this.rt>500){this.rt=0;this.refresh()}}
  noEnergy(){const m=mineSt();this.tweens.add({targets:[this.enBg,this.enFill],x:'+='+this.u(4),duration:40,yoyo:true,repeat:2});this.toast('Not enough energy.')}
  adRefill(){const m=mineSt();mineDaily();if(m.adUsed){this.toast('Back at midnight ET.');return}this.watchAd(()=>{if(!actMineRefill().ok)return;save();Snd.chime();Snd.coin();this.toast('+30 energy!');this.refresh()})}
  afterBreak(d,s){const u=v=>this.u(v);this.refresh();if(d.item){const tg=d.item.startsWith('gem')?this.gmIc:this.oreIc,mt=tg.getWorldTransformMatrix();for(let i=0;i<Math.min(d.n,3);i++){const c=this.img(s.x,s.y,d.item,.7).setDepth(95);this.tweens.chain({targets:c,tweens:[{y:s.y-u(26),duration:180,delay:i*60,ease:'Quad.Out'},{x:mt.tx,y:mt.ty,duration:420,ease:'Quad.In',onComplete:()=>{c.destroy();Snd.pop()}}]})}
      if(d.item.startsWith('gem')){Snd.chime();this.toast('A '+GOODS[d.item].name+'!')}else this.gainPop(this.oreC.x+u(40),this.oreC.y+u(25),d.n)}else{const ic=this.img(s.x-u(12),s.y-u(30),'coin',.45).setDepth(80);this.tweens.add({targets:ic,y:ic.y-u(10),alpha:{from:1,to:0},delay:900,duration:450,onComplete:()=>ic.destroy()});this.gainPop(s.x+u(4),s.y-u(38),d.gold,'#ffe6b0')}} /* Rob: the bare 8 was stone gold, so it gets a coin */
  /* Gemma's upgrades, paid in ore (Rob, Dec 22: no selling here, the shipping bin takes spare ore) */
  openGemma(at){const st=G.st,u=v=>this.u(v),N='#493126',B='#77634e',GR='#3d6b32',RD='#9b432f',GH=u(44),G_=u(6),RH=u(108),ks=Object.keys(MINE_UP),H=ks.length*(RH+G_)-G_;let L=null;
    this.openPanel({title:"Gemma's Shop",icon:'hudPick',bodyH:u(12+WHO_H)+G_+H+u(12),body:(c,b)=>{const x0=-b.w/2+u(12),x1=b.w/2-u(12),y0=b.y0+u(12+WHO_H)+G_,fits=y0+H<=b.y1-u(7),r1=fits?x1:x1-u(8),bw=u(92),bx=r1-u(8)-bw/2,tx=x0+u(56);L=this.panelList(c,b,y0,b.y1-u(8),H);
        /* two rows, so the icons keep their one size with any numbers */const hx=this.whoStrip(c,x0,x1,b.y0+u(12),'gemma'),cw=(x1-u(8)-hx)/2;
        [['coin',st.gold],...['ore_copper','ore_iron','ore_gold'].map(k=>[k,st.items[k]||0])].forEach(([k,n],i)=>{const x=hx+(i%2)*cw,y=b.y0+u(12+WHO_H/2)+(i<2?-1:1)*u(14),ic=this.img(0,y,k,1),t=this.txt(0,y,String(n),16,N,{ox:0,num:true});ic.x=x+u(14);t.x=x+u(32);c.add([ic,t])});
        ks.forEach((k,i)=>{const cy=i*(RH+G_)+RH/2,U=MINE_UP[k],lv=mineLv(k),cost=U.cost(lv+1);L.add([this.slice((x0+r1)/2,cy,r1-x0,RH,'card2'),this.img(x0+u(30),cy,U.icon,1),this.txt(tx,cy-u(cost?37:12),U.name(lv),16,N,{ox:0})]);
          if(!cost){L.add([this.ntxt(tx,cy+u(12),U.eff(lv),14,GR,{ox:0}),this.img(bx,cy-u(8),'recOk',.4),this.txt(bx,cy+u(15),'Max',14,GR)]);return}
          L.add(this.fitW(this.ntxt(tx,cy-u(14),U.next(lv+1),14,B,{ox:0}),r1-u(8)-tx));const cs=Object.entries(cost).map(([q,n])=>[q==='gold'?'coin':q,n,q==='gold'?st.gold:st.items[q]||0]),ok=cs.every(x=>x[2]>=x[1]),/* short of ore: back to the rocks */get=cs.some(x=>x[0]!=='coin'&&x[2]<x[1]);let cx=tx;
          const parts=cs.map(([ik,n,hv])=>{const q=this.img(0,cy+u(25),ik,.3),t=this.txt(0,cy+u(25),String(n),16,hv>=n?GR:RD,{ox:0,num:true});q.x=cx+q.displayWidth/2;t.x=q.x+q.displayWidth/2+u(3);cx=t.x+t.width+u(8);return[q,t]}).flat();L.add(parts);
          const q=this.button(bx,cy+u(25),bw,GH,{label:get?'Get':'Upgrade',size:14,style:ok?'btnP':get?'btnA':'btnD',color:ok?'#193d21':get?'#4a3324':'#807765',pitch:1.15,onTap:()=>{/* the second tap of a double tap on Upgrade must not land on the Get that replaces it */if(this.modal!==c||!this.sameSpot('mup:'+k+lv))return;if(get){this.closeModal();return}if(!actBuyMineUp(k).ok)return;save();Snd.buy();Snd.level();haptic(15);const p=L.pos();this.closeModal(true);this.still(()=>this.openGemma(p));if(k==='pick')G.mw.setRock();this.refresh();this.toast(`${U.name(lv+1)}: ${U.eff(lv+1).toLowerCase()}!`)}});q.enabled=ok||get;L.add(q)});L.refresh();if(at)L.to(at)}})}
  leave(){const mw=G.mw;if(this.leaving)return;mw.auto=false;if(mw.busy){/* this rock first, then go */this.whenFree=()=>this.leave();return}this.closeModal(true);this.leaving=true;Snd.whoosh(false);this.cameras.main.fadeOut(220,30,20,20);mw.cameras.main.fadeOut(220,30,20,20);
    this.time.delayedCall(240,()=>{this.leaving=false;const sm=this.scene;Snd.stopAmb();Snd.setTrack('farm');sm.sleep('mine');sm.sleep('mineui');sm.wake('farm');sm.wake('ui')})}
}
class LumUI extends BaseUI{
  constructor(){super('lumui')}
  create(){this.cameras.main.setRoundPixels(true); /* Rob: crisper menus */G.lui=this;this.modal=null;this.blocking=false;this.leaving=false;const W=this.scale.width,H=this.scale.height,u=v=>this.u(v);this.W=W;this.H=H;
    this.input.on('pointerup',()=>{if(this.pressed)this.release(this.pressed,false)});
    this.backBtn=this.button(u(44),u(34),u(78),u(44),{label:'Farm',icon:'arrowL',iconScale:.55,size:14,onTap:()=>this.leave()});
    const bx=u(86),bw=Math.max(u(110),Math.min(u(150),W-u(86)-u(148)));this.enW=bw-u(32);this.enX=bx+u(26);
    this.enBg=this.slice(bx+bw/2,u(30),bw,u(26),'bar');this.img(bx+u(12),u(30),'iaxe',.55);
    this.enFill=this.add.rectangle(this.enX,u(30),this.enW,u(12),0x7ac25a).setOrigin(0,.5);this.enHi=this.add.rectangle(this.enX,u(26),this.enW,u(3),0xc9f5a0).setOrigin(0,.5);
    this.enTxt=this.txt(this.enX+this.enW/2,u(31),'',11,'#ffffff',{stroke:'#3d2b2e',num:true});
    this.enSub=this.txt(bx+u(4),u(54),'',11,'#ffffff',{ox:0,stroke:'#3d2b2e'});
    this.plChip=this.slice(W-u(96),u(34),u(84),u(34),'chip');this.plIc=this.img(W-u(122),u(34),'iplank',.8);this.plTxt=this.txt(W-u(100),u(33),'0',17,'#ffe6b0',{ox:0,stroke:'#3d2b2e',bold:true});
    this.musBtn=this.button(W-u(26),u(34),u(40),u(40),{icon:'gear',style:'btn',iconScale:.75,onTap:()=>this.openSettings()});
    this.countC=this.logC=this.add.container(u(10),u(84));this.logC.add(this.slice(u(34),0,u(68),u(30),'chip'));this.logIc=this.img(u(16),0,'ilog',.75);this.logC.add(this.logIc);
    this.logTxt=this.txt(u(37),-u(1),'0',13,'#ffffff',{ox:0,stroke:'#3d2b2e',bold:true,num:true});this.logC.add(this.logTxt);
    this.adBtn=this.button(Math.max(u(176),bx+bw-u(44)),u(84),u(88),u(30),{label:'+30',icon:'tv',iconScale:.5,size:13,style:'btnSel',onTap:()=>this.adRefill()});
    if(DEV_BUILD)this.devBtn=this.button(W-u(114),u(80),u(44),u(44),{label:'DEV',style:'btnR',size:11,onTap:()=>this.devPanel()});
    // bottom bar: Chop fires on press (not release) so it feels instant
    this.chopBtn=this.button(W/2,H-u(52),u(150),u(60),{label:'Chop',style:'btnG',size:20,color:'#24401a',pitch:1.1});
    this.chopBtn.on('pointerdown',()=>{if(!this.modal&&!this.blocking)G.lw.chop()});
    this.shopBtn=this.button(u(52),H-u(52),u(88),u(56),{label:'Shop',icon:'iplank',iconScale:.75,size:15,style:'btnO',color:'#3d1f10',onTap:()=>this.tryShop()});
    this.autoBtn=this.autoButton('autoChop',()=>!!(G.lw&&G.lw.auto),()=>this.autoTap('autoChop',G.lw));/* the axe is in Oakley's shop */
    this.hand=this.img(0,0,'hand',1).setVisible(false).setDepth(60).setOrigin(.4,0);this.handBob=0;
    this.events.on('wake',this.onWake,this);this.events.once('shutdown',()=>this.events.off('wake',this.onWake,this));
    this.enter()}
  onWake(){if(G.luiDirty){G.luiDirty=false;this.scene.restart();return}this.cameras.main.fadeIn(320,30,20,20);this.enter()}
  enter(){const l=G.st.lum;lumDaily();this.logShown=l.logs;this.plShown=l.planks;this.refresh();UI.prototype.buildWeather.call(this);
    if(l.tut===0)this.hint('Chop the tree!',()=>G.lw&&G.lw.treePt());else this.hint(null);gEv('lumIn',this)}
  refresh(){const st=G.st,l=st.lum,en=lumEn(),lw=G.lw;{const ad=this.adBtn?this.adBtn.visible:0;if(!this.podG||this.podAd!==ad){this.podAd=ad;this.screenPods([],this.u(84))}}
    this.enFill.width=Math.max(0,this.enW*Math.min(1,en/EN_MAX));this.enHi.width=this.enFill.width;this.enTxt.setText(`${Math.floor(en)}/${EN_MAX}`);
    this.enSub.setText(en>=EN_MAX?'Energy full!':(en<EN_COST&&l.hits===0)?'Next tree in '+fmtT((EN_COST-en)*enMs()):'Full in '+fmtT((EN_MAX-en)*enMs()));
    if(this.logShown==null||this.logShown>l.logs)this.logShown=l.logs;if(this.plShown==null||this.plShown>l.planks)this.plShown=l.planks;
    this.logTxt.setText(String(this.logShown));this.plTxt.setText(String(this.plShown));
    this.adBtn.setVisible(en<EN_COST&&l.hits===0&&!l.adUsed);
    const fel=lw&&lw.felling,gro=lw&&lw.growing;this.chopBtn.label.setText(fel?'Timber!':gro?'Growing...':l.hits>0?`Chop ${l.hits}/${HITS}`:'Chop');
    this.chopBtn.setAlpha(!fel&&!gro&&(l.hits>0||en>=EN_COST)?1:.55);this.autoBtn.look();
    if(l.tut===1&&!this.hintC&&!this.modal&&l.logs>=AXES[l.axe].rate)this.hint('Enough logs for a plank!',()=>this.ptOf(this.shopBtn))}
  update(t,dt){this.rt=(this.rt||0)+dt;if(this.rt>500){this.rt=0;this.refresh()}
    const tg=this.hintTarget&&!this.modal&&this.hintTarget();if(tg){this.hand.setVisible(true);this.handBob+=.12;this.hand.setPosition(tg.x,tg.y+this.u(10)+Math.sin(this.handBob)*this.u(6))}else this.hand.setVisible(false)}
  hint(msg,target){if(this.hintC){this.hintC.destroy();this.hintC=null}this.hintTarget=target||null;if(!msg)return;const u=v=>this.u(v);
    const c=this.add.container(this.W/2,u(222)).setDepth(30);const t=this.txt(0,0,msg,15,'#4a2f22',{wrap:Math.min(this.W-u(60),u(300))});c.add(this.slice(0,0,t.width+u(28),t.height+u(20),'panel'));c.add(t);this.hintC=c;
    c.setScale(.9).setAlpha(0);this.tweens.add({targets:c,scale:1,alpha:1,duration:220,ease:'Back.Out'});Snd.tone({f:880,d:.12,v:.05});Snd.tone({f:1320,d:.15,v:.04,t:.06})}
  noEnergy(){const l=G.st.lum;this.tweens.add({targets:[this.enBg,this.enFill],x:'+='+this.u(4),duration:40,yoyo:true,repeat:2});
    this.toast('Not enough energy.');
    if(this.adBtn.visible)this.tweens.add({targets:this.adBtn,scale:1.15,duration:150,yoyo:true,repeat:2})}
  bump(o){if(!o||typeof o.setScale!=='function'||!o.scene)return;if(o.baseS==null)o.baseS=o.scale;this.tweens.killTweensOf(o);o.setScale(o.baseS*1.35);this.tweens.add({targets:o,scale:o.baseS,duration:160,ease:'Back.Out'})}
  flyIn(list,done){let left=list.length;if(!left){done&&done();return}
    list.forEach((it,i)=>{const pl=it.k==='iplank',tgt=pl?this.plIc:this.logIc,m=tgt.getWorldTransformMatrix(),c=this.img(it.x,it.y,it.k,pl?.95:.75).setDepth(95);
      this.tweens.chain({targets:c,tweens:[{y:it.y-this.u(26),duration:180,delay:i*40,ease:'Quad.Out'},{x:m.tx,y:m.ty,duration:420,ease:'Quad.In',onComplete:()=>{c.destroy();const l=G.st.lum;
        if(pl)this.plShown=Math.min(l.planks,this.plShown+1);else this.logShown=Math.min(l.logs,this.logShown+1);if(--left===0){this.logShown=l.logs;this.plShown=l.planks}
        this.refresh();Snd.logGet(i);this.bump(tgt);if(left===0)done&&done()}}]})})}
  afterFell(res){const l=G.st.lum,u=v=>this.u(v);this.refresh();if(res.logs)this.gainPop(this.logC.x+u(40),this.logC.y+u(25),res.logs);if(res.plank)this.gainPop(this.W-u(64),u(60),1,'#ffe6b0');const big=res.plank&&res.first&&!G.lw.auto&&!this.whenFree;/* nothing to close while the helper chops or a tap on Farm or Shop is waiting */if(big)this.time.delayedCall(150,()=>this.showPlank(res));else if(res.plank){Snd.plankSting();haptic(15);this.toast(res.glow?`Glowbirch! +${res.logs} logs and a plank`:'Lucky swing! A whole plank!')}else if(res.glow)this.toast(`Glowbirch! +${res.logs} logs`);
    if(l.tut===0&&!big){l.tut=1;save()}}
  showPlank(res){const u=v=>this.u(v),l=G.st.lum,w=Math.min(this.W-u(24),u(300)),h=u(300),t0=Date.now();Snd.plankSting();haptic(20);
    const msg=res.first?'Your first plank!':res.glow?'A Glowbirch plank!':'A whole plank!';
    this.openModal(w,h,c=>{c.add(this.add.rectangle(0,-h/2+u(30),w-u(36),u(30),0xd9823a).setStrokeStyle(Math.max(1,u(2)),0x3d2b2e));c.add(this.txt(0,-h/2+u(29),'Plank!',18,'#ffffff',{bold:true,stroke:'#3d2b2e'}));
      for(let i=0;i<12;i++){const s=this.img(0,-u(30),'star',.45);c.add(s);const a=i/12*Math.PI*2;this.tweens.add({targets:s,x:Math.cos(a)*u(110),y:-u(30)+Math.sin(a)*u(55),alpha:0,scale:G.P*.2,duration:1000,ease:'Quad.Out',delay:i*30})}
      const pi=this.img(0,-u(30),'iplank',2.4);c.add(pi);const pk=u(64)/Math.max(1,pi.width);/* Rob (Dec 18): the plank was huge (new icon art is a bigger frame) */pi.setScale(0);this.tweens.add({targets:pi,scale:pk,duration:420,ease:'Back.Out'});this.tweens.add({targets:pi,angle:{from:-6,to:6},duration:700,yoyo:true,repeat:-1,ease:'Sine.InOut'});
      c.add(this.txt(0,u(40),msg,16,'#4a2f22',{wrap:w-u(40),bold:true}));
      c.add(this.button(0,h/2-u(34),u(130),u(44),{label:'Nice!',style:'btnG',size:18,color:'#24401a',onTap:()=>this.closePlank()}));
      this.dim.on('pointerdown',p=>{if(this.modal===c&&Date.now()-t0>600&&(Math.abs(p.x-this.W/2)>w/2||Math.abs(p.y-this.H/2)>h/2))0})},{lock:true,keep:true})}
  closePlank(){this.closeModal();const l=G.st.lum;if(l.tut===0){l.tut=1;save()}this.refresh()}
  leave(){const lw=G.lw;if(this.leaving||this.blocking)return;lw.auto=false;if(lw.felling){this.toast('Timber! One second...');this.whenFree=()=>this.leave();return}
    this.closeModal(true);this.hint(null);this.leaving=true;Snd.whoosh(false);this.cameras.main.fadeOut(220,30,20,20);lw.cameras.main.fadeOut(220,30,20,20);
    this.time.delayedCall(240,()=>{this.leaving=false;const sm=this.scene;Snd.stopAmb();Snd.setTrack('farm');sm.sleep('lum');sm.sleep('lumui');sm.wake('farm');sm.wake('ui')})}
  // ---------- monetization stub (only ever opened by the player's own tap) ----------
  adRefill(){const st=G.st,l=st.lum;lumDaily();if(l.adUsed){this.toast('Back at midnight ET.');return}
    const give=()=>{lumEn();l.en=Math.min(EN_MAX,l.en+AD_EN);l.adUsed=true;save();Snd.chime();Snd.coin();this.toast('+30 energy!');this.refresh()};
    this.watchAd(give)}
  // ---------- Oakley's shop ----------
  tryShop(tab){if(G.lw.felling){this.toast('Timber! One second...');this.whenFree=()=>this.openShop(tab);return}this.openShop(tab)}
  // a button whose number is drawn in the readable number font: word + count
  /* Oakley the Lumberjack (menu redesign): who, gold, logs and planks on top, then Trade, Sell and Axe */
  openShop(tab='trade'){const st=G.st,l=st.lum,u=v=>this.u(v),GH=u(44),G_=u(6);lumDaily();this.hint(null);if(l.tut<=1){l.tut=2;save()}
    this.openPanel({title:'Oakley the Lumberjack',icon:'iaxe',bodyH:u(12)+u(WHO_H)+G_+GH+u(8)+u(84)*2+G_+u(12),body:(c,b)=>{const x0=-b.w/2+u(12),x1=b.w/2-u(12),yt=b.y0+u(12)+u(WHO_H)+G_;let hx=this.whoStrip(c,x0,x1,b.y0+u(12),'oakley');
      /* only what this tab uses, so big numbers always fit */({trade:[['ilog',l.logs],['iplank',l.planks]],sell:[['coin',st.gold],['ilog',l.logs]],axe:[['coin',st.gold]]})[tab].forEach(([k,n])=>{const i=this.img(0,b.y0+u(12+WHO_H/2),k,1),t=this.ntxt(0,i.y,String(n),16,'#493126',{ox:0});i.x=hx+i.displayWidth/2;t.x=i.x+i.displayWidth/2+u(5);hx=t.x+t.width+u(20);c.add([i,t])});
      this.tabRow(c,b,yt+GH/2,[['trade','Trade'],['sell','Sell'],['axe','Axe']],tab,k=>this.shopTab(k));
      ({trade:this.secTrade,sell:this.secSell,axe:this.secAxe})[tab].call(this,{c,b,x0,x1,W:x1-x0,y:yt+GH+u(8),GH,G_,N:'#493126',B:'#77634e',GR:'#3d6b32',RD:'#9b432f'})}})}
  shopTab(tab){this.closeModal(true);this.still(()=>this.openShop(tab))}
  secTrade(o){const l=G.st.lum,u=v=>this.u(v),rate=AXES[l.axe].rate,can=Math.floor(l.logs/rate),h=u(110),y=o.y+h/2,part=(x,k,s,col)=>[this.img(x,y-u(12),k,1),this.ntxt(x,y+u(20),s,16,col||o.N)];
    o.c.add([this.slice(0,y,o.W,h,'card2'),...part(-u(70),'ilog',can?`${rate} logs`:`${l.logs}/${rate} logs`,can?null:o.RD),...part(u(70),'iplank','1 plank'),this.img(0,y-u(12),'arrowL',.6).setFlipX(true).setTint(0x7d4f2b)]);
    const bw=(o.W-o.G_)/2,by=o.y+h+u(12)+o.GH/2,bt=(x,word,n,on,fn)=>{const q=this.button(x,by,bw,o.GH,{style:on?'btnP':'btnD',onTap:()=>{if(this.modal===o.c&&this.sameSpot(word))fn()}});this.payLab(q,word,n,null,bw,on?'#193d21':'#807765');q.enabled=on;o.c.add(q)};
    bt(o.x0+bw/2,'Trade',1,can>=1,()=>this.trade(1));bt(o.x1-bw/2,'Trade all',can||null,can>=2,()=>this.trade(can))}
  trade(n){const l=G.st.lum,res=actTrade(n);if(!res.ok)return;n=res.n;this.logShown=l.logs;this.plShown=l.planks;save();
    Snd.buy();Snd.plankSting();haptic(12);this.bump(this.plIc);this.toast(n>1?`Traded for ${n} planks!`:'Traded for a plank!');this.shopTab('trade');this.refresh()}
  secSell(o){const l=G.st.lum,u=v=>this.u(v),h=u(60),y=o.y+h/2,g=this.ntxt(o.x1-u(14),y,`${LOG_SELL} each`,16,o.N,{ox:1}),ic=this.img(0,y,'coin',.3);ic.x=g.x-g.width-u(5)-ic.displayWidth/2;
    o.c.add([this.slice(0,y,o.W,h,'card2'),this.img(o.x0+u(30),y,'ilog',1),this.txt(o.x0+u(56),y-u(11),'Logs',16,o.N,{ox:0}),this.ntxt(o.x0+u(56),y+u(12),'Have '+l.logs,14,o.B,{ox:0}),ic,g]);
    if(l.logs>0)/* the same sell slider as the Inventory and the bin (Rob) */this.sellBox(o.c,o.b,o.y+h+u(12),'logs',l.logs,n=>{if(this.sameSpot('logs'+l.logs))this.sell('logs',n)},LOG_SELL)}
  sell(k,n){const st=G.st,l=st.lum,res=actSellWood(k,n);if(!res.ok)return;const g=res.gold;this.logShown=l.logs;this.plShown=l.planks;save();
    Snd.buy();this.time.delayedCall(80,()=>g>10?Snd.coinsUp():Snd.coin());haptic(10);this.toast(`+${g} gold`);this.shopTab('sell');this.refresh()}
  secAxe(o){const st=G.st,l=st.lum,u=v=>this.u(v),h=u(84),cur=AXES[l.axe],nx=AXES[l.axe+1],tx=o.x0+u(56),bw=u(100),bx=o.x1-u(8)-bw/2;let y=o.y+h/2;
    const card=(a)=>o.c.add([this.slice(0,y,o.W,h,'card2'),this.img(o.x0+u(30),y,'iaxe',1).setFrame(a.ico),this.txt(tx,y-u(22),a.name,16,o.N,{ox:0})]);card(cur);o.c.add(this.txt(o.x1-u(12),y-u(22),nx?'Your axe':'Best axe',14,o.GR,{ox:1}));
    let x=tx;[['iplank',Math.round(cur.plank*100)+'%'],['ilog',cur.lmin+' to '+cur.lmax]].forEach(([k,s])=>{const i=this.img(0,y+u(16),k,1),t=this.ntxt(0,y+u(16),s,16,o.N,{ox:0});i.x=x+i.displayWidth/2;t.x=i.x+i.displayWidth/2+u(6);x=t.x+t.width+u(20);o.c.add([i,t])});
    if(!nx)return;y+=h+o.G_;card(nx);const ok=st.gold>=nx.cost&&l.logs>=nx.logs,q=this.button(bx,y+u(12),bw,o.GH,{style:ok?'btnP':'btnD',pitch:1.15,onTap:()=>{if(this.modal===o.c&&this.sameSpot('axe'+l.axe))this.buyAxe()}});this.payLab(q,'',null,nx.cost,bw,ok?'#193d21':'#807765');q.enabled=ok;o.c.add([...this.twoLine(tx,y+u(12),nx.perk,14,o.GR,bx-bw/2-u(6)-tx),q])}
  buyAxe(){const st=G.st,l=st.lum,res=actBuyAxe();if(!res.ok)return;const nx=res.axe;this.logShown=l.logs;save();
    Snd.buy();Snd.level();haptic(15);G.lw.setPose('celebrate');G.lw.time.delayedCall(800,()=>G.lw.setPose('idle'));this.toast(`New axe: ${nx.name}! ${nx.perk}.`);this.shopTab('axe');this.refresh()}
  // ---------- dev ----------
  devPanel(){const st=G.st,l=st.lum,u=v=>this.u(v),w=Math.min(this.W-u(16),u(340));const lab=(s,v)=>s+': '+v;
    const items=[
      ['Fill energy',()=>{l.en=EN_MAX;l.t=now();save();this.refresh()}],['Empty energy',()=>{l.en=0;l.t=now();save();this.refresh()}],
      ['+50 logs',()=>{l.logs+=50;this.logShown=l.logs;save();this.refresh()}],['+5 planks',()=>{l.planks+=5;this.plShown=l.planks;save();this.refresh()}],
      [()=>lab('Force plank',l.force?'ON':'OFF'),b=>{l.force=!l.force;save();b.label.setText(lab('Force plank',l.force?'ON':'OFF'))}],
      ['Next: Glowbirch',()=>{if(!G.lw.felling&&!G.lw.growing&&l.hits===0){l.glow=true;save();this.closeModal();G.lw.tintTree();G.lw.glowFx.emitting=true}else{l.nextGlow=true;save();this.toast('The next tree will be a Glowbirch.')}}],
      ['Fell tree now',()=>{const lw=G.lw;if(lw.felling||lw.growing)return;this.closeModal(true);if(l.hits===0){lumEn();l.en=Math.max(0,l.en-EN_COST)}l.hits=0;save();lw.felling=true;lw.fell()}],
      ['+500 gold',()=>{st.gold+=500;save();this.toast('+500 gold')}],
      ['Skip 1 hour',()=>{st.toff=(st.toff||0)+3600000;save();this.refresh();this.toast('Skipped 1 hour')}],['New day (reset)',()=>{l.day='';lumDaily();this.refresh();this.toast('Daily reset: energy refill ad renewed.')}],
      [()=>lab('Ad-skip',st.dev.adSkip?'ON':'OFF'),b=>{st.dev.adSkip=!st.dev.adSkip;save();b.label.setText(lab('Ad-skip',st.dev.adSkip?'ON':'OFF'))}],
      ['Reset lumber',()=>{st.lum=freshLum(st.toff||0);save();this.closeModal(true);G.lw.scene.restart();this.scene.restart()}]];
    const h=Math.min(this.H-u(16),u(130)+Math.ceil(items.length/2)*u(42));
    this.openModal(w,h,c=>{c.add(this.txt(0,-h/2+u(24),'Dev mode: lumber',20,'#4a2f22',{bold:true}));const bw=(w-u(36))/2;
      const L=this.scrollList(c,w-u(8),-h/2+u(42),h/2-u(84),Math.ceil(items.length/2)*u(42)+u(4));items.forEach(([lb,fn],i)=>{const x=(i%2?1:-1)*(bw/2+u(4)),y=u(22)+Math.floor(i/2)*u(42);const b=this.button(x,y,bw,u(36),{label:typeof lb==='function'?lb():lb,size:13,style:i===10?'btnSel':'btn',onTap:()=>fn(b)});L.add(b)});L.refresh();
      c.add(this.txt(0,h/2-u(60),'Logs, plank odds and prices are first guesses from the economy doc.',11,'#6a4a3a',{wrap:w-u(30)}));
    })}
}
