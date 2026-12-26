'use strict';
/* Save compatibility for the town landmarks, both directions, on the current game code (same method as save-roundtrip-3d.js).
   The farm comes from the Optimizer playing 2 days; then its big projects are set to done, the way the game itself saves them (hall with `claimed`, all land,
   every study). A save is taken at each stage: old (offered, from before the game
   remembered which landmark is available: the game adds that and nothing else), offered, collecting (some gifts), building, ready (built, not welcomed) and done (welcomed, its week of rest runs).

   Checks, per seed and stage:
   A. headless save -> real game: boots with no page errors and no gameplay or landmark field changes. The same next steps then give the same as headless.
   B. game save -> headless: loads unchanged.
   C. ten days later, in both: the same stage, the same time it was done, and the same landmark on offer.
   Usage: node browser/save-roundtrip-landmarks.js [seeds=1] [stages, e.g. ready,done]   (needs the static server, see README) */
const { openGame, sourceInfo } = require('./harness');
const { leafDiff } = require('../lib/diff');
const { gameplayChanges } = require('../lib/invariants');
const { Simulation } = require('../lib/sim');
const { runPlayer } = require('../lib/player');
const { loadProfile } = require('../lib/config');
const { systemsFor } = require('../lib/systems');

const DAY = 864e5, STAGES = ['old', 'offered', 'collecting', 'building', 'ready', 'done'];
const BOOT = ['camX', 'camY', 'zoom', 'login', 'ped.next', 'quillIn', 'larkIn', 'viviIn', 'heard', 'bpos']; // the view, and neighbors who come when the farm opens
const isBoot = (p) => BOOT.some((k) => p === k || p.startsWith(k + '.'));
const J = (x) => JSON.stringify(x);

const played = {}; // the farm of a seed is played once
function farm(seed) {
  if (!played[seed]) { let s = null; runPlayer({ seed, profile: loadProfile('optimizer'), days: 2, systems: systemsFor('optimizer', 'approved'), onAction: (rule, res, m, sim) => { s = sim; } }); played[seed] = { start: s.now, save: s.exportSave() }; }
  return new Simulation({ seed, ...played[seed] });
}
function build(seed, stage) {
  const s = farm(seed);
  const st = s.st, a = s.api, must = (...call) => { const r = s.do(...call); if (!r.ok) throw new Error(`seed ${seed} ${stage}: ${call[0]}: ${r.why}`); return r; };
  Object.assign(st, { level: 26, xp: Math.max(st.xp, a.xpFor(26)), gold: 3000000, nails: 200, made: { ...st.made, jam: 1 }, land: a.LAND.map((p) => p.id),
    study: { n: Object.fromEntries(Object.entries(a.STUDY).map(([k, R]) => [k, R.gold.length])), run: null },
    hall: { cur: a.HALL.length, done: Object.fromEntries(a.HALL.map((r) => [r.id, 1])), claimed: 1, g: 0, it: {}, end: 0, fest: s.now - 8 * DAY } });
  st.mayor = { ...st.mayor, met: 1 }; st.home = { ...st.home, tier: a.HOME_TIERS.length - 1 }; st.lum.planks = 200; Object.assign(st.items, { ore_copper: 90, ore_iron: 90, cloth: 60 });
  s.sync();
  if (stage !== 'old') must('actLandmarkOpen');
  const at = STAGES.indexOf(stage) - 1, k = 'lm_clock', give = (part) => { for (const [g, n] of Object.entries(st.landmark.need)) must('actLandmarkGive', g, part ? Math.ceil(n / 3) : n - (st.landmark.g[g] || 0)); };
  if (at >= 1) { must('actLandmarkTold'); must('actPlaceDeco', k, ...a.nearTile(16, 28, (c, r) => a.tileFree(c, r, a.decoOf(k)))); give(true); }
  if (at >= 2) give(false);
  if (at >= 3) s.advance(st.landmark.end - s.now + 1000);
  if (at >= 4) must('actLandmarkDone');
  // visitors and daily rolls the farm makes on its first tick, so they are in the save already
  ['mineEn', 'orderTick', 'carpTick', 'questDaily', 'wagHere', 'digSt', 'pedTick', 'giftCatchUp'].forEach((f) => s.do(f));
  if (a.weather() === 'rain') for (const p of st.plots) if (p.crop && !p.w && !p.f) { p.w = true; p.t = s.now; }
  return { s, save: s.exportSave(), now: s.now };
}

/* what the player may do next at any stage; what does not fit is refused, the same way in both */
const NEXT = `
  call('actLandmarkOpen'); // the farm does this every second
  const out = {}, go = (n, r) => { out[n] = r.ok ? 'ok' : r.why; };
  go('welcome', call('actLandmarkDone')); go('again', call('actLandmarkDone'));
  ['gold', 'planks', 'ore_iron', 'cloth'].forEach((k) => go(k, call('actLandmarkGive', k, 5)));
  go('second', call('actPlaceDeco', 'lm_band', 30, 30)); go('told', call('actLandmarkTold')); go('told2', call('actLandmarkTold'));
  out.deco = (st.deco || []).filter((o) => o.k.startsWith('lm_')); out.have = [st.gold, st.lum.planks, st.nails, st.items.ore_copper, st.items.ore_iron, st.items.cloth]; out.lm = st.landmark || null;
  return JSON.parse(JSON.stringify(out));`;
const inPage = (body) => `(() => { const st = __G.st, F = { actLandmarkDone, actLandmarkGive, actPlaceDeco, actLandmarkTold, actLandmarkOpen }, call = (f, ...x) => F[f](...x); ${body} })()`;
const inNode = (s, body) => { s.sync(); return new Function('st', 'call', body)(s.st, (f, ...x) => s.do(f, ...x)); };
const seen = "[!!(__G.farm.townBub || {}).mayor, (__G.farm.lmSpr('clock') || { frame: { name: null } }).frame.name]"; // the Mayor's bubble, the picture's stage
const shouldSee = (a) => [a.lmNews(), { fund: 0, build: 1, ready: 2 }[a.lmStage()] ?? (a.lmDone(a.LANDMARKS[0]) ? 2 : null)];

async function one(seed, stage) {
  const B = build(seed, stage), fails = [], need = (ok, msg) => { if (!ok) fails.push(msg); }, same = (what, x, y) => need(J(x) === J(y), `${what}: headless ${J(x)} game ${J(y)}`);
  need(!B.s.violations.length, `headless invariant violations: ${B.s.violations.slice(0, 3).map((v) => v.msg).join('; ')}`);
  need(({ old: '', offered: '', collecting: 'fund', building: 'build', ready: 'ready', done: '' })[stage] === B.s.api.lmStage(), 'the save is not at this stage');
  const g = await openGame({ start: B.now, rand: { seed }, save: B.save });
  let saved;
  try {
    await g.page.waitForTimeout(2000);
    const diff = gameplayChanges(leafDiff(JSON.parse(B.save), JSON.parse(await g.page.evaluate('JSON.stringify(__G.st)')))).filter((d) => !isBoot(d.path) && !(stage === 'old' && d.path.startsWith('landmark')));
    if (stage === 'old') same('what the game remembers', { id: null, need: null, g: {}, end: 0, done: {}, open: 'clock' }, await g.page.evaluate('__G.st.landmark'));
    need(!diff.length, `browser load changed fields: ${diff.slice(0, 5).map((d) => `${d.path} ${J(d.before)}->${J(d.after)}`).join(', ')}`);
    await g.page.evaluate('save()'); saved = await g.page.evaluate("localStorage.getItem('farmerjack.v2')");
    const h = new Simulation({ seed, start: B.now, save: B.save });
    h.sync(); same('what is on the farm', shouldSee(h.api), await g.page.evaluate(seen));
    same('next steps', inNode(h, NEXT), await g.page.evaluate(inPage(NEXT)));
    need(!h.violations.length, `after the next steps: ${h.violations.slice(0, 2).map((v) => v.msg).join('; ')}`);
    const ch = gameplayChanges(leafDiff(JSON.parse(saved), new Simulation({ seed, start: B.now, save: saved }).snapshot()));
    need(!ch.length, `game save changed when loaded headless: ${ch.slice(0, 5).map((x) => x.path).join(', ')}`);
    need(!g.errors.length, `page errors: ${g.errors.slice(0, 2).join(' | ')}`);
  } finally { await g.close(); }
  const g2 = await openGame({ start: B.now + 10 * DAY, rand: { seed }, save: saved });
  try {
    await g2.page.waitForTimeout(1200);
    const h2 = new Simulation({ seed, start: B.now + 10 * DAY, save: saved }); h2.sync();
    const L = h2.api.lmOffer(), later = [h2.api.lmStage(), L && L.id];
    same('on the farm ten days later', shouldSee(h2.api), await g2.page.evaluate(seen));
    same('next steps ten days later', inNode(h2, NEXT), await g2.page.evaluate(inPage(NEXT)));
    need({ old: 'clock', offered: 'clock', done: 'band' }[stage] === (later[1] || undefined), `on offer ten days later: ${later[1]}`);
    need(later[0] === ({ collecting: 'fund', building: 'ready', ready: 'ready' }[stage] || ''), `stage ten days later: ${later[0]}`);
    need(!g2.errors.length, `page errors later: ${g2.errors.slice(0, 2).join(' | ')}`);
  } finally { await g2.close(); }
  console.log(`${fails.length ? 'FAIL' : 'OK  '} seed ${seed} ${stage}`);
  fails.forEach((f) => console.log(`     - ${f}`));
  return fails.length;
}

(async () => {
  console.log(`game code: ${sourceInfo().mode}, src ${sourceInfo().srcHash}`);
  let bad = 0;
  for (let seed = 1; seed <= +(process.argv[2] || 1); seed++) for (const stage of (process.argv[3] || STAGES.join()).split(',')) bad += await one(seed, stage);
  if (bad) process.exitCode = 1;
})();
