'use strict';
/* Real purchases in the apps (src/js/03c_store.js) against a pretend Apple and a pretend Google: nobody pays for nothing, nobody gets a thing twice, and what is owned survives everything but a refund. */
const test = require('node:test');
const assert = require('node:assert');
const fs = require('fs');
const path = require('path');
const FILE = fs.readFileSync(path.join(__dirname, '..', '..', 'src', 'js', '03c_store.js'), 'utf8'), SRC = FILE.replace('ASK_MS=30000', 'ASK_MS=60'); // a short wait for an answer
assert.notStrictEqual(SRC, FILE);
const ID = 'com.everacre.game.';

/* one phone: its storage and its Apple account live on while the game is closed and opened (boot) */
function phone(google = false) {
  const ph = { waiting: [], disk: {}, bought: [], open: [], n: 100, saveOk: true, answer: null, online: true, farm: { nails: 0, tx: [] } };
  const paid = (sku) => { const t = { transactionId: String(++ph.n), productIdentifier: ID + sku }; ph.open.push(t); if (sku !== 'nails5') ph.bought.push(t); return t; };
  ph.paid = paid;
  ph.plugin = {
    addListener: (e, f) => { ph.event = f; },
    getProducts: async ({ productIdentifiers }) => { if (!ph.online) throw new Error('offline'); return { products: productIdentifiers.map((identifier) => ({ identifier, priceString: '4,99 €' })) }; },
    purchaseProduct: async (o) => { assert.strictEqual(o.autoAcknowledgePurchases, false); if (ph.answer) throw new Error(ph.answer); return paid(o.productIdentifier.slice(ID.length)); },
    getPurchases: async () => ({ purchases: ph.signedOut ? [] : ph.bought.slice() }),
    getUnfinishedTransactions: async () => ({ transactions: ph.open.slice() }),
    finishTransaction: async ({ transactionId }) => { ph.open = ph.open.filter((t) => t.transactionId !== transactionId); },
    restorePurchases: async () => { if (!ph.online) throw new Error('offline'); ph.signedOut = false; },
  };
  /* Google's ways, as the plugin's Android part passes them on (NativePurchasesPlugin.java): one list with a state, no refund date, one text for every failure with the reason in a code */
  if (google) {
    const now = (t) => ({ ...t, purchaseState: ph.waiting.includes(t) ? '2' : '1' }), held = () => [...new Set([...ph.bought, ...ph.open])];
    const refuse = (code, text = 'Purchase is not purchased') => { throw Object.assign(new Error(text), { code }); };
    Object.assign(ph.plugin, {
      purchaseProduct: async (o) => {
        assert.strictEqual(o.autoAcknowledgePurchases, false);
        if (held().some((t) => t.productIdentifier === o.productIdentifier)) refuse('ITEM_ALREADY_OWNED');
        if (ph.answer === 'PURCHASE_PENDING') { ph.waiting.push(paid(o.productIdentifier.slice(ID.length))); refuse('PURCHASE_PENDING', 'Purchase is pending'); }
        if (ph.answer) refuse(ph.answer);
        return now(paid(o.productIdentifier.slice(ID.length)));
      },
      getPurchases: async () => { if (!ph.online) refuse('QUERY_PURCHASES_FAILED', 'Failed to query purchases'); return { purchases: held().map(now) }; },
      getUnfinishedTransactions: async () => { if (!ph.online) refuse('QUERY_PURCHASES_FAILED', 'Failed to query purchases'); return { transactions: ph.open.filter((t) => !ph.waiting.includes(t)).map(now) }; },
      finishTransaction: async ({ transactionId }) => { const t = ph.open.find((x) => x.transactionId === transactionId); assert.ok(t && !ph.waiting.includes(t) && !t.productIdentifier.endsWith('nails5'), 'only a paid thing that lasts is acknowledged'); ph.open = ph.open.filter((x) => x !== t); },
      consumePurchase: async ({ purchaseToken }) => { if (ph.noConsume) refuse('NETWORK_ERROR', 'no'); const t = ph.open.find((x) => x.transactionId === purchaseToken); assert.ok(t && t.productIdentifier.endsWith('nails5'), 'only the pouch is used up'); ph.open = ph.open.filter((x) => x !== t); },
      restorePurchases: async () => assert.fail('does nothing useful on Android'),
    });
    /* the plugin's one connection: a call that starts while another waits ends that other one */
    let turn = 0; ph.clash = 0;
    for (const [k, f] of Object.entries(ph.plugin)) if (k !== 'addListener') ph.plugin[k] = async (o) => { const mine = ++turn; await new Promise((r) => setTimeout(r, 1)); if (mine !== turn) { ph.clash++; refuse('BILLING_SETUP_FAILED', 'closed'); } if (ph.hang === k) return new Promise(() => {}); return f(o); };
  }
  ph.boot = async ({ test: testStore = false, plugin = true } = {}) => {
    const localStorage = { getItem: (k) => (k in ph.disk ? ph.disk[k] : null), setItem: (k, v) => { if (!ph.saveOk) throw new Error('full'); ph.disk[k] = v; } };
    const window = { Capacitor: { getPlatform: () => (google ? 'android' : 'ios'), Plugins: plugin ? { NativePurchases: ph.plugin } : {} } };
    const PRODUCTS = { supporter: { own: ['adSkip', 'autoFish', 'autoChop', 'autoMine'] }, helpers3: { own: ['autoFish', 'autoChop', 'autoMine'] }, adSkip: {}, autoFish: {}, autoChop: {}, autoMine: {}, cottage: {}, nails: {} };
    const actPaidPouch = (tx) => { if (ph.farm.tx.includes(tx)) return { ok: false }; ph.farm.tx.push(tx); ph.farm.nails += 5; return { ok: true }; };
    const store = new Function('KEY', 'TEST_STORE', 'window', 'localStorage', 'PRODUCTS', 'G', 'actPaidPouch', 'save', 'document', `let appStore=null;${SRC};return appStore`)('farmerjack.public', testStore, window, localStorage, PRODUCTS, { st: {} }, actPaidPouch, () => ph.saveOk, { hidden: false, addEventListener: (e, f) => { ph.back = async () => { f(); await settle(); }; } });
    if (store) { store.begin(); await settle(); }
    return store;
  };
  return ph;
}
const settle = () => new Promise((r) => setTimeout(r, 40));

test('only an app with the plugin has the real store', async () => {
  assert.strictEqual(await phone().boot({ plugin: false }), null);
  assert.strictEqual(await phone().boot({ test: true }), null);
  assert.ok(await phone().boot());
});

test('a purchase is given, kept after a restart, and finished with Apple', async () => {
  const ph = phone(); let s = await ph.boot();
  assert.strictEqual(s.price('cottage'), '4,99 €');
  assert.ok(!s.has('cottage'));
  assert.strictEqual(await s.buy('cottage'), 'ok');
  assert.ok(s.has('cottage')); assert.strictEqual(ph.open.length, 0);
  s = await ph.boot(); assert.ok(s.has('cottage'));
});

test('a pack gives everything in it, and nothing else', async () => {
  const s = await phone().boot(); await s.buy('helpers3');
  assert.deepStrictEqual(['autoFish', 'autoChop', 'autoMine', 'adSkip', 'cottage'].map((k) => s.has(k)), [true, true, true, false, false]);
});

test('closed, waiting for a parent, or failed: nothing is given, and each is told apart', async () => {
  const ph = phone(), s = await ph.boot();
  for (const [msg, r] of [['User cancelled', 'cancel'], ['Transaction pending', 'wait'], ['no connection', 'fail']]) { ph.answer = msg; assert.strictEqual(await s.buy('adSkip'), r); assert.ok(!s.has('adSkip')); }
  ph.event(ph.paid('adskip')); await settle(); // the parent said yes later
  assert.ok(s.has('adSkip')); assert.strictEqual(ph.open.length, 0);
});

test('a nail pouch survives a closed app and a full phone, and is given once', async () => {
  const ph = phone(); let s = await ph.boot();
  ph.saveOk = false; assert.strictEqual(await s.buy('nails'), 'wait'); // paid, but the farm can not be stored
  assert.strictEqual(ph.open.length, 1);
  ph.farm = { nails: 0, tx: [] }; ph.saveOk = true; s = await ph.boot(); // the farm of before
  assert.strictEqual(ph.farm.nails, 5); assert.strictEqual(ph.open.length, 0);
  const t = ph.paid('nails5'); ph.event(t); ph.event(t); await settle();
  assert.strictEqual(ph.farm.nails, 10);
});

test('signing out or an empty answer takes nothing away; a refund does', async () => {
  const ph = phone(); let s = await ph.boot(); await s.buy('adSkip'); await s.buy('cottage');
  ph.signedOut = true; s = await ph.boot(); assert.ok(s.has('adSkip') && s.has('cottage'));
  ph.signedOut = false; ph.bought.find((t) => t.productIdentifier === ID + 'adskip').revocationDate = '2027-01-01T00:00:00Z';
  s = await ph.boot(); assert.ok(!s.has('adSkip') && s.has('cottage'));
});

test('restore: a new phone gets everything back; nothing to restore and no connection say so', async () => {
  const ph = phone(); let s = await ph.boot();
  assert.strictEqual(await s.restore(), 'none');
  await s.buy('supporter'); ph.disk = {}; ph.signedOut = true; s = await ph.boot(); assert.ok(!s.has('autoMine'));
  ph.online = false; assert.strictEqual(await s.restore(), 'fail');
  ph.online = true; assert.strictEqual(await s.restore(), 'ok'); assert.ok(s.has('autoMine') && s.has('adSkip'));
});

test('a receipt Apple could not verify gives nothing and takes nothing, at the start and on restore', async () => {
  const ph = phone(); await (await ph.boot()).buy('adSkip');
  const bad = { verificationError: 'invalid signature' };
  Object.assign(ph.paid('moonlitgarden'), bad); ph.bought.push({ transactionId: '1', productIdentifier: ID + 'adskip', revocationDate: '2027-01-01T00:00:00Z', ...bad });
  const s = await ph.boot(); assert.ok(!s.has('cottage') && s.has('adSkip'));
  await s.restore(); assert.ok(!s.has('cottage') && s.has('adSkip'));
  assert.strictEqual(ph.open.length, 1); // not finished either
});

test('a farm code that says a paid set is owned counts in the browser, not where Apple sells it', async () => {
  const state = fs.readFileSync(path.join(__dirname, '..', '..', 'src', 'js', '03_state.js'), 'utf8');
  const line = (name) => { const l = state.split('\n').find((x) => x.includes(name)); assert.ok(l, name); return l; };
  const setOwned = (appStore, own) => new Function('TEST_STORE', 'G', 'devSt', 'real', `${line('let appStore=null')}\n${line('const setOwned=')}\nappStore=real;return setOwned`)(false, { st: { shop: { own } } }, () => ({}), appStore);
  const ph = phone(), s = await ph.boot(), arch = { set: 'cottage' }, code = { cottage: true };
  assert.strictEqual(setOwned(null, code)(arch), true); assert.strictEqual(setOwned(null, {})(arch), false);
  assert.strictEqual(setOwned(s, code)(arch), false); assert.strictEqual(setOwned(s, code)({}), true);
  await s.buy('cottage'); assert.strictEqual(setOwned(s, {})(arch), true);
});

test('no connection: no price, so nothing can be bought until there is one', async () => {
  const ph = phone(); ph.online = false; const s = await ph.boot();
  assert.strictEqual(s.price('adSkip'), null);
  ph.online = true; assert.strictEqual(await s.load(), true); assert.ok(s.price('adSkip')); assert.strictEqual(await s.load(), false);
});

test('Google: bought, kept after a restart, acknowledged; closed and failed are told apart', async () => {
  const ph = phone(true); let s = await ph.boot();
  for (const [code, r] of [['USER_CANCELED', 'cancel'], ['BILLING_UNAVAILABLE', 'fail'], ['NETWORK_ERROR', 'fail']]) { ph.answer = code; assert.strictEqual(await s.buy('adSkip'), r); assert.ok(!s.has('adSkip')); }
  ph.answer = null; assert.strictEqual(await s.buy('adSkip'), 'ok'); assert.strictEqual(ph.open.length, 0);
  s = await ph.boot(); assert.ok(s.has('adSkip')); assert.strictEqual(await s.buy('adSkip'), 'ok'); // Google sells it only once
});

test('Google: a purchase that still has to be paid gives nothing until it is paid', async () => {
  const ph = phone(true); let s = await ph.boot(); ph.answer = 'PURCHASE_PENDING';
  for (const id of ['cottage', 'nails']) assert.strictEqual(await s.buy(id), 'wait');
  ph.answer = null; s = await ph.boot(); await ph.back(); assert.strictEqual(await s.restore(), 'none');
  assert.ok(!s.has('cottage')); assert.strictEqual(ph.farm.nails, 0); assert.strictEqual(ph.open.length, 2);
  assert.strictEqual(await s.buy('cottage'), 'wait'); assert.strictEqual(await s.buy('nails'), 'wait');
  ph.event({ ...ph.waiting[0], purchaseState: '2' }); await settle(); assert.ok(!s.has('cottage'));
  const [garden] = ph.waiting.splice(0, 1); ph.event({ ...garden, purchaseState: '1' }); await settle(); // paid while playing
  assert.ok(s.has('cottage'));
  ph.waiting = []; await ph.boot(); assert.strictEqual(ph.farm.nails, 5); // paid while the game was closed
  assert.strictEqual(ph.open.length, 0);
});

test('Google: a refund takes the thing away on the next look; no answer takes nothing', async () => {
  const ph = phone(true); let s = await ph.boot(); await s.buy('adSkip'); await s.buy('cottage');
  ph.online = false; await ph.back(); s = await ph.boot(); assert.ok(s.has('adSkip') && s.has('cottage')); assert.strictEqual(await s.restore(), 'fail');
  ph.online = true; ph.bought = ph.bought.filter((t) => !t.productIdentifier.endsWith('adskip')); await ph.back();
  assert.ok(!s.has('adSkip') && s.has('cottage'));
  s = await ph.boot(); assert.ok(!s.has('adSkip') && s.has('cottage'));
});

test('Google: the nail pouch can be bought again, and is given once per payment', async () => {
  const ph = phone(true); let s = await ph.boot();
  for (const n of [5, 10]) { assert.strictEqual(await s.buy('nails'), 'ok'); assert.strictEqual(ph.farm.nails, n); }
  ph.noConsume = true; assert.strictEqual(await s.buy('nails'), 'ok'); assert.strictEqual(ph.farm.nails, 15); // given, but Google did not hear of it
  s = await ph.boot(); await ph.back(); assert.strictEqual(ph.farm.nails, 15);
  ph.noConsume = false; assert.strictEqual(await s.buy('nails'), 'fail'); assert.strictEqual(ph.farm.nails, 15); // no money taken, nothing given
  assert.strictEqual(await s.buy('nails'), 'ok'); assert.strictEqual(ph.farm.nails, 20);
  ph.saveOk = false; assert.strictEqual(await s.buy('nails'), 'wait'); ph.farm = { nails: 20, tx: [] }; ph.saveOk = true; // paid, but the phone was full
  assert.strictEqual(await s.buy('nails'), 'ok'); assert.strictEqual(ph.farm.nails, 25); assert.strictEqual(ph.open.length, 0);
});

test('Google: one question at a time, also when the player comes back while buying', async () => {
  const ph = phone(true), s = await ph.boot(); assert.ok(s.price('nails')); s.load();
  const r = s.buy('cottage'); ph.back(); s.restore(); ph.event({ ...ph.paid('adskip'), purchaseState: '1' });
  assert.strictEqual(await r, 'ok'); await settle(); await settle();
  assert.ok(s.has('cottage') && s.has('adSkip')); assert.strictEqual(ph.clash, 0); assert.strictEqual(ph.open.length, 0);
});

test('Google: a question that is never answered does not hold up a purchase', async () => {
  const ph = phone(true); ph.hang = 'getUnfinishedTransactions'; const s = await ph.boot();
  assert.strictEqual(await s.buy('adSkip'), 'ok'); assert.ok(s.has('adSkip'));
});

test('Google: already owned, and only half of the answers arrive: given and said so', async () => {
  const ph = phone(true), s = await ph.boot(); ph.paid('moonlitgarden'); ph.hang = 'getPurchases';
  assert.strictEqual(await s.buy('cottage'), 'ok'); assert.ok(s.has('cottage'));
});

test('Google: a new phone gets everything back', async () => {
  const ph = phone(true); await (await ph.boot()).buy('supporter'); ph.disk = {};
  const s = await ph.boot(); assert.ok(s.has('autoMine') && s.has('adSkip')); assert.strictEqual(await s.restore(), 'ok');
});

test('a store that breaks in any way never stops the game or shows an error', async () => {
  const lost = []; const note = (e) => lost.push(e); process.on('unhandledRejection', note);
  for (const google of [false, true]) for (const broken of [() => { throw new Error('at once'); }, async () => { throw new Error('later'); }, async () => undefined, () => new Promise(() => {})]) {
    const ph = phone(google); for (const k of Object.keys(ph.plugin)) ph.plugin[k] = broken;
    const s = await ph.boot(); await settle(); assert.ok(!s.has('adSkip')); assert.strictEqual(s.price('adSkip'), null);
  }
  process.off('unhandledRejection', note); assert.deepStrictEqual(lost, []);
});

test('every product that is sold has an Apple id', () => {
  const { Simulation } = require('../lib/sim');
  const sku = new Function(`const KEY='',TEST_STORE=true,window={};let appStore=null;${SRC};return PAID_SKU`)();
  assert.deepStrictEqual(Object.keys(sku).sort(), Object.keys(new Simulation({ seed: 1, start: '2027-03-03T17:00:00Z' }).api.PRODUCTS).sort());
  assert.strictEqual(new Set(Object.values(sku)).size, Object.keys(sku).length);
});
