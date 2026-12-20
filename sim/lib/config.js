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

const STATS = ['median', 'share', 'total'];
function loadTargets(file = path.join(DIR, 'targets.json')) {
  const t = JSON.parse(fs.readFileSync(file, 'utf8'));
  const errs = [];
  if (t.version !== 2) errs.push('targets.version must be 2');
  const groups = [['allProfiles', t.allProfiles], ...Object.entries(t.profiles || {})];
  for (const [g, grp] of groups) {
    if (!grp || !Array.isArray(grp.targets)) { errs.push(`targets ${g} needs a targets list`); continue; }
    for (const m of grp.targets) {
      if (!m.id || !m.metric || !m.source) errs.push(`target ${JSON.stringify(m)} (${g}) needs id, metric and source`);
      if (!STATS.includes(m.stat)) errs.push(`target ${m.id} (${g}): stat must be one of ${STATS.join(', ')}`);
      if (m.min == null && m.max == null) errs.push(`target ${m.id} (${g}) needs min or max`);
      if (m.stat === 'share' && !(m.minShare > 0 && m.minShare <= 1)) errs.push(`target ${m.id} (${g}): share needs minShare 0..1`);
    }
  }
  scanForRules(t, 'targets', errs);
  if (errs.length) throw new Error(errs.join('\n'));
  return t;
}

/* Targets that apply to one profile: the shared ones plus the profile's own. */
function targetsFor(t, profileId) {
  const own = (t.profiles || {})[profileId];
  return { status: own ? own.status : 'none', note: own ? own.note : null, targets: [...t.allProfiles.targets, ...(own ? own.targets : [])] };
}

/* Spending targets a profile can order (lib/player.js targets()). */
const SPEND_KINDS = ['mill', 'expansion', 'coop', 'barn', 'kitch', 'creamery', 'farmhouse', 'upgrades', 'tools'];

function loadProfile(id) {
  return checkProfile(JSON.parse(fs.readFileSync(path.join(DIR, 'profiles', `${id}.json`), 'utf8')), id);
}

/* Validates a profile object (a file, or a base profile with calibration overrides applied). */
function checkProfile(p, id = p.id) {
  const errs = [];
  for (const k of ['id', 'sessions', 'actionCost', 'decisions', 'skill']) if (!(k in p)) errs.push(`profile ${id} is missing ${k}`);
  const chances = (v) => Array.isArray(v) && v.length === 4 && v.every((x) => x >= 0 && x <= 1);
  const secs = (v) => Array.isArray(v) && v.length === 4 && v.every((x) => x > 0);
  if (p.skill) {
    if (!chances(p.skill.reelSuccessByRarity)) errs.push(`profile ${id}: skill.reelSuccessByRarity must be 4 chances 0..1 (common..legendary)`);
    if (!secs(p.skill.reelSecondsByRarity)) errs.push(`profile ${id}: skill.reelSecondsByRarity must be 4 positive seconds`);
    if (!(p.skill.knownFishSeconds > 0)) errs.push(`profile ${id}: skill.knownFishSeconds must be positive`);
  }
  if (!(p.decisions && p.decisions.mistakeRate >= 0 && p.decisions.mistakeRate <= 1)) errs.push(`profile ${id}: decisions.mistakeRate must be 0..1`);
  const d = p.decisions || {};
  for (const k of ['usesCoop', 'usesBarn', 'usesKitchen', 'usesCreamery', 'cooksForSale', 'claimsDailyGift', 'claimsQuests', 'claimsAchievements', 'buysNails', 'buysAxes', 'upgradesBuildings', 'upgradesTools', 'savesForMill', 'bakesBread', 'doesFishing', 'doesLumber']) if (typeof d[k] !== 'boolean') errs.push(`profile ${id}: decisions.${k} must be true or false`);
  if (!(d.upgradeWhenAffordableChance >= 0 && d.upgradeWhenAffordableChance <= 1)) errs.push(`profile ${id}: decisions.upgradeWhenAffordableChance must be 0..1`);
  if (!(d.goldBuffer >= 0)) errs.push(`profile ${id}: decisions.goldBuffer must be gold >= 0`);
  if (!(Array.isArray(d.toolOrder) && d.toolOrder.every((x) => typeof x === 'string'))) errs.push(`profile ${id}: decisions.toolOrder must be a list of tool ids`);
  if (!(Array.isArray(d.spendPriority) && d.spendPriority.every((x) => SPEND_KINDS.includes(x)))) errs.push(`profile ${id}: decisions.spendPriority must list only ${SPEND_KINDS.join(', ')}`);
  const ss = p.sessions || {};
  for (const k of ['tutorialMinutes', 'firstSessionMinutes', 'perDay', 'minutesEach', 'maxWaitSeconds']) if (!(ss[k] >= 0)) errs.push(`profile ${id}: sessions.${k} must be a number >= 0`);
  if (ss.firstSessionMinutes < ss.tutorialMinutes) errs.push(`profile ${id}: the first session must be at least as long as the tutorial`);
  for (const k of ['tapSeconds', 'dragPerPlotSeconds', 'menuOpenSeconds', 'menuReadSeconds', 'screenChangeSeconds', 'fishingCastSeconds', 'treeFellSeconds', 'adWatchSeconds']) if (!(p.actionCost && p.actionCost[k] >= 0)) errs.push(`profile ${id}: actionCost.${k} must be seconds >= 0`);
  const ac = p.actionCost || {};
  if ('dragGestureSeconds' in ac && !(ac.dragGestureSeconds >= 0)) errs.push(`profile ${id}: actionCost.dragGestureSeconds must be seconds >= 0`);
  if ('stockForOrders' in d && typeof d.stockForOrders !== 'boolean') errs.push(`profile ${id}: decisions.stockForOrders must be true or false`);
  for (const k of ['stockDefault', 'stockMultiplier']) if (k in d && !(d[k] >= 0)) errs.push(`profile ${id}: decisions.${k} must be >= 0`);
  if ('binOnlyToBuy' in d && typeof d.binOnlyToBuy !== 'boolean') errs.push(`profile ${id}: decisions.binOnlyToBuy must be true or false`);
  if ('cashFloor' in d && !(d.cashFloor >= 0)) errs.push(`profile ${id}: decisions.cashFloor must be gold >= 0`);
  if ('keepForOrders' in d && !(d.keepForOrders >= 0)) errs.push(`profile ${id}: decisions.keepForOrders must be a count >= 0`);
  if ('declineOrderWaitSeconds' in d && !(d.declineOrderWaitSeconds >= 0)) errs.push(`profile ${id}: decisions.declineOrderWaitSeconds must be seconds >= 0`);
  if ('plotsPerGesture' in ac && !(ac.plotsPerGesture >= 1)) errs.push(`profile ${id}: actionCost.plotsPerGesture must be >= 1`);
  scanForRules(p, `profile ${id}`, errs);
  if (errs.length) throw new Error(errs.join('\n'));
  return p;
}

function listProfiles() { return fs.readdirSync(path.join(DIR, 'profiles')).filter((f) => f.endsWith('.json')).map((f) => f.slice(0, -5)).sort(); }

/* The rule-word scan, for other settings files (config/systems). */
const scanSettings = (obj, where, out) => scanForRules(obj, where, out);

module.exports = { loadTargets, targetsFor, loadProfile, checkProfile, listProfiles, scanSettings };
