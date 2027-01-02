'use strict';
/* Browser smoke test: the paths that must never break, in the real game with finger taps on a small phone (360 x 640). Runs on every pull request, in about a minute.
   - new farm: the tutorial to its end, with the game closed and reopened at the sell step, then a reload keeps the farm
   - a farm after a day of play (made by the simulator): recap, harvest, plant, water, sell, order, collect, menus, privacy policy; closing the game keeps it
   - pond, woods and mine: go there, use the button, come back
   - an ad watched while the tree falls: the woods go on afterwards
   - the Back button of the Android app: closes what is open, leaves the pond, woods and mine, and does nothing on the farm
   - public build: complete folder, starts, saves, no development tools
   Any page error, console error or missing file fails it. Needs Playwright and Python, no server: files are served from this checkout, at the
   address players use, so the DEV button is off as it is for them.
   Usage: node browser/smoke.js [part of a check's name]   SHOTS=dir: where the picture of a failure goes (default sim/out) */
process.env.TZ = 'America/New_York';
const { chromium } = require('playwright');
const { execFileSync } = require('child_process');
const fs = require('fs');
const os = require('os');
const path = require('path');
const { runPlayer } = require('../lib/player');
const { loadProfile } = require('../lib/config');
const { systemsFor } = require('../lib/systems');

const REPO = path.resolve(__dirname, '..', '..'), SHOTS = process.env.SHOTS || path.join(__dirname, '..', 'out');
const HOST = 'https://robfernandez066.github.io', URL = HOST + '/farmerjack/', W = 360, H = 640, KEY = 'farmerjack.v2';
const TYPES = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.json': 'application/json', '.png': 'image/png', '.mp3': 'audio/mpeg', '.ogg': 'audio/ogg', '.wav': 'audio/wav', '.ttf': 'font/ttf', '.woff2': 'font/woff2' };

/* the clock runs as usual and can be moved on, for growing crops */
const CLOCK = (at) => `(()=>{const R=Date,t0=R.now();window.__skip=0;class D extends R{constructor(...a){if(a.length)super(...a);else super(D.now())}static now(){return ${at}+R.now()-t0+window.__skip}}window.Date=D})()`;

/* what a player can see and press, read from the game's own objects */
const EYES = `(()=>{if(window.__eyes)return;const k=()=>__G.game.canvas.width/innerWidth,scenes=()=>__G.game.scene.getScenes(true);
const walk=(o,f)=>{if(o.visible===false||o.alpha===0)return;f(o);(o.list||[]).forEach((c)=>walk(c,f))},at=(o)=>{const m=o.getWorldTransformMatrix();return[m.tx/k(),m.ty/k()]};
const text=(o)=>{const t=[];walk(o,(x)=>{if(x.type==='Text')t.push(x.text.replace(/\\u200c/g,''))});return t.join(' ').replace(/\\s+/g,' ').trim()};
const panel=()=>scenes().map((s)=>s.modal).find((m)=>m)||null,tip=()=>{const b=__G.ui.tutBox;return b&&b.visible?b:null};
window.__eyes={scene:()=>scenes().map((s)=>s.sys.settings.key).join(),panel:()=>{const p=panel();return p?text(p):''},
 buttons:(root)=>{const o=[],r=root==='tip'?tip():root==='all'?null:panel(),add=(x)=>{if(x.input&&x.input.enabled&&x.type==='Container'){const[a,b]=at(x);o.push({t:text(x),x:a,y:b,w:x.width*x.getWorldTransformMatrix().scaleX/k()})}};if(r)walk(r,add);else if(root==='all')scenes().forEach((s)=>{if(s.sys.settings.key!=='farm')s.children.list.forEach((c)=>walk(c,add))});return o},
 hand:()=>{let p=null;try{p=__G.ui.pointerTarget&&__G.ui.pointerTarget()}catch(e){}return p?[p.x/k(),p.y/k()]:null},
 world:(x,y)=>{const q=__G.farm.toScreen(x,y);return[q.x/k(),q.y/k()]},
 plots:(mode)=>__G.st.plots.filter((p)=>plotMode(p)===mode).map((p)=>({r:p.r,at:__eyes.world(p.c*16+8,p.r*16+8)})),
 look:(x,y)=>{const F=__G.farm,c=F.cameras.main;c.panEffect.reset();c.zoomEffect.reset();c.setZoom(F.zlim(__G.z0*.62));c.centerOn(x,y);c.preRender();F.camMoved()}}})()`;

class Player {
  constructor(page, cdp) { this.page = page; this.cdp = cdp; }
  ev(js) { return this.page.evaluate(js); }
  wait(ms) { return this.page.waitForTimeout(ms); }
  async until(js, what, ms = 15000) { try { await this.page.waitForFunction(js, null, { timeout: ms }); } catch (e) { throw new Error('waited in vain for: ' + what); } }
  must(ok, what, info) { if (!ok) throw new Error(what + (info === undefined ? '' : ' ' + JSON.stringify(info))); }
  async start(dev = true) {
    await this.page.waitForFunction("document.querySelector('#load.ready')", null, { timeout: 60000 }); await this.wait(300);
    await this.page.touchscreen.tap(W / 2, H * 0.78);
    if (dev) { await this.until('window.__G&&__G.started&&__G.ui&&__G.farm', 'the farm to open'); await this.ev(EYES); }
    await this.wait(900);
  }
  async reopen() { await this.page.reload(); await this.start(); }
  async tap([x, y], ms = 600) { await this.page.touchscreen.tap(x, y); await this.wait(ms); }
  finger(type, p) { return this.cdp.send('Input.dispatchTouchEvent', { type, touchPoints: p ? [{ x: p[0], y: p[1] }] : [] }); }
  async hold(p, ms) { await this.finger('touchStart', p); await this.wait(ms); await this.finger('touchEnd'); await this.wait(250); }
  async drag(pts) {
    const send = (...a) => this.finger(...a);
    await send('touchStart', pts[0]); await this.wait(120);
    const drawn = () => this.ev('new Promise((r)=>requestAnimationFrame(()=>requestAnimationFrame(()=>r(0))))'); // the game follows the finger once a picture, so a slow machine would cut the corners
    for (let i = 1; i < pts.length; i++) { for (let k = 1; k <= 4; k++) { await send('touchMove', [0, 1].map((a) => pts[i - 1][a] + (pts[i][a] - pts[i - 1][a]) * k / 4)); await this.wait(16); } await drawn(); }
    await this.wait(120); await send('touchEnd'); await this.wait(500);
  }
  async press(label, { root = '', need = true, ms = 700 } = {}) {
    const all = await this.ev(`__eyes.buttons('${root}')`), b = all.find((q) => q.t.startsWith(label));
    if (!b) { if (need) throw new Error(`no button "${label}", only: ${all.map((q) => q.t || 'x').join(' | ')}`); return false; }
    await this.tap([b.x, b.y], ms); return true;
  }
  async close() { // like a player: the green button of an announcement, else the X
    for (let i = 0; i < 8 && await this.ev('!!__eyes.panel()'); i++) {
      const all = await this.ev("__eyes.buttons('')"), b = all.find((q) => /^(Continue|Got it|Let's go|Close|Thanks|Nice|Yay|Done)/.test(q.t)) || all.filter((q) => !q.t && q.x > W * 0.7).sort((a, c) => a.y - c.y)[0];
      await this.tap(b ? [b.x, b.y] : [W / 2, 60], 700); // the game ignores taps for a moment after a panel closes
    }
    this.must(!await this.ev('!!__eyes.panel()'), 'a panel does not close:', await this.ev('__eyes.panel()'));
  }
  /* one finger over every plot that needs the same thing */
  async plots(mode) {
    const rows = {}; for (const p of await this.ev(`__eyes.plots('${mode}')`)) (rows[p.r] = rows[p.r] || []).push(p.at);
    const way = []; Object.values(rows).forEach((r, i) => { r.sort((a, b) => a[0] - b[0]); const ends = r.length > 1 ? [r[0], r[r.length - 1]] : r; way.push(...(i % 2 ? ends.reverse() : ends)); });
    if (way.length > 1) await this.drag(way); else if (way.length) await this.tap(way[0]); return way.length;
  }
  farm(js) { return this.ev(`(()=>{const s=__G.st;return ${js}})()`); }
}

/* plays the tutorial from wherever it is */
async function tutorial(p, until) {
  for (let i = 0; i < 70; i++) {
    const t = await p.farm('s.tut'); if (t === until || (t >= 99 && !await p.ev('__eyes.panel()'))) return;
    const hand = await p.ev('__eyes.hand()'), tool = await p.ev('__G.tool||null');
    if (t === 6) { await p.ev('window.__skip+=12000;0'); await p.wait(400); }
    else if (tool && !await p.ev('__eyes.panel()') && await p.plots(tool)) await p.wait(300);
    else if (hand) await p.tap(hand, 500);
    else {
      const tip = await p.ev("__eyes.panel()?null:__eyes.buttons('tip')[0]||null"), all = tip ? [] : await p.ev("__eyes.buttons('')"), b = tip || all.find((q) => /^(Done|Continue|Got it|Give|Sell|Buy|Expand)/.test(q.t));
      if (b) await p.tap([b.x, b.y], 500); else await p.wait(400);
    }
  }
  throw new Error(`the tutorial is stuck at step ${await p.farm('s.tut')}, level ${await p.farm('s.level')}`);
}

const NEW = Date.parse('2027-03-01T15:00:00Z');
/* a farm after one day of play, made by the simulator with the rules of this checkout. The guides a player at that level has seen are marked as seen. */
function playedFarm(change) {
  let s = null; runPlayer({ seed: 1, profile: loadProfile('engaged-casual'), days: 1, systems: systemsFor('engaged-casual', 'approved'), onAction: (rule, res, m, sim) => { s = sim; } });
  const st = JSON.parse(s.exportSave()), at = s.now + 4 * 36e5, guides = fs.readFileSync(path.join(REPO, 'src/js/06_guides.js'), 'utf8').match(/^ {2}\w+(?=:\{)/gm).map((k) => k.trim());
  Object.assign(st, { seen: s.now, gd: null, gq: [], tatIn: 1, larkIn: 1, viviIn: 1, giftV: 1, mail: [], order: null, nextOrder: at + 9e8 });
  st.gdone = Object.fromEntries(guides.concat(['b_bakery', 'b_compost', 'b_kitch', 'b_sprinkler', 'b_beehive', 'b_barn']).map((k) => [k, 1])); st.mayor = { ...st.mayor, met: 1 }; st.fish.tut = 99; st.lum.tut = 99; st.lum.woodsHint = 1; st.mill.tut = 99; st.carp = { ...st.carp, intro: true };
  change(st, at); return { save: JSON.stringify(st), at };
}

const CHECKS = {
  'new farm': { at: NEW, async run(p) {
    await tutorial(p, 16); await p.wait(400); const look = await p.farm('JSON.stringify(s.look)');
    await p.reopen(); p.must(await p.farm('JSON.stringify(s.look)') === look, 'closing at the sell step lost the farmer');
    await tutorial(p, 99); await p.wait(500);
    const now = await p.farm('({lv:s.level,plots:s.plots.length,gold:s.gold,tut:s.tut})'); p.must(now.lv === 2 && now.plots === 12 && now.tut === 99, 'after the tutorial:', now);
    await p.reopen(); const back = await p.farm('({lv:s.level,plots:s.plots.length,gold:s.gold,tut:s.tut})'); p.must(JSON.stringify(back) === JSON.stringify(now), 'reopening changed the farm:', [now, back]);
  } },
  'played farm': { farm: (st, at) => { st.plots.forEach((q) => { q.crop = q.crop ? 'wheat' : null; }); st.plots.slice(0, 12).forEach((q) => Object.assign(q, { crop: 'wheat', w: true, f: false, t: at - 9e6 })); st.xp = 3000; st.level = 10; st.gold = 1000; st.items.carrot = 20; st.order = { crop: 'carrot', qty: 5, gold: 60, g0: 60, xp: 20, x0: 20, who: 'granny' }; st.mill.q = []; st.mill.out = 6; }, async run(p) {
    await p.until("__eyes.panel().includes('Welcome back!')", 'the recap after four hours away'); await p.wait(500); await p.close();
    await p.ev('(()=>{const q=__G.st.plots;__eyes.look(q[7].c*16,q[7].r*16)})()'); await p.wait(200);
    const count = (f) => p.farm(`s.plots.filter((q)=>${f}).length`), ripe = await count("plotMode(q)==='scythe'"), wheat = await p.farm('s.items.wheat');
    await p.plots('scythe'); await p.close(); p.must(ripe >= 12 && await count("plotMode(q)==='scythe'") === 0 && await p.farm('s.items.wheat') >= wheat + ripe, 'harvest drag:', { ripe, left: await count("plotMode(q)==='scythe'") });
    await p.tap(await bar(p, 2)); await p.press('Wheat'); await p.plots('dibber'); p.must(await count('!q.crop') === 0, 'planting drag left plots empty:', await count('!q.crop'));
    await p.plots('can'); p.must(await count('q.crop&&!q.w&&!q.f') === 0, 'watering drag left plots dry:', await count('q.crop&&!q.w&&!q.f'));
    const spot = (js) => p.ev(`(()=>{const o=${js};return __eyes.world(o.x,o.y-8)})()`), gold = () => p.farm('s.gold');
    let g = await gold(); await p.tap(await spot('__G.farm.binSpr'), 800); await p.press('Sell'); await p.close(); p.must(await gold() > g, 'the shipping bin paid nothing');
    await p.until('__G.farm.vil&&__G.farm.vil.ready', 'the villager at the stand'); await p.ev('__eyes.look(__G.farm.vil.x,__G.farm.vil.y+60)'); await p.wait(200);
    g = await gold(); await p.tap(await spot('__G.farm.vil'), 800); await p.press('Give', { ms: 1500 }); p.must(await gold() > g && !await p.farm('s.order'), 'the order paid nothing'); await p.close();
    await p.tap(await bar(p, 3), 900); await p.press('Collect all', { root: 'all' }); p.must(await p.farm('s.mill.out') === 0 && await p.farm('s.items.flour') >= 6, 'Collect all left the flour in the Mill'); await p.reopen();
    await p.close(); p.must(await p.farm('s.mill.out') === 0 && await count('!q.crop') === 0 && await gold() > g, 'closing the game lost progress');
    await p.tap(await bar(p, 1)); p.must((await p.ev('__eyes.panel()')).includes('Inventory'), 'the inventory does not open'); await p.close();
    /* the privacy policy opens outside the game, which stays as it is */
    const ctx = p.page.context(); await ctx.route('https://sites.google.com/**', (r) => r.fulfill({ status: 200, contentType: 'text/html', body: 'policy' }));
    await p.ev('__G.ui.openSettings()'); await p.wait(700); p.must(/Version (dev|\d{14})/.test(await p.ev('__eyes.panel()')), 'the version line in Settings'); const [web] = await Promise.all([ctx.waitForEvent('page', { timeout: 5000 }), p.press('Privacy policy')]);
    p.must(web.url() === 'https://sites.google.com/view/everacre-game/home', 'Privacy policy opens', web.url()); await web.close(); p.must((await p.ev('__eyes.panel()')).includes('Settings'), 'Settings closed'); await p.close();
  } },
  'pond, woods and mine': { farm: (st) => { st.level = 24; st.xp = 53000; st.fish.sta = 200; st.lum.en = 200; st.seen = 0; }, async run(p) {
    await p.close();
    for (const [i, scene, verb, used] of [[0, 'fish', 'Cast', 's.fish.sta'], [1, 'lum', 'Chop', 's.lum.en'], [2, 'mine', 'Mine', '(s.mine||{}).en']]) {
      await p.tap(await bar(p, 0), 700); const three = (await p.ev("__eyes.buttons('all')")).filter((b) => b.x < 60 && b.y > H * 0.4 && b.y < H - 75).sort((a, b) => a.y - b.y); p.must(three.length === 3, 'the map shows:', three);
      await p.tap([three[i].x, three[i].y], 300); await p.until(`__eyes.scene().includes('${scene}ui')`, scene + ' to open'); await p.wait(700); await p.close();
      const e = await p.farm(used); await p.press(verb, { root: 'all' }); if (scene !== 'fish') for (let n = 0; n < 5; n++) await p.press(verb, { root: 'all', need: false, ms: 400 });
      p.must(await p.farm(used) < e || scene === 'mine' && await p.farm('s.mine.hits>0'), `${verb} did nothing`, [e, await p.farm(used)]);
      // the line has to come in before the way back opens: hold to reel now and then, until Cast is there again (caught or not)
      if (scene === 'fish') for (let n = 0; n < 45 && !await p.ev("__eyes.buttons('all').some((b)=>b.t.startsWith('Cast'))"); n++) { await p.hold([W / 2, H * 0.7], 450); await p.close(); }
      await p.press('Farm', { root: 'all', ms: 300 }); await p.until("__eyes.scene().startsWith('farm')", 'the way back from ' + scene); await p.wait(600); await p.close();
    }
  } },
  /* a stand-in for Google's ad, tapped while the tree falls. The screen has another size afterwards, which rebuilds the bar just as the logs fly to it */
  'ad in the woods': { farm: (st) => { st.level = 24; st.xp = 53000; st.seen = 0; }, async run(p) {
    await p.close(); await p.ev('window.Capacitor={Plugins:{FjAds:{prepare:()=>new Promise((r)=>{window.__load=()=>r({ready:true})}),status:async()=>({}),show:()=>new Promise((r)=>{window.__ad=()=>r({shown:true,earned:true})})}}};0');
    await p.ev('__G.ui.goLumber()'); await p.until("__eyes.scene().includes('lumui')", 'the woods to open'); await p.wait(700); await p.close(); await p.ev('Object.assign(__G.st.lum,{en:19,t:Date.now(),hits:0,adUsed:false});__G.lui.refresh()');
    for (let n = 0; n < 9 && !await p.ev('__G.lw.felling'); n++) await p.press('Chop', { root: 'all', need: false, ms: 230 });
    await p.until('__G.lui.adBtn.visible', 'the ad button'); await p.press('+30', { root: 'all', ms: 0 });
    await p.until('__G.lw.felling&&__G.lw.growing&&window.__load', 'the logs to fly'); await p.ev('__load()'); await p.until('window.__ad', 'the ad');
    await p.page.setViewportSize({ width: W, height: H - 24 }); await p.ev('__ad()'); await p.wait(800);
    await p.until("!__G.lw.felling&&!__G.lw.growing", 'the tree after an ad', 8000); p.must(await p.farm('s.lum.en') >= 39, 'the ad gave no energy:', await p.farm('s.lum.en'));
    await p.press('Chop', { root: 'all' }); p.must(await p.farm('s.lum.hits') === 1, 'Chop does nothing after an ad');
    await p.press('Farm', { root: 'all', ms: 300 }); await p.until("__eyes.scene().startsWith('farm')", 'the way back from the woods');
  } },
  "Android's Back": { farm: (st) => { st.level = 24; st.xp = 53000; st.seen = 0; }, async run(p) {
    const back = async (want, what) => { p.must(await p.ev('window.fjBack()') === want, `Back ${want ? 'did nothing' : 'found something to close'}: ${what}`); await p.wait(700); }, gone = async (js, what) => p.must(!await p.ev(js), 'Back did not close ' + what);
    await p.close(); await back(false, 'on the farm');
    await p.tap(await bar(p, 1)); p.must(await p.ev('!!__eyes.panel()'), 'the inventory does not open'); await back(true, 'inventory'); await gone('!!__eyes.panel()', 'the inventory');
    await p.tap(await bar(p, 0)); await back(true, 'map buttons'); await gone('!!__G.ui.pop', 'the map buttons');
    await p.tap(await bar(p, 3), 900); p.must(await p.ev('!!__G.ui.book'), 'the Book does not open'); await back(true, 'Book'); await gone('!!__G.ui.book', 'the Book');
    await p.ev('__G.ui.enterDeco()'); await p.wait(600); await back(true, 'Build mode'); await gone('!!__G.deco', 'Build mode');
    await p.ev('__G.ui.picOpen()'); await p.wait(400); p.must(await p.ev('!!__G.ui.pic'), 'picture mode does not open'); await back(true, 'picture mode'); await gone('!!__G.ui.pic', 'picture mode');
    await p.ev("__G.ui.askBox({title:'?',bodyH:40,body(){},no:['No',()=>{}],yes:['Yes',()=>{}]})"); await p.wait(500); await back(true, 'a question'); p.must(await p.ev('!!__eyes.panel()'), 'Back answered a question'); await p.ev('__G.ui.closeModal(true,true)'); await p.wait(400);
    await p.ev('__G.ui.codeCard()'); await back(true, 'the farm code card'); await gone("!!document.getElementById('fjcode')", 'the farm code card');
    await p.ev('__G.ui.openTransfer()'); await p.wait(500); await p.press('Earlier copies'); p.must(await p.ev("!!document.getElementById('fjcopy')"), 'the earlier copies do not open'); await back(true, 'earlier copies'); await gone("!!document.getElementById('fjcopy')", 'earlier copies'); await p.close();
    for (const [go, scene] of [['goFishing', 'fish'], ['goLumber', 'lum'], ['goMine', 'mine']]) {
      await p.ev(`__G.ui.${go}()`); await p.until(`__eyes.scene().includes('${scene}ui')`, scene + ' to open'); await p.wait(700); await p.close();
      await back(true, 'leaving ' + scene); await p.until("__eyes.scene().startsWith('farm')", 'the way back from ' + scene); await p.wait(700); await p.close();
    }
    await back(false, 'back on the farm');
  } },
  'public build': { at: NEW, publicBuild: true, async run(p) {
    const saved = () => p.ev("JSON.parse(localStorage.getItem('farmerjack.public')||'{}')");
    p.must(await p.ev("typeof __G==='undefined'&&typeof __S==='undefined'"), 'development globals are in the public build');
    p.must(!(await p.page.content()).includes('Dev mode'), 'Dev menus are in the public build');
    await p.wait(5200); p.must((await saved()).tut === 1 && (await saved()).level === 1, 'the public build saved no new farm:', await saved()); await p.reopenPublic(); p.must((await saved()).v === 2, 'no farm after reopening');
  } },
};
/* the bottom bar: Map, Inventory, seed bag, Book, basket */
async function bar(p, i) { const b = (await p.ev("__eyes.buttons('all')")).filter((q) => q.y > H - 60 && q.w < 80).sort((a, c) => a.x - c.x); p.must(b.length === 5, 'the bottom bar shows:', b); return [b[i].x, b[i].y]; }

(async () => {
  const t0 = Date.now(), tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'fj-smoke-')), py = (...a) => execFileSync('python3', ['-B', ...a], { cwd: REPO, maxBuffer: 64 << 20 });
  fs.mkdirSync(SHOTS, { recursive: true });
  const page = py('-c', 'import build,sys;sys.stdout.write(build.bundle())'); py('build.py', '--export', path.join(tmp, 'public'));
  const browser = await chromium.launch({ args: ['--use-gl=swiftshader', '--enable-unsafe-swiftshader', '--mute-audio'] });
  const todo = Object.entries(CHECKS).filter(([n]) => !process.argv[2] || n.includes(process.argv[2])); let bad = 0;
  if (!todo.length) throw new Error('no check named ' + process.argv[2]);
  const one = async ([name, c]) => {
    const t = Date.now(), errs = [], root = c.publicBuild ? path.join(tmp, 'public') : REPO, farm = c.farm ? playedFarm(c.farm) : { at: c.at };
    const ctx = await browser.newContext({ viewport: { width: W, height: H }, isMobile: true, hasTouch: true, timezoneId: 'America/New_York' });
    await ctx.route(HOST + '/**', (r) => {
      const f = decodeURIComponent(r.request().url().split(/[?#]/)[0].slice(URL.length)) || 'index.html', full = path.join(root, f);
      if (f === 'index.html' && !c.publicBuild) return r.fulfill({ status: 200, contentType: TYPES['.html'], body: page });
      if (full.startsWith(root + path.sep) && fs.existsSync(full)) return r.fulfill({ status: 200, contentType: TYPES[path.extname(f)] || 'application/octet-stream', body: fs.readFileSync(full) });
      errs.push('missing file ' + r.request().url()); return r.fulfill({ status: 404, body: '' });
    });
    await ctx.addInitScript(CLOCK(farm.at)); if (farm.save) await ctx.addInitScript(([k, v]) => { if (!localStorage.getItem(k)) localStorage.setItem(k, v); }, [KEY, farm.save]);
    const pg = await ctx.newPage(); pg.on('pageerror', (e) => errs.push('page error ' + e)); pg.on('console', (m) => { if (m.type() === 'error') errs.push('console ' + m.text()); });
    const p = new Player(pg, await ctx.newCDPSession(pg)); p.reopenPublic = async () => { await pg.reload(); await p.start(false); };
    let why = '';
    try { await pg.goto(URL); await p.start(!c.publicBuild); await c.run(p); } catch (e) { why = String(e.message || e).split('\n')[0]; }
    if (!why && errs.length) why = 'errors while playing';
    if (why) { bad++; await pg.screenshot({ path: path.join(SHOTS, `smoke-${name.replace(/\W+/g, '-')}.png`) }).catch(() => {}); }
    console.log(`${why ? 'FAIL' : 'OK  '} ${name} (${Math.round((Date.now() - t) / 1000)} s)${why ? ': ' + why : ''}${errs.length ? '\n     ' + [...new Set(errs)].slice(0, 5).join('\n     ') : ''}`);
    await ctx.close();
  };
  await Promise.all([0, 1].map(async () => { for (let j; (j = todo.shift());) await one(j); }));
  await browser.close(); fs.rmSync(tmp, { recursive: true, force: true });
  console.log(`${bad ? bad + ' failed' : 'all passed'} in ${Math.round((Date.now() - t0) / 1000)} s`); if (bad) process.exitCode = 1;
})().catch((e) => { console.error(e); process.exitCode = 1; });
