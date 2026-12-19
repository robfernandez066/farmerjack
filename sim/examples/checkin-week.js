'use strict';
/* Example run (Phase 0). Shows the harness working end to end on the game's real rules:
   seeded runs, virtual time, invariant checks, a summary report.

   Scenario: a level-14 farm (test setup on top of the post-tutorial save made by the game) with the Mill, Coop and
   Jam Kitchen built and a 200-wheat stockpile. The player checks in 4 times a day for 7 days (8am, noon, 5pm, 9pm ET)
   and only does what the existing pure rules can do headless today: open the daily quests, see Hazel's request,
   refill the Mill, feed the hens, start jam. Farming, orders, fishing and collecting goods are scene code until
   Phase 1, so goods pile up in the buildings' output trays and no gold is earned.
   This is NOT balance data. It exists to prove the plumbing and show the report shape.

   Usage: node examples/checkin-week.js [seeds=20] */
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const { Simulation, DAY, HOUR } = require('../lib/sim');
const POST_TUT = require('../fixtures/saves/post-tutorial.json');

const SEEDS = +(process.argv[2] || 20);
const CHECKINS = [8, 12, 17, 21]; // local hours ET

function run(seed) {
  const s = new Simulation({ seed, start: POST_TUT.start, save: POST_TUT.save });
  const a = s.api, st = s.st;
  // test setup (not gameplay): jump the farm to level 14 with three buildings
  st.level = 14; st.xp = a.xpFor(14); st.mill.built = true; st.coop.built = true; st.kitch.built = true;
  st.items.wheat = 200; st.items.strawberry = 30;
  const t0 = Date.parse(POST_TUT.start) - 5 * HOUR; // midnight ET on day 1
  const log = { bread: 0, eggs: 0, jam: 0, hazelNails: 0, questsSeen: 0 };
  for (let d = 0; d < 7; d++) {
    for (const h of CHECKINS) {
      const t = t0 + d * DAY + h * HOUR;
      if (t > s.now) s.advanceTo(t);
      if (h === CHECKINS[0]) {
        log.questsSeen += a.questDaily().list.length;
        st.carp.req = null; log.hazelNails += a.makeCarpReq().nails;
      }
      while (s.act('mill: bake bread', (x) => x.millAdd())) log.bread++;
      log.eggs += s.act('coop: feed hens', (x) => x.coopFeed()) || 0;
      while (s.act('kitchen: start jam', (x) => x.kitchAdd('jam'))) log.jam++;
    }
  }
  s.advanceTo(t0 + 7 * DAY);
  const ok = s.checkReload();
  return {
    seed, ...log,
    millOut: st.mill.out, coopOut: st.coop.out, jamOut: st.kitch.out.jam, wheatLeft: st.items.wheat,
    quests: st.quest.list.map((q) => q.id).join('+'),
    violations: s.violations.length, reload: ok, gameplayDraws: s.rng.gameplay.draws,
    saveHash: crypto.createHash('sha1').update(s.exportSave()).digest('hex').slice(0, 10),
  };
}

const t = Date.now();
const rows = [];
for (let seed = 1; seed <= SEEDS; seed++) rows.push(run(seed));
const again = run(1);
const ms = Date.now() - t;
const med = (k) => { const v = rows.map((r) => r[k]).sort((a, b) => a - b); return v[v.length >> 1]; };
const range = (k) => `${Math.min(...rows.map((r) => r[k]))} to ${Math.max(...rows.map((r) => r[k]))}`;

const md = [
  `# Check-in week example (${SEEDS} seeds, ${ms} ms total)`,
  '',
  `Determinism: seed 1 run twice -> save hash ${rows[0].saveHash} and ${again.saveHash} (${rows[0].saveHash === again.saveHash ? 'identical' : 'DIFFERENT'}).`,
  `Invariant violations across all runs: ${rows.reduce((a, r) => a + r.violations, 0)}. Saves reload unchanged: ${rows.every((r) => r.reload === true)}.`,
  '',
  '| Measure (7 days) | Median | Range |',
  '| --- | --- | --- |',
  ...[['bread', 'Bread baked'], ['eggs', 'Hens fed (eggs started)'], ['jam', 'Jam started'], ['wheatLeft', 'Wheat left of 200'], ['hazelNails', "Nails offered by Hazel's requests"], ['gameplayDraws', 'Gameplay random rolls']].map(([k, n]) => `| ${n} | ${med(k)} | ${range(k)} |`),
  '',
  '| Seed | Bread | Eggs | Jam | Hazel nails | Last day quests | Save hash |',
  '| --- | --- | --- | --- | --- | --- | --- |',
  ...rows.slice(0, 8).map((r) => `| ${r.seed} | ${r.bread} | ${r.eggs} | ${r.jam} | ${r.hazelNails} | ${r.quests} | ${r.saveHash} |`),
].join('\n');

const OUT = path.join(__dirname, '..', 'out');
fs.mkdirSync(OUT, { recursive: true });
fs.writeFileSync(path.join(OUT, 'checkin-week.md'), md + '\n');
fs.writeFileSync(path.join(OUT, 'checkin-week.json'), JSON.stringify(rows, null, 1) + '\n');
console.log(md);
