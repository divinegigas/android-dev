# Kingsroad Academy

An offline app that teaches and plays four games: **Chess**, **Shogi**, **Hnefatafl** (with a quick 7×7 Brandubh
board too) and **Gliński's hex chess**. Each gets a 20-lesson campaign in three tiers and Freeplay against an AI
with four levels. It's built one stage at a time on a shared core that every variant plugs into. Classic Wood is
the default look; Cartoony and 90s CGI skins unlock through the campaign.

- **Web playtest link:** https://claude.ai/artifact/FNnPKF9jMcx4oPQrjobx5n (publish `artifact.html` with `files` mapping `game.js`, `chess.js`, `audio.js`, `art.js` from `www/`; read it first in a new session, then publish with its `url`)
- **Phone app:** GitHub → Releases → **Kingsroad Academy (latest build)** → `kingsroad-academy.apk` (built only when asked)
- App id `com.divinegigas.kingsroad`, save key `kingsroad.v1`.

## Decisions (from the build brief's open questions)
- **Engine:** the repo's recipe (plain JavaScript on a canvas, wrapped by Capacitor), not Godot. Same playtest link
  and APK workflow as the other games. LAN play (Stage 8) will need a small native plugin for the local network.
- **Lessons:** the Tier 1 basics count inside the 20 lessons (6 basics + 9 guided puzzles + 5 challenges).
- **Hnefatafl:** Copenhagen 11×11, plus a 7×7 Brandubh board for quick games.
- **Skins** unlock through campaign progress only.
- **Shogi pieces:** a toggle between kanji and learner icons, icons by default (assumed, not yet asked).

## Build stages
1. **Core and chess rules** ← *now*: board geometry (square and hex), full chess rules, pass-and-play, Classic
   Wood, save and resume.
2. Chess AI and Freeplay (four levels, side choice, undo, move list).
3. Campaign system and the 20 chess lessons.
4. Shogi. 5. Hnefatafl (+ Brandubh). 6. Gliński hex chess. 7. Skins and unlocks. 8. LAN multiplayer and the first APK.

## Try it on a computer
Open `www/index.html` in a browser. Tap or drag pieces. Keys in a game: `Z` undo, `F` flip the board, `Esc` menu.

## Files
- `www/game.js`: the shared core. `CFG` (numbers to tweak), board geometry (`SquareGrid`, `HexGrid`, one interface
  so rules never assume squares), `VARIANTS` (where rules modules register), `Session` (one game: every move from
  any player goes through `play()`, plus undo, save and restore), and saves.
- `www/chess.js`: the chess rules (`Chess`): legal moves, make/undo, check, every way a game ends, FEN in and out,
  move names (SAN like `Nf3`, ids like `g1f3`).
- `www/art.js`: everything you see: the Classic Wood skin (`SKIN`), the turned wooden pieces (drawn as lathe
  profiles in code), the board, title screen, plates, promotion picker, the checkmate and draw shows, input, main
  loop. Test hook: `window.KINGSROAD`.
- `www/audio.js`: sounds, synthesized: wooden knocks for moves, captures and castling, a bell for check, a sparkle
  for promotion, a brass fanfare for checkmate, a soft chord for draws.
- `tools/test/rules-test.js`: rules tests (perft on five standard positions, every draw rule, special moves, SAN,
  save/restore, hex geometry).
- `tools/test/flow-smoke.js <folder>`: plays the real game in headless Chromium (title, tap and drag moves,
  Scholar's mate and the show, undo, castling, check, flip, promotion, stalemate, save and continue) with screenshots.
- `tools/make-icon.js`: draws the launcher icons from the game's own king.

## How it plays (Stage 1)
- **Pass & Play:** two players on one phone. Tap a piece to see where it can go (dots; rings for captures), tap a
  target or drag the piece there. Last move is tinted gold; a king in check glows red and the plate says IN CHECK.
- **Plates** above and below the board show each side's captured pieces and material lead (+N).
- **FLIP** turns the board around. **AUTO-FLIP** (title screen setting) turns it to face whoever is to move.
- **UNDO** takes back one move at any time, even a checkmate. **NEW GAME** asks for a second tap mid-game.
- **Game over:** checkmate topples the beaten king, then CHECKMATE slams in letter by letter over spinning gold
  rays with confetti, sparks and a fanfare. Draws (stalemate, threefold repetition, fifty-move rule, insufficient
  material) get a calmer silver show. SEE THE BOARD hides the show to look at the final position.
- **Saving:** the game in progress is saved after every move; CONTINUE GAME on the title screen picks it up.

### Rules notes
- Threefold repetition and the fifty-move rule end the game automatically (no claim button). Positions count as
  repeated only if the pieces, side to move, castling rights and any legal en passant capture all match.
- Insufficient material: bare kings, a single knight or bishop, or bishops that all stand on one colour.

## The numbers (`CFG` in game.js)
| Setting | Value | What it does |
|---|---|---|
| `moveAnim` | 0.22 s | how long a piece slides |
| `captureFade` | 0.3 s | captured piece vanishing |
| `dragLift` | 1.25× | size of a dragged piece |
| `flipAnim` | 0.5 s | board turning around |
| `autoFlipDelay` | 0.45 s | pause before auto-flip |
| `checkToast` | 1.1 s | CHECK! banner |
| `overDelay` | 0.9 s | pause before the game-over show |
| `moveListShown` | 6 | moves in the ticker under the board |
