# Jingle Klondike

Klondike solitaire dressed for Christmas: pine green, berry red and gold, falling snow, a combo-driven style
rank, and a soundtrack of stylish Christmas music (carols as rock'n'roll, synthwave, heavy rock, big-band swing, a jazz
waltz and ska, plus three original tunes). Everything (cards, card backs, icons, sounds, music) is drawn or
synthesized in code.

It's a Christmas copy of **Hellfire Klondike** (`games/hellfire-klondike`): the same rules, solver, scoring and
screens, with its own look, music, app and saves. A fix to the rules in one game has to be copied to the other.

- **Web playtest link:** https://claude.ai/artifact/MCgtBeWB84V6fd97UzTmGS (publish `artifact.html` with `files` mapping `game.js`, `audio.js`, `music.js`, `art.js` from `www/`; read it first in a new session, then publish with its `url`)
- **Phone app:** GitHub → Releases → **Jingle Klondike (latest build)** → `jingle-klondike.apk`
- App id `com.divinegigas.jingle`, save key `jingle.v1`.

## Try it on a computer
Open `www/index.html` in a browser. Click/tap and drag the cards. Keys: `Space` turns the stock, `Z` undoes,
`Esc` goes back to the menu.

## Files
- `www/game.js`: the rules (`Klondike`), the deal solver (`Solver`), the dealer, the style meter, saves.
  The **`CFG`** block at the top holds the numbers to tweak.
- `www/art.js`: everything you see: card faces and the 5 card backs, title screen, dealing screen, table, HUD,
  drag and drop, effects, the victory show, the main loop. Test hook: `window.JINGLE`.
- `www/audio.js`: every sound effect, synthesized (card flips, combo plucks, rank-up whoosh, fireworks, the victory riff).
- `www/music.js`: background music. Songs are written as 16-step patterns (`SONGS`) for drums, distorted guitar,
  bass, synth lead and arpeggio, and played by a live Web Audio synth (`SongPlayer`).
- `tools/test/render-music.js <folder> [seconds] [songId]`: renders songs offline to `.wav` and prints peak / RMS
  loudness. Keep peak under 1.0 and RMS near 0.17 so music sits under the sound effects.
- `tools/test/rules-test.js`: rules + solver tests (run with Node).
- `tools/test/board-smoke.js <folder>`: the Nice List (empty and full) and a dead end going on and off the board.
- `tools/test/difficulty-check.js [n]`: how forgiving each difficulty's deals are.
- `tools/test/fail-smoke.js <folder>` and `tools/test/tables-smoke.js <folder>`: the DEAD END screen (UNDO / RETRY),
  and every table in a real game plus the table reveal, with screenshots.
- `tools/test/flow-smoke.js <folder>`: plays title → deal → moves → drag → auto-finish → win → menu in headless
  Chromium and saves screenshots.
- `tools/make-icon.js`: draws the launcher icons into `android/app/src/main/res`.

## How it plays

### Difficulties
Every deal in the first four is **proven winnable** before you see it: random shuffles go to a solver, and only
one it can win is dealt (the "SUMMONING A WINNABLE DEAL" screen). The tests replay every solver solution through
the real rules to make sure "winnable" is true.

| Mode | Draw | Passes through the stock | Deal |
|---|---|---|---|
| Snowflake | 1 | unlimited | winnable |
| Reindeer | 1 | 3 | winnable |
| Nutcracker | 3 | unlimited | winnable |
| Blizzard | 3 | 3 | winnable |
| Krampus | 1 | unlimited | pure random shuffle (`crypto`), may be unwinnable |

If the solver can't find a winnable deal within `CFG.dealTimeBudget` (12 s, very unlikely), the game deals the
last shuffle and says **UNVERIFIED DEAL**.

**How hard each mode deals** (`stack` and `pickHardest` in `DIFFS`): Snowflake and Reindeer deals are **stacked in your
favour** by tilting the shuffle so low cards land in easy spots (face-up column tops and the first stock cards) and
kings land deep (`stackedOrder`, strength 0.6 and 0.3). Nutcracker and Blizzard are the real challenges: the dealer finds
several winnable deals (2 and 3) and hands out the one the solver had to work hardest on, and Blizzard's shuffle leans
slightly against you (−0.12). It stops looking after `CFG.dealPickBudget` (3 s) once it has one winnable deal.
`node tools/test/difficulty-check.js 40` measures it (aces dealt somewhere easy, and the win rate of a simple player
that just follows the HINT button):

| Mode | Easy aces | Hint-bot wins (before → now) |
|---|---|---|
| Snowflake | 3.7 / 4 | 25% → 80% |
| Reindeer | 2.2 / 4 | 20% → 63% |
| Nutcracker | 1.2 / 4 | 3% → 3% (deals need ~2.5× more solver effort) |
| Blizzard | 0.9 / 4 | 3% → 0% |

### Controls
- Tap a card to send it to the best spot (foundation first, then a column). Drag cards to choose yourself.
- Tap the stock to turn cards; tap the empty stock to recycle (if passes are left).
- Undo any time (costs style). When every card is face up and the stock is empty, the game finishes by itself
  ("CURTAIN CALL!").

### Hint
The **HINT • −1 RANK** button sits under the tableau. It's harsh on purpose: your style meter drops a full rank
(to the bottom of the rank below; at D it empties) and your combo breaks, with a red **−1 RANK** slam ("A → B"),
a buzz and a shake. Then it shows a good move for 4 seconds, or until you move: the cards pulse gold, a dashed arrow
curves to their target and the target glows. If turning the deck is the only option, the deck glows ("TURN THE
DECK"). `Klondike.hint()` picks, in order: a foundation play that also turns a card over, moves that turn
face-down cards up (deepest pile first), other foundation plays, waste plays, moves that free a card for a
foundation, then the deck. Key: `H`.

### Dead end (losing)
After every move the game checks whether any **progress** is still possible (`Klondike.hasProgressMove`): a card to
a foundation, turning a face-down card up, freeing a card that can then go up, emptying a column while a king waits,
or any card the stock can still deal you that has somewhere to go (it walks the stock in the real draw-1 / draw-3
order with the passes you have left). Moving a run back and forth between columns doesn't count. With no progress
left you get **DEAD END**: the music drops, a sliding distorted chord and a heavy hit, a long buzz, screen shake,
the table goes dark red, ash falls, and the banner slams in and cracks the glass. A panel shows your cards up
(x / 52, with a bar) and moves, then **the score you walk away with**: card points, no clear bonus, minus time × 5,
counting down to a **FINAL SCORE** (red when negative). It offers **UNDO** (step back and try another line, no loss),
**RETRY DEAL** (the same cards again), **NEW DEAL** or **MENU**. Leaving any way but UNDO counts as a loss and
breaks your win streak.

### Style meter (D → C → B → A → S → SS → SSS)
- Points for real progress only: a card to a foundation **34**, a play from the waste **12**, turning a face-down
  card up **+24**. Moving runs between columns earns nothing (no farming).
- Combo: good moves within 3 s of each other multiply points (+15% per step, up to +150%), with rising notes.
- The meter drains after 1.5 s of idling, faster at high ranks. Undo −60, an illegal drop −8, taking a card off a
  foundation −30.
- Rank thresholds: 60 / 140 / 240 / 360 / 500 / 660 points.

### Score
Points are earned per card and multiplied by your style rank **right after the move** (so ranking up pays at once):
**D ×1, C ×2, B ×4, A ×8, S ×16, SS ×32, SSS ×64** (`StyleMeter.mult`).
- each card moved onto a column: **1** point (from the waste or another column; a run counts every card in it)
- each card put up on a foundation: **10** points
- **each card scores each kind only once** (`creditCol` / `creditFound` in the game state), so moving cards up and
  down or back and forth can't farm points. The score lives in the game state, so **undo takes points back**.
- the auto finish ("CURTAIN CALL!") can raise the style meter **one rank at most** (`StyleMeter.maxRank`)
- winning adds the **difficulty bonus**: Snowflake 1,000 · Reindeer 2,500 · Nutcracker 5,000 · Blizzard 10,000 · Krampus 7,500
- then **time in seconds × 5** comes off. The final score **can be negative**.
Numbers live in `CFG` (`scoreColumn`, `scoreFoundation`, `scoreTimePenalty`) and `DIFFS[].bonus`.
The **score counter** sits top centre: a gold SCORE plate whose number rolls up to the real score, pulses and glows
in your rank colour when points land, with a ×multiplier badge in your rank colour on its corner. Time and moves
sit on a slim line under MENU / UNDO; the style bar and rank name sit under the rank letter on the right. Bigger
plays pop "+640 ×64" on the card.
The results card shows the breakdown line by line (card points, bonus, time), then the **FINAL SCORE** counts up
and pops; the unlock reveal waits until it has landed.

### Scoreboard (Nice List)
One **top 10 across every difficulty**, kept on the phone (`SAVE.board`, `recordScore` / `removeScore` in
`game.js`). Open it with **THE NICE LIST ▸** under the deal button on the title. Each row: place (gold / silver /
bronze plates for the top 3), grade, difficulty, time, date and score (red when negative). Rows slide in one by one;
the newest run is outlined and tagged NEW.
- **Wins** go on with their grade (D … SSS). The results card says **NEW HIGH SCORE!** or **#N IN THE HALL OF
  INFAMY** once the final score has counted up.
- **Dead ends** go on too, with a deliberately ugly **F**: plain font, sickly swamp green, crooked and dripping, on a
  murky plate, marked DEAD END. The DEAD END panel says "#N IN THE THE NICE LIST ... WITH AN F" if it made it.
  If you **UNDO** out of the dead end, the run is taken back off the board (you're still playing).
- Ties: the older run stays ahead.
- **Claiming your spot:** when a run makes the board, the way out is **ENTER YOUR NAME ▸** (on the win card once the
  score has counted; on a qualifying DEAD END it replaces RETRY / NEW DEAL / MENU, and UNDO still takes it back).
  The **CLAIM YOUR SPOT** screen shows your grade and score and three arcade letter slots (A–Z, 0–9) with ▲ / ▼, or
  swipe a letter up and down (keyboard: type, arrows, Enter). It starts from your last initials (`SAVE.lastName`).
  **CARVE IT IN** opens the Nice List for **the drop**: the board shows as it was, a gap opens where you land,
  your row falls in from the top (big and tilted) and slams into place with a flash, shake, sparks and a boom;
  #1 also gets a **NEW HIGH SCORE!** banner slam. Then **NEW DEAL / (RETRY DEAL after a dead end) / MENU**.
  Each row shows the initials, with the difficulty beside them.

### The win
White flash, screen shake, shockwave rings, a slammed **VICTORY** banner with a random shout, a distorted
power-chord riff with drums and crash, a vibration pattern, fireworks, all 52 cards bouncing off the foundations
leaving trails, then the results card: grade, time, moves, style score, best time ("NEW BEST TIME!") and streak.

**Grade** = peak style rank, +2 under 2:30 or +1 under 5:00, −1 over 12:00, +1 on Nutcracker/Blizzard (max SSS).

### Music
Christmas tracks, synthesized live. Six are arrangements of traditional carols (public domain); three are original
tunes. Music and sound effects have separate switches on the title screen (**MUSIC ON/OFF**, **SFX ON/OFF**); the
title shows what's playing. Music starts on the first tap (browsers only allow sound after a tap), pauses when the
app goes to the background, and drops low under the victory riff.

| Track | Style | Unlock |
|---|---|---|
| **Jingle Bells** | Sleigh-bell rock'n'roll, G major, 160 BPM: boogie bass, guitar chops, verse on twangy guitar, chorus on brass + glockenspiel (51 s) | default |
| **Deck the Halls** | Synthwave, F major, 116 BPM: pulsing bass, glassy arpeggio, choir pad; tune on glockenspiel, then synth lead (74 s) | win |
| **God Rest Ye Merry** | Heavy rock, E minor, 150 BPM: church bells and choir intro, power chords, screaming synth lead, riff breaks, bells on the last round (70 s) | win |
| **Joy to the World** | Big-band swing, D major, 140 BPM: ride cymbal, walking bass, piano comping, brass section, then glockenspiel over a choir (75 s) | win |
| **We Wish You a Merry Christmas** | Jazz waltz (3/4), G major: brushes, bass on the one, piano on two and three, sax, then glockenspiel (41 s) | win |
| **Good King Wenceslas** | Ska, G major, 160 BPM: organ and guitar skanks on the off-beat, bouncing bass, brass, glockenspiel (60 s) | win |
| **Snowfall Serenade** (original) | Lo-fi hip-hop, C major, 78 BPM: dusty electric piano, sub bass, vinyl crackle, soft sleigh bells, celesta melody (62 s) | win |
| **Tinsel & Chrome** (original) | Nu-disco, C major, 120 BPM: four on the floor, octave bass, claps, sleigh bells, choir pad, brass hook, glockenspiel sparkle (40 s) | win |
| **North Star Cathedral** (original) | Epic, D minor, 92 BPM: choir, tubular bells and celesta build into half-time drums, heavy guitars and a soaring lead (52 s) | win |

Instruments in `music.js`: everything from Hellfire Klondike (distorted guitar, synth lead / sax / whistle / melodica,
arpeggio, pad, electric piano, twang guitar, four bass types, five drum kits, ride, clap, crash, swing, vinyl crackle)
plus the Christmas ones: **sleigh bells** (made once into a sound clip and replayed, cheap on phones),
**glockenspiel / celesta**, **tubular church bells**, a **choir** (as a pad or a lead), a **brass section** and a
**ska organ**. Songs can be in waltz time (`steps: 12`). Tunes are written with `mel('note:length ...')` and chords
with `prog('0 5 2d7 9m|7')`. `node tools/test/render-music.js <folder>` renders each song: all peak under 1.0 with
RMS 0.15-0.19, and each costs about the same CPU as Hellfire's music.

**Record Vault** (tap the record tag at the top left of the title): a turntable with the current record spinning
and a tonearm, and a row of record sleeves underneath (each with its own cover art). Swipe, tap the side sleeves or
use the arrows to browse; landing on a record you own swaps it onto the platter (arm lifts, old record slides off,
new one slides on, needle drops with a crackle) and plays it as a preview. **SPIN IT** keeps it as your track;
**BACK** without picking returns to your track. Locked records show as padlocked "???" sleeves.

### Unlocks
You start with the **Crimson Coat** deck, **Jingle Bells** and the **Christmas Eve** table. **Every win unlocks
something new, "random but fair"**: wins take turns between types (`CFG.unlockTypes`: a track, then a deck, then
a table, then a track...) and pick a
**random** locked item of that type from `CFG.unlockPool`. When a type runs out, the others keep going. The title
shows what kind of thing the next win brings ("NEXT WIN UNLOCKS: ♪ A NEW TRACK" / "♠ A NEW DECK" /
"◆ A NEW TABLE"), but not which.
The unlock is saved the moment you win, then revealed after the results slide in: the screen darkens, light rays
spin, the new deck flies up spinning (padlock side / deck side) and lands with a burst, a flash and a bell chord,
under a slammed **NEW CARD BACK!** banner. **EQUIP** switches to it, **KEEP CURRENT** doesn't; either way the
results buttons appear after. A new track gets the same reveal with its record sleeve, the record slides out
spinning and the track starts playing (**PLAY IT** keeps it, **KEEP CURRENT** goes back to your track).
A new table flies in framed like a gilded painting (**EQUIP** / **KEEP CURRENT**).
Saved in `SAVE.unlocks` (keys like `back:2`, `track:tide`, `table:neon`) and `SAVE.lastUnlockType`.

### Tables (backgrounds)
The whole game sits on your table, title screen included. Each is painted once in code (`TABLES` in `art.js`) and
sets the colour of the falling snow. Pick on the title: the deck picker has **DECK | TABLE** tabs, and
choosing a table changes the room straight away.

| Table | Look | Particles | Unlock |
|---|---|---|---|
| **Christmas Eve** | deep pine green with a faint gold snow crystal, stars, and pines along the bottom | white snow, gold glow | default |
| **Black Marble** | polished black stone, smoky and fine gold veins, gold edge line | gold dust | win |
| **Fireside** (still the Hellfire look: next step) | charcoal with glowing cracks and hot spots | red-orange embers | win |
| **Cathedral Glass** | dark stained-glass panes with lead lines and a rose window | pale dust motes | win |
| **Neon Blizzard** | synthwave sun and grid, glowing cyan and pink tubes round the edge | pink / cyan sparks | win |

### Card backs
Crimson Coat, Obsidian Edge, Yule Fire, Gilded Star, Neon Reindeer (names only so far: Christmas art is the next step). Pick from the decks you own on the title
screen; locked ones show as padlocks, with "N / 5 DECKS" underneath.

### Stats
Per difficulty: wins / played, best time, win streak (a game abandoned after a move breaks the streak).

## Fonts
New Rocker, Cinzel, Oswald: SIL Open Font License, bundled in `www/fonts` (licences included).

## Roadmap (agreed with the owner, built one step at a time)

Hellfire Klondike's roadmap (music, unlocks, record vault, tables, hint, scoring, scoreboard) came with the copy.
The Christmas version:

1. ~~Copy the game as Jingle Klondike, Christmas music (9 tracks), Christmas colours, falling snow, title, Christmas
   Eve table, record sleeves, Christmas names (difficulties, Nice List, style rank MIRACULOUS)~~ (done)
2. ~~More reindeer and no pentagrams: the dealing screen spins a holly wreath with a red bow; Santa's sleigh and four
   galloping reindeer fly across the sky (every 10-20 s on the title and record screens, softly behind the title;
   at the start of every deal and every win); a frosty herd grazes among the pines on the Christmas Eve table; the
   Gilded Star card back has a real star~~ (done)
3. Christmas card backs and the other four tables
4. The win celebration and sound effects (sleigh bells, chimes), Christmas results panel
5. Launcher icon, then the APK (when the owner is happy)
