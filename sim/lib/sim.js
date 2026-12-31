'use strict';
/* One simulation run: an isolated copy of the game's rules + its own clock, seeded RNG streams and log.
   Many Simulation objects can live in one process without affecting each other. */
const { VirtualClock } = require('./clock');
const { createStreams } = require('./rng');
const { loadGame } = require('./loader');
const inv = require('./invariants');

const DEFAULT_START = '2027-03-01T13:00:00Z'; // 8am Eastern, a Monday
const DAY = 86400000, HOUR = 3600000, MIN = 60000;

let tzSet = null;
function fixTimezone(tz) {
  /* The game shows day/night from the device's local hour, so results depend on the timezone.
     Pin it for reproducible runs (one timezone per process). */
  if (tzSet && tzSet !== tz) throw new Error(`Simulation: timezone already pinned to ${tzSet} in this process (asked for ${tz})`);
  if (!tzSet) { process.env.TZ = tz; tzSet = tz; }
}

/* JSON.parse(JSON.stringify(v)) without the string in between (speed: the snapshot before every step was the largest
   cost of a run). Same result: non-finite numbers -> null, -0 -> 0, undefined/functions dropped from objects and null in
   arrays, own enumerable keys in the same order, toJSON honoured. test/sim.test.js compares it with the JSON round trip. */
const hasOwn = Object.prototype.hasOwnProperty;
function jsonClone(v) {
  if (v === null) return null;
  const t = typeof v;
  if (t === 'number') return Number.isFinite(v) ? (v === 0 ? 0 : v) : null;
  if (t === 'string' || t === 'boolean') return v;
  if (t !== 'object') return undefined;
  if (typeof v.toJSON === 'function') return JSON.parse(JSON.stringify(v));
  if (Array.isArray(v)) { const n = v.length, o = new Array(n); for (let i = 0; i < n; i++) { const x = jsonClone(v[i]); o[i] = x === undefined ? null : x; } return o; }
  const o = {};
  for (const k in v) { if (!hasOwn.call(v, k)) continue; const x = jsonClone(v[k]); if (x !== undefined) o[k] = x; }
  return o;
}

class Simulation {
  /**
   * @param {object}  [o]
   * @param {number|string} [o.seed=1]    seed for every random roll in this run
   * @param {number|string} [o.start]     virtual start time (ms or ISO string)
   * @param {object|string} [o.save]      start from this save (the JSON the game keeps in localStorage) instead of a new farm
   * @param {boolean} [o.strict=false]    throw on the first invariant violation
   * @param {string}  [o.tz]              timezone for local-hour rules (default America/New_York)
   * @param {string[]} [o.files]          override which src/js files load
   * @param {object}  [o.packs]           after-launch content to switch on (lib/loader.js); default none
   * @param {string}  [o.build]           'dev' (default) or 'public': the game as players get it, without ads and purchases
   */
  constructor(o = {}) {
    fixTimezone(o.tz || 'America/New_York');
    this.seed = o.seed ?? 1;
    this.strict = !!o.strict;
    const start = o.start ?? DEFAULT_START;
    this.clock = new VirtualClock(typeof start === 'string' ? Date.parse(start) : start);
    this.t0 = this.clock.now();
    this.rng = createStreams(this.seed);
    this.log = [];       // UI/sound/timer calls made by the rules (from the stand-ins)
    this.events = [];    // simulator events: actions, time steps, violations
    this.violations = [];
    this._loadOpts = { files: o.files, build: o.build, packs: o.packs };
    this.game = loadGame({ clock: this.clock, rng: this.rng, log: this.log, ...this._loadOpts });
    this.api = this.game.api;
    if (o.save) this.game.storage.setItem(this.api.KEY, typeof o.save === 'string' ? o.save : JSON.stringify(o.save));
    this.G = this.api.G;
    this.G.st = this.api.loadState();
    this.api.planDecor(); // the farm's natural trees/rocks; the game builds this at boot from a fixed seed
    this._checkState('start');
  }

  get st() { return this.G.st; }
  get now() { return this.clock.now(); }
  get elapsed() { return this.clock.now() - this.t0; }

  snapshot() { return jsonClone(this.st); }

  /* The exact string the game would write to localStorage. */
  exportSave() { return JSON.stringify(this.st); }

  /* Let virtual time pass with no player input, then run the game's own time-based catch-up rules
     (the same helpers the farm calls on its tick and the welcome-back recap uses). */
  advance(ms) {
    const prev = this.snapshot();
    this.clock.advance(ms);
    this.sync();
    this._step({ kind: 'time', ms }, prev);
    return this;
  }

  advanceTo(t) { return this.advance((typeof t === 'string' ? Date.parse(t) : t) - this.now); }

  /* Player time inside a session (seconds spent tapping, reading, walking between screens): moves the clock without a
     separate checked step. The game's catch-up runs at the start of the next action (do() syncs first), exactly as the
     farm's tick does; idle waits and the gaps between sessions still go through advance(), which checks that time
     passing alone takes nothing. */
  spendTime(ms) { if (ms > 0) this.clock.advance(ms); return this; }

  sync() {
    const a = this.api, st = this.st;
    a.fishSta(); a.lumEn();
    if (st.mine) a.mineEn();
    if (st.mill && st.mill.built) a.millSync();
    if (st.kitch && st.kitch.built) a.kitchSync();
    if (st.coop && st.coop.built) a.coopSync();
    if (st.barn && st.barn.built) a.barnSync();
    if (this._loadOpts.packs) a.sugarSync();
    /* Phase 3C: the farm's tick also fills beehives and starts a new hive's or fruit tree's clock (Farm.update: hiveSync, ftStage).
       Sprinklers are not run here: the player model calls actSprinkle after planting, so the ledger checks it. */
    if (st.deco && st.deco.length) { a.hiveSync(); for (const o of st.deco) { const d = a.decoOf(o.k); if (d && d.fruit) a.ftStage(o); } }
  }

  /**
   * Run one player action through the game's rules and check it.
   * fn(api, st) calls game functions; return false when the game refused the action.
   * Phase 1 adds the extracted act* functions; Phase 0 can use the pure helpers that already exist (pay, millAdd, ...).
   */
  act(label, fn) {
    const prev = this.snapshot();
    const result = fn(this.api, this.st);
    this._step({ kind: 'action', label, result }, prev);
    return result;
  }

  /**
   * Run one extracted gameplay rule (src/js/04b_rules.js) by name, exactly as the game's scenes call it, and check it,
   * including the per-rule ledger (lib/ledger.js). Returns the rule's own result ({ok:false, why} when refused).
   *   sim.do('actPlant', sim.st.plots[0], 'wheat')
   */
  do(rule, ...args) {
    const f = this.api[rule];
    if (typeof f !== 'function') throw new Error(`sim.do: the game has no rule ${rule}`);
    /* The farm runs these catch-up helpers on every tick, so in the game an action always starts from a synced state.
       Doing the same here keeps finished eggs/milk/jars/bread out of the action's own ledger entry. */
    this.sync();
    const prev = this.snapshot();
    const res = f(...args);
    const result = !(res && res.ok === false);
    this._step({ kind: 'action', label: rule, rule, args: JSON.parse(JSON.stringify(args.map((x) => (Object.prototype.toString.call(x) === '[object Set]' ? [] : x)))), res, result }, prev);
    return res;
  }

  /* Run every check now, outside a step. */
  check() { return this._checkState('check'); }

  /* Save compatibility: the saved string must load back unchanged in a fresh copy of the game.
     Saves taken during the tutorial (st.tut < 99) are skipped: loadState deliberately restarts or rewinds an
     unfinished tutorial (03_state.js loadState), so they are not expected to round-trip. Returns true, false or 'skipped'. */
  checkReload() {
    if (!(this.st.tut >= 99)) return 'skipped';
    const saved = this.exportSave();
    const fresh = new VirtualClock(this.now);
    const g = loadGame({ clock: fresh, rng: createStreams(`${this.seed}:reload`), log: [], ...this._loadOpts });
    g.storage.setItem(g.api.KEY, saved);
    const back = JSON.stringify(g.api.loadState());
    const ok = back === saved;
    if (!ok) this._violate([{ id: 'save-reload-stable', msg: `save changes when reloaded: ${inv.firstDiff(JSON.parse(saved), JSON.parse(back))}` }], 'reload');
    return ok;
  }

  _step(step, prev) {
    const ctx = { api: this.api, st: this.st, prev, step };
    const v = [...inv.runState(ctx), ...inv.runTransition(ctx)];
    this.events.push({ t: this.elapsed, ...step, gold: this.st.gold, xp: this.st.xp, level: this.st.level });
    if (v.length) this._violate(v, step.label || step.kind);
  }

  _checkState(where) {
    const v = inv.runState({ api: this.api, st: this.st });
    if (v.length) this._violate(v, where);
    return v;
  }

  _violate(list, where) {
    for (const x of list) {
      const rec = { t: this.elapsed, where, ...x };
      this.violations.push(rec);
      this.events.push({ t: this.elapsed, kind: 'violation', ...x });
      if (this.strict) throw new Error(`invariant ${x.id} broken at ${where}: ${x.msg}`);
    }
  }

  /* Short summary used by examples and the batch runner. */
  summary() {
    const st = this.st;
    return {
      seed: this.seed, days: +(this.elapsed / DAY).toFixed(3), level: st.level, xp: st.xp, gold: st.gold,
      rngDraws: { gameplay: this.rng.gameplay.draws, cosmetic: this.rng.cosmetic.draws },
      violations: this.violations.length,
    };
  }
}

module.exports = { jsonClone, Simulation, DEFAULT_START, DAY, HOUR, MIN };
