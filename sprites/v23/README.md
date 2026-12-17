# v23: critters and living-ground decor

Critters all face RIGHT. Flip X for left. They are drawn at the 32px-tile scale, so a bird is about half a tile.

| v23 file | new | layout |
|---|---|---|
| bird.png | songbird | 80x32, 16x16 cells. Rows: robin, bluebird. Columns: hop1, hop2 (small jump), peck, fly1 (wings up), fly2 (wings down). The feet sit at the cell bottom on hop/peck frames |
| squirrel.png | squirrel | 96x24, 24x24 cells: idle (tail curled up), run1 (stretched), run2 (bunched), nibble (sitting, holding an acorn) |
| butterfly.png | butterflies | 16x24, 8x8 cells, seen from above. Rows: orange, blue, yellow. Columns: flap1 (open), flap2 (wings raised). Alternate them about every 120ms and drift the sprite |
| rabbit.png | bunny | 64x16, 16x16 cells: idle, hop1 (stretched), hop2 (in the air), twitch (one ear flicked) |
| duck.png | duck pair for the pond | 48x32, 16x16 cells. Rows: drake (mallard, green head), hen (brown). Columns: swim1, swim2 (bob), dip (tail up, head under). Each has a small ripple ring at the waterline; no water is drawn |
| ground_decor.png | living-ground decor | 288x32, 32x32 cells, same oblique look and bottom-on-tile origin as the other farm decor: flowers_pink, flowers_yellow, flowers_purple, mushroom_ring, grass_tuft1, grass_tuft2 (with seed heads), berry_bush, mossy_log, pond_reeds (cattails and a lily pad) |

atlas.json lists every frame. Singles are in sprites/.

## Farmhouse, Creamery, fanfare (second batch)

| v23 file | replaces / new | layout |
|---|---|---|
| farmhouse_v23.png | replaces v13/v17 farmhouse.png | 800x144: 5 frames of 160x144, bottom-centre origin (80,144). Same 2x-detail convention as before (show at 0.5). The house is about 17% bigger than in the 128x112 frames. Tiers: 0 Little Cabin (woodpile, stump with an axe, bucket), 1 Cozy Cottage (climbing roses, bench, sleeping cat, picket fence), 2 Farmhouse (porch, rocking chair, hanging baskets, window boxes, mat, potted steps, lantern), 3 Homestead (porch swing, wreath, twin lanterns, baskets, cat, birdhouse, dormer, flower bed), 4 Manor (window boxes on every window, ivy, wall lanterns, topiary urns, lamp posts, weathervane, 2 chimneys) |
| creamery.png | new (Creamery) | 288x96: creamery_site, creamery_built, creamery_working (96x96, origin px 48,80 like the museum). White siding, blue scalloped roof, a milk-bottle cupola, a striped awning over a cheese and butter shelf, a butter churn and milk cans. Working = dasher up, lit door and windows, creamy puffs and sparkles |
| items_v23.png | new | 64x32: bld_creamery, item_cream (a cream jug, spare if you want a product icon) |
| fanfare.png | new | 256x64: 4 frames of 64x64, front-on: golden ray burst growing (0), full (1), turning with confetti (2, 3), plus sparkles. The red ribbon banner has no text, so draw the tier name over it; the banner centre is about px (32,34) |

### Farmhouse alignment (frame px, 160x144 frame, before the 0.5 display scale)

Door = bottom-centre of the front door, on the ground line. Smoke = top of the chimney. Wall x = the left/right edge of the walls, porch included. Footprint = tiles wide x deep at the 0.5 display scale (1 tile = 32 display px).

| tier | name | door px | smoke px | wall x | footprint (tiles) |
|---|---|---|---|---|---|
| 0 | Little Cabin | (80, 125) | (114, 49) | 27-133 | 1.6 x 1 |
| 1 | Cozy Cottage | (80, 125) | (118, 48) | 21-139 | 1.8 x 1 |
| 2 | Farmhouse | (80, 125) | (39, 46) | 17-143 | 2.0 x 1 |
| 3 | Homestead | (80, 125) | (35, 44) | 12-148 | 2.1 x 1 |
| 4 | Manor | (80, 125) | (29, 25) and (131, 25) | 9-151 | 2.2 x 1 |

The door is at px (80,125) on every tier, so a path that meets the door keeps working through upgrades. Props such as the mailbox, woodpile and hedges reach a few px past the walls. atlas.json _notes.farmhouse_v23 has the same numbers.
