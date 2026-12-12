// The Hnefatafl Basics in headless Chromium: CAMPAIGN opens the blue map, all six lessons played through with the
// right answers (moves, goals, escapes and king captures), the wrong-move hint, and the Tier 1 ceremony.
// Run from the game folder: node tools/test/tafl-lessons-smoke.js <folder for screenshots>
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

  await K(() => KINGSROAD.carSwitch(1)); await wait(1);
  await K(() => KINGSROAD.carSwitch(1)); await wait(1.2);
  check(await K(() => KINGSROAD.button('camp') && KINGSROAD.S.screen === 'map' && KINGSROAD.S.map.vid === 'tafl'), 'CAMPAIGN opens the Hnefatafl map');
  await wait(1); await shot('tl01_map');
  // a wrong move in lesson 1 is taken back with a hint
  await K(() => KINGSROAD.startLesson(0, 'tafl')); await wait(0.6); await shot('tl02_t01_intro');
  for (let i = 0; i < 3; i++) { await K(() => KINGSROAD.button('l_continue')); await wait(0.5); }
  await shot('tl03_t01_moves');
  await K(() => KINGSROAD.move('f3f8')); await wait(0.3); await shot('tl04_wrong');
  check(await K(() => KINGSROAD.S.lesson.msg && KINGSROAD.S.lesson.msg.bad), 'a wrong move gets a hint');
  await wait(1.5);
  const SHOTS = { 0: { 5: 'tl05_t01_throne', 7: 'tl06_t01_sit1' }, 1: { 0: 'tl07_t02_capture', 6: 'tl08_t02_sit1' }, 2: { 2: 'tl09_t03_throne', 7: 'tl10_t03_sit1' },
    3: { 2: 'tl11_t04_two_roads', 6: 'tl12_t04_sit1' }, 4: { 0: 'tl13_t05_trap', 6: 'tl14_t05_block' }, 5: { 0: 'tl15_t06_boss', 4: 'tl16_t06_escape' } };
  for (let li = 0; li < 6; li++) {
    await K(i => KINGSROAD.startLesson(i, 'tafl'), li);
    for (let guard = 0; guard < 40; guard++) {
      const st = await K(() => { const l = KINGSROAD.S.lesson, r = l.run; return { i: r.i, kind: r.kind, phase: l.phase }; });
      if (st.phase === 'done' || st.kind === 'game') break;
      if (st.phase === 'reply' || st.phase === 'good') { await wait(0.5); continue; }
      const name = SHOTS[li] && SHOTS[li][st.i];
      if (name) { await wait(0.6); await shot(name); }
      if (st.kind === 'read') { await wait(0.4); await K(() => KINGSROAD.button('l_continue')); continue; }
      const ids = await K(() => { const r = KINGSROAD.S.lesson.run; return r.kind === 'move' ? [r.answer()] : r.step.solution.slice(r.stepMoves); });
      for (const id of ids) { await K(id => KINGSROAD.move(id), id); await wait(0.7); }
      if (li === 3 && st.i === 1) { await wait(0.1); await shot('tl17_t04_escaped'); }
      if (li === 4 && st.i === 1) { await wait(0.1); await shot('tl18_t05_king_taken'); }
      await wait(1.6);
    }
    if (li === 5) {
      // the boss ends with a real game against Pupil: you defend; won here with the HINT button
      check(await K(() => { const s = KINGSROAD.S.session; return KINGSROAD.S.lesson.run.kind === 'game' && s.meta.human === 1 && s.meta.level === 0; }), 'the boss reaches the game: you defend against Pupil');
      await wait(0.2); await shot('tl22_t06_game_start');
      await wait(1.5); await shot('tl23_t06_pupil_opened');
      check(await K(() => KINGSROAD.S.session.moves.length >= 1), 'Pupil makes the first move');
      for (let moves = 0; moves < 150; moves++) {
        const st = await K(() => { const s = KINGSROAD.S.session; return { over: !!s.result, mine: s.turn === s.meta.human && !KINGSROAD.S.ai && !KINGSROAD.S.anims.length }; });
        if (st.over) break;
        if (!st.mine) { await wait(0.3); continue; }
        await K(() => KINGSROAD.lessonHint());
        if (moves === 0) { await wait(0.3); await shot('tl24_t06_hint'); }
        await K(() => { const h = KINGSROAD.S.lesson.hint, s = KINGSROAD.S.session; const m = s.legal().find(x => x.from === h.from && x.to === h.to); KINGSROAD.S.lesson.hint = null; KINGSROAD.commitMove(m); });
        await wait(0.4);
      }
      const res = await K(() => KINGSROAD.S.session.result);
      check(res && res.winner === 1, `beat Pupil (${JSON.stringify(res)}, ${await K(() => KINGSROAD.S.session.moves.length)} plies)`);
      await wait(2.5); await shot('tl25_t06_win');
      check(await K(() => KINGSROAD.button('l_collect')), 'FINISH button after the win');
      await wait(1);
    }
    const r = await K(() => { const l = KINGSROAD.S.lesson; return { phase: l.phase, stars: l.done && l.done.stars }; });
    check(r.phase === 'done' && r.stars === (li === 5 ? 1 : 3), `Hnefatafl lesson ${li + 1} complete (${JSON.stringify(r)})`);
  }
  await wait(3); await shot('tl19_complete');
  check(await K(() => ['t01', 't02', 't03', 't04', 't05', 't06'].every(id => { const l = JSON.parse(localStorage.getItem('kingsroad-pc.v1')).lessons; return l[id] && l[id].stars > 0; })), 'all six lessons saved');
  check(await K(() => KINGSROAD.button('l_next') && KINGSROAD.S.screen === 'map' && !!KINGSROAD.S.map.reward), 'TIER COMPLETE: the Hnefatafl ceremony');
  await wait(2.8); await shot('tl20_reward');
  check(await K(() => KINGSROAD.button('reward_ok') && !KINGSROAD.S.map.reward), 'ONWARD closes the ceremony');
  check(await K(() => { const r = JSON.parse(localStorage.getItem('kingsroad-pc.v1')).rewards; return r['tafl.tier1'] && !r.tier1; }), 'the Hnefatafl reward is remembered apart from chess');
  await wait(1); await shot('tl21_map_after');
  console.log(errs.length ? 'ERRORS:\n' + errs.join('\n') : 'no errors');
  await b.close();
  process.exit(errs.length ? 1 : 0);
})();
