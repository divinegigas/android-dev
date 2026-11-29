# Android games

Simple, stylish Android games. Each game lives in its own folder under `games/`, can be played in the browser
for testing, and gets built into an Android app automatically by GitHub.

How this repo works (for people and for Claude): see [CLAUDE.md](CLAUDE.md).

| Game | What it is | Folder |
|---|---|---|
| **Hellfire Klondike** | Klondike solitaire with a gothic rock style, style ranks and an over-the-top victory | [games/hellfire-klondike](games/hellfire-klondike) |

## Install a game on your Android phone

1. On your phone, open this repository on GitHub → **Releases**.
2. Open the game's latest build (for example **Hellfire Klondike (latest build #N)**) and tap its `.apk` file.
3. Open the download. The first time, Android asks to allow installs from your browser: allow it, then tap **Install**.
4. Later builds install right over the old one and keep your stats.

## PC versions

Separate projects in `pc/`, playtested in the browser and built into a Linux desktop app (AppImage) by
`.github/workflows/pc.yml`. They never affect the Android games.

| Game | What it is | Folder |
|---|---|---|
| **Hellfire Klondike (PC)** | The PC version of Hellfire Klondike, sized for wide screens | [pc/hellfire-klondike-pc](pc/hellfire-klondike-pc) |

## Install a PC game on Linux

1. Open this repository on GitHub → **Releases** → the game's latest **PC** build (e.g. **Hellfire Klondike PC
   (latest build #N)**) and download the `.AppImage` file.
2. Put it somewhere it can stay, make it runnable once (right-click → Properties → Permissions → *Allow executing
   as program*), then double-click it.
3. In the game: gear → **ADD TO STEAM** (with Steam closed) to put it in your Steam library with artwork.
