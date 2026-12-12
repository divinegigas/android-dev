'use strict';
// Kingsroad Academy desktop app (Electron). Opens the game from www/ in its own window and gives the page a small
// bridge (see preload.js): window size, fullscreen, quit, Add to Steam, and LAN play.
const { app, BrowserWindow, ipcMain, screen } = require('electron');
const path = require('path');
const fs = require('fs');
const steam = require('./steam');

// AppImages of Electron apps often can't start Chromium's sandbox on modern Linux. The game only ever loads its own
// bundled files, never web pages, so it runs without it. (after-pack.js adds the same switch to the launcher.)
app.commandLine.appendSwitch('no-sandbox');
// Fedora runs GNOME on Wayland: let Electron pick Wayland when it's there, with a proper title bar
app.commandLine.appendSwitch('ozone-platform-hint', 'auto');
app.commandLine.appendSwitch('enable-features', 'WaylandWindowDecorations');

const BG = '#0b0b0d';
let win = null;

// the window size and fullscreen choice are remembered between runs
const prefsFile = () => path.join(app.getPath('userData'), 'window.json');
function loadPrefs() { try { return JSON.parse(fs.readFileSync(prefsFile(), 'utf8')); } catch (e) { return {}; } }
function savePrefs(p) { try { fs.writeFileSync(prefsFile(), JSON.stringify({ ...loadPrefs(), ...p })); } catch (e) { /* not important */ } }

function fitToScreen(w, h) {
  const area = screen.getPrimaryDisplay().workAreaSize;
  return [Math.min(w, area.width), Math.min(h, area.height)];
}

function createWindow() {
  const prefs = loadPrefs();
  const [w, h] = fitToScreen(...(prefs.size || [1600, 900]));
  win = new BrowserWindow({
    width: w, height: h, minWidth: 800, minHeight: 600,
    useContentSize: true,
    fullscreen: !!prefs.fullscreen,
    backgroundColor: BG,
    title: 'Kingsroad Academy',
    icon: path.join(__dirname, 'icon.png'),
    autoHideMenuBar: true,
    show: false,
    webPreferences: {
      preload: path.join(__dirname, 'preload.js'),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: false, // the preload needs Node's network modules for LAN play
      backgroundThrottling: false,
    },
  });
  win.setMenu(null);
  win.once('ready-to-show', () => win.show());
  // the game is the only page this window ever shows
  win.webContents.on('will-navigate', e => e.preventDefault());
  win.webContents.setWindowOpenHandler(() => ({ action: 'deny' }));
  // F11 toggles fullscreen like any PC game
  win.webContents.on('before-input-event', (e, input) => {
    if (input.type === 'keyDown' && input.key === 'F11') { setFullscreen(!win.isFullScreen()); e.preventDefault(); }
  });
  win.on('leave-full-screen', () => savePrefs({ fullscreen: false }));
  win.on('enter-full-screen', () => savePrefs({ fullscreen: true }));
  win.loadFile(path.join(__dirname, '..', 'www', 'index.html'));
}

function setFullscreen(on) {
  if (!win) return;
  win.setFullScreen(!!on);
  savePrefs({ fullscreen: !!on });
}

ipcMain.on('kr:isFullscreen', e => { e.returnValue = !!(win && win.isFullScreen()); });
ipcMain.on('kr:setFullscreen', (e, on) => setFullscreen(on));
ipcMain.on('kr:setWindowSize', (e, w, h) => {
  if (!win || win.isFullScreen()) return;
  const [fw, fh] = fitToScreen(w | 0, h | 0);
  win.setContentSize(fw, fh);
  win.center();
  savePrefs({ size: [fw, fh] });
});
ipcMain.on('kr:quit', () => app.quit());
// Add to Steam: the page sends its own artwork (PNG data URLs), we write Steam's files
ipcMain.handle('kr:addToSteam', async (e, art) => {
  try {
    return await steam.addToSteam({
      exe: process.env.APPIMAGE || process.execPath, // the AppImage file itself when running from one
      appName: 'Kingsroad Academy',
      art,
      iconFile: path.join(__dirname, 'icon.png'),
    });
  } catch (err) {
    return { ok: false, message: 'COULD NOT ADD TO STEAM: ' + String(err && err.message || err).toUpperCase().slice(0, 60) };
  }
});

// one copy at a time (a second launch brings the first window forward)
if (!app.requestSingleInstanceLock()) app.quit();
else {
  app.on('second-instance', () => { if (win) { if (win.isMinimized()) win.restore(); win.focus(); } });
  app.whenReady().then(createWindow);
}
app.on('window-all-closed', () => app.quit());
// keep a stray link from ever opening inside the game window
app.on('web-contents-created', (e, wc) => wc.on('will-attach-webview', ev => ev.preventDefault()));
