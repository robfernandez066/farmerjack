# v22 art round: Sheep + Loom, then the Mine

| v22 file | replaces / new | layout |
|---|---|---|
| sheep.png | new | 128x128, 32x32 cells. Rows: down, left, right, up. Columns: idle, walk1, walk2, sheared (pink, a few tufts left). Same "pet" scale as the v21 pig and the v11 cows |
| loom.png | new (Loom building) | 288x96: loom_site, loom_built, loom_working (96x96, origin bottom-centre px 48,80 like the museum). Open-front shed with a red scalloped roof; working = taller cloth, shuttle moved, wool fluff + sparkles |
| items_v22.png | new | 160x32: item_wool, item_cloth, item_rug, item_sweater, bld_loom |

atlas.json lists every frame. Singles are in sprites/.

## Mine set (group 3)

| v22 file | replaces / new | layout |
|---|---|---|
| mine_bg.png | new | 64x16, four 16x16 seamless tiles: mine_floor, mine_floor2 (a copper fleck, mix in now and then), mine_wall (solid rock seen from above), mine_backwall (rock face, warm glints) |
| mine_support.png | new (optional prop) | 32x48 timber support frame with a hanging lamp; stand it on the back-wall line |
| ore_rock.png | new | 256x320, 64x64 cells. Rows: stone, copper, iron, gold, gem. Columns: idle, crack1, crack2, broken (rubble with the loot showing). Origin like the lumber tree: bottom-centre sits on the ground |
| miner.png | new (Gemma the Miner, name is a guess) | 96x192, 32x48 villager layout: rows down/left/right/up x idle/walk1/walk2. Chibi like the v17 villagers: yellow hard hat with a headlamp, dark braids, blue jacket, brown overalls, pickaxe in hand |
| mine_stall.png | new | 128x96: mine_stall_back, mine_stall_front (64x96 each). Draw the Miner between them like the fish/lumber stalls |
| farmer_mine.png | new | 480x80, 96x80 frames like farmer_chop: idle, windup, swing, hit, celebrate. Pick-tip px per frame in atlas.json _notes.farmer_mine_pick_tip_px |
| mine_items.png | new | 224x32: ore_copper, ore_iron, ore_gold, gem_amethyst, gem_emerald, gem_ruby, pickaxe |
| hud_pick.png | new | 32x32 HUD icon, same style as icon_hammer |
