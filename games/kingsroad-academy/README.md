# Kingsroad Academy

An offline app that teaches and plays four games: **Chess**, **Shogi**, **Hnefatafl** (with a quick 7×7 Brandubh
board too) and **Gliński's hex chess**. Each gets a 20-lesson campaign in three tiers and Freeplay against an AI
with four levels. It's built one stage at a time on a shared core that every variant plugs into. Classic Wood is
the default look; Cartoony and 90s CGI skins unlock through the campaign.

- **Web playtest link:** https://claude.ai/artifact/FNnPKF9jMcx4oPQrjobx5n (publish `artifact.html` as `index.html` with `files` mapping every script from `www/`: `game.js`, `chess.js`, `shogi.js`, `ai.js`, `lessons-chess.js`, `lessons-shogi.js`, `audio.js`, `music.js`, `ui.js`, `art-shogi.js`, `art.js`, plus `tafl.js`, `lessons-tafl.js`, `art-tafl.js`, `glinski.js`, `lessons-glinski.js`, `art-hex.js`, `net.js`, `art-lan.js`; read it first in a new session, then publish with its `url`)
- **Phone app:** GitHub → Releases → **Kingsroad Academy (latest build)** → `kingsroad-academy.apk` (built only when asked)
- App id `com.divinegigas.kingsroad`, save key `kingsroad.v1`.

## Decisions (from the build brief's open questions)
- **Engine:** the repo's recipe (plain JavaScript on a canvas, wrapped by Capacitor), not Godot. Same playtest link
  and APK workflow as the other games. LAN play has its own small native plugin (`KingsroadLanPlugin`, our code,
  no npm package): see LAN play below.
- **LAN play (owner's call, Dec 11):** local network only, two phones on the same wifi (a phone's hotspot counts).
  A nickname first; one player hosts and the other finds the game on the wifi by itself, with typing the host's
  address as the fallback. Everyone you play is saved as a friend by a lasting player id plus their nickname (not by
  address, since home addresses change), and friends on the same wifi show up to invite.
- **Lessons:** the Tier 1 basics count inside the 20 lessons (6 basics + 9 guided puzzles + 5 challenges).
- **Hnefatafl:** Copenhagen 11×11, plus a 7×7 Brandubh board for quick games.
- **Cosmetics** unlock through campaign progress only, chosen separately in the STYLE menu (mix and match):
  **boards** unlock by completing a tier (Tier 1 Cartoony Candy, Tier 2 Neon Arcade, Tier 3 90s CGI Chrome; Classic
  Wood is the default), **piece styles** by beating a computer level for the first time (see Piece styles below), **music** with each game's own lesson stars (see Music below).
- **Music (owner's call, Dec 11):** each game has three tracks to win, a jazzy one, an upbeat one and one
  inspired by the game and its culture, unlocked with stars from that game's own 20 lessons (60 stars):
  jazzy at 6, upbeat at 18, culture at 30 (`MUSIC_STARS`, `gameStars()` in game.js). Every track plays
  everywhere; the pick is one global `track`. Study Hall stays free. Chess: **Café Gambit** / **Night Arcade** /
  **Grand Tourney**; shogi: **Kissa After Hours** / **Shibuya Drive** / **Shrine Garden**; Hnefatafl (either
  board): **Fjord Night** / **Longship Reel** / **Skald's Hall**; hex chess: **Warsaw Nocturne** / **Hive Swing**
  / **Village Mazurka**. A track saved before this change that is now locked falls back to Study Hall.
- **Shogi pieces:** a toggle between kanji and learner icons, icons by default (assumed, not yet asked). The
  toggle is FACES on the shogi STYLE → PIECES tab and the KANJI / ICONS chip in a game (saved as `shogiKanji`).
- **Piece styles (owner's call, Dec 11):** every style works in every game, and each game has three to win. One
  shared list, `PIECE_SETS` in game.js (the old `pieces`, `shogiPieces`, `taflPieces` and `glinskiPieces` lists are
  aliases of it). Free: **Classic Wood**, **Boxwood**, **Glass & Bone**. Won by beating Squire / Knight / Master
  at: chess → **Cartoony**, **Royal Gold**, **90s CGI**; shogi → **Cherry Wood**, **Ebony**, **Gilded**;
  Hnefatafl (either board) → **Amber & Jet**, **Iron & Silver**, **Dragon Gold**; hex chess → **Ivory & Onyx**,
  **Jade**, **Runestones**. Pupil is the warm-up and wins nothing. Wins are kept per game in `SAVE.beaten`
  (`club`, `shogi.club`, `tafl.club`, `glinski.club`). Each game keeps its own pick (`pieces`, `shogiPieces`,
  `taflPieces`, `glinskiPieces`). A style designed for one game is drawn in another by reading its colours into a
  palette (light side, dark side, ink) and re-cutting it: `lookPalette`, `chessLook`, `shogiLook`, `taflLook` in
  art.js. The PIECES tab shows all 15 in one row per game, this game first, each drawn in this game's shapes.
- **Shogi prizes (placeholders, to be reworked):** shogi has its own STYLE menu, like chess. Boards: **Classic
  Kaya** (default), Tier 1 **Cherry Blossom**, Tier 2 **Ink & Steel**, Tier 3 **Gold Leaf**. Piece styles: see above. They are recolourings of the one board and piece drawing in
  `art-shogi.js` (`SHOGI_BOARDS`, `SHOGI_PIECE_STYLES`); saved as `shogiBoard` / `shogiPieces`.
- **Hex chess prizes:** hex chess has its own boards: **Emerald Hall** (default), Tier 1 **Grey Marble**, Tier 2
  **Honeycomb**, Tier 3 **Neon Hive** (`HEX_BOARDS` in art-hex.js, saved as `glinskiBoard`). Pieces: see Piece styles; hex chess keeps its own pick (`glinskiPieces`).
- **Hnefatafl prizes:** Hnefatafl has its own STYLE menu too, shared by both board sizes. Boards: **Classic Ash**
  (default), Tier 1 **Frost Birch**, Tier 2 **Ember Hall**, Tier 3 **Northern Lights**. Piece styles: see above. Colourings of the one board and piece
  drawing in `art-tafl.js` (`TAFL_BOARDS`, `TAFL_PIECE_STYLES`); saved as `taflBoard` / `taflPieces`. In art.js,
  `PRIZES` holds each game's prize lists, what's equipped and how to draw them, so the STYLE menu, the tier
  ceremony, the setup panel and NEW PIECES WON work the same for every game.

## Build stages
1. **Core and chess rules** ✔: board geometry (square and hex), full chess rules, pass-and-play, Classic
   Wood, save and resume.
2. **Chess AI and Freeplay** ✔, in three steps: (a) the computer plays, with side choice, four levels and
   undo ✔; (b) tuning the levels ✔ (measured below); (c) the full move list ✔.
3. **Campaign system and the 20 chess lessons** ✔, in steps: (1) the lesson engine and Lesson 1, the rook ✔;
   (2) Tier 1 basics, lessons 2–6 ✔; (3) the campaign map, progress, skipping to the boss and tier rewards ✔; (4) Tier 2 guided puzzles and the
   puzzle checker ✔; (5) Tier 3 challenges ✔.
   Inserted: **the STYLE menu** (boards, piece sets, music) — step 1, the menu and the four boards ✔; step 2,
   background music ✔; step 3, four piece sets won by beating each computer level ✔.
4. Shogi ✔ (balancing after playtesting), in steps: (1) the rules, board, pieces, hands and drops, pass & play ✔; (2) the Basics
   (Tier 1, lessons 1–6) ✔ (moved ahead of the computer, so the moves are learned first); (3) the computer
   opponent ✔ (VS COMPUTER on the shogi menu, and lesson 6 became a real game against Pupil); (4) Tier 2, part 1:
   lessons 7–10 ✔; (5) Tier 2, part 2: lessons 11–15 and the boss ✔; (6) the same menu as chess (CAMPAIGN, STYLE),
   placeholder prizes, and a first draft of Tier 3 ✔. Balancing and a Tier 3 rework after playtesting.
5. Hnefatafl (+ Brandubh) ← *now*, in steps: (1) the rules, board, pieces and pass & play for both sizes ✔;
   (2) PASS & PLAY picks the board size; the Basics (Tier 1, lessons 1–6) ✔; (3) the computer opponent (VS COMPUTER,
   both sizes) and lesson 6 ending in a real game against Pupil ✔; (4) the full Copenhagen rules (shieldwall, edge
   fort, encirclement) and an explanation for every ending ✔; (5) prizes and STYLE ✔; (6) Tier 2 (lessons 7–15) and Tier 3 (lessons 16–20), every puzzle checked by a small Hnefatafl solver ✔.
6. Gliński hex chess ✔, in steps: (1) the rules, hex board, menus, pass & play and VS COMPUTER ✔; (2) STYLE and
   prizes ✔; (3) the Basics (lessons 1–6, ending in a game against Pupil) ✔; (4) Tier 2 tactics (lessons 7–15)
   and Tier 3 (lessons 16–20), every puzzle checked by the engine ✔.
7. Skins and unlocks ✔: every game has its boards (one per tier), three piece styles to win (usable in every game) and the
   shared music; `rules-test.js` checks that every prize in every game can be won and every campaign is full.
8. LAN multiplayer ✔ (see LAN play below), then the first APK ← *now*: ready to build when the owner asks (the
   build runs the rules tests and the puzzle checker first). Nobody has tried LAN play on real phones yet.

## Try it on a computer
Open `www/index.html` in a browser. Tap or drag pieces. Keys in a game: `Z` undo, `F` flip the board, `Esc` menu.

## Files
- `www/game.js`: the shared core. `CFG` (numbers to tweak), board geometry (`SquareGrid`, `HexGrid`, one interface
  so rules never assume squares), `VARIANTS` (where rules modules register), `Session` (one game: every move from
  any player goes through `play()`, plus undo, save and restore), and saves.
- `www/chess.js`: the chess rules (`Chess`): legal moves, make/undo, check, every way a game ends, FEN in and out,
  move names (SAN like `Nf3`, ids like `g1f3`).
- `www/shogi.js`: the shogi rules (`Shogi`, the same interface as `Chess`): board moves and drops, the hands,
  promotion (optional in the far three ranks, forced where a piece could never move again), nifu, uchifuzume,
  sennichite and perpetual check, SFEN in and out, Western notation (`P-7f`, `Bx2b+`, `N-7c=`, `S*5e`) and USI
  ids (`7g7f`, `8h2b+`, `P*5e`). Board names use `ShogiGrid`: files 9..1 left to right, ranks a..i top to bottom.
  It also gives the shared AI (`ai.js`) what it needs: a hash with the hands in it, captures for the quiet-down
  search, and `evaluate()`: material on the board and in hand (`SG_EVAL`, `SG_HAND`), pawns/silvers/knights
  moving up, and king safety (golds and silvers beside your king are good; enemy pieces near it, and pieces in the
  enemy's hand, are danger that grows as it piles up).
- `www/lessons-shogi.js`: the shogi lessons as data (`LESSONS.shogi`), the chess format with shogi squares and
  move ids. Positions are written with `sp('K5i G4i p5c', 'GS')` (pieces on squares, then Sente's hand).
- `www/art-shogi.js`: how shogi looks: the board (crimson frame, kaya wood, ruled lines, star points) and the
  five-sided pieces in two faces (learner icons: a letter plus a map of where the piece can go, dots for one
  step and arrows for sliding; or kanji), red when promoted.
- `www/tafl.js`: the Hnefatafl rules, one class per size from `makeTaflClass`: `Hnefatafl` (`'tafl'`, Copenhagen
  11 x 11) and `Brandubh` (`'brandubh'`, 7 x 7). Same interface as `Chess`. Positions are FEN-like rows
  (`A` attacker, `d` defender, `k` king) then `a` or `d` for the side to move; moves are ids like `d1d4`
  (`a4a11` on the big board) and read `d1-d4xd5` (`#` when the king is taken). A move object lists every
  piece it captures (`caps`), so the screen can show double and triple captures. It also gives the shared AI
  what it needs: a hash, captures and escapes for the quiet-down search, and its own evaluation (below).
- `www/lessons-tafl.js`: the Hnefatafl lessons as data (`LESSONS.tafl`), on the 11 x 11 board. Positions are written
  with `tf('kf6 de5 Ad3', 'd')` (pieces on squares, then whose move). Answers may be `expect: 'win'` (the king
  escapes, or is taken).
- `www/art-tafl.js`: how Hnefatafl looks: pale ash squares in a dark frame with a blue inlay, the throne and
  corners in Viking blue with carved knots, and round domed pieces (blue glass attackers, bone defenders, a
  king in a golden horned helmet).
- `www/glinski.js`: the hex chess rules (`Glinski`, the same interface as `Chess`): the 91-cell board, all six
  pieces with their twelve-direction moves, pawn double steps from any starting cell, en passant, promotion on the
  last cell of each file, stalemate as a win, every draw rule. `glp('Kg1 Qe1 kf7', 'w')` writes a position from a
  list of pieces (used by the lessons and tests). Its own evaluation for the shared AI.
- `www/lessons-glinski.js`: the hex chess lessons as data (`LESSONS.glinski`), the chess format with hex cells.
- `www/art-hex.js`: how hex chess looks: 91 hexagons in three shades in a six-sided frame with an emerald inlay,
  the four board colourings (`HEX_BOARDS`). The pieces are the chess sets.
- `www/ai.js`: the AI player (`AISearch`), one engine for every variant: alpha-beta with iterative deepening
  and a time limit, a transposition table, killer/history move ordering, null-move pruning, check extension and
  a captures-only "quiet down" search. It thinks in slices of `CFG.aiSliceMs` per frame (a generator that pauses),
  so the board never freezes. Each variant supplies its own moves and evaluation (chess: material, piece-square
  tables blended from middlegame to endgame, and a "mop-up" bonus that herds a lone king to the edge).
- `www/ui.js`: the menu look (see "Menu style" below): `THEMES` (one colour per game), slanted shapes
  (`slant`), tilted headings (`headText`), cut-out letters (`cutoutWord`), tags (`uiTag`), slanted buttons
  (`uiButton`), the cached colour layers with halftone and stripes (`themeLayer`), piece silhouettes
  (`silhouette`, `SILHOUETTES`) and the diagonal slash wipe between games (`drawThemeWipe`).
- `www/art.js`: everything you see: the board skins (`SKIN`), the pieces (drawn as lathe profiles in code), the
  board, every screen (built from ui.js parts), plates, promotion picker, the checkmate and draw shows, input,
  main loop. Test hook: `window.KINGSROAD`.
- `www/lessons-chess.js`: the chess lessons as data (`LESSONS.chess`). The format is documented at the top of the
  file: each step has an instruction, glowing squares, and either nothing (a CONTINUE step), the expected move(s),
  or a goal (reach a square / capture everything) with a solution and a par. `LessonRun` in game.js runs any of
  them; art.js only draws it.
- `www/music.js`: background music, played live by a small Web Audio synth (no files). Each track (`TRACKS`) is a
  4-chord progression with patterns for drums, bass, chords and a melody, arranged over a 16-bar cycle (intro,
  full section with the melody, breakdown) with swing (`swing` on 16ths, `swing8` on 8ths for jazz), a shared
  reverb and per-track tone; `steps` sets a bar's length (12 for the 3/4 mazurka). Instruments include drums,
  brushes, ride, upright and bowed bass, piano, electric piano, vibes, sax, muted trumpet, flugelhorn, clarinet,
  shakuhachi and tin whistle, koto, taiko, frame drum, fiddle, accordion, guitar, slap bass, choir and lur. Notes
  are scheduled 0.3 s ahead. `musicRenderOffline()` renders a track for the tests.
- `www/audio.js`: sounds, synthesized: wooden knocks for moves, captures and castling, a bell for check, a sparkle
  for promotion, a big original victory fanfare for checkmate (a march-tempo brass call: a triplet run up into a stab, again a step higher, then a long high note over the full band with a snare roll, cymbal crash and timpani; rendered just after the first tap so that tap stays instant), a soft chord for draws.
- `tools/test/rules-test.js`: rules tests (perft on five standard positions, every draw rule, special moves, SAN,
  save/restore, hex geometry; shogi perft from the start, promotion, drops, nifu, uchifuzume, sennichite,
  perpetual check, notation; the shogi AI: hashes, evaluation, drop mates, and a Knight vs Pupil game).
- `tools/test/shogi-lessons-smoke.js <folder>`: the shogi Basics played through on the real screen (map, every
  lesson, a wrong answer and a hint, drops from the hand row, the promote picker, the lesson 6 game against
  Pupil won by following HINT, TRY AGAIN after a loss, the tier ceremony, then all of Tier 2 and its ceremony).
- `tools/test/shogi-smoke.js <folder>`: shogi pass & play in headless Chromium: the menu, a promotion, captures
  flying into the hand, a drop, kanji and flipped boards, the move list, save and continue, a drop checkmate,
  VS COMPUTER (the setup with Sente / Gote, the computer moving first, saving, wins remembered as `shogi.<level>`).
- `tools/test/tafl-smoke.js <folder>`: Hnefatafl in headless Chromium: the menu, 11 x 11 pass & play, a double
  capture, the king surrounded and falling over, Brandubh and a king escape, save and continue, VS COMPUTER (the
  setup with sides, boards and levels; the computer opening as attackers; a whole Brandubh game against Pupil),
  a shieldwall, the four explained endings (edge fort, encircled, no moves, repeated), chess after.
- `tools/test/tafl-lessons-smoke.js <folder>`: the Hnefatafl Basics played through in headless Chromium, with the
  boss game against Pupil won by following HINT, and the Tier 1 ceremony.
- `tools/test/tafl-tiers-smoke.js <folder>`: Hnefatafl Tiers 2 and 3 played through on the real screen: every
  puzzle with the right answers, a wrong move taken back, a HINT, HINT off in Tier 3, both games won (a strong
  computer plays our side), both ceremonies (Ember Hall, Northern Lights).
- `tools/test/tafl-style-smoke.js <folder>`: Hnefatafl's STYLE menu and prizes: locked boards, the Tier 1 ceremony
  equipping Frost Birch, a first win over Squire on 7 x 7 winning Amber & Jet (and not a chess style), every board and
  piece style drawn in a game, choices kept after a reload and a locked one falling back.
- `tools/test/hex-smoke.js <folder>`: hex chess on the real screen: the menu, a pass & play game by tapping
  hexagons, a double step and en passant, a promotion, a checkmate, a stalemate win with its explanation, save and
  continue, VS COMPUTER (the computer moving first when you take Black), STYLE (hex boards locked until their
  tier), and chess still on squares afterwards.
- `tools/test/hex-lessons-smoke.js <folder>`: the hex chess Basics played through, with the boss game against Pupil
  won by following HINT, the Tier 1 ceremony and the reward saved apart from chess.
- `tools/test/hex-tiers-smoke.js <folder>`: hex chess Tiers 2 and 3 played through: every puzzle with the right
  answers, a wrong move taken back, a HINT, HINT off in Tier 3, the four games against Knight won (a strong
  computer plays our side), both ceremonies (Honeycomb, Neon Hive).
- `tools/test/selfplay.js [random games] [computer games] [variants]`: the self-play playtest. Hundreds of random
  games per variant through the real rules (every position's text form loads back the same, make + undo restores
  it, the game is over exactly when it should be, every ending has words on the screen, finished games restore
  from a save), then computer-vs-computer games (Pupil, Squire, Knight) checking the computer always answers
  with a legal move and games finish.
- `tools/test/nodom.js`, `tools/test/use-nodom.js`: a stand-in for the headless browser when none can be installed.
  `node -r ./tools/test/use-nodom.js tools/test/<name>-smoke.js <folder>` runs any smoke test with the real game
  scripts in Node and a canvas that draws nothing: every flow, check and draw call runs, only the screenshots are
  missing (so look at them in a real browser before trusting a new screen's looks).
- `tools/test/flow-smoke.js <folder>`: plays the real game in headless Chromium (title, tap and drag moves,
  Scholar's mate and the show, undo, castling, check, flip, promotion, stalemate, save and continue) with screenshots.
- `tools/test/ai-smoke.js <folder>`: a game against the computer in headless Chromium: setup panel, frame gaps
  while it thinks, its replies, undo, continue, a win and a loss show, rematch, Expert's think time.
- `tools/test/moves-smoke.js <folder>`: a 40-move game played through the board, then the move list (scrolling,
  drag vs tap), looking back and stepping, START, and the computer waiting while you look back.
- `tools/test/lesson-smoke.js <folder>`: Lesson 1 in headless Chromium: reading, a wrong move sliding back, a
  hint, a detour and RESTART, the LESSON COMPLETE show, stars saved, then a flawless replay for three stars.
- `tools/test/tier1-smoke.js <folder>`: all six Tier 1 lessons on the real screen with the right answers (promotion
  through the picker, the en passant intro), then beats Pupil with HINT, FINISH and the saved stars, and a loss
  offering TRY AGAIN.
- `tools/test/tier3-smoke.js <folder>`: all five Tier 3 lessons on the real screen: HINT is off, every taught
  step and puzzle played, each challenge game won against the Knight (a strong engine plays our side; no piece
  set is given for a lesson ending), the final tier ceremony and USE IT NOW for 90s CGI Chrome.
- `tools/test/tier2-smoke.js <folder>`: all nine Tier 2 lessons on the real screen (scripted replies, a wrong move
  taken back, a HINT), the review set completing the tier, the map ceremony and USE IT NOW for Neon Arcade.
- `tools/test/puzzle-check.js [lessonId] [-v]`: the puzzle checker (also run by the APK build). Replays every
  lesson: fens, intro / expected / reply / solution moves all legal, goals met within par, a reply scripted after
  every check. For Tier 2 and up, and Tier 1's SITUATION steps, the engine (5 plies + captures; 4 for shogi and hex chess) scores every move of every puzzle: the answer
  must be the best move, and no move left out of `expect` may be just as good (unless the step's glowing squares
  point elsewhere; a mate only counts if it's as fast). A scripted reply much weaker than the best defence is a
  warning, unless the step says `typical: true`. `-v` prints the top moves of each step.
- `tools/test/map-smoke.js <folder>`: the campaign map: a fresh map, a locked lesson's card, scrolling vs tapping,
  skipping ahead to the boss, the tier ceremony (once only), a finished lesson's card.
- `tools/test/title-smoke.js <folder>`: the title carousel: each game in its colour, the slash wipe, swiping
  both ways (a tiny drag doesn't switch), arrows and wrapping, COMING SOON for unbuilt games, and the menu buttons
  (VS COMPUTER, CAMPAIGN, PASS & PLAY, CONTINUE, the settings chips).
- `tools/test/style-smoke.js <folder>`: the STYLE menu: tabs, a locked board, unlocking Candy, the choice saved,
  every board in a real game, USE IT NOW in the ceremony.
- `tools/test/pieces-smoke.js <folder>`: a close-up sheet of every piece style, all 15 drawn in all three shapes with
  the sides kept apart, the PIECES tab locked and won, Pupil winning nothing, a first win over Squire winning
  Cartoony (USE IT NOW), no second unlock, the setup panel lines, each style on a chess board, a shogi style used
  in chess and a Hnefatafl style in hex chess (each game keeping its own pick).
- `tools/test/back-smoke.js <folder>`: Android's back button (a stand-in for `@capacitor/app`) and Esc: back on the
  bare title leaves the app; elsewhere it closes a panel or goes up a screen (style, map card, move list, a game
  saved on the way out, a lesson back to its map).
- `tools/test/lan-smoke.js <folder>`: LAN play with two copies of the game on one machine (and a third, and a
  web copy with no network), each with a real network transport (`tools/test/lan-node.js`): nickname, finding a
  hosted game, moves both ways, checkmate on both, rematch with sides swapped, friends by id, a renamed friend,
  invite and NO THANKS, join by address, a game already started, leaving, back, shogi and Brandubh with a side
  picked. Needs `use-nodom.js` (it gives each copy its sockets).
- `tools/test/LanCoreCheck.java`: the Android plugin's sockets (`LanCore.java`) on a computer: two cores find each
  other by broadcast, connect and talk (`javac` and `java` lines at its top; no Android needed).
- `tools/test/music-smoke.js <folder>`: renders each track offline for a full cycle (loudness per section, peaks,
  no clipping, energy in low/mid/high, writes WAVs), then live: starts on the first tap, the toggles, locked tracks
  and their message, each game's stars opening only its own tracks, the row order and fit, ducking. Set
  `TRACKS=cafe,kissa` to render just some. Runs without a browser under `use-nodom.js`, whose Web Audio
  (`tools/test/webaudio-lite.js`) really renders the oscillators, filters, delays and reverb.
- `tools/test/ai-tournament.js [games] [speed] [pairings]`: measures the levels against each other and two
  stand-in players (results above). `LEVELS='{"casual":{"margin":100}}'` tries settings without editing the game.
- `tools/make-icon.js`: draws the launcher icons from the game's own king.

## Menu style
Everything except the board and the pieces follows one direction: bold and graphic, inspired by stylish
Japanese RPG menus (our own shapes and layouts). Each game has ONE strong colour, used only with black and white:
**Chess gold** `#ffc21a`, **Shogi crimson** `#ff2a48`, **Hnefatafl Viking blue** `#1e8cff`, **Hex chess emerald**
`#16cf7f` (`THEMES` in ui.js). Layouts are asymmetrical and lean: tilted headings, parallelogram buttons with hard
shadows, a darker diagonal band, halftone dots and speed stripes. Big black silhouettes of that game's pieces drift
slowly behind everything (chess pieces; five-sided shogi pieces; domed Viking pieces with a horned-helmet king;
hexagons). Being rolled out screen by screen:
1. **Title screen** ✔: a carousel of the four games. Swipe (or tap the arrows, or ←/→ keys) and the screen is
   slashed across to the next game's colour (a white-edged blade sweeps over, with a blade sound); the game's name
   slams in on a black slab with its rules in a tag and a one-line description. The logo is in cut-out letters.
   The menu is a staircase of slanted bars sliding in one after another: CONTINUE (when a game is saved; the main
   action, in white), CAMPAIGN, VS COMPUTER, PASS & PLAY, STYLE. Unbuilt games show a COMING SOON stamp instead.
   Settings are four slanted chips along the bottom (SOUND, MUSIC, BUZZ, FLIP; white when on).
2. **VS COMPUTER and STYLE** ✔. VS COMPUTER is a full-height black panel that slashes in from the right over the
   title, edged with the game's colour and a white stripe: VS (in the game's colour) COMPUTER, slanted side cards
   (the picked one white with a coloured hard shadow), the four levels as a staircase of bars with strength pips
   and the piece set each one gives, and a big PLAY ▶ bar in the game's colour. STYLE sits on the game's colour
   background: a STYLE heading slab, a ◂ MENU chip, slanted tabs, board cards in a staggered 2 x 2, piece sets and
   tracks as staircases (equipped = white card; locked = hatched dark card with a padlock), and messages as a
   slanted strip at the bottom. Shared parts in ui.js: `uiCard`, `uiInk`, `uiHeader`, `uiBack`, `uiLock`, `uiPop`,
   `uiPips`; `uiButton` also has an `accent` look (the game's colour).
3. **Every other screen** ✔.
   - **Campaign map** on the game's colour background: a black header slab cut on a slant (◂ MENU chip, CAMPAIGN,
     your stars), tier banners as black slabs with a TIER tag, lessons as tilted black squares (white once done,
     a white frame pulsing round the next one, dark with a padlock when locked), names in white outlined letters,
     a solid road where you've been, the boss as a big diamond with a king silhouette. The lesson card is a
     black slab sliding up with a big PLAY bar. The tier ceremony: colour and white slashes sweep across, the
     king diamond drops in, COMPLETE slams in letter by letter, the new board on a white card.
   - **Board screens** (games and lessons) sit on a mostly black background so the board stands out, with the
     game's colour slashed across the top bar and the bottom corner, faint tinted silhouettes and halftone. The
     board gets a hard coloured shadow. Plates are slanted: white with a pulsing coloured shadow for the side to
     move (red shadow and IN CHECK! in red), the game's colour for the winner, black otherwise. The newest move
     in the ticker sits in a colour chip. CHECK! and other call-outs slam in on a tilted black slab. Promotion
     picker and move list are black slabs with tags.
   - **Lessons**: a STEP / SITUATION tag and slanted progress pips; the instruction is a white speech box (the
     game's colour with ✓ when right, black with a red shadow and ✗ when wrong). Lesson complete: a colour band
     sweeps in, COMPLETE slams in, stars in the game's colour.
   - **Win / lose**: a colour band (grey when you lose) with CHECKMATE / STALEMATE / DRAW slamming in, the
     winner's king rising over it, the result in a tag; NEW PIECES WON is a white card. Confetti uses the game's
     colour, white and black.
   - Shared parts added to ui.js: `playLayer` (the board background), `uiChip`, `slamWord`, `showBand`,
     `uiStepPips`, `tintSil`. art.js's `button()` now draws ui.js's slanted button, so every button matches.

## How it plays
- **Music:** thirteen original tracks, all synthesised live. **Study Hall** (76 bpm lo-fi: swung soft beat, warm
  electric-piano chords, a music-box melody, harp arpeggios in the breakdown, faint vinyl crackle) plays from the
  start. Each game's three (6 / 18 / 30 of its stars, see Decisions):
  - Chess: **Café Gambit** (128 bpm swing piano trio: ride and brushes, walking bass, rootless voicings with the
    Charleston push, vibraphone tune); **Night Arcade** (104 bpm synthwave: four-on-the-floor, pulsing saw bass,
    a square-wave arpeggio with echoes); **Grand Tourney** (88 bpm knightly march: boom-bap drums with tom fills,
    brass stabs, strings, a horn tune).
  - Shogi: **Kissa After Hours** (80 bpm Tokyo jazz-café ballad: electric piano, upright bass in two, brushes,
    muted trumpet, vinyl crackle); **Shibuya Drive** (112 bpm 80s city-pop: slap bass, chopped chorus guitar,
    synth brass, a bright lead with echoes); **Shrine Garden** (70 bpm: koto patterns and a shakuhachi tune with
    breath and pitch scoops in the miyako-bushi scale, taiko with rolls, wooden clappers).
  - Hnefatafl: **Fjord Night** (66 bpm Nordic jazz: open piano chords, bowed bass, cymbal swells, flugelhorn);
    **Longship Reel** (118 bpm folk-rock reel: fiddle in 16ths, bodhrán, strummed guitar, rock kit, tin whistle in
    the breakdown); **Skald's Hall** (68 bpm: open-fifth drone, frame-drum heartbeat, lyre, a sung "ah" choir and
    chant, a bronze lur horn calling at the start of each cycle).
  - Hex chess (Glinski's game is Polish): **Warsaw Nocturne** (92 bpm Polish cool jazz in the 60s Warsaw style:
    a dark tenor sax ballad over a minor modal trio); **Hive Swing** (124 bpm electro-swing: four-on-the-floor,
    oom-pah bass, muted brass on the off-beats, clarinet, crackle); **Village Mazurka** (138 bpm in 3/4: bass on
    one, accordion on two and three with the accent jumping between them, a dotted fiddle tune, pizzicato in the
    breakdown).
  Music starts on the first tap (browsers require one), dips
  under fanfares and draw chords, and pauses with the app in the background. MUSIC on/off is on the title screen
  and in STYLE → MUSIC: Study Hall on top, then a row of three cards per game (the game you came from first, each
  card marked JAZZY, UPBEAT or FROM ITS WORLD with your stars against the need); tapping a track plays it (a little
  equalizer dances on the one playing); a locked one says how many stars, in which game's lessons. Saved as
  `music` and `track`. Measured offline: every track sits between -24 and -28 dB RMS with peaks below -4 dB, none
  is mostly bass (`tools/test/music-smoke.js`, which also writes a WAV of each). Nobody has listened to the new
  nine yet; they were written and balanced by measurement only.
- **STYLE menu** (title screen, next to CAMPAIGN): tabs BOARDS / PIECES / MUSIC. Boards are 2 x 2 cards with a
  live preview (a few pieces standing on it); the equipped one has a gold edge, a sweeping glint and EQUIPPED ✓.
  Tap an unlocked board to put it on (sparkles, a chime, saved); a locked one shows a padlock and "Beat the Tier N
  boss". The four boards are drawn in code (`BOARD_STYLES` in art.js): **Classic Wood** (grained oak), **Cartoony
  Candy** (bubblegum pink and sky blue with glossy bubbles, purple frosting frame with sprinkles), **Neon Arcade**
  (indigo squares with scanlines, glowing magenta and cyan tubes), **90s CGI Chrome** (bevelled glossy white and
  cobalt tiles, a chrome frame with a horizon band). Each also sets its own highlight colours (last move,
  selection, dots). The tier ceremony on the map shows the new board
  with USE IT NOW / MAYBE LATER. The board choice is saved (`board`); a board that is no longer unlocked falls back
  to Classic Wood.
- **Piece sets** (STYLE → PIECES, `PIECE_STYLES` in art.js, all drawn in code): **Classic Wood** (default),
  **Cartoony** (chunky shapes, thick purple outlines, flat cel shading, big eyes and a smile; cream v violet),
  **Ivory & Onyx** (polished marble with veins), **Royal Gold** (gold v royal purple with gold trim), **90s CGI**
  (mirror chrome v candy-red glass). Each is won the first time you beat that computer level (Pupil, Squire,
  Knight, Master) in Freeplay or in a lesson game (Lesson 6's win over Pupil counts). The win screen then shows a
  "NEW PIECES WON" panel with USE IT NOW. The VS COMPUTER panel says under each level which set it gives, or
  "✓ BEATEN · … PIECES WON". Saved in `beaten` and `pieces`; a set no longer unlocked falls back to Classic Wood.
- **Tier 1 lessons:** same three parts as Tier 2 (see below), gentler: THE LESSON (the piece's moves, hands-on on
  empty boards), a WARM-UP (the old "final test"), then two SITUATIONS from real games with both kings, where you
  use that piece for real. 1 The Rook (a loose knight up the open file; a capture along the row) · 2 Bishop &
  Queen (the long diagonal to a cornered rook; the queen picks the knight over a pawn) · 3 Knight & King (the
  knight takes a queen brought out too early; the king takes an unguarded queen that gave check) · 4 The Pawn
  (a pawn takes a bishop; promote to a queen in an ending) · 5 Check & Mate (check, escaping check, castling,
  en passant, checkmate, stalemate; warm-up: queen and king mate; situations: a back-row mate, the Scholar's
  Mate trap) · 6 First Game (a real game against
  Pupil; win by checkmate. HINT asks a quick 3-move search for a good move and shows it with an arrow; UNDO and
  HINT each cost a slip; losing or drawing offers TRY AGAIN; winning shows FINISH ★, then LESSON COMPLETE with
  "FIRST VICTORY!").
- **Tier 2 lessons (guided puzzles):** every lesson has three parts, named in the header instead of STEP N OF M
  (the step field `part`): **THE LESSON** (the idea explained on a diagram; red arrows draw in to show lines of
  attack), a **WARM-UP** (a bare, guided position: the trick with nothing else in the way), then **SITUATIONS**
  (2–3 positions from real games, full of pieces, where you have to spot the trick yourself; each is announced
  with a banner, e.g. SITUATION 2). The other side answers with scripted replies; multi-move puzzles continue from
  the same position. 7 Piece Values (pawn 1, knight 3, bishop 3, rook 5, queen 9; punish a greedy knight, win the
  exchange) · 8 The Fork (knight fork of queen and rook, pawn fork, queen fork with check) · 9 The Pin (a pinned
  knight attacked by a pawn, pinning the queen to the king, a pinned "guard") · 10 The Skewer (rook, bishop and
  queen skewers in endings) · 11 Discovered Attack (a real opening trap, a bishop sacrifice with check) · 12
  Mating Patterns (back rank, long diagonal, smothered mate) · 13 Remove the Guard (win a piece, then a mate) ·
  14 Mate in Two (rook ladder, queen sacrifice on the back rank, the smothered-mate combination) · 15 **The Review
  Set** (boss: a fork warm-up, then four situations: pin, skewer, discovered attack, mate in two; "TACTICS MASTERED!"; completes Tier 2 and unlocks Neon Arcade).
  Every puzzle is engine-checked (`tools/test/puzzle-check.js`). A wrong move that happens to give check slides
  back without the CHECK! fanfare.
- **Tier 3 lessons (challenges, "No hints. Prove it."):** `noHints: true` switches HINT off (the button reads NO
  HINTS). Lessons teach a technique, warm up, then end in **THE CHALLENGE**: a game against the Knight (level 3)
  from a set position, won by checkmate, with a **par** (`par` on the game step: your moves to win in; the top bar
  shows MOVE n · PAR p; going over costs a star, so does each UNDO; a draw means TRY AGAIN). Lesson endings
  don't win piece sets (only full games from the start position do). 16 Queen Mate (the knight's-jump box,
  shrink it, beware stalemate, bring the king; par 20) · 17 Rook Mate (the wall, kings face to face, check from
  the side, waiting moves; par 30) · 18 Pawn to Queen (the king leads the pawn, promote, then mate; par 30) ·
  19 The Gauntlet (no game: three hard puzzles: a queen sacrifice mate in three with knight and rook, a capture
  that must promote to a KNIGHT with check to fork the queen, and the famous 1910 queen sacrifice and double-check
  mate) · 20 **The Final Position** (boss: a knight fork wins the queen, then finish the game against the Knight
  a queen up; par 40; "ACADEMY GRADUATE!"; completes Tier 3 and unlocks 90s CGI Chrome). Teaching moves where
  several would do are marked `free` (the puzzle checker skips its engine test for them).
- **Campaign map:** CAMPAIGN on the title (its line shows your stars and the next lesson) opens a winding path
  through the 20 lessons: three tier banners (Basics, Guided Puzzles, Challenges) with stars per tier, then the
  lessons. Finished lessons are gold with their stars; the next one to play bounces and glows; locked ones show a
  padlock; unwritten ones are dashed "?" spots. Drag to scroll. Tap a lesson for its card (title, subtitle, stars,
  PLAY / PLAY AGAIN, or why it's locked); tap empty space to close it. A lesson opens when the one before it is
  done. Each tier ends with a **boss** (a shield with the king). **Skipping ahead:** a tier's boss can be
  challenged as soon as the tier is reached ("SKIP AHEAD?" tag, CHALLENGE THE BOSS). Beating the boss completes
  the tier, opens the next one, and leaves every lesson in the tier open to play for stars. **Tier reward:** the
  first time a tier is complete, the map plays a ceremony (TIER 1 COMPLETE, BASICS MASTERED, "UNLOCKED: THE
  CARTOONY SKIN", TIER 2 IS OPEN, fanfare, confetti, ONWARD). In a lesson,
  ◂ MAP goes back to the map; the complete screen offers NEXT (or TO THE MAP / TIER COMPLETE), REPLAY and MAP.
  The tiers (which lessons, the boss, the reward) are `CAMPAIGN` in game.js; `campaignState()` works out what's
  open. Rewards given are remembered in the save (`rewards`).
- **Campaign (lessons):** CAMPAIGN on the title starts a lesson, e.g. Lesson 1, The Rook (9 steps). The gems under the title show
  your progress through the steps. A card under the board gives the instruction. "Read" steps show a piece's
  moves as dots appearing one by one; tap CONTINUE. "Move" steps make a square glow: play the move there. A wrong
  move turns the card red, buzzes, and slides back. Goal steps ("reach the corner", "capture all three") let you
  move freely; the other side's pieces stay frozen (they pass). HINT shows the move with an arrow; RESTART resets a
  goal step. A right answer turns the card green with a word of praise and a burst of sparkles, then the next step
  arrives on its own. At the end: LESSON COMPLETE (the letters slam in), turning rays, up to three stars popping in
  with rising bells, a fanfare and confetti. **Stars:** 3 with no slips, 2 with one or two, 1 with more. A slip is
  a wrong move, a hint, or taking more moves than the step's par. The best stars are saved and shown on the
  CAMPAIGN button.
- **Vs Computer:** pick White, Black or Random and one of four levels (the little crowns show strength). The board
  faces your side. The computer's plate says its level and pulses THINKING... while it searches; it never answers
  faster than `aiMinThink` (0.5 s). You can only touch the board on your turn. UNDO takes back your move and its
  reply. Beating it is the full gold show ("YOU WIN!"); losing gets a quieter silver one ("THE COMPUTER WINS").
  REMATCH keeps the level and side. Settings are remembered; the game is saved separately from pass & play, and
  CONTINUE GAME resumes whichever you played last.
- **Move list:** ☰ MOVES (or tapping the moves under the board) opens a wooden panel with every move, White and
  Black in two columns, scrolled to the latest. Drag to scroll; tap a move to see the board as it was right after
  it. While looking back the board has a pulsing gold frame, the line under it says which move you're on, and
  ◀ ▶ step through the game (stepping forward plays the move out with its sound). ⏮ START jumps to the first
  position. BACK TO GAME returns. You can't move pieces while looking back, and the computer keeps thinking but
  waits to play its move until you're back. Keys: ← → step, `M` list, `Esc` back.
- **Pass & Play:** two players on one phone. Tap a piece to see where it can go (dots; rings for captures), tap a
  target or drag the piece there. Last move is tinted gold; a king in check glows red and the plate says IN CHECK.
- **Plates** above and below the board show each side's captured pieces and material lead (+N).
- **FLIP** turns the board around. **AUTO-FLIP** (title screen setting) turns it to face whoever is to move.
- **UNDO** takes back one move at any time, even a checkmate. **NEW GAME** asks for a second tap mid-game.
- **Game over:** checkmate topples the beaten king, then CHECKMATE slams in letter by letter over spinning gold
  rays with confetti, sparks and a fanfare. Draws (stalemate, threefold repetition, fifty-move rule, insufficient
  material) get a calmer silver show. SEE THE BOARD hides the show to look at the final position.
- **Saving:** the game in progress is saved after every move; CONTINUE GAME on the title screen picks it up.

### LAN play
- **LAN PLAY** in each game's menu. The first time it asks for a nickname (letters and numbers, up to 12; CHANGE in
  the lobby). Each copy of the game also makes a lasting player id once and keeps it in its save.
- **HOST A GAME** opens a game for others on the same wifi (or hotspot). While waiting you pick your side (or
  RANDOM, decided when someone joins) and, in Hnefatafl, the board (11 × 11 or 7 × 7). The card shows this
  device's address for anyone who has to type it.
- **GAMES ON THIS WIFI** lists everyone hosting, found by themselves (JOIN). **FRIENDS** lists everyone you've
  played, the ones on this wifi first: INVITE (which opens your game and asks them; they see PLAY or NO THANKS)
  or JOIN when they're hosting. A friend who changes their name keeps their place. **JOIN BY ADDRESS** is the
  fallback (`192.168.1.20`, or with a port, `192.168.1.20:47822`).
- In the game: you sit on your side, you can only move on your turn, there's no UNDO, and LEAVE (tap twice)
  goes back to the lobby. The other player leaving or dropping off shows on screen. After the game, REMATCH
  when both ask starts a new one with the sides swapped. LAN games aren't saved to continue later.
- How it works (`www/net.js`): every copy in the lobby broadcasts "here I am" once a second on UDP port 47820; the
  host listens on TCP 47821 (or the next free port up to 47830); messages are lines of JSON; after each move a
  player sends the whole move list and the other applies what it hasn't got, checking every move is legal. On
  Android the sockets are in `KingsroadLanPlugin.java` / `LanCore.java` (it holds a wifi multicast lock while the
  lobby is open, which many phones need to hear broadcasts); a computer build can pass the same shape as
  `window.kingsroadLan` (`tools/test/lan-node.js` is one). The web version has neither and says LAN needs the app.

### Shogi (pass & play)
- Sente moves first from the bottom; Gote sits at the top and its pieces point down. Each player's plate is their
  piece stand: pieces you capture fly into it (unpromoted, now yours). Tap one to pick it up, then tap an empty
  square to drop it (the legal squares show dots; tap it again to put it back).
- Moving into, out of or inside the far three ranks asks PROMOTE or KEEP IT (no question when promoting is forced).
- Wins: checkmate, or the other side having no legal move. Same position four times is a draw (sennichite),
  except that the side giving check with every move of the cycle loses. Not yet: impasse (both kings in the
  enemy camp) has no special rule.

### Shogi Basics (Tier 1 of the shogi campaign)
Six lessons, opened from CAMPAIGN on the shogi menu, on their own crimson map (stars count toward shogi's music
unlocks). Each has THE LESSON (meet the pieces with glowing squares and dots), a WARM-UP, then real-game
SITUATIONS where several moves are possible and only one is right: which capture is the bigger prize, which
piece is guarded, the knight fork, the one safe square, the pawn that opens the bishop, promote or keep, which
piece in hand mates. In lessons your hand is a row under the instruction card (YOUR HAND · TAP TO DROP).
1. **Pawn & Lance**: the forward movers, pawns capture straight ahead. Situations: lance takes a rook or pawn
   takes a gold; a free pawn or a pawn-for-gold trade.
2. **Knight & Silver**: the forward-only jump, the five-way general. Situations: the fork; the silver's one
   safe retreat.
3. **Gold & King**: the six-way bodyguard, the king. Situations: the unguarded capture; answer a check by
   taking the checker.
4. **Rook & Bishop** (and promotion): the long-range pieces; then the zone, the picker, tokin, dragon and horse,
   forced promotion, a dragon warm-up. Situations: P-7f opens the bishop; a pawn takes the attacking bishop;
   promote the pawn; promote the bishop.
5. **Drops & Checkmate**: captures go to your hand, drops, nifu and dead-end squares, the head-gold mate.
   Situations: gold or silver; the smothered knight drop; a free rook or checkmate.
6. **First Game** (the boss): a real game against Pupil, who plays with a two-piece handicap (no rook, no bishop:
   a real shogi custom), with tips first. HINT (the computer's suggestion, "DROP THE GOLD" for drops) and UNDO
   each cost a star. Losing offers TRY AGAIN. (Promotion used to be its own lesson; it joined Rook & Bishop to
   make room for the game.)
The puzzle checker plays every shogi situation against the shogi engine (4 plies plus captures): the answer
must be the best move. Each shogi tier's ceremony gives its shogi board (saved as `shogi.tier1`, ...).

### Shogi Tier 2: guided puzzles (lessons 7–15)
Opens once the Basics are done. Each lesson: THE LESSON, a WARM-UP, then SITUATIONS; HINT costs a star.
7. **Piece Values**: P1 L3 N4 S5 G6 B8 R10, and why a bad trade hurts twice in shogi. Situations: a guarded gold or
   a free silver; silver for bishop; a gold by the king or a free knight.
8. **The Fork**: knights fork best (nothing they attack can hit back). Warm-up: a knight drop forks rook and gold.
   Situations: a bishop drop checks the king and hits the rook ("oute-bisha"), then take it and promote; a knight
   drop forks king and gold.
9. **Pins & Skewers**: lance, rook and bishop lines. Warm-up: a pinned silver can't defend its gold. Situations:
   a bishop-drop skewer of king and rook; a dragon pins a silver, a pawn drop wins it.
10. **Mate in One**: tsume puzzles. Warm-up: gold drop guarded by a silver. Situations: the dragon cuts off the
   king, but no mate by a dropped pawn (uchifuzume); promote to mate.
11. **Castles**: the Mino castle (king 2h, silver 3h, golds 4i and 5h), built move by move. Situations: the
   castle's own pawn takes a checking knight; the head-gold mate against a king that never castled.
12. **Opening Traps**: P-7f and P-2f, the bishops facing each other. Situations: S-4b leaves Gote's bishop
   unguarded (take it); after the bishop trade, Gote's rook leaves 8b and B*6e hits two pawns.
13. **Mate in Three**: check, the king runs, mate. Warm-up: the bishop promotes with check, then a rook drop.
   Situations: gold, gold; rook, silver.
14. **Defend!**: look at the threat first. Warm-up: capture the attacking pawn. Situations: a knight forks gold
   and silver (take the knight); a free rook or stop the head-gold mate threat (take the tokin).
15. **The Review Set** (the boss, "SHOGI TACTICS MASTERED!"): mate in one, piece values, the bishop fork, the pin,
   and a mate in three (gold sacrifice, then a knight). Its ceremony is saved as `shogi.tier2`.
Most mate puzzles were found by a small solver (check, every king move, mate; the first move must be the only one
that works) and then confirmed by the puzzle checker.

### Shogi Tier 3: challenges (lessons 16–20, first draft)
No hints. Placeholder quality, to be reworked after playtesting.
16. **Tsume I**: three mates in three (every move a check). 17. **Handicap Game**: a full game against Knight, who
plays without rook and bishop (par 60). 18. **Tsume II**: three harder mates in three. 19. **The Gauntlet**: a
knight-drop fork of king and rook, then two mates in three. 20. **The Final Position** (boss, "SHOGI GRADUATE!"):
a bishop drop forks king and rook, take it, then beat Knight from there (par 60).

### Shogi vs computer
VS COMPUTER on the shogi menu: play Sente or Gote (or random) against the same four levels as chess (Pupil,
Squire, Knight, Master), with the same search (`ai.js`) and shogi's own evaluation. The level and side are saved
apart from chess (`shogiAiLevel`, `shogiAiSide`), the game under `shogi.ai`. Beating a level from the normal start
is remembered as `beaten['shogi.<level>']` (shown as ✓ BEATEN); it wins that level's shogi piece style, not a chess set. In self-play tests Master beat
Knight, Knight beat Squire and Pupil, and Squire beat Pupil, every game.

### Hnefatafl (pass & play and vs computer)
HNEFATAFL on the title screen: CAMPAIGN (the Basics, below), VS COMPUTER (below), PASS & PLAY (a panel to
choose the board: the full 11 x 11 Copenhagen game or the quick 7 x 7 Brandubh; `BOARD_PICKS` in art.js, ready
for other games' variants), and STYLE (boards, pieces, music; see the prizes above).
- **Attackers** (24 blue glass pieces; 8 in Brandubh) move first. **Defenders** (12 bone pieces and the king; 4
  and the king in Brandubh) start in the middle. Every piece moves like a chess rook.
- The **throne** (centre) and the four **corners** are for the king only; others may cross the empty throne.
- **Capture** by sandwiching: move so an enemy piece is between your piece and another of yours, in a line.
  The corners always count as an enemy; so does the empty throne. Moving in between two enemies is safe. One move
  can take two or three pieces (DOUBLE CAPTURE! / TRIPLE CAPTURE!).
- **Defenders win** when the king reaches a corner (ESCAPED!). **Attackers win** by capturing the king (KING
  TAKEN, and he falls over). Hnefatafl: attackers on all four sides (or three plus the empty throne); a king
  on the edge is safe. Brandubh: two attackers, like any piece, but four on or next to the throne.
- No legal move loses. The same position three times: the defenders lose (they may not stall forever).
- The full Copenhagen rules on 11 x 11 (Brandubh keeps its simple traditional rules):
  - **Shieldwall** (SHIELDWALL!): a row of two or more pieces along the edge, each with an enemy right in front of
    it, is captured all at once when the mover closes both ends of the row (a corner can close one end). The
    king is never taken this way, but the men beside him are. Both sides can do it; the king can help.
  - **Edge fort** (EDGE FORT, defenders win): the king is on the edge, can still move, and is walled in by
    defenders that can never be captured. Checked after the defenders' move (`fortWin()`: the king's empty
    space must touch only defenders, and every wall piece must stay safe on both lines, counting the edge, the
    inside and other safe defenders, and on the edge its front must be safe too, so no shieldwall can break it).
  - **Encircled** (ENCIRCLED, attackers win): no defender, the king included, can reach the edge past the
    attackers. Checked after the attackers' move (`encircled()`).
- Every ending that isn't an escape or a captured king (edge fort, encircled, no moves, repeated) gets a plain
  explanation on the end screen (`taflWhy()` in art.js). The plates count the pieces each side has taken.

### Hnefatafl Basics (Tier 1, lessons 1–6)
All on the 11 x 11 board, on a blue map. You play whichever side is to move: attackers or defenders.
1. **Pieces & Moves**: the two armies and their goals; rook moves; no jumping; the throne and corners are the
   king's (others may cross the empty throne). Warm-up: two moves over the throne. Situations: which attacker can
   close a road; the king next to a corner.
2. **Capture**: the sandwich; moving in between is safe; diagonals don't count. Situations: find the capture; the
   king helps capture an attacker.
3. **Corners & Throne**: both are hostile; the empty throne helps both sides. Situations: capture against a corner;
   the defenders trap an attacker against the empty throne.
4. **The King Escapes**: run to a corner; the double threat (a king who sees two corners can't be stopped).
   Situations: make a double threat; make one and then escape.
5. **Trap the King**: four sides, three plus the empty throne, safe on the edge. Situations: block his road to a
   corner; close the fourth side.
6. **The Review Set** (the boss, "HNEFATAFL BASICS COMPLETE!"): a warm-up, one situation per idea, then a real
   game against Pupil on 11 x 11: you defend, Pupil attacks and moves first (a lesson step can name your side with
   `side`). HINT and UNDO cost a star each. Beating it wins the Frost Birch board; the ceremony is saved as `tafl.tier1`.

### Hnefatafl Tactics (Tier 2, lessons 7–15)
Guided puzzles, each with a lesson, (mostly) a warm-up and two situations; HINT and UNDO cost a star.
7. **Double Capture**: one move, two pieces taken. 8. **Two Threats**: threaten two captures (or a capture and an
escape) at once. 9. **Shieldwall**: take a whole row on the edge. 10. **Block the Road**: as the attackers, see the
king's double threat coming and stop it instead of grabbing a piece (`guard` steps). 11. **Escape in Two**: a quiet
king move that wins next turn whatever they do. 12. **Edge Fort**: build an unbreakable fort on the edge.
13. **Encircled!**: close the ring around every defender. 14. **King Hunt**: close one side so the king has to run into a trap, then take him.
15. **The Review Set** (the boss, "HNEFATAFL TACTICS MASTERED!"). Beating it wins the Ember Hall board (`tafl.tier2`).

### Hnefatafl Mastery (Tier 3, lessons 16–20, no hints)
16. **Escape Artist**: three harder escapes (an empty corner beside the king, an edge square with two open roads). 17. **Beat Squire**: a whole 11 x 11 game, you defend, Squire attacks.
18. **The Squeeze**: a king (or a side) with no moves is in danger, even on the edge. 19. **The Gauntlet**:
three positions from real games, from both sides. 20. **The Final Position** (the boss, "HNEFATAFL GRADUATE!"): one strike, then play a won middlegame
out against Knight as the defenders. Beating it wins the Northern Lights board (`tafl.tier3`).

Every Hnefatafl puzzle is checked by `tools/test/tafl-solver.js` (exact search, a few plies deep): no other move
also wins, captures as much, forces the same win after the scripted reply, or stops the same threat in a `guard`
step, so a right idea is never called wrong. It can also be run on one position:
`node tools/test/tafl-solver.js "kf6 de5 Ad3" a|d [-g]` (wins now, captures, forced win in 2, guards).

### Hnefatafl vs computer
VS COMPUTER on the Hnefatafl menu: the same panel as chess and shogi with ATTACK / DEFEND / RANDOM, a BOARD row
(11 x 11 long game, 7 x 7 quick game) and the four levels. Saved as `taflAiLevel`, `taflAiSide` (defend by
default), `taflAiBoard` (Brandubh by default); games under `tafl.ai` / `brandubh.ai`. The board never flips
(it looks the same from both sides). Wins on either board are remembered as `beaten['tafl.<level>']` and win
that level's Hnefatafl piece style (NEW PIECES WON). Same search as the other games (`ai.js`); Hnefatafl's own evaluation, in
"points" for the side to move:
- material: an attacker is worth 100, a defender 200 (so both starts are level);
- the king's roads: a straight open line to a corner is +300 when the attackers must block it, +3000 for two
  (they can only block one), +5000 when the defenders are to move; +70 for each corner he could reach in two
  moves, +3 per square he can move to;
- attackers round the king: -15 / -50 / -160 / -400 for 1 to 4 sides (Brandubh: -60 each);
- -6 per step from the king to the nearest corner; -25 per attacker guarding a corner (a knight's move from it);
- a repeated position counts against the defenders (-1500 for them; three times and they lose), not as a draw.
In self-play tests Master beat Knight and Knight beat Pupil, attacking and defending, on both boards. Knight
answers in under 0.2 s on 11 x 11; Master uses its 4 s.

### Hex chess (Gliński)
HEX CHESS on the title screen: CAMPAIGN, VS COMPUTER (the same panel as chess; wins count for the chess piece
sets), PASS & PLAY and STYLE. The rules are at the top of `glinski.js`. The differences a chess player notices:
three bishops each (one per shade of cell), pawns that capture at 60 degrees, no castling, promotion on the last cell
of each file, and **stalemate is a win** for the side that gives it.

### Hex chess Basics (Tier 1, lessons 1–6)
1. **The Rook**: six straight lines. 2. **Bishop & Queen**: the sideways bishop line and the three shades.
3. **Knight & King**: twelve jumps, twelve neighbours. 4. **The Pawn**: double steps, 60-degree captures, en passant,
promotion. 5. **Check, Mate & Stalemate**: no castling; a stalemate wins. 6. **First Game** (the boss, "FIRST
VICTORY!"): a full game as White against Pupil. Beating it wins the Grey Marble board (`glinski.tier1`).

### Hex chess Tactics (Tier 2, lessons 7–15)
7. **Piece Values**. 8. **The Fork**. 9. **The Pin**. 10. **The Skewer**. 11. **Discovered Attack**.
12. **Mating Patterns**. 13. **Remove the Guard**. 14. **Mate in Two**. 15. **The Review Set** (the boss, "TACTICS
MASTERED!"): one position for each trick, no labels. Each has a lesson, a warm-up and two real-game situations
(found by a themed search, then checked move by move). Beating the boss wins Honeycomb (`glinski.tier2`).

### Hex chess Mastery (Tier 3, lessons 16–20, no hints)
16. **Queen Mate** and 17. **Rook Mate**: lone-king endings, using the edge (and stalemate), then a game against
Knight (par 20 and 30). 18. **Pawn to Queen**: the king walks in front; promote by capturing onto the edge; a game
against Knight (par 40). 19. **The Gauntlet**: three hard puzzles. 20. **The Final Position** (the boss, "ACADEMY
GRADUATE!"): a knight fork, then win the game a queen up against Knight (par 40). Wins Neon Hive (`glinski.tier3`).
Every hex chess puzzle passes `puzzle-check.js` (the engine searches 4 plies plus captures on the hex board).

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
| `aiSliceMs` | 10 ms | computer thinking per frame |
| `aiMinThink` | 0.5 s | shortest time the computer takes to reply |
| `lessonReplyDelay` | 0.55 s | pause before the other side's scripted reply in a lesson |
| `lessonStepPause` | 1.5 s | how long the praise shows before the next lesson step |
| `lessonHintLevel` | depth 3, 0.35 s | the search behind HINT in the lesson game |

### Computer levels (`CFG.aiLevels`)
Named after academy ranks: **Pupil, Squire, Knight, Master** (internal ids `beginner`, `casual`, `club`, `expert`).

| Level | Looks ahead | Time limit | Slips | Random move chance |
|---|---|---|---|---|
| Pupil | 1 move (+ captures) | 0.4 s | picks among moves up to 2.5 pawns worse than its best | 25% |
| Squire | 1 move (+ captures) | 0.8 s | up to 0.8 pawns worse | 8% |
| Knight | 3 moves (+ captures) | 1.5 s | none | 0 |
| Master | as deep as it gets | 4 s | none | 0 |

Weak levels never slip out of a mate they can see, or into one. Master reaches about 11 moves deep from the
opening on a desktop in 4 s.

**How they were measured** (`node tools/test/ai-tournament.js 40 0.25`): 40 games per pairing, colours
alternating, varied openings, every level given a quarter of its thinking time to stand in for a phone. Two
stand-in players act as people: a *random mover* (a total beginner) and a *piece grabber* (someone a few lessons
in: takes the most valuable piece it safely can, sees mate in one).

| Pairing | Result (stronger side's view) |
|---|---|
| Pupil v random mover | Pupil wins 38, draws 2 |
| Piece grabber v Pupil | grabber scores 75% (24 wins, 12 draws, 4 losses): a learner can beat Pupil |
| Squire v piece grabber | Squire scores 71% (23 wins, 11 draws, 6 losses) |
| Squire v Pupil | Squire scores 92% |
| Knight v Squire | Knight wins all 40: the "no gifts" step |
| Master v Knight | Master scores 92% (34 wins, 6 draws, 0 losses) |

Longest single think at phone speed: Master 1.05 s of its 1 s allowance (about 4.2 s on a real phone, under the
5 s target), Knight 0.14 s, Squire and Pupil under 0.15 s (so they reply after the 0.5 s minimum).
Before tuning, Squire beat the grabber 39 games in 40 (too big a jump from Pupil) and Master scored only 64%
against Knight; Squire got gentler and the search got late move reductions (Master went from 8 to 11 moves deep).

