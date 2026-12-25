/* ================= TOWN LANDMARKS ================= */
/* The big buildings of LANDMARKS (03_state.js) on the farm and their panel. Each is a placed piece (DECO lm) that is drawn in three stages:
   frame 0 = the site, 1 = under construction, 2 = the building. The rules are actPlaceDeco, actLandmarkGive and actLandmarkDone (04b_rules.js).
   The pictures below stand in until Rob's own art is there: load a sheet under the same key (lm_clock ...) and they are not drawn any more.
   Nothing here is made before a farm has a landmark, so players without one load and draw nothing new. */
/* the clock's face in its picture: middle of the dial, length of the hour and the minute hand, all in art pixels */
const LM_CLOCK={x:64,y:63,hour:6,min:9};
/* stand-in pictures, three frames side by side */
function lmTex(sc,k){if(sc.textures.exists(k))return;const d=decoOf(k),W=128,H=d.fh,fw=d.w*32,rows=d.rows*32,foot=Math.round(d.foot*H),x0=(W-fw)/2,t=sc.textures.createCanvas(k,W*3,H),x=t.getContext(),R=rng(k.length*31),
    B=(f,a,b,w,h,c)=>{x.fillStyle=c;x.fillRect(f*W+a,b,w,h)},box=(f,a,b,w,h,c)=>{B(f,a-1,b-1,w+2,h+2,'#3d2b2e');B(f,a,b,w,h,c)};
  /* the site: turned earth, corner posts and a rope */
  for(let j=0;j<rows-8;j++){const y=foot-rows+6+j,e=j<3?3-j:j>rows-12?j-rows+12:0;B(0,x0+4+e,y,fw-8-e*2,1,j%7<2?'#a87f52':'#b48c5d')}for(let i=0;i<40;i++)B(0,x0+8+Math.floor(R()*(fw-18)),foot-rows+10+Math.floor(R()*(rows-18)),2,1,R()<.5?'#c9a573':'#8f6a43');
  [foot-rows+12,foot-10].forEach(y=>B(0,x0+6,y,fw-12,1,'#efe0b8'));[x0+6,x0+fw-7].forEach(a=>B(0,a,foot-rows+12,1,rows-22,'#efe0b8'));[x0+4,x0+fw-9].forEach(a=>[foot-rows+4,foot-18].forEach(y=>box(0,a,y,5,14,'#a5693c')));
  if(k==='lm_clock'){const tower=(f,top)=>{/* stone foot, then the wooden tower */box(f,30,126,68,29,'#9c9a94');for(let j=0;j<4;j++)for(let i=0;i<7;i++)B(f,31+i*10-(j%2?5:0)+(j%2&&!i?5:0),127+j*7,j%2&&!i?4:9,6,['#aeaba3','#a19e97','#b8b5ab'][(i*2+j)%3]);
      box(f,39,top,50,126-top,'#b57a48');for(let a=39;a<89;a+=8)B(f,a,top,1,126-top,'#8f5a34');[39,85].forEach(a=>B(f,a,top,4,126-top,'#7c4a2c'));if(top<112)B(f,39,108,50,4,'#7c4a2c')};
    tower(1,84);/* scaffolding round the half-built tower */[24,100].forEach(a=>box(1,a,46,4,109,'#caa063'));[60,90,120].forEach(y=>box(1,20,y,88,4,'#d9b478'));for(let i=0;i<28;i++){B(1,28+i*2,118-i,2,2,'#a67c46')}box(1,50,74,28,8,'#caa063');
    tower(2,40);/* roof */for(let i=0;i<30;i++){const w=10+i*2;B(2,64-w/2-1,10+i,w+2,1,'#3d2b2e');B(2,64-w/2,10+i,w,1,i%5<1?'#7d3a34':i%5<3?'#b1514a':'#a04740')}box(2,33,40,62,4,'#7c4a2c');box(2,62,3,4,8,'#e2b64c');
    /* the blank dial: warm cream, so that it lights up at night */for(let y=-14;y<=14;y++)for(let a=-14;a<=14;a++){const r=Math.hypot(a,y);if(r<14.3)B(2,LM_CLOCK.x+a,LM_CLOCK.y+y,1,1,r>13?'#3d2b2e':r>11.4?'#b98a3e':'#f7e6b4')}[[0,-10],[10,0],[0,10],[-10,0]].forEach(([a,y])=>B(2,LM_CLOCK.x+a,LM_CLOCK.y+y,1,1,'#6b4a33'));
    /* window, door and a lamp */box(2,58,88,12,14,'#5b7f9b');B(2,63,88,2,14,'#7c4a2c');B(2,58,94,12,2,'#7c4a2c');box(2,56,130,16,25,'#6b4129');B(2,63,130,1,25,'#4e2e1f');B(2,68,143,2,2,'#e2b64c');box(2,80,134,6,8,'#ffdf8a')}
  else{const C={lm_band:'#6f9a63',lm_observ:'#5f7fae',lm_carousel:'#c9708c'}[k];[1,2].forEach(f=>{const top=f===1?foot-46:foot-70;box(f,x0+8,top,fw-16,foot-top-1,f===1?'#caa063':'#d9c39a');if(f===2)for(let i=0;i<22;i++){const w=20+i*4;B(f,64-w/2-1,top-22+i,w+2,1,'#3d2b2e');B(f,64-w/2,top-22+i,w,1,C)}else for(let y=top+8;y<foot-6;y+=12)B(f,x0+8,y,fw-16,2,'#a67c46')})}
  t.refresh();for(let f=0;f<3;f++)t.add(f,0,f*W,0,W,H)}
/* the picture a landmark shows now. One that is only held in hand (not started yet) shows what it will be */
const lmFrame=o=>{const L=lmCur();if(!L||L.k!==o.k)return 2;return{fund:0,build:1,ready:2}[lmStage()]};
Object.assign(Farm.prototype,{
  lmSprite(o,d){lmTex(this,d.k);const im=this.add.image((o.c+d.w/2)*T,(o.r+1)*T,d.sh,lmFrame(o)).setScale(.5).setOrigin(.5,d.foot).setDepth(o.r*T+15),W=im.width,H=im.height,w=d.w*32;im.lm=o;
    im.setInteractive(new Phaser.Geom.Rectangle((W-w)/2,H*.2,w,H*.8),Phaser.Geom.Rectangle.Contains);im.on('pointerdown',p=>{if(G.deco||G.ui.modal)return;p.__ui=p.downTime;this.holdArm(p,o,()=>{Snd.tap(.9);haptic();G.ui.openLandmark()})});if(d.lm==='clock')this.lmHands(im);return im},
  /* the clock tells the player's own time (dayHour): both hands are one small picture that follows the tower and is drawn again when the minute changes */
  lmHands(im){const N=LM_CLOCK.min*2+3,mid=LM_CLOCK.min+1,h=this.add.image(im.x,im.y,'__DEFAULT').setOrigin(.5);let at=-1;
    const draw=m=>{if(!this.textures.exists('lm_hands'))this.textures.createCanvas('lm_hands',N,N);const t=this.textures.get('lm_hands'),x=t.getContext();x.clearRect(0,0,N,N);const line=(turn,len,wide,c)=>{const a=turn*Math.PI*2,s=Math.sin(a),e=-Math.cos(a);x.fillStyle=c;for(let i=0;i<=len*2;i++){const X=Math.round(mid+s*i/2),Y=Math.round(mid+e*i/2);x.fillRect(X,Y,1,1);if(wide&&i<len*2)x.fillRect(X+(Math.abs(e)>=Math.abs(s)?1:0),Y+(Math.abs(e)>=Math.abs(s)?0:1),1,1)}};
        line(m%60/60,LM_CLOCK.min,0,'#5b3b33');line(m/720,LM_CLOCK.hour,1,'#3d2b2e');x.fillStyle='#b1514a';x.fillRect(mid,mid,1,1);t.refresh();h.setTexture('lm_hands')},
      tick=()=>{const on=im.visible&&im.frame.name===2;h.setVisible(on);if(!on)return;const m=Math.floor(dayHour()*60+1e-6);if(m!==at){at=m;draw(m)}h.setScale(im.scaleX,im.scaleY).setAlpha(im.alpha).setDepth(im.depth+.006).setPosition(im.x+(LM_CLOCK.x+.5-im.width*im.originX)*im.scaleX,im.y+(LM_CLOCK.y+.5-im.height*im.originY)*im.scaleY)};
    tick();this.events.on('postupdate',tick);im.once('destroy',()=>{this.events.off('postupdate',tick);h.destroy()})},
  lmSpr(id){return(this.decoObjs||[]).find(s=>s.active&&s.lm&&decoOf(s.lm.k).lm===id)},
  /* every second: the picture follows the stage, so the building stands there on time without a tap */
  lmTick(){(this.decoObjs||[]).forEach(s=>{if(!s.lm||!s.active)return;const f=lmFrame(s.lm);if(s.frame.name!==f)s.setFrame(f)})},
  lmDust(s,n){for(let i=0;i<n;i++)this.time.delayedCall(i*140,()=>{if(!s.active)return;Snd.build(i);this.emDirt.explode(6,s.x-s.displayWidth*.3+Math.random()*s.displayWidth*.6,s.y-2-Math.random()*16)})},
  /* welcomed: a hop and sparks over the finished landmark */
  lmUp(id){const s=this.lmSpr(id);if(!s)return;this.panTo(s.x,s.y-30,this.cameras.main.zoom,500);this.time.delayedCall(500,()=>{if(!s.active)return;this.tweens.add({targets:s,scaleY:{from:.42,to:.5},scaleX:{from:.54,to:.5},duration:500,ease:'Back.Out'});Snd.level();haptic(20);for(let i=0;i<4;i++)this.time.delayedCall(i*350,()=>{if(s.active)this.emSpark.explode(10,s.x-20+Math.random()*40,s.y-40-Math.random()*30)})})}
});
Object.assign(UI.prototype,{
  /* is there anything to show in the Landmarks panel (the Mayor's button) */
  lmAny(){return !!(lmCur()||lmOffer()||LANDMARKS.some(lmDone))},
  /* the one on offer or being built: what it takes, what is given and how long it builds. Below it, those that are done */
  openLandmark(at){const st=G.st,u=v=>this.u(v),N='#493126',GN='#193d21',GR='#3d6b32',GY='#807765',GH=u(44),G_=u(6),RH=u(56),IH=u(100),bw=u(100),cur=lmCur(),L_=cur||lmOffer(),stage=lmStage(),offer=!!L_&&!cur,cost=L_?(cur?lmSt().need:lmCost(L_)):{},rows=offer||stage==='fund'?Object.keys(cost).filter(k=>cost[k]>0):[],strip=stage==='build'||stage==='ready',done=LANDMARKS.filter(lmDone);let L=null,c0=null;
    if(!L_&&!done.length)return;LANDMARKS.forEach(q=>lmTex(this,q.k));const H=(L_?IH+G_+rows.length*(RH+G_)+(strip?GH+G_:0):0)+done.length*(RH+G_)-G_,foot=offer||stage==='ready';
    const days=ms=>ms>=864e5?`${Math.floor(ms/864e5)}d`+(ms%864e5>=36e5?` ${Math.floor(ms%864e5/36e5)}h`:''):fmtT(ms),re=()=>{const p=L.pos();this.closeModal(true);this.still(()=>this.openLandmark(p))},
      /* a cost: its icon, its name, and where to get more */of=k=>k==='gold'?['coin','Gold',null]:k==='planks'?['iplank','Planks',this.srcGo('plank')]:k==='nails'?['inails','Nails',this.srcGo('nail')]:['item_'+k,ITEM(k).name,this.itemGo(k)];
    this.openPanel({title:'Landmarks',icon:'icMayorH',bodyH:u(12)+H+u(12),footH:foot?u(20)+GH:0,body:(c,b)=>{c0=c;const x0=-b.w/2+u(12),y0=b.y0+u(12),fits=y0+H<=b.y1-u(7),x1=b.w/2-u(fits?12:20),W=x1-x0,mx=(x0+x1)/2,bx=x1-u(8)-bw/2,room=bw+u(16);L=this.panelList(c,b,y0,b.y1-u(8),H);let y=0;
        if(L_){const d=decoOf(L_.k),im=this.add.image(x0+u(52),y+IH/2,L_.k,2),tx=x0+u(104),mw=x1-tx-u(10),s=(IH-u(12))/d.fh;im.setScale(s);L.add([this.slice(mx,y+IH/2,W,IH,'strip2'),im,this.fitW(this.ntxt(tx,y+IH/2-u(strip?12:25),L_.name,16,N,{ox:0}),mw),this.fitW(this.ntxt(tx,y+IH/2+(strip?u(13):0),'Just for looks',14,GR,{ox:0}),mw),...(strip?[]:[this.fitW(this.ntxt(tx,y+IH/2+u(24),`Takes ${L_.days} days`,14,'#77634e',{ox:0}),mw)])]);y+=IH+G_;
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
