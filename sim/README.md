# FarmerJack simulator (`sim/`)

Headless gameplay simulation and balance testing for FarmerJack. It runs the **game's own rules** straight from `../src/js` in Node, with no Phaser and no browser, on a virtual clock and seeded randomness. Nothing in here ships with the game: `build.py` only bundles `src/`, and nothing in `src/` refers to `sim/`.

**Status: Phase 2A (batch simulation, player profiles, calibration logger, CI).** Phase 2A adds a player model that plans for orders and Hazel, three player profiles, a deterministic batch runner with target reports, an opt-in playtest logger for calibration and GitHub Actions checks (see "Phase 2A"). **Phase 1 (core actions extracted):** Phase 0 built the loader, virtual clock, seeded randomness, invariants and fixtures. Phase 1 moved the rule half of the core player actions out of the scenes into `src/js/04b_rules.js` (planting, watering, harvesting, level-ups, villager orders, shipping bin, land, building placement, Mill bread, Hazel, fishing, woods), which the game and the simulator now both call, and split gameplay randomness from cosmetic randomness in the game. Still scene-only: see "Limitations".

## Quick start

Needs Node 18+ (tested on 22). No `npm install` for the Node part.

```sh
cd sim
npm test                 # loader, determinism, invariants, ledger, rules, browser parity, golden traces, player, batch determinism (~10 s)
npm run fixtures:check   # compare current rules with the committed golden traces
npm run progression      # 10 seeded players x 3 days from the post-tutorial save, every action via the game's rules
npm run example          # Phase 0 example: 20 seeded runs of a 7-day check-in week, report in sim/out/
npm run batch:smoke      # Phase 2A: 4 seeds x 3 profiles x 7 days, report in sim/out/smoke.{md,json} (~20 s on 4 cores)
npm run batch:standard   # 100 seeds x 3 profiles x 14 days (~15-20 min on 4 cores)
npm run batch -- --config smoke --workers 2 --seeds 10 --days 5 --profiles engaged-casual   # any mix
npm run calibrate -- path/to/farmerjack-playlog.json                                   # read a playtest log
```

Browser tools (drive the real game in headless Chromium) need Playwright and a static server on the repo root:

```sh
python3 -m http.server 8765          # from the repo root, in another terminal
cd sim
npm run browser:smoke                # the most important paths played with finger taps in the real game (about 2 minutes, also on every pull request; needs no server)
npm run browser:saves                # re-make fixtures/saves/post-tutorial.json with the game's own code
npm run browser:capture              # re-capture fixtures/actions/*.json (only before a refactor!)
npm run browser:check                # compare the live game against fixtures/actions (refactor gate)
npm run browser:saves-roundtrip      # headless saves after 3 days of play load in the real game unchanged, and back
npm run browser:tutorial-resume      # closes and reopens the game at every moment of the tutorial and plays each one to the end
npm run browser:save-recovery        # damaged, missing and newer saves, a full device, farm codes, copies, a second window, a changed clock
npm run browser:saves-roundtrip-3a   # saves with Phase 3A progress (boosts, journal claims, half-done board, shop buys/sales, today's wish) load both ways, repeats stay refused, next day rolls over the same
npm run browser:saves-roundtrip-3d   # the same for Phase 3D progress (wagon, mine, pick, jewelry, Museum)
npm run browser:saves-roundtrip-landmarks   # saves at every stage of a town landmark (offered, collecting, building, ready, done) load both ways, go on the same, and are the same ten days later
npm run browser:saves-roundtrip-3c   # saves with Phase 3C progress (hive, fruit tree, compost, greenhouse beds, sheep, Loom) load both ways and pay the same, once
npm run browser:play-existing        # plays an existing save through the real scenes (farm, order, Mill, real fishing, woods)
npm run browser:playlog              # the opt-in playtest log: off by default, records, exports (uses the disk index.html: run build.py)
```

**Always the current code:** the browser tools never trust the `index.html` on disk. They ask `build.py` (`bundle()`, the function the build itself uses) for the page built from the current `src/` and serve that, so a stale `index.html` cannot make a run pass. Each run prints the source hash it tested and whether the disk `index.html` is up to date; captures store that hash. `FJ_USE_DISK_INDEX=1` tests the disk file instead and refuses to run if it differs from `src/` (ignoring the deploy's `FJ_BUILD` stamp, which is why plain `python3 build.py --check` reports a deployed `index.html` as different). If no server answers, the tools stop with the command to start one.

Playwright is preinstalled in the Claude cloud container. Elsewhere: `npm i -D playwright && npx playwright install chromium` inside `sim/`. `FJ_URL` overrides the game URL.

## Layout

| Path | What it is |
| --- | --- |
| `lib/loader.js` | Loads `src/js` files into an isolated Node `vm` sandbox, the way `build.py` joins them, and exposes their top-level names as `api` |
| `lib/clock.js` | `VirtualClock` + a sandbox `Date` that reads it |
| `lib/rng.js` | Seeded named streams (`gameplay`, `cosmetic`) and the sandbox `Math` |
| `lib/sink.js` | Recording stand-ins for `G.ui`, `G.farm`, `Snd`, `Phaser` |
| `lib/sim.js` | `Simulation`: one run (game copy + clock + RNG + checks + event log) |
| `lib/invariants.js` | State and transition checks |
| `lib/ledger.js` | Per-rule ledger: what each `act*` rule may move, read from the game's tables |
| `lib/parity.js` | Replays a browser capture case through the shared rules in Node and compares |
| `lib/traces.js`, `tools/fixtures.js` | Golden traces of the pure rules and the check/update tool |
| `lib/config.js`, `config/` | Balance targets and player profiles (kept apart from game rules) |
| `browser/` | Real-game harness, save export, action captures; `browser/cases.js` lists every case and its Node twin |
| `fixtures/saves/` | Saves produced by the real game |
| `fixtures/golden/` | Golden traces (Node) |
| `fixtures/actions/` | Action captures (browser), the Phase 1 refactor baseline |
| `lib/player.js` | Phase 2A player model: one seeded person playing from the post-tutorial save with a profile |
| `lib/batch.js`, `tools/batch.js` | Batch runner (worker threads), statistics, target checks, provenance, reports |
| `config/batches/` | Batch configs (`smoke`, `standard`) |
| `tools/calibrate.js` | Summarizes a playtest log exported from the game |
| `examples/` | Example runs |
| `test/` | `node:test` suites |

## Using it

```js
const { Simulation, HOUR } = require('./lib/sim');
const save = require('./fixtures/saves/post-tutorial.json');

const sim = new Simulation({ seed: 42, start: save.start, save: save.save });
sim.api.CROPS.wheat.grow;               // any game table or function, read live from src/js
sim.do('actPlant', sim.st.plots[0], 'wheat'); // an extracted rule (04b_rules.js) by name, checked incl. its ledger
sim.act('bake', (api) => api.millAdd()); // any other game function as a player action, then checked
sim.advance(8 * HOUR);                   // time passes; the game's catch-up rules run; checks run
sim.violations;                          // [] when every invariant held
sim.exportSave();                        // exactly what the game would store
sim.checkReload();                       // save loads back unchanged in a fresh game copy
```

`new Simulation()` without `save` starts a brand-new farm (mid-tutorial). Options: `seed`, `start` (ms or ISO), `save` (object or JSON string), `strict` (throw on first violation), `tz` (default `America/New_York`).

## Validation tiers

Batches come in three sizes (standard config, completed-tutorial start, 14 days, all profiles):

- **Smoke**, 5 seeds per profile, during development: `node tools/batch.js --config standard --seeds 5 --systems ...`
- **Regression**, 20 seeds per profile, before a phase is returned for approval: `--seeds 20`.
- **Full analysis**, 100 seeds per profile, for major milestones, significant economy changes, or when Rob asks: `npm run batch:standard`.

Unit tests (`npm test`), browser parity (`npm run browser:check`), determinism (same results hash for any `--workers`) and save compatibility (`browser:saves-roundtrip`, `browser:saves-roundtrip-3a`) are required at every review whatever the tier. Compare smaller runs with a stored full report using `node tools/legacy-check.js OLD.json NEW.json --subset`. New phases compare against the approved systems (`--systems approved`), not against a fresh full historical rerun.

## How it stays accurate

- **One source of rules.** Tables and functions come from `src/js` at load time. The simulator must never copy a formula, cost, reward or table. Code in `sim/` may only decide *what a player does*, *when*, and *what to measure*.
- **Exports are discovered, not listed.** The loader finds top-level declarations in the loaded files and keeps the ones that really exist, so new game functions appear in `api` automatically. If core names disappear or the `{ }` wrapper changes, it fails loudly.
- **Files loaded:** `00_config`, `01_art` (farm layout data only), `03_state`, `03b_save`, `04_systems`, `04b_rules`. Scene files (`05`+) need Phaser.
- **Same functions in both.** The scenes call the `act*` rules and only animate the result; the simulator calls the same rules. `test/parity.test.js` proves it case by case against the real game (below).
- **UI and sound calls** made by rules go to recording stand-ins (`sim.log`), never run.

## Time

The game reads time through `now() = Date.now() + st.toff` and stores growth, production and stamina as absolute timestamps. The sandbox `Date.now()` is the virtual clock, so `advance()` is exactly "time passed" to the game. The simulator never touches `st.toff` (that is the in-game dev time skip). The process timezone is pinned (default Eastern) because day/night uses the device's local hour; daily resets already use Eastern Time in the game.

## Randomness

Each run has named streams derived from its seed: `gameplay` and `cosmetic`. Drawing from one never moves the other (tested).

- **In the game (Phase 1):** every gameplay roll in `00_config`, `03_state`, `04_systems` and `04b_rules` calls `grand()`, which draws from `G.rng`, the game's own sfc32 generator (seeded once per launch from `crypto`). Visual randomness (particles, wobble, idle animals, coin paths) stays on `Math.random`. So an animation can never move a gameplay outcome, in the game or here.
- **In the simulator:** `G.rng` is the run's `gameplay` stream and the sandbox `Math.random` is its `cosmetic` stream. The loader refuses to start if the game has no `grand()`.
- **Browser captures** use two modes. `{const: x}` (0.001, 0.5, 0.999) returns x to both gameplay and game-code `Math.random` during the action, which also works on the pre-Phase-1 game; Phaser internals keep a seeded stream because they need unique texture keys. `{seq: [...]}` scripts only `G.rng`, value by value, for outcomes one constant cannot reach (a rare but not legendary fish, bait upgrades, a pet material without a chest, most logs plus a plank); a sequence that runs short fails the case. When booting with a seed, the harness also seeds `crypto.getRandomValues`, so the game's own `G.rng` starts the same every run. Cases whose action advances a daily quest start from a pinned quest board (`BOARD` in `browser/cases.js`), because the board the game rolls at boot now comes from `G.rng` and so differs between the old and new game.
- Gameplay rolls still inside scenes are listed under "Limitations".

## Invariants

Checked at the start, after every `act()` and after every `advance()`. All limits are read from the game (`RODS[rod].max`, `EN_MAX`, `MEN_MAX`, `xpFor`, `*_UNLOCK`, `EXPANSIONS[i].lvl`, `ACH`, `jTier`).

| Id | Rule |
| --- | --- |
| `gold-nonneg` | Gold is a whole number, never negative |
| `inventory-nonneg` | Gold, items, seeds, fish, logs, planks, nails, tokens, building outputs, pet materials: real numbers only (strings like `"5"`, `null`, booleans and objects are rejected), never negative, fractional or NaN |
| `stamina-cap` | Fishing stamina, woods energy, mine energy within 0..max (since Dec 23 two times the old maximum, `STORE` in 00_config.js) |
| `level-matches-xp` | Level never ahead of XP |
| `unlock-gates` | Mill, Coop, Barn, Kitchen, expansions, fishing, woods, mine, Blacksmith never used before their unlock level |
| `tackle-box` | Tackle Box looks are known ones, and only owned ones are worn, each in its own slot |
| `mounted-fish` | Mounted fish, placed or waiting, are only of kinds that were caught, and never a negative count |
| `pond-fish` | The stocked pond holds only fish that were caught; the player's picks are stocked, listed once and at most `POND_MAX` |
| `claims-within-earned` | Achievement and fish journal rewards never claimed beyond what was earned |
| `valid-save` | Save version 2, plain JSON, no NaN/Infinity |
| `nail-cap` | Gold nails bought today never pass the Blacksmith's daily cap |
| `pouch-cap` | Paid nail pouches bought in one week (from Monday midnight ET) never pass the cap of 2; the rule itself refuses them until the day's forged nails are bought (`sim/test/nail-offers.test.js`) |
| `free-placement` | No two plots, buildings or pieces on one tile, nothing planted under a sprinkler, one road piece per tile (road may lie under anything but the pond), sane counts of put-away plots, and no more old-price pieces listed (`oldPaid`) than stand on the farm |
| `hall` | Grange Hall rooms finished in order, nothing given beyond what the open room takes, building only once it has everything |
| `landmarks` | Town landmarks done in order, one at a time, each exactly one piece (placed or stored), nothing given beyond the price fixed at the start, building only once it has everything |
| `drive` | Harvest Drive only with the hall whole, every tier at most once a week, token counts whole and never negative |
| `museum-wings` | Museum wings: only known slots of open wings, each once, and a keepsake only from a full wing |
| `last-recipe` | The recipe the Book remembers for Make again (`last`) is one that building can make |
| `ribbon-book` | Blue Ribbon Book prizes only from level 24 and only known ones; the building levels it remembers (`bTop`) stay within their tables |
| `land` | Every parcel owned is a known one, once each, corners only after a neighbour, and nothing stands on land that is not owned |
| `plots-kept` | Plots on the farm + put away only change by the land bought |
| `xp-level-monotonic` | XP and level never go down |
| `no-duplicate-rewards` | Claimed quests, quest chest, achievement tiers, journal tiers, daily gift never become claimable again |
| `passive-time-takes-nothing` | Time alone never removes gold, XP or items, never changes level |
| `failed-action-is-noop` | A refused action changes no gameplay field (no partial purchase). Metadata the game rewrites on its own is allowed: today only `seen`, the last-seen heartbeat `12_boot.js` saves every 5 s (`METADATA_PATHS` in `lib/invariants.js`). Browser captures of `*-refused` cases are held to the same rule |
| `spend-within-means` | An action never spends more gold, planks or nails than the player had |
| `action-ledger` | For every rule run with `sim.do`: the exact gold, items, seeds, XP, fish, tokens, stamina, energy, logs, planks and nails it moved match its table entry (`EXPANSIONS`, `RODS`, `AXES`, `FISH`, `CROPS`, `GOODS`, `bItem`, `binPrice`, `FR_GIFTS`...), and single-use sources (the order, Hazel's request, the Mill tray, the missed fish) are used up, so a reward cannot be collected twice (`lib/ledger.js`) |
| `save-reload-stable` | `checkReload()`: an exported save loads back unchanged (skipped mid-tutorial, where `loadState` restarts the tutorial by design) |

Refused actions may also change: lazy initialisation (an empty map or list created on first read, like `fish.jc`), and a daily rollover (`shop.day`, `fish.day`, `lum.day` with their own counters, stamped when a panel first opens on a new ET day). Both are listed in `lib/invariants.js`.

**Action lifecycle (enforced by the rules, Phase 1 review):** a catch or a lost fish needs the bite `actCast` hooked and uses it up; a chest needs a catch that rolled one and opens once; a tree falls only after its chops; land is bought in order and at its level; each building is bought once, at its level; locked crops can't be planted or bought; the 2x-gold ad needs `AD_ORDER_MUL` and an ad left today. The bite and pending chests live in `G.pend`, which is not saved (like the scene fields they mirror). `test/lifecycle.test.js` plays the invalid sequences and requires a refusal with no state change.

**Limits:** `spend-within-means` and `no-duplicate-rewards` are generic net checks (one step, flag based). Phase 1 added `action-ledger` for the extracted rules, which catches overcharges within the player's means, wrong-resource payments and rewards paid twice from orders, Hazel and the Mill. Actions still in scene code (see Limitations) only get the generic checks.

Add one: append to `STATE` or `TRANSITION` in `lib/invariants.js`, add a test in `test/invariants.test.js` that breaks it on purpose.

## Regression baseline (before Phase 1 refactoring)

Two layers, both committed:

1. **Golden traces** (`fixtures/golden/`, Node, ~0.3 s): seeded runs of the existing pure rules: XP table and unlock levels, fish rolls per rod, tree rolls per axe, mine rolls per pick, 35 days of calendar/weather/festivals/quests/Hazel requests, offline stamina refill, Mill/Coop/Kitchen production, welcome-back recap, `pay()` purchases, old-save migration; since Phase 1 also `rules-farm-day` and `rules-fish-woods`, seeded sequences through the extracted `act*` rules. `npm run fixtures:check` must stay clean through refactors. A deliberate balance change shows up here: run `npm run fixtures:update` and commit the reviewed diff with the change.
2. **Action captures** (`fixtures/actions/`, browser): the scene-embedded actions run in the real game from the game-made post-tutorial save, recording every save field each one changes, at three constant random values. Captured today: plant, plant with seed auto-buy, water, harvest, golden harvest with level-up, buy expansion, refused expansion.

**Phase 1 baseline:** 41 cases (re-captured with the pinned starting state after the Phase 1 review; the old Mill panel case was removed with that panel) across farming, orders, level-ups, bin, land, Mill, Hazel, fishing and woods, captured on the unchanged game (src `73ece50fe4f8`). Six more `seq` cases were captured on the refactored game (they need `G.rng`).

**Pinned starting state** (`pinStart` in `browser/cases.js`, used by capture and parity alike): from the quest unlock level every case starts from a fixed daily quest board, and the shop, fishing and woods day stamps are set to the capture's day. So quest progress, claims, the quest chest and the ad counters (`shop.ads`, `shop.spd`, `smith.bought`, `adUsed`) are compared exactly. The only fields parity skips are listed in `UI_ONLY` in `lib/parity.js` (last-seen time, hint/guide flags, the achievement red-dot map) plus lazily created empty maps and the HUD creating the quest board on the level-up that unlocks it.

Workflow per system: (a) add cases to `browser/cases.js` and capture **before** touching code; (b) move the rule half into `04b_rules.js`; (c) `npm run browser:check` must report SAME for every case; (d) give the case a `node` twin in `browser/cases.js`: `test/parity.test.js` rebuilds the same starting state headless, runs the twin under the same roll and requires the same save changes as the real game (fields only the UI writes are listed with reasons in `lib/parity.js`); (e) cover the rule in `test/rules.test.js` with the ledger on.

## Targets and profiles

- `config/targets.json` (version 2): what we want, each with its source. `allProfiles` targets apply to every profile (zero deadlocks, zero invalid states); `profiles.engaged-casual` holds Rob's provisional pacing targets (Dec 19). Idle checker and optimizer have no pacing targets: their results are reported separately. Never read when playing.
- `config/profiles/*.json`: how a player behaves: session calendar, the assumed tutorial length, real seconds per action and menu, mistake rate, how far ahead they plant, whether they save for the Mill, bake, fish, chop, fishing skill by rarity (success chance and seconds per attempt), bonus ads. All three are **uncalibrated** (`"calibrated": false`) until a playtest replaces the guesses.
- `lib/config.js` rejects keys that look like game rules (`cost`, `price`, `reward`, `grow`...) in either file and checks every profile field.

## Phase 2A

**Player model (`lib/player.js`).** `runPlayer({seed, profile, days})` plays a calendar of sessions (first session at 8:00 ET including the assumed tutorial, then check-ins across the active hours, some skipped) from the post-tutorial save. Every change goes through the game's rules via `Simulation#do`, so the ledger and invariants check every step. Each pass of a session: harvest, hand in the order / Hazel's request when everything is there (the optimizer watches the 2x bonus ad), decline orders for goods it cannot make, plant, water, sell, build, bake, fish, chop. When nothing is left to do it waits for the next crop if that is within the profile's `maxWaitSeconds`, else ends the session early.

**Order-aware resources.** Before planting or selling the player works out what the open order and Hazel's request still need (bread becomes wheat for the Mill), keeps those items out of the bin, plants the shortfall first (minus what is already growing) and sells only the surplus. Filler crops: best gold per minute that ripens within `plantHorizonMinutes`; `mistakeRate` picks a random crop instead.

**Hazel.** `carpTick` is checked every pass; the run records when her first request appears and when it is handed in (`hazelWaitHours`, wall hours between the two), and later daily requests are planned the same way.

**Fishing.** The reel minigame is not played but modelled as a chance: a cast costs `fishingCastSeconds` (waiting for a bite), then every fish is reeled in by hand (Rob, Dec 23; only a player who bought auto-fishing has a species already caught land by itself, in `knownFishSeconds`, the game's `fishLands`): it lands with `reelSuccessByRarity[r]` after `reelSecondsByRarity[r]`, else it is missed (`actFishMiss`). Since Phase 2A the rules also refuse a second cast while a line is in the water (`actCast` -> `busy`) and reeling in early goes through `actCancelCast`.

**Milestones and deadlocks.** Per run: tutorial (assumed), fishing unlocked (L4), Hazel's first request, Mill built, Hazel wait, Blacksmith (L12) day, L19 day, every level, active minutes. Active minutes include the profile's tutorial minutes. Deadlock = nothing in the ground, no seeds, nothing to sell and too little gold for a seed (hard), or two played days in a row with no XP and no gold (soft). Invalid states = invariant violations, including a save that does not reload unchanged.

**Batch runner.** `tools/batch.js` deals the (profile, seed) jobs to worker threads; every run is a pure function of (seed, profile, days) with its own seeded streams (the player's own choices use a third stream, `${seed}:player:${profile}`), and results are sorted by profile and seed before any statistic. So the report and its `resultsHash` are identical for any worker count or finishing order (`test/batch.test.js` checks 1 vs 3 workers and reversed order). Runs that never reach a milestone are never dropped: they count as later than every value in medians and shares, and their seeds are listed per milestone and per target. Each report records the game source hash (per file and combined, `src/js`), the simulator hash, the git commit and whether `src/`/`sim/` had uncommitted changes, the full batch config, every profile's parameters, the targets file and the seed list. Wall time and worker count sit apart in `runtime`, outside the hash. Exit code 1 on invalid states, deadlocks or save reload failures; missed pacing targets only fail with `--strict` (they are provisional).

**Not modelled in 2A** (added in Phase 2B below): building upgrades, coop/barn/kitchen goods, quests and achievement claims, tool upgrades.

## Phase 2B

**Rules extracted** (`src/js/04b_rules.js`, same capture -> extract -> browser regression -> headless parity -> ledger -> lifecycle process as Phase 1): production (`actFeedCoop`, `actFeedBarn`, `actBake`, `actCook` with the Jam Kitchen menu filter `kitchShown`, `actWsMake`/`actWsCollect` for the Creamery and Loom, `actCollectEggs`, `actCollectMilk`, `actCollectKitchen`), Build-mode decor (`actPlaceDeco`, `autoSpot`), building upgrades (`actUpgrade`), farmhouse tiers (`actUpgradeHome`), the Blacksmith (`actBuyNail`, `actUpgradeTool`), claims (`actClaimQuest`, `actClaimQuestChest`, `actClaimAch`, `actClaimAllAch`, `actClaimLogin`). The scene buttons call them. 30 new browser cases (`browser/cases.js`), each with a headless twin; `test/lifecycle2b.test.js` checks out-of-order and repeated calls are refused.

**The player uses them.** Each pass: farm, Hazel's request if it is complete (before the animals and the Mill take its wheat; Rob, Dec 23), production (collect, feed hens/cows, bake, cook/make what the order and Hazel need, then surplus for sale when `cooksForSale`), orders and Hazel, claims (daily gift, quests + chest, achievements), sell, spend, fish, chop. Planning expands needs down to crops (bread, eggs and milk become wheat; recipes become their ingredients) and keeps feed back from the bin. Spending follows `decisions.spendPriority` (Mill, land, coop, barn, Creamery, Jam Kitchen, farmhouse tiers, building upgrades, tools); the player saves gold for the first target it cannot afford, trades logs for planks, and buys Blacksmith nails for gold when nails are all that blocks it (`buysNails`, 6/day game cap; all three profiles since Dec 23). Upgrades and tools are bought with `upgradeWhenAffordableChance` per pass once affordable. Systems a profile does not use (`usesKitchen: false`, ...) are never touched.

**Session budget and timing.** An action starts only if the session still has its seconds (else it is refused with `why: 'time'` and the session ends). Steps that finish something already started (the reel after a cast, a falling tree, a level-up) always complete; the time they run past the budget is reported as `sessionOverrunMaxSec`. The first action inside a menu pays `menuOpenSeconds` once per pass. Player time moves the game clock at once (`Simulation#spendTime`); the game's catch-up runs at the start of the next rule (`do()` syncs first), and idle waits still go through the checked `advance()`.

**New measurements** (per run and summarised per profile): active minutes AND calendar hours to the Mill, Blacksmith and L19; days to coop, barn, Jam Kitchen, Creamery, first building and tool upgrade, farmhouse tier 2; gold earned by source and spent by sink (`unbooked` must be 0: every gold change is booked); active minutes by activity; per purchase, when it unlocked, became affordable and was bought; which resource (gold, planks, nails) blocked the next purchase, in active minutes and sessions.

**Deadlocks vs safety.** *Detected deadlocks* are runs that actually got stuck (hard: nothing to plant, sell or make, no gold for a seed and no daily gift; soft: two played days with no XP and no gold). *Safety probes* (`lib/safety.js`, in the standard batch) start the engaged-casual player from broke farms (no gold, seeds, goods, planks or nails) at L2, L4, L7, L12 and L19 and report whether it recovers and through which income sources. Probes are evidence for the states they cover, not a proof that the game can never deadlock.

**Refused actions change nothing** (Rob's Phase 2B review). The rules enforce the same unlocks as the scenes: decor needs the finished tutorial and the item's own unlock level (the Creamery is L11), upgrades only exist for the Mill, Coop, Barn, Jam Kitchen and the Loom/Creamery/Greenhouse (any other placed decor is refused), the Loom/Creamery make and collect only on workshops, quest claims need today's board (opening the board is its own rule, `actOpenQuests`; a claim on a stale board is refused as `stale` instead of rolling a new one), the Blacksmith's daily reset happens with a purchase, achievement claims wait for the tutorial. `test/refusals.test.js` checks Rob's two repros, every refusal reason of every Phase 2B rule (the whole save must be byte-identical afterwards) and a seeded random sweep of all Phase 2B rules over random farms.

**Bankrupt farm below L4.** `node tools/bankrupt.js --runs 5000` plays random and adversarial (sell everything, buy land and seeds whenever possible) players from the real post-tutorial save through the rules until L4 and looks for the safety probe's broke state. None was reached in about 3 million actions: below L4 every gold sink returns something plantable (seeds; land comes with wheat seeds for each new plot), every crop sells for more than its seed and nothing removes seeds or crops without paying. If the state were reached anyway (an old save, a future change), the game has no recovery for it below L4: no daily gift and no fishing until L4, quests from L3 need crops, achievements pay only for finished tiers; only Start over (or Dev mode) gets out. `test/bankrupt.test.js` keeps the argument and a short search in CI.

**Comparing reports.** `node tools/compare.js <baseline.json> <new.json> --out DIR --name NAME` refuses reports with different seeds, horizon or profiles, lists every profile parameter that was added/changed/removed, and puts each shared milestone and target side by side with its change.

**Still not modelled** (after 2B; Phase 3A adds the Fish Monger boosts, journal claims, Town Board, town shop and wishing well): mine, festivals, pet, greenhouse, Loom/sheep, beehives, fruit trees, friendship gifts and recipes learned from them, the Produce Peddler and wagon. Orders for goods the player cannot make are declined.

**Do not change the economy from these numbers** until the profiles are calibrated (Rob, Dec 19).

## Phase 3A: Fish Monger boosts, journal, Town Board, town shop, wishing well

Approved by Rob on Dec 20 as the first step of the coverage plan (plan doc: https://claude.ai/artifact/U8X8Vup8Gn8Z1f9ppA3Nin).

**Shared rules** (`src/js/04b_rules.js`, moved from `FishUI.buyBoost`, the journal's Claim button and `TownUI.openBoard` / `openMarket` / `wish`, behaviour unchanged):
`actBuyBoost(k)`, `actClaimJournal(k)`, `actBoardGive()`, `actTownBuy(id)`, `actTownSell()`, `actWish()`, plus `townOpen()`.
They don't know where the board, shop or well stand; since Dec 22 those stand on the farm and the Town scene, its restoration projects, cafe and daily hello are gone.
The wishing fountain's build is still in its panel (`09_town.js`).
The well now rolls on `grand()` instead of `Math.random()`. The chances are the same (tested over 4,000 seeded wishes).
Browser cases `monger-*`, `journal-claim` and `town-*` were captured on the game before the move. `browser:check` and the parity test compare them.

**Per-profile settings** (`config/systems/<profile>.json`): how often (`visitChance` per session) and how well each kind of player uses each system.
- Boost order and ranks per visit.
- Whether the player plants for a board request (`plansForRequest`) or only gives spare stock.
- Which shop offers they buy, and whether they sell the wanted item.

The profile files themselves are unchanged. All values are uncalibrated guesses. The Idle Checker doesn't fish (`doesFishing: false`), so boosts and the journal never apply to it.

**Switching systems on:** `node tools/batch.js --config standard --systems none|all|approved|boosts,journal,board,shop,well` (`all` and `approved` can be mixed into a list, e.g. `approved,<new id>`). The default is `none`: the historical player, with no extra time, rules or random draws. The report records the systems and their settings.

Runs now also book XP, planks and nails by the rule that moved them (`resources`, and `xpEarned` / `planksEarned` / `nailsEarned` in metrics). This changes results hashes even with no system on. `tools/legacy-check.js` proves the historical runs are otherwise identical: every value a previous report recorded must be unchanged.

**Baselines:** `none` stays the historical baseline forever (legacy-check against the PR 7 report). Later phases compare against the systems Rob already approved: `--systems approved` (the `APPROVED` list in `lib/systems.js`) as the before, `--systems approved,<new>` as the after. A system joins `APPROVED` only after its phase is approved. Since Dec 24 `APPROVED` holds Phase 3A, 3B, 3C and 3D, the daily ad nail, the Grange Hall, the weekly Harvest Drive and the research desk (`boosts, journal, board, shop, well, fest, pet, comm, ped, sprk, comp, hive, fruit, gh, sheep, wagon, mine, jewel, museum, nailAd, hall, drive, study`). Runs stored as `approved` before that have no research (without the last one), before Dec 23 no drive either (without the last two), and before Dec 22 evening no ad nail and no hall either (without the last four). The baseline Phase 3D was measured against is without the last eight; Phase 3C's is without the last fourteen. After any change to this list, rerun every `browser:saves-roundtrip*`.

**Impact report:** `node tools/systems-impact.js none.json boosts.json ... all.json` compares the historical player with each system alone and all together, on the same seeds. It covers milestones, gold, XP, planks, nails, shortages, and planks/nails/XP/gold by source.

## Phase 3B: festival giving, the pet, Mabel's commission, the Produce Peddler

Second step of the coverage plan.

**Shared rules** (`src/js/04b_rules.js`, moved from `UI.openFest` / `festGive`, `openPetAdopt`, `openPet`, `openPetAuto`, `Farm.tapDig` and `TownUI.openComm`, behaviour unchanged):
`actFestGive(k)`, `actPetAdopt(kind, name)`, `actPetLevel()`, `actPetLock(i)`, `actPetReroll()`, `petAutoHit(out)` (the auto reroll's stop rule), `actPetDig()`, `actCommission()`, and `actPedBuy(i, n, d)` (moved from `pedBuy` and the sold-out check in `UI.openPed`; `actPedDone()` and `pedTick()` were already shared).
Each now refuses what its button could never do (a festival that is over, adopting twice, a slot that is not open) instead of paying out.
The commission does not know where Mabel's stall stands. Browser cases `fest-*`, `pet-*`, `comm-*` and `ped-*` were captured on the game before the move. The `comm-*` cases were recaptured on main after PR 10 (commissions only ask for items made at least once), an approved gameplay change.

**Per-profile settings** (`config/systems/<profile>.json`, ids `fest`, `pet`, `comm`):
- `fest`: chance per festival session to open the basket. Gives only crops nothing else needs, in-season first.
- `pet`: adopt chance and kind, daily dig chance, panel visits (level up, lock at `lockTier`, up to `rerollsPerVisit` rerolls while the best open slot is below `targetTier`, keeping `goldReserve`).
- `comm`: chance per town trip; `plansFor` = plans and makes the goods once seen (else delivers from spare stock).
- `ped`: Pete arrives on his own timer (`pedTick` once per pass, as the farm checks every frame). Chance per session to open his wagon; buys only crops the open order, Hazel or a planned request still lacks, in the smallest bundle that covers the gap, keeping `goldReserve`; `sendsOff` = taps All done afterwards.

Profiles are unchanged; every value is an uncalibrated guess. Phase 3B metrics (`festPrizes`, `petAdoptDay`, `petLevelAtEnd`, `petRerolls`, `petBestTier`, `petDigs`, `commissions`, `pedVisits`, `pedBuys`, `pedUnits`) and the `festival` / `pet` / `peddler` time areas only appear when a 3B system is on, so `--systems approved` reproduces Phase 3A exactly.

## Phase 3C: sprinklers, compost, beehives, fruit trees, the greenhouse, sheep and the Loom

Third step of the coverage plan: everything the player buys in Build mode that makes or speeds up goods, plus the sheep.

**Shared rules** (`src/js/04b_rules.js`, moved from `Farm.tapHive` / `tapFruit` / `tapComp` / `tapGH`, `UI.openComp`, `UI.openGreenhouse` and `UI.openSheepBuy`, behaviour unchanged):
`actCollectHoney(o)`, `actPickFruit(o)`, `actCompostAdd(o, k)` (up to 5 a tap), `actCompostSpread(o)`, `actGhPlant(o, k)` (one bed), `actGhCollect(o)`, `actBuySheep()`.
`actPlaceDeco`, `actSprinkle`, `actFeedBarn`, `actCollectMilk`, `actWsMake` / `actWsCollect` (Loom) and `actUpgrade` were already shared.
Calmer timers (Rob, Dec 23, playtested as "C2"): eggs, milk, flour and every ordinary recipe take 2.5 times as long as before; a fed hen or cow
eats double and gives double (`HEN_FEED`, `BARN_FEED`, `PEN_YIELD`). Honey and exotic recipes kept their times. The wool line has its own table, `WOOL` in `00_config.js` (sheep 20 min, 2 wool, 4 wheat; the Loom makes cloth; the Tailor makes sweaters and rugs from cloth). `test/timers.test.js` pins
the approved numbers and a farm with work running at the update. Batches from before this change are not comparable with later ones.
Browser cases `hive-*`, `fruit-*`, `compost-*`, `greenhouse-*`, `sheep-*`, `barn-feed-sheep`, `loom-make-cloth` and `upgrade-greenhouse` were captured on the game before the move.
The Greenhouse grows exotics only (Rob, Dec 22): the rules, ledger and `phase3c-limits` no longer know ordinary crops in its beds, and `loadState` hands one left in an old save back to the inventory.
`Simulation#sync` now also runs the farm tick's `hiveSync` and `ftStage` (it does nothing without a hive or a fruit tree).

**Per-profile settings** (`config/systems/<profile>.json`; every value is an uncalibrated guess, profiles are unchanged):
- `sprk`: sprinklers by the Dec 21 rules (on plots, 5x5, 1,500 / 3,000 / 6,000 / 12,000, then 20,000 gold), at the spot Build mode suggests, on an empty plot right after a harvest. Bought only if one would reach at least `minPlots` plots nothing waters yet. Plots in reach cost no watering time; each sprinkler takes one plot out of use.
- `comp`: fills the bins with crops nothing needs (cheapest first) and spreads a ready one when at least `minPlots` crops have `minMinutesLeft` to go.
- `hive`, `fruit`: how many of each. Since Dec 22 both have the sprinkler's rising prices, each on its own ladder (apple and peach trees share one), and neither hives nor compost bins cost planks. Honey and fruit are collected when ready, go to orders and recipes, and the rest is sold.
- `gh`: replants empty beds (what an order or commission lacks first, then the best gold per hour). Orders for exotics the beds cannot cover within `orderWaitHours` are declined.
- `sheep`: buys the sheep, once; how many there are follows the Barn (2, 2, 3 and 4, `BARN_UP`), and an upgrade brings the new ones; `usesLoom` places the free Loom and makes cloth, then the free Tailor once the first cloth is made, for sweaters and rugs (else the wool is sold). The Tailor has the Loom's slots and speed.

Purchases come after the main spending list, never while gold is short for something on it, keep `goldReserve` gold (the sheep also `planksReserve` planks), and are tried once a session at most (`visitChance`). Greenhouse and Loom upgrades also wait until nothing on the main list lacks planks or nails.
Phase 3C metrics (`sprinklers`, `compostSpreads`, `honeyCollected`, `fruitPicked`, `exoticsHarvested`, `loomGoods`, ...) and the split bin lines (`bin: honey and fruit`, `bin: exotics`, `bin: wool goods`) only appear when a 3C system is on, so the Phase 3A + 3B list (without the 3C ids) reproduces Phase 3B exactly.

## Phase 3D: the Market Wagon, the mine, the Jeweler and the Museum

Since Dec 22 the Market Wagon is the Market tab on the quest board (Rob: nothing that comes and goes): the same three crates and pay, new ones at midnight ET after they were sent, unsent ones stay. The save key, rules and settings keep the name `wagon`.

Fourth step of the coverage plan.

**Shared rules** (`src/js/04b_rules.js`, moved from `wagFill` / `wagSwap` / `wagSend` and `UI.openWagon`, `MineWorld.hit` / `breakRock`, `MineUI.openGemma` / `adRefill`, `TownUI.openJeweler` and `UI.openMuseum`, behaviour unchanged):
`actWagFill(i)`, `actWagSwap(i)`, `actWagSend()`, `mineNextRock()`, `actMineHit()`, `actMineBreak()`, `actBuyMineUp(k)`, `actMineRefill()`, `actJewelMake(t, g)`, `actJewelReroll(t)`, `actPlaceTrophy(id)`.
None of them knows where the wagon, the mine, the Jeweler or the Museum stand, so moving a stall changes no rule.
Browser cases `wagon-*`, `mine-*`, `jewel-*` and `museum-place` were captured on the game before the move. A captured break leaves no next rock: it rolls after a fade the frozen capture clock never finishes (`mine-next-rock` covers that roll).

**Per-profile settings** (`config/systems/<profile>.json`; every value is an uncalibrated guess, profiles are unchanged):
- `wagon`: looks after the wagon (`visitChance` per session); `plansFor` = its crates are planted and made for after orders, Hazel, the board and the commission; `swaps` = swaps crates it cannot make. Sent as soon as it is full.
- `mine`: one trip a session once `minEnergy` is stored; `rockSeconds` = the wait per broken rock; buys Gemma's upgrades (picks first, then the Lantern and the Sifter), keeps the ore an upgrade or the Jeweler still needs and puts the rest in the bin. The daily ad refill is a shared rule but no player uses it (nor the pond's or the woods').
- `jewel`: makes each missing piece from its best gem, then rerolls pieces below `targetTier` with gems of their own kind. Making a new piece over a worn one is not modelled. Needs `mine`, the only source of gems and ore.
- `museum`: places the free Museum and puts earned trophies on show.

Phase 3D metrics (`wagonsSent`, `rocksBroken`, `pickAtEnd`, `lanternAtEnd`, `sifterAtEnd`, `jewelryWorn`, `trophiesPlaced`, ...), booking lines (`Market Wagon`, `mine upgrades`, `jewelry`) and time areas only appear when a 3D system is on, so the list without the 3D ids keeps Phase 3C's results.

## Shortages: what the report means

A shortage is what the first purchase the player could not afford lacked. The report used to give one number, the active minutes of every session that met one, which read like waiting time. It never was: the player keeps farming meanwhile. Reports now show, kept apart:
- **sessions** that met a shortage and their whole length (`shortages.sessions`, `shortages.minutes`, `short*Min`; the historical numbers, same values, new label);
- **play with the shortage open** (`shortages.playMinutes`): from the spending pass that found it to the next pass;
- **real delay per purchase** (`upgrades.<id>.delay`, "Real delay by resource"): how long a purchase stood unlocked but short of that resource. Use this one to say what a shortage costs.

Two resources can hold up one purchase at the same time, so delays of different resources do not add up.

## The Old Grange Hall (Dec 22)

The `hall` system lets the players restore the hall with the game's own rules (`actHallReveal`, `actHallGive`, `actHallOpen`, `actCafeSell`; rooms in `HALL`, `03_state.js`). It is part of `all` and, since Rob approved it on Dec 22, of `approved`. Once a session (`visitChance`) the player opens a finished room, sells the cafe's daily special, answers the second Town Board request once the hall is whole, and gives goods nothing else needs plus gold above `goldReserve` and the price of the next purchase. `plansGoods`, `plotShare` and `buildsForGoods` say how far they plan crops and buildings for it. Reports: `hall<Room>Day` (day each room was opened), `hallTotalDays`, `hallGoldGiven`.

## Land for sale (Dec 23)

`--systems approved,land` lets the players buy the eight parcels around the farm with the game's own rule (`actBuyLand`; parcels in `LAND`, prices in `LAND_COST`, `00_config.js`). It is part of `all`, not of `approved` until Rob approves a new baseline. Land comes last in a session: the player buys the next parcel (`landNext`, the game's own order rule) once the gold left stays above `goldReserve` and the price of the next purchase. The simulated players do not build on the new land, so the runs measure land as a gold sink only. Reports: `landParcels`, `land<n>Day` (day each parcel was bought), `landGold`, and 'new land' in the spending table.

## The weekly Harvest Drive (Dec 23)

The `drive` system lets the players use the Harvest Drive with the game's own rules (`actDriveGive`, `actDriveExtra`, `actDriveBuy`; tiers, step and prices in `DRIVE`, `DRIVE_EXTRA`, `DRIVE_MAT`, `DRIVE_DECO`, `03_state.js`). It needs `hall`, and nothing happens before the Grand Reopening is over, so runs shorter than that are identical with and without it. On a visit to the hall (`visitChance`) the player pays the week's tiers in order from gold above `goldReserve` plus the price of the next purchase, then up to `extraPerWeek` of the repeating step while a Drive piece is still missing. Tier tokens buy nails or planks while the purchase that is waiting lacks them; everything else goes on the cheapest Drive piece not owned yet. Part of `approved` since Dec 23.

## The Museum's wings (Dec 23)

`--systems approved,wings` lets the players fill the Museum's wings with the game's own rules (`actWingGive`, `actWingClaim`; `WINGS`, `04_systems.js`). It needs `museum`; the first wing opens at level 26, which only the Idle Checker does not reach within 14 days. On a visit (`visitChance`) the player gives one of everything an open wing lacks and it holds beyond what orders and requests need, and claims keepsakes. A fish kind an open wing still lacks is not sold before one is given. The Golden wing fills by itself in every run that has a Museum at level 40. In `all`, not in `approved`.

## The research desk (Dec 24)

**The research desk (Dec 24):** `STUDY` (`00_config.js`) holds the three rows of six studies: price and hours per study, and the Fish Monger boost each row feeds. `actStartStudy(row)` takes the gold and starts the timer, `actCollectStudy()` books the finished study, `studyNext(row)` says what comes next and what keeps it from starting. A collected study counts as half a Monger rank in `fb()`. Research needs a built Museum and gold, nothing else. `studyFromRanks` (`03_state.js`) turns Monger ranks above 2 in older playtest saves into studies; it is called once in `loadState` and goes before the public release, with its test in `test/study.test.js` and the `study-old-ranks` browser case.

`--systems approved,study` lets the players use the Museum's research desk with the game's own rules (`actStartStudy`, `actCollectStudy`, `studyNext`; `STUDY`, `00_config.js`). It needs `museum`. On a visit (`visitChance` per session) the player collects a finished study and starts the next one, never while gold is short for a purchase, and keeping `goldReserve` gold plus the price of the next purchase.

- `pick`: `cheapest` takes the cheapest next study of any row (ties in `order`); `row` finishes the first row of `order`, then the next.
- `savesFirst`: while the desk is free, that study's price is kept back from the Grange Hall, new land and the Harvest Drive. `false`: research is paid from what they leave.

Metrics: `studiesDone`, `studyGold`, `studyFreeHours` (desk empty) and `studyGoldHours` (part of it waiting for gold). Milestones: `firstStudy`, `studyStart_<row><n>`, `study_<row><n>` (collected). In `approved` since Dec 24. Without `study`, players on this version have only the Fish Monger's 2 ranks of the three farm boosts, so a comparison with the game before research needs a run of the version before it.

## The town landmarks (Dec 24, trial)

`--systems approved,land,landmark` lets the players build the landmarks with the game's own rules (`actPlaceDeco`, `actLandmarkGive`, `actLandmarkDone`, `actLandmarkTold`; `LANDMARKS`, `03_state.js`). Released with Rob's prices of Dec 25; for the simulated players `landmark` is still a `TRIAL` system: neither in `approved` nor in `all`, so the baselines stay as they are, with its settings under `trial` in `config/systems/<profile>.json`. Without `land` no farm ever qualifies. The prices are the game's own (`LANDMARKS`). Runs before Dec 25 evening had 30 copper and 20 iron for the Clock Tower.

- The player starts one only after the Mayor announced it (all 8 parcels) and with a tenth of its gold to spare. `early: true` starts it as soon as her panel offers it (6 parcels).
- Gold goes in by tenths, after the Harvest Drive, above `goldReserve`, the next purchase and the next study. Planks and nails go in above what the next purchase takes, ore and cloth above what upgrades, orders and requests take. What an open site still lacks is kept from the bin, and cloth is made for it. When only nails are missing, the player forges them for gold.

Report: `landmarks` (`gates`: day each condition was first met; `each`: days offered, quiet, told, start, funded, done, and `lines` = day each material was complete; `waits` and `open` = where it stands at the end), `landmarksDone`, `landmarkGold`.

## Calibration: recording a playtest

The game has an opt-in action log (`src/js/11b_playlog.js`) for calibrating profiles. It is off unless turned on, keeps everything in this browser's localStorage under its own keys (`farmerjack.playlog.*`, never inside the save), sends nothing anywhere, and is separate from any production telemetry. When on it records rule calls with their results, level-ups, new orders and Hazel requests, taps (screen position, scene, whether a popup was open), scene changes, tutorial steps and app hide/show. It never changes gameplay (wrappers pass arguments and results straight through and draw no random numbers); `npm run browser:playlog` checks that.

To record a natural first hour from a fresh save, on a computer:

1. Open the game with `?playlog=new` at the end of the address, for example `https://robfernandez066.github.io/farmerjack/?playlog=new`. This starts a fresh recording and turns the log on. The address changes to `?playlog=1` right away, so reloads (turning on Dev mode reloads the page) keep recording; the recording it replaced is kept and exports with **Playtest log: export previous**. A small red **REC** marker with the event count shows in the bottom-left corner while recording.
2. Settings > **Start over...** to begin a fresh farm. The log marks the reset, and calibration starts there: everything recorded before it (your existing farm) is dropped. Reloading during the tutorial is not a reset.
3. Play naturally for about an hour, the way a new player would. Do not open the Dev panel (its taps are recorded too). Breaks are fine: time while the tab is hidden does not count as active play, and pauses longer than a minute count as one minute.
4. Export: Dev > **Dev: shop + late game** > **Playtest log: export** saves `farmerjack-playlog-<date>.json` (where downloads are blocked it copies the log to the clipboard instead). Or run `__playlog.download()` in the browser console.
5. Turn it off with `?playlog=0` (or the **Playtest log** row, then reload).
6. `npm run calibrate -- farmerjack-playlog-<date>.json` prints the tutorial length, active minutes to each level, fishing, the Mill and Hazel, session lengths, and measured action times next to the engaged-casual profile's guesses: drag per plot, taps, and for fishing, real reel attempts (cast-to-result seconds and landed share by rarity) kept apart from casts of already-caught species, which land by themselves without the minigame. A person decides what changes in a profile; one playtest is one data point.

## Calibrating a profile against recorded playtests (experimental)

`npm run calibrate:optimizer` (`tools/calibration.js --config config/calibration/optimizer.json`) compares a profile
with one or more recordings (`fixtures/playtests/`; Rob's Dec 20 expert run is the first, kept unchanged with its hash
pinned by a test) and writes `out/calibration/calibration-<profile>.md|json`. About 25 minutes on 4 cores; `--quick`
runs only as-is vs calibrated on 6 seeds.

- **Measured, not fitted.** Each recording's measurable settings (`calibrate.js` `profileInputs`: drag gestures, taps,
  tutorial length, fishing times, bonus ads) are taken as the median over the listed recordings. Nothing is tuned to
  make milestones match.
- **Behaviour rules** (optional decisions, off unless a profile or calibration sets them): `stockForOrders` (keep a stock
  of every unlocked crop sized from the orders seen, `stockDefault` before the first, x `stockMultiplier`; plant toward
  it), `declineOrderWaitSeconds`, `binOnlyToBuy` + `cashFloor` (sell only to finish a purchase), `keepForOrders`.
- **Drag cost** as gestures: `actionCost.dragGestureSeconds` per drag + `dragPerPlotSeconds` per plot, `plotsPerGesture`.
- **Starting save (lib/starts.js):** the primary baseline for player simulations (runPlayer default, batches,
  calibration) is `played`, `fixtures/saves/post-tutorial-played.json`: the farm the real tutorial leaves, made by
  playing it in the game (`npm run browser:tutorial-save`; `--check` replays it and compares the farm, clock stamps
  aside). `skip` (the Skip tutorial save, `post-tutorial.json`) is kept for historical regression comparisons
  (`tools/batch.js --start skip` reproduces the Phase 2B reports) and stays under the rule-level fixtures (golden
  traces, parity, browser cases) and the safety probes.
- **Scores:** milestones (mean |ln model/player|; the model value is the median over ALL runs, a run that missed the
  milestone counting at the profile's own first-session length) and activity (rule counts over the same number of
  active minutes after the tutorial: the player's after their tutorial-end event, the model's after its start).
  Recordings with no comparable milestone or no tutorial end get no score for that part and are left out of the pooled
  mean. Measured values pool only the recordings that measured them (per rarity for reel times).
  Shapley shares of each factor (measured groups, behaviour); robustness grid; hold-out (one recording: measure
  from its first minutes, score the rest; several of one player type: leave one out); 14-day sanity run.
- **More recordings:** add `{id, file, player, note}` to `recordings` in the config; give player types (expert,
  engaged, ...) so hold-out compares like with like.
- Engaged Casual, Idle Checker and the profile files are unchanged (same batch results hash).

## Continuous integration

- `.github/workflows/sim-quick.yml` (every pull request and push to main, about a minute): `npm test` and `npm run fixtures:check`. No browser and no batches.
- `.github/workflows/sim-batch.yml` (started by hand: Actions > "sim batch" > Run workflow, choose `smoke` or `standard`, optional seeds/days): runs the batch, puts the Markdown report in the run summary and uploads `sim/out/` as the `sim-batch-report` artifact. Fails only on invalid states, deadlocks or save reload failures.
- The browser checks (`browser:*`) need a server and Chromium; they stay a manual gate before refactors.

## The stocked farm pond (Dec 25)

Gus stocks the farm's own pond with kinds of fish already caught: `actStockFish(kind)` takes `POND_COST` (by rarity, `00_config.js`) in fishing tokens, once per kind, 6,350 for all 20. `pondShown()` says which swim now (at most `POND_MAX`), `actPondMode` and `actPondPick` let the player choose. Looks only: nothing reads `st.pondFish` but the pond itself. The fish on screen are scene code (`05b_pond.js`).

Mounted fish (`actBuyMount(kind)`, `MOUNT_COST` by rarity, 4,960 for one of each) are farm decor for the same tokens, as many as wanted. They use the prizes' stock (`festOwn.mount_<kind>`), so placing, moving and putting away follow the existing decor rules. With every caught kind stocked, the same system buys at most `mountsPerVisit` a visit, one of each kind (metrics `mounts`, `mountTokens`). Covered by `test/mounted-fish.test.js`.

The Tackle Box (`TACKLE`: bobbers, rod looks, dock props, 4,000 tokens for all) is bought once with `actBuyTackle(id)` and changed for free with `actWearTackle(id, on)`. No rule reads `st.tackle`, and the simulated players don't buy it. Covered by `test/tackle.test.js`.

`--systems approved,pond` lets the players buy them (not in `approved`: buying is a choice, and a player who never does is valid). `visitChance` = chance per session at the pond, `kindsPerVisit`, `tokenReserve`, and `afterGear`: `true` waits until every rod and boost is bought, `false` buys pond fish as soon as the tokens are there. The Idle Checker doesn't fish, so it never applies. Metrics: `pondKinds`, `pondTokens`, `fishTokensLeft`, `pondFullDay`. Covered by `test/pond.test.js`.

## The release economy run (Dec 26)

Three things that are off by default, so every baseline keeps its numbers:

- **`--build public`**: the rules as players get them. The loader cuts everything between the dev marks, exactly like `build.py --public`, so `TEST_STORE` is false: no order ad bonus, no ad nail, no pouch, no speed-ups, no paid helpers, whatever a profile would do. The default build has them, and the Optimizer watches order ads there (`approved` also holds the ad nail).
- **`travel`** (trial system): the players fish in Willow River and Misty Lake once they open. Without it they never leave the Lily Pond, so they catch 8 of 20 kinds and claim 36 journal tiers in 14 days instead of about 60, and the Fish wing never fills. `visitChance` = chance per trip to go where a new kind can bite (newest open spot first), else to the newest open spot. The spot is `st.fish.loc`, which the Travel button sets in scene code. Metrics: `riverDay`, `lakeDay`, `fishKinds`, `fishTokensLeft`. Over 14 days (5 seeds, uncalibrated) gold does not move beyond noise: Engaged Casual +4,500 ± 9,100, Optimizer +27,500 ± 28,400; the Idle Checker doesn't fish.
- **`--record`**: adds `daily` to each run (the farm after the last session of every day played: active minutes, level, gold, nails, planks, tokens, farmhouse, projects, what the next purchase lacks, stock, and running totals of every good in and out) and reloads the save after every seventh day (`reloads`). It changes no choice and no roll.

Covered by `test/release-run.test.js`.

## After-launch content, not in the game (Dec 31, trial)

`src/js/04d_packs.js` holds the rules of pigs, Field 3, the Cannery and the Sugar Mill with the Sweet Shop at the test values of the post-launch plan. They exist
for price tests only: the game never calls `packsOn()`, and until it is called every table, list and roll is today's (`test/packs.test.js`). No price in it is approved.

- `--systems ...,pigs,field3,cannery,sugar` (each on its own or together) switches a pack on and has the players use it. Never part of `all` or `approved`. Habits: `trial` in `config/systems/<profile>.json`, uncalibrated.
- `--packs pigs,...` switches content on that the players ignore. Such a farm is exactly today's farm.
- `--tune '{"pigs":{"feed":2}}'` changes a test value of `PACK_SET` for one run.
- `--detail` adds building collections and farm minutes per visit, order waits, goods made and the use of the new content. It changes no choice or roll.

Choices the plan left open, made the careful way: a new crop joins villager orders once the player has grown one or owns its building (so a player who ignores it sees no change);
new crops have no season; new items stay out of Hazel's requests, quests, the Town Board, Mabel, the Market, Pete, the daily gift, friends' gifts, seed prizes, the Ribbon Book and the
Museum; the pen is 4 by 3 tiles; Field 3's usual spot is columns 16 to 20, rows 26 to 30. Not covered: the woods pig (scene code), stored pieces' timers and the clock repair for the new buildings.
Players place the free buildings and buy the cheapest open upgrade only after today's buildings, tools and farmhouse, but before the hall, land and landmarks (`saves`).

## Limitations (after Phase 3D)

- **Still scene-only (not callable headless):** the wishing fountain's build, guides, pet rename. (Phase 3A moved the Fish Monger boosts, journal claims, Town Board, town shop and wishing well into the shared rules; Phase 3B festival giving, the pet, Mabel's commission and the Produce Peddler; Phase 3C and 3D the Build-mode producers, the Market Wagon, the mine, the Jeweler and the Museum; free placement, Dec 21, decor, building and plot moves, removals and the sprinkler tick.)
- **Build mode storage (Rob, Dec 23):** a bought decor piece or path that is removed goes into `st.store` (the same object, with the tile it stood on) and pays nothing back. Placing that kind takes a stored one first, for free. Undo of a placement is `actUnplaceDeco`. Free pieces (dirt road, paid sets) are not stored, prizes keep their own stock (`festOwn`). Buildings wait in `st.away` (kind and the spot they were lifted from), plots with their crops in `st.bag`. Everything keeps running while stored. `actRemoveType` stores all of one sort, `actPutBack` places all that must stand again (own tile, else the nearest free one, else decoration makes way, else the layout noted at the first lift), and `actBuildDone` refuses while something that must stand waits. Decorations, roads and sprinklers may stay stored (sprinklers since Rob's ask later on Dec 23): a stored one waters nothing and still counts on its price ladder. Not used by the simulated players.
- **Goods from friends (Rob, Dec 24):** friendship points keep counting past the last heart, and every 400 of them (`GIFT_PTS`) put a letter from that villager in the mailbox with 3 of one finished good or Greenhouse crop the player can make (2 if it sells for 500 or more). Only a filled order can bring one, so none arrive while the player is away. A farm from before this rule gets one letter for all the points it had saved up (`giftCatchUp`, when the farm opens). No XP, and the goods do not count as made. Metrics `giftLetters`, `giftItems`, `giftValue` (at normal sell price), `firstGiftDay`. Covered by `test/mail.test.js` and the `friend-gift` browser cases.
- **Letters (Rob, Dec 23):** the gift of a new heart is no longer paid with the order. It waits as a letter (`st.mail`, oldest first) and `actOpenLetter` pays it once. The simulated players open every waiting letter right after the crops, so a gift comes a little later than before; the gifts are the same. In reports their gold is on its own line, `friendship letters`; before, it was inside `villager orders`. The walk itself is scene code. Covered by `test/mail.test.js`, `test/dash-walk.test.js` (his walk, on a stubbed farm), the `mail` invariant and the `letter-open` browser cases.
- **Orders of the new villagers (Rob, Dec 24):** Tatters (level 5), Dash (level 6), Vivi (level 10) and Lark share the orders with the first five: same pace, amounts and pay, their own likes and heart gifts. Who asks is `vOn` in `makeOrder`, a test on the save, so the simulated farm has them too. Lark orders once he has arrived (`st.larkIn`); the simulated farm, where nobody arrives, has him from its second season. Dash doesn't ask while a letter waits. Where they wait is scene code (`src/js/09e_own_orders.js`). Covered by `test/own-orders.test.js`.
- **Tatters the scarecrow (Rob, Dec 24):** his post is only for show. He turns up on the open farm, not in a rule, so the simulated farm never has him or the one tile his post takes (`st.tatIn`, `st.bpos.tatters`). `test/tatters.test.js` covers his post, tomorrow's weather and his hops.
- **Quill the keeper of records (Rob, Dec 24):** he orders like the other new villagers while the Museum is placed (`on` in `VILLS`), on the simulated farm too. His walks by the Museum and the ribbon he hands over with a Book prize or a wing keepsake are only for show (`st.quillIn`); the claims are unchanged. Covered by `test/quill.test.js` and `test/own-orders.test.js`.
- **Lark the fiddler (Rob, Dec 24):** his stump and his songs are only for show, like Tatters' post: he comes to the open farm once it has been in two seasons, and picks which season's song plays. The simulated farm never has him (`st.larkIn`, `st.bpos.lark`, `st.heard`, `st.song`). Covered by `test/lark.test.js`.
- **Vivi the painter (Rob, Dec 24):** her easel and picture mode are only for show: she comes to the open farm at level 10, and tapping her opens picture mode. The simulated farm never has her at her easel (`st.viviIn`, `st.bpos.easel`). Covered by `test/vivi.test.js`.
- **50 plots (Rob, Dec 23):** the last expansion gives 4 plots instead of 6, at the same price and level, so a whole farm has `PLOT_MAX` = 50, what two sprinklers cover. A save with 52 gives 2 back when it loads (`plotsTrim` in 03_state.js, `test/plots-cap.test.js`). Batches run before this have 52.
- **Where new plots land (Rob, Dec 23):** `landPlan` (04b_rules.js) gives the tiles of every expansion still to buy. With something on a usual tile the whole block goes down together beside the field (`test/land-plan.test.js`). The simulated players keep those tiles free, so nothing changes for them.
- **Callable, but not used by the simulated players:** moving or removing decor, moving buildings (the farmhouse, pet bed, order stand and town pieces included), greeting the Mayor (`actMeetMayor`), and moving or putting away plots (`actMoveDeco`, `actRemoveDeco`, `actRestoreDeco`, `actMoveBuilding`, `actMovePlot`, `actStorePlot`, `actPlacePlot`), and Build mode's "All": every piece of one kind moved or removed at once, and the undo (`actMoveMany`, `actRemoveMany`, `actRestoreMany`), and laying many pieces with one drag, with its undo (`actPaint`, `actUnpaint`). Covered by `test/placement.test.js`.
- **Town landmarks (Rob, Dec 24):** `LANDMARKS` (03_state.js) with `actPlaceDeco` (the site), `actLandmarkGive`, `actLandmarkDone`, `actLandmarkTold` and `actLandmarkOpen` (remembers the one on offer: once available, a later `LM_GATES` line never takes it away). Rob set prices, building times and the week of rest on Dec 25; `live:0` on a row hides it and all after it. Cloth amounts are to be looked at again when the wool chain is final. Ledger, invariant and `test/landmarks.test.js` are in place; the simulated players build them only with the trial system `landmark` (see its section). They change no number of the farm.
- **Cancelling a batch (Rob, Dec 23):** `actProdCancel` stops one running batch and gives back what it cost (`batchCost`); batches queued behind it move up. Callable, with a ledger entry; the simulated players never cancel.
- **Not modelled by the player:** shooting stars, the wishing fountain (2,500 gold, 8 planks, 2 nails for a second wish a day), selling logs, the Tackle Box, the Ribbon Book's prizes (looks only), decor (stamp cards included: the players collect stamps but never hand a card in), the mine's ad refill, replacing a worn piece of jewelry.
- **Hazel catch-up (Rob, Dec 22):** a request that waited overnight counts for the day it was made, so finishing it brings today's straight away (one at most). Before this, Engaged Casual and the Optimizer finished all 14 daily requests and the Idle Checker about 9. Since Dec 23 every player hands a complete request in right after harvesting, before feeding and grinding.
- **Gameplay rolls still on `Math.random` in scenes:** fishing bite delay and reel fish movement (`10_fishing.js`; they shape the minigame, which profiles model as a success chance), shooting-star timing (`08_ui.js` `starTick`). Everything else left on `Math.random` in scenes is visual.
- **Guides and tutorials** (Mill guide steps, woods/fishing intro flags, hint queue) are scene state; headless runs set the end-of-guide flags directly.
- `questDaily` still shuffles with `sort(() => grand() - .5)`; the number of rolls depends on the JS engine's sort (V8 vs Safari). Tracked as a separate gameplay fix, unchanged on purpose.
- Iron Axe plank chance (.06) is below Sharp Copper (.07). Tracked as a separate gameplay fix, unchanged on purpose.
- Level-ups: the scene still checks them after its coin/level animation timers; headless runs call `levelUps()` right after the action (same rule, same result, no delay).
- Browser captures take ~45 s per case (3 runs) and need a local server; they are a refactor gate, not a per-commit test. `test/parity.test.js` (fast) runs on every `npm test`.
- Action times in profiles are uncalibrated guesses until a recorded playtest calibrates them (see "Calibration").

## Future balance investigations (documented, not acted on)

- **Accelerated Level 19 with order-first play (Dec 20).** The experimental calibrated Optimizer (measured speeds +
  order-first decisions) reaches Level 19 on day 2 and about Level 51 by day 14, against day 4 and Level 34 for the
  Optimizer as is. Orders pay about 6x a harvest's XP per crop and more gold than the bin, so a player who keeps
  stock and fills every order levels far faster than the XP curve assumed. It also outpaced Rob's own recording after
  Level 9 (about 0.8-0.9x his times). To look at once more recordings exist: order XP vs the level curve, order
  frequency, and whether stocking every crop is too strong. No change made (Rob: no balance changes yet).
- Excess gold and plank/nail shortages (Phase 2B findings) remain documented.

- **Phase 3A (Dec 20):** with all five systems on, the extra plank supply moves the bottleneck from planks to nails. The Town Board pays about 24 planks over 14 days for Engaged Casual, and plank-short active time drops from 534 to 345 minutes. Nail-short time rises from 360 to 420 minutes, because the Blacksmith's daily nail cap and Hazel are unchanged. Unspent gold also grows: Engaged Casual ends with about 185,000 gold and the Optimizer with about 492,000, from more boost-driven harvests and order gold. Not acted on.

- **Phase 3C (Dec 22, 20 seeds, uncalibrated, on the game with gold nails):** with all six systems on, gold earned over 14 days rises about 20% for Engaged Casual, 30% for the Optimizer and 14% for the Idle Checker (mean of the paired seeds). Spending rises less, so unspent gold grows for the two active profiles (medians: 150,000 to 196,000 and 522,000 to 689,000). The median farmhouse tier 2 day slips from 5 to 7 for Engaged Casual and from 4 to 5 for the Optimizer. Single systems that show day 6 for Engaged Casual are within noise: reshuffling only the player's own dice on the approved systems moves that median between day 5 and 6, and Town Board requests done between 5.1 and 6.2 a run. Alone, the greenhouse adds about 8 to 9% gold for the two active profiles, fruit trees 4 to 7% and beehives 4 to 11%. Not acted on.

- **Rising hive and tree prices (Dec 22, 20 seeds, approved systems before and after, same seeds):** hives and fruit trees on their own 1,500 / 3,000 / 6,000 / 12,000 / 20,000 ladders, compost bins 1,500 gold, no planks for hives and bins. The simulated players still buy as many as before, so unspent gold at day 14 falls (means: Engaged Casual 194,000 to 166,000, Optimizer 690,000 to 581,000, Idle Checker 33,000 to 29,000). Level timing, building days and gold earned stay within the noise above. Gold still never blocks a purchase; planks and nails still do. The profiles stop at 1 to 4 hives and 2 to 7 trees, so only the Optimizer's trees reach the 20,000 gold step. New approved baseline: results `2b138f8d4e4a4968`.

- **Phase 3D (Dec 22, 20 seeds, uncalibrated, on the game with the price ladders):** with the wagon, mine, Jeweler and Museum on, gold earned over 14 days rises by 15,000 ± 3,000 (4%) for Engaged Casual and 104,000 ± 8,000 (11%) for the Optimizer; nearly all of it stays unspent. The Market Wagon is almost the whole effect (about 23,000 and 110,000 gold; part of it replaces bin sales). The mine pays about 3,300 and 18,900. The Idle Checker ends near level 16 and never reaches the wagon (L19), the mine (L22) or the Jeweler (L23). No milestone, plank or nail change beyond noise. Not acted on. New approved baseline (20 seeds): results `36285f8b`.

- **Gemma's upgrades (Dec 22, 20 seeds, uncalibrated, approved systems before and after, same seeds):** ore now buys the Lantern (more energy) and the Sifter (more gems) as well as picks, and spare ore goes in the bin. The Optimizer ends with Lantern 2 to 3 and Sifter 2, mines 2.9 ± 1.2 more gems in 14 days and earns 12,000 ± 7,000 (1%) more gold. Engaged Casual buys few of them in 14 days; its gold and level do not move, and its best jewelry tier ends 1.6 ± 0.6 lower, but only in the 16 runs that never bought a Sifter (2 gems fewer there, at unchanged gem odds), so it is mostly luck with gems. The Idle Checker is unchanged. New approved baseline (20 seeds): results `fe5842e8`. Reports: `farmerjack-sim/mine-shop-dec22/`. Later that day Rob made the first Sifter 30 iron without gold ore (5 seeds, results `0fb81658`): gold, planks and level do not move, best jewelry tier of Engaged Casual +0.8 ± 0.8.
- **Market once a day (Dec 22, 20 seeds, uncalibrated, approved systems before and after, same seeds):** trips in 14 days fall from 8 to 6 for Engaged Casual and from 39 to 12 for the Optimizer; the Idle Checker is unchanged. Gold earned does not move beyond noise for Engaged Casual (+600 ± 2,400) and falls by 55,000 ± 6,000 (5%) for the Optimizer, who also ends 0.7 levels lower. Planks, nails and milestones do not move. New approved baseline (20 seeds): results `c06c94b6`. Reports: `farmerjack-sim/market-tab-dec22/`.

- **Proposed Grange Hall (Dec 22, 42 days, 5 seeds, uncalibrated; run at the first amounts, 300,000 gold and 150 bread, before Rob's 450,000 gold and 100 bread):** median day each room was done, counting its build wait: Engaged Casual 7, 13, 21, 30 and about 47 (3 of 5 runs had funded room 5 by day 42); Optimizer 4, 9, 14, 21, 32; Idle Checker 28 and 42 for the first two (3 of 5 runs), later rooms not reached. After room 1 the gold is given within a day or two for the two active profiles, so goods and build waits set the pace: pumpkins, strawberry jam and bread for Engaged Casual, wheat then strawberries for the Idle Checker. Levels do not move.

- **Proposed Grange Hall at 450,000 gold (Dec 22, 42 days, 5 seeds, uncalibrated; on the game with the wagon and Hazel changes):** median day each room was done: Engaged Casual 8, 13, 20, 30, 45 (all 5 runs had funded room 5 by day 42); Optimizer 4.5, 9, 14, 21, 31. Goods and build waits still set the pace: from Walt's room on, the gold is usually given within a day. Unspent gold at day 42 falls from 1,127,000 to 533,000 for Engaged Casual. The Idle Checker no longer finishes room 1. Over 20 seeds, 1 run does; with the Hazel catch-up undone, 9 do. Hazel now asks more often and this player serves her before the hall, so the room stays short of wheat. Not acted on. (Since Dec 23 the Mill leaves the wheat the open room still takes, so the Idle Checker finishes room 1 again.) Reports: `farmerjack-sim/hall-450k-42d/`.

- **The Grange Hall in the game (Dec 22, 42 days, 5 seeds, uncalibrated; the game's own rules):** the same pace as the proposal. Median day each room was opened: Engaged Casual 8, 13, 20, 29, and room 5 funded by about day 42 (4 of 5 runs); Optimizer 4.5, 9, 13.5, 20, 30.5. Both give all 450,000 gold. The Idle Checker still does not finish room 1: it lacks wheat (67 to 185 of 300), which goes to Hazel and the Mill first. Reports: `farmerjack-sim/hall-game-dec22/`.
- **The Grange Hall over 14 days (20 seeds, uncalibrated, approved systems before and after, same seeds):** levels, buildings and farmhouse tiers of Engaged Casual do not move; its gold on day 14 falls from 170,000 to 11,000 and the Idle Checker's from 29,000 to 6,000. Results `584f6f88`.
- **Hall and daily free nail in the approved set (Dec 23, 20 seeds, uncalibrated, on the game with the Grand Reopening):** both now count as approved. Medians at day 14: Engaged Casual level 29, farmhouse tier 4, 109 nails, 17,000 gold unspent; Optimizer level 40, tier 4, 117 nails, 290,000 gold; Idle Checker level 16.5, tier 3, 23.5 nails, 7,700 gold. No invalid states, deadlocks or reload failures. New approved baseline (20 seeds): results `26625593`. Reports: `farmerjack-sim/approved-hall-nailad-dec22/`.
- **The Idle Checker buys gold nails (Dec 23, 20 seeds, uncalibrated, approved systems before and after, same seeds; Rob approved the profile change):** over 14 days it earns 14 ± 1 more nails and 14 ± 2 more planks and spends 3,800 ± 900 more gold; its level does not move. Engaged Casual and the Optimizer are identical. Over 42 days its median Manor day falls from 37 to 19. **Paid pouches only after the day's gold nails sell out** (tested with a local copy of the rule, not yet in the game): paying moves its Manor by +2% ± 3%; without the rule -2% ± 2%. The earlier 40% came from this profile never buying gold nails. New approved baseline (20 seeds): results `ac63852b`. Reports: `farmerjack-sim/idle-gold-nails-dec23/`, `farmerjack-sim/pouch-rule-42d-dec23/`.
- **Grand Reopening and a second Town Board request a day (Dec 22, 42 days, 5 seeds, uncalibrated):** only the Optimizer opens the last room in time to use it (day 30): +17,500 Town Board gold and +33 planks by day 42, no change in level or milestones. The other two profiles are identical. Results `c866dadd`.
- **Land for sale (Dec 23, 42 days, 5 seeds, uncalibrated, against the hall alone on the same seeds):** median day each parcel was bought: Engaged Casual 8, 11, 13, 17, 20, 36 (two of five runs also buy the seventh by day 42), Optimizer 4, 6, 8, 8, 11, 13, 19, 25, Idle Checker 8, 18, 22, 30. The hall's rooms open about a day later for Engaged Casual; levels, nails and farmhouse tiers do not move. Gold unspent on day 42 falls from 571,000 to 176,000 (Engaged Casual), from 180,000 to 92,000 (Idle Checker) and from 2.68 to 1.82 million (Optimizer). Results `03e71ac7`. Reports: `farmerjack-sim/land-dec23/`.
- **Land for sale over 14 days (20 seeds, uncalibrated, approved systems before and after, same seeds):** parcels bought by day 14: Engaged Casual 3, Idle Checker 1, Optimizer 6. Level, nails and planks do not move; the Idle Checker ends 0.2 ± 0.1 farmhouse tiers lower on day 14, a gap that is gone by day 42. Unspent gold falls from 290,000 to 14,000 for the Optimizer. Measured before the Idle Checker bought gold nails. Results `85d200eb`.
- **Nail pouch only after the day's forged nails (Dec 23, 20 seeds, uncalibrated, approved systems with and without `pouch`, same seeds):** pouches bought in 14 days: Engaged Casual 4, Optimizer 4, Idle Checker 0. No profile reaches a farmhouse tier or level sooner. The Optimizer earns 6.5 ± 0.2 more nails; the casual payer earns no more nails, but ends with 16,000 ± 2,000 more gold. Results `6e6c09fa`. Reports: `farmerjack-sim/pouch-rule-game-dec23/`; 42 days: `farmerjack-sim/pouch-rule-42d-dec23/`.
- **The weekly Harvest Drive (Dec 23, 70 days, 5 seeds, uncalibrated, approved systems with and without `drive`, same seeds):** it opens on day 47 for Engaged Casual and 31 for the Optimizer; the Idle Checker never finishes the hall, so its runs are identical. By day 70 Engaged Casual gives 740,000 gold (every tier for 4 weeks and 4 extra steps) and the Optimizer about 3,000,000; median unspent gold falls from 1,620,000 to 860,000 and from 5,730,000 to 2,700,000. Nobody buys nails or planks with tokens: no purchase lacks them that late. The Optimizer owns all six Drive pieces in the third week and stops buying extra steps; Engaged Casual has five after four weeks. Levels and farmhouse tiers do not move. Results `6b1ecccb` without, `9e05e083` with. Over 14 days (20 seeds) all 60 runs match the approved baseline, because the drive is not open yet (`286df79c`). Reports: `farmerjack-sim/harvest-drive-dec23/`.
- **Harvest Drive in the approved set (Dec 23, 20 seeds, uncalibrated):** all 60 runs keep the values of the baseline before it (`ac63852b`), because the drive is not open within 14 days. No invalid states, deadlocks or reload failures. New approved baseline (20 seeds): results `286df79c`. Reports: `farmerjack-sim/approved-drive-dec23/`.
- **Hall, land and Harvest Drive together (Dec 23, 70 days, 5 seeds, uncalibrated, `approved,land`):** median unspent gold on day 70, against the hall and drive without land: Engaged Casual 311,000 (863,000), Idle Checker 43,000 (348,000), Optimizer 2,361,000 (2,703,000). Engaged Casual owns 7 parcels and is saving for the last (400,000); the Optimizer owns all 8 by day 24 and all six Drive pieces, and keeps piling up gold. The hall, levels and farmhouse tiers do not slow down. Results `4cf2b0a8`. Reports: `farmerjack-sim/land-hall-drive-70d-dec23/`.
- **The Museum's wings (Dec 23, 14 days, 5 seeds, uncalibrated, approved systems with and without `wings`, same seeds):** `approved` keeps the values of the baseline (`286df79c`) in all 15 runs. With `wings`, Engaged Casual gives 8 to 11 items and earns 1.0% less gold (3,265, standard error 2,396), the Optimizer gives 17 to 18 with no gold change beyond noise, and the Idle Checker is identical (level 16 to 17). No wing is full within 14 days, so how long a wing takes is not measured.
- **The research desk in the approved set (Dec 24, 20 seeds, uncalibrated, approved systems on the game before and after research, same seeds):** gold earned in 14 days does not move (Idle Checker +0.8 ± 1.8%, Engaged Casual -0.6 ± 1.1%, Optimizer +1.1 ± 1.1%), nor do levels, nails and planks. Studies collected by day 14: 1.4, 9.3 and 14.1 on average. Engaged Casual gives 17,600 ± 7,100 less gold to the Grange Hall by day 14. No invalid states, deadlocks or reload failures. New approved baseline (20 seeds, game `f4e9dfd`): results `c3ca4f5c`. Reports: `farmerjack-sim/approved-research-dec24/`; price tests: `farmerjack-sim/research-desk-dec24/`.
