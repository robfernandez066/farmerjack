FARMERJACK — PHYSICAL FISHING SFX
================================
Four owner-approved source recordings, nine game-ready WAV clips.
All are 44.1 kHz, mono, 16-bit PCM. Original filenames and directory
layout retained. No synthetic layers added; trims, edge fades and gain
balancing only. The four rarity jingles, big-bite jingles, token effects,
music and ambience are unchanged.

SOURCE CHECK / CREDITS
----------------------
All four uploaded filenames and IDs match the approved sources.
Source metadata and durations checked. All four source pages identify
their license as Creative Commons 0. Retain this documentation.

464697 — BranndyBottle — fishingreel_throw.wav (1.161s, stereo)
https://freesound.org/people/BranndyBottle/sounds/464697/
  fish_cast.wav: 0.125 to 0.63s, initial cast
  fish_bobber_plop.wav: 0.963 to 1.16s, late landing transient
  The source contains a cast AND a landing; split based on waveform,
  avoiding a second bobber splash baked into the cast clip.

853279 — el_boss — Fishing Lure Plop Water - Game SFX (2 or 2)
https://freesound.org/people/el_boss/sounds/853279/
  fish_bite.wav: 0 to 0.19s, main plop, near-silent tail trimmed
  fish_nibble.wav: 0 to 0.15s, quieter version

725424 — mwchristian95 — Fishing Reel (2.701s, stereo)
https://freesound.org/people/mwchristian95/sounds/725424/
  fish_line_reel.wav: 0.06 to 0.52s, short reel ratchet
  fish_reel_click.wav: 1.035 to 1.145s, short reel click segment
  fish_reel_clicks_sequence.wav: 0.10 to 2.16s, sustained reel recording

507092 — paulprit — Fish Jumping Splash 1.wav (2.413s, stereo)
https://freesound.org/people/paulprit/sounds/507092/
  fish_splash_big.wav: EXACT first 1.00 seconds as requested;
  short boundary fades and gain adjustment only.
  fish_splash_small.wav: 0.32 to 0.76s, lower-level short variant
  drawn from within that same first second.

INTEGRATION NOTES
-----------------
The original WAV archive is an export of live WebAudio synthesis.
Preload/decode the new WAV assets into AudioBuffers, route through
the existing SFX bus and replace the associated live synth event hooks.
Keep music, ambience, rarity stings, and existing mute/volume behavior.

fish_cast.wav           Snd.cast() — at beginning of visible cast
fish_bobber_plop.wav    Snd.plop() — on visible bobber-water contact
fish_line_reel.wav      Snd.reelOut() — for separate reel movement;
                        do NOT automatically layer it over initial
                        cast if the cast already includes the ratchet.
fish_nibble.wav         Snd.nibble() — small dip, quietly
fish_bite.wav           Snd.bite() — clear cue on actual bite
fish_reel_click.wav     Snd.click(p) — one short click during reeling
fish_reel_clicks_sequence.wav
                        sustained alternative to repeated click calls;
                        do not play it on every click or layer both.
fish_splash_small.wav   Snd.splash(false) — small splash / fish escape
fish_splash_big.wav     Snd.splash(true) — large splash; use also for
                        successful catch on fish emergence / landing.
                        This is the approved first-second splash.
                        Existing catch rarity reward jingles should
                        still play when the catch result is shown.

The old fish_escape.wav was a combination of splash + falling notes.
Replace the splash portion of Snd.escape() with the new small splash,
and retain the separate failure feedback unless a future sound review
changes it. Do not also play the old complete combination on top.

Reel behavior: either use discrete click samples with a small cooldown
or use the sustained reel recording while the reel is actually moving.
Start/stop it based on the existing fishing state, fade stop quickly
(20–40ms), and avoid duplicate sounds. No rising musical scale needed.
Bite must remain salient relative to background music: adjust SFX gain
in-game after judging cue clarity. Do not change gameplay timings.

QA
--
Verified source IDs from the filenames, matching durations, nine WAV
files, PCM format, non-clipping peaks, zero edges and ZIP integrity.
The cast/bobber split and single reel segment were chosen by waveform
analysis; confirm timing and audible character during the listening
playtest. No audio was added to the live game or other categories.
