/* ================= THE SHOP =================
   Every ad and every purchase lives here or on a small button the player taps; nothing ever opens by itself. Two tabs: Daily boosts (ads) and Packs (real money); a tab without
   anything behind it is left out. A card opens the product's own page: pictures of everything that is in it, what it does, the price. Only the Buy button there pays.
   What is sold: PRODUCTS (00_config.js). Real purchases: 03c_store.js. */
/* pictures of the products, drawn from the game's own art into one texture per size. The helpers show the player's own farmer. W x H in art pixels; f = which of the two frames */
const SHOP_PIC={
  autoFish(d,W,H,f){const x=W>150?-62:-84,y=H-58;d.fill(0,0,W,H,'#50accd');for(let i=0;i<Math.ceil(W/64)+1;i++)for(let j=0;j<H/40;j++)d.rect(i*64+(j%2)*30+f*3-10,j*38+10,14,2,'#8fd0e4');
    if(W>150)d.art('flily',2,W-36,H-30);for(let i=0;i<4;i++)d.art('fdock',i<3?1:2,x+i*32,y+6);d.art('ffarmer',0,x+60,y-16);
    const bx=Math.min(x+190,W-16),by=y+38+f;d.line(x+144,y+19,(x+144+bx)/2,y+42,bx,by-4,'#fffaf0');d.art('fbob',f,bx-8,by-8);d.art('fish_koi',null,W-40,y+(f?5:7))},
  autoChop(d,W,H,f){const nr=W<100,x=W>150?W/2-88:nr?-28:W/2-72,g=H-10;d.tile('forestGround',W,H,20,250);if(W>150){d.art('lbg',0,2,g-118);d.art('lbg',1,W-66,g-116)}d.shade(x+(nr?84:92),g,24,6);d.shade(x+50,g,11,4);
    d.art('ltree',f?4:0,x+(nr?52:60),g-80);d.art('lfarmer',f?3:1,x,g-78);if(f)d.art('lchips',0,x+88,g-30)},
  autoMine(d,W,H,f){const nr=W<100,x=W>150?W/2-88:nr?-28:W/2-72,g=H-10,b=Math.round(H*.45);for(let i=0;i<W;i+=32){for(let y=b-32;y>-32;y-=32)d.art('minebg22',3,i,y,2);for(let y=b;y<H;y+=32)d.art('minebg22',(i/32+y)%5===0?1:0,i,y,2)}d.fill(0,b,W,3,'#241a24');
    if(W>150)d.art('orerock22',11,W-52,g-66);d.shade(x+(nr?102:112),g,26,6);d.shade(x+50,g,11,4);d.art('orerock22',f?17:16,x+(nr?70:82)+f,g-58);d.art('fmine22',f?3:1,x,g-78)},
  /* the set as it could stand on a farm */
  cottage(d,W,H,f){const c=W/2,g=H-8,e=Math.min(160,c-22)/* the outer two stay inside a narrow picture */;d.tile('grass',W,H,0,120);[[-34,-3],[-61,4],[60,3],[88,-3]].forEach(([x,y])=>d.art('moonstone_stepping_path',0,c+x-16,g-26+y));
    d.shade(c-112,g-30,28,6);d.art('wisteria_arch',0,c-144,g-108);d.shade(c+112,g-34,27,6);d.art('moonlit_bench',0,c+80,g-80);d.art('koi35',f*4,c-56,g-118);
    d.shade(c-e,g-2,13,5);d.art('flowering_miniature_tree',0,c-e-24,g-56);d.shade(c+e,g-2,13,4);d.art('lantern_pillar',0,c+e-16,g-48);d.shade(c-86,g+1,13,4);d.art('wisteria_flower_bowl',0,c-102,g-38);d.shade(c+112,g+1,13,4);d.art('wisteria_flower_bowl',0,c+96,g-38)},
  adSkip(d,W,H){d.fill(0,0,W,H,'#e3c48d');for(let i=-H;i<W;i+=24)d.slant(i,H,12,'#dbb87c');d.art('shopui',1,W/2-32,H/2-32,2)}};
/* painted again each time, as the farmer's clothes or the season's grass may have changed; never removed, as a closing panel still shows it */
function shopPic(sc,id,W,H){const T=sc.textures,key='shopPic_'+id+W+'x'+H,had=T.exists(key),t=had?T.get(key):T.createCanvas(key,W*2+2,H),x=t.getContext();x.imageSmoothingEnabled=false;
  [0,1].forEach(f=>{x.save();x.translate(f*(W+2),0);x.beginPath();x.rect(0,0,W,H);x.clip();
    const src=(k,n)=>{const F=T.exists(k)&&T.getFrame(k,n==null?undefined:n);return F?[F.source.image,F.cutX,F.cutY,F.cutWidth,F.cutHeight,F.x,F.y]:null};
    SHOP_PIC[id]({fill(a,b,w,h,c){x.fillStyle=c;x.fillRect(Math.round(a),Math.round(b),w,h)},rect(...a){this.fill(...a)},
      art(k,n,a,b,s=1){const F=src(k,n);if(F)x.drawImage(F[0],F[1],F[2],F[3],F[4],Math.round(a)+F[5]*s,Math.round(b)+F[6]*s,F[3]*s,F[4]*s)},
      /* a ground drawn at the farm's size: two art pixels each */tile(k,w,h,sx,sy){const F=src(k);if(F)x.drawImage(F[0],sx,sy,Math.ceil(w/2),Math.ceil(h/2),0,0,Math.ceil(w/2)*2,Math.ceil(h/2)*2)},
      shade(a,b,rx,ry){x.fillStyle='rgba(20,16,20,.24)';x.beginPath();x.ellipse(a,b,rx,ry,0,0,7);x.fill()},line(a,b,c,e,g,h,col){x.strokeStyle=col;x.lineWidth=1;x.beginPath();x.moveTo(a,b);x.quadraticCurveTo(c,e,g,h);x.stroke()},
      slant(a,h,w,col){x.fillStyle=col;x.beginPath();x.moveTo(a,h);x.lineTo(a+h,0);x.lineTo(a+h+w,0);x.lineTo(a+w,h);x.fill()}},W,H,f);x.restore();if(!had)t.add(f,0,f*(W+2),0,W,H)});
  t.refresh();return key}
/* what a product's page lists under its picture: [icon, words, small words on the right] */
const HELPER_AT={autoFish:()=>FISH_UNLOCK,autoChop:()=>LUM_UNLOCK,autoMine:()=>MINE_UNLOCK};
const SHOP_FACTS={
  adSkip:()=>[['ui_bonus_gold','Double order gold',AD_ORDER_MAX+' a day'],['ui_refill_fish','Energy refills','1 a day each'],['icPlay','Finish a batch now',SPD_MAX+' a day'],['inails','Free nail',NAIL_AD+' a day']],
  autoFish:()=>[['fish_perch','Lands common and rare fish'],['fish_sun_koi','Epic and legendary need you'],['ui_refill_fish','Same stamina as by hand']],
  autoChop:()=>[['ilog','Chops while you are in the woods'],['ui_refill_lumber','Same energy, logs and planks']],
  autoMine:()=>[['ore_iron','Mines while you are in the mine'],['hudPick','Same energy, ore and gems']],
  nails:()=>[['icBuild','For buildings and tools'],['icCal',`At most ${POUCH_WEEK} pouches a week`]]};
const SHOP_SUB={supporter:'Ad-skip and all helpers',adSkip:'No more ads',helpers3:'Fish, chop and mine',autoFish:'At the pond',autoChop:'In the woods',autoMine:'In the mine',cottage:'7 garden pieces'};
Object.assign(BaseUI.prototype,{
  /* a product's picture in a frame, x..x+w and y..y+h of the panel. big: larger pixels. move: the two frames take turns */
  shopImg(id,x,y,w,h,big,move){const z=Math.max(1,big?Math.round(G.P/2):Math.round(G.P/3)),W=Math.ceil(w/z),H=Math.ceil(h/z),k=shopPic(this,id,W,H),q=Math.max(1,this.u(2)),c=this.add.container(x+w/2,y+h/2),i=this.add.image(0,0,k,0).setScale(z);i.setScale(w/W,h/H);
    c.add([i,this.add.rectangle(0,0,w,h).setStrokeStyle(q,0x4a2f22)]);if(move&&!calm()){let f=0;const e=this.time.addEvent({delay:620,loop:true,callback:()=>{f^=1;i.setFrame(f)}});i.once('destroy',()=>e.remove(false))}return c},
  /* the pictures of a product side by side: a pack shows each thing in it */
  shopArt(L,id,x,y,w,h,big,move){const own=PRODUCTS[id].own,g=this.u(4),n=own?own.length:1,pw=(w-g*(n-1))/n;(own||[id]).forEach((k,i)=>L.add(this.shopImg(k,x+i*(pw+g),y,pw,h,big&&!own,move)))},
  /* one page per product: everything that is in it, then Buy. done: after it was bought. back: where closing it goes */
  openProduct(id,done,back){if(!storeOn())return;const P=PRODUCTS[id],u=v=>this.u(v),N='#493126',B='#695643',GR='#38642e',GH=u(44),G_=u(6),FH=u(38),set=P.set&&P.set.flat().map(decoOf),own=P.own,got=id!=='nails'&&(own||[id]).every(owns),price=storePrice(id);
    const facts=own?[]:SHOP_FACTS[id]?SHOP_FACTS[id]():[];if(id!=='nails')facts.push(['recOk','One payment, yours for good']);/*@dev*/if(TEST_STORE)facts.push(['icShop','Test store: nothing is charged']);/*@/dev*/
    const PH=u(set?140:own?96:id==='nails'?92:124),CW=4,CH=u(110),rows=set?Math.ceil(set.length/CW):0,OH=u(52),AH=id==='adSkip'?u(24):0,H=PH+u(8)+(set?rows*(CH+G_):0)+(own?own.length*(OH+G_):0)+AH+facts.length*(FH+G_)-G_;let busy=false,c0=null;
    const shut=()=>{if(busy)return;if(back)back();else this.closeModal()};
    c0=this.openPanel({title:P.name,icon:P.ico||'icBuild',bodyH:u(12)+H+u(12),footH:got&&!set?0:u(20)+GH,onClose:shut,body:(c,b)=>{const x0=-b.w/2+u(12),top=b.y0+u(12),fits=top+H<=b.y1-u(7),L=fits?this.add.container(0,top):this.panelList(c,b,top,b.y1-u(8),H),x1=b.w/2-u(fits?12:20),W=x1-x0,mx=(x0+x1)/2;if(fits)c.add(L);
        if(id==='nails'){L.add([this.slice(mx,PH/2,W,PH,'strip2'),this.img(mx-u(34),PH/2,P.ico,1).setScale(this.crispSc(this.img32()*2)),this.txt(mx+u(34),PH/2,'x'+P.n,26,N,{num:true})])}else this.shopArt(L,id,x0,0,W,PH,!set,true);let y=PH+u(8);
        /* a set: every piece by itself, and how many can stand on the farm */
        if(set){const cw=(W-G_*(CW-1))/CW;set.forEach((d,i)=>{const r=Math.floor(i/CW),inRow=Math.min(CW,set.length-r*CW),x=mx+((i%CW)-(inRow-1)/2)*(cw+G_),cy=y+r*(CH+G_),f=this.textures.getFrame(d.sh,d.f),s=Math.min((cw-u(10))/f.width,u(44)/f.height),im=(d.an&&!calm()?setAnim(this,d,x,cy+u(28)):this.add.image(x,cy+u(28),d.sh,d.f)).setScale(s>=1?Math.floor(s*2)/2:s);
          L.add([this.slice(x,cy+CH/2,cw,CH,'card2'),im,this.fitW(this.txt(x,cy+u(71),d.name.replace(' ','\n'),14,N),cw-u(8)),this.ntxt(x,cy+u(98),d.max?'x'+d.max:'No limit',14,GR)])});y+=rows*(CH+G_)}
        /* a pack: every product in it */
        if(own)own.forEach(k=>{const lv=HELPER_AT[k]&&HELPER_AT[k](),lk=lv>G.st.level,t=lk?this.ntxt(x1-u(10),y+OH/2,'From level '+lv,14,B,{ox:1}):null,mw=W-u(56)-(t?t.width+u(16):u(8));L.add([this.slice(mx,y+OH/2,W,OH,'card2'),this.img(x0+u(28),y+OH/2,{autoFish:'fish_perch',autoChop:'ilog',autoMine:'ore_iron'}[k]||PRODUCTS[k].ico,1),
          this.fitW(this.txt(x0+u(54),y+OH/2-u(10),PRODUCTS[k].name,16,N,{ox:0}),mw),this.fitW(this.txt(x0+u(54),y+OH/2+u(11),SHOP_SUB[k],14,B,{ox:0}),mw)]);if(t)L.add(t);y+=OH+G_});
        if(AH){L.add(this.txt(x0,y+u(9),'Claim these without an ad:',14,B,{ox:0}));y+=AH}
        facts.forEach(([ic,s,n])=>{const t=n?this.ntxt(x1-u(10),y+FH/2,n,14,GR,{ox:1}):null;L.add([this.slice(mx,y+FH/2,W,FH,'strip2'),ICON[ic]?this.img(x0+u(22),y+FH/2,ic,.4):this.add.image(x0+u(22),y+FH/2,ic).setScale(this.img32()),this.fitW(this.ntxt(x0+u(42),y+FH/2,s,14,N,{ox:0}),W-u(50)-(t?t.width+u(12):0))]);if(t)L.add(t);y+=FH+G_});if(L.refresh)L.refresh()},
      foot:(c,b)=>{const y=b.y0+u(10)+GH/2,w=b.w-u(24);
        if(got){if(set){const q=this.button(0,y,w,GH,{label:'Place',size:16,style:'btnP',color:'#193d21',pitch:1.2,onTap:()=>{if(this.modal!==c0)return;this.tapGuard();this.closeModal(true);G.ui.goBuild(P.set.flat()[0])}});c.add(q)}return}
        const q=this.button(0,y,w,GH,{style:price?'btnP':'btnD',pitch:1.2,onTap:()=>{/* the double tap that opened the page can't buy: openModal keeps that spot quiet (fresh) */if(busy||this.modal!==c0)return;
          /* the day or week can have turned over while the page was open */if(id==='nails'&&pouchNo()){Snd.nope();shut();return}
          const end=r=>{busy=false;this.blocking=false;if(!this.sys.isActive()||this.modal!==c0){if(G.ui&&r==='ok')G.ui.refreshHud();return}
            if(r==='ok'){this.closeModal(true);Snd.buy();Snd.chime();haptic(15);done&&done();return}lab('Buy',price);
            if(r==='wait'){shut();/* after openModal has moved an older message out of the way */this.time.delayedCall(1,()=>this.toast('Waiting for approval. It arrives by itself.'))}else if(r==='fail'){Snd.nope();this.toast('The purchase did not go through.')}};
          /*@dev*/if(TEST_STORE){if(grantProduct(id)){testBought(id);end('ok')}else{Snd.nope();shut()}return}/*@/dev*/
          busy=true;this.blocking=true;lab('One moment...',null);appStore.buy(id).then(end,()=>end('fail'))}}),lab=(a,p)=>this.payLab(q,a,p,null,w,price?'#193d21':'#807765');
        if(price)lab('Buy',price);else{lab('Not available right now',null);q.enabled=false}c.add(q)}});
    /* no price yet: ask the store once more */if(appStore&&!TEST_STORE&&!price&&!got)appStore.load().then(news=>{if(news&&this.modal===c0){this.closeModal(true);this.still(()=>this.openProduct(id,done,back))}});return c0},
  restoreBuys(re){if(this.blocking)return;const end=r=>{this.blocking=false;if(!this.sys.isActive())return;this.toast(r==='ok'?'Your purchases are back.':r==='none'?'No purchases to restore.':'Restore did not go through.');if(r==='ok')re()};
    /*@dev*/if(TEST_STORE){end(testRestore());return}/*@/dev*/this.blocking=true;this.toast('One moment...');appStore.restore().then(end,()=>end('fail'))}});
/*@dev*//* the test store remembers what was bought outside the farm, as Apple does, so Restore purchases can be tried after Start over */
const TEST_PAID='farmerjack.testpaid',testPaid=()=>{try{return JSON.parse(localStorage.getItem(TEST_PAID))||{}}catch(e){return{}}};
function testBought(id){if(id==='nails')return;const o=testPaid();o[id]=1;try{localStorage.setItem(TEST_PAID,JSON.stringify(o))}catch(e){}}
function testRestore(){const L=Object.keys(testPaid()).filter(k=>PRODUCTS[k]);L.forEach(grantProduct);return L.length?'ok':'none'}/*@/dev*/
Object.assign(UI.prototype,{
  /* sw: redrawn in place. The tab lasts until the game is closed; at = scroll position to come back to */
  openShop(sw,at){const st=G.st,u=v=>this.u(v);if(!storeOn()&&!adsOn())return;if(st.tut<99){this.toast('The shop opens after the tutorial.');return}shopDaily();fishDaily();lumDaily();const both=storeOn()&&adsOn(),tab=both?this.shopTab||'day':storeOn()?'up':'day',N='#493126',B='#695643',G_=u(6);let c0=null,list=null;
    const pos=()=>list&&list.pos?list.pos():0,re=a=>{this.refreshHud();this.closeModal(true);this.still(()=>this.openShop(true,a))},adS=ownSkip()?'Claim':'Watch ad',day=[];
    if(adsOn()){const v=G.farm&&G.farm.vil,go=adsLeft()>0&&st.order&&v&&v.ready;day.push({ico:'ui_bonus_gold',t:'Double order gold',s:`${adsLeft()} of ${AD_ORDER_MAX} left today`,b:go?'Order':null,sty:'btnN',on:true,fn:()=>{this.closeModal(true);this.onVillagerTap()}});
      const boost=(ico,t,cur,max,used,give,msg)=>day.push({ico,t,s:`${Math.floor(cur)}/${max} now`,b:used?'Used':cur>=max?'Full':adS,sty:'btnAd',on:!used&&cur<max,fn:()=>this.watchAd(()=>{give();save();Snd.chime();Snd.coin();this.toast(msg);if(this.modal===c0)re();else this.refreshHud()})});
      if(st.level>=FISH_UNLOCK){const f=st.fish;boost('ui_refill_fish',`Fishing stamina +${AD_STA}`,fishSta(),fishMax(),f.adUsed,()=>{fishSta();f.sta=Math.min(fishMax(),f.sta+AD_STA);f.adUsed=true},`+${AD_STA} fishing stamina!`)}
      if(st.level>=LUM_UNLOCK){const l=st.lum;boost('ui_refill_lumber',`Chopping energy +${AD_EN}`,lumEn(),EN_MAX,l.adUsed,()=>{lumEn();l.en=Math.min(EN_MAX,l.en+AD_EN);l.adUsed=true},`+${AD_EN} chopping energy!`)}}
    /* what is on sale: a pack only while the player owns nothing in it, a helper from the level its place opens, a set from the level its pieces can be placed */
    const lvOf=id=>HELPER_AT[id]?HELPER_AT[id]():PRODUCTS[id].set?decoOf(PRODUCTS[id].set[0][0]).lv:0,shelf=['cottage','supporter','helpers3','adSkip','autoFish','autoChop','autoMine'].filter(id=>owns(id)||((adsOn()||!(PRODUCTS[id].own||[id]).includes('adSkip'))/* no ads in this build: nothing to skip */&&st.level>=lvOf(id)&&(!PRODUCTS[id].own||packOpen(id))));
    const sale=shelf.filter(id=>!PRODUCTS[id].own||packOpen(id)),none=!TEST_STORE&&!sale.some(storePrice),BIG=u(174),ROW=u(80),GH=u(44),RH=u(66),hOf=id=>PRODUCTS[id].set?BIG+u(12):PRODUCTS[id].own?BIG:ROW,listH=tab==='day'?day.length*(RH+G_)-G_:(none?GH+G_:0)+sale.reduce((a,id)=>a+hOf(id)+G_,0)+GH;
    const head=both?u(66):u(12);c0=this.openPanel({title:'Shop',icon:'icShop',bodyH:both?this.H:head+listH+u(12),body:(c,b)=>{const x0=-b.w/2+u(12),y0=b.y0+head,fits=y0+listH<=b.y1-u(8),x1=b.w/2-u(fits?12:20),W=x1-x0,mx=(x0+x1)/2,bw=u(92),L=list=this.panelList(c,b,y0,b.y1-u(8),listH);
      if(both)this.tabRow(c,b,b.y0+u(34),[['day','Daily boosts'],['up','Packs']],tab,k=>{this.shopTab=k;this.closeModal(true);this.still(()=>this.openShop(true))});
      if(tab==='day'){day.forEach((r,i)=>{const cy=i*(RH+G_)+RH/2,tx=x0+u(56),mw=x1-u(8)-bw-u(6)-tx;L.add([this.slice(mx,cy,W,RH,'card2'),this.img(x0+u(30),cy,r.ico,1),this.fitW(this.ntxt(tx,cy-u(12),r.t,16,N,{ox:0}),mw),this.fitW(this.ntxt(tx,cy+u(12),r.s,14,B,{ox:0}),mw)]);if(!r.b)return;
          const q=this.button(x1-u(8)-bw/2,cy,bw,GH,{label:r.b,size:14,style:r.on?r.sty:'btnD',color:!r.on?'#807765':r.sty==='btnAd'?'#214b48':N,pitch:1.15,onTap:()=>{if(r.on&&this.modal===c&&this.sameSpot('shop:'+r.t))r.fn()}});q.enabled=r.on;L.add(q)});L.refresh();return}
      let y=0;if(none){L.add(this.txt(mx,GH/2,'The store can not be reached right now.',14,B,{wrap:W}));y=GH+G_}
      sale.forEach(id=>{const P=PRODUCTS[id],h=hOf(id),big=h>ROW,own=owns(id),cy=y+h/2,p=storePrice(id),top=-h/2,pic=h-u(big?60:12),pw=big?W-u(12):u(88),by=big?h/2-u(30):0,tx=-W/2+(big?u(12):u(102)),rx=W/2-u(8)-u(42),ty=big?by:0,mw=rx-u(42)-u(8)-tx;
        /* the whole card opens the product's page */const card=this.button(mx,cy,W,h,{style:'card2',pitch:1.1,onTap:()=>{if(this.modal!==c||!this.sameSpot('shop:'+id))return;const a=pos(),back=()=>{this.closeModal(true);this.openShop(false,a)};
          this.openProduct(id,()=>{this.refreshHud();if(P.set)this.openProduct(id,null,back);else back();/* after openModal has moved an older message out of the way */this.time.delayedCall(1,()=>this.toast(id==='supporter'?'Thank you! Ad-skip and all helpers are yours.':id==='adSkip'?'Ad-skip is yours! No more ads.':id==='helpers3'?'All three helpers are yours!':P.name+' is yours!'))},back)}});
        this.shopArt(card,id,-W/2+u(6),top+u(6),pw,pic);card.add([this.fitW(this.txt(tx,ty-u(11),P.name,16,N,{ox:0}),mw),this.fitW(this.ntxt(tx,ty+u(11),SHOP_SUB[id],14,B,{ox:0}),mw)]);
        if(own)card.add([this.img(rx,ty-u(9),'recOk',.4),this.txt(rx,ty+u(14),'Owned',14,'#38642e')]);else{card.add(this.slice(rx,ty,u(84),GH,p?'btnA':'btnD'));card.add(this.fitW(this.txt(rx,ty-u(1),p||'...',16,p?'#4a3324':'#807765',{num:true}),u(74)))}
        L.add(card);y+=h+G_});
      L.add(this.button(mx,y+GH/2,W,GH,{label:'Restore purchases',size:14,style:'btnN',color:N,onTap:()=>{if(this.modal===c&&this.sameSpot('restore'))this.restoreBuys(()=>{if(this.modal===c)re(pos())})}}));
      L.refresh();if(at)L.to(at)}});
    if(appStore&&!TEST_STORE)appStore.load().then(news=>{if(news&&this.modal===c0)re(pos())})}});
