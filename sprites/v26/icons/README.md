# v26 icon pass (rugged, one size)

Every icon is a 32x32 frame. The art is fitted to a 26px box plus a 1px outline, so there's 2px of padding on each side. The one exception is `dot`, a 14px badge centred in the frame. Draw all icons at a single whole-number size (ICON_PX), with no per-key scale.

## Batch 1: HUD and menu icons

**hud_icons.png** is a drop-in for sprites/v13/hud_icons.png. It's 256x128, 8 columns by 4 rows, with the same frame order:

| Frame | Icon |
|---|---|
| 0 | gear |
| 1 | hudFish |
| 2 | hudAxe |
| 3 | icShop |
| 4 | heartBig |
| 5 | icDeco |
| 6 | icPaw |
| 7 | recBook |
| 8 | hudTown |
| 9 | icX |
| 10 | icXr |
| 11 | arrowL |
| 12 | tv |
| 13 | icPlay |
| 14 | lock / lockOn |
| 15 | lockOff |
| 16 | icReroll |
| 17 | reset |
| 18 | star |
| 19 | coin (drop its .72 scale) |
| 20 | hudSpring |
| 21 | icSun |
| 22 | hudAutumn |
| 23 | hudWinter |
| 24 | plus |
| 25 | dot (badge, drop its .7 scale) |
| 26 | note |
| 27 | hudSound |
| 28 | hand |

Single 32x32 drop-ins:

| File | Replaces |
|---|---|
| icon_hammer.png | sprites/v21/icon_hammer.png (icBuild) |
| hud_pick.png | sprites/v22/hud_pick.png (hudPick) |
| seed_bag.png | the v17 seed_bag.png (icSeedBag) |

More batches will follow in this folder: items/produce/seeds/goods, then building, character and pet icons.

## Batch 2: items, produce, seeds, cooked goods, tools, ores and gems

Each file below is a drop-in copy of the old sheet, with the same size, frame layout and file name. Only the listed frames are redrawn; any other frames are kept as they were. Swap the load path to `sprites/v26/icons/<file>`.

| New file | Replaces | Redrawn frames (frame:key) |
|---|---|---|
| mine_items.png | sprites/v22/mine_items.png | 0:item_ore_copper, 0:ore_copper, 1:item_ore_iron, 1:ore_iron, 2:item_ore_gold, 2:ore_gold, 3:gem_amethyst, 3:item_gem_amethyst, 4:gem_emerald, 4:item_gem_emerald, 5:gem_ruby, 5:item_gem_ruby, 6:pickaxe |
| items_v22.png | sprites/v22/items_v22.png | 0:item_wool, 1:item_cloth, 2:item_rug, 3:item_sweater |
| items_v21.png | sprites/v21/items_v21.png | 1:item_lavender, 2:seed_lavender, 3:item_soap |
| item_truffle.png | sprites/v21/item_truffle.png | 0:item_truffle |
| produce_v17.png | sprites/v17/produce_v17.png | 0:item_corn, 1:item_blueberry, 2:item_cornbread, 3:item_bpie |
| items_v19.png | sprites/v19/items_v19.png | 0:item_sunflower, 1:seed_sunflower, 2:item_muffin, 4:item_comm |
| seeds_v17.png | sprites/v20/seeds_v17.png | 0:seed_corn, 1:seed_blueberry |
| items_v7.png | sprites/v20/items_v7.png | 0:item_egg, 1:item_custard, 4:ui_quest |
| produce_v5.png | sprites/v20/produce_v5.png | 0:item_pumpkin, 1:item_strawberry |
| seed_packets.png | sprites/v20/seed_packets.png | 0:seed_turnip, 1:seed_carrot, 2:seed_wheat, 3:seed_pumpkin, 4:seed_strawberry |
| mill_items.png | sprites/mill/mill_items.png | 0:item_bread, 1:item_flour |
| items_v6.png | sprites/v6/items_v6.png | 0:item_jam, 1:item_preserve, 3:nails_bundle, 4:nails_box |
| items_v23.png | sprites/v23/items_v23.png | 1:item_cream |
| items_v11.png | sprites/v11/items_v11.png | 0:item_milk, 1:item_cheese, 2:item_butter, 3:item_hay |
| friendship.png | sprites/v8/friendship.png | 2:giftBox, 3:recipeCard, 4:ribbon, 5:item_stew, 6:item_pie |
| lumber_items.png | sprites/lumber/lumber_items.png | 0:ilog, 1:iplank, 2:inails, 3:iaxe, 4:iaxe1, 5:iaxe2 |
| items_v14.png | sprites/v20/items_v14.png | 0:item_honey, 1:item_honeycake, 2:gold_turnip, 3:gold_carrot, 4:gold_wheat, 5:gold_pumpkin, 6:gold_strawberry, 7:chestC, 8:chestO, 9:icCal, 10:streakGift, 11:item_apple, 12:item_peach |
| fest_ui.png | sprites/v9/fest_ui.png | 0:icFest, 1:icBasket, 2:icTrophy, 3:icBook |
| items.png | sprites/v20/items.png | 0:dibber, 1:can, 2:scythe, 3:item_turnip, 4:item_carrot, 5:item_wheat |

Not in this batch: the building cards (bld_*, b_*), ljack, pet/shop/recipe UI, wagon/compost UI, weather icons and friendship hearts. They come in batch 3.

## Batch 3: building cards, characters, pet, shop, recipe, wagon and hearts

Drop-in sheets use the same format as batch 2. Only the listed frames are redrawn.

| New file | Replaces | Redrawn frames (frame:key) |
|---|---|---|
| items_v19.png | sprites/v19/items_v19.png | 3:bld_greenhouse |
| items_v21.png | sprites/v21/items_v21.png | 4:bld_museum |
| items_v22.png | sprites/v22/items_v22.png | 4:bld_loom |
| items_v23.png | sprites/v23/items_v23.png | 0:bld_creamery |
| mill_items.png | sprites/mill/mill_items.png | 2:bld_mill |
| pet_ui.png | sprites/v10/pet_ui.png | 0:petBowl, 1:petBed |
| pet_mat.png | sprites/v10/pet_mat.png | 0:mat_scale, 1:mat_pearl, 2:mat_charm, 3:slotOpen, 4:slotLocked, 8:pawStar |
| shop_ui.png | sprites/v6/shop_ui.png | 1:icAdSkip, 2:icAuto, 3:ui_refill_fish, 4:ui_refill_lumber, 5:ui_bonus_gold |
| recipe_ui.png | sprites/v12/recipe_ui.png | 1:recUnknown, 2:recCook, 3:recOk, 4:recNo |
| wagon_ui.png | sprites/v24/wagon_ui.png | 0:crateE, 1:crateF, 2:icWagon, 3:icComp |
| friendship.png | sprites/v8/friendship.png | 0:heartBig |

New sheets (repoint these keys):

| New file | Frames (frame:key) | Note |
|---|---|---|
| bld_icons.png (32x32) | 0:b_mill, 1:b_coop, 2:b_barn, 3:b_kitch, 4:ljack, 5:townSign | Use these instead of the shrunk world sprites (mill/coop/barn/jamk/ljk) and the town_tiles frame. bld_mill on mill_items is the same mill icon. |
| hearts32.png (32x32) | 0:heartF, 1:heart half, 2:heartE | Replaces the 16px hearts8 sheet. Draw at ICON_SM or ICON_PX, not at the old 16px scale. |

Not redrawn: the weather particles icSnow, icLeaf and icRain are FX, not menu icons. The lk_* creator icons were already redone in v25 creator_ui v2.

## Inventory satchel (Dec 17)

**satchel.png** (key icSatchel; identical copy icon_satchel.png, 32x32) is the new Inventory button icon, a brown leather satchel (Rob). It follows the same icon rule as the rest.
