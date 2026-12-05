# Gods of the Reels

A slot machine and a match-3 game fused into one board. The machine is a classic **5-reel slot with 3 rows: 15
reels**. Each reel is a 3-wide, 4-tall grid of match-3 cells, and its slot symbol is drawn big behind those cells,
like the picture on a reel. The whole playfield is one 15 x 12 match-3 board. Reel frames are only looks: matching,
swapping and gravity all work across them. Three machines are planned (Egypt, Viking, Chinese), each with its own symbols, look and sound.
No ads, no purchases, no real money: all currency is points. Everything (symbols, cabinet, every sound) is drawn or
synthesized in code.

- **Web playtest link:** https://claude.ai/artifact/1fkybU6tBALLBG6r8zEzK6 (publish `artifact.html` with `files` mapping
  `game.js`, `audio.js`, `art.js` from `www/`; read it first in a new session, then publish with its `url`)
- **Phone app:** GitHub → Releases → **Gods of the Reels (latest build)** → `gods-of-the-reels.apk`. The owner
  playtests on the web link until the game is dialled in; build an APK only when asked. (The one on Releases is
  the first version, with 9 windows and slot blocks.)
- App id `com.divinegigas.godsofthereels`, save key `godsreels.v1`.

## Build plan (one playable step at a time)
1. **Match-3 engine** on the 15 x 12 board of 15 reels: specials, cascades, gravity, no-move detection, unit
   tests. ← **done (this step)**. (First built as 9 windows of 6 x 6 with a 2 x 2 slot block in each; the owner
   changed it to 5 x 3 reels of 3 x 4 with the slot symbol as each reel's background.)
2. Camera: overview, play view (one reel + a peek at its neighbours), pan/snap, edge arrows, pinch, minimap.
   (The board now fits a phone at about 23 px a cell, so the camera may need rethinking: ask the owner.)
3. Slot layer: full spin, mini re-spins, paylines across the 5 x 3 reels, WILD conversion, charge & lock,
   scatter / free spins.
4. Move budget, spin meter, the game loop, game over, hint panning.
5. Egypt fully polished with all the juice (win tiers, coin showers, music, settings, main menu).
6. Viking and Chinese machines.

## How it plays right now (step 1)
The whole machine is on screen: 15 reels, each showing its slot symbol as a big dim picture behind its cells. **Swipe** a symbol onto a neighbour to swap them (or tap one, then tap a
neighbour). A swap must make a line of 3+ or it bounces back.
- **Match 4 in a line → POWER** (glowing): when matched it blasts 3 x 3.
- **Match 5 in a line → WILD ORB** (rainbow sphere): swap it with any symbol to clear every symbol of that kind.
- **L or T shape → CROSS** (gold arrows): clears its whole row (15 long) and column (12 long).
- **Two specials swapped together:** POWER+POWER = 5 x 5 *Mega Blast*; CROSS+CROSS = both rows and columns
  (*Double Cross*); POWER+CROSS = three rows and three columns (*Grand Cross*); ORB+POWER / ORB+CROSS = every symbol
  of that kind becomes that special and goes off (*Storm*); ORB+ORB = the whole board (*Supernova*).
- **The Ra sun disk is WILD:** it fits into any line. Three WILDs alone also match.
- Matched symbols clear, everything falls straight down through the reel frames, and new symbols drop in at the
  top of the machine. **Cascades** chain with a
  growing multiplier (×1, ×2, ×3 …).
- Every reel a clear or blast reaches is **touched**: for now its picture glows; in step 3 the slot layer decides
  what touching a reel does (a mini re-spin).
- A **hint** glows after 5 seconds without a move. If the board has no moves left it **shuffles** itself (in step 4
  this becomes "spin to continue").
- Step-1 test buttons: **NEW BOARD**, **SPECIALS +** (drops 2 of each special on the board so they're quick to
  try), sound and buzz toggles. The reels show a fixed random symbol until step 3.

## The numbers (`CFG` at the top of `www/game.js`)
| What | Value |
|---|---|
| Odds of each new match-3 symbol (scarab, ankh, eye, cat, pyramid, mask, WILD, SCATTER) | 20, 20, 18, 17, 15, 13, 2, 0 |
| Odds of each reel symbol (same order; used from step 3) | 22, 20, 17, 14, 11, 8, 4, 4 |
| Points per cleared symbol (same order) | 10, 12, 15, 20, 25, 30, 40, 40; orb 60 |
| Cascade multiplier for chain 1, 2, 3, … | 1, 2, 3, 4, 5, 6, 8, 10, 12, 15 |
| Bonus for making POWER / ORB / CROSS | 100 / 400 / 200 |
| Hint after | 5 seconds |

SCATTER (the sarcophagus) doesn't appear on match-3 cells yet (odds 0): it belongs to the reels in step 3.

## Design notes
- The reel of every cleared cell is listed per clear in the engine's results (`ph.reels`), ready for step 3.
- Gravity (`Board.gravity`): each column packs down; new symbols queue above the board and fall in. Every moving
  symbol records its path, which `art.js` replays.
- The engine resolves a whole move instantly and returns a list of **phases** (`swap`, `clear`, `fall`,
  `shuffle`), each with a snapshot of the board before it; `art.js` plays them as animation.

## Files
- `www/game.js`: the rules: `Board` (matching with WILDs, groups and special shapes, blasts and chain reactions,
  combos, gravity, move finding, shuffle), `Game` (score, moves), saves. **`CFG`** at the top holds the numbers.
- `www/art.js`: everything you see: the Egypt symbols (drawn in code), cabinet with chasing lights, the board,
  reel pictures and frames, all animation and effects, HUD, input, main loop. Test hook: `window.GODS`.
- `www/audio.js`: every sound, synthesized (swap, pop with rising pitch per cascade, power boom, cross zap, orb
  chord, supernova, shuffle rattle, bell, bad-swap knock). Each sound is a named buffer: `loadFile(name, url)`
  swaps in a real recording later.
- `tools/test/rules-test.js`: engine tests (Node). `tools/test/flow-smoke.js <folder>`: plays the real game in
  headless Chromium (move, power, cross, orb, combo, cascade, shuffle, hint) and saves screenshots.
- `tools/make-icon.js`: draws the launcher icon (a gold reel window with the Ra sun disk) at every Android density.
- `android/`: the Capacitor Android project (full screen, screen kept awake, portrait, vibration, own signing key).
