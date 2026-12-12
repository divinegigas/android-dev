# Kingsroad Academy (PC version)

The desktop / PC version of [Kingsroad Academy](../../games/kingsroad-academy), made for Fedora Linux. It's a
**separate project**: it started as a copy of the phone game's code (with music and LAN play) and is changed on
its own, so the Android app is never affected.

- **Web playtest link:** https://claude.ai/artifact/Mfqop3XxvrQ5Rk79F5htGr (publish `artifact.html` as `index.html`
  plus every `www/*.js` file under its own name; read it first in a new session, then republish to the same link).
  The web link can't do LAN play or Add to Steam: those need the desktop app.
- Save key `kingsroad-pc.v1` (its own progress, unlocks, piece styles and music, separate from the phone).
- Not an Android game: there's no `capacitor.config.json`, and it lives in `pc/`, so the Android workflow skips it.
- **Desktop app (Linux AppImage):** GitHub → Releases → **Kingsroad Academy PC (latest build)** →
  `Kingsroad-Academy-x86_64.AppImage`. Built by `.github/workflows/pc.yml` (Actions → "PC games" → Run workflow),
  only when the owner asks for a build.

## Install on Fedora
1. Download `Kingsroad-Academy-x86_64.AppImage` from the latest **Kingsroad Academy PC** release.
2. Move it somewhere it can stay, e.g. a `Games` folder in your home folder (Steam remembers where it is).
3. Make it runnable once: right-click → Properties → tick *Executable as program*
   (or in a terminal: `chmod +x ~/Games/Kingsroad-Academy-x86_64.AppImage`).
4. Double-click it to play. Saves live in the app's own folder (`~/.config/Kingsroad Academy`), so new builds keep
   your progress.
- If it won't start, Fedora is missing FUSE 2, which AppImages use: `sudo dnf install fuse fuse-libs`, once.
  (Or start it without FUSE: `APPIMAGE_EXTRACT_AND_RUN=1 ~/Games/Kingsroad-Academy-x86_64.AppImage`.)

### Add to Steam
Close Steam first (Steam rewrites its shortcut file when it exits), open the game → **⚙ SETTINGS** → **ADD TO STEAM**,
then start Steam again. It shows up in your library as *Kingsroad Academy* with its own artwork. If you move the
AppImage later, press ADD TO STEAM again: it updates the same entry.
- **Steam from RPM Fusion** (`sudo dnf install steam`): nothing else to do.
- **Steam from Flathub** (Flatpak): the game sets the launch option `APPIMAGE_EXTRACT_AND_RUN=1 %command%` for you
  (an AppImage can't mount itself inside the Flatpak). Flatpak Steam also can't see your home folder, so let it see
  the folder the AppImage is in, once: `flatpak override --user --filesystem=~/Games com.valvesoftware.Steam`.

### LAN play with phones and other PCs
**LAN PLAY** (on each game's menu) works between the desktop app and the phone app (same game, same messages), as
long as both are on the same network (wifi or a phone's hotspot). Fedora's standard firewall lets it through. If
your phone can't see the PC, open the game's ports once:
`sudo firewall-cmd --permanent --add-port=47820-47830/udp --add-port=47820-47830/tcp && sudo firewall-cmd --reload`.

## Desktop app (how it's built)
- `package.json` (Electron 45.2.3 + electron-builder 26.18.0, same as Hellfire Klondike PC).
- `desktop/main.js`: the window (1600 x 900 to start, at least 800 x 600), F11 for fullscreen, remembers window size
  and fullscreen in `window.json`, one copy at a time. Wayland and X11 both work (`--ozone-platform-hint=auto`).
- `desktop/preload.js`: gives the page `window.kingsroadDesktop` (`isFullscreen()`, `setFullscreen(on)`,
  `setWindowSize(w, h)`, `quit()`, `addToSteam(art)` → `{ ok, message }`) and `window.KingsroadLanDesktop`.
- `desktop/lan.js` + `desktop/lan-node.js`: LAN play with Node's own network code (UDP broadcast on 47820, TCP from
  47821), in the same shape as the phone's LAN plugin, so `www/net.js` treats both the same.
- `desktop/steam.js` (Add to Steam): writes a non-Steam game entry into every Steam account's
  `userdata/<id>/config/shortcuts.vdf` (binary VDF; a backup `shortcuts.vdf.before-kingsroad` is kept) pointing at
  the AppImage, plus library artwork in `config/grid/`: portrait 600x900, wide 920x430, hero 1920x620, logo and
  icon. The game draws the artwork itself (`pcSteamArtwork()` in `www/art-pc.js`). Looks in `~/.steam/steam`,
  `~/.local/share/Steam`, Flatpak and Snap Steam. Refuses while Steam is running.
- `desktop/after-pack.js`: wraps the binary so it starts with `--no-sandbox` (Chromium's sandbox can't start from
  an AppImage on newer distros; the app only shows its own files).
- `desktop/icon.png`: launcher icon, made by `tools/make-pc-icon.py` from the phone's app icon
  (`python3 tools/make-pc-icon.py <ic_launcher_foreground.png> desktop/icon.png`).
- Build locally: `npm ci && npm run dist` → `dist/Kingsroad-Academy-x86_64.AppImage`. Run unpacked: `npm start`.

## How it differs from the phone version
- **A column in a wide window.** The phone layout stands in a column in the middle, sized by the window's height
  (`PC_COL` in `www/art.js`, 400 design units wide). A narrow window just uses its whole width, like the phone.
- **Painted sides.** Either side of the column: the game's colour in big slanted bands, halftone dots, huge black
  piece silhouettes and the game's name standing tall (`pcSideLayer()` in `www/art-pc.js`). It fades to the next
  game's colours when you switch game on the title screen.
- **Mouse.** A hand pointer over anything you can click (and over the board on your move), menu buttons lift under
  the pointer, the mouse wheel scrolls the campaign map and lists. Esc is the back button.
- **SETTINGS** (the ⚙ chip on the title screen): WINDOWED / FULLSCREEN, window size (1280x720 to 2560x1440,
  desktop app only), SOUND, MUSIC, ADD TO STEAM, and QUIT GAME. QUIT also sits in the title screen's top-right
  corner in the desktop app.
- **No BUZZ chip** (PCs don't vibrate); LAN screens say "network" instead of "wifi".

Everything else (lessons, campaign, piece styles, music, LAN play) works as described in the phone game's README.

## Tests
From this folder: `node tools/test/rules-test.js`, `node tools/test/steam-test.js`, and the smoke tests the same way
as the phone version (`node -r ./tools/test/use-nodom.js tools/test/flow-smoke.js <folder>` and the others).
`node -r ./tools/test/use-nodom.js tools/test/pc-smoke.js <folder>` tests the PC-only parts in a 1920 x 1080 window:
the column and sides, real mouse clicks, the pointer, SETTINGS with and without the desktop app, the Steam artwork,
the mouse wheel, a game in the column, and LAN play through `desktop/lan.js` between two copies.

## Plan (one step at a time)
1. ~~Desktop app (Electron AppImage) with the column layout, painted sides, mouse, settings, Add to Steam and LAN
   play~~ (done, waiting for its first build)
2. First build and a try on Fedora (the owner says build it, then Actions → "PC games" → Run workflow)
3. Keyboard play (arrow keys to move round the board, Enter to pick and drop)
4. Bigger board option for big monitors (use the sides for the move list and captured pieces)
