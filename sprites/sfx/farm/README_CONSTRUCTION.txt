FARMERJACK — CONSTRUCTION & DECORATION SFX
=========================================
Eight replacements from six owner-approved CC0 recordings.
All 44.1 kHz, 16-bit, mono PCM WAV. Exact original filenames.
No new synthesized impact layers or musical pitch ladders.
Source files and previously approved packs are unchanged.

FILE / HOOK MAPPING
-------------------
sfx/farm/farm_hammer.wav
  Snd.build(i) — one hammer contact, from the real hammer recording.
sfx/farm/farm_building_construct.wav
  Eight hammer contacts, using four distinct recorded strikes.
  Optional whole hammer-only construction sequence (NOT a fanfare).
sfx/farm/build_place_fence.wav
  Snd.deco(d), wooden decor and moving buildings — first distinct
  wood contact and bounce within the owner-selected 7.0–8.5s window.
sfx/farm/build_place_path.wav
  Snd.deco(d), path/ground tiles — a gravel contact.
sfx/farm/build_place_flowerbed.wav
  Snd.deco(d), flowerbeds — dirt texture.
sfx/farm/build_place_item.wav
  Snd.deco(d), other decor — short put-down contact.
sfx/farm/build_remove_item.wav
  Snd.decoRemove() — quiet, short secondary wood contact from the
  same selected window. This is tactile removal feedback, not a
  literal recording of someone lifting an object.
sfx/farm/farm_nail_buy.wav
  Snd.buy()+old inline anvil tone at the Blacksmith — actual anvil
  contact only; retain the approved purchase/coin feedback separately.

INTEGRATION
-----------
The original sound archive exported live synthesized audio rather
than actual in-game assets. Copy these WAVs into the real asset
directory, load/decode once, play through the existing SFX bus, and
replace the matching synthetic playback at the listed hooks.
Preserve gameplay timing, existing music/ambience and SFX settings.

Construction:
- If the live animation calls Snd.build(i) for each of eight strikes,
  replace the strike with farm_hammer.wav. Do not apply the old rising
  pitch ladder. Play the existing level/completion fanfare once at
  its current event. Do not replace other uses of Snd.level().
- Alternatively, if the animation can sync to a prepared sequence,
  play farm_building_construct.wav ONCE at construction start,
  replacing the eight synth calls rather than playing both. Its
  hammer-only duration is ~1.72s; strike onsets are at 0, .181,
  .365, .546, .738, .916, 1.106 and 1.292 seconds. Trigger the
  existing fanfare separately at the actual completion event.
  This is intentional: the old exported construction preview had
  the fanfare mixed into it, but re-baking it risks duplicate playback.
- Set placement sounds once per confirmed placement, not per move
  preview/render. Do not stack a generic placement sound on a
  material-specific one. Suppress generic UI tap where redundant.
- At nail purchase, play the approved purchase/coin feedback once,
  plus farm_nail_buy.wav as the anvil. Replace the old inline anvil
  tone; avoid duplicate coin or purchase feedback.
- Keep the placement and hammer gain understated; no bass boost,
  artificial thud, added charges, or pitch escalations. Start with
  sample gain 1 on the existing bus and tune in game.

SOURCE CREDITS (CC0 1.0)
-----------------------
L.i.Z.e.L.l.E_+ — Hammer on Wood
https://freesound.org/people/L.i.Z.e.L.l.E_%2B/sounds/707864/
Four separate strikes from the approved 2-second recording.

vibe_crc — piece_of_wood_thrown_or_dropped.wav
https://freesound.org/people/vibe_crc/sounds/59319/
Fence: 7.767–8.310 seconds, within owner-selected 7–8.5s window.
Remove: 8.335–8.500 seconds, lower-level short contact.

Ali_6868 — Right Gravel Footstep 1
https://freesound.org/people/Ali_6868/sounds/384877/

wobesound — PotFill.wav
https://freesound.org/people/wobesound/sounds/488400/

qubodup — Put down item
https://freesound.org/people/qubodup/sounds/792930/

michorvath — Anvil Hit 1
https://freesound.org/people/michorvath/sounds/270589/

All six source pages identify the license as CC0 1.0:
https://creativecommons.org/publicdomain/zero/1.0/
Source recordings supplied by the project owner; edits limited to
format conversion, selection, static gain, edge fades and assembly
of the hammer sequence. No third-party game assets included.

QA
--
Validated all eight WAVs, exact file mappings, mono PCM16, sample
rate, zero endpoints, non-clipping levels and ZIP integrity.
Actual audio quality, perceived loudness and alignment with the
construction/placement animations still need a listening/playtest
pass. No game code changed.
