# Gods of the Reels

A slot machine and a match-3 game fused into one board. The machine is a classic **5-reel slot with 3 rows: 15
reels**. Each reel is a 2-wide, 3-tall grid of match-3 cells, and its slot symbol is drawn big behind those cells,
like the picture on a reel. The whole playfield is one 10 x 9 match-3 board. Reel frames are only looks: matching,
swapping and gravity all work across them. There are five tables (machines): the **Temple of Ra** (Egypt), **Mount Olympus** (Greece), the **Halls of
Asgard** (the Northlands), the **Palace of Four Kings** (China) and the **Sakura Shrine** (Japan), each with its own
symbols, scenery, words and music. Each one after the first is unlocked by a high score on the one before.
No ads, no purchases, no real money: all currency is points. Everything (symbols, cabinet, every sound) is drawn or
synthesized in code.

- **Web playtest link:** https://claude.ai/artifact/1fkybU6tBALLBG6r8zEzK6 (publish `artifact.html` with `files` mapping
  `game.js`, `audio.js`, `music.js`, `art.js` from `www/`; read it first in a new session, then publish with its `url`)
- **Phone app:** GitHub → Releases → **Gods of the Reels (latest build)** → `gods-of-the-reels.apk`. The owner
  playtests on the web link until the game is dialled in; build an APK only when asked. (The one on Releases is
  the first version, with 9 windows and slot blocks.)
- App id `com.divinegigas.godsofthereels`, save key `godsreels.v1`.

## Build plan (one playable step at a time)
1. **Match-3 engine** on the board of 15 reels: specials, cascades, gravity, no-move detection, unit
   tests. ← **done**. (First built as 9 windows of 6 x 6 with a 2 x 2 slot block in each; the owner
   changed it to 5 x 3 reels of 3 x 4 with the slot symbol as each reel's background, then to reels of 2 x 3.)
2. ~~Camera~~: **skipped** by the owner (the whole machine fits a phone at about 23 px a cell).
3. **Slot layer**: full spin, mini re-spins (meter), 10 paylines across the 5 x 3 reels, WILD reels, charge & lock,
   scatter / free spins. ← **done**
4. **The game loop**: spins and a move budget, the spin meter, bonus moves, game over, per-machine best, the game
   in progress saved. ← **done**. Then (owner's feedback): reels cut to 2 x 3 (board 10 x 9, bigger cells), a 7th
   symbol (the Sacred Lotus) so there are fewer possible moves, the corner badge removed, louder
   "dun… duun… duuun" stabs as matching reels land, and background music. ← **done**. Then: slower, bigger reels,
   the line-win splash, the Treasure of Ra jackpot, REEL FRENZY and BIG / MEGA / EPIC WIN. ← **done (this step)**
5. Egypt fully polished with all the juice (win tiers, coin showers, music, settings, main menu).
6. **Three tables**: Mount Olympus (unlocked by scoring 20,000 at the Temple of Ra) and the Halls of Asgard
   (unlocked by scoring 30,000 on Mount Olympus). ← **done**
7. **Two more tables**: the Palace of Four Kings (unlocked by scoring 40,000 in Asgard) and the Sakura Shrine
   (unlocked by scoring 50,000 at the Palace). Five tables on a compact table screen. ← **done**
8. **Table twists**, one table at a time (the owner's picks): Temple of Ra = the Cursed Sarcophagus ← **done**;
   Olympus = Gods' Favour (pick a god's gift before each spin) ← **done**; Asgard = Frozen Reels ← **done**; Palace of Four Kings =
   the Four Kings (a King locks each corner reel) ← **done** (Lucky 8s dropped by the owner); Sakura Shrine =
   the Blossom Tree (grows with your matches, blooms into a petal storm) ← **done**.
9. **Cleanup**: the SPECIALS test button is gone (the bottom row is now NEW GAME, PAYS, MUSIC, SOUND, BUZZ,
   ‹ TABLES), and a test switch opens every table for playtesting ← **done**.
10. **The secret table, Atlantis**: hidden until every other table has a best of 100,000, then revealed with
    its own big moment. Its symbols, scenery and music are in; its twist waits until the rest of the game is
    polished (the owner's call) ← **done**.
11. **Atlantis twist, the Kraken's Grip** (the owner's pick of four ideas) ← **done (this step)**.
12. The stylish look (Persona / Devil May Cry style menus, after Kingsroad Academy) ← done.
13. **The owner's own symbol art**: hand-made pixel-art pictures for all 54 table symbols, cut from the owner's
    sheets into `www/sprites/<table>/00.png .. 08.png` ← this step
14. Done: release build. The test switch is off (tables unlock by score) and the build-step label is gone from
    the game screen.
15. Done: a CUSTOMIZE button on each open table picks its art style (3D, or pixel once unlocked) and one of its
    three tunes (two to unlock). 3D art for every table. See "Customize a table" below.
16. Done: Arlo's playtest tweaks. Asgard 3D art; the pixel raven's border and the Egypt pixel symbols' white edges
    fixed; three more ways to win free spins; a BOARD / REELS view switch; louder lightning, fire and bubble sounds.
    See "Playtest tweaks" below.
17. Done: a step-by-step HOW TO PLAY tutorial and one unlock per round (the next table first). Release build with
    the test switch off. See "How to play and unlocks" below.
18. Next: whatever the playtest asks for.

## How it plays right now (step 1)
The whole machine is on screen: 15 reels, each showing its slot symbol as a big dim picture behind its cells. **Swipe** a symbol onto a neighbour to swap them (or tap one, then tap a
neighbour). A swap must make a line of 3+ or it bounces back.
- **Match 4 in a line → POWER** (glowing): when matched it blasts 3 x 3.
- **Match 5 in a line → WILD ORB** (rainbow sphere): swap it with any symbol to clear every symbol of that kind.
- **L or T shape → CROSS** (gold arrows): clears its whole row (10 long) and column (9 long).
- **Two specials swapped together:** POWER+POWER = 5 x 5 *Mega Blast*; CROSS+CROSS = both rows and columns
  (*Double Cross*); POWER+CROSS = three rows and three columns (*Grand Cross*); ORB+POWER / ORB+CROSS = every symbol
  of that kind becomes that special and goes off (*Storm*); ORB+ORB = the whole board (*Supernova*).
- **The Ra sun disk is WILD:** it fits into any line. Three WILDs alone also match.
- Matched symbols clear, everything falls straight down through the reel frames, and new symbols drop in at the
  top of the machine. **Cascades** chain with a
  growing multiplier (×1, ×2, ×3 …).
- Every reel a clear or blast reaches is **touched**: for now its picture glows; in step 3 the slot layer decides
  what touching a reel does (a mini re-spin).
- A **hint** glows after 5 seconds without a move. If the board has no moves left you have to **SPIN** (step 4).
- Test buttons: **SPECIALS +** (drops 2 of each special on the board so they're quick to try), sound and buzz
  toggles.

## How the reels work (step 3)
- Each of the 15 reels shows one slot symbol, big behind its cells (no corner badge: it covered a symbol).
  **SPIN** spins all 15 (the cabinet lights chase the whole time): the first column stops after 1.1 s, then one
  every 0.42 s, left to right, with a thunk;
  a column that could finish a line (a line already running into it) or a free-spins trigger (2+ sarcophagi before
  it) stops slowly (1.4 s more), framed in gold, with a rising whine. While a reel turns, its picture spins **in front**, over
  a dark veil, with the symbols faded behind it; when it lands it bounces and fades back behind the symbols, and
  that column's new symbols drop in. Mini re-spins turn in front the same way.
- **The build-up:** as each column lands, if a payline is still matching through it, a brass-and-timpani stab
  plays, each one higher, louder and longer (dun… duun… duuun… DUUUUN with a drum roll on the 5th), the landing
  reel flashes and bounces, the screen shakes harder, and the line draws itself across the matching reels in its
  colour. Lines that stop matching disappear. Each sarcophagus that lands rings a chime a step higher. A mini
  re-spin that completes a line lands with a stab too.
- **Paylines:** 10 lines across the 5 reels (see **PAYS**). A line pays for 3, 4 or 5 in a row from the left reel.
  WILD reels (Ra) count as anything; 3+ WILDs pay as WILD. Wins draw the line across the reels in its colour,
  frame the winning reels and show the pay, with a fanfare (a bigger one for 4-5 in a row or several lines), coin
  shower, flashing cabinet lights and a shake. Then the **big picture**: the machine darkens, rays spin behind the
  winning symbol drawn huge, "3 IN A ROW!" (or "2 LINES!"), its name, and the pay counting up while the slot
  bell rings and coins clink into the tray (2.5 s). A line is paid once; it pays again if it breaks and forms again,
  or grows longer.
- **Re-spin meter:** every symbol you clear inside a reel fills its meter (gold segments along the reel's bottom).
  At **5** the reel mini re-spins on its own for 1 s (several start 0.22 s apart, each one in a move sounding
  higher than the last; its own ratchet-and-ding sound; the symbols over it dim while it
  turns), then the lines are checked again. Cascades and specials fill meters too.
- **Near misses:** when a line has 2 in a row from the left, it shows as a faint dashed line, and the 3rd reel
  (the one to chase) gets a pulsing dashed frame.
- **Charge & lock:** making a match of a reel's own symbol inside that reel lights one of its 3 pips (bottom right,
  at the end of the meter).
  The 3rd **locks** the reel (gold border, padlock, clank): it can't re-spin, and it is **held** through the next
  full spin, then unlocks.
- **WILD reels:** matching a Ra sun disk symbol turns its reel **WILD** until the next full spin (it blazes and
  counts as anything on the lines).
- **Free spins:** 3 / 4 / 5+ reels showing the sarcophagus (SCATTER), after a full spin or a re-spin, give 3 / 4 /
  5 free spins (more scatters later in the same spin top it up; free spins can't win more free spins, `freeSpinRetrigger`).
- **RISING SUN:** when a whole reel column (all 3 reels) shows the Ra sun disk, after a spin, a re-spin or a reel
  turned WILD: the machine darkens, the column becomes a dawn sky over pyramids and a huge sun rises out of it with
  turning rays, a gong and choir, then a bell and coins, "RISING SUN!" and +1,000 (`risingSunPoints`, × the multiplier
  in a free spin run). Once per column, and again only after the column has broken.
- **FREE SPIN RUN:** won free spins play **straight away, back to back, by themselves**: no moves in between and the
  board is not re-dealt. Banner "FREE SPIN RUN"; the machine turns magenta and a ribbon shows "FREE SPIN 2 / 4 · WINS ×3 ·
  5 SPECIALS"; the reels roll faster than a normal spin. Every **winning line drops a special onto the board** at the reel
  where the line ends (3 in a row: POWER, 4: CROSS, 5: WILD ORB), each bursting in with a "POWER!" pop; a free spin that
  wins nothing still drops a POWER. The whole run stays on the **slot screen**: the big reel pictures stay in front from
  the first free spin to the summary, and each dropped special sits on top of them (bigger, glowing, with a pulsing pink
  ring) where it will land on the board. Line wins start at ×2 and **every winning free spin raises the multiplier** (×3, ×4 ...,
  "×3 MULTIPLIER!" across the machine with a bell). At the end a **FREE SPIN RUN** summary (spins, specials dropped, the multiplier and the run's
  total, BIG/MEGA/EPIC if it earns it) and "NOW USE YOUR SPECIALS!". Only then do the reels fade back and the specials
  sparkle on the board. Your moves are untouched: you go back to playing them on a board loaded with specials.
- **The two loops feed each other:** matches make specials → specials fill the Treasure of Ra → a full Treasure gives
  3 free spins → the run drops more specials on the board → bigger matches and cascades → the Treasure fills again
  (and clears re-spin reels, which can land the scatters for more runs).
- **PAYS** opens the paytable, the 10 lines, and the rules. **SPECIALS +** (test button) drops specials.
- Balance (simulated, random moves, 10 x 9 board with 7 symbols): about 13 possible moves on a board (it was 44
  on the old 15 x 12 board with 6 symbols), about 0.7 re-spins and 0.2 line wins per move.

## The five tables (steps 6 and 7)
| Table | Opens when | Symbols (low → high), WILD, SCATTER | Jackpot / column moment | Music |
|---|---|---|---|---|
| **Temple of Ra** (Egypt) | from the start | scarab, ankh, eye of Horus, cat statue, pyramid, pharaoh mask, sacred lotus; WILD Ra sun disk; SCATTER sarcophagus | TREASURE OF RA / RISING SUN! | Hijaz scale, darbuka, reedy lead, 100 BPM |
| **Mount Olympus** (Greece) | you score **20,000** in one game at the Temple of Ra | olive branch, lyre, owl, amphora, bronze helmet, golden laurel, marble column; WILD lightning bolt; SCATTER pomegranate | GIFTS OF OLYMPUS / THUNDERSTRIKE! | Dorian mode, plucked lyre, frame drum, 96 BPM |
| **Halls of Asgard** (Northlands) | you score **30,000** in one game on Mount Olympus | rune stone, frost crystal, raven, battle axe, round shield, winged helm, longship; WILD storm hammer; SCATTER Bifrost gem | HOARD OF THE ALLFATHER / THUNDER ROLLS! | minor mode, war drums, deep horn, 88 BPM |
| **Palace of Four Kings** (China) | you score **40,000** in one game in Asgard | jade disc, taiji, pipa, pearl umbrella, red lantern, Heavenly King, white crane; WILD golden dragon; SCATTER lucky coins | FORTUNE OF THE FOUR KINGS / DRAGON RISES! | five-note scale, plucked zither, big drum, 104 BPM |
| **Sakura Shrine** (Japan) | you score **50,000** in one game at the Palace of Four Kings | bamboo, paper crane, folding fan, kitsune mask, koi, Oni mask, sakura blossom; WILD torii gate; SCATTER shrine bell | BLESSING OF THE KAMI / SAKURA STORM! (blossoms pour down the column) | miyako-bushi scale, bamboo flute, taiko, 92 BPM |
| **Atlantis** (the secret table) | your best is **100,000** on all five tables above (hidden until then) | scallop shell, seahorse, starfish, jellyfish, nautilus shell, Sea King's crown, orichalcum crystal; WILD trident; SCATTER moon pearl | TREASURE OF THE DEEP / TIDAL SURGE! | Lydian mode, flute, soft deep drums, 80 BPM |
- The Palace's pipa and pearl umbrella are the emblems of two of the Four Heavenly Kings; the Heavenly King symbol is a guardian's face.
- Scenery: Egypt pyramids; Olympus a temple on a mountain over clouds; Asgard northern lights and snowy peaks; the
  Palace lanterns rising over karst peaks and a pagoda; the Shrine drifting petals, a snowy cone mountain and a torii.
- The rules and numbers are the same on every table; symbol *n* on one table pays and gives moves like symbol *n* on the others.
- Each table keeps its own best score, record win and game in progress (switching tables saves your game there).
- Unlocks use each table's **best score** (`UNLOCKS` in `game.js`), so they are permanent. When a game crosses the
  mark, the game over screen shows a **NEW TABLE UNLOCKED!** banner with the new table's WILD, a fanfare and a
  coin storm; tap it to go to the tables. The new table's card shows a **NEW!** badge until you play it.
- Locked cards show a padlock, what to score and where, and a progress bar of your best so far (e.g. 12,000 / 20,000).
  Tapping a locked card shakes it. Open cards show your best and what score opens the next table.
- **‹ TABLES** (bottom row in the game) goes back to the table screen; the game is saved.
- **Test switch (for playtesting):** `TEST_ALL_TABLES` near `UNLOCKS` in `www/game.js`. It is `false` in release builds. While it is `true`, every
  table is open from the start and the table screen shows **TEST MODE · ALL TABLES OPEN** in the corner. To bring
  the normal unlock scores back, change that one word to `false`. Best scores keep counting either way, so the
  locks fall back exactly where your real scores put them.
  In test mode the secret table shows too, and its reveal plays once each time the page loads.
- Balance (simulated, random play): 47% of games reach 20,000, 35% reach 30,000, 26% reach 40,000 and 18% reach 50,000.

## The secret table: Atlantis (step 10)
- **Hidden.** Atlantis isn't on the table screen at all, not even as a locked card, until your **best score is at
  least 100,000 on every one of the five tables** (`SECRET_TABLE`, `SECRET_SCORE` in `game.js`; bigger scores
  are fine). The idea: you think you've seen everything, then the sea opens.
- **The moment.** The game over that crosses the last 100,000 shows a mystery banner instead of the usual
  NEW TABLE UNLOCKED: a dark shape, "THE SEA IS STIRRING…", "? ? ?", TAP TO SEE WHAT RISES. On the table screen
  the sea floods up, bubbles rush past, the screen rumbles, the golden trident rises out of the water with rays
  behind it, and ATLANTIS · THE LOST CITY slams in with a fanfare and a coin storm. A tap skips to the end; the
  Atlantis card then surfaces from below as the sixth table (the cards get a little shorter to fit six). It plays
  once, ever (saved as `seen.atlantisRose`).
- **Symbols** (low → high): scallop shell, seahorse, starfish, jellyfish, nautilus shell, the Sea King's crown,
  orichalcum crystal; WILD the trident of Atlantis; SCATTER the moon pearl. Jackpot TREASURE OF THE DEEP; column
  moment TIDAL SURGE! (bubbles and pearls rush up the column).
- **Scenery**: a sunken city of domes, spires and a broken arch on the sea floor, light wavering down from the
  surface, bubbles. **Music**: Lydian mode, slow and dreamy, flute over soft deep drums, 80 BPM.
- **Twist: the Kraken's Grip** (step 11). As a regular spin lands, the Kraken may wrap a tentacle round a reel
  (40% of regular spins, `krakenChance`; one reel at a time, `krakenMax`; never in free spin runs). It goes for a reel on
  a winning line if there is one, so that win is **held hostage** ("12,000 HELD HOSTAGE!"); otherwise any plain reel.
  A **GRIPPED** reel can't pay: it breaks every line through it, and counts as no scatter and no WILD. It keeps its
  symbol through spins and gets no meter, lock pips or WILD. Every match **touching** it (inside it or right next to it)
  is a hit (SMACK!); the 3rd hit (`krakenHits`) **drives the Kraken off**: 1,500 points × the times you've driven it off
  this game (up to ×4, `krakenPoints`), and the reel is free with its symbol, so a line it was holding pays at last.
  On screen: the reel goes dark, a purple tentacle with suckers wraps it (thinner with each hit), a GRIPPED tag and
  3 pink pips for the hits left; the line under the board says how many hits are left.
- Balance (simulated, random play, 600 games): about 1.5 grips and 1.3 drive-offs a game; the average game is about
  the same as without the twist (28.0k without, 28.5k with), so the grip costs about what driving it off pays back.
- Balance (simulated, random play): 3 to 6% of games reach 100,000 on each table, so it's a long-term goal.
- The table screen lists all five as compact cards (WILD symbol, symbol strip, best score, PLAY; locked ones show progress).

## Table twists (step 8)
Every table keeps the same rules; each adds its own twist (`Game.table` says which table a game is on).
- **Welcome screen.** Starting a new game at a table (from the tables screen) first shows a welcome card: the
  table's name, its big WILD, its twist with a looping picture and 4 lines of explanation (`THEME.intro` in art.js),
  and the WILD / free-spin basics in that table's words. LET'S PLAY starts the 3-2-1 count-in; ‹ TABLES goes back.
  PLAY AGAIN and NEW GAME show it too. Resuming a game already in progress skips it. Tables whose twist isn't built yet show "how it plays" instead.
- **Temple of Ra: the Cursed Sarcophagus.** A sarcophagus (scatter) reel that lands without winning free spins is
  **SEALED**: crossed chains, a purple glow and 3 red wax seals. It is held through spins and free spin runs, still
  counting towards free spins, and gets no meter, lock pips or WILD while sealed. Each match touching its reel breaks
  a seal (the reel shakes, a seal cracks). The last one bursts it open (**SARCOPHAGUS OPENS!**, fanfare, coins) with a
  prize: **points** (1,000 × how many you've opened this game, up to ×5; 55%), a **POWER or CROSS** special dropped in
  that reel when the move ends (33%), or **+1 SPIN** (12%). Then the reel re-spins (and can land another sarcophagus).
  Winning free spins opens every seal. Only one can be sealed at a time (`curseMax`); with two, free spin runs
  doubled. The prompt under the board explains it while one is sealed; the paytable has a TABLE TWIST section.
- Balance (simulated, random play): about 2.4 sealed and 1.3 opened a game; free spin runs go from about 1.1 to 1.7
  a game and a game from about 4.8 to 5.4 minutes; the median score rises from about 16k to 20k.
- **Mount Olympus: Gods' Favour.** Every regular spin (not free spin runs) first opens **CHOOSE YOUR FAVOUR**: three
  god cards. The blessing plays right after the reels land, before the lines pay (`Game.spin(god)`, a `favour` phase):
  - **ZEUS, thunderbolts**: 2 reels (`zeusBolts`) are struck WILD, each picked where a WILD wins the most (never a
    pomegranate); if no reel helps, one in the middle column. Lightning, a white flash, thunder.
  - **POSEIDON, the tide**: the fresh board is dealt with the symbol the reels landed on most at 3× its odds
    (`tideOdds`), so it's full of it: big cascades and lock charges. Refills are normal (at 5× with refills too,
    cascades never ended: scores in the millions). A wave washes down the board.
  - **ATHENA, wisdom**: +2 moves (`athenaMoves`).
  - "NOT YET" closes the picker without spinning. The prompt under the board names the blessing in play.
- Balance (simulated, random play, Olympus): with no blessing the average game is about 26k; Zeus about 42k,
  Poseidon about 37k, Athena about 37k, so each god is worth roughly the same and the choice is about style. Scoring
  30,000 on Olympus (to open Asgard) goes from about 31% of games to about 50%.
- **Halls of Asgard: Frozen Reels.** Half of regular spins (`frostChance`) freeze a reel as it lands (one at a time,
  never a pomegranate-style scatter, a locked or a WILD reel): a sheet of ice, frost in the corners, **FROZEN** tag and
  an **ICE PRIZE** tag. A frozen reel keeps its symbol through spins and free spin runs (no meter, pips or WILD).
  The prize starts at 1,000, grows +200 with every move you make, and **doubles** every regular spin it survives (up
  to 20,000). Each match touching the reel (a matched cell inside it or right next to it) **cracks** the ice (a crack
  spreads from the middle); the 3rd crack (`frostHits`) **SHATTERS** it: shards, coins, the prize pays, and the reel
  re-spins. Ice still frozen when the game ends is lost: break it now, or let it grow?
- Balance (simulated, random play): about 1.5 frozen and 1.3 shattered a game, average prize about 3,800, about 1 game
  in 5 ends with ice unbroken; the average game rises from about 26k to about 30k. (Shattering on the first touch broke
  it within a few moves for about 1,100.)
- **Palace of Four Kings: the Four Kings.** A Heavenly King guards each corner reel (`kingReels`: the NORTH, EAST, WEST
  and SOUTH KING). An empty throne shows a faint crown in the reel's outer corner and lands its King 3× as often as a
  normal reel would (`kingOdds`). When a spin (regular or free) lands the Heavenly King on a corner, he takes his
  **THRONE**: a red-and-gold imperial frame, his crown and his name. The reel keeps its King through spins and free spin
  runs (no meter, lock pips or WILD), so he keeps paying on the lines that start or end there. When all four thrones are
  taken the **FOUR KINGS AWAKEN**: beams of gold race from the corners to a huge crown, +8,888 (`kingsPoints`) and
  2 free spins (`kingsFreeSpins`) that play straight away, then the thrones empty and the corners spin again. A King
  landing from a mini re-spin doesn't take a throne (only full spins). The prompt under the board counts the thrones.
- Balance (simulated, random play, 1,000 games): the Four Kings awaken about 0.5 times a game and in about 38% of games;
  the average game rises from about 26k to about 34k (median 17.5k to 23k), so the Sakura Shrine (50,000 here) opens a
  little sooner.
- **Sakura Shrine: the Blossom Tree.** A sakura tree stands left of the SPIN button with a count under it (blossoms so
  far / needed). Every sakura blossom piece you clear (`bloomSym`) makes it grow: branches reach out, then blossoms open at
  the tips one by one, and it glows when nearly full. At **FULL BLOOM** (20 blossoms, `bloomNeed`) a **PETAL STORM**
  blows across the machine: 2,500 points × the number of blooms this game (up to ×4, `bloomPoints`) and 3 specials
  (2 POWER, 1 CROSS, `bloomGifts`) dropped on blossom pieces when the move ends. Then it starts again as a sapling,
  needing 1.5× as many (`bloomGrow`: 20, 30, 45 ...). Only moves feed it (free spin runs clear nothing).
- Balance (simulated, random play, 1,000 games): about 0.9 blooms a game, at least one in about 69% of games; the
  average game rises from about 26k to about 32k (median 17k to 21k).

## Title screen, table select and count-in (step 5)
- The app opens on the **title screen**: the logo floating over the turning rays of Ra's sun disk, the gods' symbols
  circling it and drifting up through the night, a pulsing **PLAY** button and your best score.
- **PLAY** opens **CHOOSE YOUR TABLE**: three cards (see steps 6 and 7), each with the table's WILD symbol, a strip of its
  symbols, its best score and PLAY (CONTINUE when a game is saved there).
  **‹ BACK** returns to the title.
- Tapping the table **counts you in: 3, 2, 1** (big gold numbers with a bursting ring and a brass hit each) over the
  machine, blurred and darkened at first and clearing as it nears zero. At zero the first spin happens by itself
  (a saved game just carries on with "WELCOME BACK"). PLAY AGAIN and NEW GAME count in the same way.

## The game loop (step 4)
- A game starts with **3 SPINS** and no moves (the count-in spins the first one for you). Each spin re-deals the board and gives
  **moves decided by the spin itself**: 1 move, plus every one of the 15 reels adds moves for the symbol it lands on
  (scarab, ankh and eye 0; cat, pyramid, pharaoh mask, lotus and sarcophagus 1; Ra sun disk 2), never fewer than 5.
  The count is part of the reel payout: the big reel symbols **stay in front** after the last column stops, and the
  reels that give moves light up one at a time, left to right (0.24 s apart), each popping a green "+1 / +2" with a coin
  that rises in pitch, while a green ribbon on the machine reads "THE REELS GIVE YOU 6 MOVES" and the line under the
  board explains it ("MOVES: 1 + EACH REEL'S SYMBOL (+0 / +1 / +2 · SEE PAYS)"). Only then do the reels fade back and the
  new board deals in, column by column. A haul of 12+ gets a "THE GODS ARE GENEROUS" banner and a bell. Usually 6 to 12,
  about 8.5 on average. The paytable shows each symbol's moves and has a **HOW YOU GET MOVES** section (spin moves and
  bonus moves). Unused moves are lost: tapping SPIN with moves left asks "SURE?" first; tap again to spin.
  Free spins work the same way.
- **SPINS** (left of the score) and **MOVES** (right) count down; MOVES turns red and throbs at 3 or less.
- **Spin meter** (the gold bar under the score): points from matches fill it; a full meter gives **+1 SPIN** (a big
  "+1 SPIN!", fanfare and coins). Each fill doubles the next one: 3,000, then 6,000, 12,000, ...
- **Bonus moves:** +1 for each special you make, +1 for swapping two specials (or an orb), +1 for a cascade of 5
  or 6, +2 for 7+.
- **Out of moves** or **no moves left on the board**: a banner, the board dims and SPIN glows and calls you.
- **Game over** when you have no moves, no spins and no free spins: "OUT OF SPINS", then the game-over screen:
  the final score rolls up, **NEW BEST!** bursts with coins if it's a record, then the best score, biggest win,
  the machine's record win, spins, moves, specials made, best cascade and **PLAY AGAIN**.
- **NEW GAME** in the middle of a game asks you to tap it again.
- **Saving:** the game in progress is saved after every move and spin and when you leave the app; coming back
  shows "WELCOME BACK" and carries on. The best score and the biggest win are kept per machine (shown as
  "BEST ... · TIME ..." under the title).
- Balance (simulated, random moves, counting about 5 s a move including thinking and 9 s a spin): a typical game
  lasts about 4.5 minutes (most between 2.5 and 7), with about 5 spins and 50 moves and 1.2 free spin runs (3 spins, about
  3.4 specials each; a real player makes more specials and more meter fills, so a bit longer and more runs). There is no
  clock: the pace comes from the numbers (3 starting spins, ~8.5 moves a spin, the meter doubling every fill).
  Free spins re-triggering more free spins was what made the longest games run 15 minutes, so that's off. The sarcophagus
  is a little more common on the reels (weight 6, was 4).

## The Treasure of Ra (jackpot), REEL FRENZY and big wins
- **Treasure of Ra:** the gold bar under SPIN. Every special you make flies into it (POWER adds 1, CROSS 2,
  WILD ORB 3). When it fills: the board darkens, Ra rises over the machine with rays and a gong and choir,
  "TREASURE OF RA!", and lightning strikes 6 pieces one by one with thunder, turning them into 3 POWER, 2 CROSS
  and a WILD ORB. It pays 1,500 × how many times it has filled, **and gives 3 free spins** (`jackpotFreeSpins`) that play
  straight after as a FREE SPIN RUN. The next one needs more (5, then 6, 8, ...).
- **REEL FRENZY:** when one move's matches and cascades re-spin **4 or more reels**. As the 4th re-spin starts:
  "REEL FRENZY!" banner, the bell, coins, the music speeds up. Every re-spun reel pays 250 × the cascade length.
- **BIG WIN / MEGA WIN / EPIC WIN:** when a move (or a spin) wins 2,500 / 6,000 / 15,000+ in all (matches, lines,
  frenzy bonus, jackpot). After the move settles, a full-screen takeover: spinning rays, "REEL FRENZY!" and/or
  the tier name bouncing in, the total counting up with the bell and pouring coins. Tap to skip after 0.8 s.
- Balance (simulated, random moves): about 1.6 jackpots, 3.5 frenzies and 7 big wins (2.3 MEGA, 0.3 EPIC) a game.

## Music (`www/music.js`)
- Each table has its own tune (`SONGS`): Egypt below; Olympus is a Dorian tune on a bright plucked lyre over a frame
  drum (96 BPM); Asgard is a slow minor tune on a deep horn over heavy war drums and a low drone (88 BPM); the Palace
  is a five-note tune on a zither that bends into its notes (104 BPM); the Shrine is a bamboo flute with breath over
  taiko in the miyako-bushi scale (92 BPM).
- Egypt: played live by a small synth: a desert drone (D and A), an oud-like plucked bass, darbuka drums in the maqsum
  rhythm (DUM tek - tek DUM - tek -) with ghost notes and a soft tambourine, and a reedy lead with vibrato playing a
  16-bar original tune in the Hijaz scale on D (D Eb F# G A Bb C). 100 BPM.
- **Free spins** go up a gear: 116 BPM, tambourine on every 16th, the tune an octave higher.
- Big wins, the 5th stab and FREE SPINS! dip the music so the fanfare comes through. It stops when the app is
  in the background. **MUSIC ON/OFF** button (saved).
- Sounds are rendered in the background one at a time after the first tap (the first tap used to freeze for
  about 0.3 s while every sound was built).

## The numbers (`CFG` at the top of `www/game.js`)
| What | Value |
|---|---|
| Odds of each new match-3 symbol (scarab, ankh, eye, cat, pyramid, mask, lotus, WILD, SCATTER) | 16, 16, 15, 15, 14, 13, 13, 2, 0 |
| Odds of each reel symbol (same order) | 22, 20, 17, 14, 11, 7, 9, 4, 4 |
| Points per cleared symbol (same order) | 10, 12, 15, 20, 25, 30, 28, 40, 40; orb 60 |
| Cascade multiplier for chain 1, 2, 3, … | 1, 2, 3, 4, 5, 6, 8, 10, 12, 15 |
| Bonus for making POWER / ORB / CROSS | 100 / 400 / 200 |
| Hint after | 5 seconds |
| Symbols cleared in a reel to re-spin it (`respinMeter`) | 5 |
| Matches of a reel's own symbol to lock it (`lockCharge`) | 3 |
| Line pays for 3 / 4 / 5 (`pays`): scarab, ankh, eye, cat, pyramid, mask, lotus, WILD | 150/400/1200, 200/500/1500, 250/700/2000, 300/900/2500, 400/1200/4000, 600/2000/6000, 500/1500/5000, 1000/3000/10000 |
| Free spins for 3 / 4 / 5+ scatter reels (`freeSpinsFor`); re-trigger (`freeSpinRetrigger`) | 3 / 4 / 5; off |
| Line wins during free spins (`freeSpinMult`) | ×2 |
| Spins at the start (`startSpins`) | 3 |
| Moves per spin: base, per symbol, minimum (`movesBase`, `reelMoves`, `movesMin`) | 1; 0,0,0,1,1,1,1,2 (WILD),1 (scatter); 5 |
| Spin meter: points for the first fill / growth per fill (`meterStart`, `meterGrow`) | 3,000 / ×2 (doubles every fill) |
| Bonus moves: special made / two specials swapped / cascade 1, 2, 3, ... (`bonusSpecial`, `bonusCombo`, `bonusChain`) | 1 / 1 / 0, 0, 0, 0, 1, 1, 2 |
| Treasure of Ra: worth of POWER / ORB / CROSS (`jackpotWorth`); first fill, growth (`jackpotStart`, `jackpotGrow`) | 1 / 3 / 2; 5, ×1.25 |
| Treasure of Ra: free spins it gives (`jackpotFreeSpins`) | 3 |
| RISING SUN: points for a column of 3 Ra sun disks (`risingSunPoints`) | 1,000 |
| Temple of Ra twist: seals to break / most sealed at once (`curseSeals`, `curseMax`) | 3 / 1 |
| Sarcophagus prize odds: points / special / +1 SPIN (`curseGifts`), points (`cursePoints`) | 55 / 33 / 12, 1,000 × opened (max ×5) |
| Asgard twist: freeze chance / start / per move / per spin / cap / cracks (`frost*`) | 50%, 1,000, +200, ×2, 20,000, 3 |
| Shrine twist: blossoms for the first bloom, growth, prize, specials (`bloomNeed`, `bloomGrow`, `bloomPoints`, `bloomGifts`) | 20, ×1.5, 2,500 × bloom (max ×4), 2 POWER + 1 CROSS |
| Palace twist: corner reels, King's odds on an empty throne, prize, free spins (`kingReels`, `kingOdds`, `kingsPoints`, `kingsFreeSpins`) | 0, 4, 10, 14; ×3; 8,888; 2 |
| Olympus twist: Zeus's WILD reels (`zeusBolts`), Poseidon's tide odds (`tideOdds`), Athena's moves (`athenaMoves`) | 2, ×3, +2 |
| Free spin run: multiplier start, step per winning spin (`freeSpinMult`, `runMultStep`); special per line length (`runGifts`) | ×2, +1; 3: POWER, 4: CROSS, 5: WILD ORB |
| Treasure of Ra: what it creates (`jackpotGives`), points (`jackpotPoints`, × level) | 3 POWER, 2 CROSS, 1 ORB; 1,500 |
| REEL FRENZY: re-spins in one move (`frenzyAt`), bonus per reel (`frenzyPerReel`, × cascade) | 4; 250 |
| BIG / MEGA / EPIC WIN at (`bigWinAt`) | 2,500 / 6,000 / 15,000 |
| The 10 paylines (`lines`, row per reel column: 0 top, 1 middle, 2 bottom) | 11111, 00000, 22222, 01210, 21012, 10001, 12221, 00122, 22100, 12101 |

SCATTER (the sarcophagus) doesn't appear on match-3 cells (odds 0): it only lands on reels.

## The look (early-2020s video slot)
The art was restyled from a late-90s look (flat shapes with thick cartoon outlines, banded chrome gold, chase bulbs,
serif text) to an early-2020s video slot with Bejeweled-style 3D pieces inside it. Layout, hit areas and rules did
not change.
- **Symbols are 3D pieces:** each is drawn on its own layer, lit with soft round shading, a gloss band and a hot
  specular spot, then given a strong bevel (a lit rim top-left, a shaded rim bottom-right), a solid body under the
  face so you see its thickness, a thin dark edge, a coloured glow and a contact shadow (`symbolSprite`,
  `glossLayer`, `dilate`, `tinted`).
- **Board:** 15 rounded dark-glass reel panels with thin gaps, a soft checker of sunken sockets under the pieces
  and a faint rim in the table's colour (`boardBg`, `reelFrames`).
- **Cabinet:** dark gunmetal with a brushed sheen and polished gold bevels, and an LED strip in a groove round the
  frame: always softly lit in the table's colour with bright pulses running round it, racing (plus chase lights)
  when something big happens (`cabinet`, `drawCabinet`).
- **Backdrop:** a rich sky in the table's colours with big soft rays fanning out from behind the machine, a glow,
  light shafts, a few stars, bokeh and the scenery in two hazy layers (`backdrop`). A glass bar sits behind the
  score at the top.
- **The stylish look (menus, panels, words):** the same family as Kingsroad Academy. Each table has ONE strong
  colour (`TABLE_COLOURS`: Egypt gold, Olympus violet, Asgard ice blue, the Four Kings red, Sakura pink, Atlantis
  sea green), used with black and white only. Boxes and buttons are slanted parallelograms with a hard shadow
  (`stSlant`, `candy`, `panel`, `button`, `playPill`), headings tilt (`stHead`), small labels sit on tilted tags
  (`stTag`), and the logo is cut-out letters (`stCutout`). Menu screens use the table's colour with a darker band,
  halftone dots and speed stripes (`stLayer`); while playing, a slash of the colour runs behind the header and
  across the bottom corner over the scenery (`stPlayLayer`). Big moments sweep a black and coloured band across
  the board (`stBand`). Sunburst rays are black, not golden light (`titleRays`). The cabinet, the board and the 3D
  symbols keep their own look.
- **Text:** every word uses **Oswald**, a tall condensed face. Big words and numbers get a black outline and a hard
  offset shadow in the table's colour (`text` with `stroke`). Fonts are SIL OFL, bundled in `www/fonts`.
- **Effects:** round glowing sparks with the odd four-point twinkle, a soft ring of light where each symbol pops,
  and coins with a rim and a glint.

## The symbol pictures (step 13)

Every table symbol is a picture in `www/sprites/<table>/NN.png` (00-06 the regular symbols, 07 the WILD, 08 the
SCATTER, in the order of each table's `symNames`). The owner made them in a sprite tool from symbol sheets the game
drew of itself; they were cut out of those sheets with their white backgrounds removed, including white pockets
inside a symbol (the ankh's loop, the lyre's strings, coin holes). `symbolSprite()` in `art.js` draws the picture
with a soft glow of the symbol's colour and a mild drop shadow down and to the right. To match the pixel art, the
backgrounds behind the machine and the menus are made slightly blocky by `pixelate()`. The power piece keeps the game's own
glowing halo behind the picture, the cross piece its gold arrows, and the WILD orb is still drawn by the game.
Until a table's pictures have loaded (or if one can't load), the old drawn symbols stand in, so the game always works.

## Customize a table (step 15)
Each open table card has a CUSTOMIZE button that opens a panel for that table (a NEW! tag shows on the card when
something new has unlocked there):
- **Art style:** every table starts on Arlo's 3D art (`www/sprites3d/<table>/`, cut out with rembg) and unlocks his
  pixel art (`www/sprites/<table>/`). `ART_3D` in `art.js` lists the tables with 3D art (all six); a table
  left out of it starts on pixel and its 3D button says NOT YET. Both styles get the same colour glow and mild drop shadow.
  The backgrounds are pixelated only with the pixel art.
- **Music:** each table has three tunes of its own (`SONGS` in `music.js`: `<table>`, `<table>2`, `<table>3`).
  The first plays from the start; the arrows show all three, a locked one with its goal. Picking one plays it.
- **Unlocks:** by the best score on that table, in `CUSTOM_GOALS` in `art.js`: tune 2 at 10,000, pixel art at
  20,000, tune 3 at 30,000. The test switch (`TEST_ALL_TABLES`) opens them all.
- The choices are kept in the save: `SAVE.style[table]`, `SAVE.tune[table]` (0, 1 or 2), `SAVE.custSeen`.

## Playtest tweaks (step 16)
- **More ways to win free spins** (besides 3+ scatter reels and the Treasure), in `CFG` in `game.js`, 0 turns one
  off: GODS' CHAIN (`chainFreeAt` 5+ cascades in one move: `chainFreeSpins` 2), FIVE OF A KIND (any 5-in-a-row
  line outside a free spin run: `fiveFreeSpins` 1), ORB CLASH (two WILD ORBS swapped together: `orbClashFreeSpins`
  3). `Game.bonusFreeSpins` adds them and returns a `bonusfs` phase; none while a free spin run plays. In random
  test play a chain win came about 1 game in 2 and a five of a kind about once a game.
- **VIEW switch** (BOARD / REELS, beside SPIN): REELS hides the match-3 pieces and shows the slot reels in full,
  with WORK THIS REEL on the reels that would finish a line. You can't swap in reel view; BOARD goes back.
- **Sounds:** `zap` (lightning), `fire` and `bubbles` in `audio.js`. Each table has an element (`ELEMENT` in
  `art.js`: lightning for Olympus and Asgard, fire for Ra, the Four Kings and the Sakura Shrine, bubbles for
  Atlantis) heard over specials, WILD reels, free spin wins, big wins and the Treasure; the Treasure and Zeus
  strike with real lightning, the sun and the dragon roar with fire, the Kraken bubbles.
- **Art:** the white offset edge around the Egypt pixel symbols is cut away; the pixel raven has a moonlit rim and a
  dark outline; Asgard's 3D symbols are in `www/sprites3d/asgard/`.

## How to play and unlocks (step 17)
- **Tutorial:** `TUT` in `art.js` is 11 steps, each a title, a small live picture (`tutPic`) and two short sentences:
  the machine, SPIN for moves, swipe to match, re-spin a reel, lines pay, lock and wild, specials, free spins, the
  treasure, keep spinning, unlock more. It opens by itself before the first game (`SAVE.tutorial` false; saves
  that already have scores skip it), from HOW TO PLAY on the title screen, and from HELP in the game.
- **One unlock per round:** scores still EARN unlocks (tables: `UNLOCKS` in `game.js`; a table's second and third
  tunes and its pixel art: `CUSTOM_GOALS` in `art.js`), but each finished round OPENS only one, worked out by
  `nextUnlock` in `game.js`: an earned table first (the one after the table you just played, then any other, Atlantis
  last), then that table's extras, then other tables' extras, each in the order of its goal. The rest come one round
  at a time after. Open tables are kept in `SAVE.opened`, a table's open extras in `SAVE.got[table]`; older saves keep
  every table they had already won. A table that is earned but not yet open says OPENS AFTER YOUR NEXT ROUND. The game
  over screen shows the unlock: NEW TABLE UNLOCKED, or NEW UNLOCK with the tune's name or PIXEL ART (tap it to open
  that table's CUSTOMIZE).

## Design notes
- The slot layer lives in `Game` (`game.js`): after every clear, `Board.swap` calls `Game.afterClear`, which updates
  pips, wild reels, locks and meters, re-spins full reels and pays new lines; it returns a `reels` phase that
  `art.js` plays (pips, WILD REEL!, LOCKED!, mini re-spins, then the line win, then FREE SPINS!). `Game.spin()`
  returns a `spin` phase (with the columns to tease) and a `reels` phase for its wins.
- Gravity (`Board.gravity`): each column packs down; new symbols queue above the board and fall in. Every moving
  symbol records its path, which `art.js` replays.
- The engine resolves a whole move instantly and returns a list of **phases** (`swap`, `clear`, `reels`, `fall`,
  `spin`), each with a snapshot of the board before it; `art.js` plays them as animation.
- The loop lives in `Game` too: `spin()` (free spins first, gives `movesBase` + each reel's `reelMoves`, at least `movesMin`), `move()` (refused with no moves;
  bonus moves, the spin meter, `stuck` when no move is left, `over`), `toSave()` / `Game.load()`. The HUD in
  `art.js` (`S.hud`) catches up with the engine when a move's animation settles, so +MOVES and +1 SPIN land at
  the right moment.
- Save (`godsreels.v1`): `{ sound, vibe, bests: {egypt}, biggest: {egypt}, game: {egypt: game in progress} }`.

## Files
- `www/game.js`: the rules: `Board` (matching with WILDs, groups and special shapes, blasts and chain reactions,
  combos, gravity, move finding, shuffle), `Game` (the slot layer, spins, moves, the spin meter, game over,
  save/load), saves. **`CFG`** at the top holds the numbers.
- `www/art.js`: everything you see: the Egypt symbols (drawn in code), cabinet with chasing lights, the board,
  reels (spinning strips, badges, meters, pips, locks, wild reels, paylines, near misses), SPIN, the paytable, all animation and effects, HUD, input, main loop. Test hook: `window.GODS`.
- `www/sprites/<table>/NN.png`: the owner's symbol pictures (see The symbol pictures).
- `www/music.js`: the background music (see Music).
- `www/audio.js`: every sound, synthesized (swap, pop with rising pitch per cascade, power boom, cross zap, orb
  chord, supernova, shuffle rattle, bell, bad-swap knock, lever, reel clicks, reel stop, tease whine, mini re-spin,
  lock clank, pip ding, wild shimmer, line-win and big-win fanfares, free-spins gong, the four rising brass stabs
  dun1-dun4, scatter chime, slot bell, coin, thunder, jackpot). Each sound is a named buffer: `loadFile(name, url)`
  swaps in a real recording later.
- `tools/test/rules-test.js`: engine tests (Node). `tools/test/flow-smoke.js <folder>`: plays the real game in
  headless Chromium (move, power, cross, orb, combo, cascade, shuffle, hint, full spin with a teasing column, near
  miss, mini re-spin line win, lock, wild reel, free spins, the paytable, then the loop: tap SPIN to start, +1 SPIN,
  SURE?, out of moves, leaving and coming back, game over, play again; the win splash, a special flying into the
  Treasure of Ra, the jackpot lightning, a REEL FRENZY big win) and saves screenshots.
- `tools/make-icon.js`: draws the launcher icon (a gold reel window with the Ra sun disk) at every Android density.
- `android/`: the Capacitor Android project (full screen, screen kept awake, portrait, vibration, own signing key).
