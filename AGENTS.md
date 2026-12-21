# AGENTS.md — FarmerJack

Instructions for anyone (person or AI agent) changing this repository. Rob set these as permanent rules on Dec 20, 2026,
and the development workflow below on Dec 21, 2026.

## The repository

- `src/` holds the game's source. `index.html` is generated from it by `python3 build.py`, and `main` is the live
  GitHub Pages build. Never hand-edit `index.html`. Never push to `main` or deploy without Rob's go-ahead,
  except bug fixes and new features that went through the steps in "Git and merging".
- `sim/` is the headless gameplay simulator (Node, no Phaser). It runs the game's own code from `src/js`.
  Its README explains everything below in detail.

## Parallel development

FarmerJack has two permanent workstreams, each in its own thread with its own developer:

- **Game development:** features, art, audio, UI and gameplay in `src/` (and its deploys).
- **Simulator development:** `sim/` and moving scene-only rules into the shared rules so the simulator can run them.

The simulator supports the game; it never holds game work up. Game features, art, UI and other changes go ahead
while simulator work continues in parallel.

- Each developer works on its own dedicated branch (`claude/<topic>-...`), never on the other's branch.
- **Shared files** are the gameplay rule files both workstreams touch: `src/js/00_config.js`, `03_state.js`,
  `04_systems.js`, `04b_rules.js`, `11b_playlog.js`, and any scene file a simulator phase is moving rules out of.
  Before changing a shared file, tell the coordinator (who keeps track of active work, dependencies and possible
  conflicts and tells the other developer). Keep such edits small and merge them promptly to limit conflicts.
- When both developers need to change the same gameplay system, agree the order through the coordinator first:
  usually the game change lands and the simulator follows it.
- Each developer reads what changed on `main` (`git log` of the other's merged PRs) when it syncs, so it knows
  about the other's relevant changes.

## Git and merging

- Developers manage their own branches, commits, pull requests, merges and syncing with `main`.
- Always sync with the latest `main` before starting new work: `git fetch origin main` and branch from it, or merge
  it into your branch.
- Every change reaches `main` through a PR. Nothing merges without Rob's approval, except new features and bug fixes
  as described next.
- **New features (Rob, Dec 21, 2026).** A feature Rob asked for goes coordinator review -> QA -> merge and deploy, with
  no separate approval from Rob: he tests it in the game once it is live. The QA Tester plays the PR's build before it
  merges. The developer fixes what QA finds, and QA checks the fix. Once QA has nothing left to fix, the PR counts as
  approved, and the developer merges and deploys it on the coordinator's go. This covers what Rob asked for: a design
  choice, price or balance change he did not ask for still goes to him first.
- **Bug fixes (Rob, Dec 21, 2026).** A PR that only fixes something broken, and does not change gameplay or balance,
  does not need Rob's approval. It still needs the coordinator's review and passing checks; then the developer merges
  and deploys it. If a fix would change gameplay, balance or a design decision, it goes to Rob as usual.
- **Coordinator review first.** When a PR is finished, the developer reports it to the coordinator, not to Rob. The
  coordinator reviews the diff against Rob's ask (and these rules) before anyone else sees it. The developer fixes anything
  the review finds, and only then does the PR go on: to QA for a new feature, to Rob for anything that needs his approval.
- Once a PR is approved, the developer merges it (Rob does not touch GitHub): merge the latest `main` into the
  branch, rerun the checks that apply to the change, then merge the PR. If syncing with `main` materially changes
  the approved implementation (not just a clean, unrelated merge), it needs another review before it merges.
- Resolve technical merge conflicts yourself. Escalate any conflict that involves a gameplay or design decision.
- Never overwrite, revert or discard another developer's work without Rob's approval. No force-pushes to shared
  branches or `main`.
- Never deploy unapproved changes (a bug fix counts as approved after the coordinator's review, a new feature after QA, see above).
  A simulator-only PR does not deploy; its rule changes ship with the game's next approved deploy.

## Simulator maintenance (required for every gameplay or economy change)

The simulator is a permanent part of FarmerJack's development infrastructure, and it only stays trustworthy if it
moves together with the game. Any change to gameplay, rewards, costs, timers, unlocks, chances or progression must
include the following, in the same PR where it applies.

- **Coverage list.** Gameplay systems the simulator does not cover yet are listed in `sim/README.md`
  ("Limitations"). A game PR that adds a system the simulator cannot run yet adds it to that list (and keeps its
  rules in shared code where practical); the simulator thread covers it later. That keeps game work unblocked.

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
   - **Batch validation tiers** (standard config: completed-tutorial start, 14 days, all three profiles):
     | Tier | Seeds per profile | When | Command |
     |---|---|---|---|
     | Smoke | 5 | during development, after each correction | `node tools/batch.js --config standard --seeds 5 ...` |
     | Regression | 20 | before a phase or PR goes to Rob for approval | `node tools/batch.js --config standard --seeds 20 ...` |
     | Full analysis | 100 | major milestones, significant economy changes, or when Rob asks | `npm run batch:standard` (no `--seeds`) |
     The tier changes only the batch size. Unit tests, browser parity checks, determinism checks and save
     compatibility checks are required at every review whatever the tier.
   - The historical configuration still reproduces its results: run the batch with the new feature off and
     compare it with a stored report on the same seeds (`node tools/legacy-check.js OLD.json NEW.json --subset`
     when the new run has fewer seeds). Any value that moved must be explained. Do not rerun historical
     full-scale comparisons that an earlier approved phase already covered.
   - Results are deterministic: the same seeds give the same results hash for any worker count.
   - **Two baselines.** `--systems none` is the historical player (no optional systems): with no gameplay change
     it must reproduce its last approved results exactly. Every later phase also compares against the systems Rob has already approved:
     run `--systems approved` (the list in `sim/lib/systems.js` `APPROVED`) as the before and
     `--systems approved,<new>` as the after, and report the new system alone too. Add a system to `APPROVED`
     only after Rob approves its phase.
   - **Historical results stay tied to their game version.** Each stored report records the game source it ran on,
     and it stays valid for that version: never delete or overwrite it. An intentional gameplay change that Rob
     approved sets a new baseline (`none` and `approved` rerun on the new game). The simulator does not have to
     reproduce outdated gameplay behaviour after such a change; the PR explains what moved and why.
4. **Balance comparison.** For an economy or progression change, run the standard batch at the tier that fits
   (regression for review; full analysis for a significant economy change) before and after, on the same seeds and profiles, and attach the comparison
   (`node tools/compare.js BEFORE.json AFTER.json`). Report gold, XP, planks and nails by source, milestone
   timing (active and calendar), shortages and deadlocks.
5. **Testing efficiency.**
   - Use the 5-seed smoke tier during development and the 20-seed regression tier for final validation.
     The 100-seed full analysis is only for significant economy changes, major milestones or a specific balance
     investigation. Never rerun multi-hour batches for minor changes or corrections.
   - Purely visual, audio or cosmetic changes (art, sounds, music, UI layout and text) need no economy batches,
     as long as they do not change gameplay behaviour. `npm test` (and the CI quick check) still applies when
     `src/js` changes.
   - Where possible, make the simulator faster without losing accuracy or determinism (same seeds must keep
     giving the same results hash).
6. **No silent rebalancing.** Profiles describe players, never game rules. Do not change costs, rewards, timers or
   profile values to make a target pass. Balance changes need Rob's explicit approval, and the PR lists every
   value that changed.

## Working rules

- Work on a branch and open a PR. Phases of simulator work stop for Rob's review before the next phase starts.
- Simulation findings are reported, never acted on silently. Separate **confirmed bugs**, **possible balance
  concerns** and **uncalibrated simulation findings** (results that depend on guessed player behaviour). Economy
  values and player profiles change only after Rob approves the evidence and recommendation.
- Avoid needless pauses, repeated testing and manual steps for Rob that a developer can safely do itself.
- Keep player-facing text short; follow Rob's UI rules in the project notes.
- Never commit secrets, `index.html` rebuilt from a work branch, or generated `sim/out/` files.
