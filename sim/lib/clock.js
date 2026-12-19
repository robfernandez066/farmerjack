'use strict';
/* Virtual time. The game reads time through now() = Date.now() + st.toff, and stores growth, production and
   stamina as absolute timestamps, so moving this clock forward is exactly what "time passed" means to the game.
   The simulator never touches st.toff (that is the in-game dev time skip); it moves Date.now itself. */

class VirtualClock {
  constructor(startMs) {
    if (!Number.isFinite(startMs)) throw new Error('VirtualClock needs a start time in ms');
    this.t = startMs;
  }
  now() { return this.t; }
  advance(ms) {
    if (!(ms >= 0)) throw new Error(`VirtualClock.advance: time cannot go backwards (${ms})`);
    this.t += ms;
    return this.t;
  }
  advanceTo(ms) {
    if (ms < this.t) throw new Error(`VirtualClock.advanceTo: ${ms} is before now (${this.t})`);
    this.t = ms;
    return this.t;
  }
}

/* A Date class for the sandbox: `new Date()` and `Date.now()` read the virtual clock; every other use
   (new Date(ms), Intl formatting, getHours...) behaves like the real Date. */
function sandboxDate(clock) {
  const RealDate = Date;
  class SimDate extends RealDate {
    constructor(...args) {
      if (args.length === 0) super(clock.t);
      else super(...args);
    }
    static now() { return clock.t; }
  }
  return SimDate;
}

module.exports = { VirtualClock, sandboxDate };
