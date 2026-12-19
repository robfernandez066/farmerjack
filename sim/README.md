# FarmerJack simulator (`sim/`)

Headless gameplay simulation and balance testing for FarmerJack. It runs the **game's own rules** straight from `../src/js` in Node, with no Phaser and no browser, on a virtual clock and seeded randomness. Nothing in here ships with the game: `build.py` only bundles `src/`, and nothing in `src/` refers to `sim/`.

**Status: Phase 0 (foundation).** The loader, virtual clock, seeded randomness, invariant checks, regression fixtures and docs are in place. Player actions that still live inside scene/menu code (harvest, orders, bin, building, fishing catch, chopping...) cannot be simulated headless yet; Phase 1 moves their rule halves into plain functions. See "Limitations" and the assessment doc.

## Quick start

Needs Node 18+ (tested on 22). No `npm install` for the Node part.

```sh
cd sim
npm test                 # loader, determinism, invariants, config, golden traces (35 tests, ~2 s)
npm run fixtures:check   # compare current rules with the committed golden traces
npm run example          # 20 seeded runs of a 7-day check-in week, report in sim/out/
```

Browser tools (drive the real game in headless Chromium) need Playwright and a static server on the repo root:

```sh
python3 -m http.server 8765          # from the repo root, in another terminal
cd sim
npm run browser:saves                # re-make fixtures/saves/post-tutorial.json with the game's own code
npm run browser:capture              # re-capture fixtures/actions/*.json (only before a refactor!)
npm run browser:check                # compare the live game against fixtures/actions (refactor gate)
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
| `lib/traces.js`, `tools/fixtures.js` | Golden traces of the pure rules and the check/update tool |
| `lib/config.js`, `config/` | Balance targets and player profiles (kept apart from game rules) |
| `browser/` | Real-game harness, save export, action captures |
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
sim.act('bake', (api) => api.millAdd()); // a player action through the game's own rule, then checked
sim.advance(8 * HOUR);                   // time passes; the game's catch-up rules run; checks run
sim.violations;                          // [] when every invariant held
sim.exportSave();                        // exactly what the game would store
sim.checkReload();                       // save loads back unchanged in a fresh game copy
```

`new Simulation()` without `save` starts a brand-new farm (mid-tutorial). Options: `seed`, `start` (ms or ISO), `save` (object or JSON string), `strict` (throw on first violation), `tz` (default `America/New_York`).

## How it stays accurate

- **One source of rules.** Tables and functions come from `src/js` at load time. The simulator must never copy a formula, cost, reward or table. Code in `sim/` may only decide *what a player does*, *when*, and *what to measure*.
- **Exports are discovered, not listed.** The loader finds top-level declarations in the loaded files and keeps the ones that really exist, so new game functions appear in `api` automatically. If core names disappear or the `{ }` wrapper changes, it fails loudly.
- **Files loaded:** `00_config`, `01_art` (farm layout data only), `03_state`, `04_systems`. Scene files (`05`+) need Phaser. Phase 1 adds a rules file to `HEADLESS_FILES` in `lib/loader.js`.
- **UI and sound calls** made by rules go to recording stand-ins (`sim.log`), never run.

## Time

The game reads time through `now() = Date.now() + st.toff` and stores growth, production and stamina as absolute timestamps. The sandbox `Date.now()` is the virtual clock, so `advance()` is exactly "time passed" to the game. The simulator never touches `st.toff` (that is the in-game dev time skip). The process timezone is pinned (default Eastern) because day/night uses the device's local hour; daily resets already use Eastern Time in the game.

## Randomness

Each run has named streams derived from its seed: `gameplay` and `cosmetic`. Drawing from one never moves the other (tested).

- **Phase 0:** the game has a single `Math.random`. The loaded rule files are gameplay code, so the sandbox `Math.random` is the `gameplay` stream.
- **Phase 1 (Rob's requirement):** the extraction gives gameplay rolls their own generator in the game (for example `G.rng()`, falling back to `Math.random` in the live game), and the simulator binds it to `gameplay`; `Math.random` becomes `cosmetic`. Then particles and animations can never shift an outcome.
- **Browser captures** force `Math.random()` to a constant (0.001, 0.5, 0.999) during the action, for game code only; Phaser internals keep a seeded stream because they need unique texture keys. With a constant, every roll's outcome is independent of how many cosmetic rolls happen, and the three values cover both sides of every `Math.random() < chance` branch.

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
| `save-reload-stable` | `checkReload()`: an exported save loads back unchanged (skipped mid-tutorial, where `loadState` restarts the tutorial by design) |

**Known limits of two checks (expanded in Phase 1):**

- `spend-within-means` only sees the net change in gold, planks and nails over one step. It cannot catch an overcharge that stays within the player's means, a purchase paid with the wrong resource, or a spend hidden by a reward in the same step.
- `no-duplicate-rewards` only sees claim flags flipping back to unclaimed. It cannot see the same reward paid twice while its flag stays set, or rewards that have no flag (orders, Hazel's request, festival prizes).

Phase 1 actions return explicit results (`{ok, spent, gained, source}`), the simulator records each one as a transaction, and action-specific checks compare them with the costs and rewards in the game's tables and make sure each claimable source pays once.

Add one: append to `STATE` or `TRANSITION` in `lib/invariants.js`, add a test in `test/invariants.test.js` that breaks it on purpose.

## Regression baseline (before Phase 1 refactoring)

Two layers, both committed:

1. **Golden traces** (`fixtures/golden/`, Node, ~0.3 s): seeded runs of the existing pure rules: XP table and unlock levels, fish rolls per rod, tree rolls per axe, mine rolls per pick, 35 days of calendar/weather/festivals/quests/Hazel requests, offline stamina refill, Mill/Coop/Kitchen production, welcome-back recap, `pay()` purchases, old-save migration. `npm run fixtures:check` must stay clean through Phase 1. A deliberate balance change shows up here: run `npm run fixtures:update` and commit the reviewed diff with the change.
2. **Action captures** (`fixtures/actions/`, browser): the scene-embedded actions run in the real game from the game-made post-tutorial save, recording every save field each one changes, at three constant random values. Captured today: plant, plant with seed auto-buy, water, harvest, golden harvest with level-up, buy expansion, refused expansion.

Phase 1 workflow per system: (a) add capture cases for it and capture **before** touching code; (b) move the rule half into the rules file; (c) `npm run browser:check` must report SAME; (d) call the new rules function in Node from the same state with the same constant and compare with the capture (proves the simulator and the game run identical rules); (e) add golden traces for the new function.

## Targets and profiles

- `config/targets.json`: what we want (for example "Mill built within the first hour", "~L19 by day 7"), each with its source. Never read when playing; Phase 2 reports compare results against it.
- `config/profiles/*.json`: how a player behaves: session schedule, real seconds per action and menu, mistake rate, build priorities, minigame skill by rarity, monetization. Draft schema for Phase 2.
- `lib/config.js` rejects keys that look like game rules (`cost`, `price`, `reward`, `grow`...) in either file.

## Limitations (Phase 0)

- Player actions inside scenes are not callable headless yet: farming, orders and order scheduling, shipping bin, building/upgrading, level-up (`UI.checkLevel`), fishing cast/catch/sell, chopping, mining, town. Phase 1.
- `Math.random` is not yet split in the game, so a seeded run's exact roll order can change when gameplay code adds or removes a roll. Golden traces will flag it.
- `questDaily` shuffles with `sort(() => Math.random() - .5)`; the number of rolls depends on the JS engine's sort, so seeded quest picks match Chrome/Node (V8) but not Safari.
- Some game logic waits on animations (level-up after the coin flight or an 800 ms timer, villager walk-in). Phase 1 makes these explicit steps.
- Browser captures take ~3 s per run and depend on a local server; they are a refactor gate, not a per-commit test.
- The simulator's pace still needs calibration against real play (profiles + Rob's playtests).
