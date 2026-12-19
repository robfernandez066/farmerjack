'use strict';
/* Drive the REAL game (index.html, Phaser, every scene) in headless Chromium with a controlled clock and
   controlled Math.random. Used for things only the full game can tell us:
   - save fixtures produced by the game's own code (export-saves.js)
   - baseline captures of player actions that still live inside scene/menu methods (capture-actions.js),
     taken BEFORE Phase 1 moves them, so the refactor can be compared against them.
   Needs: a static server on the repo root (README) and Playwright (preinstalled in the Claude container;
   elsewhere `npm i -D playwright && npx playwright install chromium`). */
const { chromium } = require('playwright');

const URL = process.env.FJ_URL || 'http://127.0.0.1:8765/index.html';

/* Runs in the page before any game code. rand: {seed: n} uses a seeded generator; {const: x} makes every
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
    /* In constant mode only the game's own code gets the constant. Phaser's internals (texture keys, UUIDs)
       need distinct values, so calls coming from phaser.min.js keep drawing from the seeded stream. */
    Math.random = () => {
      draws++;
      if (C == null) return base();
      const caller = (new Error().stack || '').split('\\n')[2] || '';
      return caller.includes('phaser.min.js') ? base() : C;
    };
    window.__fjRand = (R) => { C = R.const != null ? R.const : null; };
    window.__fjDraws = () => draws;
  })();`;
}

async function openGame({ start, rand = { seed: 1 }, save = null, viewport = { width: 390, height: 760 } } = {}) {
  const browser = await chromium.launch({ args: ['--use-gl=swiftshader', '--enable-unsafe-swiftshader'] });
  const ctx = await browser.newContext({ viewport });
  await ctx.addInitScript(initScript({ start, rand }));
  if (save) await ctx.addInitScript(`try{localStorage.setItem('farmerjack.v2', ${JSON.stringify(typeof save === 'string' ? save : JSON.stringify(save))})}catch(e){}`);
  const page = await ctx.newPage();
  const errors = [];
  page.on('pageerror', (e) => errors.push(String(e)));
  await page.goto(URL);
  await page.waitForFunction('window.__G && __G.ui && __G.farm', null, { timeout: 30000 });
  await page.waitForTimeout(800);
  await page.mouse.click(viewport.width / 2, viewport.height * 0.8); // tap to start (title screen builds the HUD)
  await page.waitForTimeout(1200);
  return { browser, page, errors, close: () => browser.close() };
}

module.exports = { openGame, URL };
