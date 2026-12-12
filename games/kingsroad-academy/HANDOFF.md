# Kingsroad Academy: handoff for a fresh session

Read `/CLAUDE.md` (the rules for every step), then `README.md` here (design, files, numbers), then this.

## Where things are
- Branch: `claude/kingsroad-apk-ready` (Hnefatafl Tiers 2–3, all of hex chess, the APK check), on top of
  `ccr-0c2a8b9c-kpp2dt`; draft PR #2 into that branch. Nothing merged to `main`, no APK built yet.
- Web playtest artifact: slug `746a879d-6a65-4184-b80a-5f0b29570c01`,
  https://claude.ai/artifact/FNnPKF9jMcx4oPQrjobx5n. Republish with `publish_files`: `artifact.html` as `index.html`
  plus every changed script from `www/` under its own name. Get the live version with `get_artifact` first
  (it's the `base_version`).
- Script order (index.html and artifact.html): game.js, chess.js, shogi.js, tafl.js, glinski.js, ai.js,
  lessons-chess.js, lessons-shogi.js, lessons-tafl.js, lessons-glinski.js, audio.js, music.js, ui.js, art-shogi.js,
  art-tafl.js, art-hex.js, art.js.

## Status by game
- **Chess**: done. Campaign Tiers 1–3 (c01–c20), VS COMPUTER (Pupil, Squire, Knight, Master; Squire, Knight
  and Master each win a piece style), STYLE (boards, pieces, music).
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
- **Gliński hex chess** (`glinski`): done. Rules (perft-checked), hex board, PASS & PLAY, VS COMPUTER (wins
  give its three piece styles), STYLE with four boards (Emerald Hall, Grey Marble, Honeycomb, Neon Hive).
  Campaign g01–g20: Basics (g06 ends in a game vs Pupil), Tier 2 tactics found by a themed search, Tier 3 endings
  and games vs Knight (g16, g17, g18, g20). Every puzzle passes `puzzle-check.js`.
- **Stage 7** (skins and unlocks): done; `rules-test.js` audits every prize list.
- **Stage 8**: LAN play done (owner's call, Dec 11: LAN only, nickname first, hosts found on the wifi by
  themselves, address as fallback, friends by player id + nickname). Our own plugin, no npm package:
  `android/.../KingsroadLanPlugin.java` + `LanCore.java`, registered in `MainActivity`; page side `www/net.js`
  and `www/art-lan.js`. Tested with two copies on one machine (`lan-smoke.js`) and `LanCoreCheck.java`; the
  plugin's Capacitor calls were only checked against stand-ins (no Android SDK here), so the first APK build is
  its real compile. Not yet tried on real phones. The APK is held until the owner says to build it.

## Open ideas from the owner
- Chess sub-games ("variants on a normal chess board"). Offered: Chess960, King of the Hill, Three-check, Horde,
  Atomic. The owner hasn't picked yet. `BOARD_PICKS` in art.js is ready to take a chess entry, and PASS & PLAY can
  open the picker.
- Lessons are the priority for games the owner doesn't know (they're a chess beginner).
- Piece styles (owner's call, Dec 11): 15 in one shared list, 3 free, 3 to win in each game, each usable in every
  game; each game keeps its own pick. Pupil wins nothing.
- Music (owner's call, Dec 11): Study Hall free, then 3 tracks per game (jazzy, upbeat, from the game's culture)
  won with that game's own lesson stars, 6 / 18 / 30 of 60; every track plays everywhere (one global `track`).
  The nine new tracks were balanced by measurement only; nobody has listened to them yet.
- Android's back button (owner's yes, Dec 11): `@capacitor/app` plus `goBack()` in art.js; back closes a panel or
  goes up a screen, and leaves the app only from the bare title. Esc does the same on a computer.

## Testing (from this folder)
- `node tools/test/rules-test.js` (about 1400 checks), `node tools/test/puzzle-check.js` (lesson answers unique).
- Smoke suites: `node tools/test/<name>.js <screenshot folder>`, one at a time (they flake under parallel load).
  The suites are back, flow, ai, lan (needs `-r ./tools/test/use-nodom.js`), lesson, map, moves, music, pieces, shogi, shogi-lessons, style, tafl, tafl-lessons,
  tafl-style, tafl-tiers, hex, hex-lessons, hex-tiers, tier1, tier2, tier3 and title. music-smoke needs its folder to exist already.
- Look at the screenshots (393×852, deviceScaleFactor 2) before calling a step done.

## Engine notes
- A variant supplies what `ai.js` lists at its top. The optional `repeatScore()` lets a repeated position score
  as something other than a draw (Hnefatafl: bad for the defenders).
- Hnefatafl's evaluation is in `tafl.js` (`evaluate()`), with the numbers in the README.
- Lesson steps: `expect` is a list of move ids, `'win'`, `'mate'` or `'check'`. `game: <level>` makes the step a
  real game vs the computer, and `side` sets the player's side in a game step.
