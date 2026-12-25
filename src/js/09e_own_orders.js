/* ================= ORDERS FROM THEIR OWN SPOTS ================= */
/* The new villagers (Rob, Dec 24; `own` in VILLS) order like the others, but nobody pops in: the order's bubble hangs over them where they already are, and Dash walks to the
   order stand. A tap on the bubble opens the order; a tap on the one who asks stays what it was (Dash, who came for the order, opens it too).
   Farm.vil is then an empty container that follows them, so the order panel, its hearts and speech bubbles find them like any villager.
   An order can always be reached: someone who can't be there (fenced off, or not on the farm yet) leaves the bubble over the stand. The rules are in 04b_rules.js. */
const OWN_WAIT=20000/* ms an order waits for them before the stand shows it */,OWN_TOP=20/* foot to bubble */,
  /* at(farm) = where they stand, {x, y (foot), top, stand: at the order stand}, or null = not there; body(farm) = them, wherever they are;
     hail = the farmer walks over; bye = how they take a filled order (sad: a declined one) */
  OWN_SPOT={
    dash:{at:f=>{const v=f.dash,s=f.ownStand();return v&&!v.dir&&!v.stuck&&Math.floor(v.x/T)===s.tile[0]&&Math.floor((v.y-1)/T)===s.tile[1]?s:null},body:f=>f.dash,no:f=>f.dashNo&&!f.dash,bye:()=>{}/* he salutes before he goes (mailTick) */},
    tatters:{at:f=>{const b=f.tat||f.tatSpr;return b?{x:b.x,y:b.y,top:b.y-OWN_TOP}:null},body:f=>f.tat||f.tatSpr,hail:f=>{if(f.tat)f.tat.rest=f.time.now+5000},
      bye:(f,sad)=>{const v=f.tat;if(!v){if(f.tatSpr)f.tatSway(sad?170:90);return}/* tips his hat, or hides his face and then waves */if(v.mode==='fade')return;v.rest=0;v.react=sad?2:1;if(sad)f.time.delayedCall(1200,()=>{if(f.tat===v&&v.mode!=='fade'){v.rest=0;v.react=0}})}},
    lark:{at:f=>{const b=f.lark||f.larkSpr;return b?{x:b.x,y:b.y,top:b.y-OWN_TOP}:null},body:f=>f.lark||f.larkSpr,bye:f=>{f.larkNod=f.time.now+1000}/* a nod */},
    vivi:{at:f=>{const b=f.vivi||f.viviSpr;return b?{x:b.x,y:b.y,top:b.y-OWN_TOP}:null},body:f=>f.vivi||f.viviSpr,bye:(f,sad)=>f.viviPose(sad?2:1,1200)/* leans back, pleased; or back to her palette */},
    quill:{at:f=>{const v=f.quill;return v&&(v.mode==='in'||v.mode==='idle')&&v.spr.alpha===1?{x:v.x,y:v.y,top:v.y-OWN_TOP}:null},body:f=>f.quill,no:f=>!f.quillDue()/* the Museum was put away meanwhile */,hail:f=>{f.quill.rest=f.time.now+5000},
      bye:(f,sad)=>{const v=f.quill;if(v.mode==='in'||v.mode==='idle')f.quillPose(v,sad?'ledger':'bow',1400)}}
  };
Object.assign(Farm.prototype,{
  /* the place in front of the order stand, and the top of its roof */
  ownStand(){const [,,c1,r]=bTiles('stand',STAND_X,STAND_Y),s=this.standSpr;return{x:STAND_X,y:r*T+11,tile:[c1,r],stand:true,top:s&&s.active?artTop(s,STAND_X):STAND_Y-28}},
  /* instant = the order was open already when the farm came into view */
  ownOrder(o,instant){const v=this.vil=this.add.container(0,0);v.own=OWN_SPOT[o.who];v.spr=v;v.quiet=!!instant;v.t0=this.time.now;v.once('destroy',()=>{if(v.bub)v.bub.destroy()});this.standLook();this.ownStep()},
  ownTap(){const v=this.vil;if(!v||!v.ready)return;Snd.tap(.9);haptic();G.ev.emit('villagerTap')},
  /* every frame: the bubble stays with them */
  ownStep(){const b=this.ownBye;if(b){const p=b.scene&&b.own.body(this);if(p)b.setPosition(p.x,p.y);else{if(b.scene)b.destroy();this.ownBye=null}}
    const v=this.vil;if(!v||!v.own||!v.scene)return;const S=v.own;let p=S.at(this);const here=!!p;
    if(!p&&((S.no&&S.no(this))||this.time.now-v.t0>OWN_WAIT))p=this.ownStand();
    if(!p){if(v.bub){v.bub.destroy();v.bub=null}if(v.ready){v.ready=false;v.atStand=false;this.standLook()}return}
    v.setPosition(p.x,p.y);const y=p.top-BUB_GAP;
    if(!v.bub)v.bub=this.popBub(p.x,y,[this.add.image(0,0,'bubble').setOrigin(.5,1)],()=>this.ownTap(),1,8,14);else v.bub.setPosition(p.x,y);
    if(v.ready&&!!p.stand===!!v.atStand)return;const first=!v.ready;v.ready=true;v.atStand=!!p.stand;this.standLook();
    if(first){if(!v.quiet){Snd.villager();if(here&&this.farmer){if(S.hail)S.hail(this);this.fmGreet({c:Math.floor(p.x/T),r:Math.floor((p.y-1)/T),w:1,x:p.x,y:p.y})}}v.quiet=true;G.ev.emit('villagerArrived')}},
  /* the order is filled or declined. They stay, or go in their own time; the container follows them until their words are gone */
  ownLeave(sad){const v=this.vil;this.vil=null;v.ready=false;if(v.bub){v.bub.destroy();v.bub=null}this.standLook();if(this.ownBye&&this.ownBye.scene)this.ownBye.destroy();this.ownBye=null;
    if(!v.own.body(this)){/* nobody there: only the bubble over the stand */v.destroy();return}
    if(!sad)this.emHeart.explode(4,v.x,v.y-26);v.own.bye(this,sad);this.ownBye=v;this.time.delayedCall(3000,()=>{if(this.ownBye===v)this.ownBye=null;if(v.scene)v.destroy()})}
});
