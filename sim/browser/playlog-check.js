'use strict';
/* Checks the opt-in playtest log (src/js/11b_playlog.js) in the real game:
   off by default (nothing wrapped, nothing stored), ?playlog=new records rule calls/taps/scenes/tutorial steps,
   the export parses and the calibration tool reads it, and ?playlog=0 turns it off again.
   Then the documented playtest workflow (README "Calibration") on the real scenes, with the harness's controlled clock:
   ?playlog=new on an existing farm, real fishing (a new species reeled in, then with auto-fishing bought a known one that lands by itself),
   Settings > Start over, the tutorial; the calibration tool must start at the reset and drop the existing-farm part.
   Storage-full failures: the old recording is never cleared when its backup fails, and failed saves warn.
   Needs the static server on the repo root (README) with a fresh index.html (python3 build.py). */
const { chromium } = require('playwright');
const path = require('path');
const fs = require('fs');
const os = require('os');
const { execFileSync } = require('child_process');
const { summarize } = require('../tools/calibrate');
const { openGame } = require('./harness');
const POST_TUT = require('../fixtures/saves/post-tutorial.json');

const BASE = process.env.FJ_URL || 'http://127.0.0.1:8765/index.html';
const REPO = path.resolve(__dirname, '..', '..');

async function main() {
  execFileSync('python3', ['build.py', '--check'], { cwd: REPO, stdio: 'inherit' });
  const browser = await chromium.launch();
  const ctx = await browser.newContext({ viewport: { width: 420, height: 760 }, acceptDownloads: true });
  const page = await ctx.newPage();
  const errs = [];
  page.on('pageerror', (e) => errs.push(String(e)));
  const ready = () => page.waitForFunction('window.__G&&__G.ui&&window.__playlog', null, { timeout: 30000 });
  const ok = (c, m) => { if (!c) throw new Error('FAIL: ' + m); console.log('ok  ' + m); };

  await page.goto(BASE); await ready();
  ok(await page.evaluate(() => __playlog.on === false && localStorage.getItem('farmerjack.playlog.data') === null), 'off by default: nothing recorded or stored');

  await page.goto(BASE + '?playlog=new'); await ready();
  await page.mouse.click(210, 380); // tap to start
  await page.waitForTimeout(800);
  await page.evaluate(() => { __G.ui.skipTutorial(); });
  await page.waitForTimeout(800);
  const planted = await page.evaluate(() => { const st = __G.st, p = st.plots[0]; Object.assign(p, { crop: null, w: false, t: 0 }); st.seeds.wheat = 5; __G.farm.touched = new Set(); __G.farm.doPlot(p, 'dibber', 'wheat'); __G.farm.touched = new Set(); __G.farm.doPlot(p, 'can'); return p.crop; });
  ok(planted === 'wheat', 'planting still works with the log on');
  await page.waitForTimeout(1500);
  const ev = await page.evaluate(() => JSON.parse(__playlog.text()).events);
  const kinds = new Set(ev.map((e) => e.k));
  for (const k of ['boot', 'tap', 'scene', 'tut']) ok(kinds.has(k), `records ${k} events`);
  ok(ev.some((e) => e.k === 'act' && e.name === 'actPlant' && e.ok && e.a[1] === 'wheat'), 'records actPlant with its result');
  ok(ev.some((e) => e.k === 'act' && e.name === 'actWater' && e.ok), 'records actWater');
  // a rule's own gold/xp amounts must not overwrite the farm's totals on the event (they did in Rob's first log)
  const sale = await page.evaluate(() => { const f = __playlog.wrap('actTest', () => ({ ok: true, gold: 5, xp: 2 })); f(); const e = JSON.parse(__playlog.text()).events.filter((x) => x.k === 'act').pop(); return { g: __G.st.gold, x: __G.st.xp, e }; });
  ok(sale.e.name === 'actTest' && sale.e.gold === sale.g && sale.e.xp === sale.x && sale.e.goldGain === 5 && sale.e.xpGain === 2, `act events keep the farm's gold/xp totals; the rule's own amounts are goldGain/xpGain`);
  ok(ev.some((e) => e.k === 'tut' && e.v === 99), 'records the tutorial reaching step 99');
  ok(await page.evaluate(() => JSON.parse(localStorage.getItem('farmerjack.playlog.data')).length > 0), 'stored under its own localStorage key');
  ok(await page.evaluate(() => !JSON.stringify(JSON.parse(localStorage.getItem('farmerjack.v2'))).includes('playlog')), 'the game save holds nothing from the log');

  const [dl] = await Promise.all([page.waitForEvent('download'), page.evaluate(() => __playlog.download())]);
  const file = path.join(fs.mkdtempSync(path.join(os.tmpdir(), 'fjlog-')), 'log.json');
  await dl.saveAs(file);
  const exp = JSON.parse(fs.readFileSync(file, 'utf8'));
  ok(exp.kind === 'farmerjack-playlog' && exp.events.length >= ev.length, 'export downloads the whole log as JSON');
  const sum = summarize(exp);
  ok(sum.actions.actPlant >= 1, 'calibration tool reads the export');

  // Rob, Dec 20: entering Dev mode reloads the page; a reload must keep the recording (it used to wipe it)
  ok(new URL(page.url()).searchParams.get('playlog') === '1', '?playlog=new is rewritten to ?playlog=1 at once');
  ok(await page.evaluate(() => { const m = document.getElementById('fj-rec'); return !!m && /REC \d+/.test(m.textContent) && getComputedStyle(m).pointerEvents === 'none'; }), 'a REC marker shows the recording is on and ignores taps');
  const n0 = await page.evaluate(() => __playlog.count());
  await page.reload(); await ready(); await page.waitForTimeout(1200);
  const n1 = await page.evaluate(() => __playlog.count());
  ok(n1 > n0, `a reload keeps recording (${n0} -> ${n1} events)`);
  await page.goto(BASE + '?playlog=new'); await ready(); await page.waitForTimeout(1200);
  ok(await page.evaluate(() => __playlog.prevCount()) >= n1, 'starting a new recording keeps the old one as the previous recording');
  const [dlp] = await Promise.all([page.waitForEvent('download'), page.evaluate(() => __playlog.download('prev'))]);
  ok(/previous/.test(dlp.suggestedFilename()), 'the previous recording exports on its own');

  await page.goto(BASE + '?playlog=0'); await ready();
  ok(await page.evaluate(() => __playlog.on === false), '?playlog=0 turns it off');
  ok(errs.length === 0, `no page errors${errs.length ? ': ' + errs.join(' | ') : ''}`);
  await browser.close();
  await quota(ok);
  await workflow(ok);
  console.log('Playtest log checks passed.');
}

/* Storage quota failures (Rob, Dec 20): a recording must never be cleared when its backup can't be written, a failed
   save must keep the events and say so, and recording must recover once there is room again. localStorage.setItem is
   made to throw QuotaExceededError for the keys listed in localStorage '__fjQuota' (set by the test). */
async function quota(ok) {
  console.log('-- storage full');
  const browser = await chromium.launch();
  const ctx = await browser.newContext({ viewport: { width: 420, height: 760 } });
  await ctx.addInitScript(() => {
    const real = Storage.prototype.setItem;
    Storage.prototype.setItem = function (k, v) {
      const deny = (real && this.getItem('__fjQuota')) || '';
      if (deny && deny.split(',').includes(k)) throw new DOMException('The quota has been exceeded.', 'QuotaExceededError');
      return real.call(this, k, v);
    };
  });
  const page = await ctx.newPage();
  const errs = [];
  page.on('pageerror', (e) => errs.push(String(e)));
  const ready = () => page.waitForFunction('window.__G&&__G.ui&&window.__playlog', null, { timeout: 30000 });
  const stored = (k) => page.evaluate((k) => { const v = localStorage.getItem(k); return v == null ? null : JSON.parse(v).length; }, k);
  const marker = () => page.evaluate(() => document.getElementById('fj-rec').textContent);
  try {
    await page.goto(BASE + '?playlog=new'); await ready();
    await page.mouse.click(210, 380); await page.waitForTimeout(1500);
    await page.evaluate(() => __playlog.flush());
    const n = await stored('farmerjack.playlog.data');
    ok(n > 3, `a recording exists (${n} events)`);
    ok(await stored('farmerjack.playlog.prev') === null, 'no previous recording yet');

    // 1) the backup write fails: the recording must stay where it is
    await page.evaluate(() => localStorage.setItem('__fjQuota', 'farmerjack.playlog.prev'));
    await page.goto(BASE + '?playlog=new'); await ready(); await page.waitForTimeout(1300);
    ok(await stored('farmerjack.playlog.prev') === null, 'backup write failed (simulated quota error)');
    const kept = await stored('farmerjack.playlog.data');
    ok(kept >= n, `recording NOT cleared when its backup fails (${n} -> ${kept} events)`);
    ok(await page.evaluate(() => __playlog.warning()) === 'backup' && await page.evaluate(() => __playlog.count()) >= n, 'recording carries on in the kept recording, flagged as a backup failure');
    ok(/\u26A0/.test(await marker()), `REC marker warns: "${await marker()}"`);
    ok(await page.evaluate(() => JSON.parse(__playlog.text()).events.some((e) => e.k === 'boot' && e.warn === 'backup')), 'the log itself records the warning');
    ok(new URL(page.url()).searchParams.get('playlog') === '1', 'address still rewritten to ?playlog=1');

    // 2) the recording's own save fails: events stay in memory, the player is told, and it saves once there is room
    await page.evaluate(() => { window.__toasts = []; const t = __G.ui.toast.bind(__G.ui); __G.ui.toast = (m, o) => { __toasts.push(m); return t(m, o); }; });
    await page.goto(BASE + '?playlog=1'); await ready();
    await page.evaluate(() => { window.__toasts = []; const t = __G.ui.toast.bind(__G.ui); __G.ui.toast = (m, o) => { __toasts.push(m); return t(m, o); }; });
    await page.waitForTimeout(1200);
    const before = await stored('farmerjack.playlog.data');
    await page.evaluate(() => localStorage.setItem('__fjQuota', 'farmerjack.playlog.data'));
    for (let i = 0; i < 4; i++) { await page.mouse.click(30 + i * 20, 700); await page.waitForTimeout(100); }
    await page.waitForTimeout(1500);
    ok(await page.evaluate(() => __playlog.flush()) === false && await page.evaluate(() => __playlog.warning()) === 'save', 'a failed save is detected');
    ok(await stored('farmerjack.playlog.data') === before, 'the stored recording is left as it was (not truncated or cleared)');
    const inMem = await page.evaluate(() => __playlog.count());
    ok(inMem > before, `new events kept in memory (${before} stored, ${inMem} in memory)`);
    ok(/NOT saved/.test(await marker()), `REC marker warns: "${await marker()}"`);
    ok(await page.evaluate(() => __toasts.some((m) => /NOT saved/.test(m))), 'a toast tells the player the recording is not being saved');
    await page.evaluate(() => localStorage.setItem('__fjQuota', ''));
    await page.waitForTimeout(1500);
    ok(await page.evaluate(() => __playlog.warning()) === '' && await stored('farmerjack.playlog.data') >= inMem, 'recording saves again once there is room, with nothing lost');
    await page.waitForTimeout(1100); // the marker refreshes once a second
    ok(!/\u26A0/.test(await marker()), 'warning clears');
    ok(errs.length === 0, `no page errors${errs.length ? ': ' + errs.join(' | ') : ''}`);
  } finally { await browser.close(); }
}

async function workflow(ok) {
  console.log('-- documented workflow: existing farm, ?playlog=new, fishing, Start over, tutorial');
  const save = JSON.parse(typeof POST_TUT.save === 'string' ? POST_TUT.save : JSON.stringify(POST_TUT.save));
  save.level = 5; save.xp = 420; save.fish.tut = 5; save.fish.sta = 100; save.fish.log = {};
  const g = await openGame({ start: Date.parse(POST_TUT.start), rand: { seed: 4 }, save, query: '?playlog=new' });
  const ev = (js) => g.page.evaluate(`(()=>{const st=__G.st;${js}})()`);
  const tick = async (ms) => { for (let t = 0; t < ms; t += 50) { await g.page.evaluate('__fjClock.add(50)'); await g.page.waitForTimeout(20); } };
  const until = async (js, ms = 20000) => { for (let t = 0; t < ms; t += 100) { if (await g.page.evaluate(js)) return true; await tick(100); } throw new Error('timed out waiting for ' + js); };
  try {
    ok(await g.page.evaluate(() => __playlog.on), 'log on after ?playlog=new on an existing farm');
    await until('!!(__G.farm&&__G.farm.vis)'); await tick(500);
    await ev(`if(__G.ui.modal)__G.ui.closeModal(true,true);const p=st.plots[0];Object.assign(p,{crop:null,w:false,t:0});st.seeds.wheat=5;__G.farm.touched=new Set();__G.farm.doPlot(p,'dibber','wheat')`);
    await ev('__G.ui.goFishing()'); await until('!!(window.__G.fw&&__G.fw.scene.isActive())'); await tick(1500);
    await ev('if(__G.fui&&__G.fui.modal)__G.fui.closeModal(true,true)');
    const caught = () => ev('return Object.values(st.fish.log).reduce((a,b)=>a+b,0)');
    // 1) a species never caught: the reel minigame runs; the player wins it
    await ev('__G.fw.tryCast()'); await until('!!(__G.fui&&(__G.fui.reeling||__G.fw.state==="reel"))');
    await ev('const u=__G.fui;u.rs=u.rs||{auto:false};u.reelEnd(true)');
    ok((await caught()) === 1, 'reeled in a new species');
    await tick(3500); await ev('if(__G.fui.modal){__G.fui.closeCatch&&__G.fui.closeCatch()}'); await tick(800); await ev('if(__G.fui.modal)__G.fui.closeModal(true,true);__G.fw.state="idle"');
    // 2) every species known and auto-fishing bought: the next bite lands by itself (no minigame)
    const species = Object.keys(new (require('../lib/sim').Simulation)({}).api.FISH);
    await ev(`const f=st.fish;${JSON.stringify(species)}.forEach(k=>{f.log[k]=Math.max(1,f.log[k]||0)});st.shop.own.autoFish=true`);
    const n0 = await caught();
    const knownCast = await ev('const r=__G.fw.tryCast();return r!==false');
    await until(`Object.values(__G.st.fish.log).reduce((a,b)=>a+b,0)>${n0}`, 30000);
    await tick(3500); await ev('if(__G.fui.modal){__G.fui.closeCatch&&__G.fui.closeCatch()}'); await tick(800); await ev('if(__G.fui.modal)__G.fui.closeModal(true,true);__G.fw.state="idle"');
    const casts = await g.page.evaluate(() => JSON.parse(__playlog.text()).events.filter((e) => e.k === 'act' && e.name === 'actCast' && e.ok));
    ok(knownCast && casts.length === 2 && casts[0].known === false && casts[1].known === true, `casts logged as reel attempt then known auto-land (${JSON.stringify(casts.map((c) => [c.cur && c.cur.sp, c.known]))})`);
    await ev('__G.fui.leave()'); await until('!!(__G.farm&&__G.farm.scene.isActive()&&!(__G.fw&&__G.fw.scene.isActive()))'); await tick(1500);
    // Settings > Start over > Reset (the button's own handler)
    await ev('if(__G.ui.modal)__G.ui.closeModal(true,true);__G.ui.confirmReset()'); await tick(300);
    const pressed = await g.page.evaluate(() => { const hits = []; const walk = (o) => { if (!o || !o.list) return; o.list.forEach((ch) => { if (ch.label && ch.label.text === 'Reset') hits.push(ch); walk(ch); }); }; walk(__G.ui.modal); if (!hits[0]) return false; hits[0].onTap(); return true; });
    ok(pressed, 'pressed Start over > Reset');
    await tick(1500); await g.page.waitForTimeout(1300);
    ok(await ev('return st.tut') <= 1, 'farm reset to the first tutorial step');
    await tick(3000);
    await ev('if(__G.ui.modal)__G.ui.closeModal(true,true);__G.ui.skipTutorial()'); await tick(1500); await g.page.waitForTimeout(1300);
    const log = JSON.parse(await g.page.evaluate(() => __playlog.text()));
    ok(log.events.some((e) => e.k === 'reset' && e.from >= 99 && e.to <= 1), 'logger wrote a reset event');
    const sum = summarize(log);
    ok(sum.resetDetected && sum.fromFreshSave, 'calibration starts at the reset');
    ok(sum.droppedBeforeReset > 0 && sum.actions.actCast === undefined && sum.actions.actPlant === undefined, `existing-farm events dropped (${sum.droppedBeforeReset})`);
    ok(sum.pacing.tutorialActiveMin != null && sum.pacing.tutorialActiveMin >= 0, `tutorial timed from the reset (${sum.pacing.tutorialActiveMin} active min)`);
    ok(g.errors.length === 0, `no page errors${g.errors.length ? ': ' + g.errors.join(' | ') : ''}`);
  } finally { await g.close(); }
}
main().catch((e) => { console.error(e.message || e); process.exitCode = 1; });
