'use strict';
/* Every golden trace must still match its committed fixture. If a change is intended:
   node tools/fixtures.js update, review the diff, commit it with the change. */
const test = require('node:test');
const assert = require('node:assert');
const fs = require('fs');
const path = require('path');
const { TRACES, runTrace } = require('../lib/traces');
const { leafDiff } = require('../lib/diff');

const DIR = path.join(__dirname, '..', 'fixtures', 'golden');
for (const name of Object.keys(TRACES)) {
  test(`golden trace ${name}`, () => {
    const want = JSON.parse(fs.readFileSync(path.join(DIR, `${name}.json`), 'utf8'));
    const got = JSON.parse(JSON.stringify(runTrace(name)));
    const d = leafDiff(want, got);
    assert.deepStrictEqual(d.slice(0, 5), [], `${d.length} differences; first: ${JSON.stringify(d.slice(0, 3))}`);
  });
}

test('golden traces report no invariant violations', () => {
  for (const name of Object.keys(TRACES)) {
    const r = runTrace(name);
    if (r && r.violations) assert.deepStrictEqual(r.violations, [], name);
  }
});
