'use strict';
const { Simulation } = require('../lib/sim');
const POST_TUT = require('../fixtures/saves/post-tutorial.json');
const postTut = (o = {}) => new Simulation({ seed: 1, start: POST_TUT.start, save: POST_TUT.save, ...o });
module.exports = { postTut, POST_TUT };
