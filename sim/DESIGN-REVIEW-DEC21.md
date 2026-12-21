# Design review build (Dec 21, 2026): progression and economy impact

Rob's Dec 20 playtest decisions, built on branch `claude/project-thread-k5rncp`. This file records what each change
is meant to do to progression and the economy, what the simulator models, and the measured before/after.
No gold, plank or nail value was changed beyond what Rob decided (listed below).

## Changes and intended impact

| Change (Rob's decision) | Values | Intended impact |
|---|---|---|
| Every building is free in gold (Mill, Coop, Barn, Jam Kitchen, Creamery, Museum, Greenhouse, Loom, Bakery) | fees 150 / 300 / 600 / 800 / 600 / 1500 / 2000 / 1500 -> 0 | No hint can sit unfinishable waiting for gold. Removes 1,050-2,450 gold of early spending in the sim; upgrade tiers unchanged |
| Clearing trees, bushes, rocks, stumps is free | tree 60 -> 0 (all clearing 0) | Small early gold saving |
| Mill grinds flour; Mill levels only add slots (speed-ups removed) | 6 wheat -> 6 flour per slot, 5 min; slots 3/5/6/7 (Rob, Dec 21 option B) | Mill becomes an ingredient step with spare flour |
| New Bakery (free, no tiers) bakes bread and, by level, pie / honey cake / cornbread / blueberry pie / muffin / cocoa cake (moved from the Jam Kitchen) | slots = the Mill's slots; bread 3 flour, 4 min; recipes that used wheat use the same amount of flour | Bread output close to the old rate |
| Bruno orders only flour | 6 or 9 flour at 15 gold a flour (Rob, Dec 21) | Flour orders pay like an ingredient for bread |
| Villager orders can ask for anything the player can make; crop amounts follow grow time and level | wheat at L5 about 8-16, turnips 4-7 | Orders track what the player has unlocked |
| Multi-item orders, all or nothing, +15% | about 1 in 4 from level 5, always two items, each line at full single-order pay | More varied orders |
| Hazel, Town Board, Mabel ask only for items made at least once | amounts unchanged (Hazel 6+L, Board flat 30); an item never made is left out | No request for something never produced |
| First egg, first wool, first Jam Kitchen cook take normal time | egg first 15 s -> 4 min | Slightly slower first collection |
| Creamery unlocks on the first milk, not at a level | | Earlier for players who build the Barn early |
| Pete "All done", bubbles, pet bed, popups, layout planner | | No economy effect |

### Values set with Rob (Dec 21, option B)

- Mill: 6 wheat -> 6 flour per slot in 5 min; slots 3/5/6/7 by level; no speed-ups.
- Bakery: as many slots as the Mill; bread 3 flour, 4 min (first loaf 15 s).
- Flour sells for 3 in the bin (same as wheat), 1 XP. Bruno asks for 6 or 9 flour and pays 15 gold a flour.
- Baked goods use flour one for one where they used wheat.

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
| Engaged casual | +2.2% | -3.4% (buildings -2,450) | +6.5% | +0.9% | 0 | 26 -> 27 | 7 -> 6 |
| Idle checker | -0.8% | -13.6% (buildings -1,050) | +5.5% | -1.7% | -18% (22 -> 18) | 16 -> 16 | not reached |
| Optimizer | +1.3% | -1.3% | +5.8% | 0 | 0 | 34 -> 35 | 4 -> 4 |

With the approved Phase 3A systems on: gold earned engaged casual -2.3%, idle checker +0.6%, optimizer +1.0%;
XP +2.7% to +8.1%; planks within 3.4%; nails unchanged except idle checker 21 -> 17. No deadlocks and no
invalid states in any run, before or after.

Where it moved: villager orders earn more (engaged casual +5,000, optimizer +7,700 with systems none), bin
goods a little less, building fees saved 1,050-2,450. XP rises from flour collection and bread.

Idle checker nails: it completes about 9 of Hazel's requests in 14 days instead of 11. With 6 wheat per Mill
slot its empty slots reserve more wheat, so the simulated idle player plants wheat before Hazel's third crop
(turnip/strawberry/pumpkin) and her requests wait longer. Bread is not what holds them up. Not changed: this is
the simulated player's planting priority plus the new wheat demand.

Open for Rob: idle checker nails 22 -> 18 in 14 days (gold is back within 1%). Profiles are uncalibrated, so this is a
direction, not a calibrated number.
