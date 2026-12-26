/* ================= EVENING LIGHTS ================= */
/* Every light comes from something in the art: a window, a lantern, a fire. LIGHTS says where those are in each picture, per frame
   ('*' = every frame). castShade hands each standing piece to lightUp, which gives it up to three pictures made from its own pixels:
   lit  = the panes and lamps themselves, warm instead of dark. Just in front of the piece, so people and trees still cover it;
   glow = the soft light around them, over the night tint. SCREEN, and lights that overlap are joined, so nothing burns out to white;
   pool = light on the ground, under everything that stands there.
   They follow the piece (place, frame, tap squash, fade, hiding) and go with it, so a moved or stored building takes its light along.
   A light = [kind, x, y, w, h] in art pixels:
   w a window that is already painted lit | y the same behind turning sails: its glow stays whole | g dark glass | d a dark room behind an opening | l lantern or lamp | t tiny lanterns in a row, each with its own small glow | s street lamp
   f fire | e embers | h greenhouse glass | n a small lantern that hangs there only in the evening (stalls without a lamp in the art)
   | b a button eye: one pixel, lit whatever its colour
   | c clock face | p pool on the ground: middle x, y, half width, half height, strength */
const LIT_KIND={/* reach in art px, strength, colour of the glow, extra strength close by. Only soft shapes here: the glow lies over people, so a pane's outline would show through them */w:[14,.46,[255,150,48]],g:[14,.44,[255,150,48]],d:[11,.3,[255,146,50],.1],l:[21,.52,[255,160,56]],s:[54,.6,[255,170,58]],f:[30,.52,[255,112,30]],y:[14,.46,[255,150,48]],e:[6,.3,[255,112,30]],c:[9,.24,[255,160,56],.1],h:[14,.15,[255,178,70],.03],n:[28,.52,[255,160,56]],b:[4,.45,[255,180,80],.4],t:[7,.3,[255,160,56]]};
const LIGHTS=(()=>{const W=(...b)=>b.map(a=>['w',...a]),L=(...b)=>b.map(a=>['l',...a]),P=(...a)=>['p',...a],to=(fs,v)=>Object.fromEntries(fs.map(f=>[f,v])),
  mill=[['y',46,84,8,8],P(48,124,17,7,.3)],millOn=[...mill,['y',43,106,11,14],P(48,125,24,9,.34)],
  jam=[['l',36,82,5,6],['d',46,84,21,9],P(36,116,26,9,.26)],jamOn=[...jam,['w',21,82,14,19],['f',79,115,8,4],P(28,114,24,11,.34),P(82,118,18,7,.36)],
  forge=[['l',53,91,5,5],['g',66,78,12,9],['f',26,99,20,6],P(36,112,26,9,.34)],forgeOn=[['l',53,91,5,5],['w',66,78,12,9],['f',26,90,20,15],['e',19,26,7,6],P(36,113,36,13,.46)],
  hallW=[['w',20,89,12,17],['w',96,89,12,17],['w',57,88,14,14],['c',57,57,14,14]],lamps=[['l',49,91,8,8],['l',71,91,8,8]],hallP=[P(64,120,30,9,.32)],
  barn=[...W([18,61,7,7],[68,61,7,7]),['l',60,64,5,3],['d',42,49,10,6],P(62,82,20,7,.24)],coop=[['l',18,50,4,4],['w',45,47,8,8],P(26,72,20,8,.24)],
  loom=[['l',17,55,4,5],P(40,83,34,8,.26)],cream=[['l',34,57,6,4],['g',47,57,8,7],['g',57,57,8,7],['g',67,57,8,7],P(44,85,32,8,.26)],bake=[['g',43,60,9,9],['g',53,60,8,9],['g',62,60,9,9],P(52,87,30,8,.28)],
  sew=k=>[[k,43,61,9,12],[k,54,61,9,12],[k,64,61,8,12],P(57,87,30,8,.28)];
  const dome=[...W([34,87,7,13],[87,87,7,13]),...L([49,92,4,4],[76,92,4,4]),P(64,121,38,10,.34)];
  return{farmhouse23:{
      0:[...W([45,105,12,12],[105,105,12,12]),['l',90,109,6,7],P(80,136,34,9,.3)],
      1:[...W([35,105,17,14],[106,105,17,14]),['l',91,110,5,6],P(80,140,34,9,.3)],
      2:[...W([34,105,17,13],[109,105,17,13]),...L([66,107,5,7],[89,107,5,7]),P(80,141,42,9,.3)],
      3:[...W([34,105,17,12],[112,105,17,12],[77,73,10,11]),...L([67,107,5,7],[91,107,5,7]),P(80,141,42,9,.3)],
      4:[...[[18,13],[41,14],[71,18],[106,14],[130,13]].map(([x,w])=>['w',x,77,w,12]),...[[18,13],[41,14],[106,14],[130,13]].map(([x,w])=>['w',x,103,w,12]),['w',75,62,11,11],...L([63,107,5,7],[92,107,5,7]),P(80,139,46,10,.34)]},
    mill:{2:mill,...to([3,4,5,6],millOn)},jamk:{2:jam,...to([3,4,5],jamOn)},forge:{2:forge,...to([3,4,5],forgeOn)},
    coop7:to([2,3],coop),barn11:to([2,3],barn),
    mayorH31:{1:[...W([21,68,9,10],[51,68,10,10],[69,68,11,10]),['l',42,73,5,4],P(39,93,24,7,.3)]},
    hall31:{3:[...hallW,...hallP],4:[...hallW,...hallP],5:[...hallW,...lamps,P(64,121,38,11,.4)],6:[...hallW,...lamps,...L([6,87,7,9],[114,87,7,9]),P(64,121,44,11,.42)]},
    mus21:{1:[['g',27,58,7,11],['g',62,58,7,11],P(48,91,34,7,.26)]},
    loom22:to([1,2],loom),cream23:{1:cream,2:[...cream,['w',31,60,12,10]]},bake30:to([1,2],bake),tailor47:{1:sew('g'),2:sew('w')},
    gh19:{1:[...[9,26,41,57,73].map((x,i)=>['h',x,33,i===2?15:15,28]),...[9,26,57,73].map(x=>['h',x,62,15,16]),P(48,92,42,8,.24)]},
    ostand32:to([0,1],[['n',12,32],P(32,60,26,7,.24)]),stand_mabel:{1:[['n',11,18],P(32,60,28,7,.24)]},stand_opal:{1:[['n',9,19],P(32,71,28,7,.24)]},stand_gus:{1:[['l',50,57,7,5],P(32,94,28,7,.24)]},
    decoT8:{0:[['s',13,13,6,8],P(16,50,50,19,.46)]},fest9:{1:[['s',17,21,15,14],P(16,55,40,14,.36)],3:[['l',23,14,9,9]]},msup22:{'*':[['s',20,12,6,7]]},lant21:{'*':[[6,15,5,4],[14,15,4,3],[22,15,5,4]].map(a=>['t',...a])},
    /* the town landmarks, once they are built (sprites/v61). The big dial counts as a lamp: its pale face turns warm */
    lm_clock:{2:[['l',55,44,17,17],['w',61,71,7,12],...L([50,98,4,5],[74,98,4,5]),P(64,121,28,8,.34)]},
    lm_band:{2:[...W([54,35,4,5],[61,35,6,6],[71,35,4,5]),...L([28,73,3,5],[96,73,4,5])/* not the middle one, it would shine in Lark's face */,P(64,121,48,10,.34)]},
    lm_observ:{2:dome,3:dome,4:[...dome,['e',63,41,8,10]],5:[...dome,['e',63,41,8,10]]},
    lm_carousel:{2:[...W([12,65,3,3],[17,67,4,3],[46,68,4,4],[108,67,4,3],[113,65,3,3]),...L([8,100,4,4],[115,100,4,4]),P(64,120,56,10,.34)]},
    /* Rob's own pieces: only light round their lanterns, their pictures stay as they are */
    koi35:{'*':L([14,50,7,9],[91,50,7,9])},lantern_pillar:{'*':[...L([12,14,8,7]),P(16,42,26,9,.32)]},wisteria_arch:{'*':[...L([17,42,7,9]),P(20,75,26,9,.28)]},
    /* Tatters' eyes */tat50:Object.fromEntries([[[12,33],[18,33]],[[12,35],[18,35]],[[12,32],[18,32]],[[8,32]],[[8,34]],[[8,31]],[[22,32]],[[21,34]],[[22,32]]].map((l,i)=>[i,l.map(([x,y])=>['b',x,y,1,1])])),tatR50:to([0,1],[['b',12,32,1,1],['b',18,32,1,1]])}})();
const LIT_PIC={},LIT_ASIS=new Set(['koi35','lantern_pillar','wisteria_arch']);
/* the pictures for one frame of one piece, made once */
function lightPic(sc,im){const key=im.texture.key,T=LIGHTS[key],f=im.frame,nm=T['*']?'*':f.name,L=T[nm];if(!L)return null;const k=key+'|'+nm,src=f.source.image,was=LIT_PIC[k];if(was&&was.src===src)return was;
  const w=f.cutWidth,h=f.cutHeight,cv=document.createElement('canvas');cv.width=w;cv.height=h;const x=cv.getContext('2d');x.drawImage(src,f.cutX,f.cutY,w,h,0,0,w,h);const D=x.getImageData(0,0,w,h).data;
  const pic=(name,W,H,fn)=>{const kk=name+'_'+k;if(sc.textures.exists(kk))sc.textures.remove(kk);const t=sc.textures.createCanvas(kk,W,H),c=t.getContext(),id=c.createImageData(W,H);fn(id.data);c.putImageData(id,0,0);t.refresh();return kk},
    mix=(a,b,t)=>a.map((v,i)=>v+(b[i]-v)*t),warm=t=>t<.5?mix([214,112,30],[252,184,66],t*2):mix([252,184,66],[255,232,136],t*2-1);
  /* which pixels are the light itself, and their new colour */
  const lit=new Map(),srcs=[];L.forEach(([kd,lx,ly,lw,lh])=>{if(kd==='p')return;
    if(kd==='n'){/* cap, glass, foot: 5 x 8, from its hook at lx,ly */['..k..','.kkk.','kwyak','kyyak','kwyak','.kkk.'].forEach((s,j)=>[...s].forEach((c,i)=>{if(c!=='.')lit.set((ly+j)*w+lx+i,c==='k'?[58,36,30]:c==='w'?[255,244,198]:c==='y'?[255,220,136]:[240,170,78])}));srcs.push([kd,lx+1,ly+2,lx+3,ly+4]);return}
    let x0=w,x1=-1,y0=h,y1=-1;for(let j=Math.max(0,ly);j<Math.min(h,ly+lh);j++)for(let i=Math.max(0,lx);i<Math.min(w,lx+lw);i++){const q=(j*w+i)*4;if(D[q+3]<100)continue;const r=D[q],g=D[q+1],b=D[q+2],m=r*.3+g*.59+b*.11,v=(j-ly)/lh;let c=null;
      if(kd==='w'){/* the bars between the panes stay darker than the panes */if(m>198&&r-b<84){c=[206,136,66]}else if(m>105&&r-b>38)c=warm(Math.min(1,(m-105)/125))}
      else if(kd==='y'){if(m>90&&r-b>84)c=warm(Math.min(1,(m-90)/120))}
      else if(kd==='b')c=[255,214,120];
      else if(kd==='c'){if(m>105&&r-b>38){c=[r,g,b]}}
      else if(kd==='g'){if(b>=r-14)c=warm(Math.min(1,.78-v*.42+(m-90)/500))}
      else if(kd==='d'){if(m<74){c=mix([128,66,34],[214,134,62],1-v*.6)}}
      else if(kd==='l'||kd==='s'||kd==='t'){if(m>118&&(r-b>20||m>205))c=warm(Math.min(1,.45+(m-118)/190))}
      else if(kd==='f'||kd==='e'){if(r>190&&r-b>90)c=[r,g,b]}
      else if(kd==='h'){if(!(r>225&&g>200)){c=mix([r,g,b],[255,190,84],.3-v*.1)}}
      if(!c)continue;lit.set(j*w+i,LIT_ASIS.has(key)?null:c);x0=Math.min(x0,i);x1=Math.max(x1,i);y0=Math.min(y0,j);y1=Math.max(y1,j)}
    if(kd==='y')srcs.push([kd,lx,ly,lx+lw-1,ly+lh-1]);else if(x1>=0)srcs.push([kd,x0,y0,x1,y1])});
  const out={src,ox:im.originX,oy:im.originY,w,h,pools:L.filter(l=>l[0]==='p')};
  if([...lit.values()].some(Boolean))out.lit=pic('lit',w,h,d=>lit.forEach((c,i)=>{if(!c)return;d[i*4]=c[0];d[i*4+1]=c[1];d[i*4+2]=c[2];d[i*4+3]=255}));
  if(srcs.length){const R=Math.max(...srcs.map(s=>LIT_KIND[s[0]][0])),W=w+R*2,H=h+R*2;out.pad=R;out.fire=srcs.some(s=>s[0]==='f');out.glow=pic('glow',W,H,d=>{for(let j=0;j<H;j++)for(let i=0;i<W;i++){const c=[1,1,1];
      srcs.forEach(([kd,x0,y0,x1,y1])=>{const [rr,g,col,near=.26]=LIT_KIND[kd],dx=Math.max(x0-(i-R),0,i-R-x1),dy=Math.max(y0-(j-R),0,j-R-y1),t=1-Math.hypot(dx,dy)/rr;if(t>0)for(let q=0;q<3;q++)c[q]*=1-(g*t*t+near*t**5)*col[q]/255});
      const m=Math.max(1-c[0],1-c[1],1-c[2]);if(m<.004)continue;const o=(j*W+i)*4;for(let q=0;q<3;q++)d[o+q]=(1-c[q])/m*255;d[o+3]=m*255}})}
  if(out.pools.length){let x0=1e9,x1=-1e9,y0=1e9,y1=-1e9;out.pools.forEach(([,a,b,rx,ry])=>{x0=Math.min(x0,a-rx);x1=Math.max(x1,a+rx);y0=Math.min(y0,b-ry);y1=Math.max(y1,b+ry)});out.px=x0;out.py=y0;
    out.pool=pic('pool',x1-x0+1,y1-y0+1,d=>{const W=x1-x0+1;for(let y=y0;y<=y1;y++)for(let i=x0;i<=x1;i++){let k=1;out.pools.forEach(([,a,b,rx,ry,g])=>{const t=1-((i-a)/rx)**2-((y-b)/ry)**2;if(t>0)k*=1-Math.min(.7,g*1.45)*t*t});if(k>.996)continue;const o=((y-y0)*W+i-x0)*4;d[o]=255;d[o+1]=200;d[o+2]=74;d[o+3]=(1-k)*255}})}
  return LIT_PIC[k]=out}
/* sc.glowA: 0 by day, 1 at night (Farm.updateNight, FishWorld.applyLoc); the mine is always 1. Nothing is made before the first evening, and nothing is drawn by day. */
function lightUp(sc,im){if(!LIGHTS[im.texture.key])return;if(!sc.lamps){sc.lamps=new Set();const run=()=>{const a=sc.glowA||0;sc.lamps.forEach(l=>l(a))};sc.events.on('postupdate',run);sc.events.once('shutdown',()=>{sc.events.off('postupdate',run);sc.lamps=null})}
  let o=null,pic=null,was=null,off=false,sig=[];const seed=im.x*.7+im.y,z=sc.groundImg?-3990:-899,drop=()=>{if(o)o.forEach(q=>q&&q.destroy());o=null},
  tick=a=>{const on=a>0&&im.visible&&im.alpha>0;if(!on){if(o&&!off){o.forEach(q=>q&&q.setVisible(false));off=true}return}
    if(im.frame!==was){was=im.frame;pic=lightPic(sc,im);sig=[];drop();if(pic){const mk=(k,d,s)=>k?sc.add.image(0,0,k).setOrigin(0,0).setDepth(d).setBlendMode(s?Phaser.BlendModes.SCREEN:0):null;o=[mk(pic.lit,0,0),mk(pic.glow,8501,1),mk(pic.pool,z,1)]}}
    if(!pic)return;const fl=pic.fire?Math.round((Math.sin(sc.time.now/310+seed)+Math.sin(sc.time.now/170+seed*2))*3)/100:0,g=sig;/* most pieces stand still: nothing to do */if(!off&&g[0]===im.x&&g[1]===im.y&&g[2]===im.scaleX&&g[3]===im.scaleY&&g[4]===im.alpha&&g[5]===im.depth&&g[6]===a&&g[7]===fl)return;sig=[im.x,im.y,im.scaleX,im.scaleY,im.alpha,im.depth,a,fl];off=false;
    const X=im.x-im.originX*pic.w*im.scaleX,Y=im.y-im.originY*pic.h*im.scaleY,[li,gl,po]=o;
    if(li)li.setPosition(X,Y).setScale(im.scaleX,im.scaleY).setDepth(im.depth+.004).setAlpha(Math.min(1,a*2.2)*im.alpha).setVisible(true);
    if(gl)gl.setPosition(X-pic.pad*im.scaleX,Y-pic.pad*im.scaleY).setScale(im.scaleX,im.scaleY).setAlpha(a*im.alpha*(.94+fl)).setVisible(true);
    if(po)po.setPosition(X+pic.px*im.scaleX,Y+pic.py*im.scaleY).setScale(im.scaleX,im.scaleY).setAlpha(a*im.alpha*(.94+fl)).setVisible(true)};
  sc.lamps.add(tick);im.once('destroy',()=>{if(sc.lamps)sc.lamps.delete(tick);drop()})}
