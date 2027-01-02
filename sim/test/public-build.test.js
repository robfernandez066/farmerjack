'use strict';
/* The public build (build.py --public / --export) is src/ without the development parts. This proves it can be made, still parses, and holds none of the
   Dev menus, test globals or the stand-in store. The list of banned text is in build.py (BANNED). */
const test = require('node:test');
const assert = require('node:assert');
const fs = require('fs');
const path = require('path');
const vm = require('vm');
const { execFileSync, spawnSync } = require('child_process');
const REPO = path.resolve(__dirname, '..', '..');
const py = (code) => execFileSync('python3', ['-B', '-c', `import sys;sys.path.insert(0,sys.argv[1]);import build;${code}`, REPO], { maxBuffer: 64 << 20 }).toString();
const gameJs = (html) => [...html.matchAll(/<script>([\s\S]*?)<\/script>/g)].map((m) => m[1]).sort((a, b) => b.length - a.length)[0];

test('the public build passes its own check for development parts', () => {
  const r = spawnSync('python3', ['-B', path.join(REPO, 'build.py'), '--verify'], { encoding: 'utf8' });
  assert.strictEqual(r.status, 0, r.stdout + r.stderr);
});
test('the public build and the development build both parse', () => {
  for (const which of ['public()', 'preview(build.public())[0]', 'bundle()']) assert.doesNotThrow(() => new vm.Script(gameJs(py(`sys.stdout.write(build.${which})`))), which);
});
test('dev marks that do not pair up stop the build', () => {
  for (const bad of ['a/*@dev*/b', 'a/*@/dev*/b', '/*@dev*/a/*@dev*/b/*@/dev*/']) assert.throws(() => py(`build.strip_dev(${JSON.stringify(bad)})`), bad);
  assert.strictEqual(py(`sys.stdout.write(build.strip_dev("a/*@dev*/b/*@/dev*/c"))`), 'ac');
});
test('fonts come from our own files, not from another server', () => {
  const html = py('sys.stdout.write(build.public())');
  assert.doesNotMatch(html, /fonts\.(googleapis|gstatic)\.com/);
  const urls = [...new Set([...html.matchAll(/sprites\/fonts\/[\w.-]+/g)].map((m) => m[0]))];
  assert.deepStrictEqual(urls.map((u) => path.basename(u)).sort(), ['dmsans-bold.woff2', 'fraunces-bold.woff2', 'tiny5.woff2', 'vt323.woff2']);
  for (const u of urls) assert.strictEqual(fs.readFileSync(path.join(REPO, u)).toString('latin1', 0, 4), 'wOF2', u);
});
test('Settings shows the version: the app number in an app, the build stamp on the web', () => {
  const line = (code) => { const js = py(`sys.stdout.write(${code})`), at = js.indexOf("const FJ_BUILD="); return vm.runInNewContext(js.slice(at, js.indexOf('/* ===== Character look', at)) + ';verText()'); };
  assert.strictEqual(line('build.public()'), 'Version dev');
  assert.strictEqual(line("build.stamped(build.public(),'20270102022648')"), 'Version 20270102022648');
  assert.strictEqual(line("build.app_named(build.stamped(build.public(),'20270102022648'),'0.9.0 (527188)')"), 'Version 0.9.0 (527188)');
});
