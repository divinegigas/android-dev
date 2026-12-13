# Eldritch Sweeper

A Minesweeper-style puzzle with cosmic horror instead of mines. You're an archaeologist in 1926: find the horrors
hidden under carved stone tiles and **seal** them with wards. Tap one by mistake and it's **released**: it costs
sanity, and every release is counted toward the ending. Slate, stone, glowing runes, dread.
Everything (tiles, runes, the beach, every sound) is drawn or synthesized in code, except the five horrors, which
are the owner's own art (`www/deep-one.png`, `www/great-old-one.png`, `www/shoggoth.png`, `www/angles.png`,
`www/herald.png`).

- **Web playtest link:** https://claude.ai/artifact/QX4JidhKAKRisHnz9AmRGA (publish `artifact.html` with `files`
  mapping `seeds.js`, `game.js`, `audio.js`, `music.js`, `art.js`, `deep-one.png`, `great-old-one.png`, `shoggoth.png`, `angles.png` and `herald.png` from `www/`; read it first in a new session, then publish with its `url`)
- **Full design:** [DESIGN.md](DESIGN.md) (the owner's design doc). Where it differs from the repo rules in
  `CLAUDE.md` (engine, `shared/` folder, `game.json`), the repo rules win: this is a plain HTML5 canvas game like
  the others, fully self-contained.
- **Phone app:** GitHub → Releases → **Eldritch Sweeper (latest build)** → `eldritch-sweeper.apk`
- App id `com.divinegigas.eldritchsweeper`, save key `eldritch.v1`.

## Try it on a computer
Open `www/index.html` in a browser. Click to reveal; switch the bottom toggle to SEAL to place seals. Keys: `S`
switches reveal/seal mode, `Esc` pauses.

## Files
- `www/game.js`: the rules (`Board`), the no-guess solver (`Solver`), the board generator, a campaign attempt
  (`Run`), saves. The **`CFG`** block and the **`LEVELS`** table at the top hold the numbers to tweak.
- `www/art.js`: everything you see: the moonlit beach, the stone frame, tiles and runes, seals, the Deep One, the
  HUD, the release scare, win and game-over screens, input, the main loop. Test hook: `window.ELDRITCH`.
- `www/deep-one.png`, `www/great-old-one.png`, `www/shoggoth.png`, `www/angles.png`, `www/herald.png`: the owner's horror
  art (Dec 12), backgrounds cut out (Deep One, Great Old One, Thing in the Angles and Herald 720 tall; the Herald's rune
  swirls are kept as see-through glow, Shoggoth 400 tall and wide; it fills its two-tile box and turns on its side
  when the box stands upright).
  `HORROR_ART` in `art.js` lists them; each replaces that horror's code-drawn stand-in everywhere, with a soft
  sea-green rim (red and tinted when released). If a file is missing, the drawing stands in. The Thing in the Angles is red
  already, so when released it glows white-hot (`RELEASED_LOOK`) instead of the red tint, and its scratched name has a
  thick black backing (`SCRATCH_DARK`). The old drawings stay in `art.js` as
  stand-ins in case a picture fails to load. Add a new picture by putting it in `www/` and listing it there.
- **Scratched names**: each horror's name is clawed in red behind its picture (`scratchName` in `art.js`) on its
  introduction screen, its Free Mode unlock card, and in the release scares.
- **Horror cries** (`cry_*` in `audio.js`): each horror has its own sound, played when it's released, introduced,
  unlocked, or its lesson opens. Deep One: a wet, sinking croak. Great Old One: a huge drowned bell over a growl.
  Shoggoth: boiling slime with piping whistles. Thing in the Angles: rigid clicks, square tones, a metal scrape.
  Herald: whispering voices and a falling, detuned horn.
- `www/music.js`: the background music: nine original tracks written as 16-step patterns, played live by `MusicPlayer`
  (drone, choir pad, sub bass, bells, low piano, trembling strings, heartbeat, clock ticks, wind, a metallic grind,
  in a big generated reverb), plus which track plays where and how tracks are earned.
- `tools/test/render-music.js [seconds] [layers]`: renders every track offline and prints peak / RMS (peak under 1.0,
  RMS around 0.07-0.10 keeps the music under the sound effects). `tools/test/music-smoke.js <folder>`: tracks by
  place, layers, the Music Room, and new-track unlock cards.
- `www/audio.js`: every sound, synthesized (stone tick, rune chimes, the chunky seal, the release roar, the
  game-over drone, the win chord) plus a low ambient drone.
- `tools/make-icon.js`: draws the launcher icon (a slate tile with the glowing ward) at every Android density.
- `android/`: the Capacitor Android project (full screen, screen kept awake, portrait, vibration, own signing key).
- `www/seeds.js`: the pre-made campaign boards (`tools/make-seeds.js`).
- `tools/test/rules-test.js`: rules, solver and generator tests (Node).
- `tools/test/scare-smoke.js <folder>`: every scare in both variations, the portal, the return, the mild setting, and
  the whole game over, with screenshots (the test freezes the game clock and steps it, so shots land exactly).
- `tools/test/flow-smoke.js <folder>`: plays title → level 1 (sealed perfectly) → level 2 (two releases, mind lost)
  → pause menu → reset confirm → level 4 → "to be continued", in headless Chromium, saving screenshots.

## The intro
A new campaign opens with six story screens (`STORY_INTRO` in `game.js`), SNES style: one idea per screen, the text
types itself out with a soft pen scratch, tap to finish the line, tap again for the next. Each has a drawn scene: the
vault in a lightning storm (thunder and a buzz), a tablet whose runes light up one by one, Hale from behind staring
out to sea (two eyes on the horizon look back), the ward cracking with red light, an eye opening, the ward blazing.
SKIP jumps straight to level 1. CONTINUE never replays it.

## How to play (the tutorial)
**HOW TO PLAY** on the title opens seven short pages for players who have never seen Minesweeper, each with a little
animated board made of the real tiles (the runes on them are worked out from where the horrors are, so they're
always right): **The Goal** (horrors under the stones get sealed), **Reveal a Stone** (the number counts horrors on all
8 sides, corners too), **Empty Stones** (a blank opens its neighbours), **Think It Through** (a 1 touching one hidden
stone means a horror is there), **Place a Seal** (the toggle, lifting a seal, seals are limited), **Do Not Let Them Out**
(releases cost an eye of sanity and are remembered), **Winning** (seal them all; you never need to guess).
NEXT / BACK / ✕. The last page offers a **practice board**: 5×5, 3 Deep Ones, 3 sanity, 4 seals, nothing saved or
counted. After `CFG.hintAfter` (5) seconds without a move, a hint outlines a stone the runes already decide and
explains why ("Its rune counts exactly that many hidden stones…" / "…so this stone is safe"). Win: PLAY AGAIN or I AM
READY. `tools/test/tutorial-smoke.js <folder>` screenshots every page and checks practice releases aren't counted.

## The title screen
BEGIN / CONTINUE, NEW CAMPAIGN, then **HOW TO PLAY** and **THE JOURNAL** side by side, and the **Free Mode** door
(chained and locked until the campaign is finished; tapping it says THE DOOR IS SEALED). The **gear** (top right)
opens SETTINGS: sound, buzz, scares (full / mild / off), flash.

## Music
Nine original tracks (`SONGS` in `music.js`), dark and slow: drones, a choir, bells, trembling strings, a heartbeat.
Each is written in **layers**, and the deeper the place the more play: the Shore 1 (drone, wind, choir), the Deep 2
(+ sub bass, bells, piano), the Sky and the Stars 3 (+ strings, heartbeat), the Void 4 (+ ticking, a metallic
grind). At 1 sanity, or when the mind is lost, one more layer joins. Music ducks under the scares and the game over.

| Track | Style | Earned |
|---|---|---|
| The Tide Went Out | D minor, 66 BPM | from the start |
| Drowned Bells | F# minor, 58 BPM | reach level V |
| The Coiling Sky | A Phrygian, 72 BPM | reach level IX |
| Wrong Stars | E whole-tone, 80 BPM | reach level XIII |
| Prismatic Hymn | C minor, 54 BPM | reach level XVII |
| The Unsealed | G minor, 92 BPM | finish the campaign (also plays over THE UNSEALED and the endings) |
| Hale's Silence | B minor, 60 BPM, piano | win 3 Free Mode boards |
| A Tide of Teeth | D minor, 104 BPM | win 10 Free Mode boards |
| Cathedral of Eyes | E minor, 63 BPM | win 25 Free Mode boards |

Each new track gets its own UNLOCKED card (a dark record turning, notes rising) and plays on it. Earned tracks are
kept through a campaign reset (`SAVE.tracks`, `SAVE.freeWins`). **Settings → MUSIC ON/OFF** and **MUSIC ROOM**: pick
"Match the place" (each place plays its own track, or the deepest one earned) or any earned track to play
everywhere; locked tracks say how to earn them, with Free Mode progress ("1 of 10").

## The Journal (story viewer)
Four tabs:
- **OPENING**: a window onto the glowing tablet and **PLAY THE OPENING** (the six intro screens; SKIP comes back here).
- **ENTRIES**: all 20 journal entries as a scrolling list (drag or mouse wheel), grouped under each place with its
  line. An entry opens once its level card has been seen (`SAVE.journalSeen`, kept through a campaign reset);
  the rest are sealed ("Sealed. Reach this level to read it.", places not reached show "? ? ?").
- **HORRORS**: every horror met so far with its rule; tap one for its lesson.
- **ENDINGS**: four stone tablets, I to IV. Unseen ones are chained ("? ? ?", not yet seen); a seen one is broken open
  and glowing, with its name, and tapping it replays that ending (skippable, unlike the first time). "N OF 4 SEEN".

## Free Mode (DESIGN.md §4)
**Opens when the campaign reaches level V** (after the Shore; `CFG.freeUnlockAt`); a campaign reset seals it again.
It offers only what the campaign has shown you: horror types from the level they're introduced (the rest are sealed
slots marked with their level), places once reached ("match difficulty" falls back to the furthest place reached).
Everything is open once the campaign is finished. Nothing in it touches the campaign or the endings.

**UNLOCKED!** Every time a win opens something new for Free Mode, the win screen teases it ("✦ FREE MODE IS NOW OPEN ✦"
/ "✦ NEW IN FREE MODE ✦") and leaving it plays one card per unlock (Free Mode itself, each horror type, each place):
a chained tablet shakes and cracks with light, the chains snap (flash, shake, stone shards and sparks, a fanfare of
bells over a boom), then the thing rises in turning gold and rune-light rays under a punching gold **UNLOCKED**
(the Free Mode door swings open; a horror writhes; a place appears in a gold frame), with "TAP TO CONTINUE · 1 OF 3".
Level IV → V unlocks Free Mode, the Great Old One and the Deep; VIII → IX the Shoggoth and the Sky; XII → XIII the
Thing in the Angles and the Stars; XVI → XVII the Herald and the Void. Settings (remembered in
`SAVE.freeLast`): **width** and **height** 5–20 (boards don't have to be square), **difficulty** Initiate 10% /
Scholar 15% / Archaeologist 20% / Madman 25% / Custom, **horrors** (changing it switches to Custom; 1 to 35% of the
tiles), **sanity** 1–5, **seals** one spare / exact / one short (one short plays like levels 16–20, sacrifice
included), **place** (match difficulty, or any of the five), **no guessing** on/off, and which **horrors are in
play** (Deep Ones always; the chosen special types share about a quarter of the horrors, Heralds at most 2). A
summary line ("12×16 · 42 horrors · 3 sanity") sits over BEGIN.
With no guessing on, a "SUMMONING A FAIR BOARD" screen shows while the solver looks for one (up to
`CFG.freeGenMs`, 4 s); if it runs out of time the level card says "No fair board found in time. This one may need a
guess." With it off, the card says "A wild board: you may have to guess." Win or lose: PLAY AGAIN (same settings,
new board), SETTINGS, MENU. `tools/test/extras-smoke.js <folder>` covers the title, settings, Journal and Free Mode.

## How it plays (all 20 levels)
Levels 6-18 were eased on Dec 12: fewer horrors, a spare seal on 8, 9 and 13 (where new horrors arrive), and one
more sanity on 6-7, so the board density climbs smoothly to level 19 instead of jumping early.

- Tap a tile to reveal it. Safe tiles show a glowing rune: how many horrors touch it (all 8 neighbours).
- **Seal** a tile you think hides a horror: switch the bottom toggle to **SEAL** and tap it. Tap a seal again (in SEAL
  mode) to lift it. Seals are limited (shown top right). (Hold-to-seal was tried and dropped: the owner prefers the toggle.)
- Revealing a horror **releases** it: −1 sanity, a scare, the board bleeds red. At 0 sanity: **YOUR MIND IS LOST**,
  try the level again on a new board. Releases are saved the moment they happen and always count.
- A level is passed when **every horror is sealed or released**. Clearing all safe tiles is not enough.
- **LURKING** = horrors minus seals placed minus releases (the classic mine counter).
- Each level opens with a level card: the backdrop's line on the first level of a new place, then that level's
  **journal entry** (20 of them, one per level, in `JOURNAL` in `game.js`: edit the wording freely).
  Tapping it starts a **3 · 2 · 1 count-in** (drum hits, input blocked, so the tap can't touch a tile), then the start
  tile opens by itself in a ripple: the start and its neighbours are always empty.
- Juice: every UI text has a dark outline and drop shadow; HUD numbers punch up and flash when they change; "SEALED"
  pops off each seal; big cascades call out "N STONES FALL".
- **The release sequence** (`startRelease` / `drawRelease` / `drawSwallow` in `art.js`):
  1. **A jump scare** from a pool of four, never the same one twice in a row: **lunge** (the horror rushes from its
     tile at your face), **eyes** (the dark fills with opening eyes, then it's right there), **jaws** (rows of
     pixel-art fangs in fleshy gums, drawn to match the horror art by `jawStrip`, close over the screen with the horror
     between them; at Near Madness their tips are bloody), **static** (it flickers in everywhere through TV snow, then
     fills the screen). Each has two variations: **Shaken** (sanity to spare) and **Near Madness** (the hit leaves 1
     or 0): longer, redder, a heartbeat, a pulsing red edge, inverted flashes, and a scrawled line ("IT SEES YOU",
     "LET US IN", "WE REMEMBER YOUR NAME"...). Colour split, torn slices, flicker, scanlines and grain throughout.
  2. **A portal** opens on the tile (black core, red and violet spiral arms, sparks pulled in) and **swallows the
     board**: the board is torn into pieces that spiral into it, nearest first. Suction roar.
  3. The board **fades back in, tinted red**, overshoots slightly and settles, with a muffled thump.
  About 3.3 s in all (3.7 s for Near Madness). The scare art uses the type that was released.
- **Game over**: the Near Madness scare, then the mind **shreds** (three claw rips, torn slices), the hidden horrors
  show for a moment, then **maggots spread evenly over the whole screen** (pale, segmented, wriggling in place, arriving
  in a random order on an even grid until nothing else shows; a wet crawling sound), the swarm **turns to TV static**
  (grey snow, scanlines, a rolling band, a hiss), and the picture **clicks off like an old TV**: squashed to a bright
  line, the line pulls in to a dot, the dot fades (a click, a thump, a dying whine). **YOUR MIND IS LOST** comes up on
  the black screen. About 6.3 s to the buttons (`LOST` timings in `art.js`). With FLASH OFF the static and the line
  are dimmer. **TRY AGAIN** doesn't cut straight back: the screen stays dark, one sickly green eye snaps open on a
  heartbeat, its slit pupil narrows and darts, it shuts on a second heartbeat (it swells on every thump, starts closing
  on the first thump and is shut on the second), and the new board fades in (about 1.25 s; `WAKE` timings and
  `tryAgain` in `art.js`; taps wait until it's done).
- **Pixel art look** (Dec 12, to match the horror art): every backdrop and the board frame are drawn as before, then
  shrunk to chunky pixels (`PIX.size` units each), their colours stepped to `PIX.levels` per channel with an ordered
  dither, and blown back up with hard edges (`pixelate` in `art.js`, once per picture). Buttons are pixel-art slabs
  (`pxSlab`): stepped corners, a hard dark outline, banded colour, light top and dark bottom edges, a square rune
  border. Text stays smooth so it reads easily. Dec 12 later: pixels made finer (`PIX.size` 2.6 to 1.8 units,
  button pixels 1.6 to 1.1 units). The board tiles are now **shaded pixel tiles** drawn pixel by pixel on a small grid
  (`stoneTile`, `pxTile`, colours in `TILE_PAL`): black outline, cut corners, two rows of light top and left, two of
  shadow bottom and right, a dithered face that darkens toward the lower right, chips, moss on two of the four
  variants, and the carved mark as a dark groove with a lit lip. Opened tiles are sunken hollows, released ones a
  scorched pit with red cracks. The grid size is fixed per board (`tileGrid`), so zooming just makes the pixels bigger.
  Dec 12 evening: button faces shade at 45 degrees from the light top-left corner to the dark bottom-right one
  (dithered, cached in `buttonFace`), with light on the top and left edges and shadow on the bottom and right. The game
  over maggots are slightly pixelated too (`maggotSprites`, pixels about 1.25 units, drawn with hard edges).
- **Content settings** (title and pause menu, saved, kept through a reset): **SCARES FULL / MILD / OFF** (mild: a
  smaller, steadier horror, no screech, shorter; off: no scare, just the portal) and **FLASH ON / OFF** (screen
  flashes, shakes and flicker). The faces are code-drawn **stand-ins** for the owner's art later.
- At sanity 1 the eyes go bloodshot, the screen edges redden and ink creeps in.
- **New Campaign** over existing progress asks first: "The seals will be broken…" and a **hold to break** button.
  The reset keeps settings and the endings seen.

### The horrors (`HORROR_TYPES` and `MIX` in `game.js`)
| Horror | From | Rule |
|---|---|---|
| Deep One | 1 | Counts 1 on the 8 runes around it. |
| Great Old One | 5 | Counts **2**. |
| Shoggoth | 9 | Fills **two side-by-side tiles**. Each rune touching it counts it once. One seal binds both (a dashed chain shows it), one tap releases both. |
| Thing in the Angles | 13 | Only the 4 runes **straight** above/below/left/right sense it, never diagonals. (A tile a "0" leaves shut is one of these.) |
| Herald | 17 | Counts 1, but every rune beside it shows a **range** like "2–3" (one of the two is true), in violet with a dashed ring. |
Each new type gets an introduction screen (name, picture, rule, a line from the journal) the first time it appears,
with two buttons: **SHOW ME HOW** (an optional lesson) or **I'LL MANAGE** (straight to the level card).

**Lessons** (`HORROR_LESSONS` in `art.js`, "KNOW YOUR ENEMY"): three animated pages per horror, played like HOW TO
PLAY, with little boards laid out by the real rules (`lessonBoard`) so every rune shown is correct:
- Great Old One: *It counts twice* · *A number too big* (a 2 touching one hidden stone must be one) · *Keep count*.
- Shoggoth: *Two tiles, one horror* · *One seal binds both* · *How to beat it* (the other half is straight beside it).
- Thing in the Angles: *Only straight lines* · *The stone left shut* (a blank leaves a corner shut: that's it) ·
  *How to beat it* (look out from a rune in four straight lines).
- Herald: *It blurs the runes* · *Follow the blur* (it hides where the blurred runes meet; plain runes never touch it)
  · *Read it true*.
GOT IT carries on to the level card. Every lesson can be replayed from the Journal's **HORRORS** tab, which lists the
horrors met so far (the Deep One opens HOW TO PLAY; ones not met yet say which level they appear on).
`tools/test/lesson-smoke.js <folder>` screenshots every lesson page.

The practice board's hints also compare two runes when one rune alone doesn't decide anything.
The level card shows which horrors wait on that board (`×2` each) from level 5 on.
Special horrors stay at or under about a quarter of each board; Heralds: 1 on levels 17–18, 2 on 19–20.

### Forced release (levels 16–20)
There's one seal fewer than horrors. When the seals run out with one horror left: **THE SEALS ARE SPENT · ONE MUST GO
FREE**. Releasing that last one finishes the level and is the price, not a mistake: it **costs no sanity** (it still
counts toward the ending). So a flawless run releases exactly 5. (This settles the design's open question about
reaching the sacrifice at 1 sanity.) Any other release that would take sanity to 0 still loses the level.

### Big boards
From 9×9 up there's a **magnifier** (top right) stepping through 1×, 1.7× and 2.6×, and **pinch to zoom**; drag with
one finger to pan a zoomed board. A drag is never a tap. Tiles are redrawn sharp once the zoom settles.

### No guessing, ever
Every campaign board is **solvable without guessing**. The solver (`Solver` in `game.js`) plays the way a careful
player would, using only what's visible (runes, ranges, which types are on the board and how many):
each hidden tile has a set of things it could still be; it looks at one rune at a time, then at pairs of nearby runes
sharing tiles, then at small linked patches (up to `CFG.patchMax` tiles), trying every arrangement that fits and
keeping only what they all agree on. Plus: once every horror of a type is found, no other tile can be one; once every
horror tile is known, the rest is safe.
Boards are made **ahead of time** by `node tools/make-seeds.js` (4 processes in parallel, ~15 minutes for all 20 levels)
into `www/seeds.js`: random boards, and when the solver gets stuck, a horror causing the doubt is moved and the board
re-checked from scratch (kept only if it gets more solvable). 40 boards per level for 1–8, 24 for 9–14, 12 for 15–20,
each dealt with one of 8 rotations/mirrors. The rules test re-checks every stored board.

### The end
After level 20: **THE UNSEALED**, a roll call of every horror released in the campaign (failed attempts included),
grouped by type, then the total. Exactly 5 lingers on "Five. The price, and not one more." Then the ending
(`ENDINGS` in `game.js`, thresholds never shown): 5 → I. The Quiet Dawn, 6–15 → II. Whispers, 16–30 → III. The Long
Night, 31+ → IV. Nothing Remains, each told over a drawn scene. The title then shows endings seen (kept through resets).

### Places
The Shore (beach, tide, fog) → The Deep (light shafts, drowned columns, kelp, rising bubbles) → The Sky (clouds coiling
around a black eye) → The Stars (an eye-shaped constellation, a ringed planet, twinkling) → Prismatic Void (drifting
nameless colours, shards). The stone frame darkens and cracks more each level, glowing cracks from the Sky on, and in
the Void tentacles writhe out from behind it.

### The campaign table (`LEVELS` and `MIX` in `game.js`)
| Lvl | Grid | Horrors | Specials | Sanity | Seals |
|---|---|---|---|---|---|
| 1–4 | 5×5, 5×5, 6×6, 6×6 | 2, 3, 4, 5 | – | 2 | horrors + 1 |
| 5–8 | 7×7, 7×7, 8×8, 8×8 | 6, 7, 8, 9 | Great Old Ones 1, 2, 2, 3 | 2, 3, 3, 3 | horrors + 1 |
| 9–12 | 9×9, 9×9, 10×10, 10×10 | 11, 12, 15, 17 | + Shoggoths 1–2 | 3 | 9 is +1; then exact |
| 13–16 | 11×11, 11×11, 12×12, 12×12 | 19, 21, 25, 27 | + Things in the Angles 1–3 | 3, 3, 4, 4 | 13 is +1; then exact; 16 is horrors − 1 |
| 17–20 | 13×13, 13×13, 14×14, 14×14 | 30, 33, 41, 43 | + Heralds 1, 1, 2, 2 | 4 | horrors − 1 |

## Build plan (one playable step at a time)
1. ✅ **The Shore:** board, runes, seals, sanity, release, win/lose, levels 1–4, beach backdrop.
2. ✅ The full **release sequence** (scare pool with Shaken / Near Madness, the portal swallowing the board) and the
   **game over** (mind shredding, maggots), plus SCARES and FLASH settings.
3. ✅ **Story:** the intro screens, the backdrop lines and a journal entry per level. ✅ First phone build.
4. ✅ **Levels 5–20:** the Deep, the Sky, the Stars, the Prismatic Void; Great Old One, Shoggoth, Thing in the Angles,
   Herald; new-horror screens; zoom and pan; forced release; THE UNSEALED and the four endings.
5. ✅ The Journal (opening, entries, endings) and Free Mode behind a sealed door on the title.
8. **Free Mode**, settings (intensity tiers, scare toggles), music layers, then the Android app.
