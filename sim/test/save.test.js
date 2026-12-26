'use strict';
/* Saving, copies and recovery (src/js/03b_save.js), and energy after the clock was moved back. */
const test = require('node:test');
const assert = require('node:assert');
const fs = require('fs');
const path = require('path');
const { Simulation } = require('../lib/sim');

const START = Date.parse('2026-03-10T15:00:00Z');
const OLD = fs.readFileSync(path.join(__dirname, '../fixtures/saves/post-tutorial-played.json'), 'utf8');
const farm = () => { const o = JSON.parse(OLD); return o.st || o.save || o; };
const open = (save = farm()) => { const s = new Simulation({ seed: 1, start: START, save }); s.game.ctx.document.getElementById = () => ({ remove() {} }); /* the cards need a page */ return { s, api: s.api, store: s.game.storage, F: s.api.FarmSave, KEY: s.api.KEY }; };
const refuse = (store, when = () => true) => { const real = store.setItem; store.setItem = (k, v) => { if (when(k, v)) throw new Error('QuotaExceededError'); return real.call(store, k, v); }; return () => { store.setItem = real; }; };

test('a save is read back; when it fails, the farm stored before stays and saving recovers by itself', () => {
  const { api, store, F, KEY } = open();
  api.G.st.gold = 111; assert.equal(api.save(), true);
  const good = store.getItem(KEY), undo = refuse(store);
  api.G.st.gold = 222; assert.equal(api.save(), false); assert.equal(F.failing(), true); assert.equal(store.getItem(KEY), good);
  undo(); assert.equal(api.save(), true); assert.equal(F.failing(), false); assert.equal(JSON.parse(store.getItem(KEY)).gold, 222);
});

test('a write that only got half way puts the farm from before back', () => {
  const { api, store, KEY } = open(); api.save(); const good = store.getItem(KEY), real = store.setItem; let cut = true;
  store.setItem = (k, v) => { real.call(store, k, cut ? v.slice(0, 100) : v); cut = false; };
  api.G.st.gold = 5; assert.equal(api.save(), false); assert.equal(store.getItem(KEY), good);
});

test('another window opened the farm since: this one stops and does not write over it', () => {
  const { api, store, KEY } = open(); api.save(); const o = JSON.parse(store.getItem(KEY)); o.gold = 98765; store.setItem(KEY, JSON.stringify(o)); store.setItem(KEY + '.win', 'other');
  api.G.st.gold = 1; assert.equal(api.save(), false); assert.equal(api.save(), false); assert.equal(JSON.parse(store.getItem(KEY)).gold, 98765);
});

test('another window has the farm: this one can not replace it or copy its own old farm, also before it tried to save', () => {
  const { api, store, F, KEY } = open(); api.save(); F.tick(); const o = JSON.parse(store.getItem(KEY)); o.gold = 98765; store.setItem(KEY, JSON.stringify(o)); store.setItem(KEY + '.win', 'other');
  const before = JSON.stringify([...store._map]); api.G.st.gold = 1;
  assert.equal(F.replace(api.fresh()), 'moved'); F.tick(); assert.equal(F.replace(farm()), 'moved'); assert.equal(api.save(), false);
  assert.equal(JSON.stringify([...store._map]), before);
});

test('copies: 10 minutes apart, one a day, yesterday kept; a changed copy is not offered', () => {
  const { s, api, store, F, KEY } = open(), gold = () => F.list().map((c) => c.slot + c.farm.gold);
  api.G.st.gold = 1; F.tick(); assert.deepEqual([...gold()], ['last1']); // the day copy is the same farm
  s.clock.advance(5 * 60000); api.G.st.gold = 2; F.tick(); assert.deepEqual([...gold()], ['last1']);
  s.clock.advance(6 * 60000); api.G.st.gold = 3; F.tick(); assert.deepEqual([...gold()], ['last3', 'day1']);
  s.clock.advance(24 * 3600000); api.G.st.gold = 4; F.tick(); assert.deepEqual([...gold()], ['last4', 'day21']);
  store.setItem(KEY + '.last', store.getItem(KEY + '.last').replace('"gold":4', '"gold":9')); assert.deepEqual([...gold()], ['day4', 'day21']);
});

test('replacing a farm keeps the one being played; damaged farms and a full device change nothing', () => {
  const { api, store, F, KEY } = open(); api.G.st.gold = 777; api.save(); const before = store.getItem(KEY);
  for (const bad of [null, [], {}, { v: 2 }, { ...farm(), plots: null }, { ...farm(), plots: [null] }, { ...farm(), items: undefined }, { ...farm(), gold: undefined }, { ...farm(), level: 'x' }, { ...farm(), fish: { bag: 3 } }, { ...farm(), deco: {} }, { ...farm(), museum: 'x' }, { ...farm(), quest: [] }, { ...farm(), carp: 'x' }, { ...farm(), toff: 'x' }, { ...farm(), vol: [] }, { ...farm(), heard: {} }])
    assert.equal(F.replace(bad), 'damaged', JSON.stringify(bad).slice(0, 60));
  assert.equal(F.replace({ ...farm(), v: 3 }), 'newer'); assert.equal(store.getItem(KEY), before);
  let undo = refuse(store, (k) => k.includes('.keep')); assert.equal(F.replace(api.fresh()), 'full'); undo(); assert.equal(store.getItem(KEY), before);
  undo = refuse(store, (k) => k === KEY); assert.equal(F.replace(api.fresh()), 'full'); undo(); assert.equal(store.getItem(KEY), before);
  assert.equal(F.replace(api.fresh()), ''); assert.equal(JSON.parse(store.getItem(KEY)).level, 1);
  assert.equal(F.list().find((c) => c.slot === 'keep').farm.gold, 777);
});

test('a damaged save loads the newest copy, never a new farm', () => {
  const { api, store, F, KEY } = open(); api.G.st.gold = 4321; F.tick();
  for (const bad of ['', '{', OLD.slice(0, -20), 'null', '[]', '{"v":2,"level":3}']) { store.setItem(KEY, bad); assert.equal(api.loadState().gold, 4321); }
});

test('farms from earlier versions still load: missing late fields, null counts', () => {
  const { api, F } = open(), o = farm();
  for (const k of ['mill', 'carp', 'shop', 'smith', 'kitch', 'coop', 'friend', 'barn', 'fish', 'lum', 'deco', 'nails', 'made', 'grass', 'px']) delete o[k];
  assert.ok(F.parse(JSON.stringify(o), true).farm); assert.ok(F.parse(JSON.stringify({ ...farm(), gold: null, nails: null, lum: { ...farm().lum, planks: null } }), true).farm);
  assert.ok(F.parse(JSON.stringify({ ...farm(), museum: null, quest: null, vol: null, heard: null, toff: null }), true).farm);
  assert.equal(api.farmMigrate({ ...farm(), gold: null }).gold, 0);
});

test('the order, waiting hints and letters: right ones pass, a wrong kind is damage', () => {
  const { F } = open(), why = (o) => F.parse(JSON.stringify({ ...farm(), ...o }), true).why;
  for (const n of ['post-tutorial', 'post-tutorial-played']) { const o = require(`../fixtures/saves/${n}.json`).save; assert.ok(F.parse(JSON.stringify(o), true).farm, n); }
  const good = { order: { crop: 'wheat', qty: 6, gold: 40, g0: 40, xp: 30, x0: 30, who: 'granny' }, gd: { id: 'land', i: 0 }, gq: ['land', 'b_bakery'], gs: { land: 1 }, mail: [{ who: 'granny', h: 1 }] };
  assert.equal(why(good), undefined);
  for (const k of Object.keys(good)) {
    assert.equal(why({ [k]: null }), undefined, k); // none right now
    for (const bad of ['text', 7, Array.isArray(good[k]) ? {} : []]) assert.equal(why({ [k]: bad }), 'damaged', `${k} ${JSON.stringify(bad)}`);
  }
});

test('energy: a clock moved ahead and back never takes energy; normal refill is the same', () => {
  const { s, api } = open(), st = api.G.st, D = 2 * 86400000; st.level = 24; api.mineSt();
  const set = (n, t) => { st.fish.sta = st.lum.en = st.mine.en = n; st.fish.t = st.lum.t = st.mine.t = t; }, get = () => [api.fishSta(), api.lumEn(), api.mineEn()];
  set(50, s.now + D); assert.deepEqual(get(), [50, 50, 50]);
  s.clock.advance(3600000); const [f, l, m] = get();
  assert.ok(Math.abs(f - (50 + 3600000 / api.staMs())) < 1e-6 && Math.abs(l - (50 + 3600000 / api.enMs())) < 1e-6 && Math.abs(m - (50 + 3600000 / api.MEN_MS)) < 1e-6);
  set(-450, s.now); assert.deepEqual(get(), [0, 0, 0]); // left over from before the fix
});

test('tutorial: every step loads at one the player can go on from', () => {
  const { api } = open(), base = { ...api.fresh(), look: { g: 'f', set: 1 }, vol: { m: 0.5 } }, go = (o) => api.farmMigrate(JSON.parse(JSON.stringify({ ...base, ...o })));
  for (let tut = 1; tut <= 11; tut++) for (const tutC of [0, 1]) { const s = go({ tut, tutC }); assert.equal(s.tut, 1); assert.equal(s.look.g, 'f'); assert.equal(s.vol.m, 0.5); }
  const sale = { tut: 16, items: { ...base.items, wheat: 6 } }, s = go(sale); assert.deepEqual([s.tut, s.level, s.items.wheat, s.gold, s.cam], [16, 1, 6, 0, false]);
  for (const o of [{ tut: 12 }, { tut: 13, gold: 100 }, { tut: 14, gold: 100 }, { tut: 15 }]) { const x = go({ ...sale, ...o, cam: true }); assert.deepEqual([x.tut, x.items.wheat, x.cam], [16, 6, false]); } // stuck by an earlier version
  const lv2 = { level: 2, xp: 40, gold: 200, cam: true }; assert.equal(go({ ...lv2, tut: 12, cam: false }).tut, 12); // the normal way: as before
  for (const tut of [12, 13, 14]) assert.equal(go({ ...lv2, tut }).tut, 13); assert.equal(go({ ...lv2, tut: 15, exp: 1 }).tut, 15); assert.equal(go({ ...lv2, tut: 99 }).tut, 99);
});
