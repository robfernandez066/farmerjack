# v20 charm pass round 2: drop-in replacements

Every file below keeps the frame layout of the file it replaces: same size, same cell grid, same frame order. Swap the path and you're done.

| v20 file | replaces | layout |
|---|---|---|
| chars/mabel.png | v12/mabel.png | 96x192, 32x48 cells, rows down/left/right/up x idle/walk1/walk2 (v17 chibi style) |

Mabel's headshot already lives in v18/portraits.png (row 10) in the v18 style, so it needs no change.
| crops.png | sprites/crops.png | 128x144, 32x48 cells, rows turnip/carrot/wheat x seed/sprout/growing/ripe |
| crops_v5.png | crops5/crops_v5.png | 128x96, rows pumpkin/strawberry x 4 stages |
| crops_v17.png | v17/crops_v17.png | 128x96, rows corn/blueberry x 4 stages |
| items.png | sprites/items.png | 96x64. The bottom row (item_turnip, item_carrot, item_wheat) is redrawn; the tools row is unchanged |
| produce_v5.png | crops5/produce_v5.png | 64x32: item_pumpkin (squat), item_strawberry |
| seed_packets.png | crops5/seed_packets.png | 160x32: seeds_turnip, carrot, wheat, pumpkin, strawberry |
| seeds_v17.png | v17/seeds_v17.png | 64x32: seeds_corn, seeds_blueberry (same packet style) |
| items_v7.png | v7/items_v7.png | 192x32: item_egg (in a nest) and item_custard (ramekin with a caramel top) are redrawn; the bubbles, quest and bld_coop are unchanged |
| items_v14.png | v14/items_v14.png | 416x32: item_honey_cake (honeycomb on top, no bee/candle look) and the 5 golden produce are redrawn; the rest are unchanged |

mill/mill_items.png (bread, flour, bld_mill) already read well at 1x, so it is not replaced.
| fishing/<same name>.png | fishing/<same name>.png | Fishing screen drop-ins with identical sizes: water_0..3, all 12 shore_* tiles, dock_start/mid/end + dock.png, lily_pad, lily_pads_small, lily_pad_flower + lily_pads.png, reeds, reeds_small, pond_rock + pond_props.png, stall_back/stall_front + stall.png. Water gets twinkles; shores get a pebble lip on the water side and daisies; the dock gets plank grain and rope-wrapped posts; lily pads get veins and a pink bud; the reeds get a dragonfly; the rock gets flowers; Gus's stall gets a lantern and flower pots |
| lumber/forest_ground.png | lumber/forest_ground.png | 128x32: floor, floor_leaves, floor_clover, path. Daisies on the floors, stepping stones on the path |
| lumber/forest_bg.png | lumber/forest_bg.png | 128x96: bg_pine, bg_oak (leaf highlights, a tiny mushroom) |
| lumber/forest_props.png | v15/forest_props.png (and lumber/forest_props.png) | 224x48: bush (flowers), bush_berry (v15 centred berries), fern, mushrooms, mushrooms_glow (now blue toadstools, no drippy look), rock_mossy (flowers), log_pile (moss + mushroom) |
| lumber/lumber_stall.png | lumber/lumber_stall.png | 128x96: lstall_back, lstall_front (+ lantern, flower pots) |
| lumber/tree.png | v15/tree.png | 640x96, 10 frames. Frames 0-6 (idle, chop1-3, shake_l/r, stump) are redrawn with leaf highlights and daisies + a mushroom at the roots; frames 7-9 (saplings, dug) are unchanged from v15. The base is in the same spot |
