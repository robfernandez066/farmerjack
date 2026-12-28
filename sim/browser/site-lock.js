'use strict';
/* The password screen of the web test version, on its real address (answered from this folder): index.html and play/.
   A wrong password starts nothing and leaves every stored byte alone; the right one opens the same farm; the device is asked once; a new password asks again.
   Uses a throwaway password, whatever src/lock.json holds. Pictures: node browser/site-lock.js DIR */
const { chromium } = require('playwright');
const path = require('path');
const fs = require('fs');
const { execFileSync } = require('child_process');
const REPO = path.resolve(__dirname, '..', '..'), HOST = 'https://robfernandez066.github.io', BASE = HOST + '/farmerjack/', DIR = process.argv[2];
const TYPES = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.json': 'application/json', '.png': 'image/png', '.webp': 'image/webp', '.woff2': 'font/woff2', '.mp3': 'audio/mpeg', '.ogg': 'audio/ogg', '.wav': 'audio/wav' };
const key = (pw) => execFileSync('node', [path.join(REPO, 'src/lock-hash.js')], { env: { ...process.env, SITE_PASSWORD: pw } }).toString();
const build = (lock) => JSON.parse(execFileSync('python3', ['-B', '-c', `import sys,json;sys.path.insert(0,sys.argv[1]);import build
o=json.load;build.json.load=lambda f:json.loads(sys.argv[2]) if f.name.endswith('lock.json') else o(f)
print(json.dumps({'':build.page(),'play/':build.locked(build.preview(build.public())[0])}))`, REPO, lock], { maxBuffer: 64 << 20 }));
const FARM = JSON.stringify(JSON.parse(fs.readFileSync(path.join(REPO, 'sim/fixtures/saves/post-tutorial.json'), 'utf8')).save);
const ok = (c, m, x) => { if (!c) throw new Error('FAIL: ' + m + (x === undefined ? '' : ' ' + JSON.stringify(x).slice(0, 300))); console.log('ok  ' + m); };

(async () => {
  let pages = build(key('Seven Muddy Boots'));
  const browser = await chromium.launch({ args: ['--use-gl=swiftshader', '--enable-unsafe-swiftshader', '--mute-audio'] });
  for (const [at, KEY] of [['', 'farmerjack.v2'], ['play/', 'farmerjack.public']]) {
    const ctx = await browser.newContext({ viewport: { width: 375, height: 667 }, deviceScaleFactor: DIR ? 2 : 1, isMobile: true, hasTouch: true, timezoneId: 'America/New_York' }), errs = [], n = '/' + at;
    await ctx.route(HOST + '/**', (r) => {
      const f = decodeURIComponent(r.request().url().split(/[?#]/)[0].slice(BASE.length)), full = path.join(REPO, f);
      if (f in pages) return r.fulfill({ status: 200, contentType: TYPES['.html'], body: pages[f] });
      return fs.existsSync(full) ? r.fulfill({ status: 200, contentType: TYPES[path.extname(f)] || 'application/octet-stream', body: fs.readFileSync(full) }) : r.fulfill({ status: 404, body: '' });
    });
    const p = await ctx.newPage(); p.on('pageerror', (e) => errs.push(String(e)));
    const all = () => p.evaluate(() => JSON.stringify(Object.entries(localStorage).sort())), farm = () => p.evaluate((k) => JSON.parse(localStorage.getItem(k) || '{}'), KEY);
    const shot = (s) => DIR && p.screenshot({ path: path.join(DIR, `lock-${at ? 'play' : 'main'}-${s}.png`) });
    const locked = () => p.locator('#lock').isVisible(), started = () => p.waitForSelector('#load.ready', { timeout: 60000 });
    /* put a played farm there first, without the game running */
    await p.goto(BASE + at); await p.evaluate(([k, v]) => localStorage.setItem(k, v), [KEY, FARM]); await p.reload();
    const before = await all(), gold = JSON.parse(FARM).gold;
    ok(await locked(), n + ' asks for a password'); await p.waitForTimeout(300); await shot('1-ask');
    await p.fill('#lockIn', 'wrong word'); await p.click('#lock button'); await p.waitForFunction(() => document.getElementById('lockMsg').textContent === 'Wrong password'); await shot('2-wrong');
    await p.waitForTimeout(9000); // past the update check and several saves of a running game
    ok(await locked() && await p.evaluate(() => !document.querySelector('#g canvas') && !document.querySelector('#load.ready')), n + ' a wrong password starts nothing');
    ok(await all() === before, n + ' a wrong password changes nothing that is stored');
    await p.fill('#lockIn', ' seven muddy boots. '); await p.keyboard.press('Enter'); await started(); await shot('3-open');
    ok(!(await locked()), n + ' the right password opens it');
    await p.mouse.click(180, 600); await p.waitForTimeout(6000); const f = await farm();
    ok(f.tut >= 99 && f.level === JSON.parse(FARM).level && f.gold === gold, n + ' the same farm is there', { tut: f.tut, level: f.level, gold: f.gold });
    await p.reload(); await started(); ok(!(await locked()), n + ' it does not ask again');
    const was = pages; pages = build(key('Another Barn Door')); await p.reload(); ok(await locked(), n + ' a new password asks once more'); pages = was;
    ok(!errs.length, n + ' no page errors', errs); await ctx.close();
  }
  await browser.close(); console.log('all passed');
})().catch((e) => { console.error(String(e.stack || e)); process.exit(1); });
