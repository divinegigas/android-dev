# Extreme Pinball Carnage

A portrait pinball game for Android with campy horror and action tables. The owner's design doc (Dec 20, 2026) sets
the four tables (Graveyard, Downtown, Demonic Invasion, Invasion) and the build order. After playtesting, the
Graveyard became one tall connected table with three zones stacked on it, monsters that fight back, timed missions,
ranks, souls to spend on upgrades, and nudging with a tilt. Inspired by the feel of modern video pinball and roguelite pinball, with
all-original design, names and art.

- **Web playtest link:** https://claude.ai/artifact/8XHKVDjJCcVbz7mC9rErZr (publish `artifact.html` as `index.html`
  with `physics.js`, `table-graveyard.js`, `game.js`, `audio.js`, `art.js` from `www/` and every file in
  `www/art/graveyard/` as `art/graveyard/...`; read it first in a new session, then republish to the same artifact
  so the link stays the same)
- **Phone app:** not yet. The first APK is stage 2 of the build order.

## How the Graveyard plays

**Round 14 (Dec 21): a fresh table built on the owner's three painted panels.** Panel 1 is the Crypt (bottom),
panel 2 the Chapel (middle), panel 3 the Bell Tower (top). Every wall, slope, lane and arch follows a rail painted on
the panels, so the ball goes where the paint says it can. The earlier layouts (rounds 1 to 13) are on the branch
`claude/pinball-physics-sandbox`. The table is still one tall playfield (540 x 2880 units) with three zones, each
with its own flippers, and the view follows the ball. Get past a zone's flippers and the ball drains down the middle
into the zone below; only the Crypt can lose the ball.

| Zone | Goal | Also there |
|---|---|---|
| **The Bell Tower** (top, panel 3) | Slay the Bell Lich, who floats in front of the rose window | 3 bell bumpers, 2 tombstones, 2 wall bumpers, bats, and the orbit between the two arches: it runs up the left lane, round the top (R, I and P on the way: all three multiply the ball's points) and back down the right side through a spinning gate. It only runs one way: a one-way gate turns back a shot up the right side. A ball falling back down the left lane is turned out over the dirt and drains into the Chapel |
| **The Chapel** (middle, panel 2) | Close all 3 eyes (on the left wall) to light the bell rope | The launch comes up the shooter lane, over the painted arch and into the H-E-X top lanes, then down onto 3 candle bumpers. The witch, bats, a walking zombie, 2 wall bumpers, the Tower Stairs up the middle, and the gap in the left lane wall: with the bell rope lit, a shot into the gap (or a ball fired up from the Crypt's Bone Cannon) rings it and is thrown up the lane, round the Tower's orbit. Dark, a ball through the gap drops down the lane, and the Bone Cannon fires it straight back up and out of the gap |
| **The Crypt** (bottom, panel 1) | Knock down the 3 zombies on the right wall: the zombie jackpot | 3 cauldron pop bumpers (upper right), G-R-A-V-E rollovers along the spiked walls, the mission hole (left), 2 wall bumpers, walking zombies, bats, the Chapel Stairs up the middle, and the Bone Cannon at the top of the left lane, which fires a ball up into the Chapel |

- **Launch:** the shooter lane runs up the right side of the Crypt and the Chapel; the painted arch at its top turns
  the ball over into the Chapel's top lanes. Every pull, soft to full, makes it. A sloped one-way gate at the top of
  the lane stops balls falling back down it.
- **The stairs:** a shot up the middle of the Crypt or the Chapel climbs the stairs. A scoop part way up the middle
  (and a cannon in the channel at the very top) catches the ball and fires it up through the drain of the zone above,
  past that zone's flippers (the ball rides up on ramp layer 3, so it passes over them), and it comes out above the
  flippers: the Chapel Stairs throw it into the Chapel's candles, the Tower Stairs at the Bell Lich. 2,500 points
  (two inside 5 seconds pay the 5,000 combo).
- **Where the panels meet:** each zone's drain sits about 27 units left of the channel at the top of the zone below,
  so the last stretch of the Chapel's and the Tower's drain walls leans over to meet it, in the walls and in the
  pictures (`tools/fit-panels.py` bends those few rows of paint).
- **Flippers:** each sits at the end of its painted inlane guide. The Chapel's are shorter (its painted inlanes leave
  less room) and swing faster, so every flipper hits the ball equally hard (`flipperRefLength` in `CFG`).
- **Slingshots** sit against the inner inlane rails in every zone (not painted on the panels).
- **Extra flippers (round 15):** each level has a third flipper on a side wall, worked by the same side of the screen:
  the Crypt's on the right wall under the zombies (it shoots up the left side at the Bone Cannon), the Chapel's on the
  left wall under the eyes (it shoots the eyes and up the middle), the Tower's on the left wall (it shoots at the
  Bell Lich). Round 15 also added 2 bumpers and 3 monsters to every zone, and 5 different wet splats (picked at
  random, with drips as the gore lands) every time a monster dies.
- **Outlanes and nudging:** the Crypt's outlane rails let a ball through one way only, toward the inlane. While a ball
  falls down an outlane, pressing TILT at the right moment (about a fifth of a second) bounces it over the rail into
  the inlane and down onto its flipper. The first 8 seconds of each ball have a ball save.
- **Tilt:** the TILT button bumps the table, pushing the ball toward the middle and up. 3 bumps inside 10 seconds gives a DANGER warning; a 4th tilts the table: flippers dead and no points
  until the ball drains, and no ball save. The next ball starts clean.
- **Spinning gates:** the Bone Cannon lane, the gap in the Chapel's lane wall, the Tower's orbit. Each spin scores.
  Lit G-R-A-V-E and H-E-X letters stay lit from ball to ball until the set is complete.
- **Monsters:** bats (1 hit), walking zombies (2 hits), the witch (2 hits) and the Bell Lich (8 hits, then 4 more
  each time it comes back). A soft touch just bumps them. Killed monsters come back after a few seconds.
- **Missions:** shoot the Crypt's mission hole to start the next timed mission (Brew the Potion, Bat Swarm, Stair Rush, Raise
  the Dead, Ghoul Grinder, Storm the Tower, Witch Hunt, Eyes of the Dead, Slay the Lich). Every 2 missions, and
  every Lich kill, raise your rank: Trespasser, Lantern Bearer, Gravedigger, Ghoul Hunter, Hex Breaker, Undertaker,
  Necromancer, Lich Lord, Lord of the Grave.
- **Souls and upgrades:** monsters, targets and missions give souls. After each lost ball you can spend them on one
  of 3 upgrades: Bone Flippers, Grave Ward (20 s ball save), Kickback (saves the left outlane once a ball), Soul
  Surge, Heavy Hex (double damage), Bloody Bumpers. Upgrades last for the rest of the game.
- **Changing the layout:** `python3 tools/build-table.py` writes `www/table-graveyard.js` (edit the numbers in the
  script, not the table file). `python3 tools/fit-panels.py <bottom> <middle> <top>` turns the three panel pictures
  into the zone backgrounds.

## Controls

| Touch | Keyboard | Does |
|---|---|---|
| Hold the left half of the screen | Z, Left arrow, Left Shift | Every left flipper up (one in each zone) |
| Hold the right half | M, Right arrow, Right Shift | Every right flipper up |
| Tap the TILT button on the apron (bottom middle) | T, Up arrow or B | Bump the table: the ball goes toward the middle and up |
| | X / N | Bump the ball right / left |
| Ball waiting in the shooter lane: finger on the right half, pull down, let go | Hold Space (or Down) and let go | Launch; the further the pull, the harder |
| Tap an upgrade card | 1, 2, 3; Space keeps your souls | Buy an upgrade between balls |
| Pause button (top corner) | P or Esc | Pause menu: resume, sound, buzz, new game |

The bump strength, cooldown and tilt counts are in `CFG` in `game.js`; the button's place is `TILT_BTN` in `art.js`.

## Art: one PNG per thing

Every picture is its own PNG in `www/art/graveyard/`, so each can be exported and swapped on its own: the three zone
backgrounds (the owner's painted panels, Dec 21; their drains and channels must keep lining up where they meet), the TILT button, the Bone Cannon, flippers, slingshots, cauldrons, candles,
bells, zombie targets, eyes, the mission hole, the bell rope hole,
tombstones, bats, walking zombies, the witch, the Lich, the burst when a monster dies, souls, the ball, the plunger,
wall eyeballs, crows, gargoyles, lanterns, the grave with the zombie arm, and the menus. Frames of an animation sit side by side.
`ART-LIST.md` in that folder lists every file with its pixel size, frame count and what each frame is;
`sprites.js` has the same list for the game (sizes on the table, anchor points, animation speed).
Replace a PNG with one of the same pixel size and frame count and the game uses it with no code change.

This replaces the design doc's five fixed sprite sheets, because the owner asked for art that's easy to export and
import one piece at a time.

**Art sheets for an image model:** `NODE_PATH=/opt/node-tools/node_modules node tools/art-sheets.js make [dir]` packs every
PNG into 5 sheets (a fixed grid of equal cells on flat magenta, one frame per cell at its game size, under 2048 px a side)
plus one picture per zone layer, with `SHEETS.md` (which cell is which file) and `sheets.json` (the grid). Redraw a sheet,
keep its layout and file name, then `node tools/art-sheets.js slice <sheet.png> --sheets <dir>/sheets.json` cuts it back
into the game's PNGs (straight into `www/art/graveyard/` unless `--out` says otherwise). The slicer scales a sheet that
comes back at another size, keeps real transparency if the picture has it, and otherwise turns the magenta see-through
with a soft edge and tones down the pink fringe. Soft glows (ball glow, poof, slime) come back with harder edges.

**Finished art:** the owner's first art sheets (Dec 21) replace 36 of the 37 sprites (all but the top score bar).
The cut PNGs live in `art/custom/graveyard/`; `tools/art-sheets.js fit <sheet> --as <sheet name>` cut them, finding each
drawing in its cell and scaling it to the box the old picture filled, so it lines up the same way. The owner's zone
pictures (Dec 21) replace all three floors, all three frames and the Crypt and Chapel ramps:
`tools/art-sheets.js zone <picture> --as bg-crypt.png` scales one to 1080 x 1920 and keys out the magenta (frames and
ramps). They were painted over the game's own zone pictures, so they line up at the same scale; when the Chapel Stairs moved to the
middle (round 12), the Crypt picture's straight ladder was moved onto them and carries on up the Chapel's middle
(the Chapel picture's own leaning bone ladder is left out). The Bell Tower props sheet was cut with
`tools/art-sheets.js cut <sheet> --out art/custom/tower-props` (every drawing as its own PNG); its bells are the Tower's
bell bumpers, and its gargoyles, crows and lanterns are new Tower decor (`gargoyle`, `crow`, `lantern`). The clocks,
gears, pendulum, nooses, portcullis, lifts, arches, candles and flying crows and bats are cut but not placed yet.
A decor entry can pin a frame with a 4th number (the lanterns' colours). Round 13 (from the owner's marked-up screenshots):
the Bone Ramp was taken out of the Crypt's ramps picture, the stairs ladder is drawn on top of the Coffin Ramp, the
painted G-R-A-V-E gravestones were lifted out from under the ramp and the ladder (the rollovers sit on them), and the
Chapel's stone slabs above the flippers were lengthened to reach the flippers. Round 14 (Dec 21) replaced all of those zone pictures, frames and ramps with the owner's three painted panels; the frame and ramp files are gone.

**Critters** (zombies, bats, the witch, the Lich) have a white drop shadow, and burst in blood when killed: a spray of
drops and a splat on the floor that fades after a few seconds. Round 13 added a bat and a zombie to the Crypt and the
Chapel and a bat to the Tower. The flippers painted on the three floors were
cloned over with nearby floor, so only the live flipper sprites show (the Chapel's painted pair sat up and left of the real ones).

`tools/make-placeholder-art.js` draws all the placeholder art
(`NODE_PATH=/opt/node-tools/node_modules node tools/make-placeholder-art.js`), then copies the finished art in
`art/custom/graveyard/` back over its placeholders, so running it again keeps the finished art.

## Files

- `www/physics.js`: the pinball engine (`Phys.World`): walls, posts, bumpers, slingshots, drop targets, standup
  targets, flippers, the plunger, sensors, saucers and moving enemies, on a fixed 480 Hz clock with a speed cap so the
  ball can't pass through anything.
- `www/table-graveyard.js`: the Graveyard layout (the doc's `table.json`): parts shared by every zone, then each
  zone's parts and enemy paths in that zone's own coordinates, with `y0` placing the zone on the tall table. JSON inside a one-line script wrapper, so the game still opens
  straight from a file.
- `www/game.js`: the **`CFG`** block of numbers to tweak (physics, enemies, points, souls, missions, ranks,
  upgrades, nudging and tilt), and the rules: one physics world for the whole table, following the ball between
  zones, jackpots, the bell rope, nudges and tilt, enemies, missions, the shop.
- `www/audio.js`: placeholder sound effects, synthesized in code.
- `www/art.js`: draws the table from the art files, scrolls the view to the ball's zone, touch and keyboard input
  (flippers, plunger, the TILT button), browser
  vibration, the main loop, and the test hook `window.PINBALL`.
- `tools/build-table.py`: writes the table file from the panel measurements (run it after changing a number there).
- `tools/fit-panels.py`: scales the owner's three panels into the zone backgrounds and bends the drain walls where the
  panels meet. (`tools/make-placeholder-art.js` predates the panels: it would bring back the old zone frames and
  decor, so don't rerun it without updating it.)
- `tools/test/rules-test.js`: physics and rules tests (run with Node), including full-speed shots in every zone,
  the outlane save timing, inlane balls never leaking into an outlane, every route up and down the table, and 12
  robot-played games.
- `tools/test/render-smoke.js <folder>`: plays the game without a browser (needs `@napi-rs/canvas`) and saves
  screenshots of the launch, every zone, a ball falling between zones, an outlane save, the tilt warning, the shop,
  game over and pause.
- `tools/test/flow-smoke.js <folder>`: the same in headless Chromium with real multi-touch, where Chromium exists.

## Build order (from the design doc)

1. **Physics sandbox** (this stage, now the connected three-zone Graveyard with its rules pulled forward).
2. Haptics on device: the first APK (Capacitor wrapper, native vibration with strength control).
3. Graveyard rules (mostly done early here): add multiball, end-of-ball bonus, 3-letter high scores.
4. Art: final art replacing the placeholder PNGs.
5. Downtown, then Demonic Invasion, then Invasion.
6. Polish: menus, settings, unlocks, audio, launcher.
