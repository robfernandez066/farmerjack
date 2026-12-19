'use strict';
/* Stand-ins for the parts of the game the headless rules call but that only draw or play sound
   (G.ui, G.farm, Snd). Any property chain is allowed and every call is recorded, so a rule that
   says "toast this" or "play that sound" is visible in the run log instead of crashing.
   Callbacks passed to them (e.g. G.ui.time.delayedCall(600, fn)) are NOT run: in the game they only do UI work.
   If a recorded call ever turns out to matter for gameplay, that is a coupling to fix in Phase 1. */

function makeSink(rootName, log) {
  const make = (path) => {
    const fn = function () {};
    return new Proxy(fn, {
      get(_t, prop) {
        if (prop === Symbol.toPrimitive) return () => `[sink ${path}]`;
        if (prop === 'then' || typeof prop === 'symbol') return undefined; // not a promise / iterable
        if (prop === 'toJSON') return () => `[sink ${path}]`;
        return make(`${path}.${String(prop)}`);
      },
      set() { return true; },
      apply(_t, _this, args) {
        log.push({ sink: path, args: args.map((a) => (typeof a === 'function' ? '[fn]' : a)) });
        return make(`${path}()`);
      },
    });
  };
  return make(rootName);
}

module.exports = { makeSink };
