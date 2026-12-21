# Design review build (Dec 21, 2026): progression and economy impact

Rob's Dec 20 playtest decisions, built on branch `claude/project-thread-k5rncp`. This file records what each change
is meant to do to progression and the economy, what the simulator models, and the measured before/after.
No gold, plank or nail value was changed beyond what Rob decided (listed below).

## Changes and intended impact

| Change (Rob's decision) | Values | Intended impact |
|---|---|---|
| Every building is free in gold (Mill, Coop, Barn, Jam Kitchen, Creamery, Museum, Greenhouse, Loom, Bakery) | fees 150 / 300 / 600 / 800 / 600 / 1500 / 2000 / 1500 -> 0 | No hint can sit unfinishable waiting for gold. Removes 1,050-2,450 gold of early spending in the sim; upgrade tiers unchanged |
| Clearing trees, bushes, rocks, stumps is free | tree 60 -> 0 (all clearing 0) | Small early gold saving; layout freedom |
| Mill grinds flour, flat 3 per batch; Mill level only adds slots | 4 wheat -> 3 flour (was 3 wheat -> 1 bread); first batch 15 s | Mill becomes an ingredient step, not an end product |
| New Bakery (free, 3 slots, no tiers) bakes bread and, by level, pie / honey cake / cornbread / blueberry pie / muffin (moved from the Jam Kitchen) | bread = 2 flour, 4 min; first loaf 15 s | Second production chain; a loaf uses a little less wheat than before (about 2.7 vs 3) but needs two buildings and two collections |
| Bruno orders only flour (small amounts) | 2-4 flour | Ties Bruno to the Mill |
| Villager orders can ask for anything the player can make at their level; crop amounts follow grow time and level | wheat at L5 about 8-16, turnips 4-7 | Orders track what the player has unlocked |
| Multi-item orders, all or nothing, +15% | 1 in 4 from L5, 1 in 3 from L12 (30% of those ask 3 items); line scale 1 / 0.55 / 0.4 | More varied orders without paying more per item than single orders |
| Hazel, Town Board, Mabel ask only for items made at least once | Hazel amounts by grow time; Board max(8, 30 x sqrt(120/grow)) | No request for something the player has never produced |
| First egg, first wool, first Jam Kitchen cook take normal time (forced tutorial steps keep the short cycle) | egg first 15 s -> 4 min | Slightly slower first collection |
| Creamery unlocks on the first milk, not at a level | | Earlier for players who build the Barn early |
| Pete "All done", decline/thank-you bubbles, pet bed, popups, layout planner | | No economy effect |

## Simulator coverage

- Modelled: free buildings and clearing (read from the game's tables), flour Mill, Bakery placement (free, once the
  Mill has made flour, like the game's guide) and bread baking, bake recipes, multi-item orders (all lines must be in
  stock; `declineOrderWaitSeconds` checks every line), made-once requests for Hazel and the Town Board.
- New invariant `design-review-state`: made-once counts, one Bakery and only with a Mill, Bakery queue within its
  slots, order lines valid. New ledger entries: `actCollectFlour`, `actPedDone`; `actFulfilOrder` checks every line.
- Not modelled (unchanged limitation): Pete the Peddler (including All done), pet adoption, Loom, Greenhouse, Museum,
  speech bubbles, layout planner. Bakery recipes other than bread are made only when an order or Hazel needs them.
- Sim player fix found by the regression: the Bakery's free slots are filled with bread only after the order and
  Hazel's needs (otherwise a cornbread order could wait for days behind bread).

## Measured impact (20-seed regression, standard config, 14 days, seeds 1-20)

Before = `main` at 30a4e8c, after = this branch. Reports and full comparisons:
`/mnt/project-files/farmerjack-sim/design-review-dec21/` (historical `--systems none` and `--systems approved`).
These after reports are the new baseline; the earlier phase reports are kept as they were.

| Profile (systems none) | Gold earned | Gold spent | XP | Planks | Nails | Level at end | Level 19 day |
|---|---|---|---|---|---|---|---|
| Engaged casual | -1.3% | -4.4% (buildings -2,450) | +1.6% | +2.2% | 0 | 26 -> 26 | 7 -> 6 |
| Idle checker | -10.2% | -13.5% (buildings -1,050) | -6.0% | 0 | -9.1% (22 -> 20) | 16 -> 16 | not reached |
| Optimizer | -2.4% | -1.9% | +1.0% | +0.7% | 0 | 34 -> 34 | 4 -> 4 |

With the approved Phase 3A systems on: engaged casual gold earned -5.1%, idle checker -9.6%, optimizer -3.5%;
XP within -2.8% to +0.6%; planks and nails within 5%; levels unchanged except engaged casual 27 -> 26.
No deadlocks and no invalid states in any run, before or after.

Where the gold moved: bin sales of goods fell most (engaged casual -6,780, optimizer -9,618) because bread now
needs flour from the Mill and a Bakery slot. Villager order income is within about 3% for the two active profiles (idle checker -9%, it fills fewer orders). Building fees saved
1,050-2,450. The idle checker loses most because it collects production rarely and the two-step bread chain
gives it less to sell.

Flagged for Rob (not changed): the idle checker earns about 10% less gold in 14 days. Bread's price, Bakery
time or flour per batch would be the levers if that should be restored. Profiles are uncalibrated, so this is a
direction, not a calibrated number.
