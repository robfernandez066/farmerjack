# FarmerJack source

`index.html` is generated. Edit the files here, then run `python3 build.py` to bundle them back into one page (the deploy does this too).

- `shell.html`: the page around the game code (fonts from `sprites/fonts/`, styles, canvas host, and the welcome screen with its loading bar and tap to start, `Welcome`). `/*@@GAME_JS@@*/` marks where the code goes.
- `js/` is joined in file-name order, as one classic script, so a later file can use anything declared in an earlier one.

| File | What it holds |
|---|---|
| 00_config.js | Tunables: crops, fish, lumber, mill, pets, jeweler, shop, buildings, icons |
| 01_art.js | Palette, procedural placeholder art, sprite loaders |
| 01b_lights.js | Evening lights: where every window, lantern and fire is in the art, and the pictures made from them |
| 02_sound.js | `Snd`: recorded samples, synth SFX, music, ambience |
| 03_state.js | Save state, character look, mill, Pete, shop, Blacksmith, kitchen, town, barn/coop, mine, lumber, fishing helpers |
| 03b_save.js | `FarmSave`: verified saves, copies of the farm, recovery from a damaged save, farm codes, the "not being saved" card |
| 03c_store.js | Real purchases in the iPhone app: Apple's store through the plugin `NativePurchases`, what the player owns, receipts, restore. Not loaded by the simulator |
| 03d_ads.js | `Ads`: what the player sees around a real rewarded ad in the iPhone app (loading, the game standing still and silent, the reward or a line why not); `adsOn()` in 03_state.js says whether ads can be watched here |
| 04_systems.js | Seasons, weather, day/night, festivals, decorations, farmhouse, daily gift, greenhouse, quests, achievements, compost, wagon, loom, `G`, `save()` |
| 04b_rules.js | Gameplay rules shared with the headless simulator (`sim/`): the state-changing half of planting, watering, harvesting, level-ups, villager orders, shipping bin, land, building placement, Mill bread, Hazel, fishing and woods actions (`act*()` functions). No drawing or sound; gameplay rolls use `grand()` |
| 04c_goals.js | What the Goals panel and Welcome back show, and what a grey Book button is short of: reads the house, Hall, quests, land and so on, and never changes anything itself. Not loaded by the simulator |
| 05_farm.js | Boot scene, Farm scene, villager order visits |
| 05b_pond.js | The stocked farm pond: the fish that swim in it (which ones: `pondShown` in 04b_rules.js) |
| 06_guides.js | Post-tutorial hint guides (GUIDES engine) |
| 07_baseui.js | BaseUI: shared HUD, popups, buttons, guide drawing |
| 08_ui.js | UI scene: farm HUD and every farm menu |
| 08b_book.js | The Book: tray of production building cards (collect, make again, go to the building) |
| 08c_goals.js | The goal button under the level shield and its panel: Now, Later and Help (the help texts are the table `HELP`); the Welcome back panel (`showRecap`) |
| 08d_store.js | The Shop: its pictures (`SHOP_PIC`), one page per product (`openProduct`), Restore purchases, the test store |
| 09b_mail.js | Dash the mail carrier: the mailbox painted on the farmhouse, his walk, and the letter panel |
| 09c_tatters.js | Tatters the scarecrow: his weather post by day, his hops round the farm at night |
| 09e_own_orders.js | Orders of the new villagers (Dash, Tatters, Lark, Quill): the bubble over them where they are, or at the order stand |
| 09f_quill.js | Quill the keeper of records: his walks by the Museum, and the ribbon he hands over with a prize |
| 09d_lark.js | Lark the fiddler: his walk in, his stump, the row of songs over his head |
| 09g_vivi.js | Vivi the painter: her walk in, her easel; picture mode (HUD away, shutter, the framed picture, saving it) |
| 09h_landmarks.js | Town landmarks: how they look (stages, the clock's hands, the dome, the turning carousel, Lark on the bandstand), the Landmarks panel (rules in 04b_rules.js, table `LANDMARKS` in 03_state.js) |
| 09_town.js | Maple Town world + HUD |
| 10_fishing.js | Fishing world, reel minigame, Fish Monger |
| 11_lumber_mine.js | Forest, mine, their HUDs and shops |
| 11c_back.js | What Android's Back button does (the app in app/) |
| 12_boot.js | Error reporting and game start |

`python3 build.py --check` reports whether index.html matches src. The build refuses to overwrite a hand-edited index.html.

## Two builds from one source
- **Development build:** `index.html` at the site root. Rob's playtest address: Dev menus (where they were always reached), the test store and stand-in ads.
- **Public build:** `python3 build.py --public` writes `play/` (a preview on this site), `python3 build.py --export DIR` a complete folder for any other host or an app.
  It is the same source with everything between `/*@dev*/` and `/*@/dev*/` cut out, so no address, tap, stored value or loaded farm can bring it back.
- Put new Dev menu rows, test globals and stand-in store code between those marks. Read Dev menu settings through `devSt()`, never `st.dev`. Gate paid
  buttons with `storeOn()` and ads with `adsOn()`; ask `owns(k)` what the player has bought, never `st.shop.own`. `build.py --verify` (part of `npm test` in `sim/`) fails when a banned word is left (`BANNED` in `build.py`).
- The public build keeps its farm under its own name (`KEY`), so it can't touch a farm of the development build on the same site.
- `play/` is written by the deploy, like `index.html`: never commit it from a work branch.

## The password screen on the web
`lock.html` is the screen, `lock.json` the salted hash of its password (empty = no screen). `build.py` puts both into `index.html` and `play/index.html` only; `bundle()`,
`--export` and so the phone apps and the tests never have it. It works only on `*.github.io`; a local server opens the game directly. The game's code is held back as text until the
password is right, so a wrong one can't reach a farm. A device remembers the hash (`fj.unlock`), so a new password asks everyone once more.
It keeps visitors out. It does not hide the code or the art: both can be read in the repository and in the page's source.
**New password:** Rob changes the repository secret `FJ_SITE_PASSWORD`, then run the workflow "site password", put the line from its log into `lock.json`, and deploy.
Never write the password itself into a file, a commit or a chat. Check: `npm run browser:site-lock` in `sim/`.

## Randomness
Gameplay rolls (drops, rarities, order picks, chances) call `grand()` (00_config.js), which draws from `G.rng`, the
game's own gameplay generator. Visual-only randomness (particles, wobble, idle animations) keeps `Math.random()`.
Keep it that way: the headless simulator replaces `G.rng` with a seeded stream, so a gameplay roll that uses
`Math.random()` would silently escape the simulator's seeds.
