FARMERJACK — ACHIEVEMENTS & TREASURE SFX
======================================
Four event-specific cues built from owner-selected sources.
All WAVs: 44.1 kHz, mono, 16-bit PCM. These are new dedicated assets
rather than global replacements for the shared UI sounds.

ASSET / EVENT MAPPING
---------------------
sfx/rewards/achievement_unlocked.wav  Achievement toast appears  1.17s
sfx/rewards/achievement_claimed.wav   Achievement reward claimed 1.75s
sfx/rewards/treasure_discovered.wav   Treasure found/revealed     2.12s
sfx/rewards/treasure_chest_open.wav   Chest successfully opened   2.72s

INTEGRATION
-----------
1. Add the four WAVs to the existing sample-based SFX assets. Use the
   game's actual achievement and treasure event callbacks; the paths
   above are proposed names for new assets.
2. In the specific achievement-earned notification, replace the
   existing Snd.chime() call with achievement_unlocked. When the
   player successfully claims that achievement, replace the existing
   Snd.level() call with achievement_claimed. Do not change shared
   Snd.chime() or Snd.level() globally: those are also used by goods
   collection, quests, level-ups, buildings and other events.
3. Play treasure_discovered once when a hidden treasure/chest is
   actually discovered (e.g. a successful fishing chest catch).
   Retain the already-upgraded fishing splash where appropriate as
   physical feedback, and avoid competing generic reward fanfares.
   If there is no separate discovery state, skip this cue rather than
   playing it together with the chest-opening cue.
4. When the player successfully opens a quest/treasure chest, trigger
   treasure_chest_open once at the opening animation, replacing that
   event's generic Snd.level() fanfare. The WAV contains its own soft
   musical finish, so do not add a second reward chime. If discovery
   is still playing when the chest opens, briefly fade it to avoid
   stacking melodies. Never play on a failed or repeated claim.
5. All cues are one shots; use the existing SFX bus, mute/volume
   handling and audio context. Preserve genuine coin/item pickup
   sounds when rewards are transferred, but avoid redundant generic
   UI chimes. Do not delay gameplay for audio playback.
6. Start at gain 1 on the SFX bus. Confirm relative loudness on phone
   speakers and music interaction during playtest. Retain every
   unrelated audio event unchanged.

SOURCES AND LICENSE
-------------------
All four source listings are CC0 1.0:
https://creativecommons.org/publicdomain/zero/1.0/

Achievement unlocked — schreibsel, Chime
https://freesound.org/people/schreibsel/sounds/539915/
Recorded glockenspiel chord, 0.07–1.24s; gently filtered and trimmed.

Achievement claimed — oggraphics, Good answer harp glissando.wav
https://freesound.org/people/oggraphics/sounds/610703/
0–1.75s; preserves the actual ascending phrase and audible decay.

Treasure discovered — Qvantor, Secret Found
https://freesound.org/people/Qvantor/sounds/878622/
0–2.12s; retains the vibraphone-style produced motif and natural
echo, with a short fade. This source is synthesized sound design.

Chest open — OverlookHotelRecords, Opening Antique Trunk - Latches and Opening.wav
https://freesound.org/people/OverlookHotelRecords/sounds/271378/
0.90–2.55s contiguous physical trunk sequence; layer only the later
0.43–1.75s portion of Secret Found at 1.40s, kept lower in level,
as a subtle finishing chord. No fabricated impact layers.

QA
--
All outputs format-checked, no clipping, zeroed endpoints. Source
selection approved by owner; final edits should be auditioned and
tested in gameplay before deploying. Chest segment selected using
waveform analysis, not independent listening.
