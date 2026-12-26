/* ================= DASH AND THE MAILBOX ================= */
/* Rob (Dec 23): the gift of a new heart comes as a letter instead of a pop-up. Dash the mail carrier walks in and waits beside the mailbox
   until the last letter is taken, then walks off again. He never pops in or out where the player can see it.
   The mailbox is the red one painted on the farmhouse (Rob, Dec 24): a bubble floats over it while mail waits, and it follows the house.
   He also orders like the other villagers: then he waits at the order stand instead (dashOrd, 09e_own_orders.js).
   What a letter gives is in 04b_rules.js (actOpenLetter; friendGift for the goods from friends at max hearts). This file finds the mailbox, moves Dash, and opens the letters. */
const DASH_SP=52/* pixels a second */,DASH_MAX=26/* tiles: about 8 seconds */,DASH_GRASS=4/* a tile off the road counts as this many on it */,
  /* the painted mailbox in each farmhouse tier's picture (farmhouse23, 160 x 144 frames): middle, top, foot of the post */
  MAILBOX=[[19,113,140],[16,114,143],[15,113,141],[16,113,140],[16,114,139]];
Object.assign(Farm.prototype,{
  /* opening the farm replays no walk: he is already there when a letter waits */
  buildMail(){this.mailGo=false;this.mailRt=0;this.mailCnt=mailN();const was=this.dashWas;this.dashWas=null;this.dashNo=false;this.mailLook();if(!this.mailSpr&&!this.dashOrd())return;if(was)this.dashBack(was.v);else if(this.dashDue())this.dashAt()},
  /* he has an open order; he has something to do here */
  dashOrd(){const o=G.st.order;return!!o&&o.who==='dash'},
  dashDue(){return this.dashOrd()||mailN()>0},
  /* x, foot and top of the mailbox in the world; null while the farmhouse is put away in Build mode */
  mailXY(){if(bAway('home'))return null;const [x,top,foot]=MAILBOX[homeTier()]||MAILBOX[0];return[HOME_X+(x-80)/2,HOME_Y+(foot-125)/2,HOME_Y+(top-125)/2]},
  /* mailSpr = where a finger finds the mailbox, only while mail waits: without a letter a tap there is a tap on the house */
  mailLook(){const p=this.mailXY(),n=p?mailN():0,s=this.mailSpr,off=()=>{if(this.mailBub){this.mailBub.destroy();this.mailBub=null}};
    if(!p){if(s)s.destroy();this.mailSpr=null}
    else if(!s){const z=this.mailSpr=this.add.zone(p[0],p[1]+2,20,22).setOrigin(.5,1).setDepth(HOME_Y+1).setInteractive();
      z.on('pointerdown',q=>{q.__ui=q.downTime;if(G.ui.modal||G.deco)return;this.bldTap('home',()=>this.mailTap())})}
    else if(s.x!==p[0]||s.y!==p[1]+2){/* the next farmhouse tier has it a little further along */s.setPosition(p[0],p[1]+2);off()}
    if(this.mailSpr)this.mailSpr.input.enabled=n>0;if(!n)off();
    else if(!this.mailBub)this.mailBub=this.popBub(p[0],p[2]-BUB_GAP,[this.add.image(0,0,'mailbub48').setScale(.5).setOrigin(.5,1)],()=>this.bldTap('home',()=>this.mailTap()),1,8,14)},
  /* the mailbox or Dash was tapped: he says his line, then the oldest letter opens */
  mailTap(){if(this.mailGo||!mailN())return;const v=this.dash;haptic();Snd.tap(.9);if(!v||v.dir||this.dashOrd()){G.ui.openLetter();return}
    this.mailGo=true;this.dashPose(v,0,1400);G.ui.say('dash',()=>v.scene?{x:v.x,y:v.y-22}:null,'One for you!',1500);G.ui.time.delayedCall(700,()=>{this.mailGo=false;if(!G.ui.modal&&!G.deco&&!G.ui.leaving&&this.sys.isActive())G.ui.openLetter()})},
  mailTick(){this.mailLook();if(!this.mailSpr&&!this.dashOrd())return;const m=mailN(),n=this.dashDue();if(m>this.mailCnt)Snd.mail();this.mailCnt=m;
    const v=this.dash,t=this.time.now,off=()=>{const [c,r]=this.dashTile();return Math.floor(v.x/T)!==c||Math.floor((v.y-1)/T)!==r};
    if(n){if(v&&v.dir>0){const [c,r]=this.dashTile(),h=v.way[0],same=v.way.home&&h.c===c&&h.r===r;/* off the land already and called to another place: no way from there, so he goes and comes in anew */if(same||landIn(Math.floor(v.x/T),Math.floor((v.y-1)/T))){v.dir=-1;v.j=v.i;if(!same)this.dashRoute(v)}}else if(v&&v.bye){v.bye=0;v.rest=0}
      else if(v&&!v.dir&&!v.stuck&&t>this.mailRt&&off()){/* something was put where he stood: he steps aside */this.mailRt=t+2000;this.dashRoute(v)}
      else if((!v||v.stuck)&&t>this.mailRt){this.mailRt=t+2000;if(v)this.dashRoute(v);else{const w=this.dashWay(...this.dashTile());this.dashNo=!w;if(w)this.dashSpawn(w)}}}
    else if(v&&v.dir<0){if(v.way.edge){v.dir=1;v.j=v.i}else this.dashRoute(v,1)}
    else if(v&&!v.dir){if(!v.bye){v.bye=t+1000;this.dashPose(v,1,1000)/* a salute */}else if(t>v.bye&&t>this.mailRt){this.mailRt=t+2000;this.dashRoute(v,1)}}},
  /* the farm comes back into view: whoever was on the way is there, or gone */
  mailAway(){if(this.dash){this.dash.destroy();this.dash=null}if(this.mailSpr?this.dashDue():this.dashOrd())this.dashAt()},
  /* ---- Dash. v.way = the tiles of his walk, [0] beside the mailbox; v.i = the last one he reached, v.j = the next; v.dir -1 coming, 1 leaving, 0 standing.
     way.home = [0] is his tile at the mailbox; way.edge = the last point is off the land; way.from = he came in at the last point. Only at those last two does he fade, and only at the edge is he taken away ---- */
  /* where he waits: in front of the order stand with an order. With mail right of the mailbox, else left of it, in front of it, or the nearest free tile */
  dashTile(){if(this.dashOrd())return this.ownStand().tile;const [c,r]=bCell('home',HOME_X,HOME_Y),ok=(a,b)=>this.fmTile(a,b);return[[c-1,r+1],[c-3,r+1],[c-2,r+2]].find(p=>ok(...p))||nearTile(c-2,r+1,ok,4)||[c-1,r+1]},
  dashMake(x,y){const v=this.dash=this.add.container(x,y).setDepth(y),s=v.spr=this.add.image(0,1,'dash48',0).setScale(.5).setOrigin(.5,1);v.add([this.add.ellipse(0,0,10,3,0x000000,.22),s]);v.dir=v.rest=v.ft=0;v.ready=true;this.tapVisitor(v,()=>{if(this.dashOrd())this.ownTap();else if(mailN())this.mailTap()},[this.tapBox(s,.5,2,0)]);return v},
  dashAt(){const [c,r]=this.dashTile(),v=this.dashMake(this.dashX(c,r),r*T+11);this.dashWait(v)},
  /* the middle of a tile; at the stand, the middle of the stand */
  dashX(c,r){if(this.dashOrd()){const s=this.ownStand();if(s.tile[0]===c&&s.tile[1]===r)return s.x}return c*T+8},
  dashSpawn(way){const e=way[way.length-1],v=this.dashMake(e.x,e.y);v.way=way;v.i=v.j=way.length-1;v.dir=-1;v.setAlpha(0);way.from=true},
  /* the farm was drawn again while he was on it (o = him before that). Beside the mailbox he moves along with the house; anywhere else he keeps his place and his way */
  dashBack(o){if(!o)return;if(!o.dir&&!o.stuck&&this.dashDue()){this.dashAt();return}
    const v=this.dashMake(o.x,o.y);['way','i','j','dir','base','ft','bye','stuck'].forEach(k=>v[k]=o[k]);v.ft=v.ft||0;v.setAlpha(o.alpha);if(!v.dir)return;
    const [c,r]=this.dashTile(),h=v.way[0];if(v.dir<0&&v.way.home&&(h.c!==c||h.r!==r)){v.way.home=false;if(landIn(Math.floor(v.x/T),Math.floor((v.y-1)/T)))this.dashRoute(v)}},
  dashWait(v){v.dir=0;v.stuck=false;v.rest=0;v.setAlpha(1);this.breathe(v.spr)},
  dashPose(v,f,ms){v.spr.setTexture('dashR48',f);v.rest=this.time.now+ms},
  /* the cheapest way from tile c0,r0 to each tile he can walk on: 'c,r' -> {c,r,d cost,n steps,p came from}. The dirt road is cheap, plots and everything solid are out, except the tile on ('c,r') he stands on. max = steps to look */
  dashMap(c0,r0,on,max=1e9){return manyTiles(()=>{const road=(c,r)=>!!this.roadOn&&this.roadOn.has(c*4096+r),free=new Map(),ok=(c,r,k)=>{let f=free.get(k);if(f===undefined)free.set(k,f=this.fmTile(c,r));return f},seen=new Map(),Q=[[{c:c0,r:r0,d:0,n:0,p:null}]];if(on)free.set(on,true);
    for(let d=0;d<Q.length;d++)for(const e of Q[d]||[]){const k=e.c+','+e.r;if(seen.has(k))continue;seen.set(k,e);if(e.n>=max)continue;
      [[1,0],[-1,0],[0,1],[0,-1]].forEach(([a,b])=>{const c=e.c+a,r=e.r+b,q=c+','+r;if(seen.has(q)||!ok(c,r,q))return;const x=d+(road(c,r)?1:DASH_GRASS);(Q[x]=Q[x]||[]).push({c,r,d:x,n:e.n+1,p:e})})}
    return seen})},
  dashChain(e){const L=[];for(;e;e=e.p)L.unshift({c:e.c,r:e.r,x:this.dashX(e.c,e.r),y:e.r*T+11});return L},
  /* from tile c,r to the edge of the player's land and in between the trees. null = no way out: he then comes and goes only while the farm is off screen (mailAway).
     Too long: only the first stretch of it; leave: all of it, however long */
  dashWay(c,r,leave){const D=[[-1,0],[1,0],[0,1],[0,-1]],out=e=>D.find(([a,b])=>!landIn(e.c+a,e.r+b)),L=[...this.dashMap(c,r).values()].filter(e=>e.n),
      low=(l,f)=>l.reduce((a,b)=>!a||f(b)<f(a)?b:a,null),E=L.filter(out),near=low(leave?E:E.filter(e=>e.n<=DASH_MAX),e=>e.d);const e=near||low(E,e=>e.d);if(!e)return null;
    let w=this.dashChain(e);if(!near)w=w.slice(0,DASH_MAX+1);w.edge=!!near;if(near){const [a,b]=out(e),q=w[w.length-1];w.push({x:q.x+a*T*2,y:q.y+b*T*2})}const h=this.dashTile();w.home=c===h[0]&&r===h[1];return w},
  /* a new way from where he is now: to the mailbox, or off the farm */
  dashRoute(v,leave){const c=Math.floor(v.x/T),r=Math.floor((v.y-1)/T);v.stuck=false;
    if(leave){const w=this.dashWay(c,r,true);if(w){v.way=w;v.i=0;v.j=1;v.dir=1;this.tweens.killTweensOf(v.spr);v.spr.setScale(.5);return}}
    else{const e=this.dashMap(...this.dashTile(),c+','+r).get(c+','+r);if(e){const w=v.way=this.dashChain(e);w.home=true;v.i=w.length-1;v.j=Math.max(0,v.i-1);v.dir=-1;return}}
    this.dashWait(v);v.stuck=true},
  dashStep(dt){const v=this.dash;if(!v||!v.scene)return;const s=v.spr,t=this.time.now;dt=Math.min(dt,60);
    if(!v.dir){if(v.bye||t<v.rest)return;/* he waits with a letter in his hand, and now and then shuffles his feet */if(s.texture.key==='dash48'){const f=v.shuf===undefined?4:Math.floor((t-v.shuf)/150);if(f<4)s.setFrame([1,0,2,0][f]);else if(this.dashOrd()){/* no letter to hold up */s.setFrame(0);v.shuf=t+2600+Math.random()*2600}else{v.shuf=undefined;this.dashPose(v,0,2600+Math.random()*2600)}}else{s.setTexture('dash48',0);v.shuf=t+500}return}
    let d=DASH_SP*dt/1000;const x0=v.x,y0=v.y;
    while(d>0&&v.dir){const p=v.way[v.j],q=Math.hypot(p.x-v.x,p.y-v.y);if(q>d){v.x+=(p.x-v.x)/q*d;v.y+=(p.y-v.y)/q*d;break}d-=q;v.setPosition(p.x,p.y);v.i=v.j;if(!this.dashNext(v))return}
    if(!v.dir)return;const dx=v.x-x0,dy=v.y-y0;if(dx||dy)v.base=Math.abs(dx)>=Math.abs(dy)?(dx>0?6:3):dy<0?9:0;v.ft+=dt;v.setDepth(v.y);s.setTexture('dash48',(v.base||0)+[1,0,2,0][Math.floor(v.ft/150)%4]);
    const e=v.way[v.way.length-1];v.setAlpha(!(v.way.edge||v.way.from)||v.way.length<2?1:Math.min(1,Math.hypot(v.x-e.x,v.y-e.y)/T))},
  /* he reached a tile: the next one, or the end. false = he is gone */
  dashNext(v){const j=v.i+v.dir,p=v.way[j];if(j<0){if(!v.way.home){this.dashRoute(v);return true}this.dashWait(v);this.dashPose(v,this.dashOrd()?1:2,900)/* a salute, or a small bow with the letter */;return true}
    if(!p){if(!v.way.edge){this.dashRoute(v,1);return true}v.destroy();this.dash=null;return false}
    if(j&&p.c!==undefined&&!this.fmTile(p.c,p.r)){this.dashRoute(v,v.dir>0);return true}v.j=j;return true}
});
Object.assign(UI.prototype,{
  /* the oldest letter: who wrote it, their line, the gift. Take hands it over and shows the next one; closing keeps the rest in the mailbox. */
  openLetter(){const st=G.st,m=(st.mail||[])[0];if(!m)return;const u=v=>this.u(v),V=vill(m.who),g=letterGift(m),N='#493126',GH=u(44),PW=u(76),pw=Math.min(this.W-u(16),u(380)),
      line=(V.q||[]).length?'"'+g.t+'"':g.t/* someone who doesn't talk: what lies in the envelope */,sayT=()=>this.txt(0,0,line,16,N,{ox:0,align:'left',wrap:pw-u(24)-PW-u(34)}),t0=sayT(),qh=Math.max(PW+u(16),t0.height+u(20));t0.destroy();
    const P=[g.recipe&&['recipeCard',RECIPES[g.recipe].name],g.gold&&['coin','+'+g.gold],g.xp&&['star',`+${g.xp} XP`]].concat(Object.entries(g.seeds||{}).map(([k,n])=>['seed_'+k,'+'+n]),Object.entries(g.items||{}).map(([k,n])=>['item_'+k,'+'+n])).filter(Boolean);
    const lv=()=>this.time.delayedCall(900,()=>{if(!this.modal)this.checkLevel()});let c0=null;const shown=this.time.now;
    c0=this.openPanel({title:V.name,icon:'icLetter',bodyH:u(12)+qh+u(8)+GH+u(12),footH:u(20)+GH,onClose:()=>{this.closeModal();lv()/* a letter taken before this one may have brought a level */},
      body:(c,b)=>{const x0=-b.w/2+u(12),W=b.w-u(24),G_=u(6),y=b.y0+u(12)+qh/2,t=sayT();t.setPosition(x0+PW+u(20),y);c.add([this.slice(0,y,W,qh,'strip2'),this.portrait(x0+u(8)+PW/2,y,m.who,1,PW),t]);
        const gy=b.y0+u(12)+qh+u(8)+GH/2,bw=(W-G_*(P.length-1))/P.length;P.forEach(([k,s],i)=>{const cx=x0+bw/2+i*(bw+G_),ic=this.img(0,gy,k,1),n=this.ntxt(0,gy,s,16,'#38642e',{ox:0}),w=ic.displayWidth+u(7)+n.width;ic.x=cx-w/2+ic.displayWidth/2;n.x=ic.x+ic.displayWidth/2+u(7);c.add([this.slice(cx,gy,bw,GH,'strip2'),ic,n])})},
      foot:(c,b)=>{const q=this.button(0,b.y0+u(10)+GH/2,b.w-u(24),GH,{label:'Take',size:16,style:'btnP',color:'#193d21',pitch:1.2,onTap:()=>{if(this.modal!==c0||this.time.now-shown<500)return;/* quick taps never take a letter nobody has read yet */const r=actOpenLetter();if(!r.ok)return;save();const p=q.getWorldTransformMatrix();this.tapGuard();this.closeModal(true);Snd.heartUp();haptic(15);achCheck();this.refreshHud();
          if(g.gold)this.flyCoins(g.gold,p.tx,p.ty);if(g.xp)this.flyStars(p.tx,p.ty);Object.keys(g.items||{}).forEach(k=>this.flyItem(k,p.tx,p.ty));if(mailN())this.openLetter();else lv()}});c.add(q)}});
    if(!c0)return;if(!gIs('mail'))gStart('mail');gEv('mail',this)}
});
