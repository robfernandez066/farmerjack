'use strict';
/* Plays the tutorial in the real game like a player (used by export-tutorial-save.js and tutorial-resume.js). */
const { openGame } = require('./harness');
const MAX_STEPS = +(process.env.FJ_STEPS || 400);

const STATE = `(()=>{const G=__G,u=G.ui,st=G.st;let tg=null;try{tg=u.pointerTarget&&u.pointerTarget()}catch(e){}
const findBtn=(root,re)=>{let r=null;const walk=o=>{if(r||!o||!o.list)return;o.list.forEach(ch=>{if(r)return;if(ch.label&&re.test(String(ch.label.text).replace(/\\u200c/g,''))&&ch.visible!==false&&ch.alpha>.6){const m=ch.getWorldTransformMatrix();r=[Math.round(m.tx),Math.round(m.ty),ch.label.text]}else walk(ch)})};walk(root);return r};
const mb=u.modal?findBtn(u.modal,/^(Continue|Done|Got it|OK|Give|Nice|Collect|Harvest all|Awesome|Yay|Close|Build|Bake|Buy|Expand|Sell all|Plant )/):(u.tutBox&&u.tutBox.visible?findBtn(u.tutBox,/^(Got it|Let)/):null);
const drag=(()=>{if(!G.tool)return null;const ps=st.plots.filter(p=>plotMode(p)===G.tool);if(!ps.length)return null;return ps.map(p=>{const q=G.farm.toScreen(p.c*16+8,p.r*16+8);return [Math.round(q.x),Math.round(q.y)]})})();
return {tut:st.tut,lv:st.level,gold:st.gold,tg:tg?[Math.round(tg.x),Math.round(tg.y)]:null,modal:!!u.modal,binb:!!G.farm.binBub,mb,drag,scale:G.game.scale.displayScale?[G.game.scale.displayScale.x,G.game.scale.displayScale.y]:[1,1]}})()`;

/* keeps each farm the game stores, one per step, cycle and state of the plots and the wheat */
const WATCH = `(()=>{window.__seen={};const real=Storage.prototype.setItem;Storage.prototype.setItem=function(k,v){if(k==='farmerjack.v2'){const s=JSON.parse(v),P=s.plots.slice(0,6),n=f=>{const c=P.filter(f).length;return c===6?'all':c?'some':'no'};
window.__seen[[s.tut,s.tutC?'second':'first','planted '+n(p=>p.crop),'watered '+n(p=>p.w),'wheat '+(s.items.wheat>0?'yes':'no'),'level '+s.level,'land '+s.exp].join(', ')]={save:v,clock:__fjClock.get()}}return real.call(this,k,v)}})()`;

/* opt: {start, save} = where to begin (a new farm without save); watch = also give back `seen`, the last stored farm of every kind of moment on the way */
async function play({ start, save = null, watch = false }) {
  const g = await openGame({ start, save, rand: { seed: 1 } });
  const { page } = g;
  if (watch) await page.evaluate(WATCH);
  const tick = async (ms) => { for (let t = 0; t < ms; t += 50) { await page.evaluate('__fjClock.add(50)'); await page.waitForTimeout(12); } };
  const xy = (p, s) => [p[0] * s.scale[0], p[1] * s.scale[1]];
  // a press the game sees: finger down, held for some real frames, finger up (an instant click lands inside one frame)
  const press = async ([x, y]) => { await page.mouse.move(x, y); await page.mouse.down(); await page.waitForTimeout(150); await page.mouse.up(); };
  const steps = [];
  try {
    await tick(1500); // let the character creator finish opening (a press during its open tween sticks)
    for (let i = 0; i < MAX_STEPS; i++) {
      const s = await page.evaluate(STATE);
      if (s.tut >= 99 && !s.modal) break;
      let did;
      if (s.mb && !s.tg) { await press(xy(s.mb, s)); did = `button ${s.mb[2]}`; }
      else if (s.tg) { await press(xy(s.tg, s)); did = 'pointer'; }
      else if (s.drag) {
        const pts = s.drag.map((p) => xy(p, s));
        await page.mouse.move(...pts[0]); await page.mouse.down();
        await page.waitForTimeout(100);
        for (let k = 1; k < pts.length; k++) { await page.mouse.move(...pts[k], { steps: 6 }); await page.waitForTimeout(60); }
        await page.waitForTimeout(100);
        await page.mouse.up(); did = `drag ${pts.length}`;
      } else if (s.modal) { await press([20, 400]); did = 'outside'; }
      else if (s.binb) { await page.evaluate('__G.ui.openBin()'); did = 'bin'; }
      else { await page.evaluate('__fjClock.add(15000)'); did = 'wait 15 s'; }
      steps.push(`${s.tut} ${did}`);
      if (process.env.FJ_VERBOSE) console.log(i, s.tut, did, s.modal, JSON.stringify(s.tg || s.mb || ""));
      await tick(1300);
    }
    const out = await page.evaluate(() => ({ tut: __G.st.tut, save: JSON.stringify(__G.st), clock: __fjClock.get(), seen: window.__seen }));
    if (out.tut < 99) throw new Error(`tutorial not finished after ${MAX_STEPS} steps (tut ${out.tut}); last: ${steps.slice(-8).join(' | ')}`);
    if (g.errors.length) throw new Error('page errors: ' + g.errors.join(' | '));
    return { ...out, steps, src: g.src.srcHash };
  } finally { await g.close(); }
}

module.exports = { play };
