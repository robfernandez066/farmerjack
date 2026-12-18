FARMERJACK — FINAL BACKGROUND MUSIC PACK
========================================

CONTENTS
Approved Style C (Modern Pixel RPG) seasonal music, plus the colder/darker
approved cave revision. Earlier previews and alternate versions are excluded.
No musical edits were made after approval. Files were renamed for easy integration.

Use the OGG files in game-ready/ for runtime playback.
The 44.1 kHz stereo, signed 32-bit PCM WAV files in masters/ are archival
masters for future editing/export. Do not ship the masters with the game.

FILE                         TITLE                          BPM  LENGTH
game-ready/music_spring.ogg  Morning Meadow                  96   30.00s
game-ready/music_summer.ogg  Sunlit Fields                   108   26.67s
game-ready/music_fall.ogg    Golden Harvest                  88   32.73s
game-ready/music_winter.ogg  Quiet Snowfall                  64   30.00s
game-ready/music_cave.ogg    Beneath the Fields (Darker V2)  80   30.00s

IMPLEMENTATION
1. Integrate the five OGG files as looping music assets. Start with the
   season-specific track when on the farm/overworld.
2. On cave entry, override the current season with music_cave.ogg.
   Cave music is the same in all four seasons. On exit, select the current
   season's music again (resume its previous playback position if supported).
3. Crossfade between tracks over about 1–1.5 seconds. Do not restart the same
   track on every scene refresh, UI panel opening, or repeated season check.
   Avoid multiple active music instances or stacked transitions.
4. Apply the player's Music volume/mute setting to the music bus only.
   Leave ambience and SFX on their own buses. A recommended initial music
   gain is 0.35, then tune by ear against farming and mining SFX.
5. Winter and cave were mastered a little quieter intentionally. Keep those
   relative levels unless actual in-game testing indicates an adjustment is
   necessary. Don't normalize individual tracks at runtime.
6. Keep the existing cave ambience (e.g., drips) and mining SFX as separate
   audio layers; they are not baked into the music.

QA CHECKLIST
[ ] Each seasonal loop starts in the correct season.
[ ] Each track loops continuously for at least three cycles without a
    noticeable gap, click or unwanted restart on the target devices.
[ ] Cave uses the same track year-round; leaving it restores the correct
    current seasonal track.
[ ] Scene transitions crossfade and never leave two tracks playing afterward.
[ ] Music mute/volume and SFX/ambience controls remain independent.
[ ] Mining effects remain clearly audible over the cave music.
[ ] Test the chosen audio codec and looping implementation on the target
    browser/device before release.

ASSET PROVENANCE
Original compositions and synthesized ambient chords, rendered with a sampled
electric piano from the local TimGM6mb soundfont. The installed soundfont's
package metadata identifies it as GPL-2; the soundfont file is not included.
These are rendered audio exports only. Sample-use rights for commercial game
distribution have not been independently cleared; verify applicable terms
before a commercial release.
