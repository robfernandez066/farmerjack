# v24: compost, market wagon, dig spot, shooting star

| v24 file | new | layout |
|---|---|---|
| compost.png | Compost bin | 96x48, 3 frames of 32x48 (like the beehive: the bottom 32px sits on the tile). Frames: compost_empty, compost_filling (green scraps and peels), compost_ready (dark rich soil, a sprout, steam wisps and a sparkle) |
| wagon.png | Market wagon | 256x80, 2 frames of 128x80: wagon_waiting, wagon_loaded (crates of produce stacked at the tail and on the bench). A donkey on the left faces left, there's a canvas cover with a produce sign, and an oval dirt-road patch is baked in under it. The wagon's ground line is about px y 64 |
| wagon_ui.png | icons | 128x32: ui_crate_empty, ui_crate_full, ui_wagon, ui_compost (a scoop of dark compost with a sprout) |
| dig.png | dig spot | 32x16, 16x16 frames: dig_mound (dirt mound with a sparkle), dig_hole |
| star.png | shooting star | 96x16, 2 frames of 48x16: star_0 (bright), star_1 (fading, shorter trail). The head is on the right and the trail goes up-left, so move it down-right; flip X for the other direction |

atlas.json lists every frame. Singles are in sprites/.
