FARMERJACK — ENVIRONMENT AMBIENCE + MINE ACOUSTICS
================================================
Developer-ready audio pack. 5 continuous ambience tracks and 4 mine-only
strike variants. 44.1 kHz, 16-bit, mono PCM WAV to match previous packs.
Merge into the existing FarmerJack_Sounds asset structure; no changes to
music, animals, farming, fishing SFX, or approved dry lumber/mine sounds.

ASSET MAPPING
-------------
ambient/amb_forest_wind_loop.wav     41.038 s   Snd.startAmb('wind')
ambient/amb_pond_water_loop.wav      24.400 s   Snd.startAmb() (fishing)
ambient/amb_rain_loop.wav           24.150 s   Snd.weatherAmb('rain')
ambient/amb_snow_hush_loop.wav       67.500 s   Snd.weatherAmb('snow')
ambient/amb_mine_cave_loop.wav       57.000 s   NEW: mine scene ambience

sfx/lumber_mine/mine_pickaxe_hit_1_cave.wav  regular mine contact 1
sfx/lumber_mine/mine_pickaxe_hit_2_cave.wav  regular mine contact 2
sfx/lumber_mine/mine_pickaxe_hit_3_cave.wav  regular mine contact 3
sfx/lumber_mine/mine_rock_break_cave.wav     final contact + rock fracture

The mine track is an entirely new sound bed. Previously the mine shared
the farm music and had no dedicated ambience. Keep the music selection
unchanged for this pass. The cave track supplies the underground space;
the mine-only contact assets add short, diffuse reflections to the
previously approved clean metallic chink. The approved dry assets are
not overwritten. No extra impact, bass thud, or pitch ladder was added.

INTEGRATION — AMBIENCE
----------------------
1. Load/decode the WAVs once (or lazily and cache them), in the same
   manner as the earlier sample packs. An AudioBufferSourceNode with
   loop=true loops from sample 0 to the end of the buffer. Do not
   assume every track is 30 seconds, add silence, or restart on a timer.
2. Use the existing ambience gain/mute controls if available; otherwise
   implement an ambience gain bus beneath the existing sound/master
   control. Music and SFX remain separately routed. Start with asset
   gain 1 on the ambience bus and adjust against actual game mix.
3. Scene audio selection:
     Mine           -> cave (indoors; suppress outdoor birds/weather)
     Lumber forest  -> forest wind
     Fishing pond   -> pond water
     Outdoor farm   -> rain OR snow when applicable; nothing new in
                       clear weather (retain existing behavior)
   Replace the matching synthetic ambience generator; don't play it
   on top of the recording. Preserve birds/woodpecker in intended
   outdoor scenes and existing behavior of unrelated scenes.
4. On a scene/weather change, fade out the old bed over ~0.5 seconds,
   stop/disconnect it, and fade in the new bed over ~0.5 seconds.
   A brief transition crossfade is fine, but never persist two beds
   for a single scene. Keep a single current ambience source plus an
   optional retiring source; protect against stale decode promises
   and rapid navigation. Do not recreate a loop on each tap. Mute and
   background/foreground changes should follow existing audio policy.
5. On exiting the mine, stop/fade cave ambience and resume appropriate
   destination ambience; do not let cave loop or mine reverb carry
   into the farm. Keep music playing according to its existing rules.

INTEGRATION — MINE HITS
----------------------
These are baked-reverb alternatives to the matching dry assets from
FarmerJack_Lumber_Mine_Final_SFX.zip. Keep the dry assets available.
When the player is actually in the mine, play the _cave version of the
corresponding regular hit. For the final hit use ONLY
mine_rock_break_cave.wav (includes impact and fracture), not both hits.
All other woodcutting and UI sounds remain dry.
The original Snd.thock(i) and final Snd.thock(2)+noise calls must be
routed according to the earlier Lumber/Mine pack, NOT played in addition.
The first ~18 ms of direct signal is unchanged; the extra wet energy is
17 dB below the direct signal. The reflections decay naturally; keep
the full file, don't cut at the dry clip's old end. Do not add runtime
reverb on top of these cave variants. Alternatively, if the developer
prefers a runtime cave-only reverb bus, use the original DRY mine clips
with a short dark diffuse tail and ~15% wet energy amplitude ratio,
and omit the baked _cave variants. Never combine the two approaches.
Keep strike timing exactly at contact. Allow modest overlap (e.g. four
voices) so tails can decay as the next hit starts. If a transition occurs
mid-strike, fade any remaining mine voices over the scene transition.

SOURCE RECORD
-------------
All five original recordings were supplied by the project owner after
reviewing the following Freesound listings, identified by CC0 license.
Attribution is not required for CC0; keeping credits is good practice.
https://creativecommons.org/publicdomain/zero/1.0/

Forest: Nox_Sound (530908), Ambiance Wind Forest Trees Loop 01
https://freesound.org/people/Nox_Sound/sounds/530908/
Full authored loop, converted and level adjusted.
Pond: TRP (577323), Waves Gentle Lapping River Water Close
https://freesound.org/people/TRP/sounds/577323/
31.4–57.6 s selected to avoid earlier isolated large peaks;
1.8 s overlap loop crossfade.
Rain: soundrecorder7 (167034), Light Rain
https://freesound.org/people/soundrecorder7/sounds/167034/
0.35–26.0 s selected, 1.5 s overlap loop crossfade.
Snow: peterkotrha (676801), 2023 Leaves Snow Wind Forest
https://freesound.org/people/peterkotrha/sounds/676801/
6.0–76.0 s selected, 2.5 s overlap loop crossfade.
Cave: Nox_Sound (553080), Ambiance Atmosphere Cave Loop Stereo
https://freesound.org/people/Nox_Sound/sounds/553080/
Full authored loop, converted and level adjusted.
All converted to mono with no music or new Foley layered on the beds.
Mine hits: previous approved FarmerJack_Lumber_Mine_Final_SFX.zip,
original designed metallic chink + brittle rock texture; this pass adds
only a filtered reflection tail. No third-party game audio was used.
Verify source listings/license archive before final commercial release.

QA / ACCEPTANCE
---------------
All 9 audio files checked for expected format, sample count, clipping,
loop boundary continuity for the 5 ambience tracks, and ZIP integrity.
Loop lengths are intentional; no fixed 30-second requirement.
Audio levels are a starting point, not an in-game listening test.
Test mine -> farm -> lumber -> fishing -> mine, rapid navigation,
rain/snow changes, music/sound toggles, suspended/resumed audio,
and repeated mining. Check no duplicate thocks and no outdoor
ambience under the cave. Check every loop by ear over its boundary.
Review final cave reverb in game; reduce wet level if it obscures chink.
No game code changed by this pack.
