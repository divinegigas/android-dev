# Eldritch Sweeper

A Minesweeper-style puzzle with cosmic horror instead of mines. You're an archaeologist in 1926: find the horrors
hidden under carved stone tiles and **seal** them with wards. Tap one by mistake and it's **released**: it costs
sanity, and every release is counted toward the ending. Slate, stone, glowing runes, dread.
Everything (tiles, runes, the Deep One, the beach, every sound) is drawn or synthesized in code.

- **Web playtest link:** https://claude.ai/artifact/QX4JidhKAKRisHnz9AmRGA (publish `artifact.html` with `files`
  mapping `game.js`, `audio.js`, `art.js` from `www/`; read it first in a new session, then publish with its `url`)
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
- `www/audio.js`: every sound, synthesized (stone tick, rune chimes, the chunky seal, the release roar, the
  game-over drone, the win chord) plus a low ambient drone.
- `tools/make-icon.js`: draws the launcher icon (a slate tile with the glowing ward) at every Android density.
- `android/`: the Capacitor Android project (full screen, screen kept awake, portrait, vibration, own signing key).
- `tools/test/rules-test.js`: rules, solver and generator tests (Node).
- `tools/test/flow-smoke.js <folder>`: plays title → level 1 (sealed perfectly) → level 2 (two releases, mind lost)
  → pause menu → reset confirm → level 4 → "to be continued", in headless Chromium, saving screenshots.

## The intro
A new campaign opens with six story screens (`STORY_INTRO` in `game.js`), SNES style: one idea per screen, the text
types itself out with a soft pen scratch, tap to finish the line, tap again for the next. Each has a drawn scene: the
vault in a lightning storm (thunder and a buzz), a tablet whose runes light up one by one, Hale from behind staring
out to sea (two eyes on the horizon look back), the ward cracking with red light, an eye opening, the ward blazing.
SKIP jumps straight to level 1. CONTINUE never replays it.

## How it plays (so far: the Shore, levels 1–4)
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
- The release scare: the Deep One lunges at the screen with a red/cyan colour split, torn slices, flicker, scanlines
  and grain. The Deep One art (gaunt fish skull, mismatched milky eyes, needle-toothed maw, writhing feelers) is a
  code-drawn **stand-in**: the owner will supply painted art later (`drawDeepOne` in `art.js` is the one place to swap).
- At sanity 1 the eyes go bloodshot, the screen edges redden and ink creeps in.
- **Every board is solvable without guessing.** Boards are random, and kept only if the solver clears them from the
  start tile using only what a player can see: a rune that's already satisfied clears its other neighbours; a rune
  with exactly as many hidden neighbours as missing horrors marks them all; the subset rule between two runes; and
  the total count. Generating takes well under a millisecond even for 14×14.
- **New Campaign** over existing progress asks first: "The seals will be broken…" and a **hold to break** button.
  The reset keeps settings and (later) the endings gallery.

### The campaign table (all 20 levels are in `LEVELS`; 1–4 are playable now)
| Lvl | Grid | Horrors | Sanity | Seals |
|---|---|---|---|---|
| 1 | 5×5 | 2 | 2 | 3 |
| 2 | 5×5 | 3 | 2 | 4 |
| 3 | 6×6 | 4 | 2 | 5 |
| 4 | 6×6 | 5 | 2 | 6 |

## Build plan (one playable step at a time)
1. ✅ **The Shore:** board, runes, seals, sanity, release, win/lose, levels 1–4, beach backdrop.
2. The full **release sequence** (jump scare with Shaken / Near Madness variants, the portal swallowing the board)
   and the **game over** (mind shredding, the board dissolving into maggots).
3. ✅ **Story:** the intro screens, the backdrop lines and a journal entry per level. ✅ First phone build.
4. **The Deep (levels 5–8):** water backdrop, the **Great Old One** (counts as 2), the type intro screen, sanity 3.
5. **Pinch-zoom and pan** for big boards, then **The Sky** (9–12) with the **Shoggoth**.
6. **The Stars** (13–16): **Thing in the Angles**, forced release from level 16.
7. **Prismatic Void** (17–20): **Herald** range runes, the tentacled frame, THE UNSEALED recap, the four endings,
   Endings Seen gallery.
8. **Free Mode**, settings (intensity tiers, scare toggles), music layers, then the Android app.
