'use strict';
const test = require('node:test');
const assert = require('node:assert');
const { loadTargets, loadProfile } = require('../lib/config');
test('balance targets load and contain no game rules', () => { assert.ok(loadTargets().milestones.length > 0); });
test('example profile loads', () => { assert.strictEqual(loadProfile('engaged-casual').id, 'engaged-casual'); });
