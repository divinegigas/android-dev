# Extreme Pinball Carnage

A portrait pinball game in the spirit of 90s PC pinball, with four themed tables (Graveyard, Downtown, Demonic
Invasion, Invasion), missions, ranks and strong haptics. The tone is a campy action movie. The full plan is the
owner's design doc (Dec 20, 2026), which sets the build order below.

- **Web playtest link:** https://claude.ai/artifact/8XHKVDjJCcVbz7mC9rErZr (publish `artifact.html` as `index.html`
  with `physics.js`, `table-graveyard.js`, `game.js`, `audio.js`, `art.js` from `www/`; read it first in a new
  session, then republish to the same artifact so the link stays the same)
- **Phone app:** not yet. The first APK is stage 2 of the build order.

## Build order (from the design doc)

1. **Physics sandbox** (this stage): Graveyard layout with placeholder art, flippers, plunger, pop bumpers,
   slingshots and drain. Flipper feel tuned. 3 balls a game and a simple score.
2. Haptics on device: the first APK (Capacitor wrapper, native vibration with strength control).
3. Graveyard rules: missions, ranks, multiball, ball save, bonus, 3-letter high scores.
4. Art pipeline: placeholder sprite sheets for all four tables, the packer script, first final art.
5. Downtown, then Demonic Invasion, then Invasion.
6. Polish: menus, settings, unlocks, audio, launcher.

## Controls

| Touch | Keyboard | Does |
|---|---|---|
| Hold the left half of the screen | Z, Left arrow, Left Shift | Left flipper up |
| Hold the right half | M, Right arrow, Right Shift | Right flipper up |
| Ball waiting in the shooter lane: put a finger on the right half, pull down, let go | Hold Space (or Down) and let go | Launch; the further the pull, the harder |
| Pause button (top corner) | P or Esc | Pause menu: resume, sound, buzz, new game |

The zones cover the whole screen and are read on touch-down. Two fingers hold both flippers. While the ball waits in
the shooter lane, a right-half touch works the plunger, not the right flipper.

## Files

- `www/physics.js`: the pinball engine (`Phys.World`). Walls, posts, pop bumpers, slingshot faces, flippers and the
  plunger, on a fixed 480 Hz clock with a speed cap so the ball can't pass through anything.
- `www/table-graveyard.js`: the Graveyard layout (the doc's `table.json`): every part's type, position and collision
  shape. It's JSON inside a one-line script wrapper, so the game still opens straight from a file.
- `www/game.js`: the **`CFG`** block of numbers to tweak (gravity, flipper speed and bounce, bumper and slingshot kick,
  launch power), building the world from the layout, balls, score, drain and game over. No drawing.
- `www/audio.js`: placeholder sound effects, synthesized in code.
- `www/art.js`: placeholder art drawn in code, touch and keyboard input, browser vibration, the main loop, and the
  test hook `window.PINBALL`.
- `tools/test/rules-test.js`: physics tests (run with Node): flipper timing, plunger, gate, drain, cradle and inlane
  shots reaching the top, bumpers and slingshots, 1,272 full-speed shots that must stay inside the walls, 80 full-speed
  shots at the flippers, and 30 robot-played games.
- `tools/test/flow-smoke.js <folder>`: drives the game in headless Chromium with real multi-touch and saves screenshots.
- `tools/test/render-smoke.js <folder>`: draws the same screenshots without a browser (needs `@napi-rs/canvas`), for
  environments with no Chromium.

## The feel, in numbers (stage 1)

| Thing | Value |
|---|---|
| Playfield | 540 x 960 units, flipper pivots 82% down |
| Ball | radius 13, gravity 1250 units/s², top speed 2600 |
| Flipper stroke | 52 degrees in 60 ms (15.2 rad/s), falls back at 13 rad/s |
| Pop bumper | kicks at 980 units/s, 100 points |
| Slingshot | kicks at 820 units/s, 10 points |
| Plunger | 900 (falls back) to 2350 units/s; a full pull goes round the top orbit into the bumpers |
