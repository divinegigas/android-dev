// Android's back button (and Esc), in headless Chromium or the nodom stand-in. A stand-in for the @capacitor/app
// plugin records the listener; pressing back must close the top layer or go up one screen everywhere, and leave
// the app only from the bare title screen.
// Run from the game folder: node tools/test/back-smoke.js <folder for screenshots>
'use strict';
const { chromium } = require('playwright');
const path = require('path');
(async () => {
  const b = await chromium.launch();
  const pg = await b.newPage({ viewport: { width: 393, height: 852 }, deviceScaleFactor: 2 });
  const errs = [];
  pg.on('pageerror', e => errs.push(e.message));
  pg.on('console', m => { if (m.type() === 'error') errs.push(m.text()); });
  await pg.addInitScript(() => {
    localStorage.clear();
    window.__back = null; window.__exits = 0;
    window.Capacitor = { Plugins: { App: { addListener: (ev, fn) => { if (ev === 'backButton') window.__back = fn; }, exitApp: () => { window.__exits++; } } } };
  });
  await pg.goto('file://' + path.resolve(__dirname, '../../www/index.html'));
  await pg.waitForTimeout(600);
  const K = (fn, arg) => pg.evaluate(fn, arg);
  const check = (cond, msg) => { if (!cond) { errs.push('CHECK FAILED: ' + msg); console.log('FAIL', msg); } else console.log('ok  ', msg); };
  const wait = s => K(s => KINGSROAD.step(1 / 60, Math.round(s * 60)), s);
  const back = async () => { await K(() => window.__back()); await wait(0.3); };
  const state = () => K(() => { const S = KINGSROAD.S; return { screen: S.screen, setup: !!S.setup, pick: !!S.pick, lesson: !!S.lesson, list: !!S.list, review: !!S.review, exits: window.__exits, mapSel: S.map ? S.map.sel : null }; });

  check(await K(() => typeof window.__back === 'function'), 'the game listens for the back button');
  await back(); let s = await state();
  check(s.screen === 'title' && s.exits === 1, 'back on the title screen leaves the app');

  await K(() => KINGSROAD.button('ai')); await wait(0.3);
  check((await state()).setup, 'the VS COMPUTER panel is open');
  await back(); s = await state();
  check(s.screen === 'title' && !s.setup && s.exits === 1, 'back closes the VS COMPUTER panel, not the app');

  await K(() => KINGSROAD.openStyle('chess')); await wait(0.3);
  await back(); s = await state();
  check(s.screen === 'title', 'back from STYLE goes to the title');

  await K(() => KINGSROAD.openMap(0, 'chess')); await wait(0.3);
  await K(() => { KINGSROAD.S.map.sel = 0; });
  await back(); s = await state();
  check(s.screen === 'map' && s.mapSel === -1, 'back on the map closes the lesson card first');
  await back(); s = await state();
  check(s.screen === 'title', 'then back leaves the map');

  await K(() => KINGSROAD.startPass('chess')); await wait(0.3);
  for (const m of ['e2e4', 'e7e5', 'g1f3']) { await K(m => KINGSROAD.move(m), m); await wait(0.5); }
  await K(() => KINGSROAD.button('moves')); await wait(0.3);
  check((await state()).list, 'the move list is open');
  await back(); s = await state();
  check(s.screen === 'game' && !s.list, 'back closes the move list and stays in the game');
  await back(); s = await state();
  check(s.screen === 'title' && s.exits === 1, 'back leaves a game for the title');
  check(await K(() => !!localStorage.getItem('kingsroad-pc.v1') && KINGSROAD.S.buttons.some(b => b.id === 'continue')), 'the game was saved (CONTINUE)');

  await K(() => KINGSROAD.startLesson ? KINGSROAD.startLesson(0, 'chess') : null);
  if (await K(() => !!KINGSROAD.S.lesson)) {
    await wait(0.3); await back(); s = await state();
    check(s.screen === 'map' && !s.lesson, 'back in a lesson goes to the campaign map');
  }
  await K(() => window.dispatchEvent(typeof KeyboardEvent === 'function' ? new KeyboardEvent('keydown', { key: 'Escape' }) : { type: 'keydown', key: 'Escape', preventDefault() {} })); await wait(0.3);
  check((await state()).screen === 'title', 'Esc on a keyboard works the same');
  console.log(errs.length ? 'ERRORS:\n' + errs.join('\n') : 'no errors');
  await b.close();
  process.exit(errs.length ? 1 : 0);
})();
