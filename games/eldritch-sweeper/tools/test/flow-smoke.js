// Plays the whole flow in headless Chromium through the test hook and saves screenshots.
// Run: node tools/test/flow-smoke.js <folder for screenshots>
const { chromium } = require('playwright');
const path = require('path');
(async () => {
  const out = process.argv[2] || '.';
  const b = await chromium.launch({ args: ['--autoplay-policy=no-user-gesture-required'] });
  const pg = await b.newPage({ viewport: { width: 393, height: 852 }, deviceScaleFactor: 2 });
  const errs = [];
  pg.on('pageerror', e => errs.push(e.message));
  pg.on('console', m => { if (m.type() === 'error') errs.push(m.text()); });
  await pg.addInitScript(() => localStorage.clear());
  await pg.goto('file://' + path.resolve(__dirname, '../../www/index.html'));
  await pg.waitForTimeout(900);
  const shot = async name => { await pg.screenshot({ path: path.join(out, name + '.png') }); console.log('shot', name); };
  const E = (fn, arg) => pg.evaluate(fn, arg);
  const step = (n = 30) => E(n => ELDRITCH.step(1 / 60, n), n);
  await shot('01_title');

  // the intro story: six screens, tap to finish typing, tap again to advance
  await E(() => ELDRITCH.tapButton('new')); await step(30); await shot('s1_storm');
  for (let k = 2; k <= 6; k++) {
    await E(() => { ELDRITCH.tapButton('story'); ELDRITCH.tapButton('story'); }); await step(130); await shot('s' + k);
  }
  await E(() => ELDRITCH.tapButton('story')); await step(40); await shot('02_intro');
  const after = await E(() => ({ screen: ELDRITCH.S.screen, seen: SAVE.introSeen }));
  console.log('story', JSON.stringify(after));
  await E(() => ELDRITCH.tapButton('intro')); await step(10); await shot('03a_count3');
  await step(72); await shot('03b_count1');
  await step(40); await shot('03_opening');
  await step(60); await shot('04_board');

  // play level 1 perfectly: seal every horror (one by long-press, the rest in seal mode), revealing a few safe cells first
  const info = await E(() => {
    const { S } = ELDRITCH, b = S.run.board;
    const safe = []; for (let i = 0; i < b.n; i++) if (b.state[i] === 0 && !b.isHorror(i)) safe.push(i);
    if (safe[0] !== undefined) { const p = ELDRITCH.cellCenter(safe[0]); ELDRITCH.tap(p.x, p.y); }
    ELDRITCH.step(1 / 60, 20);
    const h = b.horrors.map(x => x.cell);
    ELDRITCH.tapButton('mode');
    const p = ELDRITCH.cellCenter(h[0]); ELDRITCH.tap(p.x, p.y);
    return { horrors: h, sealed: b.state[h[0]], lurking: b.lurking, mode: S.mode };
  });
  console.log('level 1', JSON.stringify(info));
  await step(6); await shot('05_seal_slam');
  await E(() => { const b = ELDRITCH.S.run.board; for (const hr of b.horrors.slice(1)) { const p = ELDRITCH.cellCenter(hr.cell); ELDRITCH.tap(p.x, p.y); } });
  await step(50); await shot('06_win_wave');
  await step(120); await shot('07_won');
  const won = await E(() => ({ overlay: ELDRITCH.S.overlay, level: SAVE.level, result: ELDRITCH.S.run.result }));
  console.log('won', JSON.stringify(won));

  // level 2: release one horror (sanity 2 -> 1), then show madness, then release another -> mind lost
  await E(() => ELDRITCH.tapButton('next')); await step(40);
  await E(() => ELDRITCH.tapButton('intro')); await step(170);
  await E(() => { const b = ELDRITCH.S.run.board; const p = ELDRITCH.cellCenter(b.horrors[0].cell); ELDRITCH.tap(p.x, p.y); });
  await step(20); await shot('08_release_scare');
  await step(100); await shot('09_after_release_madness');
  await E(() => { const b = ELDRITCH.S.run.board; const p = ELDRITCH.cellCenter(b.horrors[1].cell); ELDRITCH.tap(p.x, p.y); });
  await step(100); await step(20); await shot('10_lost_tear');
  await step(120); await shot('11_lost');
  const lost = await E(() => ({ overlay: ELDRITCH.S.overlay, released: SAVE.released, log: SAVE.unsealedLog.length }));
  console.log('lost', JSON.stringify(lost));

  // pause menu, back to title (now with progress), and the reset confirm
  await E(() => ELDRITCH.tapButton('retry')); await step(40); await E(() => ELDRITCH.tapButton('intro')); await step(140);
  await E(() => ELDRITCH.tapButton('menu')); await step(10); await shot('12_menu');
  await E(() => ELDRITCH.tapButton('mtitle')); await step(10); await shot('13_title_progress');
  await E(() => ELDRITCH.tapButton('new')); await step(10); await shot('14_confirm');
  await E(() => ELDRITCH.tapButton('cancel')); await step(5);

  // jump to level 4, win it, see the "to be continued" card
  await E(() => { ELDRITCH.startLevel(4); ELDRITCH.dismissIntro(); ELDRITCH.step(1 / 60, 170); });
  await shot('15_level4_board');
  await E(() => { ELDRITCH.S.mode = 'seal'; const b = ELDRITCH.S.run.board; for (const hr of b.horrors) { const p = ELDRITCH.cellCenter(hr.cell); ELDRITCH.tap(p.x, p.y); } ELDRITCH.step(1 / 60, 200); ELDRITCH.tapButton('next'); ELDRITCH.step(1 / 60, 90); });
  await shot('16_tbc');
  const end = await E(() => ({ overlay: ELDRITCH.S.overlay, level: SAVE.level }));
  console.log('end', JSON.stringify(end));

  console.log(errs.length ? 'ERRORS:\n' + errs.join('\n') : 'no page errors');
  await b.close();
  if (errs.length || won.overlay !== 'won' || lost.overlay !== 'lost' || end.overlay !== 'tbc') process.exit(1);
})();
