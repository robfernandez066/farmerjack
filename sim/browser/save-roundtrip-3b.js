'use strict';
/* Save compatibility for Phase 3B progress, both directions, on the current game code (same method as
   save-roundtrip-3a.js). Saves that hold:
     - a festival half given (fest.n between two prize tiers, the first prize paid)
     - an adopted pet with levels, a locked slot and rerolls (pet.*)
     - today's dig done (pet.dig.done) and today's commission delivered (town.comm)
     - the Produce Peddler mid-visit with 50 of his first crop already bought (ped)
   Each save comes from the Optimizer playing 3 days with the approved systems plus fest, pet, comm and ped (the batch
   player), then today's actions through the same shared rules. Missing items are added and listed (a compatibility
   test, not balance data).

   Checks, per seed:
   A. headless save -> real game: boots with no page errors, no gameplay field changes, and fest / pet / town.comm do
      not change at all. The game's own rules then honour the loaded progress exactly as headless does: today's dig and
      commission are refused, the festival takes the rest and pays only the prizes not yet won, a reroll costs the same
      and leaves the locked slot alone, and Pete sells only the 50 left of that crop (the per-visit cap holds).
   B. game save -> headless: the game's own save loads headless unchanged, and the repeats stay refused.
   C. next day, in both: a new dig spot and a new commission are open.
   Usage: node browser/save-roundtrip-3b.js [seeds=3]   (needs the static server, see README) */
const { openGame, sourceInfo } = require('./harness');
const { leafDiff } = require('../lib/diff');
const { gameplayChanges, isMetadata, isLazyInit } = require('../lib/invariants');
const { Simulation, DAY } = require('../lib/sim');
const { runPlayer } = require('../lib/player');
const { loadProfile } = require('../lib/config');
const { systemsFor } = require('../lib/systems');
const { etMidnight } = require('../lib/starts');

const BOOT = ['camX', 'camY', 'zoom', 'login', 'ped.next'];
const isBoot = (p) => BOOT.some((k) => p === k || p.startsWith(k + '.'));
const P3B = ['fest', 'pet', 'town.comm', 'ped'];
const is3B = (p) => P3B.some((k) => p === k || p.startsWith(k + '.'));
const strict = (diff) => diff.filter((d) => !isMetadata(d.path) && !isLazyInit(d) && !isBoot(d.path));
const J = (x) => JSON.stringify(x);

function build(seed) {
  let s = null;
  const r = runPlayer({ seed, profile: loadProfile('optimizer'), days: 3, systems: systemsFor('optimizer', 'boosts,journal,board,shop,well,fest,pet,comm,ped'), onAction: (rule, res, m, sim) => { s = sim; } });
  if (!s) throw new Error('runPlayer made no actions');
  const st = s.st, a = s.api, topups = [];
  s.advanceTo(etMidnight(s.now) + seed * DAY + 9 * 3600000);
  s.sync();
  ['orderTick', 'carpTick', 'questDaily', 'wagHere', 'digSt', 'actHallReveal', 'giftCatchUp'].forEach((k) => s.do(k));
  if (st.level < a.COMM_UNLOCK) { topups.push(`level ${st.level} -> ${a.COMM_UNLOCK}`); st.level = a.COMM_UNLOCK; st.xp = Math.max(st.xp, a.xpFor(a.COMM_UNLOCK)); }
  st.dev = Object.assign({}, st.dev, { fest: true }); // a festival day (the dev switch the game itself offers)
  // pet: adopted, level 3 with a locked slot
  if (!st.pet || !st.pet.has) { topups.push('pet adopted'); s.do('actPetAdopt', 'cat', 'Biscuit'); }
  while (st.pet.lv < 3) { const c = a.PET_COST[st.pet.lv + 1]; for (const k of Object.keys(c)) if ((st.pet.mats[k] || 0) < c[k]) { topups.push(`${k} +${c[k] - (st.pet.mats[k] || 0)}`); st.pet.mats[k] = c[k]; } s.do('actPetLevel'); }
  if (!st.pet.lock.some(Boolean)) s.do('actPetLock', 0);
  st.gold = Math.max(st.gold, 5000);
  s.do('actPetReroll');
  const dig = s.do('actPetDig');
  // festival: first prize, not the second
  const fs = s.do('festState');
  if (fs.got === 0) {
    const k = 'wheat', mul = a.inSeason(k) ? 2 : 1, n = Math.ceil((a.FEST_TIERS[0] + 5) / mul), have = st.items[k] || 0;
    st.items[k] = n; s.do('actFestGive', k); st.items[k] = have; topups.push(`gave ${n} ${k} to the festival`);
  }
  // commission
  s.do('townSt');
  for (const { k, n } of a.commList()) if ((st.items[k] || 0) < n) { topups.push(`${k} +${n - (st.items[k] || 0)}`); st.items[k] = n; }
  const comm = s.do('actCommission');
  // Peddler: he arrives now (his return time has passed) and the player buys a 50 bundle of his first crop
  const pd = s.do('pedSt'); pd.t1 = 0; pd.next = s.now - 1;
  s.do('pedTick');
  const ped = s.do('actPedBuy', 0, 50, 0.1);
  s.sync();
  return { seed, s, save: s.exportSave(), now: s.now, topups, did: { dig: dig.ok, comm: comm.ok, ped: ped.ok }, run: r };
}

const PROBE = `(() => {
  const st = __G.st, out = {};
  out.dig = actPetDig(); out.comm = actCommission();
  const lockedBefore = JSON.stringify(st.pet.slots.filter((x, i) => st.pet.lock[i]));
  const g0 = st.gold; out.reroll = actPetReroll(); out.rerollPaid = g0 - st.gold;
  out.lockedKept = JSON.stringify(st.pet.slots.filter((x, i) => st.pet.lock[i])) === lockedBefore;
  st.items.wheat = 1000; const f = actFestGive('wheat'); out.fest = { ok: f.ok, n: f.n, prizes: f.prizes }; out.festAgain = actFestGive('wheat').why;
  const pd = pedSt(), tn = Date.now() + (st.toff || 0); out.pedHere = tn >= pd.t0 && tn < pd.t1 && pd.items.length > 0; /* pedHere is a const, not reachable here */ out.ped = actPedBuy(0, 50, 0.1); out.pedAgain = actPedBuy(0, 10, 0).why;
  out.state = { fest: st.fest, comm: townSt().comm, ped: st.ped, dig: st.pet.dig.done, lv: st.pet.lv, lock: st.pet.lock, rolls: st.pet.rolls, mats: st.pet.mats };
  delete out.reroll.out;
  return JSON.parse(JSON.stringify(out));
})()`;
function probeHeadless(s) {
  const st = s.st, out = {};
  out.dig = s.do('actPetDig'); out.comm = s.do('actCommission');
  const lockedBefore = J(st.pet.slots.filter((x, i) => st.pet.lock[i]));
  const g0 = st.gold; out.reroll = s.do('actPetReroll'); out.rerollPaid = g0 - st.gold;
  out.lockedKept = J(st.pet.slots.filter((x, i) => st.pet.lock[i])) === lockedBefore;
  st.items.wheat = 1000; const f = s.do('actFestGive', 'wheat'); out.fest = { ok: f.ok, n: f.n, prizes: f.prizes }; out.festAgain = s.do('actFestGive', 'wheat').why;
  out.pedHere = s.api.pedHere(); out.ped = s.do('actPedBuy', 0, 50, 0.1); out.pedAgain = s.do('actPedBuy', 0, 10, 0).why;
  out.state = { fest: st.fest, comm: s.do('townSt').comm, ped: st.ped, dig: st.pet.dig.done, lv: st.pet.lv, lock: st.pet.lock, rolls: st.pet.rolls, mats: st.pet.mats };
  delete out.reroll.out;
  return JSON.parse(J(out));
}

(async () => {
  const n = +(process.argv[2] || 3);
  console.log(`game code: ${sourceInfo().mode}, src ${sourceInfo().srcHash}`);
  let bad = 0;
  for (let seed = 1; seed <= n; seed++) {
    const B0 = build(seed), fails = [];
    const need = (ok, msg) => { if (!ok) fails.push(msg); };
    const st0 = JSON.parse(B0.save);
    need(!B0.s.violations.length, `headless invariant violations: ${B0.s.violations.slice(0, 3).map((v) => v.id).join(', ')}`);
    need(st0.fest.got === 1 && st0.pet.has && st0.pet.lock.some(Boolean) && st0.pet.dig.done === 1 && B0.did.comm && B0.did.ped && st0.ped.items[0].n === 50, `save lacks Phase 3B progress: ${J({ fest: st0.fest, dig: st0.pet.dig, comm: B0.did.comm })}`);
    const g = await openGame({ start: B0.now, rand: { seed }, save: B0.save });
    try {
      await g.page.waitForTimeout(1500);
      const loaded = JSON.parse(await g.page.evaluate('JSON.stringify(__G.st)'));
      const diff = gameplayChanges(leafDiff(st0, loaded)).filter((d) => !isBoot(d.path));
      const d3b = strict(leafDiff(st0, loaded)).filter((d) => is3B(d.path));
      need(!diff.length, `browser load changed gameplay fields: ${diff.slice(0, 5).map((d) => d.path).join(', ')}`);
      need(!d3b.length, `browser load changed Phase 3B fields: ${d3b.slice(0, 5).map((d) => `${d.path} ${J(d.before)}->${J(d.after)}`).join(', ')}`);
      const inGame = await g.page.evaluate(PROBE);
      const headless = probeHeadless(new Simulation({ seed, start: B0.now, save: B0.save }));
      need(!inGame.dig.ok && inGame.dig.why === 'done', `game let today's dig happen twice (${J(inGame.dig)})`);
      need(!inGame.comm.ok && inGame.comm.why === 'done', `game paid today's commission twice (${J(inGame.comm)})`);
      need(inGame.reroll.ok && inGame.lockedKept, `reroll after load changed a locked slot or failed (${J(inGame.reroll)})`);
      need(inGame.pedHere && inGame.ped.ok && inGame.pedAgain === 'cap', `Peddler after load: here ${inGame.pedHere}, second 50 ${J(inGame.ped)}, then ${inGame.pedAgain} (want cap)`);
      need(inGame.fest.ok && inGame.fest.prizes.length === 2 && inGame.festAgain === 'none', `festival did not pay exactly the two prizes left (${J(inGame.fest)})`);
      // rolled passives differ (each side rolls its own stream); everything else must match
      const pd = leafDiff(headless, inGame).filter((d) => !d.path.startsWith('reroll.slot'));
      need(!pd.length, `game and headless disagree: ${pd.slice(0, 5).map((d) => `${d.path} headless ${J(d.before)} game ${J(d.after)}`).join('; ')}`);
      await g.page.evaluate('save()');
      const gameSave = await g.page.evaluate("localStorage.getItem('farmerjack.v2')");
      const h2 = new Simulation({ seed, start: B0.now, save: gameSave });
      const back = gameplayChanges(leafDiff(JSON.parse(gameSave), h2.snapshot()));
      need(!back.length, `game save changed when loaded headless: ${back.slice(0, 5).map((d) => d.path).join(', ')}`);
      const rep = [h2.do('actPetDig'), h2.do('actCommission'), h2.do('actFestGive', 'wheat'), h2.do('actPedBuy', 0, 10, 0)].filter((x) => x.ok);
      need(!rep.length && !h2.violations.length, `headless paid again after loading the game's save: ${J(rep)} ${h2.violations.slice(0, 2).map((v) => v.msg).join('; ')}`);
      // C. next day
      const tomorrow = etMidnight(B0.now) + DAY + 9 * 3600000;
      const g2 = await openGame({ start: tomorrow, rand: { seed }, save: gameSave });
      let nd;
      try {
        await g2.page.waitForTimeout(1500);
        nd = await g2.page.evaluate(`(() => { const d = digSt(); return { dig: !!d && !d.done, comm: townSt().comm !== townSt().day }; })()`);
        need(!g2.errors.length, `next-day page errors: ${g2.errors.slice(0, 2).join(' | ')}`);
      } finally { await g2.close(); }
      const h3 = new Simulation({ seed, start: tomorrow, save: gameSave });
      h3.sync();
      const d3 = h3.do('digSt'), hd = { dig: !!d3 && !d3.done, comm: h3.do('townSt').comm !== h3.do('dayKey') };
      need(J(nd) === J(hd) && nd.dig && nd.comm, `next day differs or did not roll over: game ${J(nd)} headless ${J(hd)}`);
      need(!g.errors.length, `page errors: ${g.errors.slice(0, 2).join(' | ')}`);
    } finally { await g.close(); }
    if (fails.length) bad++;
    console.log(`${fails.length ? 'FAIL' : 'OK  '} seed ${seed}: L${st0.level}, pet lv ${st0.pet.lv} (locks ${st0.pet.lock.filter(Boolean).length}, rolls ${st0.pet.rolls}), Pete ${st0.ped.items[0].k} ${st0.ped.items[0].n}/100, festival ${st0.fest.n} points / ${st0.fest.got} prize${B0.topups.length ? `; added for the test: ${B0.topups.join(', ')}` : ''}`);
    fails.forEach((f) => console.log(`     - ${f}`));
  }
  if (bad) process.exitCode = 1;
})();
