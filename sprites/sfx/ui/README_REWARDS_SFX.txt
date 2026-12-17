FARMERJACK — ITEM COLLECTION AND COINS
=====================================
Three owner-approved source effects, five game-ready replacements.
All WAVs are 44.1 kHz mono, 16-bit PCM, matching the original export.
No new sounds, synthetic layers, or pitch changes were introduced.
Gain and short edge fades only; excess silence trimmed from coin files.

FILES / MAPPING
---------------
sfx/ui/ui_coin.wav
  Snd.coin(i): single gold purchase / income. Use one short clink,
  without rising pitch or simultaneously playing the old synth sound.

sfx/ui/ui_coin_count_up.wav
  Gold counter / multiple coin reward. One actual handful of coins
  (0.267s), not a musical sequence. Play ONCE per bulk sale/payout
  at the beginning of the gold animation or on its reward arrival.
  Never restart this sample for every digit or every coin. Keep the
  existing gold counter animation and account balance behavior.

sfx/farm/farm_pop.wav
  Snd.pop(): pickup of fruit, wool, and other small items.

sfx/ui/ui_item_fly_tick.wav
  flyItem inline tone: same approved pop at a quiet level when items
  land in the HUD. Use a 50–90ms cooldown or a 2–3 voice cap when
  many items fly to inventory. Do not throttle actual gameplay.

sfx/farm/farm_collect_goods.wav
  Existing Snd.chime()+Snd.pop() producer collection event:
  same pop at a slightly stronger gain as the simple collection
  feedback. Play it once instead of the old double-tone combination.
  Avoid also playing farm_pop or flyItem on the exact same frame.
  Keep separate achievement/level-up chimes and fanfares unchanged.

INTEGRATION
-----------
The original sound archive was rendered from live WebAudio code.
Copy the WAVs to the game's real asset directory, preload and decode to
AudioBuffers, and route the listed events through the existing SFX bus.
The filenames match the original archive. Replace the event calls, not
only the zip exports, to hear the new sounds in game.

The Snd.buy() purchase event used old coin plus a soft thud. If it
calls Snd.coin(), let the new coin play through that hook and avoid
duplicate playback. Do not disable unrelated purchase/quest feedback.
The old sound archive is not modified. Game code and other categories
are not included. Test relative loudness with in-game music and SFX
controls; avoid stacking several reward sounds for one action.

SOURCES / CREDITS
-----------------
Valenspire — Coin_Drop_11
https://freesound.org/people/Valenspire/sounds/699506/
User-supplied WAV. Used for ui_coin.wav.

ilyaShevelev — handful-of-coins-008
https://freesound.org/people/ilyaShevelev/sounds/847351/
User-supplied MP3. Used for ui_coin_count_up.wav.

el_boss — Item or Material Pickup Pop 3 of 3
https://freesound.org/people/el_boss/sounds/665181/
User-supplied WAV. Used for farm_pop.wav, ui_item_fly_tick.wav,
and farm_collect_goods.wav with different gain levels.

All three source pages identify their license as Creative Commons 0.
Retain this source documentation. The approved pop is stylized; the
coin recordings are Foley. No other third-party audio assets used.

QA
--
Validated WAV format, original filename mappings, zero endpoints,
non-clipping peaks, and ZIP integrity. Actual in-game loudness and
reward animation timing still require a listening check.
