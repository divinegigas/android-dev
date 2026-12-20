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
below; shoot up a side lane (or through the gap between a higher zone's flippers) and it climbs into the zone above.

| Zone | Goal | Also there |
|---|---|---|
| **The Bell Tower** (top) | Slay the Bell Lich (the boss) | 4 bell bumpers, 2 wall bumpers, bats, an orbit round the top with a spinning gate and R.I.P. rollovers that multiply all points for the ball |
| **The Chapel** (middle) | Close all 3 big eyes: lights the bell rope hole, which throws the ball up into the Tower | The witch, bats, 5 skull-candle bumpers, 3 wall bumpers, a curving left lane with a spinning gate, a curving right lane down past the rail, an upper-right flipper above the rail exit (the launched ball drops past it), the curved rail from the plunger |
| **The Crypt** (bottom) | Knock down all 5 zombie targets: the zombie jackpot | G-R-A-V-E rollovers across the top (all five: a bonus and 2 souls), 5 cauldron bumpers, 4 wall bumpers, walking zombies, bats, the mission hole, a winding left lane that drops the ball onto a mid-left flipper, a curved right lane (with a spinning gate and the Bone Cannon at its top) that climbs to the Chapel, the two chutes |

- **Launch:** the shooter lane runs up the right side to the Chapel; a curved rail at its top turns the ball round
  and drops it on the Chapel's candles. Every pull, soft or full, makes it.
- **Loops:** the Bell Tower's orbit carries a ball shot up either side round the top and back out the other side
  (one-way gates at its ends turn it back into play), lighting R, I and P on the way. The Bone Cannon, a scoop near
  the top of the Crypt's wide curved right lane, catches any ball rolling up the lane and fires it up into the Chapel's
  right lane, which curves it back into play near the Chapel's upper-right flipper.
- **Curves:** the side walls of the Crypt and the Chapel wind in and out (from Arlo's sketches): curved lanes on
  both sides of both zones, curved inlanes and chutes, and orange wall bumpers set into the curves. The Bell
  Tower's sides are still straight. A flipper that isn't swinging is dead rubber (`flipperRestBounce`), so a held flipper can
  catch a ball rolling onto it at a normal speed.
- **Spinning gates:** a ball passing through spins the gate; each spin scores. Lit G-R-A-V-E letters stay lit from
  ball to ball until the set is complete.
- **Chutes and nudging:** the Crypt's outlanes curve into chutes under the flippers. While a ball is falling down
  one, pressing TILT at the right moment (about a fifth of a second) bounces it out of the chute into the inlane;
  hold that side's flipper up and it catches the ball. Only the Crypt can lose the ball. The first 8
  seconds of each ball have a ball save.
- **Tilt:** the TILT button bumps the table, pushing the ball toward the middle and up. 3 bumps inside 10 seconds gives a DANGER warning; a 4th tilts the table: flippers dead and no points
  until the ball drains, and no ball save. The next ball starts clean.
- **Monsters:** bats (1 hit), walking zombies (2 hits), the witch (2 hits) and the Bell Lich (8 hits, then 4 more
  each time it comes back). A soft touch just bumps them. Killed monsters come back after a few seconds.
- **Missions:** shoot the Crypt's mission hole to start the next timed mission (Brew the Potion, Bat Swarm, Raise
  the Dead, Ghoul Grinder, Storm the Tower, Witch Hunt, Eyes of the Dead, Slay the Lich). Every 2 missions, and
  every Lich kill, raise your rank: Trespasser, Lantern Bearer, Gravedigger, Ghoul Hunter, Hex Breaker, Undertaker,
  Necromancer, Lich Lord, Lord of the Grave.
- **Souls and upgrades:** monsters, targets and missions give souls. After each lost ball you can spend them on one
  of 3 upgrades: Bone Flippers, Grave Ward (20 s ball save), Kickback (saves the left outlane once a ball), Soul
  Surge, Heavy Hex (double damage), Bloody Bumpers. Upgrades last for the rest of the game.

## Controls

| Touch | Keyboard | Does |
|---|---|---|
| Hold the left half of the screen | Z, Left arrow, Left Shift | Every left flipper up (two in the Crypt, one in each other zone) |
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
zone's edges and corners, transparent elsewhere), the TILT button, the Bone Cannon, flippers, slingshots, cauldrons, candles,
bells, zombie targets, eyes, the mission hole, the bell rope hole,
tombstones, bats, walking zombies, the witch, the Lich, the burst when a monster dies, souls, the ball, the plunger,
flowing slime, wall eyeballs, the grave with the zombie arm, and the menus. Frames of an animation sit side by side.
`ART-LIST.md` in that folder lists every file with its pixel size, frame count and what each frame is;
`sprites.js` has the same list for the game (sizes on the table, anchor points, animation speed).
Replace a PNG with one of the same pixel size and frame count and the game uses it with no code change.

This replaces the design doc's five fixed sprite sheets, because the owner asked for art that's easy to export and
import one piece at a time.

`tools/make-placeholder-art.js` draws all the placeholder art
(`NODE_PATH=/opt/node-tools/node_modules node tools/make-placeholder-art.js`). Careful: running it again overwrites
every file in that folder, final art included.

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
