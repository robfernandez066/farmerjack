'use strict';
/* Loads balance targets and player profiles. These are kept apart from the game's rules on purpose:
   targets say what we WANT, profiles say how a PLAYER behaves; neither may contain costs, rewards or timers. */
const fs = require('fs');
const path = require('path');
const DIR = path.join(__dirname, '..', 'config');

/* Words that would mean a game rule leaked into config. */
const RULE_KEYS = ['cost', 'price', 'sell', 'reward', 'xpFor', 'grow', 'odds', 'yield'];

function scanForRules(obj, where, out) {
  if (!obj || typeof obj !== 'object') return;
  for (const [k, v] of Object.entries(obj)) {
    if (RULE_KEYS.includes(k)) out.push(`${where}.${k} looks like a game rule; rules must come from src/js`);
    scanForRules(v, `${where}.${k}`, out);
  }
}

function loadTargets(file = path.join(DIR, 'targets.json')) {
  const t = JSON.parse(fs.readFileSync(file, 'utf8'));
  const errs = [];
  if (t.version !== 1) errs.push('targets.version must be 1');
  for (const m of t.milestones || []) {
    if (!m.id || !m.metric || !m.source) errs.push(`milestone ${JSON.stringify(m)} needs id, metric and source`);
    if (m.min == null && m.max == null) errs.push(`milestone ${m.id} needs min or max`);
  }
  scanForRules(t, 'targets', errs);
  if (errs.length) throw new Error(errs.join('\n'));
  return t;
}

function loadProfile(id) {
  const p = JSON.parse(fs.readFileSync(path.join(DIR, 'profiles', `${id}.json`), 'utf8'));
  const errs = [];
  for (const k of ['id', 'sessions', 'actionCost', 'decisions', 'skill']) if (!(k in p)) errs.push(`profile ${id} is missing ${k}`);
  const r = p.skill && p.skill.reelSuccessByRarity;
  if (!Array.isArray(r) || r.some((x) => !(x >= 0 && x <= 1))) errs.push(`profile ${id}: skill.reelSuccessByRarity must be chances 0..1`);
  if (!(p.decisions && p.decisions.mistakeRate >= 0 && p.decisions.mistakeRate <= 1)) errs.push(`profile ${id}: decisions.mistakeRate must be 0..1`);
  scanForRules(p, `profile ${id}`, errs);
  if (errs.length) throw new Error(errs.join('\n'));
  return p;
}

module.exports = { loadTargets, loadProfile };
