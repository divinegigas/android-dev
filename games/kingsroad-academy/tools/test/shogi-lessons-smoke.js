// The shogi Basics (lessons s01-s06) in headless Chromium: the shogi menu, the campaign map, every lesson played
// through on the real screen (taps, drops from the hand, the promote picker), a wrong answer, a hint, the tier
// ceremony. Screenshots of the key moments.
// Run from the game folder: node tools/test/shogi-lessons-smoke.js <folder for screenshots>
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
  await pg.addInitScript(() => localStorage.clear());
  await pg.goto('file://' + path.resolve(__dirname, '../../www/index.html'));
  await pg.waitForTimeout(600);
  const shot = async name => { await pg.screenshot({ path: path.join(out, name + '.png') }); console.log('shot', name); };
  const K = (fn, arg) => pg.evaluate(fn, arg);
  const check = (cond, msg) => { if (!cond) { errs.push('CHECK FAILED: ' + msg); console.log('FAIL', msg); } else console.log('ok  ', msg); };
  const wait = s => K(s => KINGSROAD.step(1 / 60, Math.round(s * 60)), s);

  // the shogi menu: LESSONS opens the shogi map
  await K(() => KINGSROAD.carSwitch(1)); await wait(1);
  await shot('sl01_menu');
  check(await K(() => KINGSROAD.button('camp') && KINGSROAD.S.screen === 'map' && KINGSROAD.S.map.vid === 'shogi'), 'LESSONS opens the shogi campaign');
  await wait(0.6); await shot('sl02_map');
  await K(() => KINGSROAD.button('node0')); await wait(0.4); await shot('sl03_card');
  check(await K(() => KINGSROAD.button('card_play') && KINGSROAD.S.lesson.run.variant === 'shogi' && KINGSROAD.L.grid.files === 9), 'PLAY starts shogi lesson 1 on a 9 x 9 board');

  // lesson index -> step index -> screenshot name
  const SHOTS = { 0: { 0: 'sl04_s01_start', 3: 'sl05_s01_capture', 8: 'sl06_s01_sit1' }, 1: { 0: 'sl10_s02_knight', 8: 'sl11_s02_fork' },
    2: { 2: 'sl12_s03_compare', 7: 'sl13_s03_sit1' }, 3: { 6: 'sl14_s04_open' },
    4: { 0: 'sl15_s05_zone', 2: 'sl17_s05_tokin', 7: 'sl18_s05_sit1' }, 5: { 1: 'sl20_s06_drop', 2: 'sl21_s06_rules', 5: 'sl22_s06_sit1', 6: 'sl23_s06_smother' } };
  for (let li = 0; li < 6; li++) {
    if (li > 0) await K(i => KINGSROAD.startLesson(i, 'shogi'), li);
    for (let guard = 0; guard < 40; guard++) {
      const st = await K(() => { const l = KINGSROAD.S.lesson, r = l.run; return { i: r.i, kind: r.kind, phase: l.phase }; });
      if (st.phase === 'done') break;
      if (st.phase === 'reply') { await wait(0.5); continue; }
      const name = SHOTS[li] && SHOTS[li][st.i];
      if (name) { await wait(0.6); await shot(name); }
      if (st.kind === 'read') { await wait(0.4); await K(() => KINGSROAD.button('l_continue')); continue; }
      // lesson 1, situation 1: a wrong choice first (the pawn takes the gold), then a hint
      if (li === 0 && st.i === 8) {
        await K(() => KINGSROAD.move('8e8d')); await wait(0.3); await shot('sl07_wrong');
        await wait(1);
        check(await K(() => KINGSROAD.S.session.moves.length === 0 && KINGSROAD.S.lesson.phase === 'play'), 'the wrong move slides back');
        await K(() => KINGSROAD.lessonHint()); await wait(0.4); await shot('sl08_hint');
      }
      // lesson 6, the drop: show the targets first
      if (li === 5 && st.i === 1) { await K(() => KINGSROAD.button('hand04')); await wait(0.2); await shot('sl20b_drop_targets'); await K(() => KINGSROAD.button('hand04')); }
      const ids = await K(() => { const r = KINGSROAD.S.lesson.run; return r.kind === 'move' ? [r.answer()] : r.step.solution.slice(r.stepMoves); });
      for (const id of ids) {
        if (id.endsWith('+') && !(li === 4 && st.i === 5)) { // the picker (a forced promotion asks nothing)
          await K(id => { KINGSROAD.tapCell(id.slice(0, 2)); KINGSROAD.tapCell(id.slice(2, 4)); }, id);
          await wait(0.3);
          if (li === 4 && st.i === 1) await shot('sl16_s05_picker');
          if (li === 4 && st.i === 8) await shot('sl19_s05_sit2_picker');
          check(await K(() => !!KINGSROAD.S.promo), `promote picker opens for ${id}`);
          await K(() => KINGSROAD.button('promo_yes'));
        } else await K(id => KINGSROAD.move(id), id);
        await wait(0.7);
      }
      if (li === 5 && st.i === 7) { await wait(0.1); await shot('sl24_s06_mate'); }
      await wait(1.6);
    }
    const r = await K(() => { const l = KINGSROAD.S.lesson; return { phase: l.phase, stars: l.done && l.done.stars, slips: l.run.slips }; });
    check(r.phase === 'done' && r.stars === (li === 0 ? 2 : 3), `shogi lesson ${li + 1} complete (${JSON.stringify(r)})`);
  }
  await wait(3.5); await shot('sl25_complete');
  const saved = await K(() => JSON.parse(localStorage.getItem('kingsroad.v1')).lessons);
  check(['s01', 's02', 's03', 's04', 's05', 's06'].every(id => saved[id] && saved[id].stars > 0), 'all six shogi lessons saved');
  check(await K(() => KINGSROAD.button('l_next') && KINGSROAD.S.screen === 'map' && !!KINGSROAD.S.map.reward), 'TIER COMPLETE: the shogi tier ceremony');
  await wait(2.8); await shot('sl26_reward');
  check(await K(() => KINGSROAD.button('reward_ok') && !KINGSROAD.S.map.reward), 'ONWARD closes the ceremony');
  check(await K(() => { const r = JSON.parse(localStorage.getItem('kingsroad.v1')).rewards; return r['shogi.tier1'] && !r.tier1; }), 'the shogi reward is remembered apart from chess');
  await wait(0.3); await shot('sl27_map_after');
  // the chess campaign is untouched
  await K(() => { KINGSROAD.toTitle(); KINGSROAD.carSwitch(-1); KINGSROAD.step(1 / 60, 60); KINGSROAD.button('camp'); });
  check(await K(() => KINGSROAD.S.map.vid === 'chess' && !KINGSROAD.S.map.reward), 'chess map still opens, no ceremony');
  await K(() => KINGSROAD.startLesson(0, 'chess'));
  check(await K(() => KINGSROAD.L.grid.files === 8 && KINGSROAD.S.lesson.run.variant === 'chess'), 'chess lesson 1 is still on 8 x 8');

  console.log(errs.length ? 'ERRORS:\n' + errs.join('\n') : 'no errors');
  await b.close();
  process.exit(errs.length ? 1 : 0);
})();
