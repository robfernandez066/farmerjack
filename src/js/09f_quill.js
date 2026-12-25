/* ================= QUILL THE KEEPER OF RECORDS ================= */
/* Rob's record keeper (Dec 24). He lives by the Museum (the same Quill as at its research desk): he stands in front of it, reads his ledger, wipes his glasses and now and then
   walks a few steps around it. When a Blue Ribbon Book prize or a Museum wing keepsake is claimed, he hands over the ribbon (UI.quillGift); the claim itself is unchanged.
   He is on the farm while the Museum is: he walks in when it is placed and walks off when it goes into storage. st.quillIn = he has come before, so the farm opens with him there.
   He has no piece and no tile of his own. quill = him: mode 'in' on the way to his place, 'idle' there, 'out' leaving, 'fade' when there is no way out. */
const QUILL_SP=36/* pixels a second */,QUILL_FAR=5/* steps from his place */,QUILL_ACT={ledger:0,glasses:1,ribbon:2,bow:3};
Object.assign(Farm.prototype,{
  buildQuill(){const was=this.quillWas;this.quillWas=null;this.quillT0=this.time.now+2500;this.quillOpen(was)},
  quillDue(){return G.st.tut>=99&&hasMuseum()},
  quillCell(v){return[Math.floor(v.x/T),Math.floor((v.y-1)/T)]},
  /* his own place is taken for everybody else, not for him */
  quillOwn(fn){const q=this.vSpots.quill;delete this.vSpots.quill;try{return fn()}finally{if(q)this.vSpots.quill=q}},
  quillFree(c,r){return this.quillOwn(()=>this.fmTile(c,r))},
  /* in front of the Museum's door, else beside that, else the nearest tile where he is in full view. key = where the Museum stood then */
  quillHome(){const o=(G.st.deco||[]).find(x=>x.k==='museum');if(!o)return null;const fm=this.fmCR().join(),c=o.c+1,r=o.r+1;
    return this.quillOwn(()=>{const ok=(a,b)=>a+','+b!==fm&&this.fmRest(a,b),at=[[c,r],[c-1,r],[c+1,r]].find(p=>ok(...p))||nearTile(c,r,ok,8)||nearTile(c,r,(a,b)=>this.fmTile(a,b),8);return at&&{c:at[0],r:at[1],key:o.c+','+o.r}})},
  quillLost(v){const o=(G.st.deco||[]).find(x=>x.k==='museum'),h=v.home;return !!o&&(!h||h.key!==o.c+','+o.r||!this.quillFree(h.c,h.r))},
  /* the farm comes into view (he is at his place), or was drawn again (was = him before that: he keeps his place and his way, also while the Museum is in storage) */
  quillOpen(was){if(this.quill)this.quillGone();const st=G.st,due=this.quillDue();
    if(was&&was.mode!=='fade'){const v=this.quillMake(was.x,was.y,was.mode);v.from=was.from;v.spr.setAlpha(was.spr.alpha);v.sh.setAlpha(was.spr.alpha);v.home=was.home;
      if(was.mode==='out'&&!due)this.quillOut(v);else if(!due||v.mode==='idle'&&this.quillAtHome(v)){v.mode='idle';this.quillStop(v,1500)/* quillTick sees to the rest */}else this.quillGoHome(v);return}
    if(!due)return;const h=this.quillHome();if(!h)return;
    if(!st.quillIn){if(G.deco||this.dashWay(h.c,h.r,true))return;/* no way in from outside: he is simply there */st.quillIn=1;save()}
    const v=this.quillMake(h.c*T+8,h.r*T+11,'idle');v.home=h;this.quillStop(v,2000)},
  quillMake(x,y,mode){const s=this.add.image(x,y+1,'quill52',0).setScale(.5).setOrigin(.5,1).setDepth(y),v=this.quill={x,y,mode,spr:s,sh:this.add.ellipse(x,y,10,3,0x000000,.22).setDepth(-4000),path:[],ft:0,rest:0,miss:0,acts:0,give:0/* 1 while he hands over a ribbon */,base:0};
    s.setInteractive(new Phaser.Geom.Rectangle(-4,6,40,46),Phaser.Geom.Rectangle.Contains);s.on('pointerdown',p=>{p.__ui=p.downTime;if(G.ui.modal||G.deco||this.moving||v.give||v.mode==='out'||v.mode==='fade')return;Snd.tap(.9);haptic();v.tap=!v.tap;v.wait=0;this.quillPose(v,v.tap?'glasses':'ledger',1200);gEv('quill',G.ui)});return v},
  quillGone(){const v=this.quill;this.quill=null;delete this.vSpots.quill;if(v){v.spr.destroy();v.sh.destroy()}},
  quillAtHome(v){const h=v.home;return !!h&&Math.hypot(v.x-h.c*T-8,v.y-h.r*T-11)<1},
  /* a gesture, held for a moment. On his way he stops for it and then walks on */
  quillPose(v,k,ms){v.spr.setTexture('quillR52',QUILL_ACT[k]);v.pose=1;v.rest=this.time.now+ms},
  /* he stands: that tile is his now, so the farmer and the visitors keep off it */
  quillStop(v,ms){const [c,r]=this.quillCell(v);v.path=[];v.base=0;v.spr.setTexture('quill52',0);this.breathe(v.spr);this.vSpots.quill={c,r,w:1,usual:false,x:v.x,y:v.y};v.rest=this.time.now+ms},
  quillGo(v,path){v.path=path;v.miss=0;v.pose=0;delete this.vSpots.quill;this.tweens.killTweensOf(v.spr);v.spr.setTexture('quill52',v.base).setScale(.5)},
  /* first way in, from between the trees */
  quillCome(){this.quillT0=this.time.now+5000;const h=this.quillHome(),w=h&&this.dashWay(h.c,h.r,true);if(!w||!w.edge)return;const e=w.pop(),v=this.quillMake(e.x,e.y,'in');v.home=h;v.from=e;v.spr.setAlpha(0);v.sh.setAlpha(0);v.path=w.reverse();if(!G.st.quillIn){G.st.quillIn=1;save()}},
  /* to his place, from where he is; still in the trees he heads for it once he is on the land */
  quillGoHome(v){v.home=this.quillLost(v)?this.quillHome():v.home;const h=v.home,[c,r]=this.quillCell(v);if(v.mode==='out')v.mode='in';if(!h){v.rest=this.time.now+1500;return}
    if(!landIn(c,r)){const w=this.quillOwn(()=>this.dashWay(h.c,h.r,true));if(w){if(w.edge)w.pop();this.quillGo(v,w.reverse());return}}
    const e=this.quillOwn(()=>this.dashMap(h.c,h.r,c+','+r).get(c+','+r));if(e){this.quillGo(v,this.dashChain(e).reverse());return}
    if(++v.miss<3){v.rest=this.time.now+1500;return}/* walled off: he fades out and is at his place */this.quillFade(v,()=>{const n=this.quillMake(h.c*T+8,h.r*T+11,'idle');n.home=h;this.quillStop(n,2000)})},
  quillFade(v,then){v.mode='fade';delete this.vSpots.quill;this.tweens.killTweensOf(v.spr);this.tweens.add({targets:[v.spr,v.sh],alpha:0,duration:500,onComplete:()=>{if(this.quill!==v)return;this.quillGone();if(then)then()}})},
  quillOut(v){const w=this.quillOwn(()=>this.dashWay(...this.quillCell(v),true));if(!w||!w.edge){this.quillFade(v);return}v.mode='out';v.from=w[w.length-1];v.rest=0;this.quillGo(v,w)},
  quillReady(){const v=this.quill;return !!v&&v.mode==='idle'&&!v.path.length},
  quillAt(){const v=this.quill;return v?[v.x,v.y-18]:null},
  /* he can hand something over now */
  quillCan(){const v=this.quill;return !!v&&(v.mode==='in'||v.mode==='idle')&&v.spr.alpha===1&&!G.deco&&!this.moving&&this.sys.isActive()},
  /* the Museum was moved, is back again, or something was put where he stands: he goes to his place */
  quillShift(v){if(!this.quillDue()||!(this.quillLost(v)||!this.quillFree(...this.quillCell(v))))return false;this.quillGoHome(v);return true},
  /* the view goes gently closer to him, so the ribbon shows, and back to the player's own view (st.zoom, st.camX, st.camY) while he bows. That one stays the saved view all the while */
  quillView(v){const c=this.cameras.main,go=(z,x,y,ms,then)=>{const p={z:c.zoom,x:c.scrollX+c.width/2,y:c.scrollY+c.height/2};this.tweens.add({targets:p,z,x,y,duration:ms,ease:'Sine.InOut',onUpdate:()=>{c.setZoom(p.z);c.centerOn(p.x,p.y)},onComplete:then})};
    this.camMoved();go(Math.max(c.zoom,Math.min(c.zoom*2.5,G.z0*1.5)),v.x,v.y-14,700);this.time.delayedCall(2000,()=>go(this.zlim(G.z0*G.st.zoom),G.st.camX,G.st.camY,550,()=>this.fit()))},
  quillTick(){const v=this.quill;if(this.moving)return;
    if(!v){if(this.quillDue()&&this.time.now>this.quillT0&&!G.deco&&!G.ui.modal)this.quillCome();return}
    if(v.mode==='fade'||v.give)return;if(!this.quillDue()){if(v.mode!=='out'&&!G.deco)this.quillOut(v);return}
    if(v.mode==='out')this.quillGoHome(v);else if(v.mode==='idle'&&!v.path.length&&(this.time.now>=v.rest||!this.quillFree(...this.quillCell(v))/* covered: at once */))this.quillShift(v)},
  /* he stands and has nothing to do: a look in the ledger, a wipe of the glasses, and after a few of those a short walk and back */
  quillNext(v){const t=this.time.now;if(v.mode==='out'){this.quillGone();return}
    if(v.mode==='in'){if(!this.quillAtHome(v)||this.quillLost(v)){this.quillGoHome(v);return}v.mode='idle';this.quillStop(v,0);this.quillPose(v,'bow',900);return}
    if(!this.vSpots.quill){this.quillStop(v,1200);return}
    if(!this.moving&&this.quillShift(v))return;/* also while an order keeps him here */
    const home=this.quillAtHome(v),busy=gIs('quill')||G.deco||(this.vil&&this.vil.own===OWN_SPOT.quill);
    if(!busy&&++v.acts>(home?3:1)){v.acts=0;if(!home){this.quillGoHome(v);return}
      const fm=this.fmCR().join(),L=this.quillOwn(()=>[...this.dashMap(v.home.c,v.home.r,null,QUILL_FAR).values()].filter(e=>e.n>1&&e.c+','+e.r!==fm&&this.fmRest(e.c,e.r)));if(L.length){this.quillGo(v,this.dashChain(L[Math.random()*L.length|0]));return}}
    if(v.wait){v.wait=0;this.quillPose(v,Math.random()<.5?'ledger':'glasses',1600+Math.random()*1200)}else{v.wait=1;v.rest=t+1800+Math.random()*2800}},
  quillStep(dt){const v=this.quill;if(!v||v.mode==='fade')return;const s=v.spr,t=this.time.now;if(v.give||t<v.rest){if(!v.pose)s.setFrame(v.base);return}if(v.pose){v.pose=0;s.setTexture('quill52',v.base)}
    if(!v.path.length){this.quillNext(v);return}
    let d=QUILL_SP*(G.deco?3:1)*Math.min(dt,60)/1000;const x0=v.x,y0=v.y;
    while(d>0&&v.path.length){const p=v.path[0],[c,r]=this.quillCell(v);if(p.c!==undefined&&(p.c!==c||p.r!==r)&&!this.quillFree(p.c,p.r)){/* something was put in his way */v.path=[];if(v.mode==='out')this.quillOut(v);else this.quillGoHome(v);return}
      const q=Math.hypot(p.x-v.x,p.y-v.y);if(q>d){v.x+=(p.x-v.x)/q*d;v.y+=(p.y-v.y)/q*d;break}d-=q;v.x=p.x;v.y=p.y;v.path.shift()}
    const dx=v.x-x0,dy=v.y-y0;if(dx||dy)v.base=Math.abs(dx)>=Math.abs(dy)?(dx>0?6:3):dy<0?9:0;v.ft+=dt;s.setFrame(v.base+(dx||dy?[1,0,2,0][Math.floor(v.ft/170)%4]:0)).setPosition(v.x,v.y+1).setDepth(v.y);v.sh.setPosition(v.x,v.y);
    if(v.from){const f=Math.min(1,Math.hypot(v.x-v.from.x,v.y-v.from.y)/T);s.setAlpha(f);v.sh.setAlpha(f);if(f===1&&v.mode!=='out')v.from=null}}
});
Object.assign(UI.prototype,{
  /* a prize was claimed: the panel makes way, Quill presents the ribbon and bows, then the panel comes back (then) with the prize in it. false = he is not there: nothing happens here */
  quillGift(then){const F=G.farm,v=F.quill;if(!F.quillCan())return false;this.tapGuard();this.closeModal(true);v.base=0;v.give=1;F.quillPose(v,'ribbon',1900);F.quillView(v);/* the farm's clock: this scene starts anew when the screen turns */
    /* until the panel is back, no tap reaches the farm or the buttons */const z=this.add.zone(0,0,this.W,this.H).setOrigin(0).setDepth(999).setInteractive();z.guard=1;z.on('pointerdown',p=>p.__ui=p.downTime);this.time.delayedCall(2600,()=>z.destroy());
    F.time.delayedCall(600,()=>{Snd.chime();if(F.quill===v)F.emSpark.explode(8,v.x,v.y-18)});
    F.time.delayedCall(1700,()=>{if(F.quill===v&&v.mode!=='out'&&v.mode!=='fade')F.quillPose(v,'bow',900)});
    F.time.delayedCall(2600,()=>{v.give=0;if(!this.modal&&!this.leaving&&!this.book&&!G.deco&&!F.moving&&this.sys.isActive()&&F.sys.isActive())then()});return true}
});
