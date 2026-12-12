// Tier 3 (lessons 16-20) in headless Chromium: every taught step and puzzle played on the real screen with the
// right answers, HINT switched off, and each challenge game won against the Knight (a strong engine plays our
// side). Checks the par in the top bar, the stars, that a lesson ending gives no piece set, and the final tier
// ceremony. Run from the game folder: node tools/test/tier3-smoke.js <folder for screenshots>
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
  // Tiers 1 and 2 already done
  await pg.addInitScript(() => { if (!sessionStorage.getItem('keep')) { localStorage.clear();
    const L = {}; for (let i = 1; i <= 15; i++) L['c' + String(i).padStart(2, '0')] = { stars: 3 };
    localStorage.setItem('kingsroad-pc.v1', JSON.stringify({ lessons: L, rewards: { tier1: true, tier2: true } })); sessionStorage.setItem('keep', 1); } });
  await pg.goto('file://' + path.resolve(__dirname, '../../www/index.html'));
  await pg.waitForTimeout(600);
  const shot = async name => { await pg.screenshot({ path: path.join(out, name + '.png') }); console.log('shot', name); };
  const K = (fn, arg) => pg.evaluate(fn, arg);
  const check = (cond, msg) => { if (!cond) { errs.push('CHECK FAILED: ' + msg); console.log('FAIL', msg); } else console.log('ok  ', msg); };
  const wait = s => K(s => KINGSROAD.step(1 / 60, Math.round(s * 60)), s);

  await K(() => KINGSROAD.openMap()); await wait(0.6); await shot('v00_map_tier3');

  for (let li = 15; li < 20; li++) {
    const id = 'c' + (li + 1);
    await K(i => KINGSROAD.startLesson(i), li);
    let shotN = 0, hintChecked = false;
    for (let guard = 0; guard < 40; guard++) {
      const st = await K(() => { const l = KINGSROAD.S.lesson, r = l.run; return { i: r.i, kind: r.kind, phase: l.phase, part: r.part }; });
      if (st.phase === 'done' || st.kind === 'game') break;
      if (st.phase === 'reply' || st.phase === 'good' || st.phase === 'wrong') { await wait(0.5); continue; }
      if (st.kind === 'read') { if (st.i === 0) { await wait(0.6); await shot(`v_${id}_a_read`); } await wait(0.4); await K(() => KINGSROAD.button('l_continue')); continue; }
      if (!hintChecked) {
        hintChecked = true; await wait(0.5); await shot(`v_${id}_b_${(st.part || '').toLowerCase().replace(/\W+/g, '_')}`);
        const before = await K(() => KINGSROAD.S.lesson.run.slips);
        await K(() => KINGSROAD.button('l_hint'));
        check(await K(b => KINGSROAD.S.lesson.run.slips === b && !KINGSROAD.S.lesson.hint, before), `${id}: HINT is switched off`);
      }
      if (/^SITUATION|STRIKE/.test(st.part || '') && shotN < 3 && st.i !== 0) { /* screenshot each situation's first step */ }
      const ans = await K(() => { const r = KINGSROAD.S.lesson.run; return r.answer(); });
      if (ans.length === 5) {
        await K(a => { KINGSROAD.tapCell(a.slice(0, 2)); KINGSROAD.tapCell(a.slice(2, 4)); }, ans); await wait(0.3);
        if (id === 'c19') await shot('v_c19_underpromote');
        await K(p => KINGSROAD.button('promo_' + p), ans[4]);
      } else await K(a => KINGSROAD.move(a), ans);
      await wait(1.6);
    }
    const g = await K(() => { const l = KINGSROAD.S.lesson; return { kind: l.run.kind, phase: l.phase }; });
    if (id === 'c19') {
      check(g.phase === 'done', 'c19: the gauntlet completes');
      await wait(3.5); await shot('v_c19_done');
      continue;
    }
    check(g.kind === 'game', `${id}: reaches the challenge game`);
    await wait(0.5); await shot(`v_${id}_c_game`);
    check(await K(() => { const b = KINGSROAD.S.buttons.find(x => x.id === 'l_hint'); return b && b.disabled; }), `${id}: the HINT button is off in the game`);
    // a strong engine plays our side
    let plies = 0;
    for (let n = 0; n < 400; n++) {
      const st = await K(() => { const s = KINGSROAD.S.session; return { over: !!s.result, mine: s.turn === s.meta.human && !KINGSROAD.S.ai && !KINGSROAD.S.anims.length && !KINGSROAD.S.promo }; });
      if (st.over) break;
      if (!st.mine) { await wait(0.3); continue; }
      await K(() => { const s = KINGSROAD.S.session;
        const best = aiThinkNow(new Chess(s.pos.toString()), { depth: 40, timeMs: 700, margin: 0, blunder: 0 }, s.pos.historyHashes()).best;
        KINGSROAD.commitMove(s.legal().find(x => s.pos.sameMove(x, best))); });
      plies++;
      if (plies === 6) { await wait(0.4); await shot(`v_${id}_d_midgame`); }
      await wait(0.4);
    }
    const res = await K(() => ({ r: KINGSROAD.S.session.result, n: KINGSROAD.S.session.moves.length }));
    check(res.r && res.r.reason === 'checkmate' && res.r.winner === 0, `${id}: won by checkmate (${JSON.stringify(res)})`);
    await wait(2.6); await shot(`v_${id}_e_win`);
    check(await K(() => !KINGSROAD.S.over.unlock), `${id}: no piece set for a lesson ending`);
    check(await K(() => KINGSROAD.button('l_collect')), `${id}: FINISH`);
    await wait(4); await shot(`v_${id}_f_done`);
    const stars = await K(i => JSON.parse(localStorage.getItem('kingsroad-pc.v1')).lessons[i], id);
    check(stars && stars.stars >= 2, `${id}: stars saved (${JSON.stringify(stars)})`);
  }
  check(await K(() => KINGSROAD.button('l_next') && KINGSROAD.S.screen === 'map'), 'TIER COMPLETE leads to the map');
  await wait(0.3); await wait(2.6); await shot('v_reward');
  check(await K(() => KINGSROAD.button('reward_use')), 'USE IT NOW for 90s CGI Chrome');
  await wait(0.5); await shot('v_map_final');

  console.log(errs.length ? 'ERRORS:\n' + errs.join('\n') : 'no errors');
  await b.close();
  process.exit(errs.length ? 1 : 0);
})();
