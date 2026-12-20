'use strict';
/* Starting saves for player simulations.
   played (DEFAULT, Rob Dec 20): the farm exactly as the real tutorial leaves it, made by playing the tutorial in the
     game (browser/export-tutorial-save.js): level 2, 52 XP, 48 gold, the first expansion, its seeds.
   skip: the Skip tutorial save (browser/export-saves.js, UI.skipTutorial()): level 2, 40 XP, 0 gold, no expansion.
     Kept for historical regression comparisons (Phase 2A/2B reports were made from it); rule-level fixtures (golden
     traces, parity, browser cases) stay on it on purpose. */
const STARTS = {
  played: require('../fixtures/saves/post-tutorial-played.json'),
  skip: require('../fixtures/saves/post-tutorial.json'),
};
const DEFAULT_START = 'played';

function startSave(name = DEFAULT_START) {
  if (!(name in STARTS)) throw new Error(`unknown start ${name} (${Object.keys(STARTS).join(' | ')})`);
  return STARTS[name];
}

/* Midnight America/New_York of the day containing t (ms), for any start time and either UTC offset. */
function etMidnight(t) {
  const p = Object.fromEntries(new Intl.DateTimeFormat('en-US', { timeZone: 'America/New_York', hourCycle: 'h23', hour: '2-digit', minute: '2-digit', second: '2-digit' }).formatToParts(new Date(t)).map((x) => [x.type, x.value]));
  return t - ((+p.hour * 60 + +p.minute) * 60 + +p.second) * 1000 - (t % 1000);
}

module.exports = { STARTS, DEFAULT_START, startSave, etMidnight };
