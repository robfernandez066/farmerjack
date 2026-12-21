# AGENTS.md — FarmerJack

Instructions for anyone (person or AI agent) changing this repository. Rob set these as permanent rules on Dec 20, 2026.

## The repository

- `src/` holds the game's source. `index.html` is generated from it by `python3 build.py`, and `main` is the live
  GitHub Pages build. Never hand-edit `index.html`. Never push to `main` or deploy without Rob's go-ahead.
- `sim/` is the headless gameplay simulator (Node, no Phaser). It runs the game's own code from `src/js`.
  Its README explains everything below in detail.

## Simulator maintenance (required for every gameplay or economy change)

The simulator only stays trustworthy if it moves together with the game. Any change to gameplay, rewards, costs,
timers, unlocks, chances or progression must include the following, in the same PR where it applies.

1. **One source of truth.** Gameplay rules live in `src/js/04b_rules.js` as `act*` functions, with the tables in
   `src/js/00_config.js`, `03_state.js` and `04_systems.js`. Scenes and the simulator call the same functions.
   - Never copy a formula, cost or table into `sim/`, profiles, targets or tests. Read it from the game.
   - New player actions that change state go into `04b_rules.js`: check, pay, roll, reward, then return
     `{ok, ...}` or `{ok:false, why}`. A refused call changes nothing. No drawing, sound, popups or `save()` there.
   - Gameplay randomness uses `grand()`, never `Math.random()`. `Math.random()` is for cosmetic effects only.
2. **Simulator compatibility.**
   - A new or changed rule gets a ledger entry (`sim/lib/ledger.js`) that checks what it may change, read from
     the game's tables. Single-use rewards must prove they cannot be collected twice.
   - New state gets invariants (`sim/lib/invariants.js`). Day rollovers that touch state on a refused action are
     listed in `DAILY_ROLLOVER`, with the reason.
   - Moving code out of a scene follows the capture-first process: add browser cases to `sim/browser/cases.js`,
     capture them on the game BEFORE the move (`npm run browser:capture -- <cases>`), move the code, then
     `npm run browser:check` must say SAME and the headless parity test must pass.
   - If the simulated player should use a new system, add it as an optional, per-profile setting
     (`sim/config/systems/` or a new optional profile decision) that is off for the historical configuration.
     Do not assume every profile uses every system equally often or equally well.
   - Saves must keep loading. Existing saves never lose progress; new fields are created lazily or by
     `loadState` migration, and `npm run browser:saves-roundtrip` passes.
3. **Regression validation.** Before review, from `sim/`:
   - `npm test` (unit, golden traces, parity, invariants, refusals) passes. Golden traces change only when the
     change is meant to change them, and the PR says why.
   - `npm run browser:check` reports SAME for every case the change does not mean to change.
   - The historical configuration still reproduces its results: run the standard batch with the new feature off
     and compare it with the previous report (`node tools/legacy-check.js OLD.json NEW.json`). Any baseline
     value that moved must be explained.
   - Results are deterministic: the same seeds give the same results hash for any worker count.
   - **Two baselines.** `--systems none` is the permanent historical baseline: it must always reproduce the
     pre-Phase 3A player. Every later phase also compares against the systems Rob has already approved:
     run `--systems approved` (the list in `sim/lib/systems.js` `APPROVED`) as the before and
     `--systems approved,<new>` as the after, and report the new system alone too. Add a system to `APPROVED`
     only after Rob approves its phase.
4. **Balance comparison.** For an economy or progression change, run the standard batch (`npm run batch:standard`,
   completed-tutorial start) before and after, on the same seeds and profiles, and attach the comparison
   (`node tools/compare.js BEFORE.json AFTER.json`). Report gold, XP, planks and nails by source, milestone
   timing (active and calendar), shortages and deadlocks.
5. **No silent rebalancing.** Profiles describe players, never game rules. Do not change costs, rewards, timers or
   profile values to make a target pass. Balance changes need Rob's explicit approval, and the PR lists every
   value that changed.

## Working rules

- Work on a branch and open a PR. Phases of simulator work stop for Rob's review before the next phase starts.
- Keep player-facing text short; follow Rob's UI rules in the project notes.
- Never commit secrets, `index.html` rebuilt from a work branch, or generated `sim/out/` files.
