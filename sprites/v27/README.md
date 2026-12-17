# v27: Jeweler + Maple Town revamp

## Icons

These use the v26 icon rule: 32x32 frames with the art fitted to 26px.

- **jewelry.png** (96x96): rows are ring, necklace and brooch; columns are amethyst, emerald and ruby.
- **town_icons.png** (128x32): 0 town board, 1 cafe cup, 2 restore hammer, 3 jeweler gem.

## Portraits

**portraits_new.png** (192x192) uses the same format as v16/v18 portraits, with 96px faces. Row 0 is Opal and row 1 is Bea; columns are neutral and happy.

## Town (town/)

All of these are drop-ins for the placeholders, with the same names and sizes.

| File | Size | Contents |
|---|---|---|
| jeweler_stall.png | 128x64 | 2 frames of 64x64: 0 is the back (awning, shelves, sign), 1 is the front counter. Draw Opal between the two layers, like mine_stall. |
| jeweler.png | 128x48 | Opal, 4 idle frames (idle, breath, idle, breath). |
| cafe_owner.png | 128x48 | Bea, 4 idle frames in the same pattern. |
| cafe.png | 192x96 | 2 frames of 96x96: 0 closed/boarded, 1 open (awnings, flower boxes, lit windows, table with umbrella, chalkboard). |
| town_board.png | 96x48 | 2 frames of 48x48: 0 empty, 1 with notes. |
| restore.png | 128x256 | 64x64 cells. Rows are bridge, flower garden, bandstand and lamp post; columns are broken and fixed. The bridge runs N-S. |
| cat.png | 64x64 | 16x16 cells. Rows are down, left, right and up; columns are walk1, idle, walk2, idle. |
| birds.png | 64x16 | Peck 0-1, fly 2-3. Faces right; flip X for left. This is the v23 robin. |
| kids.png | 64x48 | 16x24 cells. Rows are kid A (cap) and kid B (pigtails); columns are walk1, idle, walk2, idle. Faces right; flip for left. |
| fest_stalls.png | 128x64 | 2 booths of 64x64: 0 ring toss/prizes (red/white), 1 treats (teal/yellow, lanterns). |

Bonus sheets:

- **jeweler_walk.png** and **cafe_owner_walk.png** (96x192) are full walk sheets: rows down/left/right/up, columns idle/walk1/walk2. Use them if Opal or Bea ever walk around town.
- **kids_alldirs.png** (192x48) has kid A and kid B with all 4 directions (down/left/right/up x idle/walk1/walk2).

Buildings and stalls are bottom-centre anchored like the other tall sprites. The frame bottom is the ground line at the front of the 2-tile (or 3-tile, for the cafe) footprint.
