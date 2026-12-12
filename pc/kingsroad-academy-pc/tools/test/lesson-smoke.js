// Lesson 1 (the rook) in headless Chromium: wrong move, hint, restart, completion, with screenshots.
// Run from the game folder: node tools/test/lesson-smoke.js <folder for screenshots>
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
  await pg.addInitScript(() => { if (!location.hash) localStorage.clear(); });
  await pg.goto('file://' + path.resolve(__dirname, '../../www/index.html'));
  await pg.waitForTimeout(600);
  const shot = async name => { await pg.screenshot({ path: path.join(out, name + '.png') }); console.log('shot', name); };
  const K = (fn, arg) => pg.evaluate(fn, arg);
  const check = (cond, msg) => { if (!cond) { errs.push('CHECK FAILED: ' + msg); console.log('FAIL', msg); } else console.log('ok  ', msg); };
  const wait = s => K(s => KINGSROAD.step(1 / 60, Math.round(s * 60)), s);
  const L = () => K(() => { const l = KINGSROAD.S.lesson; return l && { i: l.run.i, phase: l.phase, part: l.run.part, slips: l.run.slips, moves: l.run.stepMoves, fen: KINGSROAD.S.session.pos.toString() }; });

  await shot('l00_title');
  check(await K(() => KINGSROAD.button('camp') && KINGSROAD.S.screen === 'map'), 'CAMPAIGN opens the map');
  await wait(0.3);
  check(await K(() => KINGSROAD.button('node0') && KINGSROAD.button('card_play')), 'lesson 1 from the map');
  await wait(1.2); await shot('l01_read');
  check((await L()).phase === 'read', 'first step is a read step');
  // tapping the board does nothing while reading
  await K(() => KINGSROAD.tapCell('d4'));
  check(await K(() => KINGSROAD.S.sel === -1), 'board locked while reading');
  await K(() => KINGSROAD.button('l_continue'));
  check((await L()).i === 1 && (await L()).phase === 'play', 'CONTINUE moves to step 2');
  await wait(0.5); await shot('l02_target');

  // a wrong move slides back and costs a slip
  await K(() => KINGSROAD.move('d4h4'));
  await wait(0.2); await shot('l03_wrong');
  let l = await L();
  check(l.phase === 'wrong' && l.slips === 1, 'wrong move noticed');
  await wait(1);
  l = await L();
  check(l.phase === 'play' && l.fen.startsWith('8/8/8/8/3R4/'), 'wrong move taken back');
  // the right one
  await K(() => KINGSROAD.move('d4d8'));
  await wait(0.4); await shot('l04_good');
  check((await L()).phase === 'good', 'right move praised');
  await wait(1.5);
  check((await L()).i === 2, 'next step after the praise');
  // hint
  await K(() => KINGSROAD.button('l_hint'));
  await wait(0.3); await shot('l05_hint');
  l = await L();
  check(l.slips === 2 && (await K(() => !!KINGSROAD.S.lesson.hint)), 'hint shown, costs a slip');
  await K(() => KINGSROAD.move('d8a8')); await wait(2);
  await K(() => KINGSROAD.move('a8a1')); await wait(2);
  check((await L()).i === 4, 'at the blocked-rook read step');
  await shot('l06_blocked'); await K(() => KINGSROAD.button('l_continue'));
  // goal step: go a long way round, restart, then do it right
  await K(() => KINGSROAD.move('a1b1')); await wait(0.3);
  check((await L()).moves === 1, 'goal step counts moves');
  await K(() => KINGSROAD.move('b1b2')); await wait(0.3);
  await shot('l07_goal_progress');
  await K(() => KINGSROAD.button('l_restart')); await wait(0.2);
  l = await L();
  check(l.moves === 0 && l.fen.startsWith('8/8/8/8/P7/8/8/R2P4'), 'RESTART resets the step');
  for (const m of ['a1a3', 'a3h3', 'h3h8']) { await K(m => KINGSROAD.move(m), m); await wait(0.3); }
  await shot('l08_reached');
  await wait(1.5);
  check((await L()).i === 6, 'goal reached, on to captures');
  await K(() => KINGSROAD.button('l_continue'));
  await K(() => KINGSROAD.move('d1d6')); await wait(2);
  await wait(0.5); await shot('l09_final_test');
  for (const m of ['a1a6', 'a6f6', 'f6f2']) { await K(m => KINGSROAD.move(m), m); await wait(0.4); }
  await wait(1.6);
  await shot('l09b_situation1');
  check(/^SITUATION 1/.test((await L()).part || ''), 'the warm-up leads into SITUATION 1');
  await K(() => KINGSROAD.move('d1d6')); await wait(2);
  await shot('l09c_situation2');
  await K(() => KINGSROAD.move('h3c3')); await wait(2);
  check((await L()).phase === 'done', 'lesson complete');
  await wait(0.8); await shot('l10_complete_early');
  await wait(3); await shot('l11_complete');
  const saved = await K(() => JSON.parse(localStorage.getItem('kingsroad-pc.v1')).lessons);
  check(saved.c01 && saved.c01.stars === 2, `stars saved (${JSON.stringify(saved)})`);
  check(await K(() => KINGSROAD.button('l_menu')), 'MAP');
  await wait(0.5); await shot('l12_map_stars');
  check(await K(() => KINGSROAD.S.screen === 'map' && !KINGSROAD.S.lesson), 'back on the map');

  // a flawless replay gives three stars
  await K(() => KINGSROAD.startLesson(0));
  const ids = ['', 'd4d8', 'd8a8', 'a8a1', '', 'a1a3 a3h3 h3h8', '', 'd1d6', 'a1a6 a6f6 f6f2', 'd1d6', 'h3c3'];
  for (const st of ids) {
    if (!st) { await wait(0.4); await K(() => KINGSROAD.button('l_continue')); continue; }
    for (const m of st.split(' ')) { await K(m => KINGSROAD.move(m), m); await wait(0.5); }
    await wait(1.6);
  }
  await wait(4); await shot('l13_three_stars');
  check(await K(() => KINGSROAD.S.lesson.done.stars === 3), 'flawless replay: 3 stars');

  console.log(errs.length ? 'ERRORS:\n' + errs.join('\n') : 'no errors');
  await b.close();
  process.exit(errs.length ? 1 : 0);
})();
