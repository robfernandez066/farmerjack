'use strict';
/* Post-tutorial hints (06_guides.js): one the player leaves alone steps aside, and never keeps a later one from being shown. */
const test = require('node:test');
const assert = require('node:assert');
const fs = require('fs');
const path = require('path');

const src = fs.readFileSync(path.join(__dirname, '../../src/js/06_guides.js'), 'utf8');
/* the guide functions on their own, with a small table of hints; notes = the closing lines shown */
function world(st = {}) {
  const w = { notes: [] };
  const G = w.G = { st: { tut: 99, level: 5, smith: {}, lum: {}, fish: { tut: 0 }, gd: null, gq: [], ...st }, ui: { gNote: (m) => { w.notes.push(m); } } };
  const env = { G, save() {}, bItem: () => null, bOwned: () => false, CHAIN: {}, lumOpen: () => true, mailN: () => 0, HALL_GIFT: 'vane' };
  const names = ['GUIDES', 'gStart', 'gEv', 'gNext', 'gAside', 'gMark', 'gDone', 'gBusy'];
  Object.assign(w, new Function(...Object.keys(env), `${src};return{${names.join()}}`)(...Object.values(env)));
  return w;
}

test('a hint left alone steps aside once, comes back after the others, and is done when left alone again', () => {
  const w = world(), st = w.G.st;
  assert.ok(w.gStart('home')); assert.ok(!w.gStart('pond')); assert.deepStrictEqual(st.gq, ['pond']);
  w.gAside(); assert.strictEqual(st.gd, null); assert.deepStrictEqual(st.gq, ['pond', 'home']); assert.ok(!w.gDone('home'));
  w.gNext(); assert.strictEqual(st.gd.id, 'pond');
  w.gAside(); w.gNext(); assert.strictEqual(st.gd, null, 'a note does not bring back what stepped aside');
  assert.ok(w.gStart('home')); w.gAside(); assert.ok(w.gDone('home')); assert.deepStrictEqual(st.gq, ['pond']); assert.deepStrictEqual(st.gs, { pond: 1 });
});

test('a walkthrough left halfway counts as done when it steps aside', () => {
  const w = world(), st = w.G.st;
  w.gStart('pond'); w.gEv('fishIn'); assert.strictEqual(st.gd.i, 1); w.gAside(); assert.ok(w.gDone('pond')); assert.deepStrictEqual(st.gq, []);
});

test('doing what a waiting hint is about takes it from there, with its closing note', () => {
  const w = world(), st = w.G.st;
  w.gStart('home'); w.gStart('season'); w.gEv('season');
  assert.ok(w.gDone('season')); assert.deepStrictEqual(w.notes, [w.GUIDES.season.end]); assert.ok(!w.gDone('home')); assert.deepStrictEqual(st.gq, ['home']);
  w.gEv('home'); assert.ok(w.gDone('home')); assert.deepStrictEqual(st.gq, []);
});

test('it does not break into a walkthrough that is half done', () => {
  const w = world(), st = w.G.st;
  w.gStart('pond'); w.gEv('fishIn'); w.gStart('season'); w.gEv('season');
  assert.deepStrictEqual(st.gd, { id: 'pond', i: 1 }); assert.ok(w.gDone('season')); assert.deepStrictEqual(w.notes, []);
});

test('an event nothing waits for changes nothing', () => {
  const w = world(); w.gEv('home'); assert.strictEqual(w.G.st.gd, null); assert.deepStrictEqual(w.notes, []);
});
