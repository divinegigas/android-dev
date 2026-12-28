# Soulbreaker

An over-the-top, metal roguelike brick breaker. You are an angel on a rescue mission: bounce a blazing ball off your
golden shield, smash bricks, and keep the ball out of the fire. The full plan is Arlo's design doc (Dec 28, 2026),
built in 9 stages; this folder is **stage 2: the first APK** (stage 1's level on the phone, with vibration, tilt
and the options menu).

- **Web playtest link:** https://claude.ai/artifact/MXA8vxhRHz6PJGdAMGFywK (publish `artifact.html` as `index.html`
  with `game.js`, `audio.js`, `art.js` from `www/`; read it first in a new session, then publish with its slug so the
  link stays the same)
- **Phone app:** GitHub → Releases → **Soulbreaker (latest build)** → `soulbreaker.apk`, once the branch is pushed and
  the "Android games" workflow is run on it (see CLAUDE.md §4).
- App id `com.divinegigas.soulbreaker` (never change it, or saves are lost), save key `soulbreaker.v1`.

## Try it on a computer
Open `www/index.html` in a browser. The mouse moves the shield (touch mode), click to launch. Keys: `←` `→` or
`A` `D` move, `Space` launches, `Esc` pauses.

## Stage 2: what's new
The doc's stage 2: the same level on the phone, with vibration, tilt and the options menu. Test question: *which of
the three control schemes feels best?*

- **Android app:** Capacitor project in `android/` (copied from Hellfire Klondike's set-up): full screen with the
  bars hidden, screen kept awake, portrait only, vibration permission, its own signing key, launcher icon drawn by
  `tools/make-icon.js`.
- **Tilt controls:** lean the phone left or right to move the shield (the further you lean, the faster it goes;
  a 2° dead zone keeps it still when held level). Tap anywhere to launch. Tilt only works in the phone app: the
  browser playtest has no motion sensor, and OPTIONS says so.
- **OPTIONS** (title screen and pause menu): controls (TOUCH / HOLD / TILT), tilt sensitivity slider (0.5× to 2×)
  with a live lean meter and a CENTRE button (hold the phone how you play, tap CENTRE to make that "level"),
  sound volume slider, vibration and screen shake switches, and how many runs you've played with each scheme.
  Music has no slider yet because there is no music until a later stage.
- **Vibration:** short buzzes on cracks and pops (longer on gold), a heavy pattern on a lost ball and a long one
  on the clear. Slightly longer than stage 1 so phones that skip tiny buzzes still play them.
- The title's CONTROLS button now cycles through all three schemes.

## Stage 1: what's in
The doc's stage 1 list: paddle, ball, three brick colours, limited balls, scoreboard, fire, clouds, pops, and the
touch and hold controls. Test question: *is smashing bricks fun with nothing else in the game?*

- **One level:** a gothic gate of 54 bricks (`LEVEL_1` in `game.js`).
- **Bricks:** red breaks in 1 hit (10 points), purple in 2 and cracks after the first (25), gold in 3 (60).
  A hit that only cracks a brick scores 5.
- **Combo:** every brick broken before the ball comes back to the shield raises the multiplier (x1, x2, x3 ... up to
  x12). Touching the shield resets it. The scoreboard grows with the combo; at 5, 8 and 11 in a row it shouts
  RAMPAGE!, SLAUGHTER!, HOLY CARNAGE!
- **Balls:** 3 for the run ("LIGHT", top left). A ball that falls past the shield burns in the fire.
- **Win:** break every brick. The last one goes off in slow motion with a burst of light, then CLEARED! and every
  ball you still hold pays 1,500 (SPARED LIGHT). **Lose:** your last ball burns (BURNED).
- **Best score** is kept on the device and shown on the title and in the results.
- **Controls** (title screen or pause menu): **Touch**: the shield jumps to your finger. **Hold**: press the left
  or right side of the screen to move that way. In both, the ball rides the shield until you lift your finger, or
  it launches by itself after 3 seconds with no finger down.
- **Look and sound** (all drawn and synthesized in code, stand-in art): roaring fire along the bottom with embers,
  glowing clouds and light rays at the top, faint cathedral windows, gold-trimmed walls. The ball is always the
  brightest thing in the play area. Brick pops are a crunchy pop plus glass tink whose pitch climbs a semitone per
  brick in the combo, with flying shards and a short buzz; gold bricks ring like a bell. Lost balls make the fire
  erupt with a roar. The clear is a power chord and a choir chord.
- **Pause menu:** resume, controls, options, quit.

Not in stage 1 (later stages in the doc): souls, lost souls and enemies, the dissolving shield, XP and upgrades,
halo shards, more levels and layouts, bosses, music.

## The numbers (`CFG` in `game.js`)
| What | Value |
|---|---|
| Ball speed | 350 at the start, +2.5 per brick broken, max 520 units/s (the screen is 360 x 740 units) |
| Shield | 70 wide; the edges send the ball up to 62° off straight up |
| Flattest angle | the ball always moves at least 30% up or down, so it can't skim sideways forever |
| Stuck guard | 7 s without touching a brick or the shield gives the ball a nudge |
| Hold speed | 430 units/s, quick start and stop |
| Tilt | full speed 560 units/s at a 22° lean (÷ sensitivity), nothing under 2° |
| Balls | 3 |
| Clear bonus | 1,500 per ball still held |

## Files
- `www/game.js`: the rules (`Game`): bricks, ball and shield physics in small steps, combo scoring, balls, saves.
  The **`CFG`** block at the top holds the numbers to tweak. Loads in Node for tests.
- `www/art.js`: everything you see: backdrop, fire, clouds, bricks, shield, ball, effects, scoreboard, screens,
  input, main loop. Test hook: `window.SOULBREAKER`.
- `www/audio.js`: every sound, synthesized (pops, cracks, gold bell, shield tang, launch, lost ball, choir, chord,
  the fire's roar).
- `tools/test/rules-test.js`: rules tests (bricks, combo, shield, tilt, serving, saves) plus 50 robot runs (the ball never escapes, never ends up inside a
  brick, never goes flat; a good robot always clears, a sloppy one can lose). `node tools/test/rules-test.js`
- `tools/test/render-smoke.js <folder>`: plays the real game through finger events without a browser and saves
  screenshots (title, options, all three control schemes, pause, combo, lost ball, last brick, clear, burned). Needs
  `@napi-rs/canvas`: `NODE_PATH=/opt/node-tools/node_modules node tools/test/render-smoke.js /tmp/shots`

- `tools/make-icon.js`: draws the launcher icons into `android/app/src/main/res` (needs `@napi-rs/canvas`, same
  `NODE_PATH` as above).

## Fonts
New Rocker, Cinzel, Oswald: SIL Open Font License, bundled in `www/fonts` (licences included).
