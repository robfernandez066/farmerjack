FARMERJACK — RECORDED CORE FARMING SFX
======================================
Three natural recorded samples chosen by the project owner.
The WAV files use the exact filenames and relative folder paths in the
original FarmerJack sound archive. All are 44.1 kHz, 16-bit PCM, mono.

FILES AND CODE HOOKS
--------------------
sfx/farm/farm_plant_seed.wav  -> Snd.plant(i)
sfx/farm/farm_water.wav       -> Snd.water(i)
sfx/farm/farm_harvest.wav     -> Snd.harvest(i)

SOURCE / EDITS
--------------
farm_plant_seed.wav — SpliceSound, "Hand digging dirt, leaves crunch.wav"
https://freesound.org/people/SpliceSound/sounds/260130/
Original recording segment 24.26 to 24.96 seconds, selected around the
last main crunch near 24.59 sec. Duration 0.70s; gain and edge fades.

farm_water.wav — Melon11, "Watering Can in a Potted Plant"
https://freesound.org/people/Melon11/sounds/810382/
Original recording segment 0.54 to 1.46 seconds, first main pour.
Duration 0.92s; gain and edge fades.

farm_harvest.wav — Valenspire, "Plant_Harvest_03"
https://freesound.org/people/Valenspire/sounds/699492/
Original recording 0.00 to 0.69 seconds. Removed the near-silent tail,
preserving the approved snip and rustle; gain and edge fades only.

All three source listings identify their license as Creative Commons 0.
Retain these source credits and the original user-supplied source files.
No synthetic sounds were layered into these recordings.

INTEGRATION
-----------
1. Copy the three WAVs into the game's actual audio asset folder, keeping
   the names above. The original archive is a render of live synthesis;
   update the three existing Snd hooks to load and play the WAV assets
   through the existing SFX bus rather than live tone/noise synthesis.
2. Keep the existing trigger timing, gameplay, mute and volume behavior.
3. The drag combo WAVs in the old export were rendered examples of
   repeated calls, not needed new assets. Reuse each single action WAV
   when the corresponding plot action actually succeeds. Do not play
   a rising-pitch musical scale. Slight randomization is optional
   (e.g. 0.98–1.02 playback rate and 0.94–1.0 gain).
4. These real samples have longer natural tails than the old synthesized
   taps. Prevent excess stacking when dragging across plots: cap
   simultaneous sources per action type (2-3 voices) and/or use a
   short playback cooldown of about 80-120 ms. Never throttle actual
   gameplay actions, only sound playback. For watering drags, allow
   the current pour to continue briefly rather than restarting it on
   every plot. Test sound timing in game.
5. Adjust gain by ear against music and ambience; the input recordings
   were level-adjusted but not mixed in the live game.
6. No other sounds have been modified. No game code is included.

QA
--
Validated file names, PCM format, lengths, nonclipping audio peaks,
and ZIP integrity. Source portions selected by waveform analysis;
confirm the planting and watering cuts by ear before committing.
