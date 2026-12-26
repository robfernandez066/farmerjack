/* ================= PALETTE + PIXEL CANVAS ================= */
const PAL={k:'#3d2b2e',g1:'#7cb65a',g2:'#68a24c',g3:'#94c96a',g4:'#548f43',g5:'#4a7f3b',
 s1:'#9a6644',s2:'#7a4b30',s3:'#b47d55',s4:'#5c3622',sw1:'#6b4430',sw2:'#523222',sw3:'#80553f',sw4:'#3e2418',
 w1:'#c98f55',w2:'#a2693a',w3:'#e5b580',w4:'#7d4f2b',m1:'#b9c3cc',m2:'#8794a0',m3:'#eef3f6',
 wh1:'#f2cf5b',wh2:'#d9a13a',wh3:'#fff2a8',c1:'#f08a2c',c2:'#c45f1a',c3:'#ffb366',
 lf:'#66b847',lf2:'#3f8a35',lf3:'#9fe070',lfo:'#2c5a2a',
 wa1:'#5fa8d8',wa2:'#3f7fb8',wa3:'#b6e3f7',wa4:'#326a9e',
 cr:'#f6e7c8',cr2:'#e2cb9c',cr3:'#fffaf0',red:'#d9534f',red2:'#a83a3a',pink:'#f29bb0',
 go:'#f5c542',go2:'#d4972b',go3:'#fff3a6',sk:'#f1c09a',sk2:'#d39a76',wt:'#ffffff',gr:'#9aa3a8',gr2:'#6f787d',
 teal:'#4fa3a5',teal2:'#367a7c',teal3:'#8fd6d2',path:'#d6b47e',path2:'#bf9762',path3:'#e6c999',sand:'#e8d6a2'};
const hexrgb=h=>{const n=parseInt(h.slice(1),16);return[(n>>16)&255,(n>>8)&255,n&255]};
function rng(seed){return()=>{seed|=0;seed=seed+0x6D2B79F5|0;let t=Math.imul(seed^seed>>>15,1|seed);t=t+Math.imul(t^t>>>7,61|t)^t;return((t^t>>>14)>>>0)/4294967296}}
class PG{
  constructor(w,h){this.w=w;this.h=h;this.d=new Array(w*h).fill(null)}
  set(x,y,c){x=Math.round(x);y=Math.round(y);if(x>=0&&y>=0&&x<this.w&&y<this.h)this.d[y*this.w+x]=c==null?null:(PAL[c]||c);return this}
  get(x,y){return(x>=0&&y>=0&&x<this.w&&y<this.h)?this.d[y*this.w+x]:null}
  rect(x,y,w,h,c){for(let j=y;j<y+h;j++)for(let i=x;i<x+w;i++)this.set(i,j,c);return this}
  line(x0,y0,x1,y1,c){x0=Math.round(x0);y0=Math.round(y0);x1=Math.round(x1);y1=Math.round(y1);const dx=Math.abs(x1-x0),dy=-Math.abs(y1-y0),sx=x0<x1?1:-1,sy=y0<y1?1:-1;let e=dx+dy;for(;;){this.set(x0,y0,c);if(x0===x1&&y0===y1)break;const e2=2*e;if(e2>=dy){e+=dy;x0+=sx}if(e2<=dx){e+=dx;y0+=sy}}return this}
  ell(cx,cy,rx,ry,c){for(let y=Math.floor(cy-ry-1);y<=Math.ceil(cy+ry+1);y++)for(let x=Math.floor(cx-rx-1);x<=Math.ceil(cx+rx+1);x++){const dx=(x-cx)/(rx+.5),dy=(y-cy)/(ry+.5);if(dx*dx+dy*dy<=1)this.set(x,y,c)}return this}
  map(rows,pal,ox=0,oy=0){rows.forEach((r,j)=>[...r].forEach((ch,i)=>{if(pal[ch])this.set(ox+i,oy+j,pal[ch])}));return this}
  outline(c='k'){const col=PAL[c]||c,src=this.d.slice(),W=this.w,H=this.h,n=(i,j)=>i>=0&&j>=0&&i<W&&j<H&&src[j*W+i];for(let y=0;y<H;y++)for(let x=0;x<W;x++){if(src[y*W+x])continue;if(n(x-1,y)||n(x+1,y)||n(x,y-1)||n(x,y+1))this.d[y*W+x]=col}return this}
  tex(sc,key){if(sc.textures.exists(key))sc.textures.remove(key);const t=sc.textures.createCanvas(key,this.w,this.h),ctx=t.getContext(),id=ctx.createImageData(this.w,this.h),cache={};this.d.forEach((c,i)=>{if(!c)return;const v=cache[c]||(cache[c]=hexrgb(c));id.data[i*4]=v[0];id.data[i*4+1]=v[1];id.data[i*4+2]=v[2];id.data[i*4+3]=255});ctx.putImageData(id,0,0);t.refresh();return this}
}

/* ================= ART (procedural pixel art, placeholder for Blender renders) ================= */
/* How far a finger may slip and still count as a tap or a hold. Pointer positions are in canvas pixels, 2 or 3 to one screen pixel on phones, so a plain number would ask for a steadier hand there. */
const slip=n=>n*Math.max(1,G.dpr||1);
/* Rob (Dec 16): taps on buildings, villagers, the bin etc. fired the moment a finger touched them, so starting a camera drag on one opened it.
   On the farm, an object's pointerdown handler now runs on release, only if the finger stayed put (< 12px, < 700ms). Press-and-hold handlers (holdArm) keep their own timing. */
const TAP_SCENES=new Set(['farm']);
{const _on=Phaser.GameObjects.GameObject.prototype.on;Phaser.GameObjects.GameObject.prototype.on=function(ev,fn,ctx){
  if(ev==='pointerdown'&&typeof fn==='function'&&this.scene&&this.scene.sys&&TAP_SCENES.has(this.scene.sys.settings.key)&&!/holdArm/.test(fn.toString())){const self=this;
    _on.call(this,'pointerdown',p=>{self.__tp={x:p.x,y:p.y,t:performance.now(),id:p.id}});
    return _on.call(this,'pointerup',p=>{const d=self.__tp;self.__tp=null;if(!d||d.id!==p.id||Math.hypot(p.x-d.x,p.y-d.y)>slip(12)||performance.now()-d.t>700)return;const S=self.scene;if(S&&S.panMoved&&S.panMoved>slip(12))return;fn.call(ctx||self,p)})}
  return _on.apply(this,arguments)}}
const DECOR=[];
/* trees, rocks and fences cleared since the farm was planned (a building was put on them) leave the farm at once */
function dropCleared(){const cl=new Set((G.st&&G.st.cleared)||[]);for(let i=DECOR.length-1;i>=0;i--)if(cl.has(DECOR[i].id))DECOR.splice(i,1)}
/* Where a tree, bush, rock, stump or fence piece stands on tile c,r. st.moved = {id: [c, r]} for the ones the player moved; the id keeps the first spot. */
const natXY=(d,c,r)=>[c*T+8,r*T+(d.k==='fence'?11:14)];
function natMoved(){const m=(G.st&&G.st.moved)||{};DECOR.forEach(d=>{const p=m[d.id];if(p)[d.x,d.y]=natXY(d,...p)})}
/* The light scatter of trees, bushes and rocks on parcels of new land (LAND), always the same per parcel. It joins the farm's scenery when the parcel is bought. */
function planLand(ids){LAND.forEach((p,i)=>{if(!ids.includes(p.id))return;const R=rng(101+i),W=p.c1-p.c0-1,H=p.r1-p.r0-2,used=new Set();
    for(let n=Math.round(W*H/9);n>0;n--){const c=p.c0+1+Math.floor(R()*W),r=p.r0+2+Math.floor(R()*H),q=R(),dx=Math.floor(R()*5-2);let near=false;for(let a=-1;a<2;a++)for(let b=-1;b<2;b++)if(used.has((c+a)+','+(r+b)))near=true;if(near)continue;used.add(c+','+r);
      const k=q<.45?'tree'+(q<.22?0:1):q<.7?'bush':q<.9?'rock':'stump',d={k,x:c*T+8+dx,y:r*T+14};d.id=k+'@'+d.x+','+d.y;DECOR.push(d)}});natMoved();dropCleared()}
function planDecor(){
  const R=rng(7);
  const blocked=(c,r)=>(c>=13&&c<=24&&r>=15&&r<=23)||(r>=21&&r<=23)||(c>=8&&c<=16&&r>=8&&r<=15)||(c>=11&&c<=13&&r>=14&&r<=22)||(c>=20&&c<=31&&r>=24&&r<=32);
  const used=new Set();
  for(let i=0;i<260;i++){const c=1+Math.floor(R()*34),r=2+Math.floor(R()*37);const k=c+','+r;if(used.has(k)||blocked(c,r))continue;
    const near=[[0,0],[1,0],[-1,0],[0,1],[0,-1]].some(([a,b])=>used.has((c+a)+','+(r+b)));if(near)continue;used.add(k);
    const dist=Math.hypot(c-18.5,r-19);const roll=R();
    let kind=dist<7?(roll<.5?'bush':roll<.75?'rock':'stump'):(roll<.62?'tree'+(R()<.5?0:1):roll<.82?'bush':roll<.92?'rock':'stump');
    DECOR.push({k:kind,x:c*T+8+Math.floor(R()*5-2),y:r*T+14})}
  for(let i=DECOR.length-1;i>=0;i--){const d=DECOR[i];const mg=d.k.startsWith('tree')?16:8,inExp=EXPANSIONS.some(e=>d.x>e.c0*T-mg&&d.x<(e.c1+1)*T+mg&&d.y>e.r0*T-2&&d.y<(e.r1+1)*T+(d.k.startsWith('tree')?52:18)); /* trees are tall: clear any whose canopy would cover a plot (Rob) */if(inExp||(d.x>MILL_X-48&&d.x<MILL_X+44&&d.y>MILL_Y-40&&d.y<MILL_Y+26)||[[FORGE_X-12,FORGE_Y],[KITCH_X,KITCH_Y],[QB_X,QB_Y+20],[COOP_X,COOP_Y+16],[BARN_X,BARN_Y+16]].some(([x,y])=>d.x>x-44&&d.x<x+44&&d.y>y-64&&d.y<y+28))DECOR.splice(i,1)}
  for(let c=14;c<=22;c++)DECOR.push({k:"fence",x:c*T+8,y:16*T+11}); /* Rob: up 4px so it clears the plots */
  DECOR.forEach(d=>d.id=d.k+'@'+d.x+','+d.y);planLand((G.st&&G.st.land)||[]);
  {const h=(G.st&&G.st.bpos&&G.st.bpos.home)||BDEF.home;DECOR.push({k:'house',x:h[0],y:h[1]})}
}
// FarmerJack: art-only farm ground treatment. Does not touch global PAL,
// game RNG, tile coordinates, decor placement, gameplay or save state.
const FJ_FARM_GROUND_PALETTES = {
  // 0 meadow, 1 darker patch, 2 lighter patch, 3 blade, 4 tip, 5 contact shadow, 6 shadow rim
  summer: ['#7fa75c','#79a155','#85ad62','#628748','#9abd73','#4e783e','#6c934e'],
  spring: ['#8bb970','#85b36a','#91bf76','#709a53','#a7cd85','#598b48','#7ca760'],
  fall:   ['#a8a05d','#a29a57','#aea663','#857a43','#c2b778','#75683b','#958b50'],
  winter: ['#e6edf2','#dfe7ee','#eef3f7','#c9d7e3','#fbfcfd','#a7bacd','#d0dce6']
};
function fjRefineFarmGround(g, decor) {
  const W=g.w,H=g.h,src=g.d.slice(),P=FJ_FARM_GROUND_PALETTES.summer;
  const grass=new Set(['g1','g2','g3','g4','g5'].map(k=>PAL[k]));
  const shadow=new PG(W,H);
  for(const d of decor) {
    shadow.ell(d.x,d.y-1,30,4,'#ffffff');
  }
  const hash=(x,y,s)=>{let n=Math.imul(x+701,374761393)^Math.imul(y+983,668265263)^Math.imul(s,69069);n=Math.imul(n^(n>>>13),1274126177);return ((n^(n>>>16))>>>0)/4294967296};
  // Precompute tiny lattice corner values once; cache full-resolution fields.
  // No per-pixel trigonometry or repeated hash of the same lattice corners.
  const field=(sx,sy,seed)=>{
    const gw=Math.ceil(W/sx)+1,gh=Math.ceil(H/sy)+1;
    const cells=new Float64Array(gw*gh),xs=new Int32Array(W),xf=new Float64Array(W),out=new Float64Array(W*H);
    for(let j=0;j<gh;j++)for(let i=0;i<gw;i++)cells[j*gw+i]=hash(i,j,seed);
    for(let x=0;x<W;x++){const u=x/sx,a=Math.floor(u),m=u-a;xs[x]=a;xf[x]=m*m*(3-2*m)}
    for(let y=0;y<H;y++){const v=y/sy,b=Math.floor(v),n=v-b,h=n*n*(3-2*n),r0=b*gw,r1=r0+gw,offset=y*W;
      for(let x=0;x<W;x++){const a=xs[x],f=xf[x],lo=cells[r0+a]+(cells[r0+a+1]-cells[r0+a])*f,hi=cells[r1+a]+(cells[r1+a+1]-cells[r1+a])*f;out[offset+x]=lo+(hi-lo)*h}}
    return out;
  };
  const meadow=field(29,21,41),grain=field(9,7,73),tufts=field(34,23,90);
  const at=(x,y)=>x>=0&&x<W&&y>=0&&y<H?src[y*W+x]:null;
  const isGrass=(x,y)=>grass.has(at(x,y));
  // No geometry changes: preserve the source grass, shadow and flower silhouettes.
  for(let y=0;y<H;y++) for(let x=0;x<W;x++){
    const i=y*W+x,c=src[i];
    if(grass.has(c)){
      if(shadow.d[i]&&(c===PAL.g4||c===PAL.g5)){
        const edge=!shadow.get(x-1,y)||!shadow.get(x+1,y)||!shadow.get(x,y-1)||!shadow.get(x,y+1);
        g.d[i]=P[edge?6:5];
      } else {
        const v=meadow[i]*.65+grain[i]*.35;
        let p=v<.36?1:v>.66?2:0;
        // low contrast clustered meadow grain, not speckling across every pixel.
        if(hash(x,y,109)<.025)p=v<.48?1:2;
        g.d[i]=P[p];
      }
    }
  }
  // Irregular small pixel clumps in the meadow, never crossing the original grass mask
  // or contact shadows. Dedicated seeded visual RNG: independent of every game roll.
  const R=rng(861),used=new Uint8Array(W*H);
  for(let i=0;i<3900;i++){
    const x=(R()*W)|0,y=(R()*H)|0,r=R(),shape=(R()*4)|0;
    if(!isGrass(x,y)||shadow.get(x,y)||used[y*W+x])continue;
    if(r>tufts[y*W+x]*.78)continue;
    const marks=[
      [[0,0,3],[-1,-1,3],[0,-2,4],[1,-1,1]],
      [[0,0,3],[1,-1,3],[2,-2,4],[-1,-1,4]],
      [[0,0,3],[0,-1,3],[-1,-2,4],[2,-1,4],[2,0,3]],
      [[0,0,3],[-1,0,3],[-2,-1,4],[1,-1,4]]
    ][shape];
    if(marks.some(([a,b])=>!isGrass(x+a,y+b)||shadow.get(x+a,y+b)))continue;
    for(const [a,b,c] of marks)g.set(x+a,y+b,P[c]);
    for(let j=Math.max(0,y-3);j<=Math.min(H-1,y+3);j++)for(let k=Math.max(0,x-4);k<=Math.min(W-1,x+4);k++)used[j*W+k]=1;
  }
}
function fjAddFarmGroundSeasonMap(map,hex,season){
  const a=FJ_FARM_GROUND_PALETTES.summer,b=FJ_FARM_GROUND_PALETTES[season];
  if(b) a.forEach((c,i)=>map.set(hex(c).join(),hex(b[i])));
}
/* The painted grass (Rob, Dec 22: one field, everything on it is a piece): the first farm's size, painted once. seasonGround colors it and lays it out over the
   whole world. */
function bakeGround(sc){const WW=FARM0.c1*T+T,WH=FARM0.r1*T+T;
  const R=rng(42),g=new PG(WW,WH);
  for(let i=0;i<g.d.length;i++){const r=R();g.d[i]=PAL[r<.07?'g2':r<.11?'g3':'g1']}
  for(let i=0;i<1400;i++){const x=R()*WW|0,y=R()*WH|0,c=R()<.5?'g2':'g4';g.set(x-1,y-1,c).set(x,y,c).set(x+1,y-1,c);if(R()<.4)g.set(x,y-2,'g3')}
  // flowers
  for(let i=0;i<260;i++){const x=R()*WW|0,y=R()*WH|0;if(x>14*T&&x<22*T&&y>15*T&&y<22*T)continue;const pc=['wt','pink','go','#b7a6f2'][R()*4|0];g.set(x,y,pc).set(x-1,y,pc).set(x+1,y,pc).set(x,y-1,pc).set(x,y+1,pc).set(x,y,'go');if(pc==='go')g.set(x,y,'#e07a2c')}
  fjRefineFarmGround(g,[]);
  g.tex(sc,'grass')}
/* ---- the farm's movable ground art (Rob, Dec 22): today's pond and dirt road, painted as pieces ---- */
/* the pond, on its 8 x 6 tiles; the grass round it stays see-through */
function paintPond(sc){const R=rng(26),g=new PG(8*T,6*T),px=4*T,py=3*T,W={wa1:'#659da7',wa2:'#477f91',wa3:'#a5c9ca',wa4:'#3d6d83',sand:'#cab98b'};
  g.ell(px,py,58,36,W.sand);g.ell(px,py,54,32,W.wa1);g.ell(px+2,py+4,44,24,W.wa2);g.ell(px+4,py+7,30,15,W.wa4);
  for(let i=0;i<40;i++){const x=px-44+R()*88|0,y=py-24+R()*48|0,l=2+R()*5|0,dx=(x-px)/50,dy=(y-py)/28;if(dx*dx+dy*dy<.8)g.rect(x,y,l,1,W.wa3)}
  const pads=(g,cut)=>[[-30,-12],[24,8],[33,-14],[-10,18]].forEach(([a,b])=>{const x=px+a,y=py+b;g.ell(x,y,4,2.5,'lf');g.set(x+3,y,cut).set(x+4,y,cut);g.set(x-2,y-1,'lf3')});
  pads(g,W.wa2);g.tex(sc,'farmpond');/* the lily pads alone, over the stocked fish (05b_pond.js) */const top=new PG(8*T,6*T);pads(top,null);top.tex(sc,'farmpads')}
/* The contact shadow under a wild tree or a bush, in the season's grass. Everything else gets castShade, below */
const SHADE={tree:[10,3],small:[6,2],wood:[17,9]/* a tree of the forest on land that is not bought: these run together */};
function natShade(sc,kind,si){const k='natsh_'+kind+si;if(sc.textures.exists(k))return k;const [w,h]=SHADE[kind],P=FJ_FARM_GROUND_PALETTES[SEASONS[si]],m=new PG(w*2+5,h*2+5),g=new PG(m.w,m.h);m.ell(w+2,h+2,w,h,'#ffffff');
  for(let y=0;y<m.h;y++)for(let x=0;x<m.w;x++)if(m.get(x,y))g.set(x,y,P[kind==='wood'||!m.get(x-1,y)||!m.get(x+1,y)||!m.get(x,y-1)||!m.get(x,y+1)?6:5]);g.tex(sc,k);return k}
const shadeOf=d=>d.k.startsWith('tree')?'tree':'small';
/* The shadow of anything that stands on the ground (Rob, Dec 23: "a shadow pass on everything"). It is made from the picture itself: the lowest part of
   the art, grown a little to the sides and down, so it fits a round foot, a wide wall or two thin legs alike and never sits apart from it. It then
   follows its sprite: place, frame, mirror, fade and hiding; and goes when the sprite goes. Never give it to a piece in hand (those are off the ground).
   o.grow = [sideways, down] in world px where the art's own size says too little (a trunk under a wide crown); o.tile = the piece joins its neighbours,
   so the shadow stops at the picture's edge; o.oval = [w,h] for small animals; o.y = the ground line while the sprite hops;
   o.still = scenery that never changes; o.skip = a frame that is only bare ground */
const SHADE_A=.22,SHADE_PIC={};let SHADE_N=0;
function shadePic(sc,im,px,o){const f=im.frame,src=f.source.image,k='shd_'+im.texture.key+'|'+f.name+'|'+px+(o.grow||'')+(o.tile?'t':''),was=SHADE_PIC[k];if(was&&was.src===src)return was;
  const w=f.cutWidth,h=f.cutHeight,W=Math.ceil(w/px),H=Math.ceil(h/px),on=new Uint8Array(W*H);let x0=W,x1=-1,bot=-1;
  try{const cv=document.createElement('canvas');cv.width=w;cv.height=h;const x=cv.getContext('2d');x.drawImage(src,f.cutX,f.cutY,w,h,0,0,w,h);const d=x.getImageData(0,0,w,h).data;
    for(let j=0;j<h;j++)for(let i=0;i<w;i++)if(d[(j*w+i)*4+3]>100){const a=i/px|0,b=j/px|0;on[b*W+a]=1;if(a<x0)x0=a;if(a>x1)x1=a;if(b>bot)bot=b}}catch(e){bot=-1}
  if(bot<0)return SHADE_PIC[k]={src,k:null};
  /* loose bits in the art (tufts, crumbs, a leaf) lie on the ground themselves: only what hangs together with the piece casts a shadow */
  const id=new Int32Array(W*H),size=[0];for(let i=0;i<on.length;i++)if(on[i]&&!id[i]){const c=size.length,q=[i];id[i]=c;let m=0;while(q.length){const j=q.pop(),a=j%W;m++;for(let y=-1;y<2;y++)for(let x=-1;x<2;x++){const n=j+y*W+x;if(a+x>=0&&a+x<W&&n>=0&&n<on.length&&on[n]&&!id[n]){id[n]=c;q.push(n)}}}size.push(m)}
  const big=Math.max(...size)*.06,foot=new Array(W).fill(-1);x0=W;x1=-1;bot=-1;for(let i=0;i<on.length;i++)if(size[id[i]]>=big&&on[i]){const a=i%W,b=i/W|0;foot[a]=b;if(a<x0)x0=a;if(a>x1)x1=a;if(b>bot)bot=b}
  /* a column stands on the ground when its lowest pixel is near the lowest one of all; eaves, arms and branches don't */
  const cl=(v,a,b)=>Math.max(a,Math.min(b,Math.round(v))),n=x1-x0+1,band=cl(n*.2,2,9),[rx,ry]=o.grow||[cl(n*.09,2,4),cl(n*.06,2,3)],P=8,g=new PG(W+P*2,band+P*2);
  foot.forEach((b,a)=>{if(b<=bot-band)return;for(let y=Math.max(b-1,bot-band+1);y<=b;y++)for(let j=-ry;j<=ry;j++)for(let i=-rx;i<=rx;i++)if((i/(rx+.5))**2+(j/(ry+.5))**2<=1&&!(o.tile&&(a+i<0||a+i>=W)))g.set(a+i+P,y-bot+band-1+j+P,'#000000')});
  g.tex(sc,k);return SHADE_PIC[k]={src,k,ox:(im.originX*W+P)/g.w,/* from the sprite's own origin down to the top of this picture */top:bot-band+1-P,H,z:SHADE_N++*.001}}
function castShade(sc,im,o={}){lightUp(sc,im);const rest=Math.abs(im.scaleX),px=Math.max(1,Math.round(1/rest)),sh=o.oval?sc.add.ellipse(im.x,im.y,o.oval[0],o.oval[1],0x000000,SHADE_A):sc.add.image(im.x,im.y,'__DEFAULT').setOrigin(0,0);/* the pond's, woods' and mine's ground lies at -1000 */const z=sc.groundImg?-4000:-900;sh.setDepth(z);let was=null,pic=null,lx,ly,ls,la,lv,lf;
  const tick=()=>{if(o.oval){sh.setPosition(im.x,(o.y?o.y():im.y)-.5).setVisible(im.visible&&!im.flying);return}
    if(im.frame!==was){was=im.frame;pic=shadePic(sc,im,px,o);if(pic.k)sh.setTexture(pic.k).setDepth(z+pic.z)/* the same pictures one after another: faster to draw */}
    /* most pieces stand still: nothing to do unless the sprite changed */else if(im.x===lx&&im.y===ly&&im.scaleX===ls&&im.alpha===la&&im.visible===lv&&im.flipX===lf)return;lx=im.x;ly=im.y;ls=im.scaleX;la=im.alpha;lv=im.visible;lf=im.flipX;
    const v=!!pic.k&&lv&&im.frame.name!==o.skip;sh.setVisible(v);if(!v)return;const k=px*rest;/* 1, or a hair off it where the art's scale is odd */
    sh.setOrigin(im.flipX?1-pic.ox:pic.ox,0).setFlipX(im.flipX).setScale(im.scaleX/rest*k,k).setAlpha(SHADE_A*im.alpha).setPosition(im.x,im.y+(pic.top-im.originY*pic.H)*k)};
  tick();if(o.still)return sh;sc.events.on('postupdate',tick);im.once('destroy',()=>{sc.events.off('postupdate',tick);sh.destroy()});return sh}
/* Dirt Road pixels. has(c,r) = is there road on this tile. The edge waves with the world position and joins on to neighbours, so tiles side by side
   read as one soft-edged road; a road three or more tiles wide keeps a wider grass verge, like the farm's own road. */
function roadOn(has,x,y){const c=x>>4,r=y>>4;if(!has(c,r))return false;const run=(dc,dr)=>{let n=1;for(let i=1;i<3&&has(c+dc*i,r+dr*i);i++)n++;for(let i=1;i<3&&has(c-dc*i,r-dr*i);i++)n++;return n},
    lx=x&15,ly=y&15,N=has(c,r-1),S=has(c,r+1),W=has(c-1,r),E=has(c+1,r),v=(run(0,1)>2?6:2.5)+Math.sin(x*.31)*1.5+Math.sin(x*.07)*1.2,h=(run(1,0)>2?6:2.5)+Math.sin(y*.4)*1.2,l=lx-h,t=ly-v,q=15-lx-h,b=15-ly-v,
    side=(on,d)=>on||d>=0,out=(a,e,d1,d2)=>!a&&!e&&d1<4&&d2<4&&Math.hypot(4-d1,4-d2)>4.5,inn=(a,e,x2,d1,d2)=>a&&e&&!x2&&d1<0&&d2<0;
  return side(N,t)&&side(S,b)&&side(W,l)&&side(E,q)&&!out(N,W,t,l)&&!out(N,E,t,q)&&!out(S,W,b,l)&&!out(S,E,b,q)&&!inn(N,W,has(c-1,r-1),t,l)&&!inn(N,E,has(c+1,r-1),t,q)&&!inn(S,W,has(c-1,r+1),b,l)&&!inn(S,E,has(c+1,r+1),b,q)}
const roadHash=(x,y,s)=>{let n=Math.imul(x+701,374761393)^Math.imul(y+983,668265263)^Math.imul(s,69069);n=Math.imul(n^(n>>>13),1274126177);return((n^(n>>>16))>>>0)/4294967296};
function roadColor(on,x,y){const u=on(x,y-1),d=on(x,y+1);if(!u||!d||!on(x-1,y)||!on(x+1,y))return !d?'#ad8a5e':!u?'#d4bb8f':'#bd9b6e';
  if(roadHash(x,y,5)<.007)return'#b2a189';if(roadHash(x-1,y,5)<.007)return'#91836f';const n=roadHash(x,y,11);if(n<.08)return'#c0a072';if(n<.12)return'#d6bc90';
  const a=x/12,b=y/7,i=Math.floor(a),j=Math.floor(b),s=k=>k*k*(3-2*k),f=s(a-i),e=s(b-j),L=(p,q,k)=>p+(q-p)*k,v=L(L(roadHash(i,j,17),roadHash(i+1,j,17),f),L(roadHash(i,j+1,17),roadHash(i+1,j+1,17),f),e);return v<.3?'#c8a97c':v>.75?'#d0b38a':'#cdb084'}
/* Paint a set of road tiles into g, whose top left pixel is the world pixel ox,oy */
function paintRoad(g,has,tiles,ox=0,oy=0,memo=new Map()){const on=(x,y)=>{const k=x*4096+y;let v=memo.get(k);if(v===undefined)memo.set(k,v=roadOn(has,x,y));return v};
  tiles.forEach(([c,r])=>{for(let y=r*16;y<r*16+16;y++)for(let x=c*16;x<c*16+16;x++)if(on(x,y))g.set(x-ox,y-oy,roadColor(on,x,y))});return g}
function makeArt(sc){
  bakeGround(sc);paintPond(sc);{/* one Dirt Road tile: the Build card and the piece in hand */const t=paintRoad(new PG(16,16),(c,r)=>c===4&&r===4,[[4,4]],64,64),g=new PG(32,32);for(let y=0;y<32;y++)for(let x=0;x<32;x++)g.set(x,y,t.get(x>>1,y>>1));g.tex(sc,'dirt35')}

  // ---- soil ----
  const soil=(k,a,b,c,l)=>{const s=new PG(16,16),Rs=rng(k.length*11);s.rect(0,0,16,16,a);s.rect(0,0,16,1,c);s.rect(0,0,1,15,c);
    for(let y=3;y<14;y+=4){s.rect(2,y,12,1,b);s.rect(2,y+1,12,1,c)}
    for(let i=0;i<10;i++)s.set(1+Rs()*14,1+Rs()*13,Rs()<.5?b:c);s.rect(0,14,16,2,l);s.rect(15,0,1,16,l);s.tex(sc,k)};
  soil('soil','s1','s2','s3','s4');soil('soilW','sw1','sw2','sw3','sw4');
  const weeds=(k,seed)=>{const s=new PG(16,16),Rw=rng(seed);for(let i=0;i<4;i++){const x=2+Rw()*12|0,y=5+Rw()*9|0;s.set(x,y,'g5').set(x-1,y-1,'g4').set(x+1,y-1,'g4').set(x,y-2,'lf2').set(x-2,y-2,'g4').set(x+2,y-2,'g4')}if(Rw()<.7){const x=3+Rw()*9|0,y=8+Rw()*5|0;s.ell(x,y,2,1.4,'gr');s.set(x-1,y-1,'m3');s.outline('gr2')}s.tex(sc,k)};
  weeds('weed0',3);weeds('weed1',9);weeds('weed2',17);

  // ---- crops 16x22 ----
  const crop=(k,fn,ol)=>{const s=new PG(16,22);fn(s);if(ol)s.outline(ol);s.tex(sc,k)};
  const seedMound=s=>{s.ell(8,18,3,1.5,'s2');s.rect(6,17,4,1,'s3');s.set(8,17,'wh2')};
  crop('wheat_0',seedMound);crop('carrot_0',s=>{seedMound(s);s.set(8,17,'c1')});
  crop('wheat_1',s=>{s.line(8,19,8,14,'lf');s.set(7,14,'lf').set(6,13,'lf3').set(9,15,'lf').set(10,14,'lf3')},'lfo');
  crop('carrot_1',s=>{s.line(8,19,7,15,'lf');s.line(8,19,10,15,'lf');s.set(6,14,'lf3').set(11,14,'lf3')},'lfo');
  crop('wheat_2',s=>{[4,8,12].forEach((x,i)=>{s.line(x,20,x+(i-1),10+i%2*2,'lf');s.set(x-1,15,'lf3').set(x+1,13,'lf2')})},'lfo');
  crop('carrot_2',s=>{for(let i=-2;i<=2;i++){s.line(8,20,8+i*2.2,12+Math.abs(i)*1.5,'lf');s.set(8+i*2.4,11+Math.abs(i)*1.5,'lf3')}},'lfo');
  crop('wheat_3',s=>{[3,8,13].forEach((x,i)=>{const tx=x+(i-1);s.line(x,21,tx,8,'wh2');s.ell(tx,6,1.4,3.6,'wh1');s.set(tx+1,7,'wh2').set(tx+1,5,'wh2').set(tx-1,4,'wh3').set(tx-1,6,'wh3');s.set(tx,1,'wh3').set(tx-1,0,'wh3').set(tx+1,0,'wh3');s.set(x-1,15,'wh1').set(x+1,13,'wh1')})},'k');
  crop('carrot_3',s=>{for(let i=-3;i<=3;i++){s.line(8,17,8+i*2,7+Math.abs(i)*1.6,'lf');s.set(8+i*2.1,6+Math.abs(i)*1.6,'lf3')}s.ell(8,18,3.5,2.4,'c1');s.rect(6,18,5,1,'c2');s.set(6,17,'c3').set(7,16,'c3')},'k');

  // ---- icons 16x16 ----
  const ic=(k,fn,w=16,h=16)=>{const s=new PG(w,h);fn(s);s.outline('k');s.tex(sc,k)};
  ic('dibber',s=>{for(let o=0;o<2;o++)s.line(5+o,5,12+o,12,'w1');s.line(5,6,11,12,'w2');s.line(2,6,6,2,'w1');s.line(2,7,7,2,'w2');s.line(3,4,4,3,'w3');s.line(13,13,14,14,'m1');s.set(12,13,'m2').set(13,12,'m1');s.set(7,6,'w3').set(9,8,'w3')});
  ic('can',s=>{s.rect(3,7,8,7,'teal');s.rect(3,12,8,2,'teal2');s.rect(4,8,1,3,'teal3');s.line(10,9,14,5,'teal');s.line(10,10,14,6,'teal2');s.rect(13,3,2,3,'m1');s.set(15,4,'m2');for(let x=4;x<=9;x++){s.set(x,4,'m2')}s.set(3,5,'m2').set(3,6,'m2').set(10,5,'m2').set(10,6,'m2');s.rect(3,7,8,1,'teal3')});
  ic('scythe',s=>{s.line(4,15,11,3,'w1');s.line(5,15,12,3,'w2');s.set(7,10,'w4').set(8,9,'w4');for(let i=0;i<=10;i++){const a=i/10,x=12-a*11,y=3+Math.sin(a*Math.PI)*-1.5+a*3;s.set(x,y,'m1').set(x,y+1,'m2');if(i<9)s.set(x,y-1,'m3')}});
  ic('hand',s=>{s.map(['......ww........','.....wwww.......','.....wwww.......','.....wwww.......','.....wwwwww.....','.....wwwwwwww...','..ww.wwwwwwwwww.','.wwwwwwwwwwwwww.','.wwwwwwwwwwwwww.','..wwwwwwwwwwwww.','...wwwwwwwwwwww.','....wwwwwwwwww..','.....wwwwwwww...','.....cccccccc...'],{w:'#fff4e6',c:'#d9c4ad'},0,1);s.set(6,8,'#d9c4ad').set(9,8,'#d9c4ad').set(12,8,'#d9c4ad')});
  const packet=(k,col,pic)=>ic(k,s=>{s.rect(3,1,10,14,'cr');s.rect(3,1,10,3,col);s.rect(3,13,10,2,'cr2');s.rect(4,2,1,1,'cr3');pic(s)});
  packet('seed_wheat','wh2',s=>{s.line(8,12,8,7,'lf2');s.ell(8,6,1,2.4,'wh1');s.set(9,7,'wh2');s.set(6,10,'lf').set(10,9,'lf')});
  packet('seed_turnip','pink',s=>{s.ell(8,10,2.6,2.2,'#c9478a');s.rect(6,11,5,1,'cr3');s.set(7,9,'pink');s.line(8,7,6,5,'lf');s.line(8,7,10,5,'lf');s.set(8,5,'lf3')});
  packet('seed_carrot','c1',s=>{s.ell(8,10,2,2.5,'c1');s.set(7,9,'c3');s.line(8,7,6,5,'lf');s.line(8,7,10,5,'lf');s.set(8,5,'lf3')});
  ic('item_wheat',s=>{[[4,14,7,4],[8,14,8,3],[12,14,9,4]].forEach(([a,b,c,d])=>{s.line(a,b,c,d,'wh2');s.ell(c,d-1,1.2,2.4,'wh1');s.set(c-1,d-2,'wh3')});s.rect(5,10,7,2,'red');s.set(6,10,'pink')});
  ic('item_carrot',s=>{for(let i=0;i<8;i++){const t=i/7,r=2.6-t*2.2;s.ell(4+t*6,13-t*7,r,r,'c1')}s.set(5,11,'c2').set(7,9,'c2').set(4,12,'c3').set(6,10,'c3');s.line(11,6,14,3,'lf');s.line(11,6,12,2,'lf');s.line(11,6,15,6,'lf2');s.set(13,2,'lf3')});
  ic('coin',s=>{s.ell(7.5,7.5,5.6,5.6,'go');s.ell(7.5,7.5,3.6,3.6,'go2');s.ell(7.5,7.5,2.6,2.6,'go');s.set(5,4,'go3').set(4,5,'go3').set(6,4,'go3');s.rect(7,6,1,4,'go3')},15,15);
  ic('star',s=>{s.map(['.....y.....','....yyy....','....yyy....','yyyyyyyyyyy','.yyyyyyyyy.','..yyyyyyy..','...yyyyy...','..yyyyyyy..','..yyy.yyy..','.yyy...yyy.','.yy.....yy.'],{y:'go'},1,1);s.set(6,3,'go3').set(6,4,'go3').set(5,5,'go3')},13,13);
  ic('heart',s=>s.map(['.rr...rr.','rrrr.rrrr','rprrrrrrr','rrrrrrrrr','.rrrrrrr.','..rrrrr..','...rrr...','....r....'],{r:'red',p:'pink'},1,1),11,10);
  ic('lock',s=>{s.rect(3,7,10,7,'go2');s.rect(3,7,10,1,'go');s.rect(7,9,2,3,'k');for(let i=0;i<3;i++){s.set(5,6-i,'gr').set(10,6-i,'gr')}s.rect(6,3,4,1,'gr')});
  ic('note',s=>{s.rect(5,3,1,9,'k');s.rect(11,2,1,9,'k');s.rect(5,2,7,2,'k');s.ell(3.5,12,2,1.6,'wt');s.ell(9.5,11,2,1.6,'wt')});
  ic('reset',s=>{for(let a=0.5;a<5.6;a+=.15){s.set(8+Math.cos(a)*5,8+Math.sin(a)*5,'wt');s.set(8+Math.cos(a)*4,8+Math.sin(a)*4,'wt')}s.rect(11,1,4,1,'wt');s.rect(13,1,1,4,'wt')});
  ic('fish',s=>{s.ell(7,8,5,3,'wa1');s.rect(4,9,6,1,'wa3');s.line(12,8,15,5,'wa2');s.line(12,8,15,11,'wa2');s.rect(14,6,1,5,'wa2');s.set(4,7,'k');s.set(8,5,'wa2').set(9,5,'wa2')});
  ic('bubble',s=>{s.rect(1,1,13,9,'wt');s.rect(0,2,15,7,'wt');s.rect(4,10,3,1,'wt');s.rect(4,11,2,1,'wt');s.set(4,12,'wt');s.rect(7,2,2,5,'red');s.rect(7,8,2,1,'red')},15,14);
  ic('sign',s=>{s.rect(7,9,2,9,'w2');s.rect(1,2,14,8,'w1');s.rect(1,5,14,1,'w2');s.rect(2,3,4,1,'w3');s.ell(8,6,2,2,'go');s.set(7,5,'go3')},16,18);
  ic('signL',s=>{s.rect(7,9,2,9,'w2');s.rect(1,2,14,8,'w1');s.rect(1,5,14,1,'w2');s.rect(2,3,4,1,'w3');s.rect(6,6,4,3,'gr');s.set(7,4,'gr2').set(8,4,'gr2').set(6,5,'gr2').set(9,5,'gr2')},16,18);
  ic('fence',s=>{s.rect(1,3,2,12,'w1');s.rect(13,3,2,12,'w1');s.rect(0,6,16,2,'w1');s.rect(0,11,16,2,'w1');s.rect(0,7,16,1,'w2');s.rect(0,12,16,1,'w2');s.rect(2,3,1,12,'w2');s.rect(14,3,1,12,'w2')},16,16);
  ic('qboard',s=>{s.rect(2,8,2,14,'w2');s.rect(16,8,2,14,'w2');s.rect(0,2,20,12,'w1');s.rect(0,2,20,1,'w3');s.rect(0,13,20,1,'w2');s.rect(2,4,5,7,'wt');s.rect(8,5,4,6,'#f6e7c8');s.rect(13,4,5,6,'wt');s.set(4,4,'#c9478a');s.set(10,5,'#5aa9e6');s.set(15,4,'go');s.rect(3,6,3,1,'w2');s.rect(3,8,3,1,'w2');s.rect(9,7,2,1,'w2');s.rect(14,6,3,1,'w2')},20,22);
  ic('bin',s=>{s.rect(1,5,18,11,'w1');for(let y=8;y<16;y+=3)s.rect(1,y,18,1,'w2');s.rect(1,5,18,1,'w3');s.rect(0,2,20,3,'w4');s.rect(0,2,20,1,'w2');s.rect(3,6,2,10,'w2');s.rect(15,6,2,10,'w2');s.ell(10,10,2,2,'go');s.set(9,9,'go3')},20,17);
  ic('plus',s=>{s.rect(6,2,4,12,'wt');s.rect(2,6,12,4,'wt')});
  ic('icX',s=>{for(let i=0;i<9;i++){s.rect(3+i,3+i,2,2,'wt');s.rect(11-i,3+i,2,2,'wt')}},16,16);
  ic('icShop',s=>{for(let x=1;x<15;x++)s.rect(x,2,1,4,(x>>1)%2?'wt':'red');s.rect(1,6,14,1,'red2');s.rect(2,7,12,7,'w1');s.rect(2,7,12,1,'w2');s.rect(4,9,8,5,'w4');s.ell(8,11,1.5,1.5,'go')});
  ic('icAdSkip',s=>{s.rect(1,3,14,10,'go');s.rect(1,3,14,1,'go3');s.rect(1,12,14,1,'go2');for(let i=0;i<3;i++){s.rect(3+i,5+i,1,6-2*i,'k');s.rect(7+i,5+i,1,6-2*i,'k')}s.rect(11,5,2,6,'k')});
  ic('icAuto',s=>{for(let a=0.7;a<5.6;a+=.1)s.set(8+Math.cos(a)*6.5,8+Math.sin(a)*6.5,'teal');s.rect(12,1,3,2,'teal');s.rect(13,1,2,4,'teal');s.ell(7,8,3,2,'wa1');s.line(10,8,12,6,'wa2');s.line(10,8,12,10,'wa2');s.set(6,7,'k')});
  ic('icPlay',s=>{for(let i=0;i<6;i++)s.rect(4+i,2+i,1,12-2*i,'wt')});
  ic('gear',s=>{s.ell(8,8,5,5,'m1');for(let a=0;a<8;a++){const x=8+Math.cos(a*Math.PI/4)*6,y=8+Math.sin(a*Math.PI/4)*6;s.rect(x-1,y-1,2,2,'m1')}s.ell(8,8,2,2,'m2');s.set(6,5,'m3').set(5,6,'m3')});

  // ---- decor ----
  const tree=(k,seed,c1,c2,c3)=>{const s=new PG(32,42),Rt=rng(seed);s.rect(13,26,6,14,'w2');s.rect(13,26,2,14,'w1');s.rect(11,38,2,2,'w2');s.rect(19,38,2,2,'w2');
    [[16,13,11],[9,18,7],[23,18,7],[16,21,9],[11,10,6],[21,10,6]].forEach(([x,y,r])=>s.ell(x,y,r,r*.9,c1));
    [[14,10,7],[8,15,4],[20,8,4]].forEach(([x,y,r])=>s.ell(x,y,r,r*.85,c2));
    for(let i=0;i<40;i++){const x=4+Rt()*24|0,y=3+Rt()*24|0;if(s.get(x,y))s.set(x,y,Rt()<.5?c3:c2)}
    for(let i=0;i<5;i++){const x=6+Rt()*20|0,y=6+Rt()*18|0;if(s.get(x,y)===PAL[c1]||s.get(x,y)===PAL[c3])s.set(x,y,'red')}
    s.outline('k');s.tex(sc,k)};
  tree('tree0',5,'lf2','lf','lfo');tree('tree1',11,'#3f7a45','#5a9d55','#2d5a35');
  const b=new PG(16,13);b.ell(8,8,7,4.5,'lf2');b.ell(6,6,4,3,'lf');b.set(5,4,'lf3').set(10,6,'pink').set(4,8,'wt');b.outline('k').tex(sc,'bush');
  const rk=new PG(14,10);rk.ell(7,6,6,3.5,'gr');rk.rect(3,7,8,2,'gr2');rk.set(4,4,'m3').set(5,4,'m3');rk.outline('k').tex(sc,'rock');
  const st=new PG(14,12);st.rect(3,4,8,7,'w2');st.ell(7,4,4,1.6,'w3');st.ell(7,4,2,.8,'w1');st.set(2,10,'w2').set(11,10,'w2');st.outline('k').tex(sc,'stump');
  // house
  const h=new PG(60,58);h.rect(6,26,48,30,'w1');for(let y=29;y<56;y+=4)h.rect(6,y,48,1,'w2');h.rect(6,26,48,2,'w4');
  h.rect(44,0,7,14,'gr');h.rect(44,0,7,2,'gr2');h.set(46,4,'gr2').set(48,8,'gr2');
  for(let y=6;y<28;y++){const inset=Math.max(0,8-(y-6))*0;h.rect(2+inset,y,56-inset*2,1,y%4===1?'red2':'red')}
  for(let y=7;y<27;y+=4)for(let x=(y%8===3?4:8);x<56;x+=8)h.set(x,y+1,'red2');
  h.rect(2,6,56,2,'#e07a6a');h.rect(2,26,56,2,'red2');
  h.rect(26,38,9,18,'w4');h.rect(27,39,7,16,'#8a5532');h.set(32,47,'go');h.rect(24,55,13,2,'gr');
  [[10,34],[42,34]].forEach(([x,y])=>{h.rect(x,y,10,9,'cr');h.rect(x+1,y+1,8,7,'#ffe27a');h.rect(x+1,y+1,3,2,'#fff6c8');h.rect(x+5,y+1,1,7,'cr');h.rect(x+1,y+4,8,1,'cr');h.rect(x-1,y+9,12,2,'w4');[1,4,7,10].forEach((o,i)=>h.set(x+o-1,y+8,['pink','go','wt','pink'][i]))});
  h.outline('k').tex(sc,'house');
  if(!sc.textures.exists('hive')){const q=new PG(32,48);q.rect(9,40,3,6,'w4');q.rect(20,40,3,6,'w4');q.rect(7,37,18,3,'w2');q.rect(8,22,16,15,'w1');q.rect(8,22,16,2,'w3');q.rect(8,28,16,1,'w2');q.rect(8,33,16,1,'w2');q.rect(6,19,20,4,'w4');q.rect(7,18,18,1,'w2');q.rect(14,34,4,2,'k');q.set(26,24,'go').set(27,23,'k').set(5,28,'go').set(4,27,'k').set(24,14,'go');q.outline('k').tex(sc,'hive');sc.textures.get('hive').add(0,0,0,0,32,48)}
  /* Dec 16 overnight placeholders: compost bin, market wagon, wagon/compost icons, pet dig spot, shooting star */
  const frames=(k,n,fw,fh)=>{const t=sc.textures.get(k);for(let i=0;i<n;i++)t.add(i,0,i*fw,0,fw,fh)};
  if(!sc.textures.exists('lkui')){const q=new PG(256,32),o=i=>i*32;
    q.ell(o(0)+13,19,7,7,'#5aa0e0');q.ell(o(0)+13,19,4,4,null);q.line(o(0)+18,14,o(0)+26,6,'#5aa0e0');q.line(o(0)+19,14,o(0)+27,6,'#5aa0e0');q.rect(o(0)+21,5,7,2,'#5aa0e0');q.rect(o(0)+26,5,2,7,'#5aa0e0');
    q.ell(o(1)+16,12,7,7,'#e07aa8');q.ell(o(1)+16,12,4,4,null);q.rect(o(1)+15,19,3,10,'#e07aa8');q.rect(o(1)+11,23,11,2,'#e07aa8');
    q.ell(o(2)+16,16,10,9,'#803c14');q.rect(o(2)+8,16,16,10,'#803c14');q.ell(o(2)+16,19,6,6,'#f3ad72');
    q.ell(o(3)+16,20,13,4,'#f6d55a');q.ell(o(3)+16,15,7,6,'#f6d55a');q.rect(o(3)+9,17,14,2,'#d33724');
    q.rect(o(4)+8,9,16,18,'#d33724');q.rect(o(4)+3,9,6,9,'#d33724');q.rect(o(4)+23,9,6,9,'#d33724');q.rect(o(4)+13,9,6,3,'#f3ad72');
    q.rect(o(5)+8,6,16,22,'#415783');q.rect(o(5)+9,6,3,6,'#d33724');q.rect(o(5)+20,6,3,6,'#d33724');q.rect(o(5)+15,20,2,8,'#2a3858');
    q.rect(o(6)+6,10,8,14,'#6b4228');q.rect(o(6)+6,22,13,5,'#6b4228');q.rect(o(6)+18,10,8,14,'#6b4228');q.rect(o(6)+18,22,13,5,'#6b4228');
    q.rect(o(7)+6,6,20,20,'#f6ecd8');[[11,11],[21,11],[16,16],[11,21],[21,21]].forEach(([x,y])=>q.rect(o(7)+x-1,y-1,3,3,'#3d2b2e'));
    q.outline('k').tex(sc,'lkui');frames('lkui',8,32,32)}
  if(!sc.textures.exists('comp24')){const q=new PG(96,48);for(let f=0;f<3;f++){const o=f*32;q.rect(o+6,24,20,20,'w2');for(let y=26;y<44;y+=5)q.rect(o+6,y,20,1,'w4');q.rect(o+6,24,2,20,'w4');q.rect(o+24,24,2,20,'w4');q.rect(o+5,43,22,2,'w4');
    if(f===1){q.ell(o+16,23,9,3,'#5f9a3a');q.set(o+11,21,'#8ccf5a').set(o+15,20,'#c0e070').set(o+20,21,'#e07a6a').set(o+18,22,'#8ccf5a')}
    if(f===2){q.ell(o+16,22,10,4,'#4a3020');q.set(o+12,20,'#6a4a30').set(o+18,19,'#6a4a30');q.set(o+14,14,'#e8e0d0').set(o+15,11,'#e8e0d0').set(o+19,13,'#e8e0d0').set(o+18,9,'#e8e0d0')}}
    q.outline('k').tex(sc,'comp24');frames('comp24',3,32,48)}
  if(!sc.textures.exists('ped28')){/* Produce Peddler horse + wagon placeholder (Rob, Dec 17): 5 frames 96x64, 0-3 rolling, 4 parked; horse faces left */const q=new PG(480,64);for(let f=0;f<5;f++){const o=f*96,st=f===4,lg=st?0:[0,2,0,-2][f];
    /* horse */q.rect(o+12,30,22,12,'#8a5a32');q.rect(o+6,22,9,12,'#8a5a32');q.rect(o+3,20,7,6,'#8a5a32');q.set(o+5,22,'k');q.rect(o+9,18,3,3,'#5a3a20');q.rect(o+12,22,3,10,'#4a2a18');q.rect(o+33,32,3,8,'#4a2a18');
    [[13,lg],[18,-lg],[27,-lg],[31,lg]].forEach(([x,d])=>q.rect(o+x+d,42,3,13,'#6a4426'));q.rect(o+12,54,4,2,'#3a2416');q.rect(o+30,54,4,2,'#3a2416');q.line(o+34,34,o+44,36,'#5a3a20');
    /* wagon */q.rect(o+42,26,46,16,'#3f6e3a');q.rect(o+42,26,46,2,'#5f9a4a');q.rect(o+42,40,46,2,'#2a4a26');q.rect(o+80,14,4,14,'#6b4228');q.rect(o+50,14,34,3,'#c8a060');
    [[45,'#e07a3a'],[58,'#d33724'],[71,'#e8c24a']].forEach(([x,c])=>{q.rect(o+x,20,11,7,'#a8783a');q.rect(o+x+1,17,9,4,c);q.set(o+x+3,16,'#5d9e3a').set(o+x+7,16,'#5d9e3a')});
    const wr=(cx)=>{q.ell(o+cx,48,7,7,'#5a3a20');q.ell(o+cx,48,5,5,'#c8a060');q.ell(o+cx,48,2,2,'#5a3a20');const a=st?0:f*.8;q.line(o+cx-Math.cos(a)*5,48-Math.sin(a)*5,o+cx+Math.cos(a)*5,48+Math.sin(a)*5,'#5a3a20')};wr(52);wr(80)}
    q.outline('k').tex(sc,'ped28');frames('ped28',5,96,64)}
  if(!sc.textures.exists('wui24')){const q=new PG(128,32);const crate=(o,full)=>{q.rect(o+5,12,22,16,'w2');q.rect(o+5,12,22,2,'w1');q.rect(o+5,19,22,2,'w4');q.rect(o+5,26,22,2,'w4');q.rect(o+5,12,2,16,'w4');q.rect(o+25,12,2,16,'w4');if(full){q.ell(o+11,10,4,3,'#e07a6a');q.ell(o+19,9,4,3,'#f3c94a');q.ell(o+15,7,3,3,'#8ccf5a')}};crate(0,0);crate(32,1);
    q.rect(70,14,20,8,'w2');q.ell(80,13,10,6,'#f3e6c8');q.ell(73,24,3,3,'w4');q.ell(87,24,3,3,'w4');q.rect(66,16,4,6,'#9a8a7a');
    q.ell(112,20,9,5,'#4a3020');q.ell(112,18,7,3,'#6a4a30');q.set(109,17,'#8a6a40').set(114,16,'#8a6a40');q.rect(119,8,2,10,'w4');q.rect(116,6,8,3,'w2');
    q.outline('k').tex(sc,'wui24');frames('wui24',4,32,32)}
  if(!sc.textures.exists('dig24')){const q=new PG(32,16);q.ell(8,11,6,3,'#7a5232');q.ell(8,10,4,2,'#9a6a42');q.set(12,4,'#fff6c8').set(12,3,'#ffe27a').set(11,4,'#ffe27a').set(13,4,'#ffe27a').set(12,5,'#ffe27a').set(4,6,'#fff6c8');q.ell(24,11,6,3,'#7a5232');q.ell(24,11,4,2,'#3a2416');q.outline('k').tex(sc,'dig24');frames('dig24',2,16,16)}
  if(!sc.textures.exists('star24')){const q=new PG(96,16);for(let f=0;f<2;f++){const o=f*48,a=f?.5:1;for(let x=10;x<46;x++){const t=(x-10)/36;if(Math.random()<(1-t)*a+.1)q.set(o+x,8+Math.round(Math.sin(x*.7)*t),t<.4?'#fff6c8':'#ffe27a')}q.rect(o+5,7,5,3,'#ffffff');q.rect(o+6,6,3,5,'#ffffff');q.set(o+4,8,'#fff6c8').set(o+10,8,'#fff6c8').set(o+7,4,'#fff6c8').set(o+7,12,'#fff6c8')}q.tex(sc,'star24');frames('star24',2,48,16)}
  if(!sc.textures.exists('ploticon')){/* Build-mode card for a put-away plot: a bed of tilled soil with a sprout */const q=new PG(32,32);q.rect(4,13,24,14,'s1');q.rect(4,25,24,2,'s4');[16,20].forEach(y=>{q.rect(6,y,20,1,'s2');q.rect(6,y+1,20,1,'s3')});q.rect(4,13,24,1,'s3');q.rect(15,8,2,8,'lf');q.ell(12,8,3,2,'lf2');q.ell(20,7,3,2,'lf2');q.set(11,7,'lf3').set(19,6,'lf3');q.outline('k').tex(sc,'ploticon');sc.textures.get('ploticon').add(0,0,0,0,32,32)}
  if(!sc.textures.exists('sprk')){/* sprinkler fallback if the v13 art fails to load */const q=new PG(32,48);q.rect(9,41,14,4,'m2');q.rect(9,41,14,1,'m1');q.rect(14,25,4,16,'m2');q.rect(14,25,1,16,'m1');q.rect(10,19,12,7,'c2');q.rect(10,19,12,2,'c1');q.rect(11,21,2,3,'c3');q.rect(15,14,2,5,'m2');q.rect(13,13,6,2,'m1');q.set(12,12,'wa3').set(19,12,'wa3').set(10,10,'wa1').set(21,10,'wa1');q.outline('k').tex(sc,'sprk');sc.textures.get('sprk').add(0,0,0,0,32,48)}

  // ---- villagers ----
  const VP=[{hat:'#e8c25a',hat2:'#b58f2e',band:'red',hair:'#7a4b30',shirt:'#6ea3d8',shirt2:'#4f80b3',pant:'#5a4a7a'},
            {hat:'#d9534f',hat2:'#a83a3a',band:'wt',hair:'#2e2a2a',shirt:'#8cc77a',shirt2:'#5f9a52',pant:'#7a5a3a'},
            {hat:'#7fb0a8',hat2:'#4f7f78',band:'go',hair:'#d9a13a',shirt:'#f29bb0',shirt2:'#c97088',pant:'#4a5a7a'}];
  VP.forEach((p,vi)=>[0,1,2].forEach(f=>{const s=new PG(16,24);
    const lL=f===1?1:0,rL=f===2?1:0;
    s.rect(5,18,2,4-lL,p.pant);s.rect(9,18,2,4-rL,p.pant);s.rect(5,22-lL,2,1,'k');s.rect(9,22-rL,2,1,'k');
    s.rect(4,12,8,7,p.shirt);s.rect(4,17,8,1,p.shirt2);s.rect(4,12,8,1,p.shirt2);
    const aw=f===0?0:(f===1?-1:1);s.rect(3,13+aw,1,4,p.shirt);s.rect(12,13-aw,1,4,p.shirt);s.set(3,17+aw,'sk').set(12,17-aw,'sk');
    s.rect(5,5,6,7,'sk');s.rect(5,5,6,2,p.hair);s.set(5,7,p.hair).set(10,7,p.hair);s.set(6,8,'k').set(9,8,'k');s.set(5,9,'pink').set(10,9,'pink');s.rect(7,10,2,1,'sk2');
    s.rect(1,4,14,1,p.hat);s.rect(4,1,8,3,p.hat);s.rect(4,3,8,1,p[ 'band']in PAL?PAL[p.band]:p.band);s.rect(1,4,14,1,p.hat2);s.rect(2,4,12,1,p.hat);
    s.outline('k');s.tex(sc,`vil${vi}_${f}`)}));

  // ---- UI 9-slices ----
  const sl=(k,fill,hi,lo,bd='k')=>{const s=new PG(12,12);s.rect(1,0,10,12,bd);s.rect(0,1,12,10,bd);s.rect(1,1,10,9,fill);s.rect(1,1,10,1,hi);s.rect(1,9,10,2,lo);s.tex(sc,k)};
  {const u=new PG(36,36);u.rect(0,0,36,36,'s4');u.tex(sc,'under')}
  sl('panel','cr','cr3','cr2');sl('btn','w1','w3','w4');sl('btnSel','go','go3','go2');sl('btnG','#7ac25a','#b5ec8f','#4a8a3a');sl('btnR','#e07a6a','#f6b0a2','#a84a3a');sl('bar','#5b3f33','#4a3229','#4a3229');sl('chip','#4a3229','#5b3f33','#3a2620');
  /* ---- Menu redesign (Rob, Dec 21): parchment panel, wood header, cards, tabs, buttons. 16x16 with 5px insets, drawn at half the size of the older frames (BaseUI.slice, UI2) ---- */
  {const fr=(k,bd,fill,hi,lo,cut=1,e=1)=>{/* e = how thick the edge is */const s=new PG(16,16),n=16-2*e;s.rect(0,0,16,16,bd);s.rect(e,e,n,n,fill);if(hi)s.rect(e,e,n,1,hi);if(lo)s.rect(e,15-e,n,1,lo);if(cut)[[0,0],[15,0],[0,15],[15,15]].forEach(([x,y])=>s.set(x,y,null));s.tex(sc,k)};
    /* panel: square-notched corners, dark outline, thin light inner line */
    {const s=new PG(16,16),out='#4e3025',ln='#d1b181';s.rect(0,0,16,16,out);s.rect(2,2,12,12,ln);s.rect(3,3,10,10,'#f5e8cb');[[0,0],[13,0],[0,13],[13,13]].forEach(([x,y])=>s.rect(x,y,3,3,null));[[3,3],[12,3],[3,12],[12,12]].forEach(([x,y])=>s.set(x,y,ln));
      [[2,2],[13,2],[2,13],[13,13]].forEach(([x,y])=>s.set(x,y,out));s.tex(sc,'pnl2')}
    {const s=new PG(16,16);s.rect(0,0,16,16,'#704b35');s.rect(0,0,16,2,'#9b7049');s.rect(0,12,16,1,'#b78d51');s.rect(0,13,16,1,'#704b35');s.rect(0,14,16,2,'#4e3025');s.set(0,0,null).set(15,0,null);s.tex(sc,'hdr2')}
    {const s=new PG(16,16);s.rect(0,0,16,16,'#eedcba');s.rect(0,0,16,1,'#b79d72');s.set(0,15,null).set(15,15,null);s.tex(sc,'ftr2')}
    fr('card2','#bda075','#eddbb7','#fff0d2','#dcc498');/* the chosen card: a thick dark edge, so it shows without color too */fr('card2Sel','#4c6428','#dee5ba','#f1f1d4','#c3d096',1,2);fr('strip2','#bea27a','#e3d0a9',null,null,0);
    fr('tag2','#b69b70','#e3d0aa',null,null);fr('tag2G','#9db877','#d5e6b5',null,null);fr('tag2R','#c89b80','#ecd0bc',null,null);
    const tab=(k,bd,fill,hi,base)=>{const s=new PG(16,16);s.rect(0,0,16,16,bd);s.rect(1,1,14,13,fill);s.rect(1,1,14,1,hi);s.rect(0,14,16,2,base);s.set(0,0,null).set(15,0,null);s.tex(sc,k)};
    tab('tab2','#b79b75','#e3cba1','#f1dfbc','#906a48');tab('tab2On','#6a854d','#dbe5b8','#eef2d2','#6a854d');
    fr('btnP','#365c32','#74a958','#b9d38b','#5a8a44');fr('btnA','#5c3b2b','#d7a953','#f0cf8a','#b98a3a');fr('btnAd','#537e75','#a7c8bf','#d3e1ce','#86aca2');fr('btnN','#5c3b2b','#ecd5ac','#fff1ce','#d0b283');fr('btnD','#ab9c82','#d8cfb8','#efe5cf','#c4b99e');fr('btnX2','#3e281f','#be8f5e','#e7bf82','#93683f');
    {const s=new PG(13,15);s.rect(0,0,13,15,'#5c3b2b');s.rect(1,1,11,13,'#d7a953');s.rect(1,1,11,1,'#f0cf8a');s.rect(1,13,11,1,'#b98a3a');[4,6,8].forEach(x=>s.rect(x,5,1,5,'#8a6428'));[[0,0],[12,0],[0,14],[12,14]].forEach(([x,y])=>s.set(x,y,null));s.tex(sc,'knob2')} /* slider handle */
    new PG(16,16).tex(sc,'btnQ'); /* text-only button: nothing behind it */}
  // particles
  const p=(k,w,h,fn)=>{const s=new PG(w,h);fn(s);s.tex(sc,k)};
  p('pDirt',2,2,s=>s.rect(0,0,2,2,'s2'));p('pDrop',2,3,s=>{s.rect(0,0,2,3,'wa1');s.set(0,0,'wa3')});p('pLeaf',2,2,s=>{s.rect(0,0,2,2,'wh1');s.set(1,1,'wh2')});p('pGreen',2,2,s=>s.rect(0,0,2,2,'lf'));
  p('pSpark',5,5,s=>{s.rect(2,0,1,5,'go3');s.rect(0,2,5,1,'go3');s.set(2,2,'wt')});p('glint',3,1,s=>s.rect(0,0,3,1,'wa3'));p('px',1,1,s=>s.set(0,0,'wt'));
}

/* ================= MILL + CARPENTER ART (procedural placeholders until the Blender v4-mill set lands) ================= */
function loadMillArt(L){const P='sprites/mill/';L.spritesheet('mill','sprites/v44/mill.png',{frameWidth:96,frameHeight:128});L.spritesheet('millfx',P+'mill_fx.png',{frameWidth:16,frameHeight:16});
  L.spritesheet('millitems','sprites/v26/icons/mill_items.png',{frameWidth:32,frameHeight:32});L.spritesheet('millui',P+'mill_ui.png',{frameWidth:32,frameHeight:32});L.spritesheet('millbar',P+'mill_bar.png',{frameWidth:48,frameHeight:16});
  L.spritesheet('crops2','sprites/v20/crops_v5.png',{frameWidth:32,frameHeight:48});L.spritesheet('crops3',CROP3_ART.crops,{frameWidth:32,frameHeight:48});L.spritesheet('produce17',CROP3_ART.prod,{frameWidth:32,frameHeight:32});L.spritesheet('seeds17',CROP3_ART.seeds,{frameWidth:32,frameHeight:32});L.spritesheet('produce5','sprites/v26/icons/produce_v5.png',{frameWidth:32,frameHeight:32});L.spritesheet('seeds5','sprites/v26/icons/seed_packets.png',{frameWidth:32,frameHeight:32});
  L.spritesheet('carp','sprites/v17/chars/carpenter.png',{frameWidth:32,frameHeight:48});VILLS.forEach(v=>{if(v.file)L.spritesheet(v.key,'sprites/v17/chars/'+v.file.replace('villager_',''),{frameWidth:32,frameHeight:48})})}
const CROP3_ART={crops:'sprites/v20/crops_v17.png',prod:'sprites/v26/icons/produce_v17.png',seeds:'sprites/v26/icons/seeds_v17.png'};
Object.assign(ICON,{ore_copper:['mitems22',0],ore_iron:['mitems22',1],ore_gold:['mitems22',2],gem_amethyst:['mitems22',3],gem_emerald:['mitems22',4],gem_ruby:['mitems22',5],item_ore_copper:['mitems22',0],item_ore_iron:['mitems22',1],item_ore_gold:['mitems22',2],item_gem_amethyst:['mitems22',3],item_gem_emerald:['mitems22',4],item_gem_ruby:['mitems22',5],pickaxe:['mitems22',6],hudPick:['hudpick22',0],item_wool:['items22',0],item_cloth:['items22',1],item_rug:['items22',2],item_sweater:['items22',3],bld_loom:['items22',4],item_lavender:['items21',1],seed_lavender:['items21',2],item_soap:['items21',3],bld_museum:['items21',4],icSeedBag:['seedbag17',0],item_truffle:['truf21',0]});Object.assign(ICON,{item_corn:['produce17',0],item_blueberry:['produce17',1],item_cornbread:['produce17',2],item_bpie:['produce17',3],item_sunflower:['items19',0],seed_sunflower:['items19',1],item_muffin:['items19',2],bld_greenhouse:['items19',3],item_comm:['items19',4],seed_corn:['seeds17',0],seed_blueberry:['seeds17',1]});
Object.assign(ICON,{item_egg:['items7',0],item_custard:['items7',1],ui_quest:['items7',4]});Object.assign(ICON,{item_pumpkin:['produce5',0],item_strawberry:['produce5',1],seed_turnip:['seeds5',0],seed_carrot:['seeds5',1],seed_wheat:['seeds5',2],seed_pumpkin:['seeds5',3],seed_strawberry:['seeds5',4],item_bread:['millitems',0],item_flour:['millitems',1],bld_mill:['millitems',2]});
const MF={site:0,build:1,idle:2,work:3};
/* ---- Blender v6 set: forge, jam kitchen (96x128, origin px 48,112), blacksmith 32x48, tool tiers, jars, shop icons ---- */
function loadV6Art(L){const P='sprites/v6/';L.spritesheet('forge','sprites/v44/forge.png',{frameWidth:96,frameHeight:128});L.spritesheet('jamk','sprites/v44/jam_kitchen.png',{frameWidth:96,frameHeight:128});{const P7='sprites/v7/';L.spritesheet('coop7','sprites/v17/coop.png',{frameWidth:96,frameHeight:96});L.spritesheet('board7',P7+'notice_board.png',{frameWidth:64,frameHeight:64});L.spritesheet('items7','sprites/v26/icons/items_v7.png',{frameWidth:32,frameHeight:32});L.spritesheet('henW',P7+'hen_white.png',{frameWidth:24,frameHeight:24});L.spritesheet('henB',P7+'hen_brown.png',{frameWidth:24,frameHeight:24})}
  L.spritesheet('fx6',P+'fx_v6.png',{frameWidth:16,frameHeight:16});L.spritesheet('smithW','sprites/v46/greta_work.png',{frameWidth:48,frameHeight:48});L.spritesheet('tools6',P+'tool_tiers.png',{frameWidth:32,frameHeight:32});
  L.spritesheet('items6','sprites/v26/icons/items_v6.png',{frameWidth:32,frameHeight:32});L.spritesheet('hearts8','sprites/v8/hearts.png',{frameWidth:16,frameHeight:16});L.spritesheet('fr8','sprites/v26/icons/friendship.png',{frameWidth:32,frameHeight:32});L.spritesheet('paths8','sprites/v8/paths.png',{frameWidth:32,frameHeight:32});L.spritesheet('deco8','sprites/v8/deco.png',{frameWidth:32,frameHeight:48});L.spritesheet('decoT8','sprites/v8/deco_tall.png',{frameWidth:32,frameHeight:64});L.spritesheet('bench8','sprites/v8/bench.png',{frameWidth:64,frameHeight:48});L.spritesheet('trees8','sprites/v17/trees_season.png',{frameWidth:64,frameHeight:96});L.spritesheet('bush8','sprites/v8/bushes_season.png',{frameWidth:32,frameHeight:31/* the last row is empty; leaving it out keeps the top row from wrapping round to the bottom */});L.spritesheet('wdrop','sprites/v8/weather_drop.png',{frameWidth:8,frameHeight:16});L.spritesheet('rain29','sprites/v29/icon_rain.png',{frameWidth:32,frameHeight:32});L.spritesheet('w8','sprites/v8/weather_8.png',{frameWidth:8,frameHeight:8});L.spritesheet('fest9','sprites/v9/fest_deco.png',{frameWidth:32,frameHeight:64});L.image('bunt9','sprites/v9/fest_bunting.png');L.spritesheet('fui9','sprites/v26/icons/fest_ui.png',{frameWidth:32,frameHeight:32});L.spritesheet('barn11','sprites/v17/barn.png',{frameWidth:96,frameHeight:96});L.spritesheet('items11','sprites/v26/icons/items_v11.png',{frameWidth:32,frameHeight:32});['cowB:cow_brown','cowW:cow_white'].forEach(x=>{const[k,f]=x.split(':');L.spritesheet(k,'sprites/v11/'+f+'.png',{frameWidth:32,frameHeight:32})});Object.values(PET_KINDS).forEach(k=>L.spritesheet(k.tex,k.src,{frameWidth:32,frameHeight:32}));['petui:pet_ui','petmat:pet_mat'].forEach(x=>{const[k,f]=x.split(':');L.spritesheet(k,'sprites/v26/icons/'+f+'.png',{frameWidth:32,frameHeight:32})});L.spritesheet('shopui','sprites/v26/icons/shop_ui.png',{frameWidth:32,frameHeight:32})}
Object.assign(ICON,{item_jam:['items6',0],item_preserve:['items6',1],nails_bundle:['items6',3],nails_box:['items6',4],icPlay:['shopui',0],icAdSkip:['shopui',1],icAuto:['shopui',2],ui_refill_fish:['shopui',3],ui_refill_lumber:['shopui',4],ui_bonus_gold:['shopui',5],icShop:['shopui',7]});
Object.assign(ICON,{bld_creamery:['items23',0],item_cream:['items23',1],item_milk:['items11',0],item_cheese:['items11',1],item_butter:['items11',2],item_hay:['items11',3]});
Object.assign(ICON,{recBook:['rui12',0],recUnknown:['rui12',1],recCook:['rui12',2],recOk:['rui12',3],recNo:['rui12',4]});
Object.assign(ICON,{mat_scale:['petmat',0],mat_pearl:['petmat',1],mat_charm:['petmat',2],slotOpen:['petmat',3],slotLocked:['petmat',4],lockOn:['petmat',5],lockOff:['petmat',6],icReroll:['petmat',7],pawStar:['petmat',8],petBowl:['petui',0],petBed:['petui',1],icPaw:['petui',2]});
Object.assign(ICON,{heartF:['hearts8',0],heartE:['hearts8',2],heartBig:['fr8',0],giftBox:['fr8',2],recipeCard:['fr8',3],ribbon:['fr8',4],item_stew:['fr8',5],item_pie:['fr8',6]}); /* v8 friendship art */
const V6F={site:0,build:1,idle:2,work:3},TOOL_ROW={dibber:0,can:1,scythe:2},toolFrame=k=>TOOL_ROW[k]*3+toolLv(k)-1;

/* ---- Chicken coop placeholders (procedural, until a Blender set lands) ---- */
function makeCoopArt(sc){
  const ic=(k,fn,w=16,h=16)=>{const s=new PG(w,h);fn(s);s.outline('k');s.tex(sc,k)};
  ic('coopP',s=>{s.rect(4,18,36,20,'red');for(let x=6;x<40;x+=4)s.rect(x,18,1,20,'red2');s.rect(4,18,36,1,'#e8746f');
    for(let y=4;y<19;y++){const ins=Math.round((18-y)*1.2);s.rect(2+ins,y,40-ins*2,1,y%3===0?'s2':'s1')}s.rect(2,18,40,1,'s4');
    s.rect(17,26,10,12,'sw2');s.rect(18,27,8,11,'sw1');s.ell(22,23,3,2.5,'cr');s.ell(22,23,2,1.5,'sw2');
    s.rect(7,22,7,6,'cr');s.rect(8,23,5,4,'wa3');s.rect(10,23,1,4,'cr');s.rect(30,22,7,6,'cr');s.rect(31,23,5,4,'wa3');s.rect(33,23,1,4,'cr');
    s.line(26,38,34,42,'w2');s.line(26,39,34,43,'w1');s.rect(3,38,38,2,'s4');
    s.ell(36,36,2,1.2,'cr3');s.ell(8,37,1.5,1,'cr3')},44,44);
  ic('coopSite',s=>{s.ell(22,30,20,8,'s1');s.ell(22,30,17,6,'s3');[[5,24],[39,24],[5,36],[39,36]].forEach(([x,y])=>{s.rect(x,y-8,2,9,'w2');s.set(x,y-8,'red')});s.rect(14,26,16,3,'w1');s.rect(16,23,12,3,'w3');s.rect(18,31,9,3,'w1')},44,44);
  const hen=(k,peck)=>ic(k,s=>{const by=peck?6:5;s.ell(6,by+2,4,3,'wt');s.ell(8,by+3,2,2,'cr3');s.ell(peck?3:3,by-1+(peck?3:0),2,2,'wt');s.set(peck?1:1,by-1+(peck?3:0),'c1');s.set(peck?3:3,by-2+(peck?3:0),'red');s.set(peck?2:2,by-1+(peck?3:0),'k');s.set(9,by,'cr2');s.rect(5,by+5,1,2,'c1');s.rect(7,by+5,1,2,'c1')},11,12);
  hen('hen0',false);hen('hen1',true);
  ic('icSun',s=>{s.ell(5,5,3,3,'go');s.ell(5,5,2,2,'#ffe27a');[[5,0],[5,10],[0,5],[10,5],[1,1],[9,9],[1,9],[9,1]].forEach(([x,y])=>s.set(x,y,'go'))},11,11);
  ic('icBloom',s=>{[[5,2],[2,5],[8,5],[3,8],[7,8]].forEach(([x,y])=>s.ell(x,y,1.6,1.6,'pink'));s.ell(5,5,1.4,1.4,'go')},11,11);
  ic('heartE',s=>s.map(['.rr...rr.','rrrr.rrrr','rprrrrrrr','rrrrrrrrr','.rrrrrrr.','..rrrrr..','...rrr...','....r....'],{r:'#a08c8c',p:'#c4b4b4'},1,1),11,10);
  ic('item_stew',s=>{s.ell(8,10,6.5,4,'w1');s.rect(2,10,13,1,'w2');s.ell(8,8.5,5.5,2.2,'c1');s.ell(8,8.5,4,1.4,'c2');[[5,8],[10,9],[8,7]].forEach(([x,y])=>s.set(x,y,'lf'));s.set(7,9,'wt').set(11,8,'wt');s.rect(5,13,6,1,'w2');s.set(4,4,'wt').set(5,3,'wt').set(9,3,'wt').set(10,2,'wt')});
  ic('item_pie',s=>{s.ell(8,10,6.8,3.8,'#c98a4f');s.ell(8,9.2,6,3,'#e8b673');s.ell(8,9.2,4.5,2.2,'c1');for(let x=3;x<14;x+=2)s.set(x,12,'#a86a38');s.line(8,9,13,7,'#c98a4f');s.line(8,9,14,10,'#c98a4f');for(let y=7;y<=10;y++)for(let x=10;x<=14;x++)if((y-9)*5>(x-8)*-2&&(y-9)*6<(x-8)*1)s.set(x,y,null);s.set(6,8,'wt')});
  ic('item_egg',s=>{s.ell(8,9,4.5,5.5,'#c99a68');s.ell(7.5,8.5,3.8,4.8,'#e2b98a');s.ell(6.5,7,1.8,2.2,'#f3d9b6');s.set(6,6,'cr3').set(6,7,'cr3')}); /* brown egg: reads on white bubbles */
  ic('item_custard',s=>{s.rect(3,9,10,5,'wa3');s.rect(3,9,10,1,'wt');s.rect(4,13,8,1,'wa1');s.ell(8,8,5,2.5,'wh1');s.ell(8,7.5,4,1.8,'wh3');s.ell(8,7,2,.8,'c2');s.set(6,7,'wt')});
}
/* ---- Blacksmith + Jam Kitchen placeholders (procedural, until the Blender v6 set lands) ---- */
function makeLateArt(sc){
  const ic=(k,fn,w=16,h=16)=>{const s=new PG(w,h);fn(s);s.outline('k');s.tex(sc,k)};
  ic('forgeP',s=>{s.rect(4,20,40,24,'gr');for(let y=23;y<44;y+=5)for(let x=(y%10===3?5:9);x<43;x+=8)s.rect(x,y,6,1,'gr2');
    for(let y=8;y<21;y++){const ins=Math.round((20-y)*.5);s.rect(1+ins,y,40-ins,1,y%3===0?'#4c5560':'#5f6a76')}s.rect(1,20,42,1,'#3a424c');
    s.rect(32,0,8,20,'gr2');s.rect(32,0,8,2,'m1');s.rect(34,0,4,1,'#ff9a3a');
    s.rect(14,28,16,16,'k');s.rect(16,36,12,8,'#c4471f');s.rect(17,38,10,6,'#ff7a2a');s.rect(19,40,6,4,'#ffc04a');s.rect(14,28,16,2,'gr2');
    s.rect(33,36,10,3,'m2');s.rect(36,39,4,4,'m2');s.rect(34,43,8,1,'m2');s.rect(33,36,10,1,'m3');
    s.rect(5,30,6,10,'w2');s.rect(5,30,6,1,'w3');s.set(7,33,'m1').set(8,35,'m1')},48,46);
  ic('kitchP',s=>{s.rect(5,20,38,24,'cr');s.rect(5,20,38,2,'w2');s.rect(5,20,2,24,'w2');s.rect(41,20,2,24,'w2');s.rect(5,32,38,1,'w2');
    for(let y=6;y<21;y++){const ins=Math.round((20-y)*.9);s.rect(2+ins,y,44-ins*2,1,(y>>1)%2?'pink':'red')}s.rect(2,20,44,1,'red2');
    s.rect(34,1,6,12,'s2');s.rect(34,1,6,1,'s3');
    s.rect(21,32,8,12,'w4');s.rect(22,33,6,11,'#8a5532');s.set(27,38,'go');
    s.rect(9,24,9,7,'wa3');s.rect(9,27,9,1,'w2');s.rect(13,24,1,7,'w2');s.set(10,29,'red').set(11,29,'red').set(15,29,'c1').set(16,29,'c1');
    s.rect(31,24,9,7,'wa3');s.rect(31,27,9,1,'w2');s.rect(35,24,1,7,'w2');s.set(32,29,'red').set(37,29,'c1');
    s.rect(18,13,12,6,'w1');s.rect(18,13,12,1,'w3');s.ell(24,16,2,2,'red');s.set(24,13,'lf')},48,46);
  ic('smithP',s=>{s.rect(5,19,2,4,'#4a3a30');s.rect(9,19,2,4,'#4a3a30');s.rect(4,22,3,1,'k');s.rect(9,22,3,1,'k');
    s.rect(3,11,10,9,'#a83a3a');s.rect(5,12,6,8,'w4');s.rect(1,12,2,6,'sk');s.rect(13,12,2,6,'sk');
    s.rect(4,3,8,8,'sk');s.rect(4,2,8,2,'#3d2b2e');s.rect(4,8,8,3,'#7a4b30');s.set(6,6,'k').set(9,6,'k');
    s.rect(14,9,1,8,'w2');s.rect(13,7,3,3,'m2')},16,24);
  const jar=(k,fill,lid)=>ic(k,s=>{s.rect(4,5,8,10,'wa3');s.rect(5,6,6,8,fill);s.rect(5,6,1,7,'#ffffff');s.rect(3,3,10,3,lid);s.set(4,3,'wt').set(7,3,'wt').set(10,3,'wt').set(5,4,'wt').set(9,4,'wt');s.rect(5,9,6,3,'cr');s.set(8,10,fill)});
  jar('item_jam','red','red2');jar('item_preserve','c1','go');
}

function makeMillArt(sc){
  const ic=(k,fn,w=16,h=16,ol='k')=>{const s=new PG(w,h);fn(s);if(ol)s.outline(ol);s.tex(sc,k)};
  // mill body 56x66: stone base, timber tower, shingled cap; sails are a separate rotating sprite (hub at 28,22)
  ic('millBody',s=>{s.rect(8,40,40,24,'gr');for(let y=42;y<64;y+=5)for(let x=(y%10===2?9:13);x<47;x+=8){s.rect(x,y,6,1,'gr2');s.set(x+6,y-1,'gr2')}s.rect(8,40,40,2,'m1');
    for(let y=16;y<40;y++){const ins=Math.round((40-y)*.25);s.rect(12+ins,y,32-ins*2,1,y%5===0?'w2':'w1')}s.rect(14,26,28,1,'w4');
    for(let y=4;y<18;y++){const half=Math.round(6+(y-4)*1.15);s.rect(28-half,y,half*2,1,y%3===0?'red2':'red')}s.rect(26,1,4,4,'red2');s.set(27,1,'#e07a6a');
    s.rect(23,50,10,14,'w4');s.rect(24,51,8,13,'#8a5532');s.set(30,57,'go');s.rect(21,63,14,1,'gr2');
    s.rect(31,29,6,6,'cr');s.rect(32,30,4,4,'#ffe27a');s.rect(33,30,1,4,'cr');s.rect(32,32,4,1,'cr');
    // flour sacks
    s.ell(12,61,4,3.5,'cr');s.rect(10,57,4,1,'cr2');s.ell(45,61,3.5,3,'cr');s.set(11,60,'cr3').set(44,60,'cr3')},56,66);
  ic('millSails',s=>{const c=22;for(let a=0;a<4;a++){const ang=a*Math.PI/2+Math.PI/4,dx=Math.cos(ang),dy=Math.sin(ang),px=-dy,py=dx;
      for(let r=3;r<21;r++){s.set(c+dx*r,c+dy*r,'w4');if(r>6)for(let w=1;w<=5;w++){const col=(r%4===0||w===5)?'w2':'cr2';s.set(c+dx*r+px*w,c+dy*r+py*w,col)}}}
    s.ell(c,c,2.5,2.5,'w4');s.set(c,c,'go')},44,44);
  // build site: corner stakes, string, blueprint sign
  ic('millSite',s=>{[[2,20],[34,20],[6,30],[38,30]].forEach(([x,y])=>{s.rect(x,y-6,2,7,'w1');s.set(x,y-6,'w3')});s.line(3,15,35,15,'cr3');s.line(7,25,39,25,'cr3');s.line(3,15,7,25,'cr3');s.line(35,15,39,25,'cr3');
    s.rect(15,10,2,16,'w2');s.rect(9,2,14,10,'#4f80b3');s.rect(9,2,14,1,'#6ea3d8');s.rect(11,4,4,4,'wt');s.rect(12,3,2,1,'wt');s.rect(17,5,4,1,'wt');s.rect(17,7,3,1,'wt');s.rect(11,9,9,1,'#6ea3d8');
    s.ell(28,22,3,1.5,'s2');s.rect(26,20,4,1,'w1');s.rect(25,21,6,1,'w2')},42,32);
  ic('item_bread',s=>{s.ell(8,9,6.5,4.5,'#c98a3e');s.ell(8,8,6,3.6,'#e0a85a');s.rect(3,12,11,1,'#9a5f26');[4,7,10].forEach(x=>{s.line(x,6,x+2,9,'#f3d08a')});s.set(5,6,'#fff0c0').set(6,6,'#fff0c0')},16,16);
  ic('item_pumpkin',s=>{s.ell(8,10,6,4.5,'c1');s.ell(5,10,1.5,4,'c2');s.ell(11,10,1.5,4,'c2');s.rect(6,7,2,2,'c3');s.rect(7,3,2,4,'w4');s.ell(11,4,2,1.2,'lf')});
  ic('item_strawberry',s=>{s.ell(8,9,5,5,'red');s.rect(5,13,6,1,'red');s.rect(6,14,4,1,'red');s.set(8,15,'red');[[6,8],[10,8],[8,11],[5,11],[11,11]].forEach(([x,y])=>s.set(x,y,'go3'));s.set(6,6,'pink');s.ell(8,4,4,1.4,'lf');s.rect(7,1,2,3,'lf2')});
  ic('seed_pumpkin',s=>{s.rect(3,1,10,14,'cr');s.rect(3,1,10,3,'c1');s.rect(3,13,10,2,'cr2');s.ell(8,9,3,2.4,'c1');s.set(8,6,'w4')});
  ic('seed_strawberry',s=>{s.rect(3,1,10,14,'cr');s.rect(3,1,10,3,'red');s.rect(3,13,10,2,'cr2');s.ell(8,9,2.4,2.8,'red');s.set(7,8,'go3').set(9,10,'go3');s.rect(7,5,3,1,'lf')});
  ic('icSeedBag',s=>{/* burlap seed sack, tied neck, sprout peeking out */s.ell(8,10.5,5.6,4.6,'#7a5232');s.ell(8,10.5,4.8,3.9,'#c99a5c');s.rect(4,8,8,1,'#d9b077');s.ell(6.5,11,1.4,1.1,'#d9b077');
    s.rect(6,5,4,2,'#c99a5c');s.rect(5,5,1,2,'#7a5232');s.rect(10,5,1,2,'#7a5232');s.rect(5,6,6,1,'#a33a2e');s.set(11,7,'#a33a2e').set(12,8,'#a33a2e');
    s.rect(7,2,1,3,'#5d9e3a');s.rect(8,1,2,1,'#7cc24a');s.rect(5,2,2,1,'#7cc24a');s.set(9,2,'#5d9e3a');s.rect(6,14,4,1,'#5e3d24')});
  ic('bubbleS',s=>{s.rect(1,1,13,9,'wt');s.rect(0,2,15,7,'wt');s.rect(4,10,3,1,'wt');s.rect(4,11,2,1,'wt');s.set(4,12,'wt');
    [[7,2],[7,3],[6,4],[7,4],[8,4],[5,5],[6,5],[7,5],[8,5],[9,5],[6,6],[7,6],[8,6],[7,7]].forEach(([x,y])=>s.set(x,y,'go'));s.set(7,5,'go3')},15,14);
  ic('bubbleB',s=>{s.rect(1,1,17,13,'wt');s.rect(0,2,19,11,'wt');s.rect(5,14,3,1,'wt');s.rect(5,15,2,1,'wt');s.set(5,16,'wt')},19,17);
  // carpenter: flat cap, beard, leather apron, lantern in hand (3 frames like the old villagers)
  [0,1,2].forEach(f=>{const s=new PG(18,24);const lL=f===1?1:0,rL=f===2?1:0;
    s.rect(5,18,2,4-lL,'#5a4a3a');s.rect(9,18,2,4-rL,'#5a4a3a');s.rect(5,22-lL,2,1,'k');s.rect(9,22-rL,2,1,'k');
    s.rect(4,12,8,7,'#4f7f78');s.rect(5,13,6,6,'w2');s.rect(5,13,6,1,'w4');s.set(7,15,'m1').set(8,16,'m1');
    const aw=f===0?0:(f===1?-1:1);s.rect(3,13+aw,1,4,'#4f7f78');s.rect(12,13-aw,1,4,'#4f7f78');s.set(3,17+aw,'sk');s.set(12,17-aw,'sk');
    s.rect(13,16-aw,1,2,'gr2');s.rect(12,18-aw,4,4,'gr2');s.rect(13,19-aw,2,2,'#ffe27a');s.set(13,19-aw,'wt');
    s.rect(5,5,6,7,'sk');s.rect(5,9,6,3,'#b0703a');s.rect(6,9,4,1,'sk');s.set(6,8,'k').set(9,8,'k');s.set(7,10,'pink');
    s.rect(4,3,8,3,'#7a4b30');s.rect(4,5,10,1,'#5c3622');s.rect(5,3,3,1,'#9a6644');
    s.outline('k');s.tex(sc,'carp_'+f)});
  const p=(k,w,h,fn)=>{const s=new PG(w,h);fn(s);s.tex(sc,k)};
  p('pFlour',3,3,s=>{s.rect(0,1,3,1,'cr3');s.rect(1,0,1,3,'cr3');s.set(1,1,'wt')});
}

/* ================= FISHING ART (procedural placeholders until the Blender fishing set lands) ================= */
const HI=new Set(['token','fish_minnow','fish_perch','fish_carp','fish_trout','fish_koi','fish_moonfin','fish_crystal_pike','fish_sun_koi']); // 32px Blender sprites shown at half scale like v1
const inPond=(x,y,m=0)=>x>PC0*TS-m&&x<(PC1+1)*TS+m&&y>PR0*TS-m&&y<(PR1+1)*TS+m;
const FDECOR=[];
function planFishDecor(){const R=rng(17),used=[];const ok=(x,y,d)=>used.every(([a,b])=>Math.hypot(a-x,b-y)>d);
  for(let i=0;i<420;i++){const x=R()*PW,y=30+R()*(PH-30);if(inPond(x,y,10))continue;if(x>SX-30&&x<SX+30&&y>SY-60&&y<SY+8)continue;if(y>DR*TS-6&&y<DR*TS+26&&x<PC0*TS+4)continue;
    const near=x>FOCUS_X-110&&x<FOCUS_X+110&&y>FOCUS_Y-90&&y<FOCUS_Y+90,roll=R();const k=near?(roll<.6?'bush':roll<.85?'rock':'stump'):(roll<.6?'tree'+(R()<.5?0:1):roll<.85?'bush':'rock');
    if(!ok(x,y,k.startsWith('tree')?22:13))continue;FDECOR.push({k,x:Math.round(x),y:Math.round(y)});used.push([x,y])}}
// props on water tiles [frame, col, row]; kept clear of the dock and the casting zone
const FPROPS=[['reeds',11,11],['reeds',39,12],['reeds',25,20],['reeds',12,19],['reeds_small',30,11],['reeds_small',38,19],['reeds_small',17,20],['pond_rock',34,16],['lily_pad_flower',19,18],['lily_pad_flower',36,14]];
const RPROPS=[['reeds',11,11],['reeds',39,11],['reeds',12,20],['rock',20,13],['rock',33,18],['reeds',27,20],['reeds',38,20],['reeds',18,11]],RWILLOW=[[20,9],[9,9],[34,9],[17,23]];
const FLILY=[['lily_pad',22,17],['lily_pad',28,13],['lily_pad',14,17],['lily_pads_small',32,19],['lily_pads_small',26,11],['lily_pad',36,20]];
function makeFishArt(sc){
  const ic=(k,fn,w=16,h=16)=>{const s=new PG(w,h);fn(s);s.outline('k');s.tex(sc,k)};
  // grass ground around the pond (the pond itself is Blender water + shore tiles), with a little path to the dock
  const R=rng(31),bg=new PG(PW,PH),G1='#7db346';
  for(let i=0;i<bg.d.length;i++){const r=R();bg.d[i]=r<.07?PAL.g2:r<.11?PAL.g3:G1}
  for(let i=0;i<1900;i++){const x=R()*PW|0,y=R()*PH|0,c=R()<.5?'g2':'g4';bg.set(x-1,y-1,c).set(x,y,c).set(x+1,y-1,c);if(R()<.4)bg.set(x,y-2,'g3')}
  for(let x=0;x<PC0*TS+4;x++){const e=Math.sin(x*.3)*1.2;for(let y=DR*TS-2;y<DR*TS+20;y++)if(y>DR*TS+e&&y<DR*TS+17-e){const r=R();bg.set(x,y,r<.08?'path2':r<.12?'path3':'path')}}
  for(let i=0;i<260;i++){const x=R()*PW|0,y=R()*PH|0;if(inPond(x,y,4))continue;if(y>DR*TS-4&&y<DR*TS+20&&x<PC0*TS+6)continue;const pc=['wt','pink','go','#b7a6f2'][R()*4|0];bg.set(x,y,pc).set(x-1,y,pc).set(x+1,y,pc).set(x,y-1,pc).set(x,y+1,pc).set(x,y,pc==='go'?'#e07a2c':'go')}
  bg.tex(sc,'pondGround');
  ic('tv',s=>{s.rect(1,4,12,8,'gr2');s.rect(2,5,8,6,'wa1');s.rect(3,6,3,1,'wa3');s.set(11,6,'go').set(11,8,'red');s.line(4,3,2,0,'gr2');s.line(9,3,11,0,'gr2')},14,13);
  ic('arrowL',s=>s.map(['....w.....','...ww.....','..wwwwwwww','.wwwwwwwww','..wwwwwwww','...ww.....','....w.....'],{w:'wt'},1,2),12,11);
  ic('hookIc',s=>{s.rect(5,1,1,8,'m1');s.rect(6,1,1,8,'m2');s.line(5,9,3,11,'m1');s.line(6,9,4,12,'m2');s.line(2,11,1,8,'m1');s.set(1,7,'m3');s.ell(5.5,1.5,1.4,1.2,'red')},10,14);
  ic('bait',s=>{s.ell(6,7,3.5,2.2,'pink');s.ell(6,7,1.5,1,'#f6b0d0');s.line(9,7,11,5,'m1');s.set(3,6,'k');s.set(10,2,'go3').set(11,3,'go3').set(9,3,'go3')},13,12);
  /* an idle production building: three small z's going up. Drawn at half scale, like the building art */ic('zzz',s=>{const z=(x,y,n)=>{for(let i=0;i<n;i++)s.set(x+i,y,'#f4f1ff').set(x+i,y+n-1,'#f4f1ff');for(let i=1;i<n-1;i++)s.rect(x+n-2-i,y+i,2,1,'#f4f1ff')};z(1,13,7);z(9,7,6);z(16,1,5)},22,21);
  ic('dot',s=>{s.ell(4,4,3.4,3.4,'red');s.set(3,2,'#f6b0a2')},9,9);
  ic('bubble0',s=>{s.rect(1,1,13,9,'wt');s.rect(0,2,15,7,'wt');s.rect(4,10,3,1,'wt');s.rect(4,11,2,1,'wt');s.set(4,12,'wt')},15,14);
  {const s=new PG(17,7);for(let a=0;a<Math.PI*2;a+=.08)s.set(8+Math.cos(a)*7.5,3+Math.sin(a)*2.6,'wa3');s.tex(sc,'ring')}
  {const s=new PG(12,5);s.ell(6,2,5,1.6,'#1d3550');s.tex(sc,'fshadow')}
  {const s=new PG(2,2);s.rect(0,0,2,2,'wa3');s.set(0,0,'wt');s.tex(sc,'pSplash')}
  {const s=new PG(12,12);s.rect(1,0,10,12,'k');s.rect(0,1,12,10,'k');s.rect(1,1,10,9,'#5fb8b0');s.rect(1,1,10,1,'#a5e6df');s.rect(1,9,10,2,'#367a7c');s.tex(sc,'btnT')}
}
/* ================= LUMBER ART (Blender forest set v3-lumber, 32px shown at half scale; a few procedural bits) ================= */
const LDECOR=[];
const inClear=(x,y)=>{const dx=(x-230)/118,dy=(y-160)/86;return dx*dx+dy*dy<1};
// decor key -> [sheet, frame, origin y]
const LPROP={bush:['lprops',0,.84],berry:['lprops',1,.84],fern:['lprops',2,.84],mush:['lprops',3,.84],mushG:['lprops',4,.84],rock:['lprops',5,.84],logpile:['lprops',6,.84],bgPine:['lbg',0,.9],bgOak:['lbg',1,.9]};
function planLumDecor(){const R=rng(23),used=[];const ok=(x,y,d)=>used.every(([a,b])=>Math.hypot(a-x,b-y)>d);
  for(let i=0;i<1800;i++){const x=R()*LW,y=16+R()*(LH-4);
    if(inClear(x,y)){if(R()<.88)continue;
      if(Math.abs(x-TRX-10)<44&&Math.abs(y-TRY)<26)continue;if(Math.abs(x-LSX-8)<36&&y>LSY-50&&y<LSY+16)continue;if(Math.abs(x-LPX)<22&&Math.abs(y-TRY)<16)continue;
      if(y>LSY-6&&y<LSY+22&&x<LSX)continue;if(Math.abs(y-(LSY+8+(x-LSX)*.3))<12&&x>LSX&&x<LPX)continue;
      const k=['fern','mush','rock','bush','fern','berry','mushG'][R()*7|0];if(!ok(x,y,18))continue;LDECOR.push({k,x:Math.round(x),y:Math.round(y)});used.push([x,y]);continue}
    if(y>LSY-4&&y<LSY+20&&x<120)continue; // keep the path in from the left clear
    const k=R()<.55?'bgPine':'bgOak';if(!ok(x,y,16))continue;LDECOR.push({k,x:Math.round(x),y:Math.round(y)});used.push([x,y])}}
function loadLumArt(L){const P='sprites/lumber/';
  L.spritesheet('ltree','sprites/v20/lumber/tree.png',{frameWidth:64,frameHeight:96});L.spritesheet('lbg','sprites/v20/lumber/forest_bg.png',{frameWidth:64,frameHeight:96});
  L.spritesheet('lprops','sprites/v20/lumber/forest_props.png',{frameWidth:32,frameHeight:48});L.spritesheet('lchips',P+'chips.png',{frameWidth:16,frameHeight:16});
  L.spritesheet('litems','sprites/v26/icons/lumber_items.png',{frameWidth:32,frameHeight:32});L.spritesheet('lfarmer',P+'farmer_chop.png',{frameWidth:96,frameHeight:80});
  L.spritesheet('ljk','sprites/v17/chars/lumberjack.png',{frameWidth:32,frameHeight:48});L.spritesheet('stand_oakley','sprites/v39/stand_oakley.png',{frameWidth:64,frameHeight:96});
  L.spritesheet('lground','sprites/v20/lumber/forest_ground.png',{frameWidth:32,frameHeight:32})}
Object.assign(ICON,{ilog:['litems',0],iplank:['litems',1],inails:['litems',2],iaxe:['litems',3],iaxe1:['litems',4],iaxe2:['litems',5],ljack:['ljk',0]});
function makeLumArt(sc){
  const C=c=>PAL[c]||c;
  const ic=(k,fn,w=16,h=16)=>{const s=new PG(w,h);fn(s);s.outline('k');s.tex(sc,k)};
  // ---- forest floor baked from the Blender 32px tiles (16 world px each): mixed floor, path cells, darker shade under the trees ----
  {const R=rng(57),t=sc.textures.createCanvas('forestGround',LW,LH),ctx=t.getContext(),src=sc.textures.get('lground').getSourceImage();ctx.imageSmoothingEnabled=false;
    const pts=[[0,LSY+6],[80,LSY+8],[140,LSY+10],[LSX+6,LSY+12],[205,LSY+24],[LPX-6,TRY+4]];
        for(let r=0;r*16<LH;r++)for(let c=0;c*16<LW;c++){const q=R(),f=q<.6?0:q<.8?1:2;ctx.drawImage(src,f*32,0,32,32,c*16,r*16,16,16)}
    // soft shade under the trees (elliptical vignette around the clearing)
    ctx.save();ctx.translate(230,160);ctx.scale(1,86/118);const gr=ctx.createRadialGradient(0,0,80,0,0,150);gr.addColorStop(0,'rgba(20,50,30,0)');gr.addColorStop(1,'rgba(20,50,30,.3)');ctx.fillStyle=gr;ctx.fillRect(-400,-500,800,1000);ctx.restore();
    // smooth dirt path textured with the Blender path tile
    const pc=document.createElement('canvas');pc.width=16;pc.height=16;const px=pc.getContext('2d');px.imageSmoothingEnabled=false;px.drawImage(src,96,0,32,32,0,0,16,16);
    const line=(w,style)=>{ctx.beginPath();ctx.moveTo(pts[0][0],pts[0][1]);pts.slice(1).forEach(([x,y])=>ctx.lineTo(x,y));ctx.lineWidth=w;ctx.lineCap='round';ctx.lineJoin='round';ctx.strokeStyle=style;ctx.stroke()};
    line(15,'rgba(90,60,30,.35)');line(12,ctx.createPattern(pc,'repeat'));
    t.refresh()}
  ic('pip0',s=>s.ell(3,3,2.6,2.6,'#5b3f33'),7,7);ic('pip1',s=>{s.ell(3,3,2.6,2.6,'go');s.set(2,2,'go3')},7,7);
  const p=(k,w,h,fn)=>{const s=new PG(w,h);fn(s);s.tex(sc,k)};
  p('pBark',2,2,s=>{s.rect(0,0,2,2,'w4');s.set(0,0,'w2')});p('pDust',2,2,s=>{s.rect(0,0,2,2,'path3');s.set(1,1,'path')});p('pGlow',2,2,s=>{s.rect(0,0,2,2,'#f5e27a');s.set(0,0,'wt')});
  // wood-orange button 9-slice
  {const s=new PG(12,12);s.rect(1,0,10,12,'k');s.rect(0,1,12,10,'k');s.rect(1,1,10,9,'#d9823a');s.rect(1,1,10,1,'#f4b56f');s.rect(1,9,10,2,'#9a5520');s.tex(sc,'btnO')}
}
/* Every trader who stands inside a stand (Rob, Dec 23: nobody clips through one). One rule: back wall, then the trader, then the front, and the
   roof is part of the front. up = how high the trader's feet are off the ground line, so the face sits between the roof's edge and the counter;
   the picture is cut at the knees, behind the counter. The art: frame 0 back wall, 1 roof + posts + counter, 2 the whole empty stand. */
const TRADERS={gus:['monger',8],oakley:['ljk',7],gemma:['miner22',8],opal:['jeweler27',6],mabel:['mabel',0]};
function traderStand(sc,k,x,y,O=o=>o){const [who,up]=TRADERS[k],put=(key,f,dy,d)=>O(sc.add.image(x,y-dy,key,f).setScale(.5).setOrigin(.5,1).setDepth(d)),art='stand_'+k;put(art,0,0,y-.02);
  const npc=put(who,0,up,y-.01).setCrop(0,0,32,40),front=put(art,1,0,y);sc.tweens.add({targets:npc,scaleY:.51,duration:1200,yoyo:true,repeat:-1,ease:'Sine.InOut'});castShade(sc,front);return{npc,front}}
/* top and bottom bar art (Rob, Dec 23), 32x32 pictures used exactly as he made them */
function loadBarArt(L){L.image('barInv','sprites/v46/inventory_backpack.png');L.image('barSeeds','sprites/v46/seeds_pouch.png');LEVEL_TIERS.forEach(t=>L.image(t.art,`sprites/v46/${t.art}.png`))}
function loadFishArt(L){loadBarArt(L);Object.keys(TACKLE).forEach(k=>{const s=k.split('_')[0];if(s==='bob')L.spritesheet(k,`sprites/v60/${k}.png`,{frameWidth:16,frameHeight:16});if(s==='rod')['m','f'].forEach(g=>L.spritesheet(`${k}_${g}`,`sprites/v60/${k}_${g}.png`,{frameWidth:96,frameHeight:80}))});L.spritesheet('rodic60','sprites/v60/rod_icons.png',{frameWidth:32,frameHeight:32});L.spritesheet('dock60','sprites/v60/dock_props.png',{frameWidth:32,frameHeight:48});L.spritesheet('mount60','sprites/v60/mounted_fish.png',{frameWidth:32,frameHeight:48});L.spritesheet('pondfish','sprites/v60/pond_fish.png',{frameWidth:34,frameHeight:34});L.spritesheet('tailor47','sprites/v47/tailor.png',{frameWidth:96,frameHeight:96});L.spritesheet('tailoric47','sprites/v47/bld_tailor.png',{frameWidth:32,frameHeight:32});FarmerJackFishingMaps.preload(L);Object.entries(LOOK_MASKS).forEach(([k,f])=>L.image(k+'_mask',f));/* v31 Mayor Maple + Old Grange Hall (Rob): walk rows down/left/right/up; hall = 0-5 rooms restored, 6 festival; house site/done; crate empty/full */Object.entries({mayor31:['mayor_maple_walk',32,48],mayorP31:['mayor_portraits',96,96],mayorH31:['mayor_house',96,96],hall31:['grange_hall',128,128],crate31:['donation_crate',32,48]}).forEach(([k,[f,w,h]])=>L.spritesheet(k,`sprites/v31/${f}.png`,{frameWidth:w,frameHeight:h}));L.spritesheet('stamp37','sprites/v37/stamp_decor.png',{frameWidth:32,frameHeight:48});L.image('stampcard37','sprites/v37/stamp_card_full.png');L.image('stampcardE37','sprites/v37/stamp_card_empty.png');L.image('stampmark37','sprites/v37/stamp_mark.png');L.image('icStamp','sprites/v37/icon_stamp.png');L.image('icStampCard','sprites/v37/icon_stamp_card.png');L.image('vane31','sprites/v31/golden_weathervane.png');/* v48 Dash the mail carrier (Rob): walk rows down/left/right/up; poses: letter in hand, salute, bow */[['dash48','dash_walk',32,48],['dashP48','dash_portraits',96,96],['dashR48','dash_reactions',32,48]].forEach(([k,f,w,h])=>L.spritesheet(k,`sprites/v48/${f}.png`,{frameWidth:w,frameHeight:h}));/* v50 Tatters the scarecrow (Rob): rows down/left/right/up, each standing, bent peg, in the air; wave, hat, shy; his post for clear, rain, snow */[['tat50','hop',32,48],['tatPt50','portraits',96,96],['tatR50','reactions',32,48],['tatP50','weather_post',32,64]].forEach(([k,f,w,h])=>L.spritesheet(k,`sprites/v50/tatters_${f}.png`,{frameWidth:w,frameHeight:h}));/* v51 Lark the fiddler (Rob): rows down/left/right/up; playing on his stump; the icon for 'follow the seasons' */[['lark51','lark_walk',32,48],['larkPt51','lark_portraits',96,96],['larkP51','lark_playing',32,48],['icYear','seasons_icon',32,32]].forEach(([k,f,w,h])=>L.spritesheet(k,`sprites/v51/${f}.png`,{frameWidth:w,frameHeight:h}));/* v52 Quill the keeper of records (Rob; his portrait is in v49): rows down/left/right/up; ledger, glasses, ribbon, bow */[['quill52','walk'],['quillR52','reactions']].forEach(([k,f])=>L.spritesheet(k,`sprites/v52/quill_${f}.png`,{frameWidth:32,frameHeight:48}));/* v53 Vivi the painter (Rob): rows down/left/right/up; brush up, down; framing hands, squint, palette; her and the easel in one picture for Build mode; the shutter */[['vivi53','vivi_walk',32,48],['viviPt53','vivi_portraits',96,96],['viviP53','vivi_paint',32,48],['viviR53','vivi_reactions',32,48],['viviSet53','vivi_set',64,48],['icShutter','shutter_icon',32,32]].forEach(([k,f,w,h])=>L.spritesheet(k,`sprites/v53/${f}.png`,{frameWidth:w,frameHeight:h}));L.image('easel53','sprites/v53/vivi_easel.png');
  L.image('mailbub48','sprites/v48/dash_mail_unread.png');L.image('icLetter','sprites/v48/dash_letter_icon.png');L.spritesheet('ostand32','sprites/'+STAND.file,{frameWidth:STAND.fw,frameHeight:STAND.fh});/* villagers' order stand (Rob's art), see STAND */L.spritesheet('mineup34','sprites/v34/mine_upgrades.png',{frameWidth:32,frameHeight:32});[['icMayorH','mayor_house'],['icHall','grange_hall'],['icCrate','donation_crate'],['icVane','golden_weathervane']].forEach(([k,f])=>L.image(k,`sprites/v31/${f}_icon.png`));/* v25 layered farmer */['farm','fish','chop','mine'].forEach(X=>['body_m','body_f','hair_1','hair_2','hair_3','hair_4','hat_straw','hat_cap','hat_beanie'].concat([1,2,3,4].flatMap(h=>['straw','cap','beanie'].map(t=>'hair_'+h+'_'+t))).forEach(n=>{L.image('lk25_'+X+'_'+n,'sprites/v25/farmer/'+X+'_'+n+'.png');L.image('lk25_'+X+'_'+n+'_mask','sprites/v25/farmer/'+X+'_'+n+'_mask.png')}));L.spritesheet('lkui','sprites/v25/farmer/creator_ui.png',{frameWidth:32,frameHeight:32});L.spritesheet('satchel26','sprites/v26/icons/satchel.png',{frameWidth:32,frameHeight:32});L.spritesheet('wish26','sprites/v26/icons/wish_fountain.png',{frameWidth:32,frameHeight:32});L.spritesheet('bldic26','sprites/v26/icons/bld_icons.png',{frameWidth:32,frameHeight:32});L.spritesheet('hearts32','sprites/v26/icons/hearts32.png',{frameWidth:32,frameHeight:32});L.spritesheet('hammer26','sprites/v26/icons/icon_hammer.png',{frameWidth:32,frameHeight:32});L.spritesheet('pick26','sprites/v26/icons/hud_pick.png',{frameWidth:32,frameHeight:32});L.spritesheet('seedbag26','sprites/v26/icons/seed_bag.png',{frameWidth:32,frameHeight:32});L.spritesheet('quill49','sprites/v49/quill_portraits.png',{frameWidth:96,frameHeight:96});L.spritesheet('portr27','sprites/v27/portraits_new.png',{frameWidth:96,frameHeight:96});L.spritesheet('ped28','sprites/v28/peddler/peddler_wagon.png',{frameWidth:96,frameHeight:64});L.spritesheet('ped28p','sprites/v28/peddler/peddler.png',{frameWidth:32,frameHeight:48});L.spritesheet('townic27','sprites/v27/town_icons.png',{frameWidth:32,frameHeight:32});L.spritesheet('jewel27','sprites/v27/jewelry.png',{frameWidth:32,frameHeight:32});L.spritesheet('stand_opal','sprites/v39/stand_opal.png',{frameWidth:64,frameHeight:72});L.spritesheet('jeweler27','sprites/v27/town/jeweler.png',{frameWidth:32,frameHeight:48});L.spritesheet('exo26','sprites/v26/exotics.png',{frameWidth:32,frameHeight:32});L.spritesheet('exoseed26','sprites/v26/exotic_seeds.png',{frameWidth:32,frameHeight:32});L.spritesheet('exog26','sprites/v26/exotic_goods.png',{frameWidth:32,frameHeight:32});L.spritesheet('ghg26','sprites/v26/gh_grow.png',{frameWidth:32,frameHeight:32});L.spritesheet('comp24','sprites/v24/compost.png',{frameWidth:32,frameHeight:48});L.spritesheet('wui24','sprites/v26/icons/wagon_ui.png',{frameWidth:32,frameHeight:32});L.spritesheet('dig24','sprites/v24/dig.png',{frameWidth:16,frameHeight:16});L.spritesheet('star24','sprites/v24/star.png',{frameWidth:48,frameHeight:16});L.spritesheet('hammer21','sprites/v21/icon_hammer.png',{frameWidth:32,frameHeight:32});L.image('hudpod','sprites/v21/hud_pod.png');L.spritesheet('crops5','sprites/v21/crops_lavender.png',{frameWidth:32,frameHeight:48});L.spritesheet('items21','sprites/v26/icons/items_v21.png',{frameWidth:32,frameHeight:32});L.spritesheet('mus21','sprites/v21/museum.png',{frameWidth:96,frameHeight:96});L.spritesheet('troph21','sprites/v21/trophies.png',{frameWidth:32,frameHeight:32});L.image('snowman21','sprites/v21/winter_snowman.png');L.image('lant21','sprites/v21/winter_lantern_string.png');L.spritesheet('leaf21','sprites/v21/autumn_leaf_piles.png',{frameWidth:32,frameHeight:32});L.spritesheet('petal21','sprites/v21/spring_petals.png',{frameWidth:32,frameHeight:32});L.spritesheet('sheep22','sprites/v22/sheep.png',{frameWidth:32,frameHeight:32});L.spritesheet('loom22','sprites/v22/loom.png',{frameWidth:96,frameHeight:96});L.spritesheet('cream23','sprites/v44/creamery.png',{frameWidth:96,frameHeight:96});/* Dec 21 Bakery pack (Rob): 0 site, 1 idle, 2 baking; icon; Free ribbon; speech bubble body+tail */SEASONS.forEach((s,i)=>{L.image('wood36'+i,`sprites/v36/forest_cover_${s}.png`);L.image('woodrim36'+i,`sprites/v36/forest_edge_${s}.png`)});L.image('landsign36','sprites/v36/land_sign.png');L.image('icLand','sprites/v36/land_icon.png');['pantry','fish','mine','greenhouse','golden'].forEach(k=>L.image('wing_'+k,`sprites/v41/wing_${k}.png`));L.image('slotDash','sprites/v41/slot_empty.png');/* v42 Build mode pictures: what a button takes away, storage, put back */L.spritesheet('build42','sprites/v42/build_icons.png',{frameWidth:32,frameHeight:32});/* v43 bottom bar: map and basket */[['barmap43','bar_map'],['barbasket43','bar_basket'],['again43','again']].forEach(([k,f])=>L.spritesheet(k,`sprites/v43/${f}.png`,{frameWidth:32,frameHeight:32}));['pantry_shelf','fish_tank','crystal_geode','orchid_terrarium','golden_sheaf'].forEach(k=>L.spritesheet('keep_'+k,`sprites/v41/keepsake_${k}.png`,{frameWidth:32,frameHeight:48}));L.image('icRibbon','sprites/v40/icon_ribbon.png');L.image('ribOn','sprites/v40/ribbon_mark_16.png');L.image('ribOff','sprites/v40/ribbon_mark_16_off.png');[['ribbon_post',32,48],['golden_scarecrow',32,64],['ribbon_arch',64,80],['farmer_statue',64,96]].forEach(([k,w,h])=>L.spritesheet(k,`sprites/v40/${k}.png`,{frameWidth:w,frameHeight:h}));L.image('icDrive','sprites/v39/drive_token.png');L.image('icDriveD','sprites/v39/drive_token_decor.png');L.spritesheet('drive39','sprites/v39/drive_decor.png',{frameWidth:32,frameHeight:48});L.spritesheet('koi35','sprites/v35/koi_pond.png',{frameWidth:112,frameHeight:112});/* Rob's Moonlit Koi Pond: 32 frames, 160 ms each *//* Rob's Moonlit Garden pieces, 32 px a tile like the pond */[['wisteria_arch',64,80],['moonlit_bench',64,48],['lantern_pillar',32,48],['wisteria_flower_bowl',32,40],['moonstone_stepping_path',32,32],['flowering_miniature_tree',48,56]].forEach(([k,w,h])=>L.spritesheet(k,`sprites/v38/${k}.png`,{frameWidth:w,frameHeight:h}));L.spritesheet('bake30','sprites/v30/bakery.png',{frameWidth:96,frameHeight:96});L.spritesheet('bakeic30','sprites/v30/bakery_icon.png',{frameWidth:32,frameHeight:32});L.image('freeTag','sprites/v30/free_badge.png');L.spritesheet('bubble30','sprites/v30/speech_bubble.png',{frameWidth:24,frameHeight:24});L.spritesheet('items23','sprites/v26/icons/items_v23.png',{frameWidth:32,frameHeight:32});L.spritesheet('farmhouse23','sprites/v23/farmhouse_v23.png',{frameWidth:160,frameHeight:144});L.spritesheet('fanf23','sprites/v23/fanfare.png',{frameWidth:64,frameHeight:64});L.spritesheet('items22','sprites/v26/icons/items_v22.png',{frameWidth:32,frameHeight:32});L.spritesheet('minebg22','sprites/v22/mine_bg.png',{frameWidth:16,frameHeight:16});L.image('msup22','sprites/v22/mine_support.png');L.spritesheet('orerock22','sprites/v22/ore_rock.png',{frameWidth:64,frameHeight:64});L.spritesheet('miner22','sprites/v22/miner.png',{frameWidth:32,frameHeight:48});L.spritesheet('stand_gemma','sprites/v39/stand_gemma.png',{frameWidth:64,frameHeight:96});L.spritesheet('fmine22','sprites/v22/farmer_mine.png',{frameWidth:96,frameHeight:80});L.spritesheet('mitems22','sprites/v26/icons/mine_items.png',{frameWidth:32,frameHeight:32});L.image('hudpick22','sprites/v22/hud_pick.png');L.spritesheet('bird23','sprites/v23/bird.png',{frameWidth:16,frameHeight:16});L.spritesheet('squir23','sprites/v23/squirrel.png',{frameWidth:24,frameHeight:24});L.spritesheet('bfly23','sprites/v23/butterfly.png',{frameWidth:8,frameHeight:8});L.spritesheet('rabbit23','sprites/v23/rabbit.png',{frameWidth:16,frameHeight:16});L.spritesheet('duck23','sprites/v23/duck.png',{frameWidth:16,frameHeight:16});L.spritesheet('gdeco23','sprites/v23/ground_decor.png',{frameWidth:32,frameHeight:32});L.spritesheet('pig21','sprites/v21/pig_truffle.png',{frameWidth:32,frameHeight:32});L.spritesheet('fount21','sprites/v21/fountain.png',{frameWidth:64,frameHeight:64});L.spritesheet('truf21','sprites/v26/icons/item_truffle.png',{frameWidth:32,frameHeight:32});L.spritesheet('seedbag17','sprites/v17/seed_bag.png',{frameWidth:32,frameHeight:32});L.spritesheet('portr','sprites/v18/portraits.png',{frameWidth:96,frameHeight:96});L.spritesheet('hud13','sprites/v26/icons/hud_icons.png',{frameWidth:32,frameHeight:32});L.spritesheet('farmhouse13','sprites/v17/farmhouse.png',{frameWidth:128,frameHeight:112});L.spritesheet('home13','sprites/v13/home_ui.png',{frameWidth:32,frameHeight:32});L.spritesheet('sprk','sprites/v13/sprinkler.png',{frameWidth:32,frameHeight:48});L.spritesheet('hive','sprites/v14/beehive.png',{frameWidth:32,frameHeight:48});L.spritesheet('bee14','sprites/v14/bee.png',{frameWidth:8,frameHeight:8});L.spritesheet('items14','sprites/v26/icons/items_v14.png',{frameWidth:32,frameHeight:32});L.spritesheet('ftree14','sprites/v15/fruit_trees.png',{frameWidth:64,frameHeight:96}); /* v13 Blender HUD icons */const P='sprites/fishing/';{const V='sprites/v12/';for(let i=0;i<4;i++)L.image('rwater_'+i,V+'sprites/river_water_'+i+'.png');L.spritesheet('rbank',V+'river_tiles.png',{frameWidth:32,frameHeight:32});L.image('willow',V+'willow.png');L.image('nreeds',V+'river_props.png');L.image('rrock',V+'river_rock.png');{const V='sprites/v19/';for(let i=0;i<4;i++)L.image('lwater_'+i,V+'sprites/lake_water_'+i+'.png');L.spritesheet('lbank',V+'lake_tiles.png',{frameWidth:32,frameHeight:32});L.image('lpine',V+'lake_pine.png');L.image('lrock',V+'lake_rock.png');L.image('lboat',V+'lake_boat.png');L.image('lcat',V+'lake_props.png');L.spritesheet('crops4',V+'crops_v19.png',{frameWidth:32,frameHeight:48});L.spritesheet('items19','sprites/v26/icons/items_v19.png',{frameWidth:32,frameHeight:32});L.spritesheet('gh19',V+'greenhouse.png',{frameWidth:96,frameHeight:96})}L.spritesheet('rui12','sprites/v26/icons/recipe_ui.png',{frameWidth:32,frameHeight:32});L.spritesheet('tprops',V+'town_props.png',{frameWidth:64,frameHeight:64});L.spritesheet('stand_mabel','sprites/v39/stand_mabel.png',{frameWidth:64,frameHeight:64});L.spritesheet('mabel','sprites/v20/chars/mabel.png',{frameWidth:32,frameHeight:48})}
  L.spritesheet('ffarmer',P+'farmer_fishing.png',{frameWidth:96,frameHeight:80});L.spritesheet('fbob',P+'bobber.png',{frameWidth:16,frameHeight:16});
  L.spritesheet('fdock','sprites/v20/fishing/dock.png',{frameWidth:32,frameHeight:64});L.spritesheet('fprops','sprites/v20/fishing/pond_props.png',{frameWidth:32,frameHeight:48});L.spritesheet('flily','sprites/v20/fishing/lily_pads.png',{frameWidth:32,frameHeight:32});
  L.spritesheet('monger','sprites/v17/chars/monger.png',{frameWidth:32,frameHeight:48});L.spritesheet('stand_gus','sprites/v39/stand_gus.png',{frameWidth:64,frameHeight:96});L.spritesheet('fitems',P+'fishing_items.png',{frameWidth:32,frameHeight:32});
  for(let i=0;i<4;i++)L.image('water_'+i,'sprites/v20/fishing/water_'+i+'.png');
  ['n','s','w','e','nw','ne','sw','se'].forEach(k=>L.image('shore_'+k,'sprites/v20/fishing/shore_'+k+'.png'));
  Object.keys(FISH).forEach(k=>L.image('fish_'+k,FISH[k].src?'sprites/'+FISH[k].src+'/sprites/fish_'+k+'.png':P+'fish_'+k+'.png'));L.image('token',P+'token_fishy.png')}
