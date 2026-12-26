'use strict';
/* Closing the game in the middle of the tutorial: plays it once, keeps every farm the game stores on the way (each step, before and after planting, watering, the sale
   and the order), then opens each of them again and plays on to the end. Also farms that an earlier version left at the expansion step on level 1.
   Usage: node browser/tutorial-resume.js [part of a moment's name]   (needs the static server, see README) */
const { play } = require('./tutorial-play');
const START = Date.parse('2027-03-01T13:00:00Z'), WORKERS = +(process.env.WORKERS || 4);

(async () => {
  const first = await play({ start: START, watch: true }), jobs = Object.entries(first.seen).filter(([k]) => !k.startsWith('99')).map(([name, x]) => ({ name, ...x }));
  const sale = jobs.find((j) => j.name.startsWith('16') && j.name.includes('wheat yes')); if (!sale) throw new Error('no farm from the sell step');
  for (const [tut, more] of [[12, {}], [13, { gold: 100 }], [15, {}]]) jobs.push({ name: `stuck: level 1 at step ${tut}`, clock: sale.clock, save: JSON.stringify({ ...JSON.parse(sale.save), tut, cam: true, ...more }) });
  const steps = new Set(jobs.map((j) => parseInt(j.name, 10)));
  console.log(`one play: ${first.steps.length} moves, ${jobs.length} farms to resume, steps ${[...steps].filter((x) => x).sort((a, b) => a - b).join(' ')}`);
  let bad = 0; const todo = jobs.filter((j) => !process.argv[2] || j.name.includes(process.argv[2]));
  await Promise.all(Array.from({ length: WORKERS }, async () => { for (let j; (j = todo.shift());) {
    let msg; try { const r = await play({ start: j.clock + 60000, save: j.save }), s = JSON.parse(r.save), was = JSON.parse(j.save); const ok = s.level === 2 && s.exp === 1 && s.plots.length > 6 && JSON.stringify(s.look) === JSON.stringify(was.look && was.look.set ? was.look : s.look);
      msg = `${ok ? 'OK  ' : 'FAIL'} ${j.name}: finished in ${r.steps.length} moves from step ${parseInt(r.steps[0], 10)}, level ${s.level}, ${s.gold} gold`; if (!ok) bad++; } catch (e) { bad++; msg = `FAIL ${j.name}: ${String(e.message || e).slice(0, 400)}`; }
    console.log(msg); } }));
  if (bad) process.exitCode = 1;
})().catch((e) => { console.error(e.message || e); process.exitCode = 1; });
