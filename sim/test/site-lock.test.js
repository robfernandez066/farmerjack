'use strict';
/* The password screen of the web test version (src/lock.html): only in the pages of the website, never in the phone apps or the pages the tests play. */
const test = require('node:test');
const assert = require('node:assert');
const fs = require('fs');
const path = require('path');
const { execFileSync, spawnSync } = require('child_process');
const REPO = path.resolve(__dirname, '..', '..'), SRC = path.join(REPO, 'src');
const py = (code) => execFileSync('python3', ['-B', '-c', `import sys;sys.path.insert(0,sys.argv[1]);import build;${code}`, REPO], { maxBuffer: 64 << 20 }).toString();
const make = (pw) => spawnSync('node', [path.join(SRC, 'lock-hash.js')], { encoding: 'utf8', env: { ...process.env, SITE_PASSWORD: pw } });

test('src/lock.json is empty or a full hash', () => {
  const k = JSON.parse(fs.readFileSync(path.join(SRC, 'lock.json'), 'utf8'));
  assert.deepStrictEqual(Object.keys(k).sort(), ['hash', 'rounds', 'salt']); assert.ok(k.rounds >= 600000);
  if (k.hash || k.salt) { assert.match(k.hash, /^[0-9a-f]{64}$/); assert.match(k.salt, /^[0-9a-f]{32}$/); }
});
test('the phone apps and the pages the tests play have no password screen', () => {
  for (const which of ['bundle()', 'public()']) assert.doesNotMatch(py(`sys.stdout.write(build.${which})`), /fjGame|fj\.unlock|lockIn/, which);
});
test('the website pages stay out of search engines', () => {
  for (const which of ['page()', 'locked(build.preview(build.public())[0])']) assert.strictEqual(py(`sys.stdout.write(build.${which})`).split('<meta name="robots" content="noindex">').length, 2, which);
});
test('lock-hash.js never prints the password, ignores capitals, spaces and punctuation, and refuses a short one', () => {
  const r = make('Seven Muddy-Boots'); assert.strictEqual(r.status, 0); assert.doesNotMatch(r.stdout + r.stderr, /muddy/i);
  const k = JSON.parse(r.stdout), { pbkdf2Sync } = require('crypto');
  assert.strictEqual(pbkdf2Sync('sevenmuddyboots', Buffer.from(k.salt, 'hex'), k.rounds, 32, 'sha256').toString('hex'), k.hash);
  for (const bad of ['', 'a b c !!!!!!']) { const x = make(bad); assert.strictEqual(x.status, 1); assert.strictEqual(x.stdout, ''); }
});
test('the page and lock-hash.js read a typed password the same way', () => {
  const line = (f) => fs.readFileSync(path.join(SRC, f), 'utf8').match(/const plain=.*/)[0];
  assert.strictEqual(line('lock.html'), line('lock-hash.js'));
});
