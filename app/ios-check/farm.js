'use strict';
/* node farm.js make [shop]     a level 24 farm, made by the simulator with the rules of this checkout; shop = Greta has the nail pouch on offer
   node farm.js check MADE NOW LEFT [harvested | pouch]  is NOW (the app's own copy) the farm MADE, played on until the app was left (LEFT: a file with that moment)? MADE "new" = a farm that has just begun */
const fs = require('fs'), path = require('path');
const [what, made, kept, left, extra] = process.argv.slice(2), read = (f) => JSON.parse(fs.readFileSync(f, 'utf8'));
if (what === 'make') {
  const sim = path.join(__dirname, '..', '..', 'sim'), { runPlayer } = require(sim + '/lib/player'), { loadProfile } = require(sim + '/lib/config'), { systemsFor } = require(sim + '/lib/systems');
  let s = null; runPlayer({ seed: 1, profile: loadProfile('engaged-casual'), days: 1, systems: systemsFor('engaged-casual', 'approved'), onAction: (rule, res, m, now) => { s = now; } });
  const st = JSON.parse(s.exportSave()), at = Date.now(), guides = fs.readFileSync(path.join(sim, '../src/js/06_guides.js'), 'utf8').match(/^ {2}\w+(?=:\{)/gm).map((k) => k.trim());
  /* nobody visits and nothing is announced, so the farm can be looked at right away */
  Object.assign(st, { level: 24, xp: 53000, gold: 4321, seen: at, gd: null, gq: [], tatIn: 1, larkIn: 1, viviIn: 1, giftV: 1, mail: [], order: null, nextOrder: at + 9e8 });
  st.gdone = Object.fromEntries(guides.concat(['b_bakery', 'b_compost', 'b_kitch', 'b_sprinkler', 'b_beehive', 'b_barn']).map((k) => [k, 1]));
  st.mayor = { ...st.mayor, met: 1 }; st.fish.tut = 99; st.lum.tut = 99; st.lum.woodsHint = 1; st.mill.tut = 99; st.carp = { ...st.carp, intro: true };
  st.plots.forEach((q, i) => Object.assign(q, { crop: 'wheat', w: true, f: false, t: at - (i % 2 ? 9e6 : 0) }));
  if (made === 'shop') {
    Object.assign(st.smith, { bought: 6, intro: true });
    st.shop = { ...st.shop, day: new Intl.DateTimeFormat('en-CA', { timeZone: 'America/New_York' }).format(at), own: {}, tx: [] }; delete st.shop.pw;
  }
  process.stdout.write(JSON.stringify(st));
} else {
  const now = read(kept), was = made === 'new' ? { level: 1, gold: 0, plots: now.plots } : read(made), wrong = [];
  if (now.v !== 2 || now.level !== was.level || now.gold < was.gold || now.plots.length < was.plots.length) wrong.push('another farm');
  if (extra === 'harvested' && !(now.items.wheat >= was.items.wheat + 5)) wrong.push('no wheat from the harvest');
  /* the pouch: five nails, once, also after the app was closed */
  if (extra === 'pouch' && !(now.nails === was.nails + 5 && now.shop.tx.length === 1 && !Object.keys(now.shop.own).length)) wrong.push(`nails ${was.nails} -> ${now.nails}, ` + JSON.stringify(now.shop));
  const before = Math.round(read(left) - now.seen / 1000);
  if (before > 60) wrong.push(`saved ${before} s before the app was left`);
  console.log(`farm in the app: level ${now.level}, ${now.gold} gold, ${now.plots.length} plots, step ${now.tut}`);
  if (wrong.length) { console.error('WRONG: ' + wrong.join(', ')); process.exit(1); }
}
