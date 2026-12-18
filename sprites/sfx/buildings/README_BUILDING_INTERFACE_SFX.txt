FARMERJACK — PRODUCTION BUILDING INTERFACE SFX
=============================================
Five new, owner-approved signature sounds; not replacements for
existing production, collection, animal, or generic UI assets.
All WAVs: 44.1 kHz mono 16-bit PCM, with level adjustment and
short raised-cosine fades at each edge. No synthesized layers.

NEW ASSET / EVENT MAPPING
-------------------------
sfx/buildings/building_mill_open.wav        Mill opens          2.68s
sfx/buildings/building_creamery_open.wav    Creamery opens      3.01s
sfx/buildings/building_loom_open.wav        Loom opens          0.90s
sfx/buildings/building_coop_open.wav        Coop opens          1.08s
sfx/buildings/building_dairy_barn_open.wav  Dairy Barn opens    0.80s

Trigger a building signature ONCE when the player successfully
opens that building's own UI, in response to a tap. It replaces the
generic menu-open audio for that particular interaction. These
sounds are not persistent ambience; never loop them or trigger them
when production starts/finishes, when collecting goods without
opening UI, when a building merely comes into view, or on UI re-render.

INTEGRATION
-----------
1. Add these new files to the actual game audio asset directory.
   The directory and names are proposed because no existing separate
   building-open assets were in the supplied original sound export.
   Use the game's real stable building IDs to map to these assets;
   do not assume exact IDs from the labels or invent new build logic.
2. Preload/decode the samples into reusable AudioBuffers using the
   existing sample audio path. On the actual panel-open transition
   for these five building IDs, play the building-specific effect
   through the existing SFX bus. Respect mute, volume and the
   game's audio context/autoplay handling.
3. If the opening path calls Snd.tap(pitch) and/or Snd.whoosh(true),
   suppress redundant generic sounds for this interaction only,
   while preserving ordinary menu opens, normal button feedback
   and the existing menu closing sound. Do not add multiple
   sounds from both the pointer handler and the panel-open event.
4. Do not wait for playback to finish before opening the UI. If
   switching rapidly to a different building, briefly fade/stop the
   previous signature (~60–120 ms) rather than stacking effects.
   The new signature should start immediately at opening. Do not
   keep a repeating sound while the panel stays open.
5. Greenhouse and Beehive deliberately deferred at owner's request.
   Retain previous/default opening feedback for both and every
   other building not mapped here. Do not change collection sounds,
   production state, prices, controls, music, or other features.
6. All five source recordings are already level-adjusted. Start
   with gain 1 via the existing SFX bus; adjust relative loudness
   and UI timing during a mobile listening/playtest.

SOURCE / LICENSE RECORD
-----------------------
All five approved sources are CC0 1.0 per their Freesound listings:
https://creativecommons.org/publicdomain/zero/1.0/

Mill — alexanderdanner, Antique Coffee Grinder With Beans
https://freesound.org/people/alexanderdanner/sounds/418790/
Selected 0.12–2.80s (2.68s). Smooth 130ms onset and 360ms fade-out.
Hand-cranked bean grinder is the intentional Foley substitute for
the mill. The previously rejected Eskdale Mill recording is NOT
used or included; it is non-commercial licensed.

Creamery — waterboy920, Milk bottles_1.wav
https://freesound.org/people/waterboy920/sounds/67041/
Selected 0–3.01s, retaining the sequence of clinks. The recording
uses glass wine bottles as Foley for milk bottles. Audio evokes
a small bottling line without adding an industrial background.

Loom — Naïma, navette de métier à tisser.wav
https://freesound.org/people/Na%C3%AFma/sounds/510266/
Selected 25.30–26.20s within the owner-approved ~25–27s interval,
isolating the main shuttle movement and removing quiet edges.
This shorter clip gives a quicker response when the interface opens.

Coop — TheKingOfGeeks360, Fowl - Chickens, Rooster and Hen Clucking
https://freesound.org/people/TheKingOfGeeks360/sounds/735767/
Selected 0.10–1.18s, approximately the first second requested;
the slight extension keeps the cluck decay. Lowered gain for comfort.

Dairy Barn — melle_teich, Milking an animal
https://freesound.org/people/melle_teich/sounds/565964/
Selected exactly 9.70–10.50s, with short fades.

Sources supplied by owner. Changes: mono conversion/resampling to
PCM16 as needed, trim, DC offset removal, gain and edge smoothing.
Source attribution not required by CC0; retain this record.

QA
--
Checked all files for exact intended names and mappings, 44.1 kHz,
16-bit mono PCM, zero endpoints, expected lengths, non-clipping
peaks and ZIP integrity. Audio selection and gains have not been
listening-tested in game. Verify the opening behavior, repeated
taps, quick transitions, mute and other buildings on a real phone.
No game code changed; actual building-open hooks must be integrated.
