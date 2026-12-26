/* ================= TOWN LANDMARKS ================= */
/* The big buildings of LANDMARKS (03_state.js) on the farm and their panel. Each is a placed piece (DECO lm) that is drawn in three stages:
   frame 0 = the site, 1 = under construction, 2 = the building. The rules are actPlaceDeco, actLandmarkGive and actLandmarkDone (04b_rules.js).
   Art: Rob's (Dec 25), sprites/v61, a sheet a landmark and its 32 x 32 icon. New art for one: put it in under the same key with the same frames and set its row in LIGHTS
   (01b_lights.js), and LM_CLOCK, LM_STAGE or LM_TURN below where they fit it.
   Clock Tower: hands that tell the time. Bandstand: Lark plays there in the evening, and it wears bunting on festival days. Observatory: frames 2 to 5 = the dome opens for the
   night. Carousel: frames 2 to 9 = one turn. */
/* the clock's face in its picture: middle of the dial, length of the hour and the minute hand, all in art pixels */
const LM_CLOCK={x:63,y:52,hour:4,min:6,ink:'#62442f'};
/* Lark on the bandstand: where his stump stands and how far down the roof reaches in front of him, in art pixels; the hours he plays there */
const LM_STAGE={x:64,y:104,roof:68,from:17,to:22};
const LM_TURN={from:2,frames:8,ms:300},LM_DOME=275/* ms a frame */;
function loadLmArt(L){DECO.filter(d=>d.lm).forEach(d=>{L.spritesheet(d.k,`sprites/v61/${d.k}.png`,{frameWidth:128,frameHeight:128});L.image(d.icon,`sprites/v61/icon_${d.k}.png`)});L.image('lm_band_fest','sprites/v61/lm_band_fest.png')}
/* the picture a landmark shows now. One that is only held in hand (not started yet) shows what it will be */
const lmFrame=o=>{const L=lmCur();if(!L||L.k!==o.k)return 2;return{fund:0,build:1,ready:2}[lmStage()]},
  /* the same, with the observatory's dome open at night */
  lmLook=(sc,o)=>{const f=lmFrame(o);return f===2&&decoOf(o.k).lm==='observ'&&(sc.glowA||0)>=.6?5:f};
Object.assign(Farm.prototype,{
  lmSprite(o,d){const im=this.add.image((o.c+d.w/2)*T,(o.r+1)*T,d.sh,lmLook(this,o)).setScale(.5).setOrigin(.5,d.foot).setDepth(o.r*T+15),W=im.width,H=im.height,w=d.w*32;im.lm=o;
    im.setInteractive(new Phaser.Geom.Rectangle((W-w)/2,H*.2,w,H*.8),Phaser.Geom.Rectangle.Contains);im.on('pointerdown',p=>{if(G.deco||G.ui.modal)return;p.__ui=p.downTime;this.holdArm(p,o,()=>{Snd.tap(.9);haptic();G.ui.openLandmark()})});const more={clock:'lmHands',band:'lmBand',carousel:'lmTurn'}[d.lm];if(more)this[more](im);return im},
  /* q, a picture that belongs on the finished building im, follows it: at art pixel x,y, a hair in front of it. fn(on) runs before each frame */
  lmFollow(im,q,x,y,z,fn){const tick=()=>{const on=im.visible&&im.frame.name===2&&!im.parentContainer/* not on a group in hand */;q.setVisible(on);fn(on);if(on)q.setScale(im.scaleX,im.scaleY).setAlpha(im.alpha).setDepth(im.depth+z).setPosition(im.x+(x-im.width*im.originX)*im.scaleX,im.y+(y-im.height*im.originY)*im.scaleY)};
    tick();this.events.on('postupdate',tick);im.once('destroy',()=>{this.events.off('postupdate',tick);q.destroy()})},
  /* the clock tells the player's own time (dayHour): both hands are one small picture that follows the tower and is drawn again when the minute changes */
  lmHands(im){const N=LM_CLOCK.min*2+3,mid=LM_CLOCK.min+1,h=this.add.image(im.x,im.y,'__DEFAULT').setOrigin(.5);let at=-1;
    const draw=m=>{if(!this.textures.exists('lm_hands'))this.textures.createCanvas('lm_hands',N,N);const t=this.textures.get('lm_hands'),x=t.getContext();x.clearRect(0,0,N,N);const line=(turn,len,wide,c)=>{const a=turn*Math.PI*2,s=Math.sin(a),e=-Math.cos(a);x.fillStyle=c;for(let i=0;i<=len*2;i++){const X=Math.round(mid+s*i/2),Y=Math.round(mid+e*i/2);x.fillRect(X,Y,1,1);if(wide&&i<len*2)x.fillRect(X+(Math.abs(e)>=Math.abs(s)?1:0),Y+(Math.abs(e)>=Math.abs(s)?0:1),1,1)}};
        line(m%60/60,LM_CLOCK.min,0,LM_CLOCK.ink);line(m/720,LM_CLOCK.hour,1,LM_CLOCK.ink);t.refresh();h.setTexture('lm_hands')};
    this.lmFollow(im,h,LM_CLOCK.x+.5,LM_CLOCK.y+.5,.006,on=>{if(!on)return;const m=Math.floor(dayHour()*60+1e-6);if(m!==at){at=m;draw(m)}})},
  /* festival bunting, behind Lark so that his face stays free; the edge of the roof hangs in front of him */
  lmBand(im){const mk=(k,f)=>this.add.image(im.x,im.y,k,f).setOrigin(.5),flags=mk('lm_band_fest'),roof=mk(im.texture.key,2).setCrop(0,0,im.width,LM_STAGE.roof);
    this.lmFollow(im,flags,im.width/2,im.height/2,.005,on=>{if(on&&!festOn())flags.setVisible(false)});this.lmFollow(im,roof,im.width/2,im.height/2,.012,()=>{})},
  /* the turning picture lies over the carousel, which is cut to nothing meanwhile: its shadow, lights and taps stay as they are */
  lmTurn(im){const K=LM_TURN,q=this.add.image(im.x,im.y,im.texture.key,K.from).setOrigin(.5);let cut=false;
    this.lmFollow(im,q,im.width/2,im.height/2,.002,on=>{if(on!==cut){cut=on;if(on)im.setCrop(0,0,0,0);else im.setCrop()}if(on)q.setFrame(K.from+Math.floor(this.time.now/K.ms)%K.frames)})},
  lmSpr(id){return(this.decoObjs||[]).find(s=>s.active&&s.lm&&decoOf(s.lm.k).lm===id)},
  /* every second: a landmark that has become available is remembered, and the picture follows the stage, so the building stands there on time without a tap. The dome opens and closes frame by frame */
  lmTick(){if(actLandmarkOpen().ok)save();(this.decoObjs||[]).forEach(s=>{if(!s.lm||!s.active)return;const f=lmLook(this,s.lm),at=s.frame.name;if(at===f||s.dome&&s.dome.getOverallProgress()<1)return;if(at<2||f<2){s.setFrame(f);return}
    s.dome=this.time.addEvent({delay:LM_DOME,repeat:Math.abs(f-at)-1,callback:()=>{if(s.active&&s.frame.name>=2)s.setFrame(s.frame.name+Math.sign(f-at))}})})},
  /* Lark's place on the bandstand while he plays there: [x, y, depth], or null */
  lmStageAt(){const h=dayHour();if(h<LM_STAGE.from||h>=LM_STAGE.to||G.deco)return null;const s=this.lmSpr('band');return s&&s.visible&&s.frame.name===2?[s.x+(LM_STAGE.x-s.width*s.originX)*s.scaleX,s.y+(LM_STAGE.y-s.height*s.originY)*s.scaleY,s.depth+.01]:null},
  lmDust(s,n){for(let i=0;i<n;i++)this.time.delayedCall(i*140,()=>{if(!s.active)return;Snd.build(i);this.emDirt.explode(6,s.x-s.displayWidth*.3+Math.random()*s.displayWidth*.6,s.y-2-Math.random()*16)})},
  /* welcomed: a hop and sparks over the finished landmark */
  lmUp(id){const s=this.lmSpr(id);if(!s)return;this.panTo(s.x,s.y-30,this.cameras.main.zoom,500);this.time.delayedCall(500,()=>{if(!s.active)return;this.tweens.add({targets:s,scaleY:{from:.42,to:.5},scaleX:{from:.54,to:.5},duration:500,ease:'Back.Out'});Snd.level();haptic(20);for(let i=0;i<4;i++)this.time.delayedCall(i*350,()=>{if(s.active)this.emSpark.explode(10,s.x-20+Math.random()*40,s.y-40-Math.random()*30)})})}
});
Object.assign(UI.prototype,{
  /* is there anything to show in the Landmarks panel (the Mayor's button) */
  lmAny(){return !!(lmCur()||lmOffer()||LANDMARKS.some(lmDone))},
  /* the one on offer or being built: what it takes, what is given and how long it builds. Below it, those that are done */
  openLandmark(at){const st=G.st,u=v=>this.u(v),N='#493126',GN='#193d21',GR='#3d6b32',GY='#807765',GH=u(44),G_=u(6),RH=u(56),IH=u(100),bw=u(100),cur=lmCur(),L_=cur||lmOffer(),stage=lmStage(),offer=!!L_&&!cur,cost=L_?(cur?lmSt().need:lmCost(L_)):{},rows=offer||stage==='fund'?Object.keys(cost).filter(k=>cost[k]>0):[],strip=stage==='build'||stage==='ready',done=LANDMARKS.filter(lmDone);let L=null,c0=null;
    if(!L_&&!done.length)return;const H=(L_?IH+G_+rows.length*(RH+G_)+(strip?GH+G_:0):0)+done.length*(RH+G_)-G_,foot=offer||stage==='ready';
    const days=ms=>ms>=864e5?`${Math.floor(ms/864e5)}d`+(ms%864e5>=36e5?` ${Math.floor(ms%864e5/36e5)}h`:''):fmtT(ms),re=()=>{const p=L.pos();this.closeModal(true);this.still(()=>this.openLandmark(p))},
      /* a cost: its icon, its name, and where to get more */of=k=>k==='gold'?['coin','Gold',null]:k==='planks'?['iplank','Planks',this.srcGo('plank')]:k==='nails'?['inails','Nails',this.srcGo('nail')]:['item_'+k,ITEM(k).name,this.itemGo(k)];
    this.openPanel({title:'Landmarks',icon:'icMayorH',bodyH:u(12)+H+u(12),footH:foot?u(20)+GH:0,body:(c,b)=>{c0=c;const x0=-b.w/2+u(12),y0=b.y0+u(12),fits=y0+H<=b.y1-u(7),x1=b.w/2-u(fits?12:20),W=x1-x0,mx=(x0+x1)/2,bx=x1-u(8)-bw/2,room=bw+u(16);L=this.panelList(c,b,y0,b.y1-u(8),H);let y=0;
        if(L_){const d=decoOf(L_.k),im=this.add.image(x0+u(52),y+IH/2,L_.k,2),tx=x0+u(104),mw=x1-tx-u(10),s=(IH-u(12))/im.height;im.setScale(s);L.add([this.slice(mx,y+IH/2,W,IH,'strip2'),im,this.fitW(this.ntxt(tx,y+IH/2-u(strip?12:25),L_.name,16,N,{ox:0}),mw),this.fitW(this.ntxt(tx,y+IH/2+(strip?u(13):0),'Just for looks',14,GR,{ox:0}),mw),...(strip?[]:[this.fitW(this.ntxt(tx,y+IH/2+u(24),`Takes ${L_.days} days`,14,'#77634e',{ox:0}),mw)])]);y+=IH+G_;
          rows.forEach(k=>{const [ic,nm,src]=of(k),cy=y+RH/2;if(offer){this.goodsRow(L,x0,x1,cy,RH,ic,nm,null,u(100));L.add(this.ntxt(x1-u(14),cy,String(cost[k]),16,N,{ox:1}));y+=RH+G_;return}
            const got=lmGot(k),left=lmNeed(k)-got,n=lmGives(k),go=k!=='gold'&&!n&&left&&lmStands(L_.id)?src:null;this.goodsRow(L,x0,x1,cy,RH,ic,nm,`${got}/${lmNeed(k)}`,left?room:u(46),left?'#77634e':GR);
            if(!left){L.add(this.img(x1-u(26),cy,'recOk',1));y+=RH+G_;return}
            const q=this.button(bx,cy,bw,GH,{label:n?' ':go?'Get':'Give',size:14,style:n?'btnA':go?'btnN':'btnD',color:n?'#4a3324':go?N:GY,pitch:1.2,onTap:()=>{if(this.modal!==c0||!this.sameSpot('lm:'+k+(n?got:'go'))/* what is given changes the key: a double tap gives once */)return;if(!n){if(go){this.tapGuard();this.goSrc(go)}return}
                const z=actLandmarkGive(k,n);if(!z.ok){Snd.nope();return}this.goldShown=st.gold;save();haptic(10);this.refreshHud();if(z.full){const F=G.farm,s=F.lmSpr(z.id);F.lmTick();this.tapGuard();this.closeModal(true);if(s)F.lmDust(s,8);this.toast(`Building the ${L_.name}!`)}else{Snd.pop();re()}}});
            if(n)this.payLab(q,k==='gold'?'':'Give',k==='gold'?null:n,k==='gold'?n:null,bw,'#4a3324');q.enabled=n>0||!!go;L.add(q);y+=RH+G_});
          if(strip){L.add([this.slice(mx,y+GH/2,W,GH,'strip2'),this.ntxt(mx,y+GH/2,stage==='build'?`Building, ${days(lmSt().end-now())} left`:'It is finished!',16,N)]);y+=GH+G_}}
        done.forEach(q=>{const cy=y+RH/2;this.goodsRow(L,x0,x1,cy,RH,(x,Y)=>this.bIcon(q.k,x,Y),q.name,null,u(46));L.add(this.img(x1-u(26),cy,'recOk',1));y+=RH+G_});L.refresh();if(at)L.to(at)},
      foot:foot?(c,b)=>c.add(this.button(0,b.y0+u(10)+GH/2,b.w-u(24),GH,{label:offer?'Choose a spot':'Celebrate',size:16,style:'btnP',color:GN,pitch:1.2,onTap:()=>{if(this.modal!==c0)return;
          if(offer){this.tapGuard();this.closeModal(true);this.goBuild(L_.k);if(G.deco&&!G.deco.pv)this.toast('No free spot on your farm.');return}
          const z=actLandmarkDone();if(!z.ok)return;save();this.tapGuard();this.closeModal(true);G.farm.refreshHives();G.farm.lmUp(z.id)}})):null})}
});
