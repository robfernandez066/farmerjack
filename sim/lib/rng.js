'use strict';
/* Seeded randomness for the simulator.
   Each run gets independent named streams derived from one seed, so cosmetic effects can never shift gameplay rolls:
   - gameplay: every roll that decides an outcome (drops, odds, orders, rerolls)
   - cosmetic: particles, idle animations, anything that only changes how things look
   Phase 0: the game has no separate gameplay RNG yet, so the loader routes Math.random to the gameplay stream
   (the rule files loaded headless are gameplay code). Phase 1 adds a gameplay RNG hook in the game; then
   Math.random becomes the cosmetic stream. See README "Randomness". */

// xmur3: string -> 32-bit seed generator
function xmur3(str) {
  let h = 1779033703 ^ str.length;
  for (let i = 0; i < str.length; i++) {
    h = Math.imul(h ^ str.charCodeAt(i), 3432918353);
    h = (h << 13) | (h >>> 19);
  }
  return function () {
    h = Math.imul(h ^ (h >>> 16), 2246822507);
    h = Math.imul(h ^ (h >>> 13), 3266489909);
    return (h ^= h >>> 16) >>> 0;
  };
}

// sfc32: small fast counter PRNG, 128-bit state, good statistical quality, fully reproducible
function sfc32(a, b, c, d) {
  return function () {
    a >>>= 0; b >>>= 0; c >>>= 0; d >>>= 0;
    let t = (a + b) | 0;
    a = b ^ (b >>> 9);
    b = (c + (c << 3)) | 0;
    c = (c << 21) | (c >>> 11);
    d = (d + 1) | 0;
    t = (t + d) | 0;
    c = (c + t) | 0;
    return (t >>> 0) / 4294967296;
  };
}

class Stream {
  constructor(seed, name) {
    const s = xmur3(`${seed}:${name}`);
    this.name = name;
    this.draws = 0;
    this._next = sfc32(s(), s(), s(), s());
    for (let i = 0; i < 12; i++) this._next(); // warm up
    this.random = () => { this.draws++; return this._next(); };
  }
}

function createStreams(seed) {
  return { gameplay: new Stream(seed, 'gameplay'), cosmetic: new Stream(seed, 'cosmetic') };
}

/* A Math object for the sandbox: every real Math function, with random() taken from the given stream. */
function sandboxMath(stream) {
  const m = Object.create(null);
  for (const k of Object.getOwnPropertyNames(Math)) m[k] = Math[k];
  m.random = stream.random;
  return m;
}

module.exports = { createStreams, sandboxMath, Stream };
