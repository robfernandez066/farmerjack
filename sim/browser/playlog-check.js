'use strict';
/* Checks the opt-in playtest log (src/js/11b_playlog.js) in the real game:
   off by default (nothing wrapped, nothing stored), ?playlog=new records rule calls/taps/scenes/tutorial steps,
   the export parses and the calibration tool reads it, and ?playlog=0 turns it off again.
   Needs the static server on the repo root (README) with a fresh index.html (python3 build.py). */
const { chromium } = require('playwright');
const path = require('path');
const fs = require('fs');
const os = require('os');
const { execFileSync } = require('child_process');
const { summarize } = require('../tools/calibrate');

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

  await page.goto(BASE + '?playlog=0'); await ready();
  ok(await page.evaluate(() => __playlog.on === false), '?playlog=0 turns it off');
  ok(errs.length === 0, `no page errors${errs.length ? ': ' + errs.join(' | ') : ''}`);
  await browser.close();
  console.log('Playtest log checks passed.');
}
main().catch((e) => { console.error(e.message || e); process.exitCode = 1; });
