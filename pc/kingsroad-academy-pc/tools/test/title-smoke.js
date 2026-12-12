// The title screen carousel in headless Chromium: each game in its colour, the slash wipe mid-way, swiping
// left and right, the arrows, every game's menu, and the menu buttons still working.
// Run from the game folder: node tools/test/title-smoke.js <folder for screenshots>
'use strict';
const { chromium } = require('playwright');
const path = require('path');
const fs = require('fs');
(async () => {
  const out = process.argv[2] || '.';
  fs.mkdirSync(out, { recursive: true });
  const b = await chromium.launch();
  const pg = await b.newPage({ viewport: { width: 393, height: 852 }, deviceScaleFactor: 2 });
  const errs = [];
  pg.on('pageerror', e => errs.push(e.message));
  pg.on('console', m => { if (m.type() === 'error') errs.push(m.text()); });
  await pg.addInitScript(() => localStorage.clear());
  await pg.goto('file://' + path.resolve(__dirname, '../../www/index.html'));
  await pg.waitForTimeout(800);
  const shot = async name => { await pg.screenshot({ path: path.join(out, name + '.png') }); console.log('shot', name); };
  const K = (fn, arg) => pg.evaluate(fn, arg);
  const check = (cond, msg) => { if (!cond) { errs.push('CHECK FAILED: ' + msg); console.log('FAIL', msg); } else console.log('ok  ', msg); };
  const wait = s => K(s => KINGSROAD.step(1 / 60, Math.round(s * 60)), s);
  const idx = () => K(() => KINGSROAD.S.car.i);
  const swipe = (x0, x1) => K(([x0, x1]) => { const u = KINGSROAD.L.u, y = 300 * u; KINGSROAD.drag(x0 * u, y, x1 * u, y); }, [x0, x1]);

  await wait(1); await shot('h00_chess');
  await K(() => KINGSROAD.button('car_next')); await wait(0.22); await shot('h01_wipe');
  await wait(1); await shot('h02_shogi');
  check(await idx() === 1, 'arrow goes to the next game');
  await swipe(300, 120); await wait(1); await shot('h03_tafl');
  check(await idx() === 2, 'swiping left goes forward');
  await swipe(100, 320); await wait(1);
  check(await idx() === 1, 'swiping right goes back');
  await swipe(120, 130); await wait(0.6);
  check(await idx() === 1, 'a tiny drag does not switch');
  await K(() => KINGSROAD.button('car_prev')); await wait(0.7);
  await K(() => KINGSROAD.button('car_prev')); await wait(1); await shot('h04_hex');
  check(await idx() === 3, 'the carousel wraps round');
  check(await K(() => ['camp', 'ai', 'pass', 'style'].every(id => KINGSROAD.S.buttons.some(b => b.id === id))), 'hex chess, the last game, has its menu too');
  await K(() => KINGSROAD.button('car_next')); await wait(1);
  check(await idx() === 0, 'back to chess');
  check(await K(() => KINGSROAD.button('ai') && !!KINGSROAD.S.setup), 'VS COMPUTER opens the setup');
  await wait(0.5); await shot('h05_setup');
  await K(() => { KINGSROAD.S.setup = null; });
  check(await K(() => KINGSROAD.button('camp') && KINGSROAD.S.screen === 'map'), 'CAMPAIGN opens the map');
  await K(() => KINGSROAD.toTitle()); await wait(0.1); await shot('h06_entering'); await wait(1);
  const before = await K(() => KINGSROAD.S.buttons.length);
  check(await K(() => { const s0 = SAVE.sound; KINGSROAD.button('set_sound'); return SAVE.sound !== s0; }), 'the SOUND chip toggles');
  check(await K(() => KINGSROAD.button('pass') && KINGSROAD.S.screen === 'game'), 'PASS & PLAY starts a game');
  await K(() => { KINGSROAD.move('e2e4'); KINGSROAD.toTitle(); }); await wait(1); await shot('h07_continue');
  check(await K(() => KINGSROAD.S.buttons.some(b => b.id === 'continue')), 'CONTINUE appears with a saved game');
  console.log(errs.length ? 'ERRORS:\n' + errs.join('\n') : 'no errors');
  await b.close();
  process.exit(errs.length ? 1 : 0);
})();
