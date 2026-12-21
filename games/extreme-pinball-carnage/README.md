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

One tall table (540 x 2880 units), with three zones stacked on it. Each zone has its own flippers near its bottom,
and the view follows the ball from zone to zone. Get past a higher zone's flippers and the ball falls into the zone
below. The Crypt is the main playfield, laid out like a real table (round 9, from two reference layouts the owner
sent: a fan of crossing shots from each flipper, ramps that return the ball to the inlanes). Its Chapel Stairs (up the middle,
round 12) and the launch take the ball up into the Chapel; the Chapel's bell rope (in its left lane since round 13) takes it up into the Bell Tower.

| Zone | Goal | Also there |
|---|---|---|
| **The Bell Tower** (top) | Slay the Bell Lich (the boss) | 4 bell bumpers, 2 wall bumpers, bats, an orbit round the top with a spinning gate and R.I.P. rollovers that multiply all points for the ball |
| **The Chapel** (middle) | Close all 3 big eyes: lights the bell rope in the left lane, which catches a ball coming up the lane and throws it on up into the Tower | The witch, bats, 5 skull-candle bumpers, 3 wall bumpers, a curving left lane with a spinning gate and the bell rope (dark, its roof turns the ball over the top and back down into the Chapel), a flipper on the right wall above the two red wall bumpers, a curving right lane down past the rail, an upper-right flipper above the rail exit (the launched ball drops past it), the curved rail from the plunger |
| **The Crypt** (bottom, the main playfield) | Knock down the 3 zombies in the Grave Lane: the zombie jackpot | the Coffin Ramp, from right of the middle over the top into the left inlane (the Bone Ramp came out in round 13), two guided lanes up the middle (the Ghoul Lane, with a spinning gate, carries on up the Chapel Stairs through the Bone Cannon into the middle of the Chapel; the Grave Lane has 3 zombies in a row), the right orbit round under the arch and back down the left lane (the left lane only lets balls out: a one-way gate turns back a shot up it), G-R-A-V-E top lanes over 3 cauldron pop bumpers, 2 wall bumpers, the mission hole on the right, walking zombies, bats, the two chutes |

- **Launch:** the shooter lane runs up the right side to the Chapel; a curved rail at its top turns the ball round
  and drops it on the Chapel's candles. Every pull, soft or full, makes it.
- **The Crypt's shots, by where the ball is on the flipper:** from the left flipper, near the pivot to near the tip:
  the Chapel Stairs (Ghoul Lane), the Grave Lane, the Coffin Ramp, the right orbit, the mission hole.
  From the right flipper: the Coffin Ramp, the Grave Lane, the Chapel Stairs (Ghoul Lane), the mission hole. The two side
  
- **Ramps:** raised channels the ball rides over the playfield (and over each other). A good shot pays 2,500; two
  inside 5 seconds pay a 5,000 combo. A weak shot rolls back out of the mouth. In the engine each ramp is a
  `layer`: the ball only touches things on its own layer, and ramp gates move it on and off (see `physics.js`).
- **Loops:** the Crypt's right orbit carries a hard shot up the right side, round under the arch and back down the
  left lane into play; a slower one drops into the G-R-A-V-E lanes and the pops. The Bell Tower's orbit lights R, I and P.
  A flipper that isn't swinging is dead rubber (`flipperRestBounce`), so a held flipper can catch a ball.
- **The Chapel and the Tower** keep their round 7 and 8 layouts for now (curved lanes, wall bumpers, the upper
  right flipper by the rail exit); balls dropping out of the Chapel fall through a one-way gap at the top of the
  Crypt's arch.
- **Spinning gates** (Chapel left lane, Tower orbit): each spin scores. Lit G-R-A-V-E letters stay lit from
  ball to ball until the set is complete.
- **Chutes and nudging:** the Crypt's outlanes curve into chutes under the flippers. While a ball is falling down
  one, pressing TILT at the right moment (about a fifth of a second) bounces it out of the chute into the inlane;
  hold that side's flipper up and it catches the ball. Only the Crypt can lose the ball. The first 8
  seconds of each ball have a ball save.
- **Tilt:** the TILT button bumps the table, pushing the ball toward the middle and up. 3 bumps inside 10 seconds gives a DANGER warning; a 4th tilts the table: flippers dead and no points
  until the ball drains, and no ball save. The next ball starts clean.
- **Monsters:** bats (1 hit), walking zombies (2 hits), the witch (2 hits) and the Bell Lich (8 hits, then 4 more
  each time it comes back). A soft touch just bumps them. Killed monsters come back after a few seconds.
- **Missions:** shoot the Crypt's mission hole to start the next timed mission (Brew the Potion, Bat Swarm, Ramp Rush, Raise
  the Dead, Ghoul Grinder, Storm the Tower, Witch Hunt, Eyes of the Dead, Slay the Lich). Every 2 missions, and
  every Lich kill, raise your rank: Trespasser, Lantern Bearer, Gravedigger, Ghoul Hunter, Hex Breaker, Undertaker,
  Necromancer, Lich Lord, Lord of the Grave.
- **Souls and upgrades:** monsters, targets and missions give souls. After each lost ball you can spend them on one
  of 3 upgrades: Bone Flippers, Grave Ward (20 s ball save), Kickback (saves the left outlane once a ball), Soul
  Surge, Heavy Hex (double damage), Bloody Bumpers. Upgrades last for the rest of the game.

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
backgrounds (cut from one tall picture, so their edges must keep matching), the three frames (the art around each
zone's edges and corners, transparent elsewhere), the ramps over each zone (drawn over a ball on the playfield), the TILT button, the Bone Cannon, flippers, slingshots, cauldrons, candles,
bells, zombie targets, eyes, the mission hole, the bell rope hole,
tombstones, bats, walking zombies, the witch, the Lich, the burst when a monster dies, souls, the ball, the plunger,
flowing slime, wall eyeballs, the grave with the zombie arm, and the menus. Frames of an animation sit side by side.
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
Chapel's stone slabs above the flippers were lengthened to reach the flippers.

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
- `tools/test/rules-test.js`: physics and rules tests (run with Node), including full-speed shots in every zone,
  the chute save timing, inlane balls never leaking into a chute, and 20 robot-played games.
- `tools/test/render-smoke.js <folder>`: plays the game without a browser (needs `@napi-rs/canvas`) and saves
  screenshots of the launch, every zone, a ball falling between zones, a chute save, the tilt warning, the shop,
  game over and pause.
- `tools/test/flow-smoke.js <folder>`: the same in headless Chromium with real multi-touch, where Chromium exists.

## Build order (from the design doc)

1. **Physics sandbox** (this stage, now the connected three-zone Graveyard with its rules pulled forward).
2. Haptics on device: the first APK (Capacitor wrapper, native vibration with strength control).
3. Graveyard rules (mostly done early here): add multiball, end-of-ball bonus, 3-letter high scores.
4. Art: final art replacing the placeholder PNGs.
5. Downtown, then Demonic Invasion, then Invasion.
6. Polish: menus, settings, unlocks, audio, launcher.
