# v25 layered farmer (character creator)

Four sheets. Each layer is a full sheet with exactly the same size, frame count and order as the sheet it replaces, on a transparent background and pixel-aligned:

| X | matches | size | frames |
|---|---|---|---|
| farm | v17/chars/farmer.png | 96x192 | 32x48, rows down/left/right/up x idle/walk1/walk2 (chibi, like v17) |
| fish | fishing/farmer_fishing.png | 576x80 | 96x80: idle, cast1, cast2, reel1, reel2, catch |
| chop | lumber/farmer_chop.png | 480x240 | 96x80, rows copper/iron/enchanted axe x idle/windup/swing/hit/celebrate |
| mine | v22/farmer_mine.png | 480x80 | 96x80: idle/windup/swing/hit/celebrate |

The feet line up with the old sheets on every frame (checked with bounding boxes). The new fishing farmer is the same build as chop/mine, so it stands about 6px taller than the old v2 fishing farmer, with the feet on the same row. The rod tip can sit a few px higher than the old tip data, so please re-check where the fishing line attaches.

## Layers (draw in this order)
1. `X_body_m.png` or `X_body_f.png`: skin, shirt, overalls (male) or a pinafore dress over the shirt with white socks (female), boots, and the tool (rod/axe/pickaxe). No hair, no hat. The female has eyelashes and puffed sleeves.
2. Hair, 1 short, 2 messy, 3 ponytail, 4 braids:
   - no hat: `X_hair_K.png`
   - with a hat: `X_hair_K_straw.png` / `X_hair_K_cap.png` / `X_hair_K_beanie.png`. This hair is fitted under that hat: the top tufts are tucked in and everything under the hat is cut away, so the combo is seamless with no spikes poking through and no gaps. Always use the fitted file when a hat is on.
   Parts hidden behind the body (e.g. the ponytail behind the head in front view, or an arm) are already cut out.
3. `X_hat_straw.png`, `X_hat_cap.png`, `X_hat_beanie.png`. Nothing is needed for no hat.

v25 polish (Rob's feedback): the hairstyles were remodelled with tapered locks, strand lines and a shine (messy = fluffy tufts, ponytail = curved tapered tail with a tie, braids = plaited segments with ribbon ties). The hats got detail: weave lines on the straw hat, panel seams and a badge on the cap, a round ribbed beanie with a cream pom. The creator icons were redrawn.

Both genders share the same head position, so there are no _f hair or hat layers. Every hair and hat works on both bodies.

## Masks
Every layer has a `_mask.png` with the same size. Each opaque pixel is a region key:
shirt #FF0000, overalls/dress #0000FF, boots #00FF00, hat #FFFF00, hair #FF00FF, skin #00FFFF, never recolour #000000 (eyes, outline, tools, buttons, bandana, socks/hem, the straw hat's red band, hair ties). Transparent means no pixel.

Default colours are today's farmer: red shirt, blue overalls, brown boots, brown hair, straw hat. The cap is red and the beanie is green by default. Every region keeps 3-5 shades of shading for luminance recolouring.

## creator_ui.png
256x32, 32x32 HUD-style icons: cr_male, cr_female, cr_hair (a little face with a big hairdo), cr_hat, cr_shirt, cr_overalls, cr_boots, cr_dice.
