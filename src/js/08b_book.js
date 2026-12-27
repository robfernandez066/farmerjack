/* ================= THE BOOK: production management (Rob, Dec 23) =================
   A mode like Build: the farm stays in view and a tray of building cards takes the bottom bar's place. Each card: name, picture (a tap moves the
   view to the building), what is being made with the time to the next one, and ONE button: Collect when goods wait, else Make again, else grey (a tap
   opens the building's own menu). Everything shown comes from prodState (04b_rules.js).
   this.book = the mode: {key, at: scroll position}. */
const BOOK_CH=150;
Object.assign(UI.prototype,{
  enterBook(){if(this.book||this.modal||this.leaving||G.deco)return;this.popClose();if(this.bagOpen){this.bagOpen=false;this.refreshTools()}this.book={at:0};Snd.whoosh(true);haptic(6);this.buildBook();this.layoutBar();this.refreshQuick();G.farm.layBounds()},
  exitBook(quiet){if(!this.book)return;this.book=null;this.tapGuard();if(this.bookPanel)this.bookPanel.destroy();this.bookPanel=this.bookTray=this.bookX=null;this.bookBtn=this.buildBtn=null;if(!quiet)Snd.whoosh(false);this.layoutBar();this.refreshQuick();G.farm.layBounds()},
  bookList(){return PRODS.map(prodState).filter(Boolean)},
  bookName:k=>k==='fruit'?'Fruit Trees':k==='beehive'?'Beehives':bItem(k).name,
  bookPic(k,x,y){return this.bIcon(k==='fruit'?((prodObjs(k)[0]||{k:'tree_apple'}).k):k,x,y)},
  bookIcon(k){return this.img(0,0,'item_'+k,1)},
  /* goods in one centred line. One kind: icon and count. Several kinds: the icons that fit ("..." when there are more), then the total when tot is set.
     last = parts that always follow */
  bookGoods(c,y,w,list,col,last=[],tot=true){const u=v=>this.u(v),g=u(3),G_=u(7),parts=[],sum=list.reduce((a,d)=>a+d[1],0),num=s=>this.ntxt(0,0,s,14,col,{ox:0}),wd=o=>o.__nt?o.width:o.displayWidth;
    if(list.length===1)parts.push([this.bookIcon(list[0][0]),num('x'+sum)]);
    else{const ics=list.map(d=>this.bookIcon(d[0])),dots=num('...');if(tot)last=[num('x'+sum),...last];const room=w-last.reduce((a,o)=>a+wd(o)+G_,0),W=n=>ics.slice(0,n).reduce((a,o)=>a+wd(o)+g,-g)+(n<ics.length?g+dots.width:0);let n=ics.length;while(n>1&&W(n)>room)n--;
      const more=n<ics.length;ics.splice(n).forEach(o=>o.destroy());if(more)ics.push(dots);else dots.destroy();parts.push(ics)}
    last.forEach(o=>parts.push([o]));let X=0;const all=[];parts.forEach((p,i)=>{if(i)X+=G_;p.forEach((o,j)=>{if(j)X+=g;const W=o.__nt?o.width:o.displayWidth;o.x=o.__nt?X:X+W*(o.originX||0);o.y=o.__nt?y:y+((o.originY||.5)-.5)*o.displayHeight;X+=W;all.push(o)})});
    const L=this.add.container(0,0,all);all.forEach(o=>o.x-=X/2);if(X>w){L.setScale(w/X);L.y=y*(1-w/X)}c.add(L);return L},
  buildBook(){const B=this.book,u=v=>this.u(v),list=this.bookList(),ready=list.reduce((a,s)=>a+(s.away?0:s.done.reduce((p,d)=>p+d[1],0)),0),
      redo=list.some(s=>!s.away&&s.again&&s.again.ok),cost=redoGold(),
      kinds=s=>{const m={};s.jobs.forEach(([k,,n])=>m[k]=(m[k]||0)+(n||1));return Object.entries(m)},
      key=JSON.stringify([this.W,this.H,cost,list.map(s=>[s.k,s.away,kinds(s),s.done,s.again,againMiss(s.k)])]);
    if(this.pressed&&this.bookPanel)return;if(key===B.key&&this.bookPanel&&this.bookPanel.active){this.bookTimes();return}B.key=key;if(this.bookTray&&this.bookTray.scene)B.at=this.bookTray.pos();if(this.bookPanel)this.bookPanel.destroy();
    const CH=u(BOOK_CH),w=Math.min(this.W-u(16),u(420)),h=u(HDR_H)+u(10)+CH+u(10)+u(5),pc=this.bookPanel=this.add.container(this.W/2,this.H-u(8)-h/2).setDepth(6),Q=this.q2(),hy=-h/2+u(HDR_H/2),x0=-w/2+u(12),x1=w/2-u(12),g=u(6),N='#493126',G2='#193d21',GR='#807765',S=u(44);pc.y0=pc.y;this.decoPH=h+u(8);
    const bg=this.slice(0,0,w,h,'pnl2');bg.setInteractive();bg.on('pointerdown',p=>p.__ui=p.downTime);pc.add(bg);const hh=u(HDR_H)-Q*2;pc.add(this.slice(0,-h/2+Q*2+hh/2,w-Q*4,hh,'hdr2'));
    const on=(act,fn)=>()=>{if(!this.modal&&this.book===B&&this.sameSpot(act))fn()},hb=(i,icon,style,act,fn)=>{const q=this.button(w/2-u(9)-S/2-i*(S+g),hy,S,S,{icon,style,onTap:on(act,fn)});q.tutKey='any';pc.add(q);return q};
    this.bookX=hb(0,'icX','btnX2','x',()=>this.exitBook());this.buildBtn=hb(1,'icBuild','btnN','build',()=>this.bookBuild());this.bookBtn=hb(2,'icRecipes','btnN','recipes',()=>this.openRecipes());
    {const a=-w/2+u(9),z=w/2-u(9)-S*3-g*3,q=this.bookAll=this.button((a+z)/2,hy,z-a,S,{style:ready||redo?'btnP':'btnD',pitch:1.1,onTap:ready?on('all',()=>this.bookCollect(list.map(s=>s.k),q)):on('redoAll',()=>this.bookRedo())});q.enabled=ready>0||redo;q.tutKey='any';
      /* Rob, Dec 23: with nothing left to collect it restarts every building that can. The gold it takes shows on it */if(!ready&&redo)this.payLab(q,'Restart all',null,cost||null,z-a,G2);else this.payLab(q,'Collect all',ready?'x'+ready:null,null,z-a,ready?G2:GR);pc.add(q)}
    const y=-h/2+u(HDR_H)+u(10);this.bookLive=[];if(!list.length){this.bookTray=null;pc.add(this.txt(0,y+CH/2,'Nothing built yet',14,'#695643'));return}
    /* all cards are one size: room for the longest name */
    const nw=Math.max(...list.map(s=>{const t=this.txt(0,0,this.bookName(s.k),14,N),v=t.width;t.destroy();return v})),V=x1-x0,min=nw+u(12),fit=(V-g*(list.length-1))/list.length,/* when they don't all fit, the last one in view is cut, so the row clearly goes on */f=[6.6,5.6,4.6,3.6,2.7].find(f=>(V-g*Math.floor(f))/f>=min)||1.7,cw=fit>=min?Math.min(u(130),fit):(V-g*Math.floor(f))/f,tot=list.length*(cw+g)-g,off=Math.max(0,(V-tot)/2),L=this.bookTray=this.rowList(pc,x0,x1,y,CH,tot);
    list.forEach((s,i)=>{const k=s.k,x=off+i*(cw+g)+cw/2,bw=cw-u(14),c=this.button(x,CH/2,cw,CH,{style:'card2',pitch:1.15,onTap:on('go'+k,()=>this.bookGo(k))}),top=-CH/2;c.itemKey=k;c.tutKey='any';
      c.add([this.txt(0,top+u(17),this.bookName(k),14,N),this.bookPic(k,0,top+u(45))]);L.add(c);const ly=top+u(80),by=CH/2-u(7)-S/2,job=kinds(s);
      if(s.away)c.add(this.txt(0,ly,'Stored',14,'#695643'));
      else if(job.length){const t=this.ntxt(0,0,this.bookTime(s.jobs[0][1]),14,'#8a5a0c',{ox:0}),l=this.bookGoods(c,ly,cw-u(10),job,N,[t],false);this.bookLive.push({t,e:s.jobs[0][1],l})}
      else if(!s.done.length)c.add(this.add.image(0,ly,'zzz').setScale(this.img32()*.75));
      const item=s.again?s.again.k:{beehive:'honey',fruit:(decoOf((prodObjs('fruit')[0]||{}).k)||{}).fruit}[k],red=!s.away&&!s.done.length&&s.again&&s.again.ok,miss=againMiss(k),col=!s.away&&s.done.length>0,q=this.button(x,CH/2+by,bw,S,{style:col||red?'btnP':s.away?'btnN':item?'btnD':'btnN',pitch:col?1.1:1.2,onTap:col?on('col'+k,()=>this.bookCollect([k],q)):red?on('redo'+k,()=>this.bookRedo(k)):on('open'+k,()=>this.bookOpen(k))});
      q.itemKey=k;q.tutKey='any';
      if(s.away)q.add(this.txt(0,-u(1),'Place',14,N));else if(col)this.bookGoods(q,-u(1),bw-u(10),s.done,G2);else if(miss){/* what is missing, and how much of it */const ic=miss[0]==='gold'?this.img(0,0,'coin',1):this.bookIcon(miss[0]),t=this.ntxt(0,-u(1),miss[1]+'/'+miss[2],14,'#9b432f',{ox:0}),W=ic.displayWidth+u(4)+t.width,L2=this.add.container(0,0,[ic,t]);ic.x=-W/2+ic.displayWidth*ic.originX;ic.y=-u(1);t.x=W/2-t.width;L2.setScale(Math.min(1,(bw-u(8))/W));q.add(L2)}else if(item){const ic=this.bookIcon(item),l=[ic];if(s.again)l.push(this.img(0,0,'icAgain',1));const W=l.reduce((a,o)=>a+o.displayWidth,0)+u(8)*(l.length-1);let X=-W/2;l.forEach(o=>{o.x=X+o.displayWidth*o.originX;o.y=-u(1)+(o.originY-.5)*o.displayHeight;X+=o.displayWidth+u(8);if(!red)o.setTint(0x888888).setAlpha(.55)});q.add(l)}
      else q.add(this.txt(0,-u(1),'Open',14,N));
      L.add(q)});
    L.to(B.at||0)},
  bookTime:e=>{const s=Math.max(0,Math.ceil((e-now())/1000));return s<60?s+'s':s<3600?Math.floor(s/60)+':'+String(s%60).padStart(2,'0'):fmtT(s*1000)},
  bookTimes(){this.bookLive.forEach(o=>{const s=this.bookTime(o.e);if(o.s!==s){o.s=s;o.t.setText(s)}})},
  bookTick(){if(!this.book)return;const t=this.time.now;if(t<(this.bookT||0))return;this.bookT=t+250;this.buildBook()},
  /* after goods or a batch moved: farm pictures, bubbles, HUD, then the tray */
  bookFx(k){const F=G.farm;({mill:()=>F.millFx(),coop:()=>F.coopFx(),barn:()=>F.barnFx(),kitch:()=>F.kitchFx()}[k]||(()=>F.refreshHives()))();F.bldMarks()},
  bookCollect(ks,btn){const p=this.ptOf(btn),sum={};ks.forEach(k=>{const r=actProdCollect(k);if(!r.ok)return;r.got.forEach(([i,n])=>sum[i]=(sum[i]||0)+n);this.bookFx(k);if(k==='mill')this.guideEvent('collected');if(k==='bakery')gEv('bakeDone',this)});
    const got=Object.entries(sum);if(!got.length){Snd.nope();return}save();Snd.collect();haptic(10);this.refreshHud();this.prodPop(p,got);if(this.book)this.buildBook();this.time.delayedCall(900,()=>{if(!this.modal)this.checkLevel()})},
  /* Make again on a card (k), Restart all without k: every free slot, as far as the ingredients go. A quick double tap counts once */
  bookRedo(k){const B=this.book,id=k||'all';if(B.redo&&B.redo.id===id&&Date.now()-B.redo.t<600)return;const L=redoMax(k?[k]:PRODS);
    if(!L.length){Snd.nope();this.buildBook();return}[...new Set(L.map(r=>r.k))].forEach(k=>{if(k==='mill')this.guideEvent('baked');else if(k==='bakery'&&L.some(r=>r.k===k&&r.item==='bread'))gEv('bakeStart',this);else if(k==='creamery')gEv('creamStart',this);this.bookFx(k)});
    if(L.some(r=>r.spent))this.goldShown=G.st.gold;save();Snd.plant(1);haptic(8);this.refreshHud();this.buildBook();/* counted from when the farm has caught up, so a slow phone is covered too */B.redo={id,t:Date.now()}},
  /* the grey button: the building's own menu shows what is missing. Hives and trees have no menu, so the view moves to them */
  bookOpen(k){const o=prodObjs(k)[0];if(!o&&!BDEF[k]||bAway(k)){this.exitBook(true);this.decoTab='store';this.enterDeco();return}if(k==='beehive'||k==='fruit'){this.bookGo(k);return}/* on the last recipe, so what is missing shows */const want=((prodState(k)||{}).again||{}).k;Snd.bldOpen({mill:'mill',coop:'coop',barn:'dairy_barn'}[k]||k);
    if(k==='mill')this.openMill();else if(k==='coop')this.openCoop();else if(k==='barn')this.openBarn();else if(k==='kitch')this.openKitchen(want);else if(k==='greenhouse')this.openGreenhouse(o,want);else this.openLoom(o,want)},
  /* the view moves to the building, clear of the tray. Of several hives or trees: the next one with each tap, those with goods first */
  bookGo(k){const F=G.farm,c=F.cameras.main,z=c.zoom,B=this.book;let x,y,s;if(BDEF[k]){if(bAway(k)){this.bookOpen(k);return}s={mill:F.millSpr,coop:F.coopSpr,barn:F.barnSpr,kitch:F.kitchSpr}[k]}else{const L=prodObjs(k).sort((a,b)=>this.bookRdy(b)-this.bookRdy(a)),i=(B.n=B.n||{})[k]=((B.n[k]??-1)+1)%Math.max(1,L.length),o=L[i];if(!o){this.bookOpen(k);return}const d=decoOf(o.k);x=(o.c+(d.w||1)/2)*T;y=(o.r+1)*T-12;s=(F.decoObjs||[]).find(m=>m.active&&Math.abs(m.x-x)<T/2&&Math.abs(m.y-(o.r+1)*T)<T/2)}
    if(s&&s.active){x=s.x;y=s.y-s.displayHeight*.3}if(x==null)return;const top=this.u(62),oy=(this.decoPH-top)/2/z;F.panTo(x,y+oy,z,500);if(s&&s.active)this.time.delayedCall(520,()=>{if(s.active)decoPulse(F,s,1.06,90,1)})},
  bookRdy:o=>o.k==='beehive'?+((o.h||0)>0):decoOf(o.k).fruit?+(ftStage(o)===3):0,
  bookBuild(){this.exitBook(true);const g=G.st.gd,gk=g&&g.id.slice(0,2)==='b_'?g.id.slice(2):null;if(gk)this.decoTab=bTab(gk);this.enterDeco()}
});
