/* ================= VIVI THE PAINTER AND PICTURE MODE ================= */
/* Rob's painter (Dec 24). She stands at her easel and paints; tapped, she frames the view with her hands and picture mode opens. She orders like the others (09e_own_orders.js).
   She walks in once, at level 10: st.viviIn = she is here, st.bpos.easel = her place, two tiles (she on the left one, the easel on the right), which can be moved but never
   put away (BSTAY). viviSpr and easelSpr = the two at work. vivi = her walking in. Never both. */
const VIVI_SP=40/* pixels a second */,VIVI_BEAT=800/* one brush stroke, ms */;
Object.assign(Farm.prototype,{
  buildVivi(){const was=this.viviWas;this.viviWas=null;this.viviT0=this.time.now+2500;this.viviOpen(was)},
  viviDue(){return G.st.tut>=99&&G.st.level>=VIVI_LV},
  /* the tile she stands on, and the spot on it: a little to the right, so her brush reaches the canvas */
  viviHome(){return bCell('easel',...((G.st.bpos||{}).easel||BDEF.easel))},
  viviXY(){const [x,y]=bAt('easel',...this.viviHome());return[x-5,y]},
  viviSpot(){const at=autoSpot('easel',...bCell('easel',...BDEF.easel)),fm=this.fmCR();return at&&!(fm[1]===at[1]&&(fm[0]===at[0]||fm[0]===at[0]+1))?at:null},
  viviSettle(at){const st=G.st;st.viviIn=1;(st.bpos=st.bpos||{}).easel=bAt('easel',...at);save()},
  /* the farm comes into view (she is at her easel), or was drawn again while she walked in (was = her before that) */
  viviOpen(was){if(this.vivi)this.viviGone();if(!viviOn()){if(!this.viviDue()||G.deco)return;const at=this.viviSpot();if(!at||this.dashWay(...at,true))return;/* no way in from outside: she is simply there */this.viviSettle(at)}
    if(was){const v=this.viviMake(was.x,was.y);v.from=was.from;v.spr.setAlpha(was.spr.alpha);this.viviRoute(v)}else this.viviWork()},
  /* at work; fresh = she just walked in and sets her easel up */
  viviWork(fresh){if(this.viviSpr)return;const [x,y]=this.viviXY(),s=this.viviSpr=this.add.image(x,y,'viviP53',1).setScale(.5).setOrigin(.5,1).setDepth(y+.01)/* the brush lies over the canvas */,e=this.easelSpr=this.add.image(x+11,y,'easel53').setScale(.5).setOrigin(.5,1).setDepth(y);
    castShade(this,s);castShade(this,e);s.pose=0;
    if(fresh){Snd.tap(.8);e.setScale(.5,.1);this.tweens.add({targets:e,scaleY:.5,duration:260,ease:'Back.Out'})}
    [[s,-2,8,32,42],[e,3,14,30,36]].forEach(([o,...b])=>{o.setInteractive(new Phaser.Geom.Rectangle(...b),Phaser.Geom.Rectangle.Contains);o.on('pointerdown',p=>{p.__ui=p.downTime;if(G.ui.modal||G.deco||this.moving||s.pose)return;this.bldTap('easel',()=>this.viviTap())})})},
  viviMake(x,y){const s=this.add.image(x,y+1,'vivi53',0).setScale(.5).setOrigin(.5,1).setDepth(y);return this.vivi={x,y,spr:s,sh:this.add.ellipse(x,y,10,3,0x000000,.22).setDepth(-4000),path:[],ft:0,rest:0,miss:0}},
  viviGone(){const v=this.vivi;this.vivi=null;if(v){v.spr.destroy();v.sh.destroy()}},
  /* her walk in, from between the trees */
  viviCome(){this.viviT0=this.time.now+5000;const at=this.viviSpot(),w=at&&this.dashWay(...at,true);if(!w||!w.edge)return;this.viviSettle(at);const e=w.pop(),v=this.viviMake(e.x,e.y);v.from=e;v.path=w.reverse();v.spr.setAlpha(0);v.sh.setAlpha(0)},
  /* the way to her tile from where she is; still in the trees she heads for it once she is on the land */
  viviRoute(v){const [hc,hr]=this.viviHome(),c=Math.floor(v.x/T),r=Math.floor((v.y-1)/T);
    if(!landIn(c,r)){const w=this.dashWay(hc,hr,true);if(w){if(w.edge)w.pop();v.path=w.reverse();return}}
    const e=this.dashMap(hc,hr,c+','+r).get(c+','+r);if(e){v.miss=0;v.path=this.dashChain(e).reverse();return}
    if(++v.miss<3){v.rest=this.time.now+1500;return}/* walled off */v.fade=1;this.tweens.add({targets:[v.spr,v.sh],alpha:0,duration:500,onComplete:()=>{if(this.vivi!==v)return;this.viviGone();this.viviWork(1)}})},
  viviReady(){return viviOn()&&!!this.viviSpr},
  viviAt(){const s=this.viviSpr;return s?[s.x+4,s.y-18]:null},
  /* she frames the view with her hands, then it is the player's turn */
  viviTap(){const s=this.viviSpr;Snd.tap(1);haptic();this.viviPose(0,1400);this.time.delayedCall(600,()=>{if(this.viviSpr===s&&this.sys.isActive())G.ui.picOpen()})},
  /* holds one pose for a moment: 0 = hands up as a frame, 1 = leans back and squints, 2 = her palette. Nothing while she walks */
  viviPose(f,ms){const s=this.viviSpr;if(!s)return;s.pose=this.time.now+ms;s.setTexture('viviR53',f)},
  viviTick(){if(!viviOn()&&this.viviDue()&&this.time.now>this.viviT0&&!G.deco&&!G.ui.modal&&!this.moving)this.viviCome()},
  viviStep(dt){const v=this.vivi,t=this.time.now;
    /* brush up, brush down; now and then she leans back and squints, or studies her palette */
    if(!v){const s=this.viviSpr;if(!s)return;if(s.pose){if(t<s.pose)return;s.pose=0}const n=Math.floor(t/VIVI_BEAT),b=n%18,look=b>12&&b<16?1+Math.floor(n/18)%2:0,k=look?'viviR53':'viviP53',f=look||n%2;if(s.texture.key!==k||s.frame.name!==f)s.setTexture(k,f);return}
    if(v.fade)return;const s=v.spr;if(t<v.rest){s.setFrame(v.base||0);return}
    const [hc,hr]=this.viviHome();let d=VIVI_SP*(G.deco?3:1)*Math.min(dt,60)/1000;const x0=v.x,y0=v.y;
    while(d>0){const p=v.path[0];if(!p){if(Math.hypot(v.x-hc*T-8,v.y-hr*T-11)<1){this.viviGone();this.viviWork(1);return}this.viviRoute(v);break}
      if(p.c!==undefined&&!(p.c===hc&&p.r===hr)&&(p.c!==Math.floor(v.x/T)||p.r!==Math.floor((v.y-1)/T))&&!this.fmTile(p.c,p.r)){/* something was put in her way */v.path=[];this.viviRoute(v);break}
      const q=Math.hypot(p.x-v.x,p.y-v.y);if(q>d){v.x+=(p.x-v.x)/q*d;v.y+=(p.y-v.y)/q*d;break}d-=q;v.x=p.x;v.y=p.y;v.path.shift()}
    const dx=v.x-x0,dy=v.y-y0;if(dx||dy)v.base=Math.abs(dx)>=Math.abs(dy)?(dx>0?6:3):dy<0?9:0;v.ft+=dt;s.setFrame((v.base||0)+(dx||dy?[1,0,2,0][Math.floor(v.ft/170)%4]:0)).setPosition(v.x,v.y+1).setDepth(v.y);v.sh.setPosition(v.x,v.y);
    if(v.from){const f=Math.min(1,Math.hypot(v.x-v.from.x,v.y-v.from.y)/T);s.setAlpha(f);v.sh.setAlpha(f);if(f===1)v.from=null}},
  /* picture mode: bubbles, bars and other markers go unseen by the camera (their own visible and alpha stay untouched). They float above everything else;
     what flies up there too is part of the view */
  picHide(){const c=this.cameras.main,H=this.picHid=this.picHid||new Set(),off=o=>{if(o&&!(o.cameraFilter&c.id)){o.cameraFilter|=c.id;H.add(o)}};
    this.children.list.forEach(o=>{if(o.depth>=9000&&!(o.texture&&PIC_SKY.has(o.texture.key)))off(o)});[this.vil,this.carp,this.ped,this.mayor].forEach(v=>v&&off(v.bub))},
  picShow(){const c=this.cameras.main;(this.picHid||[]).forEach(o=>{o.cameraFilter&=~c.id});this.picHid=null}
});
/* fireflies, butterflies and birds */
const PIC_SKY=new Set(['px','bfly23','bird23']);
/* the painted frame round a picture: k = canvas pixels to one art pixel. Wood with a light and a shaded side, a gold line, dabs of paint in the corners and the game's name below */
const PIC_B=13,PIC_F=21/* art pixels: sides and top, bottom */;
function picFrame(img,w,h,k){const W=Math.ceil(w/k)+PIC_B*2,H=Math.ceil(h/k)+PIC_B+PIC_F,cv=document.createElement('canvas');cv.width=W*k;cv.height=H*k;const x=cv.getContext('2d'),R=(a,b,c,d,col)=>{x.fillStyle=col;x.fillRect(a*k,b*k,c*k,d*k)},r2=W-PIC_B,b2=H-PIC_F;
  R(0,0,W,H,'#3e281f');R(1,1,W-2,H-2,'#a8713f');R(1,1,W-2,2,'#d39a5c');R(1,1,2,H-2,'#c98d52');R(1,H-3,W-2,2,'#7c4e30');R(W-3,1,2,H-2,'#875634');
  /* the grain */for(let i=0,s=7;i<(W+H)/5;i++){s=(s*73+41)%9973;const n=5+s%9,t=4+s%5;if(i%2){const a=4+s*31%Math.max(1,W-n-8);R(a,i%4===1?t:H-PIC_F+6+s%10,n,1,s%3?'#94602f':'#b98150')}else{const b=4+s*31%Math.max(1,H-n-8);R(i%4?t:r2+4+s%5,b,1,n,s%3?'#94602f':'#b98150')}}
  R(PIC_B-3,PIC_B-3,r2-PIC_B+6,b2-PIC_B+6,'#5c3b2b');R(PIC_B-2,PIC_B-2,r2-PIC_B+4,b2-PIC_B+4,'#e8be60');R(PIC_B-1,PIC_B-1,r2-PIC_B+2,b2-PIC_B+2,'#5c3b2b');x.imageSmoothingEnabled=false;x.drawImage(img,PIC_B*k,PIC_B*k,(W-PIC_B*2)*k,(H-PIC_B-PIC_F)*k);
  /* paint: a big dab, a small one and a drop */const dab=(a,b,c,l)=>{R(a+1,b,4,6,c);R(a,b+1,6,4,c);R(a+1,b+1,2,1,l)},dot=(a,b,c)=>R(a,b,2,2,c);
  dab(2,2,'#c8553f','#ef9079');dab(9,3,'#e8a63a','#fbd98a');dot(4,10,'#c8553f');dab(W-8,2,'#4f8fb0','#9fd0e2');dab(W-15,3,'#7aa84a','#b9d98a');dot(W-6,10,'#4f8fb0');
  dab(2,H-8,'#8a62a8','#c8a6de');dot(10,H-5,'#8a62a8');dab(W-8,H-8,'#d9779a','#f6b6c9');dot(W-12,H-5,'#d9779a');
  /* the name on a little plate */const fs=10,pw=62,ph=13,px=Math.round((W-pw)/2),py=H-PIC_F+5;R(px,py,pw,ph,'#5c3b2b');R(px+1,py+1,pw-2,ph-2,'#f3dfb4');R(px+1,py+1,pw-2,1,'#fff4d6');
  x.fillStyle='#4a2f22';x.font=fs*k+'px '+FONT;x.textAlign='center';x.textBaseline='middle';x.fillText('FarmerJack',(px+pw/2)*k,(py+ph/2+.5)*k);return cv}
/* how this device keeps a picture: 'share' = the phone's own sheet, 'file' = a download, '' = neither (the Android app has no way to pass a file on) */
function picWay(f){const app=!!(/; wv\)/.test(navigator.userAgent)||window.androidBridge||(window.Capacitor&&window.Capacitor.isNativePlatform&&window.Capacitor.isNativePlatform())),touch=!!(window.matchMedia&&matchMedia('(pointer:coarse)').matches);let can=false;try{can=!!(navigator.canShare&&navigator.share&&navigator.canShare({files:[f]}))}catch(e){}
  return can&&(touch||app)?'share':app?'':'file'}
function picFile(f){const a=document.createElement('a'),u=URL.createObjectURL(f);a.href=u;a.download=f.name;document.body.appendChild(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(u),60000)}
Object.assign(UI.prototype,{
  /* Everything of the HUD goes unseen; the weather stays. A pane over the farm takes the fingers: one moves the view, two zoom. Only the shutter and the X are there. */
  picOpen(){if(this.pic||this.modal||this.leaving||G.deco||this.book||!G.farm.sys.isActive())return;this.popClose();if(this.bagOpen){this.bagOpen=false;this.refreshTools()}
    const u=v=>this.u(v),z=this.add.zone(0,0,this.W,this.H).setOrigin(0).setDepth(86).setInteractive(),P=this.pic={z,on:new Map(),hid:new Set(),photo:null,busy:false};
    z.on('pointerdown',p=>{p.__ui=p.downTime;P.on.set(p.id,{p,x:p.x,y:p.y})});z.on('pointermove',p=>this.picDrag(p));z.on('pointerup',p=>P.on.delete(p.id));
    z.on('wheel',(p,dx,dy)=>{if(!P.photo)G.farm.zoomAt(G.farm.cameras.main.zoom*(dy>0?.9:1.1),p.x,p.y)});
    P.x=this.button(this.W-u(34),u(34),u(44),u(44),{icon:'icX',style:'btnX2',pitch:.9,onTap:()=>this.picShut()}).setDepth(87);
    P.snap=this.button(this.W/2,this.H-u(44),u(72),u(44),{icon:'icShutter',style:'btn',onTap:()=>this.picSnap()}).setDepth(87);P.snap.pressSnd=()=>{};
    this.picTick();[P.x,P.snap].forEach(b=>{b.setScale(.6);this.tweens.add({targets:b,scale:1,duration:180,ease:'Back.Out'})});gEv('vivi',this)},
  picShut(){const P=this.pic;if(!P)return;this.picDrop();this.pic=null;[P.z,P.x,P.snap].forEach(o=>o.destroy());const id=this.cameras.main.id;P.hid.forEach(o=>{o.cameraFilter&=~id});if(G.farm.picShow)G.farm.picShow();this.tapGuard();save()},
  picDrag(p){const P=this.pic,q=P&&P.on.get(p.id);if(!q||P.photo||P.busy)return;/* a finger whose lift was lost */for(const [k,o] of P.on)if(!o.p.isDown)P.on.delete(k);if(!P.on.has(p.id))return;
    const F=G.farm,c=F.cameras.main,o=[...P.on.values()].find(e=>e!==q),n=o?2:1;/* two fingers: the point between them moves half as far */c.scrollX-=(p.x-q.x)/n/c.zoom;c.scrollY-=(p.y-q.y)/n/c.zoom;
    if(o){const d0=Math.hypot(q.x-o.x,q.y-o.y),d=Math.hypot(p.x-o.x,p.y-o.y);if(d0>4&&d>4)F.zoomAt(c.zoom*d/d0,(p.x+o.x)/2,(p.y+o.y)/2)}q.x=p.x;q.y=p.y;F.camMoved()},
  /* each frame: whatever came up meanwhile is hidden too; a panel that opens by itself ends picture mode */
  picTick(){const P=this.pic;if(!P)return;if(this.modal||this.leaving||G.deco||this.book||!G.farm.sys.isActive()){this.picShut();return}
    const id=this.cameras.main.id,own=new Set([P.z,...(P.busy?[]:[P.x,P.snap,this.gH,this.gC]),P.flash,P.photo&&P.photo.dim,P.photo&&P.photo.c,P.photo&&P.photo.b,this.star,...(this.wxObjs||[])]);if(this.gStepOf()!=='vivi'){own.delete(this.gH);own.delete(this.gC)}
    this.children.list.forEach(o=>{const hide=!own.has(o)&&!o.guard/* hidden, it would let the second tap of a double tap through */,h=P.hid.has(o);if(hide&&!h&&!(o.cameraFilter&id)){o.cameraFilter|=id;P.hid.add(o)}else if(!hide&&h){o.cameraFilter&=~id;P.hid.delete(o)}});G.farm.picHide()},
  gStepOf(){return gStep()&&G.st.gd?G.st.gd.id:null},
  /* click: the buttons go, the next frame is the picture */
  picSnap(){const P=this.pic;if(!P||P.busy||P.photo)return;P.busy=true;P.on.clear();this.tweens.killTweensOf(P.snap);P.snap.setScale(1);Snd.shutter();haptic(12);this.picTick();
    this.game.renderer.snapshot(im=>{if(this.pic!==P)return;const u=v=>this.u(v),k=this.q2(),cv=picFrame(im,this.W,this.H,k),fl=P.flash=this.add.rectangle(0,0,this.W,this.H,0xffffff,calm()?.25:.9).setOrigin(0).setDepth(92);
      this.tweens.add({targets:fl,alpha:0,duration:320,ease:'Quad.Out',onComplete:()=>{fl.destroy();P.flash=null}});
      cv.toBlob(b=>{if(this.pic===P&&b)this.picPhoto(cv,new File([b],'FarmerJack-'+new Date().toISOString().slice(0,10)+'.png',{type:'image/png'}));P.busy=false},'image/png')})},
  /* the framed picture on show, with Save where the device can keep it; the X goes back to framing. In the Android app (Rob, Dec 24: no new app for this) the picture has the
     whole screen to itself for a screenshot: the X fades out, and a tap anywhere goes back. Only a short tap of one finger, so a screenshot swipe doesn't count */
  picPhoto(cv,file){const P=this.pic,u=v=>this.u(v),way=picWay(file),k='vivipic',T_=this.textures;if(T_.exists(k))T_.remove(k);T_.addCanvas(k,cv).setFilter(Phaser.Textures.FilterMode.LINEAR);
    const bot=way?u(74):u(6),top=way?u(66):u(6),im=this.add.image(0,0,k),dim=this.add.rectangle(0,0,this.W,this.H,0x1e1414,way?.72:1).setOrigin(0).setDepth(88).setInteractive(),c=this.add.container(this.W/2,top+(this.H-top-bot)/2,[im]).setDepth(89);
    let one=null;dim.on('pointerdown',p=>{p.__ui=p.downTime;one=one&&one.isDown&&one!==p?null:p});dim.on('pointerup',p=>{if(!way&&one===p&&p.upTime-p.downTime<400&&Math.hypot(p.x-p.downX,p.y-p.downY)<u(8))this.picDrop(true)});const sc=Math.min((this.W-u(way?20:8))/im.width,(this.H-top-bot)/im.height,1);c.setScale(sc*1.12).setAngle(-1.5);this.tweens.add({targets:c,scale:sc,angle:0,duration:320,ease:'Back.Out'});
    /* the second tap of a double tap on the shutter must not close the picture or save it: for a moment only the X answers */const g=this.add.zone(0,0,this.W,this.H).setOrigin(0).setDepth(90.5).setInteractive();g.guard=1;g.on('pointerdown',p=>p.__ui=p.downTime);this.onceShown(()=>setTimeout(()=>{if(g.scene)g.destroy()},600));
    P.photo={dim,c,k,g,b:way?this.button(this.W/2,this.H-u(38),u(150),u(44),{label:'Save',size:16,style:'btnP',color:'#193d21',pitch:1.2,onTap:()=>this.picSave(file,way)}).setDepth(90):null};P.snap.setVisible(false);
    P.x.setDepth(91).onTap=()=>this.picDrop(true);if(!way)this.tweens.add({targets:P.x,alpha:0,delay:1500,duration:300,onComplete:()=>P.x.setVisible(false)});gEv('snap',this)},
  picDrop(back){const P=this.pic,f=P&&P.photo;if(!f)return;P.photo=null;[f.dim,f.c,f.b,f.g].forEach(o=>o&&o.destroy());this.textures.remove(f.k);if(!back)return;P.snap.setVisible(true);this.tweens.killTweensOf(P.x);P.x.setScale(1).setAlpha(1).setVisible(true).setDepth(87).onTap=()=>this.picShut();this.tapGuard()},
  picSave(file,way){const f=this.pic&&this.pic.photo;if(!f||f.busy)return;const done=()=>{if(this.pic&&this.pic.photo===f&&f.b&&f.b.label)f.b.label.setText('Saved!')};f.busy=true;if(way==='file'){picFile(file);done();/* a double tap saves it once */setTimeout(()=>{f.busy=false},1500);return}
    /* one sheet at a time */
    navigator.share({files:[file]}).then(done,e=>{/* closed without choosing, or a sheet is still open: nothing to say */if(e&&(e.name==='AbortError'||e.name==='InvalidStateError'))return;picFile(file);done()}).finally(()=>{f.busy=false})}
});
