// The STYLE menu and the four boards in headless Chromium: tabs, locked and unlocked boards, equipping one (it
// sticks after a reload), each board in a real game, and USE IT NOW in the tier ceremony.
// Run from the game folder: node tools/test/style-smoke.js <folder for screenshots>
'use strict';
const { chromium } = require('playwright');
const path = require('path');
(async () => {
  const out = process.argv[2] || '.';
  const b = await chromium.launch();
  const pg = await b.newPage({ viewport: { width: 393, height: 852 }, deviceScaleFactor: 2 });
  const errs = [];
  pg.on('pageerror', e => errs.push(e.message));
  pg.on('console', m => { if (m.type() === 'error') errs.push(m.text()); });
  await pg.addInitScript(() => { if (location.hash !== '#keep') localStorage.clear(); });
  const url = 'file://' + path.resolve(__dirname, '../../www/index.html');
  await pg.goto(url);
  await pg.waitForTimeout(600);
  const shot = async name => { await pg.screenshot({ path: path.join(out, name + '.png') }); console.log('shot', name); };
  const K = (fn, arg) => pg.evaluate(fn, arg);
  const check = (cond, msg) => { if (!cond) { errs.push('CHECK FAILED: ' + msg); console.log('FAIL', msg); } else console.log('ok  ', msg); };
  const wait = s => K(s => KINGSROAD.step(1 / 60, Math.round(s * 60)), s);

  await shot('s00_title');
  check(await K(() => KINGSROAD.button('style') && KINGSROAD.S.screen === 'style'), 'STYLE opens the menu');
  await wait(0.6); await shot('s01_boards_locked');
  check(await K(() => KINGSROAD.button('board_candy') && SAVE.board === 'wood'), 'a locked board cannot be equipped');
  await wait(0.2); await shot('s02_locked_message');
  await K(() => KINGSROAD.button('tab_pieces')); await wait(0.6); await shot('s03_pieces');
  await K(() => KINGSROAD.button('tab_music')); await wait(0.6); await shot('s04_music');
  // beat the Basics boss: Candy opens
  await K(() => { SAVE.lessons.c06 = { stars: 1 }; SAVE.rewards.tier1 = true; saveNow(); KINGSROAD.button('tab_boards'); });
  await wait(0.6);
  check(await K(() => KINGSROAD.button('board_candy') && SAVE.board === 'candy'), 'Candy equipped after the boss');
  await wait(0.3); await shot('s05_candy_equipped');
  // it sticks after a reload
  await pg.goto(url + '#keep'); await pg.waitForTimeout(600);
  check(await K(() => SAVE.board === 'candy'), 'the board choice is saved');
  // each board in a real game
  for (const id of ['wood', 'candy', 'neon', 'chrome']) {
    await K(id => { KINGSROAD.setBoard(id); KINGSROAD.startGame(new Session('chess', null, 'pass'));
      for (const m of ['e2e4', 'e7e5', 'g1f3', 'b8c6', 'f1c4', 'f8c5']) KINGSROAD.move(m); KINGSROAD.tapCell('f3'); }, id);
    await wait(0.6); await shot('s06_game_' + id);
  }
  // a locked board saved earlier falls back to wood
  await K(() => { SAVE.board = 'neon'; saveNow(); });
  await pg.goto(url + '#keep'); await pg.waitForTimeout(600);
  check(await K(() => KINGSROAD.S && SAVE.lessons.c06 && cosmeticOpen('boards', 'neon', SAVE.lessons) === false), 'neon still locked');
  // tier ceremony: USE IT NOW
  await K(() => { localStorage.clear(); location.hash = ''; });
  await pg.goto(url); await pg.waitForTimeout(600);
  await K(() => { SAVE.lessons.c06 = { stars: 1 }; KINGSROAD.openMap(5); });
  await wait(3); await shot('s07_ceremony');
  check(await K(() => KINGSROAD.button('reward_use') && SAVE.board === 'candy' && !KINGSROAD.S.map.reward), 'USE IT NOW equips the new board');

  console.log(errs.length ? 'ERRORS:\n' + errs.join('\n') : 'no errors');
  await b.close();
  process.exit(errs.length ? 1 : 0);
})();
