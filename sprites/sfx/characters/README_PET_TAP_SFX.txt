FARMERJACK — CAT & DOG TAP SFX
=============================
Two owner-approved natural pet recordings for tap interactions.
This pack supersedes the standalone dog tap pack.

REPLACE THESE ASSETS
--------------------
sfx/characters/pet_cat.wav    Cat tap    1.540 seconds
sfx/characters/pet_dog.wav    Dog tap    1.715 seconds

Both files: 44.1 kHz, mono, 16-bit PCM WAV.
The dog recording is byte-for-byte identical to the approved preview.

INTEGRATION
-----------
Replace the corresponding files in the actual game audio asset directory.
Use the existing pet-specific tap event (Snd.pet('cat') or Snd.pet('dog'),
or equivalent) when the player taps the respective pet. Play once per
successful tap, not on re-render, passive pet actions or as ambience.
Respect existing sound settings, volume, mute and audio context handling.
Do not also play the old generated pet sound for the same interaction.
Use an existing cooldown or voice limit to avoid stacking rapid taps.
Neither sound loops. Leave pet_passive_reroll.wav and other audio unchanged.

SOURCE / LICENSE RECORD
-----------------------
Cat — skymary, Cat meow short.wav (CC0 1.0)
https://freesound.org/people/skymary/sounds/412017/
Selected 0.08–1.62 seconds; gentle filtering, level matching and fades.
Original meow pitch and timing preserved.

Dog bark — iccleste, Throaty dog bark.wav (CC0 1.0)
https://freesound.org/people/iccleste/sounds/260773/
Dog pant — Angellu16, Dog Panting (CC0 1.0)
https://freesound.org/people/Angellu16/sounds/533825/
First bark (0.00–0.53 s) combined with panting (3.28–4.65 s of source,
starting 0.32 s into mix); gentle filtering, gain balancing and fades.
No artificial layers.

CC0 legal terms:
https://creativecommons.org/publicdomain/zero/1.0/

QA
--
Both WAVs validated for format, duration, clipping and zeroed endpoints.
The source cat recording had an incomplete final PCM byte; the full
1.75 seconds of valid samples decoded correctly. All used samples precede
the malformed trailing byte. Dog matches the approved preview exactly.
The cat edit is technically checked, not independently auditioned;
confirm relative loudness during playtest.
