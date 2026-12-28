'use strict';
/* node farm.js make            a level 24 farm, made by the simulator with the rules of this checkout
   node farm.js make tired      the same, too tired to fish
   node farm.js make shop       the same, with the nail pouch on offer at Greta's
   node farm.js check MADE NOW LEFT [harvested|ad]  is NOW (the app's own copy) the farm MADE, played on until the app was left (LEFT: a file with that moment)? MADE "new" = a farm that has just begun.
                                with harvested or ad: did the harvest bring wheat, did the ad at the pond bring its stamina? */
const fs = require('fs'), path = require('path');
const [what, made, kept, left, how] = process.argv.slice(2), read = (f) => JSON.parse(fs.readFileSync(f, 'utf8'));
if (what === 'make') {
  const sim = path.join(__dirname, '..', '..', 'sim'), { runPlayer } = require(sim + '/lib/player'), { loadProfile } = require(sim + '/lib/config'), { systemsFor } = require(sim + '/lib/systems');
  let s = null; runPlayer({ seed: 1, profile: loadProfile('engaged-casual'), days: 1, systems: systemsFor('engaged-casual', 'approved'), onAction: (rule, res, m, now) => { s = now; } });
  const st = JSON.parse(s.exportSave()), at = Date.now(), guides = fs.readFileSync(path.join(sim, '../src/js/06_guides.js'), 'utf8').match(/^ {2}\w+(?=:\{)/gm).map((k) => k.trim());
  /* nobody visits and nothing is announced, so the farm can be looked at right away */
  Object.assign(st, { level: 24, xp: 53000, gold: 4321, seen: at, gd: null, gq: [], tatIn: 1, larkIn: 1, viviIn: 1, giftV: 1, mail: [], order: null, nextOrder: at + 9e8 });
  st.gdone = Object.fromEntries(guides.concat(['b_bakery', 'b_compost', 'b_kitch', 'b_sprinkler', 'b_beehive', 'b_barn']).map((k) => [k, 1]));
  st.mayor = { ...st.mayor, met: 1 }; st.fish.tut = 99; st.lum.tut = 99; st.lum.woodsHint = 1; st.mill.tut = 99; st.carp = { ...st.carp, intro: true };
  /* the whole first row is ripe: a harvest that starts on a green plot moves the view instead */
  const first = Math.min(...st.plots.map((q) => q.r));
  st.plots.forEach((q, i) => Object.assign(q, { crop: 'wheat', w: true, f: false, t: at - (i % 2 || q.r === first ? 9e6 : 0) }));
  if (made === 'tired') Object.assign(st.fish, { sta: 0, t: at });
  if (made === 'shop') {
    Object.assign(st.smith, { bought: 6, intro: true });
    st.shop = { ...st.shop, day: new Intl.DateTimeFormat('en-CA', { timeZone: 'America/New_York' }).format(at), own: {}, tx: [] }; delete st.shop.pw;
  }
  process.stdout.write(JSON.stringify(st));
} else {
  const now = read(kept), was = made === 'new' ? { level: 1, gold: 0, plots: now.plots } : read(made), wrong = [];
  if (now.v !== 2 || now.level !== was.level || now.gold < was.gold || now.plots.length < was.plots.length) wrong.push('another farm');
  if (how === 'harvested' && !(now.items.wheat >= was.items.wheat + 5)) wrong.push('no wheat from the harvest');
  if (how === 'ad' && !(now.fish.adUsed && now.fish.sta >= 30)) wrong.push('no reward for the ad');
  const before = Math.round(read(left) - now.seen / 1000);
  if (before > 60) wrong.push(`saved ${before} s before the app was left`);
  console.log(`farm in the app: level ${now.level}, ${now.gold} gold, ${now.plots.length} plots, step ${now.tut}`);
  if (wrong.length) { console.error('WRONG: ' + wrong.join(', ')); process.exit(1); }
}
