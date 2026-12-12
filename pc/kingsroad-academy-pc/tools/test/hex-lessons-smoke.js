// The hex chess Basics in headless Chromium: CAMPAIGN opens the emerald map, all six lessons played through with the
// right answers (moves, goals, en passant, promotion, mate and stalemate), the wrong-move hint, the first game
// against Pupil (won with HINT), and the Tier 1 ceremony.
// Run from the game folder: node tools/test/hex-lessons-smoke.js <folder for screenshots>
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

  for (let i = 0; i < 3; i++) { await K(() => KINGSROAD.carSwitch(1)); await wait(1); }
  check(await K(() => KINGSROAD.button('camp') && KINGSROAD.S.screen === 'map' && KINGSROAD.S.map.vid === 'glinski'), 'CAMPAIGN opens the hex chess map');
  await wait(1); await shot('gl01_map');
  // a wrong move in lesson 1 is taken back with a hint
  await K(() => KINGSROAD.startLesson(0, 'glinski')); await wait(0.6); await shot('gl02_g01_intro');
  await K(() => KINGSROAD.button('l_continue')); await wait(0.5);
  await shot('gl03_g01_moves');
  await K(() => KINGSROAD.move('f6f9')); await wait(0.3); await shot('gl04_wrong');
  check(await K(() => KINGSROAD.S.lesson.msg && KINGSROAD.S.lesson.msg.bad), 'a wrong move gets a hint');
  await wait(1.5);
  const SHOTS = { 0: { 4: 'gl05_g01_capture', 7: 'gl06_g01_sit1' }, 1: { 3: 'gl07_g02_shades', 7: 'gl08_g02_sit1' }, 2: { 0: 'gl09_g03_knight', 6: 'gl10_g03_king' },
    3: { 3: 'gl11_g04_capture', 6: 'gl12_g04_ep' }, 4: { 4: 'gl13_g05_stalemate', 6: 'gl14_g05_smothered' }, 5: { 0: 'gl15_g06_boss' } };
  for (let li = 0; li < 6; li++) {
    await K(i => KINGSROAD.startLesson(i, 'glinski'), li);
    for (let guard = 0; guard < 40; guard++) {
      const st = await K(() => { const l = KINGSROAD.S.lesson, r = l.run; return { i: r.i, kind: r.kind, phase: l.phase }; });
      if (st.phase === 'done' || st.kind === 'game') break;
      if (st.phase === 'reply' || st.phase === 'good') { await wait(0.5); continue; }
      const name = SHOTS[li] && SHOTS[li][st.i];
      if (name) { await wait(0.6); await shot(name); }
      if (st.kind === 'read') { await wait(0.4); await K(() => KINGSROAD.button('l_continue')); continue; }
      const ids = await K(() => { const r = KINGSROAD.S.lesson.run; return r.kind === 'move' ? [r.answer()] : r.step.solution.slice(r.stepMoves); });
      for (const id of ids) { await K(id => KINGSROAD.move(id), id); await wait(0.7); }
      if (li === 3 && st.i === 7) { await wait(0.1); await shot('gl17_g04_promoted'); }
      if (li === 4 && st.i === 3) { await wait(0.1); await shot('gl18_g05_mate'); }
      await wait(1.6);
    }
    if (li === 5) {
      // the boss is a real game against Pupil, as White; won here with the HINT button
      check(await K(() => { const s = KINGSROAD.S.session; return KINGSROAD.S.lesson.run.kind === 'game' && s.meta.human === 0 && s.meta.level === 0; }), 'the boss reaches the game: you play White against Pupil');
      await wait(0.2); await shot('gl22_g06_game_start');
      for (let moves = 0; moves < 400; moves++) {
        const st = await K(() => { const s = KINGSROAD.S.session; return { over: !!s.result, mine: s.turn === s.meta.human && !KINGSROAD.S.ai && !KINGSROAD.S.anims.length }; });
        if (st.over) break;
        if (!st.mine) { await wait(0.3); continue; }
        await K(() => KINGSROAD.lessonHint());
        if (moves === 0) { await wait(0.3); await shot('gl24_g06_hint'); }
        await K(() => { const h = KINGSROAD.S.lesson.hint, s = KINGSROAD.S.session; const m = s.legal().find(x => x.from === h.from && x.to === h.to); KINGSROAD.S.lesson.hint = null; KINGSROAD.commitMove(m); });
        await wait(0.4);
      }
      const res = await K(() => KINGSROAD.S.session.result);
      check(res && res.winner === 0, `beat Pupil (${JSON.stringify(res)}, ${await K(() => KINGSROAD.S.session.moves.length)} plies)`);
      await wait(2.5); await shot('gl25_g06_win');
      check(await K(() => KINGSROAD.button('l_collect')), 'FINISH button after the win');
      await wait(1);
    }
    const r = await K(() => { const l = KINGSROAD.S.lesson; return { phase: l.phase, stars: l.done && l.done.stars }; });
    check(r.phase === 'done' && r.stars === (li === 5 ? 1 : 3), `hex chess lesson ${li + 1} complete (${JSON.stringify(r)})`);
  }
  await wait(3); await shot('gl19_complete');
  check(await K(() => ['g01', 'g02', 'g03', 'g04', 'g05', 'g06'].every(id => { const l = JSON.parse(localStorage.getItem('kingsroad-pc.v1')).lessons; return l[id] && l[id].stars > 0; })), 'all six lessons saved');
  check(await K(() => KINGSROAD.button('l_next') && KINGSROAD.S.screen === 'map' && !!KINGSROAD.S.map.reward), 'TIER COMPLETE: the hex chess ceremony');
  await wait(2.8); await shot('gl20_reward');
  check(await K(() => KINGSROAD.button('reward_ok') && !KINGSROAD.S.map.reward), 'ONWARD closes the ceremony');
  check(await K(() => { const r = JSON.parse(localStorage.getItem('kingsroad-pc.v1')).rewards; return r['glinski.tier1'] && !r.tier1; }), 'the hex chess reward is remembered apart from chess');
  await wait(1); await shot('gl21_map_after');
  console.log(errs.length ? 'ERRORS:\n' + errs.join('\n') : 'no errors');
  await b.close();
  process.exit(errs.length ? 1 : 0);
})();
