'use strict';
/* Phase 3A systems (Rob, Dec 20): Fish Monger boosts, journal claims, Town Board, town shop, wishing well.
   Phase 3B systems (Dec 21): festival giving (fest), the pet (pet: adopt, dig, level, lock, reroll), Mabel's commission
   (comm), the Produce Peddler (ped).
   Phase 3C systems (Dec 22), the Build-mode producers: sprinklers (sprk), compost bins (comp), beehives (hive), fruit
   trees (fruit), the greenhouse (gh), sheep and the Loom (sheep).
   Phase 3D systems (Dec 22): the Market Wagon (wagon), the mine and its picks (mine), the Jeweler (jewel), the Museum (museum).
   Dec 22: the Grange Hall (hall); the 8 parcels of new land (land); the daily ad nail at the Blacksmith (nailAd); Dec 23: the weekly Harvest Drive (drive), only with hall; the Museum's wings (wings), only with museum; Dec 25: the stocked farm pond (pond), tokens only; the paid nail pouch (pouch) is a payer's habit, see PAYER.
   Each is switched on separately, per batch, and each profile says how often and how well that kind of player uses
   it (config/systems/<profile>.json). The profile files themselves stay unchanged. No system listed = the historical
   player (Phase 2B / PR 7 behaviour, no extra random draws), kept for regression comparisons. */
const fs = require('fs');
const path = require('path');
const DIR = path.join(__dirname, '..', 'config', 'systems');

const SYSTEMS = ['boosts', 'journal', 'board', 'shop', 'well', 'fest', 'pet', 'comm', 'ped', 'sprk', 'comp', 'hive', 'fruit', 'gh', 'sheep',
  'wagon', 'mine', 'jewel', 'museum', 'nailAd', 'hall', 'land', 'drive', 'wings', 'study', 'pond'];
/* What only a paying player does (settings under `payer`). Never part of 'all' or 'approved': the baseline is a free player. */
const PAYER = ['pouch'];
/* Settings under `trial`: only in runs that name it, never part of 'all' or 'approved'. landmark: in the game since Dec 25; it joins SYSTEMS with the next approved baseline.
   travel: fishing in Willow River and Misty Lake once they open; without it the players never leave the Lily Pond, as in every baseline so far. */
const TRIAL = ['landmark', 'travel', 'pigs', 'field3', 'cannery', 'sugar'];
/* The last four are after-launch content that is not in the game (src/js/04d_packs.js): naming one switches its rules on and has the player use it.
   Batch option --packs switches rules on without anybody using them (a player who ignores the new content). */
const PACKS = ['pigs', 'field3', 'cannery', 'sugar'];
const BOOST_KEYS = ['green', 'lucky', 'friendly', 'quick'];
/* Baselines (Rob, Dec 20):
   - 'none' stays the historical regression baseline (Phase 2B / PR 7 player).
   - 'approved' = every system from phases Rob has approved. A later phase's impact report uses it as the baseline, so
     the report isolates only that phase's new systems: `approved` against `approved,<new ids>`.
   Add a phase's ids here when Rob gives its final approval. */
const APPROVED = ['boosts', 'journal', 'board', 'shop', 'well', 'fest', 'pet', 'comm', 'ped',
  'sprk', 'comp', 'hive', 'fruit', 'gh', 'sheep',
  'wagon', 'mine', 'jewel', 'museum', 'nailAd', 'hall', 'drive', 'study']; // Phase 3A (Rob, Dec 21 11am ET) + 3B (Rob, Dec 21 6pm ET) + 3C (Rob, Dec 22 8am ET) + 3D (Rob, Dec 22 11am ET)
  // + the Grange Hall (Rob, Dec 22 11am ET) and the daily free nail (Rob, Dec 22 7pm ET) + the weekly Harvest Drive (Rob, Dec 23 10am ET) + the research desk (Rob, Dec 24 5:49pm ET)

/* 'none' | 'all' | 'approved' | 'approved,<new ids>' | 'board,well' | ['board'] -> sorted list of system ids (unknown ids throw). */
function parseSystems(v) {
  if (v == null || v === 'none' || (Array.isArray(v) && !v.length)) return [];
  const raw = Array.isArray(v) ? v : String(v).split(',').map((x) => x.trim()).filter(Boolean);
  const list = raw.flatMap((x) => (x === 'all' ? SYSTEMS : x === 'approved' ? APPROVED : [x]));
  for (const k of list) if (![...SYSTEMS, ...PAYER, ...TRIAL].includes(k)) throw new Error(`unknown system ${k} (${[...SYSTEMS, ...PAYER, ...TRIAL].join(' | ')})`);
  return [...new Set(list)].sort();
}

function checkSystems(f, id) {
  const errs = [], S = f.systems || {};
  const p01 = (x) => typeof x === 'number' && x >= 0 && x <= 1;
  for (const k of SYSTEMS) {
    const c = S[k];
    if (!c) { errs.push(`systems ${id}: missing ${k}`); continue; }
    if (!p01(c.visitChance)) errs.push(`systems ${id}: ${k}.visitChance must be 0..1`);
  }
  const b = S.boosts || {};
  if (!(Array.isArray(b.order) && b.order.length && b.order.every((x) => BOOST_KEYS.includes(x)))) errs.push(`systems ${id}: boosts.order must list ${BOOST_KEYS.join(', ')}`);
  if (!(b.ranksPerVisit >= 1)) errs.push(`systems ${id}: boosts.ranksPerVisit must be >= 1`);
  if (!(b.tokenReserve >= 0)) errs.push(`systems ${id}: boosts.tokenReserve must be >= 0`);
  const bd = S.board || {};
  if (typeof bd.plansForRequest !== 'boolean') errs.push(`systems ${id}: board.plansForRequest must be true or false`);
  if (!(bd.minGive >= 1)) errs.push(`systems ${id}: board.minGive must be >= 1`);
  for (const k of ['sellsWanted', 'buysSeedDeals', 'buysBait']) if (typeof (S.shop || {})[k] !== 'boolean') errs.push(`systems ${id}: shop.${k} must be true or false`);
  const pt = S.pet || {};
  if (!['cat', 'dog'].includes(pt.kind)) errs.push(`systems ${id}: pet.kind must be cat or dog`);
  for (const k of ['adoptChance', 'digChance']) if (!p01(pt[k])) errs.push(`systems ${id}: pet.${k} must be 0..1`);
  for (const k of ['targetTier', 'lockTier']) if (!(Number.isInteger(pt[k]) && pt[k] >= 0 && pt[k] <= 9)) errs.push(`systems ${id}: pet.${k} must be a tier 0..9 (F..SSS+)`);
  if (!(Number.isInteger(pt.rerollsPerVisit) && pt.rerollsPerVisit >= 0)) errs.push(`systems ${id}: pet.rerollsPerVisit must be a whole number >= 0`);
  if (!(pt.goldReserve >= 0)) errs.push(`systems ${id}: pet.goldReserve must be >= 0`);
  if (typeof (S.comm || {}).plansFor !== 'boolean') errs.push(`systems ${id}: comm.plansFor must be true or false`);
  const pd = S.ped || {};
  if (!(pd.goldReserve >= 0)) errs.push(`systems ${id}: ped.goldReserve must be >= 0`);
  if (typeof pd.sendsOff !== 'boolean') errs.push(`systems ${id}: ped.sendsOff must be true or false`);
  /* Phase 3C */
  const nn = (k, ...fs_) => { for (const f_ of fs_) if (!(Number.isInteger((S[k] || {})[f_]) && S[k][f_] >= 0)) errs.push(`systems ${id}: ${k}.${f_} must be a whole number >= 0`); };
  const tf = (k, ...fs_) => { for (const f_ of fs_) if (typeof (S[k] || {})[f_] !== 'boolean') errs.push(`systems ${id}: ${k}.${f_} must be true or false`); };
  nn('sprk', 'max', 'minPlots', 'goldReserve');
  nn('comp', 'max', 'goldReserve', 'minPlots', 'minMinutesLeft');
  if (!p01((S.comp || {}).useChance)) errs.push(`systems ${id}: comp.useChance must be 0..1`);
  nn('hive', 'max', 'goldReserve'); tf('hive', 'flowers');
  nn('fruit', 'apple', 'peach', 'goldReserve');
  nn('gh', 'goldReserve', 'keepStock', 'orderWaitHours'); tf('gh', 'upgrades');
  nn('sheep', 'goldReserve', 'planksReserve'); tf('sheep', 'usesLoom', 'upgrades');
  /* Phase 3D */
  tf('wagon', 'plansFor', 'swaps');
  nn('mine', 'minEnergy', 'goldReserve'); tf('mine', 'buysPicks');
  if (!((S.mine || {}).rockSeconds >= 0)) errs.push(`systems ${id}: mine.rockSeconds must be >= 0`);
  nn('jewel', 'targetTier', 'rerollsPerVisit', 'goldReserve');
  if (!((S.jewel || {}).targetTier <= 9)) errs.push(`systems ${id}: jewel.targetTier must be a tier 0..9 (F..SSS+)`);
  if (!((S.nailAd || {}).adSeconds >= 0)) errs.push(`systems ${id}: nailAd.adSeconds must be >= 0`);
  if (!p01(((f.payer || {}).pouch || {}).visitChance)) errs.push(`systems ${id}: pouch.visitChance must be 0..1`);
  const h = S.hall || {};
  for (const k of ['visitChance', 'plotShare', 'minGiftShare']) if (!p01(h[k])) errs.push(`systems ${id}: hall.${k} must be 0..1`);
  for (const k of ['plansGoods', 'buildsForGoods']) if (typeof h[k] !== 'boolean') errs.push(`systems ${id}: hall.${k} must be true or false`);
  if (!(Number.isInteger(h.goldReserve) && h.goldReserve >= 0)) errs.push(`systems ${id}: hall.goldReserve must be a whole number >= 0`);
  nn('land', 'goldReserve');
  nn('study', 'goldReserve'); tf('study', 'savesFirst');
  { const y = S.study || {}; if (!['cheapest', 'row'].includes(y.pick)) errs.push(`systems ${id}: study.pick must be cheapest or row`); if (!(Array.isArray(y.order) && [...y.order].sort().join() === 'crops,harvest,orders')) errs.push(`systems ${id}: study.order must list crops, harvest, orders`); }
  nn('drive', 'goldReserve', 'extraPerWeek');
  { const t = (f.trial || {}).landmark || {}; if (!p01(t.visitChance)) errs.push(`systems ${id}: landmark.visitChance must be 0..1`); if (typeof t.early !== 'boolean') errs.push(`systems ${id}: landmark.early must be true or false`); if (!(Number.isInteger(t.goldReserve) && t.goldReserve >= 0)) errs.push(`systems ${id}: landmark.goldReserve must be a whole number >= 0`); }
  if (!p01(((f.trial || {}).travel || {}).visitChance)) errs.push(`systems ${id}: travel.visitChance must be 0..1`);
  for (const k of PACKS) {
    const c = (f.trial || {})[k] || {};
    for (const x of ['visitChance', ...(k === 'cannery' || k === 'sugar' ? ['plotShare'] : [])]) if (!p01(c[x])) errs.push(`systems ${id}: ${k}.${x} must be 0..1`);
    for (const x of ['saves', ...(k === 'field3' ? ['sprinkler'] : ['upgrades', 'cooks']), ...(k === 'pigs' ? ['feedAhead'] : [])]) if (typeof c[x] !== 'boolean') errs.push(`systems ${id}: ${k}.${x} must be true or false`);
    for (const x of ['goldReserve', ...(k === 'cannery' || k === 'sugar' ? ['batchesAhead'] : [])]) if (!(Number.isInteger(c[x]) && c[x] >= 0)) errs.push(`systems ${id}: ${k}.${x} must be a whole number >= 0`);
  }
  nn('pond', 'tokenReserve', 'kindsPerVisit', 'mountsPerVisit'); tf('pond', 'afterGear');
  require('./config').scanSettings(f, `systems ${id}`, errs);
  if (errs.length) throw new Error(errs.join('\n'));
  return f;
}

function loadSystems(profileId) {
  const file = path.join(DIR, `${profileId}.json`);
  if (!fs.existsSync(file)) throw new Error(`no systems file for profile ${profileId} (config/systems/${profileId}.json)`);
  return checkSystems(JSON.parse(fs.readFileSync(file, 'utf8')), profileId);
}

/* The settings runPlayer gets: only the enabled systems, with this profile's values. */
function systemsFor(profileId, enabled) {
  const ids = parseSystems(enabled);
  if (!ids.length) return {};
  const f = loadSystems(profileId);
  return Object.fromEntries(ids.map((k) => [k, f.systems[k] || f.payer[k] || f.trial[k]]));
}

module.exports = { SYSTEMS, PAYER, TRIAL, PACKS, APPROVED, parseSystems, loadSystems, systemsFor, checkSystems };
