'use strict';
/* Save compatibility for Phase 3D progress, both directions, on the current game code (same method as
   save-roundtrip-3c.js). Each save holds a half-packed wagon with a swapped crate, a half-broken rock, ore, gems, a
   better pick, a used mine refill, worn jewelry and a Museum with a trophy. It comes from the Optimizer playing 3 days
   with the Phase 3A-3C systems (3D off, so its steps are still to do), then the missing pieces through the shared
   rules (level, money and goods are topped up: a compatibility test, not balance data).

   Checks, per seed:
   A. headless save -> real game: boots with no page errors and no gameplay or Phase 3D field changes. The same actions
      then give the same results as headless, and nothing can be paid a second time.
   B. game save -> headless: the game's own save loads headless unchanged, and the repeats stay refused.
   C. the next day, in both: the market has new crates, and the mine has regained the same energy.
   Usage: node browser/save-roundtrip-3d.js [seeds=3]   (needs the static server, see README) */
const { openGame, sourceInfo } = require('./harness');
const { leafDiff } = require('../lib/diff');
const { gameplayChanges } = require('../lib/invariants');
const { Simulation, MIN } = require('../lib/sim');
const { runPlayer } = require('../lib/player');
const { loadProfile } = require('../lib/config');
const { systemsFor } = require('../lib/systems');

const BOOT = ['camX', 'camY', 'zoom', 'login', 'ped.next', 'quillIn' /* he comes with the Museum when the farm opens (09f_quill.js) */];
const isBoot = (p) => BOOT.some((k) => p === k || p.startsWith(k + '.'));
const J = (x) => JSON.stringify(x);
const LATER_BY = 25 * 60 * MIN; // past the next midnight ET, when the market's new crates come

function build(seed) {
  let s = null;
  runPlayer({ seed, profile: loadProfile('optimizer'), days: 3, systems: systemsFor('optimizer', 'boosts,journal,board,shop,well,fest,pet,comm,ped,sprk,comp,hive,fruit,gh,sheep'), onAction: (rule, res, m, sim) => { s = sim; } });
  const st = s.st, a = s.api;
  const must = (r, what) => { if (!r.ok) throw new Error(`seed ${seed}: ${what}: ${r.why}`); return r; };
  if (st.level < a.JEWEL_UNLOCK) { st.level = a.JEWEL_UNLOCK; st.xp = Math.max(st.xp, a.xpFor(a.JEWEL_UNLOCK)); }
  st.gold += 60000;
  if (!a.hasMuseum()) { const d = a.decoOf('museum'), sp = a.autoSpot('museum', 10, 18); must(s.do('actPlaceDeco', 'museum', sp[0] - Math.round((d.w - 1) / 2), sp[1]), 'museum'); }
  st.stats = { ...st.stats, harvest: Math.max(1500, st.stats.harvest || 0), fell: Math.max(250, st.stats.fell || 0) };
  must(s.do('actPlaceTrophy', 'harvest'), 'trophy');
  for (const k of a.ORES) st.items[k] = 20;
  must(s.do('actBuyMineUp', 'pick'), 'pick'); st.gold += 500; st.items.ore_copper = 20; must(s.do('actBuyMineUp', 'lamp'), 'lantern'); st.items.ore_iron = 40; st.items.ore_gold = 20;
  must(s.do('actJewelMake', 'ring', 1), 'ring');
  s.do('mineNextRock'); must(s.do('actMineHit'), 'swing'); must(s.do('actMineRefill'), 'refill');
  s.do('wagHere');
  must(s.do('actWagSwap', 1), 'swap');
  for (const c of st.wagon.cr) st.items[c.k] = 60;
  must(s.do('actWagFill', 0), 'crate');
  s.advance(5 * MIN);
  // visitors and daily rolls the farm makes on its first tick, so they are in the save already
  ['orderTick', 'carpTick', 'questDaily', 'wagHere', 'digSt', 'pedTick', 'actHallReveal', 'giftCatchUp'].forEach((k) => s.do(k));
  if (a.weather() === 'rain') for (const p of st.plots) if (p.crop && !p.w && !p.f) { p.w = true; p.t = s.now; } // so does its rain (05_farm.js tick)
  return { s, save: s.exportSave(), now: s.now };
}

const F = '{ actWagFill, actWagSwap, actWagSend, actMineHit, actMineBreak, actBuyMineUp, actMineRefill, actJewelMake, actJewelReroll, actPlaceTrophy }';
/* The same script in the page and headless. Rolls differ between the two, so only what does not depend on them is kept. */
const SCRIPT = `
  const out = {}, why = (n, r) => { out[n] = r.ok ? 'AGAIN' : r.why; };
  why('crate', call('actWagFill', 0)); why('swap', call('actWagSwap', 1)); why('unpacked', call('actWagSend')); why('refill', call('actMineRefill')); why('trophy', call('actPlaceTrophy', 'harvest'));
  out.wagon = [1, 2].map((i) => call('actWagFill', i)); out.sent = [call('actWagSend')].map((r) => [r.ok, r.gold, r.xp]); why('sentAgain', call('actWagSend'));
  out.sift = call('actBuyMineUp', 'sift').lv; why('siftAgain', call('actBuyMineUp', 'sift')); out.lamp = st.mine.lamp;
  let h, n = 0; do { h = call('actMineHit'); n++; } while (h.ok && !h.broke); out.swings = n; out.rock = call('actMineBreak').rock; why('rockAgain', call('actMineBreak'));
  out.reroll = call('actJewelReroll', 'ring').ok; out.ring = st.jewel.eq.ring.g; out.pick = st.mine.pick; out.fell = call('actPlaceTrophy', 'fell').ok; out.back = [st.wagon.cr, st.wagon.pd];
  return JSON.parse(JSON.stringify(out));`;
const LATER = 'return JSON.parse(JSON.stringify([here(), en(), st.mine.pick, st.jewel.eq.ring.k, Object.keys(st.museum.got).sort()]));';

(async () => {
  const n = +(process.argv[2] || 3);
  console.log(`game code: ${sourceInfo().mode}, src ${sourceInfo().srcHash}`);
  let bad = 0;
  for (let seed = 1; seed <= n; seed++) {
    const B = build(seed), fails = [], need = (ok, msg) => { if (!ok) fails.push(msg); };
    need(!B.s.violations.length, `headless invariant violations: ${B.s.violations.slice(0, 3).map((v) => v.msg).join('; ')}`);
    const g = await openGame({ start: B.now, rand: { seed }, save: B.save });
    let gameSave;
    try {
      await g.page.waitForTimeout(1500);
      const diff = gameplayChanges(leafDiff(JSON.parse(B.save), JSON.parse(await g.page.evaluate('JSON.stringify(__G.st)')))).filter((d) => !isBoot(d.path));
      need(!diff.length, `browser load changed fields: ${diff.slice(0, 5).map((d) => `${d.path} ${J(d.before)}->${J(d.after)}`).join(', ')}`);
      const game = await g.page.evaluate(`(() => { const st = __G.st, F = ${F}, call = (f, ...x) => F[f](...x); ${SCRIPT} })()`);
      const h = new Simulation({ seed, start: B.now, save: B.save });
      h.sync();
      const node = new Function('st', 'call', SCRIPT)(h.st, (f, ...x) => h.do(f, ...x));
      const again = Object.entries(game).filter(([, v]) => v === 'AGAIN').map(([k]) => k);
      need(!again.length && game.sent[0][0] && game.reroll && game.fell, `after load: ${J(game)}`);
      const d = leafDiff(node, game);
      need(!d.length && !h.violations.length, `game and headless disagree: ${d.slice(0, 5).map((x) => `${x.path} headless ${J(x.before)} game ${J(x.after)}`).join('; ')} ${h.violations.slice(0, 2).map((v) => v.msg).join('; ')}`);
      await g.page.evaluate('save()');
      gameSave = await g.page.evaluate("localStorage.getItem('farmerjack.v2')");
      const h2 = new Simulation({ seed, start: B.now + MIN, save: gameSave });
      const ch = gameplayChanges(leafDiff(JSON.parse(gameSave), new Simulation({ seed, start: B.now, save: gameSave }).snapshot()));
      need(!ch.length, `game save changed when loaded headless: ${ch.slice(0, 5).map((x) => x.path).join(', ')}`);
      const rep = [h2.do('actWagFill', 0), h2.do('actWagSend'), h2.do('actMineBreak'), h2.do('actMineRefill'), h2.do('actPlaceTrophy', 'harvest'), h2.do('actPlaceTrophy', 'fell')].filter((x) => x.ok);
      need(!rep.length, `headless paid again after loading the game's save: ${J(rep)}`);
      need(!g.errors.length, `page errors: ${g.errors.slice(0, 2).join(' | ')}`);
    } finally { await g.close(); }
    // C. the next day
    const g2 = await openGame({ start: B.now + LATER_BY, rand: { seed }, save: gameSave });
    try {
      await g2.page.waitForTimeout(1500);
      const a1 = await g2.page.evaluate(`(() => { const st = __G.st, here = () => wagHere(), en = () => Math.round(mineEn()); ${LATER} })()`);
      const h3 = new Simulation({ seed, start: B.now + LATER_BY, save: gameSave });
      const a2 = new Function('st', 'here', 'en', LATER)(h3.st, () => h3.do('wagHere'), () => Math.round(h3.api.mineEn()));
      need(J(a1) === J(a2) && a1[0] === true, `the next day: game ${J(a1)} headless ${J(a2)}`);
      need(!g2.errors.length, `page errors later: ${g2.errors.slice(0, 2).join(' | ')}`);
    } finally { await g2.close(); }
    if (fails.length) bad++;
    console.log(`${fails.length ? 'FAIL' : 'OK  '} seed ${seed}`);
    fails.forEach((f) => console.log(`     - ${f}`));
  }
  if (bad) process.exitCode = 1;
})();
