'use strict';
// "Add to Steam": puts the game in the Steam library as a non-Steam game, with its own artwork.
// Steam keeps non-Steam games in userdata/<account>/config/shortcuts.vdf (a small binary format) and their
// pictures in userdata/<account>/config/grid/. Steam must be closed while we write, or it overwrites the file.
// Fedora: Steam is either the RPM Fusion package (~/.local/share/Steam, ~/.steam/steam) or the Flatpak
// (~/.var/app/com.valvesoftware.Steam/...). Inside the Flatpak an AppImage can't mount itself (no FUSE), so
// that entry starts it with APPIMAGE_EXTRACT_AND_RUN=1 (it unpacks to a temporary folder and runs from there).

/** Is this Steam folder the Flatpak one? */
const isFlatpakSteam = root => /[\\/]\.var[\\/]app[\\/]com\.valvesoftware\.Steam[\\/]/.test(root);
/** Launch options for the library entry: Steam puts the game's command where %command% is. */
const launchOptionsFor = root => (isFlatpakSteam(root) ? 'APPIMAGE_EXTRACT_AND_RUN=1 %command%' : '');
const fs = require('fs');
const os = require('os');
const path = require('path');

// ---------------------------------------------------------------- binary VDF
// A map is a list of [key, type, value] so anything Steam wrote comes back out exactly as it was.
// Types: 0 map, 1 string, 2 int32, 3 float32, 7 uint64, 8 end of map.
function parseVdf(buf) {
  let i = 0;
  const str = () => { const end = buf.indexOf(0, i); if (end < 0) throw new Error('bad vdf string'); const s = buf.toString('utf8', i, end); i = end + 1; return s; };
  const map = () => {
    const out = [];
    while (i < buf.length) {
      const t = buf[i++];
      if (t === 8) return out;
      const key = str();
      if (t === 0) out.push([key, 0, map()]);
      else if (t === 1) out.push([key, 1, str()]);
      else if (t === 2) { out.push([key, 2, buf.readInt32LE(i)]); i += 4; }
      else if (t === 3) { out.push([key, 3, buf.readFloatLE(i)]); i += 4; }
      else if (t === 7) { out.push([key, 7, buf.readBigUInt64LE(i)]); i += 8; }
      else throw new Error('unknown vdf type ' + t);
    }
    return out;
  };
  return map();
}

function writeVdf(entries) {
  const parts = [];
  const put = (t, key) => { parts.push(Buffer.from([t]), Buffer.from(key + '\0', 'utf8')); };
  const map = list => {
    for (const [key, t, v] of list) {
      put(t, key);
      if (t === 0) map(v);
      else if (t === 1) parts.push(Buffer.from(v + '\0', 'utf8'));
      else if (t === 2) { const b = Buffer.alloc(4); b.writeInt32LE(v | 0); parts.push(b); }
      else if (t === 3) { const b = Buffer.alloc(4); b.writeFloatLE(v); parts.push(b); }
      else if (t === 7) { const b = Buffer.alloc(8); b.writeBigUInt64LE(BigInt(v)); parts.push(b); }
    }
    parts.push(Buffer.from([8]));
  };
  map(entries);
  return Buffer.concat(parts);
}

const field = (list, key) => list.find(e => e[0].toLowerCase() === key.toLowerCase());
function setField(list, key, t, v) { const f = field(list, key); if (f) { f[1] = t; f[2] = v; } else list.push([key, t, v]); }

// ---------------------------------------------------------------- ids
const CRC_TABLE = (() => { const t = []; for (let n = 0; n < 256; n++) { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1; t.push(c >>> 0); } return t; })();
function crc32(s) { let c = 0xffffffff; for (const b of Buffer.from(s, 'utf8')) c = CRC_TABLE[(c ^ b) & 0xff] ^ (c >>> 8); return (c ^ 0xffffffff) >>> 0; }
/** The id Steam uses for a non-Steam game (and for its artwork file names). */
function shortcutId(exe, appName) { return (crc32(exe + appName) | 0x80000000) >>> 0; }

// ---------------------------------------------------------------- finding Steam
function steamRoots(home = os.homedir()) {
  const c = process.platform === 'win32'
    ? [path.join(process.env['ProgramFiles(x86)'] || 'C:\\Program Files (x86)', 'Steam'), path.join(process.env.ProgramFiles || 'C:\\Program Files', 'Steam')]
    : process.platform === 'darwin'
      ? [path.join(home, 'Library/Application Support/Steam')]
      : [path.join(home, '.steam/steam'), path.join(home, '.local/share/Steam'), path.join(home, '.steam/root'),
        path.join(home, '.var/app/com.valvesoftware.Steam/.local/share/Steam'), path.join(home, 'snap/steam/common/.local/share/Steam')];
  const seen = new Set(), out = [];
  for (const p of c) {
    let real; try { real = fs.realpathSync(p); } catch (e) { continue; }
    if (seen.has(real) || !fs.existsSync(path.join(real, 'userdata'))) continue;
    seen.add(real); out.push(real);
  }
  return out;
}

function steamAccounts(root) {
  const ud = path.join(root, 'userdata');
  return fs.readdirSync(ud).filter(d => /^\d+$/.test(d) && d !== '0').map(d => path.join(ud, d));
}

// Linux: is a Steam process running? (Steam rewrites shortcuts.vdf on exit, undoing our change.)
function steamRunning() {
  if (process.platform !== 'linux') return false;
  try {
    for (const pid of fs.readdirSync('/proc')) {
      if (!/^\d+$/.test(pid)) continue;
      let comm = ''; try { comm = fs.readFileSync(`/proc/${pid}/comm`, 'utf8').trim(); } catch (e) { continue; }
      if (comm === 'steam' || comm === 'steamwebhelper') return true;
    }
  } catch (e) { /* can't tell: assume not */ }
  return false;
}

// ---------------------------------------------------------------- add
const pngFromDataUrl = s => Buffer.from(String(s).replace(/^data:image\/png;base64,/, ''), 'base64');

/**
 * Adds (or updates) the game in every Steam account found. art: { portrait, header, hero, logo, icon } PNG data URLs.
 * opts (for tests): { roots, skipRunningCheck }.
 */
async function addToSteam({ exe, appName, art = {}, iconFile }, opts = {}) {
  if (!opts.skipRunningCheck && steamRunning()) return { ok: false, message: 'CLOSE STEAM FIRST, THEN PRESS ADD TO STEAM AGAIN' };
  if (!opts.allowNonAppImage && process.platform === 'linux' && !process.env.APPIMAGE && !opts.roots) {
    return { ok: false, message: 'RUN THE GAME FROM ITS .APPIMAGE FILE TO ADD IT TO STEAM' };
  }
  const roots = opts.roots || steamRoots();
  if (!roots.length) return { ok: false, message: "COULDN'T FIND STEAM ON THIS PC" };
  const quotedExe = `"${exe}"`, startDir = `"${path.dirname(exe)}"`;
  const appid = shortcutId(quotedExe, appName);
  let accounts = 0, flatpak = false;
  for (const root of roots) {
    const launch = launchOptionsFor(root);
    if (launch) flatpak = true;
    for (const acc of steamAccounts(root)) {
      const cfg = path.join(acc, 'config'), grid = path.join(cfg, 'grid'), file = path.join(cfg, 'shortcuts.vdf');
      fs.mkdirSync(grid, { recursive: true });
      // artwork, named after the shortcut id
      const pics = { portrait: `${appid}p.png`, header: `${appid}.png`, hero: `${appid}_hero.png`, logo: `${appid}_logo.png`, icon: `${appid}_icon.png` };
      for (const [k, name] of Object.entries(pics)) if (art[k]) fs.writeFileSync(path.join(grid, name), pngFromDataUrl(art[k]));
      const iconPath = art.icon ? path.join(grid, pics.icon) : (iconFile || '');
      // read, update or append, write back (keeping one backup of the original)
      let root0 = [['shortcuts', 0, []]];
      if (fs.existsSync(file)) {
        const buf = fs.readFileSync(file);
        if (buf.length) root0 = parseVdf(buf);
        const bak = file + '.before-kingsroad';
        if (!fs.existsSync(bak)) fs.copyFileSync(file, bak);
      }
      let list = field(root0, 'shortcuts');
      if (!list) { list = ['shortcuts', 0, []]; root0.push(list); }
      const items = list[2];
      let entry = items.find(([, t, v]) => t === 0 && ((field(v, 'appname') || [])[2] === appName || ((field(v, 'appid') || [])[2] >>> 0) === appid));
      if (!entry) {
        const next = items.reduce((m, [k]) => Math.max(m, (+k) + 1 || 0), 0);
        entry = [String(next), 0, [
          ['appid', 2, appid | 0], ['AppName', 1, appName], ['Exe', 1, quotedExe], ['StartDir', 1, startDir], ['icon', 1, iconPath],
          ['ShortcutPath', 1, ''], ['LaunchOptions', 1, launch], ['IsHidden', 2, 0], ['AllowDesktopConfig', 2, 1], ['AllowOverlay', 2, 1],
          ['OpenVR', 2, 0], ['Devkit', 2, 0], ['DevkitGameID', 1, ''], ['DevkitOverrideAppID', 2, 0], ['LastPlayTime', 2, 0],
          ['FlatpakAppID', 1, ''], ['tags', 0, []],
        ]];
        items.push(entry);
      } else {
        const v = entry[2];
        setField(v, 'appid', 2, appid | 0); setField(v, 'Exe', 1, quotedExe); setField(v, 'StartDir', 1, startDir); setField(v, 'icon', 1, iconPath);
        setField(v, 'LaunchOptions', 1, launch);
      }
      fs.writeFileSync(file, writeVdf(root0));
      accounts++;
    }
  }
  if (!accounts) return { ok: false, message: 'NO STEAM ACCOUNT FOUND  •  LOG IN TO STEAM ONCE FIRST' };
  return { ok: true, appid, accounts, flatpak, message: flatpak ? 'ADDED TO STEAM!  FLATPAK STEAM: SEE THE README' : 'ADDED TO STEAM!  OPEN STEAM TO SEE IT IN YOUR LIBRARY' };
}

module.exports = { parseVdf, writeVdf, crc32, shortcutId, steamRoots, addToSteam, isFlatpakSteam, launchOptionsFor };
