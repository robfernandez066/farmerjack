'use strict';
/* Save compatibility for Phase 3A progress (Rob's PR 8 review, item 3), both directions, on the current game code.
   save-roundtrip.js covers farms made by the Phase 1 demo player, which never touches the Phase 3A systems. This
   covers saves that hold Phase 3A progress:
     - Fish Monger boosts bought (ranks and the tokens spent)
     - journal tiers claimed (fish.jc), with at least one tier still waiting to be claimed
     - a Town Board request half delivered (got < n, not done)
     - town shop purchases and a sale made today (town.bought / town.sold)
     - today's wish made (town.wish / wishN)
   Each save comes from the calibrated-free Optimizer playing 3 days with every Phase 3A system on (runPlayer +
   systemsFor, the batch player), then a few more of today's actions through the same shared rules so every state
   above is present on the day the save is loaded. Where the run left too little of an item for a partial delivery
   or a sale, the script adds that item and says so (a compatibility test, not balance data).

   Checks, per seed:
   A. headless save -> real game (Chromium): boots with no page errors; no gameplay field changes, and the Phase 3A
      fields (fish.boost, fish.tok, fish.jc, town.*) do not change at all (no daily-rollover allowance: it is the same
      day). The game's own rules then honour the loaded progress: today's wish, today's shop buys, the claimed journal
      tiers and the boost costs are refused or priced exactly as headless says, and the half-done board takes the rest
      and pays once.
   B. game save -> headless: after those in-game actions the game's own save (localStorage) loads headless unchanged,
      and the same repeat actions are refused there too (no reward twice across save and reload).
   C. next day, in both: the board, shop counters and wish roll over the same way headless and in the game.
   D. an older save with catches but no fish.jc (made before journal claims) migrates the same way in both.
   Usage: node browser/save-roundtrip-3a.js [seeds=5]   (needs the static server, see README) */
const { openGame, sourceInfo } = require('./harness');
const { leafDiff } = require('../lib/diff');
const { gameplayChanges, isMetadata, isLazyInit } = require('../lib/invariants');
const { Simulation, DAY } = require('../lib/sim');
const { runPlayer } = require('../lib/player');
const { loadProfile } = require('../lib/config');
const { systemsFor } = require('../lib/systems');
const { etMidnight } = require('../lib/starts');

/* What opening the game itself writes (scene code on boot; same list as save-roundtrip.js) */
const BOOT = ['camX', 'camY', 'zoom', 'login', 'ped.next', 'quillIn' /* he comes with the Museum when the farm opens (09f_quill.js) */];
const isBoot = (p) => BOOT.some((k) => p === k || p.startsWith(k + '.'));
/* Phase 3A state: must survive a same-day load exactly */
const P3A = ['fish.boost', 'fish.tok', 'fish.jc', 'town'];
const is3A = (p) => P3A.some((k) => p === k || p.startsWith(k + '.'));
const strict = (diff) => diff.filter((d) => !isMetadata(d.path) && !isLazyInit(d) && !isBoot(d.path));
const J = (x) => JSON.stringify(x);

/* ---- build a save with Phase 3A progress ---- */
function build(seed) {
  const P = loadProfile('optimizer');
  let s = null;
  const r = runPlayer({ seed, profile: P, days: 3, systems: systemsFor('optimizer', 'all'), onAction: (rule, res, m, sim) => { s = sim; } });
  if (!s) throw new Error('runPlayer made no actions');
  const st = s.st, topups = [];
  const give = (k, n) => { const have = st.items[k] || 0; if (have < n) { topups.push(`${k} +${n - have}`); st.items[k] = n; } };
  // a later morning, 9:00 ET: a fresh board, shop and well
  s.advanceTo(etMidnight(s.now) + seed * DAY + 9 * 3600000); // a different day per seed: a different board request and shop stock
  s.sync();
  // what the farm scene rolls on a new day before the player does anything (not Phase 3A; without it the game would
  // roll them on load and the comparison would show them)
  ['orderTick', 'carpTick', 'questDaily', 'wagHere', 'giftCatchUp'].forEach((k) => s.do(k));
  s.do('digSt'); // 'all' includes the Phase 3B pet: the farm rolls today's dig spot on load once a pet is home
  s.do('pedTick'); // 'all' includes the Peddler: the farm checks on Pete on load (he arrives if his time has passed)
  const did = {};
  // boosts: one more rank today when the tokens allow (runPlayer has usually bought some already)
  s.do('fishDaily');
  const bk = Object.keys(s.api.BOOSTS).find((k) => s.api.boostCost(k) != null && st.fish.tok >= s.api.boostCost(k));
  if (bk) did.boost = s.do('actBuyBoost', bk);
  // journal: claim every ready tier but one, so the save holds claimed tiers AND a claim still waiting
  const ready = Object.keys(s.api.JOURNAL).filter((k) => s.api.FISH[k] && s.do('jCan', k));
  ready.slice(1).forEach((k) => s.do('actClaimJournal', k));
  did.journalWaiting = ready[0] || null;
  if (!did.journalWaiting) { // every tier claimed: catch enough of one species for its next tier (tiers come from the game)
    const k = Object.keys(st.fish.jc || {}).find((x) => st.fish.jc[x] > 0 && s.api.JOURNAL[x] && s.api.FISH[x] && !s.do('jCan', x) && st.fish.jc[x] < s.api.JT.length);
    if (k) {
      const need = s.api.JT[st.fish.jc[k]];
      topups.push(`${k} catches ${st.fish.log[k]} -> ${need} (next journal tier)`);
      st.fish.log[k] = need;
      if (s.do('jCan', k)) did.journalWaiting = k;
    }
  }
  // board: half of today's request
  s.do('townSt');
  const b = s.do('boardSt');
  const half = Math.max(1, Math.floor((b.n - b.got) / 2));
  const keep = st.items[b.k] || 0;
  if (keep >= half) { st.items[b.k] = half; topups.push(`${b.k} set to ${half} for the half delivery (had ${keep})`); } else give(b.k, half);
  did.board = s.do('actBoardGive');
  st.items[b.k] += keep >= half ? keep - half : 0;
  // shop: buy the first affordable offer, sell some of today's wanted item
  const offer = s.do('townStock').find((o) => st.gold >= o.cost);
  if (offer) did.buy = s.do('actTownBuy', offer.id);
  const want = s.do('townWant');
  give(want, 3);
  did.sell = s.do('actTownSell');
  did.wish = s.do('actWish');
  s.sync();
  return {
    seed, s, save: s.exportSave(), now: s.now, topups, did, run: r,
    summary: {
      level: st.level, boostRanks: Object.values(st.fish.boost).reduce((x, y) => x + y, 0), boostsBoughtBy3A: r.metrics.boostRanksAtEnd,
      journalClaimed: Object.values(st.fish.jc || {}).reduce((x, y) => x + y, 0), journalWaiting: did.journalWaiting,
      board: `${st.town.board.k} ${st.town.board.got}/${st.town.board.n}${st.town.board.done ? ' done' : ''}`,
      boardsDoneIn3Days: r.metrics.boardsDone, shopBought: Object.keys(st.town.bought), shopSold: st.town.sold, wishToday: st.town.wish === s.do('dayKey') ? st.town.wishN : 0,
    },
  };
}

/* The repeat actions that must be refused on the day of the save, and the ones that must still work. Runs the same
   rule names in the game (evaluate) and headless (Simulation#do). */
const PROBE = (B) => `(() => {
  const st = __G.st, out = {};
  out.wish = actWish();
  out.buyAgain = ${J(B.bought)}.map((id) => actTownBuy(id));
  out.claimAgain = ${J(B.claimed)}.map((k) => actClaimJournal(k));
  out.claimWaiting = ${J(B.waiting)} ? actClaimJournal(${J(B.waiting)}) : null;
  out.boostPrice = ${J(B.boostKeys)}.map((k) => { const t0 = st.fish.tok, r = actBuyBoost(k); return r.ok ? { k, rank: r.rank, tok: t0 - st.fish.tok } : { k, why: r.why }; });
  const b = boardSt(); st.items[b.k] = (st.items[b.k] || 0) + (b.n - b.got);
  out.boardFinish = actBoardGive(); out.boardAgain = actBoardGive();
  out.state = { board: boardSt(), town: { bought: townSt().bought, sold: townSt().sold, wish: townSt().wish, wishN: townSt().wishN }, boost: st.fish.boost, jc: st.fish.jc, tok: st.fish.tok, gold: st.gold, xp: st.xp, planks: st.lum.planks };
  return JSON.parse(JSON.stringify(out));
})()`;
function probeHeadless(s, B) {
  const st = s.st, out = {};
  out.wish = s.do('actWish');
  out.buyAgain = B.bought.map((id) => s.do('actTownBuy', id));
  out.claimAgain = B.claimed.map((k) => s.do('actClaimJournal', k));
  out.claimWaiting = B.waiting ? s.do('actClaimJournal', B.waiting) : null;
  out.boostPrice = B.boostKeys.map((k) => { const t0 = st.fish.tok, r = s.do('actBuyBoost', k); return r.ok ? { k, rank: r.rank, tok: t0 - st.fish.tok } : { k, why: r.why }; });
  const b = s.do('boardSt'); st.items[b.k] = (st.items[b.k] || 0) + (b.n - b.got);
  out.boardFinish = s.do('actBoardGive'); out.boardAgain = s.do('actBoardGive');
  const t = s.do('townSt');
  out.state = { board: s.do('boardSt'), town: { bought: t.bought, sold: t.sold, wish: t.wish, wishN: t.wishN }, boost: st.fish.boost, jc: st.fish.jc, tok: st.fish.tok, gold: st.gold, xp: st.xp, planks: st.lum.planks };
  return JSON.parse(JSON.stringify(out));
}
const NEXT_DAY = `(() => { const b = boardSt(), t = townSt(); return JSON.parse(JSON.stringify({ day: dayKeyNow(), board: { done: b.done, got: b.got }, bought: t.bought, sold: t.sold, wish: actWish().ok })); })()`;

(async () => {
  const n = +(process.argv[2] || 5);
  const SRC = sourceInfo();
  console.log(`game code: ${SRC.mode}, src ${SRC.srcHash}`);
  let bad = 0;
  for (let seed = 1; seed <= n; seed++) {
    const B0 = build(seed);
    const fails = [];
    const need = (ok, msg) => { if (!ok) fails.push(msg); };
    const S = B0.summary, st0 = JSON.parse(B0.save);
    need(!B0.s.violations.length, `headless invariant violations: ${B0.s.violations.slice(0, 3).map((v) => v.id).join(', ')}`);
    need(S.boostRanks > 0, 'save has no boost ranks');
    need(S.journalClaimed > 0, 'save has no claimed journal tier');
    need(!st0.town.board.done && st0.town.board.got > 0 && st0.town.board.got < st0.town.board.n, 'board is not half delivered');
    need(S.shopBought.length > 0 && S.shopSold > 0, 'save has no shop buy and sale today');
    need(S.wishToday > 0, 'save has no wish today');
    const g = await openGame({ start: B0.now, rand: { seed }, save: B0.save });
    try {
      await g.page.waitForTimeout(1500);
      // A. load
      const loaded = JSON.parse(await g.page.evaluate('JSON.stringify(__G.st)'));
      const diff = gameplayChanges(leafDiff(st0, loaded)).filter((d) => !isBoot(d.path));
      const d3a = strict(leafDiff(st0, loaded)).filter((d) => is3A(d.path));
      need(!diff.length, `browser load changed gameplay fields: ${diff.slice(0, 5).map((d) => d.path).join(', ')}`);
      need(!d3a.length, `browser load changed Phase 3A fields: ${d3a.slice(0, 5).map((d) => `${d.path} ${J(d.before)}->${J(d.after)}`).join(', ')}`);
      // the game's rules on the loaded progress vs headless on the same save
      const B = { bought: S.shopBought, claimed: Object.keys(st0.fish.jc || {}).filter((k) => st0.fish.jc[k] > 0 && k !== S.journalWaiting), waiting: S.journalWaiting, boostKeys: Object.keys(st0.fish.boost) };
      const h = new Simulation({ seed, start: B0.now, save: B0.save });
      const inGame = await g.page.evaluate(PROBE(B));
      const headless = probeHeadless(h, B);
      need(inGame.wish.ok === false && inGame.wish.why === 'today', `game let a second wish through today (${J(inGame.wish)})`);
      need(inGame.buyAgain.every((x) => !x.ok && x.why === 'sold'), `game let a bought offer be bought again (${J(inGame.buyAgain)})`);
      need(inGame.claimAgain.every((x) => !x.ok), `game let a claimed journal tier be claimed again (${J(inGame.claimAgain)})`);
      need(!S.journalWaiting || (inGame.claimWaiting && inGame.claimWaiting.ok), `the waiting journal tier could not be claimed after load (${J(inGame.claimWaiting)})`);
      need(inGame.boardFinish.ok && inGame.boardFinish.done && inGame.boardFinish.n === st0.town.board.n - st0.town.board.got, `board did not take exactly the rest of the half-done request (${J(inGame.boardFinish)})`);
      need(!inGame.boardAgain.ok && inGame.boardAgain.why === 'done', `board paid twice (${J(inGame.boardAgain)})`);
      const pd = leafDiff(headless, inGame);
      need(!pd.length, `game and headless disagree on the loaded progress: ${pd.slice(0, 5).map((d) => `${d.path} headless ${J(d.before)} game ${J(d.after)}`).join('; ')}`);
      // B. the game's own save after those actions -> headless, unchanged, and still refuses repeats
      await g.page.evaluate('save()');
      const gameSave = await g.page.evaluate("localStorage.getItem('farmerjack.v2')");
      const h2 = new Simulation({ seed, start: B0.now, save: gameSave });
      const back = gameplayChanges(leafDiff(JSON.parse(gameSave), h2.snapshot()));
      need(!back.length, `game save changed when loaded headless: ${back.slice(0, 5).map((d) => d.path).join(', ')}`);
      const again = probeHeadless(h2, B);
      const repeat = [again.wish, ...again.buyAgain, ...again.claimAgain, again.boardAgain].filter((x) => x.ok);
      need(!repeat.length, `headless paid a reward again after loading the game's save: ${J(repeat)}`);
      need(h2.violations.length === 0, `headless violations after loading the game's save: ${h2.violations.slice(0, 3).map((v) => v.id).join(', ')}`);
      // C. next day in both, from the game's save
      const tomorrow = etMidnight(B0.now) + DAY + 9 * 3600000;
      const g2 = await openGame({ start: tomorrow, rand: { seed }, save: gameSave });
      let nd;
      try {
        await g2.page.waitForTimeout(1500);
        nd = await g2.page.evaluate(NEXT_DAY.replace('dayKeyNow()', 'townSt().day'));
        need(!g2.errors.length, `next-day page errors: ${g2.errors.slice(0, 2).join(' | ')}`);
      } finally { await g2.close(); }
      const h3 = new Simulation({ seed, start: tomorrow, save: gameSave });
      h3.sync();
      const hb = h3.do('boardSt'), ht = h3.do('townSt');
      const hd = JSON.parse(J({ day: ht.day, board: { done: hb.done, got: hb.got }, bought: ht.bought, sold: ht.sold, wish: h3.do('actWish').ok }));
      need(J(nd) === J(hd), `next day differs: game ${J(nd)} headless ${J(hd)}`);
      need(nd.board.done === 0 && nd.board.got === 0 && !Object.keys(nd.bought).length && nd.sold === 0 && nd.wish === true, `next day did not roll over: ${J(nd)}`);
      need(!g.errors.length, `page errors: ${g.errors.slice(0, 2).join(' | ')}`);
      // D. an older save with catches but no fish.jc (before journal claims): game and headless migrate it the same way
      const old = JSON.parse(B0.save); delete old.fish.jc;
      const g3 = await openGame({ start: B0.now, rand: { seed }, save: J(old) });
      try {
        await g3.page.waitForTimeout(1500);
        const gj = await g3.page.evaluate('JSON.parse(JSON.stringify(jcSt()))');
        const h4 = new Simulation({ seed, start: B0.now, save: J(old) });
        const hj = JSON.parse(J(h4.do('jcSt')));
        need(J(gj) === J(hj) && Object.keys(gj).length > 0, `pre-journal save migrates differently: game ${J(gj)} headless ${J(hj)}`);
        need(!g3.errors.length, `pre-journal save page errors: ${g3.errors.slice(0, 2).join(' | ')}`);
      } finally { await g3.close(); }
    } finally { await g.close(); }
    if (fails.length) bad++;
    console.log(`${fails.length ? 'FAIL' : 'OK  '} seed ${seed}: L${S.level}, boost ranks ${S.boostRanks} (${S.boostsBoughtBy3A} by the 3-day run), journal tiers claimed ${S.journalClaimed} (waiting: ${S.journalWaiting || 'none'}), board ${S.board} (${S.boardsDoneIn3Days} done in 3 days), shop bought ${S.shopBought.join('+') || '-'} sold ${S.shopSold}, wishes today ${S.wishToday}${B0.topups.length ? `; added for the test: ${B0.topups.join(', ')}` : ''}`);
    fails.forEach((f) => console.log(`     - ${f}`));
  }
  if (bad) process.exitCode = 1;
})();
