// Tests for desktop/steam.js against a fake Steam folder (no Steam needed).
// Run: node tools/test/steam-test.js
const fs = require('fs');
const os = require('os');
const path = require('path');
const assert = require('assert');
const { parseVdf, writeVdf, crc32, shortcutId, addToSteam } = require('../../desktop/steam');

let n = 0;
const test = async (name, fn) => { await fn(); n++; console.log('ok', name); };
const PNG = 'data:image/png;base64,' + Buffer.from('fakepng').toString('base64');

(async () => {
  await test('crc32 matches the standard check value', () => {
    assert.strictEqual(crc32('123456789'), 0xcbf43926);
  });

  await test('shortcut id has the top bit set', () => {
    const id = shortcutId('"/games/Kingsroad.AppImage"', 'Kingsroad Academy');
    assert.ok(id >= 0x80000000 && id <= 0xffffffff);
  });

  await test('binary VDF round-trips every value type exactly', () => {
    const tree = [['shortcuts', 0, [
      ['0', 0, [['appid', 2, -12345], ['AppName', 1, 'Some Other Game'], ['Exe', 1, '"/usr/bin/other"'],
        ['weird', 3, 1.5], ['big', 7, 123456789012345n], ['tags', 0, [['0', 1, 'favorite']]]]],
    ]]];
    const buf = writeVdf(tree);
    assert.deepStrictEqual(parseVdf(buf), tree);
    assert.ok(writeVdf(parseVdf(buf)).equals(buf));
  });

  // fake Steam install with two accounts and one existing shortcut
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'fake-steam-'));
  const accA = path.join(root, 'userdata', '11111'), accB = path.join(root, 'userdata', '22222');
  fs.mkdirSync(path.join(accA, 'config'), { recursive: true });
  fs.mkdirSync(accB, { recursive: true }); // no config folder yet
  fs.mkdirSync(path.join(root, 'userdata', '0'), { recursive: true }); // Steam's anonymous folder: skipped
  const existing = [['shortcuts', 0, [['0', 0, [['appid', 2, -5], ['AppName', 1, 'Some Other Game'], ['Exe', 1, '"/usr/bin/other"'], ['tags', 0, []]]]]]];
  fs.writeFileSync(path.join(accA, 'config', 'shortcuts.vdf'), writeVdf(existing));
  const exe = '/home/player/Games/Kingsroad-Academy-x86_64.AppImage';
  const art = { portrait: PNG, header: PNG, hero: PNG, logo: PNG, icon: PNG };

  let r1;
  await test('adds the game to every account, keeps existing games, writes artwork', async () => {
    r1 = await addToSteam({ exe, appName: 'Kingsroad Academy', art }, { roots: [root], skipRunningCheck: true });
    assert.strictEqual(r1.ok, true, r1.message);
    assert.strictEqual(r1.accounts, 2);
    const a = parseVdf(fs.readFileSync(path.join(accA, 'config', 'shortcuts.vdf')))[0][2];
    assert.strictEqual(a.length, 2);
    assert.strictEqual(a[0][2].find(f => f[0] === 'AppName')[2], 'Some Other Game');
    const mine = a[1][2], get = k => mine.find(f => f[0] === k)[2];
    assert.strictEqual(a[1][0], '1');
    assert.strictEqual(get('AppName'), 'Kingsroad Academy');
    assert.strictEqual(get('Exe'), `"${exe}"`);
    assert.strictEqual(get('StartDir'), '"/home/player/Games"');
    assert.strictEqual(get('appid') >>> 0, r1.appid);
    assert.strictEqual(r1.appid, shortcutId(`"${exe}"`, 'Kingsroad Academy'));
    for (const f of [`${r1.appid}p.png`, `${r1.appid}.png`, `${r1.appid}_hero.png`, `${r1.appid}_logo.png`, `${r1.appid}_icon.png`]) {
      assert.ok(fs.existsSync(path.join(accA, 'config', 'grid', f)), f);
      assert.ok(fs.existsSync(path.join(accB, 'config', 'grid', f)), 'B ' + f);
    }
    assert.ok(get('icon').endsWith(`${r1.appid}_icon.png`));
    assert.ok(fs.existsSync(path.join(accA, 'config', 'shortcuts.vdf.before-kingsroad')), 'backup kept');
    assert.ok(!fs.existsSync(path.join(root, 'userdata', '0', 'config')), 'anonymous folder untouched');
  });

  await test('adding again updates the same entry instead of duplicating it', async () => {
    const r2 = await addToSteam({ exe, appName: 'Kingsroad Academy', art }, { roots: [root], skipRunningCheck: true });
    assert.strictEqual(r2.ok, true);
    const a = parseVdf(fs.readFileSync(path.join(accA, 'config', 'shortcuts.vdf')))[0][2];
    assert.strictEqual(a.length, 2);
  });

  await test('moving the AppImage and adding again re-points the same entry', async () => {
    const r3 = await addToSteam({ exe: '/opt/games/Kingsroad-Academy-x86_64.AppImage', appName: 'Kingsroad Academy', art }, { roots: [root], skipRunningCheck: true });
    const a = parseVdf(fs.readFileSync(path.join(accA, 'config', 'shortcuts.vdf')))[0][2];
    assert.strictEqual(a.length, 2);
    assert.strictEqual(a[1][2].find(f => f[0] === 'Exe')[2], '"/opt/games/Kingsroad-Academy-x86_64.AppImage"');
    assert.notStrictEqual(r3.appid, r1.appid);
  });

  await test('the backup still holds the original file', () => {
    const bak = parseVdf(fs.readFileSync(path.join(accA, 'config', 'shortcuts.vdf.before-kingsroad')));
    assert.deepStrictEqual(bak, existing);
  });

  await test('a normal Steam (Fedora RPM Fusion, ~/.local/share/Steam) gets no launch options', () => {
    const a = parseVdf(fs.readFileSync(path.join(accA, 'config', 'shortcuts.vdf')))[0][2];
    assert.strictEqual(a[1][2].find(f => f[0] === 'LaunchOptions')[2], '');
  });

  await test('Flatpak Steam: the entry unpacks the AppImage instead of mounting it', async () => {
    const home = fs.mkdtempSync(path.join(os.tmpdir(), 'fake-home-'));
    const froot = path.join(home, '.var', 'app', 'com.valvesoftware.Steam', '.local', 'share', 'Steam');
    fs.mkdirSync(path.join(froot, 'userdata', '33333'), { recursive: true });
    const r = await addToSteam({ exe, appName: 'Kingsroad Academy', art }, { roots: [froot], skipRunningCheck: true });
    assert.strictEqual(r.ok, true, r.message);
    assert.strictEqual(r.flatpak, true);
    const a = parseVdf(fs.readFileSync(path.join(froot, 'userdata', '33333', 'config', 'shortcuts.vdf')))[0][2];
    assert.strictEqual(a.length, 1);
    assert.strictEqual(a[0][2].find(f => f[0] === 'LaunchOptions')[2], 'APPIMAGE_EXTRACT_AND_RUN=1 %command%');
    assert.match(r.message, /FLATPAK/);
    fs.rmSync(home, { recursive: true, force: true });
  });

  await test('no Steam found: a friendly message, nothing written', async () => {
    const r = await addToSteam({ exe, appName: 'Kingsroad Academy', art }, { roots: [], skipRunningCheck: true });
    assert.strictEqual(r.ok, false);
    assert.match(r.message, /FIND STEAM/);
  });

  fs.rmSync(root, { recursive: true, force: true });
  console.log(n + ' tests passed');
})().catch(e => { console.error('FAILED', e); process.exit(1); });
