# Kingsroad Academy: handoff for a fresh session

Read `/CLAUDE.md` (the rules for every step), then `README.md` here (design, files, numbers), then this.

## Where things are
- Branch: `ccr-0c2a8b9c-kpp2dt` (all work so far; nothing merged to `main`, no APK built yet).
- Web playtest artifact: slug `746a879d-6a65-4184-b80a-5f0b29570c01`,
  https://claude.ai/artifact/FNnPKF9jMcx4oPQrjobx5n. Republish with `publish_files`: `artifact.html` as `index.html`
  plus every changed script from `www/` under its own name. Get the live version with `get_artifact` first
  (it's the `base_version`).
- Script order (index.html and artifact.html): game.js, chess.js, shogi.js, tafl.js, ai.js, lessons-chess.js,
  lessons-shogi.js, lessons-tafl.js, audio.js, music.js, ui.js, art-shogi.js, art-tafl.js, art.js.

## Status by game
- **Chess**: done. Campaign Tiers 1–3 (c01–c20), VS COMPUTER (Pupil, Squire, Knight, Master; wins give piece
  sets), STYLE (boards, pieces, music).
- **Shogi**: done, awaiting balancing. Campaign s01–s20 (Tier 3 is a first draft), VS COMPUTER, STYLE with
  placeholder prizes.
- **Hnefatafl** (`tafl` 11×11 Copenhagen, `brandubh` 7×7):
  - full rules: shieldwall, edge fort and encirclement on 11×11 only;
  - every non-escape, non-capture ending explained on the end screen (`taflWhy` in art.js);
  - PASS & PLAY with a board picker (`BOARD_PICKS`);
  - VS COMPUTER (side, board, level);
  - Campaign t01–t20: Basics (t06 ends in a game vs Pupil), Tier 2 tactics, Tier 3 with games vs Squire (t17)
    and Knight (t20); every puzzle checked by `tools/test/tafl-solver.js`;
  - STYLE with boards (Classic Ash, Frost Birch, Ember Hall, Northern Lights from the three tiers) and piece
    styles won from each computer level (`taflPieces`).
- **Gliński hex chess**: not started (title card shows COMING SOON).

## Open ideas from the owner
- Chess sub-games ("variants on a normal chess board"). Offered: Chess960, King of the Hill, Three-check, Horde,
  Atomic. The owner hasn't picked yet. `BOARD_PICKS` in art.js is ready to take a chess entry, and PASS & PLAY can
  open the picker.
- Lessons are the priority for games the owner doesn't know (they're a chess beginner).

## Testing (from this folder)
- `node tools/test/rules-test.js` (about 1300 checks), `node tools/test/puzzle-check.js` (lesson answers unique).
- Smoke suites: `node tools/test/<name>.js <screenshot folder>`, one at a time (they flake under parallel load).
  The suites are flow, ai, lesson, map, moves, music, pieces, shogi, shogi-lessons, style, tafl, tafl-lessons,
  tafl-style, tafl-tiers, tier1, tier2, tier3 and title. music-smoke needs its folder to exist already.
- Look at the screenshots (393×852, deviceScaleFactor 2) before calling a step done.

## Engine notes
- A variant supplies what `ai.js` lists at its top. The optional `repeatScore()` lets a repeated position score
  as something other than a draw (Hnefatafl: bad for the defenders).
- Hnefatafl's evaluation is in `tafl.js` (`evaluate()`), with the numbers in the README.
- Lesson steps: `expect` is a list of move ids, `'win'`, `'mate'` or `'check'`. `game: <level>` makes the step a
  real game vs the computer, and `side` sets the player's side in a game step.
