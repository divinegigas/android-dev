# Extreme Pinball Carnage

A portrait pinball game for Android with campy horror and action tables. The owner's design doc (Dec 20, 2026) sets
the four tables (Graveyard, Downtown, Demonic Invasion, Invasion) and the build order. After playtesting, the
Graveyard became a tall table of three stacked zones that you climb, with monsters that fight back, timed missions,
ranks and souls to spend on upgrades. Inspired by the feel of modern video pinball and roguelite pinball, with
all-original design, names and art.

- **Web playtest link:** https://claude.ai/artifact/8XHKVDjJCcVbz7mC9rErZr (publish `artifact.html` as `index.html`
  with `physics.js`, `table-graveyard.js`, `game.js`, `audio.js`, `art.js` from `www/` and every file in
  `www/art/graveyard/` as `art/graveyard/...`; read it first in a new session, then republish to the same artifact
  so the link stays the same)
- **Phone app:** not yet. The first APK is stage 2 of the build order.

## How the Graveyard plays

Three zones, each a full screen with its own flippers. The view scrolls up and down between them.

| Zone | Goal (opens the gate at the top) | Also there |
|---|---|---|
| **The Crypt** (bottom) | Knock down all 5 zombie targets on the right wall | Plunger, 3 cauldron bumpers, walking zombies, bats, the mission hole, an upper-left flipper |
| **The Chapel** (middle) | Close all 3 big eyes | The witch, bats, 3 skull-candle bumpers, an upper-left flipper |
| **The Bell Tower** (top) | Slay the Bell Lich (the boss) | Bell bumpers, bats, R.I.P. lanes that multiply all points for the ball |

- **Climbing:** when a zone's gate is open, shoot up the middle through it to reach the next zone. Using the gate
  shuts it and resets that zone's goal.
- **Falling:** draining in the Chapel or the Bell Tower drops the ball one zone down. Only a drain in the Crypt
  loses the ball. The first 8 seconds of each ball have a ball save.
- **Monsters:** bats (1 hit), walking zombies (2 hits), the witch (2 hits) and the Bell Lich (8 hits, then 4 more
  each time it comes back). A soft touch just bumps them. Killed monsters come back after a few seconds.
- **Missions:** shoot the Crypt's mission hole to start the next timed mission (Brew the Potion, Bat Swarm, Raise
  the Dead, Ghoul Grinder, Climb the Chapel, Witch Hunt, Eyes of the Dead, Slay the Lich). Every 2 missions, and
  every Lich kill, raise your rank: Trespasser, Lantern Bearer, Gravedigger, Ghoul Hunter, Hex Breaker, Undertaker,
  Necromancer, Lich Lord, Lord of the Grave.
- **Souls and upgrades:** monsters, targets and missions give souls. After each lost ball you can spend them on one
  of 3 upgrades: Bone Flippers, Grave Ward (20 s ball save), Kickback (saves the left outlane once a ball), Soul
  Surge, Heavy Hex (double damage), Bloody Bumpers. Upgrades last for the rest of the game.

## Controls

| Touch | Keyboard | Does |
|---|---|---|
| Hold the left half of the screen | Z, Left arrow, Left Shift | All left flippers up (lower and upper) |
| Hold the right half | M, Right arrow, Right Shift | Right flipper up |
| Ball waiting in the shooter lane: finger on the right half, pull down, let go | Hold Space (or Down) and let go | Launch; the further the pull, the harder |
| Tap an upgrade card | 1, 2, 3; Space keeps your souls | Buy an upgrade between balls |
| Pause button (top corner) | P or Esc | Pause menu: resume, sound, buzz, new game |

## Art: one PNG per thing

Every picture is its own PNG in `www/art/graveyard/`, so each can be exported and swapped on its own: the three zone
backgrounds, flippers, slingshots, cauldrons, candles, bells, zombie targets, eyes, the mission hole, the gate,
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
  zone's parts, enemy paths, and where balls arrive. JSON inside a one-line script wrapper, so the game still opens
  straight from a file.
- `www/game.js`: the **`CFG`** block of numbers to tweak (physics, enemies, points, souls, missions, ranks,
  upgrades), and the rules: zones, climbing and falling, goals, enemies, missions, the shop.
- `www/audio.js`: placeholder sound effects, synthesized in code.
- `www/art.js`: draws the zones from the art files, scrolls between them, touch and keyboard input, browser
  vibration, the main loop, and the test hook `window.PINBALL`.
- `tools/test/rules-test.js`: physics and rules tests (run with Node), including full-speed shots in every zone and
  20 robot-played games.
- `tools/test/render-smoke.js <folder>`: plays the game without a browser (needs `@napi-rs/canvas`) and saves
  screenshots of every zone, the scroll between zones, the shop, game over and pause.
- `tools/test/flow-smoke.js <folder>`: the same in headless Chromium with real multi-touch, where Chromium exists.

## Build order (from the design doc)

1. **Physics sandbox** (this stage, now the three-zone Graveyard with its rules pulled forward).
2. Haptics on device: the first APK (Capacitor wrapper, native vibration with strength control).
3. Graveyard rules (mostly done early here): add multiball, end-of-ball bonus, 3-letter high scores.
4. Art: final art replacing the placeholder PNGs.
5. Downtown, then Demonic Invasion, then Invasion.
6. Polish: menus, settings, unlocks, audio, launcher.
