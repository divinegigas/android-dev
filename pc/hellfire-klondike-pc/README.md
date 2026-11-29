# Hellfire Klondike (PC version)

The desktop / PC version of [Hellfire Klondike](../../games/hellfire-klondike). It's a **separate project**: it
started as a copy of the phone game's code and is changed on its own, so the Android app is never affected.

- **Web playtest link:** https://claude.ai/artifact/CrhGwchtNNTteqbQgaodim (publish `artifact.html` with `files` mapping
  `game.js`, `audio.js`, `music.js`, `art.js` from `www/`; read it first in a new session, then publish with its `url`)
- Save key `hellfire-pc.v1` (its own stats, unlocks and Hall of Infamy, separate from the phone).
- Not an Android game: there's no `capacitor.config.json`, and it lives in `pc/`, so the Android workflow skips it.
- **Desktop app (Linux AppImage):** GitHub → Releases → **Hellfire Klondike PC (latest build)** →
  `Hellfire-Klondike-x86_64.AppImage`. Built by `.github/workflows/pc.yml` (Actions → "PC games" → Run workflow).

## Install on Linux
1. Download `Hellfire-Klondike-x86_64.AppImage` from the latest **Hellfire Klondike PC** release.
2. Move it somewhere it can stay, e.g. a `Games` folder in your home folder (Steam remembers where it is).
3. Make it runnable once: right-click → Properties → Permissions → tick *Allow executing file as program*
   (or in a terminal: `chmod +x Hellfire-Klondike-x86_64.AppImage`).
4. Double-click it to play. Saves live in the app's own folder, so new builds keep your stats.
5. To put it in Steam: close Steam, open the game → gear → ADD TO STEAM, then start Steam again.
   If you move the AppImage later, press ADD TO STEAM again (it updates the same library entry).
- If it won't start on an older Ubuntu, install FUSE 2 once: `sudo apt install libfuse2` (newer Ubuntu: `libfuse2t64`).

## Desktop app (how it's built)
- `package.json` (Electron 45.2.3 + electron-builder 26.18.0), `desktop/main.js` (window, F11, remembers window size
  and fullscreen in `window.json`), `desktop/preload.js` (gives the page `window.hellfireDesktop`),
  `desktop/steam.js` (Add to Steam), `desktop/after-pack.js` (wraps the binary so it starts with `--no-sandbox`:
  Chromium's sandbox can't start from an AppImage on Ubuntu 24.04+, and the app only shows its own files),
  `desktop/icon.png` (launcher icon).
- Build locally: `npm ci && npm run dist` → `dist/Hellfire-Klondike-x86_64.AppImage`. Run unpacked: `npm start`.
- **Add to Steam** writes a non-Steam game entry into every Steam account's `userdata/<id>/config/shortcuts.vdf`
  (binary VDF; a backup `shortcuts.vdf.before-hellfire` is kept) pointing at the AppImage, plus library artwork in
  `config/grid/`: portrait 600x900, wide 920x430, hero 1920x620, logo and icon. The game draws the artwork itself
  (`steamArtwork()` in `art.js`). Looks in `~/.steam/steam`, `~/.local/share/Steam`, Flatpak and Snap Steam.
  Refuses while Steam is running (Steam would overwrite the file on exit). Tests: `node tools/test/steam-test.js`.
- QUIT button in the bottom-left of the main menu (desktop app only).

## How it differs from the phone version
- **Sized for wide windows.** Cards are sized by the window's height, and the table sits centred with the HUD
  lined up to its edges. The results and dead end panels are a phone-width panel in the middle.
- **Menus in a centre column with a wall of fire.** The title screen, Hall of Infamy, name entry and Record Vault
  are drawn in a phone-width column in the middle, framed in gold, with flames rising on both sides (tallest
  licking up the column, shrinking away from it), sparks flying up and the floor lit orange. The column edge works
  like a phone's screen edge (things that would slide off-screen on a phone are cut off at the column).
- **Splash screen first.** The room, a wall of fire either side of a huge HELLFIRE KLONDIKE logo and a bed of
  flames along the bottom, with PRESS ENTER TO PLAY (a click works too). Enter: a whoosh, a huge boom, a fire roar
  and a power chord (`ignite` in `audio.js`), the flames roar up, sparks burst, then the main menu rises out of the
  flash. This first key press is also what switches the sound on (browsers need one).
- **Fire crackle** (`crackle` in `audio.js`): a quiet looping crackle under the splash and every menu screen, fading
  out when a game starts. Follows the SFX switch and the SFX volume.
- **Mouse hover.** The card or run under the pointer lifts up with a pulsing glow: bright gold when a click has
  somewhere to send it, pale when it doesn't. The stock glows too. Buttons and the menu gear glow under the mouse,
  and the pointer turns into a hand over anything clickable.
- **Settings** (gear in the bottom-right corner of the main menu; Esc goes back):
  - DISPLAY: WINDOWED / FULLSCREEN. In a browser this uses the browser's fullscreen (the claude.ai preview may block
    it: then F11 works).
  - RESOLUTION: 1280x720, 1366x768, 1600x900, 1920x1080, 2560x1440 (`RESOLUTIONS` in `art.js`). Only the desktop app
    can size its window, so in a browser it just shows the window size.
  - AUDIO: MUSIC and SFX volume sliders (saved as `musicVol` / `sfxVol`, 80% to start; dragging a slider to 0 is
    the same as switching it off).
  - STEAM: ADD TO STEAM. Needs the desktop app (it writes Steam's shortcut file and artwork), so in a browser it
    says so.
  - The desktop app will provide `window.hellfireDesktop` with `setWindowSize(w, h)`, `setFullscreen(on)`,
    `isFullscreen()` and `addToSteam()` (returns `{ ok, message }`). The game uses them when they're there.
- **Bigger, flashier combos and score.**
  - Every 3 good moves in a row: a big fiery `×N COMBO!` slams in on a crimson banner (lower on the screen, so it
    never covers a rank-up), with a name that climbs: NICE, HOT STREAK, ON FIRE, INFERNAL, UNHOLY
    (`COMBO_NAMES` / `COMBO_COLORS` in `art.js`), a burst of sparks, a shake, and a boom from ON FIRE up.
  - Live COMBO counter left of the score: `×N`, flames behind it once it reaches 3, and a burning fuse showing how
    long you have to keep it going (3 s, `styleComboWindow`).
  - Rank up: a much bigger letter with RANK UP • NAME, a shockwave ring, sparks and a flash in the rank colour.
  - Point popups are bigger and glow in the rank colour from ×4.
  - SCORE plate is bigger (176 x 54 units), a sheen sweeps across it, sparks fly off when points land, the edge
    glows in your rank colour and from rank B up real flames rise behind it, taller every rank. The HUD strip is
    72 units tall (phone: 62) to fit it.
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
The smoke tests open the page with `#nosplash` to skip the splash. `node tools/test/pc-smoke.js <folder>` tests the
PC-only parts: splash and Enter, the fire crackle, the gear, the settings sliders and the card hover highlight.

## Plan (agreed with the owner, one step at a time)
1. ~~**Landscape table layout**: cards fit any window shape, table centred~~ (done; then made smaller)
2. ~~Menus as a centre column with flames rising around it (title, Record Vault, Hall of Infamy, name entry)~~ (done)
3. ~~Splash screen (press Enter), fire crackle, card hover highlight, settings menu (display, resolution, volumes,
   Add to Steam button)~~ (done)
3b. More mouse and keyboard polish (double-click to foundation, N new deal)
4. ~~Desktop app (Electron AppImage) with window size, fullscreen, QUIT and Add to Steam (shortcut + library
   artwork)~~ (done)
5. ~~GitHub workflow that builds the `.AppImage` into Releases~~ (done; a Windows `.exe` could be added)
