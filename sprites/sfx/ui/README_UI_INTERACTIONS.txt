FARMERJACK — UI INTERACTIONS SFX
===============================
Five owner-approved source effects, converted to game-ready 44.1 kHz
mono 16-bit PCM WAV. Exact original UI filenames and paths. No new
synthetic layers, added pitch changes, or replacement of any other
sounds. Originals remain unchanged.

FILES / HOOK MAPPING
--------------------
sfx/ui/ui_button_tap.wav   Snd.tap(pitch)      0.082s   Button tap
sfx/ui/ui_menu_open.wav    Snd.whoosh(true)     0.438s   Menu open
sfx/ui/ui_menu_close.wav   Snd.whoosh(false)    0.150s   Menu close
sfx/ui/ui_select_tool.wav  Snd.select()        0.135s   Tool selection
sfx/ui/ui_nope.wav         Snd.nope()          0.365s   Invalid action

The open effect retains the actual page movement rather than being
forced into the original synthetic 0.2s duration. The close effect
uses the approved Zeno Sounds soft wood click. The invalid action
uses the approved Zeno Sounds cancel/back effect, NOT a menu close.

INTEGRATION
-----------
1. Copy these WAVs into the game's actual assets folder, merging with
   the prior packs. The original archive was an export of live WebAudio
   synthesis, not a live asset directory. Load/decode the new assets
   into reusable AudioBuffers and route them to the existing SFX bus.
2. Replace the sound hooks above, rather than layering new effects
   with the old synthesized tones. Existing calls to Snd.tap(pitch)
   may keep the signature, but do not apply the large original pitch
   variations to the new wood click. Menu open/close should play once
   per actual transition, not every render or animation frame.
3. If a specialized action triggers both a generic button click and a
   dedicated UI sound (tool select, invalid action, open/close), prefer
   its dedicated effect once; avoid redundant stacked clicks. Preserve
   all input, feedback, music, reward, and gameplay logic.
4. Start at sample gain 1 on the existing SFX bus; asset peak targets
   are deliberately understated: button -13, open -23, close -20,
   select -14, invalid -18 dBFS. Tune perceived loudness on a phone.
   Preserve existing mute/master settings. Rate-limit only duplicate
   audio from repeat events (e.g. invalid every 150–250 ms), not inputs.
5. Do not overwrite the previously migrated coin/collection effects,
   XP sounds, chimes, fanfares or other audio.

SOURCE CREDITS / LICENSES
-------------------------
BenjaminNelan — Wooden Click
https://freesound.org/people/BenjaminNelan/sounds/321083/
CC0 1.0. Used for ui_button_tap.wav.

OwlStorm (Ashe Kirk / Owlish Media) — Page Turn (1)
https://freesound.org/people/OwlStorm/sounds/151220/
CC0 1.0. Used for ui_menu_open.wav.

HenKonen — Metal Click.wav
https://freesound.org/people/HenKonen/sounds/682140/
CC0 1.0. Used for ui_select_tool.wav.

Zeno Sounds (zenosounds) — UI Click Soft Wood V04
https://freesound.org/people/zenosounds/sounds/885316/
CC BY 4.0. Used for ui_menu_close.wav.

Zeno Sounds (zenosounds) — UI Cancel Back V03
https://freesound.org/people/zenosounds/sounds/885382/
CC BY 4.0. Used for ui_nope.wav.

All input files were supplied by the project owner. Changes to each
source consist of channel downmix, format conversion, trimming, static
level adjustment, and short edge fades. No extra effects added.
CC0: https://creativecommons.org/publicdomain/zero/1.0/
CC BY 4.0: https://creativecommons.org/licenses/by/4.0/

IMPORTANT: Include AUDIO_CREDITS_UI.txt or its attribution text in the
distributed game's credits/notices (e.g. Settings > Credits). Zeno
Sounds' two assets require attribution, source and license links, and
a summary of modifications. Retain those notices in distributed builds.

QA
--
Verified all five WAVs for sample rate, mono PCM16, zero endpoints,
non-clipping peak levels, exact file mappings, and ZIP integrity.
The processed sounds were not auditioned or tested in live gameplay;
review loudness, menu sync and repeated taps on the target phone.
No game code changed.
