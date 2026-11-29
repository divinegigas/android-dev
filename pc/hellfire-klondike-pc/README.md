# Hellfire Klondike (PC version)

The desktop / PC version of [Hellfire Klondike](../../games/hellfire-klondike). It's a **separate project**: it
started as a copy of the phone game's code and is changed on its own, so the Android app is never affected.

- **Web playtest link:** https://claude.ai/artifact/CrhGwchtNNTteqbQgaodim (publish `artifact.html` with `files` mapping
  `game.js`, `audio.js`, `music.js`, `art.js` from `www/`; read it first in a new session, then publish with its `url`)
- Save key `hellfire-pc.v1` (its own stats, unlocks and Hall of Infamy, separate from the phone).
- Not an Android game: there's no `capacitor.config.json`, and it lives in `pc/`, so the Android workflow skips it.

## How it differs from the phone version
- **Sized for wide windows.** Cards are sized by the window's height, and the table sits centred with the HUD
  lined up to its edges. The results and dead end panels are a phone-width panel in the middle.
- **Menus in a centre column with a wall of fire.** The title screen, Hall of Infamy, name entry and Record Vault
  are drawn in a phone-width column in the middle, framed in gold, with flames rising on both sides (tallest
  licking up the column, shrinking away from it), sparks flying up and the floor lit orange. The column edge works
  like a phone's screen edge (things that would slide off-screen on a phone are cut off at the column).
- **Smaller overall** than the phone proportions, to suit a monitor viewed from further away.
- Knobs at the top of `www/art.js`:
  - `UI_SCALE` (0.8): size of text, buttons, HUD and menus. Smaller number = smaller.
  - `WIDE_FAN` (2.6): space kept free below the top row for the tableau, in card heights. Bigger number = smaller cards.
  - `WIDE_GAP` (0.16): gap between columns, as a share of a card's width.
  - `PANEL_W` (480): width of the results / dead end panel, in design units.
  - `MENU_COL` (400): width of the menu column, in design units (the phone design is 360).
  - The fire itself is `drawMenuFire()` in `art.js` (flame height, spacing, sparks).

Everything else (rules, scoring, music, unlocks) works as described in the phone game's README.

## Tests
From this folder: `node tools/test/rules-test.js`, then `node tools/test/flow-smoke.js <screenshot folder>` (and the
other smoke tests). They run at 1920 x 1080 by default; set `VW`, `VH` (and `DSF` for pixel density) to try
other window sizes, e.g. `VW=1366 VH=768 node tools/test/flow-smoke.js shots`.

## Plan (agreed with the owner, one step at a time)
1. ~~**Landscape table layout**: cards fit any window shape, table centred~~ (done; then made smaller)
2. ~~Menus as a centre column with flames rising around it (title, Record Vault, Hall of Infamy, name entry)~~ (done)
3. Mouse and keyboard polish (hover glow, double-click to foundation, F11 fullscreen, N new deal)
4. Desktop app wrapper (Electron) loading the same `www/` files
5. GitHub workflow that builds the `.AppImage` (and maybe a Windows `.exe`) into Releases
