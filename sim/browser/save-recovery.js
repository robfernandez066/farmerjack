'use strict';
/* Saving and recovery in the real game: damaged, missing and newer saves, a full or closed storage, farm codes both ways, going back to a copy,
   Start over, a second window, closing the page, and energy after a clock change.
   Usage: node browser/save-recovery.js [a farm to test with, JSON]   (needs the static server, see README). SHOTS=dir also saves pictures. */
const { chromium } = require('playwright');
const { execFileSync } = require('child_process');
const fs = require('fs');
const path = require('path');
const REPO = path.resolve(__dirname, '..', '..'), URL = process.env.FJ_URL || 'http://127.0.0.1:8765/index.html', KEY = 'farmerjack.v2';
const html = execFileSync('python3', ['-B', '-c', 'import sys;sys.path.insert(0,sys.argv[1]);import build;sys.stdout.write(build.bundle())', REPO], { maxBuffer: 64 << 20 }).toString()
  .replace('/* the phone app\'s first launch', 'window.FarmSave=FarmSave;/* the phone app\'s first launch'); // the game keeps it to itself
if (!html.includes('window.FarmSave=')) throw new Error('03b_save.js changed: FarmSave is not exposed to this check');
const read = (f) => { const o = JSON.parse(fs.readFileSync(f, 'utf8')); return o.st || o.save || o; };
const FARM = read(process.argv[2] || path.join(__dirname, '../fixtures/saves/post-tutorial-played.json'));
let bad = 0; const ok = (c, m, x) => { if (!c) bad++; console.log(`${c ? 'OK  ' : 'FAIL'} ${m}${c ? '' : ' ' + JSON.stringify(x)}`); };
const shot = (g, n) => process.env.SHOTS && g.screenshot({ path: path.join(process.env.SHOTS, n + '.png') });

(async () => {
  const b = await chromium.launch({ args: ['--use-gl=swiftshader', '--enable-unsafe-swiftshader'] });
  async function session(store, init) {
    const c = await b.newContext({ viewport: { width: 360, height: 640 }, deviceScaleFactor: process.env.SHOTS ? 2 : 1, hasTouch: true, isMobile: true, permissions: ['clipboard-read', 'clipboard-write'] });
    await c.route((u) => u.pathname.endsWith('/index.html'), (r) => r.fulfill({ status: 200, contentType: 'text/html; charset=utf-8', body: html }));
    await c.addInitScript((s) => { if (!localStorage.getItem('__set')) { Object.entries(s).forEach(([k, v]) => localStorage.setItem(k, v)); localStorage.setItem('__set', '1'); } }, store);
    if (init) await c.addInitScript(init);
    const g = await c.newPage(); g.errs = []; g.on('pageerror', (e) => g.errs.push(String(e))); await g.goto(URL); return { c, g };
  }
  const play = async (g) => { await g.waitForFunction("document.querySelector('#load.ready')", null, { timeout: 90000 }); await g.waitForTimeout(300); await g.touchscreen.tap(180, 500); await g.waitForFunction('__G.started', null, { timeout: 60000 }); await g.waitForTimeout(600); };
  const st = (g, f = 's=>({lv:s.level,gold:s.gold,tut:s.tut})') => g.evaluate(`(${f})(__G.st)`), stored = (g, k = KEY) => g.evaluate((k) => localStorage.getItem(k), k);
  const tap = (g, t) => g.locator('button', { hasText: t }).last().tap({ force: true }), json = JSON.stringify(FARM), lv = FARM.level;
  const part = async (name, fn) => { try { await fn(); } catch (e) { ok(false, name + ' stopped', String(e).slice(0, 1800)); } };
  await Promise.all([
    part('copies', async () => { // a good farm, its copies, then damage; the player picks the copy
      const { c, g } = await session({ [KEY]: json }); await play(g);
      ok((await st(g)).lv === lv && !(await g.$('#fjcopy')), 'a good farm opens with no questions'); ok(!!(await stored(g, KEY + '.up')), 'the farm from before this build is kept');
      await g.evaluate("__G.st.gold=54321;save();FarmSave.tick();__G.loading=true;localStorage.setItem('farmerjack.v2',localStorage.getItem('farmerjack.v2').slice(0,-20))"); const damaged = await stored(g);
      await g.reload(); await g.waitForSelector('#fjcopy'); await g.waitForTimeout(1500); await shot(g, 'damaged');
      ok(await stored(g) === damaged && await stored(g, KEY + '.bad') === damaged, 'a damaged save is left alone until the player picks, and is kept');
      await tap(g, 'Start a new farm'); ok(await stored(g) === damaged, 'a new farm needs a second tap');
      await tap(g, '54,321'); await play(g); ok((await st(g)).gold >= 54321 && (await st(g)).lv === lv, 'the picked copy opens', await st(g)); ok(!g.errs.length, 'no page errors', g.errs); await c.close();
    }),
    part('code recovery', async () => { // no copies at all: paste a code
      const { c, g } = await session({ [KEY]: '{"v":2,"lev' }); await g.waitForSelector('#fjcopy'); await g.waitForTimeout(1200); await shot(g, 'damaged-no-copies');
      const code = await g.evaluate((f) => FarmSave.encode(f), FARM); await tap(g, 'Paste a farm code'); await g.fill('#fjcode textarea', code); await tap(g, /^Load$/); await g.waitForFunction("[...document.querySelectorAll('#fjcode button')].some(b=>b.textContent==='Load it')"); await tap(g, 'Load it');
      await g.waitForFunction("!document.getElementById('fjcode')"); await play(g); ok((await st(g)).lv === lv, 'a farm code replaces a damaged save', await st(g)); ok(!g.errs.length, 'no page errors', g.errs); await c.close();
      const n = await session({ [KEY]: JSON.stringify({ ...FARM, v: 3 }) }); await n.g.waitForSelector('#fjcopy'); ok((await stored(n.g)).includes('"v":3'), 'a farm from a newer game is not replaced'); await tap(n.g, 'Start a new farm'); await tap(n.g, 'Tap again'); await play(n.g);
      ok((await st(n.g)).lv === 1 && (await stored(n.g, KEY + '.bad')).includes('"v":3'), 'a new farm on request; the unread one is kept'); await n.c.close();
    }),
    part('full', async () => { // storage full while playing
      const { c, g } = await session({ [KEY]: json }); await play(g); await g.evaluate('save()'); const good = await stored(g);
      await g.evaluate("window.__si=Storage.prototype.setItem;Storage.prototype.setItem=function(){throw new DOMException('q','QuotaExceededError')};__G.st.gold=777777;save()");
      await g.waitForSelector('#fjsave'); await g.waitForTimeout(500); await shot(g, 'not-saved'); ok(await stored(g) === good, 'device full: a warning shows, the last good save stays');
      await tap(g, 'Copy code'); await g.waitForTimeout(300); const code = await g.evaluate('navigator.clipboard.readText()'); ok((await g.evaluate((x) => FarmSave.decode(x), code)).gold === 777777, 'its farm code holds the unsaved play');
      await g.evaluate('Storage.prototype.setItem=window.__si'); await tap(g, 'Try again'); await g.waitForTimeout(200); ok(!(await g.$('#fjsave')) && JSON.parse(await stored(g)).gold === 777777, 'Try again saves and the warning goes'); ok(!g.errs.length, 'no page errors', g.errs); await c.close();
      const d = await session({}, "Object.defineProperty(window,'localStorage',{get(){throw new DOMException('no','SecurityError')}})").catch((e) => ({ e })); await play(d.g); await d.g.evaluate('save()'); ok(!(await d.g.$('#fjsave')), 'storage refused on a new farm: the warning waits until the farmer is picked'); await d.g.evaluate('__G.st.look.set=1;save()'); ok(!!(await d.g.$('#fjsave')), 'storage refused: the game plays and says it is not saving'); await d.c.close();
    }),
    part('codes', async () => { // import over a farm, bad codes, back to the copy, Start over
      const { c, g } = await session({ [KEY]: json }); await play(g); await g.evaluate('__G.st.gold=1234;save()'); const other = { ...FARM, gold: 999, level: lv + 1, xp: 1e6 };
      const code = await g.evaluate((f) => FarmSave.encode(f), other), before = await stored(g);
      const flip = code.slice(0, 200) + (code[200] === 'A' ? 'B' : 'A') + code.slice(201), res = await g.evaluate((L) => Promise.all(L.map((x) => FarmSave.decode(x).then((o) => o && o.level))), [code.slice(0, -400), flip, code.slice(0, 300), 'FJ1.abc', '', 'hello', code.replace(/\.[a-z0-9]+$/, ''), code]);
      ok(JSON.stringify(res) === JSON.stringify([null, null, null, null, null, null, lv + 1, lv + 1]), 'cut or changed codes are refused; codes from before the checksum still work', res);
      await g.evaluate('__G.ui.openTransfer()'); await g.waitForTimeout(500); await shot(g, 'move-my-farm');
      await g.evaluate('__G.ui.codeCard()'); await g.fill('#fjcode textarea', code.slice(0, -400)); await tap(g, /^Load$/); await g.waitForTimeout(300); ok((await g.textContent('#fjcode')).includes('did not work') && await stored(g) === before || JSON.parse(await stored(g)).gold === 1234, 'a cut code leaves the farm alone');
      await g.fill('#fjcode textarea', code); await tap(g, /^Load$/); await g.waitForTimeout(400); await Promise.all([g.waitForNavigation(), tap(g, 'Load it')]); await play(g); ok((await st(g)).lv === lv + 1, 'the pasted farm opens', await st(g));
      await g.evaluate('FarmSave.browse()'); await g.waitForTimeout(200); await shot(g, 'earlier-copies'); await tap(g, '1,234 gold'); await g.waitForTimeout(200); await shot(g, 'go-back'); await Promise.all([g.waitForNavigation(), tap(g, 'Load it')]); await play(g); ok((await st(g)).gold === 1234 && (await st(g)).lv === lv, 'the farm it replaced comes back from Earlier copies', await st(g));
      await g.evaluate("__G.ui.confirmReset()"); await g.waitForTimeout(700); await g.evaluate("(()=>{const f=n=>n.list?n.list.flatMap(f):[n];const m=__G.ui.modal;const t=f(m).find(o=>o.text==='Reset');window.__r=t.getWorldTransformMatrix();const k=__G.dpr;window.__p=[__r.tx/k,__r.ty/k]})()"); const [x, y] = await g.evaluate('__p'); await g.touchscreen.tap(x, y); await g.waitForTimeout(1500);
      ok((await st(g)).lv === 1 && (await g.evaluate("FarmSave.list().some(c=>c.slot==='keep'&&c.farm.gold===1234)")), 'Start over keeps the old farm as a copy', await st(g)); ok(!g.errs.length, 'no page errors', g.errs); await c.close();
    }),
    part('windows', async () => { // two windows, closing the page, the clock
      const { c, g } = await session({ [KEY]: json }); await play(g); const g2 = await c.newPage(); await g2.goto(URL); await g2.bringToFront(); await play(g2); await g2.evaluate('__G.st.gold=5000;save()'); await g.evaluate('__G.st.gold=1;save()');
      await g.bringToFront(); ok(!!(await g.$('#fjsave')) && JSON.parse(await stored(g2)).gold === 5000, 'a second window: the older one stops instead of writing over it'); await shot(g, 'other-window');
      const all = () => g2.evaluate(() => JSON.stringify(Object.entries(localStorage).filter(([k]) => !k.includes('playlog')).sort().map(([k, v]) => [k, k === 'farmerjack.v2' ? JSON.parse(v).gold : v]))), had = await all();
      const old = await g.evaluate((f) => FarmSave.encode(f), { ...FARM, gold: 42 }); await g.evaluate('__G.ui.codeCard()'); await g.fill('#fjcode textarea', old); await tap(g, /^Load$/); await g.waitForTimeout(400); await tap(g, 'Load it'); await g.waitForTimeout(300);
      ok(!(await g.$('#fjcode')) && (await g.textContent('#fjsave')).includes('another window') && await all() === had, 'the older window can not load a farm code over the newer farm');
      await Promise.all([g.waitForNavigation(), tap(g, 'Play here')]); await play(g); ok((await st(g)).gold === 5000, 'Play here opens the newer farm'); await g2.close();
      await g.evaluate('__G.st.gold=6000'); await g.reload(); await play(g); ok((await st(g)).gold === 6000, 'closing or refreshing the page saves the last moments', await st(g));
      await g.evaluate("(()=>{const s=__G.st,D=Date.now()+2*864e5;s.fish.sta=150;s.fish.t=D;s.lum.en=150;s.lum.t=D;s.level=Math.max(24,s.level);s.plots[0].crop='wheat';s.plots[0].w=true;s.plots[0].t=D;s.order=null;s.nextOrder=D+3e4;s.mine={en:150,t:D,day:'',adUsed:false,pick:0,hits:0,rock:null,tot:0,met:0};save()})()"); await g.reload(); await play(g);
      const e = await st(g, 's=>[s.fish.sta,s.lum.en,mineEn()]'); ok(e.every((v) => v >= 100 && v < 151), 'clock corrected by 2 days: energy stays', e); const w = await st(g, 's=>[plotStage(s.plots[0]),s.nextOrder-Date.now()]'); ok(w[0] >= 0 && w[1] < 46000, 'clock corrected by 2 days: the crop grows and the next order comes soon', w); ok(!g.errs.length, 'no page errors', g.errs); await c.close();
    }),
  ]);
  await b.close(); if (bad) process.exitCode = 1;
})();
