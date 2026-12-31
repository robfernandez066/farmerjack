'use strict';
/* Headless loader: runs the game's own rule files (src/js) in a Node sandbox, with no Phaser and no browser.
   Nothing is copied or re-typed: the simulator reads the same tables and calls the same functions the live game uses.

   How it works
   - build.py joins src/js/*.js in file-name order into ONE classic script wrapped in a single `{ ... }` block.
     We do the same for a subset of those files (the ones that hold config, state and pure rules) and close the block.
   - Top-level names inside that block are invisible from outside, so we append an export list before the closing
     brace. The list is discovered from the source (no hand-maintained list to go stale) and checked at runtime.
   - The sandbox gets a virtual clock (Date), a seeded Math.random, an in-memory localStorage and recording
     stand-ins for UI/sound. See clock.js, rng.js, sink.js. */
const fs = require('fs');
const path = require('path');
const vm = require('vm');
const { sandboxDate } = require('./clock');
const { sandboxMath } = require('./rng');
const { makeSink } = require('./sink');

const REPO = path.resolve(__dirname, '..', '..');
const JS_DIR = path.join(REPO, 'src', 'js');

/* The files that hold tunables, save state and pure rules. Scene/UI files (05+) need Phaser and are not loaded;
   Phase 1 moves their rule halves into a rules file that gets added here. */
const HEADLESS_FILES = ['00_config.js', '01_art.js', '03_state.js', '03b_save.js', '04_systems.js', '04b_rules.js', '04d_packs.js'];

const RESERVED = new Set(('break case catch class const continue debugger default delete do else enum export extends false finally for function if import in instanceof new null return super switch this throw true try typeof var void while with yield let static implements interface package private protected public await async of get set undefined NaN Infinity arguments eval').split(' '));

/* Same order as build.py: sorted(glob('src/js/*.js')). */
function buildOrder() {
  return fs.readdirSync(JS_DIR).filter((f) => f.endsWith('.js')).sort();
}

/* Over-approximate the top-level declarations; names that turn out not to be top-level are dropped at runtime. */
function exportCandidates(code) {
  const names = new Set();
  const pats = [
    /(?:^|[;{}\n])\s*(?:async\s+)?function\s*\*?\s*([A-Za-z_$][\w$]*)\s*\(/g,
    /(?:^|[;{}\n])\s*(?:const|let|var|class)\s+([A-Za-z_$][\w$]*)/g,
    /,\s*([A-Za-z_$][\w$]*)\s*=(?![=>])/g,
  ];
  for (const re of pats) for (const m of code.matchAll(re)) if (!RESERVED.has(m[1])) names.add(m[1]);
  return [...names].sort();
}

/* The public build: every stretch between two dev marks cut out, like strip_dev in build.py (no Dev menu, no stand-in ads or
   purchases, its own save key). Marks that do not pair up fail, as they do there. */
function stripDev(t) {
  const out = t.replace(/\/\*@dev\*\/(?:(?!\/\*@dev\*\/)[\s\S])*?\/\*@\/dev\*\//g, '');
  if (/\/\*@\/?dev\*\//.test(out)) throw new Error('loader: dev marks do not pair up');
  return out;
}

function readSource(files, build = 'dev') {
  if (build !== 'dev' && build !== 'public') throw new Error(`loader: unknown build ${build} (dev | public)`);
  const order = buildOrder();
  for (const f of files) if (!order.includes(f)) throw new Error(`loader: src/js/${f} does not exist (files: ${order.join(', ')})`);
  const list = [...files].sort((a, b) => order.indexOf(a) - order.indexOf(b));
  if (list[0] !== order[0]) throw new Error(`loader: the first loaded file must be ${order[0]} (it opens the game's { } block)`);
  const parts = [];
  const map = []; // [startLine, file]
  let line = 1;
  for (const f of list) {
    const raw = fs.readFileSync(path.join(JS_DIR, f), 'utf8'), src = build === 'public' ? stripDev(raw) : raw;
    map.push([line, f]);
    parts.push(src);
    line += src.split('\n').length; // build.py joins with '\n'
  }
  const code = parts.join('\n');
  if (!/^\s*\{/.test(code)) throw new Error('loader: the game source no longer starts with "{". build.py wrapping changed; update loader.js');
  return { code, list, map };
}

function makeStorage() {
  const m = new Map();
  return {
    getItem: (k) => (m.has(String(k)) ? m.get(String(k)) : null),
    setItem: (k, v) => { m.set(String(k), String(v)); },
    removeItem: (k) => { m.delete(String(k)); },
    clear: () => m.clear(),
    key: (i) => [...m.keys()][i] ?? null,
    get length() { return m.size; },
    _map: m,
  };
}

/**
 * Load the game's rules into a fresh, isolated sandbox.
 * @param {object} o
 * @param {VirtualClock} o.clock   virtual clock (required)
 * @param {{gameplay:Stream,cosmetic:Stream}} o.rng  seeded streams (required)
 * @param {Array} o.log            array that receives UI/sound/timer calls
 * @param {string[]} [o.files]     src/js files to load (default HEADLESS_FILES)
 * @param {'dev'|'public'} [o.build] which build's rules: the development build (default) or the public one, without ads and purchases
 * @param {object} [o.packs]        after-launch content to switch on (src/js/04d_packs.js): {on: ['pigs', 'field3', 'cannery', 'sugar'], tune: {changed settings}}; default none = today's game
 * @param {'sink'|'none'} [o.ui]   what G.ui / G.farm are: recording stand-ins (like the live game, where they exist) or absent
 */
/* Speed only (profiling: the ET day key, ETFMT.format, ran thousands of times per simulated session). A DateTimeFormat
   that shows no hour, minute or second gives the same text for every moment of one UTC hour (US time zones change day
   and offset on whole hours), so its format() result is cached per hour. Everything else is the real Intl. */
function cachedIntl() {
  const Real = Intl.DateTimeFormat;
  function DateTimeFormat(loc, opt = {}) {
    const f = new Real(loc, opt);
    if (opt.hour || opt.minute || opt.second || opt.timeStyle || opt.dateStyle) return f;
    const cache = new Map(), fmt = f.format.bind(f);
    return new Proxy(f, { get(t, k) {
      if (k !== 'format') { const v = t[k]; return typeof v === 'function' ? v.bind(t) : v; }
      return (d) => {
        const ms = d === undefined ? Date.now() : +d;
        if (!Number.isFinite(ms)) return fmt(d);
        const key = Math.floor(ms / 3600000);
        let v = cache.get(key);
        if (v === undefined) { v = fmt(ms); if (cache.size > 5000) cache.clear(); cache.set(key, v); }
        return v;
      };
    } });
  }
  return Object.assign(Object.create(Intl), { DateTimeFormat });
}

function loadGame(o) {
  const { clock, rng, log = [], files = HEADLESS_FILES, build = 'dev', ui = 'sink', packs = null } = o;
  if (!clock || !rng) throw new Error('loadGame needs {clock, rng}');
  const { code, list, map } = readSource(files, build);
  const cands = exportCandidates(code);
  const packCode = packs && packs.on && packs.on.length ? `\n;packsOn(${JSON.stringify(Object.fromEntries(packs.on.map((k) => [k, 1])))},${JSON.stringify(packs.tune || null)});` : '';
  const exportCode = `${packCode}\n;globalThis.__FJ_CANDIDATES=[${cands.map((n) => `[${JSON.stringify(n)},()=>${n}]`).join(',')}];\n}`;
  const storage = makeStorage();
  const timer = (kind) => (fn, ms) => { log.push({ timer: kind, ms }); return 0; };
  const ctx = {
    console,
    Math: sandboxMath(rng.cosmetic), // looks-only randomness; gameplay rolls go through the game's grand() -> G.rng (set below)
    Date: sandboxDate(clock),
    Intl: cachedIntl(), // same output as Intl; whole-day formats (the ET day key) cached per hour (speed only)
    localStorage: storage,
    setTimeout: timer('setTimeout'), setInterval: timer('setInterval'), clearTimeout() {}, clearInterval() {},
    requestAnimationFrame: timer('raf'),
    fetch: () => new Promise(() => {}),
    navigator: { userAgent: 'farmerjack-sim', maxTouchPoints: 0, vibrate() {} },
    location: { hash: '', search: '', href: 'http://sim.local/', reload() {} },
    document: { hidden: false, createElement: () => makeSink('canvas', log), addEventListener() {}, removeEventListener() {}, body: makeSink('document.body', log) },
    addEventListener() {}, removeEventListener() {},
    Snd: makeSink('Snd', log),
    Phaser: makeSink('Phaser', log),
  };
  ctx.window = ctx;
  ctx.self = ctx;
  vm.createContext(ctx);
  const base = new Set(Object.keys(ctx));
  try {
    vm.runInContext(code + exportCode, ctx, { filename: 'farmerjack-rules.js' });
  } catch (e) {
    const m = /farmerjack-rules\.js:(\d+)/.exec(e.stack || '');
    const where = m ? locate(map, +m[1]) : 'unknown line';
    throw new Error(`loader: the game's rule files failed to load at ${where}: ${e.message}`);
  }
  const api = {};
  for (const [name, get] of ctx.__FJ_CANDIDATES) {
    if (base.has(name)) continue;
    try { get(); } catch (e) { continue; } // not a top-level name
    Object.defineProperty(api, name, { get, enumerable: true });
  }
  delete ctx.__FJ_CANDIDATES;
  if (!api.G || !api.loadState || !api.now) throw new Error('loader: core names (G, loadState, now) not found. Did the game files change shape?');
  if (typeof api.grand !== 'function') throw new Error("loader: the game has no grand() gameplay RNG hook (00_config.js); this simulator needs it");
  api.G.rng = rng.gameplay.random; // every gameplay roll in the game now draws from the run's seeded gameplay stream
  if (ui === 'sink') { api.G.ui = makeSink('G.ui', log); api.G.farm = makeSink('G.farm', log); }
  return { api, ctx, storage, files: list, lineMap: map, locate: (n) => locate(map, n) };
}

function locate(map, n) {
  let cur = map[0];
  for (const m of map) if (m[0] <= n) cur = m;
  return `src/js/${cur[1]}:${n - cur[0] + 1}`;
}

module.exports = { loadGame, stripDev, HEADLESS_FILES, buildOrder, exportCandidates, REPO, JS_DIR };
