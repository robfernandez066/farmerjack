'use strict';
/* Drive the REAL game (index.html, Phaser, every scene) in headless Chromium with a controlled clock and
   controlled Math.random. Used for things only the full game can tell us:
   - save fixtures produced by the game's own code (export-saves.js)
   - baseline captures of player actions that still live inside scene/menu methods (capture-actions.js),
     taken BEFORE Phase 1 moves them, so the refactor can be compared against them.
   Needs: a static server on the repo root (README) and Playwright (preinstalled in the Claude container;
   elsewhere `npm i -D playwright && npx playwright install chromium`). */
const { chromium } = require('playwright');
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const { execFileSync } = require('child_process');

const URL = process.env.FJ_URL || 'http://127.0.0.1:8765/index.html';
const REPO = path.resolve(__dirname, '..', '..');

/* ---- Build freshness guard ----
   index.html is generated from src/ by build.py, and deploy stamps FJ_BUILD into it. A browser run against a stale
   index.html would test old code while passing. So by default the harness never uses the index.html on disk: it
   asks build.py itself (bundle(), the same function the build uses) for the page built from the current src/,
   and serves that for the game URL. Sprites, Phaser and everything else still come from the server.
   FJ_USE_DISK_INDEX=1 serves the disk file instead, and then refuses to run unless it matches src/ (ignoring the
   deploy stamp), i.e. what `python3 build.py --check` checks. */
const STAMP = /const FJ_BUILD='[^']*'/;
let built = null;
function freshPage() {
  if (!built) {
    const html = execFileSync('python3', ['-B', '-c', 'import sys;sys.path.insert(0,sys.argv[1]);import build;sys.stdout.write(build.bundle())', REPO], { maxBuffer: 64 << 20 }).toString();
    const disk = fs.readFileSync(path.join(REPO, 'index.html'), 'utf8');
    const norm = (t) => t.replace(STAMP, "const FJ_BUILD='__BUILD__'");
    built = { html, diskFresh: norm(disk) === norm(html), srcHash: crypto.createHash('sha1').update(html).digest('hex').slice(0, 12) };
  }
  return built;
}
function sourceInfo() {
  const b = freshPage();
  const useDisk = process.env.FJ_USE_DISK_INDEX === '1';
  if (useDisk && !b.diskFresh) throw new Error('index.html is out of date with src/ (run python3 build.py, or unset FJ_USE_DISK_INDEX to test src/ directly)');
  return { mode: useDisk ? 'disk index.html (checked fresh)' : 'built from src/ by build.bundle()', diskFresh: b.diskFresh, srcHash: b.srcHash };
}

/* Runs in the page before any game code. rand: {seed: n} uses a seeded generator (for Math.random and, through
   crypto.getRandomValues, for the game's own gameplay generator); {const: x} makes every
   Math.random() return x. Boot with a seed: a constant value during boot stalls Phaser's scene start, so switch
   to a constant with window.__fjRand({const: x}) only around the action being captured.
   The clock is frozen at `start` and only moves through window.__fjClock. */
function initScript({ start, rand }) {
  return `(() => {
    const RealDate = Date; let T = ${Number(start)};
    class FJDate extends RealDate { constructor(...a) { if (a.length === 0) super(T); else super(...a); } static now() { return T; } }
    window.Date = FJDate;
    window.__fjClock = { get: () => T, set: (v) => { T = v; }, add: (ms) => { T += ms; } };
    const seeded = (seed) => { let a = seed >>> 0; return () => { a |= 0; a = a + 0x6D2B79F5 | 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; };
    const R0 = ${JSON.stringify(rand)};
    const base = seeded(R0.seed != null ? R0.seed : 1);
    let C = R0.const != null ? R0.const : null, draws = 0;
    /* The game seeds its gameplay generator (gameRng, 04_systems.js) from crypto.getRandomValues at boot. Seed that
       too, from its own stream, so boot-time gameplay rolls (e.g. the daily quest board) repeat run to run. */
    if (window.crypto && crypto.getRandomValues) {
      const cg = seeded((R0.seed != null ? R0.seed : 1) ^ 0x5eed);
      crypto.getRandomValues = (arr) => { for (let i = 0; i < arr.length; i++) arr[i] = Math.floor(cg() * 4294967296) >>> 0; return arr; };
    }
    /* In constant mode only the game's own code gets the constant. Phaser's internals (texture keys, UUIDs)
       need distinct values, so calls coming from phaser.min.js keep drawing from the seeded stream. */
    Math.random = () => {
      draws++;
      if (C == null) return base();
      const caller = (new Error().stack || '').split('\\n')[2] || '';
      return caller.includes('phaser.min.js') ? base() : C;
    };
    /* __fjRand({const:x}): game code's Math.random AND the gameplay generator (__G.rng, when the game has one) return x.
       __fjRand({seq:[...]}): only the gameplay generator is scripted, value by value, for cases a constant cannot reach
       (e.g. "rare fish, then species #2"); cosmetic Math.random stays seeded. Extra draws past the script repeat its last
       value and are counted in __fjSeqOver. __fjRand({}) restores normal play. */
    let G0 = null; window.__fjSeqOver = 0;
    window.__fjRand = (R) => {
      C = R.const != null ? R.const : null;
      const G = window.__G; if (!G || !('rng' in G)) return;
      if (!G0) G0 = G.rng;
      if (R.const != null) G.rng = () => R.const;
      else if (R.seq) { const q = R.seq.slice(); let last = q[q.length - 1]; G.rng = () => { if (q.length) return (last = q.shift()); window.__fjSeqOver++; return last; }; }
      else G.rng = G0;
    };
    window.__fjDraws = () => draws;
  })();`;
}

async function openGame({ start, rand = { seed: 1 }, save = null, viewport = { width: 390, height: 760 }, query = '' } = {}) {
  if (typeof start === 'string') start = Date.parse(start); // the page clock needs ms (an ISO string froze Date at NaN)
  const browser = await chromium.launch({ args: ['--use-gl=swiftshader', '--enable-unsafe-swiftshader'] });
  const ctx = await browser.newContext({ viewport });
  await ctx.addInitScript(initScript({ start, rand }));
  if (save) await ctx.addInitScript(`try{localStorage.setItem('farmerjack.v2', ${JSON.stringify(typeof save === 'string' ? save : JSON.stringify(save))})}catch(e){}`);
  const src = sourceInfo();
  const base = new globalThis.URL(URL);
  const probe = await fetch(new globalThis.URL('phaser.min.js', base)).catch((e) => ({ ok: false, statusText: e.message }));
  if (!probe.ok) throw new Error(`no game server at ${base.origin} (${probe.statusText}). Start one at the repo root: python3 -m http.server ${base.port || 80}`);
  if (process.env.FJ_USE_DISK_INDEX !== '1') {
    const html = freshPage().html;
    await ctx.route((u) => u.pathname.endsWith('/index.html') || u.pathname === '/', (route) => route.fulfill({ status: 200, contentType: 'text/html; charset=utf-8', body: html }));
  }
  const page = await ctx.newPage();
  const errors = [];
  page.on('pageerror', (e) => errors.push(String(e)));
  await page.goto(URL + query); // query: e.g. '?playlog=new' (the route above matches on the path)
  await page.waitForFunction('window.__G && __G.ui && __G.farm', null, { timeout: 30000 });
  await page.waitForTimeout(800);
  await page.mouse.click(viewport.width / 2, viewport.height * 0.8); // tap to start (title screen builds the HUD)
  await page.waitForTimeout(1200);
  return { browser, page, errors, src, close: () => browser.close() };
}

module.exports = { openGame, URL, sourceInfo };
