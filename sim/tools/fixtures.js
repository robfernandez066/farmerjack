'use strict';
/* Golden-trace fixtures for the pure rules.
   node tools/fixtures.js check   -> compare every trace with fixtures/golden (exit 1 on any difference)
   node tools/fixtures.js update  -> rewrite fixtures/golden (review the git diff before committing!)
   Optional trace names after the command limit the run. */
const fs = require('fs');
const path = require('path');
const { TRACES, runTrace } = require('../lib/traces');
const { leafDiff } = require('../lib/diff');

const DIR = path.join(__dirname, '..', 'fixtures', 'golden');
const [cmd = 'check', ...names] = process.argv.slice(2);
const list = names.length ? names : Object.keys(TRACES);
fs.mkdirSync(DIR, { recursive: true });
let bad = 0;
for (const name of list) {
  const t0 = Date.now();
  const got = JSON.parse(JSON.stringify(runTrace(name)));
  const file = path.join(DIR, `${name}.json`);
  const ms = Date.now() - t0;
  if (cmd === 'update') {
    fs.writeFileSync(file, JSON.stringify(got, null, 1) + '\n');
    console.log(`updated ${name} (${ms} ms)`);
    continue;
  }
  if (!fs.existsSync(file)) { console.log(`MISSING ${name}: run "node tools/fixtures.js update ${name}"`); bad++; continue; }
  const want = JSON.parse(fs.readFileSync(file, 'utf8'));
  const d = leafDiff(want, got);
  if (d.length) {
    bad++;
    console.log(`CHANGED ${name}: ${d.length} value(s) differ`);
    for (const x of d.slice(0, 8)) console.log(`  ${x.path}: ${JSON.stringify(x.before)} -> ${JSON.stringify(x.after)}`);
    if (d.length > 8) console.log(`  ... ${d.length - 8} more`);
  } else console.log(`same    ${name} (${ms} ms)`);
}
if (cmd !== 'update') console.log(bad ? `\n${bad} trace(s) changed. If the change is intended, run update and commit the new fixtures with the change.` : '\nAll golden traces match.');
process.exitCode = bad ? 1 : 0;
