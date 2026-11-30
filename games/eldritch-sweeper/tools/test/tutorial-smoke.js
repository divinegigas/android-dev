// HOW TO PLAY: every page, then the practice board with a hint. Saves screenshots.
// Run: node tools/test/tutorial-smoke.js <folder for screenshots>
const { chromium } = require('playwright');
const path = require('path');
(async () => {
  const out = process.argv[2] || '.';
  const b = await chromium.launch();
  const pg = await b.newPage({ viewport: { width: 393, height: 852 }, deviceScaleFactor: 2 });
  const errs = [];
  pg.on('pageerror', e => errs.push(e.message));
  pg.on('console', m => { if (m.type() === 'error') errs.push(m.text()); });
  await pg.addInitScript(() => localStorage.clear());
  await pg.goto('file://' + path.resolve(__dirname, '../../www/index.html'));
  await pg.waitForTimeout(900);
  const E = (fn, arg) => pg.evaluate(fn, arg);
  const shot = async name => { await pg.screenshot({ path: path.join(out, name + '.png') }); console.log('shot', name); };
  await E(() => ELDRITCH.step(1 / 60, 10)); await shot('t0_title');
  await E(() => { ELDRITCH.tapButton('howto'); });
  for (let p = 0; p < 7; p++) {
    await E(() => ELDRITCH.step(1 / 60, 200)); // about 3.3 s into the page's animation
    await shot('t' + (p + 1) + '_page');
    if (p < 6) await E(() => ELDRITCH.tapButton('tnext'));
  }
  await E(() => { ELDRITCH.tapButton('tpractice'); ELDRITCH.step(1 / 60, 60); }); await shot('t8_practice_card');
  await E(() => { ELDRITCH.tapButton('intro'); ELDRITCH.step(1 / 60, 500); }); // count-in, then sit still for a hint
  await shot('t9_practice_hint');
  const info = await E(() => ({ screen: ELDRITCH.S.screen, practice: ELDRITCH.S.run.lv.practice, hint: ELDRITCH.S.hint, released: SAVE.released }));
  console.log(JSON.stringify(info));
  // release one on purpose: practice must not record it
  await E(() => { const b = ELDRITCH.S.run.board; const hr = b.horrors.find(h => b.state[h.cells[0]] === 0); const p = ELDRITCH.cellCenter(hr.cells[0]); ELDRITCH.tap(p.x, p.y); ELDRITCH.step(1 / 60, 140); });
  const after = await E(() => SAVE.released);
  console.log('released after a practice release:', after);
  console.log(errs.length ? 'ERRORS:\n' + errs.join('\n') : 'no page errors');
  await b.close();
  if (errs.length || !info.practice || !info.hint || after !== 0) process.exit(1);
})();
