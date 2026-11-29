// PC-only features in headless Chromium, with screenshots:
// splash -> press Enter -> main menu, the gear -> SETTINGS (sliders, Add to Steam message),
// mouse hover highlight on the table, and the fire crackle running on the menus.
// Run: node tools/test/pc-smoke.js <folder for screenshots>   (VW / VH / DSF set the window, default 1920 x 1080)
const { chromium } = require('playwright');
const path = require('path');
(async () => {
  const out = process.argv[2] || '.';
  const b = await chromium.launch({ args: ['--autoplay-policy=no-user-gesture-required'] });
  const pg = await b.newPage({ viewport: { width: +(process.env.VW || 1920), height: +(process.env.VH || 1080) }, deviceScaleFactor: +(process.env.DSF || 1) });
  const errs = [];
  pg.on('pageerror', e => errs.push(e.message));
  pg.on('console', m => { if (m.type() === 'error') errs.push(m.text()); });
  await pg.addInitScript(() => localStorage.clear());
  await pg.goto('file://' + path.resolve(__dirname, '../../www/index.html'));
  const shot = async name => { await pg.screenshot({ path: path.join(out, name + '.png') }); console.log('shot', name); };
  const check = (ok, what) => { if (!ok) { errs.push('FAILED: ' + what); console.log('FAILED', what); } };
  const css = () => pg.evaluate(() => HELLFIRE.L.dpr);
  const dpr = await css();
  // mouse helpers take game (device-pixel) coordinates
  const mouseTo = (x, y) => pg.mouse.move(x / dpr, y / dpr);
  const clickAt = async (x, y) => { await mouseTo(x, y); await pg.mouse.down(); await pg.mouse.up(); };
  const btn = id => pg.evaluate(id => { const b = HELLFIRE.S.buttons.find(b => b.id === id); return b && b.r; }, id);
  const clickBtn = async id => { const r = await btn(id); check(!!r, 'button ' + id); if (r) await clickAt(r[0] + r[2] / 2, r[1] + r[3] / 2); };

  // ---- splash
  check(await pg.evaluate(() => HELLFIRE.S.screen) === 'splash', 'starts on the splash');
  await pg.waitForTimeout(1600); await shot('p1_splash');
  await pg.keyboard.press('Enter');
  await pg.waitForTimeout(180); await shot('p2_splash_boom');
  await pg.waitForTimeout(500);
  const afterEnter = await pg.evaluate(() => ({ screen: HELLFIRE.S.screen, audio: AUDIO.ready, music: MUSIC.songId, fire: !!AUDIO.fire, fireTarget: AUDIO.fire && AUDIO.fire.target }));
  console.log('after enter', JSON.stringify(afterEnter));
  check(afterEnter.screen === 'title', 'Enter opens the main menu');
  check(afterEnter.audio && afterEnter.fire && afterEnter.fireTarget > 0, 'fire crackle playing on the menu');
  await pg.waitForTimeout(900);
  // hover the gear: it should glow
  const gear = await btn('settings');
  check(!!gear, 'gear on the main menu');
  await mouseTo(gear[0] + gear[2] / 2, gear[1] + gear[3] / 2);
  await pg.waitForTimeout(200); await shot('p3_title_gear_hover');
  check(await pg.evaluate(() => document.getElementById('game').style.cursor) === 'pointer', 'hand cursor over the gear');

  // ---- settings
  await clickBtn('settings');
  await pg.waitForTimeout(300);
  check(await pg.evaluate(() => HELLFIRE.S.screen) === 'settings', 'gear opens settings');
  // drag the music slider to about 25%
  const sl = await pg.evaluate(() => HELLFIRE.S.sliders.find(s => s.id === 'musicVol').r);
  await mouseTo(sl[0] + sl[2] * 0.9, sl[1] + sl[3] / 2); await pg.mouse.down();
  await mouseTo(sl[0] + sl[2] * 0.5, sl[1] + sl[3] / 2); await mouseTo(sl[0] + sl[2] * 0.25, sl[1] + sl[3] / 2);
  await pg.waitForTimeout(150); await shot('p4_settings_dragging');
  await pg.mouse.up();
  // SFX slider: click near the right end
  const sl2 = await pg.evaluate(() => HELLFIRE.S.sliders.find(s => s.id === 'sfxVol').r);
  await clickAt(sl2[0] + sl2[2] * 0.6, sl2[1] + sl2[3] / 2);
  await clickBtn('steam');
  await pg.waitForTimeout(300); await shot('p5_settings');
  const vols = await pg.evaluate(() => ({ music: SAVE.musicVol, sfx: SAVE.sfxVol, saved: JSON.parse(localStorage.getItem('hellfire-pc.v1')).musicVol, msg: HELLFIRE.S.setMsg }));
  console.log('settings', JSON.stringify(vols));
  check(Math.abs(vols.music - 0.25) < 0.03 && Math.abs(vols.saved - 0.25) < 0.03, 'music slider sets and saves the volume');
  check(Math.abs(vols.sfx - 0.6) < 0.03, 'sfx slider click sets the volume');
  check(/DESKTOP APP/.test(vols.msg || ''), 'add to steam explains it needs the desktop app');
  await pg.keyboard.press('Escape');
  await pg.waitForTimeout(200);
  check(await pg.evaluate(() => HELLFIRE.S.screen) === 'title', 'Esc closes settings');

  // ---- hover on the table
  await clickBtn('start');
  await pg.waitForFunction(() => HELLFIRE.S.screen === 'playing', null, { timeout: 20000 });
  await pg.evaluate(() => HELLFIRE.step(1 / 60, 240));
  await pg.waitForTimeout(400);
  const target = await pg.evaluate(() => {
    const { S, L } = HELLFIRE, g = S.game;
    // prefer a face-up card that can move somewhere, else the last column's top card
    for (let c = 0; c < 7; c++) { const i = g.tab[c].length - 1; if (i >= 0 && g.bestTarget('t' + c, i)) { const p = HELLFIRE.targetFor('t' + c, i); return { x: p.x + L.cw / 2, y: p.y + L.ch / 2, good: true }; } }
    const p = HELLFIRE.targetFor('t6', g.tab[6].length - 1); return { x: p.x + L.cw / 2, y: p.y + L.ch / 2, good: false };
  });
  await mouseTo(target.x, target.y);
  await pg.waitForTimeout(250); await shot('p6_card_hover');
  check(await pg.evaluate(() => document.getElementById('game').style.cursor) === 'pointer', 'hand cursor over a card');
  const fireOff = await pg.evaluate(() => AUDIO.fire.target);
  check(fireOff === 0, 'fire crackle fades out during play');
  console.log('hover', JSON.stringify(target), 'crackle in game', fireOff);

  console.log('errors', JSON.stringify(errs));
  await b.close();
  process.exit(errs.length ? 1 : 0);
})();
