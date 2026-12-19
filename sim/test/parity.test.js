'use strict';
/* Headless vs real game: every browser capture case (browser/cases.js) that has a `node` action is replayed through
   the shared rules (src/js/04b_rules.js) in Node, under the same constant gameplay roll, and must change the save
   exactly as the real game did (fixtures/actions/<case>.json). UI-only fields are listed with reasons in lib/parity.js. */
const test = require('node:test');
const assert = require('node:assert');
const { CASES } = require('../browser/cases');
const { loadCapture, replay, compare } = require('../lib/parity');

for (const [name, c] of Object.entries(CASES)) {
  if (!c.node) continue;
  test(`parity: ${name}`, () => {
    const cap = loadCapture(name);
    assert.ok(cap, `no browser capture for ${name}; run npm run browser:capture -- ${name}`);
    for (const run of cap.runs) {
      const { diff, res } = replay(c, run.rand);
      const cmp = compare(run.diff, diff);
      const at = `${name} at gameplay roll ${JSON.stringify(run.rand)}`;
      assert.deepStrictEqual(cmp, { missing: [], extra: [], differ: [] }, at);
      if (c.probe) assert.deepStrictEqual(JSON.parse(JSON.stringify(res.probe)), run.result, `${at}: outcome outside the save`);
    }
  });
}
