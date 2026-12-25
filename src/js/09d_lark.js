/* ================= LARK THE FIDDLER ================= */
/* Rob's fiddler (Dec 24). He sits on his stump by the farmhouse and plays; tapped, he offers the songs of the seasons the player has been in, and "follow the seasons".
   He orders like the other villagers (09e_own_orders.js). He walks in once, when the farm has been in a second season: st.larkIn = he is here, st.bpos.lark = his stump, a piece that can be moved
   but never put away (BSTAY). st.heard = the seasons so far; st.song = the season whose song plays, none = follow the seasons (songIdx in 02_sound.js).
   larkSpr = him on the stump (the stump is part of that picture). lark = him walking in. Never both.
   With a finished Bandstand on the farm he plays there in the evening (lmStageAt, 09h_landmarks.js); in Build mode he is always at his own place. */
const LARK_SP=40/* pixels a second */,LARK_BOW=460/* one stroke, ms */;
Object.assign(Farm.prototype,{
  buildLark(){const was=this.larkWas;this.larkWas=null;this.larkT0=this.time.now+2500;this.larkOpen(was)},
  larkDue(){const st=G.st;return st.tut>=99&&st.level>=SEASON_UNLOCK&&(st.heard||[]).length>1},
  /* the first time, a farm that is older than Lark also gets the seasons it has been through, from its first day. A save without one was started before Dec 17, 2026,
     so it is over a week old and has been through the season before this one */
  larkHear(){const st=G.st,k=SEASONS[seasonIdx()];if(st.tut<99||(st.heard||[]).includes(k))return;
    if(!st.heard){st.heard=[];for(let i=st.sd0==null?1:Math.min(3,Math.floor(sdIdx()/SEASON_DAYS));i>0;i--){const q=SEASONS[seasonIdx(dayIdx()-i*SEASON_DAYS)];if(q!==k&&!st.heard.includes(q))st.heard.push(q)}}
    st.heard.push(k);save()},
  larkHome(){return bCell('lark',...((G.st.bpos||{}).lark||BDEF.lark))},
  /* by the farmhouse, else the nearest free tile */
  larkSpot(){const at=autoSpot('lark',...bCell('lark',...BDEF.lark));return at&&at.join()!==this.fmCR().join()?at:null},
  larkSettle(at){const st=G.st;st.larkIn=1;(st.bpos=st.bpos||{}).lark=bAt('lark',...at);save()},
  /* the farm comes into view (he is on his stump), or was drawn again while he walked in (was = him before that) */
  larkOpen(was){if(this.lark)this.larkGone();this.larkHear();if(!larkOn()){if(!this.larkDue()||G.deco)return;const at=this.larkSpot();if(!at||this.dashWay(...at,true))return;/* no way in from outside: he is simply there */this.larkSettle(at)}
    if(was){const v=this.larkMake(was.x,was.y);v.from=was.from;v.spr.setAlpha(was.spr.alpha);this.larkRoute(v)}else this.larkSit()},
  larkPlace(){const [x,y]=bAt('lark',...this.larkHome());return this.lmStageAt()||[x,y,y]},
  larkSit(){if(this.larkSpr)return;const [x,y,z]=this.larkPlace(),s=this.larkSpr=this.add.image(x,y,'larkP51',0).setScale(.5).setOrigin(.5,1).setDepth(z);castShade(this,s);
    s.setInteractive(new Phaser.Geom.Rectangle(-6,0,44,52),Phaser.Geom.Rectangle.Contains);s.on('pointerdown',p=>{p.__ui=p.downTime;if(G.ui.modal||G.deco)return;this.bldTap('lark',()=>{haptic();G.ui.songOpen()})})},
  larkMake(x,y){const s=this.add.image(x,y+1,'lark51',0).setScale(.5).setOrigin(.5,1).setDepth(y);return this.lark={x,y,spr:s,sh:this.add.ellipse(x,y,10,3,0x000000,.22).setDepth(-4000),path:[],ft:0,rest:0,miss:0}},
  larkGone(){const v=this.lark;this.lark=null;if(v){v.spr.destroy();v.sh.destroy()}},
  /* his walk in, from between the trees */
  larkCome(){this.larkT0=this.time.now+5000;const at=this.larkSpot(),w=at&&this.dashWay(...at,true);if(!w||!w.edge)return;this.larkSettle(at);const e=w.pop(),v=this.larkMake(e.x,e.y);v.from=e;v.path=w.reverse();v.spr.setAlpha(0);v.sh.setAlpha(0)},
  /* the way to his stump from where he is; still in the trees he heads for it once he is on the land */
  larkRoute(v){const [hc,hr]=this.larkHome(),c=Math.floor(v.x/T),r=Math.floor((v.y-1)/T);
    if(!landIn(c,r)){const w=this.dashWay(hc,hr,true);if(w){if(w.edge)w.pop();v.path=w.reverse();return}}
    const e=this.dashMap(hc,hr,c+','+r).get(c+','+r);if(e){v.miss=0;v.path=this.dashChain(e).reverse();return}
    if(++v.miss<3){v.rest=this.time.now+1500;return}/* walled off */v.fade=1;this.tweens.add({targets:[v.spr,v.sh],alpha:0,duration:500,onComplete:()=>{if(this.lark!==v)return;this.larkGone();this.larkSit()}})},
  larkReady(){return larkOn()&&!!this.larkSpr},
  larkAt(){const s=this.larkSpr;return s?[s.x,s.y-18]:null},
  /* to the bandstand and back: he fades out here and in there */
  larkShift(){const s=this.larkSpr;if(!s||s.going||this.moving)return;const [x,y]=this.larkPlace();if(s.x===x&&s.y===y)return;s.going=1;
    this.tweens.add({targets:s,alpha:0,duration:400,onComplete:()=>{if(!s.active)return;const [X,Y,z]=this.larkPlace();s.setPosition(X,Y).setDepth(z);this.tweens.add({targets:s,alpha:1,duration:400,onComplete:()=>s.going=0})}})},
  larkTick(){this.larkHear();this.larkShift();if(!larkOn()&&this.larkDue()&&this.time.now>this.larkT0&&!G.deco&&!G.ui.modal&&!this.moving)this.larkCome()},
  larkStep(dt){const v=this.lark,t=this.time.now;
    /* he plays while music can be heard: two strokes over and over, now and then with a tapping foot and a nod */
    if(!v){const s=this.larkSpr;if(!s)return;let f=0;if(t<(this.larkNod||0))f=3;else if(Snd.playing()){const n=Math.floor(t/LARK_BOW);f=n%2+(n%24>=16?2:0)}if(s.frame.name!==f)s.setFrame(f);return}
    if(v.fade)return;const s=v.spr;if(t<v.rest){s.setFrame(v.base||0);return}
    const [hc,hr]=this.larkHome();let d=LARK_SP*(G.deco?3:1)*Math.min(dt,60)/1000;const x0=v.x,y0=v.y;
    while(d>0){const p=v.path[0];if(!p){if(Math.hypot(v.x-hc*T-8,v.y-hr*T-11)<1){this.larkGone();this.larkSit();return}this.larkRoute(v);break}
      if(p.c!==undefined&&!(p.c===hc&&p.r===hr)&&(p.c!==Math.floor(v.x/T)||p.r!==Math.floor((v.y-1)/T))&&!this.fmTile(p.c,p.r)){/* something was put in his way */v.path=[];this.larkRoute(v);break}
      const q=Math.hypot(p.x-v.x,p.y-v.y);if(q>d){v.x+=(p.x-v.x)/q*d;v.y+=(p.y-v.y)/q*d;break}d-=q;v.x=p.x;v.y=p.y;v.path.shift()}
    const dx=v.x-x0,dy=v.y-y0;if(dx||dy)v.base=Math.abs(dx)>=Math.abs(dy)?(dx>0?6:3):dy<0?9:0;v.ft+=dt;s.setFrame((v.base||0)+(dx||dy?[1,0,2,0][Math.floor(v.ft/170)%4]:0)).setPosition(v.x,v.y+1).setDepth(v.y);v.sh.setPosition(v.x,v.y);
    if(v.from){const f=Math.min(1,Math.hypot(v.x-v.from.x,v.y-v.from.y)/T);s.setAlpha(f);v.sh.setAlpha(f);if(f===1)v.from=null}}
});
Object.assign(UI.prototype,{
  /* the songs, in a row over his head: one icon a season, then all four for "follow the seasons". A tap anywhere else puts them away */
  songOpen(){const st=G.st;if(this.songs||this.modal||this.leaving||G.deco||this.book)return;this.popClose();Snd.tap(1);if(this.bagOpen){this.bagOpen=false;this.refreshTools()}
    const u=v=>this.u(v),K=SEASONS.filter(k=>(st.heard||[]).includes(k)).concat(''),w=K.length*u(50)+u(8),z=this.add.zone(0,0,this.W,this.H).setOrigin(0).setDepth(40).setInteractive(),row=this.add.container(0,0).setDepth(41);
    z.on('pointerdown',p=>{p.__ui=p.downTime;this.songShut()});
    const Q=G.P/2,pod=this.add.nineslice(0,0,'hudpod',undefined,Math.round(w/Q),Math.round(u(56)/Q),12,12,12,12).setScale(Q);row.add(pod);
    const cur=SEASONS.includes(st.song)?st.song:'';row.btn=K.map((k,i)=>{const b=this.button((i-(K.length-1)/2)*u(50),0,u(44),u(44),{icon:k?SONG_IC[k]:'icYear',style:k===cur?'btnSel':'btn',onTap:()=>{this.songShut();this.songPick(k)}});b.song=k;row.add(b);return b});
    this.songs={z,row,w};this.songTick();row.setScale(.6);this.tweens.add({targets:row,scale:1,duration:160,ease:'Back.Out'});gEv('lark',this)},
  songShut(){const s=this.songs;if(!s)return;this.songs=null;s.z.destroy();s.row.destroy();this.tapGuard();gEv('song',this)},
  songPick(k){const st=G.st;if((st.song||'')===k)return;if(k)st.song=k;else delete st.song;save();Snd.refreshSeason()},
  /* it stays over him while the view moves */
  songTick(){const s=this.songs;if(!s)return;const p=G.farm.larkAt();if(!p||this.modal||G.deco||this.leaving||this.book){this.songShut();return}
    const u=v=>this.u(v),F=G.farm,a=F.toScreen(p[0],p[1]-6),b=F.toScreen(p[0],p[1]+18),m=s.w/2+u(6),top=u(62)+u(32),y=a.y-u(34);
    s.row.setPosition(Math.round(Math.max(m,Math.min(this.W-m,a.x))),Math.round(Math.min(this.H-u(96),y<top?b.y+u(36):y)))}
});
