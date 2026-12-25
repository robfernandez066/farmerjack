'use strict';
/* Save compatibility for Phase 3C progress, both directions, on the current game code (same method as
   save-roundtrip-3b.js). Each save holds a sprinkler, a filling hive, a fruiting tree, a half-full compost bin, a
   greenhouse with ripe and growing beds, sheep growing wool and a Loom with cloth on the way. It comes from the
   Optimizer playing 3 days with the approved and 3C systems, then the missing pieces through the shared rules (levels
   and money are topped up and listed: a compatibility test, not balance data).

   Checks, per seed:
   A. headless save -> real game: boots with no page errors and no gameplay or Phase 3C field changes. The same actions
      then give the same results as headless, and nothing can be collected a second time.
   B. game save -> headless: the game's own save loads headless unchanged, and the repeats stay refused.
   C. an hour later, in both: the hive, the tree and the sheep have made exactly the same amounts.
   Usage: node browser/save-roundtrip-3c.js [seeds=3]   (needs the static server, see README) */
const { openGame, sourceInfo } = require('./harness');
const { leafDiff } = require('../lib/diff');
const { gameplayChanges } = require('../lib/invariants');
const { Simulation, HOUR, MIN } = require('../lib/sim');
const { runPlayer } = require('../lib/player');
const { loadProfile } = require('../lib/config');
const { systemsFor } = require('../lib/systems');

const BOOT = ['camX', 'camY', 'zoom', 'login', 'ped.next'];
const isBoot = (p) => BOOT.some((k) => p === k || p.startsWith(k + '.'));
const J = (x) => JSON.stringify(x);

function build(seed) {
  let s = null;
  runPlayer({ seed, profile: loadProfile('optimizer'), days: 3, systems: systemsFor('optimizer', 'boosts,journal,board,shop,well,fest,pet,comm,ped,sprk,comp,hive,fruit,gh,sheep'), onAction: (rule, res, m, sim) => { s = sim; } });
  const st = s.st, a = s.api, topups = [];
  if (st.level < a.SHEEP_UNLOCK) { topups.push(`level ${st.level} -> ${a.SHEEP_UNLOCK}`); st.level = a.SHEEP_UNLOCK; st.xp = Math.max(st.xp, a.xpFor(a.SHEEP_UNLOCK)); }
  st.gold += 60000; st.lum.planks += 20; st.nails += 10; st.items.wheat = 300;
  const must = (r, what) => { if (!r.ok) throw new Error(`seed ${seed}: ${what}: ${r.why}`); return r; };
  const own = (k) => {
    let o = st.deco.find((x) => x.k === k);
    if (!o) {
      const d = a.decoOf(k), sp = a.autoSpot(k, 10, 18);
      must(s.do('actPlaceDeco', k, sp[0] - (d.w ? Math.round((d.w - 1) / 2) : 0), sp[1]), k);
      topups.push(`${k} placed`); s.sync(); o = st.deco.find((x) => x.k === k);
    }
    return o;
  };
  if (!st.barn.built) throw new Error(`seed ${seed}: no barn after 3 days`);
  ['sprinkler', 'beehive', 'tree_apple', 'compost', 'greenhouse', 'loom'].forEach(own);
  if (!st.barn.sheep) must(s.do('actBuySheep'), 'sheep');
  // greenhouse: every bed planted two days ago, one emptied and replanted now
  const g = own('greenhouse');
  s.do('actGhCollect', g);
  while (s.do('actGhPlant', g, 'coffee').ok) { /* fill */ }
  s.advance(48 * HOUR);
  must(s.do('actGhCollect', g), 'exotics');
  must(s.do('actGhPlant', g, 'orchid'), 'bed'); g.s[1] = { k: 'coffee', t: s.now - 48 * HOUR, m: 1 };
  for (const o of st.deco) { if (o.k === 'beehive') s.do('actCollectHoney', o); if (a.decoOf(o.k).fruit) s.do('actPickFruit', o); }
  s.do('actCollectMilk'); s.do('actFeedBarn');
  const c = own('compost'); c.cm = 0; c.ct = 0; must(s.do('actCompostAdd', c, 'wheat'), 'compost');
  st.items.wool = 9; const l = own('loom'); s.do('actWsCollect', l); must(s.do('actWsMake', l, 'cloth'), 'cloth');
  s.advance(20 * MIN);
  // visitors and daily rolls the farm makes on its first tick, so they are in the save already
  ['orderTick', 'carpTick', 'questDaily', 'wagHere', 'digSt', 'pedTick', 'actHallReveal', 'giftCatchUp'].forEach((k) => s.do(k));
  return { s, save: s.exportSave(), now: s.now, topups };
}

/* The same script in the page and headless: collect everything, try again, plant and feed. */
const SCRIPT = `
  const by = (k) => st.deco.find((o) => o.k === k), out = {};
  const twice = (n, f) => { const x = f(), y = f(); out[n] = [x, y.ok ? 'AGAIN' : y.why]; };
  twice('honey', () => call('actCollectHoney', by('beehive')));
  twice('fruit', () => call('actPickFruit', by('tree_apple')));
  twice('exotics', () => { const r = call('actGhCollect', by('greenhouse')); return r.ok ? { ok: true, k: r.got.map((x) => x[0]) } : r; });
  twice('milk', () => call('actCollectMilk'));
  twice('cloth', () => call('actWsCollect', by('loom')));
  out.bed = call('actGhPlant', by('greenhouse'), 'cocoa');
  out.fill = call('actCompostAdd', by('compost'), 'wheat');
  out.early = call('actCompostSpread', by('compost')).why;
  out.sheep = call('actBuySheep').why;
  st.items.wheat = 100; out.feed = call('actFeedBarn');
  out.state = { deco: st.deco, barn: st.barn, wheat: st.items.wheat };
  return JSON.parse(JSON.stringify(out));`;
const inPage = `(() => { const st = __G.st, F = { actCollectHoney, actPickFruit, actGhCollect, actCollectMilk, actWsCollect, actGhPlant, actCompostAdd, actCompostSpread, actBuySheep, actFeedBarn }, call = (f, ...x) => F[f](...x); ${SCRIPT} })()`;
const inNode = (s) => new Function('st', 'call', SCRIPT)(s.st, (f, ...x) => s.do(f, ...x));
const LATER = `const by = (k) => st.deco.find((o) => o.k === k); return JSON.parse(JSON.stringify([call('actCollectHoney', by('beehive')), call('actPickFruit', by('tree_apple')), call('actCollectMilk'), call('actCompostSpread', by('compost')).ok]));`;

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
      const game = await g.page.evaluate(inPage), h = new Simulation({ seed, start: B.now, save: B.save });
      h.sync();
      const node = inNode(h);
      for (const k of ['honey', 'fruit', 'exotics', 'milk', 'cloth']) need(game[k][0].ok && game[k][1] !== 'AGAIN', `${k} after load: ${J(game[k])}`);
      need(game.sheep === 'has', `sheep bought again (${game.sheep})`);
      const d = leafDiff(node, game);
      need(!d.length && !h.violations.length, `game and headless disagree: ${d.slice(0, 5).map((x) => `${x.path} headless ${J(x.before)} game ${J(x.after)}`).join('; ')} ${h.violations.slice(0, 2).map((v) => v.msg).join('; ')}`);
      await g.page.evaluate('save()');
      gameSave = await g.page.evaluate("localStorage.getItem('farmerjack.v2')");
      const h2 = new Simulation({ seed, start: B.now, save: gameSave });
      const back = gameplayChanges(leafDiff(JSON.parse(gameSave), h2.snapshot()));
      need(!back.length, `game save changed when loaded headless: ${back.slice(0, 5).map((x) => x.path).join(', ')}`);
      const by = (k) => h2.st.deco.find((o) => o.k === k);
      const rep = [h2.do('actCollectHoney', by('beehive')), h2.do('actPickFruit', by('tree_apple')), h2.do('actGhCollect', by('greenhouse')), h2.do('actCollectMilk'), h2.do('actWsCollect', by('loom')), h2.do('actBuySheep')].filter((x) => x.ok);
      need(!rep.length, `headless paid again after loading the game's save: ${J(rep)}`);
      need(!g.errors.length, `page errors: ${g.errors.slice(0, 2).join(' | ')}`);
    } finally { await g.close(); }
    // C. an hour later
    const g2 = await openGame({ start: B.now + HOUR, rand: { seed }, save: gameSave });
    try {
      await g2.page.waitForTimeout(1500);
      const a1 = await g2.page.evaluate(`(() => { const st = __G.st, F = { actCollectHoney, actPickFruit, actCollectMilk, actCompostSpread }, call = (f, ...x) => F[f](...x); ${LATER} })()`);
      const h3 = new Simulation({ seed, start: B.now + HOUR, save: gameSave });
      const a2 = new Function('st', 'call', LATER)(h3.st, (f, ...x) => h3.do(f, ...x));
      need(J(a1) === J(a2) && a1[0].ok && a1[1].ok && a1[2].wool > 0, `an hour later: game ${J(a1)} headless ${J(a2)}`);
      need(!g2.errors.length, `page errors an hour later: ${g2.errors.slice(0, 2).join(' | ')}`);
    } finally { await g2.close(); }
    if (fails.length) bad++;
    console.log(`${fails.length ? 'FAIL' : 'OK  '} seed ${seed}: ${B.topups.length ? `added for the test: ${B.topups.join(', ')}` : 'nothing added'}`);
    fails.forEach((f) => console.log(`     - ${f}`));
  }
  if (bad) process.exitCode = 1;
})();
