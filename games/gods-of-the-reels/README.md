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
   tests. ← **done**. (First built as 9 windows of 6 x 6 with a 2 x 2 slot block in each; the owner
   changed it to 5 x 3 reels of 3 x 4 with the slot symbol as each reel's background.)
2. ~~Camera~~: **skipped** by the owner (the whole machine fits a phone at about 23 px a cell).
3. **Slot layer**: full spin, mini re-spins (meter), 10 paylines across the 5 x 3 reels, WILD reels, charge & lock,
   scatter / free spins. ← **done (this step)**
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

## How the reels work (step 3)
- Each of the 15 reels shows one slot symbol: big and dim behind its cells, and crisp in a **badge** in its top-right
  corner. **SPIN** spins all 15 (spins are unlimited until step 4): the columns stop left to right with a thunk;
  a column that could finish a line (a line already running into it) or a free-spins trigger (2+ sarcophagi before
  it) stops slowly, framed in gold, with a rising whine. Each column's new symbols drop in as it stops.
- **Paylines:** 10 lines across the 5 reels (see **PAYS**). A line pays for 3, 4 or 5 in a row from the left reel.
  WILD reels (Ra) count as anything; 3+ WILDs pay as WILD. Wins draw the line across the reels in its colour,
  frame the winning reels and show the pay, with a fanfare (a bigger one for 4-5 in a row or several lines), coin
  shower, flashing cabinet lights and a shake. A line is paid once; it pays again if it breaks and forms again,
  or grows longer.
- **Re-spin meter:** every symbol you clear inside a reel fills its meter (gold segments along the reel's bottom).
  At **6** the reel mini re-spins on its own (its own ratchet-and-ding sound; the symbols over it dim while it
  turns), then the lines are checked again. Cascades and specials fill meters too.
- **Near misses:** when a line has 2 in a row from the left, it shows as a faint dashed line, and the 3rd reel
  (the one to chase) gets a pulsing dashed frame.
- **Charge & lock:** making a match of a reel's own symbol inside that reel lights one of its 3 pips (top-left).
  The 3rd **locks** the reel (gold border, padlock, clank): it can't re-spin, and it is **held** through the next
  full spin, then unlocks.
- **WILD reels:** matching a Ra sun disk symbol turns its reel **WILD** until the next full spin (it blazes and
  counts as anything on the lines).
- **Free spins:** 3 / 4 / 5+ reels showing the sarcophagus (SCATTER), after a full spin or a re-spin, give 5 / 8 /
  12 free spins (more scatters later in the same spin top it up). During free spins the machine turns magenta, a
  ribbon shows how many are left, SPIN becomes FREE SPIN, and every line win pays ×2.
- **PAYS** opens the paytable, the 10 lines, and the rules. **SPECIALS +** (test button) drops specials.
- Balance (simulated, always making the first move found): a line win about every 6 moves, about 0.4 re-spins
  per move, a full spin pays about 1 time in 3, free spins trigger on about 3% of full spins.

## The numbers (`CFG` at the top of `www/game.js`)
| What | Value |
|---|---|
| Odds of each new match-3 symbol (scarab, ankh, eye, cat, pyramid, mask, WILD, SCATTER) | 20, 20, 18, 17, 15, 13, 2, 0 |
| Odds of each reel symbol (same order; used from step 3) | 22, 20, 17, 14, 11, 8, 4, 4 |
| Points per cleared symbol (same order) | 10, 12, 15, 20, 25, 30, 40, 40; orb 60 |
| Cascade multiplier for chain 1, 2, 3, … | 1, 2, 3, 4, 5, 6, 8, 10, 12, 15 |
| Bonus for making POWER / ORB / CROSS | 100 / 400 / 200 |
| Hint after | 5 seconds |
| Symbols cleared in a reel to re-spin it (`respinMeter`) | 6 |
| Matches of a reel's own symbol to lock it (`lockCharge`) | 3 |
| Line pays for 3 / 4 / 5 (`pays`): scarab, ankh, eye, cat, pyramid, mask, WILD | 150/400/1200, 200/500/1500, 250/700/2000, 300/900/2500, 400/1200/4000, 600/2000/6000, 1000/3000/10000 |
| Free spins for 3 / 4 / 5+ scatter reels (`freeSpinsFor`) | 5 / 8 / 12 |
| Line wins during free spins (`freeSpinMult`) | ×2 |
| The 10 paylines (`lines`, row per reel column: 0 top, 1 middle, 2 bottom) | 11111, 00000, 22222, 01210, 21012, 10001, 12221, 00122, 22100, 12101 |

SCATTER (the sarcophagus) doesn't appear on match-3 cells (odds 0): it only lands on reels.

## Design notes
- The slot layer lives in `Game` (`game.js`): after every clear, `Board.swap` calls `Game.afterClear`, which updates
  pips, wild reels, locks and meters, re-spins full reels and pays new lines; it returns a `reels` phase that
  `art.js` plays (pips, WILD REEL!, LOCKED!, mini re-spins, then the line win, then FREE SPINS!). `Game.spin()`
  returns a `spin` phase (with the columns to tease) and a `reels` phase for its wins.
- Gravity (`Board.gravity`): each column packs down; new symbols queue above the board and fall in. Every moving
  symbol records its path, which `art.js` replays.
- The engine resolves a whole move instantly and returns a list of **phases** (`swap`, `clear`, `fall`,
  `shuffle`), each with a snapshot of the board before it; `art.js` plays them as animation.

## Files
- `www/game.js`: the rules: `Board` (matching with WILDs, groups and special shapes, blasts and chain reactions,
  combos, gravity, move finding, shuffle), `Game` (score, moves), saves. **`CFG`** at the top holds the numbers.
- `www/art.js`: everything you see: the Egypt symbols (drawn in code), cabinet with chasing lights, the board,
  reels (spinning strips, badges, meters, pips, locks, wild reels, paylines, near misses), SPIN, the paytable, all animation and effects, HUD, input, main loop. Test hook: `window.GODS`.
- `www/audio.js`: every sound, synthesized (swap, pop with rising pitch per cascade, power boom, cross zap, orb
  chord, supernova, shuffle rattle, bell, bad-swap knock, lever, reel clicks, reel stop, tease whine, mini re-spin,
  lock clank, pip ding, wild shimmer, line-win and big-win fanfares, free-spins gong). Each sound is a named buffer: `loadFile(name, url)`
  swaps in a real recording later.
- `tools/test/rules-test.js`: engine tests (Node). `tools/test/flow-smoke.js <folder>`: plays the real game in
  headless Chromium (move, power, cross, orb, combo, cascade, shuffle, hint, full spin with a teasing column, near
  miss, mini re-spin line win, lock, wild reel, free spins, the paytable) and saves screenshots.
- `tools/make-icon.js`: draws the launcher icon (a gold reel window with the Ra sun disk) at every Android density.
- `android/`: the Capacitor Android project (full screen, screen kept awake, portrait, vibration, own signing key).
