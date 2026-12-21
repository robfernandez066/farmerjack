# Design review build (Dec 21, 2026): progression and economy impact

Rob's Dec 20 playtest decisions, built on branch `claude/project-thread-k5rncp`. This file records what each change
is meant to do to progression and the economy, what the simulator models, and the measured before/after.
No gold, plank or nail value was changed beyond what Rob decided (listed below).

## Changes and intended impact

| Change (Rob's decision) | Values | Intended impact |
|---|---|---|
| Every building is free in gold (Mill, Coop, Barn, Jam Kitchen, Creamery, Museum, Greenhouse, Loom, Bakery) | fees 150 / 300 / 600 / 800 / 600 / 1500 / 2000 / 1500 -> 0 | No hint can sit unfinishable waiting for gold. Removes 1,050-2,450 gold of early spending in the sim; upgrade tiers unchanged |
| Clearing trees, bushes, rocks, stumps is free | tree 60 -> 0 (all clearing 0) | Small early gold saving |
| Mill grinds flour, flat 3 per batch; Mill levels only add slots (speed-ups removed) | 3 wheat -> 3 flour, 5 min a batch (same wheat and time as the old 3 wheat -> 1 bread) | Mill becomes an ingredient step |
| New Bakery (free, 3 slots, no tiers) bakes bread and, by level, pie / honey cake / cornbread / blueberry pie / muffin / cocoa cake (moved from the Jam Kitchen) | recipes that used wheat use the same amount of flour | Second production chain at the old wheat cost |
| Bruno orders only flour, small amounts | 2-4 flour | Ties Bruno to the Mill |
| Villager orders can ask for anything the player can make; crop amounts follow grow time and level | wheat at L5 about 8-16, turnips 4-7 | Orders track what the player has unlocked |
| Multi-item orders, all or nothing, +15% | about 1 in 4 from level 5, always two items, each line at full single-order pay | More varied orders |
| Hazel, Town Board, Mabel ask only for items made at least once | amounts unchanged (Hazel 6+L, Board flat 30); an item never made is left out | No request for something never produced |
| First egg, first wool, first Jam Kitchen cook take normal time | egg first 15 s -> 4 min | Slightly slower first collection |
| Creamery unlocks on the first milk, not at a level | | Earlier for players who build the Barn early |
| Pete "All done", bubbles, pet bed, popups, layout planner | | No economy effect |

### New values for Rob to confirm (needed for the flour/Bakery chain to work)

- Flour: 3 wheat -> 3 flour per Mill batch, 5 min (the old bread batch time). Sells for 3 gold (same as wheat), 1 XP each.
- Bread: 3 flour, 4 min in the Bakery (first loaf 15 s). Together that keeps the old 3 wheat per loaf.
- Baked goods: flour replaces wheat one for one (pie 3, honey cake 3, cornbread 2, blueberry pie 2, muffin 2, cocoa cake 2).
- Bruno's flour orders: 2-4 flour. At 3 gold a flour these pay little, so a flour price above wheat may be wanted.
- Mill upgrades no longer speed up batches (the 0.75x / 0.6x tiers are gone; Rob: levels only add slots). The level 10 upgrade (5 slots -> 5) now adds nothing: its slot count is Rob's call.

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
| Engaged casual | -3.3% | -4.4% (buildings -2,450) | +2.0% | +0.4% | 0 | 26 -> 26 | 7 -> 6 |
| Idle checker | -10.4% | -9.1% (buildings -1,050) | +2.0% | -0.8% | -9% (22 -> 20) | 16 -> 16 | not reached |
| Optimizer | -2.7% | -1.0% | +1.6% | 0 | 0 | 34 -> 34 | 4 -> 4 |

With the approved Phase 3A systems on: gold earned engaged casual -5.2%, idle checker -11.2%, optimizer -2.7%;
XP -1.2% to +2.1%; planks within 1.5%; nails unchanged except idle checker 21 -> 18; level at end unchanged
except engaged casual 27 -> 26. No deadlocks and no invalid states in any run, before or after.

Where the gold moved: bin sales of goods fell (engaged casual -17,000, optimizer -34,000 with systems none)
because bread now takes a Mill batch, a Bakery slot and two collections. Villager orders earn more
(+3,600 and +6,300). Building fees saved 1,050-2,450.

Flagged for Rob (not changed): the idle checker earns about 10% less gold in 14 days. Bread price, Bakery time
or flour per batch would be the levers. Profiles are uncalibrated, so this is a direction, not a calibrated number.
