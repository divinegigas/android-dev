// Tier 1 (lessons 1-6) in headless Chromium: each lesson played through on the real screen with the right
// answers, then the full game against Pupil won with the HINT button. Screenshots of the key moments.
// Run from the game folder: node tools/test/tier1-smoke.js <folder for screenshots>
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
  // shots: lesson index -> step index -> name
  const SHOTS = { 0: { 10: 't_c01_s2' }, 1: { 3: 't_c02_bishop_two', 10: 't_c02_s1', 11: 't_c02_s2' }, 2: { 2: 't_c03_knight_box', 10: 't_c03_s1', 11: 't_c03_s2' },
    3: { 6: 't_c04_promote', 8: 't_c04_s1', 9: 't_c04_s2' },
    4: { 1: 't_c05_check', 2: 't_c05_escape', 6: 't_c05_enpassant', 7: 't_c05_mate', 8: 't_c05_stalemate', 10: 't_c05_s1', 11: 't_c05_s2' } };

  for (let li = 0; li < 6; li++) {
    await K(i => KINGSROAD.startLesson(i), li);
    for (let guard = 0; guard < 40; guard++) {
      const st = await K(() => { const l = KINGSROAD.S.lesson, r = l.run; return { i: r.i, kind: r.kind, phase: l.phase, complete: r.complete }; });
      if (st.phase === 'done' || st.kind === 'game') break;
      if (st.phase === 'reply') { await wait(0.5); continue; }
      const name = SHOTS[li] && SHOTS[li][st.i];
      if (name) { await wait(li === 4 && st.i === 6 ? 1.2 : 0.6); await shot(name); }
      if (st.kind === 'read') { await wait(0.4); await K(() => KINGSROAD.button('l_continue')); continue; }
      const ids = await K(() => { const r = KINGSROAD.S.lesson.run; return r.kind === 'move' ? [r.answer()] : r.step.solution.slice(r.stepMoves); });
      for (const id of ids) {
        if (id.length === 5) { // promotion: tap from and to, then pick from the picker
          await K(id => { KINGSROAD.tapCell(id.slice(0, 2)); KINGSROAD.tapCell(id.slice(2, 4)); }, id);
          await wait(0.3);
          if (li === 3 && id === 'e7e8q') await shot('t_c04_picker');
          if (li === 3 && id === 'c7c8q') await shot('t_c04_s2_picker');
          check(await K(() => !!KINGSROAD.S.promo), 'promotion picker opens');
          await K(() => KINGSROAD.button('promo_q'));
        } else await K(id => KINGSROAD.move(id), id);
        await wait(0.7);
      }
      if (li === 4 && st.i === 7) await shot('t_c05_mate_done');
      await wait(1.6);
    }
    const r = await K(() => { const l = KINGSROAD.S.lesson; return { phase: l.phase, kind: l.run.kind, stars: l.done && l.done.stars, slips: l.run.slips }; });
    if (li < 5) {
      check(r.phase === 'done' && r.stars === 3, `lesson ${li + 1} complete with 3 stars (${JSON.stringify(r)})`);
      if (li === 4) { await wait(3.5); await shot('t_c05_complete'); }
    } else check(r.kind === 'game', 'lesson 6 reaches the game');
  }
  // lesson 6: a real game against Pupil, won with the HINT button
  await wait(0.5); await shot('t_c06_game_start');
  let moves = 0;
  for (; moves < 160; moves++) {
    const st = await K(() => { const s = KINGSROAD.S.session; return { over: !!s.result, mine: s.turn === s.meta.human && !KINGSROAD.S.ai && !KINGSROAD.S.anims.length }; });
    if (st.over) break;
    if (!st.mine) { await wait(0.3); continue; }
    await K(() => KINGSROAD.lessonHint());
    if (moves === 0) { await wait(0.2); await shot('t_c06_hint'); }
    await K(() => { const h = KINGSROAD.S.lesson.hint, G = KINGSROAD.S.session.pos; const s = KINGSROAD.S.session;
      const m = s.legal().find(x => x.from === h.from && x.to === h.to && (!x.promo || 'qQ'.includes(s.pos.moveId(x).slice(4))));
      KINGSROAD.S.lesson.hint = null; KINGSROAD.commitMove(m); });
    await wait(0.4);
  }
  const res = await K(() => KINGSROAD.S.session.result);
  check(res && res.reason === 'checkmate' && res.winner === 0, `beat Pupil by checkmate (${JSON.stringify(res)}, ${await K(() => KINGSROAD.S.session.moves.length)} plies)`);
  await wait(2.5); await shot('t_c06_win');
  check(await K(() => KINGSROAD.button('l_collect')), 'FINISH button after the win');
  await wait(4); await shot('t_c06_complete');
  const saved = await K(() => JSON.parse(localStorage.getItem('kingsroad-pc.v1')).lessons);
  check(Object.keys(saved).length === 6 && saved.c06.stars === 1, `all six lessons saved (${JSON.stringify(saved)})`);
  check(await K(() => KINGSROAD.button('l_next') && KINGSROAD.S.screen === 'map'), 'TIER COMPLETE leads to the map');
  await wait(0.3); await shot('t_reward_start'); await wait(2.6); await shot('t_reward');
  check(await K(() => KINGSROAD.button('reward_ok') && !KINGSROAD.S.map.reward), 'ONWARD closes the ceremony');
  await wait(0.3); await shot('t_map_after');

  // losing the game offers TRY AGAIN, which resets the board
  await K(() => KINGSROAD.startLesson(5)); await wait(0.5); await K(() => KINGSROAD.button('l_continue')); await wait(0.3);
  await K(() => { for (const id of ['f2f3', 'e7e5', 'g2g4', 'd8h4']) KINGSROAD.S.session.play(id); KINGSROAD.beginOver(false); });
  await wait(3); await shot('t_c06_lost');
  check(await K(() => KINGSROAD.button('l_retry')), 'TRY AGAIN after a loss');
  check(await K(() => KINGSROAD.S.session.moves.length === 0 && !KINGSROAD.S.over && KINGSROAD.S.session.mode === 'ai'), 'board reset for another go');

  console.log(errs.length ? 'ERRORS:\n' + errs.join('\n') : 'no errors');
  await b.close();
  process.exit(errs.length ? 1 : 0);
})();
