FARMERJACK — LUMBER & MINE SFX, APPROVED DIRECTION
================================================
This pack supersedes the previous lumber/mine V1 and V2 packs.
15 effects: 12 original filenames and 3 dedicated pickaxe variants.
44.1 kHz, mono, 16-bit PCM WAV. All source archive files are untouched.

DESIGN
------
The two approved audition samples are included without byte changes:
  lumber_chop_1.wav = FarmerJack_Chop_Recorded_Reference.wav
  mine_pickaxe_hit_1.wav = FarmerJack_Mine_Clean_Chink.wav
The other axe strikes use different real strikes from the provided log
chopping recording. Wood handling, creak and falling sounds combine
processed recordings with dry friction, debris and material textures.
Mining variations preserve the short metallic chink. Rock break uses the
same chink followed by a short brittle crumble, without the rejected
low-frequency "blat" layer. No pitched-up musical scales or UI boops are
used for physical actions. The sprout is a quiet earth and leaf rustle.

SOURCE / CREDITS
----------------
Recording source: user's supplied MP3
  freesound_community-chopping-logs-73222.mp3
Apparent matching source listing:
  "Chopping Logs" — PapercutterJohn (Freesound), via Pixabay
  https://pixabay.com/sound-effects/film-special-effects-chopping-logs-73222/
The listing identifies the Pixabay Content License:
  https://pixabay.com/service/license-summary/
Derived clips: lumber_chop_1/2/3, lumber_tree_creak, lumber_timber_fall,
lumber_log_pop, lumber_log_bounce, lumber_log_collect, lumber_plank_found.
Source URL matches supplied filename; original file identity/license
certificate was not independently authenticated. Retain the source
record and verify rights before commercial release. Incorporate processed
audio into the game; this private developer pack is not intended to be
published or sold as a standalone stock audio collection.
All other sounds use original procedural material sound design; no
RuneScape audio or other commercial game's original audio is included.

HOOK MAPPING
------------
lumber_axe_swing.wav     Snd.swing()      start of swing
lumber_chop_1.wav        Snd.thock(0)      lumber only
lumber_chop_2.wav        Snd.thock(1)      lumber only
lumber_chop_3.wav        Snd.thock(2)      lumber only
lumber_tree_creak.wav    Snd.creak()       tree starts tipping
lumber_timber_fall.wav   Snd.timber()      tree lands
lumber_log_pop.wav       Snd.logPop(i)     log dislodging
lumber_log_bounce.wav    Snd.logBounce()   log contacts ground
lumber_log_collect.wav   Snd.logGet(i)     log enters inventory
lumber_sapling_sprout.wav Snd.sprout()     sapling sprouts
lumber_plank_found.wav   Snd.plankSting()  plank discovery / trade
mine_pickaxe_hit_1.wav   new mine-only regular hit
mine_pickaxe_hit_2.wav   new mine-only regular hit
mine_pickaxe_hit_3.wav   new mine-only regular hit variant
mine_rock_break.wav      final mine hit + fracture (combined)

INTEGRATION
-----------
1. The original archive is an export of live WebAudio synthesis, not
   the asset folder used by the live game. Load and decode these WAV files
   into reusable AudioBuffers; route playback to the existing SFX mixer
   so music, ambience, mute and volume behave unchanged.
2. Split callers of Snd.thock(i) by actual activity: wood versus rock.
   Mine final impact currently uses Snd.thock(2)+noise; replace both with
   mine_rock_break.wav ONCE. Do not play a regular pickaxe clip on the
   same strike. Disable the previous tonal/pitch-ladder logic and noise.
3. Trigger the swing at animation start, chop or pickaxe at visible
   contact. Trigger creak as tree tips; timber fall has around 0.17s
   of brush / branch lead-in before the ground crash, so schedule
   it just ahead of the visible landing if possible.
4. Cycle or shuffle 1–3 strikes; optionally vary playbackRate 0.98–1.02
   and gain 0.93–1.0. Avoid large pitch changes. No rising musical scale.
5. Cap fast log-event polyphony (e.g. 3 or 4 voices) or debounce within
   40–60ms to prevent excessive stacking. Leave gameplay timers intact.
6. Start with gain 1.0 on the sample voices, then tune perceived
   loudness against music and forest ambience using the existing bus.
   Asset peak levels are not identical to in-game loudness. Actual
   mix and animation sync still need checking on a phone.
7. No edits to other audio folders or game code are included.

AUDITION (separate FarmerJack_Lumber_Mine_Final_Audition.mp3)
-----------------------------------------------------------
0:00 Three chops and tree felling sequence
0:04 Log drops, bounces and collection
0:07 Three regular mine strikes then rock break
0:11 Swing
0:12 Tree creak
0:13.4 Timber fall
0:15 Log pop
0:16 Log bounce
0:17 Log collect
0:18 Sapling sprout
0:19 Plank found
This is a simulated sequence at relative asset levels, not live game audio.

QA
--
Verified all 15 WAV files, filenames, sample rate, channel count, bit
depth, clipping and zip integrity. The two approved samples are
unchanged. New variations and effects need a listening/playtest pass.
