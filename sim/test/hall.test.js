'use strict';
/* The Old Grange Hall (Rob, Dec 22): one room at a time, gifts are partial and kept, days of building, each room pays once. */
const test = require('node:test');
const assert = require('node:assert');
const { postTut } = require('./helpers');
const { Simulation } = require('../lib/sim');
const { runPlayer } = require('../lib/player');
const { loadProfile } = require('../lib/config');
const { systemsFor, loadSystems, checkSystems, parseSystems, APPROVED } = require('../lib/systems');

const DAY = 86400000;
const refused = (s, why, ...call) => { s.sync(); const b = JSON.stringify(s.st), r = s.do(...call); assert.strictEqual(r.ok, false, call[0]); assert.strictEqual(r.why, why); assert.strictEqual(JSON.stringify(s.st), b); };
function farm() {
  const s = postTut();
  Object.assign(s.st, { level: 20, xp: s.api.xpFor(20), gold: 1000000 });
  s.sync();
  return s;
}
const fill = (s) => { const R = s.api.hallRoom(); for (const [k, n] of Object.entries(R.goods)) s.st.items[k] = n; s.sync(); for (const [k, n] of [['gold', R.gold], ...Object.entries(R.goods)]) assert.ok(s.do('actHallGive', k, n).ok, k); return R; };

test('the approved numbers: 450,000 gold, 15 days of building, real goods and perks', () => {
  const a = postTut().api;
  assert.deepStrictEqual(Array.from(a.HALL, (r) => r.gold), [20000, 40000, 80000, 130000, 180000]);
  assert.strictEqual(a.HALL.reduce((n, r) => n + r.days, 0), 15);
  for (const r of a.HALL) { for (const k of Object.keys(r.goods)) assert.ok(a.CROPS[k] || a.GOODS[k], k); assert.ok(a.VILLS.some((v) => v.id === r.who)); }
});

test('it turns up with the first jam and finds a free spot', () => {
  const s = farm();
  refused(s, 'locked', 'actHallGive', 'gold', 1);
  refused(s, 'locked', 'actHallReveal');
  s.st.made.jam = 1;
  s.st.plots[0].c = 21; s.st.plots[0].r = 8; // a plot on the usual spot
  s.sync();
  assert.ok(s.do('actHallReveal').ok);
  refused(s, 'done', 'actHallReveal');
  const t = s.api.bTiles('hall', ...s.api.TPOS.hall);
  assert.deepStrictEqual([t[2] - t[0], t[3] - t[1]], [3, 1]);
  assert.ok(!(t[0] <= 21 && t[2] >= 21 && t[1] <= 8 && t[3] >= 8), 'not on the plot');
  assert.ok(s.do('actMoveBuilding', 'crate', 9, 11).ok);
});

test('all five rooms: partial gifts, the build wait, one payment each, perks, then the cafe', () => {
  const s = farm(), a = s.api;
  s.st.made.jam = 1; s.sync();
  s.do('actHallReveal');
  assert.ok(s.do('actHallGive', 'gold', 2000).ok);
  refused(s, 'short', 'actHallGive', 'gold', 18001);
  refused(s, 'short', 'actHallGive', 'gold', 0.5);
  refused(s, 'full', 'actHallGive', 'jam', 1); // Rose's room takes no jam
  s.st.hall.g = 0; s.sync();
  for (let i = 0; i < 5; i++) {
    const R = fill(s);
    refused(s, 'busy', 'actHallGive', 'gold', 1);
    s.advance(R.days * DAY - 60000);
    refused(s, 'wait', 'actHallOpen');
    s.advance(61000);
    const p = s.st.lum.planks, n = s.st.nails;
    assert.ok(s.do('actHallOpen').ok);
    assert.deepStrictEqual([s.st.lum.planks - p, s.st.nails - n], [5, 3]);
    refused(s, i < 4 ? 'wait' : 'done', 'actHallOpen');
  }
  assert.ok(Math.abs(a.hallPerk('gold') - 0.05) < 1e-9 && Math.abs(a.hallPerk('xp') - 0.05) < 1e-9 && Math.abs(a.hallPerk('fr') - 0.1) < 1e-9);
  assert.strictEqual(a.hazelNails({ nails: 2 }), 3);
  // the Grand Reopening: a day of festival, one weathervane to place, two Town Board requests a day
  assert.ok(a.hallWhole() && a.hallFest() && a.hallLook() === 6);
  assert.strictEqual(s.st.festOwn.vane, 1);
  const spot = a.autoSpot('vane', 12, 20);
  assert.ok(s.do('actPlaceDeco', 'vane', ...spot).ok);
  refused(s, 'none', 'actPlaceDeco', 'vane', ...a.autoSpot('vane', 14, 20));
  s.advance(a.HALL_FEST + 1000);
  assert.ok(!a.hallFest() && a.hallLook() === 5);
  const k = a.cafeSpec();
  s.st.items[k] = 3; s.sync();
  const g = s.st.gold;
  assert.strictEqual(s.do('actCafeSell').n, 3);
  assert.strictEqual(s.st.gold - g, 6 * a.GOODS[k].sell);
  refused(s, 'none', 'actCafeSell');
  s.st.items[k] = 9; s.sync();
  assert.strictEqual(s.do('actCafeSell').n, 2);
  refused(s, 'today', 'actCafeSell');
});

test('Town Board: one request a day, two different ones after the Grand Reopening', () => {
  for (const whole of [false, true]) {
    const s = farm(), a = s.api;
    s.st.made = { ...s.st.made, jam: 1, wheat: 1, carrot: 1, egg: 1, bread: 1 };
    s.sync(); s.do('actHallReveal');
    if (whole) { s.st.hall = { cur: a.HALL.length, g: 0, it: {}, end: 0, done: Object.fromEntries(a.HALL.map((r) => [r.id, 1])), fest: a.now() - 1 }; s.sync(); }
    for (let day = 0; day < 3; day++) {
      const seen = [];
      for (let i = 0; i < (whole ? 2 : 1); i++) { const b = s.do('boardSt'); seen.push(b.k); s.st.items[b.k] = b.n; s.sync(); assert.ok(s.do('actBoardGive').done); }
      assert.strictEqual(new Set(seen).size, seen.length);
      s.st.items[s.do('boardSt').k] = 99; s.sync();
      refused(s, 'done', 'actBoardGive');
      s.advance(DAY);
    }
  }
});

test('sweep: hall rules with random arguments: no refused call changes the state', () => {
  let no = 0, yes = 0;
  for (let run = 0; run < 30; run++) {
    const R = require('../lib/rng').createStreams(`hall-sweep:${run}`).gameplay.random, pick = (l) => l[Math.floor(R() * l.length)];
    const s = farm(), a = s.api, goods = [...new Set(a.HALL.flatMap((r) => Object.keys(r.goods)))];
    s.st.gold = pick([90000, 2e6]);
    for (const k of [...goods, a.cafeSpec()]) s.st.items[k] = pick([40, 900]);
    if (R() < 0.9) s.st.made.jam = 1;
    for (let i = 0; i < 90; i++) {
      if (R() < 0.15) { s.advance(Math.floor(R() * 3 * DAY)); continue; }
      const room = a.hallRoom(), k = pick(['gold', ...(room && R() < 0.8 ? Object.keys(room.goods) : goods), 'nope']), left = room ? a.hallNeed(k) - a.hallGot(k) : 0;
      const [rule, ...args] = pick([['actHallReveal'], ['actHallGive', k, pick([0, -5, 1.5, 10, left, left + 1, undefined])], ['actHallGive', k, left], ['actHallOpen'], ['actCafeSell']]);
      s.sync();
      const before = JSON.stringify(s.st), r = s.do(rule, ...args);
      if (r.ok) yes++; else { no++; assert.strictEqual(JSON.stringify(s.st), before, `run ${run}: refused ${rule}(${r.why}) changed the state`); }
    }
  }
  assert.ok(no > 800 && yes > 100, `${no} refusals, ${yes} accepted`);
});

test('Town Board after the reopening: two requests a day, and one left over from an earlier day is extra', () => {
  const s = farm(), done = Object.fromEntries(s.api.HALL.map((R) => [R.id, 1]));
  s.st.hall = { cur: 5, g: 0, it: {}, end: 0, done, claimed: 1, fest: 1 };
  s.st.mayor = { met: 1 };
  Object.assign(s.st.made, { wheat: 1, carrot: 1, egg: 1, jam: 1 });
  s.sync();
  const give = () => { const b = s.do('boardSt'), was = { no: s.api.boardNo(b), day: b.day, k: b.k }; s.st.items[b.k] = b.n; s.sync(); const r = s.do('actBoardGive'); assert.ok(r.ok && r.done); return was; };
  const day = () => { const l = []; while (!s.do('boardSt').done) l.push(give()); refused(s, 'done', 'actBoardGive'); return l; };
  assert.deepStrictEqual(day().map((x) => x.no), [1, 2]);
  s.advance(DAY);
  give();
  s.do('boardSt'); // today's second one is out, and stays until tomorrow
  s.advance(DAY);
  const l = day();
  assert.deepStrictEqual(l.map((x) => x.no), [2, 1, 2]);
  assert.ok(l[0].day !== l[1].day && l[1].k !== l[2].k);
  s.advance(DAY);
  s.do('boardSt'); // an untouched first one, left over
  s.advance(DAY);
  assert.deepStrictEqual(day().map((x) => x.no), [1, 1, 2]);
  assert.deepStrictEqual(s.violations, []);
});

test('a hall that was whole before the weathervane existed gets it once, on load', () => {
  const s = farm(), done = Object.fromEntries(s.api.HALL.map((R) => [R.id, 1]));
  const load = (st) => new Simulation({ seed: 7, start: s.now, save: JSON.stringify(st), strict: true });
  s.st.hall = { cur: 5, g: 0, it: {}, end: 0, done };
  const a = load(s.st);
  assert.strictEqual(a.st.festOwn.vane, 1);
  assert.ok(!a.api.hallFest());
  assert.ok(a.do('actPlaceDeco', 'vane', ...a.api.autoSpot('vane', 12, 20)).ok);
  assert.strictEqual(load(a.st).st.festOwn.vane, 0, 'not a second one on the next load');
  s.st.hall = { cur: 4, g: 0, it: {}, end: 0, done: { rose: 1, pip: 1, walt: 1, fern: 1 } };
  assert.ok(!(load(s.st).st.festOwn || {}).vane);
});

test('settings: bad ones are refused, and the hall is not in the approved baseline yet', () => {
  assert.ok(parseSystems('all').includes('hall') && !APPROVED.includes('hall'));
  for (const [f, v] of [['plotShare', 2], ['plansGoods', 1], ['goldReserve', -1], ['minGiftShare', null]]) {
    const c = JSON.parse(JSON.stringify(loadSystems('optimizer')));
    c.systems.hall[f] = v;
    assert.throws(() => checkSystems(c, 'optimizer'), new RegExp(`hall.${f}`));
  }
});

test('player: rooms finish in order after their wait, books balance, each room pays once', () => {
  const r = runPlayer({ seed: 1, profile: loadProfile('optimizer'), days: 10, systems: systemsFor('optimizer', 'approved,hall') }), { HALL, HALL_THANKS } = postTut().api;
  assert.deepStrictEqual(r.violations, []);
  assert.strictEqual(r.economy.unbooked, 0);
  assert.strictEqual(r.reload, true);
  const done = r.hall.rooms.filter((x) => x.doneDay != null);
  assert.ok(done.length >= 1, JSON.stringify(r.hall));
  assert.strictEqual(r.resources.planks.HallOpen, done.length * HALL_THANKS.planks);
  assert.strictEqual(r.resources.nails.HallOpen, done.length * HALL_THANKS.nails);
  r.hall.rooms.forEach((x, i) => {
    assert.strictEqual(x.id.toLowerCase(), HALL[i].id);
    if (i) assert.strictEqual(x.openedDay, r.hall.rooms[i - 1].doneDay);
    if (x.doneDay != null) { assert.ok(x.doneDay - x.fundedDay >= HALL[i].days - 0.02); assert.deepStrictEqual(Object.keys(x.lineDays).sort(), ['gold', ...Object.keys(HALL[i].goods)].sort()); }
  });
});
