/* ================= GOALS AND HELP (release plan R07) =================
   One button under the level shield shows the next goal and how far it is; it opens Goals: Now, Later, Help. What the goals are: 04c_goals.js.
   To take the button away, remove goalBuild from UI.build; the panel also opens from Settings. */
/* Help: one tile per topic; each line = [icon, title, one short sentence, Go (a function of the UI, null = no button), level it opens at].
   Nothing about the store or ads belongs here: the public build has neither */
const seasonIc=()=>['hudSpring','icSun','hudAutumn','hudWinter'][seasonIdx()];
const farmSpot=(u,x,y)=>G.farm.panTo(x,y,Math.max(G.farm.cameras.main.zoom,G.z0*.8),700);
/* the restored fountain gives two wishes (actWish) */
const wellRow=()=>{const f=(G.st.town||{}).fount;return['icWish',f?'Wishing Fountain':'Wishing well',`${f?'Two wishes':'One wish'} a day: gold, seeds or XP.`,()=>farmSpot(G.ui,...TPOS.well),TOWN_UNLOCK]};
const HELP=[
  {id:'farm',ic:'seed_wheat',t:'Farming',l:()=>[['seed_wheat','Planting','Pick a seed, then drag over empty plots.',u=>u.openSeeds()],['can','Watering','Drag over dry crops.'],['scythe','Harvest','Drag over ripe crops.'],['season','Seasons','Crops in season grow faster.',u=>u.openSeason(),SEASON_UNLOCK],['d_sprinkler','Sprinkler','Waters the plots around it for you.',u=>u.goBuild('sprinkler'),decoOf('sprinkler').lv],['icComp','Compost Bin','Fill it with crops. It halves the time crops still need.',u=>u.goBuild('compost'),decoOf('compost').lv]]},
  {id:'mats',ic:'iplank',t:'Planks and nails',l:()=>[['iplank','Planks','Chop trees in the woods. Oakley also trades logs for planks.',u=>u.goLumber(),LUM_UNLOCK],['inails','Nails from Hazel','She comes by every day and pays in nails.',G.st.carp&&G.st.carp.req?u=>u.openCarp():null,CARP_UNLOCK],['forge','Nails from Greta','She forges a few each day for gold.',u=>u.openSmith('nails'),SMITH_UNLOCK],['icBuild','Upgrades','Each plank and nail works only once. Choose what comes first.']]},
  {id:'goods',ic:'item_bread',t:'Goods'},
  {id:'orders',ic:'heartBig',t:'Orders',l:()=>[['item_wheat','Villager orders','They pay gold and XP, and make a friend.'],['icX','Declining','It costs nothing. Someone else comes by soon.'],['heartBig','Friends','Good friends send you gifts.',u=>u.openFriends(),FR_UNLOCK],['icBoard','Quest board','New small quests every day.',u=>u.openQuests(),QUEST_UNLOCK]]},
  {id:'gold',ic:'coin',t:'Gold and tokens',l:()=>[['coin','Gold','Sell at the shipping bin, or fill orders.',u=>u.openBin()],['star','XP','Harvests, orders and quests bring the next level.'],['token','Fishy Tokens','Gus pays them for fish. They buy rods and boosts.',null,FISH_UNLOCK],['icCrate','Drive tokens','From the weekly Harvest Drive, once the Grange Hall is whole.'],wellRow()]},
  {id:'town',ic:'icMayorH',t:'Town',lv:TOWN_UNLOCK,l:()=>[wellRow(),['item_comm','Mabel','Sells seeds, and pays more for one good a day.',u=>u.openMarket()],['icHall','Grange Hall','Give gold and goods to restore it, room by room.',G.st.hall?u=>u.openHall():null],['icFest','Festivals','At the end of every season. Give crops, win prizes.',festOn()?u=>u.openFest():null]]},
  {id:'pond',ic:'hudFish',t:'Pond',lv:FISH_UNLOCK,l:()=>[['hudFish','Fishing','Each cast takes energy. It fills up again by itself.',u=>u.goFishing()],['token','Gus','Trades your fish for Fishy Tokens.'],['barMap','New waters','Catch every kind of fish here and the next water opens.']]},
  {id:'woods',ic:'hudAxe',t:'Woods',lv:LUM_UNLOCK,l:()=>[['hudAxe','Chopping','Trees give logs, and now and then a plank.',u=>u.goLumber()],['iplank','Oakley','Trades your logs for planks, and sells better axes.'],['item_truffle','Truffle pig','Sniffs out truffles in the woods.',null,PIG_UNLOCK]]},
  {id:'mine',ic:'hudPick',t:'Mine',lv:MINE_UNLOCK,l:()=>[['hudPick','Mining','Rocks hold stone, ore and rare gems.',u=>u.goMine()],['gem_ruby','Jewelry','Opal makes it from ore and gems. It helps your farm.',null,JEWEL_UNLOCK]]},
  {id:'pets',ic:'icPaw',t:'Pets',lv:PET_UNLOCK,l:()=>[['icPaw','Your pet','It helps your farm in small ways.',u=>petSt().has?u.openPet():u.openPetAdopt()],['icPaw','Treasure','It digs up one a day, close to its bed.'],['hudFish','Pet levels','They take rare finds from fishing.']]},
  {id:'museum',ic:'bld_museum',t:'Museum',lv:decoOf('museum').lv,l:()=>[['bld_museum','Trophies','Each one you place adds gold to every order.',hasMuseum()?u=>u.openMuseum(undefined,'tro'):u=>u.goBuild('museum')],['bld_museum','Study','Costs gold and time, and helps the farm for good.',hasMuseum()?u=>u.openStudy():null],['wing_pantry','Wings','Give one of each thing to fill a wing.',hasMuseum()?u=>u.openWings():null,WINGS[0].lv]]},
  {id:'build',ic:'icBuild',t:'Buildings',lv:MILL_UNLOCK,l:()=>[['recBook','The Book','Collect from every building and start them again.',u=>u.enterBook()],['icBuild','Build mode','Opens from the Book. Hold a piece to move it.',u=>{u.decoTab='bld';u.enterDeco()}],['item_wheat','Animals','Hens and cows eat wheat.',null,COOP_UNLOCK],['b_mill','Upgrades','The hammer in a building makes it better.']]}];
Object.assign(UI.prototype,{
  /* ---- the button ---- */
  goalBuild(){const u=v=>this.u(v),w=u(32),h=u(5),b=this.goalBtn=this.button(u(34),u(90),u(44),u(44),{icon:'star',style:'btn',onTap:()=>this.openGoals()}).setDepth(19).setVisible(false);b.icon.y=-u(3);
    this.goalPic=null;this.goalKey='';this.goalFill=this.add.rectangle(-w/2+u(1),u(15),1,h-u(2),0x6fd36a).setOrigin(0,.5);this.goalDot=this.img(u(17),-u(16),'dot',.6).setVisible(false);b.add([this.add.rectangle(0,u(15),w,h,0x3a2620),this.goalFill,this.goalDot]);
    this.time.addEvent({delay:500,loop:true,callback:()=>this.goalLook()});this.goalLook()},
  goalLook(){const b=this.goalBtn,st=G.st;if(!b||!b.scene||!st)return;const on=st.tut>=99&&!G.deco&&!this.book&&!this.pic;b.setVisible(on);if(!on||this.modal&&this.goalKey)return;
    const g=goalNext(),[v,n]=g?goalPart(g):[0,1],key=g?g.ic+homeTier():'star';if(key!==this.goalKey){this.goalKey=key;if(this.goalPic)this.goalPic.destroy();b.icon.setVisible(false);this.goalPic=this.goalIc(0,-this.u(4),g?g.ic:'star',36);b.addAt(this.goalPic,1)}
    const f=Math.min(1,v/n);this.goalFill.setVisible(f>.01).width=(this.u(32)-this.u(2))*f;this.goalDot.setVisible(!!g&&!!g.ready)},
  /* a goal's picture at the standard icon size; the house shows what it will become */
  goalIc(x,y,k,px=44){const u=v=>this.u(v);if(k==='house'){const o=this.add.image(x,y,'farmhouse23',Math.min(HOME_TIERS.length-1,homeTier()+1));return o.setScale(u(px)/o.width)}if(k==='season')k=seasonIc();const o=this.img(x,y,k,1),m=u(Math.min(34,px));if(k==='d_plot'||o.displayWidth>u(40)||o.displayHeight>u(40))o.setScale(o.scaleX*m/Math.max(o.displayWidth,o.displayHeight));return o},
  /* ---- the panel ---- */
  openGoals(tab='now',at){gEv('goals',this);const u=v=>this.u(v);let L=null;const re=(k,p)=>{this.closeModal(true);this.still(()=>this.openGoals(k,p))};
    this.openPanel({title:'Goals',icon:'star',bodyH:u(470),body:(c,b)=>{const y0=b.y0+u(66);L=this[{now:'goalNow',later:'goalLater',help:'helpTiles'}[tab]](c,b,y0);if(at&&L)L.to(at);this.tabRow(c,b,b.y0+u(34),[['now','Now'],['later','Later'],['help','Help']],tab,k=>re(k))}})},
  /* the way to a goal: the menu that already does it; null = no button */
  goalGo(g){const F=G.farm;return{level:()=>G.st.order&&F.vil&&F.vil.ready?()=>this.onVillagerTap():G.st.plots.some(p=>plotMode(p)==='dibber')?()=>this.openSeeds():null,home:()=>()=>this.openHome(),hall:()=>()=>this.openHall(),drive:()=>()=>this.openHall(),lm:()=>()=>this.openLandmark(),quest:()=>()=>this.openQuests(),fest:()=>()=>this.openFest(),plots:()=>()=>this.onSignTap(G.st.exp),
    build:()=>()=>this.goBuild(g.k),up:()=>()=>g.o?this.openWsUp(g.o):this.goBuild(g.k),water:()=>()=>this.goFishing(),/* the signs show what is for sale: the view goes to one */land:()=>()=>{const s=Object.values(F.landSigns||{})[0];if(s&&s.scene)farmSpot(this,s.x,s.y)},study:()=>()=>this.openStudy(),trophies:()=>()=>this.openMuseum(undefined,'tro'),wings:()=>()=>this.openWings(),rib:()=>()=>this.openRibbon()}[g.id]()},
  /* small pictures with a tick, have/need, or the level a thing opens at; as many lines as they take */
  needChips(x0,w,needs){const u=v=>this.u(v),H=u(26),out=[],num=n=>n>=1000?(Math.floor(n/100)/10)+'k':String(n);let x=0,y=0;
    needs.forEach(n=>{const ok=needOk(n),c=this.add.container(0,0),ic=this.goalIc(0,0,n.ic);ic.setScale(ic.scaleX*u(20)/Math.max(ic.displayWidth,ic.displayHeight));ic.x=u(10);c.add(ic);let W=u(24);
      if(ok&&!n.also){const k=this.img(0,0,'recOk',.28);k.setScale(k.scaleX*u(14)/k.displayWidth);k.x=W+u(7);c.add(k);W+=u(14)}
      else{const t=this.ntxt(W,0,n.lv?'Lv '+n.lv:num(Math.min(n.v,n.n))+'/'+num(n.n),14,n.lv?'#77634e':n.also&&ok?'#8a5a0c':'#9b432f',{ox:0});if(n.lv)ic.setAlpha(.5);c.add(t);W+=t.width}
      if(x&&x+W>w){x=0;y+=H}c.x=x0+x;c.y=y;x+=W+u(11);out.push(c)});return{out,h:y+H}},
  goalNow(c,b,y0){const u=v=>this.u(v),N='#493126',B='#77634e',GR='#3d6b32',GH=u(44),x0=-b.w/2+u(12),x1=b.w/2-u(20),W=x1-x0,G_=u(6),tx=x0+u(56),mw=W-u(56)-u(92),rows=goalList(),M=rows.map(g=>{const ch=g.needs?this.needChips(tx,mw,g.needs):null;return{g,ch,h:Math.max(u(66),u(38)+(ch?ch.h:0)+u(4))}}),L=this.panelList(c,b,y0,b.y1-u(8),M.reduce((a,m)=>a+m.h+G_,-G_));let y=0;
    if(!rows.length)c.add(this.txt(0,(y0+b.y1)/2,'All goals reached!',16,B));
    M.forEach(({g,ch,h},i)=>{const cy=y+h/2,go=this.goalGo(g);L.add([this.slice((x0+x1)/2,cy,W,h,i?'card2':'card2Sel'),this.goalIc(x0+u(30),cy,g.ic),this.fitW(this.ntxt(tx,y+u(19),g.t,16,N,{ox:0}),mw)]);
      if(ch)ch.out.forEach(o=>{o.y+=y+u(46);L.add(o)});
      else if(g.wait>0||g.ready&&g.p[1]===1)L.add(this.ntxt(tx,y+u(44),g.ready?'Ready!':'Ready in '+fmtT(g.wait),14,g.ready?GR:B,{ox:0}));
      else{const[v,n,w='']=g.p,t=this.ntxt(0,y+u(44),`${v} of ${n}${w?' '+w:''}`,14,B,{ox:0}),/* a long line takes room from the bar, not from its own size */pw=Math.max(u(24),Math.min(u(56),mw-u(7)-t.width));L.add(this.slice(tx+pw/2,y+u(45),pw,u(14),'strip2'));if(v>0)L.add(this.add.rectangle(tx+u(3),y+u(45),Math.max(1,(pw-u(6))*Math.min(1,v/n)),u(6),0x74a958).setOrigin(0,.5));t.x=tx+pw+u(7);L.add(this.fitW(t,mw-pw-u(7)))}
      if(go)L.add(this.button(x1-u(8)-u(38),cy,u(76),GH,{label:'Go',size:16,style:g.ready?'btnP':'btnN',color:g.ready?'#193d21':N,onTap:()=>{if(this.modal===c)this.goSrc(go)}}));y+=h+G_});L.refresh();return L},
  goalLater(c,b,y0){const u=v=>this.u(v),N='#493126',B='#77634e',x0=-b.w/2+u(12),x1=b.w/2-u(20),W=x1-x0,G_=u(6),lx=x0+u(54),cw=(x1-lx-u(4))/3,big=goalBig(),BH=u(50);
    /* one thing at a level: picture and name side by side. More: tiles; a name that does not fit goes on two lines, never smaller */
    const name=(x,y,s,w,ox)=>{const t=this.ntxt(x,y,s,14,N,{ox});if(t.width<=w||/\d/.test(s))return t;t.destroy();const q=this.txt(x,y,s,14,N,{wrap:w});return q};
    const M=goalLevels(5).map(([l,its])=>{if(its.length===1)return{l,its,h:BH};const T=its.map(([,s])=>{const t=name(0,0,s,cw-u(4),.5);t.hh=Math.max(t.height,u(18));return t}),rh=[];for(let i=0;i<its.length;i+=3)rh.push(u(38)+Math.max(...T.slice(i,i+3).map(t=>t.hh))+u(4));return{l,its,T,rh,h:rh.reduce((a,v)=>a+v,0)+u(6)}}),
      L=this.panelList(c,b,y0,b.y1-u(8),M.reduce((a,m)=>a+m.h+G_,0)+u(26)+big.length*(BH+G_)-G_);let y=0;
    M.forEach(({l,its,T,rh,h})=>{const cy=y+h/2;L.add([this.slice((x0+x1)/2,cy,W,h,'card2'),this.img(x0+u(27),cy-u(8),'lock',.38),this.ntxt(x0+u(27),cy+u(14),'Lv '+l,14,N)]);
      if(!T)L.add([this.goalIc(lx+u(20),cy,its[0][0]),name(lx+u(44),cy,its[0][1],x1-lx-u(50),0)]);
      else{let ty=y+u(3);rh.forEach((r,j)=>{its.slice(j*3,j*3+3).forEach(([ic],k)=>{const cx=lx+cw*(k+.5),t=T[j*3+k];t.x=cx;t.y=ty+u(38)+t.hh/2;L.add([this.goalIc(cx,ty+u(20),ic),t])});ty+=r})}y+=h+G_});
    L.add(this.txt(x0,y+u(10),'Big projects',14,B,{ox:0}));y+=u(26);
    big.forEach(([ic,t,s,ok])=>{const cy=y+BH/2;L.add([this.slice((x0+x1)/2,cy,W,BH,'card2'),this.goalIc(x0+u(30),cy,ic),this.ntxt(x0+u(58),cy,t,16,N,{ox:0}),ok?this.img(x1-u(26),cy,'recOk',1):this.ntxt(x1-u(12),cy,s,14,B,{ox:1})]);y+=BH+G_});L.refresh();return L},
  helpTiles(c,b,y0){const u=v=>this.u(v),N='#493126',g=u(7),cw=(b.w-u(32)-g*2)/3,ch=u(88),L=this.panelList(c,b,y0,b.y1-u(8),Math.ceil(HELP.length/3)*(ch+g)-g);
    HELP.forEach((h,i)=>{const lk=h.lv>G.st.level,q=this.button(-b.w/2+u(12)+cw/2+(i%3)*(cw+g),ch/2+Math.floor(i/3)*(ch+g),cw,ch,{style:'card2',onTap:()=>{if(this.modal!==c)return;const p=L.pos();this.closeModal(true);this.still(()=>this.openHelp(h.id,p))}});
      q.add([this.goalIc(0,-u(lk?22:18),h.ic),this.txt(0,u(lk?12:22),h.t,14,N,{wrap:cw-u(8)})]);if(lk)q.add(this.ntxt(0,u(30),'Lv '+h.lv,14,'#77634e'));L.add(q)});L.refresh();return L},
  /* one topic; closing it goes back to the tiles */
  openHelp(id,back=0){const h=HELP.find(x=>x.id===id);if(!h)return;const u=v=>this.u(v),N='#493126',B='#77634e',st=G.st,close=()=>{this.closeModal(true);this.still(()=>this.openGoals('help',back))};
    if(!h.l){/* every item, with the "where from" of the Inventory */const ks=[...Object.keys(CROPS),...Object.keys(GOODS),'plank','nail'],R=this.itemGrid(ks.map(k=>[k==='plank'?'iplank':k==='nail'?'inails':'item_'+k,'',k]));
      this.openPanel({title:h.t,icon:h.ic,bodyH:u(470),onClose:close,body:(c,b)=>{const L=this.panelList(c,b,b.y0+u(12),b.y1-u(8),R.h);R.draw(L,r=>this.openInfo(r[2]));L.refresh()}});return}
    const G_=u(6),GH=u(44),pw=Math.min(this.W-u(16),u(380)),x0=-pw/2+u(12),x1=pw/2-u(20),tx=x0+u(56),M=h.l().map(([ic,t,s,go,lv])=>{/* nothing leads to a place that is not open yet */lv=Math.max(lv||0,h.lv||0);const lk=lv>st.level,mw=x1-tx-(lk?u(100):go?u(84):u(10)),q=this.txt(0,0,s,14,B,{ox:0,align:'left',wrap:mw});return{ic,t,go,lv,lk,mw,q,h:Math.max(u(66),q.height+u(44))}}),H=M.reduce((a,m)=>a+m.h+G_,-G_);
    this.openPanel({title:h.t,icon:h.ic,bodyH:H+u(24),onClose:close,body:(c,b)=>{const L=this.panelList(c,b,b.y0+u(12),b.y1-u(8),H);let y=0;
      M.forEach(m=>{const cy=y+m.h/2;m.q.x=tx;m.q.y=y+u(32)+m.q.height/2;L.add([this.slice((x0+x1)/2,cy,x1-x0,m.h,'card2'),this.goalIc(x0+u(30),cy,m.ic),this.fitW(this.ntxt(tx,y+u(19),m.t,16,N,{ox:0}),m.mw),m.q]);
        if(m.lk)L.add(this.lvTag(x1-u(12),cy,m.lv));else if(m.go)L.add(this.button(x1-u(8)-u(34),cy,u(68),GH,{label:'Go',size:16,style:'btnN',color:N,onTap:()=>{if(this.modal===c)this.goSrc(()=>m.go(this))}}));y+=m.h+G_});L.refresh()}})},
  /* ---- Welcome back: what finished while away, and what can be done now (04c_goals.js: recapView, recapGoods) ----
     Only "Let's go!" and the Go buttons close it. Collect all is the Book's own collect rule */
  showRecap(r){if(!r||this.modal)return;const u=v=>this.u(v),N='#493126',B='#77634e',st=G.st,D=recapGoods(),g=u(6),RH=u(56),GH=u(44),CH=u(58),EH=u(44),cols=5,todo=r.todo,P=Math.min(this.W-u(16),u(380)),W=P-u(32),cw=(W-g*(cols-1))/cols,nr=Math.ceil(D.list.length/cols),
      en=r.energy?[['hudFish',FISH_UNLOCK,()=>fishSta()/fishMax()],['hudAxe',LUM_UNLOCK,()=>lumEn()/EN_MAX],['hudPick',MINE_UNLOCK,()=>mineEn()/menMax()]].filter(e=>e[1]<=st.level):[],
      H=(D.n?nr*(CH+g)+GH+g*2:0)+(en.length?EH+g:0)+todo.length*(RH+g)-g,done=()=>{this.closeModal();this.time.delayedCall(400,()=>{if(!this.modal)this.checkLevel()})};
    const c0=this.openPanel({title:'Welcome back!',icon:'icMayorH',lock:true,keep:true,bodyH:H+u(24),footH:u(64),foot:(c,b)=>c.add(this.button(0,(b.y0+b.y1)/2,b.w-u(24),GH,/* the strong button is the one that does something: Collect all, else the first Go */{label:D.n||todo.length?'Close':"Let's go!",size:16,style:D.n||todo.length?'btnN':'btnP',color:D.n||todo.length?N:'#193d21',onTap:done})),
      body:(c,b)=>{const x0=-b.w/2+u(12),x1=x0+W,mx=(x0+x1)/2,L=this.panelList(c,b,b.y0+u(12),b.y1-u(8),H);let y=0;
        if(D.n){D.list.forEach(([k,n],i)=>{const j=Math.floor(i/cols),m=Math.min(cols,D.list.length-j*cols),x=mx+(i%cols-(m-1)/2)*(cw+g),cy=y+CH/2+j*(CH+g);L.add([this.slice(x,cy,cw,CH,'strip2'),this.goalIc(x,cy-u(9),'item_'+k),this.ntxt(x,cy+u(18),String(n),14,N)])});y+=nr*(CH+g);
          const q=this.button(mx,y+GH/2,W,GH,{style:'btnP',pitch:1.1,onTap:()=>{if(this.modal!==c||!this.sameSpot('recap'))return;this.bookCollect(recapGoods().ks,q);this.closeModal(true,true);this.still(()=>this.showRecap(r));}});this.payLab(q,'Collect all','x'+D.n,null,W,'#193d21');L.add(q);y+=GH+g*2}
        if(en.length){const cy=y+EH/2,tx=x0+u(72),sw=(x1-u(8)-tx)/en.length;L.add([this.slice(mx,cy,W,EH,'strip2'),this.txt(x0+u(12),cy,'Energy',14,B,{ox:0})]);en.forEach(([ic,,f],i)=>{const x=tx+sw*i,bw=sw-u(44),bx=x+u(36);L.add([this.goalIc(x+u(16),cy,ic,30),this.add.rectangle(bx,cy,bw,u(8),0x3a2620).setOrigin(0,.5),this.add.rectangle(bx+u(1),cy,Math.max(1,(bw-u(2))*Math.min(1,f())),u(6),0x6fd36a).setOrigin(0,.5)])});y+=EH+g}
        todo.forEach((o,i)=>{const cy=y+RH/2,top=!i&&!D.n,tx=x0+u(60),mw=W-u(60)-u(92);L.add([this.slice(mx,cy,W,RH,'card2'),o.who?this.portrait(x0+u(30),cy,o.who,false,GH):this.goalIc(x0+u(30),cy,o.ic),this.fitW(this.ntxt(tx,o.s?cy-u(11):cy,o.t,16,N,{ox:0}),mw)]);if(o.s)L.add(this.fitW(this.ntxt(tx,cy+u(11),o.s,14,B,{ox:0}),mw));
          L.add(this.button(x1-u(8)-u(38),cy,u(76),GH,{label:'Go',size:16,style:top?'btnP':'btnN',color:top?'#193d21':N,onTap:()=>{if(this.modal===c)this.goSrc(this.recapGo(o))}}));y+=RH+g});L.refresh()}});
    c0.add(this.ntxt(P/2-u(14),-c0.mh/2+u(HDR_H/2),'Away '+fmtT(r.away),14,'#e9cfa0',{ox:1}))},
  recapGo(o){const F=G.farm,st=G.st,go=id=>{const g=goalOf(id),f=g&&this.goalGo(g);return f||(()=>{})};
    if(o.id==='ripe')return()=>{const L=st.plots.filter(p=>plotStage(p)===3);if(!L.length)return;const m=k=>L.reduce((a,p)=>a+p[k],0)/L.length;farmSpot(this,(m('c')+.5)*T,(m('r')+.5)*T)};
    if(o.id==='dig')return()=>{const d=digSt();if(d&&!d.done)farmSpot(this,d.x,d.y)};
    /* the villager may still be on the way in */if(o.id==='order')return()=>{let n=0;const f=()=>{if(this.modal||!st.order)return;if(F.vil&&F.vil.ready)this.onVillagerTap();else if(n++<30)this.time.delayedCall(300,f)};f()};
    if(o.id==='next'){const g=goalNext();return g&&this.goalGo(g)||(()=>{})}return go(o.id)}
});
