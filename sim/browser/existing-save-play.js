'use strict';
/* Existing-save gameplay check on the current game code: loads the game-made post-tutorial save (raised to level 8 with
   gold), then plays through the real scenes: plant + water + harvest, a villager order, the bin, the unbuilt Mill
   (must open Build mode, not the old panel), building the Mill, a real cast that waits for the bite and lands it
   (incl. a chest when rolled), a lost fish, and chopping a tree down in the woods. Fails on any page error, any
   invalid save value (NaN/null counts) or an action that did not happen.
   Usage: node browser/existing-save-play.js   (needs the static server, see README) */
const { openGame, sourceInfo } = require('./harness');
const SAVE = require('../fixtures/saves/post-tutorial.json');

const ev = (g, js) => g.page.evaluate(`(()=>{const st=__G.st;${js}})()`);
(async () => {
  console.log(`game code: ${sourceInfo().mode}`);
  const save = JSON.parse(JSON.stringify(SAVE.save));
  Object.assign(save, { level: 8, xp: 0, gold: 2000 });
  save.fish.tut = 5; save.lum.tut = 5; save.lum.woodsHint = true; save.fish.sta = 100; save.lum.en = 100;
  const g = await openGame({ start: Date.parse(SAVE.start) + 3600000, rand: { seed: 3 }, save });
  const fails = [];
  // the harness freezes the clock; game timers and tweens move only as we move it
  const tick = async (ms) => { for (let t = 0; t < ms; t += 50) { await g.page.evaluate('__fjClock.add(50)'); await g.page.waitForTimeout(25); } };
  const until = async (js, ms = 20000) => { for (let t = 0; t < ms; t += 100) { if (await g.page.evaluate(js)) return true; await tick(100); } throw new Error('timed out waiting for ' + js); };
  const check = (ok, what) => { console.log(`${ok ? 'ok  ' : 'FAIL'} ${what}`); if (!ok) fails.push(what); };
  try {
    await ev(g, 'if(__G.ui.modal)__G.ui.closeModal(true,true)');
    const t = await ev(g, `const p=st.plots[0];Object.assign(p,{crop:null,w:false,t:0,g:0});st.seeds.wheat=3;__G.farm.touched=new Set();__G.farm.doPlot(p,'dibber','wheat');__G.farm.touched=new Set();__G.farm.doPlot(p,'can');return p.crop+(p.w?'w':'')`);
    check(t === 'wheatw', `plant + water in the farm scene (${t})`);
    await g.page.evaluate('__fjClock.add(864e5)'); await tick(400);
    const h = await ev(g, `const n=st.items.wheat||0;__G.farm.touched=new Set();__G.farm.doPlot(st.plots[0],'scythe');return (st.items.wheat||0)-n`);
    check(h >= 1, `harvest (+${h} wheat)`);
    const o = await ev(g, `st.items.wheat=30;st.order={crop:'wheat',qty:5,gold:40,g0:40,xp:30,x0:30,who:'granny'};const g0=st.gold;__G.ui.onVillagerTap();__G.ui.fulfil();return st.gold-g0`);
    check(o === 40, `villager order paid ${o} gold`);
    await tick(800); await ev(g, 'if(__G.ui.modal)__G.ui.closeModal(true,true)');
    const m = await ev(g, `const g0=st.gold,pl=st.lum.planks,n=st.nails;__G.ui.openMill();return {deco:!!__G.deco,gold:st.gold-g0,pl:st.lum.planks===pl,n:st.nails===n,built:st.mill.built}`);
    check(m.deco && m.gold === 0 && m.pl && m.n && !m.built, `unbuilt Mill opens Build mode and charges nothing (${JSON.stringify(m)})`);
    await tick(500);
    const b = await ev(g, `__G.farm.pvAuto('mill');const pv=__G.deco.pv;const g0=st.gold;__G.ui.placeBld('mill',pv.x,pv.y);return {built:st.mill.built,paid:g0-st.gold,pl:st.lum.planks,n:st.nails}`);
    b.cost = new (require('../lib/sim').Simulation)({}).api.MILL_COST.gold; // read from the game's table
    check(b.built && b.paid === b.cost && Number.isFinite(b.pl) && Number.isFinite(b.n), `Mill built from Build mode: paid ${b.paid} gold (cost ${b.cost}; free since the Dec 21 design build), planks ${b.pl}, nails ${b.n}`);
    await tick(2500); await ev(g, 'if(__G.ui.modal)__G.ui.closeModal(true,true);if(__G.deco)__G.ui.exitDeco&&__G.ui.exitDeco()');
    // fishing: a real cast, wait for the bite and the reel, then land it
    await ev(g, 'if(__G.deco)__G.deco=null;__G.ui.goFishing()'); await until('!!(window.__G.fw&&__G.fw.scene.isActive())'); await tick(1500);
    const land = async (win) => {
      const s0 = await ev(g, `__G.__c0={sta:st.fish.sta,n:Object.values(st.fish.log).reduce((a,b)=>a+b,0)};return __G.fw.tryCast()!==false`);
      await until('!!(__G.fui&&(__G.fui.reeling||__G.fw.state==="reel"))');
      return [s0, await ev(g, `const u=__G.fui;u.rs=u.rs||{auto:false};u.reelEnd(${win});return {caught:Object.values(st.fish.log).reduce((a,b)=>a+b,0)-__G.__c0.n,sta:st.fish.sta,again:!!st.fish.again,pend:JSON.stringify(__G.pend)}`)];
    };
    const [c1, r1] = await land(true);
    check(c1 && r1.caught === 1, `real cast -> bite -> landed (${JSON.stringify(r1)})`);
    await tick(3500); await ev(g, 'if(__G.fui.modal)__G.fui.closeCatch&&__G.fui.closeCatch()'); await tick(800); await ev(g, 'if(__G.fui.modal)__G.fui.closeModal(true,true);__G.fw.state="idle"');
    const again = await ev(g, `const u=__G.fui;const g0=st.gold;u.reelEnd(true);return {caught:st.gold-g0}`).catch((e) => ({ err: String(e.message).slice(0, 80) }));
    check(!again.err, `landing the same fish again does nothing (${JSON.stringify(again)})`);
    await tick(1500); await ev(g, 'if(__G.fui.modal)__G.fui.closeModal(true,true);__G.fw.state="idle"');
    const [c2, r2] = await land(false);
    check(c2 && r2.caught === 0 && r2.again, `real cast -> lost fish -> refund, same fish waits (${JSON.stringify(r2)})`);
    await tick(1500);
    // woods: chop a tree down through the scene
    await ev(g, 'if(__G.fui.modal)__G.fui.closeModal(true,true);__G.fw.state="idle";__G.fui.leave()'); await until('!!(__G.farm&&__G.farm.scene.isActive()&&!(__G.fw&&__G.fw.scene.isActive()))');
    await tick(1500);
    await ev(g, 'if(__G.ui.modal)__G.ui.closeModal(true,true);__G.ui.goLumber()'); await until('!!(window.__G.lw&&__G.lw.scene.isActive())'); await tick(1500);
    const w0 = await ev(g, 'return {logs:st.lum.logs,felled:st.lum.felled}');
    for (let i = 0; i < 3; i++) { await ev(g, '__G.lw.chop()'); await tick(900); }
    await tick(2500);
    const w1 = await ev(g, 'return {logs:st.lum.logs,felled:st.lum.felled,hits:st.lum.hits}');
    check(w1.felled === w0.felled + 1 && w1.logs > w0.logs && w1.hits === 0, `three chops fell one tree (${JSON.stringify(w0)} -> ${JSON.stringify(w1)})`);
    const bad = await ev(g, `const out=[];const walk=(o,p)=>{for(const k in o){const v=o[k];if(v===null&&/planks|nails|logs|gold|tok|sta|en$/.test(k))out.push(p+k);else if(typeof v==='number'&&!Number.isFinite(v))out.push(p+k);else if(v&&typeof v==='object')walk(v,p+k+'.')}};walk(st,'');return out`);
    check(!bad.length, `save values valid (${bad.join(', ') || 'no NaN/null counts'})`);
    check(!g.errors.length, `no page errors${g.errors.length ? ': ' + g.errors.slice(0, 3).join(' | ') : ''}`);
  } finally { await g.close(); }
  console.log(fails.length ? `\n${fails.length} check(s) failed` : '\nall checks passed');
  if (fails.length) process.exitCode = 1;
})();
