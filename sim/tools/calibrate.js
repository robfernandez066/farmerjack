'use strict';
/* Summarize a playtest log exported from the game (src/js/11b_playlog.js) for calibrating player profiles.

   node tools/calibrate.js <farmerjack-playlog.json> [--profile engaged-casual]

   Prints measured pacing (tutorial length, active minutes to levels / fishing / Mill / Hazel) and measured action
   times next to the profile's current guesses. It only SUGGESTS values: a person decides what goes into a profile,
   and one playtest is one data point. Active time = the time between logged events while the app is visible, with
   any pause longer than IDLE_GAP counted as IDLE_GAP (the player put the phone down). */
const fs = require('fs');
const { loadProfile } = require('../lib/config');

const IDLE_GAP = 60e3;
const med = (v) => { v = v.filter(Number.isFinite).sort((a, b) => a - b); return v.length ? +v[(v.length - 1) >> 1].toFixed(2) : null; };

function summarize(log) {
  if (!log || log.kind !== 'farmerjack-playlog') throw new Error('not a FarmerJack playtest log');
  const ev = log.events.slice().sort((a, b) => a.rt - b.rt);
  // active time before each event
  let active = 0, hidden = false;
  for (let i = 0; i < ev.length; i++) {
    if (i && !hidden) active += Math.min(IDLE_GAP, ev[i].rt - ev[i - 1].rt);
    ev[i].am = active / 60e3;
    if (ev[i].k === 'hide') hidden = true;
    if (ev[i].k === 'show' || ev[i].k === 'boot') hidden = false;
  }
  const firstTut = ev.find((e) => e.k === 'tut');
  const fresh = !!firstTut && firstTut.v < 5;
  const t0 = fresh ? ev.indexOf(firstTut) : 0;
  const from = ev[t0] ? ev[t0].am : 0;
  const at = (pred) => { const e = ev.slice(t0).find(pred); return e ? +(e.am - from).toFixed(2) : null; };
  const levels = {};
  for (const e of ev.slice(t0)) if (e.k === 'level' && !(e.to in levels)) levels[e.to] = +(e.am - from).toFixed(2);
  const acts = ev.filter((e) => e.k === 'act');
  const actions = {};
  for (const e of acts) actions[e.name] = (actions[e.name] || 0) + 1;

  // drag over plots: consecutive plant/water/harvest calls less than 3 s apart
  const plotGaps = [];
  for (let i = 1; i < acts.length; i++) {
    const a = acts[i - 1], b = acts[i];
    if (['actPlant', 'actWater', 'actHarvest'].includes(a.name) && a.name === b.name && b.rt - a.rt < 3000) plotGaps.push((b.rt - a.rt) / 1000);
  }
  const taps = ev.filter((e) => e.k === 'tap');
  const tapGaps = [];
  for (let i = 1; i < taps.length; i++) { const g = (taps[i].rt - taps[i - 1].rt) / 1000; if (g < 10) tapGaps.push(g); }
  // fishing: cast -> landed / missed, by rarity; success = landed / (landed + missed)
  const reel = [[], [], [], []], won = [0, 0, 0, 0], lost = [0, 0, 0, 0];
  for (let i = 0; i < acts.length; i++) {
    if (acts[i].name !== 'actCast' || !acts[i].ok || !acts[i].cur) continue;
    const end = acts.slice(i + 1).find((e) => ['actLandFish', 'actFishMiss', 'actCancelCast', 'actCast'].includes(e.name));
    if (!end || end.name === 'actCast' || end.name === 'actCancelCast') continue;
    const r = acts[i].cur.r;
    reel[r].push((end.rt - acts[i].rt) / 1000);
    if (end.name === 'actLandFish') won[r]++; else lost[r]++;
  }
  // sessions: split at hide/show or a pause longer than 5 minutes
  const sessions = [];
  let cur = null;
  for (const e of ev) {
    if (!cur || e.k === 'show' || e.k === 'boot' || e.rt - cur.end > 5 * 60e3) { cur = { start: e.rt, end: e.rt, am0: e.am }; sessions.push(cur); }
    cur.end = e.rt; cur.am1 = e.am;
    if (e.k === 'hide') cur = null;
  }
  return {
    build: log.build, events: ev.length, fromFreshSave: fresh,
    activeMinutes: +((ev.length ? ev[ev.length - 1].am : 0) - from).toFixed(2),
    sessions: sessions.map((s) => +(s.am1 - s.am0).toFixed(2)).filter((m) => m > 0.2),
    pacing: {
      tutorialActiveMin: fresh ? at((e) => e.k === 'tut' && e.v >= 99) : null,
      fishingActiveMin: levels[4] ?? null,
      millActiveMin: at((e) => e.k === 'act' && e.name === 'actPlaceBuilding' && e.ok && e.a[0] === 'mill'),
      hazelAvailableActiveMin: at((e) => e.k === 'hazel'),
      hazelDoneActiveMin: at((e) => e.k === 'act' && e.name === 'actHazel' && e.ok),
      levels,
    },
    measured: {
      dragPerPlotSeconds: med(plotGaps),
      tapSeconds: med(tapGaps),
      castToResultSecondsByRarity: reel.map(med),
      landedShareByRarity: won.map((w, r) => (w + lost[r] ? +(w / (w + lost[r])).toFixed(2) : null)),
      samples: { plotGaps: plotGaps.length, tapGaps: tapGaps.length, casts: reel.map((x) => x.length) },
    },
    actions,
  };
}

function main() {
  const args = process.argv.slice(2);
  const file = args.find((a) => !a.startsWith('--'));
  if (!file) { console.error('usage: node tools/calibrate.js <playlog.json> [--profile engaged-casual]'); process.exitCode = 2; return; }
  const pi = args.indexOf('--profile');
  const P = loadProfile(pi >= 0 ? args[pi + 1] : 'engaged-casual');
  const s = summarize(JSON.parse(fs.readFileSync(file, 'utf8')));
  const show = (v) => (v == null ? 'not seen' : v);
  console.log(`Playtest log: ${s.events} events, build ${s.build}, ${s.activeMinutes} active minutes${s.fromFreshSave ? ', from a fresh save' : ' (NOT from a fresh save: pacing is relative to the first event)'}`);
  console.log(`Sessions (active min): ${s.sessions.join(', ') || 'none'}`);
  console.log('\nPacing (active minutes from the start of the tutorial):');
  for (const [k, v] of Object.entries(s.pacing)) if (k !== 'levels') console.log(`  ${k.padEnd(24)} ${show(v)}`);
  console.log(`  levels: ${Object.entries(s.pacing.levels).map(([l, m]) => `L${l} ${m}`).join(', ') || 'none'}`);
  console.log(`\nAction times: measured vs profile ${P.id} (suggestions only; one playtest is one data point):`);
  console.log(`  sessions.tutorialMinutes        ${show(s.pacing.tutorialActiveMin)}  vs ${P.sessions.tutorialMinutes}`);
  console.log(`  actionCost.dragPerPlotSeconds   ${show(s.measured.dragPerPlotSeconds)}  vs ${P.actionCost.dragPerPlotSeconds}  (${s.measured.samples.plotGaps} samples)`);
  console.log(`  actionCost.tapSeconds           ${show(s.measured.tapSeconds)}  vs ${P.actionCost.tapSeconds}  (${s.measured.samples.tapGaps} samples)`);
  console.log(`  cast -> result s by rarity      ${s.measured.castToResultSecondsByRarity.map(show).join(' / ')}  vs cast ${P.actionCost.fishingCastSeconds} + reel ${P.skill.reelSecondsByRarity.join(' / ')} (known fish ${P.skill.knownFishSeconds})`);
  console.log(`  landed share by rarity          ${s.measured.landedShareByRarity.map(show).join(' / ')}  vs ${P.skill.reelSuccessByRarity.join(' / ')} (known fish always land)`);
  console.log('\nRule calls:', JSON.stringify(s.actions));
}

if (require.main === module) main();
module.exports = { summarize };
