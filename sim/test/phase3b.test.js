'use strict';
/* Phase 3B (Dec 21): festival giving, the pet (adopt, level, lock, reroll, auto-reroll stop rule, dig) and Mabel's
   commission, and the Produce Peddler.
   - the shared rules refuse what the scenes never allowed, and a refused call changes nothing
   - nothing is collected twice (a festival tier, a commission a day, a dig a day), locked slots survive rerolls
   - each system is switched on separately and configured per profile; Phase 3A runs keep their exact shape */
const test = require('node:test');
const assert = require('node:assert');
const { postTut } = require('./helpers');
const { DAY, Simulation } = require('../lib/sim');
const { runPlayer } = require('../lib/player');
const { loadProfile } = require('../lib/config');
const { systemsFor, APPROVED } = require('../lib/systems');

const at = (lv, more = {}) => { const s = postTut({ strict: true }); Object.assign(s.st, { level: lv, xp: s.api.xpFor(lv), ...more }); return s; };
function refused(s, why, rule, ...args) {
  s.sync();
  const before = JSON.stringify(s.st);
  const r = s.do(rule, ...args);
  assert.strictEqual(r && r.ok, false, `${rule} should be refused`);
  if (why) assert.strictEqual(r.why, why, `${rule} refused for the wrong reason (${r.why})`);
  assert.strictEqual(JSON.stringify(s.st), before, `${rule} (${r.why}) changed the state`);
  return r;
}
const same = (x, y, m) => assert.strictEqual(JSON.stringify(x), JSON.stringify(y), m);
const fest = (lv = 8) => { const s = at(lv); s.st.dev = Object.assign({}, s.st.dev, { fest: true }); s.do('festState'); return s; };
const withPet = (lv = 1, more = {}) => {
  const s = at(10, { gold: 5000 });
  assert.ok(s.do('actPetAdopt', 'cat', 'Biscuit').ok);
  Object.assign(s.st.pet.mats, { scale: 50, pearl: 50, charm: 50 });
  while (s.st.pet.lv < lv) assert.ok(s.do('actPetLevel').ok);
  Object.assign(s.st.pet, more);
  return s;
};
const reload = (s) => new Simulation({ seed: 7, start: s.now, save: JSON.stringify(s.st), strict: true });

test('festival: closed outside festival days and before L8; gives only what still counts; each prize once', () => {
  refused(at(7), 'closed', 'actFestGive', 'wheat');
  const s = fest();
  refused(s, 'locked', 'actFestGive', 'lavender');
  refused(s, 'none', 'actFestGive', 'wheat'); // nothing in stock
  const a = s.api, k = 'wheat', mul = a.inSeason(k) ? 2 : 1;
  s.st.items[k] = 1000;
  const r = s.do('actFestGive', k);
  assert.ok(r.ok);
  assert.strictEqual(r.n, Math.ceil(a.FEST_TIERS[2] / mul), 'takes only what reaches the last prize');
  assert.strictEqual(r.prizes.length, 3);
  same(r.prizes, [0, 1, 2].map((i) => a.festReward(i)));
  assert.strictEqual(s.st.stats.festival, 1);
  refused(s, 'none', 'actFestGive', k); // every prize won: nothing more is taken
  // a new festival starts a new tally
  const t = reload(s);
  t.st.fest.id = -1;
  t.st.items[k] = 10;
  const r2 = t.do('actFestGive', k);
  assert.ok(r2.ok && r2.n === 10 && t.st.fest.n === 10 * mul, JSON.stringify(r2));
});

test('pet: changing its look is free and never loses the level, passives, locks or materials', () => {
  refused(at(10), 'nopet', 'actPetSwitch', 'frenchie', 'Bean');
  const s = withPet(6);
  assert.ok(s.do('actPetLock', 2).ok);
  refused(s, 'unknown', 'actPetSwitch', 'cow', 'Bessie');
  refused(s, 'same', 'actPetSwitch', 'cat', 'Biscuit');
  const all = () => JSON.stringify({ ...s.st, pet: { ...s.st.pet, kind: 0, name: 0 } }), before = all();
  for (const k of [...Object.keys(s.api.PET_KINDS), 'cat', 'frenchie']) {
    s.do('actPetSwitch', k, 'Olive');
    assert.strictEqual(s.st.pet.kind, k);
    assert.strictEqual(all(), before, `switching to ${k} changed something else`);
  }
  assert.strictEqual(reload(s).st.pet.kind, 'frenchie');
  assert.ok(s.do('actPetSwitch', 'frenchie', '  A very long pet name ').ok);
  assert.strictEqual(s.st.pet.name, 'A very long ');
  same(Object.keys(s.api.PET_KINDS), Object.keys(s.api.PET_NAMES));
});

test('pet: adopt once from L10, level with materials, one slot always open, locks survive rerolls', () => {
  refused(at(9), 'locked', 'actPetAdopt', 'cat', 'Biscuit');
  const s = at(10, { gold: 10 });
  refused(s, 'unknown', 'actPetAdopt', 'cow', 'Bessie');
  const r = s.do('actPetAdopt', 'dog', 'Buddy');
  assert.ok(r.ok && s.st.pet.has === 1 && s.st.pet.mats.scale === 1 && s.st.pet.slots.length === 1);
  refused(s, 'has', 'actPetAdopt', 'cat', 'Biscuit');
  assert.ok(s.do('actPetLevel').ok, 'level 2 costs the free Glimmer Scale');
  refused(s, 'mats', 'actPetLevel');
  s.st.fish.jc = s.st.fish.jc || {}; // the price reads journal bonuses (jb), which create this empty map the first time
  refused(s, 'gold', 'actPetReroll');
  refused(s, 'slot', 'actPetLock', 5);
  const p = withPet(3);
  assert.ok(p.do('actPetLock', 0).ok && p.do('actPetLock', 1).ok);
  refused(p, 'last', 'actPetLock', 2);
  const keep = JSON.stringify([p.st.pet.slots[0], p.st.pet.slots[1]]);
  for (let i = 0; i < 20; i++) { const x = p.do('actPetReroll'); assert.ok(x.ok); same(x.out, [2]); }
  assert.strictEqual(JSON.stringify([p.st.pet.slots[0], p.st.pet.slots[1]]), keep, 'locked slots never change');
  assert.strictEqual(p.st.pet.rolls, 20);
  // locks raise the price, as the table says
  const c2 = p.api.petRerollCost();
  assert.ok(p.do('actPetLock', 0).ok);
  assert.ok(p.api.petRerollCost() < c2);
  const m = withPet(6);
  refused(m, 'max', 'actPetLevel');
});

test('pet: the auto reroll stop rule matches the chosen tier and passive', () => {
  const s = withPet(2);
  const p = s.st.pet;
  p.slots = [{ k: 'gold', t: 7 }, { k: 'grow', t: 2 }];
  p.auto = { k: 'any', t: 6, max: 0 };
  assert.strictEqual(s.api.petAutoHit([0, 1]), 0);
  p.auto.k = 'grow';
  assert.strictEqual(s.api.petAutoHit([0, 1]), undefined);
  p.slots[1].t = 9;
  assert.strictEqual(s.api.petAutoHit([0, 1]), 1);
});

test('pet dig: once a day, after the pet arrives at L10; the prize comes from the gameplay stream', () => {
  refused(at(10), 'locked', 'actPetDig');
  const s = withPet(1);
  const r = s.do('actPetDig');
  assert.ok(r.ok);
  refused(s, 'done', 'actPetDig');
  refused(reload(s), 'done', 'actPetDig'); // not again after save + reload
  s.advance(DAY);
  assert.ok(s.do('actPetDig').ok, 'a new spot the next day');
});

test("commission: L14 in town, needs every line, paid once a day (+1 scale with a pet), no second payment after reload", () => {
  refused(at(13), 'locked', 'actCommission');
  const s = at(14, {});
  s.st.mill.built = true;
  s.st.made = { ...(s.st.made || {}), pumpkin: 1, strawberry: 1, corn: 1 }; // commissions only ask for items made once (PR 10)
  s.do('townSt');
  refused(s, 'short', 'actCommission');
  const l = s.api.commList();
  for (const { k, n } of l) s.st.items[k] = n;
  const rw = s.api.commReward(l);
  const g = s.st.gold;
  const r = s.do('actCommission');
  assert.ok(r.ok && r.gold === rw.gold && s.st.gold === g + rw.gold && r.scale === 0, JSON.stringify(r));
  for (const { k, n } of l) s.st.items[k] = n;
  refused(s, 'done', 'actCommission');
  refused(reload(s), 'done', 'actCommission');
  s.advance(DAY);
  assert.ok(s.do('actPetAdopt', 'cat', 'Biscuit').ok);
  for (const { k, n } of s.api.commList()) s.st.items[k] = 100;
  const r2 = s.do('actCommission');
  assert.ok(r2.ok && r2.scale === 1);
});

test('invariants catch an unpaid festival prize, a slot locked before it opens and a duplicate passive', () => {
  const bad = (s, f, re) => { s.strict = false; f(s.st); const v = s.check(); assert.ok(v.some((x) => x.id === 'phase3b-limits' && re.test(x.msg)), `${re}: ${JSON.stringify(v)}`); };
  bad(fest(), (st) => { st.fest.n = 120; st.fest.got = 1; }, /festival prizes paid/);
  bad(withPet(2), (st) => { st.pet.lock = [false, false, true]; }, /locked before it opened/);
  bad(withPet(2), (st) => { st.pet.slots[1] = { k: st.pet.slots[0].k, t: 1 }; }, /same passive twice/);
  bad(withPet(1), (st) => { st.pet.lock = [true]; }, /every pet slot is locked/);
});

test('Phase 3B systems: off = no 3B rule runs and Phase 3A runs keep their exact shape; on = used, no violations', () => {
  const P = loadProfile('optimizer');
  const used = new Set();
  // Phase 3A alone (3B is now part of 'approved'): no 3B rule runs and the run keeps its Phase 3A shape
  const r = runPlayer({ seed: 4, profile: P, days: 4, systems: systemsFor('optimizer', 'boosts,journal,board,shop,well'), onAction: (rule) => used.add(rule) });
  for (const k of ['actFestGive', 'actPetAdopt', 'actPetDig', 'actPetLevel', 'actPetLock', 'actPetReroll', 'actCommission', 'festState', 'digSt', 'pedTick', 'actPedBuy', 'actPedDone']) assert.ok(!used.has(k), k);
  assert.ok(!('petRerolls' in r.metrics) && !('pedBuys' in r.metrics) && !('pet' in r.time.activeMinByArea) && !('festival' in r.time.activeMinByArea) && !('peddler' in r.time.activeMinByArea));
  assert.deepStrictEqual(r.systems, ['board', 'boosts', 'journal', 'shop', 'well']);
  assert.deepStrictEqual(APPROVED.slice().sort(), ['board', 'boosts', 'comm', 'comp', 'drive', 'fest', 'fruit', 'gh', 'hall', 'hive', 'jewel', 'journal', 'mine', 'museum', 'nailAd', 'ped', 'pet', 'sheep', 'shop', 'sprk', 'study', 'wagon', 'well'], 'Phase 3A + 3B + 3C + 3D, the Grange Hall, the ad nail, the Harvest Drive and the research desk approved');
  const sys = systemsFor('optimizer', 'boosts,journal,board,shop,well,fest,pet,comm,ped');
  const a = runPlayer({ seed: 4, profile: P, days: 10, systems: sys });
  const b = runPlayer({ seed: 4, profile: P, days: 10, systems: sys });
  assert.strictEqual(JSON.stringify(a), JSON.stringify(b), 'deterministic');
  assert.deepStrictEqual(a.violations, []);
  assert.ok(a.metrics.petAdoptDay != null && a.metrics.petDigs > 0 && a.metrics.commissions > 0, JSON.stringify(a.metrics));
  assert.ok(a.metrics.commissions <= 10 && a.metrics.petDigs <= 10, 'one commission and one dig a day at most');
  assert.strictEqual(a.economy.unbooked, 0);
});

/* Pete parked mid-visit with three crops (as the browser cases set him up) */
const pete = (gold = 5000, ns = [0, 0, 0]) => {
  const s = at(12, { gold }), tn = s.now;
  s.st.ped = { t0: tn - 60000, t1: tn + 2400000, next: tn + 20000000, items: ['wheat', 'carrot', 'turnip'].map((k, i) => ({ k, n: ns[i] })) };
  return s;
};

test('Peddler: arrives on his timer from L10, sells whole bundles up to the cap, leaves when sold out or sent off', () => {
  const s0 = at(9); assert.strictEqual(s0.do('pedTick'), false); assert.ok(!s0.st.ped || !s0.st.ped.next, 'no timer before L10');
  const s = at(10);
  assert.strictEqual(s.do('pedTick'), false, 'first check only sets his first arrival');
  s.advance(91000);
  assert.strictEqual(s.do('pedTick'), true, 'arrives once his time has passed');
  const p = s.st.ped;
  assert.ok(p.items.length === 3 && p.t1 - p.t0 === s.api.PED_STAY && p.next - p.t1 >= s.api.PED_GAP[0] && p.next - p.t1 <= s.api.PED_GAP[1], JSON.stringify(p));
  const top = Object.keys(s.api.CROPS).filter((k) => s.api.CROPS[k].unlock <= 10).sort((x, y) => s.api.CROPS[y].unlock - s.api.CROPS[x].unlock)[0];
  assert.ok(!p.items.some((x) => x.k === top), 'never sells the top crop');

  refused(at(12), 'away', 'actPedBuy', 0, 10, 0);
  refused(pete(), 'bundle', 'actPedBuy', 0, 7, 0);
  refused(pete(), 'bundle', 'actPedBuy', 0, 50, 0);
  refused(pete(5), 'gold', 'actPedBuy', 0, 10, 0);
  refused(pete(5000, [95, 0, 0]), 'cap', 'actPedBuy', 0, 10, 0);

  const b = pete(), g = b.st.gold, c = b.api.pedCost('wheat', 50, 0.1);
  const r = b.do('actPedBuy', 0, 50, 0.1);
  assert.ok(r.ok && r.cost === c && b.st.gold === g - c && b.st.items.wheat === 50 && !r.left, JSON.stringify(r));
  assert.ok(c < b.api.pedCost('wheat', 10, 0) * 5, 'the 50 bundle is discounted');

  const o = pete(5000, [90, 95, 100]), gap = o.st.ped.next - o.st.ped.t1;
  const r2 = o.do('actPedBuy', 0, 10, 0);
  assert.ok(r2.ok && r2.left && o.st.ped.t1 === o.now && o.st.ped.next - o.st.ped.t1 === gap && !o.api.pedHere(), 'sold out: leaves now, gap kept');
  refused(o, 'away', 'actPedBuy', 1, 10, 0);

  const d = pete();
  assert.ok(d.do('actPedDone').ok && !d.api.pedHere());
  refused(d, 'away', 'actPedDone');
});

test('invariants catch Pete selling past his cap', () => {
  const s = pete(); s.strict = false; s.st.ped.items[0].n = 120;
  assert.ok(s.check().some((x) => x.id === 'phase3b-limits' && /cap/.test(x.msg)));
});

test('Peddler system: buys only what an order or Hazel lacks, books the gold, no violations, deterministic', () => {
  const P = loadProfile('optimizer');
  const sys = systemsFor('optimizer', 'boosts,journal,board,shop,well,fest,pet,comm,ped');
  const a = runPlayer({ seed: 3, profile: P, days: 10, systems: sys });
  const b = runPlayer({ seed: 3, profile: P, days: 10, systems: sys });
  assert.strictEqual(JSON.stringify(a), JSON.stringify(b), 'deterministic');
  assert.deepStrictEqual(a.violations, []);
  assert.ok(a.metrics.pedVisits > 0 && a.metrics.pedBuys > 0 && a.time.activeMinByArea.peddler > 0, JSON.stringify(a.metrics));
  assert.strictEqual(a.economy.unbooked, 0);
  assert.ok(a.economy.spent['Produce Peddler'] > 0);
});
