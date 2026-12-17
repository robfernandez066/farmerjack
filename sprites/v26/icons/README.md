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
