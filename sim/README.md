# FarmerJack simulator (`sim/`)

Headless gameplay simulation and balance testing for FarmerJack. It runs the **game's own rules** straight from `../src/js` in Node, with no Phaser and no browser, on a virtual clock and seeded randomness. Nothing in here ships with the game: `build.py` only bundles `src/`, and nothing in `src/` refers to `sim/`.

**Status: Phase 1 (core actions extracted).** Phase 0 built the loader, virtual clock, seeded randomness, invariants and fixtures. Phase 1 moved the rule half of the core player actions out of the scenes into `src/js/04b_rules.js` (planting, watering, harvesting, level-ups, villager orders, shipping bin, land, building placement, Mill bread, Hazel, fishing, woods), which the game and the simulator now both call, and split gameplay randomness from cosmetic randomness in the game. Still scene-only: see "Limitations".

## Quick start

Needs Node 18+ (tested on 22). No `npm install` for the Node part.

```sh
cd sim
npm test                 # loader, determinism, invariants, ledger, rules, browser parity, golden traces (~3 s)
npm run fixtures:check   # compare current rules with the committed golden traces
npm run progression      # 10 seeded players x 3 days from the post-tutorial save, every action via the game's rules
npm run example          # Phase 0 example: 20 seeded runs of a 7-day check-in week, report in sim/out/
```

Browser tools (drive the real game in headless Chromium) need Playwright and a static server on the repo root:

```sh
python3 -m http.server 8765          # from the repo root, in another terminal
cd sim
npm run browser:saves                # re-make fixtures/saves/post-tutorial.json with the game's own code
npm run browser:capture              # re-capture fixtures/actions/*.json (only before a refactor!)
npm run browser:check                # compare the live game against fixtures/actions (refactor gate)
npm run browser:saves-roundtrip      # headless saves after 3 days of play load in the real game unchanged, and back
npm run browser:play-existing        # plays an existing save through the real scenes (farm, order, Mill, real fishing, woods)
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

## How it stays accurate

- **One source of rules.** Tables and functions come from `src/js` at load time. The simulator must never copy a formula, cost, reward or table. Code in `sim/` may only decide *what a player does*, *when*, and *what to measure*.
- **Exports are discovered, not listed.** The loader finds top-level declarations in the loaded files and keeps the ones that really exist, so new game functions appear in `api` automatically. If core names disappear or the `{ }` wrapper changes, it fails loudly.
- **Files loaded:** `00_config`, `01_art` (farm layout data only), `03_state`, `04_systems`, `04b_rules`. Scene files (`05`+) need Phaser.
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
| `stamina-cap` | Fishing stamina, woods energy, mine energy within 0..max |
| `level-matches-xp` | Level never ahead of XP |
| `unlock-gates` | Mill, Coop, Barn, Kitchen, expansions, fishing, woods, mine, Blacksmith never used before their unlock level |
| `claims-within-earned` | Achievement and fish journal rewards never claimed beyond what was earned |
| `valid-save` | Save version 2, plain JSON, no NaN/Infinity |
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

- `config/targets.json`: what we want (for example "Mill built within the first hour", "~L19 by day 7"), each with its source. Never read when playing; Phase 2 reports compare results against it.
- `config/profiles/*.json`: how a player behaves: session schedule, real seconds per action and menu, mistake rate, build priorities, minigame skill by rarity, monetization. Draft schema for Phase 2.
- `lib/config.js` rejects keys that look like game rules (`cost`, `price`, `reward`, `grow`...) in either file.

## Limitations (after Phase 1)

- **Still scene-only (not callable headless):** mine (`MineWorld` hits/breaks, `MineUI`), Coop/Barn/Kitchen/Loom/Creamery collect buttons, building upgrades (`openUp`), tools and the Blacksmith, quest and achievement claims, festival gifts and prizes, wagon, peddler, pet adopt/level/reroll, greenhouse, farmhouse tiers, decorations, town (shops, board, restoration, jeweler, wishing well), guides.
- **Gameplay rolls still on `Math.random` in scenes:** the town wishing well reward (`09_town.js` `wish`), fishing bite delay and reel fish movement (`10_fishing.js`; they shape the minigame, which profiles model as a success chance), shooting-star timing (`08_ui.js` `starTick`). Everything else left on `Math.random` in scenes is visual.
- **Guides and tutorials** (Mill guide steps, woods/fishing intro flags, hint queue) are scene state; headless runs set the end-of-guide flags directly.
- `questDaily` still shuffles with `sort(() => grand() - .5)`; the number of rolls depends on the JS engine's sort (V8 vs Safari). Tracked as a separate gameplay fix, unchanged on purpose.
- Iron Axe plank chance (.06) is below Sharp Copper (.07). Tracked as a separate gameplay fix, unchanged on purpose.
- Level-ups: the scene still checks them after its coin/level animation timers; headless runs call `levelUps()` right after the action (same rule, same result, no delay).
- Browser captures take ~45 s per case (3 runs) and need a local server; they are a refactor gate, not a per-commit test. `test/parity.test.js` (fast) runs on every `npm test`.
- Action times in profiles are uncalibrated guesses; pace needs calibration against Playwright runs and Rob's playtests (Phase 2).
