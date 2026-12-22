/* ================= THE TOWN PIECES ON THE FARM ================= */
/* Rob (Dec 22): there is no town to travel to any more. Mayor Maple and her house, Mabel's stall, the wishing well and Opal's
   stall stand on the farm (TOWN_K, 00_config.js) and move like any building; the town request is a tab on the quest board.
   What they pay and sell is in 04b_rules.js. This file draws them and opens their panels. */
const MAYOR_LINES=['Your farm gets lovelier every day!','Mabel says your crops are the best around.','Good morning, neighbor!','Such a fine day to be outside.','Everyone is talking about your farm!'];
Object.assign(Farm.prototype,{
  buildTown(){(this.townObjs||[]).forEach(o=>o.destroy());this.townObjs=[];this.townSpr={};this.townBub={};if(this.fountEv){this.fountEv.remove();this.fountEv=null}const st=G.st,O=o=>{this.townObjs.push(o);return o};
    const tap=(o,k,fn)=>{o.on('pointerdown',p=>{p.__ui=p.downTime;if(G.ui.modal||G.deco)return;this.bldTap(k,()=>{Snd.tap(.9);haptic();const s=this.townSpr[k];this.tweens.add({targets:s,scaleY:.46,scaleX:.53,duration:70,yoyo:true});fn()})});return o},
      sh=(x,y,w)=>O(this.add.ellipse(x,y-1,w,5,0x000000,.18).setDepth(-4000)),
      person=(x,y,key,d)=>{sh(x,y,10);const n=O(this.add.image(x,y,key,0).setOrigin(.5,1).setDepth(d));this.breathe(n);return n};
    if(townPieceOn('mayor')){const [x,y]=TPOS.mayor;sh(x,y,44);const s=this.townSpr.mayor=O(this.add.image(x,y,'mayorH31',mayorHome()?1:0).setScale(.5).setOrigin(.5,BGHOST.mayor[2]).setDepth(y));s.setInteractive(new Phaser.Geom.Rectangle(4,33,88,60),Phaser.Geom.Rectangle.Contains);tap(s,'mayor',()=>G.ui.openMayor())}
    if(townPieceOn('stall')){const [x,y]=TPOS.stall,m=person(x+T,y+1,'mabel',y+1),s=this.townSpr.stall=O(this.add.image(x,y,'tprops',0).setScale(.5).setOrigin(BGHOST.stall[4],1).setDepth(y));sh(x-T/2,y,34);
      tap(s.setInteractive(new Phaser.Geom.Rectangle(0,0,64,64),Phaser.Geom.Rectangle.Contains),'stall',()=>G.ui.openMarket());tap(m.setInteractive(),'stall',()=>G.ui.openMarket())}
    if(townPieceOn('well')){const [x,y]=TPOS.well,fo=!!(st.town&&st.town.fount),s=this.townSpr.well=O(this.add.image(x,y,...(fo?['fount21',0]:['tprops',1])).setScale(.5).setOrigin(.5,1).setDepth(y));sh(x,y,26);
      if(fo)this.fountEv=this.time.addEvent({delay:400,loop:true,callback:()=>s.setFrame(s.frame.name===0?1:0)});tap(s.setInteractive(new Phaser.Geom.Rectangle(8,8,48,56),Phaser.Geom.Rectangle.Contains),'well',()=>G.ui.wish())}
    if(townPieceOn('jewel')){const [x,y]=TPOS.jewel;O(this.add.image(x,y,'jstall27',0).setScale(.5).setOrigin(.5,1).setDepth(y-2));this.breathe(O(this.add.image(x,y-6,'jeweler27',0).setOrigin(.5,1).setDepth(y-1)));sh(x,y,34);
      const s=this.townSpr.jewel=O(this.add.image(x,y,'jstall27',1).setScale(.5).setOrigin(.5,1).setDepth(y));tap(s.setInteractive(new Phaser.Geom.Rectangle(0,0,64,64),Phaser.Geom.Rectangle.Contains),'jewel',()=>G.ui.openJeweler())}
    this.townFx()},
  /* "!" while Mabel wants something the player has, or a wish is left */
  townFx(){const S=this.townSpr||{},B=this.townBub;[['stall',wantLeft,()=>G.ui.openMarket()],['well',wishLeft,()=>G.ui.wish()]].forEach(([k,on,fn])=>{const s=S[k];if(!s)return;const want=on();if(!want&&B[k]){B[k].destroy();B[k]=null}
      if(want&&!B[k]){const x=artMid(s);this.townObjs.push(B[k]=this.popBub(x,artTop(s,x)-BUB_GAP,[this.add.image(0,0,'bubble').setOrigin(.5,1)],()=>{Snd.tap(.9);haptic();fn()},0,7.5,14))}})},
  /* a level brought new pieces (levelUps already found them a free spot): they pop in and the trees under them go */
  townArrive(){const had=Object.keys(this.townSpr||{});if(!TOWN_K.some(k=>townPieceOn(k)&&!had.includes(k)))return;const cl=G.st.cleared||[];DECOR.filter(d=>cl.includes(d.id)).forEach(d=>this.natGone(d));
    this.buildTown();TOWN_K.forEach(k=>{const s=this.townSpr[k];if(s&&!had.includes(k))this.poof(s.x,s.y,3)});if(this.glows)this.buildGlows();this.afterBuild();save()},
  /* ---- Mayor Maple: waits in front of her house until she has been greeted ---- */
  mayorSpot(){return this.spotFor('mayor',TPOS.mayor[0],TPOS.mayor[1]+T,1)},
  spawnMayor(instant){if(this.mayor)this.mayor.destroy();const at=this.mayorSpot(),v=this.add.container(at.x,at.y).setDepth(at.y);v.spot=at;const spr=this.add.image(0,1,'mayor31',0).setScale(.5).setOrigin(.5,1);v.add([this.add.ellipse(0,0,10,3,0x000000,.22),spr]);v.spr=spr;this.mayor=v;this.visitorsCheck();
    const arrive=()=>{this.idle(v,6);const by=artTop(spr)-BUB_GAP,b=this.add.image(0,by,'bubble').setOrigin(.5,1);v.add(b);v.bub=b;b.setScale(0);this.tweens.add({targets:b,scale:1,duration:300,ease:'Back.Out'});this.tweens.add({targets:b,y:by-1.5,duration:700,yoyo:true,repeat:-1,ease:'Sine.InOut',delay:300});
      spr.setInteractive(new Phaser.Geom.Rectangle(-6,-4,44,56),Phaser.Geom.Rectangle.Contains);spr.on('pointerdown',p=>{p.__ui=p.downTime;if(G.ui.modal||G.deco)return;Snd.tap(.9);haptic();G.ui.openMayor()});v.ready=true};
    if(instant)arrive();else this.poofIn(v,arrive)},
  mayorTick(){const s=this.townSpr&&this.townSpr.mayor;if(s&&s.frame.name===0&&G.st.level>TOWN_UNLOCK)s.setFrame(1);if(this.mayor&&!(this.mayor.scene&&this.mayor.spr.scene))this.mayor=null;if(!this.mayor&&this.townSpr&&this.townSpr.mayor&&!mayorMet())this.spawnMayor(false)},
  /* greeted: she goes in, and on a new farm the house goes up first */
  mayorIn(first){const v=this.mayor;this.mayor=null;delete this.vSpots.mayor;if(v&&v.scene){v.ready=false;if(v.bub)v.bub.destroy();v.spr.disableInteractive();this.emHeart.explode(4,v.x,v.y-24);this.poofOut(v,first?1900:900)}
    const s=this.townSpr.mayor;if(!first||!s)return;const [x,y]=TPOS.mayor;for(let i=0;i<8;i++)this.time.delayedCall(i*150,()=>{Snd.build(i);this.emDirt.explode(5,x-18+Math.random()*36,y-2)});
    this.time.delayedCall(700,()=>{if(!s.scene)return;s.setFrame(1).setScale(.5,.1);this.tweens.add({targets:s,scaleY:.5,duration:600,ease:'Back.Out'})});this.time.delayedCall(1200,()=>{this.emSpark.explode(12,x,y-24);Snd.level();this.buildGlows()})}
});
Object.assign(UI.prototype,{
  /* the first time she introduces herself; later her house just has a kind word */
  openMayor(){const u=v=>this.u(v),N='#493126',GH=u(44),hi=!mayorMet(),PW=u(76),pw=Math.min(this.W-u(16),u(380)),line=hi?(mayorHome()?"Hello, neighbor! The town square is moving to your farm.":"What a lovely farm! May I move in next door?"):MAYOR_LINES[this.mayorN=((this.mayorN??-1)+1)%MAYOR_LINES.length];
    const sayT=()=>this.txt(0,0,line,16,N,{ox:0,align:'left',wrap:pw-u(24)-PW-u(34)}),t0=sayT(),qh=Math.max(PW+u(16),t0.height+u(20));t0.destroy();let c0=null;
    const go=()=>{if(this.modal!==c0)return;const r=actMeetMayor();this.tapGuard();this.closeModal(true);if(!r.ok)return;gIs('mayor')||gStart('mayor');/* another hint is on: hers waits its turn, and its first step is done already */gEv('mayor',this);save();G.farm.mayorIn(r.first)};
    c0=this.openPanel({title:'Mayor Maple',icon:'icMayorH',bodyH:u(24)+qh,footH:hi?u(20)+GH:0,body:(c,b)=>{const x0=-b.w/2+u(12),y=b.y0+u(12)+qh/2,t=sayT();t.setPosition(x0+PW+u(20),y);c.add([this.slice(0,y,b.w-u(24),qh,'strip2'),this.portrait(x0+u(8)+PW/2,y,'mayor',hi,PW),t])},
      foot:hi?(c,b)=>c.add(this.button(0,b.y0+u(10)+GH/2,b.w-u(24),GH,{label:'Welcome!',size:16,style:'btnP',color:'#193d21',pitch:1.2,onTap:go})):null})},
  /* one line of a trader's list: icon, name, a short note under it */
  goodsRow(L,x0,x1,cy,h,ic,name,note,room,col='#77634e'){const u=v=>this.u(v),tx=x0+u(56),mw=x1-tx-room;L.add([this.slice((x0+x1)/2,cy,x1-x0,h,'card2'),this.img(x0+u(30),cy,ic,1),this.fitW(this.ntxt(tx,cy-u(note?11:0),name,16,'#493126',{ox:0}),mw)]);if(note)L.add(this.fitW(this.ntxt(tx,cy+u(12),note,14,col,{ox:0}),mw))},
  /* Mabel's stall: today's stock, the good she wants, and her commission */
  openMarket(at){gEv('market',this);const st=G.st,t=townSt(),u=v=>this.u(v),N='#493126',GN='#193d21',GY='#807765',GH=u(44),G_=u(6),RH=u(56),bw=u(100),stock=townStock(),want=townWant(),cm=st.level>=COMM_UNLOCK,have=st.items[want]||0,left=T_WANT_MAX-t.sold,n=Math.min(have,left),price=Math.round(ITEM(want).sell*T_WANT),H=(stock.length+1+(cm?1:0))*(RH+G_)-G_;let L=null,c0=null;
    const re=()=>{const p=L.pos();this.closeModal(true);this.still(()=>this.openMarket(p))},done=(s)=>{this.goldShown=st.gold;save();s();haptic(10);this.refreshHud();G.farm.townFx();re()};
    this.openPanel({title:'Mabel the Merchant',icon:'icShop',bodyH:u(12+WHO_H)+G_+H+u(12),body:(c,b)=>{c0=c;const x0=-b.w/2+u(12),x1=b.w/2-u(12),y0=b.y0+u(12+WHO_H)+G_,fits=y0+H<=b.y1-u(7),r1=fits?x1:x1-u(8),bx=r1-u(8)-bw/2,room=bw+u(16);L=this.panelList(c,b,y0,b.y1-u(8),H);
        const hx=this.whoStrip(c,x0,x1,b.y0+u(12),'mabel',n>0),sy=b.y0+u(12+WHO_H/2),co=this.img(0,sy,'coin',1);co.x=hx+co.displayWidth/2;c.add([co,this.ntxt(co.x+co.displayWidth/2+u(6),sy,String(st.gold),16,N,{ox:0})]);
        const ok=y=>L.add(this.img(r1-u(26),y,'recOk',1));let y=RH/2;
        /* wanted today */{const go=!have&&left>0?this.itemGo(want):null;this.goodsRow(L,x0,r1,y,RH,'item_'+want,`Wants ${ITEM(want).name||want}`,left>0?`${price} gold each, ${left} left`:'Come back tomorrow',left>0?room:u(46));
          if(left<=0)ok(y);else{const q=this.button(bx,y,bw,GH,{label:n?' ':go?(CROPS[want]?'Plant':'Get'):'Sell',size:14,style:n?'btnP':go?'btnN':'btnD',color:n?GN:go?N:GY,onTap:()=>{if(this.modal!==c0||!this.sameSpot('want'+have))return;if(!n){if(go){this.tapGuard();go()}return}if(actTownSell().ok)done(()=>Snd.coin())}});if(n)this.payLab(q,'Sell',n,n*price,bw,GN);q.enabled=n>0||!!go;L.add(q)}y+=RH+G_}
        if(cm){const dn=t.comm===dayKey();this.goodsRow(L,x0,r1,y,RH,'item_comm','Big order',dn?'Come back tomorrow':'3 goods, double pay',room);L.add(this.button(bx,y,bw,GH,{label:'View',size:16,style:'btnN',color:N,onTap:()=>{if(this.modal!==c0)return;this.closeModal(true);this.still(()=>this.openComm())}}));y+=RH+G_}
        stock.forEach(o=>{const got=t.bought[o.id],on=st.gold>=o.cost;this.goodsRow(L,x0,r1,y,RH,o.ico,o.t,got?'Come back tomorrow':o.s,got?u(46):room);
          if(got)ok(y);else{const q=this.button(bx,y,bw,GH,{label:' ',size:16,style:on?'btnP':'btnD',color:on?GN:GY,onTap:()=>{if(this.modal!==c0||!this.sameSpot('stock:'+o.id))return;if(!actTownBuy(o.id).ok){Snd.nope();return}done(()=>Snd.buy())}});this.payLab(q,'',null,o.cost,bw,on?GN:GY);q.enabled=on;L.add(q)}y+=RH+G_});L.refresh();if(at)L.to(at)}})},
  /* Mabel's daily commission: all three goods at once */
  openComm(){const st=G.st,u=v=>this.u(v),N='#493126',RH=u(56),G_=u(6),GH=u(44),l=commList(),rw=commReward(l),done=townSt().comm===dayKey(),has=({k,n})=>done||(st.items[k]||0)>=n,ok=!done&&l.length>0&&l.every(has),pet=!!(st.pet&&st.pet.has);let c0=null;
    this.openPanel({title:'Big order',icon:'item_comm',bodyH:u(12+WHO_H)+G_+l.length*(RH+G_)+GH+u(12),footH:u(20)+GH,body:(c,b)=>{c0=c;const x0=-b.w/2+u(12),x1=b.w/2-u(12),W=x1-x0;let y=b.y0+u(12);c.add(this.txt(this.whoStrip(c,x0,x1,y,'mabel',done||ok),y+u(WHO_H/2),done?'Come back tomorrow':'Pays double today',16,N,{ox:0}));y+=u(WHO_H)+G_;
        l.forEach(o=>{const cy=y+RH/2,good=has(o),go=good?null:this.itemGo(o.k),i=ITEM(o.k);this.goodsRow(c,x0,x1,cy,RH,'item_'+o.k,`${o.n} ${i.pl||i.name||o.k}`,'Have '+(st.items[o.k]||0),u(go?90:42),good?'#3d6b32':'#9b432f');
          if(good)c.add(this.img(x1-u(26),cy,'recOk',1));else if(go)c.add(this.button(x1-u(8)-u(38),cy,u(76),GH,{label:CROPS[o.k]?'Plant':'Get',size:16,style:'btnN',color:N,onTap:()=>{if(this.modal!==c0)return;this.tapGuard();go()}}));y+=RH+G_});
        this.payRow(c,x0,W,y+GH/2,GH,[['coin','+'+rw.gold],['star',`+${rw.xp} XP`],...(pet?[['mat_scale','+1']]:[])])},
      foot:(c,b)=>{const q=this.button(0,b.y0+u(10)+GH/2,b.w-u(24),GH,{label:done?'Done for today':'Deliver',size:16,style:ok?'btnP':'btnD',color:ok?'#193d21':'#807765',pitch:1.2,onTap:()=>{if(this.modal!==c0)return;const r=actCommission();if(!r.ok)return;save();const p=q.getWorldTransformMatrix();this.tapGuard();this.closeModal(true);Snd.level();haptic(20);this.refreshHud();this.flyCoins(r.gold,p.tx,p.ty,()=>{this.flyStars(this.W/2,this.H/2);this.time.delayedCall(900,()=>this.checkLevel())})}});q.enabled=ok;c.add(q)}})},
  /* what a finished request pays: equal strips in one row, [icon, text] */
  payRow(c,x0,W,y,h,list){const u=v=>this.u(v),g=u(6),P=list.map(([k,s])=>{const i=this.img(0,y,k,1),t=this.ntxt(0,y,s,16,'#3d6b32',{ox:0});return{i,t,w:i.displayWidth+u(5)+t.width}}),pad=(W-g*(P.length-1)-P.reduce((a,p)=>a+p.w,0))/P.length;let px=x0;
    P.forEach(({i,t,w})=>{const bw=w+pad;i.x=px+pad/2+i.displayWidth/2;t.x=i.x+i.displayWidth/2+u(5);c.add([this.slice(px+bw/2,y,bw,h,'strip2'),i,t]);px+=bw+g})},
  /* the quest board's second tab: one big town request, filled bit by bit */
  boardTab(c,b,y,re){const st=G.st,u=v=>this.u(v),N='#493126',r=boardSt(),R=boardPay(r),i=ITEM(r.k)||EXO[r.k],have=st.items[r.k]||0,n=Math.min(have,r.n-r.got),go=!r.done&&!n?this.itemGo(r.k):null,x0=-b.w/2+u(12),x1=b.w/2-u(12),W=x1-x0,RH=u(84),GH=u(44),cy=y+RH/2,tx=x0+u(56),bw=u(92),bx=x1-u(8)-bw/2,Q=this.q2(),pw=bx-bw/2-u(12)-tx,sw=pw-Q*4;
    c.add([this.slice(0,cy,W,RH,'card2'),this.img(x0+u(30),cy,'item_'+r.k,1),this.fitW(this.ntxt(tx,cy-u(13),i.name,16,N,{ox:0}),pw-u(56)),this.ntxt(tx+pw,cy-u(13),`${r.done?r.n:r.got}/${r.n}`,16,'#77634e',{ox:1}),this.slice(tx+pw/2,cy+u(14),pw,u(14),'strip2')]);if(r.got>0||r.done)c.add(this.add.rectangle(tx+Q*2,cy+u(14),Math.max(1,sw*(r.done?1:r.got/r.n)),u(6),0x74a958).setOrigin(0,.5));
    this.payRow(c,x0,W,y+RH+u(6)+GH/2,GH,[['coin','+'+R.gold],['star',`+${R.xp} XP`],['iplank','+'+R.planks]]);
    if(r.done){c.add([this.img(bx,cy-u(8),'recOk',.4),this.txt(bx,cy+u(15),'Done',14,'#3d6b32')]);return}
    const q=this.button(bx,cy,bw,GH,{label:n?'Give '+n:go?(CROPS[r.k]?'Plant':'Get'):'Give',size:14,style:n?'btnA':go?'btnN':'btnD',color:n?'#4a3324':go?N:'#807765',pitch:1.2,onTap:()=>{if(this.modal!==c||!this.sameSpot('town:'+r.got))return;if(!n){if(go){this.tapGuard();go()}return}const z=actBoardGive();if(!z.ok){Snd.nope();return}save();haptic(10);const m=q.getWorldTransformMatrix();if(z.done){Snd.chestOpen();this.flyStars(m.tx,m.ty);this.flyCoins(z.gold,m.tx,m.ty)}else Snd.pop();this.refreshHud();G.farm.qbFx();re()}});q.enabled=n>0||!!go;c.add(q)},
  openJeweler(at){gEv('jewel',this);const st=G.st,u=v=>this.u(v),J=jwSt(),N='#493126',B='#77634e',RD='#9b432f',GH=u(44),G_=u(6),RA=u(68),RB=u(52),has=k=>st.items[k]||0;if(this.jwG==null)this.jwG=[2,1,0].find(g=>has(JW_G[g])>0)??0;const gem=JW_G[this.jwG];
    let L=null;const re=()=>{const p=L.pos();this.closeModal(true);this.still(()=>this.openJeweler(p))},rh=t=>J.eq[t]?RA+RB:u(76),HF=JW_K.length*(RA+RB+G_)-G_,H=JW_K.reduce((a,t)=>a+rh(t)+G_,-G_);
    this.openPanel({title:"Opal's Jewels",icon:'gem_ruby',bodyH:u(12+WHO_H)+G_+GH+u(8)+HF+u(12),body:(c,b)=>{const x0=-b.w/2+u(12),x1=b.w/2-u(12),yt=b.y0+u(12+WHO_H)+G_,y0=yt+GH+u(8),y1=b.y1-u(8),r1=H<=y1-y0?x1:x1-u(8),W=r1-x0,mx=(x0+r1)/2,bw=u(103),bx=r1-u(8)-bw/2,tx=x0+u(56);L=this.panelList(c,b,y0,y1,H);
        let hx=this.whoStrip(c,x0,x1,b.y0+u(12),'opal');[['coin',st.gold],['ore_gold',has('ore_gold')]].forEach(([k,n])=>{const sy=b.y0+u(12+WHO_H/2),ic=this.img(0,sy,k,1);ic.x=hx+ic.displayWidth/2;const t=this.ntxt(ic.x+ic.displayWidth/2+u(6),sy,String(n),16,N,{ox:0});hx=t.x+t.width+u(18);c.add([ic,t])});
        /* which gem the next piece uses */
        this.tabRow(c,b,yt+GH/2,JW_G.map((k,g)=>[g,String(has(k))]),this.jwG,g=>{this.jwG=g;re()}).forEach((t,g)=>{const l=t.label,ic=this.img(0,l.y,JW_G[g],1),n=this.ntxt(0,l.y,l.text,16,g===this.jwG?'#36552e':'#755635',{ox:0}),w=ic.displayWidth+u(6)+n.width;l.setVisible(false);ic.x=-w/2+ic.displayWidth/2;n.x=w/2-n.width;t.add([ic,n])});
        /* a tap that changed something never counts twice: the key holds everything a piece costs */const key=()=>[st.gold,has('ore_gold'),...JW_G.map(has)].join(),mine=this.srcGo('mine');
        /* one button: its work, or Get (to the mine) while an ore or gem is short */
        const act=(y,word,lack,ok,fn,pay)=>{const on=ok||(lack&&mine),col=ok?'#193d21':on?'#4a3324':'#807765',q=this.button(bx,y,bw,GH,{label:pay?' ':on&&!ok?'Get':word,size:14,style:ok?'btnP':on?'btnA':'btnD',color:col,onTap:()=>{if(this.modal!==c||!this.sameSpot('jw'+word+y+key()))return;if(!ok){this.goSrc(mine);return}if(!fn().ok)return;this.goldShown=st.gold;save();Snd.chime();haptic(12);this.refreshHud();re()}});if(pay)this.payLab(q,on&&!ok?'Get':word,null,1,bw,col,null,pay);q.enabled=!!on;L.add(q)};
        let y=0;JW_K.forEach((t,i)=>{const T=JW_T[t],p=J.eq[t],h=rh(t),ya=y+(p?RA/2+u(3):u(24)),yb=p?y+RA+RB/2-u(3):y+h/2,ic=this.add.image(x0+u(30),p?ya:y+h/2,'jewel27',i*3+(p?p.g:this.jwG));ic.setScale(this.img32());if(!p)ic.setAlpha(.5);L.add([this.slice(mx,y+h/2,W,h,'card2'),ic]);
          const nm=this.txt(tx,ya-(p?u(18):0),T.name,16,N,{ox:0});L.add(nm);
          if(p){const tc=this.tierChip(0,nm.y,p.t);tc.x=Math.min(tx+nm.width+u(28),bx-bw/2-u(28));L.add(tc);const s=PASSIVES[p.k].d(pPct(PASSIVES[p.k].b*PTIER_M[p.t])),d=this.twoLine(tx,ya+u(14),s,14,B,bx-bw/2-u(8)-tx);L.add(d);const pg=JW_G[p.g],sg=has(pg)<1;act(ya,'Reroll',sg,!sg,()=>actJewelReroll(t),pg)}
          /* what a new piece costs */let cx=p?x0+u(16):tx;const yc=p?yb:y+u(52),C=[[gem,T.gems,has(gem)],['ore_gold',T.ore,has('ore_gold')],['coin',T.gold,st.gold]];C.forEach(([k,n,v])=>{const im=this.img(0,yc,k,.3);im.x=cx+im.displayWidth/2;const q=this.ntxt(im.x+im.displayWidth/2+u(4),yc,String(n),16,v<n?RD:N,{ox:0});cx=q.x+q.width+u(9);L.add([im,q])});
          act(yb,p?'New':'Make',C[0][2]<C[0][1]||C[1][2]<C[1][1],C.every(x=>x[2]>=x[1]),()=>actJewelMake(t,this.jwG));y+=h+G_});L.refresh();if(at)L.to(at)}})},
  openFountain(){gEv('fount',this);const st=G.st,t=townSt(),nx=FOUNT_COST;
    this.openCost({title:'Wishing Fountain',icon:'icWish',get:['2 wishes a day, bigger gifts'],rows:this.costList(nx),verb:'Build',fn:()=>{if(st.lum.planks<nx.planks||st.nails<nx.nails||st.gold<nx.gold)return;st.lum.planks-=nx.planks;st.nails-=nx.nails;st.gold-=nx.gold;t.fount=1;this.goldShown=st.gold;save();this.tapGuard();this.closeModal(true);Snd.level();haptic(15);this.refreshHud();G.farm.buildTown();const [x,y]=TPOS.well;G.farm.emSpark.explode(24,x,y-24);this.toast('The Wishing Fountain is ready!')}})},
  /* the roll and the gift are the shared rule (04b_rules.js) */
  wish(){const st=G.st,fo=!!townSt().fount;if(gIs('fount')&&!fo){this.openFountain();return}const r=actWish();
    if(!r.ok){if(r.why!=='today')return;if(!fo&&st.level>=FOUNT_UNLOCK){this.openFountain();return}this.toast('More wishes tomorrow!');return}
    const [x,y]=TPOS.well,F=G.farm,p=F.toScreen(x,y-20);save();Snd.chime();haptic(10);F.emSpark.explode(14,x,y-24);
    if(r.kind==='gold')this.flyCoins(r.gold,p.x,p.y);else if(r.kind==='xp')this.flyStars(p.x,p.y);else this.toast(r.kind==='scale'?'The well gave you a Glimmer Scale!':`The ${fo?'fountain':'well'} gave you ${r.n} ${CROPS[r.k].name} seeds!`);
    this.refreshHud();F.townFx()}
});
