/* ================= THE STOCKED FARM POND ================= */
/* The fish Gus stocked (pondShown in 04b_rules.js says which swim now) in the farm's own pond. Only for show. They lie on the painted pond, under its lily pads
   (farmpads), the ducks and the glints, all year: this pond never freezes. While the pond is put away or in the hand there are none; what was bought stays bought.
   Picture: sprites/v60/pond_fish.png, a row per kind in FISH order, 16 headings (clockwise from facing right) x 2 swim frames. */
const PF_ROW={},PF_DIR=16,PF_W=45,PF_H=23/* half the water they use, from its middle: a fish's own length inside the bank */;Object.keys(FISH).forEach((k,i)=>PF_ROW[k]=i);
Object.assign(Farm.prototype,{
  pondStep(dt){const po=this.pondKey?pondAt():null;let S=this.pondSwim;if(!po||!pondOwn().length){if(S)this.pondEmpty();return}
    if(!S){S=this.pondSwim={L:[],next:0,top:this.add.image(0,0,'farmpads').setDepth(-5289.5)};S.first=true}
    S.top.setPosition(...po);
    if(this.time.now>=S.next){S.next=this.time.now+500;const on=pondShown();S.L.forEach(f=>f.out=!on.includes(f.k));/* a new one waits until the one it replaces is gone */on.forEach(k=>{if(S.L.length<POND_MAX&&!S.L.some(f=>f.k===k))S.L.push(this.pondFish(k,S.first))});S.first=false}
    dt=Math.min(dt,50)/1000;S.L=S.L.filter(f=>{this.pondMove(f,S.L,dt,po);if(f.out&&f.s.alpha<=0){f.s.destroy();return false}return true})},
  pondEmpty(){this.pondSwim.L.forEach(f=>f.s.destroy());this.pondSwim.top.destroy();this.pondSwim=null},
  pondSpot(){const a=Math.random()*Math.PI*2,d=Math.sqrt(Math.random());return[Math.cos(a)*d*PF_W,Math.sin(a)*d*PF_H]},
  /* here = they were swimming before the farm came into view; one that joins later fades in */
  pondFish(k,here){const [x,y]=this.pondSpot(),a=Math.random()*Math.PI*2;return{k,x,y,a,h:0,v:0,ph:Math.random()*2,rest:0,till:0,s:this.add.image(0,0,'pondfish',0).setScale(.5).setDepth(-5289.8).setAlpha(here?1:0)}},
  /* it turns towards its next spot at a fish's pace, drifts a while when it gets there, and gives way to the others */
  pondMove(f,L,dt,po){const t=this.time.now;if(t>f.till||Math.hypot(f.gx-f.x,f.gy-f.y)<6){if(f.till&&Math.random()<.4)f.rest=t+900+Math.random()*2200;[f.gx,f.gy]=this.pondSpot();f.till=t+14000}
    let dx=f.gx-f.x,dy=f.gy-f.y;const n=Math.hypot(dx,dy)||1;dx/=n;dy/=n;L.forEach(o=>{if(o===f)return;const x=f.x-o.x,y=f.y-o.y,d=Math.hypot(x,y);if(d<16&&d>0){dx+=x/d*(16-d)/9;dy+=y/d*(16-d)/9}});
    const want=t<f.rest?1.5:7,turn=Phaser.Math.Angle.Wrap(Math.atan2(dy,dx)-f.a),r=(t<f.rest?.5:1.5)*dt;f.v+=(want-f.v)*Math.min(1,dt*1.5);f.a=Phaser.Math.Angle.Wrap(f.a+Phaser.Math.Clamp(turn,-r,r));
    f.x+=Math.cos(f.a)*f.v*dt;f.y+=Math.sin(f.a)*f.v*dt;const q=Math.hypot(f.x/(PF_W+4),f.y/(PF_H+4));if(q>1){f.x/=q;f.y/=q}
    /* a new heading only once it is clearly past the halfway angle, so a fish never flickers between two */
    const g=f.a/(Math.PI*2/PF_DIR);if(Math.abs(Phaser.Math.Wrap(g-f.h,-PF_DIR/2,PF_DIR/2))>.75)f.h=Phaser.Math.Wrap(Math.round(g),0,PF_DIR);f.ph=(f.ph+dt*(1.2+f.v*.35))%2;
    f.s.setFrame((PF_ROW[f.k]*PF_DIR+f.h)*2+Math.floor(f.ph)).setPosition(po[0]+f.x,po[1]+f.y).setAlpha(Phaser.Math.Clamp(f.s.alpha+(f.out?-1:1)*dt*1.2,0,1))}
});
