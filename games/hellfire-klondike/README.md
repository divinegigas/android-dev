# Hellfire Klondike

Klondike solitaire with a gothic rock style: crimson and gold, drifting embers, a combo-driven style rank, and a
win that goes off like a rock show. Everything (cards, card backs, icons, sounds, the victory riff) is drawn or
synthesized in code.

- **Web playtest link:** https://claude.ai/artifact/SiWMpPwTS7kwLQxeuibr6T (publish `artifact.html` with `files` mapping `game.js`, `audio.js`, `art.js` from `www/`; read it first in a new session, then publish with its `url`)
- **Phone app:** GitHub → Releases → **Hellfire Klondike (latest build)** → `hellfire-klondike.apk`
- App id `com.divinegigas.hellfire`, save key `hellfire.v1`.

## Try it on a computer
Open `www/index.html` in a browser. Click/tap and drag the cards. Keys: `Space` turns the stock, `Z` undoes,
`Esc` goes back to the menu.

**Wide screens (PC, tablet on its side):** when the window is wider than the phone shape, the cards are sized by
the window's height instead of its width, and the table sits centred with the HUD lined up to its edges. The
results and dead end panels become a phone-width panel in the middle. On a phone nothing changes (the width limit
always wins there). Numbers in `art.js`: `WIDE_FAN` (1.7 card heights kept free for the tableau fan),
`WIDE_GAP` (gap between columns, 0.16 of a card width), `PANEL_W` (panel width, 480 units).

## Files
- `www/game.js`: the rules (`Klondike`), the deal solver (`Solver`), the dealer, the style meter, saves.
  The **`CFG`** block at the top holds the numbers to tweak.
- `www/art.js`: everything you see: card faces and the 5 card backs, title screen, dealing screen, table, HUD,
  drag and drop, effects, the victory show, the main loop. Test hook: `window.HELLFIRE`.
- `www/audio.js`: every sound effect, synthesized (card flips, combo plucks, rank-up whoosh, fireworks, the victory riff).
- `www/music.js`: background music. Songs are written as 16-step patterns (`SONGS`) for drums, distorted guitar,
  bass, synth lead and arpeggio, and played by a live Web Audio synth (`SongPlayer`).
- `tools/test/render-music.js <folder> [seconds] [songId]`: renders songs offline to `.wav` and prints peak / RMS
  loudness. Keep peak under 1.0 and RMS near 0.17 so music sits under the sound effects.
- `tools/test/rules-test.js`: rules + solver tests (run with Node).
- `tools/test/board-smoke.js <folder>`: the Hall of Infamy (empty and full) and a dead end going on and off the board.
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
| Rookie | 1 | unlimited | winnable |
| Hunter | 1 | 3 | winnable |
| Legend | 3 | unlimited | winnable |
| Inferno | 3 | 3 | winnable |
| True Chaos | 1 | unlimited | pure random shuffle (`crypto`), may be unwinnable |

If the solver can't find a winnable deal within `CFG.dealTimeBudget` (12 s, very unlikely), the game deals the
last shuffle and says **UNVERIFIED DEAL**.

**How hard each mode deals** (`stack` and `pickHardest` in `DIFFS`): Rookie and Hunter deals are **stacked in your
favour** by tilting the shuffle so low cards land in easy spots (face-up column tops and the first stock cards) and
kings land deep (`stackedOrder`, strength 0.6 and 0.3). Legend and Inferno are the real challenges: the dealer finds
several winnable deals (2 and 3) and hands out the one the solver had to work hardest on, and Inferno's shuffle leans
slightly against you (−0.12). It stops looking after `CFG.dealPickBudget` (3 s) once it has one winnable deal.
`node tools/test/difficulty-check.js 40` measures it (aces dealt somewhere easy, and the win rate of a simple player
that just follows the HINT button):

| Mode | Easy aces | Hint-bot wins (before → now) |
|---|---|---|
| Rookie | 3.7 / 4 | 25% → 80% |
| Hunter | 2.2 / 4 | 20% → 63% |
| Legend | 1.2 / 4 | 3% → 3% (deals need ~2.5× more solver effort) |
| Inferno | 0.9 / 4 | 3% → 0% |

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
- winning adds the **difficulty bonus**: Rookie 1,000 · Hunter 2,500 · Legend 5,000 · Inferno 10,000 · True Chaos 7,500
- then **time in seconds × 5** comes off. The final score **can be negative**.
Numbers live in `CFG` (`scoreColumn`, `scoreFoundation`, `scoreTimePenalty`) and `DIFFS[].bonus`.
The **score counter** sits top centre: a gold SCORE plate whose number rolls up to the real score, pulses and glows
in your rank colour when points land, with a ×multiplier badge in your rank colour on its corner. Time and moves
sit on a slim line under MENU / UNDO; the style bar and rank name sit under the rank letter on the right. Bigger
plays pop "+640 ×64" on the card.
The results card shows the breakdown line by line (card points, bonus, time), then the **FINAL SCORE** counts up
and pops; the unlock reveal waits until it has landed.

### Scoreboard (Hall of Infamy)
One **top 10 across every difficulty**, kept on the phone (`SAVE.board`, `recordScore` / `removeScore` in
`game.js`). Open it with **HALL OF INFAMY ▸** under the deal button on the title. Each row: place (gold / silver /
bronze plates for the top 3), grade, difficulty, time, date and score (red when negative). Rows slide in one by one;
the newest run is outlined and tagged NEW.
- **Wins** go on with their grade (D … SSS). The results card says **NEW HIGH SCORE!** or **#N IN THE HALL OF
  INFAMY** once the final score has counted up.
- **Dead ends** go on too, with a deliberately ugly **F**: plain font, sickly swamp green, crooked and dripping, on a
  murky plate, marked DEAD END. The DEAD END panel says "#N IN THE HALL OF INFAMY ... WITH AN F" if it made it.
  If you **UNDO** out of the dead end, the run is taken back off the board (you're still playing).
- Ties: the older run stays ahead.
- **Claiming your spot:** when a run makes the board, the way out is **ENTER YOUR NAME ▸** (on the win card once the
  score has counted; on a qualifying DEAD END it replaces RETRY / NEW DEAL / MENU, and UNDO still takes it back).
  The **CLAIM YOUR SPOT** screen shows your grade and score and three arcade letter slots (A–Z, 0–9) with ▲ / ▼, or
  swipe a letter up and down (keyboard: type, arrows, Enter). It starts from your last initials (`SAVE.lastName`).
  **CARVE IT IN** opens the Hall of Infamy for **the drop**: the board shows as it was, a gap opens where you land,
  your row falls in from the top (big and tilted) and slams into place with a flash, shake, sparks and a boom;
  #1 also gets a **NEW HIGH SCORE!** banner slam. Then **NEW DEAL / (RETRY DEAL after a dead end) / MENU**.
  Each row shows the initials, with the difficulty beside them.

### The win
White flash, screen shake, shockwave rings, a slammed **VICTORY** banner with a random shout, a distorted
power-chord riff with drums and crash, a vibration pattern, fireworks, all 52 cards bouncing off the foundations
leaving trails, then the results card: grade, time, moves, style score, best time ("NEW BEST TIME!") and streak.

**Grade** = peak style rank, +2 under 2:30 or +1 under 5:00, −1 over 12:00, +1 on Legend/Inferno (max SSS).

### Music
Original tracks, synthesized live. Music and sound effects have separate switches on the title screen
(**MUSIC ON/OFF**, **SFX ON/OFF**); the title shows what's playing. Music starts on the first tap (browsers
only allow sound after a tap), pauses when the app goes to the background, and drops low under the victory riff.

| Track | Style | Unlock |
|---|---|---|
| **Blood & Chrome** | Heavy rock, E minor, 150 BPM: arpeggio intro, chugging guitar riff, big chorus with a synth lead, half-time bridge (38 s loop) | default |
| **Neon Requiem** | Industrial electro, A minor, 128 BPM: four-on-the-floor, pulsing octave bass, glassy arpeggio, guitar stabs, synth lead (30 s) | win |
| **Sinner's Gallop** | Galloping metal, D minor, 176 BPM: double-kick gallop riff, racing lead over open chords (25 s) | win |
| **Cathedral of Ash** | Gothic doom, C# minor, 92 BPM: bell arpeggio, organ-like pad, crushing chords sliding down in half steps, mournful lead (31 s) | win |
| **Crown of Smoke** | Hip-hop, D minor, 88 BPM, swung 16ths: boom-bap drums with a clap, deep sub bass, dusty electric piano, whistle hook, vinyl crackle (27 s) | win |
| **Brimstone Tide** | Reggae, G minor, 76 BPM: one-drop drums with a rim click, offbeat guitar skank, organ bubble, round walking bass, melodica tune (32 s) | win |
| **Devil's Crossroads** | Country, G major, 116 BPM: train beat on brushes, boom-chick bass and strum, twangy lead licks that bend into the notes (21 s) | win |
| **Hellbilly Highway** | Country metal, E minor, 168 BPM: distorted chicken-pickin' chug, train-beat snare, screaming twang lead (14 s) | win |
| **Velvet Inferno** | Jazz, C minor, 132 BPM, swung 8ths: ride cymbal, brushes, walking upright bass, electric piano comping, smoky sax (18 s) | win |

Instruments in `music.js`: distorted guitar, synth lead (or sax / whistle / melodica), arpeggio, pad, electric piano
chords, clean twang guitar (chords and bending lead), bass (saw / sub / round / upright), drums with five kits
(rock, boom-bap, reggae rim, country brushes, jazz brushes) plus ride, clap and crash, swing timing and vinyl crackle.

**Record Vault** (tap the record tag at the top left of the title): a turntable with the current record spinning
and a tonearm, and a row of record sleeves underneath (each with its own cover art). Swipe, tap the side sleeves or
use the arrows to browse; landing on a record you own swaps it onto the platter (arm lifts, old record slides off,
new one slides on, needle drops with a crackle) and plays it as a preview. **SPIN IT** keeps it as your track;
**BACK** without picking returns to your track. Locked records show as padlocked "???" sleeves.

### Unlocks
You start with the **Crimson Coat** deck, **Blood & Chrome** and the **Hellfire Altar** table. **Every win unlocks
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
sets the colour of the drifting particles. Pick on the title: the deck picker has **DECK | TABLE** tabs, and
choosing a table changes the room straight away.

| Table | Look | Particles | Unlock |
|---|---|---|---|
| **Hellfire Altar** | dark crimson with a faint pentagram sigil | orange embers | default |
| **Black Marble** | polished black stone, smoky and fine gold veins, gold edge line | gold dust | win |
| **Ember Pit** | charcoal with glowing cracks and hot spots | red-orange embers | win |
| **Cathedral Glass** | dark stained-glass panes with lead lines and a rose window | pale dust motes | win |
| **Neon Inferno** | synthwave sun and grid, glowing cyan and pink tubes round the edge | pink / cyan sparks | win |

### Card backs
Crimson Coat, Obsidian Edge (sword), Hellfire, Gilded Sin, Neon Demon. Pick from the decks you own on the title
screen; locked ones show as padlocks, with "N / 5 DECKS" underneath.

### Stats
Per difficulty: wins / played, best time, win streak (a game abandoned after a move breaks the streak).

## Fonts
New Rocker, Cinzel, Oswald: SIL Open Font License, bundled in `www/fonts` (licences included).

## Roadmap (agreed with the owner, built one step at a time)

1. ~~Background music + MUSIC / SFX switches~~ (done)
2. ~~Unlocks: one deck to start, every win unlocks the next with a reveal~~ (done)
3. ~~Record-picker music screen + more tracks to unlock~~ (done)
4. ~~Random-but-fair unlocks + one track per genre: hip-hop, reggae, country, country metal, jazz~~ (done)
5. ~~Table backgrounds to unlock (+ the DEAD END fail state)~~ (done)
6. ~~**Hint button**: shows a good move. Harsh: the style meter drops a full rung and the combo breaks.~~ (done)
7. ~~**Scoring** (replaces the current STYLE total).~~ (done) Built to give skilled, fast players huge numbers:
   - each card moved onto a column: **1** point (from the waste or another column; a run counts every card in it)
   - each card put up on a foundation: **10** points
   - every rung up the style meter **doubles** the points: D ×1, C ×2, B ×4, A ×8, S ×16, SS ×32, SSS ×64.
     Playing fast keeps the meter high; illegal drops cost style, so sloppy fast play doesn't pay.
   - auto-complete can raise the style meter by **one rung at most**
   - winning adds a set **difficulty bonus** (proposed: Rookie 1,000 · Hunter 2,500 · Legend 5,000 ·
     Inferno 10,000 · True Chaos 7,500, to tune after playtests)
   - at the end, **time in seconds × 5** is taken off. The final score **can go negative**.
8. ~~**Scoreboard**~~ (done, dead ends included with an F): one top 10 across all difficulties (difficulty is part of the score through its bonus), kept on
   the phone: score, grade, difficulty, time, date.

## PC version (desktop app), agreed plan
1. ~~**Landscape table layout**: cards fit any window shape, table centred, phone unchanged~~ (done)
2. Menus and big moments in landscape (title, Record Vault, Hall of Infamy, name entry, unlock reveal)
3. Mouse and keyboard polish (hover glow, double-click to foundation, F11 fullscreen, N new deal)
4. Desktop app wrapper (Electron) loading the same `www/` files
5. GitHub workflow that builds the `.AppImage` (and maybe a Windows `.exe`) into Releases
