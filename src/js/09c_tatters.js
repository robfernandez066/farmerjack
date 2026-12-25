/* ================= TATTERS THE SCARECROW ================= */
/* Rob's living scarecrow (Dec 24). By day he stands on his post beside the plots, dressed for TOMORROW's weather; at night he hops round the farm. Silent, and he does no farm work;
   he orders like the other villagers (09e_own_orders.js). He comes once, when weather starts (SEASON_UNLOCK): st.tatIn = he is here, st.bpos.tatters = his post, a piece that can be moved
   but never put away (BSTAY). The post keeps its tile while he is out. The post picture and the hopping one are never both in view.
   tatSpr = the post picture. tat = him off his post: mode 'in' the first arrival, 'out' at night, 'home' on the way back, 'fade' when there is no way back. */
const TAT_HOP=8/* pixels a hop: half a tile */,TAT_LIFT=2.5,TAT_MS={out:420,in:260,home:260,fast:130}/* one hop */,TAT_FAR=9/* tiles from his post */;
Object.assign(Farm.prototype,{
  buildTat(){const was=this.tatWas;this.tatWas=null;this.tatT0=this.time.now+2500;this.tatOpen(was)},
  tatDue(){return G.st.tut>=99&&G.st.level>=SEASON_UNLOCK},
  tatHome(){const b=(G.st.bpos||{}).tatters||BDEF.tatters;return bCell('tatters',...b)},
  tatCell(v){return[Math.floor(v.x/T),Math.floor((v.y-1)/T)]},
  /* where his post goes: beside the plots, else the nearest free tile; nobody is moved out of the way for it */
  tatSpot(){const at=autoSpot('tatters',...bCell('tatters',...BDEF.tatters));return at&&at.join()!==this.fmCR().join()?at:null},
  tatSettle(at){const st=G.st;st.tatIn=1;(st.bpos=st.bpos||{}).tatters=bAt('tatters',...at);save()},
  /* the farm comes into view, or was drawn again (was = him before that). At night he is out already. The first walk in is only replayed as far as he had got. */
  tatOpen(was){if(this.tat)this.tatGone();if(!tatOn()){if(!this.tatDue()||G.deco)return;const at=this.tatSpot();if(!at||this.dashWay(...at,true))return;/* no way in from outside: he is simply there */this.tatSettle(at)}
    this.tatPost();if(was&&was.mode==='in'&&!G.deco){const v=this.tatMake(was.x,was.y,'in');v.path=was.path;v.from=was.from;v.spr.setAlpha(was.spr.alpha)}else if(isNight()&&!G.deco)this.tatOut(was&&was.mode!=='in'?this.tatCell(was):0)},
  tatPost(){let s=this.tatSpr;if(!s){const [x,y]=bAt('tatters',...this.tatHome());s=this.tatSpr=this.add.image(x,y,'tatP50',tatLook()).setScale(.5).setOrigin(.5,1).setDepth(y);castShade(this,s);s.setInteractive(new Phaser.Geom.Rectangle(-4,18,40,48),Phaser.Geom.Rectangle.Contains);
      s.on('pointerdown',p=>{p.__ui=p.downTime;if(G.ui.modal||G.deco)return;this.bldTap('tatters',()=>{Snd.tap(.9);haptic();this.tatSway();gEv('tatters',G.ui)})})}
    s.setVisible(true)},
  tatSway(ms=90){const s=this.tatSpr;this.tweens.killTweensOf(s);s.setAngle(0);this.tweens.add({targets:s,angle:{from:-4,to:4},duration:ms,yoyo:true,repeat:2,onComplete:()=>s.setAngle(0)})},
  tatMake(x,y,mode){if(this.tatSpr)this.tatSpr.setVisible(false);const s=this.add.image(x,y+1,'tat50',0).setScale(.5).setOrigin(.5,1).setDepth(y),v=this.tat={x,y,mode,spr:s,sh:this.add.ellipse(x,y,9,3,0x000000,.22).setDepth(-4000),path:[],hop:null,base:0,rest:0,miss:0,ms:TAT_MS[mode]};lightUp(this,s);this.breathe(s);
    s.setInteractive(new Phaser.Geom.Rectangle(-4,6,40,46),Phaser.Geom.Rectangle.Contains);s.on('pointerdown',p=>{p.__ui=p.downTime;if(G.ui.modal||G.deco||this.moving||v.pose||v.mode==='fade')return;Snd.tap(.9);haptic();/* wave, tip the hat, or hide his face: never the same twice running */v.react=v.last===undefined?0:(v.last+1+Math.floor(Math.random()*2))%3;v.last=v.react;v.rest=0;gEv('tatters',G.ui)});return v},
  tatGone(){const v=this.tat;this.tat=null;if(v){v.spr.destroy();v.sh.destroy()}},
  tatOut(at){const m=this.dashMap(...this.tatHome(),null,6);if(at&&!this.fmTile(...at))at=null;if(at===undefined)at=this.tatHome();else if(!at){/* he was out before the farm came into view */const L=this.tatRest(m);at=L.length?[L[Math.random()*L.length|0]].map(e=>[e.c,e.r])[0]:this.tatHome()}const v=this.tatMake(at[0]*T+8,at[1]*T+11,'out');v.rest=this.time.now+500},
  /* the tiles of a map he may stop on */
  tatRest(m){const [hc,hr]=this.tatHome(),fm=this.fmCR().join();return[...m.values()].filter(e=>e.n>1&&Math.hypot(e.c-hc,e.r-hr)<=TAT_FAR&&e.c+','+e.r!==fm&&this.fmRest(e.c,e.r))},
  /* his first way in, from between the trees */
  tatCome(){this.tatT0=this.time.now+5000;const at=this.tatSpot(),w=at&&this.dashWay(...at,true);if(!w||!w.edge)return;this.tatSettle(at);this.tatPost();const e=w.pop(),v=this.tatMake(e.x,e.y,'in');v.from=e;v.path=w.reverse();v.spr.setAlpha(0);v.sh.setAlpha(0)},
  tatReady(){const v=this.tat;return tatOn()&&!!this.tatSpr&&(!v||(v.mode==='out'&&!v.path.length&&!v.hop))},
  tatAt(){const v=this.tat,s=this.tatSpr;return v?[v.x,v.y-18]:s?[s.x,s.y-18]:null},
  tatTick(){const v=this.tat;if(!tatOn()){if(this.tatDue()&&this.time.now>this.tatT0&&!G.deco&&!G.ui.modal&&!this.moving)this.tatCome();return}
    if(!this.tatSpr)return;const f=tatLook();if(this.tatSpr.frame.name!==f)this.tatSpr.setFrame(f);if(this.moving)return;const out=isNight()&&!G.deco;
    if(!v){if(out)this.tatOut()}else if(v.mode==='in')v.ms=G.deco?TAT_MS.fast:TAT_MS.in;
    else if(v.mode==='out'){if(!out){v.mode='home';v.path=[];v.rest=0;v.ms=G.deco?TAT_MS.fast:TAT_MS.home}}
    else if(v.mode==='home'){if(out){v.mode='out';v.path=[];v.ms=TAT_MS.out}else if(G.deco)v.ms=TAT_MS.fast}},
  /* he stands still with nowhere to go yet: back on the post, a way back to it, or a new stroll */
  tatNext(v){const t=this.time.now,[c,r]=this.tatCell(v),[hc,hr]=this.tatHome();
    if(v.mode==='out'){if(gIs('tatters')){/* the hand points at him: he waits */v.rest=t+500;return}
      const L=this.tatRest(this.dashMap(c,r,null,7)),e=L[Math.random()*L.length|0];v.rest=t+(e?0:3000);if(e)v.path=this.dashChain(e);return}
    if(Math.hypot(v.x-hc*T-8,v.y-hr*T-11)<1){this.tatGone();this.tatPost();return}
    const e=this.dashMap(hc,hr,c+','+r).get(c+','+r);if(e){v.miss=0;v.path=this.dashChain(e).reverse();return}
    if(++v.miss<3){v.rest=t+1500;return}/* walled off */v.mode='fade';this.tweens.killTweensOf(v.spr);this.tweens.add({targets:[v.spr,v.sh],alpha:0,duration:500,onComplete:()=>{if(this.tat!==v)return;this.tatGone();this.tatPost()}})},
  tatStep(dt){const v=this.tat;if(!v||v.mode==='fade')return;const s=v.spr,t=this.time.now,[hc,hr]=this.tatHome();
    if(!v.hop){if(t<v.rest)return;if(v.pose){v.pose=0;s.setTexture('tat50',v.base)}
      if(v.react!=null){v.base=0;s.setTexture('tatR50',v.react);v.react=null;v.pose=1;v.rest=t+1000;return}
      let p=v.path[0];while(p&&Math.hypot(p.x-v.x,p.y-v.y)<.5){v.path.shift();p=v.path[0]}
      if(!p){this.tatNext(v);return}if(p.c!==undefined&&!(p.c===hc&&p.r===hr)&&p.c+','+p.r!==this.tatCell(v).join()&&!this.fmTile(p.c,p.r)){/* something was put in his way */v.path=[];this.tatNext(v);return}
      const dx=p.x-v.x,dy=p.y-v.y,q=Math.hypot(dx,dy),k=Math.min(1,TAT_HOP/q);v.base=Math.abs(dx)>=Math.abs(dy)?(dx>0?6:3):dy<0?9:0;v.hop={x:v.x,y:v.y,dx:dx*k,dy:dy*k,t:0,end:k===1};this.tweens.killTweensOf(s);s.setScale(.5)}
    /* bent peg, up and over, bent peg again. The shadow stays on the ground */
    const h=v.hop;h.t+=Math.min(dt,60);const k=Math.min(1,h.t/v.ms),a=Math.min(1,Math.max(0,(k-.2)/.6)),up=a>0&&a<1;v.x=h.x+h.dx*a;v.y=h.y+h.dy*a;
    if(k===1){v.hop=null;if(h.end)v.path.shift();if(!v.path.length){this.breathe(s);if(v.mode==='out'){if(Math.random()<.6)v.base=0;if(v.react==null)v.rest=t+1500+Math.random()*4000}}}
    s.setTexture('tat50',v.base+(k===1?0:up?2:1)).setPosition(v.x,v.y+1-TAT_LIFT*4*a*(1-a)).setDepth(v.y);v.sh.setPosition(v.x,v.y);
    if(v.from){const f=Math.min(1,Math.hypot(v.x-v.from.x,v.y-v.from.y)/T);s.setAlpha(f);v.sh.setAlpha(f);if(f===1)v.from=null}}
});
