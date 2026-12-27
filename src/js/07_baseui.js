/* frames of the redesigned menus (01_art.js) */
const UI2=new Set(['pnl2','hdr2','ftr2','card2','card2Sel','strip2','tag2','tag2G','tag2R','tab2','tab2On','btnP','btnA','btnAd','btnN','btnD','btnX2','btnQ']),HDR_H=56,SELL_H=98,WHO_H=72; /* panel header and sell controls height, in u() */
/* Settings: Reduce motion (st.calm). Endless idle movement (swaying, bobbing, drifting) stands still, the camera jumps, nothing shakes or flashes, and no weather falls.
   What tells the player something stays: the bite, the reel, walking characters, a press of a button, the pointing hand (its loop has an onUpdate). */
const calm=()=>!!(G.st&&G.st.calm);
{const TM=Phaser.Tweens.TweenManager.prototype,add=TM.add;TM.add=function(c){const t=add.call(this,c);if(c&&c.repeat===-1&&!c.onUpdate){t.idle=1;if(calm())t.pause()}return t}}
function setCalm(on){G.st.calm=!!on;G.game.scene.scenes.forEach(s=>s.tweens&&(s.tweens.tweens||[]).forEach(t=>{if(!t.idle)return;if(on){t.pause();/* a glow that means something stops at its bright end, not where it happened to be */t.targets.forEach(o=>{if(o.rest)o.setAlpha(o.rest)})}else t.resume()}));/* each place has its own weather; one that sleeps draws it when it is entered */[G.ui,G.fui,G.lui].forEach(s=>{if(s&&s.sys.isActive())UI.prototype.buildWeather.call(s)});if(!G.ui.sys.isActive())G.uiDirty=true}
class BaseUI extends Phaser.Scene{
  init(){this.events.off('update',this.gTick,this);this.events.on('update',this.gTick,this);this.gC=null;this.gH=null;this.gK=null;
    /* a note still waiting for its turn when the screen was turned: its timer went with the old run, so it is asked for again */const n=G.noteOf;if(G.notePend===1&&n&&n.key===this.sys.settings.key)this.gNote(n.m,n.who)}
  /* guide box + hand for the current step, in whichever scene the step belongs to */
  gTick(){const st=G.st;if(!st||!this.W)return;const s=gStep(),g=st.gd,key=this.sys.settings.key,u=v=>this.u(v);
    if(!this.gC){this.gC=this.add.container(0,0).setDepth(52).setVisible(false);this.gH=this.img(0,0,'hand',1).setVisible(false).setDepth(96).setOrigin(.4,0);this.gBob=0}
    let on=!!(s&&(s.sc||'ui')===key&&st.tut>=99&&(!this.modal||s.inm)&&!this.leaving&&Date.now()-(G.gdT||0)>=(s.dl||0));
    if(on&&key==='ui'&&(this.tutBox.visible||this.pointerTarget||(G.deco&&!s.deco)))on=false;
    if(on)gShown();
    if(on&&s.ok&&s.ok()){gEv(s.ev,this);return}
    if(!on){this.gC.setVisible(false);this.gH.setVisible(false);return}
    const kk=g.id+':'+g.i;if(this.gK!==kk){this.gK=kk;this.gBuild(s.t);this.gCam(s)}
    this.gC.setVisible(!!s.t);const tg=this.gPt(s);if(tg){this.gH.setVisible(true);this.gBob+=.12;this.gH.setPosition(tg.x,tg.y+u(10)+Math.sin(this.gBob)*u(6));/* near the top edge of the farm the camera can't center it: the text drops below the hand instead of covering it */if(s.wp){const c=this.gC;c.y=tg.y-u(34)<c.y0+c.h0/2&&Math.abs(tg.x-c.x)<c.w0/2+u(16)?tg.y+u(76)+c.h0/2:c.y0}}else this.gH.setVisible(false);if(s.t)this.toastClear()}
  /* a short message never lies over the hint box: it goes right below */
  toastClear(){const t=this.toastC,u=this.u(6);if(!t||!t.active||this.modal)return;[[this.gC,'w0','h0'],[this.tutBox,'bw','bh']].forEach(([b,w,h])=>{if(b&&b.visible&&Math.abs(t.x-b.x)<(t.tw+b[w])/2&&Math.abs(t.y-b.y)<(t.th+b[h])/2+u/2)t.y=b.y+(b[h]+t.th)/2+u})}
  gBuild(m){const c=this.gC,u=v=>this.u(v),W=this.W;c.removeAll(true);if(!m)return;const w=Math.min(W-u(24),u(340)),t=this.txt(0,0,m,16,'#4a2f22',{wrap:w-u(36)}),h=t.height+u(28);c.add(this.slice(0,0,w,h,'panel'));c.add(t);
    if(this.sys.settings.key==='ui'){c.x=W/2;c.y=u(this.goalBtn&&this.goalBtn.visible?116/* below the goal button */:DEV_BUILD?112:76)+h/2}else{c.x=W/2;c.y=u(72)+h/2}
    c.y0=c.y;c.w0=w;c.h0=h;c.setScale(.9).setAlpha(0);this.tweens.add({targets:c,scale:1,alpha:1,duration:220,ease:'Back.Out'});Snd.tone({f:880,d:.12,v:.05});Snd.tone({f:1320,d:.15,v:.04,t:.06})}
  gCam(s){if(s.wp&&G.farm&&G.farm.sys.isActive()){const p=s.wp();if(p)G.farm.panTo(p[0],p[1],G.farm.cameras.main.zoom,800)}}
  gPt(s){if(s.at)return s.at(this);if(s.wp){const p=s.wp();return p&&G.farm?G.farm.toScreen(p[0],p[1]):null}return null}
  /* the short cozy note that ends a guide: waits for any open popup to close first */
  /* who: their portrait beside the words */
  gNote(m,who){G.notePend=1;G.noteOf={m,who,key:this.sys.settings.key};const go=()=>{if(!this.sys.isActive()||this.leaving||this.modal||this.pic){this.time.delayedCall(300,go);return}const u=v=>this.u(v),w=Math.min(this.W-u(40),u(300)),pw=who?u(76):0,px=pw?pw+u(12):0,tw=w-u(44)-px,t0=this.txt(0,0,m,15,'#4a2f22',{wrap:tw}),th=Math.max(t0.height,pw),h=th+u(100);t0.destroy();
      const fin=()=>{this.closeModal();G.notePend=0;/* the next waiting hint comes after the usual pause (featureHints), never back to back */if(G.ui)G.ui.hintAt=Date.now()};
      const c=this.openModal(w,h,c=>{const y=-h/2+u(30)+th/2;c.add(this.txt(px/2,y,m,15,'#4a2f22',{wrap:tw}));if(who)c.add(this.portrait(-w/2+u(22)+pw/2,y,who,1,pw));c.add(this.button(0,h/2-u(34),u(120),u(42),{label:'Got it',style:'btnG',size:16,onTap:fin}))},{onClose:fin,lock:true,keep:true});G.notePend=c};this.time.delayedCall(450,go)}

  u(v){return v*G.S}
  allowed(){return true}
  // ---------- primitives ----------
  q2(){return Math.max(1,Math.round(G.P/2))} /* pixel size of the redesigned menu frames: whole pixels only */
  slice(x,y,w,h,key='panel'){if(UI2.has(key)){const Q=this.q2();return this.add.nineslice(Math.round(x),Math.round(y),key,undefined,Math.max(12,Math.round(w/Q)),Math.max(12,Math.round(h/Q)),5,5,5,5).setScale(Q)}const P=G.P;return this.add.nineslice(Math.round(x),Math.round(y),key,undefined,Math.max(8,Math.round(w/P)),Math.max(8,Math.round(h/P)),3,3,3,3).setScale(P)}
  txt(x,y,s,size=16,color='#4a2f22',o={}){s=String(s).replace(/f([ilt])/g,'f\u200C$1');const num=o.num||/^[\d\s+x\/XP]+$/.test(s);if(size<14)size+=(14-size)*.7; /* Rob: small text was hard to read on phones */size*=num?1.45:1.08;let px=Math.round(size*G.S);px=Math.max(8,Math.round(px/8)*8); /* numbers snap too: one shared size ladder keeps digits uniform */ /* Tiny5 is a pixel font: whole multiples of 8px keep every glyph pixel sharp */const t=this.add.text(x,y,s,{fontFamily:num?NUMFONT:FONT,fontSize:px+'px',color,align:o.align||'center',fontStyle:o.bold&&!num?'bold':'normal',wordWrap:o.wrap?{width:o.wrap}:undefined,stroke:o.stroke||undefined,strokeThickness:o.stroke?Math.max(2,Math.round(size*G.S/(num?8:size<14?9:7))):0,lineSpacing:Math.round(2*G.S)});t.setOrigin(o.ox??.5,o.oy??.5);return t}
  // mixed words + numbers: numbers in the readable number font, words in Tiny5. Returns a container with setText()
  baseY(ref,t){const a=ref.getTextMetrics(),m=t.getTextMetrics();return ref.y+(a.ascent-ref.height*ref.originY)-(m.ascent-t.height*t.originY)}
  ntxt(x,y,s,size=16,color='#4a2f22',o={}){const c=this.add.container(x,y);c.__nt=1;c.__ox=o.ox??.5;c.setText=str=>{c.removeAll(true);let w=0;const ts=String(str).split(/([+-]?\d[\d.,]*%?)/).filter(Boolean).map(g=>{const t=this.txt(0,0,g,size,color,{...o,num:/\d/.test(g),ox:0,wrap:undefined});w+=t.width;return t});let px=-(o.ox??.5)*w;const ref=ts.find(t=>t.style.fontFamily===FONT);ts.forEach(t=>{t.x=px;px+=t.width;if(ref&&t!==ref&&t.style.fontFamily!==FONT)t.y=this.baseY(ref,t);c.add(t)});c.width=w;return c};c.setText(s);return c}
  /* < Page 1 / 3 > row for lists that don't fit; go(n) opens page n */
  pager(c,y,pg,pages,go){const u=v=>this.u(v);c.add(this.button(-u(64),y,u(40),u(32),{label:'<',size:16,onTap:()=>go((pg+pages-1)%pages)}));c.add(this.ntxt(0,y,`Page ${pg+1} / ${pages}`,14,'#6a4a3a',{}));c.add(this.button(u(64),y,u(40),u(32),{label:'>',size:16,onTap:()=>go((pg+1)%pages)}))}
  crispSc(sc){const r=Math.round(sc);return r>=1&&Math.abs(r-sc)/sc<=.22?r:sc} /* whole-pixel icon scales stay crisp */
  img(x,y,k,s=1){const ic=ICON[k];let sc=ic?(ICON_UNI.has(ic[0])||ICON_UK.has(k)?G.P*(s<.4?ICON_SM:ICON_PX)/64:G.P*s/2*(ic[2]||1)):ICON_UK.has(k)?G.P*(s<.4?ICON_SM:ICON_PX)/2/(this.textures.getFrame(k)?this.textures.getFrame(k).width:32):G.P*s*(HI.has(k)?.5:1); /* Rob: v26 icons all draw at one size */sc=this.crispSc(sc);if(ic&&sc<1.75&&sc%1)sc=Math.max(.5,Math.round(sc*2)/2); /* small icons: nearest half step */return ic?this.add.image(x,y,ic[0],ic[1]).setScale(sc):this.add.image(x,y,k).setScale(sc)}
  podsClear(tag){(this['pods_'+tag]||[]).forEach(o=>o.destroy());this['pods_'+tag]=[]}
  podAdd(tag,x0,y0,x1,y1){/* v21 hud_pod 9-slice (12px insets) behind HUD groups */const P=G.P/2,w=x1-x0,h=y1-y0;let o;if(this.textures.exists('hudpod'))o=this.add.nineslice(Math.round(x0+w/2),Math.round(y0+h/2),'hudpod',undefined,Math.max(26,Math.round(w/P)),Math.max(26,Math.round(h/P)),12,12,12,12).setScale(P).setDepth(-.5).setAlpha(.94);else{o=this.add.graphics().setDepth(-.5);o.fillStyle(0x2b1d1c,.58).fillRoundedRect(x0,y0,w,h,this.u(12))}(this['pods_'+tag]=this['pods_'+tag]||[]).push(o);return o}
  screenPods(extra,r2){/* fishing + woods: same backdrop pods as the farm HUD */const u=v=>this.u(v),W=this.W,H=this.H;const kk=JSON.stringify([extra,r2,W,H,this.adBtn&&this.adBtn.visible]);if(kk===this.scrKey)return;this.scrKey=kk;this.podG=1;this.podsClear('scr');const pod=(x0,y0,x1,y1)=>this.podAdd('scr',x0,y0,x1,y1);
    pod(u(4),u(6),W-u(4),u(62));if(r2!==0)pod(u(4),u(66),r2||u(150),u(102)); /* counters only: the +30 ad button stands on its own (Rob: empty bar looked odd) */pod(u(4),H-u(88),W-u(4),H-u(16));(extra||[]).forEach(r=>pod(...r))}
  button(x,y,w,h,o){{const hu=h/this.u(1);if(hu>=23&&hu<=30)h=this.u(28);else if(hu>30&&hu<=38)h=this.u(34);else if(hu>38&&hu<=48)h=this.u(44)} /* three button heights only (uniformity pass) */const c=this.add.container(x,y);const bg=this.slice(0,0,w,h,o.style||'btn');c.add(bg);c.bg=bg;c.style=o.style||'btn';
    if(o.icon){const ic=this.img(o.label?-w/2+h/2:0,0,o.icon,o.iconScale||1);c.add(ic);c.icon=ic}
    if(o.label){const t=this.txt(o.icon?h/2*.6:0,-this.u(1),o.label,o.size||16,o.color||'#4a2f22',{bold:true});if(o.icon&&c.icon){/* Rob: icon + label never overlap (Farm back button): label sits centered in the space right of the icon, shrunk to fit */let l=c.icon.x+c.icon.displayWidth/2+this.u(3);const r=w/2-this.u(6);if(t.width>r-l){c.icon.x=-w/2+this.u(6)+c.icon.displayWidth/2;l=c.icon.x+c.icon.displayWidth/2+this.u(3)}t.x=(l+r)/2;if(t.width>r-l)t.setScale(t.scaleX*(r-l)/t.width)}c.add(t);c.label=t}
    c.setSize(w,h).setInteractive();c.enabled=true;c.onTap=o.onTap;c.pitch=o.pitch||1;
    c.on('pointerdown',p=>{p.__ui=p.downTime;if(this.modal&&!this.inModal(c))return;/* a double tap that opened this panel must not also press what now sits under the finger */if(this.reTap(p)&&!(c.row&&c.row===this.modal.fresh.row)/* the tabs of the row just used always answer: a double tap there is on the same tab */)return;/* Rob (Dec 21): a finger that lands on a list item may be scrolling: its sound and bounce wait for a real tap (release) */if(this.inScroll(c)){this.pressed=c;return}this.pressIn(c)});
    c.on('pointerout',()=>{if(this.pressed===c)this.release(c,false)});
    c.on('pointerup',()=>{if(this.pressed!==c)return;if(this.inScroll(c)){if(!this.pressIn(c)){this.pressed=null;return}c.setScale(.92*(c.bs||1))}this.release(c,true)});
    return c}
  /* sound + bounce of a press; false when the button can't be used right now */
  pressIn(c){if(!c.enabled||!this.allowed(c)){Snd.nope();this.tweens.add({targets:c,x:c.x+this.u(4),duration:40,yoyo:true,repeat:2});return false}
      this.pressed=c;this.tweens.killTweensOf(c);this.tweens.add({targets:c,scale:.88*(c.bs||1),duration:55,ease:'Quad.Out'});c.bg.setTint(0xe0d0c0);if(c.pressSnd)c.pressSnd();else Snd.tap(c.pitch);haptic(5);return true}
  inScroll(c){let p=c.parentContainer;while(p){if(p.isScroll)return true;p=p.parentContainer}return false}
  release(c,fire){this.pressed=null;c.bg.clearTint();this.tweens.killTweensOf(c);this.tweens.add({targets:c,scale:c.bs||1,duration:260,ease:'Back.Out'});if(fire&&c.onTap){/* Rob (Dec 18): one sound per press, on press. UI sounds the tap handler plays (tap/select/menu whoosh) are held back and remembered, and the next press of this button plays that sound instead of the plain click */Snd.btnRec=[];this.inBtn=c;try{c.onTap()}finally{this.inBtn=null;const r=Snd.btnRec;Snd.btnRec=null;if(r&&r.length)c.pressSnd=r[0]}}}
  setEnabled(c,on){c.enabled=on;c.setAlpha(on?1:.45)}
  inModal(c){let p=c;while(p){if(p===this.modal)return true;p=p.parentContainer}return false}
  /* Rob: every build/upgrade panel tells where items come from the same short way (coop style), and the text always fits its box */
  srcHint(k){return k==='plank'?'Chop trees, or trade logs to Oakley':k==='nail'?(G.st.level>=SMITH_UNLOCK?'Hazel\'s request or the Blacksmith':'Hazel\'s daily request'):'Orders and the shipping bin'}
  /* Rob (Dec 17): no "where to get it" text. A short item gets a Go button that takes you there */
  srcGo(k){const st=G.st,U=()=>G.ui,D=(f,d)=>{f.dest=d;return f};if(k==='plank')return lumOpen()&&st.tut>=99?D(()=>U().goLumber(),['lum','lumui']):null;
    if(k==='nail')return st.level>=SMITH_UNLOCK?()=>U().openSmith('nails'):st.carp&&st.carp.req?()=>U().openCarp():/* Hazel has nothing to ask today: a small box over this panel says where nails come from */this===U()&&st.tut>=99?Object.assign(()=>this.openInfo('nail'),{over:1}):null;
    if(k==='mine')return mineOpen()&&this.scene.key!=='mineui'?D(()=>U().goMine(),['mine','mineui']):null;
    if(k&&k.bld)return ()=>U().goBuild(k.bld);return null}
  goSrc(fn){if(fn.over){fn();return}this.tapGuard();this.closeModal(true);if(this===G.ui){this.time.delayedCall(0,fn);return}
    /* Rob: from the pond, woods or mine go straight to the woods/mine, no stop at the farm */const WK={fishui:'fish',lumui:'lum',mineui:'mine'}[this.scene.key];if(fn.dest&&WK&&!this.leaving){if(this.scene.key===fn.dest[1])return;this.leaving=true;Snd.whoosh(true);this.cameras.main.fadeOut(220,30,20,20);const wc=this.scene.get(WK);wc&&wc.cameras.main.fadeOut(220,30,20,20);this.time.delayedCall(240,()=>{this.leaving=false;const sm=this.scene;/* Rob (Dec 17): mine was black on the next visit: clear the fade before sleeping */this.cameras.main.resetFX();wc&&wc.cameras.main.resetFX();Snd.stopAmb();sm.sleep(WK);sm.sleep(this.scene.key);Snd.weatherAmb('clear');sm.run(fn.dest[0]);sm.run(fn.dest[1])});return}if(this.leave){this.leave();setTimeout(()=>{const u=G.ui;if(u&&u.sys.isActive()&&!u.modal&&!u.leaving)fn()},700)}}
  /* a lock and the level something opens at, right-aligned at x: in place of a button that would lead nowhere */
  lvTag(x,y,lv){const u=v=>this.u(v),c=this.add.container(x,y),t=this.ntxt(0,0,'Lv '+lv,16,'#695643',{ox:1}),l=this.img(0,0,'lock',.45);l.x=-t.width-u(5)-l.displayWidth/2;c.add([l,t]);return c}
  costList(cost,home){const st=G.st;/* the 6th value: who else wants these planks or nails (matAlso) */return [['iplank','Planks',cost.planks||0,st.lum.planks,this.srcGo('plank'),matAlso('planks',cost.planks,home)],['inails','Nails',cost.nails||0,st.nails,this.srcGo('nail'),matAlso('nails',cost.nails,home)],['coin','Gold',cost.gold||0,st.gold,null]].filter(r=>r[2]>0)}
  /* double taps: when a footer button turns into another one (Collect into Bake, Bake into Get), a second tap on the same spot within 0.8 s is ignored, counted from when the new button is on screen. Taps on the same button, or somewhere else, always count */
  sameSpot(act){const p=this.input.activePointer||{x:0,y:0},t=Date.now(),L=this.footTap;if(L&&L.act!==act&&t-L.t<800&&Math.abs(p.x-L.x)<this.u(40)&&Math.abs(p.y-L.y)<this.u(24))return false;const f=this.footTap={act,t,x:p.x,y:p.y};this.onceShown(()=>{f.t=Date.now()});return true}
  /* scale that draws a 32px sprite outside the icon sheets (fish, tokens) at the standard icon size, or the small one */
  img32(small){return this.crispSc(G.P*(small?ICON_SM:ICON_PX)/64)}
  /* the small line under a stamina or energy bar: stops short of the counter chip on narrow phones */
  setSub(t,s,chip){t.setScale(1).setText(s);this.fitW(t,chip.x-chip.displayWidth/2-this.u(4)-t.x)}
  fitW(t,maxW){maxW=Math.max(1,maxW);if(t.width>maxW)t.setScale(t.scaleX*maxW/t.width);return t}
  /* left-aligned words and numbers centred on y: one line, or two when wider than mw (broken near the middle, or at brk). Returns the parts to add */
  twoLine(x,y,s,size,col,mw,brk){const one=this.ntxt(x,y,s,size,col,{ox:0});if(one.width<=mw)return[one];one.destroy();const m=brk?s.indexOf(brk)+brk.length-1:s.lastIndexOf(' ',Math.ceil(s.length/2)+3),dy=this.u(size*.68);if(m<1)return[this.fitW(this.ntxt(x,y,s,size,col,{ox:0}),mw)];
    return[s.slice(0,m),s.slice(m+1)].map((t,i)=>this.fitW(this.ntxt(x,y+(i?dy:-dy),t,size,col,{ox:0}),mw))}
  /* Cost panel (menu redesign, Dec 22): every build, upgrade and repair in one look: what you get, what it takes, one button.
     o: {title, icon, get:[left, right in green], rows:costList rows or goal rows {ic, t, v, n, go, lk (locked until that level)}, pay:[gold, xp] given back, pic(c,y) + picH, note, verb, fn, onBtn (given that button), tutKey, lock, onClose}.
     The rule behind fn checks the price again, so the button only needs to look right */
  openCost(o){const u=v=>this.u(v),N='#493126',RH=u(56),RG=u(6),GH=u(44),rows=o.rows||[],ok=rows.every(r=>r.t!=null?r.v>=r.n:r[3]>=r[2]),H=(o.get?GH+RG:0)+rows.length*(RH+RG)+(o.pay?GH+RG:0)+(o.picH||0)-RG;let c0=null;
    const once=fn=>()=>{/* a second tap while the panel fades out does nothing */if(this.modal===c0)fn()};
    return this.openPanel({title:o.title,icon:o.icon,pic:o.headPic,bodyH:u(12)+H+u(12),footH:o.fn?u(20)+GH:0,lock:o.lock,onClose:o.onClose,body:(c,b)=>{c0=c;const x0=-b.w/2+u(12),top=b.y0+u(12),fits=top+H<=b.y1-u(7),L=fits?this.add.container(0,top):this.panelList(c,b,top,b.y1-u(8),H),x1=b.w/2-u(fits?12:20),mx=(x0+x1)/2,W=x1-x0;if(fits)c.add(L);let y=0;
        if(o.get){const[l,r]=o.get,a=this.ntxt(r?x0+u(12):mx,GH/2,l,16,N,{ox:r?0:.5});L.add([this.slice(mx,GH/2,W,GH,'strip2'),this.fitW(a,(W-u(24))*(r?.6:1))]);if(r){const g=this.ntxt(x1-u(12),GH/2,r,14,'#38642e',{ox:1});/* each side always keeps room, however long the other is */L.add(this.fitW(g,W-u(36)-Math.min(a.width,(W-u(24))*.6)))}y+=GH+RG}
        if(o.pic){o.pic(L,y,mx);y+=o.picH}
        rows.forEach(r=>{const goal=r.t!=null,[ic,name,need,have]=goal?[r.ic,r.t,r.n,r.v]:r,go=goal?r.go:r[4],good=have>=need,also=goal?'':r[5],cy=y+RH/2,tx=x0+u(56),btn=!good&&!r.lk&&typeof go==='function',mw=x1-tx-(btn||r.lk&&!good?u(90):u(50));L.add([this.slice(mx,cy,W,RH,'card2'),this.img(x0+u(30),cy,ic,1)]);
          if(goal)L.add(this.twoLine(tx,cy,name,16,N,mw));
          else L.add([this.fitW(this.ntxt(tx,cy-u(11),need+' '+(need===1?name.replace(/s$/,''):name),16,N,{ox:0}),mw),this.fitW(this.ntxt(tx,cy+u(12),'Have '+have+(also?', '+also:''),14,also?'#8a5a0c':good?'#38642e':'#9b432f',{ox:0}),mw)]);
          if(good&&also){/* enough for this one only: no tick */}else if(good)L.add(this.img(x1-u(26),cy,'recOk',1));else if(btn)L.add(this.button(x1-u(8)-u(38),cy,u(76),GH,{label:goal?'Go':'Get',size:16,style:'btnN',color:N,onTap:once(()=>this.goSrc(go))}));else if(r.lk)L.add(this.lvTag(x1-u(12),cy,r.lk));else if(goal)L.add(this.txt(x1-u(14),cy,`${have}/${need}`,16,'#9b432f',{ox:1,num:true}));y+=RH+RG});
        if(o.pay){const ps=[['coin','+'+o.pay[0]],['star',`+${o.pay[1]} XP`]].map(([k,s])=>[this.img(0,y+GH/2,k,1),this.ntxt(0,y+GH/2,s,16,'#38642e',{ox:0})]),bw=(W-RG)/2;ps.forEach(([i,t],n)=>{const bx=x0+bw/2+n*(bw+RG),w=i.displayWidth+u(7)+t.width;i.x=bx-w/2+i.displayWidth/2;t.x=i.x+i.displayWidth/2+u(7);L.add([this.slice(bx,y+GH/2,bw,GH,'strip2'),i,t])})}
        if(!fits)L.refresh()},
      foot:o.fn?(c,b)=>{const q=this.button(0,b.y0+u(10)+GH/2,b.w-u(24),GH,{label:o.verb,size:16,style:ok?'btnP':'btnD',color:ok?'#193d21':'#807765',pitch:1.2,onTap:once(o.fn)});/* a greyed button ignores taps; the rule behind fn refuses too */q.enabled=ok;if(o.tutKey)q.tutKey=o.tutKey;if(o.onBtn)o.onBtn(q);c.add(q)}:null})}
  gainWatch(list){/* Rob: gold, XP and tokens get the same +n popup as logs */const base=()=>list.forEach(w=>w.v=w[1]());base();this.events.on('wake',base);this.time.addEvent({delay:250,loop:true,callback:()=>list.forEach(w=>{const v=w[1]();if(v>w.v)this.gainPop(typeof w[2]==='function'?w[2]():w[2],w[3],v-w.v,w[4]);w.v=v})})}
  gainPop(x,y,n,col='#b5ec8f'){/* Rob: quick repeat gains add up in one popup instead of stacking */const u=v=>this.u(v),key=Math.round(x)+','+Math.round(y),M=this._gp||(this._gp={}),o=M[key];
    if(o&&o.t.active&&typeof n==='number'&&typeof o.n==='number'){o.n+=n;o.t.setText('+'+o.n);this.tweens.killTweensOf(o.t);o.t.setAlpha(1).setY(y+u(5)).setScale(1.25);this.tweens.add({targets:o.t,scale:1,duration:160,ease:'Quad.Out'});o.fade();return}
    const t=this.txt(x,y,'+'+n,13,col,{stroke:'#3d2b2e',num:true}).setDepth(80).setAlpha(0),rec={t,n};M[key]=rec;rec.fade=()=>this.tweens.add({targets:t,alpha:0,y:y+u(10),delay:1000,duration:450,onComplete:()=>{t.destroy();if(M[key]===rec)delete M[key]}});
    this.tweens.add({targets:t,alpha:1,y:y+u(5),duration:220,ease:'Quad.Out',onComplete:rec.fade})} /* Rob: small +n under a counter after a gain */
  /* Rob: Stardew-style headshots in dialogs and shops (v16 portraits, 96px cells, col 0 neutral / 1 happy) */
  portrait(x,y,who,happy,sz){const u=v=>this.u(v);sz=sz||u(76);const R={granny:0,kid:1,grandpa:2,florist:3,baker:4,hazel:5,gus:6,oakley:7,greta:8,mabel:9}[who];const c=this.add.container(x,y);
    c.add(this.slice(0,0,sz,sz,'btn'));/* the newer portraits sit in their own sheet */const R2={opal:1,bea:3,pete:4,gemma:6}[who];const nw=R2!=null?['portr27',R2]:who==='mayor'?['mayorP31',happy?1:0]:who==='quill'?['quill49',happy?1:0]:who==='dash'?['dashP48',happy?1:0]:who==='tatters'?['tatPt50',happy?1:0]:who==='lark'?['larkPt51',happy?1:0]:who==='vivi'?['viviPt53',happy?1:0]:null;if(nw){const im=this.add.image(0,u(1),...nw),sc=Math.max(1,Math.round((sz-u(10))/im.width*2)/2);im.setScale(im.width*sc>sz-u(8)?(sz-u(8))/im.width:sc);c.add(im);c.setSize(sz,sz);return c}
if(R!=null&&this.textures.exists('portr')){const im=this.add.image(0,u(1),'portr',R*2+(happy?1:0));const sc=Math.max(1,Math.round((sz-u(10))/96*2)/2);im.setScale(sc);if(96*sc>sz-u(8))im.setScale((sz-u(8))/96);c.add(im)}c.setSize(sz,sz);return c}
  /* Rob: nothing may be cut off. Every open panel is checked a few times a second: a line that would run past its box, or into a button beside it, is scaled down to fit */
  autoFit(m){if(!m||!m.visible||m.dock)return;const T=[],S=[];const walk=(o,inNt)=>{if(!o.visible)return;if(o.mask)return;if(o.__nt){T.push(o);return}if(o.type==='Text'){if(o.text)T.push(o)}else if(o.type==='NineSlice')S.push(o);if(o.list)o.list.forEach(c=>walk(c))};walk(m);
    if(!S.length)return;const BB=o=>{const b=o.getBounds();return {x:b.x,y:b.y,r:b.x+b.width,b:b.y+b.height,w:b.width,h:b.height}};const sb=S.map(o=>BB(o)),pad=this.u(5);
    T.forEach(t=>{const key=(t.__nt?t.list.map(x=>x.text).join(''):t.text)+'|'+Math.round(t.x)+','+Math.round(t.y);if(t.__fk===key)return;t.__fk=key;if(t.__s0==null)t.__s0=t.scaleX;t.setScale(t.__s0);
      const b=BB(t);if(b.w<2)return;const cx=(b.x+b.r)/2,cy=(b.y+b.b)/2;const box=sb.filter(s=>cx>=s.x&&cx<=s.r&&cy>=s.y&&cy<=s.b).sort((a,c)=>a.w*a.h-c.w*c.h)[0];if(!box)return;
      let L=box.x+pad,R=box.r-pad;sb.forEach(s=>{if(s===box||s.w*s.h>=box.w*box.h)return;if(s.x<box.x-1||s.r>box.r+1||s.y<box.y-1||s.b>box.b+1)return;if(s.b<b.y+b.h*.3||s.y>b.b-b.h*.3)return;if(cx>=s.x&&cx<=s.r)return;if(s.x>=cx)R=Math.min(R,s.x-pad/2);else L=Math.max(L,s.r+pad/2)});
      const ox=t.__nt?t.__ox:t.originX,ax=b.x+ox*b.w;let mw=Infinity;if(ox>0)mw=Math.min(mw,(ax-L)/ox);if(ox<1)mw=Math.min(mw,(R-ax)/(1-ox));
      if(b.w>mw&&mw>0){const f=Math.max(.45,mw/b.w);t.setScale(t.__s0*f)}})}
  toast(msg,o){/* Rob (Dec 19): an achievement toast can't be overridden; other toasts wait until it's done */if(this.toastC&&this.toastC.active&&this.toastC.sticky&&!(o&&o.sticky)&&this.toastC.msg!==msg){(this.toastQ=this.toastQ||[]).push([msg,o]);return}if(this.toastC)this.toastC.destroy();const W=this.W,u=v=>this.u(v);const c=this.add.container(W/2,this.H-u(200)).setDepth(90);const t=this.txt(0,0,msg,14,'#4a2f22',{wrap:Math.min(W-u(60),u(300))});/* num: a one-line message with its digits in the number font */const q=o&&o.num?this.ntxt(0,0,msg,14,'#4a2f22'):t,bg=this.slice(0,0,q.width+u(28),t.height+u(20),'panel');if(q!==t)t.destroy();c.add([bg,q]);this.toastC=c;c.msg=msg;c.tw=q.width+u(28);c.th=t.height+u(20);c.sticky=!!(o&&o.sticky);c.num=!!(o&&o.num);
    {/* FJ-004: keep toasts off buttons: above or below an open popup, above the seed tray */const H=this.H,th=t.height+u(20),m=this.modal&&this.modal.active&&this.modal.mh?this.modal:null;/* Rob (Dec 19): toasts sit at the top, just under the HUD bar (season), clear of the seed tray and buttons */c.y=u(64)+th/2;/* woods and mine: a wide one goes under the row with the log or ore count */if(!m&&this.countC&&W/2-(t.width+u(28))/2<u(82))c.y=u(104)+th/2;if(m){const my=m.y0??m.y,top=my-m.mh/2,bot=my+m.mh/2;/* full size: the popup may still be mid pop-in */if(m.dock){/* a tall docked panel leaves no room under the HUD bar: the toast goes over the bar, never over the panel's title */if(top<c.y+th/2+u(4))c.y=Math.max(th/2+u(2),top-u(4)-th/2)}else if(top<c.y+th/2+u(4)&&H-bot-th-u(6)>=u(4))c.y=bot+th/2+u(4)}else this.toastClear()}
    c.setScale(.7).setAlpha(0);this.tweens.add({targets:c,scale:1,alpha:1,duration:180,ease:'Back.Out'});this.tweens.add({targets:c,alpha:0,y:'-='+u(10),delay:c.sticky?3000:2200,duration:400,onComplete:()=>{c.destroy();if(c.sticky&&this.toastQ&&this.toastQ.length){const q=this.toastQ;this.toastQ=[];q.forEach((m,i)=>this.time.delayedCall(i*1300,()=>this.toast(...m)))}}})}
  /* Rob: long panels (DEV) scroll by drag or mouse wheel; rows outside the window can't be tapped */
  scrollList(c,w,y0,y1,contentH){const W=this.W,H=(c.y0??this.H/2)*2,u=v=>this.u(v),list=this.add.container(0,y0);list.isScroll=true;c.add(list);const vh=y1-y0,max=contentH-vh<2?0:contentH-vh;
    const g=this.make.graphics({add:false});g.fillStyle(0xffffff);g.fillRect(W/2-w/2,H/2+y0,w,vh);list.setMask(g.createGeometryMask());
    const bar=max>0?this.add.rectangle(w/2-u(6),y0,u(4),Math.max(u(24),vh*vh/contentH),0x6a4a3a,.55).setOrigin(.5,0):null;if(bar)c.add(bar);
    let drag=null,sc=0;const vis=()=>list.list.forEach(b=>{if(!b.input)return;const yy=b.y-sc;b.input.enabled=yy>=-u(4)&&yy<=vh+u(4)});
    const set=v=>{sc=Phaser.Math.Clamp(v,0,max);list.y=y0-sc;if(bar)bar.y=y0+(vh-bar.height)*(max?sc/max:0);vis()};
    const inV=p=>Math.abs(p.x-W/2)<=w/2&&p.y>=H/2+y0&&p.y<=H/2+y1;
    const off=()=>{this.input.off('pointerdown',dn);this.input.off('pointermove',mv);this.input.off('pointerup',up);this.input.off('wheel',wh)};
    const dn=p=>{if(this.modal!==c){off();return}drag=inV(p)&&!(c.pop&&c.pop.hit(p))/* a finger on the box over the panel */?{y:p.y,s:sc,moved:false}:null};
    const mv=p=>{if(this.modal!==c){off();return}if(!drag||!p.isDown)return;if(!drag.moved&&Math.abs(p.y-drag.y)>u(8)){drag.moved=true;if(this.pressed)this.release(this.pressed,false)}if(drag.moved)set(drag.s-(p.y-drag.y))};
    const up=()=>{drag=null};const wh=(p,o,dx,dy)=>{if(this.modal!==c){off();return}if(c.pop&&c.pop.hit(p))return;set(sc+dy*.5)};
    this.input.on('pointerdown',dn);this.input.on('pointermove',mv);this.input.on('pointerup',up);this.input.on('wheel',wh);list.refresh=()=>set(sc);list.pos=()=>sc;list.to=set;/* read and restore the scroll position when a panel redraws itself */list.show=(a,b)=>set(a<sc?a:b>sc+vh?b-vh:sc);/* scroll just enough to show a..b */this.time.delayedCall(0,vis);return list}
  /* true for a tap on the same spot as the one that just opened the panel */
  reTap(p){const f=this.modal&&this.modal.fresh;return !!f&&f.t>Date.now()&&Math.abs(p.x-f.x)<this.u(40)&&Math.abs(p.y-f.y)<this.u(24)}
  /* runs once what was just made has been drawn, so a slow phone gets the same time to see it */
  /* the second tap of a double tap must not press what was under a panel that just closed: that one spot takes no taps for a moment.
     An invisible zone on top, so buttons and the world below both stay quiet */
  tapGuard(){const p=this.input.activePointer;if(!p)return;const z=this.add.zone(p.x,p.y,this.u(80),this.u(56)).setDepth(999).setInteractive();z.guard=1;z.on('pointerdown',q=>q.__ui=q.downTime);this.onceShown(()=>setTimeout(()=>{if(z.scene)z.destroy()},600))/* real time from when the panel is gone: a slow phone handles the tap late */}
  onceShown(fn){const E=this.game.events;E.once('postrender',()=>E.once('postrender',fn))}
  /* Rob (Dec 22): a panel that redraws itself after a tap (bake, sell, next page) swaps in place, with no close/open animation. Call right after closeModal(true) */
  still(fn){(this.lastM||[]).forEach(x=>{if(x&&x.scene){this.tweens.killTweensOf(x);x.destroy()}});this.lastM=null;this.swap=true;try{return fn()}finally{this.swap=false}}
  openModal(w,h,build,o={}){/* Rob (Dec 18): a keep popup (level up) stays until its own button is tapped; popups that arrive meanwhile wait their turn */if(this.modal&&this.modal.keep){(this.modalQ=this.modalQ||[]).push([w,h,build,o]);return null}this.closeModal(true);const W=this.W,H=this.H,u=v=>this.u(v);const dim=this.add.rectangle(0,0,W,H,0x1e1414,.45).setOrigin(0).setDepth(80).setInteractive();dim.on('pointerdown',p=>p.__ui=p.downTime);
    const D=o.dock,cy=D?H-u(8)-h/2:H/2,c=this.add.container(W/2,cy).setDepth(81);c.y0=cy;c.dock=!!D;c.add(this.slice(0,0,w,h,D?'pnl2':'panel'));c.mw=w;c.mh=h;c.keep=!!o.keep;this.modal=c;/* FJ-004: a toast already showing moves clear of the new popup */if(this.toastC&&this.toastC.active&&this.toastC.msg&&this.toastC.alpha>.3){const m0=this.toastC.msg,num=this.toastC.num;this.time.delayedCall(0,()=>{if(this.modal===c)this.toast(m0,{sticky:this.toastC&&this.toastC.sticky,num})})}this.dim=dim;if(!this.fitEv)this.fitEv=this.time.addEvent({delay:120,loop:true,callback:()=>{if(this.modal)this.autoFit(this.modal)}});
    // every closable panel works the same way: X in the top-right corner, or tap outside
    const lock=!!o.lock;const close=()=>{this.tapGuard();if(o.onClose)o.onClose();else this.closeModal()};
    build(c,w,h);this.autoFit(c);if(D)this.panelHead(c,w,h,D);
    if(!lock){const x=D?this.button(w/2-u(31),-h/2+u(HDR_H/2),u(44),u(44),{icon:'icX',style:'btnX2',pitch:.9,onTap:close}):this.button(w/2-u(8),-h/2+u(8),u(34),u(34),{icon:'icX',style:'btnR',iconScale:.7,pitch:.9,onTap:close});x.tutKey='any';c.add(x);c.xBtn=x;dim.on('pointerdown',p=>{if(this.modal!==c)return;if(Math.abs(p.x-W/2)<=w/2&&Math.abs(p.y-cy)<=h/2)return;/* double tap on a building: the second tap must not close what the first one opened */if(this.reTap(p))return;close()})}if(this.swap)return c;if(D||o.guard){const p=this.input.activePointer,f=c.fresh={x:p.x,y:p.y,t:Infinity};this.onceShown(()=>{f.t=Date.now()+500})}/* only the spot that was tapped, counted from when the panel is on screen */if(D){c.y=cy+u(36);c.setAlpha(0);dim.setAlpha(0);this.tweens.add({targets:c,y:cy,alpha:1,duration:200,ease:'Quad.Out'});this.tweens.add({targets:dim,alpha:1,duration:200});Snd.whoosh(true);return c}c.setScale(.6).setAlpha(0);dim.setAlpha(0);
    this.tweens.add({targets:c,scale:1,alpha:1,duration:260,ease:'Back.Out'});this.tweens.add({targets:dim,alpha:1,duration:200});Snd.whoosh(true);return c}
  /* ---- Menu redesign shell (Rob, Dec 21). A panel docked to the bottom: wood header (icon, title, X), scrolling body, fixed footer. It goes through openModal,
     so lock/keep popups, the popup queue, tap-outside and still() work the same. Text is never shrunk by autoFit: long lists scroll instead.
     o: {title, icon, bodyH, footH=0, body(c,b), foot(c,b), lock, keep, onClose, tall}. tall = it may cover the HUD bar. bodyH = height the body wants; b = {w, y0, y1} is the box it gets, relative to the panel ---- */
  openPanel(o){const u=v=>this.u(v),fH=o.footH||0,w=Math.min(this.W-u(16),u(380)),h=Math.min(this.H-u(8)-u(o.tall?8:72),u(HDR_H)+o.bodyH+fH+u(5));
    return this.openModal(w,h,c=>{const y0=-h/2+u(HDR_H),y1=h/2-fH-u(5);if(fH){const Q=this.q2();c.add(this.slice(0,h/2-Q*2-fH/2,w-Q*4,fH,'ftr2'))}o.body(c,{w,y0,y1});if(fH&&o.foot)o.foot(c,{w,y0:h/2-fH-this.q2()*2,y1:h/2-this.q2()*2})},{lock:o.lock,keep:o.keep,onClose:o.onClose,dock:{title:o.title,icon:o.icon,pic:o.pic,rw:o.rw}})}
  /* a question that needs an answer: title, what it is about, two buttons (the safe one first). No X, and a tap outside does nothing.
     o: {title, icon, bodyH, body(c,b), no:[label,fn], yes:[label,fn]}. fn does the closing. The buttons answer once, and not to a double tap on what opened the question */
  askBox(o){const u=v=>this.u(v),GH=u(44),G_=u(8);let at0=Infinity,done=0;const c0=this.openPanel({title:o.title,icon:o.icon,lock:true,bodyH:o.bodyH,footH:u(20)+GH,body:o.body,foot:(c,b)=>{const w=(b.w-u(24)-G_)/2;
      [[o.no,-1,'#493126'],[o.yes,1,'#9b432f']].forEach(([[label,fn],s,color])=>{const q=this.button(s*(w+G_)/2,b.y0+u(10)+GH/2,w,GH,{label,style:'btnN',size:16,color,onTap:()=>{if(done||this.modal!==c0||Date.now()<at0)return;done=1;this.tapGuard();fn()}});q.tutKey='any';c.add(q)})}});this.onceShown(()=>{at0=Date.now()+(o.wait||300)});return c0}
  /* small box over an open panel, which stays as it is underneath. X, or a tap or scroll outside the box, closes only the box.
     o: {w, bodyH, title, icon, body(p,b)}; everything is a child of the panel, so it goes when the panel goes */
  popOver(c,o){const u=v=>this.u(v),w=o.w,h=u(HDR_H)+o.bodyH+u(5),W=this.W,H=this.H,I=this.input,p=this.add.container(0,0),box=this.add.container(0,0),a=I.activePointer,f={x:a.x,y:a.y,t:Infinity};if(c.pop)c.pop.shut();
    /* a tap that closes the box does nothing else; the double tap that opened it does not close it */const veil=this.add.rectangle(0,H/2-c.y0,W,H,0x1e1414,.35).setInteractive(),pad=this.add.zone(0,0,w,h).setInteractive();
    const hit=q=>Math.abs(q.x-W/2)<=w/2&&Math.abs(q.y-c.y0)<=h/2,wheel=q=>{if(!hit(q))shut()},shut=()=>{if(c.pop!==p)return;c.pop=null;this.tapGuard();Snd.whoosh(false);p.destroy()};
    p.hit=hit;p.shut=shut;p.once('destroy',()=>I.off('wheel',wheel));I.on('wheel',wheel);veil.on('pointerdown',q=>{q.__ui=q.downTime;if(f.t>Date.now()&&Math.abs(q.x-f.x)<u(40)&&Math.abs(q.y-f.y)<u(24))return;shut()});pad.on('pointerdown',q=>q.__ui=q.downTime);this.onceShown(()=>{f.t=Date.now()+800});
    box.add([this.slice(0,0,w,h,'pnl2'),pad]);p.add([veil,box]);c.add(p);c.pop=p;o.body(box,{w,y0:-h/2+u(HDR_H),y1:h/2-u(5)});this.panelHead(box,w,h,o);const x=this.button(w/2-u(31),-h/2+u(HDR_H/2),u(44),u(44),{icon:'icX',style:'btnX2',pitch:.9,onTap:shut});x.tutKey='any';box.add(x);
    box.y=u(24);p.setAlpha(0);this.tweens.add({targets:box,y:0,duration:160,ease:'Quad.Out'});this.tweens.add({targets:p,alpha:1,duration:160});Snd.whoosh(true);return p}
  panelHead(c,w,h,D){const u=v=>this.u(v),Q=this.q2(),hh=u(HDR_H)-Q*2,y=-h/2+Q*2+hh/2;c.add(this.slice(0,y,w-Q*4,hh,'hdr2'));let x=-w/2+u(16);if(D.icon||D.pic){const ic=D.pic||this.img(0,y,D.icon,1);ic.y=y;ic.x=x+ic.displayWidth/2;c.add(ic);x=ic.x+ic.displayWidth/2+u(9)}
    const t=this.txt(x,y-u(2),D.title,20,D.col||'#ffecc4',{ox:0});t.setShadow(Q,Q,'#40291f',0,false,true);c.add(this.fitW(t,w/2-u(58)-x-(D.rw||0)/* room kept on the right, before the X */))}
  /* scrolling part of a panel body: rows hidden above or below the window can't be tapped */
  panelList(c,b,y0,y1,contentH){const L=this.scrollList(c,b.w-this.u(10),y0,y1,contentH),H=c.mh,cover=(t,bt)=>{const z=this.add.zone(0,(t+bt)/2,b.w,bt-t).setInteractive();z.on('pointerdown',p=>p.__ui=p.downTime);c.add(z)};cover(-H/2,y0);cover(y1,H/2+this.u(8));return L}
  /* one row of cards that scrolls sideways: the window is x0..x1 wide and y..y+h tall; place cards from 0. to(v), pos() and show(a,b) as in scrollList */
  rowList(c,x0,x1,y,h,contentW){const list=this.add.container(x0,y);list.isScroll=true;c.add(list);const W=this.W/2,H=c.y0,vw=x1-x0,max=Math.max(0,contentW-vw);let sc=0,drag=null;const live=()=>this.modal===c||(!this.modal&&(c===this.decoPanel||c===this.bookPanel))/* the trays of Build and the Book are not popups */;
    if(max>0){const g=this.make.graphics({add:false});g.fillStyle(0xffffff);g.fillRect(W+x0,H+y,vw,h);list.setMask(g.createGeometryMask());list.once('destroy',()=>g.destroy())}
    const set=v=>{sc=Phaser.Math.Clamp(v,0,max);list.x=x0-sc;list.list.forEach(b=>{if(b.input)b.input.enabled=b.x-sc>0&&b.x-sc<vw})},inV=p=>p.x>=W+x0&&p.x<=W+x1&&p.y>=H+y&&p.y<=H+y+h;
    const dn=p=>{drag=live()&&max>0&&inV(p)?{x:p.x,s:sc,moved:false}:null},mv=p=>{if(!drag||!p.isDown||!live())return;if(!drag.moved&&Math.abs(p.x-drag.x)>this.u(8)){drag.moved=true;if(this.pressed)this.release(this.pressed,false)}if(drag.moved)set(drag.s-(p.x-drag.x))},up=()=>{drag=null},wh=(p,o,dx,dy)=>{if(live()&&inV(p))set(sc+(dx||dy)*.5)};
    const ev=[['pointerdown',dn],['pointermove',mv],['pointerup',up],['wheel',wh]];ev.forEach(e=>this.input.on(...e));list.once('destroy',()=>ev.forEach(e=>this.input.off(...e)));
    list.pos=()=>sc;list.to=set;list.show=(a,b)=>set(a<sc?a:b>sc+vw?b-vw:sc);return list}
  /* row of tabs; tabs=[[key,label]], cur = the open one */
  /* the red dot in the top right corner of a w x h button or card centred on x,y */
  tipDot(x,y,w,h){return this.img(x+w/2-this.u(7),y-h/2+this.u(7),'dot',.6)}
  /* tabs: [key, label, red dot?]. own: each tab as wide as its word needs, plus the same extra (a long word next to short ones, with pictures) */
  tabRow(c,b,y,tabs,cur,go,own){const u=v=>this.u(v),g=u(3),W=b.w-u(24)-g*(tabs.length-1),row=tabs.map(t=>t[0]).join(),tws=tabs.map(([,l])=>{if(!own)return 0;const t=this.txt(0,0,l,14,'#6f5131',{bold:true}),w=t.width;t.destroy();return w}),ex=(W-tws.reduce((p,q)=>p+q,0))/tabs.length;let tx=-b.w/2+u(12);return tabs.map(([k,l,dot],i)=>{const tw=tws[i]+ex,x=tx+tw/2;tx+=tw+g;const on=k===cur,t=this.button(x,y,tw,u(44),{label:l,style:on?'tab2On':'tab2',size:14,color:on?'#36552e':'#6f5131',onTap:()=>{if(k===cur)return;const p=this.input.activePointer,f={x:p.x,y:p.y,t:Infinity,row};go(k);/* tabs differ in height, so the second tap of a double tap can land outside the panel or on a button of the new tab: that spot takes no taps for a moment */if(this.modal){this.modal.fresh=f;this.onceShown(()=>{f.t=Date.now()+800})}}});this.fitW(t.label,tw-u(6));if(dot)t.add(this.tipDot(0,0,tw,u(44)));t.tabKey=k;t.row=row;t.tutKey='any';c.add(t);return t})}
  /* button text with numbers in line: word, count, an item name (tail), then a coin and the gold (no coin when gold is null). Redraws on every call */
  payLab(btn,word,n,gold,w,col,tail,cur='coin',also){const u=v=>this.u(v);if(btn.pay)btn.pay.destroy();const L=btn.pay=this.add.container(0,-u(1)),a=this.txt(0,0,word,16,col,{ox:0,bold:true}),T=[a];btn.label=a;let x=a.width;const y=()=>this.baseY(a,T[T.length-1]);btn.add(L);
    if(n!=null){const q=this.txt(x+(word?u(5):0),0,String(n),16,col,{ox:0,num:true});T.push(q);q.y=y();x=q.x+q.width}if(tail){const e=this.txt(x+u(5),0,tail,16,col,{ox:0,bold:true});T.push(e);x=e.x+e.width}if(gold!=null){const ic=this.img(0,0,cur,.3);if(cur==='token')ic.setScale(this.img32(true));ic.x=x+(word||n!=null?u(12):0)+ic.displayWidth/2;const g=this.txt(ic.x+ic.displayWidth/2+u(4),0,String(gold),16,col,{ox:0,num:true});T.push(g);g.y=y();T.push(ic);x=g.x+g.width}
    if(also){/* a second amount: [icon, how many] */const ic=this.img(0,0,also[0],.3);ic.x=x+u(12)+ic.displayWidth/2;const g=this.txt(ic.x+ic.displayWidth/2+u(4),0,String(also[1]),16,col,{ox:0,num:true});T.push(g);g.y=y();T.push(ic);x=g.x+g.width}
    T.forEach(t=>t.x-=x/2);L.add(T);L.setScale(Math.min(1,(w-u(20))/x))}
  /* Sell controls (Rob, Dec 21), shared by the Inventory's Sell popup and the shipping bin: Min, slider, Max, then one Sell button. Starts at max.
     y = top; takes SELL_H. sell(n, button) does the sale. Returns the Sell button */
  sellBox(c,b,y,k,have,sell,price=binPrice(k)){const u=v=>this.u(v),Q=this.q2(),x0=-b.w/2+u(12),x1=b.w/2-u(12),bw=u(50),y1=y+u(22),y2=y+u(74);let n=have;
    const sx=x0+bw+u(20),sw=x1-x0-bw*2-u(40),kn=this.add.image(0,y1,'knob2').setScale(Q*1),tr=this.slice(sx+sw/2,y1,sw+u(12),u(14),'strip2'),fl=this.add.rectangle(sx-u(4),y1,1,u(6),0x74a958).setOrigin(0,.5);
    const hit=this.add.rectangle(sx+sw/2,y1,sw+u(36),u(44),0xffffff,.001).setInteractive();
    const btn=this.button(0,y2,x1-x0,u(44),{style:'btnP',pitch:1.2,onTap:()=>{/* one sale per popup: no second one while it fades out */if(this.modal===c)sell(n,btn)}}),show=()=>{const f=have>1?(n-1)/(have-1):1;kn.x=sx+sw*f;fl.width=Math.max(1,sw*f+u(4));this.payLab(btn,'Sell',n,n*price,x1-x0,'#193d21')};
    const set=v=>{v=Phaser.Math.Clamp(Math.round(v),1,have);if(v!==n){n=v;show()}},at=p=>{const m=c.getWorldTransformMatrix();set(1+(p.x-m.tx-sx)/sw*(have-1))};let drag=false;const mv=p=>{if(drag&&p.isDown)at(p)},up=()=>{drag=false};
    hit.on('pointerdown',p=>{p.__ui=p.downTime;drag=true;at(p)});this.input.on('pointermove',mv);this.input.on('pointerup',up);hit.once('destroy',()=>{this.input.off('pointermove',mv);this.input.off('pointerup',up)});
    const mb=(x,l,v)=>{const q=this.button(x,y1,bw,u(44),{label:l,size:14,style:'btnN',onTap:()=>set(v)});q.tutKey='any';return q};c.add([tr,fl,kn,hit,mb(x0+bw/2,'Min',1),mb(x1-bw/2,'Max',have),btn]);show();return btn}
  /* price of one item, with the bonus part in green */
  eachTxt(x,y,k,ox=1){const u=v=>this.u(v),c=this.add.container(x,y),ic=this.img(0,0,'coin',.3),t=this.bonusTxt(0,0,ITEM(k).sell,binPrice(k),14,'#493126',{},'#38642e','each'),w=ic.displayWidth+u(5)+t.width;ic.x=-w*ox+ic.displayWidth/2;t.x=ic.x+ic.displayWidth/2+u(5);c.add([ic,t]);c.width=w;return c}
  tierChip(x,y,t,s=1){const u=v=>this.u(v),c=this.add.container(x,y),tx=this.txt(0,-u(1),PTIERS[t],13*s,'#ffffff',{bold:true,stroke:'#3d2b2e'}),w=Math.max(u(34)*s,tx.width+u(12)*s),h=u(22)*s,r=this.add.rectangle(0,0,w,h,PTIER_COL[t]).setStrokeStyle(Math.max(1,u(2)),0x3d2b2e);c.add([r,tx]);
    if(t>=6){const g=this.add.rectangle(0,0,w,h,0xffffff,.0);c.add(g);this.tweens.add({targets:r,alpha:.75,duration:500+200*(9-t),yoyo:true,repeat:-1})}return c}
  /* top of a trader's panel: a portrait and what matters today. y = top; takes WHO_H. Returns the x where the text starts */
  whoStrip(c,x0,x1,y,who,happy){const u=v=>this.u(v),h=u(WHO_H),pw=u(WHO_H-12);c.add([this.slice((x0+x1)/2,y+h/2,x1-x0,h,'strip2'),this.portrait(x0+u(6)+pw/2,y+h/2,who,happy,pw)]);return x0+pw+u(18)}
  /* small status label: '' neutral, 'G' good, 'R' short */
  tag(x,y,s,kind='',ox=.5){const u=v=>this.u(v),c=this.add.container(x,y),t=this.ntxt(0,0,s,12,kind==='G'?'#365b30':kind==='R'?'#9b432f':'#644b32'),w=t.width+u(14),h=u(24);c.add([this.slice(0,0,w,h,'tag2'+kind),t]);c.x=x+(.5-ox)*w;c.width=w;return c}
  /* Dec 21 (design review): reusable speech bubble over a farm character. pos() returns a world point (or null once its owner is gone); one bubble per key */
  say(key,pos,msg,ms=2200){const u=v=>this.u(v),F=G.farm;this.says=this.says||{};if(this.says[key])this.says[key].kill();if(!F||!F.scene||!pos())return;const c=this.add.container(-999,-999).setDepth(84);
    const t=this.txt(0,0,msg,12,'#4a2f22',{wrap:Math.min(this.W-u(40),u(220))}),k=u(1),w=Math.max(u(24),Math.ceil((t.width+u(16))/k)*k),h=Math.max(u(24),Math.ceil((t.height+u(12))/k)*k);
    /* Dec 21 art pack: 9-slice body (6px insets) + separate tail that never stretches, overlapping the bottom border by 2px */
    const body=this.add.nineslice(0,0,'bubble30',0,w/k,h/k,6,6,6,6).setScale(k),g=this.add.image(0,h/2-u(2),'bubble30',1).setOrigin(.5,0).setScale(k);c.add([body,g,t]);
    const place=()=>{const p=F.scene&&F.scene.isVisible()&&!(this.modal&&this.modal.active)&&!G.deco?pos():null;if(!p){c.setVisible(false);return}const s=F.toScreen(p.x,p.y);c.setVisible(true);const tx=s.x+u(3);c.x=Phaser.Math.Clamp(tx,w/2+u(6),this.W-w/2-u(6));c.y=Math.max(h/2+u(6),s.y-h/2-u(12));g.x=Math.round(Phaser.Math.Clamp(s.x-c.x,-w/2+u(12),w/2-u(12)))};
    const ev=()=>{if(!c.scene)return;place()};this.events.on('update',ev);place();c.setScale(0);this.tweens.add({targets:c,scale:1,duration:220,ease:'Back.Out'});
    const kill=()=>{this.events.off('update',ev);if(this.says[key]===c)delete this.says[key];if(c.scene)c.destroy()};c.kill=kill;this.says[key]=c;
    this.time.delayedCall(ms,()=>{if(!c.scene)return;this.tweens.add({targets:c,alpha:0,duration:300,onComplete:kill})});return c}
  closeModal(silent,force){if(!this.modal)return;if(this.modal.keep&&!force){let q=this.inBtn;while(q&&q!==this.modal)q=q.parentContainer;if(q!==this.modal)return}const c=this.modal,d=this.dim,kept=c.keep;this.lastM=[c,d];this.modal=null;this.dim=null;if(!silent)Snd.whoosh(false);this.tweens.add({targets:c,...(c.dock?{y:c.y0+this.u(36)}:{scale:.7}),alpha:0,duration:150,onComplete:()=>c.destroy()});this.tweens.add({targets:d,alpha:0,duration:150,onComplete:()=>d&&d.destroy()});
    if(kept&&this.modalQ&&this.modalQ.length)this.time.delayedCall(260,()=>{if(this.modal||!this.modalQ||!this.modalQ.length)return;const q=this.modalQ.shift();this.openModal(...q)})}
  ptOf(o){if(!o)return null;const m=o.getWorldTransformMatrix();return{x:m.tx,y:m.ty-this.u(4)}}
  /* grey copy of a button texture (same shading), made once */
  greyKey(src){const k=src+'_grey';if(!this.textures.exists(k)){const im=this.textures.get(src).getSourceImage(),c=document.createElement('canvas');c.width=im.width;c.height=im.height;const x=c.getContext('2d');x.drawImage(im,0,0);const d=x.getImageData(0,0,c.width,c.height),a=d.data;for(let i=0;i<a.length;i+=4){const l=.3*a[i]+.59*a[i+1]+.11*a[i+2];a[i]=a[i+1]=a[i+2]=l}x.putImageData(d,0,0);this.textures.addCanvas(k,c);this.textures.get(k).setFilter(Phaser.Textures.FilterMode.NEAREST)}return k}
  /* Rob (Dec 18): rewards show the base value, then +n for bonuses */
  bonusTxt(x,y,base,tot,size,color,o={},bc,tail){const c=this.add.container(x,y),t=this.txt(0,0,String(base),size,color,{...o,ox:0,num:true});c.add(t);let px=t.width;const b=Math.max(0,Math.round(tot-base));if(b>0){const g=this.txt(px+this.u(4),0,'+'+b,size,bc||'#3f8f2f',{...o,ox:0,num:true});c.add(g);px=g.x+g.width}if(tail){const e=this.txt(px+this.u(4),0,tail,size,color,{...o,ox:0});c.add(e);px=e.x+e.width}c.width=px;return c}
  // ---------- rewarded ads: only ever opened by the player's own tap ----------
  /* give() runs once the ad was watched to its end; with Ad-skip at once. The real ad is in 03d_ads.js; the development build has a stand-in, so testing never asks for one */
  watchAd(give){if(ownSkip()){give();return}if(adPlug()){Ads.watch(this,give);return}/*@dev*/
    const u=v=>this.u(v),W=this.W,H=this.H;this.blocking=true;const dim=this.add.rectangle(0,0,W,H,0x141010,.88).setOrigin(0).setDepth(200).setInteractive();dim.on('pointerdown',p=>p.__ui=p.downTime);
    const t=this.txt(W/2,H/2-u(24),'A short rewarded ad would play here.\n(Stub: no real ads in this prototype)',15,'#ffffff',{wrap:W-u(60)}).setDepth(201);const cd=this.txt(W/2,H/2+u(36),'3',26,'#f5c542',{num:true}).setDepth(201);
    let n=3;this.time.addEvent({delay:700,repeat:2,callback:()=>{n--;cd.setText(String(n));if(n===0){[dim,t,cd].forEach(o=>o.destroy());this.blocking=false;give()}}})/*@/dev*/}
  /* Cast, Chop and Mine: x, y, w, h. Where there is no Auto button (the public build) a phone's row has no gap: the button reaches the edge */
  mainBox(){const u=v=>this.u(v),W=this.W,l=W/2-u(75),r=TEST_STORE||W>u(480)?W/2+u(75):W-u(8);return[(l+r)/2,this.H-u(52),r-l,u(60)]}
  /* the Auto button (bottom right) of the pond, woods and mine; on(): is it running now */
  autoButton(id,on,tap){const u=v=>this.u(v),b=this.button(this.W-u(52),this.H-u(52),u(88),u(56),{label:'Auto',size:15,onTap:tap}),k=this.img(u(32),-u(18),'lock',.45);b.add(k);
    b.look=()=>{const r=on();k.setVisible(!ownAuto(id));b.bg.setTexture(r?'btnSel':'btn');b.label.setText(r?'Auto on':'Auto')};b.look();return b.setVisible(TEST_STORE)}
  /* woods and mine: world.auto = helping now. It stops on leaving the screen, so coming back never starts it (Rob, Dec 21) */
  autoTap(id,world){const n=PRODUCTS[id].name,set=(v,msg)=>{world.auto=v;this.toast(msg);this.refresh()};if(!ownAuto(id)){this.buyStub(id,()=>set(true,n+' is yours!'));return}set(!world.auto,n+(world.auto?' off.':' on.'))}
  /* a tap that had to wait for the falling tree or breaking rock (leave, shop) runs once it is done */
  runFree(busy){if(busy||!this.whenFree)return;const f=this.whenFree;this.whenFree=null;if(!this.modal&&!this.blocking)f()}
  /* one calm swing every AUTO_MS through the same call a tap makes; ready = the tree or rock can be hit, energy = there is enough for it */
  autoStep(id,world,dt,ready,energy,swing){if(!world.auto||!ownAuto(id)||!ready||this.modal||this.blocking||this.leaving){world.autoT=0;return}world.autoT=(world.autoT||0)+dt;if(world.autoT<AUTO_MS)return;world.autoT=0;
    if(energy())swing();else{world.auto=false;this.toast(PRODUCTS[id].name+' paused: out of energy.');this.refresh()}}
  // stands in for the App Store / Google Play sheet. Test purchases only: nothing is charged
  /* back: where closing it without buying goes (the Shop) */
  buyStub(id,done,back){/*@dev*/const P=PRODUCTS[id],u=v=>this.u(v),w=Math.min(this.W-u(24),u(300)),ds=this.txt(0,0,P.desc||'',12,'#6a4a3a',{wrap:w-u(40)}).setOrigin(.5,0),set=P.set,ph=set?u(184):u(58),h=ph+u(84)+(set?u(62):ds.height+u(84));/* as tall as its text needs */
    this.openModal(w,h,c=>{c.add(this.txt(0,-h/2+u(24),'Test store',13,'#8a6a5a',{bold:true}));
      if(set){/* a set shows its own pieces */const G8=8,rows=set.map(r=>r.map(k=>{const d=decoOf(k),t=this.textures.getFrame(d.sh,d.f);return{d,w:t.width,h:t.height}})),rw=r=>r.reduce((a,p)=>a+p.w+G8,-G8),rh=r=>Math.max(...r.map(p=>p.h)),H=rows.reduce((a,r)=>a+rh(r)+G8,-G8),s=Math.floor(Math.min(ph/H,(w-u(20))/Math.max(...rows.map(rw)))*2)/2||.5;
        let y=-h/2+u(40)+(ph-H*s)/2;rows.forEach(r=>{let x=-rw(r)*s/2;y+=rh(r)*s;r.forEach(p=>{const X=x+p.w*s/2;c.add((p.d.an?setAnim(this,p.d,X,y):this.add.image(X,y,p.d.sh,p.d.f)).setOrigin(.5,1).setScale(s));x+=(p.w+G8)*s});y+=G8*s})}
      else{c.add(this.slice(0,-h/2+u(74),u(64),u(58),'chip'));c.add(this.img(0,-h/2+u(74),P.ico,.9))}
      c.add(this.txt(0,-h/2+u(66)+ph,P.name,19,'#4a2f22',{bold:true}));
      ds.y=-h/2+u(84)+ph;c.add(ds);
      const bb=this.button(0,h/2-u(36),u(150),u(44),{style:'btnG',pitch:1.2,onTap:()=>{this.closeModal(true);if(!grantProduct(id)){Snd.nope();back&&back();return}Snd.buy();Snd.chime();haptic(15);done&&done()}});this.payLab(bb,'Buy',P.price,null,u(150),'#24401a');c.add(bb)},{onClose:back,guard:true})/*@/dev*/}
  openSettings(){const st=G.st,u=v=>this.u(v),farm=this.scene.key==='ui',N='#493126',SH=u(46),GH=u(44),G_=u(8),bh=u(10)+SH*4+G_+GH+(farm?G_*2+GH*2:0)+u(10);
    this.openPanel({title:'Settings',icon:'gear',bodyH:bh,footH:u(48),body:(c,b)=>{const x0=-b.w/2+u(12),x1=b.w/2-u(12),W=x1-x0;
      /*@dev*/{const z=this.add.zone(x0,b.y0-u(HDR_H/2),u(180),u(44)).setOrigin(0,.5).setInteractive();c.add(z);z.on('pointerdown',()=>{this.devTaps=(this.devTaps||0)+1;if(this.devTaps>=7){this.devTaps=0;try{const on=localStorage.getItem('fj.dev')==='1';localStorage.setItem('fj.dev',on?'0':'1');this.toast(on?'Dev mode off':'Dev mode on');setTimeout(()=>{try{save()}catch(e){}location.reload()},900)}catch(e){}}})}/*@/dev*/
      /* Rob (Dec 17): Master / Music / Sound effects / Ambience sliders (replace the on/off toggles) */
      const v=Snd.vol(),SL=[['m','Master'],['mu','Music'],['sf','Sound effects'],['am','Ambience']],tw=W-u(28),tx=x0+u(14);
      SL.forEach(([k,name],i)=>{const y=b.y0+u(10)+i*SH,ty=y+u(30);c.add(this.txt(x0,y+u(9),name,14,N,{ox:0}));const pc=this.ntxt(x1,y+u(9),'',14,'#695643',{ox:1});c.add(pc);
        const tr=this.slice(tx+tw/2,ty,tw+u(12),u(14),'strip2'),fl=this.add.rectangle(tx-u(4),ty,1,u(6),0x74a958).setOrigin(0,.5),kn=this.add.image(tx,ty,'knob2').setScale(this.q2());
        const hit=this.add.rectangle(tx+tw/2,ty,tw+u(28),u(36),0xffffff,0.001).setInteractive();c.add([tr,fl,kn,hit]);
        const show=()=>{const x=v[k];fl.width=Math.max(1,tw*x+u(4));kn.x=tx+tw*x;pc.setText(Math.round(x*100)+'%')};
        const setX=p=>{const m=hit.getWorldTransformMatrix(),lx=p.x-m.tx;v[k]=Phaser.Math.Clamp(Math.round(((lx+tw/2)/tw)*20)/20,0,1);show();
          if(k==='mu'){const on=v.mu>0;if(on!==!!st.music){st.music=on;on?Snd.startMusic():Snd.stopMusic()}}if(k==='sf')st.sfx=v.sf>0;Snd.applyVol()};
        let drag=false;const mv=p=>{if(drag&&p.isDown)setX(p)},up=()=>{if(drag){drag=false;save();if(k!=='mu')Snd.tap&&Snd.tap(1.1)}};hit.on('pointerdown',p=>{drag=true;setX(p)});this.input.on('pointermove',mv);this.input.on('pointerup',up);c.once('destroy',()=>{this.input.off('pointermove',mv);this.input.off('pointerup',up)});hit.tutKey='any';show()});
      /* comfort switches: the word says the state, not only the color. A device that can't vibrate (iPhone browsers) shows no Vibration */
      {const sw=[['Reduce motion',calm,()=>setCalm(!calm())]];if(canVibrate())sw.unshift(['Vibration',vibOn,()=>{st.vib=!vibOn();haptic(25)}]);const w=(W-G_*(sw.length-1))/sw.length;
        sw.forEach(([name,on,flip],i)=>{const q=this.button(x0+w/2+i*(w+G_),b.y0+u(10)+SH*4+G_+GH/2,w,GH,{style:'btnN',onTap:()=>{flip();save();show()}}),t=this.txt(w/2-u(10),0,'Off',14,N,{ox:1}),room=w-u(26)-t.width,
          show=()=>t.setText(on()?'On':'Off').setColor(on()?'#38642e':'#695643');q.tutKey='any';q.add([this.fitW(this.txt(-w/2+u(10),0,name,14,N,{ox:0}),room),t]);show();c.add(q)})}
      if(farm){let y=b.y0+u(10)+SH*4+G_*2+GH*1.5;const hw=(W-G_)/2,bt=(x,w,label,color,onTap)=>{const q=this.button(x,y,w,GH,{label,style:'btnN',size:16,color,onTap});q.tutKey='any';c.add(q)};
        const move=x=>bt(x,hw,'Move my farm',N,()=>this.openTransfer()),over=(x,w)=>bt(x,w,'Start over...','#9b432f',()=>{this.closeModal(true);this.confirmReset()});
        bt(x0+hw/2,hw,'My farmer',N,()=>{this.closeModal(true);this.openLook(false)});/* Help comes after the tutorial */if(st.tut>=99){bt(x1-hw/2,hw,'Help',N,()=>{this.closeModal(true);this.openGoals('help')});y+=GH+G_;move(x0+hw/2);over(x1-hw/2,hw)}else{move(x1-hw/2);y+=GH+G_;over(0,W)}}},
      /* Rob (Dec 18): small Credits button at the very bottom, out of the way */foot:(c,b)=>{const y=(b.y0+b.y1)/2,ch=Ads.choices,cb=this.button(ch?-u(56):0,y,u(96),u(28),{label:'Credits',size:12,style:'btnN',color:N,onTap:()=>this.openCredits()});cb.tutKey='any';c.add(cb);
        /* only where the law wants the ad privacy question to stay open */if(ch){const q=this.button(u(56),y,u(96),u(28),{label:'Ad privacy',size:12,style:'btnN',color:N,onTap:()=>Ads.openChoices()});q.tutKey='any';c.add(q)}}})}
  /* credits (CC BY 4.0 needs title, author, source, license and changes). The full font and engine licenses are in licenses.txt, which ships with the game */
  openCredits(){const u=v=>this.u(v),N='#4a2f22',tw=Math.min(this.W-u(16),u(380))-u(44),L=[];let H=u(4);
    const add=(t,sz,col,b)=>{const o=this.txt(0,H,t,sz,col,{wrap:tw,bold:!!b}).setOrigin(.5,0);L.push(o);H+=o.height+u(b?6:12)};
    add('Sound effects',16,N,1);
    add('"UI Click Soft Wood V04" and "UI Cancel Back V03" by Zeno Sounds (freesound.org/s/885316, freesound.org/s/885382), CC BY 4.0 (creativecommons.org/licenses/by/4.0). Trimmed, converted to mono, level adjusted.',12,N);
    add('"Chopping Logs" by PapercutterJohn (Freesound) via Pixabay, Pixabay Content License. Cut into short clips and processed.',12,N);
    add('CC0 sounds from freesound.org by BenjaminNelan, OwlStorm, HenKonen, Valenspire, ilyaShevelev, el_boss, SpliceSound, Melon11, BranndyBottle, mwchristian95, paulprit, Nox_Sound, TRP, soundrecorder7, peterkotrha, L.i.Z.e.L.l.E_+, vibe_crc, Ali_6868, wobesound, qubodup, michorvath, alexanderdanner, waterboy920, Naïma, TheKingOfGeeks360, melle_teich, skymary, iccleste, Angellu16, schreibsel, oggraphics, Qvantor and OverlookHotelRecords.',12,N);
    add('Fonts',16,N,1);
    add('Tiny5, copyright 2022-2024 The Tiny5 Project Authors (github.com/Gissio/font_tiny5). VT323, copyright 2011 The VT323 Project Authors. Both under the SIL Open Font License 1.1 (openfontlicense.org).',12,N);
    add('Game engine',16,N,1);
    add('Phaser 3.90.0, copyright 2024 Richard Davey, Phaser Studio Inc., MIT License (phaser.io).',12,N);
    this.openPanel({title:'Credits',icon:'icBook',bodyH:H+u(20),onClose:()=>this.openSettings(),body:(c,b)=>{const P=this.panelList(c,b,b.y0+u(10),b.y1-u(8),H);P.add(L);P.refresh()}})}
  // ---------- move my farm (round 6): the whole save as a copy/paste code, browser <-> phone app, no account needed ----------
  farmCode(){save();return FarmSave.encode(G.st)}
  /* The farm code box is the game's own page element, not window.prompt: in the Android app that prompt grows with the text until its
     buttons leave the screen, and it opens empty when it should show a code to copy. This card keeps a fixed-height box that scrolls
     inside and stays within the part of the screen the keyboard leaves free. copy = a code to copy; without it the card asks for one.
     It opens empty: the clipboard often still holds this farm's own code from Copy, so it is only read when the player taps Paste. */
  codeCard(copy){const old=document.getElementById('fjcode');if(old)old.remove();
    const vv=window.visualViewport,d=document.createElement('div');d.id='fjcode';d.style.cssText='position:fixed;left:0;right:0;top:0;height:100%;z-index:97;display:flex;align-items:center;justify-content:center;box-sizing:border-box;padding:max(8px,env(safe-area-inset-top)) 12px max(8px,env(safe-area-inset-bottom));background:rgba(30,20,20,.55);font:20px Tiny5,VT323,monospace;color:#4a2f22';
    const btn='font:inherit;flex:1;color:#24401a;border:3px solid #3d2b2e;border-radius:8px;padding:9px 6px;';
    d.innerHTML=`<div style="display:flex;flex-direction:column;gap:10px;box-sizing:border-box;width:100%;max-width:340px;max-height:100%;background:#f6e7c8;border:3px solid #3d2b2e;border-radius:10px;padding:12px;box-shadow:0 4px 0 #3d2b2e;text-align:center"><div data-t></div><textarea rows="4" autocomplete="off" autocapitalize="off" autocorrect="off" spellcheck="false" style="flex:0 1 auto;min-height:40px;box-sizing:border-box;width:100%;resize:none;overflow-y:auto;overscroll-behavior:contain;touch-action:pan-y;-webkit-user-select:text;user-select:text;word-break:break-all;font:16px monospace;color:#3d2b2e;background:#fffaf0;border:2px solid #3d2b2e;border-radius:6px;padding:6px"></textarea>${copy?'':`<div data-r style="display:flex;gap:10px"><button data-p style="${btn}background:#e2c48f;color:#4a2f22">Paste</button><button data-c style="${btn}background:#e2c48f;color:#4a2f22">Clear</button></div>`}<div data-m style="display:none;font-size:16px;color:#6a4a3a"></div><div style="display:flex;gap:10px"><button data-n data-back style="${btn}background:#e2c48f;color:#4a2f22">${copy?'Close':'Cancel'}</button><button data-y style="${btn}background:#8fdc5f">${copy?'Copy':'Load'}</button></div></div>`;
    const q=k=>d.querySelector(k),ta=q('textarea'),msg=q('[data-m]'),yes=q('[data-y]'),say=(t,bad)=>{msg.style.display=t?'':'none';msg.style.color=bad?'#a83a2a':'#6a4a3a';msg.textContent=t};
    const fit=()=>{if(vv){d.style.top=vv.offsetTop+'px';d.style.height=vv.height+'px'}};if(vv){vv.addEventListener('resize',fit);vv.addEventListener('scroll',fit)}
    const close=()=>{if(vv){vv.removeEventListener('resize',fit);vv.removeEventListener('scroll',fit)}d.remove()};
    q('[data-t]').textContent=copy?'Copy my farm code':'Paste a farm code';q('[data-n]').onclick=()=>{Snd.tap(.9);close()};
    if(copy){ta.readOnly=true;ta.value=copy;yes.onclick=()=>{ta.focus();ta.select();let ok=false;try{ok=document.execCommand('copy')}catch(e){}if(ok)Snd.chime();else Snd.nope();say(ok?'Copied!':'Hold the code and choose Copy.',!ok)}}
    else{let farm=null;const row=q('[data-r]'),pb=q('[data-p]'),noPaste=()=>{pb.style.display='none'},clip=navigator.clipboard;ta.oninput=()=>say('');
      q('[data-c]').onclick=()=>{Snd.tap(.9);ta.value='';say('')};
      pb.onclick=async()=>{let t='';try{t=(await clip.readText()).trim()}catch(e){Snd.nope();noPaste();say('Hold your finger in the box and choose Paste.');return}if(!t){Snd.nope();say('Nothing is copied yet.',true);return}ta.value=t;Snd.tap(1.1);say('')};
      /* no Paste button where the browser never hands over the clipboard */
      if(!clip||!clip.readText)noPaste();else if(navigator.permissions)navigator.permissions.query({name:'clipboard-read'}).then(p=>{if(p.state==='denied')noPaste()}).catch(()=>{});
      yes.onclick=async()=>{
        if(farm){const w=FarmSave.replace(farm);if(w){Snd.nope();if(w==='moved'){close();return}say('This device is full. Nothing was changed.',true);return}FarmSave.again();return}
        const o=await FarmSave.decode(ta.value);if(!o){Snd.nope();say('That code did not work. Copy it again and paste the whole thing.',true);return}
        const st=G.st;/* none yet: pasted to replace a damaged save, before the game starts */if(st&&o.level===st.level&&o.xp===st.xp&&o.gold===st.gold&&JSON.stringify(o.stats)===JSON.stringify(st.stats)){Snd.nope();say('That is the farm you have open now. Paste the code of the other farm.',true);return}
        farm=o;Snd.tap(1.1);ta.blur();ta.style.display=row.style.display='none';q('[data-t]').textContent='Replace this farm?';say(`Load the level ${o.level} farm with ${(o.gold||0).toLocaleString("en-US")} gold.`+(st?` This farm (level ${st.level}) will be replaced.`:''));yes.textContent='Load it'};}
    domShield(d);document.body.appendChild(d);fit()}
  openTransfer(){const u=v=>this.u(v),N='#493126',GH=u(44),G_=u(8),sh=!!navigator.share,n=sh?4:3;
    this.openPanel({title:'Move my farm',icon:'barMap',bodyH:u(12)+u(56)+(GH+G_)*n+G_+u(40),body:(c,b)=>{const W=b.w-u(24);let y=b.y0+u(12)+u(28);
      c.add([this.slice(0,y,W,u(56),'strip2'),this.txt(0,y,'Paste this code on another device. It replaces the farm there.',14,N,{wrap:W-u(24)})]);y+=u(28)+G_+GH/2;
      const status=this.txt(0,b.y1-u(24),'',14,'#38642e',{wrap:W});c.add(status);
      const bt=(label,style,color,onTap)=>{c.add(this.button(0,y,W,GH,{label,style,size:16,color,onTap}));y+=GH+G_};
      bt('Copy my farm code','btnP','#193d21',async()=>{const code=await this.farmCode();let ok=false;try{await navigator.clipboard.writeText(code);ok=true}catch(e){}
        if(ok){Snd.chime();status.setText(`Copied! (${Math.ceil(code.length/1000)}k characters) Paste it on your other device.`)}else this.codeCard(code)});
      if(sh)bt('Send it to myself','btnN',N,async()=>{const code=await this.farmCode();try{await navigator.share({title:'FarmerJack farm code',text:code})}catch(e){}});
      bt('Paste a farm code','btnN',N,()=>this.codeCard());bt('Earlier copies','btnN',N,()=>FarmSave.browse())}})}
}